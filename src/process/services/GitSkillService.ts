/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { safeExecFile } from '@process/utils/safeExec';
import { ProcessConfig, getSkillsDir, getGitSkillReposDir } from '@process/utils/initStorage';
import type {
  GitSkillSource,
  GitSkillSourceInput,
  GitInstalledSkillMeta,
  DiscoveredSkill,
  GitSkillSourceAddResult,
  GitSkillInstallResult,
  GitSkillUpdateCheckResult,
} from '@/common/types/gitSkill';

const GIT_TIMEOUT = 60000;

function buildAuthenticatedUrl(source: GitSkillSource): string {
  if (!source.username || !source.token) {
    return source.url;
  }
  try {
    const url = new URL(source.url);
    url.username = encodeURIComponent(source.username);
    url.password = encodeURIComponent(source.token);
    return url.toString();
  } catch {
    return source.url;
  }
}

function getSourceCacheDir(sourceId: string): string {
  return path.join(getGitSkillReposDir(), sourceId);
}

async function readSkillMeta(skillName: string): Promise<GitInstalledSkillMeta | null> {
  const skillsDir = getSkillsDir();
  const metaPath = path.join(skillsDir, skillName, '.git-source.json');
  try {
    const content = await fs.readFile(metaPath, 'utf-8');
    return JSON.parse(content) as GitInstalledSkillMeta;
  } catch {
    return null;
  }
}

async function scanForSkillDirs(dir: string, relativeTo: string): Promise<Array<{ name: string; path: string }>> {
  const results: Array<{ name: string; path: string }> = [];

  async function scan(currentDir: string, relPath: string) {
    try {
      const entries = await fs.readdir(currentDir, { withFileTypes: true });
      const hasSkillMd = entries.some((e) => e.isFile() && e.name === 'SKILL.md');

      if (hasSkillMd) {
        results.push({ name: path.basename(relPath) || path.basename(currentDir), path: relPath });
        return;
      }

      for (const entry of entries) {
        if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
          await scan(path.join(currentDir, entry.name), path.join(relPath, entry.name));
        }
      }
    } catch {
      // Ignore unreadable directories
    }
  }

  await scan(dir, '');
  return results;
}

async function copyDirectory(src: string, dest: string): Promise<void> {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      await copyDirectory(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function getLatestCommitHash(repoDir: string, filePath: string): Promise<string | null> {
  try {
    const { stdout } = await safeExecFile('git', ['-C', repoDir, 'log', '-1', '--format=%H', '--', filePath], {
      timeout: GIT_TIMEOUT,
    });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

const repoLocks = new Map<string, Promise<unknown>>();

async function withRepoLock<T>(sourceId: string, operation: () => Promise<T>): Promise<T> {
  const previous = repoLocks.get(sourceId);
  const current = (async () => {
    if (previous) await previous;
    return operation();
  })();
  repoLocks.set(sourceId, current);
  try {
    return await current;
  } finally {
    if (repoLocks.get(sourceId) === current) {
      repoLocks.delete(sourceId);
    }
  }
}

export class GitSkillService {
  private static instance: GitSkillService;

  static getInstance(): GitSkillService {
    if (!GitSkillService.instance) {
      GitSkillService.instance = new GitSkillService();
    }
    return GitSkillService.instance;
  }

  async listSources(): Promise<GitSkillSource[]> {
    return (await ProcessConfig.get('gitSkillSources')) || [];
  }

  async addSource(input: GitSkillSourceInput): Promise<GitSkillSourceAddResult> {
    const sources = await this.listSources();
    const newSource: GitSkillSource = {
      ...input,
      id: randomUUID(),
      createdAt: Date.now(),
    };

    try {
      new URL(input.url);
    } catch {
      return { success: false, error: 'Invalid URL format' };
    }

    const testResult = await this.testSourceConnectivity(newSource);
    if (!testResult.success) {
      return { success: false, error: testResult.error };
    }

    sources.push(newSource);
    ProcessConfig.set('gitSkillSources', sources);

    return { success: true, source: newSource };
  }

  async updateSource(source: GitSkillSource): Promise<GitSkillSourceAddResult> {
    const sources = await this.listSources();
    const index = sources.findIndex((s) => s.id === source.id);
    if (index === -1) {
      return { success: false, error: 'Source not found' };
    }

    try {
      new URL(source.url);
    } catch {
      return { success: false, error: 'Invalid URL format' };
    }

    sources[index] = source;
    ProcessConfig.set('gitSkillSources', sources);

    return { success: true, source: source };
  }

  async removeSource(id: string): Promise<boolean> {
    const sources = await this.listSources();
    const filtered = sources.filter((s) => s.id !== id);
    if (filtered.length === sources.length) {
      return false;
    }

    const cacheDir = getSourceCacheDir(id);
    try {
      if (existsSync(cacheDir)) {
        await fs.rm(cacheDir, { recursive: true, force: true });
      }
    } catch (error) {
      console.warn(`[GitSkillService] Failed to remove cache dir: ${cacheDir}`, error);
    }

    ProcessConfig.set('gitSkillSources', filtered);
    return true;
  }

  async testSourceConnectivity(source: GitSkillSource): Promise<{ success: boolean; error?: string }> {
    try {
      const authUrl = buildAuthenticatedUrl(source);
      await safeExecFile('git', ['ls-remote', authUrl, 'HEAD'], { timeout: GIT_TIMEOUT });
      return { success: true };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      if (errMsg.includes('Authentication failed') || errMsg.includes('401') || errMsg.includes('403')) {
        return { success: false, error: 'Authentication failed. Please check your credentials.' };
      }
      if (errMsg.includes('Could not resolve') || errMsg.includes('Connection refused')) {
        return { success: false, error: 'Could not connect to the repository. Please check the URL and network.' };
      }
      return { success: false, error: `Connection failed: ${errMsg}` };
    }
  }

  async discoverSkills(sourceId: string): Promise<{ success: boolean; skills?: DiscoveredSkill[]; error?: string }> {
    return withRepoLock(sourceId, async () => {
      const sources = await this.listSources();
      const source = sources.find((s) => s.id === sourceId);
      if (!source) {
        return { success: false, error: 'Source not found' };
      }

      const cacheDir = getSourceCacheDir(sourceId);

      try {
        if (!existsSync(cacheDir)) {
          const authUrl = buildAuthenticatedUrl(source);
          await fs.mkdir(path.dirname(cacheDir), { recursive: true });
          await safeExecFile('git', ['clone', authUrl, cacheDir], { timeout: GIT_TIMEOUT * 2 });
        } else {
          await safeExecFile('git', ['-C', cacheDir, 'pull'], { timeout: GIT_TIMEOUT });
        }
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        return { success: false, error: `Git operation failed: ${errMsg}` };
      }

      const installedMetas = await this.listInstalledSkills();
      const skillDirs = await scanForSkillDirs(cacheDir, '');

      const skills: DiscoveredSkill[] = skillDirs.map((dir) => {
        const installed = installedMetas.find((m) => m.sourceId === sourceId && m.skillDirInRepo === dir.path);
        return {
          name: dir.name,
          path: dir.path,
          alreadyInstalled: !!installed,
        };
      });

      return { success: true, skills };
    });
  }

  async installSkill(sourceId: string, skillPath: string): Promise<GitSkillInstallResult> {
    return withRepoLock(sourceId, async () => {
      const sources = await this.listSources();
      const source = sources.find((s) => s.id === sourceId);
      if (!source) {
        return { success: false, error: 'Source not found' };
      }

      const cacheDir = getSourceCacheDir(sourceId);
      if (!existsSync(cacheDir)) {
        return { success: false, error: 'Repository cache not found. Please discover skills first.' };
      }

      const sourceSkillDir = path.join(cacheDir, skillPath);
      if (!existsSync(sourceSkillDir)) {
        return { success: false, error: 'Skill directory not found in repository' };
      }

      const skillMdPath = path.join(sourceSkillDir, 'SKILL.md');
      if (!existsSync(skillMdPath)) {
        return { success: false, error: 'Invalid skill: SKILL.md not found' };
      }

      const skillName = path.basename(skillPath) || 'unknown-skill';
      const skillsDir = getSkillsDir();
      const targetDir = path.join(skillsDir, skillName);

      if (existsSync(targetDir)) {
        const meta = await readSkillMeta(skillName);
        if (meta) {
          return { success: false, error: `Skill "${skillName}" is already installed from a git source.` };
        }
        return { success: false, error: `A skill named "${skillName}" already exists.` };
      }

      await copyDirectory(sourceSkillDir, targetDir);

      const commitHash = (await getLatestCommitHash(cacheDir, skillPath)) || 'unknown';

      const meta: GitInstalledSkillMeta = {
        skillName,
        sourceId,
        sourceUrl: source.url,
        skillDirInRepo: skillPath,
        installedAt: Date.now(),
        lastCommitHash: commitHash,
      };
      await fs.writeFile(path.join(targetDir, '.git-source.json'), JSON.stringify(meta, null, 2), 'utf-8');

      const installed: GitInstalledSkillMeta[] = (await ProcessConfig.get('gitInstalledSkills')) || [];
      installed.push(meta);
      await ProcessConfig.set('gitInstalledSkills', installed);

      return { success: true, skillName };
    });
  }

  async listInstalledSkills(): Promise<GitInstalledSkillMeta[]> {
    return (await ProcessConfig.get('gitInstalledSkills')) || [];
  }

  async checkUpdate(sourceId: string, skillName: string): Promise<GitSkillUpdateCheckResult> {
    return withRepoLock(sourceId, async () => {
      const sources = await this.listSources();
      const source = sources.find((s) => s.id === sourceId);
      if (!source) {
        return { hasUpdate: false, error: 'Source not found' };
      }

      const cacheDir = getSourceCacheDir(sourceId);
      if (!existsSync(cacheDir)) {
        return { hasUpdate: false, error: 'Repository cache not found' };
      }

      const installed = await this.listInstalledSkills();
      const meta = installed.find((m) => m.sourceId === sourceId && m.skillName === skillName);
      if (!meta) {
        return { hasUpdate: false, error: 'Skill not found in installed list' };
      }

      try {
        await safeExecFile('git', ['-C', cacheDir, 'pull'], { timeout: GIT_TIMEOUT });
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        return { hasUpdate: false, error: `Git pull failed: ${errMsg}` };
      }

      const latestHash = await getLatestCommitHash(cacheDir, meta.skillDirInRepo);
      if (!latestHash) {
        return { hasUpdate: false, error: 'Could not determine latest commit' };
      }

      return {
        hasUpdate: latestHash !== meta.lastCommitHash,
        newCommitHash: latestHash,
      };
    });
  }

  async updateSkill(sourceId: string, skillName: string): Promise<GitSkillInstallResult> {
    return withRepoLock(sourceId, async () => {
      const sources = await this.listSources();
      const source = sources.find((s) => s.id === sourceId);
      if (!source) {
        return { success: false, error: 'Source not found' };
      }

      const installed = await this.listInstalledSkills();
      const metaIndex = installed.findIndex((m) => m.sourceId === sourceId && m.skillName === skillName);
      if (metaIndex === -1) {
        return { success: false, error: 'Skill not found in installed list' };
      }

      const meta = installed[metaIndex];
      const cacheDir = getSourceCacheDir(sourceId);
      const sourceSkillDir = path.join(cacheDir, meta.skillDirInRepo);

      if (!existsSync(sourceSkillDir)) {
        return { success: false, error: 'Skill directory not found in repository cache' };
      }

      const skillsDir = getSkillsDir();
      const targetDir = path.join(skillsDir, skillName);

      try {
        if (existsSync(targetDir)) {
          await fs.rm(targetDir, { recursive: true, force: true });
        }
      } catch (error) {
        console.warn(`[GitSkillService] Failed to remove old skill dir: ${targetDir}`, error);
      }

      await copyDirectory(sourceSkillDir, targetDir);

      const latestHash = (await getLatestCommitHash(cacheDir, meta.skillDirInRepo)) || meta.lastCommitHash;
      const newMeta: GitInstalledSkillMeta = {
        ...meta,
        lastCommitHash: latestHash,
      };

      await fs.writeFile(path.join(targetDir, '.git-source.json'), JSON.stringify(newMeta, null, 2), 'utf-8');

      installed[metaIndex] = newMeta;
      ProcessConfig.set('gitInstalledSkills', installed);

      return { success: true, skillName };
    });
  }
}

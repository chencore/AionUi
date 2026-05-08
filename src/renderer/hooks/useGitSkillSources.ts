/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { ipcBridge } from '@/common';
import useSWR from 'swr';
import type { GitSkillSource, GitInstalledSkillMeta } from '@/common/types/gitSkill';

const GIT_SKILL_SOURCES_KEY = 'git-skill-sources';
const GIT_SKILL_INSTALLED_KEY = 'git-skill-installed';

async function fetchSources(): Promise<GitSkillSource[]> {
  return ipcBridge.gitSkill.source.list.invoke();
}

async function fetchInstalled(): Promise<GitInstalledSkillMeta[]> {
  return ipcBridge.gitSkill.skill.listInstalled.invoke();
}

export function useGitSkillSources() {
  const {
    data: sources,
    error: sourcesError,
    mutate: mutateSources,
    isLoading: sourcesLoading,
  } = useSWR(GIT_SKILL_SOURCES_KEY, fetchSources);

  const {
    data: installed,
    error: installedError,
    mutate: mutateInstalled,
    isLoading: installedLoading,
  } = useSWR(GIT_SKILL_INSTALLED_KEY, fetchInstalled);

  return {
    sources: sources || [],
    installed: installed || [],
    isLoading: sourcesLoading || installedLoading,
    error: sourcesError || installedError,
    mutateSources,
    mutateInstalled,
  };
}

/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import os from 'os';
import { GitSkillService } from '../../src/process/services/GitSkillService';
import { ProcessConfig, getSkillsDir, getGitSkillReposDir } from '../../src/process/utils/initStorage';
import { safeExecFile } from '../../src/process/utils/safeExec';

vi.mock('../../src/process/utils/safeExec');
vi.mock('../../src/process/utils/initStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/process/utils/initStorage')>();
  return {
    ...actual,
    ProcessConfig: {
      get: vi.fn(),
      set: vi.fn(),
    },
    getSkillsDir: vi.fn(() => path.join(os.tmpdir(), 'test-skills')),
    getGitSkillReposDir: vi.fn(() => path.join(os.tmpdir(), 'test-git-repos')),
  };
});

describe('GitSkillService', () => {
  let service: GitSkillService;

  beforeEach(() => {
    service = GitSkillService.getInstance();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('listSources', () => {
    it('returns empty array when no sources configured', async () => {
      vi.mocked(ProcessConfig.get).mockReturnValue(undefined);
      const sources = await service.listSources();
      expect(sources).toEqual([]);
    });

    it('returns configured sources', async () => {
      const mockSources = [
        { id: 'test-id', name: 'Test', url: 'https://example.com/repo.git', createdAt: Date.now() },
      ];
      vi.mocked(ProcessConfig.get).mockReturnValue(mockSources);
      const sources = await service.listSources();
      expect(sources).toHaveLength(1);
      expect(sources[0].name).toBe('Test');
    });
  });

  describe('addSource', () => {
    it('returns error for invalid URL', async () => {
      vi.mocked(ProcessConfig.get).mockReturnValue([]);
      const result = await service.addSource({
        name: 'Bad URL',
        url: 'not-a-url',
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid URL');
    });

    it('returns error when connectivity test fails', async () => {
      vi.mocked(ProcessConfig.get).mockReturnValue([]);
      vi.mocked(safeExecFile).mockRejectedValue(new Error('Connection refused'));
      const result = await service.addSource({
        name: 'Test',
        url: 'https://example.com/repo.git',
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('connect');
    });

    it('successfully adds a source', async () => {
      vi.mocked(ProcessConfig.get).mockReturnValue([]);
      vi.mocked(safeExecFile).mockResolvedValue({ stdout: 'abc123 HEAD', stderr: '' });
      const result = await service.addSource({
        name: 'Test',
        url: 'https://example.com/repo.git',
      });
      expect(result.success).toBe(true);
      expect(result.source).toBeDefined();
      expect(result.source?.name).toBe('Test');
    });
  });

  describe('removeSource', () => {
    it('returns false when source not found', async () => {
      vi.mocked(ProcessConfig.get).mockReturnValue([]);
      const result = await service.removeSource('non-existent');
      expect(result).toBe(false);
    });

    it('returns true and removes source', async () => {
      const mockSources = [{ id: 'test-id', name: 'Test', url: 'https://example.com/repo.git', createdAt: Date.now() }];
      vi.mocked(ProcessConfig.get).mockReturnValue(mockSources);
      const result = await service.removeSource('test-id');
      expect(result).toBe(true);
      expect(ProcessConfig.set).toHaveBeenCalledWith('gitSkillSources', []);
    });
  });

  describe('testSourceConnectivity', () => {
    it('returns success on valid connection', async () => {
      vi.mocked(safeExecFile).mockResolvedValue({ stdout: 'abc123 HEAD', stderr: '' });
      const result = await service.testSourceConnectivity({
        id: 'test',
        name: 'Test',
        url: 'https://example.com/repo.git',
        createdAt: Date.now(),
      });
      expect(result.success).toBe(true);
    });

    it('returns auth error on 401', async () => {
      vi.mocked(safeExecFile).mockRejectedValue(new Error('Authentication failed'));
      const result = await service.testSourceConnectivity({
        id: 'test',
        name: 'Test',
        url: 'https://example.com/repo.git',
        createdAt: Date.now(),
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Authentication');
    });
  });
});

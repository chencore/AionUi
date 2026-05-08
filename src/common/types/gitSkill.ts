/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

export type GitSkillSource = {
  id: string;           // uuid
  name: string;         // user-defined name
  url: string;          // git repository URL
  username?: string;    // auth username
  token?: string;       // PAT or password
  createdAt: number;
};

export type GitSkillSourceInput = Omit<GitSkillSource, 'id' | 'createdAt'>;

export type GitInstalledSkillMeta = {
  skillName: string;
  sourceId: string;
  sourceUrl: string;
  skillDirInRepo: string; // relative path in repo
  installedAt: number;
  lastCommitHash: string;
};

export type DiscoveredSkill = {
  name: string;
  description?: string;
  path: string;         // relative to repo root
  alreadyInstalled: boolean;
  hasUpdate?: boolean;
};

export type GitSkillSourceAddResult = {
  success: boolean;
  source?: GitSkillSource;
  error?: string;
};

export type GitSkillInstallResult = {
  success: boolean;
  skillName?: string;
  error?: string;
};

export type GitSkillUpdateCheckResult = {
  hasUpdate: boolean;
  newCommitHash?: string;
  error?: string;
};

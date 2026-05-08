/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { ipcBridge } from '@/common';
import { GitSkillService } from '@process/services/GitSkillService';

export function initGitSkillBridge(): void {
  const service = GitSkillService.getInstance();

  // Source CRUD
  ipcBridge.gitSkill.source.list.provider(async () => {
    return service.listSources();
  });

  ipcBridge.gitSkill.source.add.provider(async (input) => {
    return service.addSource(input);
  });

  ipcBridge.gitSkill.source.update.provider(async (source) => {
    return service.updateSource(source);
  });

  ipcBridge.gitSkill.source.remove.provider(async ({ id }) => {
    return service.removeSource(id);
  });

  ipcBridge.gitSkill.source.test.provider(async ({ id }) => {
    const sources = await service.listSources();
    const source = sources.find((s) => s.id === id);
    if (!source) {
      return { success: false, error: 'Source not found' };
    }
    return service.testSourceConnectivity(source);
  });

  // Skill operations
  ipcBridge.gitSkill.skill.discover.provider(async ({ sourceId }) => {
    return service.discoverSkills(sourceId);
  });

  ipcBridge.gitSkill.skill.install.provider(async ({ sourceId, skillPath }) => {
    return service.installSkill(sourceId, skillPath);
  });

  ipcBridge.gitSkill.skill.update.provider(async ({ sourceId, skillName }) => {
    return service.updateSkill(sourceId, skillName);
  });

  ipcBridge.gitSkill.skill.checkUpdate.provider(async ({ sourceId, skillName }) => {
    return service.checkUpdate(sourceId, skillName);
  });

  ipcBridge.gitSkill.skill.listInstalled.provider(async () => {
    return service.listInstalledSkills();
  });
}

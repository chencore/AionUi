/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback } from 'react';
import { ipcBridge } from '@/common';
import { Button, Message, Select, Spin, Empty } from '@arco-design/web-react';
import AionModal from '@/renderer/components/base/AionModal';
import { useTranslation } from 'react-i18next';
import type { GitSkillSource, DiscoveredSkill } from '@/common/types/gitSkill';

interface GitSkillImportModalProps {
  visible: boolean;
  onCancel: () => void;
  onSuccess: () => void;
  sources: GitSkillSource[];
}

const GitSkillImportModal: React.FC<GitSkillImportModalProps> = ({ visible, onCancel, onSuccess, sources }) => {
  const { t } = useTranslation();
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [discovering, setDiscovering] = useState(false);
  const [discoveredSkills, setDiscoveredSkills] = useState<DiscoveredSkill[]>([]);
  const [installing, setInstalling] = useState<string | null>(null);

  const handleDiscover = useCallback(async () => {
    if (!selectedSourceId) return;
    setDiscovering(true);
    setDiscoveredSkills([]);
    try {
      const result = await ipcBridge.gitSkill.skill.discover.invoke({ sourceId: selectedSourceId });
      if (result.success && result.skills) {
        setDiscoveredSkills(result.skills);
        if (result.skills.length === 0) {
          Message.info(t('settings.gitSkill.noSkillsFound', { defaultValue: 'No skills found in this repository' }));
        }
      } else {
        Message.error(
          result.error || t('settings.gitSkill.discoverFailed', { defaultValue: 'Failed to discover skills' })
        );
      }
    } catch (error) {
      Message.error(t('settings.gitSkill.discoverError', { defaultValue: 'Error discovering skills' }));
    } finally {
      setDiscovering(false);
    }
  }, [selectedSourceId, t]);

  const handleInstall = async (skillPath: string) => {
    if (!selectedSourceId) return;
    setInstalling(skillPath);
    try {
      const result = await ipcBridge.gitSkill.skill.install.invoke({ sourceId: selectedSourceId, skillPath });
      if (result.success) {
        Message.success(
          t('settings.gitSkill.installSuccess', {
            name: result.skillName,
            defaultValue: `Skill "${result.skillName}" installed successfully`,
          })
        );
        setDiscoveredSkills((prev) => prev.map((s) => (s.path === skillPath ? { ...s, alreadyInstalled: true } : s)));
        onSuccess();
      } else {
        Message.error(
          result.error || t('settings.gitSkill.installFailed', { defaultValue: 'Failed to install skill' })
        );
      }
    } catch (error) {
      Message.error(t('settings.gitSkill.installError', { defaultValue: 'Error installing skill' }));
    } finally {
      setInstalling(null);
    }
  };

  const sourceOptions = sources.map((s) => ({
    label: s.name,
    value: s.id,
  }));

  return (
    <AionModal
      visible={visible}
      onCancel={onCancel}
      title={t('settings.gitSkill.importTitle', { defaultValue: 'Import Skills from Git' })}
      size='large'
      footer={
        <div className='flex justify-end gap-12px'>
          <Button onClick={onCancel}>{t('common.cancel', { defaultValue: 'Cancel' })}</Button>
        </div>
      }
    >
      <div className='flex flex-col gap-16px'>
        <div className='flex items-center gap-12px'>
          <Select
            placeholder={t('settings.gitSkill.selectSource', { defaultValue: 'Select a git source' })}
            options={sourceOptions}
            value={selectedSourceId || undefined}
            onChange={setSelectedSourceId}
            className='w-[300px]'
          />
          <Button type='primary' onClick={handleDiscover} loading={discovering} disabled={!selectedSourceId}>
            {t('settings.gitSkill.discover', { defaultValue: 'Discover Skills' })}
          </Button>
        </div>

        {discovering && (
          <div className='flex items-center justify-center py-40px'>
            <Spin size={30} />
            <span className='ml-12px text-t-secondary'>
              {t('settings.gitSkill.scanning', { defaultValue: 'Scanning repository...' })}
            </span>
          </div>
        )}

        {!discovering && discoveredSkills.length === 0 && selectedSourceId && (
          <Empty description={t('settings.gitSkill.noSkills', { defaultValue: 'No skills discovered yet' })} />
        )}

        {!discovering && discoveredSkills.length > 0 && (
          <div className='flex flex-col gap-8px max-h-[400px] overflow-y-auto custom-scrollbar'>
            {discoveredSkills.map((skill) => (
              <div
                key={skill.path}
                className='flex items-center justify-between p-12px bg-fill-1 rd-8px hover:bg-fill-2 transition-colors'
              >
                <div className='flex flex-col min-w-0'>
                  <span className='text-14px font-medium text-t-primary'>{skill.name}</span>
                  {skill.description && (
                    <span className='text-12px text-t-secondary truncate'>{skill.description}</span>
                  )}
                  <span className='text-11px text-t-tertiary font-mono mt-2px'>{skill.path}</span>
                </div>
                <div className='shrink-0 ml-12px'>
                  {skill.alreadyInstalled ? (
                    <span className='text-12px text-green-6 font-medium'>
                      {t('settings.gitSkill.installed', { defaultValue: 'Installed' })}
                    </span>
                  ) : (
                    <Button
                      type='primary'
                      size='small'
                      loading={installing === skill.path}
                      onClick={() => void handleInstall(skill.path)}
                    >
                      {t('common.import', { defaultValue: 'Import' })}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AionModal>
  );
};

export default GitSkillImportModal;

/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ipcBridge } from '@/common';
import { Button, Message, Modal } from '@arco-design/web-react';
import { Plus, Delete, Edit, Download } from '@icon-park/react';
import { useTranslation } from 'react-i18next';
import type { GitSkillSource } from '@/common/types/gitSkill';
import GitSkillSourceModal from './GitSkillSourceModal';
import GitSkillImportModal from './GitSkillImportModal';

interface GitSkillSourceListProps {
  sources: GitSkillSource[];
  onChange: () => void;
}

const GitSkillSourceList: React.FC<GitSkillSourceListProps> = ({ sources, onChange }) => {
  const { t } = useTranslation();
  const [showSourceModal, setShowSourceModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [editingSource, setEditingSource] = useState<GitSkillSource | null>(null);

  const handleDelete = (source: GitSkillSource) => {
    Modal.confirm({
      title: t('settings.gitSkill.deleteConfirmTitle', { defaultValue: 'Delete Git Source' }),
      content: t('settings.gitSkill.deleteConfirmContent', {
        name: source.name,
        defaultValue: `Are you sure you want to delete "${source.name}"?`,
      }),
      okButtonProps: { status: 'danger' },
      onOk: async () => {
        try {
          const result = await ipcBridge.gitSkill.source.remove.invoke({ id: source.id });
          if (result) {
            Message.success(t('settings.gitSkill.deleteSuccess', { defaultValue: 'Source deleted' }));
            onChange();
          } else {
            Message.error(t('settings.gitSkill.deleteFailed', { defaultValue: 'Failed to delete source' }));
          }
        } catch (error) {
          Message.error(t('settings.gitSkill.deleteError', { defaultValue: 'Error deleting source' }));
        }
      },
    });
  };

  const maskUrl = (url: string) => {
    try {
      const u = new URL(url);
      return `${u.protocol}//${u.hostname}${u.pathname}`;
    } catch {
      return url;
    }
  };

  return (
    <div className='px-[16px] md:px-[32px] py-32px bg-base rd-16px md:rd-24px shadow-sm border border-b-base relative overflow-hidden transition-all'>
      <div className='flex items-center justify-between mb-24px'>
        <div className='flex items-center gap-10px'>
          <span className='text-16px md:text-18px text-t-primary font-bold tracking-tight'>
            {t('settings.gitSkill.title', { defaultValue: 'Git Skill Sources' })}
          </span>
          <span className='bg-[rgba(var(--primary-6),0.08)] text-primary-6 text-12px px-10px py-2px rd-[100px] font-medium'>
            {sources.length}
          </span>
        </div>
        <div className='flex items-center gap-8px'>
          <Button
            type='primary'
            size='small'
            onClick={() => {
              setEditingSource(null);
              setShowSourceModal(true);
            }}
          >
            <Plus size={14} className='mr-4px' />
            {t('settings.gitSkill.addSource', { defaultValue: 'Add Source' })}
          </Button>
          <Button
            size='small'
            onClick={() => setShowImportModal(true)}
            disabled={sources.length === 0}
          >
            <Download size={14} className='mr-4px' />
            {t('settings.gitSkill.importSkills', { defaultValue: 'Import Skills' })}
          </Button>
        </div>
      </div>

      {sources.length === 0 ? (
        <div className='text-center text-t-secondary text-13px py-40px bg-fill-1 rd-12px border border-b-base border-dashed'>
          {t('settings.gitSkill.noSources', {
            defaultValue: 'No git sources configured. Add one to import skills from repositories.',
          })}
        </div>
      ) : (
        <div className='flex flex-col gap-8px'>
          {sources.map((source) => (
            <div
              key={source.id}
              className='flex items-center justify-between p-12px bg-fill-1 rd-8px hover:bg-fill-2 transition-colors'
            >
              <div className='flex flex-col min-w-0'>
                <span className='text-14px font-medium text-t-primary'>{source.name}</span>
                <span className='text-12px text-t-secondary font-mono truncate'>{maskUrl(source.url)}</span>
              </div>
              <div className='shrink-0 flex items-center gap-4px ml-12px'>
                <button
                  className='p-6px hover:bg-fill-2 text-t-tertiary hover:text-t-secondary rd-6px outline-none border-none cursor-pointer transition-colors bg-transparent'
                  onClick={() => {
                    setEditingSource(source);
                    setShowSourceModal(true);
                  }}
                  title={t('common.edit', { defaultValue: 'Edit' })}
                >
                  <Edit size={16} />
                </button>
                <button
                  className='p-6px hover:bg-danger-1 hover:text-danger-6 text-t-tertiary rd-6px outline-none border-none cursor-pointer transition-colors bg-transparent'
                  onClick={() => void handleDelete(source)}
                  title={t('common.delete', { defaultValue: 'Delete' })}
                >
                  <Delete size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <GitSkillSourceModal
        visible={showSourceModal}
        onCancel={() => setShowSourceModal(false)}
        onSuccess={() => {
          setShowSourceModal(false);
          onChange();
        }}
        editingSource={editingSource}
      />

      <GitSkillImportModal
        visible={showImportModal}
        onCancel={() => setShowImportModal(false)}
        onSuccess={() => {
          setShowImportModal(false);
          onChange();
        }}
        sources={sources}
      />
    </div>
  );
};

export default GitSkillSourceList;

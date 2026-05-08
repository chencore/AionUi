/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ipcBridge } from '@/common';
import { Input, Button, Form, Message } from '@arco-design/web-react';
import AionModal from '@/renderer/components/base/AionModal';
import { useTranslation } from 'react-i18next';
import type { GitSkillSource } from '@/common/types/gitSkill';

interface GitSkillSourceModalProps {
  visible: boolean;
  onCancel: () => void;
  onSuccess: () => void;
  editingSource?: GitSkillSource | null;
}

const GitSkillSourceModal: React.FC<GitSkillSourceModalProps> = ({ visible, onCancel, onSuccess, editingSource }) => {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (visible) {
      if (editingSource) {
        form.setFieldsValue({
          name: editingSource.name,
          url: editingSource.url,
          username: editingSource.username || '',
          token: editingSource.token || '',
        });
      } else {
        form.resetFields();
      }
    }
  }, [visible, editingSource, form]);

  const handleTestConnection = async () => {
    const values = await form.validate();
    setTesting(true);
    try {
      let result;
      if (editingSource) {
        result = await ipcBridge.gitSkill.source.test.invoke({ id: editingSource.id });
      } else {
        result = await ipcBridge.gitSkill.source.add.invoke({
          name: values.name,
          url: values.url,
          username: values.username || undefined,
          token: values.token || undefined,
        });
        if (result.success && result.source) {
          await ipcBridge.gitSkill.source.remove.invoke({ id: result.source.id });
        }
      }

      if (result.success) {
        Message.success(t('settings.gitSkill.testSuccess', { defaultValue: 'Connection successful' }));
      } else {
        Message.error(result.error || t('settings.gitSkill.testFailed', { defaultValue: 'Connection failed' }));
      }
    } catch (error) {
      Message.error(t('settings.gitSkill.testError', { defaultValue: 'Test error' }));
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async () => {
    const values = await form.validate();
    setLoading(true);
    try {
      let result;
      if (editingSource) {
        result = await ipcBridge.gitSkill.source.update.invoke({
          ...editingSource,
          name: values.name,
          url: values.url,
          username: values.username || undefined,
          token: values.token || undefined,
        });
      } else {
        result = await ipcBridge.gitSkill.source.add.invoke({
          name: values.name,
          url: values.url,
          username: values.username || undefined,
          token: values.token || undefined,
        });
      }

      if (result.success) {
        Message.success(
          editingSource
            ? t('settings.gitSkill.updateSuccess', { defaultValue: 'Source updated' })
            : t('settings.gitSkill.addSuccess', { defaultValue: 'Source added' })
        );
        onSuccess();
      } else {
        Message.error(result.error || t('settings.gitSkill.saveFailed', { defaultValue: 'Failed to save' }));
      }
    } catch (error) {
      Message.error(t('settings.gitSkill.saveError', { defaultValue: 'Error saving source' }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AionModal
      visible={visible}
      onCancel={onCancel}
      title={
        editingSource
          ? t('settings.gitSkill.editTitle', { defaultValue: 'Edit Git Source' })
          : t('settings.gitSkill.addTitle', { defaultValue: 'Add Git Source' })
      }
      size='medium'
      footer={
        <div className='flex justify-end gap-12px'>
          <Button onClick={handleTestConnection} loading={testing}>
            {t('settings.gitSkill.testConnection', { defaultValue: 'Test Connection' })}
          </Button>
          <Button onClick={onCancel}>{t('common.cancel', { defaultValue: 'Cancel' })}</Button>
          <Button type='primary' onClick={handleSubmit} loading={loading}>
            {t('common.save', { defaultValue: 'Save' })}
          </Button>
        </div>
      }
    >
      <Form form={form} layout='vertical'>
        <Form.Item
          label={t('settings.gitSkill.nameLabel', { defaultValue: 'Name' })}
          field='name'
          rules={[
            { required: true, message: t('settings.gitSkill.nameRequired', { defaultValue: 'Please enter a name' }) },
          ]}
        >
          <Input placeholder={t('settings.gitSkill.namePlaceholder', { defaultValue: 'e.g. Company Skills' })} />
        </Form.Item>
        <Form.Item
          label={t('settings.gitSkill.urlLabel', { defaultValue: 'Git Repository URL' })}
          field='url'
          rules={[
            { required: true, message: t('settings.gitSkill.urlRequired', { defaultValue: 'Please enter a URL' }) },
          ]}
        >
          <Input placeholder='https://host/owner/repo.git' />
        </Form.Item>
        <Form.Item
          label={t('settings.gitSkill.usernameLabel', { defaultValue: 'Username (optional)' })}
          field='username'
        >
          <Input />
        </Form.Item>
        <Form.Item
          label={t('settings.gitSkill.tokenLabel', { defaultValue: 'Token / Password (optional)' })}
          field='token'
        >
          <Input.Password />
        </Form.Item>
      </Form>
    </AionModal>
  );
};

export default GitSkillSourceModal;

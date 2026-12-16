import React, { useState } from 'react';
import { X, Check, Eye, EyeOff, RefreshCw, Server } from 'lucide-react';
import { useAgentStore, type AgentConfig } from '../../store/useAgentStore';
import './AgentDrawer.css';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const PRESETS: Record<string, Partial<AgentConfig>> = {
  backend: {
    provider: 'backend',
    endpointUrl: '/api/agent/chat',
    modelName: 'server-default',
  },
  ollama: {
    provider: 'ollama',
    endpointUrl: 'http://localhost:11434/v1',
    modelName: 'qwen2.5-coder',
  },
  lmstudio: {
    provider: 'lmstudio',
    endpointUrl: 'http://localhost:1234/v1',
    modelName: 'qwen2.5-coder-7b-instruct',
  },
  openrouter: {
    provider: 'openrouter',
    endpointUrl: 'https://openrouter.ai/api/v1',
    modelName: 'deepseek/deepseek-chat',
  },
  openai: {
    provider: 'openai',
    endpointUrl: 'https://api.openai.com/v1',
    modelName: 'gpt-4o-mini',
  },
  custom: {
    provider: 'custom',
    endpointUrl: 'http://localhost:11434/v1',
    modelName: 'custom-model',
  },
};

export const AgentSettingsModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const config = useAgentStore((s) => s.config);
  const updateConfig = useAgentStore((s) => s.updateConfig);

  const [form, setForm] = useState<AgentConfig>({ ...config });
  const [showKey, setShowKey] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testMsg, setTestMsg] = useState('');

  if (!isOpen) return null;

  const handleSelectPreset = (presetKey: string) => {
    const preset = PRESETS[presetKey];
    if (preset) {
      setForm((prev) => ({
        ...prev,
        ...preset,
      }));
      setTestStatus('idle');
      setTestMsg('');
    }
  };

  const handleTestConnection = async () => {
    setTestStatus('testing');
    setTestMsg('Connecting to endpoint...');
    try {
      const cleanUrl = form.endpointUrl.replace(/\/+$/, '');
      const testUrl =
        form.provider === 'backend' || cleanUrl.includes('/api/agent')
          ? '/api/agent/status'
          : cleanUrl.endsWith('/v1')
            ? `${cleanUrl}/models`
            : `${cleanUrl}/v1/models`;

      const headers: Record<string, string> = {};
      if (form.apiKey) {
        headers['Authorization'] = `Bearer ${form.apiKey}`;
      }

      const res = await fetch(testUrl, { headers });
      if (res.ok) {
        if (form.provider === 'backend' || cleanUrl.includes('/api/agent')) {
          const info = await res.json().catch(() => null);
          if (info?.needsApiKey) {
            setTestStatus('error');
            setTestMsg(
              `Backend is online but ${info.provider} has no API key configured on the server.`,
            );
            return;
          }
          setTestStatus('success');
          setTestMsg(
            info
              ? `Backend online — using ${info.provider} (${info.model}) at ${info.baseUrl}.`
              : 'Backend responded with HTTP 200.',
          );
          return;
        }
        setTestStatus('success');
        setTestMsg('Connection successful! Endpoint responded with HTTP 200.');
      } else {
        setTestStatus('error');
        setTestMsg(`Endpoint reachable but returned HTTP ${res.status}.`);
      }
    } catch (err: any) {
      setTestStatus('error');
      setTestMsg(`Connection failed: ${err?.message || String(err)}`);
    }
  };

  const handleSave = () => {
    updateConfig(form);
    onClose();
  };

  return (
    <div className="agent-modal-backdrop" onClick={onClose}>
      <div className="agent-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="agent-modal-header">
          <div className="agent-modal-title">
            <Server size={16} style={{ color: 'var(--color-action-primary)' }} />
            <span>AI Copilot Settings</span>
          </div>
          <button className="agent-header-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="agent-modal-body">
          {/* Preset Buttons */}
          <div className="agent-field">
            <label className="agent-field-label">Provider Preset</label>
            <div className="agent-preset-row">
              {['backend', 'ollama', 'lmstudio', 'openrouter', 'openai', 'custom'].map((key) => {
                const isSelected = form.provider === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`agent-preset-btn${isSelected ? ' active' : ''}`}
                    onClick={() => handleSelectPreset(key)}
                  >
                    {key === 'backend' && 'AICDE Backend'}
                    {key === 'ollama' && 'Ollama (Local)'}
                    {key === 'lmstudio' && 'LM Studio'}
                    {key === 'openrouter' && 'OpenRouter'}
                    {key === 'openai' && 'OpenAI'}
                    {key === 'custom' && 'Custom'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Endpoint URL */}
          <div className="agent-field">
            <label className="agent-field-label">API Base URL</label>
            <input
              type="text"
              value={form.endpointUrl}
              onChange={(e) => setForm({ ...form, endpointUrl: e.target.value })}
              placeholder="e.g. http://localhost:11434/v1"
              className="agent-field-input"
            />
            <span className="agent-field-hint">
              OpenAI-compatible /chat/completions base endpoint
            </span>
          </div>

          {/* Model Name */}
          <div className="agent-field">
            <label className="agent-field-label">Model Name</label>
            <input
              type="text"
              value={form.modelName}
              onChange={(e) => setForm({ ...form, modelName: e.target.value })}
              placeholder="e.g. qwen2.5-coder, llama3.1, gpt-4o"
              className="agent-field-input"
            />
            <span className="agent-field-hint">Recommended: qwen2.5-coder, deepseek-chat</span>
          </div>

          {/* API Key */}
          <div className="agent-field">
            <label className="agent-field-label">
              API Key (Optional for local Ollama/LM Studio)
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type={showKey ? 'text' : 'password'}
                value={form.apiKey}
                onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                placeholder="sk-..."
                className="agent-field-input"
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="agent-preset-btn"
                onClick={() => setShowKey(!showKey)}
                title={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {/* Test Connection */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              className="agent-preset-btn"
              style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={handleTestConnection}
              disabled={testStatus === 'testing'}
            >
              <RefreshCw
                size={13}
                style={{ animation: testStatus === 'testing' ? 'spin 1s linear infinite' : 'none' }}
              />
              Test Connection
            </button>
            {testMsg && (
              <span
                style={{
                  fontSize: 12,
                  color:
                    testStatus === 'success'
                      ? 'var(--color-feedback-success, #22c55e)'
                      : 'var(--color-feedback-error, #ef4444)',
                }}
              >
                {testMsg}
              </span>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="agent-modal-footer">
          <button className="agent-btn-cancel" onClick={onClose}>
            Cancel
          </button>
          <button className="agent-btn-save" onClick={handleSave}>
            <Check size={14} />
            Save Configuration
          </button>
        </div>
      </div>
    </div>
  );
};

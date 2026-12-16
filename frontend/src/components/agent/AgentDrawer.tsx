import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  X,
  Trash2,
  Settings,
  Send,
  Square,
} from 'lucide-react';
import { useAgentStore } from '../../store/useAgentStore';
import { AgentMessageList } from './AgentMessageList';
import { AgentSettingsModal } from './AgentSettingsModal';
import './AgentDrawer.css';

export const AgentDrawer: React.FC = () => {
  const isOpen = useAgentStore((s) => s.isOpen);
  const setOpen = useAgentStore((s) => s.setOpen);
  const isSettingsOpen = useAgentStore((s) => s.isSettingsOpen);
  const setSettingsOpen = useAgentStore((s) => s.setSettingsOpen);
  const messages = useAgentStore((s) => s.messages);
  const isGenerating = useAgentStore((s) => s.isGenerating);
  const activeStatus = useAgentStore((s) => s.activeStatus);
  const config = useAgentStore((s) => s.config);
  const sendMessage = useAgentStore((s) => s.sendMessage);
  const abort = useAgentStore((s) => s.abort);
  const clearMessages = useAgentStore((s) => s.clearMessages);

  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || isGenerating) return;
    sendMessage(input);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <>
      <div className="agent-drawer">
        {/* Header */}
        <div className="agent-header">
          <div className="agent-header-left">
            <div className="agent-badge-icon">
              <Bot size={16} />
            </div>
            <div>
              <div className="agent-title-row">
                <span className="agent-title">AICDE Copilot</span>
                <span className="agent-model-tag">{config.modelName}</span>
              </div>
              <div className="agent-status-row">
                <span className={`agent-status-dot${isGenerating ? ' generating' : ''}`} />
                <span className="agent-status-text">{activeStatus}</span>
              </div>
            </div>
          </div>

          <div className="agent-header-actions">
            <button
              className="agent-header-btn"
              onClick={clearMessages}
              title="Clear conversation"
            >
              <Trash2 size={15} />
            </button>
            <button
              className="agent-header-btn"
              onClick={() => setSettingsOpen(true)}
              title="LLM Settings & Provider"
            >
              <Settings size={15} />
            </button>
            <button
              className="agent-header-btn"
              onClick={() => setOpen(false)}
              title="Close Copilot (Esc)"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Messages */}
        <AgentMessageList messages={messages} isGenerating={isGenerating} />

        {/* Input Bar */}
        <div className="agent-input-area">
          <form onSubmit={handleSubmit} className="agent-input-form">
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask Copilot to build circuits, write code, or fix errors..."
              className="agent-textarea"
            />
            <div className="agent-input-controls">
              <span className="agent-hint">Shift+Enter for new line</span>
              {isGenerating ? (
                <button
                  type="button"
                  onClick={abort}
                  className="agent-stop-btn"
                  title="Stop generation"
                >
                  <Square size={13} />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="agent-send-btn"
                  title="Send message"
                >
                  <Send size={13} />
                  <span>Send</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Settings Modal */}
      <AgentSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </>
  );
};

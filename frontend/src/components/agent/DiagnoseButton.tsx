import React from 'react';
import { Bot } from 'lucide-react';
import { useAgentStore } from '../../store/useAgentStore';
import './AgentDrawer.css';

export const DiagnoseButton: React.FC = () => {
  const diagnoseError = useAgentStore((s) => s.diagnoseError);
  const isGenerating = useAgentStore((s) => s.isGenerating);

  return (
    <button
      onClick={() => diagnoseError()}
      disabled={isGenerating}
      title="Diagnose and auto-fix this compilation error with AI"
      className="agent-diagnose-btn"
    >
      <Bot size={13} style={{ color: 'var(--color-feedback-error)' }} />
      <span>Diagnose with AI</span>
    </button>
  );
};

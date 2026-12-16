import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, User, Brain, ChevronDown, ChevronRight } from 'lucide-react';
import { AgentToolProgress } from './AgentToolProgress';
import type { AgentChatMessage } from '../../store/useAgentStore';
import './AgentDrawer.css';

interface Props {
  messages: AgentChatMessage[];
  isGenerating: boolean;
}

const ThinkingBlock: React.FC<{ thinking: string }> = ({ thinking }) => {
  const [open, setOpen] = useState(false);
  if (!thinking) return null;

  return (
    <div className="agent-thinking">
      <button
        className="agent-thinking-header"
        onClick={() => setOpen(!open)}
        title="View model thought process"
      >
        <Brain size={13} style={{ color: 'var(--color-action-primary)' }} />
        <span style={{ flex: 1, fontWeight: 500 }}>Thought process</span>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>
      {open && <div className="agent-thinking-body">{thinking}</div>}
    </div>
  );
};

const MarkdownBlock: React.FC<{ text: string }> = ({ text }) => (
  <div className="agent-markdown">
    <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
  </div>
);

export const AgentMessageList: React.FC<Props> = ({ messages, isGenerating }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isGenerating]);

  return (
    <div ref={scrollRef} className="agent-messages-container">
      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        return (
          <div key={msg.id} className={`agent-msg-wrapper ${isUser ? 'user' : 'assistant'}`}>
            <div className="agent-avatar-row">
              {isUser ? (
                <div className="agent-user-avatar">
                  <User size={12} />
                </div>
              ) : (
                <div className="agent-bot-avatar">
                  <Bot size={12} />
                </div>
              )}
              <span className="agent-author-label">{isUser ? 'You' : 'AICDE Copilot'}</span>
            </div>

            <div className={`agent-bubble ${isUser ? 'user' : 'assistant'}`}>
              {msg.thinking && <ThinkingBlock thinking={msg.thinking} />}

              {msg.parts && msg.parts.length > 0 ? (
                msg.parts.map((part, index) => {
                  if (part.type === 'text') {
                    return part.text.trim() ? (
                      <MarkdownBlock key={`${msg.id}-text-${index}`} text={part.text} />
                    ) : null;
                  }
                  const tool = msg.toolHistory?.find((t) => t.id === part.toolId);
                  return tool ? (
                    <AgentToolProgress key={`${msg.id}-tool-${part.toolId}`} tools={[tool]} />
                  ) : null;
                })
              ) : (
                <>
                  {msg.toolHistory && msg.toolHistory.length > 0 && (
                    <AgentToolProgress tools={msg.toolHistory} />
                  )}
                  {msg.content ? <MarkdownBlock text={msg.content} /> : null}
                </>
              )}

              {isGenerating &&
                !isUser &&
                (!msg.parts?.length
                  ? !msg.content
                  : msg.parts[msg.parts.length - 1]?.type === 'tool') && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 0' }}>
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: 'var(--color-action-primary)',
                        display: 'inline-block',
                        animation: 'agent-pulse 1.2s infinite ease-in-out',
                      }}
                    />
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: 'var(--color-action-primary)',
                        display: 'inline-block',
                        animation: 'agent-pulse 1.2s infinite ease-in-out',
                        animationDelay: '0.2s',
                      }}
                    />
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: 'var(--color-action-primary)',
                        display: 'inline-block',
                        animation: 'agent-pulse 1.2s infinite ease-in-out',
                        animationDelay: '0.4s',
                      }}
                    />
                  </div>
                )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/**
 * AI Agent State Management Store
 *
 * Manages chat session, streaming tokens, multi-turn tool progress,
 * and user provider configurations with localStorage persistence.
 */

import { create } from 'zustand';
import { runAgentConversation, SYSTEM_PROMPT, type LLMMessage } from '../services/agent/llmEngine';
import { useCompileLogsStore } from './useCompileLogsStore';
import { useEditorStore } from './useEditorStore';

export interface ToolHistoryItem {
  id: string;
  name: string;
  args: Record<string, any>;
  result?: any;
  status: 'running' | 'success' | 'error';
  timestamp: number;
}

/** Ordered pieces of an assistant message. Tools execute between text chunks,
 *  so rendering `toolHistory` first and all text afterwards put every tool
 *  badge at the top and every sentence at the bottom — not what happened. */
export type AgentMessagePart = { type: 'text'; text: string } | { type: 'tool'; toolId: string };

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  thinking?: string;
  toolHistory?: ToolHistoryItem[];
  /** Chronological text/tool ordering for the transcript. */
  parts?: AgentMessagePart[];
  timestamp: number;
}

export interface AgentConfig {
  provider: 'backend' | 'ollama' | 'lmstudio' | 'openai' | 'openrouter' | 'custom';
  endpointUrl: string;
  modelName: string;
  apiKey: string;
}

interface AgentStoreState {
  isOpen: boolean;
  isSettingsOpen: boolean;
  isGenerating: boolean;
  activeStatus: string;
  config: AgentConfig;
  messages: AgentChatMessage[];
  toolHistory: ToolHistoryItem[];

  // Actions
  toggleOpen: () => void;
  setOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  updateConfig: (patch: Partial<AgentConfig>) => void;
  clearMessages: () => void;
  abort: () => void;
  sendMessage: (prompt: string) => Promise<void>;
  diagnoseError: (contextError?: string) => Promise<void>;
}

const STORAGE_KEY = 'aicde_agent_config';

const DEFAULT_CONFIG: AgentConfig = {
  provider: 'backend',
  endpointUrl: '/api/agent/chat',
  modelName: 'server-default',
  apiKey: '',
};

function loadStoredConfig(): AgentConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    // fallback
  }
  return DEFAULT_CONFIG;
}

let activeAbortController: AbortController | null = null;

export const useAgentStore = create<AgentStoreState>((set, get) => ({
  isOpen: false,
  isSettingsOpen: false,
  isGenerating: false,
  activeStatus: 'Ready',
  config: loadStoredConfig(),
  messages: [
    {
      id: 'welcome-1',
      role: 'assistant',
      content: "Hey! I'm your AI agent. How can I help you today?",
      timestamp: Date.now(),
    },
  ],
  toolHistory: [],

  toggleOpen: () => set((s) => ({ isOpen: !s.isOpen })),
  setOpen: (open) => set({ isOpen: open }),
  setSettingsOpen: (open) => set({ isSettingsOpen: open }),

  updateConfig: (patch) => {
    set((s) => {
      const next = { ...s.config, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return { config: next };
    });
  },

  clearMessages: () => {
    set({
      messages: [
        {
          id: `welcome-${Date.now()}`,
          role: 'assistant',
          content: 'Hey! How can I help you today?',
          timestamp: Date.now(),
        },
      ],
      toolHistory: [],
      activeStatus: 'Ready',
    });
  },

  abort: () => {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    set({ isGenerating: false, activeStatus: 'Cancelled' });
  },

  sendMessage: async (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed || get().isGenerating) return;

    const userMsg: AgentChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };

    const assistantMsgId = `asst-${Date.now()}`;
    const assistantMsg: AgentChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      thinking: '',
      toolHistory: [],
      parts: [],
      timestamp: Date.now(),
    };

    set((s) => ({
      messages: [...s.messages, userMsg, assistantMsg],
      isGenerating: true,
      activeStatus: 'Connecting...',
    }));

    activeAbortController = new AbortController();

    // Tool failures are collected here so the final bubble cannot claim
    // everything worked when a tool actually failed. The old UI only showed a
    // tiny red icon, so the agent's "Done!" looked believable.
    const toolIssues: string[] = [];

    // Prepare LLM message history
    const llmMessages: LLMMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...get()
        .messages.filter((m) => m.id !== assistantMsgId)
        .map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
    ];

    try {
      await runAgentConversation(
        llmMessages,
        get().config,
        {
          onToken: (token, thinkingToken) => {
            set((s) => ({
              messages: s.messages.map((m) => {
                if (m.id !== assistantMsgId) return m;
                const parts = [...(m.parts || [])];
                if (token) {
                  const last = parts[parts.length - 1];
                  if (last && last.type === 'text') {
                    parts[parts.length - 1] = { type: 'text', text: last.text + token };
                  } else {
                    parts.push({ type: 'text', text: token });
                  }
                }
                return {
                  ...m,
                  content: m.content + token,
                  thinking: m.thinking + (thinkingToken || ''),
                  parts,
                };
              }),
            }));
          },
          onToolStart: (toolName, args) => {
            const toolItem: ToolHistoryItem = {
              id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              name: toolName,
              args,
              status: 'running',
              timestamp: Date.now(),
            };
            set((s) => ({
              toolHistory: [...s.toolHistory, toolItem],
              messages: s.messages.map((m) => {
                if (m.id !== assistantMsgId) return m;
                return {
                  ...m,
                  toolHistory: [...(m.toolHistory || []), toolItem],
                  parts: [...(m.parts || []), { type: 'tool' as const, toolId: toolItem.id }],
                };
              }),
            }));
          },
          onToolEnd: (toolName, _args, result) => {
            const isError = result?.success === false || !!result?.error;
            if (isError) {
              const detail = String(result?.error ?? result?.message ?? 'failed');
              toolIssues.push(`${toolName}: ${detail.slice(0, 300)}`);
            }
            set((s) => ({
              toolHistory: s.toolHistory.map((t) =>
                t.name === toolName && t.status === 'running'
                  ? { ...t, result, status: isError ? 'error' : 'success' }
                  : t,
              ),
              messages: s.messages.map((m) => {
                if (m.id !== assistantMsgId) return m;
                return {
                  ...m,
                  toolHistory: (m.toolHistory || []).map((t) =>
                    t.name === toolName && t.status === 'running'
                      ? { ...t, result, status: isError ? 'error' : 'success' }
                      : t,
                  ),
                };
              }),
            }));
          },
          onStatusChange: (status) => set({ activeStatus: status }),
        },
        activeAbortController.signal,
      );

      set((s) => ({
        messages: s.messages.map((m) => {
          if (m.id !== assistantMsgId) return m;
          let suffix = '';
          if (toolIssues.length > 0) {
            suffix +=
              '\n\n---\n**⚠️ Some Copilot actions failed**\n' +
              toolIssues.map((issue) => `- \`${issue}\``).join('\n');
          }
          if (!(m.content + suffix).trim()) {
            suffix +=
              '⚠️ The Copilot finished without a response. Check Copilot settings ' +
              '(provider, endpoint, model) and try again.';
          }

          const parts = [...(m.parts || [])];
          if (suffix) {
            const last = parts[parts.length - 1];
            if (last && last.type === 'text') {
              parts[parts.length - 1] = { type: 'text', text: last.text + suffix };
            } else {
              parts.push({ type: 'text', text: suffix });
            }
          }
          return { ...m, content: m.content + suffix, parts };
        }),
      }));
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        // User aborted intentionally
      } else {
        const errorMsg = `\n\n⚠️ **Error:** ${err?.message || String(err)}`;
        set((s) => ({
          messages: s.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, content: m.content + errorMsg } : m,
          ),
        }));
      }
    } finally {
      activeAbortController = null;
      set({ isGenerating: false, activeStatus: 'Ready' });
    }
  },

  diagnoseError: async (contextError?: string) => {
    // Open panel
    set({ isOpen: true });

    const logs = useCompileLogsStore.getState().logs;
    const errorLogs = logs
      .filter((l) => l.type === 'error')
      .map((l) => l.message)
      .join('\n');

    const files = useEditorStore.getState().files;
    const sketch = files.find((f) => f.name.endsWith('.ino') || f.name.endsWith('.py'));

    const diagPrompt = `The microcontroller firmware failed to compile with the following error output:

\`\`\`
${contextError || errorLogs || 'Unknown compilation error'}
\`\`\`

Current source file (${sketch?.name || 'sketch.ino'}):
\`\`\`cpp
${sketch?.content || '// No source content found'}
\`\`\`

Please diagnose this issue, fix the code by updating the file using \`write_sketch_file\`, and then re-compile with \`compile_and_check\`.`;

    await get().sendMessage(diagPrompt);
  },
}));

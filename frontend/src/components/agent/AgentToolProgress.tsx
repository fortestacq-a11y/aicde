import React from 'react';
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  Cpu,
  Wrench,
  Cable,
  FileCode,
  Play,
  Trash2,
} from 'lucide-react';
import type { ToolHistoryItem } from '../../store/useAgentStore';
import './AgentDrawer.css';

interface Props {
  tools: ToolHistoryItem[];
}

function getToolIcon(name: string) {
  switch (name) {
    case 'set_board':
      return <Cpu size={14} style={{ color: 'var(--color-action-primary)' }} />;
    case 'add_component':
    case 'remove_component':
    case 'update_component_property':
      return <Wrench size={14} style={{ color: 'var(--color-action-primary)' }} />;
    case 'clear_canvas':
      return <Trash2 size={14} style={{ color: 'var(--color-feedback-error, #ef4444)' }} />;
    case 'add_wire':
    case 'remove_wire':
      return <Cable size={14} style={{ color: 'var(--color-feedback-warning, #d97706)' }} />;
    case 'write_sketch_file':
      return <FileCode size={14} style={{ color: 'var(--color-feedback-success, #16a34a)' }} />;
    case 'compile_and_check':
    case 'control_simulation':
      return <Play size={14} style={{ color: 'var(--color-action-primary)' }} />;
    default:
      return <Wrench size={14} style={{ color: 'var(--wb-10)' }} />;
  }
}

function formatToolDescription(item: ToolHistoryItem): string {
  const { name, args, result } = item;
  switch (name) {
    case 'set_board':
      return `Board: ${args.boardKind || args.board || 'arduino-uno'}`;
    case 'add_component': {
      const part = args.metadataId || args.type || args.id || args.name || 'component';
      return `Add Part: ${part.replace(/^(wokwi|aicde)-/, '')}`;
    }
    case 'remove_component':
      return `Remove Part: ${args.componentId || args.id}`;
    case 'clear_canvas':
      return 'Clear Canvas';
    case 'update_component_property':
      return `Set ${args.property || args.key} = ${JSON.stringify(args.value)}`;
    case 'add_wire': {
      const fromP = args.from_pin || args.fromPin || args.from?.pinName || args.from?.pin || '?';
      const toP = args.to_pin || args.toPin || args.to?.pinName || args.to?.pin || '?';
      const fromC = args.from_component || args.fromComponent || args.from?.componentId || '';
      const toC = args.to_component || args.toComponent || args.to?.componentId || '';
      return `Wire: ${fromC ? `${fromC}:` : ''}${fromP} ➔ ${toC ? `${toC}:` : ''}${toP} (${args.color || 'auto'})`;
    }
    case 'remove_wire':
      return `Remove Wire: ${args.wireId}`;
    case 'write_sketch_file':
      return `Write File: ${args.name || args.filename || 'sketch.ino'}`;
    case 'compile_and_check':
      return result?.success
        ? `Compile: Succeeded ✓`
        : result?.error
          ? `Compile Error: ${result.error.slice(0, 40)}`
          : 'Compiling sketch...';
    case 'control_simulation':
      return `Simulation: ${args.action}`;
    case 'read_serial_logs':
      return 'Inspect Serial Output';
    case 'list_available_components':
      return `Search Parts: ${args.query || args.category || 'all'}`;
    default:
      return name;
  }
}

export const AgentToolProgress: React.FC<Props> = ({ tools }) => {
  if (!tools || tools.length === 0) return null;

  return (
    <div className="agent-tool-list">
      {tools.map((tool) => (
        <div key={tool.id} className={`agent-tool-badge ${tool.status}`}>
          <div className="agent-tool-row">
            <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
              {getToolIcon(tool.name)}
            </div>
            <span className="agent-tool-desc">{formatToolDescription(tool)}</span>
            <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
              {tool.status === 'running' && (
                <Loader2
                  size={13}
                  style={{
                    animation: 'spin 1s linear infinite',
                    color: 'var(--color-action-primary)',
                  }}
                />
              )}
              {tool.status === 'success' && (
                <CheckCircle2
                  size={13}
                  style={{ color: 'var(--color-feedback-success, #22c55e)' }}
                />
              )}
              {tool.status === 'error' && (
                <AlertCircle size={13} style={{ color: 'var(--color-feedback-error, #ef4444)' }} />
              )}
            </div>
          </div>
          {tool.status === 'error' && (
            <div className="agent-tool-error">
              {String(tool.result?.error || tool.result?.message || 'Action failed.')}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

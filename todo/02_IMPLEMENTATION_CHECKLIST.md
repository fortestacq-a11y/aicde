# AICDE Native AI Agent — Implementation Checklist

## Phase 1: Agent State Management
- [ ] Create `frontend/src/store/useAgentStore.ts`:
  - [ ] Provider configuration (`provider`, `endpointUrl`, `modelName`, `apiKey`)
  - [ ] Chat & session state (`isOpen`, `mode`, `messages[]`, `isGenerating`, `activeStep`)
  - [ ] Tool execution history tracking (`toolExecutionHistory[]`)
  - [ ] Actions: `sendMessage()`, `abortGeneration()`, `clearHistory()`, `setProviderConfig()`, `toggleOpen()`
  - [ ] LocalStorage persistence for endpoint and model preferences

## Phase 2: Client Tool Registry & Circuit Layout
- [ ] Create `frontend/src/services/agent/circuitLayout.ts`:
  - [ ] Automatic coordinate positioning for boards and components
  - [ ] Collision avoidance and grid layout heuristics
- [ ] Create `frontend/src/services/agent/tools.ts`:
  - [ ] JSON Schema definitions for OpenAI function calling
  - [ ] Handler `set_board(boardKind, x, y)`
  - [ ] Handler `add_component(metadataId, properties, x, y)`
  - [ ] Handler `remove_component(componentId)`
  - [ ] Handler `update_component_property(componentId, properties)`
  - [ ] Handler `add_wire(from: { id, pin }, to: { id, pin }, color)` with pin coordinate resolver
  - [ ] Handler `remove_wire(wireId)`
  - [ ] Handler `write_sketch_file(name, content)`
  - [ ] Handler `read_workspace()` (returns code, components, wires, board)
  - [ ] Handler `compile_and_check()`
  - [ ] Handler `control_simulation(action)`
  - [ ] Handler `read_serial_logs()`

## Phase 3: Browser-Native Streaming LLM Engine
- [ ] Create `frontend/src/services/agent/llmEngine.ts`:
  - [ ] Zero-dependency `fetch()` with `ReadableStreamDefaultReader`
  - [ ] Server-Sent Events (`data: ...`) parser
  - [ ] Incremental token streamer for markdown rendering
  - [ ] Tool call parser with delta argument assembly
  - [ ] Recursive multi-turn autonomous execution loop (max 10 turns)
  - [ ] Context pruning & system prompt generation with component catalog

## Phase 4: UI Components & Drawer
- [ ] Create `frontend/src/components/agent/AgentDrawer.tsx`:
  - [ ] Collapsible right-docked drawer
  - [ ] Header with status, clear button, settings gear, close button
- [ ] Create `frontend/src/components/agent/AgentMessageList.tsx`:
  - [ ] Chat message bubbles with `react-markdown` and code syntax highlighting
  - [ ] Thinking accordion / collapsible block for reasoning models
- [ ] Create `frontend/src/components/agent/AgentToolProgress.tsx`:
  - [ ] Live visual badges for components placed, wires connected, compile status
- [ ] Create `frontend/src/components/agent/AgentSettingsModal.tsx`:
  - [ ] Endpoint URL input (with presets for Ollama, LM Studio, vLLM, OpenRouter)
  - [ ] Model selector and API key field
- [ ] Create `frontend/src/components/agent/DiagnoseButton.tsx`:
  - [ ] One-click trigger in compiler error console

## Phase 5: Seam Mounting & End-to-End Verification
- [ ] Mount `<AgentDrawer />` into `data-aicde-slot="agent-chat"` in `frontend/src/pages/EditorPage.tsx:818`
- [ ] Add AI Agent toggle button in `frontend/src/components/layout/AppHeader.tsx` / `EditorToolbar.tsx`
- [ ] Mount `<DiagnoseButton />` into `data-aicde-slot="compile-console-actions"` in `frontend/src/components/editor/CompilationConsole.tsx:128`
- [ ] Verification: Test prompt-to-circuit generation (Blink LED on Arduino Uno)
- [ ] Verification: Test auto-fix loop on compilation errors
- [ ] Verification: Test serial monitor observation
- [ ] TypeScript check and production build verification

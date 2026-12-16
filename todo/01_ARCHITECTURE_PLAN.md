# AICDE Native AI Agent — Architectural Plan

## 1. System Architecture Layers

```
┌─────────────────────────────────────────────────────────────┐
│                       User Interface                        │
│  ┌──────────────────────────────┐  ┌─────────────────────┐  │
│  │ <AgentDrawer />              │  │ <DiagnoseButton />  │  │
│  │ (Chat, Tool Badges, Settings)│  │ (Console Auto-Fix)  │  │
│  └──────────────┬───────────────┘  └──────────┬──────────┘  │
└─────────────────┼─────────────────────────────┼─────────────┘
                  │                             │
                  ▼                             ▼
┌─────────────────────────────────────────────────────────────┐
│             Agent State Store (useAgentStore)               │
│ - Messages, Active Tool Step, History, Config (Ollama/OpenAI)│
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│          Native Streaming Engine (llmEngine.ts)             │
│ - Native fetch() + ReadableStreamDefaultReader              │
│ - Multi-Turn Autonomous Tool Loop (Max 10 turns)            │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│           Client Tool Registry (tools.ts)                   │
│ ┌──────────────────────┐  ┌──────────────────────────────┐  │
│ │ Circuit Construction │  │ Firmware & Compilation       │  │
│ │ - set_board          │  │ - write_sketch_file          │  │
│ │ - add_component      │  │ - read_workspace             │  │
│ │ - add_wire           │  │ - compile_and_check          │  │
│ │ - remove_component   │  │ - control_simulation         │  │
│ └──────────┬───────────┘  └──────────────┬───────────────┘  │
│            │                             │                  │
│            ▼                             ▼                  │
│ ┌──────────────────────┐  ┌──────────────────────────────┐  │
│ │ Layout & Pin Resolver│  │ Compiler & Runtime Tap       │  │
│ │ - circuitLayout.ts   │  │ - compileCode() API          │  │
│ │ - pinPositionCalc.ts │  │ - serialTap capture          │  │
│ └──────────────────────┘  └──────────────────────────────┘  │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                   AICDE Simulator Core                     │
│   useSimulatorStore   │   useEditorStore   │   AVRSimulator │
└─────────────────────────────────────────────────────────────┘
```

## 2. Autonomous Multi-Turn Execution Loop
1. **User Input** submitted to `useAgentStore.sendMessage()`.
2. **Stream Request** sent to LLM endpoint (Ollama, LM Studio, vLLM, or OpenAI-compatible).
3. **SSE Chunk Parsing**:
   - Accumulates content tokens and streams them to the UI chat bubble in real-time.
   - Accumulates `tool_calls` structures.
4. **Tool Execution Phase**:
   - Dispatches each tool call to client handlers in `tools.ts`.
   - Modifies `useSimulatorStore` (components, wires) and `useEditorStore` (files).
   - Generates visual execution feedback in UI (`AgentToolProgress`).
5. **Tool Result Loopback**:
   - Formats tool results as `{ role: 'tool', tool_call_id, content }`.
   - Appends to context and recurses to the LLM.
   - Repeats until model completes generation with final text summary or max recursion limit (10).

## 3. Auto-Layout Engine (`circuitLayout.ts`)
- Prevents components from overlapping or placing on top of the microcontroller board.
- **Board Placement**: Default center-left anchor `(100, 100)`.
- **Component Grid**:
  - Vertical columns to the right of the board `(x = 520, y = 100 + i * 140)`.
  - Secondary column for passive support components (resistors, caps).
- **Pin Resolution**:
  - Leverages Web Component `element.pinInfo` and `pinPositionCalculator.ts`.
  - Ensures wire endpoints snap to actual pin tips rather than corner `(0, 0)`.

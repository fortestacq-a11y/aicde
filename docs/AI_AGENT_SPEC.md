# AICDE Native AI Agent Architecture & Implementation Spec

## 1. Strict Constraints & Operating Rules

> **Rule change (2026-10-01):** server-side dependencies are now permitted.
> The blanket "install nothing" rule applies to the **frontend bundle only** —
> see `docs/AI_AGENT_DEPS.md` for the full ruleset and the running install log.

### ⛔ What NOT to Do (frontend)
1. **NO New Frontend Dependencies**: Do NOT run `npm install` / `yarn add` in `frontend/`, and do NOT add new runtime or dev packages to `frontend/package.json`. The shipped bundle must stay on the packages already in tree.
2. **NO Web API SDK Bloat**: Do not reach for an LLM SDK. Use native browser `fetch` (with a `ReadableStream` parser) for streaming completions (Ollama, LM Studio, OpenAI-compatible, vLLM).
3. **NO Server-Side Simulation Hack**: Do not run AVR/RP2040 emulation inside the Python backend. Emulation stays 100% client-side (`avr8js`, `rp2040js`, `SpiceEngine`).
4. **NO Direct DOM Hacks for Components**: Never render components as bare React SVGs without Web Component backing. Register them through `useSimulatorStore.recordAddComponent()` / `recordAddWire()`.

### ✅ What TO Do
1. **Backend (`backend/`)**: New Python packages MAY be added to `backend/requirements.txt` when the agent genuinely needs server-side capability. Every one of them must be recorded in `docs/AI_AGENT_DEPS.md` with: package, version, why it is needed, and which module imports it. This file is updated in the same commit as the install.
2. **Container Runtime**: For any isolated environment, sandbox, or extra service, use **Podman** exclusively (never Docker).
3. **Frontend — stick to in-tree packages**:
   - State: `zustand`
   - Icons: `lucide-react`
   - Markdown: `react-markdown`, `remark-gfm`, `react-syntax-highlighter`
   - Editor: `@monaco-editor/react`, `monaco-editor`
   - HTTP: native `fetch`
4. **Mount into Established Seams**:
   - Chat Drawer: `data-aicde-slot="agent-chat"` in `frontend/src/pages/EditorPage.tsx:818`
   - Diagnose Button: `data-aicde-slot="compile-console-actions"` in `frontend/src/components/editor/CompilationConsole.tsx:128`
   - Telemetry & Logs: `useCompileLogsStore` and `serialTap` in `frontend/src/store/`

---

## 2. End-to-End Autonomous Agent Capabilities

The AI Agent will execute an end-to-end autonomous loop:
```
User Prompt ("Build a traffic light on Arduino Uno with 3 LEDs and button")
    │
    ▼
1. Planning & Tool Call Generation (LLM)
    │
    ▼
2. Circuit Construction:
    ├── add_board(boardKind: 'arduino-uno', x, y)
    ├── add_component(metadataId: 'wokwi-led', x, y, properties: { color: 'red' })
    ├── add_component(metadataId: 'wokwi-resistor', properties: { value: '220' })
    └── add_wire(from: { componentId, pinName }, to: { componentId, pinName }, color)
    │
    ▼
3. Firmware Code Generation:
    └── write_file(name: 'sketch.ino', content: '...')
    │
    ▼
4. Compilation & Verification:
    └── compile_project() ──► checks arduino-cli via backend
    │
    ├── [If Compilation Error]:
    │     Reads compiler diagnostics from useCompileLogsStore
    │     Auto-fixes sketch.ino and re-compiles
    │
    ▼
5. Simulation & Run:
    └── start_simulation()
    │
    ▼
6. Active Observation & Debugging:
    ├── Read Serial Monitor stream via serialTap
    ├── Inspect pin logic levels
    └── Adjust code/circuit if unexpected behavior is detected
```

---

## 3. Component & Metadata Translation Layer

The LLM will work with standard component names, which map directly to AICDE's internal `metadataId` and property schema:

| Common Name | AICDE `metadataId` | Default Properties | Available Pins |
|---|---|---|---|
| Red / Green / Blue LED | `wokwi-led` | `{ color: 'red' }` | `A` (Anode), `C` (Cathode) |
| Resistor | `wokwi-resistor` | `{ value: '220' }` | `1`, `2` |
| Push Button | `wokwi-pushbutton` | `{ color: 'green' }` | `1.l`, `2.l`, `1.r`, `2.r` |
| Passive Buzzer | `wokwi-buzzer` | `{}` | `1`, `2` |
| Servo Motor | `wokwi-servo` | `{}` | `GND`, `PWM`, `V+` |
| I2C 1602 LCD | `wokwi-lcd1602` | `{ pins: 'i2c' }` | `GND`, `VCC`, `SDA`, `SCL` |
| SSD1306 OLED (I2C) | `aicde-ssd1306-i2c-4pin` | `{}` | `GND`, `VCC`, `SCL`, `SDA` |
| Potentiometer | `wokwi-potentiometer` | `{}` | `GND`, `SIG`, `VCC` |
| DHT22 Temp/Humidity | `wokwi-dht22` | `{}` | `VCC`, `SDA`, `NC`, `GND` |
| Ultrasonic Sensor | `wokwi-hc-sr04` | `{}` | `VCC`, `TRIG`, `ECHO`, `GND` |
| NeoPixel Ring/Bar | `wokwi-neopixel` | `{ pixels: 16 }` | `VSS`, `DIN`, `VDD`, `DOUT` |

---

## 4. Architectural Layers to Implement

### Layer 1: Agent State Management (`frontend/src/store/useAgentStore.ts`)
- **State**:
  - `isOpen: boolean` (toggles drawer)
  - `mode: 'agent' | 'chat' | 'tutor'`
  - `provider: 'ollama' | 'openai-compatible' | 'custom'`
  - `endpointUrl: string` (default: `http://localhost:11434/v1` or custom)
  - `modelName: string` (e.g., `qwen2.5-coder`, `llama3.1`, `deepseek-r1`, `gpt-4o`)
  - `apiKey: string`
  - `messages: AgentMessage[]` (role, content, tool_calls, thinking)
  - `isGenerating: boolean`
  - `activeStep: string | null`
  - `toolExecutionHistory: ToolExecution[]`
- **Actions**:
  - `sendMessage(content: string)`
  - `abortGeneration()`
  - `clearHistory()`
  - `setProviderConfig(config)`
  - `toggleOpen()`

### Layer 2: Client Tool Registry (`frontend/src/services/agent/tools.ts`)
Each tool maps directly to existing store functions without any intermediate HTTP overhead:

1. **`add_component`**: Calls `useSimulatorStore.getState().addComponent(...)`
2. **`remove_component`**: Calls `useSimulatorStore.getState().removeComponent(id)`
3. **`update_component_property`**: Calls `useSimulatorStore.getState().updateComponent(id, { properties })`
4. **`add_wire`**: Calls `useSimulatorStore.getState().addWire(...)` with auto-calculated pin coordinates
5. **`remove_wire`**: Calls `useSimulatorStore.getState().removeWire(id)`
6. **`set_board`**: Calls `useSimulatorStore.getState().addBoard(...)` / `setBoardType(...)`
7. **`write_sketch_file`**: Calls `useEditorStore.getState().createFile` or `setFileContent`
8. **`read_workspace`**: Returns active files, components, wires, and board status
9. **`compile_and_check`**: Calls `compileCode(...)` from `frontend/src/services/compilation.ts` and captures output
10. **`control_simulation`**: Executes `startSimulation()`, `stopSimulation()`, or `resetSimulation()`
11. **`read_serial_logs`**: Captures runtime serial output hooked via `installSerialTap`

### Layer 3: Streaming LLM Engine (`frontend/src/services/agent/llmEngine.ts`)
- Native browser streaming using `fetch()` and `ReadableStreamDefaultReader`.
- OpenAI-compatible `/chat/completions` protocol with function calling / tools support.
- Multi-turn tool execution loop:
  1. Stream response tokens to UI.
  2. Parse tool call arguments.
  3. Execute corresponding tool on the client state stores.
  4. Append tool response message.
  5. Recurse if model requests further tool execution (max recursion limit: 10 steps).

### Layer 4: UI Components (`frontend/src/components/agent/`)
- `AgentDrawer.tsx`: Collapsible right-docked panel matching Monaco & AICDE dark theme.
- `AgentMessageList.tsx`: Chat bubble list with Markdown formatting and syntax-highlighted code blocks.
- `AgentToolProgress.tsx`: Visual step cards showing circuit modifications, wire additions, and compile status in real time.
- `AgentSettingsModal.tsx`: Configure endpoint, local LLM URL (Ollama/LM Studio), API keys, and model parameters.
- `DiagnoseButton.tsx`: Quick-action button mounted in `CompilationConsole` to send compile error diagnostics directly to the agent.

---

## 5. UI Seam Integration Map

```
EditorPage.tsx
 ├── Header (AppHeader / EditorMenuBar) ──► Adds "AICDE AI" toggle & status badge
 ├── Main Layout (.app-container)
 │    ├── Explorer Panel (Left)
 │    ├── Code Editor (Monaco)
 │    ├── Simulator Canvas (Middle/Right)
 │    └── [data-aicde-slot="agent-chat"] ──► Mounts <AgentDrawer />
 └── Bottom Console (CompilationConsole)
      └── [data-aicde-slot="compile-console-actions"] ──► Mounts <DiagnoseButton />
```

---

## 6. Verification & Test Plan

1. **Static Type Safety**: Run `npm run check` or `tsc -b` to verify zero type mismatches.
2. **Circuit Generation Test**:
   - Prompt: *"Add an Arduino Uno with a red LED connected to pin 13 with a 220 ohm resistor."*
   - Verify: Board, LED, and Resistor appear on canvas with wires properly routed between pin endpoints.
3. **Code & Compilation Test**:
   - Prompt: *"Write code to blink the LED every 250ms and compile."*
   - Verify: `sketch.ino` updates, `compileCode()` returns success with `.hex` binary loaded.
4. **Auto-Debug Test**:
   - Introduce syntax error in code (`pinMode(13, OUTPUTT);`).
   - Trigger Agent Diagnosis.
   - Verify: Agent reads error log, fixes the typo, re-compiles, and starts simulation.
5. **Serial Monitor Feedback Loop**:
   - Prompt: *"Print sensor reading every second."*
   - Verify: Simulation starts, and `serialTap` captures outputs back into agent context.

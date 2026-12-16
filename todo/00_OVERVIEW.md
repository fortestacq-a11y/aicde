# AICDE Native AI Agent — Overview & Mission

## 1. Goal
Build an in-browser, fully autonomous AI Agent for AICDE capable of converting natural language prompts into working hardware circuits, firmware code, compiled binaries, and live simulations.

## 2. Core Capabilities
1. **Prompt to Circuit**: Natural language -> Microcontroller + Sensors/Actuators placed + Wires auto-routed.
2. **Firmware Code Generation**: Writes idiomatic C++/Arduino code to `useEditorStore.files[]` (`sketch.ino`, headers, etc.).
3. **Autonomous Verification & Self-Correction**:
   - Calls backend compilation via `compileCode()`.
   - Reads compiler errors from stdout/stderr.
   - Automatically edits code to fix errors and re-compiles until green.
4. **Simulation & Execution Control**: Starts, stops, and resets simulation.
5. **Runtime Debugging**: Monitors serial output and logic levels to adjust code/circuit.

## 3. Key Constraints
- **Zero New Frontend Dependencies**: No NPM packages added. Shipped bundle uses existing dependencies (`zustand`, `lucide-react`, `react-markdown`, `monaco-editor`).
- **Zero Web API LLM Bloat**: Uses browser-native `fetch()` with `ReadableStream` parser (no OpenAI SDK / LangChain).
- **Client-Side First**: Emulation runs 100% in-browser (`avr8js`, `rp2040js`, `SpiceEngine`).
- **Direct Store Integration**: Directly manipulates `useSimulatorStore` and `useEditorStore`.

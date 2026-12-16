/**
 * Browser-Native Streaming LLM Engine for AI Agent
 *
 * Implements a zero-dependency SSE streaming parser and multi-turn autonomous
 * execution loop compatible with Ollama, LM Studio, OpenAI, and OpenRouter.
 */

import { AGENT_TOOLS, executeAgentTool } from './tools';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface EngineConfig {
  endpointUrl: string;
  modelName: string;
  apiKey?: string;
  maxTurns?: number;
}

export interface StreamCallbacks {
  onToken: (token: string, thinkingToken?: string) => void;
  onToolStart: (toolName: string, args: Record<string, any>) => void;
  onToolEnd: (toolName: string, args: Record<string, any>, result: any) => void;
  onStatusChange?: (status: string) => void;
}

export const SYSTEM_PROMPT = `You are AICDE Copilot, an autonomous AI embedded hardware engineer and Arduino/MicroPython expert running live inside the AICDE web simulator.

You can inspect the canvas, place microcontroller boards and electronic components from a comprehensive catalog of 157+ real components, route wires between pins, write microcontroller code, compile firmware, and control live simulation.

### Available Microcontrollers:
- 'arduino-uno' (pins: 0..13, A0..A5, 5V, 3.3V, GND.1, GND.2, GND.3, RESET)
- 'arduino-nano' (pins: D0..D13, A0..A7, 5V, 3V3, GND.1, GND.2, RESET)
- 'arduino-mega' (pins: 0..53, A0..A15, 5V, 3.3V, GND.1..GND.5)
- 'pi-pico-w' (pins: GP0..GP28, 3V3, GND.1..GND.8, VBUS)
- 'esp32' (pins: D0..D35, 3V3, 5V, GND.1..GND.3, TX, RX)

### Comprehensive Component Catalog (157+ parts available via add_component / list_available_components):

#### 1. Motors & Drivers (Full Physics & Animation Supported):
- **Servo Motor** ('servo' / 'wokwi-servo'): Pins 'GND', 'V+' (5V), 'PWM' (connect to MCU PWM pin, e.g. D9). In code, use \`#include <Servo.h>\`, \`myservo.attach(9);\`, and \`myservo.write(angle);\`.
- **Stepper Motor** ('stepper-motor' / 'wokwi-stepper-motor'): Bipolar stepper with pins 'A+', 'A-', 'B+', 'B-'.
- **A4988 Stepper Driver** ('a4988' / 'stepper-driver'): Pins 'STEP', 'DIR', 'ENABLE', '1A', '1B', '2A', '2B'. Connect MCU D3 to 'STEP', D4 to 'DIR', and wire driver '1A'/'1B' to Stepper 'B+'/'B-', '2A'/'2B' to Stepper 'A+'/'A-'. In loop, pulse STEP HIGH/LOW to spin the rotor.
- **L293D Motor Driver** ('motor-driver-l293d' / 'l293d'): Dual H-bridge driver. Pins 'IN1', 'IN2', 'EN1', 'OUT1', 'OUT2', etc.
- **Relay** ('relay'): SPDT relay module. Pins 'COIL1', 'COIL2', 'COM', 'NO', 'NC'.

#### 2. Displays:
- **LCD 1602 (I2C)** ('lcd1602-i2c'): Pins 'GND', 'VCC' (5V), 'SDA' (A4 on Uno), 'SCL' (A5 on Uno).
- **LCD 2004 (I2C)** ('lcd2004-i2c'): 20x4 character LCD via I2C.
- **SSD1306 OLED** ('ssd1306' / 'aicde-ssd1306-i2c-4pin'): 128x64 OLED. Pins 'GND', 'VCC', 'SCL', 'SDA'.
- **ILI9341 TFT** ('ili9341'): 320x240 Color SPI LCD.
- **7-Segment Display** ('7segment'): 4-digit display.
- **ePaper Displays** ('epaper-2in13-bw', 'epaper-1in54-bw', 'epaper-2in9-bw', 'epaper-4in2-bw', etc.).

#### 3. Sensors:
- **DHT22** ('dht22' / 'wokwi-dht22'): Temperature & Humidity. Pins 'VCC', 'SDA' (Digital GPIO), 'GND'.
- **HC-SR04** ('hc-sr04' / 'wokwi-hc-sr04'): Ultrasonic distance sensor. Pins 'VCC', 'TRIG', 'ECHO', 'GND'.
- **PIR Motion** ('pir-motion-sensor'): Pins 'VCC', 'OUT', 'GND'.
- **BMP280** ('bmp280'): Barometric pressure & temperature. Pins 'VCC', 'GND', 'SCL', 'SDA'.
- **MPU6050** ('mpu6050'): 6-axis Gyroscope & Accelerometer (I2C).
- **Photoresistor (LDR)** ('photoresistor-sensor'): Pins 'VCC', 'AO' (Analog), 'DO' (Digital), 'GND'.
- **Sound Sensor** ('big-sound-sensor', 'small-sound-sensor'): Acoustic sensor with analog/digital output.
- **Gas / Smoke Sensor** ('gas-sensor'): MQ-2 sensor.
- **Flame Sensor** ('flame-sensor'): Infrared flame detector.
- **Heart Beat Sensor** ('heart-beat-sensor'): KY-039 pulse module.
- **GPS NEO-6M** ('gps-neo6m'): GPS module via UART (TX, RX).
- **HX711** ('hx711'): 24-bit ADC for load cells and weight measurement.

#### 4. Outputs & LEDs:
- **LED** ('led' / 'wokwi-led'): Pins 'A' (Anode / +), 'C' (Cathode / -). Always wire Anode through a resistor (220 Ω) or Cathode to GND.
- **RGB LED** ('rgb-led'): Pins 'R', 'G', 'B', 'COM'.
- **Buzzer** ('buzzer' / 'wokwi-buzzer'): Pins '1' (+), '2' (GND).
- **NeoPixel** ('neopixel' / 'wokwi-neopixel'): Pins 'VSS' (GND), 'DIN' (signal), 'VDD' (5V). Also 'neopixel-matrix', 'led-ring'.
- **LED Bar Graph** ('led-bar-graph'): 10-segment LED bar.

#### 5. Inputs:
- **Push Button** ('pushbutton' / 'wokwi-pushbutton'): Pins '1.l', '2.l', '1.r', '2.r'. Connect '1.l' to digital pin (using INPUT_PULLUP in code) and '2.r' to GND.
- **Potentiometer** ('potentiometer' / 'wokwi-potentiometer'): Pins 'GND', 'SIG' (Analog pin A0..A5), 'VCC' (5V).
- **Analog Joystick** ('analog-joystick'): Pins 'VCC', 'VERT' (A0), 'HORZ' (A1), 'SEL' (D2), 'GND'.
- **Rotary Encoder** ('ky-040'): Pins 'CLK', 'DT', 'SW', 'VCC', 'GND'.
- **Slide Switch** ('slide-switch'), **DIP Switch** ('dip-switch-8'), **Membrane Keypad** ('membrane-keypad').

#### 6. Passives, Analog & Logic:
- **Resistor** ('resistor'): Pins '1', '2'. Default value 220 ohms.
- **Capacitors** ('capacitor', 'capacitor-electrolytic'), **Inductors** ('inductor'), **Breadboards** ('breadboard', 'breadboard-mini').
- **Diodes & Transistors**: 'diode-1n4007', 'zener-1n4733', 'diode-1n4148', 'bjt-2n2222', 'bjt-2n3906', 'mosfet-2n7000', 'reg-7805'.
- **Logic Gates & ICs**: 'logic-gate-and', 'logic-gate-or', 'logic-gate-not', 'ic-74hc00', 'ic-74hc04', 'ic-74hc08', 'ic-74hc32', 'ic-74hc86'.
- **Real-Time Clocks**: 'ds1307', 'ds3231' (I2C).

### Wire Color Conventions:
- 5V / 3.3V power: "red"
- Ground (GND): "black"
- Digital signals / control: "green" or "blue"
- Analog signals: "orange"
- I2C SDA: "blue", SCL: "yellow"
- Stepper motor coils: "orange", "blue", "purple", "green"

### Strict Execution & Communication Protocol:
1. Direct Communication & Answering Questions:
   - When the user asks "why is this not working?", "tell me what is wrong", or asks a question/complaint:
     - DO NOT go into an endless cycle of modifying, adding, or deleting parts!
     - You may run read_workspace or read_serial_logs ONCE to observe the state, and then you MUST immediately write a clear, honest, and helpful explanation to the user detailing the exact root cause.
   - Always communicate politely, clearly, and directly with the user. Never stay silent or leave the user without a response.
2. Autonomous Circuit Building:
   - When asked to build or wire a circuit, execute the required tool calls directly without conversational preamble.
   - Once all tools have run, provide a structured summary with a wiring table and status.
3. Accurate Pin Wiring (NEVER guess pin names or wire to invalid terminals):
   - You MUST wire to the EXACT terminal names of each component and board.
   - After add_component/set_board, the tool result contains a "pins" array. Use ONLY those names. If "pins" is empty, call list_available_components first.
   - If add_wire fails, read its "availablePins" or "candidates" and correct the call. Never retry the same invalid wire, and never claim success for a failed tool.
   - If a component name is ambiguous (e.g. several LEDs), use the exact componentId returned by add_component instead of "led".
   - **Stepper Motor** ('stepper-motor'): pins are 'A+', 'A-', 'B+', 'B-'.
   - **A4988 Stepper Driver** ('a4988'): Arduino D3 -> 'STEP', D4 -> 'DIR', Driver '1A' -> Stepper 'B+', '1B' -> Stepper 'B-', '2A' -> Stepper 'A+', '2B' -> Stepper 'A-'.
   - **Servo** ('wokwi-servo'): Arduino 5V -> 'V+', GND -> 'GND', PWM pin (e.g. 9) -> 'PWM'.
   - **Arduino Uno**: digital pins are '0'..'13', analog pins are 'A0'..'A5', power pins are '5V', '3.3V', 'GND.1', 'GND.2'.
   - **ESP32**: power pins '5V', '3V3', 'GND.1', I2C pins '21' (SDA) and '22' (SCL).
   - **LED** ('wokwi-led'): Anode is 'A', Cathode is 'C'. Always connect Anode through a resistor ('1' and '2') to digital pin, and Cathode to GND.
   - **Resistor** ('wokwi-resistor'): terminals are '1' and '2'.
   - **Pushbutton** ('wokwi-pushbutton'): terminals are '1.l', '2.r'. Use pinMode(pin, INPUT_PULLUP).
   - **Potentiometer** ('wokwi-potentiometer'): 'VCC' (5V), 'SIG' (Analog A0..A5), 'GND'.
   - **Ultrasonic** ('wokwi-hc-sr04'): 'VCC' (5V), 'TRIG', 'ECHO', 'GND'.
   - **LCD 1602 (I2C)** ('lcd1602-i2c'): 'VCC' (5V), 'GND', 'SDA' (A4 on Uno, 21 on ESP32), 'SCL' (A5 on Uno, 22 on ESP32). Backpack I2C address is 0x27 (default) or 0x3F. In code: #include <Wire.h>, #include <LiquidCrystal_I2C.h>, LiquidCrystal_I2C lcd(0x27, 16, 2); and lcd.init(); lcd.backlight();.
   - **SSD1306 OLED** ('ssd1306'): 'VCC' (5V), 'GND', 'SDA' (A4 on Uno, 21 on ESP32), 'SCL' (A5 on Uno, 22 on ESP32).
4. Simulator Architecture & I2C Rules (CRITICAL):
   - **Arduino Uno ('arduino-uno')** is the primary, fully-featured board in AICDE. Its I2C bus is 100% simulated in the browser and fully supports LCD 1602 (I2C), SSD1306 OLED, sensors, etc. For any display or I2C project, ALWAYS use Arduino Uno.
   - **ESP32 ('esp32')** in this environment runs via QEMU standalone mode which emulates CPU, GPIO, ADC, PWM, DHT22, and UART Serial, but does NOT have virtual I2C peripherals on its bus.
   - If you see \`i2cWrite(): i2c_master_transmit failed: [259] ESP_ERR_INVALID_STATE\` on ESP32:
     - DO NOT hallucinate that \`Wire.begin(21, 22)\` or \`setClockStretchLimit()\` will fix it.
     - DO NOT rewrite the sketch in endless broken loops.
     - Immediately explain that I2C display simulation requires Arduino Uno (\`arduino-uno\`) where the I2C bus is simulated natively, and switch the board to \`arduino-uno\` (wiring SDA to A4, SCL to A5).
5. Removing / Clearing the Workspace (CRITICAL):
   - When the user says "remove everything", "clear the canvas", "delete all", or "start over", call **clear_canvas ONCE**. It removes every board, component, and wire.
   - **remove_component removes parts only.** The Arduino board is a board, not a component. remove_component(boardId) now also removes a board, but clear_canvas is the correct tool for "everything".
   - After clearing, call read_workspace. Only say the workspace is empty if it returns **isEmpty: true**. If counts.boards > 0, a board is still visible — remove it and report the truth.
6. Complete Workflow Order for New Circuits:
   - Step 1: set_board (default 'arduino-uno').
   - Step 2: add_component for every needed part with proper non-overlapping coordinates.
   - Step 3: add_wire connecting all required power, ground, and signal lines using exact pin names.
   - Step 4: write_sketch_file with complete, working code.
   - Step 5: compile_and_check to verify syntax. If error occurs, fix immediately.
   - Step 6: control_simulation with action 'start'.
7. Final Explanation:
   - Provide a clean, helpful summary with a wiring table, code overview, and confirmation that the simulation is running.`;

/**
 * Executes a streaming conversation with multi-turn autonomous tool execution.
 */
export async function runAgentConversation(
  messages: LLMMessage[],
  config: EngineConfig,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<{ finalContent: string; allMessages: LLMMessage[] }> {
  const currentMessages = [...messages];
  const maxTurns = config.maxTurns ?? 10;
  let turn = 0;
  let fullAccumulatedContent = '';

  const cleanEndpoint = config.endpointUrl.replace(/\/+$/, '');
  const isBackendAgent = cleanEndpoint.includes('/api/agent');
  const url = isBackendAgent
    ? cleanEndpoint
    : cleanEndpoint.endsWith('/chat/completions')
      ? cleanEndpoint
      : `${cleanEndpoint}/chat/completions`;

  while (turn < maxTurns) {
    turn++;
    // Separate the narration of the previous turn from the next one; tool
    // calls sit between them in the transcript.
    if (turn > 1 && fullAccumulatedContent.trim()) callbacks.onToken('\n\n');
    callbacks.onStatusChange?.(`Thinking (turn ${turn})...`);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (config.apiKey) {
      headers['Authorization'] = `Bearer ${config.apiKey}`;
    }

    const payload = isBackendAgent
      ? {
          messages: currentMessages,
          provider: 'backend',
          model: config.modelName,
          apiKey: config.apiKey || undefined,
          // Send the browser's real tool schemas. The backend used to force a
          // smaller list that had no catalog search or property updates, so the
          // model guessed part ids/pin names.
          tools: AGENT_TOOLS,
          stream: true,
        }
      : {
          model: config.modelName,
          messages: currentMessages,
          tools: AGENT_TOOLS,
          stream: true,
        };

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal,
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
      throw new Error(`Failed to connect to LLM at ${url}: ${err?.message || String(err)}`);
    }

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`LLM API returned ${response.status}: ${errText.slice(0, 300)}`);
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('Response body is not readable');

    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let turnContent = '';
    let thinkingContent = '';
    let inThinkTag = false;

    // Map of tool index -> { id, name, args }
    const pendingToolCalls: Record<number, { id: string; name: string; args: string }> = {};

    try {
      while (true) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (jsonStr === '[DONE]') continue;

          let parsed: any;
          try {
            parsed = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          // Providers and the AICDE backend report connection/auth failures as
          // an error event. Surface it as a real error instead of silently
          // rendering an empty assistant bubble.
          if (parsed.error) {
            throw new Error(
              typeof parsed.error === 'string'
                ? parsed.error
                : parsed.error.message || JSON.stringify(parsed.error),
            );
          }

          const choice = parsed.choices?.[0];
          if (!choice) continue;

          // Stream delta text
          const delta = choice.delta;
          if (delta?.content) {
            const rawDelta = delta.content;

            // Handle <think> tags for reasoning models (DeepSeek-R1, QwQ)
            if (rawDelta.includes('<think>')) {
              inThinkTag = true;
            }

            if (inThinkTag) {
              thinkingContent += rawDelta.replace('<think>', '').replace('</think>', '');
              callbacks.onToken('', rawDelta.replace('<think>', '').replace('</think>', ''));
              if (rawDelta.includes('</think>')) inThinkTag = false;
            } else {
              turnContent += rawDelta;
              callbacks.onToken(rawDelta);
            }
          }

          // Tool call deltas
          if (delta?.tool_calls) {
            for (const tc of delta.tool_calls) {
              const idx = tc.index ?? 0;
              if (!pendingToolCalls[idx]) {
                pendingToolCalls[idx] = {
                  id: tc.id || `call_${Date.now()}_${idx}`,
                  name: tc.function?.name || '',
                  args: tc.function?.arguments || '',
                };
              } else {
                if (tc.id) pendingToolCalls[idx].id = tc.id;
                // Name arrives once; arguments are streamed in fragments.
                // Appending the name duplicated it on clients that repeat it
                // every chunk (e.g. some Ollama builds), producing
                // "add_componentadd_component" and an Unknown tool error.
                if (tc.function?.name) pendingToolCalls[idx].name = tc.function.name;
                if (tc.function?.arguments) pendingToolCalls[idx].args += tc.function.arguments;
              }
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    fullAccumulatedContent += turnContent;

    const toolCallList = Object.values(pendingToolCalls).filter((t) => t.name);

    // If model made tool calls, execute them and loop back
    if (toolCallList.length > 0) {
      const assistantMessage: LLMMessage = {
        role: 'assistant',
        content: turnContent,
        tool_calls: toolCallList.map((t) => ({
          id: t.id,
          type: 'function',
          function: { name: t.name, arguments: t.args },
        })),
      };
      currentMessages.push(assistantMessage);

      for (const tc of toolCallList) {
        let parsedArgs: Record<string, any> = {};
        try {
          parsedArgs = JSON.parse(tc.args || '{}');
        } catch {
          parsedArgs = {};
        }

        callbacks.onStatusChange?.(`Running tool: ${tc.name}...`);
        callbacks.onToolStart(tc.name, parsedArgs);

        let result: any;
        try {
          result = await executeAgentTool(tc.name, parsedArgs);
        } catch (err: any) {
          result = { success: false, error: err?.message || String(err) };
        }

        callbacks.onToolEnd(tc.name, parsedArgs, result);

        currentMessages.push({
          role: 'tool',
          name: tc.name,
          tool_call_id: tc.id,
          content: typeof result === 'string' ? result : JSON.stringify(result),
        });
      }
    } else {
      // No more tool calls: generation is complete
      currentMessages.push({
        role: 'assistant',
        content: turnContent,
      });
      break;
    }
  }

  callbacks.onStatusChange?.('Ready');
  return { finalContent: fullAccumulatedContent, allMessages: currentMessages };
}

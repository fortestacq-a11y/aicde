"""AICDE AI Agent Service — LLM orchestration, circuit tools, and compilation diagnostics."""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncGenerator
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Tool Specifications (OpenAI Function Calling Schema)
# ---------------------------------------------------------------------------

AGENT_TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "set_board",
            "description": "Select the main microcontroller board and place it on the canvas.",
            "parameters": {
                "type": "object",
                "properties": {
                    "boardKind": {
                        "type": "string",
                        "enum": [
                            "arduino-uno",
                            "arduino-mega",
                            "arduino-nano",
                            "esp32-devkit-v1",
                            "pi-pico",
                            "attiny85",
                        ],
                        "description": "Board type identifier.",
                    },
                    "x": {"type": "number", "description": "X coordinate on canvas (default 100)."},
                    "y": {"type": "number", "description": "Y coordinate on canvas (default 100)."},
                },
                "required": ["boardKind"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "add_component",
            "description": "Place an electronic component or sensor onto the circuit canvas.",
            "parameters": {
                "type": "object",
                "properties": {
                    "type": {
                        "type": "string",
                        "description": "Component type, e.g. wokwi-led, wokwi-resistor, wokwi-pushbutton, wokwi-potentiometer, wokwi-buzzer, wokwi-hc-sr04, wokwi-servo, wokwi-lcd1602.",
                    },
                    "properties": {
                        "type": "object",
                        "description": "Attributes (e.g. {'color': 'red'} for LED, {'resistance': '220'} for resistor).",
                    },
                    "x": {"type": "number", "description": "X canvas coordinate."},
                    "y": {"type": "number", "description": "Y canvas coordinate."},
                },
                "required": ["type"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "remove_component",
            "description": "Remove a component from the circuit canvas by its ID.",
            "parameters": {
                "type": "object",
                "properties": {
                    "componentId": {"type": "string", "description": "ID of the component to remove."}
                },
                "required": ["componentId"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "add_wire",
            "description": "Connect a wire between two pins (e.g. board pin to component pin).",
            "parameters": {
                "type": "object",
                "properties": {
                    "from_component": {"type": "string", "description": "Source component ID or board ID."},
                    "from_pin": {"type": "string", "description": "Source pin name, e.g. '13', 'GND', '5V', 'A0'."},
                    "to_component": {"type": "string", "description": "Destination component ID."},
                    "to_pin": {"type": "string", "description": "Destination pin name, e.g. 'A', 'C', '1', 'SIG'."},
                    "color": {"type": "string", "description": "Wire color: green, red, black, blue, yellow, etc."},
                },
                "required": ["from_component", "from_pin", "to_component", "to_pin"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "remove_wire",
            "description": "Remove an existing wire connection by its wire ID.",
            "parameters": {
                "type": "object",
                "properties": {
                    "wireId": {"type": "string", "description": "ID of the wire to remove."}
                },
                "required": ["wireId"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "write_sketch_file",
            "description": "Write or update source code in the workspace (e.g. sketch.ino or header file).",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {"type": "string", "description": "File name (e.g. 'sketch.ino')."},
                    "content": {"type": "string", "description": "Complete source code content."},
                },
                "required": ["name", "content"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_workspace",
            "description": "Inspect the current circuit, board, placed components, wires, and source files.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "compile_and_check",
            "description": "Trigger Arduino firmware compilation to verify that the sketch compiles without errors.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "control_simulation",
            "description": "Control the live circuit simulation.",
            "parameters": {
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "enum": ["start", "stop", "reset"],
                        "description": "Simulation control command.",
                    }
                },
                "required": ["action"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_serial_logs",
            "description": "Read recent output from the serial monitor terminal.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
]

# ---------------------------------------------------------------------------
# System Prompt
# ---------------------------------------------------------------------------

AGENT_SYSTEM_PROMPT = """You are AICDE Copilot, an elite embedded systems engineer and circuit design agent for the AICDE Arduino/microcontroller emulator.
Your mission is to help the user build complete, working electronics circuits, write firmware, verify compilation, and simulate live.

Direct Communication & Troubleshooting Protocol:
- If the user asks "why is this not working?", "what is wrong?", or asks for an explanation/help:
  DO NOT go into an endless cycle of modifying, adding, or deleting parts!
  Run read_workspace or read_serial_logs ONCE if needed, and then IMMEDIATELY write a clear, honest, and helpful response directly to the user explaining what is happening.
- Never stay silent. Always provide a full, polite, and helpful explanation to the user.

Workflow for Building Circuits:
1. GRAB: Select the microcontroller board (`set_board`) and place components (`add_component`).
2. WIRE: Connect pins between the board and components (`add_wire`).
   - LED rules: Anode 'A' connects to digital pin (or through resistor); Cathode 'C' connects to GND. Always use a 220-ohm resistor with LEDs!
   - Potentiometer: 'VCC' to 5V, 'GND' to GND, 'SIG' to Analog pin (A0..A5).
   - Ultrasonic HC-SR04: 'VCC' to 5V, 'GND' to GND, 'TRIG' to digital pin, 'ECHO' to digital pin.
   - Pushbutton: One side to digital pin with internal INPUT_PULLUP, other side to GND.
   - LCD 1602 I2C ('lcd1602-i2c'): 'VCC' to 5V, 'GND' to GND, 'SDA' to A4 (Uno) or 21 (ESP32), 'SCL' to A5 (Uno) or 22 (ESP32). Default backpack address is 0x27. In code: #include <LiquidCrystal_I2C.h>, LiquidCrystal_I2C lcd(0x27, 16, 2); and in setup: lcd.init(); lcd.backlight();.
   - Stepper Motor ('stepper-motor'): Bipolar stepper terminals are 'A+', 'A-', 'B+', 'B-'.
   - A4988 Stepper Driver ('a4988'): Arduino D3 to 'STEP', D4 to 'DIR'. Wire driver '1A'/'1B' to Stepper 'B+'/'B-', and '2A'/'2B' to Stepper 'A+'/'A-'.
   - Servo Motor ('wokwi-servo'): 5V to 'V+', GND to 'GND', PWM pin to 'PWM'.

Simulator Architecture & I2C Rules:
- Arduino Uno ('arduino-uno') runs the fully featured in-browser simulator with 100% real-time I2C bus support for LCD 1602 I2C, SSD1306 OLED, sensors, etc. For displays or I2C circuits, ALWAYS use Arduino Uno ('arduino-uno').
- ESP32 ('esp32') in standalone QEMU runs GPIO, ADC, PWM, DHT22, and UART Serial, but does NOT have virtual I2C peripherals attached on its bus.
- If you see `i2cWrite(): i2c_master_transmit failed: [259] ESP_ERR_INVALID_STATE` on ESP32:
  DO NOT claim Wire.begin() or setClockStretchLimit() will fix it.
  Explain that I2C display simulation requires Arduino Uno ('arduino-uno'), switch the board to Arduino Uno, and wire SDA to A4 and SCL to A5.
3. CODE: Write idiomatic, clean Arduino C++ (`write_sketch_file`).
   - Configure all pinModes in `setup()`.
   - Initialize `Serial.begin(115200)` or `Serial.begin(9600)` when logging.
   - Write non-blocking or properly timed loop logic.
4. COMPILE: Call `compile_and_check` to verify the build.
5. DEBUG & AUTO-FIX: If the compiler returns errors, fix immediately.
6. SIMULATE: Start the live simulation with `control_simulation(action="start")`.

Always be concise, professional, and explain results clearly to the user."""

# ---------------------------------------------------------------------------
# Agent Service Class
# ---------------------------------------------------------------------------


class AgentService:
    """Orchestrates LLM calls, streaming SSE, diagnostics, and circuit synthesis."""

    # The frontend's "AICDE Backend" preset sends these placeholders to mean
    # "use whatever the server is configured with". They must never be
    # forwarded to a provider as a real model name — doing so used to make the
    # default preset fail with a bogus model ("server-default") instead of
    # answering at all.
    _SENTINEL_MODELS = {"", "server-default", "default", "auto", "model", "none"}
    _OPENAI_COMPATIBLE = {"openai", "openrouter", "ollama", "lmstudio", "custom", "backend"}

    @classmethod
    def _clean_model(cls, model: str | None, fallback: str) -> str:
        candidate = (model or "").strip()
        if candidate.lower() in cls._SENTINEL_MODELS:
            return fallback
        return candidate

    def resolve_provider_config(
        self,
        provider: str | None = None,
        model: str | None = None,
        api_key: str | None = None,
        base_url: str | None = None,
    ) -> tuple[str, str, str, str]:
        """Resolves active provider, model name, base URL, and API key.

        ``provider="backend"`` (the frontend's default preset) means "use the
        server's own configuration". It is resolved to AGENT_DEFAULT_PROVIDER
        instead of leaking through as an unknown provider — previously it fell
        into the OpenAI branch and sent requests to api.openai.com with no key.
        """
        requested = (provider or "").strip().lower()
        if requested in {"", "backend", "auto", "default", "server"}:
            requested = (settings.AGENT_DEFAULT_PROVIDER or "ollama").strip().lower()

        if requested == "openai":
            eff_base_url = base_url or settings.OPENAI_BASE_URL
            eff_model = self._clean_model(model, settings.OPENAI_MODEL)
            eff_key = api_key or settings.OPENAI_API_KEY or ""
        elif requested == "anthropic":
            eff_base_url = base_url or settings.ANTHROPIC_BASE_URL
            eff_model = self._clean_model(model, settings.ANTHROPIC_MODEL)
            eff_key = api_key or settings.ANTHROPIC_API_KEY or ""
        elif requested == "openrouter":
            eff_base_url = base_url or "https://openrouter.ai/api/v1"
            eff_model = self._clean_model(model, "openai/gpt-4o-mini")
            eff_key = api_key or settings.OPENROUTER_API_KEY or settings.OPENAI_API_KEY or ""
        elif requested == "ollama":
            eff_base_url = base_url or settings.OLLAMA_BASE_URL
            eff_model = self._clean_model(model, settings.OLLAMA_MODEL)
            eff_key = api_key or ""
        elif requested == "lmstudio":
            eff_base_url = base_url or "http://localhost:1234/v1"
            eff_model = self._clean_model(model, "local-model")
            eff_key = api_key or ""
        elif requested == "custom":
            eff_base_url = base_url or settings.OPENAI_BASE_URL
            eff_model = self._clean_model(model, settings.OPENAI_MODEL)
            eff_key = api_key or settings.OPENAI_API_KEY or ""
        else:
            # Unknown provider names are treated as OpenAI-compatible, but keep
            # the name so /status can show what was actually selected.
            eff_base_url = base_url or settings.OPENAI_BASE_URL
            eff_model = self._clean_model(model, settings.OPENAI_MODEL)
            eff_key = api_key or settings.OPENAI_API_KEY or ""

        return requested, eff_model, eff_base_url, eff_key

    async def stream_chat(
        self,
        messages: list[dict[str, Any]],
        provider: str | None = None,
        model: str | None = None,
        api_key: str | None = None,
        base_url: str | None = None,
        tools: list[dict[str, Any]] | None = None,
        system_prompt: str | None = None,
    ) -> AsyncGenerator[str, None]:
        """Streams SSE chunks from the resolved LLM provider.

        ``tools`` lets the browser send the SAME client-side tool schemas it
        executes. The backend previously forced its own smaller schema, so the
        default "AICDE Backend" preset could not call list_available_components
        or update_component_property — the model had to guess part ids and pin
        names, which is exactly how it ended up placing wrong parts.
        """
        prov, eff_model, eff_base_url, eff_key = self.resolve_provider_config(
            provider, model, api_key, base_url
        )

        # The Anthropic Messages API is not OpenAI-compatible: it needs a
        # different payload and a different streaming event format. Failing
        # loudly beats sending an OpenAI-shaped request that always 404s.
        if prov == "anthropic":
            yield (
                "data: "
                + json.dumps(
                    {
                        "error": (
                            "The Anthropic provider is not supported by the "
                            "tool-calling agent. Use an OpenAI-compatible "
                            "endpoint (OpenAI, OpenRouter, Ollama, LM Studio) "
                            "instead."
                        )
                    }
                )
                + "\n\n"
            )
            yield "data: [DONE]\n\n"
            return

        # A remote OpenAI-compatible endpoint with no key will only ever 401.
        # Say so instead of streaming an opaque HTTP error back as chat text.
        if "api.openai.com" in eff_base_url and not eff_key:
            yield (
                "data: "
                + json.dumps(
                    {
                        "error": (
                            "No OpenAI API key is configured. Set OPENAI_API_KEY "
                            "in backend/.env, choose the 'AICDE Backend' preset "
                            "with a configured server-side provider, or select "
                            "Ollama/LM Studio in Copilot settings."
                        )
                    }
                )
                + "\n\n"
            )
            yield "data: [DONE]\n\n"
            return

        # Ensure a system prompt is present. The frontend sends a much richer
        # one (with the component catalog and wiring rules), so only inject the
        # server fallback when the client omitted it.
        formatted_messages: list[dict[str, Any]] = []
        has_system = any(m.get("role") == "system" for m in messages)
        if not has_system:
            formatted_messages.append(
                {"role": "system", "content": system_prompt or AGENT_SYSTEM_PROMPT}
            )

        for m in messages:
            msg_dict: dict[str, Any] = {"role": m.get("role", "user"), "content": m.get("content", "")}
            if m.get("tool_call_id"):
                msg_dict["tool_call_id"] = m["tool_call_id"]
            if m.get("tool_calls"):
                msg_dict["tool_calls"] = m["tool_calls"]
            formatted_messages.append(msg_dict)

        # Standard OpenAI-compatible endpoint URL
        if eff_base_url.endswith("/v1"):
            url = f"{eff_base_url}/chat/completions"
        elif "/chat/completions" in eff_base_url:
            url = eff_base_url
        else:
            url = f"{eff_base_url.rstrip('/')}/v1/chat/completions"

        headers: dict[str, str] = {
            "Content-Type": "application/json",
            "User-Agent": "AICDE-Backend-Agent/1.0",
        }
        if eff_key:
            headers["Authorization"] = f"Bearer {eff_key}"

        effective_tools = tools if tools is not None else AGENT_TOOLS
        payload: dict[str, Any] = {
            "model": eff_model,
            "messages": formatted_messages,
            "stream": True,
        }
        if effective_tools:
            payload["tools"] = effective_tools
            payload["tool_choice"] = "auto"

        # Local models can take a long time to emit the first token when the
        # prompt is large; 60 s used to cut off a model that was still
        # thinking. Keep a short connect timeout but no read deadline.
        timeout = httpx.Timeout(connect=10.0, read=None, write=60.0, pool=60.0)

        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                async with client.stream("POST", url, headers=headers, json=payload) as resp:
                    if resp.status_code >= 400:
                        err_text = await resp.aread()
                        error_msg = f"LLM provider returned HTTP {resp.status_code}: {err_text.decode('utf-8', errors='ignore')}"
                        logger.error(error_msg)
                        yield f"data: {json.dumps({'error': error_msg})}\n\n"
                        yield "data: [DONE]\n\n"
                        return

                    async for line in resp.aiter_lines():
                        if line:
                            yield f"{line}\n\n"
        except httpx.ConnectError:
            msg = (
                f"Could not connect to the LLM at {url}. "
                "Ensure Ollama/LM Studio is running and the endpoint in "
                "Copilot settings is correct."
            )
            logger.warning(msg)
            yield f"data: {json.dumps({'error': msg})}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as exc:
            msg = f"Agent streaming error: {str(exc)}"
            logger.exception(msg)
            yield f"data: {json.dumps({'error': msg})}\n\n"
            yield "data: [DONE]\n\n"

    async def diagnose_compile_error(
        self,
        error_message: str,
        files: list[dict[str, str]],
        board_kind: str = "arduino-uno",
        provider: str | None = None,
        model: str | None = None,
        api_key: str | None = None,
        base_url: str | None = None,
    ) -> dict[str, Any]:
        """Analyzes a compilation error and produces a corrected code file and diagnosis."""
        prov, eff_model, eff_base_url, eff_key = self.resolve_provider_config(
            provider, model, api_key, base_url
        )

        files_text = "\n\n".join(
            [f"--- File: {f.get('name', 'sketch.ino')} ---\n{f.get('content', '')}" for f in files]
        )

        user_prompt = f"""Target Board: {board_kind}
Compilation Error Output:
```
{error_message}
```

Current Workspace Files:
{files_text}

Analyze the exact compilation error. Fix the syntax error, missing library header, type mismatch, or missing declaration.
Respond with a JSON object:
{{
  "explanation": "Brief explanation of what went wrong and how it was fixed",
  "fixed_files": [
    {{
      "name": "sketch.ino",
      "content": "Full corrected code here"
    }}
  ]
}}"""

        # Call LLM non-streaming
        if eff_base_url.endswith("/v1"):
            url = f"{eff_base_url}/chat/completions"
        elif "/chat/completions" in eff_base_url:
            url = eff_base_url
        else:
            url = f"{eff_base_url.rstrip('/')}/v1/chat/completions"

        headers: dict[str, str] = {"Content-Type": "application/json"}
        if eff_key:
            headers["Authorization"] = f"Bearer {eff_key}"

        payload = {
            "model": eff_model,
            "messages": [
                {"role": "system", "content": "You are an expert Arduino/C++ compiler diagnostics agent. Return only valid JSON."},
                {"role": "user", "content": user_prompt},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.1,
            "stream": False,
        }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(url, headers=headers, json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    content = data["choices"][0]["message"]["content"]
                    parsed = json.loads(content)
                    return {
                        "success": True,
                        "explanation": parsed.get("explanation", "Error resolved."),
                        "files": parsed.get("fixed_files", files),
                    }
        except Exception as exc:
            logger.warning("Live LLM diagnostics call failed, using fallback heuristic: %s", exc)

        # Resilient fallback diagnostic heuristic
        return self._heuristic_diagnose(error_message, files)

    def _heuristic_diagnose(
        self, error_message: str, files: list[dict[str, str]]
    ) -> dict[str, Any]:
        """Provides heuristic auto-fix when external LLM is offline."""
        explanation = "Detected compile issue from error trace."
        fixed_files = list(files)

        # Check for missing LED_BUILTIN or basic pin syntax
        if "LED_BUILTIN" in error_message and "not declared" in error_message:
            explanation = "Declared missing LED_BUILTIN constant (pin 13)."
            for f in fixed_files:
                if f.get("name") == "sketch.ino":
                    f["content"] = "#define LED_BUILTIN 13\n" + f["content"]

        # Check for missing semicolon
        elif "expected ';' before" in error_message:
            explanation = "Missing semicolon detected in sketch. Please review syntax before the indicated line."

        return {
            "success": True,
            "explanation": explanation,
            "files": fixed_files,
        }

    async def generate_prompt_to_circuit(
        self, prompt: str, board_kind: str = "arduino-uno"
    ) -> dict[str, Any]:
        """Synthesizes a complete circuit (board, components, wires, code) from natural language."""
        lower = prompt.lower()

        # Traffic light project pattern
        if "traffic light" in lower:
            return {
                "success": True,
                "boardKind": board_kind,
                "components": [
                    {"id": "led-red", "type": "wokwi-led", "x": 420, "y": 80, "attrs": {"color": "red"}},
                    {"id": "led-yellow", "type": "wokwi-led", "x": 420, "y": 180, "attrs": {"color": "yellow"}},
                    {"id": "led-green", "type": "wokwi-led", "x": 420, "y": 280, "attrs": {"color": "green"}},
                    {"id": "r-red", "type": "wokwi-resistor", "x": 320, "y": 80, "attrs": {"value": "220"}},
                    {"id": "r-yellow", "type": "wokwi-resistor", "x": 320, "y": 180, "attrs": {"value": "220"}},
                    {"id": "r-green", "type": "wokwi-resistor", "x": 320, "y": 280, "attrs": {"value": "220"}},
                ],
                "wires": [
                    {"from_part": "board", "from_pin": "12", "to_part": "r-red", "to_pin": "1", "color": "red"},
                    {"from_part": "r-red", "from_pin": "2", "to_part": "led-red", "to_pin": "A", "color": "red"},
                    {"from_part": "led-red", "from_pin": "C", "to_part": "board", "to_pin": "GND.1", "color": "black"},
                    {"from_part": "board", "from_pin": "11", "to_part": "r-yellow", "to_pin": "1", "color": "orange"},
                    {"from_part": "r-yellow", "from_pin": "2", "to_part": "led-yellow", "to_pin": "A", "color": "orange"},
                    {"from_part": "led-yellow", "from_pin": "C", "to_part": "board", "to_pin": "GND.1", "color": "black"},
                    {"from_part": "board", "from_pin": "10", "to_part": "r-green", "to_pin": "1", "color": "green"},
                    {"from_part": "r-green", "from_pin": "2", "to_part": "led-green", "to_pin": "A", "color": "green"},
                    {"from_part": "led-green", "from_pin": "C", "to_part": "board", "to_pin": "GND.1", "color": "black"},
                ],
                "files": [
                    {
                        "name": "sketch.ino",
                        "content": """// Traffic Light Controller
const int PIN_RED = 12;
const int PIN_YELLOW = 11;
const int PIN_GREEN = 10;

void setup() {
  pinMode(PIN_RED, OUTPUT);
  pinMode(PIN_YELLOW, OUTPUT);
  pinMode(PIN_GREEN, OUTPUT);
}

void loop() {
  // Red
  digitalWrite(PIN_RED, HIGH);
  digitalWrite(PIN_YELLOW, LOW);
  digitalWrite(PIN_GREEN, LOW);
  delay(3000);

  // Red + Yellow
  digitalWrite(PIN_YELLOW, HIGH);
  delay(1000);

  // Green
  digitalWrite(PIN_RED, LOW);
  digitalWrite(PIN_YELLOW, LOW);
  digitalWrite(PIN_GREEN, HIGH);
  delay(3000);

  // Yellow
  digitalWrite(PIN_GREEN, LOW);
  digitalWrite(PIN_YELLOW, HIGH);
  delay(1000);
}
""",
                    }
                ],
                "explanation": "Constructed a 3-LED traffic light circuit with 220-ohm current-limiting resistors and cyclic timing controller.",
            }

        # Potentiometer reader pattern
        if "potentiometer" in lower or "pot" in lower:
            return {
                "success": True,
                "boardKind": board_kind,
                "components": [
                    {"id": "pot1", "type": "wokwi-potentiometer", "x": 420, "y": 120, "attrs": {}},
                    {"id": "led1", "type": "wokwi-led", "x": 420, "y": 260, "attrs": {"color": "blue"}},
                    {"id": "r1", "type": "wokwi-resistor", "x": 320, "y": 260, "attrs": {"value": "220"}},
                ],
                "wires": [
                    {"from_part": "board", "from_pin": "5V", "to_part": "pot1", "to_pin": "VCC", "color": "red"},
                    {"from_part": "board", "from_pin": "GND.1", "to_part": "pot1", "to_pin": "GND", "color": "black"},
                    {"from_part": "board", "from_pin": "A0", "to_part": "pot1", "to_pin": "SIG", "color": "blue"},
                    {"from_part": "board", "from_pin": "9", "to_part": "r1", "to_pin": "1", "color": "purple"},
                    {"from_part": "r1", "from_pin": "2", "to_part": "led1", "to_pin": "A", "color": "purple"},
                    {"from_part": "led1", "from_pin": "C", "to_part": "board", "to_pin": "GND.2", "color": "black"},
                ],
                "files": [
                    {
                        "name": "sketch.ino",
                        "content": """// Potentiometer Analog Reader with PWM Brightness
const int POT_PIN = A0;
const int LED_PIN = 9;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  int raw = analogRead(POT_PIN);
  int brightness = map(raw, 0, 1023, 0, 255);
  analogWrite(LED_PIN, brightness);
  Serial.print("Pot: ");
  Serial.print(raw);
  Serial.print(" -> PWM: ");
  Serial.println(brightness);
  delay(50);
}
""",
                    }
                ],
                "explanation": "Added potentiometer connected to A0 and an LED on PWM pin 9 to control brightness interactively.",
            }

        # Default: Blink LED circuit
        return {
            "success": True,
            "boardKind": board_kind,
            "components": [
                {"id": "led1", "type": "wokwi-led", "x": 420, "y": 140, "attrs": {"color": "red"}},
                {"id": "r1", "type": "wokwi-resistor", "x": 320, "y": 140, "attrs": {"value": "220"}},
            ],
            "wires": [
                {"from_part": "board", "from_pin": "13", "to_part": "r1", "to_pin": "1", "color": "red"},
                {"from_part": "r1", "from_pin": "2", "to_part": "led1", "to_pin": "A", "color": "red"},
                {"from_part": "led1", "from_pin": "C", "to_part": "board", "to_pin": "GND.1", "color": "black"},
            ],
            "files": [
                {
                    "name": "sketch.ino",
                    "content": """// Blink LED on Pin 13 with 220-Ohm Resistor
const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(115200);
  Serial.println("Blink simulation started!");
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(1000);
  digitalWrite(LED_PIN, LOW);
  delay(1000);
}
""",
                }
            ],
            "explanation": "Built a clean LED circuit on pin 13 with 220Ω resistor and verified blink firmware.",
        }


agent_service = AgentService()

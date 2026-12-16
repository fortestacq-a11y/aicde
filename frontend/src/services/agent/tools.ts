/**
 * Client-Side Tool Registry for AI Agent
 *
 * Defines tool schemas for OpenAI-compatible function calling and executes
 * modifications against AICDE's Zustand stores with zero server overhead.
 */

import { useSimulatorStore } from '../../store/useSimulatorStore';
import { useEditorStore } from '../../store/useEditorStore';
import { useCompileLogsStore } from '../../store/useCompileLogsStore';
import { ComponentRegistry } from '../ComponentRegistry';
import { createComponentFromMetadata } from '../../components/DynamicComponent';
import {
  calculatePinPosition,
  findPinInfo,
  type PinInfoEntry,
} from '../../utils/pinPositionCalculator';
import { autoWireColor, normalizeWireWaypoints, previewElbow } from '../../utils/wireUtils';
import {
  routeAroundObstacles,
  collectComponentObstacles,
  collectWireSegments,
} from '../../utils/wireAutoRoute';
import { compileBoardForFlash } from '../../utils/boardCompile';
import { getNextComponentPosition } from './circuitLayout';
import type { Wire, WireEndpoint } from '../../types/wire';
import type { BoardKind } from '../../types/board';
import type { ComponentMetadata } from '../../types/component-metadata';

/** Component alias map to resolve human/LLM abbreviations to official metadata IDs */
const COMPONENT_ALIASES: Record<string, string> = {
  // Outputs & Indicators
  led: 'wokwi-led',
  'red-led': 'wokwi-led',
  'green-led': 'wokwi-led',
  'blue-led': 'wokwi-led',
  'yellow-led': 'wokwi-led',
  'white-led': 'wokwi-led',
  'rgb-led': 'rgb-led',
  rgb: 'rgb-led',
  buzzer: 'buzzer',
  piezo: 'buzzer',
  neopixel: 'neopixel',
  ws2812: 'neopixel',
  ws2812b: 'neopixel',
  'led-ring': 'led-ring',
  'led-bar': 'led-bar-graph',
  'led-bar-graph': 'led-bar-graph',
  relay: 'relay',
  'spdt-relay': 'relay',
  'ks2e-m-dc5': 'ks2e-m-dc5',

  // Displays
  lcd: 'lcd1602-i2c',
  lcd1602: 'lcd1602-i2c',
  'lcd1602-i2c': 'lcd1602-i2c',
  'i2c-lcd': 'lcd1602-i2c',
  // The LLM examples used to say "wokwi-lcd1602", which resolves to the
  // 21-pin PARALLEL LCD — not the 4-pin I2C backpack the prompt wires to
  // A4/A5. Keep the friendly spelling on the I2C part.
  'wokwi-lcd1602': 'lcd1602-i2c',
  'lcd1602-parallel': 'lcd1602',
  lcd2004: 'lcd2004-i2c',
  'lcd2004-i2c': 'lcd2004-i2c',
  'wokwi-lcd2004': 'lcd2004-i2c',
  oled: 'aicde-ssd1306-i2c-4pin',
  ssd1306: 'aicde-ssd1306-i2c-4pin',
  tft: 'ili9341',
  ili9341: 'ili9341',
  '7segment': '7segment',
  'seven-segment': '7segment',
  tm1637: '7segment',
  epaper: 'epaper-2in13-bw',
  'epaper-1in54': 'epaper-1in54-bw',
  'epaper-2in13': 'epaper-2in13-bw',
  'epaper-2in9': 'epaper-2in9-bw',
  'epaper-4in2': 'epaper-4in2-bw',
  'epaper-7in5': 'epaper-7in5-bw',

  // Sensors
  dht22: 'dht22',
  temperature: 'dht22',
  humidity: 'dht22',
  ultrasonic: 'hc-sr04',
  'hc-sr04': 'hc-sr04',
  hcsr04: 'hc-sr04',
  pir: 'pir-motion-sensor',
  'pir-motion-sensor': 'pir-motion-sensor',
  'motion-sensor': 'pir-motion-sensor',
  motion: 'pir-motion-sensor',
  mpu6050: 'mpu6050',
  gyro: 'mpu6050',
  gyroscope: 'mpu6050',
  accelerometer: 'mpu6050',
  imu: 'mpu6050',
  photoresistor: 'photoresistor-sensor',
  ldr: 'photoresistor-sensor',
  'light-sensor': 'photoresistor-sensor',
  photodiode: 'photodiode',
  bmp280: 'bmp280',
  barometer: 'bmp280',
  'pressure-sensor': 'bmp280',
  'sound-sensor': 'big-sound-sensor',
  'big-sound-sensor': 'big-sound-sensor',
  microphone: 'big-sound-sensor',
  'heart-rate': 'heart-beat-sensor',
  'heart-beat-sensor': 'heart-beat-sensor',
  pulse: 'heart-beat-sensor',
  gps: 'gps-neo6m',
  'gps-neo6m': 'gps-neo6m',
  flame: 'flame-sensor',
  'flame-sensor': 'flame-sensor',
  gas: 'gas-sensor',
  'gas-sensor': 'gas-sensor',
  mq2: 'gas-sensor',
  ntc: 'ntc-temperature-sensor',
  'ntc-temperature-sensor': 'ntc-temperature-sensor',
  thermistor: 'ntc-temperature-sensor',
  hx711: 'hx711',
  'load-cell': 'hx711',

  // Inputs
  pushbutton: 'pushbutton',
  button: 'pushbutton',
  switch: 'slide-switch',
  'slide-switch': 'slide-switch',
  potentiometer: 'potentiometer',
  pot: 'potentiometer',
  joystick: 'analog-joystick',
  'analog-joystick': 'analog-joystick',
  rotary: 'ky-040',
  'rotary-encoder': 'ky-040',
  'ky-040': 'ky-040',
  encoder: 'ky-040',
  keypad: 'membrane-keypad',
  'membrane-keypad': 'membrane-keypad',
  'matrix-keypad': 'membrane-keypad',
  'dip-switch': 'dip-switch-8',
  'dip-switch-8': 'dip-switch-8',

  // Motors & Drivers
  servo: 'servo',
  'servo-motor': 'servo',
  stepper: 'stepper-motor',
  'stepper-motor': 'stepper-motor',
  'biaxial-stepper': 'biaxial-stepper',
  a4988: 'a4988',
  'stepper-driver': 'a4988',
  // NOTE: do NOT alias ULN2003/ULN2803 to a4988 — they are Darlington arrays,
  // not stepper drivers. The old alias quietly installed the wrong part with
  // the wrong pinout. Unknown ids now fall through to catalog search/error.
  l293d: 'motor-driver-l293d',
  'motor-driver': 'motor-driver-l293d',

  // Real-Time Clocks
  rtc: 'ds1307',
  ds1307: 'ds1307',
  ds3231: 'ds3231',

  // Passives & Breadboards
  resistor: 'resistor',
  capacitor: 'capacitor',
  'ceramic-cap': 'capacitor',
  breadboard: 'breadboard',
  'mini-breadboard': 'breadboard-mini',
  'breadboard-mini': 'breadboard-mini',

  // Analog & Power
  'diode-1n4007': 'diode-1n4007',
  'diode-1n4148': 'diode-1n4148',
  '1n4007': 'diode-1n4007',
  '1n4148': 'diode-1n4148',
  diode: 'diode-1n4007',
  zener: 'zener-1n4733',
  '1n4733': 'zener-1n4733',
  '2n2222': 'bjt-2n2222',
  'bjt-2n2222': 'bjt-2n2222',
  npn: 'bjt-2n2222',
  '2n3906': 'bjt-2n3906',
  pnp: 'bjt-2n3906',
  '2n7000': 'mosfet-2n7000',
  mosfet: 'mosfet-2n7000',
  '4n25': 'opto-4n25',
  optocoupler: 'opto-4n25',
  '7805': 'reg-7805',
  'reg-7805': 'reg-7805',
  'battery-9v': 'battery-9v',
  battery: 'battery-9v',
  'battery-aa': 'battery-aa',
  'battery-coin-cell': 'battery-coin-cell',

  // Logic Gates
  'and-gate': 'logic-gate-and',
  'logic-gate-and': 'logic-gate-and',
  'or-gate': 'logic-gate-or',
  'logic-gate-or': 'logic-gate-or',
  'not-gate': 'logic-gate-not',
  'logic-gate-not': 'logic-gate-not',
  'nand-gate': 'logic-gate-nand',
  'logic-gate-nand': 'logic-gate-nand',
  'nor-gate': 'logic-gate-nor',
  'logic-gate-nor': 'logic-gate-nor',
  'xor-gate': 'logic-gate-xor',
  'logic-gate-xor': 'logic-gate-xor',
  '74hc00': 'ic-74hc00',
  '74hc02': 'ic-74hc02',
  '74hc04': 'ic-74hc04',
  '74hc08': 'ic-74hc08',
  '74hc14': 'ic-74hc14',
  '74hc32': 'ic-74hc32',
  '74hc86': 'ic-74hc86',
};

/** Board alias map */
const BOARD_ALIASES: Record<string, BoardKind> = {
  uno: 'arduino-uno',
  'arduino-uno': 'arduino-uno',
  'arduino-uno-r3': 'arduino-uno',
  nano: 'arduino-nano',
  'arduino-nano': 'arduino-nano',
  mega: 'arduino-mega',
  'arduino-mega': 'arduino-mega',
  pico: 'pi-pico-w',
  'pi-pico': 'pi-pico-w',
  'pico-w': 'pi-pico-w',
  'pi-pico-w': 'pi-pico-w',
  'raspberry-pi-pico': 'raspberry-pi-pico',
  esp32: 'esp32',
  'esp32-devkit': 'esp32',
  'esp32-devkit-v1': 'esp32',
  'esp32-devkit-c-v4': 'esp32-devkit-c-v4',
  'esp32-s3': 'esp32-s3',
  'esp32-c3': 'esp32-c3',
  attiny85: 'attiny85',
  'attiny-85': 'attiny85',
};

/** Board kinds the canvas can actually render. Anything else would create a
 *  board with no element and every wire to it would land at (0, 0). */
const VALID_BOARD_KINDS = new Set<string>([
  'arduino-uno',
  'arduino-nano',
  'arduino-mega',
  'raspberry-pi-pico',
  'pi-pico-w',
  'raspberry-pi-zero',
  'raspberry-pi-1',
  'raspberry-pi-2',
  'raspberry-pi-3',
  'raspberry-pi-4',
  'raspberry-pi-5',
  'esp32',
  'esp32-devkit-c-v4',
  'esp32-cam',
  'wemos-lolin32-lite',
  'esp32-s3',
  'xiao-esp32-s3',
  'arduino-nano-esp32',
  'esp32-c3',
  'xiao-esp32-c3',
  'aitewinrobot-esp32c3-supermini',
  'stm32-bluepill',
  'stm32-blackpill',
  'stm32-bluepill-f103cb',
  'stm32-blackpill-f401',
  'stm32-f4-discovery',
  'stm32-olimex-h405',
  'stm32-netduino-plus2',
  'stm32-netduino2',
  'attiny85',
]);

/** Definitions of all client tools provided to the LLM */
export const AGENT_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'set_board',
      description:
        'Places or selects a microcontroller board (Arduino Uno, Raspberry Pi Pico, ESP32, etc.).',
      parameters: {
        type: 'object',
        properties: {
          boardKind: {
            type: 'string',
            description:
              "Board type: 'arduino-uno', 'arduino-nano', 'arduino-mega', 'pi-pico', 'pi-pico-w', 'esp32', 'esp32-s3', 'esp32-c3'",
          },
          x: { type: 'number', description: 'X position in pixels (default 100)' },
          y: { type: 'number', description: 'Y position in pixels (default 100)' },
        },
        required: ['boardKind'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'add_component',
      description:
        'Adds an electronic component to the canvas from the 157+ component catalog (LEDs, Servos, Stepper Motors, A4988 Driver, L293D Motor Driver, Relays, Displays, Sensors, Resistors, etc.).',
      parameters: {
        type: 'object',
        properties: {
          metadataId: {
            type: 'string',
            description:
              "Component ID or common name. E.g. 'stepper-motor', 'a4988', 'servo', 'motor-driver-l293d', 'led', 'resistor', 'pushbutton', 'buzzer', 'potentiometer', 'lcd1602', 'ssd1306', 'dht22', 'hc-sr04', 'relay', 'pir', etc. Use 'list_available_components' to search all 157+ parts.",
          },
          properties: {
            type: 'object',
            description:
              "Optional properties, e.g. { color: 'red' }, { value: '220' }, { pixels: 16 }",
          },
          x: { type: 'number', description: 'Canvas X position (auto-calculated if omitted)' },
          y: { type: 'number', description: 'Canvas Y position (auto-calculated if omitted)' },
        },
        required: ['metadataId'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'list_available_components',
      description:
        'Lists or searches available electronic components in the 157+ part catalog by category or keyword query.',
      parameters: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            description:
              "Optional category filter: 'motors', 'output', 'input', 'sensors', 'displays', 'passive', 'analog', 'logic', 'electromech', 'all'",
          },
          query: {
            type: 'string',
            description:
              "Optional search query to filter components (e.g. 'stepper', 'motor', 'driver', 'sensor', 'display')",
          },
        },
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'remove_component',
      description: 'Removes a component and any connected wires from the canvas by component ID.',
      parameters: {
        type: 'object',
        properties: {
          componentId: { type: 'string', description: 'The unique ID of the component to remove' },
        },
        required: ['componentId'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'clear_canvas',
      description:
        'Removes EVERYTHING from the canvas: all boards, all components, and all wires. Use this when the user says "remove everything", "clear the canvas", or "start over". remove_component only removes parts and leaves the board behind.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'update_component_property',
      description:
        'Updates a property of an existing component (e.g., LED color, resistor resistance value).',
      parameters: {
        type: 'object',
        properties: {
          componentId: { type: 'string', description: 'The ID of the target component' },
          property: {
            type: 'string',
            description: "Property name (e.g. 'color', 'value', 'rotation')",
          },
          value: { description: 'The new value to set' },
        },
        required: ['componentId', 'property', 'value'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'add_wire',
      description:
        'Connects two terminal pins with an auto-routed wire. Pins must be real terminal names (e.g. Arduino Uno 13 -> LED A).',
      parameters: {
        type: 'object',
        properties: {
          from_component: {
            type: 'string',
            description: "Source component ID or board ('board', 'arduino-uno', 'led-1', etc.)",
          },
          from_pin: {
            type: 'string',
            description: "Source pin name, e.g. '13', 'GND.1', '5V', 'A0', 'A', '1', 'STEP', 'PWM'",
          },
          to_component: {
            type: 'string',
            description: 'Destination component ID or board',
          },
          to_pin: {
            type: 'string',
            description: "Destination pin name, e.g. 'A', 'C', '2', 'GND', 'B+', 'DIR'",
          },
          from: {
            type: 'object',
            description:
              'Alternative nested source object: { componentId: string, pinName: string }',
            properties: {
              componentId: { type: 'string' },
              pinName: { type: 'string' },
            },
          },
          to: {
            type: 'object',
            description:
              'Alternative nested destination object: { componentId: string, pinName: string }',
            properties: {
              componentId: { type: 'string' },
              pinName: { type: 'string' },
            },
          },
          color: {
            type: 'string',
            description:
              "Wire color: 'red' (power), 'black' (ground), 'green'/'blue' (signals), 'yellow', 'orange', 'purple'",
          },
        },
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'remove_wire',
      description: 'Removes a wire by its unique wire ID.',
      parameters: {
        type: 'object',
        properties: {
          wireId: { type: 'string', description: 'The unique wire ID to delete' },
        },
        required: ['wireId'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'write_sketch_file',
      description: 'Creates or updates a code file (e.g. sketch.ino) in the Monaco editor.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: "File name, typically 'sketch.ino' or 'main.py'" },
          content: { type: 'string', description: 'The full source code content' },
        },
        required: ['name', 'content'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'read_workspace',
      description:
        'Reads all current canvas boards, placed components, existing wires, and editor sketch files.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'compile_and_check',
      description:
        'Compiles the current sketch for the active board and reports compiler warnings/errors.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'control_simulation',
      description: 'Controls the live simulation engine (start, stop, or reset).',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['start', 'stop', 'reset'],
            description: "Action to perform: 'start', 'stop', or 'reset'",
          },
        },
        required: ['action'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'read_serial_logs',
      description:
        'Reads recent Serial Monitor output emitted by the running microcontroller board.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
];

/**
 * Tag names must mirror `BoardOnCanvas`. The old map only knew four boards and
 * fell back to `wokwi-${boardKind}`, so an unmounted ESP32-C3 / STM32 / Pi was
 * probed with a non-existent element and every wire to it was refused (or
 * misplaced).
 */
const BOARD_TAG_MAP: Record<string, string> = {
  'arduino-uno': 'wokwi-arduino-uno',
  'arduino-nano': 'wokwi-arduino-nano',
  'arduino-mega': 'wokwi-arduino-mega',
  'raspberry-pi-pico': 'aicde-pi-pico-w',
  'pi-pico-w': 'aicde-pi-pico-w',
  'raspberry-pi-zero': 'aicde-raspberry-pi-3',
  'raspberry-pi-1': 'aicde-raspberry-pi-3',
  'raspberry-pi-2': 'aicde-raspberry-pi-3',
  'raspberry-pi-3': 'aicde-raspberry-pi-3',
  'raspberry-pi-4': 'aicde-raspberry-pi-4',
  'raspberry-pi-5': 'aicde-raspberry-pi-5',
  esp32: 'aicde-esp32',
  'esp32-devkit-c-v4': 'aicde-esp32',
  'esp32-cam': 'aicde-esp32',
  'wemos-lolin32-lite': 'aicde-esp32',
  'esp32-s3': 'aicde-esp32',
  'xiao-esp32-s3': 'aicde-esp32',
  'arduino-nano-esp32': 'aicde-esp32',
  'esp32-c3': 'aicde-esp32',
  'xiao-esp32-c3': 'aicde-esp32',
  'aitewinrobot-esp32c3-supermini': 'aicde-esp32',
  'stm32-bluepill': 'aicde-stm32-bluepill',
  'stm32-blackpill': 'aicde-stm32-blackpill',
  'stm32-bluepill-f103cb': 'aicde-stm32-bluepill',
  'stm32-blackpill-f401': 'aicde-stm32-blackpill',
  'stm32-f4-discovery': 'aicde-stm32-f4-discovery',
  'stm32-olimex-h405': 'aicde-stm32-olimex-h405',
  'stm32-netduino-plus2': 'aicde-stm32-netduino-plus2',
  'stm32-netduino2': 'aicde-stm32-netduino2',
  attiny85: 'aicde-attiny85',
};

type TargetEntity =
  | { kind: 'board'; id: string; boardKind: BoardKind; x: number; y: number }
  | { kind: 'component'; id: string; metadataId: string; x: number; y: number; rotation: number };

interface EntityResolution {
  entity: TargetEntity | null;
  candidates: TargetEntity[];
  error?: string;
}

function componentEntity(comp: {
  id: string;
  metadataId: string;
  x: number;
  y: number;
  properties: Record<string, unknown>;
}): TargetEntity {
  return {
    kind: 'component',
    id: comp.id,
    metadataId: comp.metadataId,
    x: comp.x,
    y: comp.y,
    rotation: Number(comp.properties?.rotation) || 0,
  };
}

function boardEntity(board: {
  id: string;
  boardKind: BoardKind;
  x: number;
  y: number;
}): TargetEntity {
  return { kind: 'board', id: board.id, boardKind: board.boardKind, x: board.x, y: board.y };
}

/**
 * Resolves a target identifier to exactly one board/component.
 *
 * Ambiguity is an ERROR, not a silent first-match. The old implementation used
 * `metadataId.includes(lower)` and picked the first hit, so a request to wire
 * "led" in a three-LED project always wired the first LED — one of the ways a
 * wire ended up on the wrong part/body.
 */
function resolveTargetEntity(targetId: string): EntityResolution {
  const none: EntityResolution = { entity: null, candidates: [] };
  if (!targetId) return none;

  const sim = useSimulatorStore.getState();
  const raw = targetId.trim();
  const lower = raw.toLowerCase();

  // ── Boards ──────────────────────────────────────────────────────────────
  const genericBoardNames = new Set([
    'board',
    'the board',
    'mcu',
    'microcontroller',
    'arduino',
    'main board',
    'active board',
  ]);
  if (genericBoardNames.has(lower)) {
    const active = sim.boards.find((b) => b.id === sim.activeBoardId) ?? sim.boards[0];
    return active ? { entity: boardEntity(active), candidates: [] } : none;
  }

  const exactBoardById = sim.boards.find((b) => b.id === raw);
  if (exactBoardById) return { entity: boardEntity(exactBoardById), candidates: [] };

  const boardAlias = BOARD_ALIASES[lower];
  const boardKindMatches = sim.boards.filter(
    (b) =>
      b.boardKind.toLowerCase() === lower ||
      (boardAlias !== undefined && b.boardKind === boardAlias),
  );
  if (boardKindMatches.length === 1) {
    return { entity: boardEntity(boardKindMatches[0]), candidates: [] };
  }
  if (boardKindMatches.length > 1) {
    const candidates = boardKindMatches.map(boardEntity);
    return {
      entity: null,
      candidates,
      error: `"${raw}" matches ${candidates.length} boards. Use an exact board id: ${candidates
        .map((c) => c.id)
        .join(', ')}.`,
    };
  }

  // ── Components: exact instance id ───────────────────────────────────────
  const exactComp = sim.components.find((c) => c.id === raw);
  if (exactComp) return { entity: componentEntity(exactComp), candidates: [] };

  // ── Components: metadata id / alias ─────────────────────────────────────
  // Aliases use wokwi-/aicde- tag spellings ("wokwi-led"), while the store
  // uses catalog ids ("led"). Strip the prefix on both sides.
  const resolvedMetaId = (COMPONENT_ALIASES[lower] ?? lower).replace(/^(wokwi|aicde)-/, '');
  const metaMatches = sim.components.filter(
    (c) =>
      c.metadataId.toLowerCase().replace(/^(wokwi|aicde)-/, '') === resolvedMetaId.toLowerCase(),
  );
  if (metaMatches.length === 1) {
    return { entity: componentEntity(metaMatches[0]), candidates: [] };
  }

  // Multiple parts of the same type: use a colour/label hint when present
  // ("led-red", "red led", "green-led"), otherwise ask for the exact id.
  const colourTokens = ['red', 'green', 'blue', 'yellow', 'white', 'orange', 'purple', 'pink'];
  const hintedColours = colourTokens.filter((c) => lower.includes(c));
  if (metaMatches.length > 1 && hintedColours.length > 0) {
    const colourMatches = metaMatches.filter((c) => {
      const colour = String((c.properties as Record<string, unknown>)?.color ?? '').toLowerCase();
      return colour && hintedColours.includes(colour);
    });
    if (colourMatches.length === 1) {
      return { entity: componentEntity(colourMatches[0]), candidates: [] };
    }
    if (colourMatches.length > 1) {
      const candidates = colourMatches.map(componentEntity);
      return {
        entity: null,
        candidates,
        error: `"${raw}" matches ${candidates.length} parts. Use an exact component id: ${candidates
          .map((c) => c.id)
          .join(', ')}.`,
      };
    }
  }
  if (metaMatches.length > 1) {
    const candidates = metaMatches.map(componentEntity);
    return {
      entity: null,
      candidates,
      error:
        `"${raw}" matches ${candidates.length} ${resolvedMetaId} parts. ` +
        `Use the exact component id returned by add_component: ${candidates
          .map((c) => c.id)
          .join(', ')}.`,
    };
  }

  // ── Components: labels ──────────────────────────────────────────────────
  const labelMatches = sim.components.filter((c) => {
    const label = String((c.properties as Record<string, unknown>)?.label ?? '').toLowerCase();
    return label.length > 0 && label === lower;
  });
  if (labelMatches.length === 1)
    return { entity: componentEntity(labelMatches[0]), candidates: [] };

  // ── Last resort: substring match, but only when unambiguous ─────────────
  const looseMatches = sim.components.filter((c) => {
    const meta = c.metadataId.toLowerCase();
    return meta.includes(lower) || lower.includes(meta);
  });
  if (looseMatches.length === 1)
    return { entity: componentEntity(looseMatches[0]), candidates: [] };
  if (looseMatches.length > 1) {
    if (hintedColours.length > 0) {
      const byColour = looseMatches.filter((c) => {
        const colour = String((c.properties as Record<string, unknown>)?.color ?? '').toLowerCase();
        return colour && hintedColours.includes(colour);
      });
      if (byColour.length === 1) return { entity: componentEntity(byColour[0]), candidates: [] };
    }
    const candidates = looseMatches.map(componentEntity);
    return {
      entity: null,
      candidates,
      error: `"${raw}" is ambiguous. Use an exact component id: ${candidates
        .map((c) => c.id)
        .join(', ')}.`,
    };
  }

  return none;
}

interface PinResolutionResult {
  success: boolean;
  x: number;
  y: number;
  canonicalPinName: string;
  availablePins?: string[];
  error?: string;
}

const HIDDEN_PROBE_HOST_ID = '__aicde_agent_pin_probe__';
const pinInfoCache = new Map<string, PinInfoEntry[]>();

function hiddenProbeHost(): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  let host = document.getElementById(HIDDEN_PROBE_HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = HIDDEN_PROBE_HOST_ID;
    // visibility:hidden (not display:none) so the element still gets a layout
    // box — offsetWidth/Height are required for the rotation math and some
    // wokwi elements only build their pinInfo after being laid out.
    host.style.cssText =
      'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;z-index:-1;';
    document.body.appendChild(host);
  }
  return host;
}

function readPinInfo(el: HTMLElement | null): PinInfoEntry[] {
  if (!el) return [];
  try {
    const info = (el as unknown as { pinInfo?: unknown }).pinInfo;
    return Array.isArray(info) ? (info as PinInfoEntry[]) : [];
  } catch {
    return [];
  }
}

function applyEntityProperties(el: HTMLElement, entity: TargetEntity) {
  try {
    if (entity.kind === 'board') {
      // aicde-esp32 switches its pin layout via this attribute; without it a
      // probe for an S3/C3 reports the classic ESP32 pins.
      el.setAttribute('board-kind', entity.boardKind);
      return;
    }
    const meta = ComponentRegistry.getInstance().getById(entity.metadataId);
    const sim = useSimulatorStore.getState();
    const comp = sim.components.find((c) => c.id === entity.id);
    // Defaults matter: a 7-segment display's pin SET changes with `digits`,
    // a display's changes with `pins`. Reading pinInfo without applying them
    // measured a different part than the one on the canvas.
    const props = { ...(meta?.defaultValues ?? {}), ...(comp?.properties ?? {}) };
    for (const [key, value] of Object.entries(props)) {
      if (key === 'imageData') continue;
      try {
        (el as unknown as Record<string, unknown>)[key] = value;
      } catch {
        /* read-only on some elements */
      }
    }
  } catch {
    /* headless/tests */
  }
}

function tagNameForEntity(entity: TargetEntity): string | null {
  if (entity.kind === 'board')
    return BOARD_TAG_MAP[entity.boardKind] ?? `wokwi-${entity.boardKind}`;
  const meta = ComponentRegistry.getInstance().getById(entity.metadataId);
  return meta?.tagName ?? entity.metadataId ?? null;
}

/**
 * Returns the entity's live pinInfo. If React has not committed the element
 * yet, a temporary element is mounted off-screen with the same tag and
 * properties, measured, and removed. This is what keeps the agent's wiring
 * correct when it adds a part and wires it in the same assistant turn.
 */
function getEntityPinInfo(entity: TargetEntity): PinInfoEntry[] {
  const mounted = typeof document !== 'undefined' ? document.getElementById(entity.id) : null;
  const live = readPinInfo(mounted);
  if (live.length > 0) return live;

  const tagName = tagNameForEntity(entity);
  if (!tagName) return [];
  const cacheKey =
    entity.kind === 'component'
      ? `${entity.metadataId}:${JSON.stringify(useSimulatorStore.getState().components.find((c) => c.id === entity.id)?.properties ?? {})}`
      : `board:${entity.boardKind}`;
  const cached = pinInfoCache.get(cacheKey);
  if (cached) return cached;

  const host = hiddenProbeHost();
  if (!host) return [];
  let probe: HTMLElement | null = null;
  try {
    probe = document.createElement(tagName);
    applyEntityProperties(probe, entity);
    host.appendChild(probe);
    // Force layout so offsetWidth/Height and lazily-built pinInfo are ready.
    void probe.offsetWidth;
    const pins = readPinInfo(probe);
    if (pins.length > 0) pinInfoCache.set(cacheKey, pins);
    return pins;
  } catch {
    return [];
  } finally {
    if (probe && probe.parentNode === host) host.removeChild(probe);
  }
}

/** Waits (up to `timeoutMs`) for React to mount an entity and expose pins. */
async function waitForEntityMounted(entityId: string, timeoutMs = 1500): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const el = document.getElementById(entityId);
    if (el && readPinInfo(el).length > 0) return true;
    // setTimeout (a macrotask) yields to React's scheduler; a microtask would
    // not let the commit happen.
    await new Promise<void>((resolve) => setTimeout(resolve, 40));
  }
  return false;
}

/** Pin names for a component that is not on the canvas yet (catalog/list). */
function getMetadataPinNames(metadata: {
  id: string;
  tagName: string;
  defaultValues?: Record<string, unknown>;
}): string[] {
  const cacheKey = `meta:${metadata.id}:${JSON.stringify(metadata.defaultValues ?? {})}`;
  const cached = pinInfoCache.get(cacheKey);
  if (cached) return cached.map((p) => p.name);

  const host = hiddenProbeHost();
  if (!host) return [];
  let probe: HTMLElement | null = null;
  try {
    probe = document.createElement(metadata.tagName);
    for (const [key, value] of Object.entries(metadata.defaultValues ?? {})) {
      if (key === 'imageData') continue;
      try {
        (probe as unknown as Record<string, unknown>)[key] = value;
      } catch {
        /* read-only */
      }
    }
    host.appendChild(probe);
    void probe.offsetWidth;
    const pins = readPinInfo(probe);
    if (pins.length > 0) pinInfoCache.set(cacheKey, pins);
    return pins.map((p) => p.name);
  } catch {
    return [];
  } finally {
    if (probe && probe.parentNode === host) host.removeChild(probe);
  }
}

/**
 * Rotates an element-space pin around the DynamicComponent wrapper centre.
 * Mirrors `calculatePinPosition`'s rotation branch for the case where the
 * element exists but its wrapper does not (a probe element), using the
 * wrapper size derived from the inner element + 12 px of padding/border.
 */
function rotateProbePin(
  pinX: number,
  pinY: number,
  componentX: number,
  componentY: number,
  rotation: number,
  innerW: number,
  innerH: number,
): { x: number; y: number } {
  const angle = ((rotation % 360) + 360) % 360;
  if (angle === 0) return { x: pinX, y: pinY };
  const wrapperW = innerW + 12;
  const wrapperH = innerH + 12;
  const wrapperLeft = componentX - 6;
  const wrapperTop = componentY - 6;
  const pivotX = wrapperLeft + wrapperW / 2;
  const pivotY = wrapperTop + wrapperH / 2;
  const theta = (angle * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const dx = pinX - pivotX;
  const dy = pinY - pivotY;
  return { x: pivotX + dx * cos - dy * sin, y: pivotY + dx * sin + dy * cos };
}

/**
 * Resolves exact canvas coordinates for a named pin on a board or component.
 * Uses the live DOM element when mounted; otherwise measures an off-screen
 * probe with the same properties AND applies the component's rotation. The
 * old code skipped the rotation branch for detached elements, so a resistor
 * (which defaults to rotation 90°) got its wire endpoint stamped where the
 * UNROTATED pin would be — visually in the middle of the part's body.
 */
function resolvePinCoordinates(entity: TargetEntity, rawPinName: string): PinResolutionResult {
  const pinName = (rawPinName || '').trim();
  if (!pinName) {
    return { success: false, x: 0, y: 0, canonicalPinName: '', error: 'Pin name is empty.' };
  }

  const pinInfo = getEntityPinInfo(entity);
  const available = pinInfo.map((p) => p.name);
  const pin = pinInfo.length > 0 ? findPinInfo(pinInfo, pinName) : undefined;

  if (pinInfo.length > 0 && !pin) {
    return {
      success: false,
      x: entity.kind === 'component' ? entity.x + 6 : entity.x,
      y: entity.kind === 'component' ? entity.y + 6 : entity.y,
      canonicalPinName: pinName,
      availablePins: available,
      error: `Pin '${pinName}' not found on ${entity.id}. Available pins: [${available.join(', ')}]`,
    };
  }

  const posX = entity.kind === 'component' ? entity.x + 6 : entity.x;
  const posY = entity.kind === 'component' ? entity.y + 6 : entity.y;
  const rotation = entity.kind === 'component' ? entity.rotation : 0;

  // No pinInfo at all: the element definition is missing/not upgraded. Return
  // an error rather than stamping a wire at the part origin (the "wire on the
  // body/corner" symptom).
  if (!pin) {
    return {
      success: false,
      x: posX,
      y: posY,
      canonicalPinName: pinName,
      availablePins: available,
      error: `Could not inspect the pins of ${entity.id} (${entity.kind === 'board' ? entity.boardKind : entity.metadataId}). The element is not mounted or its definition is unavailable.`,
    };
  }

  const live = typeof document !== 'undefined' ? document.getElementById(entity.id) : null;
  let x = posX + pin.x;
  let y = posY + pin.y;

  if (rotation !== 0) {
    if (live && live.closest('.dynamic-component-wrapper')) {
      // The live element knows its real wrapper box; reuse the canvas path so
      // agent wires and user wires can never disagree.
      const calc = calculatePinPosition(entity.id, pin.name, posX, posY, rotation, live);
      if (calc) {
        x = calc.x;
        y = calc.y;
      }
    } else {
      const probe = hiddenProbeHost();
      let innerW = 0;
      let innerH = 0;
      let probeEl: HTMLElement | null = null;
      if (probe) {
        const tagName = tagNameForEntity(entity);
        if (tagName) {
          try {
            probeEl = document.createElement(tagName);
            applyEntityProperties(probeEl, entity);
            probe.appendChild(probeEl);
            void probeEl.offsetWidth;
            innerW = probeEl.offsetWidth;
            innerH = probeEl.offsetHeight;
          } catch {
            /* ignore */
          }
        }
      }
      const rotated = rotateProbePin(x, y, posX, posY, rotation, innerW, innerH);
      x = rotated.x;
      y = rotated.y;
      if (probeEl && probeEl.parentNode) probeEl.parentNode.removeChild(probeEl);
    }
  }

  return { success: true, x, y, canonicalPinName: pin.name };
}

/** Rough board footprints used only to reject obviously overlapping agent
 *  placements. The canvas remains the source of truth for exact geometry. */
const BOARD_APPROX_SIZE: Record<string, { w: number; h: number }> = {
  'arduino-uno': { w: 274, h: 202 },
  'arduino-nano': { w: 170, h: 67 },
  'arduino-mega': { w: 388, h: 192 },
  'pi-pico-w': { w: 105, h: 264 },
  esp32: { w: 141, h: 265 },
  'esp32-s3': { w: 128, h: 350 },
  'esp32-c3': { w: 127, h: 215 },
  attiny85: { w: 160, h: 132 },
};

function isPositionFree(
  x: number,
  y: number,
  sim: ReturnType<typeof useSimulatorStore.getState>,
): boolean {
  const board = sim.boards.find((b) => b.id === sim.activeBoardId) ?? sim.boards[0];
  if (board) {
    const size = BOARD_APPROX_SIZE[board.boardKind] ?? { w: 300, h: 200 };
    if (
      x < board.x + size.w + 20 &&
      x + 80 > board.x - 20 &&
      y < board.y + size.h + 20 &&
      y + 60 > board.y - 20
    ) {
      return false;
    }
  }
  return !sim.components.some((c) => Math.abs(c.x - x) < 70 && Math.abs(c.y - y) < 55);
}

/**
 * Main dispatcher to execute a tool requested by the AI Agent.
 */
export async function executeAgentTool(name: string, args: Record<string, any>): Promise<any> {
  const sim = useSimulatorStore.getState();
  const editor = useEditorStore.getState();

  switch (name) {
    case 'set_board': {
      const rawKind = String(args.boardKind || args.board || 'arduino-uno')
        .toLowerCase()
        .trim();
      const boardKind = BOARD_ALIASES[rawKind] || (rawKind as BoardKind);
      if (!VALID_BOARD_KINDS.has(boardKind)) {
        return {
          success: false,
          error: `Unknown board '${rawKind}'. Supported: arduino-uno, arduino-nano, arduino-mega, pi-pico-w, esp32, esp32-s3, esp32-c3, attiny85.`,
        };
      }
      const existingBoard = sim.boards.find((b) => b.boardKind === boardKind);
      if (existingBoard) {
        sim.setActiveBoardId(existingBoard.id);
        await waitForEntityMounted(existingBoard.id);
        const pins = getEntityPinInfo(boardEntity(existingBoard)).map((p) => p.name);
        return {
          success: true,
          message: `Selected existing ${boardKind} board (ID: ${existingBoard.id})`,
          boardId: existingBoard.id,
          pins,
        };
      }
      const x = args.x ?? 100;
      const y = args.y ?? 100;
      const boardId = sim.addBoard(boardKind, x, y);
      const mounted = await waitForEntityMounted(boardId);
      const pins = getEntityPinInfo({
        kind: 'board',
        id: boardId,
        boardKind,
        x,
        y,
      }).map((p) => p.name);
      return {
        success: true,
        message: `Placed ${boardKind} on canvas at (${x}, ${y})`,
        boardId,
        mounted,
        pins,
        hint: pins.length
          ? 'Use these exact pin names in add_wire.'
          : 'Board element did not expose pins yet; add_wire will report the available pins.',
      };
    }

    case 'add_component': {
      await ComponentRegistry.getInstance().load();
      const registry = ComponentRegistry.getInstance();
      const rawId = String(args.metadataId || args.type || args.id || args.name || '')
        .toLowerCase()
        .trim();

      if (!rawId) {
        return { success: false, error: 'add_component requires a metadataId.' };
      }

      // 1) explicit alias (must win over getById, which strips wokwi- and
      //    would turn the model's "wokwi-lcd1602" into the 21-pin parallel LCD
      //    instead of the 4-pin I2C part)
      // 2) exact registry id (getById also strips wokwi-/aicde- prefixes)
      // 3) catalog search, but tell the model what it actually got.
      let metadata: ComponentMetadata | undefined;
      let resolvedVia: 'id' | 'alias' | 'search' = 'id';
      const alias = COMPONENT_ALIASES[rawId];
      if (alias) {
        metadata = registry.getById(alias) ?? undefined;
        resolvedVia = 'alias';
      }
      if (!metadata) {
        metadata = registry.getById(rawId);
      }
      if (!metadata) {
        const hits = registry.search(rawId);
        if (hits.length > 0) {
          metadata = hits[0];
          resolvedVia = 'search';
        }
      }

      if (!metadata) {
        const suggestions = registry
          .search(rawId)
          .slice(0, 6)
          .map((c) => c.id);
        return {
          success: false,
          error: `Component '${rawId}' not found. Use 'list_available_components' to search the catalog.`,
          suggestions,
        };
      }

      const activeBoard = sim.boards.find((b) => b.id === sim.activeBoardId) ?? sim.boards[0];
      const autoPos = getNextComponentPosition(sim.components, activeBoard);
      const requestedX = typeof args.x === 'number' && args.x >= 0 ? args.x : null;
      const requestedY = typeof args.y === 'number' && args.y >= 0 ? args.y : null;
      let x = requestedX ?? autoPos.x;
      let y = requestedY ?? autoPos.y;
      let positionAdjusted = false;
      if (
        requestedX !== null &&
        requestedY !== null &&
        !isPositionFree(requestedX, requestedY, sim)
      ) {
        x = autoPos.x;
        y = autoPos.y;
        positionAdjusted = true;
      }

      const comp = createComponentFromMetadata(metadata, x, y);
      if (args.properties && typeof args.properties === 'object') {
        const safeProps = Object.fromEntries(
          Object.entries(args.properties as Record<string, unknown>).filter(
            ([k]) => k !== 'imageData',
          ),
        );
        comp.properties = { ...comp.properties, ...safeProps };
      }

      sim.recordAddComponent(comp as Parameters<typeof sim.recordAddComponent>[0]);

      // Wait for React to mount the element so subsequent add_wire calls can
      // read its REAL pin layout, including property-dependent variants and
      // rotation. Without this the agent's wires could be computed from a
      // detached prototype and land on the body.
      const mounted = await waitForEntityMounted(comp.id);
      const pins = getEntityPinInfo(componentEntity(comp)).map((p) => p.name);

      return {
        success: true,
        componentId: comp.id,
        metadataId: comp.metadataId,
        requestedId: rawId,
        resolvedVia,
        ...(resolvedVia !== 'id' ? { resolvedFrom: rawId } : {}),
        x: comp.x,
        y: comp.y,
        ...(positionAdjusted
          ? {
              positionAdjusted: true,
              positionNote:
                'Requested coordinates overlapped the board or another part; moved to an empty slot.',
            }
          : {}),
        properties: comp.properties,
        mounted,
        pins,
        message: `Added ${metadata.name} at (${comp.x}, ${comp.y}) with ID: ${comp.id}.`,
        hint: pins.length
          ? 'Wire only to these exact pin names.'
          : 'The element did not expose pins yet; add_wire will report the available pins.',
      };
    }

    case 'list_available_components': {
      await ComponentRegistry.getInstance().load();
      const registry = ComponentRegistry.getInstance();
      let all = registry.getAllComponents();
      if (args.category && args.category !== 'all') {
        const cat = args.category.toLowerCase().trim();
        all = all.filter((c) => c.category?.toLowerCase() === cat);
      }
      if (args.query) {
        const searchHits = registry.search(args.query);
        const hitIds = new Set(searchHits.map((h) => h.id));
        all = all.filter((c) => hitIds.has(c.id));
      }
      const page = all.slice(0, 40);
      return {
        success: true,
        total: all.length,
        // Real pin names matter more than the marketing description: the
        // model was inventing 'A'/'C'/'SIG' names for parts that use
        // '1'/'2'/'GND' and then blaming the simulator. Only generate them
        // for a page-sized result to keep the tool cheap.
        components: page.map((c) => ({
          id: c.id,
          name: c.name,
          category: c.category,
          pinCount: c.pinCount,
          pins: getMetadataPinNames(c),
          description: c.description,
        })),
        hint:
          all.length > 40
            ? `Showing first 40 of ${all.length} matching components. Filter with category or query.`
            : 'Use the exact component id and pin names above with add_component/add_wire.',
      };
    }

    case 'remove_component': {
      const targetId = args.componentId || args.id;
      const comp = sim.components.find((c) => c.id === targetId);
      if (comp) {
        sim.recordRemoveComponent(targetId);
        return {
          success: true,
          message: `Removed component ${comp.metadataId} (${targetId})`,
        };
      }
      // The board is not a component. Accept its id here too so a model that
      // says "remove_component(boardId)" actually removes it instead of
      // falsely reporting an empty workspace.
      const board = sim.boards.find((b) => b.id === targetId);
      if (board) {
        sim.removeBoard(board.id);
        return {
          success: true,
          message: `Removed ${board.boardKind} board (${board.id}) and its wires`,
        };
      }
      return {
        success: false,
        error:
          `'${targetId}' is not a component or board on the canvas. ` +
          'Use read_workspace for the real ids, or clear_canvas to remove everything.',
      };
    }

    case 'clear_canvas': {
      const boardCount = sim.boards.length;
      const componentCount = sim.components.length;
      const wireCount = sim.wires.length;
      // Clear wires first so no dangling endpoints remain, then parts, then
      // boards (removeBoard also drops any wire still attached to them).
      sim.setWires([]);
      sim.setComponents([]);
      for (const board of sim.boards) {
        useSimulatorStore.getState().removeBoard(board.id);
      }
      return {
        success: true,
        message: `Cleared the canvas: removed ${boardCount} board(s), ${componentCount} component(s), and ${wireCount} wire(s).`,
        removed: { boards: boardCount, components: componentCount, wires: wireCount },
      };
    }

    case 'update_component_property': {
      const targetId = args.componentId || args.id;
      const propKey = args.property || args.name || args.key;
      const comp = sim.components.find((c) => c.id === targetId);
      if (!comp) {
        return { success: false, error: `Component with ID '${targetId}' not found.` };
      }
      sim.updateComponent(targetId, {
        properties: { ...comp.properties, [propKey]: args.value },
      });
      return {
        success: true,
        message: `Updated property '${propKey}' of ${comp.metadataId} to ${JSON.stringify(args.value)}`,
      };
    }

    case 'add_wire': {
      const fromCompId = (
        args.from_component ??
        args.fromComponent ??
        args.from?.componentId ??
        args.from?.component ??
        (typeof args.from === 'string' ? args.from.split(':')[0] : '')
      )
        ?.toString()
        .trim();
      const fromPin = (
        args.from_pin ??
        args.fromPin ??
        args.from?.pinName ??
        args.from?.pin ??
        (typeof args.from === 'string' ? args.from.split(':')[1] : '')
      )
        ?.toString()
        .trim();

      const toCompId = (
        args.to_component ??
        args.toComponent ??
        args.to?.componentId ??
        args.to?.component ??
        (typeof args.to === 'string' ? args.to.split(':')[0] : '')
      )
        ?.toString()
        .trim();
      const toPin = (
        args.to_pin ??
        args.toPin ??
        args.to?.pinName ??
        args.to?.pin ??
        (typeof args.to === 'string' ? args.to.split(':')[1] : '')
      )
        ?.toString()
        .trim();

      if (!fromCompId || !fromPin) {
        return { success: false, error: "add_wire requires 'from_component' and 'from_pin'." };
      }
      if (!toCompId || !toPin) {
        return { success: false, error: "add_wire requires 'to_component' and 'to_pin'." };
      }

      const fromResolved = resolveTargetEntity(fromCompId);
      const toResolved = resolveTargetEntity(toCompId);

      if (!fromResolved.entity) {
        return {
          success: false,
          error:
            fromResolved.error ??
            `Start component or board '${fromCompId}' was not found on canvas.`,
          candidates: fromResolved.candidates.map((c) => c.id),
        };
      }
      if (!toResolved.entity) {
        return {
          success: false,
          error:
            toResolved.error ?? `End component or board '${toCompId}' was not found on canvas.`,
          candidates: toResolved.candidates.map((c) => c.id),
        };
      }

      const fromEntity = fromResolved.entity;
      const toEntity = toResolved.entity;

      if (fromEntity.id === toEntity.id) {
        return {
          success: false,
          error: 'Cannot connect a part to itself. Use two different components.',
        };
      }

      const startCoord = resolvePinCoordinates(fromEntity, fromPin);
      if (!startCoord.success) {
        const entityDesc =
          fromEntity.kind === 'component' ? fromEntity.metadataId : fromEntity.boardKind;
        return {
          success: false,
          error: `Pin '${fromPin}' does not exist on '${fromCompId}' (${entityDesc}). ${startCoord.error ?? ''} Please specify a valid pin from availablePins.`,
          availablePins: startCoord.availablePins ?? [],
        };
      }

      const endCoord = resolvePinCoordinates(toEntity, toPin);
      if (!endCoord.success) {
        const entityDesc = toEntity.kind === 'component' ? toEntity.metadataId : toEntity.boardKind;
        return {
          success: false,
          error: `Pin '${toPin}' does not exist on '${toCompId}' (${entityDesc}). ${endCoord.error ?? ''} Please specify a valid pin from availablePins.`,
          availablePins: endCoord.availablePins ?? [],
        };
      }

      // Do not stack duplicate wires when the model repeats a step.
      const duplicate = sim.wires.find(
        (w) =>
          (w.start.componentId === fromEntity.id &&
            w.start.pinName === startCoord.canonicalPinName &&
            w.end.componentId === toEntity.id &&
            w.end.pinName === endCoord.canonicalPinName) ||
          (w.start.componentId === toEntity.id &&
            w.start.pinName === endCoord.canonicalPinName &&
            w.end.componentId === fromEntity.id &&
            w.end.pinName === startCoord.canonicalPinName),
      );
      if (duplicate) {
        return {
          success: true,
          wireId: duplicate.id,
          duplicate: true,
          message: 'Those pins are already connected; kept the existing wire.',
        };
      }

      const startEndpoint: WireEndpoint = {
        componentId: fromEntity.id,
        pinName: startCoord.canonicalPinName,
        x: startCoord.x,
        y: startCoord.y,
      };

      const endEndpoint: WireEndpoint = {
        componentId: toEntity.id,
        pinName: endCoord.canonicalPinName,
        x: endCoord.x,
        y: endCoord.y,
      };

      const wireColor = args.color || autoWireColor(startCoord.canonicalPinName);

      // Route around obstacles
      const obstacles = collectComponentObstacles(sim.components, [fromEntity.id, toEntity.id]);
      const segments = collectWireSegments(sim.wires);
      const routed = routeAroundObstacles(
        { x: startCoord.x, y: startCoord.y },
        { x: endCoord.x, y: endCoord.y },
        obstacles,
        segments,
      );

      const elbow = previewElbow({ x: startCoord.x, y: startCoord.y }, endCoord.x, endCoord.y);
      const waypoints = routed
        ? normalizeWireWaypoints({ x: startCoord.x, y: startCoord.y }, routed, {
            x: endCoord.x,
            y: endCoord.y,
          })
        : elbow
          ? [elbow]
          : [];

      const newWire: Wire = {
        id: `wire-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        start: startEndpoint,
        end: endEndpoint,
        waypoints,
        color: wireColor,
        autoRouted: true,
      };

      sim.recordAddWire(newWire);
      return {
        success: true,
        wireId: newWire.id,
        color: wireColor,
        message: `Connected ${fromEntity.id}:${startCoord.canonicalPinName} -> ${toEntity.id}:${endCoord.canonicalPinName} with ${wireColor} wire.`,
      };
    }

    case 'remove_wire': {
      const wire = sim.wires.find((w) => w.id === args.wireId);
      if (!wire) return { success: false, error: `Wire with ID '${args.wireId}' not found.` };
      sim.removeWire(args.wireId);
      return { success: true, message: `Removed wire ${args.wireId}` };
    }

    case 'write_sketch_file': {
      const fileName = args.name || 'sketch.ino';
      const content = args.content || '';
      const existing = editor.files.find((f) => f.name === fileName);

      if (existing) {
        editor.setFileContent(existing.id, content);
        return { success: true, message: `Updated file '${fileName}' (${content.length} bytes)` };
      } else {
        const fileId = editor.createFile(fileName);
        editor.setFileContent(fileId, content);
        editor.openFile(fileId);
        return { success: true, message: `Created file '${fileName}' (${content.length} bytes)` };
      }
    }

    case 'read_workspace': {
      const activeBoard = sim.boards.find((b) => b.id === sim.activeBoardId) ?? sim.boards[0];
      return {
        // The model repeatedly claimed "workspace is empty" while a board was
        // still visible. Give it an unambiguous, single source of truth.
        isEmpty: sim.boards.length === 0 && sim.components.length === 0 && sim.wires.length === 0,
        counts: {
          boards: sim.boards.length,
          components: sim.components.length,
          wires: sim.wires.length,
        },
        boards: sim.boards.map((b) => ({
          id: b.id,
          kind: b.boardKind,
          active: b.id === sim.activeBoardId,
          x: b.x,
          y: b.y,
        })),
        board: activeBoard
          ? {
              id: activeBoard.id,
              kind: activeBoard.boardKind,
              running: activeBoard.running,
              language: activeBoard.languageMode,
              pins: getEntityPinInfo(boardEntity(activeBoard)).map((p) => p.name),
            }
          : null,
        components: sim.components.map((c) => ({
          id: c.id,
          metadataId: c.metadataId,
          x: c.x,
          y: c.y,
          pins: getEntityPinInfo(componentEntity(c)).map((p) => p.name),
          properties: c.properties,
        })),
        wires: sim.wires.map((w) => ({
          id: w.id,
          from: `${w.start.componentId}:${w.start.pinName}`,
          to: `${w.end.componentId}:${w.end.pinName}`,
          color: w.color,
        })),
        files: editor.files.map((f) => ({
          id: f.id,
          name: f.name,
          preview: f.content.length > 300 ? f.content.slice(0, 300) + '...' : f.content,
        })),
      };
    }

    case 'compile_and_check': {
      const activeBoard = sim.boards.find((b) => b.id === sim.activeBoardId) ?? sim.boards[0];
      if (!activeBoard) {
        return { success: false, error: 'No microcontroller board on canvas to compile for.' };
      }

      useCompileLogsStore.getState().clear();
      const logs: string[] = [];

      try {
        const outcome = await compileBoardForFlash(activeBoard, (line) => {
          logs.push(line);
          useCompileLogsStore.getState().appendLogs([
            {
              timestamp: new Date(),
              type: line.includes('error:') ? 'error' : 'info',
              message: line,
            },
          ]);
        });

        if (outcome.ok) {
          return {
            success: true,
            message: 'Compilation succeeded! Binary generated and loaded.',
            elapsedMs: outcome.elapsedMs,
          };
        } else {
          return {
            success: false,
            error: outcome.error || 'Compilation failed',
            logs: logs.slice(-15).join('\n'),
            message: 'Compilation errors detected. Inspect error message to self-correct.',
          };
        }
      } catch (err: any) {
        return { success: false, error: err?.message || String(err) };
      }
    }

    case 'control_simulation': {
      if (args.action === 'start') {
        sim.startSimulation();
        return { success: true, message: 'Simulation started.' };
      } else if (args.action === 'stop') {
        sim.stopSimulation();
        return { success: true, message: 'Simulation stopped.' };
      } else if (args.action === 'reset') {
        sim.resetSimulation();
        return { success: true, message: 'Simulation reset.' };
      }
      return { success: false, error: `Unknown action '${args.action}'` };
    }

    case 'read_serial_logs': {
      const activeBoard = sim.boards.find((b) => b.id === sim.activeBoardId) ?? sim.boards[0];
      const output = activeBoard?.serialOutput || '';
      return {
        serialOutput: output.slice(-1000),
        message: output ? 'Recent serial output captured' : 'No serial output recorded yet',
      };
    }

    default:
      return { success: false, error: `Unknown tool: ${name}` };
  }
}

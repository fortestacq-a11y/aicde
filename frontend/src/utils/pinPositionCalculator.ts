/**
 * Pin Position Calculator
 *
 * Converts pin coordinates from element space to canvas space (pixels).
 * This is the CRITICAL piece for wire system - without accurate pin positions,
 * wires cannot connect properly to components.
 *
 * Coordinate Systems:
 * 1. Element Space: Pin positions in pinInfo are in CSS pixels relative to element origin
 * 2. Canvas Space: Absolute positioning in pixels on the canvas
 *
 * Note: wokwi-elements pinInfo x/y are already in CSS pixels.
 */

export interface PinInfoEntry {
  name: string;
  x: number;
  y: number;
  description?: string;
  [key: string]: unknown;
}

/**
 * Resolves a human/LLM-written pin name against a component's `pinInfo`
 * list, applying the same exact/case-insensitive/suffix/alias rules the
 * canvas uses when a user clicks a pin. Extracted so the AI agent cannot
 * drift from the manual wiring path: both now agree on what "GND", "A0",
 * "D13" or "SIG" means for a given part.
 */
export function findPinInfo<T extends { name: string; description?: string }>(
  pinInfo: T[],
  pinName: string,
): T | undefined {
  // 1. Exact match
  let pin = pinInfo.find((p) => p.name === pinName);

  // 2. Case-insensitive match (e.g. 'vcc' -> 'VCC', 'a' -> 'A', 'trig' -> 'TRIG')
  if (!pin) {
    pin = pinInfo.find((p) => p.name.toLowerCase() === pinName.toLowerCase());
  }

  // Fallback: try numbered variant (e.g. GND → GND.1) for pins that have suffix variants
  if (!pin && !pinName.includes('.')) {
    pin = pinInfo.find(
      (p) => p.name === `${pinName}.1` || p.name.toLowerCase() === `${pinName.toLowerCase()}.1`,
    );
  }
  // Fallback: GP-prefix → match description field (e.g. 'GP15' → description 'GPIO15')
  if (!pin && pinName.toUpperCase().startsWith('GP')) {
    const gpioNum = parseInt(pinName.substring(2), 10);
    if (!isNaN(gpioNum)) {
      pin = pinInfo.find((p) => p.description === `GPIO${gpioNum}`);
    }
  }
  // Generic alias fallbacks
  if (!pin) {
    const norm = pinName.toUpperCase().trim();
    const candidates: string[] = [];
    const dot = pinName.match(/^(.+)\.\d+$/);
    if (dot) candidates.push(dot[1]); // GND.1 -> GND (esp32 classic)
    if (norm === '3.3V' || norm === '3V3' || norm === '3V')
      candidates.push('3V3', '3V3.1', '3.3V', '3V');
    if (norm === '5V' || norm === 'VCC' || norm === 'VIN')
      candidates.push('5V', '5V.1', 'VCC', 'VBUS', 'VIN', 'V+');
    if (norm === 'GND' || norm === 'GROUND' || norm === 'GND2' || norm === 'GND3')
      candidates.push('GND.1', 'GND.2', 'GND.3', 'GND');
    const dNum = norm.match(/^D(\d+)$/);
    if (dNum) candidates.push(dNum[1], `GP${dNum[1]}`); // D13 -> 13
    if (/^\d+$/.test(norm)) candidates.push(`D${norm}`, `GP${norm}`);
    if (norm === '36') candidates.push('VP'); // ESP32 devkit silk for GPIO36
    if (norm === '39') candidates.push('VN'); // ESP32 devkit silk for GPIO39

    // Stepper motor coil terminals (A-, A+, B+, B-)
    if (norm === 'IN1' || norm === '1' || norm === 'STEP1') candidates.push('A-', '1');
    if (norm === 'IN2' || norm === '2' || norm === 'STEP2') candidates.push('A+', '2');
    if (norm === 'IN3' || norm === '3' || norm === 'STEP3') candidates.push('B+', '3');
    if (norm === 'IN4' || norm === '4' || norm === 'STEP4') candidates.push('B-', '4');
    if (norm === 'A') candidates.push('A+');
    if (norm === 'B') candidates.push('B+');

    // LED terminals
    if (norm === 'ANODE' || norm === '+' || norm === 'POS') candidates.push('A');
    if (norm === 'CATHODE' || norm === '-' || norm === 'NEG') candidates.push('C');

    // Servo terminals
    if (norm === 'PWM' || norm === 'SIG' || norm === 'SIGNAL') candidates.push('PWM', 'SIG', '1');
    if (norm === 'V+' || norm === 'VCC' || norm === '5V') candidates.push('V+', 'VCC', '2');

    // Potentiometer terminals
    if (norm === 'SIG' || norm === 'OUT' || norm === 'WIPER') candidates.push('SIG', 'out');

    // Button terminals
    if (norm === '1') candidates.push('1.l', '1.r');
    if (norm === '2') candidates.push('2.r', '2.l');

    // Ultrasonic terminals
    if (norm === 'TRIG' || norm === 'TRIGGER') candidates.push('TRIG');
    if (norm === 'ECHO') candidates.push('ECHO');

    for (const c of candidates) {
      pin = pinInfo.find((p) => p.name === c || p.name.toLowerCase() === c.toLowerCase());
      if (pin) break;
    }
  }

  return pin;
}

/**
 * Calculates the absolute canvas position of a specific pin.
 *
 * @param componentId - The DOM ID of the component element
 * @param pinName - The name of the pin (e.g., 'A', 'C', 'GND.1', '13')
 * @param componentX - Component's X position on canvas (pixels). For a
 *   rotated component this is still the UNROTATED inner-element top-left
 *   (callers already add the wrapper offset of 4 horizontal / 6 vertical).
 * @param componentY - Component's Y position on canvas (pixels)
 * @param rotation - Optional CSS rotation in degrees applied to the
 *   component's wrapper (0 / 90 / 180 / 270). When non-zero the pin
 *   position is rotated around the wrapper's center so wire endpoints
 *   land on the visually-rotated pin instead of the old layout-space pin.
 * @returns Absolute canvas coordinates { x, y } or null if pin not found
 */
export function calculatePinPosition(
  componentId: string,
  pinName: string,
  componentX: number,
  componentY: number,
  rotation: number = 0,
  fallbackElement?: HTMLElement | null,
): { x: number; y: number } | null {
  // Get the DOM element or use fallback (e.g. unmounted element instantiated from tagName)
  const element =
    (typeof document !== 'undefined' ? document.getElementById(componentId) : null) ??
    fallbackElement ??
    null;
  if (!element) {
    if (import.meta.env.MODE !== 'test') {
      console.warn(`[pinPositionCalculator] Component ${componentId} not found in DOM`);
    }
    return null;
  }

  // Access the pinInfo property (all wokwi-elements expose this)
  const pinInfo = (element as any).pinInfo;
  if (!pinInfo || !Array.isArray(pinInfo)) {
    if (import.meta.env.MODE !== 'test') {
      console.warn(`[pinPositionCalculator] Component ${componentId} does not have pinInfo`);
    }
    return null;
  }

  const pin = findPinInfo(pinInfo, pinName);
  if (!pin) {
    console.warn(`[pinPositionCalculator] Pin ${pinName} not found on component ${componentId}`);
    console.warn(
      `Available pins:`,
      pinInfo.map((p: any) => p.name),
    );
    return null;
  }

  // Unrotated pin position in canvas space.
  let pinX = componentX + pin.x;
  let pinY = componentY + pin.y;

  // Rotation: the DynamicComponent wrapper applies
  //   transform: rotate(<deg>deg);  transform-origin: center center;
  // around its OWN center (the wrapper, not the inner web component). So
  // when the user rotates 90° the pin moves on an arc centered on the
  // wrapper center, not on the component origin or the pin's own axis.
  //
  // We compute the wrapper center in canvas space from `offsetWidth /
  // offsetHeight` of the wrapper — those reflect the layout box and are
  // UNAFFECTED by CSS transforms, so reading them right after a state
  // change but before React commits the new transform is safe.
  //
  // Wrapper top-left ≈ inner-element top-left minus the wrapper padding
  // + border. The DynamicComponent wrapper has padding:4px + border:2px
  // on EVERY side → the inner element sits 6 px in from the wrapper on
  // both axes. updateWirePositions / recalculateAllWirePositions add
  // (+6, +6) to component.x / component.y to land on the inner-element
  // top-left, so the wrapper top-left is (componentX - 6, componentY - 6).
  // The earlier code used (+4, +6) — a 2 px X bias that was invisible
  // unrotated (a wire endpoint two pixels off looks fine) but rotated
  // with the component, surfacing as an obvious "wires disconnected
  // from the pin" once the user pressed R.
  const angle = ((rotation % 360) + 360) % 360;
  if (angle !== 0) {
    const wrapper = element.closest('.dynamic-component-wrapper') as HTMLElement | null;
    if (wrapper) {
      const wrapperW = wrapper.offsetWidth;
      const wrapperH = wrapper.offsetHeight;
      const wrapperLeft = componentX - 6;
      const wrapperTop = componentY - 6;
      const pivotX = wrapperLeft + wrapperW / 2;
      const pivotY = wrapperTop + wrapperH / 2;
      const theta = (angle * Math.PI) / 180;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const dx = pinX - pivotX;
      const dy = pinY - pivotY;
      pinX = pivotX + (dx * cos - dy * sin);
      pinY = pivotY + (dx * sin + dy * cos);
    }
  }

  return { x: pinX, y: pinY };
}

/**
 * Rotate a pin's element-space (x, y) around the DynamicComponent wrapper
 * centre, returning coordinates LOCAL to the pin-overlay container (whose
 * origin is the inner element top-left, i.e. component pos + wrapper inset).
 *
 * Shared by every always-/hover-rendered pin layer (wire-target boxes,
 * seated-pin markers) so they can never drift apart: the wrapper is rotated
 * by CSS `transform: rotate()` about `center center`, but the overlay layers
 * live OUTSIDE that wrapper and must reproduce the rotation manually.
 * `wrapperBox` is the wrapper's UNROTATED layout box (offsetWidth/Height),
 * which is what CSS rotates around; pass null (or angle 0) to skip rotation.
 */
export function rotatePinLocal(
  x: number,
  y: number,
  rotation: number,
  wrapperBox: { w: number; h: number } | null,
  wrapperOffsetX: number,
  wrapperOffsetY: number,
): { x: number; y: number } {
  const angle = ((rotation % 360) + 360) % 360;
  if (angle === 0 || !wrapperBox) return { x, y };
  const pivotX = -wrapperOffsetX + wrapperBox.w / 2;
  const pivotY = -wrapperOffsetY + wrapperBox.h / 2;
  const theta = (angle * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const dx = x - pivotX;
  const dy = y - pivotY;
  return { x: pivotX + dx * cos - dy * sin, y: pivotY + dx * sin + dy * cos };
}

/**
 * Gets all pins for a component with their absolute canvas positions.
 * Useful for rendering pin overlays and finding nearby pins.
 *
 * @param componentId - The DOM ID of the component element
 * @param componentX - Component's X position on canvas
 * @param componentY - Component's Y position on canvas
 * @returns Array of pins with absolute positions and signal info
 */
export function getAllPinPositions(
  componentId: string,
  componentX: number,
  componentY: number,
): Array<{ name: string; x: number; y: number; signals: any[] }> {
  const element = document.getElementById(componentId);
  if (!element) return [];

  const pinInfo = (element as any).pinInfo;
  if (!pinInfo || !Array.isArray(pinInfo)) return [];

  return pinInfo.map((pin: any) => ({
    name: pin.name,
    x: componentX + pin.x,
    y: componentY + pin.y,
    signals: pin.signals || [],
  }));
}

/**
 * Finds the closest pin to a given canvas position.
 * Useful for snapping wire endpoints to nearby pins.
 *
 * @param componentId - The component to search
 * @param componentX - Component's X position
 * @param componentY - Component's Y position
 * @param targetX - Target X coordinate to find nearest pin
 * @param targetY - Target Y coordinate to find nearest pin
 * @param maxDistance - Maximum distance in pixels to consider (default 20)
 * @returns Closest pin info or null if none within maxDistance
 */
export function findClosestPin(
  componentId: string,
  componentX: number,
  componentY: number,
  targetX: number,
  targetY: number,
  maxDistance: number = 20,
): { name: string; x: number; y: number; signals: any[] } | null {
  const pins = getAllPinPositions(componentId, componentX, componentY);

  let closestPin: { name: string; x: number; y: number; signals: any[] } | null = null;
  let minDistance = maxDistance;

  for (const pin of pins) {
    const distance = Math.sqrt(Math.pow(pin.x - targetX, 2) + Math.pow(pin.y - targetY, 2));

    if (distance < minDistance) {
      minDistance = distance;
      closestPin = pin;
    }
  }

  return closestPin;
}

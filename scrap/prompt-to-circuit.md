# Scrap & Architecture Notes: Prompt to Circuit

## 1. Core Workflow
1. **User Prompt** -> Natural language intent (e.g., "Blink red LED on pin 13 with 220-ohm resistor").
2. **LLM Tool Invocation** -> LLM receives available components, pin catalogs, and tools. Emits structured tool calls (`set_board`, `add_component`, `add_wire`, `write_sketch_file`).
3. **Canvas Auto-Layout Engine** -> Places board at default coordinates `(100, 100)` and components on a dynamic grid/column to the right with bounding box spacing.
4. **Pin Coordinate Resolver** -> Resolves pin names (`A`, `C`, `13`, `GND`) to canvas pixel coordinates using `pinPositionCalculator.ts` and element `pinInfo`.
5. **Store Dispatch** -> Directly updates `useSimulatorStore` (`components[]`, `wires[]`) and `useEditorStore` (`files[]`).
6. **Verification & Self-Correction Loop** -> Compiles `sketch.ino` via backend. If errors exist, feeds compiler output back to the LLM to auto-fix.

## 2. Component Pin & Connection Reference
- **Arduino Uno**: Pins `0`..`13`, `A0`..`A5`, `5V`, `3.3V`, `GND.1`, `GND.2`, `GND.3`
- **LED (`wokwi-led`)**: `A` (Anode), `C` (Cathode)
- **Resistor (`wokwi-resistor`)**: `1`, `2`
- **Pushbutton (`wokwi-pushbutton`)**: `1.l`, `2.l`, `1.r`, `2.r`
- **Potentiometer (`wokwi-potentiometer`)**: `GND`, `SIG`, `VCC`
- **Ultrasonic (`wokwi-hc-sr04`)**: `VCC`, `TRIG`, `ECHO`, `GND`
- **Servo (`wokwi-servo`)**: `GND`, `PWM`, `V+`
- **I2C LCD (`wokwi-lcd1602`)**: `GND`, `VCC`, `SDA`, `SCL`

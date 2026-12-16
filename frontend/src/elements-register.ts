/**
 * Side-effect module: register every custom element (upstream wokwi +
 * aicde-local) without pulling in any React component. Import this when you
 * need `document.createElement('wokwi-…')` to resolve — e.g. pin-metadata
 * introspection in tests/generators — but don't want DynamicComponent's
 * store/simulation dependency graph.
 */

import '@wokwi/elements';
import './aicde-elements';

// Element classes that live next to their React wrappers instead of in
// aicde-elements/ (each module self-registers its tags, guarded against
// double-registration and non-DOM environments).
import './components/aicde-components/Attiny85Element';
import './components/aicde-components/Bmp280Element';
import './components/aicde-components/DiodeElements';
import './components/aicde-components/Ds3231Element';
import './components/aicde-components/EPaperElement';
import './components/aicde-components/Esp32Element';
import './components/aicde-components/FlipFlopElements';
import './components/aicde-components/GpsNeo6mElement';
import './components/aicde-components/IC74HC595';
import './components/aicde-components/LogicGateElements';
import './components/aicde-components/LogicICElements';
import './components/aicde-components/MotorDriverElements';
import './components/aicde-components/OpAmpElements';
import './components/aicde-components/PiPicoWElement';
import './components/aicde-components/PowerElements';
import './components/aicde-components/RaspberryPi3Element';
import './components/aicde-components/RaspberryPi4Element';
import './components/aicde-components/RaspberryPi5Element';
import './components/aicde-components/RelayElements';
import './components/aicde-components/Ssd1306I2cElement';
import './components/aicde-components/Stm32BluePillElement';
import './components/aicde-components/TransistorElements';

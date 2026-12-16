# AICDE Native AI Agent — Component & Pin Catalog

## 1. Microcontroller Boards

| Board Kind | Board Name | Pin Names | Default Position |
|---|---|---|---|
| `arduino-uno` | Arduino Uno R3 | `0`..`13`, `A0`..`A5`, `5V`, `3.3V`, `GND.1`, `GND.2`, `GND.3`, `AREF`, `RESET`, `IOREF` | `(100, 100)` |
| `pi-pico-w` | Raspberry Pi Pico W | `GP0`..`GP28`, `3V3`, `GND.1`..`GND.8`, `VBUS`, `VSYS`, `ADC_VREF` | `(100, 100)` |
| `esp32` | ESP32 DevKit v1 | `D0`..`D35`, `3V3`, `5V`, `GND.1`..`GND.3`, `CLK`, `TX`, `RX` | `(100, 100)` |

## 2. Common Electronic Components

| Component | `metadataId` | Default Properties | Available Pins | Pin Roles |
|---|---|---|---|---|
| **LED** | `wokwi-led` | `{ color: 'red' }` | `A`, `C` | `A` = Anode (+), `C` = Cathode (-) |
| **Resistor** | `wokwi-resistor` | `{ value: '220' }` | `1`, `2` | Passive (bidirectional) |
| **Push Button** | `wokwi-pushbutton` | `{ color: 'green' }` | `1.l`, `2.l`, `1.r`, `2.r` | `1.*` = side 1, `2.*` = side 2 |
| **Buzzer** | `wokwi-buzzer` | `{}` | `1`, `2` | `1` = Signal / +, `2` = GND |
| **Servo Motor** | `wokwi-servo` | `{}` | `GND`, `PWM`, `V+` | `PWM` = Control pin, `V+` = Power |
| **Potentiometer** | `wokwi-potentiometer` | `{}` | `GND`, `SIG`, `VCC` | `SIG` = Analog wiper out |
| **Ultrasonic HC-SR04** | `wokwi-hc-sr04` | `{}` | `VCC`, `TRIG`, `ECHO`, `GND` | `TRIG` = Pulse in, `ECHO` = Echo out |
| **DHT22 Temp/Humidity** | `wokwi-dht22` | `{}` | `VCC`, `SDA`, `NC`, `GND` | `SDA` = One-wire data |
| **I2C LCD 1602** | `wokwi-lcd1602` | `{ pins: 'i2c' }` | `GND`, `VCC`, `SDA`, `SCL` | I2C display interface |
| **SSD1306 OLED (I2C)** | `aicde-ssd1306-i2c-4pin` | `{}` | `GND`, `VCC`, `SCL`, `SDA` | I2C OLED display |
| **NeoPixel Ring** | `wokwi-neopixel` | `{ pixels: 16 }` | `VSS`, `DIN`, `VDD`, `DOUT` | `DIN` = Data In, `DOUT` = Cascade Out |
| **Photoresistor (LDR)** | `wokwi-photoresistor-sensor` | `{}` | `VCC`, `GND`, `DO`, `AO` | `AO` = Analog Out, `DO` = Digital Threshold |

## 3. Standard Wire Color Conventions
- **Power (5V / 3.3V / VCC / V+)**: `"red"`
- **Ground (GND / VSS / C)**: `"black"`
- **Digital Signals**: `"green"`, `"blue"`, `"yellow"`, `"purple"`
- **Analog Signals**: `"orange"`
- **I2C SDA**: `"blue"`, **I2C SCL**: `"yellow"`

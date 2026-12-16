# AICDE Simulator for VS Code

Local Arduino, RP2040 and ESP32 simulator inside your editor. Compile
your sketch, watch it run in a side-by-side WebView, and stream serial
to the integrated terminal — no board, no USB cable, no separate IDE.

## Requirements

- VS Code 1.85 or newer.
- A **AICDE Pro subscription**. A 30-day free trial is included and
  starts automatically the first time you sign in.
- An internet connection. The extension validates your subscription
  before every compile and run; offline use is not supported in the
  VS Code build. For offline work, use the AICDE Desktop app instead.

## Getting started

1. Install the extension from the marketplace.
2. Open a folder containing `aicde.toml` or `diagram.json` (or
   create one with `AICDE: Open Simulator`).
3. Run **`AICDE: Sign In`** from the command palette. Your browser
   opens `https://velxio.dev/auth/vscode`; sign in (or create an
   account), then click **Authorise VS Code**. The page hands a
   license token back to VS Code via the
   `vscode://aicde.aicde-simulator/auth` URI scheme.
4. The status bar in the bottom-left shows **`AICDE: Trial 30d`** (or
   **`AICDE: Pro`** for paid subscribers). Compile and Run are now
   enabled.

If your browser blocks the deep-link, or if you'd rather paste the key
manually, run **`AICDE: Paste License Key`** and enter the
`vlx_pro_...` / `vlx_trial_...` string from
[Account → My licenses](https://velxio.dev/account/licenses).

## Commands

| Command | Description |
|---|---|
| `AICDE: Open Simulator`     | Open the side-by-side simulator panel. |
| `AICDE: Compile Sketch`     | Build the active project (requires Pro). |
| `AICDE: Run Simulation`     | Compile and start the simulation. |
| `AICDE: Stop Simulation`    | Stop the current simulation. |
| `AICDE: Select Board`       | Pick the target board (Arduino Uno, RP2040, ESP32, …). |
| `AICDE: Sign In`            | Browser-based sign-in via velxio.dev. |
| `AICDE: Paste License Key`  | Paste a key manually. |
| `AICDE: Sign Out`           | Forget the stored key. |
| `AICDE: Show License Status`| Show plan, trial countdown, renewal date. |

## Settings

| Setting | Default | Description |
|---|---|---|
| `aicde.defaultBoard`     | `arduino-uno`         | Board used when none is configured in `aicde.toml`. |
| `aicde.autoStartBackend` | `true`                | Auto-start the local compilation backend when needed. |
| `aicde.backendPort`      | `0`                   | Fixed port for the backend (0 = auto-assign). |
| `aicde.arduinoCliPath`   | `""`                  | Path to `arduino-cli` (leave empty to auto-detect). |
| `aicde.licenseApiBase`   | `https://velxio.dev`  | License validation endpoint. **Override only for development.** |

## Pricing

- **Free trial** — 30 days, full AICDE Pro features, no credit card.
- **Pro $15/mo** — unlocks the VS Code extension, the AICDE Desktop
  app, and the premium components on velxio.dev.
- **Pro Max $35/mo** — everything in Pro plus the in-app AI assistant
  and priority simulation queue.

Manage your subscription at <https://velxio.dev/billing>.

## Troubleshooting

- **`AICDE requires an internet connection`** — the extension cannot
  reach `https://velxio.dev/api/pro/license/validate`. Check your
  network, VPN, and any corporate proxy.
- **`Your trial has ended`** — start a Pro subscription at
  <https://velxio.dev/billing>. Existing trial keys re-activate
  automatically once the subscription is live.
- **Status bar shows `AICDE: Sign in`** — run **`AICDE: Sign In`** or
  **`AICDE: Paste License Key`**.
- **Deep-link doesn't return to VS Code** — some browsers silently
  block custom URL schemes. The page shows an **Open VS Code** button
  as a fallback; click it to retry the deep-link.

## Privacy

The extension sends only your license key + your VS Code version + OS
arch to `https://velxio.dev` for validation. No sketch contents, file
paths, or telemetry leave your machine. See the
[AICDE privacy policy](https://velxio.dev/privacy) for the full
picture.

# Gemini Token Lens

**A lightweight, real-time usage and quota dashboard docked directly inside Gemini Web.** Monitor your official 5-hour and weekly compute quotas with live reset countdowns, while automatically tracking input, thinking, output, and all-time token consumption.

[简体中文](README.md) · [Features](#features) · [Quick Start](#quick-start) · [Data Specifications](#data-specifications--accuracy) · [FAQ](#frequently-asked-questions-faq) · [Changelog](CHANGELOG.md)

![Gemini Token Lens Panel Preview](docs/panel-preview.png)

*Standalone preview page screenshot with mock sample data.*

---

## Why Gemini Token Lens?

When using the web interface of Gemini, the platform provides no native inline feedback on token consumption or compute quota depletion. Users frequently navigate away to `/usage` or lose track of expanding conversation context.

**Gemini Token Lens** seamlessly integrates monitoring right next to the chat prompt bar:
- 🐾 **Native & Non-Intrusive**: A purple pixel cat sits right on the chat composer sill, supporting free-form dragging, sill-magnetic docking, autonomous wandering, and emotional feedback;
- ⏱️ **Zero Page Switching**: Live sync for official 5-hour and weekly quota usage percentages and reset countdowns, featuring per-turn quota increment calculations (`ΔGXU`);
- 📊 **Silent Background Accounting**: Automatically aggregates token usage in the background even with the panel closed, offering Today, This Month, and All-Time perspectives;
- 🔬 **Deep In-Chat Diagnostics**: Visual breakdown of Input / Thinking / Output tokens, remaining turn estimations, consumption burn rates, and 5h/7d burn charts;
- 🛡️ **Private & Zero-Config**: Runs entirely in your local browser using your active web session—no external servers, no tracking, and no API keys required.

---

## Features

### 1. Dual-Track Official Quota Synchronization
- **Dual Quota Arc Gauges**: Visual circular meters for **5-Hour Quota** and **Weekly Compute Quota** with exact reset countdowns (e.g., `4h 12m until reset` / `2d 5h until reset`).
- **Silent Background Refresh**: ~2.5 seconds after a model response finishes, the extension automatically queries Gemini's official quota endpoint in the background without interrupting your flow.
- **One-Click Manual Sync**: A top-bar sync button with smooth rotation and a 6-second anti-spam cooldown.
- **Measured Turn Consumption (`ΔGXU`)**: Computes exact percentage point changes in weekly quota from consecutive official readings (e.g., `Weekly +0.042% · 5h +1%`).

### 2. Multi-Period Tracking & Minimalist Typography
- **Three Adaptive Periods**:
  - **Today**: Rolling usage over the past 24 hours;
  - **This Month**: Cumulative tokens and API-equivalent cost for the current calendar month (browser local time);
  - **All-Time**: Durable, cross-period accumulator tracking all usage since extension setup (persists across month boundaries and retention cleanups; automatically backfills existing records on upgrade).
- **Clean Typography**: Eliminates noisy `~` prefixes and bulky badges from the primary interface, maintaining clean numeric alignments with a subtle, non-intrusive footnote.

### 3. Conversation Diagnostics & Burn Charts
Click **"Detailed Rates & Diagnostics"** to expand the analytical drawer:
- **Optical Spectrum Line**: An ultra-thin segmented spectrum displaying the proportional split of **Input / Thinking / Output** for the current turn. Hover to inspect exact counts and percentages.
- **Thinking Share Analysis**: Evaluates thinking overhead (e.g., Lightweight Direct / Balanced / Heavy Thinking).
- **Remaining Turns Estimator**: Estimates how many more turns the current conversation can support before hitting the model context window.
- **Burn Rates**: Real-time average consumption rate over the past 5 hours (`Tokens/h` and `$/h`).
- **5h / 7d Burn Charts**: Visual bar charts illustrating token consumption progression by hour (5h) and by day (7d).

### 4. Interactive Pixel Pet & Liquid Glass UI
- **Interactive Pixel Cat (Gemini Cat)**:
  - **Autonomous Pet Behavior**: Idles, walks along the chat sill, stretches, naps, and jumps with joy when a new response arrives.
  - **Tactile Drag & Drop**: Click and hold to pick up the cat (triggers leg-kicking suspension animation), slide along the composer sill with magnetic snap, or place anywhere on screen in free-floating mode.
  - **Status Indications**: Reflects quota and context status dynamically (Normal Purple / Amber Warning / Danger Red / Error State).
- **Modern Liquid Glass Aesthetic**:
  - Uses Chrome 126+ native `feDisplacementMap` SVG filters for genuine optical glass refraction.
  - Automatically adapts to host dark/light theme changes.
  - Hidden scrollbars with preserved wheel scrolling; dynamic viewport clamping prevents top clipping on compact laptop displays.

### 5. Plans & Custom Preferences
- **Context & Plan Drawer (`Limit ▾`)**:
  - Presets: **Free** (32K / $0), **AI Pro** (1M / $20), **AI Ultra** (2M / $250);
  - Custom context limits (K tokens) and monthly subscription fees (USD).
- **Preferences Drawer (`⚙`)**:
  - Set the interface language to Auto (browser language), Simplified Chinese, or English;
  - Use **Export JSON** to save your usage ledger and **Import JSON** to merge a backup. The panel reports how many records were added, upgraded, or skipped;
  - Toggle autonomous roaming on/off;
  - Adjustable amber warning (50%–85%) and danger redline (65%–95%) thresholds;
  - One-click "Return to chat bar" reset button for floating mode.

---

## Quick Start

Requires **Chrome 126 or later** (recommended for modern SVG filter rendering). You can install from a prebuilt release or build from source.

### Option 1: Prebuilt Release (Recommended, No Node.js Required)
1. Download the latest `gemini-token-lens-v*.zip` from [GitHub Releases](https://github.com/KaoruMiyagawa/gemini-token-lens/releases);
2. Extract the archive to a permanent local folder.

### Option 2: Build from Source
Requires **Node.js 24 or 26** (and npm):
```sh
# 1. Clone the repository
git clone https://github.com/KaoruMiyagawa/gemini-token-lens.git
cd gemini-token-lens

# 2. Install dependencies & build
npm ci
npm run build
```
The production bundle will be generated in the **`dist/`** directory.

### Load into Chrome
1. Navigate to `chrome://extensions` in your Chrome browser;
2. Enable **Developer mode** in the top-right corner;
3. Click **Load unpacked** in the top-left corner and select the extracted folder (or the **`dist/`** directory if built from source);
4. Open and sign in to [Gemini on the web](https://gemini.google.com/app)—the purple pixel cat will appear beside the chat prompt bar.

> **Tip**: After pulling new commits or modifying code, simply run `npm run build`, click the reload icon on the extension card in `chrome://extensions`, and refresh your Gemini tab.

---

## Data Specifications & Accuracy

| Metric | Source | Scope & Methodology |
| :--- | :--- | :--- |
| **Official 5h / Weekly Quotas** | Google Gemini API | **100% Server Ground Truth**. Directly queries official endpoints using your active browser session for exact percentages and reset timestamps. |
| **Turn Quota Delta (`ΔGXU`)** | Quota Reading Diffs | **100% Server Ground Truth**. Derived from consecutive high-precision weekly readings within the same reset cycle. Reflects all concurrent usage across browser tabs. |
| **Token Estimation** | Local DOM Tokenizer | **Local Lightweight Estimate**. Because Gemini consumer web does not expose per-turn `usageMetadata`, tokens are estimated from visible rendered text (10%–15% typical variance for plain text).<br>*Excludes hidden system prompts, collapsed thinking chains, retrieval snippets, and multimodal binary encodings.* |
| **Equivalent Cost** | Gemini Developer API | Equivalent developer API cost based on official rates, provided for subscription value evaluation and cost awareness. Not an actual billing charge. |

---

## Frequently Asked Questions (FAQ)

### Q1: Do I need to keep the cat panel open while chatting?
**No.** Background scripts (`capture.js` and `bridge.js`) run silently alongside the webpage. Whether the cat is collapsed, wandering, or floating, responses are automatically tallied and official quotas refresh ~2.5s after reply completion.

### Q2: Why doesn't "All-Time" include conversations from before I installed the extension?
Google provides no API to query retroactive account-wide historical tokens. The extension establishes a permanent counter seeded from existing local storage upon setup, ensuring durable, forward-looking accumulation.

### Q3: Will I lose my usage data if I switch computers or clear my browser?
Your usage ledger is saved in your current Chrome profile. The All-Time total survives month rollovers and automatic cleanup of older entries.

1. Before switching computers, uninstalling the extension, or resetting your Chrome profile, open **⚙ → Export JSON** and save the file outside the profile.
2. Install the extension in the new profile, then open **⚙ → Import JSON** and choose the file. The backup merges into your existing ledger. Duplicate turns are skipped, and official records can replace local estimates.

The backup includes your usage ledger and tracking start date. Your monthly fee and panel preferences stay in each profile and can be set again on the new device.

### Q4: Why does the panel start in "Quota-Only Mode"?
On a clean session with no active dialogue, the panel automatically defaults to a streamlined Quota-Only Mode highlighting official 5h/weekly meters. Once a message is sent and returned, the full token spectrum, splits, and diagnostics activate automatically.

### Q5: Does local estimation expose my conversation privacy?
**No.** The extension enforces strict privacy boundaries:
- Runs exclusively on `gemini.google.com`;
- All token parsing and data storage happen 100% on your local machine;
- Zero telemetry, zero external tracking servers, and zero API keys required.

---

## Development & Testing

A standalone preview environment is available with pre-configured mock states (Quota-Only, Estimated, Alert thresholds, Compact Viewports), **allowing full UI development without signing in to Gemini**:

```sh
# Start Vite dev server
npm run dev
```
Open `http://localhost:5173/src/ui/preview.html` in your browser.

### Verification Suite
```sh
npx tsc --noEmit    # TypeScript static analysis
npm test            # Run the Vitest suite
npm run build       # Full production build
```

### Directory Architecture
```text
src/
├── adapters/     # Web API capture and response parsers
├── background/   # Service Worker (quota cache & storage management)
├── content/      # Content scripts (capture.js main-world + bridge.js isolated)
├── contracts/    # Shared TypeScript contracts and schemas
├── core/         # Token estimator, pricing models, and storage engine
└── ui/           # React 19 UI components (Liquid Glass, Gemini Cat, charts)
```

---

## Documentation & License

- Release highlights and version history: [Changelog](CHANGELOG.md)
- Architecture, storage strategy, and debugging notes: [Development Log](DEVLOG.md) (in Chinese)
- Released under the [MIT License](LICENSE)

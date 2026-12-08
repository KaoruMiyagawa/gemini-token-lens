# Gemini Token Lens

**Wondering how much Gemini quota you have left? Click the purple pixel cat beside the chat box.** See your 5-hour and weekly usage limits, reset countdowns, and accumulated token usage right where you chat.

[简体中文](README.md) · [Quick start](#quick-start) · [Changelog](CHANGELOG.md)

![Gemini Token Lens showing the All Time token total, 5-hour and weekly limits, and reset countdowns](docs/panel-preview.png)

*Standalone preview of the Chinese interface with sample data.*

## Why use it?

- **Stay in the conversation.** See the usage percentages and reset countdowns reported by Gemini without leaving the chat. The extension refreshes the readings after a reply finishes. You can also refresh from the panel's top bar.
- **Let usage add up in the background.** The extension keeps recording with the panel closed. Switch between Today, This Month, and All Time to see the span you care about.
- **See where the tokens went.** The colored bar breaks down input, thinking, and output for the current turn. Expand the diagnostics for 5-hour and 7-day usage charts and API-equivalent costs.
- **Keep the chat area clear.** The panel folds into a small, draggable cat that can wander along the chat box. Usage records stay in your browser.

## Quick start

You need **Chrome 126 or later** and **Node.js 24 or 26**. Build the extension from source.

```sh
git clone https://github.com/KaoruMiyagawa/gemini-token-lens.git
cd gemini-token-lens
npm ci
npm run build
```

1. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
2. Click **Load unpacked** and select the generated **`dist/`** directory.
3. Sign in to [Gemini on the web](https://gemini.google.com/app), open a chat, and click the pixel cat beside the input.

After pulling changes, rebuild, click **Reload** on the extension card, and refresh the Gemini tab.

## What each time range means

| Tab | Time range |
| --- | --- |
| **Today** | The previous 24 hours. |
| **This Month** | The current calendar month in your browser's time zone. |
| **All Time** | Usage since the earliest recorded turn in the current browser profile. The total survives month changes and old-record cleanup. Existing local records are included when upgrading. |

## How to read the numbers

**Official limits and `ΔGXU`.** The gauges show the latest successful reading from Gemini. Manual refresh has a cooldown of about six seconds. The weekly change is the difference between consecutive readings in the same quota cycle, measured in percentage points. A comparable 5-hour change is also shown when available. Usage on the same account from another tab or device can contribute to the difference.

**Token counts.** Gemini Token Lens uses turn-level usage counts when Gemini provides them. Otherwise, it estimates from the visible conversation text already loaded in the page. The input estimate can include earlier context. Hidden system prompts, collapsed thinking, snippets injected by retrieval, and multimodal attachment encodings fall outside the estimate. A footer marks estimated usage.

**Dollar amounts.** These are API-equivalent costs based on Gemini Developer API rates. Google is the source for your Gemini subscription bill.

## Privacy and permissions

The extension runs on `gemini.google.com`. It estimates tokens on the page and stores usage counts, essential turn metadata, and preferences locally. Quota sync goes directly to Gemini using your existing browser session, so setup requires no API key.

## Development

Run `npm run dev` and open the [standalone UI preview](http://localhost:5173/src/ui/preview.html). It uses sample data and requires no Gemini sign-in.

```sh
npx tsc --noEmit
npm test
npm run build
```

See the [Changelog](CHANGELOG.md) for release highlights and the [development log](DEVLOG.md) for architecture, storage, and debugging notes. Both are in Chinese.

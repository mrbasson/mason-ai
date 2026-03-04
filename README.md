# Mason AI

A lean, secure, personal AI agent on Telegram — powered by Gemini.

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in your `.env`:

| Variable | Where to get it |
|----------|----------------|
| `TELEGRAM_BOT_TOKEN` | Message [@BotFather](https://t.me/BotFather) on Telegram |
| `GEMINI_API_KEY` | [aistudio.google.com](https://aistudio.google.com) |
| `ALLOWED_USER_IDS` | Message [@userinfobot](https://t.me/userinfobot) to get your ID |

### 3. Run

```bash
npm run dev
```

You should see:
```
✅ Mason AI is online — listening for messages...
```

## Commands

| Command | Description |
|---------|-------------|
| `/start` | Welcome message |
| `/clear` | Clear conversation history |

## Architecture (Level 1)

```
src/
├── index.ts          # Entry point — starts the bot
├── config.ts         # Loads & validates .env
├── bot.ts            # Telegram bot + user whitelist
├── agent.ts          # Agentic tool loop (Gemini)
├── types.ts          # Shared TypeScript types
└── tools/
    ├── index.ts      # Tool registry
    └── get-current-time.ts  # Demo tool
```

## Security

- **User ID whitelist** — only your Telegram ID can interact
- **No web server** — Telegram long-polling only, no exposed ports
- **Secrets in `.env`** — never committed to git
- **Iteration cap** — agent loop limited to 10 tool calls per message

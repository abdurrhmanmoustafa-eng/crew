# Crew

AI teammates you hand real work to. Give each Bot a job, connect the apps it needs, and follow its work in chat.
Bots can have their own cloud computer, work together, run on a schedule, and remember how your team works.

Crew is built on [grokbot-clone](https://github.com/nickvasilescu/grokbot-clone) (MIT). It runs on **Claude**:
Haiku for quick asks and Sonnet for harder work, with a cost ledger for every model call.

## Run it locally

Requires Node.js 22.22 or newer. No native build tools needed (it uses Node's built-in SQLite).

```bash
npm ci
cp .env.example .env   # then add ANTHROPIC_API_KEY (optional: Composio, Orgo, xAI)
```

In two terminals:

```bash
cd server && npx tsx watch --env-file=../.env src/index.ts
```

```bash
cd web && npx vite
```

Open http://localhost:5173.

Every integration is optional:

| Key | Turns on | Without it |
|---|---|---|
| `ANTHROPIC_API_KEY` | Real Claude answers | Demo mode with simulated replies |
| `COMPOSIO_API_KEY` | 1,000+ app connections, app-event routines, Google sign-in | Apps menu shows nothing to connect |
| `ORGO_API_KEY` | Each Bot gets a Linux desktop you can watch or take over | Bots use web search and fetch instead |
| `XAI_API_KEY` | Realtime voice calls | Voice calls are off |

## How the models are used

- `server/src/agent/claude.ts`: the Claude client, Haiku/Sonnet routing, tool conversion and cost tracking.
- `server/src/agent/loop.ts`: the per-Bot queue, streaming, tool calls and approvals.
- `server/src/agent/memory.ts`: history compaction and memory consolidation (both on Haiku).

## Licenses

See `LICENSE` and `THIRD_PARTY_NOTICES.md`. UI icons are from Lucide (ISC); the bot characters and favicon are Crew's own.

## Desktop app (Windows installer)

```bash
cd desktop
npm install
node node_modules/electron/install.js   # only if npm skipped Electron's download step
npm run dist                            # bundles the app and builds desktop/dist/Crew-Setup-<version>.exe
```

The desktop app runs the Crew server on your PC with Electron's built-in Node, stores data in
`%APPDATA%\Crew\data`, and lets you paste API keys under **Settings → Keys**. Without an Orgo key, each Bot
gets its own browser on your PC (Microsoft Edge or Chrome, driven in the background) that you can watch and
take over from the app; shell commands on your PC always ask for approval first.

<h1 align="center">🏢 Agent Office 3D</h1>

<p align="center"><i>Watch your Claude Code agents come to life in a living, isometric 3D office.</i></p>

<div align="center">
    <a href="https://github.com/SaidislomSaidazimovv/agent-office/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/SaidislomSaidazimovv/agent-office/ci.yml?branch=main&style=for-the-badge&label=CI"/></a>
    <img alt="VS Code" src="https://img.shields.io/badge/VS%20Code-1.84+-7d57c2?style=for-the-badge&logo=visual%20studio%20code&logoColor=white"/>
    <img alt="License" src="https://img.shields.io/badge/License-MIT-249847?style=for-the-badge"/>
    <a href="https://marketplace.visualstudio.com/items?itemName=thomasarisu.agent-office"><img alt="Marketplace" src="https://img.shields.io/visual-studio-marketplace/v/thomasarisu.agent-office?style=for-the-badge&label=Marketplace&color=1f6feb"/></a>
    <a href="https://marketplace.visualstudio.com/items?itemName=thomasarisu.agent-office"><img alt="Installs" src="https://img.shields.io/visual-studio-marketplace/i/thomasarisu.agent-office?style=for-the-badge&label=Installs&color=1f6feb"/></a>
</div>

<br/>

<img style="width: 100%" src="https://raw.githubusercontent.com/SaidislomSaidazimovv/agent-office/main/media/office-iso.png" alt="Agent Office 3D — the whole office from above with agents at their desks"/>

## Introduction

**Agent Office 3D** turns your [Claude Code](https://claude.com/claude-code) sessions into an animated 3D office you can watch while you work. Every session becomes a character that sits at a desk and types while Claude is working, rests or wanders the office when it's idle, and shows exactly what it's doing — the file it's reading, the command it's running, whether it's waiting on you, how full its context window is and what it costs.

It **observes, never runs** Claude Code — no API key, no credentials, nothing to configure. It reads your local session transcripts (and, optionally, Claude Code Hooks) and renders the activity live in a panel next to your editor. Nothing leaves your machine.

> Inspired by [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents) — but rebuilt from scratch with a full **3D office** instead of 2D pixel art.

<details open>
<summary><b>Features</b></summary>
<br/>
<p align="center">
    <img width="49%" src="https://raw.githubusercontent.com/SaidislomSaidazimovv/agent-office/main/media/office-rooms.png" alt="The office at dusk: desk clusters, server room, kitchen and lounge"/>
    &nbsp;
    <img width="49%" src="https://raw.githubusercontent.com/SaidislomSaidazimovv/agent-office/main/media/office-fpv.png" alt="First-person view between the desks"/>
</p>
</details>

## Highlights

### A living office

- 🏢 **A whole company floor** — an open floor with 24 desks in four bench clusters, surrounded by a server room, kitchen, meeting rooms, restroom, library, focus room, lounge and glass offices, plus phone booths, lockers, a coffee corner, a printer and a waiting area at reception. Room signs follow your language. Up to 60 agents get a desk; beyond that they stand in the collaboration area.
- 🧑‍💻 **Live characters** — one per Claude Code session. They sit and type while working; idle ones lean back, check a phone or cross their ankles, and (with wandering on) walk through the doors to rooms that fit their role — research to the library, backend to the server room, everyone to the kitchen for a break. Solid collision: nobody walks through walls, glass or furniture.
- 🎭 **Roles you can tell apart** — headphones, glasses, a cap or a beanie per role, a signature item on each desk (a rubber duck for backend, a book stack for research…), and small per-agent variation so two agents in the same role still look different.
- 🌗 **Light that follows the day** — a side-lit sun with real shadows that starts at your current hour; at night the lamps cast pools of light, monitors glow and the server room, kitchen and library light up.
- 🎥 **Two camera modes** — an **isometric** view that frames the whole office to your panel (near walls turn see-through) and a **first-person** walk-around (`WASD` + mouse).
- 🎨 **Make it yours** — nine one-click office styles, and a ✏️ layout editor to place, drag, rotate and delete furniture on a grid and recolour the floor and walls, with undo/redo and JSON export/import.

### Watching the work

- 📊 **Status at a glance** — every agent's colour, label and monitor show the real tool and file (`Edit App.tsx`, `Bash npm test`…), permission requests get a bubble, and emotes have a cause: 😖 a tool failed · 🥵 context above 85% · 🤔 25 s+ of thinking · 😌 a work burst just ended · 🙋 an approval waiting 3+ minutes.
- 🎯 **Model-aware context meter** — the token gauge sizes itself to the session's real context window, so **1M-context** sessions read correctly.
- 🧩 **Sub-agents** — when an agent spawns a `Task`/`Agent` sub-agent, a helper character appears beside it labelled with its real type, and the inspector draws the parent-and-helpers tree.
- ⚠️ **What one session can't see** — two agents editing the same file light up as a conflict; the office also flags possible loops, blocked agents and the reason, agents running with `--dangerously-skip-permissions` (🔓) and background tasks.
- 🔎 **Find and follow** — search agents (🔍 or `/`), filter by status, cycle with the arrow keys, name agents, correct a detected role, pin one to the status bar with its live cost, hear a soft chime when a turn finishes or a permission is requested (one-click mute), and get a VS Code notification when an agent needs you while the panel is hidden.

### Cost, history and reports

- 📈 **Analytics dashboard** — cost over time, by role and by model, per-agent efficiency, tool usage, prompt-cache savings and a spend-rate forecast, led by insights computed from measured state — no AI, nothing invented.
- 💸 **Budget** — set a limit and the office warns you (amber at 80%, red past it, one VS Code warning). It only warns; it never stops an agent.
- 🕰️ **History** — a local per-day record of cost and tokens with day/week/month trends, a per-project drill-down, session-to-session comparison and CSV export.
- 📝 **Share a session** — a Markdown report, a readable session story, a self-contained HTML report, a PNG snapshot or a short WebM clip. Saved only where you choose.

### Comfortable everywhere

- 🌍 **Nine languages** — English, Uzbek, Russian, Turkish, Japanese, Chinese, Korean, French and Portuguese.
- ⚙️ **Runs light** — **Auto** quality picks High, Medium or Saver from your frame rate; reduced motion, focus mode and a 📋 text mode for keyboard and screen-reader use.
- 🔌 **Two detection paths, clearly labelled** — reliable **Claude Code Hooks** plus a **JSONL transcript** fallback; a badge shows which one this window is using, and with several VS Code windows each session reaches the window whose folder it belongs to.
- 🌐 **Standalone browser viewer** — run `node dist/cli.js` from a source build to watch the same office in any browser at `http://localhost:3100`.

### Status at a glance

Every character's colour and label reflect what the agent is actually doing:

| | Status | Meaning |
|---|--------|---------|
| 🟢 | **Working** | actively editing / running a tool |
| 🔵 | **Thinking** | reasoning or reading |
| 🟡 | **Collab** | orchestrating sub-agents |
| 🟠 | **Review** | waiting on you — a permission prompt or your input |
| 🔴 | **Blocked** | an error occurred (failed tool / API error) — needs attention |
| ⚪ | **Idle** | done — resting at the desk or wandering the office |

## How It Works

```
   You + Claude Code
        │
        ├──► writes JSONL:  ~/.claude/projects/<project>/<session>.jsonl
        │                   (every message, tool call, token)
        │
        └──► fires Hooks (PreToolUse, Stop, Notification, …)  ──┐
                                                                 ▼
                    ┌───────────────────────────────────────────────┐
                    │  Extension host                                │
                    │  • FileWatcher (500 ms polling)                │
                    │  • local Hook server (127.0.0.1)               │
                    │  • state machine → AgentStateStore             │
                    └───────────────────────┬───────────────────────┘
                                            │  ServerMessage (postMessage)
                                            ▼
                       React + three.js webview → live 3D office
```

The extension **does not run** Claude — it only watches. When Hooks are delivering, they are authoritative and the JSONL heuristics stand down (JSONL still supplies token usage). Detection is hardened for real sessions: parallel tool calls are tracked independently, `/clear` and `/resume` re-bind the existing character instead of spawning a duplicate, a long transcript is replayed silently on adoption (no event flood), and multibyte-safe reads keep non-ASCII paths intact.

## Requirements

- **VS Code** 1.84 or newer
- **[Claude Code](https://claude.com/claude-code) CLI** installed and on your `PATH` (for the `+ Agent` button)

## Install

**From the Marketplace:** open **Extensions** in VS Code and search **“Agent Office 3D”**, or install [`thomasarisu.agent-office`](https://marketplace.visualstudio.com/items?itemName=thomasarisu.agent-office).

**From a packaged `.vsix`:**

```bash
code --install-extension agent-office-0.1.7.vsix
```

…or in VS Code: **Extensions** → `⋯` → **Install from VSIX…**

Then reload the window (`Ctrl+Shift+P` → *Developer: Reload Window*).

## Usage

1. Open the **Agent Office** panel from the bottom panel area, or run **`Agent Office: Show Panel`**.
2. Click **`+ Agent`** and pick a role — a new Claude Code terminal opens and a character appears. In a multi-root workspace you can choose the folder; there is also an optional **⚡ skip-permissions** launch. (Any Claude session you start in the workspace is auto-detected too.)
3. Give Claude a task and watch the character work; when it finishes, it gets up and wanders the office.
4. Toggle **🚶 Inside / 🔭 Top** to switch between the first-person and isometric camera. In first-person: click to look, `WASD` to walk, `Esc` to exit.
5. Click a character to open its inspector (task, tokens, **Terminal** / **Close**).
6. The top bar shows the detection mode (**🔗 Hook** / **📄 JSONL**); **📊** opens the analytics, **⚙** the settings (language, quality, budget, style).

### Commands

| Command | What it does |
| ------- | ------------ |
| `Agent Office: Show Panel` | Open the office. |
| `Agent Office: Focus Agent…` | Pick an agent and jump to it. |
| `Agent Office: Pin Agent to Status Bar…` | Keep one agent and its live cost in the status bar. |
| `Agent Office: Open Analytics` | Open the analytics dashboard. |
| `Agent Office: Export Session Report…` | Save the session as HTML or Markdown. |
| `Agent Office: Install Claude Hooks` / `Uninstall Claude Hooks` | Add or remove the hook in `~/.claude/settings.json`. |
| `Agent Office: Show Diagnostics` | Open the extension's log in the Output panel. |

### Settings

| Setting | Default | Description |
| ------- | ------- | ----------- |
| `agent-office.hooksEnabled` | `true` | Use Claude Code Hooks for reliable detection. On a new install the office asks once before adding a hook to `~/.claude/settings.json`; **Agent Office: Uninstall Claude Hooks** removes it for good, and uninstalling the extension cleans it up. |
| `agent-office.notifications` | `true` | Show a VS Code toast when an agent needs permission (or has waited 3+ minutes) while the panel is hidden. |
| `agent-office.notifyOnErrors` | `false` | Also toast every failed tool call (the office always shows it in red with the reason). |
| `agent-office.statusBar` | `true` | Show the agent count and who needs your attention in the status bar, even when the panel is closed. |
| `agent-office.autoShowPanel` | `false` | Open the panel automatically on startup. |
| `agent-office.autoSpawnAgent` | `false` | Spawn one agent on startup if none are running. |

## Project Structure

| Path | Purpose |
| ---- | ------- |
| `extension/core/` | Message protocol, constants, path helpers |
| `extension/server/` | `AgentStateStore`, transcript state machine, file watcher, hook server/handler |
| `extension/vscode/` | Activation, webview provider, agent manager, hook installer |
| `webview-ui/` | React + three.js 3D office (transport → reducer → store → scene) |

## Build From Source

```bash
npm run install:all   # extension + webview dependencies
npm run build         # type-check + esbuild (host) + Vite (webview)
npm run package       # produce the .vsix
```

Press **F5** to launch an Extension Development Host for debugging.

## Standalone viewer (CLI)

Watch the office in a plain browser — handy for a second monitor or when you're not in VS Code:

```bash
npm run install:all && npm run build   # once, from a clone of this repo
node dist/cli.js                       # watch the current folder at http://localhost:3100
node dist/cli.js ../my-project         # watch a specific project
node dist/cli.js --port 4000           # custom port
```

> **Note:** the viewer is not published to npm. The npm package named `agent-office` is an unrelated project by a different author — do not run `npx agent-office` expecting this viewer.

It runs the same JSONL/hook detection and reads the layout you edited in the extension. (Observation only — the `+ Agent` terminal features are VS-Code specific.)

## Roadmap

- Layout presets and more office themes
- Open VSX distribution
- Richer sub-agent choreography

## Security & Privacy

Agent Office is **observation-only and fully local**:

- It **never sees your Claude API key** and sends **no data anywhere** — it reads
  your local transcripts under `~/.claude/projects` and, if enabled, receives
  Claude Code hooks.
- The hook server and the standalone viewer bind to **`127.0.0.1` only** (never
  exposed to the network); the hook endpoint uses a random per-session token.
- Asset packs and layouts are parsed as **plain JSON** (no `eval`), and the
  extension runs **no `child_process`**.
- Hook installation into `~/.claude/settings.json` **never overwrites** an
  unreadable file and writes atomically.

Found a security issue? Please open a private report via
[GitHub Security Advisories](https://github.com/SaidislomSaidazimovv/agent-office/security/advisories/new).

## License

[MIT](LICENSE) © Agent Office

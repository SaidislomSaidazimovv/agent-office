# Changelog

All notable changes to **Agent Office 3D** are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/).

## [Unreleased]

### Added

- **Portuguese (Brazil).** The panel, notifications and VS Code commands are
  now available in Portuguese.
- **A soft glow at night.** On the High quality setting the neon sign, lamps
  and screens glow softly after dark. Medium and Low, and the daytime office,
  look exactly as before.
- **Mouse sensitivity for the inside view**, in Settings under Motion.

### Changed

- **See into every room from above.** In the overview the room walls are cut
  to 1.2 m, so desks, sofas, shelves and the people in them are no longer
  hidden behind full-height walls. Doorways are open and each room's name
  plate stands on top of its wall. First person keeps full walls and doors.
- **Furniture sits on the floor.** Cabinets, shelves, server racks, counters,
  sofas and armchairs now have a soft shadow where they meet the floor, like
  the walls already had, so they no longer look pasted on.
- **Softer furniture and real-looking plants.** Desks, counters, cabinets and
  sofas have rounded edges; chairs have padded seats and backs that lean; the
  lounge sofas have back cushions. Potted plants grow curved leaves out of a
  proper pot, and the planter bushes are fuller.
- **More lifelike people.** Agents have real hands, softer faces, and an outfit
  that fits their role: a shirt, a hoodie or a sweater. Their colours and
  hairstyles are the same, so you will still recognise them.
- **You can see what each agent is doing.** Agents type while they write, lean
  back to watch a running command, and use the mouse while they read or browse.
  They raise a hand when they need a permission or an answer, hold their head
  when something failed, and look at their helpers while waiting for them
  (before, they kept typing). It all comes from the tool that is really running.
- **Walking inside feels calmer.** You walk at a natural pace and start and stop
  softly; hold Shift for the old speed. Wide panels no longer stretch the edges
  of the view, a small dot marks its centre, and going inside again starts
  where you left off.

### Fixed

- **Pictures and screens no longer float on see-through walls.** When the
  outer wall nearest the camera turns see-through, the paintings, clock,
  whiteboard, kitchen sign, mirrors and screens hanging on it now disappear
  with it.

- **Hats and headphones fit.** Hair no longer pokes through caps and beanies, a
  beanie no longer covers the eyes, caps have their visor at the front, and
  headphones sit over an afro instead of disappearing in it.
- **Every language can be picked in Settings.** The buttons no longer run off the
  edge of the panel.
- **Inside view: keys and clicks do one thing at a time.** The left and right
  arrows no longer switch to another agent's terminal while you walk, you no
  longer keep walking after leaving the window, typing in a search box no longer
  moves you, and clicking a panel no longer captures the mouse.
- **Standalone CLI:** updated the bundled `ws` library, which fixes a way to run
  the local server out of memory.
- **Typing hands rest on the keyboard** instead of sinking into the desk.
- **Furniture that stood backwards now faces the right way.** The reception
  desk shows its front to the office, the lounge sofa faces its coffee table,
  and a server-room UPS faces the aisle like the racks beside it.
- **Furniture meant for a wall now stands on it.** Toilets sit against the
  restroom wall, the library's front shelves line the wall beside its door, and
  the empty desks in the focus room and a glass office meet their back wall.
- **Open doors no longer run into things.** The kitchen door no longer swings
  through the printer, and the lounge door moved so it no longer covers the
  logo panel behind reception.
- **First person starts with room to move.** The two plants in front of
  reception moved to the ends of the desk, so a sideways step from the start no
  longer bumps into one.
- **Restroom sinks are at counter height** instead of knee height.

## [0.1.7] — 2026-12-22

The 3D office is rebuilt from the floor up, the office learns to look ahead,
speaks eight languages, and can hand you a report you can share — and its cost
numbers are now the real ones.

### Added

- **A rebuilt, fully furnished 3D office.** A larger floor plan with a server
  room, kitchen, meeting rooms, restroom, library, focus room, lounge and glass
  offices around an open floor: 24 desks in four bench clusters, phone booths,
  lockers, a coffee corner, a printer, a collaboration area and a waiting area
  at reception. Room signs beside every door follow your language. Up to 60
  agents get a desk (extra desks appear only when they are taken); beyond that,
  agents stand in the collaboration area.
- **New characters.** Agents are smooth, semi-realistic figures instead of
  blocky ones. Idle agents sit naturally — leaning back, checking a phone or
  crossing their ankles — and shift posture every minute or two (not with
  *Reduced motion* on).
- **Light and materials.** A side-lit sun with real shadows, soft light pools
  from the lamps at night, carpet, wood, tile and concrete floors, baseboards,
  door frames, glass doors, and ceiling lights in first person.
- **Medium and Auto quality.** Besides High and Saver there is now Medium, and
  **Auto** (the default for new installs) picks the level from the frame rate
  and shows which one it chose. A quality you already picked is kept.
- **Richer history.** The history panel breaks cost down by model, switches the
  trend between days, weeks and months, and exports the daily history as CSV.
- **Budget notification.** A one-time VS Code warning when the session crosses
  your budget (warning only — the office never stops an agent).
- **Reliable detection in every window.** Each VS Code window (and the CLI) now
  runs its own loopback hook server, and Claude's hook routes each event to the
  window whose folder contains the session — a second window no longer falls
  back to transcript-only detection.
- **Per-agent activity sparkline** in the inspector, **pin an agent** to the
  status bar with its live cost, and screen-reader labels for the agent bar,
  chips and inspector.
- **The standalone CLI keeps history too**, in the same `~/.agent-office` file.
- **Drill into a project and compare sessions.** Click a project in the history
  panel and every chart and total switches to that project; pick any two
  recent sessions to see them side by side (cost, tokens, tool calls, active
  time, cost per tool call) with the change in %.
- **Cost-spike insight.** A warning when spend in the last two minutes runs at
  least 3× the session's pace over the previous 20 minutes.
- **Command palette.** *Focus Agent…*, *Pin Agent to Status Bar…*, *Open
  Analytics* and *Export Session Report…* (HTML or Markdown).
- **Cost forecast.** From the live spend rate ($/hr) the dashboard projects how
  long until you reach your budget, so a runaway session shows up before it
  lands on the bill.
- **Per-agent efficiency.** A breakdown of cost per tool call, tokens per turn,
  and active-vs-idle ratio — all from measured state — ranks which agents are
  spending the most per unit of work.
- **Per-agent tool-category breakdown.** The dashboard groups each agent's tool
  calls into edit / read / test / run / research / other and shows ranked bars
  with a running total, so you can see at a glance where the effort is going.
- **Shareable session report.** Export a self-contained HTML report (inline SVG
  and CSS, no external references, fully escaped) you can open or send on.
- **Eight languages.** The UI now ships in English (default), Uzbek, Russian,
  Turkish, Japanese, Chinese, Korean, and French, with build-time checks that
  every string is translated. VS Code notifications and the status bar follow
  the language you pick in the panel, and command titles and settings are
  localized for VS Code's own display language.
- **`agent-office.notifyOnErrors`** (off by default) — opt back in to a toast
  for every failed tool call.

### Changed

- **The camera frames the whole office** to the panel's size, and panning
  stops before the office leaves the view.
- **Tidier labels.** When zoomed out, only the selected agent and agents that
  need attention keep their name label; where labels would overlap, the
  nearer one is shown.
- **A much lighter 3D scene.** About 10× fewer draw calls per frame (8 agents
  2,276 → 209, 24 agents 3,482 → 320), and the shadow map is redrawn only
  when something in the room changes instead of every frame.
- Furniture you placed that now overlaps the new floor plan is moved to the
  nearest free spot when your layout loads; everything else stays where it
  was.
- **Hooks ask first.** On a new install the office asks once before adding
  hooks to your global `~/.claude/settings.json`; existing installs are
  unchanged. "Uninstall Claude Hooks" is now remembered instead of being undone
  on the next start, hooks are not written if `node` is not on your PATH, and
  uninstalling the extension removes its hook entries (your other settings and
  your `~/.agent-office` data are kept). The hook script now lives at a stable
  path, `~/.agent-office/hooks/claude-hook.js`, so an update or uninstall can no
  longer leave Claude pointing at a missing file.
- **Fewer toasts.** Failed tool calls no longer raise a notification each time
  (they are frequent and usually self-corrected); the office still shows the
  agent in red with the reason. Permission requests are unchanged.
- **History is recorded by the extension itself**, even if the panel was never
  opened, and several windows writing it at once no longer overwrite each
  other.
- External agents with no activity for 30 minutes (and no open terminal) leave
  the office; they come back with their name and role when the session
  continues.
- Upgraded the 3D stack to React 19, React Three Fiber 9, drei 10, and
  three 0.185; the React bundle is smaller than before.
- Release builds are minified.

### Fixed

- About 20 or more agents arriving at once (e.g. opening the panel on a busy
  session) no longer throws a "Maximum update depth exceeded" error in the 3D
  scene.
- Walking agents' knees no longer bend backwards, and leaning in and nodding
  tilt forward instead of back.
- The permission bubble no longer covers the agent's name label; label,
  bubbles and emote now stack with a fixed gap at any zoom.
- In a narrow panel the Edit / Inside / + Agent buttons move to their own row
  instead of overlapping the toolbar.
- The "office is empty" message sits on a dark card so it stays readable over
  the floor.
- **Cost was overstated about 2–3×.** Claude Code writes one transcript line
  per content block of a response, each repeating the same usage; every copy
  was counted. Each response is now counted once. Costs also use the current
  official prices per response — model-specific cache-read rates, 1-hour cache
  writes, fast mode, Haiku 5.5's long-prompt tier — and include sub-agents'
  own transcripts, which were missing. Checked against Claude Code's own cost
  record on a real session: $21.19 vs $21.02. Days already in your history
  keep the amounts recorded before this fix. Known limit, now stated in the
  cost tooltips: background requests Claude Code does not write to the
  transcript (e.g. away summaries, retried requests) can't be counted, so
  short sessions may read a little low (8–12% in our checks).
- Opening a session with a very large transcript (hundreds of MB) no longer
  freezes VS Code for seconds — it is read in the background.
- Hook mode: failed tools now show as blocked (`PostToolUseFailure` was never
  registered), tools are matched by `tool_use_id`, one sub-agent finishing no
  longer removes its parallel siblings, very large tool outputs no longer leave
  a tool stuck, and the transcript path reported by Claude is used.
- `autoSpawnAgent` works with hooks disabled; workspace matching treats `/`
  and `\` alike on Windows and respects case on Linux.
- The browser viewer reconnects after the CLI restarts, and a malformed URL no
  longer crashes the CLI.
- Agent labels and bubbles no longer draw over the dashboard and other
  panels; the history/story/report views no longer shrink to a sliver when no
  agent is running; and in a narrow panel the agent bar moves below the
  toolbars instead of covering their buttons.

### Security

- **Standalone viewer:** the CLI's WebSocket accepted connections from any
  website open in your browser, which could read session details. It now
  accepts only its own page (Origin and Host checked; DNS-rebinding requests
  are refused).
- **Docs:** the README suggested `npx agent-office`, but that npm name belongs
  to an unrelated project. The viewer is run from a source build
  (`node dist/cli.js`); it is not published to npm.
- The panel now enforces a strict Content-Security-Policy, so it cannot load
  anything from the network.
- The hook script forwards only the fields the office needs — no tool output,
  prompt or reply text — and the files holding the hook server's token are
  owner-only (0600).

## [0.1.6] — 2026-08-30

The office grows a memory and a sharper eye — it now remembers your days,
surfaces signals a single session can't, reacts to the real work on the desks,
and runs lighter. Plus a round of fixes for cost accuracy and reconnect.

### Added

- **A history that outlives the session (🕰️).** The dashboard keeps a local,
  per-day record of cost and tokens and opens a history panel: today vs
  yesterday, a 14-day cost trend, and a by-project breakdown — with a
  recent-sessions archive (name, project, date, tools, duration, cost) so you
  can look back after a session has closed. Persisted to `~/.agent-office`
  (written atomically, bailing out on an unparseable file); nothing leaves the
  machine.
- **Signals a single session can't see.** Because the office watches every
  session at once, it surfaces more of what's really happening: which agents run
  in `--dangerously-skip-permissions` (🔓), whether an agent was launched here or
  auto-discovered, background (`run_in_background`) tasks, a richer git read
  (staged/unstaged split and ahead/behind), and a persistent context-limit
  warning in the inspector and the insights.
- **The desks react to the real work.** Each agent's monitor now shows the
  actual tool and file it's touching, two agents editing the same file in one
  repo light up as a 3D conflict, and the boardroom whiteboard and lounge TV
  show a live office stats board — all from measured state, nothing invented.
- **Filter, export, search, and fix roles by hand.** A status filter on the
  agent bar and a sortable dashboard table; save the report and the session
  story as Markdown; search agents by their task; and correct an agent's role
  by hand when auto-detection gets it wrong — remembered per session.

### Improved

- **Lighter and smoother.** The project scan no longer blocks the extension host
  — it's asynchronous and skips files it already tracks. The webview is
  code-split so the three.js and React vendors load and cache separately from
  the app code, and the live stats boards no longer re-compute on every token
  update.
- **The standalone CLI caught up.** Renaming an agent, correcting its role, and
  restoring session stats on reload now work in the browser viewer too, sharing
  the same `~/.agent-office` files as the extension.

### Fixed

- **Cost stopped double-counting** on `/clear`, `/resume`, and transcript
  truncation — the billed-token accumulators are now reset when a transcript is
  re-read.
- **The reconnect snapshot is whole again** — the model and billed tokens (so
  idle cost stays right) and the tools/turns/active-time are restored when the
  panel reloads, instead of restarting from zero.
- **A living clock and feed** — the wall clock shows the real time and the feed
  timestamps tick; the day/night lighting starts at the current hour and
  remembers when you switch it off.

## [0.1.5] — 2026-07-27

A smarter, more alive office — desks that fill with people, role-readable
characters, ready-made styles, a session story, and insights that spot what a
single session can't.

### Added

- **Insights — the office notices things a single session can't.** Because the extension
  sees every session at once, the dashboard now leads with deterministic observations:
  two agents editing the same file in one repo (a conflict a lone Claude can't know
  about), an agent repeating the same tool (a possible loop), who's blocked and why,
  who's waiting on you, cost velocity, the busiest agent, and how much the cache is
  saving. The 📊 button carries a badge with the number of warnings. No AI, nothing
  invented — every insight is computed from measured state.
- **A session story (📖).** Alongside the markdown report, the dashboard now tells the
  session as a readable story — one card per agent: how long it worked, how many tools
  and turns, what it mostly did (editing, testing, reading, running commands), any
  sub-agents it hired, why it's blocked if it is, and its cost and cache saving. Every
  line is derived from measured state; nothing is invented.
- **Ready-made office styles.** A new gallery in ⚙ Settings lets you re-skin the whole
  office in a click — warm, cool, night, forest, rose, loft, nordic, sunset or ocean —
  each a floor-and-wall preset shown as a two-tone swatch, and you can still hand-tune
  the colours in Edit mode afterwards. The agents just carry on at their desks.
- **Roles carry themselves a little differently.** Idle agents glance around at a pace
  set by the role — the scholars (research, docs) sit calmer, frontend and QA are livelier
  — a subtle scaling of the existing motion, nothing that touches the model.
- **Each role keeps a signature thing on its desk** — a rubber debugging duck for the
  backend, a stack of books for research, a paper-and-book pile for docs, a little bar
  chart for data, a checklist clipboard for QA, a colour palette for frontend.
- **Roles you can tell apart at a glance.** Each role now has a signature accessory —
  headphones for the heads-down coders (backend, data), glasses for the scholars
  (research, docs), a cap for QA — with a new knit beanie in the mix, and a little
  per-agent variation so two people in the same role still aren't identical.
- **The office has a roof now.** The top was open, so from above the ceiling lights
  floated in the void. There's now a ceiling that behaves like the four walls — a
  see-through ghost from the top-down view (you still see everyone, and clicks pass
  straight through it) and solid from inside first-person — so the building reads as
  enclosed and the lights sit in a real ceiling.
- **Ceiling lights over the open office.** The two floor lamps are gone; recessed ceiling
  panels now light the outer desks from above (where only the central pendants reached
  before), glowing warm at night. Like a real recessed downlight, the fixture shows only
  from the inside (first-person) — from the top-down view you see the warm pool of light
  it casts, not a panel floating against the ceiling. The floor lamp in the furniture
  catalog also got its hollow, open-ended shade closed with a lit disc so a placed lamp
  no longer looks half-finished.
- **Desks are always there; agents move in.** The open-plan desks now stand whether or
  not anyone is at them — an empty desk reads as a free workstation (dark screen), and
  when an agent joins it *sits down* at one (screen lights up, clutter builds) instead of
  furniture appearing from nowhere. The office looks like a real office that fills with
  people, not props.

- **Decorative rugs** under the furniture in the lounge, library and meeting rooms.
- A **wall clock** and two more framed paintings on the side walls.
- **Hanging pendant lights** over the open office that glow and cast light at night.
- **Soft contact shadows** beneath each agent so characters no longer look like they float.
- **Themed districts** — every room now has its own floor colour and signature props:
  glowing server LEDs, a neon kitchen sign, a lit presentation display, and
  night-only district lighting for the server room, kitchen and library.
- **Analytics dashboard (📊)** — cost over time, cost by role and a per-agent table,
  fed by a 10-second sampler that records the real measured totals.
- **Cost budget** — set a limit in ⚙ Settings. The top-bar chip, the dashboard bar and
  the chart's reference line turn amber past 80% and red once the budget is exceeded,
  and the activity feed logs the crossing. It only *warns*: Agent Office observes and
  never stops or controls a session.
- **Markdown session report** — one click renders a summary, a per-agent table and a
  role breakdown, ready to copy into GitHub, Notion or Jira.
- **Expanded settings (⚙)**, grouped into Appearance / Motion / Performance / Cost —
  agent labels, hide cost (for screen sharing; analytics still shows it), reduced
  motion (defaults to your system preference), idle wandering, meetings, a camera that
  follows the selected agent, and a Saver quality mode (lower pixel density and fewer
  shadow updates). Every switch changes real behaviour, and **↺ Reset** restores the
  defaults.

- **Sub-agent tree** — helpers now show what they are *actually* doing. The Task tool's
  `description` and `subagent_type` reach the UI, so the inspector draws the parent and
  its live helpers as a tree, the scene labels each helper with its real type, and a
  floor link ties every helper to its parent. Nothing is invented: with no description,
  the generic label stays.
- **Emotions with a cause** — 😖 a tool errored · 🥵 the context window passed 85% ·
  🤔 25s+ of unbroken thinking · 😌 a work burst just ended.
- **A six-step tour** on first open, replayable from ⚙ Settings.
- **Agent search (🔍 or `/`)** — find an agent by folder, role, status or current tool;
  Enter jumps to its terminal.
- **Snapshot & clip export (📸)** — a PNG of the current frame, or a 6-second WebM of
  the office. Saved only where you choose; nothing is ever uploaded. (WebM rather than
  GIF: the browser encodes it natively, so no extra dependency and a smaller file.)
- **Status bar** — agent count and what needs you (🔔 awaiting approval, ⛔ blocked),
  visible with the office panel closed; click to open it.
- **Forgotten agents raise a hand** — an approval left unanswered for three minutes
  shows 🙋 in the office, lands in the feed, and re-notifies once.
- **Desks fill up as work happens** — papers, a second mug, sticky notes and a crumpled
  page appear as an agent's tool count grows. Real signal, not decoration.
- **Focus mode (⚙)** — dims the office around the selected agent.
- **Why an agent is blocked** — the failing tool's own error text now reaches the
  inspector, the status-bar tooltip and the notification, so a red dot finally says
  what went wrong instead of only that something did.
- **Name your agents** — two agents in the same repo with the same detected role looked
  identical. Click ✏️ in the inspector to name one "auth" and the other "billing"; the
  name shows in the office, the list, the feed, search and the report, and it is
  remembered per session (the folder name is still shown alongside).
- **Cache efficiency** — the dashboard and the report now show how much of your input
  came from the prompt cache, what it saved, and what the session would have cost
  without it, plus a cost-by-model breakdown. The billed token split was already
  arriving from Claude Code; we were throwing it away after computing the total.
- **Text mode (📋) and a live region** — a keyboard-navigable list carrying exactly the
  same information as the office (status, tool, tokens, cost, sub-agents, error), with
  the 3D scene not rendered at all; and permission, error and long-wait events are
  announced to screen readers.

### Changed

- Agent **monitor screens glow brighter at night** so desks read as lit-up in the dark.

## [0.1.4] — 2026-07-11

The office came alive — dynamic walls, self-organising agents, deeper insight,
and three languages. 🌆

### Added

- **Dynamic dollhouse walls** — the two walls between you and the interior fade
  out as you rotate (Sims/Habbo-style cutaway), so the office is always readable;
  the far walls stay solid as a backdrop.
- **Automatic roles** — you no longer pick a role. Each agent's role is inferred
  from what it actually does (edited file types, shell commands, tools) and shown
  on its label, so agents in the same repo are finally distinguishable.
- **Settings panel** (⚙) — with **language** selection (**O'zbekcha / Русский /
  English**) plus day-night and sound toggles, persisted locally.
- **Full localisation** — the whole UI is available in Uzbek, Russian and English.
- **Cost estimate** — per-agent and total estimated spend using official Claude
  prices (cache reads/writes accounted for).
- **Git awareness** — the inspector shows each agent's branch and changed-file
  count.
- **Tool history** — a collapsible list of an agent's recent tool calls.
- **Lifelike animation** — elbow/ankle joints, blinking, occasional glances, and
  a distance-locked stride (no foot-skating).

### Changed

- Agent labels now show the detected **role** instead of the repository folder
  name (which was identical on every agent).
- Sound and day-night toggles moved into the settings panel.
- Doors open nearly flat against the wall (no more clipping through an open leaf).

### Fixed

- Corrected several backwards fixtures (bathroom stalls, library bookshelves, TV).
- Wall-standing and wall-hung fixtures now sit flush against their walls.
- Social meetings keep space and face each other; removed meeting deadlocks and
  a case where an agent emoted alone.
- Solid collision between agents, and for doors, lamps and plants.
- Glasses accessory now faces forward over the eyes.

### Performance

- Off-screen agent rigs and plant sway are frozen (frustum culling).
- Shadow-map updates are throttled to reduce stutter with many agents.

## [0.1.3] — 2026-07-06

A "livelier office" release — more characters, more life, more insight, and a
brand-new icon. 🎨

### Added

- **Character variety** — same-role agents now look distinct: each gets a
  deterministic accessory (glasses, headphones, or a cap) and a subtle per-agent
  hair/clothing colour shift.
- **Smart idle** — idle agents no longer loiter in walkways; they head into
  rooms that fit their role (research → library, backend → server room, everyone
  → kitchen/lounge), and take a coffee break the first trip after finishing work.
- **Animation polish** — standing-idle agents periodically stretch, and thinking
  agents rest a hand near the chin.
- **Visual effects** — agent monitors cast a soft status-coloured glow, and
  potted plants sway gently.
- **Session stats** — the inspector shows per-agent **turns**, **tool calls**
  and **active time** (ticking live).
- **Activity feed** — a 📜 panel logs recent events: tool runs, permission
  prompts, blocks, sub-agent hires, and agents joining/leaving.
- **Native notifications** — when the panel is hidden, permission requests and
  errors raise a VS Code toast with a **Show** action (setting:
  `agent-office.notifications`).
- **Office themes** — five one-click palettes (Warm, Cool, Night, Forest, Rose)
  recolour the floor and all walls; a standalone wall-colour picker is included,
  and `wallColor` persists with the layout.
- **Accessibility** — arrow keys cycle the selected agent (Esc deselects),
  a focus-visible outline is shown on all controls, emoji-only buttons get ARIA
  labels, and the activity feed is a polite live region.
- **New icon.** 🎨

### Changed

- **Sub-agent visualization** — spawning a `Task`/`Agent` sub-agent now shows a
  "hiring" bubble over the agent and logs it in the feed; helpers pop in as
  smaller "Yordamchi" characters and stay visible at least 6 s so fast
  (background) sub-agents no longer flash by unseen.

### Fixed

- Meeting-table and desk chairs faced away from their table/monitor — they now
  face inward.
- Room doors could open inward; every door now swings toward the central hallway
  and its leaf fits the opening.
- The sub-agent "hiring" bubble could stick on screen indefinitely.

## [0.1.2] — 2026-07-05

### Fixed

- **Security:** the standalone browser viewer (`node dist/cli.js` /
  `npx agent-office`) now binds to `127.0.0.1` only. It previously listened on
  all network interfaces, which could expose your session activity (agent names
  and file labels) to other machines on the same network. The VS Code hook
  server was already loopback-bound and is unaffected.

## [0.1.1] — 2026-07-05

The first public release. 🎉 A living 3D office that watches your Claude Code
sessions — no API key, no configuration, purely local.

### Added

- **Live 3D office** — a React + three.js panel that renders each Claude Code
  session as an animated voxel character in an isometric, multi-room office
  (server room, kitchen, meeting rooms, library, bathroom, lounge, glass rooms).
- **Agent characters** — they sit and type while working, stand up and wander
  the office through doors when idle, and return to their desk on a new task.
  Solid collision keeps characters and the camera out of walls and furniture.
- **Two camera modes** — an isometric observer and a first-person walk-around
  (`WASD` + mouse, `Esc` to exit).
- **Rich status** — six live states colour-coded on each character and its
  monitor: **working**, **thinking**, **collab** (sub-agents), **review**
  (permission / awaiting input), **blocked** (errors), **idle**. Floating
  labels show the current tool and file; unselected agents stay compact.
- **Model-aware context meter** — the token gauge sizes to the session's real
  context window, so 1M-context sessions read correctly.
- **Agent inspector** — task, tokens, role, and **Terminal** / **Move** /
  **Close** actions; move an agent to another desk (swap if occupied).
- **Sub-agents** — `Task`/`Agent` sub-agents appear as small characters beside
  the parent.
- **Layout editor** — place, drag, rotate and delete furniture on a grid,
  recolour the floor, undo/redo, export/import the layout as JSON, and load
  **external furniture packs** described in JSON (box/cylinder/cone/sphere).
  Saved to `~/.agent-office/layout.json`.
- **Standalone browser viewer** — `npx agent-office` (or `node dist/cli.js`)
  serves the same office over HTTP + WebSocket at `localhost:3100`, reusing the
  detection pipeline and the shared layout.
- **Two detection paths** — Claude Code **Hooks** (a local `127.0.0.1` hook
  server + installer) for reliable detection, and a **JSONL transcript** watcher
  as a fallback and for token usage. A top-bar badge shows which is live.
- **Sound notifications** with a mute toggle; **multi-root** folder picker and
  role presets on `+ Agent`; state retained across panel hide/reload.

### Security & privacy

- **Local only.** The extension never sees your Claude API key. It reads local
  transcripts under `~/.claude/projects` and, optionally, receives Claude Code
  hooks — nothing is sent anywhere.
- **Loopback-bound.** The hook server and the standalone viewer bind to
  `127.0.0.1` only and are never exposed to the network; the hook endpoint uses
  a random per-session bearer token.
- **No code execution of session data.** Asset packs and layouts are parsed as
  plain JSON (no `eval`); the extension runs no `child_process`.
- **Safe settings writes.** Hook installation into `~/.claude/settings.json`
  bails out (never overwrites) if the file can't be parsed, and writes
  atomically; stale prior-version hook entries are cleaned up on install.

[0.1.7]: https://github.com/SaidislomSaidazimovv/agent-office/releases/tag/v0.1.7
[0.1.6]: https://github.com/SaidislomSaidazimovv/agent-office/releases/tag/v0.1.6
[0.1.5]: https://github.com/SaidislomSaidazimovv/agent-office/releases/tag/v0.1.5
[0.1.4]: https://github.com/SaidislomSaidazimovv/agent-office/releases/tag/v0.1.4
[0.1.3]: https://github.com/SaidislomSaidazimovv/agent-office/releases/tag/v0.1.3
[0.1.2]: https://github.com/SaidislomSaidazimovv/agent-office/releases/tag/v0.1.2
[0.1.1]: https://github.com/SaidislomSaidazimovv/agent-office/releases/tag/v0.1.1

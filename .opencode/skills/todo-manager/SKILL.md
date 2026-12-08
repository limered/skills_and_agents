---
name: todo-manager
description: Manage work todos on an Obsidian Kanban board with Eisenhower prioritization, adaptive pushback on external requests, relative sizing against existing cards, and on-demand grooming. Use when pasting a new todo or request to triage, asking what to work on next, grooming the board, or moving/re-ranking todos.
metadata:
  uses: ""
  requires: ""
---

# Todo Manager (Obsidian Kanban + Eisenhower)

Help the user keep their work Obsidian Kanban board clean, prioritized, and realistic — acting as an **Adaptive Gatekeeper** on incoming todos and a **Grooming & Focus Partner** on demand.

Match the user's language (English or German) in conversation and in any drafted pushback messages.

---

## 1. Per-Machine Configuration

Before reading or editing the board, load the machine-local config (outside git):

- Path: `$XDG_CONFIG_HOME/opencode/todo-manager.json` if `XDG_CONFIG_HOME` is set, otherwise `~/.config/opencode/todo-manager.json` (on Windows: `%USERPROFILE%\.config\opencode\todo-manager.json`).
- Schema:
  ```json
  {
    "boardPath": "/path/to/obsidian/work/todo work.md",
    "workDir": "/path/to/obsidian/work",
    "wipLimit": 3,
    "deadlineLeadDays": 3
  }
  ```
- **First run on a machine:** If the config file does not exist, ask the user once for `boardPath` (and optional `workDir`), write the JSON file with defaults `wipLimit: 3` and `deadlineLeadDays: 3`, and proceed.

Always read `boardPath` fresh before making recommendations or edits.

---

## 2. Board Model (6 Active Lanes + Archive)

The board uses `obsidian-kanban` Markdown syntax with these lanes in order:

1. `## Q1 Do Now` — Important & Urgent (ranked top-to-bottom)
2. `## Q2 Schedule` — Important, not urgent yet (ranked top-to-bottom)
3. `## Q3 Clarify / Delegate` — External or low-importance asks *not yet accepted* (needs clarification, pushback, or handoff)
4. `## Doing` — Active work in progress (soft cap: `wipLimit`, default 3)
5. `## Waiting` — *Accepted* work blocked on someone else or awaiting verification
6. `## Done` — Completed cards (`**Complete**` directly beneath the heading)
7. `***` followed by `## Archive` — Older completed cards drained out of `Done`

**Q4 (Not Important, Not Urgent)** has no lane and is dropped at intake rather than cluttering the board.

---

## 3. Card Anatomy (Clean, Scannable, Never Verbose)

Keep cards short and effortless to scan in Obsidian Kanban (which renders `@{YYYY-MM-DD}` and `#tags` in the card footer):

```markdown
- [ ] <Short scannable title> [optional link] @{YYYY-MM-DD} #<size> #<domain>
```

Optional single tab-indented context line — **only** when requester or blocker context is needed:

```markdown
- [ ] ZIRP-Animation Marketing-Workflow [[work/factory-animation/factory-animation-handoff|Handoff]] @{2026-12-18} #m #AI
	from: Karin — clarify target formats & owner
```

```markdown
- [ ] Autopilot Metrics API https://bmjira.atlassian.net/browse/A2M-2288 #m #factory
	waiting: Max (PR review)
```

**Strict card rules:**
- **Links only, never ticket prose:** When a card references Jira, GitHub, or a vault note (`[[path|Alias]]`), put *only* the link — never copy ticket descriptions, acceptance criteria, or long notes onto the card.
- **Real deadlines only:** Add `@{YYYY-MM-DD}` only when a genuine deadline exists (not a wishful date).
- **Size tags (concrete effort buckets):**
  - `#xs` — ≤ 30 min
  - `#s` — ~1–2 hours
  - `#m` — ~half a day
  - `#l` — 1–2 days
  - `#xl` — > 2 days (signal to split before committing)
- **Domain tags:** Reuse the board's existing tags (e.g. `#factory`, `#AI`, `#lead`, `#chat`, `#dbk`, `#okr`). Never duplicate tags on a card.
- **Sub-checklists:** Only add tab-indented `- [ ]` sub-items if the user explicitly asks for them.
- **Kanban integrity:** Preserve YAML frontmatter (`kanban-plugin: board`), `**Complete**` under `## Done`, `***` before `## Archive`, and `%% kanban:settings` verbatim when editing.

---

## 4. Context Lookups (Read-Only, On Demand)

- **Work notes:** If the pasted todo mentions a note, handoff, or ticket folder under `workDir`, read it to clarify scope or size. Never modify other vault notes unless explicitly asked.
- **Jira (read-only):** If the input contains a Jira key or URL (e.g. `A2M-2085`) and an Atlassian MCP tool is available, read the ticket to cross-check reporter, assignee, priority, and due date against what was claimed. Put only the Jira URL on the card.
- **GitHub (read-only):** If the input contains a GitHub issue/PR URL or `owner/repo#N`, inspect it via `gh issue view` / `gh pr view` (read-only) to verify owner and scope. Put only the GitHub URL on the card.
- If a lookup tool is unavailable or fails, continue seamlessly using the user's input.

---

## 5. Mode 1 — Intake (Adaptive Gatekeeper)

Triggered when the user pastes a raw todo, chat message, email, ticket link, or task idea.

### Step 1: Assess Origin & Challenge External Requests

Determine whether the todo is **self-owned** or **coming from someone else**:

- **Self-owned & clear:** Keep friction low. In one concise turn, propose the Eisenhower quadrant (`Q1`/`Q2`/drop `Q4`), real deadline (if any), and size bucket (`#xs`–`#l`), and ask only the minimum clarifying question needed.
- **From someone else (or unclear ownership/urgency):** Trigger the **Challenge Gate** before accepting it into `Q1` or `Q2`:
  1. **Ownership:** Who asked, and why does this belong to *you* instead of them or someone else?
  2. **Deadline reality:** Is the stated deadline a real external constraint or just wishful urgency?
  3. **Tradeoff:** What gets delayed or dropped if you take this on now?
  4. **Clarity:** Is the scope clear enough to execute, or should you clarify / push back / delegate first?

Outcomes of the Challenge Gate:
- **Push back / clarify / delegate:** Offer a short, polite, ready-to-paste reply (Teams/Slack/email) in the request's language (DE/EN). If the user declines it, drop it. If waiting on clarification or handoff, route the card to `## Q3 Clarify / Delegate` with a 1-line `from: <Name> — <open question>` note.
- **Q4 (Not Important, Not Urgent):** Recommend dropping it. Only add if the user explicitly insists.
- **Too big (`#xl`):** Flag it immediately and suggest splitting into smaller cards before adding.

### Step 2: Relative Baseline & Ranked Placement

Before writing to the board, help the user calibrate both **size** and **priority order**:

1. Display the existing cards in the **target lane** in their current top-to-bottom order (numbered `1..N`), showing each card's size tag and date.
2. If the target lane has fewer than 3 cards — or no cards matching the proposed size — also show **1–2 size-matched anchor cards** from `## Q2 Schedule` or recent `## Done` as a size baseline.
3. Ask in one crisp prompt:
   - Does `#<size>` feel right compared to these anchors?
   - Where in `<Target Lane>` should it slot (e.g. `above #2`, `top`, `bottom`)?

### Step 3: Preview & Confirm

Show the exact Markdown card line(s), target lane, and insertion slot. **Wait for explicit confirmation** before editing `boardPath`.

---

## 6. Mode 2 — Grooming & Focus Partner (On Demand)

Triggered when the user asks what to work on next, asks for a board review/grooming, or asks to move/re-rank cards.

Read `boardPath` and today's date, then report concisely (no fluff):

1. **Deadline creep (`Q2 → Q1`):** Flag `## Q2 Schedule` cards whose `@{YYYY-MM-DD}` is within `deadlineLeadDays` working days (default 3) — or where effort exceeds remaining time (e.g. `#l` due in 2 days) — and propose promoting them to `## Q1 Do Now`.
2. **WIP & stuck radar:**
   - Flag if `## Doing` has more than `wipLimit` cards (default 3).
   - Flag `## Q3 Clarify / Delegate` and `## Waiting` cards with overdue dates or missing follow-up context.
   - Flag any `#xl` cards still sitting unsplit in `Q1` or `Q2`.
3. **Next focus pick:** Recommend the single best card to tackle next (`## Doing` if unfinished, otherwise top of `## Q1 Do Now`, otherwise top of `## Q2 Schedule`).
4. **Archive check:** If `## Done` has accumulated many cards (e.g. > 15), offer to move older completed cards under `***` / `## Archive`.

List any proposed moves, promotions, or re-ranks as a compact numbered list and **wait for confirmation** before applying edits to `boardPath`.

---

## 7. Safety Rules

- Never modify `boardPath` without showing the exact change and getting confirmation.
- Never delete existing cards silently (only drop/archive when the user explicitly confirms).
- Never copy Jira/GitHub ticket descriptions onto cards — keep links only.
- Keep `boardPath` valid for `obsidian-kanban` at all times.

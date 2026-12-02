---
name: grill-me
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, sharpens a plan or design, or uses any 'grill' trigger phrases.
metadata:
  uses: ""
  requires: ""
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask at most three questions per round: if the frontier holds more than three, ask the three highest-priority ones — the ones blocking the most downstream decisions — and defer the rest to later rounds. Then wait for the user's answers before the next round.

Format a round like so:

```
❓ **Q1** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

📎 Context: <why this question matters now — which settled decision it follows, what it unblocks>

➡️ <your recommended answer>

---

❓ **Q2** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

📎 Context: <why this question matters now — which settled decision it follows, what it unblocks>

➡️ <your recommended answer>
```

Every round, include at least one lazy option: among each question's choices, offer the do-less alternative (skip it, reuse what's there, narrower scope) with its tradeoff stated plainly — the user picks, but the cheap path is always on the table.

Each option is visualized using ASCII. For UI designs, schow the target design. For Architecture decisions, show a before and after design. For dependencies, draw a dependency diagram.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round (again at most three questions). A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), dispatch a sub-agent to find it; don't ask the user for anything you could look up yourself. Don't block on it: a running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report; ask the rest of the frontier now (within the three-question budget). The _decisions_ are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.

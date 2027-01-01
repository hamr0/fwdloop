# fwdloop — the layer map (plain language)

> What this page is: one short map of the flow, the layers, and what happens when things go wrong.
> Rewritten 2026-10-08. Updated 2026-12-24 (status to M27 and v0.49.0; M27's sheet changes, released in 0.49.0), 2026-12-26 (status to M28 and v0.50.0; M28's sheet changes, released in 0.50.0), 2026-12-29 (status to v0.50.1; M28 am3, am3a, am4 and the panel speed fix, released in 0.50.1), 2027-01-01 (status to v0.51.0; M28 am5, am5a, am5b, released in 0.51.0); shape borrowed from bareloop docs/product/LAYERS.md (origin/main, c57d199 + 1b8115c).
> The PRD is the contract; this is the map. Status diaries live in the PRD and `docs/logs/FINDINGS.md`, not here.
> Jump to: **harness vs arbiter** (in "The shell") · **the one check list (~ ! $)** (after "The flow") · **how many rungs** (near the end).

---

## The idea

You describe a job you already do by hand, in numbered lines. Beside each line you say how you would
know it was done right. A drafter turns that into steps and shows you a table. You **sign** it.
After that the job runs under a money cap it cannot raise, and **every step must prove it
happened**. Where you wrote "ask me", it stops and waits. This is the job **with a human in it**.
The machine never decides your work is good. It makes sure that what you said would happen, happened.

---

## The flow

```
YOU (panel Chat tab, or the CLI)
  │  describe the job: numbered lines, "how I'd know" (the ~ rules) beside each (or blank)
  ▼
SCOUT looks at the real files, a saved web page or a sheet (read only; a page that asks for a human check is refused as such) · DRAFTER writes steps, no tools,
each step names the one line of yours it serves
  │  A sheet (.csv) with an empty row stops the draft before any AI call, at $0. A sheet with uneven rows or a
  │  repeated column name is not stopped here. [M27, released in 0.49.0]
  │  Before that, a .csv input with 2 or more data rows asks once: is the last row a total? "Yes" leaves it out of
  │  the run's own copy, never your file. A sheet over 500,000 cells stops as too big; many blank lines, or a very
  │  wide header over short rows, no longer run out of memory. [M28, released in 0.50.0]
  │
  ▼
THE CARD (the plan): your lines and the steps for them, and under each line ONE list of checks,
each row tagged ~ [you], ! [agent] or $ [default]. A question comes with buttons
(Agree · Drop it · your own words); the answer replaces its rule in the list; redraft.
  │
  ▼
CHECKS at $0 before any money: files exist · no secret in the text ·
the monthly limit has room · every wanted tool is really built ·
a check the machine cannot run is refused, naming the line
  If the AI call itself fails while drafting, the card says so with the error, not that the plan failed its checks
  (the button after a failed first draft reads `Draft again`). [M28 am4, released in 0.50.1]
  │
  ▼
YOU SIGN  (one hash covers the job, the cap, the asks, the allow-list; any edit = sign again)
  │
  ▼
THE RUN, one step at a time, fresh context each:
  step → "did it happen?" check → red? gap goes back, try again (2 strikes = stop)
  The run uses the model you ticked for it (`fwdloop run --model`); resume keeps it.
  Thinking is set by code, per try: try 1 off (a rerun's first try too); a retry, and a redo at an ask, on.
  The ticked Chat-box "Thinking on" forces it on every try. The audit row says what was asked.
  A sheet the plan's checks read that has an empty row: the run does not start (no AI call, $0). One with uneven
  rows or a repeated column name does not start either, said as not a proper table. [M27, released in 0.49.0]
  The last-row answer is kept in run.json; a left-out row is named in the report, and, while you are asked and on the
  Result tab, on screen in the report's own sentence, so you see it before you accept (also in `fwdloop show`)
  [M28 am3, released in 0.50.1]. A scheduled run never asks: it uses
  the last run's answer, else counts the row. The terminal counts it unless the command names the sheet
  (`--leave-out-last-row <input>`). Blank lines right above a left-out row go out with it, so they stop nothing.
  Clearer check words: a row-math check's allowed difference in the report (`(within 100)`), and past 20 bad rows the
  first 20 are named, then `and N more`. [M28, released in 0.50.0]
  A step that reads a CSV is handed its rows without the sheet builder's own blank-line count (less text to the AI).
  │
  ▼
ASK: the run stops at the line you marked. It PARKS (the process ends, nothing is spent).
  │  you answer in the panel or the CLI: accept · redo (with a reason) · rerun (with a reason)
  ▼
RESUME: another process picks up exactly there. An answer is used once.
  │
  ▼
ACCEPT → SEND: your last line is the job's action: it writes everything before it, only to the signed folder, only the exact file you accepted (hash-checked).
  The AI says if your last line is the action; if there is none it suggests one and you Agree or type your own (no Drop: every job ends with its write).
  An Ask before it is not required: if what goes out changed since your last accept, or you accepted nothing in this run, the run stops once
  and asks (Accept / Not now) before it writes. [M13 am11, released in 0.35.0]
  What lands in the Destination is one markdown report per run, `<job>-YYYY-MM-DD.md`: a section per job line, with what code checked and the AI's text. [M15 am3, released in 0.36.0]
  A passed file check that holds your rule reads `<your rule>: checked on all N rows ✓` there [M25 am1d, released in 0.46.0]. A check limited by a condition or a row range reads `checked only on ...` and names its rows instead [M25 am1h, released in 0.48.0]. The plan card, and every other place a check shows, says every sheet check's row range and condition; a check that lets blank cells through says so there and in the report (`checked on all 3 rows (blank cells are allowed) ✓`). A job line with two or more counts, or two or more totals, keeps each one's row numbers (`Count of rows 2, 3: 2`); one alone reads `Count: 2`. [M27, released in 0.49.0] A count or total check with no rows check of the same condition writes its line too, from the rows that check's own answer names, never the AI's number. [M28 am3, released in 0.50.1]
  A job with no Ask writes every line: the report is the whole-job text of every work line in order, and the stop before the write shows that whole body and Accept binds its sha256. [M15 am4, released in 0.37.0]
  If an input file changed, is gone or cannot be read since the run started, a waiting Ask (and the stop before the write) says so in a bold red "NOTE: ..." above its buttons, as do the Result tab and `fwdloop show`. Accept still accepts the frozen copy's results; it adds one $0 Audit row per such file and writes the same line under `Passed` in the report. Web pages and MCP inputs are not re-read. [M26, released in 0.48.0]
  │
  ▼
ENDED:  passed · failed · stopped · expired
  passed           → the output is where you signed it to go
  failed           → read why; fix the job; sign again
  stopped / capped → Resume, once the cause is gone
  expired          → a person must reopen it (Reopen, on the Ask tab or the Run tab)
  The Audit tab has two views. Grouped folds the tries under their step. Flat is one plain list: the learnings,
  schedule and checks rows are rows at its top (under All), a "Needs you" note stays above it, and a try's row opens
  on a click. In both, each try has a fold `what the AI wrote`: its saved text, whole, or `not recorded`
  (`saved when the run pauses or ends` while the run works). After a failed redo, Result shows the last try's answer
  beside its checks, or none if none was saved, never an older one that passed. [M28 am5, am5a, am5b, released in 0.51.0]
  │
  ▼
NEXT TIME: a trigger reruns the same signed job.  [M9, released in 0.18.0: set When on a job with one good run; the panel starts it while it is open. A schedule is its own signed file (`schedule.json` beside the job, with one queue file), so setting or cancelling one never re-signs the job (M9 am20, released in 0.20.0).]
  │  Learnings from ended runs lean the next draft, and a step's retry, redo or rerun
  │  (one block, at most 2,000 characters). They lean, never judge: the close alone judges.
  They are handed on a retry, a redo at an ask and a rerun's first try, never on any other first try, even with the Chat-box hatch.  [M8, released in 0.24.0]
```

---

## The one check list (~ ! $)

Since M16 (0.33.0) and M17 (0.34.0) there is **one list of checks per job line, and nowhere else.**
Every surface shows the same list: the plan card, the draft readout, the Job tab, the Audit "Checks" fold, the Result tab.
Copied from bareloop (M16 from v0.56.0, M17 from v0.57.0, M19 from v0.61.0), with fwdloop's own parts kept.

**Three kinds of row, each wearing a tag:**

| tag | who made it | what it means | what you can do |
|---|---|---|---|
| `~` **[you]** | you, in your own words | your own rule. One rule is one row, never two | keep it, or reword it |
| `!` **[agent]** | the AI suggested it; code proved it and built it | on by default | **Drop** it (and Add it back) |
| `$` **[default]** | code's own floor | the step's answer is not empty, the model said `done:true`, a page fact is quoted, numbers tie back to the quotes | nothing; it is the floor |

**Who does what.** The AI only *suggests* (on a row-edit turn). Code proves each suggestion and builds
the check itself, on **bareguard**. The AI never writes a check. A check code cannot build is not faked.

**One in, one out.** When something asks you a question and you answer it, the answer **replaces** the
rule it is about. Agree to a reading, type your own words, or answer a column question: the `~` rule is
rewritten in place. Nothing is added beside it. The same number of rules comes out as went in. A rule whose
words already are the check is not asked at all. The AI naming a new rule is the only way to add one.

**Questions are buttons.** Agree, Drop it, or your own words. Only the button's typed code counts; the machine
never reads "agree" or "drop" out of what you typed. If the AI said "can't find X, found Y" and you Agree,
the AI's reading becomes a `!` row (it replaces in place; nobody asks what it checks).

**One look.** Since M19 (0.37.0) every surface reads the signed plan through one reader (`src/checkrows.js`), so a
row's words and tag are never stored copies; the readout's check rows are the card's rows, and a card that differs from the
plan is refused at sign. Checks sit in groups, each row with its tag (`[you]`, `[agent]`, `[default]`), its kind and why,
under the legend `Done when every check below passes`. The NOT CHECKED group's rows lose their `not checked · ` prefix; the
Audit keeps it. Each Audit job line is one block, with an Every line block.

**Not checked.** A rule that no check holds shows **once** in Not checked, with its reason (written by one function, so
every surface shows the same words: `line <n>: "<rule>" — <reason>`). A `~` rule that code cannot check is no longer asked
about ("I can't check this"); it is Not checked, and the shape look may take it. The usual
reason: "No check was picked for it, so you judge it at the Ask." On a rule that sits on an Ask line:
"you judge it at the Ask." The machine never invents a check, and never says covered when it is not.

**By job type:**

| job | how the list is built |
|---|---|
| **page** (read a web page) | facts quoted from the page; a rule code can tie to a quote becomes a check. Money in another currency than the page, or a phrase found in no result row, is Not checked. |
| **sheet** (a CSV) | a cells check reads the step's own answer; code builds it on bareguard's helpers (M10b, M17). A second check on the same rule is its own `!` row with Drop. A **table** check reads only the input sheet ("the sheet has 8 rows"), so it is its own `!` row and **never covers your `~` rule** (M17 am7); a rule only it named is Not checked. A sheet step with no built check becomes a human-checked step. |
| **Tickets** | the filter and the watch are rows on the list: the AI suggests the value, code proves it and writes the run's filter and watch from the row. Content rules are Not checked. |
| **list of items** (shape, M19) | for a `~` rule that no other check takes, one AI look suggests the fields of a list of items (text, number, one of, money, date, time, url, list, boolean). The AI only suggests; code builds or refuses each field, and a field covers a rule only with a real bound taken from that rule's own words. A job whose rules all have a check makes no shape call. A rule that counts the items ("exactly 4 list items", "at least 3", "at most 10") is the list's own item count, on its own `[you]` row. The signed count row reads `the answer lists exactly N items`, `at least N items`, `at most N items`, or `at least N items and at most M items` (M19 am12). Each row has its own run result: an item-field red lands on that field's row, a count red on the row of the rule that set the count, a whole-list red on the shape row. **Drop** and **Add back** work on a shape row at $0, with no AI call. Not offered on a sheet, a Tickets grid, an Ask line or the action row. |
| **line with no `~` of yours** (on a job that has a `~` elsewhere, M19 am15, am15a) | the same rows as any line: the `$` defaults are built and are code's own (no Drop); a `!` row code builds from the line's own words is built with no Add; any other `!` row is Suggested, and **Add** makes it a check on that line (the step then runs with the class that check gives), **Drop** returns it to `hitl`. A shape row still needs a `~` of yours on its line. With no `!` row built or Added, the step stays `hitl`; a class the drafter writes with no code-built row behind it is a red. |

A page phrase fact with several words signs all of them; a quote passes on any one, on word edges (M19 am5).
A column tie on a `~` rule asks a closed pick list ("Choose one."), and the answer rewrites the rule in place (M17 am9).

**Dropped, not built (hamr, 2026-11-27, never seen failing).** (1) The AI's third-try questions that name the rule they are about
(today such an answer adds a rule). (2) The Tickets filter rule is still found by a fixed table of words.

**Settled (M20 am9d).** "under N words" means at most N-1 (`maxWords N-1`), "more than / over N words" at least N+1.

**Parked.** A word of a job's
prose that is no rule (such as "aging report") can show in Not checked as a missing column (F198, recorded, not fixed).
What was proven, by number: F185-F190 (the M16 copy and bareguard's sheet helpers), F191-F197 (one in, one out,
code-built sheet checks, the table row), F196 (the aging practice walk), F198, F219-F221 (the report and the column tie), F222-F252 (M19: the bot flag, the shape look, the one reader).

*The kid version:* one clipboard per chore. Some lines mom wrote (`~`). Some a helper pencilled in and mom's
rulebook proved (`!`; mom can rub it out). Some are printed on every clipboard (`$`). A wrong answer
fixes the line it was about; it never starts a second line.

---

## The architecture: a shell and six layers

### The shell (not a layer)

The fixed frame around every step. The agent can never touch it. Two words you will meet:

**The harness** is the machine around the model. It runs steps one at a time, checks each one,
holds the money cap, and writes the records. *Example: the model says "I wrote the file"; the
harness looks, and the file is empty, so the step is red.*

**The arbiter** is the signed, typed block the agent never writes: the cap, where asks sit and
how long they wait, the allow-list, the send target. (The schedule is typed data a human signs too,
but since M9 am20 it lives in its own `schedule.json`, not in this block.) *Example: the drafter may add
a step, but it cannot add a second send folder; only a signed arbiter line names one.*

Harness = how it runs. Arbiter = what you allowed. The harness obeys the arbiter.

```
 THE HOUSE (harness)  ─ walls, door, and mom's chore checklist ───────────────────────
 │                                                                                    │
 │  THE FRIDGE NOTE (arbiter) ─ signed by mom. The kid cannot rewrite it.            │
 │   when to start · how much allowance · when to come and ask · where things may go │
 │                                                                                    │
 │  ONE AFTERNOON OF CHORES (a run)                                                   │
 │   ┌────────┐  does a chore   ┌────────────────────────────┐                        │
 │   │  KID   │ ──────────────▶ │ MOM'S CHECK: did it happen │ ── no ─▶ "try again"   │
 │   │(model) │                 │ (the close of the step)    │                        │
 │   └────────┘                 └─────────────┬──────────────┘                        │
 │      ▲                                     │ yes                                   │
 │      │ allowance runs out ─▶ STOP (cap)    ▼                                       │
 │      │                       KID WAITS AT MOM'S DOOR (an ask, parked, costs nothing)│
 │      │                                     │ mom says "yes" (accept)                │
 │      │                                     ▼                                       │
 │      └─────────────────────────  BOX GOES OUT THE DOOR (send, hash-checked)         │
 ────────────────────────────────────────────────────────────────────────────────────
```

So in fwdloop terms:
- **Fridge note** = the arbiter block in the signed flow. **House + checklist** = the harness: runner, closers, books.
- **Kid** = the model doing one step. It never sees the money left. Three kinds of step are told something about their check, never the answer: a page-quoting step (how to quote, and what its answer must hold), a list-of-items step (how many items, and what each field must be) and a sheet step (what each answer box holds, like `rows where Amount > 500` [M27, released in 0.49.0]).
- **Afternoon** = one run. **Door wait** = an ask that parks. **Box out** = send, only after your accept.

### Layer 0 — the close

- **Built on:** the rule "something came out, and it was not empty", plus a typed `done` flag from the model.
- **Does:** each step proves it happened. Then one of three checks: sums that point to their source (**green**), a shape you described (**softgreen**), or you look (**hitl**, a human check).
- **Whose checks:** fwdloop owns the "something came out" rule, the typed `done` flag, page and document quotes (cited checks, with the column lock) and the ask. Every other check is **bareguard's**: code builds it from one list of `~` `!` `$` rows (see "The one check list"), you sign it, bareguard judges, and the step only gives values in its typed boxes. For a CSV sheet the AI only suggests, code builds (M10b, M17). bareguard's defaults equal fwdloop's closers. A step never writes its own formula.
- **Survives:** the run's records. Nothing is judged by a model.
- **Status:** built.

### Layer 1 — the description

- **Built on:** your numbered lines, strictly 1-for-1 with your "how I'd know" lines.
- **Does:** the drafter cuts lines into steps. It picks no tool outside the signed list and writes no arbiter field. The step's goal is your line, word for word.
- **Survives:** the draft folder, until you sign it.
- **Status:** built (CLI `draft`; the panel Chat tab).

### Layer 2 — the signature

- **Built on:** one hash over prose, steps and arbiter. Tighten-only.
- **Does:** sign needs a person: a typed flow name at a real terminal, or two hash-bound clicks plus the name on the page. Any edit means signing again.
- **Survives:** forever, with the flow.
- **Status:** built.

### Layer 3 — the run

- **Built on:** a fold over the steps, each with fresh context, joined only by what the last one made.
- **Does:** try, check, gap, retry. Two strikes stop the run. At most four tries per step. It spends only under the cap.
- **Thinking:** code decides it per step, never the model. Try 1 off (a rerun's first try too); a retry (and a redo) on; the ticked Chat-box hatch forces on everywhere. bare-agent says what a model supports; on DeepSeek, thinking cannot go with a forced tool call, so that is the drafter only. The audit row records what was asked and the status, and Audit shows it on each try.
- **Model:** the run records the model it started on once. Resume keeps it.
- **Survives:** books on disk: every try, its cost, its check. A red run keeps its log too.
- **Status:** built.

### Layer 4 — the ask

- **Built on:** a signed ask line, which is a pure stop.
- **Does:** parks the run, spends nothing, waits. The answer is used once. A redo or rerun needs a reason. The ask has a signed time limit.
- **Survives:** across processes. Resume can be a different process.
- **Status:** built.

### Layer 5 — the screen

- **Built on:** a local panel (Runs, Ask, Inbox, Job, Settings, Chat).
- **Does:** describe, sign, run, answer, Stop, Resume, set keys, providers, models, prices and limits, all in a browser, and it works on a phone.
- **Survives:** nothing of its own; it reads the books. It is a client of the arbiter, never a second arbiter. What it
  has read of a finished run whose files did not change it keeps in memory only, so the run lists and Reuse workflow
  answer fast (F360, released in 0.50.1).
- **Status:** built.

### Layer 6 and on — in-run tools, learnings, triggers, real IO

- **Does:** tools a step may use, with memory for one run (M7); learnings from earlier runs (M8); triggers (M9); reading a web page, a sheet or a document, with cited checks and asks that code forces (M10), and a sheet's checks from bareguard (M10b).
- **Does (since then):** outside tools through MCP and tickets that start a run (M12); one setup for outside sources (M13); the carry memo, in-run memory told to every try (M14); one friendly `.md` result for every job (M15), now one markdown report per run (0.36.0); one check list for every job line (M16, M17); the job's last line is its write, with no Ask needed before it (M13 am11, 0.35.0); shape jobs, lists of items with checked fields, and the one check-list look (M19, 0.37.0).
- **Status:** released through v0.51.0, in order, on the ladder below. M20 to M28 are released. M5 is closed (Accept is sign; dry-run waits for a real outside send; versions moved to editing a signed job, M6). M6 to M17 and M19 are released (M16 in 0.33.0, M17 in 0.34.0, M19 in 0.37.0). M18 (search) was signed and withdrawn on 2026-11-17: open web research is out of scope; the person brings the link. Mail and chat are not built.

### Who keeps what

| thing | kept by | changed by |
|---|---|---|
| steps | the drafter | you, by redraft |
| cap, asks, TTL, allow-list, send target | the arbiter (signed) | you, tighter only |
| trigger (the schedule) | `schedule.json` (signed by you in two clicks) | you |
| "did it happen" | the harness | nobody mid-run |
| money spent | the books | nobody; unknown stays unknown |
| the answer to an ask | you | once |
| the job's last action (the write) | the AI says if your last line is it, or suggests one; you Agree or type your own | you, by Revise; no Drop |
| learnings (notes from ended runs) | code, at run end, in one ledger per user (`~/.config/fwdloop`, mode 600) | nobody; seeded once from past runs with `fwdloop learn seed`; handed only when `learningHints` is on |
| thinking per try | code (try 1 off, retries on) | you, only with the Chat-box "Thinking on" box; it is kept with the job |
| a job's checks (the `~` `!` `$` list) | code builds on bareguard, bareguard judges; the AI only suggests | you: your `~` rules, Drop or Add a `!` row, and the signature |
| the monthly limit | Settings | you, up or down |
| providers, models, prices, base URLs | Settings (none live in code) | you; a model is usable only when ticked with both prices |

**One rule: the machine may not author, loosen, or hide any of it.**

---

## Workflow or run

A workflow is the job: its lines, guardrails, asks and steps. A run is one go at it,
with its own inputs, destination, cap, ask wait, model and plan. Reuse workflow, on
any run, opens every box; what you change decides the rest.

| the run you start from | the job | you get | it drafts a new plan? |
|---|---|---|---|
| red | changed | a new workflow `<name>-N` | yes |
| red | same | `run-N` of the same workflow | yes, the old plan failed |
| green | changed | a new workflow `<name>-N` | yes |
| green | same | `run-N` of the same workflow | no, it reuses that run's plan |

The old workflow is never changed. A new workflow has no schedule until its first green.
A stopped run uses Resume instead.

---

## When something goes wrong

| what happened | what it does | what you see | who decides |
|---|---|---|---|
| a step's check is red | gap goes to the next try; a strike | running | nobody; the harness |
| two strikes, or four tries | stops the run, keeps the books | failed (struck-out) | you: fix the job, sign again |
| model says `done:false` | stops at once, no retry | failed, with its blocker | you |
| a check cannot judge (crash, unparseable) | no strike; a casualty, not a verdict | failed, named | you |
| money cap | refuses a try it cannot fund; writes a resume record | stopped, "money cap reached" | you: raise it, then Resume |
| provider or transport fault | one retry; a second fault halts, cost may be partial | failed (provider-red) | you |
| every try of a step failed because the AI call failed | same tries and same money as a red step; no learnings note [M28 am4, released in 0.50.1] | failed: "the AI call failed" (provider-red), not struck out | you: check the connection or provider, run again |
| price unknown | halts; shown as "at least", never 0 | failed (pricing-red) | you: fix the price |
| you press Stop | stops after the step running; a Stop at an ask stops there | stopped | you: Resume |
| ask expired | ends; costs nothing more | expired | a person reopens it |
| answer saved but nothing took it | shows the cause | stuck | you: retry, or clear an old lock |
| process gone, no end row | no guess | crashed / unknown | you |
| redo or rerun with no reason | refused and re-asked | the ask stays open | you |
| sign refused | writes no flow, names the reason | the refusal, in words | you: fix, sign again |

Sign is refused for: a key in the text, a draft edited since it was hashed, a missing input file,
a missing person at the terminal, a wrong typed name. Resume is one at a time per run.

**A red goes to the HUMAN. Never "up a layer", and never talked green.**

---

## The verdicts

| verdict | meaning |
|---|---|
| **green** | every figure points at its source cell; sums are recomputed. |
| **softgreen** | the answer has the shape you described, checked mechanically. |
| **red** | a check said no; the gap feeds the next try (a strike). |
| **hitl** | no mechanical check; it goes to your ask. |
| **unparseable / crash** | the check could not judge. A casualty, never a strike. |
| **not-done** | the model itself said it did not do it. Halts. |

No model judges. Nothing fits? It becomes yours. "Probably fine" is not a verdict.

---

## The kid version

A kid builds a LEGO castle. Mom pays for the bricks and decides what goes on the shelf.
Mom does not change. (The picture above shows the house and the fridge note.)

- **The toy box.** First someone opens the box and *looks*. They can only look.
- **The plan.** A helper writes steps from your list. It never touches a brick.
- **Your list.** Beside each wish you write how you would know. Blank means you inspect it.
- **The signature.** Mom signs the plan. Change one line, she signs again.
- **The build.** The kid does one step at a time. It is never shown the money left. It is told part of the ruler on three kinds of work, never the answer: quoting a page (how to quote and what the answer must hold), listing items (how many, and each field's rule) and a sheet (what each answer box holds [M27, released in 0.49.0]).
- **The door.** At a marked spot the kid stops and waits. It costs nothing.
- **The shelf.** Nothing leaves the house until mom says yes.

Apart from those three (quoting a page: the quoting rules; listing items: the count and field rules; a sheet: what each box holds [M27, released in 0.49.0]; never the answer or the money left), the kid cannot see the ruler. If it knew the tower gets measured at 10cm, it would build 10cm and
still be wrong. So it hears "crooked", never "2mm off".

---

## Hard lines

- The agent writes steps. It never writes the trigger, the cap, an ask's place, its wait, the allow-list, or what "done" means. A human signs those, tighter only.
- Nothing leaves the machine without a signed place to go and your accept in the same run.
- Secrets come from the environment. Never the files, never the records.
- Unknown cost is never shown as 0. A pause costs nothing.
- Only a person signs.
- Code goes on a branch. Review, then release.

---

## How many rungs

`docs/wiki/the-module-ladder.md` holds **28 main modules (M0 to M27; M18 is withdrawn)** and the sub-rungs under them
(M0a, M0b, M4a to M4e, M4c-fix, M6a, M8b, M10b). Counts and every signed text are there; this table is only
the state. M6b was folded into M4e. A rung starts only when its scope, exit and negative are signed by hamr.
Latest release: **v0.51.0** (2027-01-01).

| rung | what | state |
|---|---|---|
| M0a, M0b, M0 | go/no-go: scout, drafter, run it, close it | released (0.1.0 to 0.3.0) |
| M1 | declaration, validator, hash | released (0.4.0) |
| M2 | the runner | released (0.5.0) |
| M3 | ask, park, resume, CLI | released (0.6.0) |
| M4 | the panel (parent of M4a to M4e) | released in parts |
| M4a | read-only panel | released (0.7.0) |
| M4b | answer doors, resume; the launcher (a bare `fwdloop` menu, start / stop / restart / status / install); all jobs in one folder | released (0.9.0); launcher in 0.25.0; one folder in 0.26.0 |
| M4c, M4c-fix | answers read clearly, stuck runs; the fix list | released (0.10.0, 0.11.0) |
| M4d | Settings | released (0.12.0 on); amendments through 0.48.0 (see the ladder and `CHANGELOG.md`) |
| M4e | Chat card: draft, sign, run | released (0.13.0, 0.14.0) |
| M5 | dry-run, accept, versions | closed, signed 2026-10-10 (Accept is sign; dry run waits for a real outside send) |
| M6a | authoring backend (draft, sign) | released (0.8.0) |
| M6 | edit a flow, add turns, Reuse | released (0.15.0); amendments through 0.25.0 |
| M7 | in-run tools (one run's memory) | released (0.17.0) |
| M8 | learnings (notes from earlier runs, handed to the drafter and to retries) | released (0.24.0); M8b, a tidy run folder, released (0.25.0) |
| M9 | triggers (clock, file watch) and the run summary | released (0.18.0, amendments through 0.21.0); inbox-poll and flow handover not built |
| M10 | real IO: read a web page, a sheet or a document, cited checks, code-forced asks (mail, chat, page actions not in this scope) | released (0.22.0); amendments through 0.32.0 |
| M10b | a sheet's checks are bareguard's | released (0.23.0); exit signed 2026-10-26 (0.26.0); a table check that fails on the input is refused at draft time (0.32.0) |
| M11 | one runs list (Running now, Needs you, Scheduled, Jobs) | released (0.19.0 on; Reopen on the Run tab in 0.24.0) |
| M12 | outside tools through MCP, and tickets that start a run | released (0.27.0) |
| M13 | one setup for outside sources; the job's last line is its write (am11) | released (0.28.0); am11 in 0.35.0 |
| M14 | the carry memo (memory in one run) | released (0.29.0) |
| M15 | one friendly `.md` result for every job; one markdown report per run (am3); a job with no Ask writes every line, as bareloop (am4) | released (0.29.0); am3 in 0.36.0; am4 in 0.37.0 |
| M16 | one check list (`~` `!` `$`), copied from bareloop v0.56.0 | released (0.33.0); exit signed 2026-11-14 |
| M17 | one check list for sheets and Tickets; an answer replaces its rule; a column tie asks (am9) | released (0.34.0); am9 in 0.36.0; exit: see the ladder |
| M18 | search the web for a job | withdrawn by hamr 2026-11-17 (open research is out of scope) |
| M19 | shape jobs (lists of items) and the one check-list look, copied from bareloop v0.61.0 | released (0.37.0); exit signed 2026-11-22; am12 (count row words) signed 2026-11-23 |
| M20 | one owner for every run fact; draft times, copied from bareloop v0.63.0 | released (0.39.0; am9 to am9h in 0.40.0; am9i withdrawn); exit signed 2026-11-27 |
| M21 | one owner for every word a person sees, and for each rule written twice; the Audit shaped like bareloop's | released (0.41.0, 0.42.0); exit note signed 2026-12-01 |
| M22 | copy of bareloop v0.66.0: relations and quantity in lists of items, one schedule list | released (0.43.0); exit note signed 2026-12-04 |
| M23 | copy of bareloop v0.67.0: word bounds, money and unit fixes, a refused queued file waits | released (0.44.0); no exit signed |
| M24 | copy of bareloop v0.67.1: more word phrases, European sheets, one number reader for a column | released (0.45.0); no exit signed |
| M25 | copy of bareloop v0.68.0 / v0.68.1; your file rules checked by code; row count and empty rows | released (0.46.0; am1e to am1g in 0.47.0; am1h in 0.48.0); no exit signed |
| M26 | a changed input file shows at the Ask | released (0.48.0); exit not signed |
| M27 | copy of bareloop v0.69.0's sheet changes | released (0.49.0), hamr walked it 2026-12-24; no exit signed |
| M28 | copy of bareloop v0.70.0's sheet fixes (the total row, too big, clearer words) | released (0.50.0), hamr walked it 2026-12-26, exit signed; am3, am3a and am4 signed and built, released in 0.50.1; am5, am5a and am5b signed and built, released in 0.51.0 |

---

## Pointers

| for | read |
|---|---|
| the contract | `docs/product/PRD.md` |
| what we learned | `docs/logs/FINDINGS.md` |
| the rungs | `docs/wiki/the-module-ladder.md` |
| how a step closes | `docs/wiki/how-a-step-closes.md` |
| the panel | `docs/product/PANEL-BUILD.md` |
| upstream asks | `docs/product/UPSTREAM-ASKS.md` |
| what shipped when | `CHANGELOG.md` |

The one place implementation names appear:

| layer or part | where it lives |
|---|---|
| the arbiter keys | `src/declaration.js` (`ARBITER_KEYS`), read by `src/flow.js` |
| the harness (steps, strikes, caps, halts, stop) | `src/runner.js` |
| the checks (green, softgreen, hitl) | `src/closers.js` |
| the one check list (rows, tags, Drop and Add, replace on answer) | `src/checkblock.js`, `src/blockassemble.js`, `src/blockdraft.js`, `src/planrebuild.js`; sheet rows `src/sheetbuild.js`; Tickets rows `src/ticketrows.js` |
| the one look (the reader every surface uses, the kind words and the Not checked split) | `src/checkrows.js`, `src/checklook.js` |
| shape jobs (the AI look, the field builder, rows and words, per-row run results) | `src/shapelook.js`, `src/shapemenu.js`, `src/shapebuild.js`, `src/shaperows.js`, `src/shapewords.js`, `src/shaperesult.js`, `src/rowresults.js` |
| the last action and the report | `src/action-stop.js` (the stop before the write), `src/report.js` (the one markdown report) |
| a sheet's checks (bareguard's), cited page quotes | `src/sheetchecks.js`, `src/sheetrun.js`, `src/sheetclaims.js`, `src/sheetoffer.js` (what the drafter is offered), `src/sheetblock.js` (what a sheet job line shows); `src/citedcheck.js` (the cited check), `src/cited-record.js`, `src/pagebits.js` |
| thinking per try | `src/thinking.js`, `src/model-step.js` |
| the description (drafter, catalogue) | `src/drafter.js`, `src/catalogue.js` |
| the signature, sign at a terminal | `src/signature.js`, `src/authoring.js`, `src/sign-confirm.js` |
| the ask | `src/ask.js` |
| learnings (the notes and hint text; the ledger and run-end reader/writer) | `src/learn.js`, `src/learnstore.js` |
| send | `src/send.js` |
| money books, monthly limit | `src/books.js`, `src/monthly.js` |
| stuck and running | `src/liveness.js`, `src/panel/data.js` |
| the screen | `src/panel/` |
| the model loop, thinking support | `bare-agent` |
| the gate, the cells and rubric checks | `bareguard` (a dependency, never copied) |

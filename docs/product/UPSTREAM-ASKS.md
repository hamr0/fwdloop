# Upstream asks — bare suite gaps found while building fwdloop

hamr, 2026-09-08: "we will utilize baresuite and anything that is wrong/missing with
primitives will be upstream asks, don't handroll what we can use, we use this as a validation
for our libraries too and we wait until they deliver."

This is a **fix queue, not a log** (same rule as bareloop's): a gap in bare-agent / bareguard /
litectx is fixed at the repo that owns the primitive and consumed here by version bump —
never a local shim, never a copy of the primitive into this tree. Only **upstream-gap reds**
(primitive missing or broken) land here. Waiting on an entry is a legitimate state for a
module; the wait is recorded in `docs/logs/FINDINGS.md`.

Format per entry: **which package · what's missing/broken · the run/finding that surfaced
it · the fix (upstream commit/PR) · the version fwdloop consumed.**

## Queue

- **bare-agent · four asks from fwdloop + bareloop, consolidated in
  [`2026-09-08-bare-agent-asks.md`](../logs/2026-09-08-bare-agent-asks.md)** (hamr's word via barelo,
  2026-09-08): (1) `generate()` never settles on a body cut after headers — bareloop BA-25,
  reproduced on 0.41.1 by fwdloop at $0; (2) `max_tokens` rejected by GPT-5 models — bareloop
  BA-24; (3) silent `stopReason: length` — fwdloop F4, bareloop corroborates; (4) no
  `tool_choice` — fwdloop, nice-to-have. Fix: bare-agent 0.42.0 (main 8ee93e9). Consumed: **0.42.0** on `m0-poc`, harness verified. (1) does not
  block M0's paid runs today but blocks any unattended rerun (M5+).

- **bare-agent · a silently dropped output cap is not detected.** `legacyMaxTokens` (BA-24,
  delivered in 0.42.0) lets a caller choose the request key, but nothing tells a caller the key
  was **ignored**. Proven by a run, not suspected: F11 A/B'd `deepseek-v4-flash` with
  `maxTokens: 64` — with the 0.42.0 default (`max_completion_tokens`) it returned **783 output
  tokens, `stopReason: 'end_turn'`, no error and no warning**; with `legacyMaxTokens: true`,
  exactly 64 and `stopReason: 'max_tokens'`. DeepSeek accepts the request and drops the parameter.
  Every DeepSeek round in F10 therefore ran with **no enforced output ceiling** — a money guardrail
  that silently did not exist, which is the one failure class the money doctrine says must never be
  silent (unknown is never rendered as 0; a cap that is not enforced is worse than no cap, because
  the caller believes it holds). **The detection is deterministic and cheap:** a cap was requested,
  `outputTokens` exceeds it, and `stopReason` is not `max_tokens` ⇒ the cap was dropped — warn
  once per Loop, the same shape as the existing truncation warning. *Does not block:* fwdloop's own
  fix is applied (`legacyMaxTokens` is a property of the `deepseek` slot in
  `poc/m0/provider.mjs`, tested). It matters for the **next** provider that does this quietly, and
  F12 has now made that flag load-bearing on the default path. Surfaced by F11, 2026-09-09.

- **barebrowse · link URLs and load status on a page read** (asked 2026-10-27, asked, POC first,
  unsigned). Two asks: (a) link lines in the page read carry their absolute URL (href); (b) after a
  load, the final URL and the HTTP status. *Use:* the tickets-as-input idea (PRD, "Next, not
  scheduled: tickets as an input and a trigger") must tell new tickets from seen ones and open them
  (needs (a)), and tell a broken list page from an empty one and spot an expired login (needs (b)).
  *Declined workaround:* page JS through the escape hatch — that is a site-shaped scraper inside
  fwdloop. *barebrowse's own answer (0.25.0):* link lines have no hrefs or stable ids; `goto()`
  rejects only on a load timeout; there is no login-state signal; `consent:false` covers
  never-click. Does not block anything built today.

- **bare-agent · an in-memory allow-list for the MCP bridge** (asked 2026-10-27 from F85; shape
  agreed with the bare-agent session the same day; waits on hamr's OK to build, then bare-agent
  POCs on the real github-mcp-server; opt-in minor, 0.53.0). One option,
  `createMCPBridge({ configPaths, allow: { github: ['list_issues','issue_read'] }, confirmServer, callTimeout })`:
  - in memory only: never reads or writes `.mcp-bridge.json`, no TTL/refresh; the server command
    comes only from configPaths discovery; only servers named in `allow` are spawned;
  - exposed = signed ∩ what the server lists; anything else is absent (a server update cannot
    widen it);
  - `bridge.denied = []` and no Restricted section in `systemContext`: the model is never told
    other tools exist;
  - a signed tool the server does not list is returned in `bridge.missing = [{server, tool}]` (a
    field, not a throw); fwdloop refuses the job at preflight at $0, naming it;
  - a listed-but-not-allowed name via `mcp_invoke` throws ToolError "<name> is not on this run's
    allowed list", context `{denied:true, server, tool}`; a truly unknown name keeps
    `unknown tool`;
  - no stdout in allow mode (the connect `console.log` is skipped; stderr warnings stay;
    `confirmServer` passed by us removes the unvetted-spawn warning);
  - every mode: a tools/call timeout throws ToolError with context
    `{timeout:true, server, tool, timeoutMs}`, and the server's stderr tail moves out of the
    message into `context.stderr` (a model-facing string never carries raw server stderr).
    `callTimeout` already exists (default 120000 ms). Limit: on timeout the bridge stops waiting
    but does not cancel the call on the server.
  - without `allow`, behaviour is byte-identical to today.
  - *Status 2026-10-27: the "waits on hamr's OK" above is stale. `allow` shipped in bare-agent 0.53.0; annotations, `listServerTools` and pagination in 0.54.0; spawn errors and no args in logs in 0.54.1, validated by the F88 reruns.*

  *Why:* F85 (docs/logs/FINDINGS.md) on 0.52.0: new tools are merged in as allow on refresh/TTL
  (exposed 1 → 3); denied tools are still named with descriptions to the model; denied and unknown
  give the same refusal; the allow list lives in a file the bridge rewrites, and the main connect
  spawns the command/args/env read from that cache file (found by the bare-agent session: whoever
  can write the file chooses what runs). *fwdloop's use:* bulk mode (`bridge.tools`) plus bareguard
  `tools.allowlist` by tool name as a second lock (works today).

- **bareguard · a rubric rule "any of these words, on word edges"** (asked 2026-10-28, asked,
  waiting). A NEW rule on a text field: passes when any signed phrase appears on word edges,
  case-insensitive; when none is found, a typed gap naming the phrases, distinct from
  missing-field and wrong-type. `mustCarry`, `carries()` and the presence decide `{phrases}` stay
  unchanged, so no signed spec moves. *Why:* F98 (2026-10-28): `mustCarry` is a case-insensitive
  substring (`hang` matched change/unchanged/changing: 3 of 10 false runs on real tickets) and
  all-of (one rubric per keyword was needed). Used by the M12 ticket keyword guardrail; hamr's
  ruling: a keyword miss is a listed skip with "Run it anyway". *Who:* hamr chose option A,
  2026-10-28; sent to the `guard` session the same day. guard had replied earlier that day: not
  planned, no branch (main d111db8 = 0.27.0), and changing `mustCarry` itself would tighten signed
  specs, so a new rule was chosen. *Status:* blocks only M12's keyword guardrail; the labels part
  does not wait. fwdloop validates with pre-registered POCs on guard's branch before release and on
  the installed package after.

- **bare-agent · a non-UTF-8 decode option for shell_read and shell_grep** (asked 2026-11-29,
  asked, waiting). An opt-in decode for the two shell tools (a function bytes→string, or a named
  mode like 'utf8-else-1252'). The default stays utf8. Truncation byte counts stay as they are
  (the cap is on bytes, and decoding comes after it). *Why:* tools/shell.js:315-333 (shell_read)
  and :871 (shell_grep) decode with toString('utf8'), in installed 0.59.0 and also on npm 0.61.0.
  A Windows-1252 file ("Café", byte 0xE9) reads as "Caf�" before the model sees it. M21 am3
  (signed 2026-11-29) put one decoder, decodeInputBytes in src/inside.js, on 7 fwdloop readers
  (F289; hamr walk hash-csv run-4: "Café" kept, 0 U+FFFD). The 8th reader is the model's
  read/grep tools for .txt/.md roles, which bare-agent owns. fwdloop does not fork or wrap them.
  *Who:* hamr chose option A, 2026-11-29. Sent to the `agent` session the same day. *Status:* this
  spot of am3 stays open until bare-agent ships the option. It blocks nothing else. fwdloop
  validates with a pre-registered $0 POC on agent's branch before release, and again on the
  installed package after.
  - *Status 2026-11-29: shipped in bare-agent 0.62.0 as `createShellTools({ decode: 'utf8-else-1252' })` for shell_read, shell_grep and shell_edit (shell_write stays UTF-8; shell_edit writes a 1252 file back in 1252). Validated by F290 on the branch and the installed package (11/11). Used in fwdloop at 0e33d594 (src/primitives.js), proven by F293 (test/m21-am3-shell-decode.test.js). The 8th reader of M21 am3 is closed.*

- **bareloop · a words count rule reads "more than" / "over" anywhere in the line as the words
  direction** (asked 2026-12-05, fixed upstream, waiting for the tag). *Facts:* reproduced at $0
  by fwdloop 2026-12-05 on fwd's copy `src/blockpick.js` `wordsCheck` (borrowed from bareloop
  `src/checkpick.js`@v0.57.0). Present at bareloop tag v0.66.0 `src/checkpick.js:267`
  (`countCheck`) and `:67-69` (`wordsCheck`), per the loop session. Repro:
  `countCheck('under 100 words, with more than 3 sources')` gives `{minWords,100}`;
  `'no more than 100 words, over 3 sources'` gives `minWords`; `'not under 100 words'` gives
  `{maxWords,100}`. *Effect:* a correct 80-word answer goes red and the `[default]` row states
  the wrong direction. *Status:* told the loop session 2026-12-05; hamr ruled there to fix it on
  bareloop branch `fix/money-shape`, in bareloop's next release tag. fwdloop does not patch its
  copy: it copies the fix from that tag, then runs a $0 POC on the real path. The ledger bullet
  on `src/blockpick.js` stays open until then.

- **bareguard · cell numbers with a decimal comma are read as no number** (drafted 2026-12-06,
  not yet asked). *Facts:* installed bareguard 0.41.0, src/primitives/rubric-cells.js:41 `NUM_RE
  = /^[+-]?[$€£]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/` and :44 `readCellNumber` read dot style
  only. Reproduced at $0 by fwdloop F332 (2026-12-06) through fwd's real draft and run path on
  `Item;Amount` / `Tea;12,50` / `Rent;1.234,50` / `Milk;8,00`: every Amount cell is unreadable,
  the honest answer is red on all three tries (`c_rows: unreadable cells: 2:Amount, 3:Amount,
  4:Amount; c_rows: claim names rows that do not qualify: 2, 3; ...`), and an `allNumbers` table
  check is red on the input. A three-digit decimal comma (`12,500`, `8,000`) is read as
  thousands (F333 O2). *Effect:* any number check on a European (decimal-comma) column (a
  `where` compare, rows, countIf, sumIf, sum, min, max, band, allNumbers) is red or, for
  three-digit decimals, wrong; a European sheet job cannot run green. *Ask:* a way for a caller
  to say a table's or a column's decimal mark is `,` (for example an opt-in `decimal: ','` on
  the table or the check), so that `12,50` reads 12.5, `1.234,50` reads 1234.5 and `12,500`
  reads 12.5; the default stays dot style, unchanged. *Who:* hamr, when he signs M24 amendment
  2; recorded here then, and the guard session is told FYI. *Status:* M24 amendment 2 ships the
  `;` separator half only; B (2)-(4) wait for this. fwdloop validates with a pre-registered $0
  POC (F332's sheets and bars) on guard's branch before release and on the installed package
  after; no shim in fwd.
  - *Status 2026-12-07: shipped in bareguard 0.43.0 (per-column `decimals`). Validated by F340 (all bars PASS on 0.43.0). Used in fwdloop by M24 amendment 4 (package.json `^0.43.0`; src/sheetchecks.js `withDecimals`, src/sheetfind.js `columnNumbers`). The "not yet asked" and "B (2)-(4) wait for this" above are stale.*

- **bareguard · a count of rows the step answers, with no column** (asked 2026-12-08 by hamr).
  *Facts:* installed bareguard 0.43.0: a `cells` `count` needs a column ("column is required
  for cells op count") and counts that column's non-blank cells
  (src/primitives/rubric-cells.js:917); `countIf` needs 1-20 `where` conditions; `rowCount` is
  a `table` check with no claim. fwdloop M25 am1a gives a step whose only sheet checks are file
  checks one `$` count the step answers, so it must pick a column. A blank cell in that column
  makes the honest row count red: self-review round 2 (2026-12-08) reproduced it at $0 on
  `Id,Name / ,x / 2,y` with a rowCount-only line (count on `Id`; the true answer 2 is red
  `l2d1: claimed value does not match (2)` every try). The pick is also made on the draft-time
  sheet only, so a later file with a blank in that column reds a right count.
  *Ask:* a claim check whose value is the number of data rows of a table (for example `count`
  with no `column`), so the step answers "how many rows" and no column or blank is involved.
  *Who:* hamr 2026-12-08 ("ask bareguard"); the guard session is told.
  *Status:* fwdloop releases with the column pick as built (ledger bullets on
  src/sheetbuild.js stay open). When it ships: a pre-registered $0 POC on the installed
  package, then a signed fwd amendment switches the am1a count to it.
  - *Status 2026-12-12: shipped in bareguard 0.44.0 (a cells `rowCount` claim with no column, plus table `noEmptyRows`). Validated by F347 (installed package) and F348. Used in fwdloop by M25 amendments 1e and 1f on branch bareguard-044 (package.json `^0.44.0`).*

- **bareguard · find an empty row in a sheet it cannot read as a table** (asked 2026-12-24).
  *Facts:* installed bareguard 0.44.0. A sheet with a row that has more or fewer cells than the
  header, or with a repeated column name, has no table: `tableSha` is null, so `noEmptyRows`
  cannot run on it. The plain case is two tables of different widths with an empty row between
  them. The draft then pays its AI calls (F352: 3 and 4 calls), and the run refuses the file at
  $0 as not a proper table. Checked 2026-12-24 at $0 on the M27 build (two tables of different
  widths) with `.claude/scratch/loop-v069/uneven.harness.mjs`: the draft look finds no empty
  row, and the run start refuses the file as not a proper table.
  *Ask:* a way to find an empty row in a sheet bareguard cannot read as a table.
  *Who:* hamr 2026-12-24 picked "A" (leave it as bareloop v0.69.0, ask bareguard).
  *Status:* asked here only, bareguard's session is not told yet. When it ships: a pre-registered
  $0 POC on the installed package, then a signed amendment.

## Watch list (not asks — becomes one only when a run proves it)

- **bare-agent · `response_format` / JSON-schema pass-through in the OpenAI provider.** The
  designed path is tool-call-as-output (context.md:987). Becomes an ask only if a model
  returns the typed artifact as text instead of a tool call >1 in 10 on the citation schema.
- ~~**bare-agent · DeepSeek prompt-cache tokens are read as zero**~~ — **RETRACTED 2026-09-09,
  same day as filed.** Measured with a repeated prefix: DeepSeek populates BOTH
  `prompt_cache_hit_tokens` and `prompt_tokens_details.cached_tokens`, and they agree (4,352 of
  4,361). bare-agent reads the latter and prices it correctly. The original claim came from a
  cold call where every cache field reads 0 — absence of a value mistaken for absence of a
  field. No ask. See F9.
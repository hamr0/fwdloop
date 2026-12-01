# M21 P0 map (F286) — index over the four lane files, $0 read-only, branch one-owner-words (2026-11-29)

Deviation from F286's pre-registered output (one file `p0-map.md` with every row): P0 ran in four lane files. This file is the index over them. Nothing under src/, bin/ or test/ changed in P0.

## Lane files and their count lines (copied exactly from each file's end)

- p0-core.md (src/*.js, not src/panel/, not bin/): (1) COUNT: 127 rows, 98 change (29 "no change"/not person-facing), 1 A/B (C160, open question 1), 45 NEW (rows carrying NEW wording). Rows C160-C164 are the "log / developer only" class (reason given per row); C017 and C020/C085/C110 are stated no-change/log-only.
- p0-panel.md (src/panel/*.js and index.html): 1. **Count line:** 214 rows (W 142 server-side author*/settings/tickets/etc., D 36 data.js, P 36 page), 110 change, 52 touched by an A/B (AB1 tail on about 46 rows, AB2 on 2, plus P011, P031, D024, W073/W074 as a ruling, not a signed clash), 19 NEW wordings. Table 2: 17 page sites. (Counts are by a script on the "after" cell; "no change" and "owned by another lane" rows are the other 104.)
- p0-cli-b.md (bin/fwdloop words + Part B items 7-13): (1) Count line: 70 rows, 25 change (C004 C005 C006 C014 C016 C018 C019 C020 C021 C022 C023 C026 C027 C034 C036 C037 C039 C040 C043 C044 C046 C050 C059 C060 C063), 0 A/B, 16 NEW (C004 C005 C006 C014 C026 C027 C034 C036 C037 C039 C043 C046 C050 C059 C060 C063; the other change rows reuse a panel owner's word). Part 2: 7 items (item 13 as 13a-13i), 0 false, 0 dropped.
- p0-corners.md (gaps the first three lanes listed): (1) COUNT: 66 rows (X001-X066), 26 change, 1 A/B (X008), 16 NEW (rows whose after cell carries NEW wording, by a script on the after cell). 40 rows are no change / log-only / not person-facing (by the same script; a few of them, X024, X031, X035, X047, X056, still change CODE for item 3 but not a screen word).

## Total (the four added up)

- rows: 127 + 214 + 70 + 66 = 477
- change: 98 + 110 + 25 + 26 = 259
- A/B: 1 + 52 + 0 + 1 = 54 (the panel's 52 is its own "touched by an A/B" row count, which includes rulings that are not signed clashes; the number of distinct A/B questions is in the open-question list below)
- NEW: 45 + 19 + 16 + 16 = 96

## Part B premises

Items 7-13: see the table in p0-cli-b.md, "Part 2 — Part B premises (items 7-13) read in code today". All TRUE (0 false, 0 dropped; item 12's P1 is red per F287 RESULT). Two cautions stated there: item 8's screen effect already holds on the card (the work is one reader); item 13a touches 17 files borrowed from bareloop.

## Open questions for hamr (copied in meaning, short; nothing decided here)

Settled by signed am2 (docs/wiki/the-module-ladder.md, the am2 block near line 4983) are marked "settled by am2". The rest are open.

core (p0-core.md, section 3):
- core Q1 / C160 (A/B): the Audit Time column "not recorded (before M4a-2)" is signed (L814/842) but has an M number; keep as signed or "not recorded". Settled by am2 (item 3: brackets dropped, reads "not recorded").
- core Q2 / C081: "at least $X" (PRD 678, L784) vs "at most $X" (draftspend.js:149, drafting spend, unpriced rounds at worst case): do they stay two sentences? Open.
- core Q3 / C074: Run tab SCHEDULE line prints the raw outcome code `cap-halt`/`complete`; keep the code or read through the Runs-list words (`capped`)? Open.
- core Q4 / C161: the `declaration:` / `catalogue:` / `signature:` red families (~110 sentences): rewrite each, or one generic plain sentence per family with the raw text in log.json? Open.
- core Q5: run-folder file names in reds (`state.json`, `audit.jsonl`, `answer.json`, `ask.json`, `halt.json`, `signature.json`) replaced by "this run's record" / "the saved answer" / "the signed job" (NEW words). Open.
- core Q6 / C057, C135, C055: three collapsed refusal families lose detail (askId, path): keep it in the developer log only, or in the CLI print only? Open.
- core Q7: "ttl" (authoring.js:269) changed to "wait"; fine? Open.
- core Q8 / C162-C164: confirm the guard test exempts model-facing text (declaration.js, catalogue.js, prompts, primitives.js tool errors). Open.

panel (p0-panel.md, section 3):
- panel Q1 / W073, W074: the card refuses `s` ("ask 30s:") and says "m or h"; one reader means the card takes `s` or the Run door says "m or h". Settled by am2 (item 4: s, m or h through one reader).
- panel Q2 / AB1: the "Nothing ..." tail, A (always "Nothing was {v}.") or B (keep each signed form). Settled by am2 (item 2: every signed form kept as signed).
- panel Q3 / W039, W116: keep the Node error code in brackets ("could not be started (ENOENT)") or drop? Open.
- panel Q4 / W060: "The schedule was not signed: ${e.message}." prints a raw error message; keep when plain, or never? Open.
- panel Q5 / AB2: "hash" on the Sign button, the "Plan hash:" line and the Job tab: keep or rename "plan id"? Settled by am2 for the Sign button only (keeps `Sign <hash8> & run`); the "Plan hash:" line and the Job tab are not named in am2: open.
- panel Q6 / P011: Settings money strip signs both "at least" and `≥`; pick one. Open.
- panel Q7 / D024, P031: "draft not kept (before M4a-1)" (L798) and "not recorded (signed before amendment 34)" (L2154): keep as signed or drop the parentheses? Settled by am2 (item 3: brackets lost).
- panel Q8 / P002: the two "old lock" sentences rewritten as NEW wordings; "lock" is a developer word. Open.
- panel Q9 / P021, P022: a capped Audit row is amber today, grey on the dot/badge/mark; Table 2 assumes grey (L4830 item 2 names no colour); amber instead? Open.

cli-b (p0-cli-b.md, section 3):
- cli Q1 / C016, C018-C023: after the new plain CLI line, does the figures line keep the old first word (`complete: spentUsd=S`), or does the plain line replace it? Open.
- cli Q2 / C040: the Inbox bracket word: keep `open`/`expired` as the status key and add the panel word, or replace? Open.
- cli Q3 / C030, C050: CLI says "flow"/"run dir", panel says "job"/"workflow"; leave or change? Open.
- cli Q4 / C062: the signed `DRAFTED — NOT SIGNED. To sign: fwdloop sign <dir> --approve <hash>` (L2262) holds `hash` as a flag's value name; keep (signed) or amend? Open (am2 keeps the Sign button's hash8 only).
- cli Q5 (not a sentence): `today()` bin/fwdloop:178 gives the UTC date as `businessDate`; item 6 wants local time; confirm in scope. Open.
- cli Q6 / item 13a: 17 `isRec` copies sit in bareloop-borrowed files; fork them or leave. Open.
- cli Q7 / item 13b: plural helper returns `n noun`; 22 inline sites are rewritten around it; confirm. Open.
- cli Q8 / C004-C006: the one `config-broken` sentence keeps the file name `config.json` (the panel's BROKEN_CONFIG already shows it); drop it if a file name must never show. Open.

corners (p0-corners.md, section 3):
- corners Q1 / X008 (A/B): a fact-form refusal ends "Nothing spent." where its siblings end "Nothing was signed."; which tail does a plan-check refusal take? Settled by am2 as to principle (item 2: each signed form kept, an unsigned copy takes the signed form that says the same); the lane's recommendation is not decided here.
- corners Q2 / X024, X031, X035, X047, X056: five more sites decide by matching a sentence's words; all in item 3's scope, or wait? Open.
- corners Q3 / X040-X045: one plain sentence "The check could not run: ..." for the closers.js crash reds, code word in log.json only? Open.
- corners Q4 / X059: the "Remove from Needs you" button gives no word when the server refuses; leave, or add a word outside M21? Open.

Tally: 29 questions (core 8, panel 9, cli-b 8, corners 4). 5 settled by am2 (core Q1, panel Q1, Q2, Q7, corners Q1); 1 part-settled (panel Q5: the Sign button settled, the Plan hash line and Job tab open); 23 open.

```
                    ╭──────────────────────────────────────╮
                    │  ╔═╗╦ ╦╔╦╗╦  ╔═╗╔═╗╔═╗               │
                    │  ╠╣ ║║║ ║║║  ║ ║║ ║╠═╝               │
                    │  ╚  ╚╩╝═╩╝╩═╝╚═╝╚═╝╩                 │
                    │   describe ──→ build ──→ run         │
                    │       ↑          │                   │
                    │       └── human ─┘                   │
                    ╰──╮───────────────────────────────────╯
                       ╰── workflows with people in the loop
```

<p align="center">
  <img src="https://img.shields.io/github/package-json/v/hamr0/fwdloop?label=version&color=2a4f8c" alt="version (auto from package.json)">
  <img src="https://img.shields.io/badge/license-Apache%202.0-2a4f8c" alt="license: Apache 2.0">
  <img src="https://img.shields.io/badge/status-WIP-orange" alt="status: WIP">
</p>

**"Automate this job — it has humans in it."**

Hire an agent for a job, not a task. You sign the scope, it works inside a hard budget and time, it stops where you chose to review, and code checks the result before anything leaves.

The best person to automate a job is the one who does it: no engineer brought in from outside knows which parts are routine and which need your eye. So you write the job in plain language, as steps. Under each step, a `~` rule says what counts as success. An `Ask:` line marks where it pauses for you to check, and the last step writes the result out. fwdloop builds the workflow from that, and a step is green only when code's checks pass.

The harness (cap, monthly limit, the time limit on every Ask, the signed destination) and the checks both sit outside the agent loop. The agent can't judge itself. Every try, its cost and its check result are recorded, and reading them in the Audit tab costs nothing.

A local panel you run on your own machine: write the job, draft it, sign it, run it, answer the Ask, Accept the result, schedule it once it's green. It runs as you, with your permissions, so give it files and pages you'd let an agent read.

<p align="center">
  <img src="https://raw.githubusercontent.com/hamr0/fwdloop/main/docs/media/walkthrough.gif" alt="The fwdloop panel on a real past run: a job that reads a public flights page and lists 3 Madrid to Rome flights, shown across the Job tab, the Run waiting at the Ask, the Ask, the passed Run, the Audit and the Result" width="900">
</p>

## The factory that builds the factory

Software factories run a flow someone wrote in advance. fwdloop builds the flow for each job, then lets a gauge it can't touch decide if the work is good, and stops for you where you said. Trust needs four things. Miss one and trust is zero. fwdloop has all four.

- **Intent.** You write the job as plain numbered lines, and `~` rules under each say what success means. Every rule gets a check or a written reason why not. You sign before a dollar is spent.
- **Guide rails, not just guardrails.** Guardrails stop the agent going off the road: a money cap per run, a monthly limit, a time limit on every Ask, and a send destination you signed that it can't move. Nothing leaves the machine without that signed destination and your accept in the same run. Guide rails keep it on the road: each new try hears what earlier tries in the run did; lessons from past runs go to the drafter and to retries; a rule it can't settle comes back as a question with buttons (Agree, Drop it, or your own words), not a guess.
- **Verification.** The check sits outside the agent's loop: code decides, built on bareguard. For a list of items (one per flight, resume or topic), code checks each item's fields against the limits your rules give, and how many items there are when you said. Anything code can't check is listed as Not checked, and you judge it at the Ask. A red step goes back with the real gap to be fixed, up to four tries a step; the same miss twice stops it.
- **Evidence.** Every try, its cost and its check result is recorded, and the books balance to the cent. You can read it all in the Audit tab, including exactly what each try was told. Page facts are quoted from a saved copy of the page.

The one difference from a lights-out machine: a person stands at the gate. The run parks at your Ask, spending nothing, and only after your accept does it act on the world.

*Memory, in the usual three kinds:* **procedural** (how to do it) is the signed plan, run again without drafting when only the inputs, cap or model change; **semantic** (the facts) is the frozen copy of every input, hash-checked, with page facts quoted from the saved copy, and the in-run code index a step can use if the job grants it; **episodic** (what happened) is the carry memo inside a run and the lessons ledger across runs.

## What it's for

Repeatable office jobs that a person owns and checks, like invoicing. Sort every invoice from an aging report into its overdue bucket (Current, 1-30, 31-60, 61-90, 90+), total each bucket, and stop for you before the result is written out. Code checks the sheet: every invoice appears exactly once, and code writes the counts and totals. Anything it can't check is listed as Not checked, for you at the Ask.
> *"Put each invoice in its overdue bucket."* · *"Total the expenses over $500 in this sheet."* · *"Pick the 3 jobs for this week from my notes."*

A job starts by hand, or on a trigger you set once it has had one green run: every day, on weekdays, or weekly at a time you pick, when a file is updated, or when a new file arrives in a folder. The panel has to be running; a time missed while it was off runs once when it comes back. A job can also work through an MCP server, or read tickets from one.

```
Job
Read the aging report
Put each invoice in its overdue bucket as of 2026-10-11: Current, 1-30, 31-60, 61-90, 90+
~ every invoice appears exactly once
Ask: check it with me
Write it out

Inputs
aging: /home/you/invoices/ar-aging.csv
Destination: /home/you/fwdloop-out
```

A line is a step; the panel numbers them. A `~` line under it is your rule for that step. Every rule gets a code check, or is listed as Not checked. An `Ask:` line is a pure stop: the run parks there, spending nothing, until you answer or its time runs out. `Write it out` is the last step: it ships the artifact you accepted to the Destination, and nothing leaves without it.

A run works from the copy of each input it took at its start. If an input file changes, goes missing or cannot be read while an Ask waits, the Ask says so before you accept, and the report you write out carries the same note. Web pages and MCP inputs are not re-read.

## What a green means

A green means every check you signed passed. Code decided, not an AI, and the agent can't change the checks, the Asks or the cap once you signed.

It does not mean:

- **The Not checked lines are right.** Those are yours to judge, at the Ask or at the Accept before the write.
- **Your rule was the right rule.** Code checks what you wrote, not what you meant.
- **Every quote fits its claim.** Code checks that the quote is really in the source. A real quote can still be the wrong one.

## Install

Quick start: `npm install -g fwdloop`, then `fwdloop`. A menu: 1 start, 2 stop, 3 restart, 4 status, 5 install (sets up `~/.config/fwdloop/`), 6 update (checks for a newer fwdloop; online only when you press it). WIP: expect changes between versions.

All jobs live in `~/.config/fwdloop/flows`, next to the settings; `--root <folder>` points a command somewhere else.

The in-run `impact` tool needs ripgrep (`rg`) on PATH; without it the tool is refused with a message, never a wrong answer.

The panel test `test/m11-am20.test.js` forces symbol fonts to prove the ◷ chip is sized by measurement, and fails on purpose when fewer than two of Symbola, FreeSans, Noto Sans Mono Condensed and Adwaita Mono are installed. On Debian/Ubuntu: `sudo apt-get install fonts-symbola fonts-freefont-ttf` (CI installs the same two).

## bare suite

- **Hands** · [barebrowse](https://github.com/hamr0/barebrowse) · [baremobile](https://github.com/hamr0/baremobile) · [beeperbox](https://github.com/hamr0/beeperbox)
- **Rails** · [bareagent](https://github.com/hamr0/bareagent) · [bareguard](https://github.com/hamr0/bareguard) · [barebox](https://github.com/hamr0/barebox) · [litectx](https://github.com/hamr0/litectx)
- **Apps** · **fwdloop** · [bareloop](https://github.com/hamr0/bareloop)

fwdloop carries forward what the suite learned about gating every action and keeping cost and outcome honest, and adds the pauses, the checks and the people.

Built from [bareagent](https://github.com/hamr0/bareagent), [barebrowse](https://github.com/hamr0/barebrowse), [bareguard](https://github.com/hamr0/bareguard) and [litectx](https://github.com/hamr0/litectx). → [The whole suite](https://github.com/hamr0)

## License

Apache License, Version 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

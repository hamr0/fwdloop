// M21 am13a item 1: the ONE file that spells every top-level entry name of a run folder (and the few draft, plan and flow files that carry the same name).
// It imports nothing, so a module that must reach no provider (src/diary.js, through src/learnstore.js) can read the names without reaching one.
// Plain strings, name builders and entry patterns only: nothing here reads, writes or checks a file. A name inside `job/`, `asks/` or `inputs/` stays with its owner.

// the folders
export const RUN_JOB_DIR = 'job';
export const ASKS_DIR = 'asks';
export const INPUTS_DIR = 'inputs';
export const ARTIFACTS_DIR = 'artifacts';
export const OUT_DIR = 'out';

// the files
export const AUDIT_FILE = 'audit.jsonl';
export const STATE_FILE = 'state.json';
export const RUN_FILE = 'run.json';
export const LINE_CHECKS_FILE = 'line-checks.json';
export const LOG_FILE = 'log.json';
export const RUN_PLAN_MARKER = 'plan.json';
export const ASK_FILE = 'ask.json';
export const ANSWER_FILE = 'answer.json';
export const HALT_FILE = 'halt.json';
export const TRIGGER_RECORD_FILE = 'trigger.json';
export const PIDS_FILE = 'pids.jsonl';
export const SPEND_FILE = 'spend.jsonl';
export const SETUP_FILE = 'setup.jsonl';
export const LEARNINGS_FILE = 'learnings.json';
export const DIARY_FILE = 'diary.jsonl';

// the name builders
/** File name of a signed-values version. @param {number} version */
export const valuesFileName = (version) => (version === 0 ? 'signed-values.json' : `signed-values-r${version}.json`);
/** The name `answer.json` is renamed to once the resume has taken it (F44). @param {string} askId */
export const consumedAnswerName = (askId) => `answer.${askId}.consumed.json`;
/** The inverse of `consumedAnswerName`: null for any other name. @param {string} name @returns {string|null} */
export const askIdOfConsumedName = (name) => /^answer\.(.+)\.consumed\.json$/.exec(name)?.[1] ?? null;
/** The name the `n`th continue renames `halt.json` to. @param {number} n */
export const haltConsumedName = (n) => `halt.${n}.consumed.json`;
export const HALT_CONSUMED_RE = /^halt\.\d+\.consumed\.json$/;

// the entry patterns (`*` is any run of characters)
export const STATE_ENTRIES = 'state*.json';
export const VALUES_ENTRIES = 'signed-values*.json';
export const ASK_ENTRIES = 'ask*';
export const ANSWER_ENTRIES = 'answer*';
export const HALT_ENTRIES = 'halt*';
export const REOPEN_ENTRIES = 'reopen*';
export const VALUES_FILE_RE = /^signed-values(?:-r(\d+))?\.json$/;

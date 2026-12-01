// M21 am6 item 1 (stage 1): the rules that sort the easy word-list rows.
// A rule is a small function of a row {file, line, kind, text, ctx} that returns
// {cat, owner?} or nothing. First rule that answers wins. Only safe rules live
// here: a rule that could also catch a person-facing sentence is not written, and
// the row goes to scripts/wordlist-sorts.json to be sorted by hand.
//
// cat: person (a person can see it) | prompt (model prompt) | dev (developer error)
//    | label (UI label) | tooldesc (tool description) | record (stored record).
// A `person` row also needs `owner` (an item 1 owner file) or `batch` (3 to 6,
// am2 item 1's families) -- a rule never decides a batch, so only the hand sort does.
export const CATS = ['person', 'prompt', 'dev', 'label', 'tooldesc', 'record'];
export const BATCHES = [3, 4, 5, 6];

// The files whose every row is a sentence a person sees (read row by row on
// 2026-11-29). src/books.js, monthly.js, draftspend.js, provider.js and
// ticket-mcp.js also hold throws, warnings and internal words, so they are not here.
export const OWNER_FILES = [
  'src/reasons.js', 'src/summary-words.js', 'src/refusalwords.js',
  'src/waitwords.js', 'src/plain-checks.js', 'src/panel/settings.js',
];

// Mixed owner files: a row there is still hand-sorted, and may carry owner = the file.
// bin/fwdloop: the CLI sentences am10 items 8-9 sign to stay there; a row names it as owner one by one.
export const MIXED_OWNER_FILES = [
  'bin/fwdloop',
  'src/books.js', 'src/monthly.js', 'src/draftspend.js', 'src/provider.js', 'src/ticket-mcp.js',
];

export const RULES = [
  {
    name: 'owner-file',
    why: 'every row in these owner files is a sentence a person sees',
    fn: (r) => (OWNER_FILES.includes(r.file) ? { cat: 'person', owner: r.file } : undefined),
  },
  {
    name: 'schema-description',
    why: 'a `description:` key is the text a model reads in a tool or schema definition',
    fn: (r) => (r.ctx === 'object-key:description' ? { cat: 'tooldesc' } : undefined),
  },
  {
    name: 'system-prompt-const',
    why: 'a constant named *_SYSTEM holds a model system prompt',
    fn: (r) => (/^const:[A-Z][A-Z_]*_SYSTEM$/.test(r.ctx) ? { cat: 'prompt' } : undefined),
  },
];

export function applyRules(row) {
  for (const rule of RULES) {
    const got = rule.fn(row);
    if (got) return { ...got, rule: rule.name };
  }
  return undefined;
}

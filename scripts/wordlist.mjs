// M21 am6 item 1: the mechanical word list. Lists every string / template
// literal with two or more words in src/**/*.js, bin/fwdloop and the inline
// <script> blocks + visible text of src/panel/index.html, plus title/placeholder/
// aria-label/alt values (kind html-attr), one JSON line each. A literal that is
// pure markup (under 2 words once tags are removed) is not listed.
// {file, line, kind, text, ctx}. The TypeScript parser skips comments.
// Usage: node scripts/wordlist.mjs [file-or-folder ...]   (default: the repo's)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyRules, BATCHES, CATS, MIXED_OWNER_FILES, OWNER_FILES } from './wordlist-rules.mjs';
import ts from 'typescript';

const lineAt = (s, i) => s.slice(0, i).split('\n').length - 1;
const TWO_WORDS = /\p{L}+(?:\s+\p{L}+)+/u;
// M21 am7 item 12: a frame of a red starts with one word and a colon (`provider-red: ...`)
const FRAME_START = /^\p{L}+(?:-\p{L}+)*: +\S/u;
// M21 am6 item 1 (stage 1): attribute values a person can see or hear.
const ATTR_RE = /(?<![\w-])(title|placeholder|aria-label|alt)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
// a whole tag, or a tag cut off at the end of a string piece. Only real HTML tag
// names count, so "<outside root>" or "<as the quote writes it>" stay words.
const HTML_TAGS = 'a|abbr|b|br|button|code|col|colgroup|details|div|em|fieldset|form|h[1-6]|hr|i|img|input|kbd|label|legend|li|ol|optgroup|option|p|path|pre|select|small|span|strong|sub|summary|sup|svg|table|tbody|td|textarea|tfoot|th|thead|tr|u|ul';
const TAG_RE = new RegExp('</?(?:' + HTML_TAGS + ')\\b[^>]*(?:>|$)', 'gi');
// words left once HTML tags are removed (attributes go with their tag); the end
// of a tag cut earlier in the string (`nolbl">`) goes too, unless it holds words (` in Audit">`)
const textOnly = (s) => {
  const t = s.replace(TAG_RE, ' ');
  const cut = /^([^<>"']*)["']\s*\/?>/.exec(t);
  return cut && !TWO_WORDS.test(cut[1]) ? t.slice(cut[0].length) : t;
};
const SKIP_UP = new Set([
  ts.SyntaxKind.ParenthesizedExpression, ts.SyntaxKind.BinaryExpression,
  ts.SyntaxKind.ConditionalExpression, ts.SyntaxKind.AsExpression,
  ts.SyntaxKind.SpreadElement, ts.SyntaxKind.TemplateSpan,
  ts.SyntaxKind.TemplateExpression, ts.SyntaxKind.AwaitExpression,
  ts.SyntaxKind.ArrayLiteralExpression,
]);

function nameOf(n) {
  if (!n) return '?';
  if (ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isPrivateIdentifier(n)) return n.text;
  if (ts.isPropertyAccessExpression(n)) return n.name.text;
  return n.getText().slice(0, 40);
}

function ctxOf(node) {
  let child = node;
  let p = node.parent;
  // `a + 'b'` is only a wrapper when the string is not the assignment target
  while (p && SKIP_UP.has(p.kind) && !(ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken)) {
    child = p; p = p.parent;
  }
  if (!p) return 'other';
  if (ts.isPropertyAssignment(p) && p.initializer === child) return 'object-key:' + nameOf(p.name);
  if (ts.isReturnStatement(p)) return 'return';
  if (ts.isArrowFunction(p) && p.body === child) return 'return';
  if (ts.isCallExpression(p) && p.arguments.includes(child)) {
    const callee = p.expression;
    if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && callee.expression.text === 'console') return 'console';
    return 'call:' + nameOf(callee);
  }
  if (ts.isNewExpression(p) && p.arguments && p.arguments.includes(child)) {
    const name = nameOf(p.expression);
    if (/Error$/.test(name)) return ts.isThrowStatement(p.parent) ? 'throw' : 'error-ctor';
    return 'call:' + name;
  }
  if (ts.isVariableDeclaration(p) && p.initializer === child) return 'const:' + nameOf(p.name);
  if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.right === child) return 'assign:' + nameOf(p.left);
  return 'other';
}

function scanJs(src, file, lineBase, out, stats) {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const emit = (node, kind, text) => {
    const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    const row = { file, line: pos.line + 1 + lineBase, col: pos.character, kind, text, ctx: ctxOf(node) };
    for (const a of text.matchAll(ATTR_RE)) {
      const v = a[2] ?? a[3];
      if (TWO_WORDS.test(v)) out.push({ ...row, line: row.line + lineAt(text, a.index), kind: 'html-attr', text: v });
    }
    if (!TWO_WORDS.test(text) && !FRAME_START.test(text)) return;
    if (!TWO_WORDS.test(textOnly(text)) && !FRAME_START.test(text)) { stats?.dropped.push(row); return; }
    out.push(row);
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isStringLiteral(node)) emit(node, 'string', node.text);
    else if (ts.isNoSubstitutionTemplateLiteral(node)) emit(node, 'template', node.text);
    else if (ts.isTemplateExpression(node)) {
      emit(node, 'template', node.head.text + node.templateSpans.map((s) => '{}' + s.literal.text).join(''));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

function scanHtml(src, file, out, stats) {
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = scriptRe.exec(src))) {
    if (/\bsrc\s*=/.test(m[1])) continue;
    const start = m.index + m[0].indexOf('>') + 1;
    scanJs(m[2], file, lineAt(src, start), out, stats);
  }
  // blank script/style/comments (keep newlines) so what is left is markup + text
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  const rest = src
    .replace(/<script\b[\s\S]*?<\/script>/gi, blank)
    .replace(/<style\b[\s\S]*?<\/style>/gi, blank)
    .replace(/<!--[\s\S]*?-->/g, blank);
  const tagRe = /<[^>]*>/g;
  const tagAttrs = (tag, at) => {
    for (const a of tag.matchAll(ATTR_RE)) {
      const v = a[2] ?? a[3];
      if (TWO_WORDS.test(v)) out.push({ file, line: lineAt(rest, at + a.index) + 1, col: 0, kind: 'html-attr', text: v, ctx: 'other' });
    }
  };
  let last = 0;
  const textNode = (a, b) => {
    const raw = rest.slice(a, b);
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!TWO_WORDS.test(text)) return;
    const lead = raw.length - raw.trimStart().length;
    out.push({ file, line: lineAt(rest, a + lead) + 1, col: 0, kind: 'html-text', text, ctx: 'other' });
  };
  while ((m = tagRe.exec(rest))) { tagAttrs(m[0], m.index); textNode(last, m.index); last = m.index + m[0].length; }
  textNode(last, rest.length);
}

function walk(p, acc) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const e of readdirSync(p).sort()) walk(join(p, e), acc);
  } else if (/\.(js|html)$/.test(p) || p.endsWith('/fwdloop') || p === 'fwdloop') acc.push(p);
  return acc;
}

// stats (optional): {dropped: []} collects the pure-markup JS rows that are not listed
export function wordlist(roots, stats) {
  const files = [];
  for (const r of roots) {
    if (statSync(r).isFile()) files.push(r); else walk(r, files);
  }
  const out = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    const rel = relative(process.cwd(), f) || f;
    if (f.endsWith('.html')) scanHtml(src, rel, out, stats); else scanJs(src, rel, 0, out, stats);
  }
  out.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || a.col - b.col));
  return out.map(({ file, line, kind, text, ctx }) => ({ file, line, kind, text, ctx }));
}

// Sort every row: a rule first, then the saved hand-sorted list
// ({file: {text: {cat, owner?, batch?, why?}}}). Returns what the check prints.
export function checkRows(rows, sorts) {
  const unsorted = [];
  const seen = new Set();
  const stale = [];
  for (const r of rows) {
    seen.add(r.file + '\n' + r.text);
    if (applyRules(r)) continue;
    const e = sorts[r.file]?.[r.text];
    if (!e) { unsorted.push({ ...r, note: 'not sorted' }); continue; }
    const bad = !CATS.includes(e.cat) ? `unknown cat "${e.cat}"`
      : e.cat === 'person' && !OWNER_FILES.includes(e.owner) && !MIXED_OWNER_FILES.includes(e.owner) && !BATCHES.includes(e.batch)
        ? 'person needs an owner file or batch 3-6' : '';
    if (bad) unsorted.push({ ...r, note: bad });
  }
  for (const [file, texts] of Object.entries(sorts)) {
    for (const text of Object.keys(texts)) if (!seen.has(file + '\n' + text)) stale.push({ file, text });
  }
  return { unsorted, stale };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const si = args.indexOf('--sorts');
  const sortsPath = si >= 0 ? args[si + 1] : join(dirname(fileURLToPath(import.meta.url)), 'wordlist-sorts.json');
  const rest = args.filter((a, i) => a !== '--check' && a !== '--sorts' && !(si >= 0 && i === si + 1));
  const roots = rest.length ? rest : ['src/', 'bin/fwdloop'];
  const rows = wordlist(roots);
  if (!check) {
    process.stdout.write(rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  } else {
    const { unsorted, stale } = checkRows(rows, JSON.parse(readFileSync(sortsPath, 'utf8')));
    for (const r of unsorted) process.stdout.write(`unsorted (${r.note}) ${r.file}:${r.line} ${JSON.stringify(r.text)}\n`);
    for (const e of stale) process.stdout.write(`stale ${e.file} ${JSON.stringify(e.text)}\n`);
    process.stdout.write(`${rows.length} rows, ${unsorted.length} unsorted, ${stale.length} stale\n`);
    process.exit(unsorted.length || stale.length ? 1 : 0);
  }
}

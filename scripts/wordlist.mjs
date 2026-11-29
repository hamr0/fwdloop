// M21 am6 item 1: the mechanical word list. Lists every string / template
// literal with two or more words in src/**/*.js, bin/fwdloop and the inline
// <script> blocks + visible text of src/panel/index.html, one JSON line each:
// {file, line, kind, text, ctx}. The TypeScript parser skips comments.
// Usage: node scripts/wordlist.mjs [file-or-folder ...]   (default: the repo's)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const TWO_WORDS = /\p{L}+(?:\s+\p{L}+)+/u;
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

function scanJs(src, file, lineBase, out) {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const emit = (node, kind, text) => {
    if (!TWO_WORDS.test(text)) return;
    const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    out.push({ file, line: pos.line + 1 + lineBase, col: pos.character, kind, text, ctx: ctxOf(node) });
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

const lineAt = (s, i) => s.slice(0, i).split('\n').length - 1;

function scanHtml(src, file, out) {
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = scriptRe.exec(src))) {
    if (/\bsrc\s*=/.test(m[1])) continue;
    const start = m.index + m[0].indexOf('>') + 1;
    scanJs(m[2], file, lineAt(src, start), out);
  }
  // blank script/style/comments (keep newlines) so what is left is markup + text
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  const rest = src
    .replace(/<script\b[\s\S]*?<\/script>/gi, blank)
    .replace(/<style\b[\s\S]*?<\/style>/gi, blank)
    .replace(/<!--[\s\S]*?-->/g, blank);
  const tagRe = /<[^>]*>/g;
  let last = 0;
  const textNode = (a, b) => {
    const raw = rest.slice(a, b);
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!TWO_WORDS.test(text)) return;
    const lead = raw.length - raw.trimStart().length;
    out.push({ file, line: lineAt(rest, a + lead) + 1, col: 0, kind: 'html-text', text, ctx: 'other' });
  };
  while ((m = tagRe.exec(rest))) { textNode(last, m.index); last = m.index + m[0].length; }
  textNode(last, rest.length);
}

function walk(p, acc) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const e of readdirSync(p).sort()) walk(join(p, e), acc);
  } else if (/\.(js|html)$/.test(p) || p.endsWith('/fwdloop') || p === 'fwdloop') acc.push(p);
  return acc;
}

export function wordlist(roots) {
  const files = [];
  for (const r of roots) {
    if (statSync(r).isFile()) files.push(r); else walk(r, files);
  }
  const out = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    const rel = relative(process.cwd(), f) || f;
    if (f.endsWith('.html')) scanHtml(src, rel, out); else scanJs(src, rel, 0, out);
  }
  out.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || a.col - b.col));
  return out.map(({ file, line, kind, text, ctx }) => ({ file, line, kind, text, ctx }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const roots = args.length ? args : ['src/', 'bin/fwdloop'];
  const rows = wordlist(roots);
  process.stdout.write(rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
}

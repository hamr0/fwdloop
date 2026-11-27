// M20 am9: diff before.json / after.json -> snapshot-diff.txt; every difference must be a cap-halt row.
import fs from 'node:fs';
const d = '.claude/scratch/m20-am9/';
const b = JSON.parse(fs.readFileSync(d + 'before.json')), a = JSON.parse(fs.readFileSync(d + 'after.json'));
const out = [], cnt = { auditRows: 0, draftRows: 0, stepMarks: 0, groupMarks: 0, runRows: 0, groupStates: 0 }; let other = 0;
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
for (const k of Object.keys(b)) {
  for (const [f, c] of [['audit', 'auditRows'], ['draft', 'draftRows']]) {
    const x = b[k][f] ?? [], y = a[k][f] ?? [];
    if (x.length !== y.length) other++;
    x.forEach((r, i) => { if (!same(r, y[i])) { cnt[c]++; if (r.v !== 'cap-halt') other++; out.push(`${k} ${f} ${JSON.stringify(r)} -> ${JSON.stringify(y[i])}`); } });
  }
  for (const [f, c] of [['marks', 'stepMarks'], ['groupMarks', 'groupMarks']]) {
    const x = b[k][f] ?? [], y = a[k][f] ?? [];
    x.forEach((r, i) => r[1].forEach((m, j) => { if (m !== y[i][1][j]) { cnt[c]++; if (y[i][1][j] !== '■') other++; out.push(`${k} ${f} ${r[0]} try ${j + 1}: ${m} -> ${y[i][1][j]}`); } }));
  }
  (b[k].groupStates ?? []).forEach((r, i) => { const n = a[k].groupStates[i][1]; if (r[1] !== n) { cnt.groupStates++; if (n !== 'capped') other++; out.push(`${k} groupState ${r[0]}: ${r[1]} -> ${n}`); } });
  if (!same(b[k].run, a[k].run)) { cnt.runRows++; if (b[k].run.glyph !== '[■]') other++; out.push(`${k} run ${JSON.stringify(b[k].run)} -> ${JSON.stringify(a[k].run)}`); }
}
const txt = `Snapshot diff before -> after, ${Object.keys(b).length} real runs\nDiffering items: ${JSON.stringify(cnt)}\nDifferences that are not a cap-halt row/mark: ${other}\n\n${out.join('\n')}\n`;
fs.writeFileSync(d + 'snapshot-diff.txt', txt);
console.log(txt.split('\n').slice(0, 4).join('\n'));

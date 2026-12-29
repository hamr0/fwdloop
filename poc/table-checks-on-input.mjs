// `tableChecksFailingOnInput`, the draft-time run of every `table` check ($0), for the old POC harnesses that import it: commit 1c8a7063 removed it from src/.
import { tableCheckFailsOnInput } from '../src/sheetrun.js';
import { sheetCheckName } from '../src/sheetblock.js';
import { tableCheckFailsOnInputText } from '../src/refusalwords.js';

/**
 * @param {any} declaration the draft @param {Record<string, {header: string[], rows: any[]}>} tables the draft-time table of each CSV input, by role
 * @returns {Promise<string[]>} one red per failing check, in plan order
 */
export async function tableChecksFailingOnInput(declaration, tables) {
  const reds = [];
  for (const s of Array.isArray(declaration?.steps) ? declaration.steps : []) {
    const list = s?.close?.class === 'green' && Array.isArray(s.close.sheet) ? s.close.sheet : [];
    for (const c of list) {
      const what = tableCheckFailsOnInput(c, tables)?.what ?? null;
      // M25 am1f: an empty row reads its own sentence (the same one the run shows), not the "table check already fails" wrapper
      if (what !== null) reds.push(c.op === 'noEmptyRows' ? what : tableCheckFailsOnInputText(s.fromLine, sheetCheckName(c), c.table, what));
    }
  }
  return reds;
}

// Shared by the M28 door and page tests: the M4e world (a real panel on port 0, $0 test providers) whose `resume` input is a sheet with a Total row, read by the plan's first step.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { HERE, world } from './m4e-world.mjs';
import { inputsText } from './m4e-box-fixture.mjs';

export const SHEET = 'Id,Item,Amount\n1,pens,10\n2,paper,22\nTotal,,32\n';
export const CUT = 'Id,Item,Amount\n1,pens,10\n2,paper,22\n';
export const ROW_TEXT = 'Total, , 32';

export async function sheetWorld(o = {}) {
  const sent = { path: '' };
  const w = await world({ limit: 5, ...o, extraEnv: { FWDLOOP_TEST_DRAFT_PROVIDER: path.join(HERE, 'fixtures', 'm28-draft-provider.mjs'), ...o.extraEnv } });
  sent.path = path.join(w.work, 'sent');
  w.env.FWDLOOP_TEST_DRAFT_SENT = sent.path;
  w.sheet = path.join(w.inDir, 'resume.csv');
  writeFileSync(w.sheet, SHEET);
  w.sheetInputs = () => inputsText([['resume', w.sheet], ['jd', path.join(w.inDir, 'jd.md')]]);
  w.sheetCard = (over = {}) => w.card({ inputs: w.sheetInputs(), ...over });
  w.sent = () => { try { return readFileSync(sent.path, 'utf8'); } catch { return ''; } };
  return w;
}

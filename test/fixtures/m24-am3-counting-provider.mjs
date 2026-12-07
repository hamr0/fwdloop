// M24 am3 test provider: the repo's cli fake draft provider, wrapped so every sheet look call (the sheet-map round) appends a line to $M24_AM3_CALLS.
// The look's answer is the fake's own switch, FWDLOOP_TEST_DRAFT_SHEET. Every other round is the fake's own answer. Test-only, $0.
import { appendFileSync } from 'node:fs';
import make from './cli-fake-draft-provider.mjs';
import { SHEET_MARK } from '../../src/sheetlook.js';

export default function counting() {
  const r = make();
  const gen = r.provider.generate.bind(r.provider);
  r.provider.generate = async (messages, ...rest) => {
    const user = String(messages.find((m) => m.role === 'user')?.content ?? '');
    if (user.includes(SHEET_MARK) && process.env.M24_AM3_CALLS) appendFileSync(process.env.M24_AM3_CALLS, 'sheet\n');
    return gen(messages, ...rest);
  };
  return r;
}

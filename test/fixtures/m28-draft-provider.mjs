// Test-only: the CLI draft fixture (cli-fake-draft-provider.mjs) whose plan reads the sheet input `resume` in its first step, and, with FWDLOOP_TEST_DRAFT_SENT=<file>, records every provider call's messages there.
import { appendFileSync } from 'node:fs';
import make from './cli-fake-draft-provider.mjs';

export default function wrapped() {
  const made = make();
  const gen = made.provider.generate.bind(made.provider);
  made.provider.generate = async (messages, ...rest) => {
    if (process.env.FWDLOOP_TEST_DRAFT_SENT) appendFileSync(process.env.FWDLOOP_TEST_DRAFT_SENT, `${JSON.stringify(messages)}\n`);
    const reply = await gen(messages, ...rest);
    const first = reply.toolCalls?.[0]?.arguments?.steps?.[0];
    if (first) first.reads = (process.env.FWDLOOP_TEST_DRAFT_READS ?? 'resume').split(',');
    return reply;
  };
  return made;
}

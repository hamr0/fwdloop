// M21 am4 test provider: the standard CLI test draft provider, but every reply carries no usage, so every round is unpriced (the draft's cost is unknown, never $0).
import make from './cli-fake-draft-provider.mjs';

export default function makeUnpriced() {
  const made = make();
  const gen = made.provider.generate.bind(made.provider);
  made.provider.generate = async (...a) => ({ ...(await gen(...a)), usage: undefined });
  return made;
}

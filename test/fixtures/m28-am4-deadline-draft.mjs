// M28 am4 test only (FWDLOOP_TEST_DRAFT_PROVIDER): the REAL provider of the ticked Settings line, with a short total deadline, so a server that never answers times out in a test.
import { makeProvider } from '../../src/provider.js';

export default function make() {
  const { provider, rates, modelId } = makeProvider('DEEPSEEK_API_KEY', { model: 'fake-ticked', deadlineMs: 400, env: process.env, configHome: process.env.FWDLOOP_CONFIG_HOME });
  return { provider, rates, modelId };
}

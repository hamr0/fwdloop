// M28 am4 test only (FWDLOOP_TEST_MODEL_STEP): the REAL model step over the ticked Settings line's provider, with a short total deadline, so a server that never answers times out in a test.
import { makeProvider } from '../../src/provider.js';
import { makeLiveModelStep } from '../../src/model-step.js';

export default function make({ spendPath }) {
  const { provider, rates, modelId } = makeProvider('DEEPSEEK_API_KEY', { model: 'fake-ticked', deadlineMs: 400, env: process.env, configHome: process.env.FWDLOOP_CONFIG_HOME });
  return makeLiveModelStep({ provider, rates, modelId, spendPath, env: process.env });
}

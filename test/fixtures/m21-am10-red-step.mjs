// Test-only fake `modelStep` (FWDLOOP_TEST_MODEL_STEP) for M21 am10: every model step fails, so the run ends red.
export default function makeRedModelStep() {
  return async function redModelStep() {
    return { ok: false, red: 'm21-am10-red-step: this step always fails', costUsd: 0 };
  };
}

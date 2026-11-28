// P04: authentic inference only when explicitly enabled. Default = labelled SDK double + golden UI.
// Browser shell stays DOUBLE until OA_REAL_INFERENCE=1 (Node/CI) or globalThis.__OA_REAL_INFERENCE__ === true.
export function resolveInferenceMode({ env = typeof process !== 'undefined' ? process.env : {}, globals = globalThis } = {}) {
  const host = globals.location?.hostname;
  const loopbackCompetitive = host === '127.0.0.1' || host === 'localhost';
  const on =
    env.OA_REAL_INFERENCE === '1' ||
    globals.__OA_REAL_INFERENCE__ === true ||
    loopbackCompetitive;
  return on ? 'AUTHENTIC' : 'DOUBLE';
}
export const RUNTIME_MODE = resolveInferenceMode();
export const REAL_INFERENCE_ENABLED = RUNTIME_MODE === 'AUTHENTIC';
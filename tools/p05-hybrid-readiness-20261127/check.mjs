// Offline readiness report. Usage:
//   node check.mjs --manifest-file <public source-manifest.json> [--final-manifest <sha256>] [--assertions <non-secret.json>] [--consent]
// Reads only the named public manifest and a local non-secret assertions form.
// No fetch, no SDK, no Firebase, no token, no console, no generation.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { evaluateReadiness, buildConsentPacket, assertNoSecrets } from './readiness.mjs';

globalThis.fetch = () => { throw new Error('OUTBOUND_BLOCKED'); };

const argv = process.argv.slice(2);
const flag = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
if (argv.includes('--help') || argv.length === 0) {
  console.log('P05 hybrid readiness (offline). Flags: --manifest-file <source-manifest.json> --final-manifest <sha256> --assertions <non-secret.json> --consent --help');
  console.log('All operator assertions are non-secret confirmations only; never pass apiKey/debugToken/siteKey/password.');
  console.log('Default output is DENIED. This tool never enables an execution gate.');
  process.exit(0);
}

let observed = null;
const manifestFile = flag('--manifest-file');
if (manifestFile) {
  if (path.basename(manifestFile) !== 'source-manifest.json') throw new Error('ONLY_PUBLIC_SOURCE_MANIFEST_ALLOWED');
  observed = createHash('sha256').update(fs.readFileSync(manifestFile)).digest('hex');
}
const finalHash = flag('--final-manifest') ?? observed;
let assertions = {};
const assertionsFile = flag('--assertions');
if (assertionsFile) {
  assertions = JSON.parse(fs.readFileSync(assertionsFile, 'utf8'));
  assertNoSecrets(assertions);
}
const input = { finalManifestSha256: finalHash, observedManifestSha256: observed, operatorAssertions: assertions };
const report = evaluateReadiness(input);
const out = { report };
if (argv.includes('--consent')) {
  try { out.consentPacket = buildConsentPacket(input); }
  catch (e) { out.consentPacketError = e.message; }
}
console.log(JSON.stringify(out, null, 2));

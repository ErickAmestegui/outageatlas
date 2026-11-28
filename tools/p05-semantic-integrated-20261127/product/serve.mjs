import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const files = new Map([
  ['/','index.html'],
  ...['index.html','styles.css','app.mjs','core.mjs','store.mjs','ai.mjs','transport-policy.mjs','sw.js','context-budget.mjs','review-delta.mjs','decision-impact.mjs','presentation.mjs','execution-gate.mjs','runtime-golden.mjs'].map(file => ['/'+file,file]),
  ['/fixtures/ci01-a-golden-terminal.json','fixtures/ci01-a-golden-terminal.json'],
]);
const types = { html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', mjs:'text/javascript; charset=utf-8', js:'text/javascript; charset=utf-8', json:'application/json; charset=utf-8' };
export function createProductServer() {
  return createServer(async (req,res) => {
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' https://www.gstatic.com/firebasejs/13.3.0/ https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/; worker-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://www.gstatic.com/firebasejs/13.3.0/ https://firebasevertexai.googleapis.com https://content-firebaseappcheck.googleapis.com https://www.google.com/recaptcha/; frame-src https://www.google.com/recaptcha/; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'");
    res.setHeader('X-Content-Type-Options','nosniff'); res.setHeader('Referrer-Policy','no-referrer'); res.setHeader('Cache-Control','no-store'); res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    const port = req.socket.localPort;
    if (req.headers.host !== `127.0.0.1:${port}` || (req.headers.origin && req.headers.origin !== `http://127.0.0.1:${port}`)) { res.writeHead(403); res.end('Use the exact loopback address shown by the server.'); return; }
    if (!['GET','HEAD'].includes(req.method)) { res.setHeader('Allow','GET, HEAD'); res.writeHead(405); res.end('Read-only server.'); return; }
    const file = files.get(req.url);
    if (!file) { res.writeHead(404); res.end('Resource not available.'); return; }
    try { const body = await readFile(new URL(file,import.meta.url)); res.setHeader('Content-Type',types[file.split('.').at(-1)]); res.writeHead(200); res.end(req.method === 'HEAD' ? undefined : body); }
    catch { res.writeHead(500); res.end('A product resource is missing. Check the local installation.'); }
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.EVIDENCE_PORT ?? 8126);
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || port === 8080) { console.error('Choose a port from 1024 to 65535 other than the probe port 8080.'); process.exitCode = 1; }
  else { const server = createProductServer(); server.on('error',e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Leave that process alone and choose EVIDENCE_PORT.` : 'The local server could not start.'); process.exitCode = 1; }); server.listen(port,'127.0.0.1',() => console.log(`OutageAtlas Evidence Mode: http://127.0.0.1:${port} (Ctrl+C to stop)`)); }
}

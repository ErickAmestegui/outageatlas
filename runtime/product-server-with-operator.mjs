import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorkingProductServer } from '../tools/p05-semantic-integrated-20261127/product-server.mjs';
import { createIntegratedServer } from '../tools/p05-semantic-integrated-20261127/server.mjs';
import { createOperatorHandler } from './operator-api.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const POINTER = path.join(ROOT, 'local07-active-slot.json');
const DEFAULT_ISOLATED = path.join(ROOT, 'state/jury-default');

function resolveIsolatedDirectory() {
  if (process.env.LOCAL07_STATE_DIR) return path.resolve(process.env.LOCAL07_STATE_DIR);
  if (fs.existsSync(POINTER)) {
    const rel = JSON.parse(fs.readFileSync(POINTER, 'utf8')).directory;
    if (typeof rel === 'string' && rel.length) return path.resolve(ROOT, rel);
  }
  return DEFAULT_ISOLATED;
}

const integratedApi = url =>
  /^\/integrated\/(state|case(?:\?|$)|(?:precheck|manual|begin|finish|failure|adjudicate|links|applyLinks|correct)(?:\?|$))/.test(
    url
  );

function forwardIntegrated(req, res, integrated) {
  const pathOnly = req.url?.split('?')[0] ?? '';
  const qs = req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  if (pathOnly === '/integrated' || pathOnly === '/integrated/') req.url = '/' + qs;
  else if (pathOnly.startsWith('/integrated/') && !integratedApi(req.url)) {
    req.url = (pathOnly.slice('/integrated'.length) || '/') + qs;
  }
  integrated.emit('request', req, res);
}

export function createWorkingProductServerWithOperator(options = {}) {
  const directory = options.directory ?? resolveIsolatedDirectory();
  const integrated = createIntegratedServer({ ...options, directory });
  const product = createWorkingProductServer({ ...options, directory });
  const operator = createOperatorHandler();
  return createServer((req, res) => {
    const url = req.url?.split('?')[0] ?? '';
    if (url.startsWith('/operator')) {
      operator(req, res);
      return;
    }
    if (url === '/integrated' || url.startsWith('/integrated')) {
      forwardIntegrated(req, res, integrated);
      return;
    }
    product.emit('request', req, res);
  });
}
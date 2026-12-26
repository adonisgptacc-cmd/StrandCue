#!/usr/bin/env node
/**
 * J-01 recovery device proxy (disposable local backend, test tooling).
 *
 * A persistent loopback proxy for the Android emulator journey. The disposable
 * device build is configured with EXPO_PUBLIC_SUPABASE_URL pointing at this
 * proxy (http://10.0.2.2:<port> from inside the emulator); the proxy forwards
 * every request to the local disposable Kong and supports two fault controls
 * driven by a JSON control file:
 *
 *   { "mode": "normal",  "dropNonce": null }      forward everything
 *   { "mode": "normal",  "dropNonce": "<nonce>" } requests carrying header
 *                                                 x-j01-drop-response equal to
 *                                                 the nonce are forwarded (the
 *                                                 server mutation COMMITS) and
 *                                                 then their response is lost
 *   { "mode": "normal",  "dropRpc": "<name>" }    requests to a named RPC
 *                                                 (path contains /rpc/<name>)
 *                                                 are dropped after commit —
 *                                                 the device-level fault
 *                                                 injection (the installed app
 *                                                 never sends the nonce header)
 *   { "mode": "offline", "dropNonce": null }      every connection is destroyed
 *                                                 (simulated network loss)
 *   { "mode": "normal",  "delayPath": "<part>",   responses for paths containing
 *     "delayMs": 20000 }                          <part> are held that long, so a
 *                                                 request can stay pending while
 *                                                 the owner signs out
 *
 * The nonce header is stripped before forwarding; the server never sees it.
 * Loopback origins only — no hosted target is ever accepted. No credentials are
 * logged; the request log records method/path/outcome/upstream status, plus the
 * p_operation_id of an RPC body (nothing else from any body or header).
 *
 * Env:
 *   STRANDCUE_J01_KONG_URL     local Kong origin (default http://127.0.0.1:58321)
 *   STRANDCUE_J01_PROXY_PORT   listen port (default 58331)
 *   STRANDCUE_J01_CONTROL_DIR  control-file directory (default ./proxy-control)
 *
 * Usage: node scripts/j01-recovery-device-proxy.mjs
 */

import { Buffer } from 'node:buffer';
import { createServer, request as httpRequire } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

function loopbackOrigin(value, what) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)
    || url.username || url.password || url.pathname !== '/') {
    throw new Error(`${what}: expected a loopback origin without credentials`);
  }
  return url;
}

const kong = loopbackOrigin(process.env.STRANDCUE_J01_KONG_URL ?? 'http://127.0.0.1:58321', 'KONG_URL');
const port = Number(process.env.STRANDCUE_J01_PROXY_PORT ?? '58331');
const controlDir = resolve(process.env.STRANDCUE_J01_CONTROL_DIR ?? join(process.cwd(), 'proxy-control'));
mkdirSync(controlDir, { recursive: true });
const controlPath = join(controlDir, 'proxy-control.json');
const logPath = join(controlDir, 'device-proxy.log');

function writeControl(control) { writeFileSync(controlPath, JSON.stringify(control)); }
function readControl() {
  try { return JSON.parse(readFileSync(controlPath, 'utf8')); } catch { return { mode: 'normal', dropNonce: null }; }
}
writeControl({ mode: 'normal', dropNonce: null });

function logLine(entry) {
  appendFileSync(logPath, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
}

const proxy = createServer((req, res) => {
  const control = readControl();
  if (control.mode === 'offline') {
    logLine({ method: req.method, path: req.url.split('?')[0], outcome: 'offline-destroy' });
    res.destroy();
    return;
  }
  const dropNonce = req.headers['x-j01-drop-response'];
  const dropRpc = control.dropRpc;
  const matchesRpc = typeof dropRpc === 'string' && dropRpc.length > 0
    && req.method === 'POST' && String(req.url).includes(`/rpc/${dropRpc}`);
  const shouldDrop = (Boolean(dropNonce) && control.dropNonce === dropNonce) || matchesRpc;
  const headers = { ...req.headers };
  delete headers['x-j01-drop-response'];
  headers.host = kong.host;
  let body = '';
  if (String(req.url).includes('/rpc/')) req.on('data', chunk => { body += chunk; });
  const operation = () => {
    const id = /"p_operation_id"\s*:\s*"([0-9a-f-]{36})"/.exec(body)?.[1];
    return id ? { operationId: id } : {};
  };
  const upstream = httpRequire({
    hostname: kong.hostname,
    port: kong.port,
    method: req.method,
    path: req.url,
    headers,
  }, upRes => {
    const chunks = [];
    upRes.on('data', c => chunks.push(c));
    upRes.on('end', () => {
      if (shouldDrop) {
        logLine({ method: req.method, path: req.url.split('?')[0], outcome: 'dropped-after-commit', upstreamStatus: upRes.statusCode, ...operation() });
        res.destroy();
        return;
      }
      const deliver = outcome => {
        logLine({ method: req.method, path: req.url.split('?')[0], outcome, upstreamStatus: upRes.statusCode, ...operation() });
        if (res.destroyed) return;
        res.writeHead(upRes.statusCode, upRes.headers);
        res.end(Buffer.concat(chunks));
      };
      const delayed = typeof control.delayPath === 'string' && control.delayPath.length > 0
        && String(req.url).includes(control.delayPath) && Number(control.delayMs) > 0;
      if (!delayed) {
        deliver('forwarded');
        return;
      }
      logLine({ method: req.method, path: req.url.split('?')[0], outcome: 'held', upstreamStatus: upRes.statusCode, ...operation() });
      setTimeout(() => deliver(res.destroyed ? 'delivered-after-client-left' : 'delivered-late'), Math.min(Number(control.delayMs), 120_000));
    });
  });
  upstream.on('error', err => {
    logLine({ method: req.method, path: req.url.split('?')[0], outcome: 'upstream-error', error: String(err.message) });
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
  req.pipe(upstream);
});

proxy.listen(port, '127.0.0.1', () => {
  console.log(`device proxy listening on http://127.0.0.1:${port} -> ${kong.origin}`);
  console.log(`control file: ${controlPath}`);
});

process.on('SIGINT', () => { proxy.close(() => process.exit(0)); });
process.on('SIGTERM', () => { proxy.close(() => process.exit(0)); });
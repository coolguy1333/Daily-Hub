'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { RateLimiter } = require('../lib/ratelimit');
const h = require('./helpers');

test('RateLimiter: fixed window per key', () => {
  const rl = new RateLimiter(3, 60e3);
  for (let i = 0; i < 3; i++) { assert.equal(rl.blocked('a'), false); rl.hit('a'); }
  assert.equal(rl.blocked('a'), true);
  assert.equal(rl.blocked('b'), false);
  rl.clear('a');
  assert.equal(rl.blocked('a'), false);
});

test('/mcp allows 60 calls per minute per client', async () => {
  const ctx = await h.startApp();
  try {
    const a = await h.connect(ctx);
    const b = await h.connect(ctx);
    for (let i = 0; i < 60; i++) assert.equal((await h.rpc(ctx, a.access_token, 'tools/list')).status, 200, `call ${i + 1}`);
    const r = await h.rpc(ctx, a.access_token, 'tools/list');
    assert.equal(r.status, 429);
    assert.equal(r.headers.get('retry-after'), '60');
    assert.equal((await h.rpc(ctx, b.access_token, 'tools/list')).status, 200, 'another client has its own budget');
  } finally { await ctx.close(); }
});

test('client IP comes from CF-Connecting-IP', async () => {
  const ctx = await h.startApp();
  try {
    const reg = ip => fetch(`${ctx.base}/oauth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify({ redirect_uris: [h.CLAUDE_REDIRECT] }) });
    for (let i = 0; i < 10; i++) assert.equal((await reg('203.0.113.5')).status, 201);
    assert.equal((await reg('203.0.113.5')).status, 429);
    assert.equal((await reg('203.0.113.6')).status, 201);
  } finally { await ctx.close(); }
});

test('CF-Connecting-IP is ignored unless the peer is a trusted proxy', async () => {
  const ctx = await h.startApp({ trustedProxies: 'none' });
  try {
    const reg = ip => fetch(`${ctx.base}/oauth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify({ redirect_uris: [h.CLAUDE_REDIRECT] }) });
    for (let i = 0; i < 10; i++) assert.equal((await reg(`203.0.113.${i}`)).status, 201);
    assert.equal((await reg('203.0.113.99')).status, 429, 'rotating the header does not dodge the limit');
  } finally { await ctx.close(); }
});

test('trusted proxy list: keywords, addresses and ranges', () => {
  const { trustedProxies, peerTrusted } = require('../lib/app');
  const def = trustedProxies();
  for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '172.17.0.1', '10.1.2.3', '192.168.10.20', '::ffff:172.18.0.1']) assert.equal(peerTrusted(def, a), true, a);
  for (const a of ['203.0.113.5', '8.8.8.8', '2001:db8::1', '::ffff:203.0.113.5', '', 'junk']) assert.equal(peerTrusted(def, a), false, a);
  const custom = trustedProxies('loopback, 198.51.100.7, 2001:db8::/32');
  assert.equal(peerTrusted(custom, '198.51.100.7'), true);
  assert.equal(peerTrusted(custom, '2001:db8::5'), true);
  assert.equal(peerTrusted(custom, '10.0.0.1'), false);
  assert.equal(peerTrusted(trustedProxies('none'), '127.0.0.1'), false);
  assert.throws(() => trustedProxies('localhost'), /TRUSTED_PROXIES/);
});

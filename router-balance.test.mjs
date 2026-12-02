import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkBalances, parseProfiles } from './router-balance.mjs';

const tokenEnv = 'ROUTER_BALANCE_TEST_TOKEN';
const env = { [tokenEnv]: 'synthetic-test-value' };
const base = { name: 'Demo', url: 'https://service.example.invalid/balance', tokenEnv, balancePath: 'data.balance' };
const parse = (...items) => parseProfiles({ profiles: items });

test('checks two configured APIs with one GET each and keeps decimal values', async () => {
  const other = { ...base, name: 'Other', url: 'https://other.example.invalid/balance', tokenEnv: 'ROUTER_BALANCE_OTHER_TOKEN' };
  const calls = [];
  const results = await checkBalances(parse(base, other), {
    env: { ...env, [other.tokenEnv]: 'different-test-value' },
    request: async (url, options) => {
      calls.push([url, options]);
      return Response.json({ data: { balance: calls.length === 1 ? '12.500' : 0 } });
    },
  });
  assert.deepEqual(results, [{ name: 'Demo', status: 'ok', balance: '12.500' }, { name: 'Other', status: 'ok', balance: 0 }]);
  assert.deepEqual(calls.map(([url]) => url), [base.url, other.url]);
  for (const [, options] of calls) {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(options.signal.aborted, false);
  }
  assert.equal(calls[0][1].headers.Authorization, 'Bearer synthetic-test-value');
  assert.equal(calls[1][1].headers.Authorization, 'Bearer different-test-value');
});

test('rejects unsupported URLs and credentials placed in the config', () => {
  for (const url of ['http://service.example.invalid', 'https://user@service.example.invalid', `${base.url}?key=value`, `${base.url}#part`]) {
    assert.throws(() => parse({ ...base, url }), /HTTPS URL without user info/);
  }
  assert.throws(() => parse({ ...base, token: 'synthetic-test-value' }), /use only name/);
  assert.throws(() => parse({ ...base, tokenEnv: 'OTHER_SECRET' }), /ROUTER_BALANCE_/);
});

test('does not reuse one token variable across different origins', () => {
  assert.throws(() => parse(base, { ...base, name: 'Other', url: 'https://other.example.invalid/balance' }), /separate token/);
});

test('makes no request when the token is missing or contains invalid characters', async () => {
  let calls = 0;
  const request = async () => { calls++; return Response.json({ data: { balance: 0 } }); };
  assert.deepEqual(await checkBalances(parse(base), { env: {}, request }), [{ name: 'Demo', status: 'missing_token' }]);
  assert.deepEqual(await checkBalances(parse(base), { env: { [tokenEnv]: 'synthetic\r\nvalue' }, request }), [{ name: 'Demo', status: 'invalid_token' }]);
  assert.equal(calls, 0);
});

test('reports authorization and rate-limit errors without retrying or echoing response bodies', async () => {
  for (const httpStatus of [401, 403, 429]) {
    let calls = 0;
    const results = await checkBalances(parse(base), {
      env,
      request: async () => { calls++; return new Response('synthetic private detail', { status: httpStatus }); },
    });
    assert.equal(calls, 1);
    assert.deepEqual(results, [{ name: 'Demo', status: 'http_error', httpStatus }]);
  }
});

test('rejects nonnumeric, non-JSON, malformed and oversized response data', async () => {
  const responses = [
    Response.json({ data: { balance: 'not numeric' } }),
    new Response('not JSON'),
    new Response('{', { headers: { 'content-type': 'application/json' } }),
    Response.json({ data: { balance: 1 }, extra: 'x'.repeat(65 * 1024) }),
  ];
  for (const response of responses) {
    assert.deepEqual(await checkBalances(parse(base), { env, request: async () => response }), [{ name: 'Demo', status: 'invalid_response' }]);
  }
});

test('does not print transport error details', async () => {
  const result = await checkBalances(parse(base), { env, request: async () => { throw new Error(env[tokenEnv]); } });
  assert.deepEqual(result, [{ name: 'Demo', status: 'request_failed' }]);
});

test('CLI refuses the empty example before sending a request', () => {
  const cli = fileURLToPath(new URL('./router-balance.mjs', import.meta.url));
  const example = fileURLToPath(new URL('./profiles.example.json', import.meta.url));
  const result = spawnSync(process.execPath, [cli, example], { encoding: 'utf8', timeout: 3000 });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /Profile 1: set balancePath/);
});

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PROFILE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
const TOKEN_ENV = /^ROUTER_BALANCE_[A-Z0-9_]+$/;
const BALANCE_PATH = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;
const DECIMAL = /^-?\d+(?:\.\d+)?$/;
const MAX_RESPONSE_BYTES = 64 * 1024;

export function parseProfiles(config) {
  const items = config?.profiles;
  if (!Array.isArray(items) || items.length < 1 || items.length > 10) {
    throw new Error('Configure between 1 and 10 profiles.');
  }
  const names = new Set();
  const tokenOrigins = new Map();
  const allowed = new Set(['name', 'url', 'tokenEnv', 'balancePath']);
  return items.map((item, index) => {
    const prefix = `Profile ${index + 1}`;
    if (!item || typeof item !== 'object' || Object.keys(item).some(key => !allowed.has(key))) {
      throw new Error(`${prefix}: use only name, url, tokenEnv and balancePath.`);
    }
    const { name, url, tokenEnv, balancePath } = item;
    if (typeof name !== 'string' || !PROFILE_NAME.test(name) || names.has(name)) {
      throw new Error(`${prefix}: name must be unique and match [A-Za-z0-9][A-Za-z0-9_-]{0,31}.`);
    }
    if (typeof tokenEnv !== 'string' || !TOKEN_ENV.test(tokenEnv)) {
      throw new Error(`${prefix}: tokenEnv must name a ROUTER_BALANCE_ environment variable.`);
    }
    if (typeof balancePath !== 'string' || !BALANCE_PATH.test(balancePath)) {
      throw new Error(`${prefix}: set balancePath to the documented numeric field.`);
    }
    let endpoint;
    try { if (typeof url === 'string') endpoint = new URL(url); }
    catch { /* The validation below reports a safe error. */ }
    if (!endpoint || endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
      throw new Error(`${prefix}: use an HTTPS URL without user info, query or fragment.`);
    }
    if (tokenOrigins.has(tokenEnv) && tokenOrigins.get(tokenEnv) !== endpoint.origin) {
      throw new Error(`${prefix}: use separate token variables for different origins.`);
    }
    names.add(name);
    tokenOrigins.set(tokenEnv, endpoint.origin);
    return { name, url: endpoint.href, tokenEnv, path: balancePath.split('.') };
  });
}

async function readJson(response) {
  const mime = (response.headers.get('content-type') ?? '').split(';', 1)[0].trim().toLowerCase();
  if (!response.body || (mime !== 'application/json' && !mime.endsWith('+json'))) {
    await response.body?.cancel().catch(() => {});
    throw new Error('Expected JSON.');
  }
  let size = 0;
  const parts = [];
  for await (const part of response.body) {
    size += part.byteLength;
    if (size > MAX_RESPONSE_BYTES) throw new Error('Response too large.');
    parts.push(part);
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts)));
}

async function checkProfile({ name, url, tokenEnv, path }, env, request) {
  const token = env[tokenEnv];
  if (!token) return { name, status: 'missing_token' };
  if (!/^[\x21-\x7e]+$/.test(token)) return { name, status: 'invalid_token' };
  let response;
  try {
    response = await request(url, {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return { name, status: 'request_failed' };
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    return { name, status: 'http_error', httpStatus: response.status };
  }
  let balance;
  try {
    balance = await readJson(response);
    for (const key of path) {
      balance = balance && typeof balance === 'object' && Object.hasOwn(balance, key) ? balance[key] : undefined;
    }
  } catch {
    return { name, status: 'invalid_response' };
  }
  const numeric = typeof balance === 'number' && Number.isFinite(balance);
  const decimal = typeof balance === 'string' && balance.length <= 64 && DECIMAL.test(balance);
  if (!numeric && !decimal) return { name, status: 'invalid_response' };
  return { name, status: 'ok', balance };
}

export async function checkBalances(profiles, { env = process.env, request = fetch } = {}) {
  const results = [];
  for (const profile of profiles) results.push(await checkProfile(profile, env, request));
  return results;
}

async function main(file) {
  let config;
  try { config = JSON.parse(await readFile(file, 'utf8')); }
  catch { console.error('Could not read a valid JSON configuration.'); return 1; }
  let profiles;
  try { profiles = parseProfiles(config); }
  catch (error) { console.error(error.message); return 1; }
  const results = await checkBalances(profiles);
  console.log(JSON.stringify({ results }, null, 2));
  return results.every(item => item.status === 'ok') ? 0 : 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 3) {
    console.error('Usage: node router-balance.mjs profiles.local.json');
    process.exitCode = 1;
  } else {
    process.exitCode = await main(process.argv[2]);
  }
}

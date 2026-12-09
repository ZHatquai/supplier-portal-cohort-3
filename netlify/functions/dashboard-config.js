// dashboard-config: hands the dashboard pages the project address and the publishable key.
// Both values are public by design. It reads no table, holds no secret key and stores nothing.
'use strict';

const { json } = require('../lib/http.js');

// Reads only the two public values (CLAUDE.md Hard Rules), under the names the Netlify
// Supabase extension writes on this site: SUPABASE_URL and SUPABASE_ANON_KEY.
// The VITE_ names are accepted too, in case the extension is reconnected with that prefix.
function supabaseUrl() {
  const u = [process.env.SUPABASE_URL, process.env.VITE_SUPABASE_URL].find((v) => typeof v === 'string' && /^https:\/\//.test(v));
  if (!u) return '';
  try { return new URL(u).origin; } catch (e) { return ''; }
}

function publishableKey() {
  const k = [process.env.SUPABASE_ANON_KEY, process.env.VITE_SUPABASE_ANON_KEY].find((v) => typeof v === 'string' && v.trim() !== '');
  if (!k) return '';
  // Never hand out a secret key, even if one was stored under a public name by mistake.
  if (/^sb_secret_/.test(k.trim()) || legacyRole(k.trim()) === 'service_role') {
    console.error('dashboard-config: the public key variable holds a secret key; refused');
    return '';
  }
  return k.trim();
}

// A legacy key (eyJ...) is a signed token whose middle part names its role; read it without trusting it.
function legacyRole(k) {
  const parts = k.split('.');
  if (parts.length !== 3 || !/^eyJ/.test(k)) return '';
  try { return String(JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).role || ''); } catch (e) { return ''; }
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed.' });
  const url = supabaseUrl();
  const key = publishableKey();
  if (!url || !key) {
    console.error('dashboard-config: Supabase environment variables are missing');
    return json(500, { error: 'The dashboard is not set up yet.' });
  }
  return json(200, { url, key });
};

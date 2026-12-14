// The two public Supabase values (project address and publishable key), read under the names the
// Netlify Supabase extension writes on this site; the VITE_ names are fallbacks.
// Used by dashboard-config (which hands them to the dashboard pages) and by check-submission
// (which reads as the signed-in caller with them). Never a secret key.
'use strict';

function supabaseUrl() {
  const u = [process.env.SUPABASE_URL, process.env.VITE_SUPABASE_URL].find((v) => typeof v === 'string' && /^https:\/\//.test(v));
  if (!u) return '';
  try { return new URL(u).origin; } catch (e) { return ''; }
}

function publishableKey(who) {
  const k = [process.env.SUPABASE_ANON_KEY, process.env.VITE_SUPABASE_ANON_KEY].find((v) => typeof v === 'string' && v.trim() !== '');
  if (!k) return '';
  // Never use or hand out a secret key, even if one was stored under a public name by mistake.
  if (/^sb_secret_/.test(k.trim()) || legacyRole(k.trim()) === 'service_role') {
    console.error(who + ': the public key variable holds a secret key; refused');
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

module.exports = { supabaseUrl, publishableKey };

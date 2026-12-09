// dashboard-config: hands the dashboard pages the project address and the publishable key.
// Both values are public by design. It reads no table, holds no secret key and stores nothing.
'use strict';

const { json } = require('../lib/http.js');

// Reads only the two public values (CLAUDE.md Hard Rules): VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
function supabaseUrl() {
  const u = process.env.VITE_SUPABASE_URL;
  if (typeof u !== 'string' || !/^https:\/\//.test(u)) return '';
  try { return new URL(u).origin; } catch (e) { return ''; }
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed.' });
  const url = supabaseUrl();
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.error('dashboard-config: Supabase environment variables are missing');
    return json(500, { error: 'The dashboard is not set up yet.' });
  }
  return json(200, { url, key });
};

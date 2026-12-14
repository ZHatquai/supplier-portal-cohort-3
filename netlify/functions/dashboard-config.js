// dashboard-config: hands the dashboard pages the project address and the publishable key.
// Both values are public by design. It reads no table, holds no secret key and stores nothing.
'use strict';

const { json } = require('../lib/http.js');
const { supabaseUrl, publishableKey } = require('../lib/supabase-public.js');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed.' });
  const url = supabaseUrl();
  const key = publishableKey('dashboard-config');
  if (!url || !key) {
    console.error('dashboard-config: Supabase environment variables are missing');
    return json(500, { error: 'The dashboard is not set up yet.' });
  }
  return json(200, { url, key });
};

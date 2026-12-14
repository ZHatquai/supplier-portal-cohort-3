// check-submission (v3.1): the ESG lead's "Check with AI" on one received, undecided questionnaire submission.
// docs/access-matrix.md lines 29 to 31 and 38; CLAUDE.md Hard Rules, "The AI check (v3.1)".
// It holds no Supabase secret key: it reads as the signed-in caller (their token, the publishable key),
// so every read is filtered by the policies. The caller must be the active ESG lead before anything is read
// or sent. It sends only question ids, question text, responses and evidence notes, never contact details.
// It keeps only flags in the fixed shape, writes nothing but its run row (through log_ai_check), never
// stores or logs the prompt or the reply, and never retries.
'use strict';

const { createClient } = require('@supabase/supabase-js');
const { json, readBody } = require('../lib/http.js');
const { supabaseUrl, publishableKey } = require('../lib/supabase-public.js');
const ai = require('../lib/ai-check.js');
const provider = require('../lib/ai-provider.js');
const { questions } = require('../../site/js/questions.js');

const FAIL = 'We could not check this submission. Nothing was saved. Please try again.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bearer(event) {
  const h = (event.headers && (event.headers.authorization || event.headers.Authorization)) || '';
  const m = /^Bearer\s+(\S+)$/.exec(h);
  return m ? m[1] : '';
}

function realDb(token) {
  const url = supabaseUrl();
  const key = publishableKey('check-submission');
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: 'Bearer ' + token } },
  });
}

// The start of today in Frankfurt, as an ISO time, for the per-person daily cap.
function offsetMs(tz, t) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' })
    .formatToParts(new Date(t)).find((p) => p.type === 'timeZoneName').value; // GMT+01:00
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) * 60000 : 0;
}
function startOfDay(tz, now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(now)).map((p) => [p.type, p.value]));
  const midnightUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  let t = midnightUtc - offsetMs(tz, midnightUtc);
  t = midnightUtc - offsetMs(tz, t);
  return new Date(t).toISOString();
}

function makeHandler(deps) {
  return async (event) => {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed.' });

    // 1. Who is calling, before anything else.
    const token = bearer(event);
    if (!token) return json(401, { error: 'Not signed in.' });
    const db = deps.db(token);
    if (!db) {
      console.error('check-submission: Supabase environment variables are missing');
      return json(500, { error: FAIL });
    }
    const role = await db.rpc('dashboard_role');
    if (role.error || role.data !== 'esg_lead') return json(403, { error: 'Only the ESG lead can run this check.' });
    const model = deps.modelName();
    if (!model) {
      console.error('check-submission: AI_MODEL is not set');
      return json(500, { error: FAIL });
    }

    // 2. Which submission, and may it be checked.
    const { data: body, error: bodyError } = readBody(event, 2048);
    if (bodyError) return bodyError;
    const id = body && typeof body.submission_id === 'string' ? body.submission_id : '';
    if (!UUID.test(id)) return json(400, { error: 'The request could not be read.' });

    const sub = await db.from('submissions').select('id, status, route').eq('id', id).maybeSingle();
    if (sub.error) return json(500, { error: FAIL });
    if (!sub.data || sub.data.status !== 'received' || !['form', 'upload'].includes(sub.data.route)) {
      return json(409, { error: 'This submission cannot be checked.' });
    }
    const dec = await db.from('review_decisions').select('id').eq('submission_id', id).limit(1);
    if (dec.error) return json(500, { error: FAIL });
    if (dec.data.length) return json(409, { error: 'This submission cannot be checked.' });

    // The per-person daily cap, counted from the caller's own rows in the usage log (failed runs count).
    const me = await db.from('profiles').select('id').maybeSingle(); // RLS returns only the caller's own profile
    if (me.error || !me.data) return json(500, { error: FAIL });
    const used = await db.from('ai_check_runs').select('id', { count: 'exact', head: true })
      .eq('created_by', me.data.id).gte('created_at', startOfDay(ai.LIMITS.dayTimeZone, deps.now()));
    if (used.error || typeof used.count !== 'number') return json(500, { error: FAIL });
    if (used.count >= ai.LIMITS.perPersonPerDay) return json(429, { error: ai.DAILY_CAP });

    // Section S1 (company, country, contact, EcoVadis) is never read for the AI, and dropped again in ai-check.js.
    const ans = await db.from('submission_answers').select('question_id, response, evidence_note').eq('submission_id', id).not('question_id', 'like', 'S1-%');
    if (ans.error) return json(500, { error: FAIL });
    const answers = ans.data.filter((a) => ai.sendable(a.question_id));
    const ids = answers.map((a) => a.question_id);

    // The input cap: the whole message to the AI, refused above it with nothing sent and no row.
    const user = ai.buildUserMessage(answers, questions);
    if (ai.SYSTEM.length + user.length > ai.LIMITS.inputChars) return json(413, { error: ai.TOO_LONG });

    // 3. Ask the AI; keep only flags in the fixed shape.
    let reply = null;
    let usage = {};
    try {
      const r = await deps.model(model, ai.SYSTEM, user);
      usage = r;
      reply = ai.readReply(r.text, ids);
    } catch (e) {
      console.error('check-submission: the AI call failed', e && (e.status || e.name)); // no prompt, no reply
    }

    const outcome = !reply ? 'failed' : reply.flags.length ? 'flags' : 'nothing_to_flag';
    const tokens = (n) => (Number.isInteger(n) && n >= 0 ? n : null);
    const log = await db.rpc('log_ai_check', {
      p_submission_id: id,
      p_model: model,
      p_outcome: outcome,
      p_flag_count: reply ? reply.flags.length : 0,
      p_input_tokens: tokens(usage.input_tokens),
      p_output_tokens: tokens(usage.output_tokens),
    });
    if (log.error || !log.data) {
      console.error('check-submission: log_ai_check failed', log.error && log.error.code);
      return json(500, { error: FAIL });
    }
    if (!reply) return json(502, { error: FAIL });

    return json(200, { run_id: log.data, outcome, flags: reply.flags });
  };
}

exports.makeHandler = makeHandler;
exports.startOfDay = startOfDay;
exports.handler = makeHandler({ db: realDb, model: provider.callModel, modelName: provider.modelName, now: () => Date.now() });

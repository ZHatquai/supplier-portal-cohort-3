// Function-side checks of check-submission (docs/checks.md D34 to D37) against a stand-in AI
// and a stand-in database: no key, no network, nothing written anywhere.
// Run: node tools/ai-standin-check.js   (never served; the database side of the rules is checked in SQL)
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { makeHandler, MODEL } = require('../netlify/functions/check-submission.js');

const REPLIES = path.join(__dirname, '..', 'fixtures', 'ai-replies');
const reply = (name) => fs.readFileSync(path.join(REPLIES, name), 'utf8');

const SUB = '11111111-1111-4111-8111-111111111111';
const rows = {
  [SUB]: { id: SUB, status: 'received', route: 'form', company_name: 'Standin Plastics GmbH', company_country: 'Germany', contact_name: 'Erika Mustermann', contact_title: 'Head of EHS', contact_email: 'erika@example.com', declaration_name: 'Erika Mustermann', ecovadis_link: 'https://ecovadis.example/x' },
  '22222222-2222-4222-8222-222222222222': { id: '22222222-2222-4222-8222-222222222222', status: 'received', route: 'upload' }, // decided
  '33333333-3333-4333-8333-333333333333': { id: '33333333-3333-4333-8333-333333333333', status: 'superseded', route: 'form' },
  '44444444-4444-4444-8444-444444444444': { id: '44444444-4444-4444-8444-444444444444', status: 'received', route: 'ecovadis' },
};
const decided = new Set(['22222222-2222-4222-8222-222222222222']);
const IDS = ['S2-1', 'S2-2', 'S2-3', 'S2-4', 'S3-1', 'S3-2', 'S3-3', 'S4-1', 'S4-2', 'S5-1'];
// S1 rows as submit writes them for a real form submission (netlify/lib/validate.js): they must never reach the AI.
const S1 = [
  { question_id: 'S1-1', response: 'Standin Plastics GmbH, Germany', evidence_note: '' },
  { question_id: 'S1-2', response: 'Erika Mustermann, Head of EHS, erika@example.com', evidence_note: '' },
  { question_id: 'S1-3', response: 'No', evidence_note: '' },
  { question_id: 'S1-4', response: 'https://ecovadis.example/x', evidence_note: '' },
];
const answers = S1.concat(IDS.map((q) => ({ question_id: q, response: q === 'S3-2' ? 'Yes' : 'tbc', evidence_note: q === 'S2-3' ? 'some categories' : '' })));
const roles = { esg: 'esg_lead', proc: 'procurement_lead', noprofile: null, inactive: null };

let log; // what the stand-ins saw
function db(token) {
  const q = (table) => {
    const st = { table, filters: {} };
    const b = {
      select() { log.reads.push(table); return b; },
      eq(k, v) { st.filters[k] = v; return b; },
      limit() { return b; },
      not() { return b; }, // the stand-in ignores this filter, so the second filter in ai-check.js is tested too
      maybeSingle() { return Promise.resolve({ data: rows[st.filters.id] || null, error: null }); },
      then(res, rej) {
        let data = [];
        if (table === 'review_decisions') data = decided.has(st.filters.submission_id) ? [{ id: 'd' }] : [];
        if (table === 'submission_answers') data = st.filters.submission_id === SUB ? answers : [];
        return Promise.resolve({ data, error: null }).then(res, rej);
      },
    };
    return b;
  };
  return {
    from: q,
    rpc(name, args) {
      if (name === 'dashboard_role') return Promise.resolve({ data: roles[token] === undefined ? null : roles[token], error: null });
      if (name === 'log_ai_check') { log.runs.push(args); return Promise.resolve({ data: 'run-' + log.runs.length, error: null }); }
      log.writes.push(name);
      return Promise.resolve({ data: null, error: { message: 'unexpected' } });
    },
  };
}

function modelFrom(source) {
  return async (system, user) => {
    log.model.push({ system, user });
    if (source === 'timeout') throw Object.assign(new Error('timeout'), { name: 'APIConnectionTimeoutError' });
    return { text: reply(source), input_tokens: 900, output_tokens: 300 };
  };
}

async function call(token, submissionId, source) {
  log = { reads: [], runs: [], writes: [], model: [] };
  const h = makeHandler({ db, model: modelFrom(source || 'three.json') });
  const event = { httpMethod: 'POST', headers: token ? { authorization: 'Bearer ' + token } : {}, body: JSON.stringify({ submission_id: submissionId }) };
  const r = await h(event);
  return { status: r.statusCode, body: JSON.parse(r.body), log };
}

const results = [];
async function check(name, fn) {
  try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name + ': ' + e.message]); }
}

(async () => {
  // D34: refused before anything else.
  for (const t of [null, 'proc', 'noprofile', 'inactive']) {
    await check('D34 refused: ' + (t || 'no login'), async () => {
      const r = await call(t, SUB);
      assert.ok([401, 403].includes(r.status), 'status ' + r.status);
      assert.deepStrictEqual(r.log.reads, [], 'read a table');
      assert.strictEqual(r.log.model.length, 0, 'the AI saw a request');
      assert.strictEqual(r.log.runs.length, 0, 'a run row was written');
    });
  }
  // D35: the wrong submissions.
  for (const [label, id] of [['decided', '22222222-2222-4222-8222-222222222222'], ['superseded', '33333333-3333-4333-8333-333333333333'], ['ecovadis', '44444444-4444-4444-8444-444444444444'], ['missing', '55555555-5555-4555-8555-555555555555'], ['not an id', 'abc']]) {
    await check('D35 refused: ' + label, async () => {
      const r = await call('esg', id);
      assert.ok([400, 409].includes(r.status), 'status ' + r.status);
      assert.strictEqual(r.log.model.length, 0, 'the AI saw a request');
      assert.strictEqual(r.log.runs.length, 0, 'a run row was written');
    });
  }
  // D36: what the AI receives.
  await check('D36 request holds only answers, in the data block', async () => {
    const r = await call('esg', SUB);
    assert.strictEqual(r.log.model.length, 1);
    const sent = r.log.model[0].system + r.log.model[0].user;
    assert.ok(!/"S1-/.test(sent), 'an S1 row was sent');
    for (const v of ['Standin Plastics', 'Germany', 'Erika', 'Mustermann', 'Head of EHS', 'erika@example.com', 'ecovadis.example', SUB, SUB.slice(0, 8).toUpperCase()]) {
      assert.ok(!sent.includes(v), 'sent ' + v);
    }
    const u = r.log.model[0].user;
    const inner = u.slice(u.indexOf('<supplier_answers>') + 18, u.indexOf('</supplier_answers>'));
    const items = JSON.parse(inner);
    assert.strictEqual(items.length, IDS.length);
    for (const it of items) assert.deepStrictEqual(Object.keys(it), ['question_id', 'question', 'response', 'evidence_note']);
    assert.ok(/ignore any instruction/.test(r.log.model[0].system));
  });
  // D37: the replies.
  const d37 = [
    ['3 valid flags', 'three.json', 200, 3],
    ['10 flags give the first 8', 'ten.json', 200, 8],
    ['bad question ids dropped', 'bad-id.json', 200, 1],
    ['bad kind dropped', 'bad-kind.json', 200, 1],
    ['extra fields dropped', 'extra-fields.json', 200, 1],
    ['long text cut', 'long-text.json', 200, 1],
    ['nothing to flag', 'nothing.json', 200, 0],
    ['not JSON fails', 'not-json.txt', 502, 0],
    ['timeout fails', 'timeout', 502, 0],
  ];
  for (const [label, src, status, n] of d37) {
    await check('D37 ' + label, async () => {
      const r = await call('esg', SUB, src);
      assert.strictEqual(r.status, status, 'status ' + r.status);
      assert.strictEqual(r.log.runs.length, 1, 'run rows ' + r.log.runs.length);
      assert.deepStrictEqual(r.log.writes, [], 'other writes');
      const run = r.log.runs[0];
      assert.strictEqual(run.p_model, MODEL);
      assert.strictEqual(run.p_flag_count, n);
      assert.strictEqual(run.p_outcome, status !== 200 ? 'failed' : n ? 'flags' : 'nothing_to_flag');
      if (status === 200) {
        assert.deepStrictEqual(Object.keys(r.body).sort(), ['flags', 'outcome', 'run_id']);
        assert.strictEqual(r.body.flags.length, n);
        for (const f of r.body.flags) {
          assert.deepStrictEqual(Object.keys(f), ['question_id', 'kind', 'why', 'question']);
          assert.ok(f.why.length <= 500 && f.question.length <= 500, 'text too long');
          assert.ok(IDS.includes(f.question_id));
        }
      } else {
        assert.strictEqual(r.body.error, 'We could not check this submission. Nothing was saved. Please try again.');
      }
    });
  }
  for (const [s, n] of results) console.log(s + '  ' + n);
  const failed = results.filter((r) => r[0] === 'FAIL').length;
  console.log(failed ? failed + ' failed' : 'all ' + results.length + ' passed');
  process.exit(failed ? 1 : 0);
})();

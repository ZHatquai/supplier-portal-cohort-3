/* ESG lead review screen (v3.0, v3.1). Reads as the signed-in ESG lead (RLS filters every read); records a decision only
   through the record_decision database function, and (v3.1) a flag only through record_flag_review. The AI check runs
   only on the ESG lead's click, through the check-submission function. Everything drawn from the database or the AI
   is set with textContent, never as HTML. */
(function () {
  'use strict';

  /* The matrix: question ids and thresholds live here and nowhere else. Worked out on screen, never stored. */
  var MATRIX = {
    exposure: { ids: ['S3-2', 'S4-2', 'S6-1'], labels: ['PFAS', 'Water stress', 'Protected area'], pfasId: 'S3-2', exposedAt: 1 },
    management: { yesIds: ['S2-4', 'S7-1', 'S7-2', 'S7-4'], numberId: 'S2-3', managedAt: 3 }
  };
  var SCORED_IDS = MATRIX.exposure.ids.concat(MATRIX.management.yesIds, [MATRIX.management.numberId]);
  var QUADRANTS = ['Act now', 'Review', 'Develop', 'Keep'];
  var DECISION_LABEL = { accept: 'Accept', ask_clarification: 'Ask clarification', ask_for_change: 'Ask for change' };
  var STATUS_LABEL = { open: 'Open', sent_to_supplier: 'Sent to supplier', resubmitted: 'Resubmitted' };
  var ROUTE_LABEL = { ecovadis: 'EcoVadis', form: 'Form', upload: 'Upload' };
  var Q = window.TC_QUESTIONS;
  var el = TCD.el;

  var ctx, state = {};

  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function $(id) { return document.getElementById(id); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  /* ---------- data ---------- */
  function fetchAll(build) {
    var out = [], size = 1000;
    function page(from) {
      return build().range(from, from + size - 1).then(function (r) {
        if (r.error) throw r.error;
        out = out.concat(r.data);
        return r.data.length === size ? page(from + size) : out;
      });
    }
    return page(0);
  }

  function load() {
    var db = ctx.db;
    return Promise.all([
      db.from('profiles').select('id, display_name').maybeSingle(),
      db.from('programme_settings').select('wave_name, invited_count, target_count').eq('id', 1).maybeSingle(),
      fetchAll(function () { return db.from('submissions').select('id, route, company_name, company_country, contact_name, contact_title, contact_email, ecovadis_link, created_at').eq('status', 'received').order('created_at', { ascending: false }).order('id'); }),
      fetchAll(function () { return db.from('submission_answers').select('submission_id, question_id, response').in('question_id', SCORED_IDS).order('submission_id').order('question_id'); }),
      fetchAll(function () { return db.from('review_decisions').select('id, submission_id, decision, reason, created_by, created_at').order('id'); }),
      fetchAll(function () { return db.from('procurement_actions').select('id, submission_id, action, status').order('id'); }),
      fetchAll(function () { return db.from('ai_flag_reviews').select('id, submission_id, question_id, kind, ai_text, final_text, action, dismiss_reason, created_by, created_at').order('created_at').order('id'); })
    ]).then(function (r) {
      if (r[0].error) throw r[0].error;
      if (r[1].error) throw r[1].error;
      state.me = r[0].data;
      state.settings = r[1].data || { wave_name: 'Wave 1', invited_count: 0, target_count: 0 };
      state.subs = r[2];
      state.scored = {};
      r[3].forEach(function (a) { (state.scored[a.submission_id] = state.scored[a.submission_id] || {})[a.question_id] = a.response; });
      state.decisions = {};
      r[4].forEach(function (d) { state.decisions[d.submission_id] = d; });
      state.actions = {};
      r[5].forEach(function (a) { state.actions[a.submission_id] = a; });
      state.flags = {};
      r[6].forEach(function (f) { (state.flags[f.submission_id] = state.flags[f.submission_id] || []).push(f); });
    });
  }

  /* ---------- the matrix ---------- */
  function isYes(v) { return typeof v === 'string' && v.trim().toLowerCase() === 'yes'; }
  function isBlank(v) { return v === undefined || v === null || String(v).trim() === ''; }
  function isNumber(v) { var p = Q.parseNumber(v, null); return p.ok && p.value !== ''; }

  // state of one scored question: 'y', 'n' or 'na'
  function qState(answers, id) {
    var v = answers[id];
    if (isBlank(v)) return 'na';
    if (id === MATRIX.management.numberId) return isNumber(v) ? 'y' : 'n';
    return isYes(v) ? 'y' : 'n';
  }

  function score(sub) {
    var a = state.scored[sub.id] || {};
    var exp = MATRIX.exposure.ids.map(function (id) { return qState(a, id); });
    var man = MATRIX.management.yesIds.concat([MATRIX.management.numberId]).map(function (id) { return qState(a, id); });
    var ep = exp.filter(function (s) { return s === 'y'; }).length;
    var mp = man.filter(function (s) { return s === 'y'; }).length;
    var exposed = ep >= MATRIX.exposure.exposedAt, managed = mp >= MATRIX.management.managedAt;
    var quadrant = exposed ? (managed ? 'Review' : 'Act now') : (managed ? 'Keep' : 'Develop');
    return { exp: exp, man: man, ep: ep, mp: mp, quadrant: quadrant, pfas: qState(a, MATRIX.exposure.pfasId) === 'y' };
  }

  /* ---------- small builders ---------- */
  function squares(states) {
    var s = el('span', { 'class': 'sq' });
    states.forEach(function (st) {
      s.appendChild(el('i', { 'class': 't' + (st === 'y' ? ' y' : st === 'na' ? ' na' : ''), title: st === 'y' ? 'Yes' : st === 'na' ? 'Not answered' : 'No' }));
    });
    return s;
  }

  function stateWord(st) { return st === 'y' ? 'Yes' : st === 'na' ? 'Not answered' : 'No'; }

  function kv(pairs) {
    var dl = el('dl', { 'class': 'kv' });
    pairs.forEach(function (p) { dl.appendChild(el('dt', { text: p[0] })); var dd = el('dd'); if (p[1] && p[1].nodeType) dd.appendChild(p[1]); else dd.textContent = p[1] || ''; dl.appendChild(dd); });
    return dl;
  }

  function safeLink(url) {
    if (!/^https?:\/\//i.test(url || '')) return el('span', { 'class': 'na-text', text: url ? url : 'No link given' });
    return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: url });
  }

  function showStatus(lines) {
    var s = $('status');
    s.textContent = lines.join(' ');
    s.hidden = false;
  }

  /* ---------- detail panel ---------- */
  function detailFor(sub, sc) {
    var d = el('div', { 'class': 'detail' });
    var dec = state.decisions[sub.id];
    d.appendChild(kv([
      ['Company', sub.company_name], ['Country', sub.company_country || ''],
      ['Contact', sub.contact_name || ''], ['Title', sub.contact_title || ''], ['Email', sub.contact_email || ''],
      ['Route', ROUTE_LABEL[sub.route] || sub.route], ['Received', TCD.fmtDate(sub.created_at)],
      ['Reference', sub.id.slice(0, 8).toUpperCase()]
    ]));
    if (sub.route === 'ecovadis') d.appendChild(kv([['Scorecard link', safeLink(sub.ecovadis_link)]]));

    if (sub.route !== 'ecovadis') {
      d.appendChild(el('h3', { text: 'Scored answers' }));
      var qs = {};
      Q.questions.forEach(function (q) { qs[q.id] = q; });
      var rows = [];
      MATRIX.exposure.ids.concat(MATRIX.management.yesIds, [MATRIX.management.numberId]).forEach(function (id, i) {
        var ne = MATRIX.exposure.ids.length, st = i < ne ? sc.exp[i] : sc.man[i - ne];
        rows.push([id + ' ' + (qs[id] ? qs[id].text : ''), stateWord(st)]);
      });
      var list = el('dl', { 'class': 'kv' });
      rows.forEach(function (r) { list.appendChild(el('dt', { text: r[1] })); list.appendChild(el('dd', { text: r[0] })); });
      d.appendChild(list);
      d.appendChild(allAnswers(sub));
    }

    if (sub.route !== 'ecovadis' && !dec) d.appendChild(aiPanel(sub));

    d.appendChild(el('h3', { text: 'Decision' }));
    if (dec) {
      var act = state.actions[sub.id];
      var pairs = [['Decision', DECISION_LABEL[dec.decision]], ['Reason', dec.reason || 'None needed'],
        ['Decided by', state.me && dec.created_by === state.me.id ? state.me.display_name : 'Another user'],
        ['Decided on', TCD.fmtDate(dec.created_at)]];
      if (act) pairs.push(['Action status', STATUS_LABEL[act.status]]);
      d.appendChild(kv(pairs));
    } else {
      d.appendChild(decisionForm(sub));
    }
    return d;
  }

  function allAnswers(sub) {
    var det = el('details', { 'class': 'all' });
    det.appendChild(el('summary', { text: 'All 30 answers' }));
    var holder = el('div');
    det.appendChild(holder);
    var loaded = false;
    det.addEventListener('toggle', function () {
      if (!det.open || loaded) return;
      loaded = true;
      holder.appendChild(el('p', { 'class': 'meta', text: 'Loading' }));
      ctx.db.from('submission_answers').select('question_id, response, evidence_note').eq('submission_id', sub.id).then(function (r) {
        clear(holder);
        if (r.error) { holder.appendChild(el('p', { 'class': 'msg', text: 'We could not load the answers. Please try again.' })); loaded = false; return; }
        var by = {};
        r.data.forEach(function (a) { by[a.question_id] = a; });
        var wrap = el('div', { 'class': 'tablewrap' }), t = el('table');
        var head = el('tr'); ['Question', 'Response and note'].forEach(function (h) { head.appendChild(el('th', { scope: 'col', text: h })); });
        t.appendChild(el('thead', {}, [head]));
        var tb = el('tbody');
        Q.questions.forEach(function (q) {
          var a = by[q.id] || {};
          var tr = el('tr');
          tr.appendChild(el('td', { text: q.id + ' ' + q.text }));
          var td = el('td');
          td.appendChild(el('span', { 'class': 'ans' + (isBlank(a.response) ? ' na-text' : ''), text: isBlank(a.response) ? 'Not answered' : a.response }));
          if (!isBlank(a.evidence_note)) td.appendChild(el('span', { 'class': 'ev', text: 'Note: ' + a.evidence_note }));
          tr.appendChild(td);
          tb.appendChild(tr);
        });
        t.appendChild(tb); wrap.appendChild(t); holder.appendChild(wrap);
      });
    });
    return det;
  }

  function decisionForm(sub) {
    var f = el('div');
    var label = el('label', { 'for': 'reason-' + sub.id, 'class': 'meta', text: 'Reason (up to 2,000 characters). Required for the two asks: write what the supplier should clarify or change.' });
    var ta = el('textarea', { 'class': 'reason', id: 'reason-' + sub.id, maxlength: '2000' });
    var err = el('p', { 'class': 'msg', role: 'alert', hidden: 'hidden' });
    var note = el('p', { 'class': 'meta', role: 'status', hidden: 'hidden', text: 'Filled from your accepted and edited flags. Change it as you need, then choose the ask again.' });
    var btns = el('div', { 'class': 'btns' });
    var buttons = [];

    function fail(text) { err.textContent = text; err.hidden = false; }
    function submit(kind) {
      err.hidden = true;
      var reason = ta.value.trim();
      if (kind !== 'accept' && reason.length < 1 && prefill(sub.id)) {
        ta.value = prefill(sub.id);
        note.hidden = false;
        ta.focus();
        return;
      }
      if (kind !== 'accept' && reason.length < 1) { fail('Write what the supplier should clarify or change.'); ta.focus(); return; }
      if (reason.length > 2000) { fail('Use at most 2,000 characters.'); ta.focus(); return; }
      buttons.forEach(function (b) { b.disabled = true; });
      ctx.db.rpc('record_decision', { p_submission_id: sub.id, p_decision: kind, p_reason: kind === 'accept' ? null : reason }).then(function (r) {
        if (r.error) {
          var already = r.error.code === '23505';
          TCD.accessGone(ctx.db).then(function (gone) {
            if (gone) return;
            if (already) { refresh().then(function () { showStatus(['This supplier already has a decision. The screen now shows it.']); }); return; }
            buttons.forEach(function (b) { b.disabled = false; });
            fail('We could not save your decision. Nothing was recorded. Please try again.');
          });
          return;
        }
        var lines = ['Decision saved on ' + TCD.fmtDate(new Date().toISOString()) + '.'];
        if (kind !== 'accept') lines.push('Passed to procurement.');
        refresh().then(function () { showStatus(lines.concat(['(' + sub.company_name + ')'])); window.scrollTo(0, 0); });
      }, function () {
        buttons.forEach(function (b) { b.disabled = false; });
        fail('We could not save your decision. Nothing was recorded. Please try again.');
      });
    }
    [['accept', 'Accept', true], ['ask_clarification', 'Ask clarification', false], ['ask_for_change', 'Ask for change', false]].forEach(function (d) {
      var b = el('button', { type: 'button', 'class': 'btn' + (d[2] ? ' primary' : ''), text: d[1] });
      b.addEventListener('click', function () { submit(d[0]); });
      buttons.push(b); btns.appendChild(b);
    });
    f.appendChild(label); f.appendChild(ta); f.appendChild(note); f.appendChild(err); f.appendChild(btns);
    return f;
  }

  /* ---------- the AI check (v3.1) ---------- */
  var KIND_LABEL = { missing: 'Missing', vague: 'Vague', inconsistent: 'Inconsistent', risky: 'Risky' };
  var ACTION_LABEL = { accepted: 'Accepted', edited: 'Edited', dismissed: 'Dismissed' };
  var CHECK_FAIL = 'We could not check this submission. Nothing was saved. Please try again.';
  var FLAG_FAIL = 'We could not save this flag. Nothing was recorded. Please try again.';

  function aiText(f) { return f.why + ' Question: ' + f.question; }
  function qText(id) {
    var q = Q.questions.filter(function (x) { return x.id === id; })[0];
    return id + (q ? ' ' + q.text : '');
  }
  // The final texts of the accepted and edited flags of this submission, one per line; empty if none.
  function prefill(subId) {
    return (state.flags[subId] || []).filter(function (f) { return f.action !== 'dismissed' && f.final_text; })
      .map(function (f) { return f.final_text; }).join('\n').slice(0, 2000);
  }
  function who(f) { return state.me && f.created_by === state.me.id ? state.me.display_name : 'Another user'; }

  function reviewedList(sub) {
    var box = el('div');
    var list = state.flags[sub.id] || [];
    if (!list.length) return box;
    box.appendChild(el('h3', { text: 'Reviewed flags' }));
    var ul = el('ul', { 'class': 'flags' });
    list.forEach(function (f) {
      var li = el('li', { 'class': 'flag' });
      li.appendChild(el('div', { 'class': 'flag-head', text: qText(f.question_id) }));
      li.appendChild(el('div', { 'class': 'meta', text: KIND_LABEL[f.kind] + ' · ' + ACTION_LABEL[f.action] + ' by ' + who(f) + ' on ' + TCD.fmtDate(f.created_at) }));
      li.appendChild(el('p', { 'class': 'ans', text: f.action === 'dismissed' ? f.ai_text : f.final_text }));
      if (f.action === 'dismissed') li.appendChild(el('p', { 'class': 'meta ans', text: 'Why it is not a concern: ' + f.dismiss_reason }));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    return box;
  }

  function flagItem(sub, runId, f) {
    var li = el('li', { 'class': 'flag' });
    li.appendChild(el('div', { 'class': 'flag-head', text: qText(f.question_id) }));
    li.appendChild(el('div', { 'class': 'kind', text: KIND_LABEL[f.kind] }));
    li.appendChild(el('p', { 'class': 'ans', text: f.why }));
    li.appendChild(el('p', { 'class': 'ans', text: 'Question to the supplier: ' + f.question }));
    var err = el('p', { 'class': 'msg', role: 'alert', hidden: 'hidden' });
    var btns = el('div', { 'class': 'btns' });
    var box = el('div', { hidden: 'hidden' });
    var uid = 'f' + Math.random().toString(36).slice(2, 10);
    var boxLabel = el('label', { 'for': uid, 'class': 'meta' });
    var boxText = el('textarea', { 'class': 'reason', id: uid, maxlength: '1000' });
    var save = el('button', { type: 'button', 'class': 'btn', text: 'Save' });
    box.appendChild(boxLabel); box.appendChild(boxText);
    var saveRow = el('div', { 'class': 'btns' }); saveRow.appendChild(save); box.appendChild(saveRow);
    var mode = null;
    var all = [];

    function busy(on) { all.forEach(function (b) { b.disabled = on; }); }
    function send(action, finalText, dismissReason) {
      err.hidden = true; busy(true);
      ctx.db.rpc('record_flag_review', {
        p_run_id: runId, p_question_id: f.question_id, p_kind: f.kind, p_ai_text: aiText(f),
        p_action: action, p_final_text: finalText, p_dismiss_reason: dismissReason
      }).then(function (r) {
        if (r.error || !r.data || !r.data.length) {
          TCD.accessGone(ctx.db).then(function (gone) { if (gone) return; busy(false); err.textContent = FLAG_FAIL; err.hidden = false; });
          return;
        }
        var saved = r.data[0];
        (state.flags[sub.id] = state.flags[sub.id] || []).push({
          id: saved.review_id, submission_id: sub.id, question_id: f.question_id, kind: f.kind, ai_text: aiText(f),
          final_text: finalText, action: action, dismiss_reason: dismissReason, created_by: state.me && state.me.id, created_at: saved.created_at
        });
        li.removeChild(btns); if (box.parentNode) li.removeChild(box); err.hidden = true;
        li.appendChild(el('p', { 'class': 'status-word', text: ACTION_LABEL[action] + ' on ' + TCD.fmtDate(saved.created_at) + '.' }));
      }, function () { busy(false); err.textContent = FLAG_FAIL; err.hidden = false; });
    }
    function open(m) {
      mode = m; err.hidden = true; box.hidden = false;
      if (m === 'edit') { boxLabel.textContent = 'Change the text, then Save (up to 1,000 characters).'; boxText.value = aiText(f); }
      else { boxLabel.textContent = 'Why is this not a concern?'; boxText.value = ''; }
      boxText.focus();
    }
    save.addEventListener('click', function () {
      var t = boxText.value.trim();
      if (mode === 'edit') {
        if (!t) { err.textContent = 'Write the text you want to keep, or choose Dismiss.'; err.hidden = false; boxText.focus(); return; }
        if (t === aiText(f)) { err.textContent = 'The text is unchanged. Change it, or choose Accept.'; err.hidden = false; boxText.focus(); return; }
        send('edited', t, null);
      } else {
        if (!t) { err.textContent = 'Write why this is not a concern.'; err.hidden = false; boxText.focus(); return; }
        send('dismissed', null, t);
      }
    });
    [['Accept', function () { box.hidden = true; send('accepted', aiText(f), null); }],
     ['Edit', function () { open('edit'); }],
     ['Dismiss', function () { open('dismiss'); }]].forEach(function (b) {
      var btn = el('button', { type: 'button', 'class': 'btn', text: b[0] });
      btn.addEventListener('click', b[1]);
      all.push(btn); btns.appendChild(btn);
    });
    all.push(save);
    li.appendChild(btns); li.appendChild(box); li.appendChild(err);
    return li;
  }

  function aiPanel(sub) {
    var p = el('div', { 'class': 'ai' });
    p.appendChild(el('h3', { text: 'AI check' }));
    p.appendChild(el('p', { 'class': 'meta', text: 'An AI reads this supplier\'s answers and points out what may need a question. It does not decide. Contact details are not sent.' }));
    var run = el('button', { type: 'button', 'class': 'btn', text: 'Check with AI' });
    var btns = el('div', { 'class': 'btns' }); btns.appendChild(run); p.appendChild(btns);
    var out = el('div', { 'aria-live': 'polite' });
    p.appendChild(out);
    var reviewed = el('div');
    reviewed.appendChild(reviewedList(sub));
    p.appendChild(reviewed);

    run.addEventListener('click', function () {
      run.disabled = true; run.textContent = 'Checking';
      clear(out);
      clear(reviewed); reviewed.appendChild(reviewedList(sub));
      ctx.db.auth.getSession().then(function (s) {
        var token = s && s.data && s.data.session && s.data.session.access_token;
        if (!token) throw new Error('no session');
        return fetch('/.netlify/functions/check-submission', {
          method: 'POST', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ submission_id: sub.id })
        });
      }).then(function (res) {
        return res.json().then(function (body) { return { ok: res.ok, status: res.status, body: body }; });
      }).then(function (r) {
        run.disabled = false; run.textContent = 'Check with AI';
        if (!r.ok || !r.body || !Array.isArray(r.body.flags)) {
          // The two limits set at AI setup answer with their own plain message (shown as text, never HTML).
          if ((r.status === 413 || r.status === 429) && r.body && typeof r.body.error === 'string') {
            out.appendChild(el('p', { 'class': 'msg', role: 'alert', text: r.body.error }));
            return;
          }
          TCD.accessGone(ctx.db).then(function (gone) { if (!gone) out.appendChild(el('p', { 'class': 'msg', role: 'alert', text: CHECK_FAIL })); });
          return;
        }
        if (!r.body.flags.length) {
          out.appendChild(el('p', { 'class': 'msg ok', text: 'Nothing to flag in this submission.' }));
        } else {
          out.appendChild(el('h3', { text: 'AI suggestions, not saved until you act' }));
          var ul = el('ul', { 'class': 'flags' });
          r.body.flags.forEach(function (f) { ul.appendChild(flagItem(sub, r.body.run_id, f)); });
          out.appendChild(ul);
        }
        out.appendChild(el('p', { 'class': 'meta', text: 'Suggestions only. Your decision is the only judgement on record.' }));
      }).catch(function () {
        run.disabled = false; run.textContent = 'Check with AI';
        out.appendChild(el('p', { 'class': 'msg', role: 'alert', text: CHECK_FAIL }));
      });
    });
    return p;
  }

  /* ---------- lists ---------- */
  function row(sub, num, sc, opts) {
    var det = el('details', { 'class': 'qrow' });
    var sum = el('summary');
    sum.appendChild(el('span', { 'class': 'num' + (sc && sc.quadrant === 'Act now' ? ' act' : ''), text: num ? String(num) : '' , 'aria-hidden': num ? 'false' : 'true', style: num ? '' : 'visibility:hidden' }));
    var mid = el('div');
    mid.appendChild(el('div', { 'class': 'name', text: sub.company_name }));
    mid.appendChild(el('div', { 'class': 'meta', text: [sub.company_country, ROUTE_LABEL[sub.route], 'Received ' + TCD.fmtDate(sub.created_at)].filter(Boolean).join(' · ') }));
    var chips = el('div', { 'class': 'chips' });
    (opts.chips || []).forEach(function (c) { chips.appendChild(el('span', { 'class': 'chip', text: c })); });
    mid.appendChild(chips);
    sum.appendChild(mid);
    var right = el('div', { 'class': 'right' });
    if (sc) {
      var tally = el('div', { 'class': 'tally' });
      tally.appendChild(el('span', { text: 'Exposure' })); tally.appendChild(squares(sc.exp));
      tally.appendChild(el('span', { text: 'Managed' })); tally.appendChild(squares(sc.man));
      right.appendChild(tally);
    }
    if (opts.right) right.appendChild(el('div', { 'class': 'status-word', text: opts.right }));
    sum.appendChild(right);
    det.appendChild(sum);
    var built = false;
    det.addEventListener('toggle', function () {
      if (det.open && !built) { built = true; det.appendChild(detailFor(sub, sc || {})); }
      if (opts.index !== undefined) highlight(det.open ? opts.index : null);
    });
    return det;
  }

  function highlight(i) {
    var rings = document.querySelectorAll('#matrix .ring');
    for (var k = 0; k < rings.length; k++) rings[k].setAttribute('visibility', String(k) === String(i) ? 'visible' : 'hidden');
  }

  /* ---------- panels ---------- */
  function renderAll() {
    var subs = state.subs, st = state.settings;
    var qsubs = subs.filter(function (s) { return s.route === 'form' || s.route === 'upload'; }).map(function (s) { return { sub: s, sc: score(s) }; });
    qsubs.sort(function (a, b) {
      return QUADRANTS.indexOf(a.sc.quadrant) - QUADRANTS.indexOf(b.sc.quadrant) || b.sc.ep - a.sc.ep || a.sc.mp - b.sc.mp ||
        a.sub.company_name.localeCompare(b.sub.company_name);
    });
    qsubs.forEach(function (x, i) { x.num = i + 1; x.index = i; });
    var todo = qsubs.filter(function (x) { return !state.decisions[x.sub.id]; });
    var eco = subs.filter(function (s) { return s.route === 'ecovadis'; });
    var decided = subs.filter(function (s) { return state.decisions[s.id]; });

    // headline
    var actNow = todo.filter(function (x) { return x.sc.quadrant === 'Act now'; });
    var review = todo.filter(function (x) { return x.sc.quadrant === 'Review'; });
    var pfas = actNow.filter(function (x) { return x.sc.pfas; }).length;
    var latest = subs.reduce(function (m, s) { return !m || s.created_at > m ? s.created_at : m; }, null);
    $('eyebrow').textContent = st.wave_name + ' supplier review' + (latest ? ', data as of ' + TCD.fmtDate(latest) : '');
    var h = $('headline'); clear(h);
    var span = el('span', { 'class': 'hl', text: plural(actNow.length, 'supplier needs', 'suppliers need') + ' action now' });
    h.appendChild(span); h.appendChild(document.createTextNode(', ' + pfas + ' for PFAS.'));
    $('lede').textContent = actNow.length + ' in Act now and ' + review.length + ' in Review, of ' + plural(todo.length, 'questionnaire supplier', 'questionnaire suppliers') +
      ' still to decide. ' + subs.length + ' of ' + st.invited_count + ' invited suppliers have submitted.';

    // queue
    $('tkeyIds').textContent = 'Exposure: ' + MATRIX.exposure.ids.join(', ') + '. Managed: ' + MATRIX.management.yesIds.concat([MATRIX.management.numberId]).join(', ') + '.';
    var qn = $('queue'); clear(qn);
    $('qTitle').textContent = plural(todo.length, 'supplier', 'suppliers') + ' to decide';
    if (!todo.length) qn.appendChild(el('p', { 'class': 'rule', text: 'Every questionnaire supplier has a decision.' }));
    todo.forEach(function (x) { qn.appendChild(row(x.sub, x.num, x.sc, { chips: [x.sc.quadrant], index: x.index })); });

    // coverage
    var submitted = subs.length, nQ = qsubs.length, nE = eco.length;
    var pending = Math.max(0, st.invited_count - submitted);
    var short = st.target_count - submitted;
    $('covLine').textContent = submitted + ' of ' + st.invited_count + ' invited. ' + (short > 0 ? short + ' short of the target of ' + st.target_count + '.' : 'Target of ' + st.target_count + ' reached.');
    var bar = $('covBar'); clear(bar);
    var base = Math.max(st.invited_count, submitted);
    if (st.invited_count > 0) {
      var b = el('div', { 'class': 'bar', role: 'img', 'aria-label': nQ + ' questionnaire, ' + nE + ' EcoVadis, ' + pending + ' pending' });
      [[nQ, '#000'], [nE, 'var(--tc-stone)'], [pending, '#fff']].forEach(function (p) { if (p[0] > 0) b.appendChild(el('i', { style: 'width:' + (p[0] / base * 100) + '%;background:' + p[1] })); });
      bar.appendChild(b);
    }
    var lg = $('covLegend'); clear(lg);
    [['#000', 'Questionnaire ' + nQ], ['var(--tc-stone)', 'EcoVadis ' + nE], ['#fff;border:.5px dashed var(--tc-muted)', 'Pending ' + pending]].forEach(function (p) {
      var s = el('span'); s.appendChild(el('i', { 'class': 'sw', style: 'background:' + p[0] })); s.appendChild(document.createTextNode(p[1])); lg.appendChild(s);
    });

    // flags
    $('flagBase').textContent = 'Flag = Yes on the question. Base: ' + plural(nQ, 'questionnaire supplier', 'questionnaire suppliers') + '. One supplier can carry several flags.';
    var fl = $('flags'); clear(fl);
    MATRIX.exposure.ids.map(function (id, i) { return [id, MATRIX.exposure.labels[i]]; }).forEach(function (f) {
      var inAct = 0, other = 0;
      qsubs.forEach(function (x) { if (qState(state.scored[x.sub.id] || {}, f[0]) === 'y') { if (x.sc.quadrant === 'Act now') inAct++; else other++; } });
      var r = el('div', { 'class': 'frow' });
      var left = el('div');
      left.appendChild(el('div', { text: f[0] + ' ' + f[1] }));
      var bb = el('div', { 'class': 'bar', style: 'height:12px' });
      var tot = Math.max(nQ, 1);
      if (inAct) bb.appendChild(el('i', { style: 'width:' + inAct / tot * 100 + '%;background:#000' }));
      if (other) bb.appendChild(el('i', { style: 'width:' + other / tot * 100 + '%;background:var(--tc-stone)' }));
      left.appendChild(bb);
      r.appendChild(left); r.appendChild(el('b', { text: String(inAct + other) }));
      r.setAttribute('title', inAct + ' in Act now, ' + other + ' in other quadrants');
      fl.appendChild(r);
    });

    drawMatrix(qsubs);

    // EcoVadis
    var ec = $('eco'); clear(ec);
    if (!eco.length) ec.appendChild(el('p', { 'class': 'rule', text: 'No EcoVadis submissions yet.' }));
    eco.forEach(function (s) {
      var dec = state.decisions[s.id];
      ec.appendChild(row(s, 0, null, { right: dec ? DECISION_LABEL[dec.decision] : 'To decide', chips: [] }));
    });

    // decided
    var dd = $('decided'); clear(dd);
    if (!decided.length) dd.appendChild(el('p', { 'class': 'rule', text: 'No decisions yet.' }));
    decided.forEach(function (s) {
      var dec = state.decisions[s.id], act = state.actions[s.id];
      var q = qsubs.filter(function (x) { return x.sub.id === s.id; })[0];
      var txt = DECISION_LABEL[dec.decision] + ', ' + TCD.fmtDate(dec.created_at) + (act ? '. Action: ' + STATUS_LABEL[act.status] : '');
      dd.appendChild(row(s, q ? q.num : 0, q ? q.sc : null, { right: txt, chips: [] }));
    });
  }

  function drawMatrix(qsubs) {
    var host = $('matrix'); clear(host);
    var NS = 'http://www.w3.org/2000/svg';
    // The grid and the quadrant lines come from MATRIX: management points 0..(yes questions + the number question),
    // exposure points 0..(exposure questions); managed from managedAt, exposed from exposedAt.
    var cols = MATRIX.management.yesIds.length + 2, rows = MATRIX.exposure.ids.length + 1;
    var mAt = MATRIX.management.managedAt, eAt = MATRIX.exposure.exposedAt;
    var CW = 72, CH = 76, L = 44, T = 10, W = L + cols * CW, H = T + rows * CH + 34;
    function s(tag, attrs, text) { var n = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (text !== undefined) n.textContent = text; return n; }
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': 'Matrix of questionnaire suppliers by management points and exposure flags' });
    svg.style.maxWidth = W + 'px';
    function cellX(x) { return L + x * CW; }
    function cellY(y) { return T + (rows - 1 - y) * CH; }
    var top = T, splitY = cellY(eAt) + CH, bottom = T + rows * CH, splitX = cellX(mAt), right = L + cols * CW;
    // quadrant backgrounds: Act now, Review, Develop, Keep
    svg.appendChild(s('rect', { x: L, y: top, width: splitX - L, height: splitY - top, fill: '#EAE4D5' }));
    svg.appendChild(s('rect', { x: splitX, y: top, width: right - splitX, height: splitY - top, fill: '#fff' }));
    svg.appendChild(s('rect', { x: L, y: splitY, width: splitX - L, height: bottom - splitY, fill: '#fff' }));
    svg.appendChild(s('rect', { x: splitX, y: splitY, width: right - splitX, height: bottom - splitY, fill: '#F2F2F2' }));
    svg.appendChild(s('rect', { x: L, y: T, width: cols * CW, height: rows * CH, fill: 'none', stroke: '#B6B09F', 'stroke-width': '0.5' }));
    svg.appendChild(s('line', { x1: splitX, y1: top, x2: splitX, y2: bottom, stroke: '#000', 'stroke-width': '1' }));
    svg.appendChild(s('line', { x1: L, y1: splitY, x2: right, y2: splitY, stroke: '#000', 'stroke-width': '1' }));
    for (var x = 0; x < cols; x++) svg.appendChild(s('text', { x: cellX(x) + CW / 2, y: bottom + 16, 'text-anchor': 'middle', 'font-size': '12', fill: '#5F5A4D' }, String(x)));
    for (var y = 0; y < rows; y++) svg.appendChild(s('text', { x: L - 10, y: cellY(y) + CH / 2 + 4, 'text-anchor': 'end', 'font-size': '12', fill: '#5F5A4D' }, String(y)));
    svg.appendChild(s('text', { x: L + cols * CW / 2, y: H - 2, 'text-anchor': 'middle', 'font-size': '12', fill: '#5F5A4D' }, 'Management points'));
    [['Act now', L + 6, top + 16], ['Review', splitX + 6, top + 16], ['Develop', L + 6, splitY + 14], ['Keep', splitX + 6, splitY + 14]].forEach(function (q) {
      svg.appendChild(s('text', { x: q[1], y: q[2], 'font-size': '12', 'font-weight': '500', fill: '#000' }, q[0]));
    });
    // squares, grouped per cell
    var cells = {};
    qsubs.forEach(function (q) { var k = q.sc.mp + ',' + q.sc.ep; (cells[k] = cells[k] || []).push(q); });
    var SZ = 20, GAP = 3, PER = 3;
    var rings = [];
    Object.keys(cells).forEach(function (k) {
      var p = k.split(','), mp = +p[0], ep = +p[1];
      cells[k].forEach(function (q, i) {
        var gx = i % PER, gy = Math.floor(i / PER);
        var px = cellX(mp) + 6 + gx * (SZ + GAP), py = cellY(ep) + 22 + gy * (SZ + GAP);
        var decided = !!state.decisions[q.sub.id];
        var g = s('g');
        var title = s('title', {}, q.num + ' ' + q.sub.company_name + ', ' + q.sc.quadrant + (decided ? ', decided' : ''));
        g.appendChild(title);
        g.appendChild(s('rect', { x: px, y: py, width: SZ, height: SZ, fill: decided ? '#fff' : '#000', stroke: '#000', 'stroke-width': '1' }));
        g.appendChild(s('text', { x: px + SZ / 2, y: py + 14, 'text-anchor': 'middle', 'font-size': '11', 'font-weight': '500', fill: decided ? '#000' : '#F2F2F2' }, String(q.num)));
        svg.appendChild(g);
        rings[q.index] = s('rect', { 'class': 'ring', x: px - 3, y: py - 3, width: SZ + 6, height: SZ + 6, fill: 'none', stroke: '#000', 'stroke-width': '2', visibility: 'hidden' });
      });
    });
    rings.forEach(function (r) { if (r) svg.appendChild(r); });
    // keep ring indices aligned with the queue index even when some are missing
    host.appendChild(svg);
    var lab = el('p', { style: 'margin-top:8px' });
    lab.appendChild(el('span', { 'class': 'qlabel', text: 'Act now: exposed and not managed' }));
    host.appendChild(lab);
    host.appendChild(el('p', { 'class': 'rule', text: 'Exposed at ' + MATRIX.exposure.exposedAt + ' or more exposure flags. Managed at ' + MATRIX.management.managedAt + ' or more management points. Filled squares are still to decide.' }));
    host.appendChild(el('p', { 'class': 'rule', text: 'Worked out on screen from the answers. Not stored and not a score.' }));
  }

  function refresh() { return load().then(renderAll); }

  TCD.init({ screen: 'ESG lead review', access: 'ESG lead only. Contains supplier answers.', roles: ['esg_lead'] }).then(function (c) {
    ctx = c;
    refresh().catch(function () {
      TCD.accessGone(ctx.db);
      var f = $('fatal'); f.textContent = 'This account has no access to the dashboard, or the data could not be read. Please try again.'; f.hidden = false;
      $('eyebrow').textContent = '';
    });
  });
})();

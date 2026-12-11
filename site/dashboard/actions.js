/* Procurement actions screen (v3.0). The procurement lead reads actions only through procurement_action_list()
   and procurement_counts(), and moves an action only through advance_action(). No supplier answer is ever read here.
   The ESG lead may open the screen to follow the hand-off; it can move nothing. */
(function () {
  'use strict';
  var el = TCD.el;
  var ACTION_LABEL = { clarification: 'Ask clarification', change: 'Ask for change' };
  var STATUS_LABEL = { open: 'Open', sent_to_supplier: 'Sent to supplier', resubmitted: 'Resubmitted' };
  var NEXT = { open: ['sent_to_supplier', 'Mark as sent to supplier'], sent_to_supplier: ['resubmitted', 'Mark as resubmitted'] };
  var MOVE_ERROR = 'We could not update this action. Nothing was changed. Please try again.';
  var ctx, data = {};

  function $(id) { return document.getElementById(id); }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function loadProcurement() {
    var db = ctx.db;
    return Promise.all([
      db.rpc('procurement_action_list'), db.rpc('procurement_counts'),
      db.from('programme_settings').select('wave_name, invited_count, target_count').eq('id', 1).maybeSingle()
    ]).then(function (r) {
      if (r[0].error || r[1].error || r[2].error) throw new Error('read');
      var c = Array.isArray(r[1].data) ? r[1].data[0] : r[1].data;
      data.rows = r[0].data || [];
      data.settings = r[2].data;
      data.counts = { submitted: c.received_total, awaiting: c.awaiting_decision };
    });
  }

  // ESG lead: the same facts from the tables its own policies allow.
  function loadEsg() {
    var db = ctx.db;
    return Promise.all([
      db.from('procurement_actions').select('id, submission_id, action, status, created_at, sent_at, resubmitted_at'),
      db.from('submissions').select('id, company_name, contact_name, contact_email, status'),
      db.from('review_decisions').select('submission_id, reason'),
      db.from('programme_settings').select('wave_name, invited_count, target_count').eq('id', 1).maybeSingle()
    ]).then(function (r) {
      for (var i = 0; i < 4; i++) if (r[i].error) throw new Error('read');
      var subs = {}, reasons = {};
      r[1].data.forEach(function (s) { subs[s.id] = s; });
      r[2].data.forEach(function (d) { reasons[d.submission_id] = d.reason; });
      data.rows = r[0].data.map(function (a) {
        var s = subs[a.submission_id] || {};
        return { action_id: a.id, action: a.action, status: a.status, created_at: a.created_at, sent_at: a.sent_at, resubmitted_at: a.resubmitted_at,
          company_name: s.company_name || '', contact_name: s.contact_name || '', contact_email: s.contact_email || '', reason: reasons[a.submission_id] || '' };
      });
      data.settings = r[3].data;
      var current = r[1].data.filter(function (s) { return s.status === 'received'; });
      data.counts = { submitted: current.length, awaiting: current.filter(function (s) { return reasons[s.id] === undefined; }).length };
    });
  }

  function render() {
    var st = data.settings || { wave_name: 'Wave 1', invited_count: 0, target_count: 0 };
    var open = data.rows.filter(function (r) { return r.status === 'open'; }).length;
    $('eyebrow').textContent = st.wave_name + ' supplier engagement';
    $('headline').textContent = data.rows.length === 0 ? 'No actions passed to procurement yet.' : open + (open === 1 ? ' action open.' : ' actions open.');
    $('lede').textContent = data.counts.awaiting + (data.counts.awaiting === 1 ? ' supplier is' : ' suppliers are') + ' with the ESG lead for a decision.';
    var strip = $('strip'); clear(strip);
    function fig(big, small, label) {
      var d = el('div'); var b = el('div', { 'class': 'big', text: String(big) });
      if (small) b.appendChild(el('small', { text: ' ' + small }));
      d.appendChild(b); d.appendChild(el('div', { 'class': 'sl', text: label })); strip.appendChild(d);
    }
    fig(open, '', 'Actions open');
    fig(data.counts.awaiting, '', 'Awaiting ESG lead decision');
    fig(data.counts.submitted, 'of ' + st.invited_count, 'Suppliers submitted, target ' + st.target_count);

    var f = $('filter').value, tb = $('rows'); clear(tb);
    var rows = data.rows.filter(function (r) { return f === 'all' || r.status === f; })
      .sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    if (!rows.length) {
      var tr = el('tr'); tr.appendChild(el('td', { colspan: '7', text: data.rows.length ? 'No actions with this status.' : 'No actions yet. Rows appear when the ESG lead chooses Ask clarification or Ask for change.' }));
      tb.appendChild(tr); return;
    }
    rows.forEach(function (r) {
      var tr = el('tr');
      tr.appendChild(el('td', { text: r.company_name }));
      tr.appendChild(el('td', { text: ACTION_LABEL[r.action] || r.action }));
      tr.appendChild(el('td', { text: r.reason }));
      tr.appendChild(el('td', { text: [r.contact_name, r.contact_email].filter(Boolean).join(', ') }));
      tr.appendChild(el('td', { text: TCD.fmtDate(r.created_at) }));
      var stc = el('td', { text: STATUS_LABEL[r.status] + (r.status === 'sent_to_supplier' && r.sent_at ? ', ' + TCD.fmtDate(r.sent_at) : '') + (r.status === 'resubmitted' && r.resubmitted_at ? ', ' + TCD.fmtDate(r.resubmitted_at) : '') });
      tr.appendChild(stc);
      var bt = el('td');
      if (ctx.profile.role === 'procurement_lead' && NEXT[r.status]) {
        var b = el('button', { type: 'button', 'class': 'btn', text: NEXT[r.status][1] });
        b.addEventListener('click', function () { move(r, NEXT[r.status][0], b); });
        bt.appendChild(b);
      }
      tr.appendChild(bt);
      tb.appendChild(tr);
    });
  }

  function move(row, to, btn) {
    var err = $('err'); err.hidden = true; btn.disabled = true;
    ctx.db.rpc('advance_action', { p_action_id: row.action_id, p_to_status: to }).then(function (r) {
      if (r.error) throw new Error('move');
      var res = Array.isArray(r.data) ? r.data[0] : r.data;
      row.status = res.status; row.sent_at = res.sent_at; row.resubmitted_at = res.resubmitted_at;
      render();
    }).catch(function () {
      TCD.accessGone(ctx.db).then(function (gone) { if (gone) return; btn.disabled = false; err.textContent = MOVE_ERROR; err.hidden = false; });
    });
  }

  TCD.init({ screen: 'Procurement actions', access: 'ESG lead and procurement lead. No supplier answers.', accessPlain: true, roles: ['procurement_lead', 'esg_lead'] }).then(function (c) {
    ctx = c;
    $('filter').addEventListener('change', render);
    (c.profile.role === 'procurement_lead' ? loadProcurement() : loadEsg()).then(render).catch(function () {
      TCD.accessGone(ctx.db);
      var f = $('fatal'); f.textContent = 'This account has no access to the dashboard, or the data could not be read. Please try again.'; f.hidden = false; $('eyebrow').textContent = '';
    });
  });
})();

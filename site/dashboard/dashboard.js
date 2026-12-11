/* Dashboard shell (v3.0): configuration, session, header, footer and the shared helpers.
   The pages talk to Supabase only as the signed-in user, with the publishable key that dashboard-config returns.
   The session lives in this browser's local storage on the dashboard pages only. No cookie. */
(function () {
  'use strict';

  var ROLE_LABEL = { esg_lead: 'ESG lead', procurement_lead: 'Procurement lead' };
  var HOME = { esg_lead: '/dashboard/review.html', procurement_lead: '/dashboard/actions.html' };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var db = null;

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }

  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  function logo() {
    var a = el('a', { 'class': 'logo', href: '/dashboard/', 'aria-label': 'The Corporate dashboard' });
    a.appendChild(el('span', { 'class': 'box', text: 'C', 'aria-hidden': 'true' }));
    a.appendChild(el('span', { 'class': 'word', text: 'The Corporate' }));
    return a;
  }

  function footer() {
    var f = el('footer');
    f.appendChild(el('p', { text: 'Data you submit on this page is stored by The Corporate. This page uses no cookies and no tracking.' }));
    var p = el('p');
    p.appendChild(el('a', { href: '/about.html', text: 'About this tool' }));
    f.appendChild(p);
    return f;
  }

  function getDb() {
    if (db) return Promise.resolve(db);
    return fetch('/.netlify/functions/dashboard-config', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('config'); return r.json(); })
      .then(function (cfg) {
        db = window.supabase.createClient(cfg.url, cfg.key, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: window.localStorage }
        });
        return db;
      });
  }

  // The caller's active profile, or null. dashboard_role() returns nothing for a login with no active profile.
  function loadProfile(client) {
    return client.rpc('dashboard_role').then(function (r) {
      if (r.error || !r.data) return null;
      return client.from('profiles').select('display_name, role').maybeSingle().then(function (p) {
        if (p.error || !p.data) return null;
        return { role: p.data.role, name: p.data.display_name };
      });
    });
  }

  function signOutAndGo(client, target) {
    return client.auth.signOut().then(function () { window.location.replace(target || '/dashboard/'); },
      function () { window.location.replace(target || '/dashboard/'); });
  }

  function header(opts, profile, client) {
    var top = el('div', { 'class': 'top' });
    top.appendChild(logo());
    if (profile) {
      var who = el('div', { 'class': 'who' });
      who.appendChild(el('span', { 'class': 'name', text: profile.name + ', ' + ROLE_LABEL[profile.role] }));
      who.appendChild(el('a', { href: '/dashboard/password.html', text: 'Change password' }));
      var out = el('button', { type: 'button', 'class': 'linkbtn', text: 'Log out' });
      out.addEventListener('click', function () { signOutAndGo(client, '/dashboard/'); });
      who.appendChild(out);
      top.appendChild(who);
    }
    var wrap = el('div');
    wrap.appendChild(top);
    wrap.appendChild(el('p', { 'class': 'screen', text: opts.screen }));
    if (opts.access) wrap.appendChild(el('p', { 'class': 'access' + (opts.accessPlain ? ' plain' : ''), text: opts.access }));
    return wrap;
  }

  function mount(opts, profile, client) {
    var h = document.getElementById('hdr');
    if (h) h.appendChild(header(opts, profile, client));
    var f = document.getElementById('ftr');
    if (f) f.appendChild(footer());
    document.body.classList.add('tc-ready');
  }

  // opts: { screen, access, accessPlain, roles: ['esg_lead', ...] or null for any signed-in role, login: true on the log-in page }
  // Resolves { db, profile } when the visitor may stay; otherwise redirects and never resolves.
  function init(opts) {
    return getDb().then(function (client) {
      return client.auth.getSession().then(function (s) {
        var session = s.data && s.data.session;
        if (!session) {
          if (opts.login) { mount(opts, null, client); return { db: client, profile: null }; }
          window.location.replace('/dashboard/');
          return new Promise(function () {});
        }
        return loadProfile(client).then(function (profile) {
          if (!profile) {
            if (opts.login) { mount(opts, null, client); return { db: client, profile: null, noAccess: true, signOut: function () { return client.auth.signOut(); } }; }
            return client.auth.signOut().then(function () { window.location.replace('/dashboard/?noaccess=1'); return new Promise(function () {}); });
          }
          if (opts.login) { window.location.replace(HOME[profile.role]); return new Promise(function () {}); }
          if (opts.roles && opts.roles.indexOf(profile.role) < 0) {
            window.location.replace(HOME[profile.role]);
            return new Promise(function () {});
          }
          mount(opts, profile, client);
          return { db: client, profile: profile };
        });
      });
    }).catch(function () {
      mount(opts, null, null);
      var m = document.getElementById('fatal');
      if (m) { m.textContent = 'The dashboard could not be reached. Please try again later.'; m.hidden = false; }
      return new Promise(function () {});
    });
  }

  // After a refused read or write: if the login no longer has an active profile, sign out and say so (spec Section 9).
  // Resolves true when access is gone (the page is then leaving), false when the failure was something else.
  function accessGone(client) {
    return client.rpc('dashboard_role').then(function (r) {
      if (!r.error && r.data) return false;
      return client.auth.signOut().then(function () { window.location.replace('/dashboard/?noaccess=1'); return true; },
        function () { window.location.replace('/dashboard/?noaccess=1'); return true; });
    }, function () { return false; });
  }

  window.TCD = { accessGone: accessGone, init: init, el: el, fmtDate: fmtDate, HOME: HOME, ROLE_LABEL: ROLE_LABEL, loadProfile: loadProfile, getDb: getDb };
})();

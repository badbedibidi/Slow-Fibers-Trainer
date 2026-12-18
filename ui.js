/* Elementi di interfaccia condivisi: costruzione DOM, icone, finestre (sheet), messaggi. */
(function (root) {
  'use strict';

  var I = root.I18n;

  function $(sel) { return document.querySelector(sel); }

  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'style') el.style.cssText = v;
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }

  var SV = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  var ICONS = {
    plus: '<svg ' + SV + ' width="34" height="34" stroke-width="2.6"><path d="M12 5v14M5 12h14"/></svg>',
    back: '<svg ' + SV + ' width="28" height="28" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg ' + SV + ' width="26" height="26" stroke-width="2.4"><path d="M9 5l7 7-7 7"/></svg>',
    prev: '<svg ' + SV + ' width="26" height="26" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
    save: '<svg ' + SV + ' width="22" height="22" stroke-width="2.2"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/></svg>',
    x: '<svg ' + SV + ' width="22" height="22" stroke-width="2.4"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    gear: '<svg ' + SV + ' width="26" height="26" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    calendar: '<svg ' + SV + ' width="26" height="26" stroke-width="2.2"><rect x="3.5" y="4.5" width="17" height="16" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3.5 10h17"/></svg>'
  };
  function icon(name) {
    var s = document.createElement('span');
    s.className = 'ico';
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name];
    return s;
  }

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  var HUES = [355, 125, 210, 42, 275, 24, 175, 318];
  function hue(i) { return HUES[i % HUES.length]; }

  function pluralSet(n) { return n === 1 ? I.t('1 set') : I.t('{n} set', { n: n }); }

  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString(I.locale(), { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch (e) { return String(iso).slice(0, 10); }
  }

  /* ---------- messaggio temporaneo ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3600);
  }

  /* ---------- finestre (sheet) ---------- */
  var sheet = null;

  function closeSheet() {
    if (!sheet) return;
    var s = sheet;
    sheet = null;
    s.el.remove();
    document.body.classList.remove('noscroll');
    if (s.onClose) s.onClose();
  }

  function openSheet(o) {
    closeSheet();
    var backdrop = h('div', { class: 'backdrop', onclick: function (e) { if (e.target === backdrop) closeSheet(); } });
    var box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title });
    box.appendChild(h('h3', { text: o.title }));
    append(box, o.body);
    var acts = h('div', { class: 'actions' });
    (o.actions || []).forEach(function (a) {
      if (!a) return;
      acts.appendChild(h('button', {
        class: 'btn ' + (a.kind || 'ghost'), text: a.label,
        onclick: function () { if (!a.keepOpen) closeSheet(); if (a.onClick) a.onClick(); }
      }));
    });
    box.appendChild(acts);
    backdrop.appendChild(box);
    $('#sheet-root').appendChild(backdrop);
    document.body.classList.add('noscroll');
    sheet = { el: backdrop, onClose: o.onClose };
    return box;
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

  /* Intestazione con tasto indietro, usata dalle schermate secondarie. */
  function backHeader(title) {
    return h('header', { class: 'topbar' },
      h('button', { class: 'iconbtn', 'aria-label': I.t('Indietro'), onclick: function () { history.back(); } }, icon('back')),
      h('h1', { text: title })
    );
  }

  root.UI = {
    $: $, h: h, append: append, icon: icon, clone: clone, hue: hue, pluralSet: pluralSet, fmtDate: fmtDate,
    toast: toast, openSheet: openSheet, closeSheet: closeSheet, backHeader: backHeader,
    views: {}
  };
})(window);

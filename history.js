/* Schermata Storico: calendario con un pallino per ogni allenamento (A o B) e grafico dei progressi per esercizio. */
(function (root) {
  'use strict';

  var UI = root.UI, h = UI.h, t = root.I18n.t, I = root.I18n;
  var St = root.Store, S = root.Sched;
  var SVGNS = 'http://www.w3.org/2000/svg';

  var view = { tab: 'cal', y: 0, m: 0, sel: null, ex: '', pt: -1, box: null };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function norm(s) { return String(s || '').trim().toLowerCase(); }

  /* Tipo dell'allenamento: salvato nella sessione; per le sessioni più vecchie si cerca l'allenamento. */
  function typeOf(s) {
    if (s.type === 'A' || s.type === 'B') return s.type;
    var w = St.get().workouts.filter(function (x) { return x.id === s.workoutId; })[0];
    return w ? w.type : '';
  }

  /* Piano dell'allenamento per ricostruire le pause: dalla sessione, oppure dall'allenamento se esiste ancora. */
  function planOf(s) {
    if (s.exercises && s.exercises.length && s.restMin && (s.type === 'A' || s.type === 'B')) {
      return { type: s.type, restMin: s.restMin, exercises: s.exercises };
    }
    var w = St.get().workouts.filter(function (x) { return x.id === s.workoutId; })[0];
    return w ? { type: w.type, restMin: w.restMin, exercises: w.exercises } : null;
  }

  function sessionsByDay() {
    var map = {};
    St.get().sessions.forEach(function (s) {
      var d = new Date(s.date);
      if (isNaN(d.getTime())) return;
      var k = dayKey(d);
      (map[k] = map[k] || []).push(s);
    });
    Object.keys(map).forEach(function (k) { map[k].sort(function (a, b) { return a.date < b.date ? -1 : 1; }); });
    return map;
  }

  /* ================================================================
     Struttura della schermata
     ================================================================ */
  function render(rootEl, opts) {
    var byDay = sessionsByDay();
    var keys = Object.keys(byDay).sort();
    var now = new Date();
    var pick = keys.length ? keys[keys.length - 1] : null;
    if (opts && opts.workoutId) {
      // aperto dalla scheda di un allenamento: parte dall'ultimo giorno in cui è stato svolto
      var mine = keys.filter(function (k) { return byDay[k].some(function (x) { return x.workoutId === opts.workoutId; }); });
      if (mine.length) pick = mine[mine.length - 1];
    }
    if (pick) { view.y = Number(pick.slice(0, 4)); view.m = Number(pick.slice(5, 7)) - 1; view.sel = pick; }
    else { view.y = now.getFullYear(); view.m = now.getMonth(); view.sel = null; }
    view.tab = 'cal'; view.ex = ''; view.pt = -1;
    draw(rootEl);
  }

  function draw(rootEl) {
    rootEl.replaceChildren();
    rootEl.appendChild(UI.backHeader(t('Storico')));
    var body = h('div', { class: 'hist-body' });
    var tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': t('Storico') });
    [['cal', t('Calendario')], ['prog', t('Progressi')]].forEach(function (x) {
      var b = h('button', { class: 'seg-btn', role: 'tab', text: x[1], 'aria-pressed': String(view.tab === x[0]), 'aria-selected': String(view.tab === x[0]) });
      b.addEventListener('click', function () { view.tab = x[0]; draw(rootEl); });
      tabs.appendChild(b);
    });
    body.appendChild(tabs);
    if (!St.get().sessions.length) {
      body.appendChild(h('div', { class: 'empty' },
        h('p', { class: 'big', text: t('Ancora nessun allenamento nello storico') }),
        h('p', { text: t('Dopo aver fatto almeno un set con Play, comparirà qui.') })
      ));
    } else if (view.tab === 'cal') {
      body.appendChild(calendar(rootEl));
      view.box = h('div', { class: 'day-detail' });
      body.appendChild(view.box);
      paintDay();
    } else {
      body.appendChild(progress());
    }
    rootEl.appendChild(body);
  }

  /* ================================================================
     Calendario
     ================================================================ */
  function calendar(rootEl) {
    var byDay = sessionsByDay();
    var y = view.y, m = view.m;
    var first = new Date(y, m, 1);
    var offset = (first.getDay() + 6) % 7;            // la settimana parte da lunedì
    var days = new Date(y, m + 1, 0).getDate();
    var today = dayKey(new Date());
    var keys = Object.keys(byDay).sort();
    var earliest = keys.length ? new Date(Number(keys[0].slice(0, 4)), Number(keys[0].slice(5, 7)) - 1, 1) : first;
    var cur = new Date(); cur = new Date(cur.getFullYear(), cur.getMonth(), 1);

    function go(delta) {
      var d = new Date(y, m + delta, 1);
      view.y = d.getFullYear(); view.m = d.getMonth();
      var k = Object.keys(byDay).filter(function (x) { return x.slice(0, 7) === view.y + '-' + pad2(view.m + 1); }).sort();
      view.sel = k.length ? k[k.length - 1] : null;
      draw(rootEl);
    }

    var title = cap(first.toLocaleDateString(I.locale(), { month: 'long', year: 'numeric' }));
    var head = h('div', { class: 'cal-head' },
      h('button', { class: 'iconbtn', 'aria-label': t('Mese precedente'), disabled: first <= earliest, onclick: function () { go(-1); } }, UI.icon('prev')),
      h('div', { class: 'cal-title', 'aria-live': 'polite', text: title }),
      h('button', { class: 'iconbtn', 'aria-label': t('Mese successivo'), disabled: first >= cur, onclick: function () { go(1); } }, UI.icon('next'))
    );

    var grid = h('div', { class: 'cal-grid', role: 'grid' });
    for (var i = 0; i < 7; i++) {
      grid.appendChild(h('div', { class: 'cal-wd', 'aria-hidden': 'true', text: new Date(2024, 0, 1 + i).toLocaleDateString(I.locale(), { weekday: 'narrow' }) }));
    }
    for (var e = 0; e < offset; e++) grid.appendChild(h('div', { class: 'cal-empty' }));
    var monthA = 0, monthB = 0, monthN = 0;
    for (var d = 1; d <= days; d++) {
      var key = y + '-' + pad2(m + 1) + '-' + pad2(d);
      var list = byDay[key] || [];
      var types = {};
      list.forEach(function (s) { types[typeOf(s) || 'U'] = true; if (typeOf(s) === 'A') monthA++; else if (typeOf(s) === 'B') monthB++; monthN++; });
      var dots = h('span', { class: 'dots' });
      ['A', 'B', 'U'].forEach(function (k) { if (types[k]) dots.appendChild(h('i', { class: 'dot ' + k.toLowerCase() })); });
      var label = new Date(y, m, d).toLocaleDateString(I.locale(), { weekday: 'long', day: 'numeric', month: 'long' }) +
        (list.length ? ', ' + t('{n} allenamenti', { n: list.length }) + ' (' + Object.keys(types).map(function (k) { return k === 'U' ? '?' : k; }).join(', ') + ')' : '');
      var cell = h('button', {
        class: 'cal-day' + (key === today ? ' today' : '') + (key === view.sel ? ' sel' : '') + (list.length ? ' has' : ''),
        'aria-label': label, 'aria-pressed': list.length ? String(key === view.sel) : null, disabled: !list.length,
        'data-day': key
      }, h('span', { class: 'n', text: d }), dots);
      if (list.length) cell.addEventListener('click', (function (k, el) { return function () {
        view.sel = k;
        var all = grid.querySelectorAll('.cal-day');
        for (var j = 0; j < all.length; j++) { all[j].classList.toggle('sel', all[j] === el); if (all[j].classList.contains('has')) all[j].setAttribute('aria-pressed', String(all[j] === el)); }
        paintDay();
      }; })(key, cell));
      grid.appendChild(cell);
    }

    var legend = h('div', { class: 'cal-legend' },
      h('span', null, h('i', { class: 'dot a' }), t('Allenamento A')),
      h('span', null, h('i', { class: 'dot b' }), t('Allenamento B'))
    );
    var sum = h('p', { class: 'muted cal-sum', text: monthN
      ? t('In questo mese: {n} allenamenti (A: {a}, B: {b}).', { n: monthN, a: monthA, b: monthB })
      : t('Nessun allenamento in questo mese.') });
    return h('div', { class: 'cal' }, head, grid, legend, sum);
  }

  /* ---------- dettaglio del giorno selezionato ---------- */
  function paintDay() {
    var box = view.box;
    if (!box) return;
    box.replaceChildren();
    var list = view.sel ? (sessionsByDay()[view.sel] || []) : [];
    if (!list.length) { box.appendChild(h('p', { class: 'muted', text: t('Tocca un giorno con il pallino per vedere i dettagli.') })); return; }
    var d = new Date(view.sel.slice(0, 4), Number(view.sel.slice(5, 7)) - 1, Number(view.sel.slice(8, 10)));
    box.appendChild(h('h2', { class: 'day-title', text: cap(d.toLocaleDateString(I.locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) }));
    list.forEach(function (s) { box.appendChild(sessionCard(s)); });
  }

  function timeLabel(iso) {
    try { return new Date(iso).toLocaleTimeString(I.locale(), { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }

  function sessionCard(s) {
    var type = typeOf(s), plan = planOf(s), sched = null;
    if (plan) { try { sched = S.build(plan); } catch (e) { sched = null; } }
    // le pause si ricostruiscono solo se i risultati corrispondono al piano
    var ok = !!sched && s.results.length <= sched.events.length && s.results.every(function (r, k) {
      var ev = sched.events[k]; return ev && ev.ex === r.ex && ev.setNo === r.setNo;
    });

    var total = s.results.reduce(function (a, r) { return a + r.seconds; }, 0);
    var minutes = null;
    if (s.startedAt) {
      var dur = (new Date(s.date) - new Date(s.startedAt)) / 1000;
      if (dur > 0 && dur < 12 * 3600) minutes = dur;
    }

    var head = h('div', { class: 'sc-head' },
      h('div', { class: 'sc-badge ' + (type ? type.toLowerCase() : 'u'), 'aria-label': type ? t('Allenamento {tipo}', { tipo: type }) : t('Tipo sconosciuto'), text: type || '?' }),
      h('div', { class: 'sc-info' },
        h('div', { class: 'sc-name', text: s.workoutName || t('Allenamento') }),
        h('div', { class: 'sc-meta', text: [timeLabel(s.date), s.completed ? '' : t('interrotto')].filter(Boolean).join(' · ') })
      )
    );

    var facts = [UI.pluralSet(s.results.length)];
    facts.push(t('tempo sotto sforzo {d}', { d: S.restLabel(total) }));
    if (minutes != null) facts.push(t('durata {d}', { d: S.durationLabel(minutes) }));
    if (plan) facts.push(t('stesso esercizio ogni {n} min', { n: plan.restMin }));
    var card = h('article', { class: 'sc' }, head, h('div', { class: 'sc-facts', text: facts.join(' · ') }));

    var rows = h('div', { class: 'sc-rows' });
    s.results.forEach(function (r, k) {
      if (k > 0 && ok) {
        var rest = sched.events[k].restBeforeS + (S.WORK_S - s.results[k - 1].seconds);
        rows.appendChild(h('div', { class: 'sc-rest', text: t('pausa {r}', { r: S.restLabel(rest) }) }));
      }
      var tot = plan && plan.exercises[r.ex] ? plan.exercises[r.ex].sets : 0;
      rows.appendChild(h('div', { class: 'sc-set' },
        h('span', { class: 'sc-pill', style: '--h:' + UI.hue(r.ex), text: r.exName || ('#' + (r.ex + 1)) }),
        h('span', { class: 'sc-no', text: tot ? t('set {n}/{tot}', { n: r.setNo, tot: tot }) : t('set {n}', { n: r.setNo }) }),
        h('span', { class: 'chip ' + (r.seconds >= 30 ? 'in' : 'low'), text: r.seconds + ' s' })
      ));
    });
    card.appendChild(rows);
    if (!ok && s.results.length > 1) card.appendChild(h('p', { class: 'muted sc-note', text: t('Le pause non sono disponibili per questo allenamento.') }));
    return card;
  }

  /* ================================================================
     Progressi: secondi raggiunti per esercizio
     ================================================================ */
  function collect() {
    var map = {};
    St.get().sessions.forEach(function (s) {
      var per = {};
      s.results.forEach(function (r) {
        var k = norm(r.exName);
        if (!k) return;
        (per[k] = per[k] || { name: r.exName.trim(), secs: [] }).secs.push(r.seconds);
      });
      var when = new Date(s.date).getTime();
      if (isNaN(when)) return;
      Object.keys(per).forEach(function (k) {
        var p = per[k];
        var e = map[k] = map[k] || { key: k, name: p.name, pts: [] };
        e.name = p.name;
        e.pts.push({
          t: when, secs: p.secs,
          avg: p.secs.reduce(function (a, b) { return a + b; }, 0) / p.secs.length,
          min: Math.min.apply(null, p.secs), max: Math.max.apply(null, p.secs)
        });
      });
    });
    var list = Object.keys(map).map(function (k) { map[k].pts.sort(function (a, b) { return a.t - b.t; }); return map[k]; });
    list.sort(function (a, b) { return b.pts.length - a.pts.length || (a.name < b.name ? -1 : 1); });
    return list;
  }

  function svg(tag, attrs) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) el.appendChild(arguments[i]);
    return el;
  }

  function progress() {
    var wrap = h('div', { class: 'prog' });
    var all = collect();
    if (!all.length) { wrap.appendChild(h('p', { class: 'muted', text: t('Nessun dato da mostrare.') })); return wrap; }
    if (!view.ex || !all.some(function (e) { return e.key === view.ex; })) view.ex = all[0].key;
    var ex = all.filter(function (e) { return e.key === view.ex; })[0];
    if (view.pt < 0 || view.pt >= ex.pts.length) view.pt = ex.pts.length - 1;

    var sel = h('select', { class: 'name-field', 'aria-label': t('Esercizio') });
    all.forEach(function (e) {
      sel.appendChild(h('option', { value: e.key, text: e.name + ' (' + e.pts.length + ')' }));
    });
    sel.value = view.ex;
    sel.addEventListener('change', function () {
      view.ex = sel.value; view.pt = -1;
      var host = wrap.parentNode;
      var fresh = progress();
      host.replaceChild(fresh, wrap);
      var s2 = fresh.querySelector('select'); if (s2) s2.focus();
    });
    wrap.appendChild(h('label', { class: 'field-label', text: t('Esercizio') }));
    wrap.appendChild(sel);

    var chartBox = h('div', { class: 'chart' });
    var caption = h('div', { class: 'chart-cap', 'aria-live': 'polite' });
    wrap.appendChild(chartBox);
    wrap.appendChild(caption);
    drawChart(chartBox, caption, ex);

    var f = ex.pts[0], l = ex.pts[ex.pts.length - 1];
    if (ex.pts.length > 1) {
      var diff = Math.round(l.avg) - Math.round(f.avg);
      wrap.appendChild(h('p', { class: 'muted', text: t('Media per allenamento: prima {a} s, ultima {b} s ({d}).', { a: Math.round(f.avg), b: Math.round(l.avg), d: (diff > 0 ? '+' : '') + diff + ' s' }) }));
    } else {
      wrap.appendChild(h('p', { class: 'muted', text: t('Servono almeno due allenamenti con questo esercizio per vedere l\u2019andamento.') }));
    }
    wrap.appendChild(h('p', { class: 'muted', text: t('Ogni punto è la media dei set di quell\u2019allenamento; la linea verticale va dal set più corto al più lungo. La fascia verde è l\u2019obiettivo, 30\u201360 s.') }));
    return wrap;
  }

  function drawChart(box, caption, ex) {
    var W = 340, H = 220, L = 34, R = 14, T = 14, B = 30;
    var pw = W - L - R, ph = H - T - B;
    var pts = ex.pts;
    var t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    function X(tm) { return L + (t1 === t0 ? pw / 2 : (tm - t0) / (t1 - t0) * pw); }
    function Y(v) { return T + ph - (Math.max(0, Math.min(60, v)) / 60) * ph; }

    var g = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart-svg', role: 'img',
      'aria-label': t('Grafico dei secondi raggiunti per {nome}', { nome: ex.name }) });
    g.appendChild(svg('rect', { x: L, y: Y(60), width: pw, height: Y(30) - Y(60), class: 'zone' }));
    [0, 30, 60].forEach(function (v) {
      g.appendChild(svg('line', { x1: L, x2: L + pw, y1: Y(v), y2: Y(v), class: 'grid' }));
      var tx = svg('text', { x: L - 6, y: Y(v) + 4, class: 'ax', 'text-anchor': 'end' }); tx.textContent = v;
      g.appendChild(tx);
    });
    function shortDate(tm) { return new Date(tm).toLocaleDateString(I.locale(), { day: 'numeric', month: 'short' }); }
    var a = svg('text', { x: L, y: H - 8, class: 'ax', 'text-anchor': 'start' }); a.textContent = shortDate(t0); g.appendChild(a);
    if (pts.length > 1) { var b = svg('text', { x: L + pw, y: H - 8, class: 'ax', 'text-anchor': 'end' }); b.textContent = shortDate(t1); g.appendChild(b); }

    if (pts.length > 1) {
      g.appendChild(svg('polyline', { class: 'line', points: pts.map(function (p) { return X(p.t).toFixed(1) + ',' + Y(p.avg).toFixed(1); }).join(' ') }));
    }
    var dots = [];
    pts.forEach(function (p, i) {
      var x = X(p.t);
      g.appendChild(svg('line', { x1: x, x2: x, y1: Y(p.min), y2: Y(p.max), class: 'range' }));
      var dot = svg('circle', { cx: x, cy: Y(p.avg), r: 5.5, class: 'pt' + (i === view.pt ? ' on' : '') });
      var hit = svg('circle', { cx: x, cy: Y(p.avg), r: 16, class: 'hit', tabindex: '0', role: 'button',
        'aria-label': shortDate(p.t) + ': ' + Math.round(p.avg) + ' s' });
      function pick() {
        view.pt = i;
        dots.forEach(function (d, j) { d.setAttribute('class', 'pt' + (j === i ? ' on' : '')); });
        paintCap(caption, ex, i);
      }
      hit.addEventListener('click', pick);
      hit.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      dots.push(dot);
      g.appendChild(dot); g.appendChild(hit);
    });
    box.appendChild(g);
    paintCap(caption, ex, view.pt);
  }

  function paintCap(cap, ex, i) {
    var p = ex.pts[i];
    cap.textContent = new Date(p.t).toLocaleDateString(I.locale(), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) +
      ' \u00b7 ' + p.secs.map(function (x) { return x + ' s'; }).join(', ') + ' \u00b7 ' + t('media {n} s', { n: Math.round(p.avg) });
  }

  UI.views.history = { render: render };
})(window);

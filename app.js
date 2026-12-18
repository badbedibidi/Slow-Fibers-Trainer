/* Interfaccia: home, crea allenamento, timer. Impostazioni e storico sono in file separati. */
(function () {
  'use strict';

  var S = window.Sched, St = window.Store, Snd = window.Sound, UI = window.UI, I = window.I18n;
  var t = I.t;
  var h = UI.h, $ = UI.$, icon = UI.icon, clone = UI.clone, hue = UI.hue, pluralSet = UI.pluralSet, fmtDate = UI.fmtDate;
  var toast = UI.toast, openSheet = UI.openSheet, closeSheet = UI.closeSheet;
  var PREP_S = 15;
  var VIEWS = ['home', 'create', 'timer', 'settings', 'history'];

  var state = { view: 'home', expandedId: null, draft: null, ui: null, run: null, tui: null };

  /* ---------- navigazione ---------- */
  function showView(name) {
    VIEWS.forEach(function (n) { $('#view-' + n).hidden = (n !== name); });
    state.view = name;
    window.scrollTo(0, 0);
  }

  function navigate(name) {
    history.pushState({ v: name }, '');
    showView(name);
  }

  /* Apre una schermata secondaria (impostazioni, storico). */
  function openView(name, opts) {
    UI.views[name].render($('#view-' + name), opts);
    navigate(name);
  }

  function goHome() {
    showView('home');
    renderHome();
  }

  window.addEventListener('popstate', function () {
    closeSheet();
    if (state.view === 'timer') {
      if (state.run && isActive(state.run)) {
        history.pushState({ v: 'timer' }, '');
        askExit();
        return;
      }
      endRun();
      goHome();
      return;
    }
    if (state.view === 'create') {
      if (state.draft && state.draft.dirty) {
        history.pushState({ v: 'create' }, '');
        openSheet({
          title: t('Uscire senza salvare?'),
          body: h('p', { text: t('Le modifiche a questo allenamento andranno perse.') }),
          actions: [
            { label: t('Continua a modificare'), kind: 'primary' },
            { label: t('Esci senza salvare'), kind: 'danger', onClick: function () { state.draft.dirty = false; history.back(); } }
          ]
        });
        return;
      }
      goHome();
      return;
    }
    goHome();
  });

  /* =====================================================================
     HOME
     ===================================================================== */
  function renderHome() {
    var root = $('#view-home');
    root.replaceChildren();
    var db = St.get();

    root.appendChild(h('header', { class: 'topbar' },
      h('h1', { text: t('Allenamenti') }),
      h('button', { class: 'iconbtn', id: 'btn-history', 'aria-label': t('Storico'), onclick: function () { openView('history'); } }, icon('calendar')),
      h('button', { class: 'iconbtn', id: 'btn-settings', 'aria-label': t('Impostazioni'), onclick: function () { openView('settings'); } }, icon('gear'))
    ));

    if (!St.isPersistent()) {
      root.appendChild(h('div', { class: 'note', text: t('Questo browser non permette di salvare i dati: gli allenamenti restano solo finché la pagina è aperta. Esporta un backup prima di chiudere.') }));
    }

    var list = h('div', { class: 'list' });
    if (!db.workouts.length) {
      list.appendChild(h('div', { class: 'empty' },
        h('p', { class: 'big', text: t('Nessun allenamento') }),
        h('p', { text: t('Tocca il pulsante + in basso a destra per crearne uno.') })
      ));
    }
    db.workouts.forEach(function (w) { list.appendChild(workoutCard(w)); });
    root.appendChild(list);
    root.appendChild(h('button', { class: 'fab', 'aria-label': t('Crea nuovo allenamento'), onclick: function () { openCreate(null); } }, icon('plus')));
  }

  function workoutCard(w) {
    var open = state.expandedId === w.id;
    var sched = S.build(w);
    var totalSets = w.exercises.reduce(function (a, e) { return a + e.sets; }, 0);
    var meta = (w.exercises.length === 1 ? t('1 esercizio') : t('{n} esercizi', { n: w.exercises.length })) + ' · ' + pluralSet(totalSets) +
      ' · ' + t('stesso esercizio ogni {n} min', { n: w.restMin }) + ' · ~' + S.durationLabel(sched.totalS);

    var head = h('button', {
      class: 'card-head', 'aria-expanded': String(open),
      onclick: function () { state.expandedId = open ? null : w.id; renderHome(); }
    },
      h('div', { class: 'card-info' },
        h('div', { class: 'card-name', text: w.name }),
        h('div', { class: 'card-meta', text: meta })
      ),
      h('div', { class: 'badge', 'aria-label': t('Allenamento {tipo}', { tipo: w.type }), text: w.type })
    );

    var card = h('article', { class: 'card' }, head);
    if (open) {
      var sessions = St.sessionsOf(w.id);
      var body = h('div', { class: 'card-body' });
      if (sessions.length) {
        var last = sessions[0];
        var avg = last.results.length ? Math.round(last.results.reduce(function (a, r) { return a + r.seconds; }, 0) / last.results.length) : 0;
        body.appendChild(h('div', { class: 'card-last', text: t('Ultima volta: {data} · {set} · media {n} s', { data: fmtDate(last.date), set: pluralSet(last.results.length), n: avg }) + (last.completed ? '' : ' ' + t('(interrotto)')) }));
      }
      body.appendChild(h('button', { class: 'btn primary', onclick: function () { startWorkout(w.id); } }, icon('play'), t('Play')));
      body.appendChild(h('div', { class: 'row' },
        sessions.length ? h('button', { class: 'btn small ghost', text: t('Storico'), onclick: function () { openView('history', { workoutId: w.id }); } }) : null,
        h('button', { class: 'btn small ghost', text: t('Modifica'), onclick: function () { openCreate(w); } }),
        h('button', { class: 'btn small danger', text: t('Elimina'), onclick: function () { askDelete(w); } })
      ));
      card.appendChild(body);
    }
    return card;
  }

  function askDelete(w) {
    openSheet({
      title: t('Eliminare "{nome}"?', { nome: w.name }),
      body: h('p', { text: t('Gli allenamenti già svolti restano nello storico.') }),
      actions: [
        { label: t('Elimina'), kind: 'danger', onClick: function () {
          St.deleteWorkout(w.id);
          state.expandedId = null;
          renderHome();
          toast(t('Allenamento eliminato'));
        } },
        { label: t('Annulla') }
      ]
    });
  }

  /* =====================================================================
     CREA / MODIFICA ALLENAMENTO
     ===================================================================== */
  function newEx(name, sets) { return { id: St.uid(), name: name, sets: sets }; }

  function openCreate(w) {
    var d = w ? clone(w) : { id: null, name: '', type: 'A', restMin: 10, exercises: [newEx(t('Esercizio {n}', { n: 1 }), 5)] };
    d.isNew = !w;
    d.dirty = false;
    state.draft = d;
    buildCreate();
    navigate('create');
  }

  function touch() { state.draft.dirty = true; }

  function buildCreate() {
    var d = state.draft, root = $('#view-create'), ui = {};
    state.ui = ui;
    root.replaceChildren();

    root.appendChild(h('header', { class: 'topbar' },
      h('button', { class: 'iconbtn', 'aria-label': t('Indietro'), onclick: function () { history.back(); } }, icon('back')),
      h('h1', { text: d.isNew ? t('Nuovo allenamento') : t('Modifica allenamento') })
    ));

    ui.abA = h('button', { class: 'ab-btn a', 'aria-label': t('Allenamento di tipo A'), text: 'A', onclick: function () { setType('A'); } });
    ui.abB = h('button', { class: 'ab-btn b', 'aria-label': t('Allenamento di tipo B'), text: 'B', onclick: function () { setType('B'); } });
    ui.hint = h('p', { class: 'ab-hint' });
    root.appendChild(h('section', { class: 'sec' }, h('div', { class: 'ab-stage' }, ui.abA, ui.abB), ui.hint));

    ui.restVal = h('span', { class: 'val' });
    ui.restSlot = h('div');
    root.appendChild(h('section', { class: 'sec' }, h('h2', null, t('Stesso esercizio ogni') + ' ', ui.restVal), ui.restSlot));

    ui.tl = h('div', { class: 'tl' });
    ui.list = h('div', { class: 'exlist' });
    root.appendChild(h('section', { class: 'struct-sec' },
      h('h2', { text: t('Struttura dell\u2019allenamento') }),
      h('div', { class: 'struct' }, ui.tl, h('div', { class: 'divider' }), ui.list)
    ));

    ui.info = h('p', { class: 'info' });
    ui.warn = h('div', { class: 'warn', role: 'alert', hidden: true });
    root.appendChild(ui.info);
    root.appendChild(ui.warn);

    ui.name = h('input', {
      class: 'name-field', id: 'wname', type: 'text', maxlength: '60', autocomplete: 'off',
      placeholder: t('Nome dell\u2019allenamento'), value: d.name
    });
    ui.name.addEventListener('input', function () {
      d.name = ui.name.value; touch(); ui.name.classList.remove('invalid');
    });
    root.appendChild(h('section', { class: 'save-sec' }, h('label', { for: 'wname', text: t('Nome dell\u2019allenamento') }), ui.name));

    ui.save = h('button', { class: 'btn primary', text: t('Salva allenamento'), onclick: saveDraft });
    root.appendChild(h('div', { class: 'savebar' }, ui.save));

    buildSliders();
    refreshCreate();
  }

  function slider(o) {
    var n = o.max - o.min + 1;
    var inner = h('div', { class: 'slider-inner' }, h('div', { class: 'slider-line' }));
    for (var i = 0; i < n; i++) {
      inner.appendChild(h('i', { class: 'tick' + (i === 0 || i === n - 1 ? ' end' : ''), style: '--i:' + i + ';--n:' + n }));
    }
    var input = h('input', { type: 'range', min: String(o.min), max: String(o.max), step: '1', value: String(o.value), 'aria-label': o.label });
    input.addEventListener('input', function () { o.onInput(Number(input.value)); });
    return h('div', { class: 'slider' },
      h('div', { class: 'slider-ends' }, h('span', { text: o.min }), h('span', { text: o.max })),
      h('div', { class: 'slider-track' }, inner, input)
    );
  }

  function buildSliders() {
    var d = state.draft, ui = state.ui;
    ui.restSlot.replaceChildren(slider({
      min: S.REST_MIN, max: S.REST_MAX, value: d.restMin, label: t('Ogni quanti minuti si ripete lo stesso esercizio'),
      onInput: function (v) { d.restMin = v; touch(); refreshCreate(); }
    }));
  }

  function setType(ty) {
    var d = state.draft;
    if (d.type === ty) return;
    d.type = ty;
    var lim = S.limits(ty);
    d.exercises.forEach(function (e) { e.sets = S.clamp(e.sets, lim.min, lim.max); });
    touch();
    buildSliders();
    refreshCreate();
  }

  function refreshCreate() {
    var d = state.draft, ui = state.ui, lim = S.limits(d.type);
    ui.abA.setAttribute('aria-pressed', String(d.type === 'A'));
    ui.abB.setAttribute('aria-pressed', String(d.type === 'B'));
    ui.hint.textContent = t('Allenamento {tipo}: ogni esercizio fa da {min} a {max} set', { tipo: d.type, min: lim.min, max: lim.max });
    ui.restVal.textContent = d.restMin + ' min';
    renderTimeline();
    renderList();

    var sched = S.build(d);
    var probs = S.problems(d);
    var N = d.exercises.length;
    ui.info.textContent = t('Durata totale circa {d} · {n} set', { d: S.durationLabel(sched.totalS), n: sched.count }) +
      (N > 1 ? ' · ' + t('riposo attivo fra gli esercizi {r}', { r: S.restLabel(S.slotRestS(d)) }) : '');
    ui.warn.hidden = probs.length === 0;
    ui.warn.textContent = probs.join(' ');
    ui.save.disabled = probs.length > 0;
  }

  function renderTimeline() {
    var d = state.draft, tl = state.ui.tl;
    var sched = S.build(d), br = S.brackets(sched);
    tl.replaceChildren();
    tl.style.setProperty('--rows', String(sched.rows));
    sched.events.forEach(function (ev) {
      var ex = d.exercises[ev.ex];
      tl.appendChild(h('button', {
        class: 'ev', style: '--h:' + hue(ev.ex) + ';--r:' + ev.row,
        'aria-label': t('{nome}, set {n} di {tot}', { nome: ex.name, n: ev.setNo, tot: ev.setsTot }),
        onclick: function () { openExercise(ev.ex, true); }
      }, h('span', { text: ex.name })));
    });
    br.left.forEach(function (b) {
      var st = '--from:' + b.from + ';--to:' + b.to;
      tl.appendChild(h('div', { class: 'br l', style: st }));
      tl.appendChild(h('div', { class: 'lb l', style: st, text: S.restLabel(b.s) }));
    });
    br.right.forEach(function (b) {
      var st = '--from:' + b.from + ';--to:' + b.to;
      tl.appendChild(h('div', { class: 'br r', style: st }));
      tl.appendChild(h('div', { class: 'lb r', style: st, text: S.restLabel(b.s) }));
    });
  }

  function renderList() {
    var d = state.draft, list = state.ui.list;
    list.replaceChildren();
    d.exercises.forEach(function (ex, i) {
      list.appendChild(h('div', { class: 'exrow', style: '--h:' + hue(i) },
        h('button', { class: 'setbox', 'aria-label': t('Set di {nome}: {n}. Tocca per cambiare', { nome: ex.name, n: ex.sets }), text: t('{n} set', { n: ex.sets }), onclick: function () { openExercise(i, false); } }),
        h('button', { class: 'expill', 'aria-label': t('Rinomina {nome}', { nome: ex.name }), text: ex.name, onclick: function () { openExercise(i, true); } })
      ));
    });
    list.appendChild(h('button', { class: 'addex', 'aria-label': t('Aggiungi esercizio'), onclick: addExercise }, icon('plus')));
  }

  function addExercise() {
    var d = state.draft, lim = S.limits(d.type), max = S.maxExercises(d.restMin);
    if (d.exercises.length >= max) {
      toast(t('Con lo stesso esercizio ogni {n} min puoi inserire al massimo {max} esercizi (riposo attivo minimo {s} s).', { n: d.restMin, max: max, s: S.MIN_GAP_S }));
      return;
    }
    var k = 1;
    while (d.exercises.some(function (e) { return e.name === t('Esercizio {n}', { n: k }); })) k++;
    d.exercises.push(newEx(t('Esercizio {n}', { n: k }), S.clamp(d.exercises[0].sets, lim.min, lim.max)));
    touch();
    refreshCreate();
  }

  function openExercise(i, focusName) {
    var d = state.draft, ex = d.exercises[i], lim = S.limits(d.type);
    var nameIn = h('input', { class: 'name-field', type: 'text', maxlength: '40', value: ex.name, 'aria-label': t('Nome esercizio'), autocomplete: 'off' });
    nameIn.addEventListener('input', function () { ex.name = nameIn.value; touch(); renderTimeline(); renderList(); });

    var num = h('div', { class: 'num' });
    var dec = h('button', { 'aria-label': t('Un set in meno'), text: '\u2212', onclick: function () { step(-1); } });
    var inc = h('button', { 'aria-label': t('Un set in più'), text: '+', onclick: function () { step(1); } });
    function paintNum() {
      num.replaceChildren(String(ex.sets), h('small', { text: t('SET') }));
      dec.disabled = ex.sets <= lim.min;
      inc.disabled = ex.sets >= lim.max;
    }
    function step(dx) {
      var v = S.clamp(ex.sets + dx, lim.min, lim.max);
      if (v === ex.sets) return;
      ex.sets = v; touch(); paintNum(); refreshCreate();
    }
    paintNum();

    openSheet({
      title: t('Esercizio {n}', { n: i + 1 }),
      body: [
        h('label', { class: 'field-label', text: t('Nome') }), nameIn,
        h('label', { class: 'field-label', text: t('Set (da {min} a {max} per l\u2019allenamento {tipo})', { min: lim.min, max: lim.max, tipo: d.type }) }),
        h('div', { class: 'stepper' }, dec, num, inc)
      ],
      actions: [
        { label: t('Fatto'), kind: 'primary' },
        d.exercises.length > 1 ? { label: t('Elimina esercizio'), kind: 'danger', onClick: function () {
          d.exercises.splice(d.exercises.indexOf(ex), 1);
          touch(); refreshCreate();
        } } : null
      ],
      onClose: function () {
        var at = d.exercises.indexOf(ex);
        if (at >= 0 && !ex.name.trim()) { ex.name = t('Esercizio {n}', { n: at + 1 }); }
        if (state.view === 'create') refreshCreate();
      }
    });
    if (focusName) { nameIn.focus(); try { nameIn.select(); } catch (e) {} }
  }

  function saveDraft() {
    var d = state.draft, ui = state.ui;
    d.name = (d.name || '').trim();
    if (!d.name) {
      toast(t('Dai un nome all\u2019allenamento'));
      ui.name.classList.add('invalid');
      ui.name.scrollIntoView({ block: 'center', behavior: 'smooth' });
      ui.name.focus();
      return;
    }
    var probs = S.problems(d);
    if (probs.length) { toast(probs[0]); return; }
    var clean = {
      id: d.id || St.uid(), name: d.name, type: d.type, restMin: d.restMin,
      exercises: d.exercises.map(function (e, i) { return { id: e.id, name: (e.name || '').trim() || t('Esercizio {n}', { n: i + 1 }), sets: e.sets }; })
    };
    var ok = St.saveWorkout(clean);
    d.dirty = false;
    state.expandedId = clean.id;
    toast(ok ? t('Allenamento salvato') : t('Salvato solo finché la pagina è aperta: il browser non permette di salvare. Esporta un backup.'));
    history.back();
  }

  /* =====================================================================
     TIMER
     ===================================================================== */
  function isActive(run) { return run.phase === 'prep' || run.phase === 'work' || run.phase === 'rest'; }

  function startWorkout(id) {
    var w = St.get().workouts.filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    var sched = S.build(w);
    state.run = {
      w: clone(w), sched: sched, idx: -1, phase: 'ready', t0: 0, durMs: 0, fired: {},
      results: [], iv: null, cues: [], saved: false
    };
    buildTimer();
    navigate('timer');
    setPhase('ready');
  }

  function buildTimer() {
    var run = state.run, root = $('#view-timer'), tu = {};
    state.tui = tu;
    root.replaceChildren();
    tu.count = h('div', { class: 't-count' });
    tu.exit = h('button', { class: 'btn ghost', 'aria-label': t('Esci dall\u2019allenamento'), onclick: onExitTap }, icon('x'), t('Esci'));
    root.appendChild(h('div', { class: 't-top' }, tu.exit, h('div', { class: 't-title', text: run.w.name + ' · ' + run.w.type }), tu.count));

    tu.phase = h('div', { class: 't-phase' });
    tu.ex = h('div', { class: 't-ex' });
    tu.num = h('div', { class: 't-num', 'aria-live': 'off' });
    tu.unit = h('div', { class: 't-unit' });
    tu.fill = h('div', { class: 'fill' });
    tu.bar = h('div', { class: 't-bar' }, h('div', { class: 'zone' }), tu.fill, h('div', { class: 'mid' }));
    tu.scale = h('div', { class: 't-scale' }, h('span', { text: '0' }), h('span', { text: '30 s' }), h('span', { text: '60 s' }));
    tu.sub = h('div', { class: 't-sub' });
    tu.main = h('div', { class: 't-main' }, tu.phase, tu.ex, tu.num, tu.unit, h('div', { class: 't-barwrap' }, tu.bar, tu.scale), tu.sub);
    tu.actions = h('div', { class: 't-actions' });
    root.appendChild(tu.main);
    root.appendChild(tu.actions);
  }

  function onExitTap() {
    var run = state.run;
    if (run && isActive(run)) askExit(); else history.back();
  }

  function askExit() {
    var run = state.run;
    var has = !!(run && run.results.length);
    openSheet({
      title: t('Interrompere l\u2019allenamento?'),
      body: h('p', { text: has
        ? t('Hai già fatto {set}. Puoi salvarli nello storico oppure scartarli.', { set: pluralSet(run.results.length) })
        : t('Non hai ancora completato nessun set.') }),
      actions: [
        { label: t('Continua'), kind: 'primary' },
        has ? { label: t('Interrompi e salva i set fatti'), kind: 'ghost', onClick: function () { abortRun(true); } } : null,
        { label: has ? t('Interrompi senza salvare') : t('Interrompi'), kind: 'danger', onClick: function () { abortRun(false); } }
      ]
    });
  }

  function saveSession(completed) {
    var run = state.run;
    if (!run || run.saved || !run.results.length) return;
    run.saved = true;
    var sess = {
      id: St.uid(), workoutId: run.w.id, workoutName: run.w.name,
      date: new Date().toISOString(), completed: completed, results: run.results.slice(),
      type: run.w.type, restMin: run.w.restMin,
      exercises: run.w.exercises.map(function (e) { return { name: e.name, sets: e.sets }; })
    };
    if (run.startedAt) sess.startedAt = run.startedAt;
    St.addSession(sess);
  }

  function stopLoop() {
    var run = state.run;
    if (!run) return;
    if (run.iv) { clearInterval(run.iv); run.iv = null; }
    (run.cues || []).forEach(function (id) { clearTimeout(id); });
    run.cues = [];
  }

  /* Programma una funzione per un istante preciso (performance.now). Con useLead parte in anticipo
     della latenza misurata della voce. Se manca molto, si riprogramma poco prima per usare l'ultima misura. */
  function armAt(store, fireAt, useLead, fn) {
    var wait = fireAt - (useLead ? Snd.leadMs() : 0) - performance.now();
    var id;
    if (wait > 1500) id = setTimeout(function () { armAt(store, fireAt, useLead, fn); }, wait - 1000);
    else id = setTimeout(fn, Math.max(0, wait));
    store.push(id);
  }

  var flashTimer = null;
  function flash(kind) {
    var v = $('#view-timer');
    if (!v) return;
    v.classList.remove('flash-short', 'flash-long');
    void v.offsetWidth;
    v.classList.add('flash-' + kind);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { v.classList.remove('flash-short', 'flash-long'); }, 700);
  }

  /* bip + lampo a schermo + vibrazione (dove il telefono la supporta) */
  function beep(kind) {
    if (kind === 'long') { Snd.longBeep(); Snd.vibrate(300); flash('long'); }
    else { Snd.midBeep(); Snd.vibrate(200); flash('short'); }
  }

  function scheduleCountdown(run) {
    var total = run.durMs / 1000;
    [60, 30, 10, 5, 4, 3, 2, 1].forEach(function (s) {
      if (s >= total) return;
      armAt(run.cues, run.t0 + run.durMs - s * 1000, true, function () { if (state.run === run) Snd.countdown(s); });
    });
  }

  function endRun() {
    stopLoop();
    Snd.release();
    Snd.cancelSpeech();
    state.run = null;
  }

  function abortRun(save) {
    if (save) saveSession(false);
    endRun();
    history.back();
  }

  function setPhase(p, durS) {
    var run = state.run;
    stopLoop();
    run.phase = p;
    run.t0 = performance.now();
    run.durMs = (durS || 0) * 1000;
    run.fired = {};
    renderPhase();
    if (p === 'prep' || p === 'rest') {
      scheduleCountdown(run);
      // inizio del set successivo esattamente a fine conto alla rovescia
      armAt(run.cues, run.t0 + run.durMs, false, function () {
        if (state.run === run && run.phase === p) startWork(p === 'prep' ? 0 : run.idx + 1);
      });
    }
    if (p === 'prep' || p === 'work' || p === 'rest') {
      tick();
      if (state.run === run && isActive(run)) run.iv = setInterval(tick, 50);
    }
  }

  function begin() {
    Snd.unlock();            // deve stare dentro il tocco dell'utente
    Snd.keepAwake();
    state.run.startedAt = new Date().toISOString();
    setPhase('prep', PREP_S);
  }

  function startWork(i) {
    var run = state.run;
    stopLoop();
    run.idx = i;
    run.phase = 'work';
    run.t0 = performance.now();
    run.fired = {};
    beep('long');
    renderPhase();
    // bip breve a 30 s e fine set a 60 s, puntuali
    armAt(run.cues, run.t0 + 30000, false, function () { if (state.run === run) halfBeep(run, i); });
    armAt(run.cues, run.t0 + S.WORK_S * 1000, false, function () {
      if (state.run === run && run.phase === 'work' && run.idx === i) finishWork(S.WORK_S, true);
    });
    tick();
    if (state.run === run) run.iv = setInterval(tick, 50);
  }

  function halfBeep(run, i) {
    if (run.phase !== 'work' || run.idx !== i || run.fired.half) return;
    run.fired.half = true;
    beep('mid');
  }

  function finishWork(sec, byTime) {
    var run = state.run;
    var ev = run.sched.events[run.idx];
    var ex = run.w.exercises[ev.ex];
    stopLoop();
    if (byTime) beep('long'); else Snd.vibrate(120);
    run.results.push({ ex: ev.ex, exName: ex.name, setNo: ev.setNo, seconds: sec });
    if (run.idx >= run.sched.events.length - 1) { finishRun(); return; }
    var next = run.sched.events[run.idx + 1];
    run.extraS = S.WORK_S - sec;
    setPhase('rest', next.restBeforeS + run.extraS);
  }

  function finishRun() {
    var run = state.run;
    stopLoop();
    Snd.release();
    run.phase = 'done';
    saveSession(true);
    renderDone();
  }

  function onCedimento() {
    var run = state.run;
    if (!run || run.phase !== 'work') return;
    var sec = Math.min(S.WORK_S, Math.floor((performance.now() - run.t0) / 1000));
    finishWork(sec, false);
  }

  function tick() {
    var run = state.run, tu = state.tui;
    if (!run || !t) return;
    var el = performance.now() - run.t0, rem, sec;
    if (run.phase === 'prep') {
      rem = run.durMs - el;
      if (rem <= 0) { startWork(0); return; }
      sec = Math.ceil(rem / 1000);
      tu.num.textContent = String(sec);
      tu.fill.style.width = Math.min(100, el / run.durMs * 100) + '%';
    } else if (run.phase === 'rest') {
      rem = run.durMs - el;
      if (rem <= 0) { startWork(run.idx + 1); return; }
      sec = Math.ceil(rem / 1000);
      tu.num.textContent = S.clock(sec);
      tu.fill.style.width = Math.min(100, el / run.durMs * 100) + '%';
    } else if (run.phase === 'work') {
      if (el >= S.WORK_S * 1000) { finishWork(S.WORK_S, true); return; }
      if (el >= 30000) halfBeep(run, run.idx);
      tu.num.textContent = String(Math.floor(el / 1000));
      tu.fill.style.width = (el / (S.WORK_S * 1000) * 100) + '%';
    }
  }

  function exLabel(ev, w) {
    return t('{nome} · set {n}/{tot}', { nome: w.exercises[ev.ex].name, n: ev.setNo, tot: ev.setsTot });
  }

  function renderPhase() {
    var run = state.run, tu = state.tui, ev = run.sched.events;
    var p = run.phase, cur, next;
    tu.main.hidden = false;
    tu.phase.className = 't-phase ' + p;
    tu.bar.className = 't-bar' + (p === 'work' ? ' zoned work' : (p === 'rest' ? ' rest' : ''));
    tu.scale.style.visibility = p === 'work' ? 'visible' : 'hidden';
    tu.fill.style.width = '0%';
    tu.actions.replaceChildren();
    tu.exit.hidden = false;
    tu.num.className = 't-num' + (p === 'rest' ? ' clock' : '');
    tu.unit.textContent = '';

    if (p === 'ready') {
      cur = ev[0];
      tu.phase.textContent = t('Pronto');
      tu.ex.textContent = exLabel(cur, run.w);
      tu.ex.style.setProperty('--h', hue(cur.ex));
      tu.num.textContent = String(PREP_S);
      tu.unit.textContent = t('secondi per metterti in posizione');
      tu.count.textContent = t('{n} set', { n: run.sched.count });
      tu.sub.textContent = t('Durata totale circa {d}.', { d: S.durationLabel(run.sched.totalS) });
      tu.actions.appendChild(h('button', { class: 'btn primary', text: t('Avvia'), onclick: begin }));
    } else if (p === 'prep') {
      cur = ev[0];
      tu.phase.textContent = t('Mettiti in posizione');
      tu.ex.textContent = exLabel(cur, run.w);
      tu.ex.style.setProperty('--h', hue(cur.ex));
      tu.unit.textContent = t('secondi all\u2019inizio');
      tu.count.textContent = t('Set {n}/{tot}', { n: 1, tot: run.sched.count });
      tu.sub.textContent = t('Si parte con un bip lungo.');
    } else if (p === 'work') {
      cur = ev[run.idx];
      tu.phase.textContent = t('In corso');
      tu.ex.textContent = exLabel(cur, run.w);
      tu.ex.style.setProperty('--h', hue(cur.ex));
      tu.unit.textContent = t('secondi');
      tu.count.textContent = t('Set {n}/{tot}', { n: run.idx + 1, tot: run.sched.count });
      tu.sub.textContent = t('Bip breve a 30 s, bip lungo a 60 s. Tocca Cedimento quando non riesci a continuare.');
      tu.actions.appendChild(h('button', { class: 'btn red', text: t('Cedimento'), onclick: onCedimento }));
    } else if (p === 'rest') {
      next = ev[run.idx + 1];
      tu.phase.textContent = t('Riposo attivo');
      tu.ex.textContent = t('Prossimo: {x}', { x: exLabel(next, run.w) });
      tu.ex.style.setProperty('--h', hue(next.ex));
      tu.unit.textContent = t('minuti : secondi');
      tu.count.textContent = t('Set {n}/{tot}', { n: run.idx + 2, tot: run.sched.count });
      tu.sub.textContent = run.extraS > 0
        ? t('Cedimento a {a} s: {b} s in più aggiunti al riposo.', { a: S.WORK_S - run.extraS, b: run.extraS })
        : t('Set completo da 60 s.');
    }
  }

  function renderDone() {
    var run = state.run, tu = state.tui;
    tu.main.hidden = true;
    tu.actions.replaceChildren();
    var old = document.getElementById('sum');
    if (old) old.remove();

    var byEx = {}, order = [];
    run.results.forEach(function (r) {
      if (!byEx[r.ex]) { byEx[r.ex] = { name: r.exName, list: [] }; order.push(r.ex); }
      byEx[r.ex].list.push(r.seconds);
    });
    var sum = h('div', { class: 'sum', id: 'sum' },
      h('h2', { text: t('Allenamento completato') }),
      h('p', { class: 'sub', text: run.w.name + ' · ' + pluralSet(run.results.length) })
    );
    order.forEach(function (k) {
      var chips = h('div', { class: 'chips' });
      byEx[k].list.forEach(function (sec) { chips.appendChild(h('span', { class: 'chip ' + (sec >= 30 ? 'in' : 'low'), text: sec + ' s' })); });
      sum.appendChild(h('div', { class: 'sumrow' }, h('span', { class: 't-ex', style: '--h:' + hue(k), text: byEx[k].name }), chips));
    });
    sum.appendChild(h('p', { class: 'legend', text: t('Verde: cedimento fra 30 e 60 s. Arancione: sotto i 30 s. I risultati sono nello storico.') }));
    $('#view-timer').insertBefore(sum, tu.actions);
    tu.count.textContent = t('Fine');
    tu.exit.hidden = true;
    tu.actions.appendChild(h('button', { class: 'btn primary', text: t('Chiudi'), onclick: function () { history.back(); } }));
  }

  /* =====================================================================
     AVVIO
     ===================================================================== */
  function init() {
    St.load();
    history.replaceState({ v: 'home' }, '');
    renderHome();
    showView('home');
    St.requestPersistent();
    try {
      if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register('sw.js').catch(function () { /* offline non disponibile, l'app funziona lo stesso */ });
      }
    } catch (e) { /* alcuni contesti (anteprime in frame isolati) bloccano i service worker */ }
  }

  init();
})();

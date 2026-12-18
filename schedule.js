/* Calcolo dei tempi dell'allenamento. Nessuna dipendenza dal browser: si può provare anche con Node. */
(function (root) {
  'use strict';

  var WORK_S = 60;        // ogni esercizio occupa 1 minuto
  var MIN_GAP_S = 30;     // riposo attivo minimo fra due esercizi diversi
  var REST_MIN = 5;       // minuti minimi fra due set dello stesso esercizio
  var REST_MAX = 10;      // minuti massimi
  var LIMITS = { A: { min: 4, max: 9 }, B: { min: 1, max: 3 } };

  function limits(type) { return LIMITS[type === 'B' ? 'B' : 'A']; }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* Traduzione dei messaggi: usa I18n se c'è (nel browser), altrimenti sostituisce solo i segnaposto. */
  function T(s, vars) {
    if (root.I18n && root.I18n.t) return root.I18n.t(s, vars);
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; }) : s;
  }

  /* Secondi fra l'inizio di un set e l'inizio del set successivo dello stesso esercizio.
     "restMin" è il tempo di pausa fra la FINE di un set e l'INIZIO del successivo (es. 10 min). */
  function periodS(w) { return (w.restMin + 1) * 60; }

  /* Numero massimo di esercizi per cui il riposo attivo resta >= MIN_GAP_S. */
  function maxExercises(restMin) {
    return Math.max(1, Math.floor(((restMin + 1) * 60) / (WORK_S + MIN_GAP_S)));
  }

  /* Riposo attivo (s) fra due esercizi consecutivi se tutti gli esercizi sono presenti nel giro. */
  function slotRestS(w) {
    return periodS(w) / w.exercises.length - WORK_S;
  }

  /* Costruisce la sequenza di tutti i set.
     Giro r (0..max set-1): ogni esercizio che ha ancora set occupa il proprio "slot" k,
     a distanza regolare P/N dall'inizio del giro. Così fra due set dello stesso esercizio
     passano sempre esattamente restMin minuti. */
  function build(w) {
    var N = w.exercises.length;
    var P = periodS(w);
    var maxSets = 0;
    w.exercises.forEach(function (e) { if (e.sets > maxSets) maxSets = e.sets; });
    var events = [];
    for (var r = 0; r < maxSets; r++) {
      for (var k = 0; k < N; k++) {
        if (w.exercises[k].sets > r) {
          events.push({
            n: events.length,
            round: r,
            slot: k,
            ex: k,
            setNo: r + 1,
            setsTot: w.exercises[k].sets,
            row: r * N + k,
            startS: Math.round(r * P + (k * P) / N),
            restBeforeS: 0
          });
        }
      }
    }
    for (var i = 1; i < events.length; i++) {
      events[i].restBeforeS = Math.max(0, events[i].startS - (events[i - 1].startS + WORK_S));
    }
    return {
      events: events,
      periodS: P,
      totalS: events.length ? events[events.length - 1].startS + WORK_S : 0,
      rows: events.length ? events[events.length - 1].row + 1 : 0,
      count: events.length
    };
  }

  /* Parentesi da disegnare nella colonna "struttura":
     - a sinistra: tempo fra set dello stesso esercizio (sempre per il primo esercizio,
       e per gli altri solo quando due set dello stesso esercizio sono consecutivi);
     - a destra: riposo attivo fra due esercizi diversi consecutivi, mostrato solo nel primo
       ciclo (fino alla prima ripetizione del primo esercizio). Nei cicli successivi compare
       soltanto dove il riposo è diverso da quello del primo ciclo (esercizi con set diversi). */
  function brackets(sched) {
    var ev = sched.events, left = [], right = [], i;
    for (i = 0; i < ev.length - 1; i++) {
      var a = ev[i], b = ev[i + 1];
      var gap = b.startS - (a.startS + WORK_S);
      var item = { from: a.row, to: b.row, s: gap, n: b.n };
      if (a.ex === b.ex) left.push(item); else right.push(item);
    }
    // fine del primo ciclo: il secondo set del primo esercizio; se non esiste, l'ultimo evento del giro 0
    var cut = -1;
    for (i = 0; i < ev.length; i++) { if (ev[i].ex === 0 && ev[i].setNo === 2) { cut = ev[i].n; break; } }
    if (cut < 0) { for (i = 0; i < ev.length && ev[i].round === 0; i++) cut = ev[i].n; }
    var ref = right.length ? right[0].s : 0;
    right = right.filter(function (b) { return b.n <= cut || Math.abs(b.s - ref) > 2; });
    var prev = null;
    for (i = 0; i < ev.length; i++) {
      if (ev[i].ex !== 0) continue;
      if (prev && ev[i].n - prev.n > 1) {
        left.push({ from: prev.row, to: ev[i].row, s: ev[i].startS - (prev.startS + WORK_S) });
      }
      prev = ev[i];
    }
    return { left: left, right: right };
  }

  /* Controlli di validità. Restituisce una lista di messaggi (vuota se tutto ok). */
  function problems(w) {
    var out = [];
    var lim = limits(w.type);
    if (!w.exercises || !w.exercises.length) { out.push(T('Serve almeno un esercizio.')); return out; }
    if (w.restMin < REST_MIN || w.restMin > REST_MAX) out.push(T('Lo stesso esercizio si ripete ogni {a}-{b} minuti.', { a: REST_MIN, b: REST_MAX }));
    w.exercises.forEach(function (e) {
      if (e.sets < lim.min || e.sets > lim.max) {
        out.push(T('"{nome}": i set devono essere da {min} a {max} (allenamento {tipo}).', { nome: e.name, min: lim.min, max: lim.max, tipo: w.type }));
      }
    });
    if (w.exercises.length > maxExercises(w.restMin)) {
      out.push(T('Troppi esercizi: se lo stesso esercizio si ripete ogni {n} min, il riposo attivo scende sotto i {s} s. Aumenta i minuti o togli un esercizio.', { n: w.restMin, s: MIN_GAP_S }));
    }
    return out;
  }

  /* ---------- formattazione ---------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* Etichetta di un tempo di riposo in minuti e secondi: "10 min", "4 min 30 s", "45 s".
     Lo spazio non separabile prima di "s" fa andare a capo "4 min" / "30 s" nelle etichette strette. */
  function restLabel(s) {
    s = Math.round(s);
    var m = Math.floor(s / 60), r = s % 60;
    if (!r) return m + ' min';
    if (!m) return r + '\u00a0s';
    return m + ' min ' + r + '\u00a0s';
  }

  function clock(s) {
    s = Math.max(0, Math.round(s));
    return Math.floor(s / 60) + ':' + pad2(s % 60);
  }

  function durationLabel(s) {
    var m = Math.round(s / 60);
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60), mm = m % 60;
    return h + ' h' + (mm ? ' ' + pad2(mm) : '');
  }

  var api = {
    WORK_S: WORK_S, MIN_GAP_S: MIN_GAP_S, REST_MIN: REST_MIN, REST_MAX: REST_MAX, LIMITS: LIMITS,
    limits: limits, clamp: clamp, periodS: periodS, maxExercises: maxExercises, slotRestS: slotRestS,
    build: build, brackets: brackets, problems: problems,
    restLabel: restLabel, clock: clock, durationLabel: durationLabel
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Sched = api;
})(typeof window !== 'undefined' ? window : globalThis);

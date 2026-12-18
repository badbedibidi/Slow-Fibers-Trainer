/* Salvataggio locale (localStorage) + esportazione / importazione JSON. */
(function (root) {
  'use strict';

  var KEY = 'allenamento-corpo-libero.v1';
  var APP_ID = 'allenamento-corpo-libero';
  var MAX_SESSIONS = 300;
  var db = null;
  var canPersist = true;       // false se il browser non lascia scrivere (es. navigazione privata)

  function tr(s) { return root.I18n && root.I18n.t ? root.I18n.t(s) : s; }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function emptyDb() {
    return { app: APP_ID, version: 1, workouts: [], sessions: [], meta: { lastBackup: null } };
  }

  /* Pulisce e valida un oggetto letto da file o da memoria. Lancia Error se non è un backup valido. */
  function sanitize(obj) {
    if (!obj || typeof obj !== 'object' || obj.app !== APP_ID || !Array.isArray(obj.workouts)) {
      throw new Error(tr('Il file non sembra un backup di questa app.'));
    }
    var out = emptyDb();
    obj.workouts.forEach(function (w) {
      if (!w || typeof w !== 'object') return;
      var type = w.type === 'B' ? 'B' : 'A';
      var lim = root.Sched.limits(type);
      var exs = (Array.isArray(w.exercises) ? w.exercises : []).slice(0, 8).map(function (e, i) {
        e = e || {};
        return {
          id: String(e.id || uid()),
          name: String(e.name || ('Esercizio ' + (i + 1))).slice(0, 40),
          sets: root.Sched.clamp(Math.round(Number(e.sets) || lim.min), lim.min, lim.max)
        };
      });
      if (!exs.length) return;
      out.workouts.push({
        id: String(w.id || uid()),
        name: String(w.name || 'Allenamento').slice(0, 60),
        type: type,
        restMin: root.Sched.clamp(Math.round(Number(w.restMin) || 10), root.Sched.REST_MIN, root.Sched.REST_MAX),
        exercises: exs,
        createdAt: Number(w.createdAt) || Date.now(),
        updatedAt: Number(w.updatedAt) || Date.now()
      });
    });
    (Array.isArray(obj.sessions) ? obj.sessions : []).forEach(function (s) {
      if (!s || typeof s !== 'object' || !Array.isArray(s.results)) return;
      var d = new Date(s.date);
      if (isNaN(d.getTime())) return;
      var sess = {
        id: String(s.id || uid()),
        workoutId: String(s.workoutId || ''),
        workoutName: String(s.workoutName || '').slice(0, 60),
        date: d.toISOString(),
        completed: !!s.completed,
        results: s.results.slice(0, 200).map(function (r) {
          r = r || {};
          return {
            ex: Math.max(0, Math.round(Number(r.ex) || 0)),
            exName: String(r.exName || '').slice(0, 40),
            setNo: Math.max(1, Math.round(Number(r.setNo) || 1)),
            seconds: root.Sched.clamp(Math.round(Number(r.seconds) || 0), 0, 60)
          };
        })
      };
      // campi aggiunti nella versione 8: assenti nelle sessioni registrate prima
      if (s.type === 'A' || s.type === 'B') sess.type = s.type;
      var rm = Math.round(Number(s.restMin));
      if (rm >= root.Sched.REST_MIN && rm <= root.Sched.REST_MAX) sess.restMin = rm;
      var sd = new Date(s.startedAt);
      if (s.startedAt && !isNaN(sd.getTime())) sess.startedAt = sd.toISOString();
      if (Array.isArray(s.exercises) && s.exercises.length) {
        sess.exercises = s.exercises.slice(0, 8).map(function (e, i) {
          e = e || {};
          return { name: String(e.name || ('Esercizio ' + (i + 1))).slice(0, 40), sets: Math.max(1, Math.min(9, Math.round(Number(e.sets) || 1))) };
        });
      }
      out.sessions.push(sess);
    });
    out.sessions = out.sessions.slice(-MAX_SESSIONS);
    if (obj.meta && typeof obj.meta.lastBackup === 'string') out.meta.lastBackup = obj.meta.lastBackup;
    return out;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      db = raw ? sanitize(JSON.parse(raw)) : emptyDb();
    } catch (e) {
      db = emptyDb();
      // se il dato salvato è corrotto lo teniamo da parte invece di perderlo
      try { var bad = localStorage.getItem(KEY); if (bad) localStorage.setItem(KEY + '.corrotto', bad); } catch (e2) {}
    }
    probe();
    return db;
  }

  /* Verifica se il browser permette davvero di scrivere (in navigazione privata a volte no). */
  function probe() {
    try {
      localStorage.setItem(KEY + '.prova', '1');
      localStorage.removeItem(KEY + '.prova');
      canPersist = true;
    } catch (e) {
      canPersist = false;
    }
    return canPersist;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      canPersist = true;
    } catch (e) {
      canPersist = false;
    }
    return canPersist;
  }

  function get() { if (!db) load(); return db; }

  function saveWorkout(w) {
    var d = get();
    var now = Date.now();
    var copy = JSON.parse(JSON.stringify(w));
    var i = -1;
    d.workouts.forEach(function (x, idx) { if (x.id === copy.id) i = idx; });
    if (i >= 0) { copy.createdAt = d.workouts[i].createdAt; copy.updatedAt = now; d.workouts[i] = copy; }
    else { copy.id = copy.id || uid(); copy.createdAt = now; copy.updatedAt = now; d.workouts.push(copy); }
    return save();
  }

  function deleteWorkout(id) {
    var d = get();
    d.workouts = d.workouts.filter(function (w) { return w.id !== id; });
    return save();
  }

  function addSession(s) {
    var d = get();
    d.sessions.push(s);
    if (d.sessions.length > MAX_SESSIONS) d.sessions = d.sessions.slice(-MAX_SESSIONS);
    return save();
  }

  function sessionsOf(workoutId) {
    return get().sessions.filter(function (s) { return s.workoutId === workoutId; }).sort(function (a, b) {
      return a.date < b.date ? 1 : -1;
    });
  }

  /* ---------- backup ---------- */
  function exportJson() {
    var d = get();
    return JSON.stringify(d, null, 1);
  }

  function markBackup() {
    get().meta.lastBackup = new Date().toISOString();
    return save();
  }

  /* mode: 'merge' (aggiunge/aggiorna per id) oppure 'replace' (sostituisce tutto) */
  function importDb(obj, mode) {
    var incoming = sanitize(obj);
    var d = get();
    if (mode === 'replace') {
      incoming.meta.lastBackup = d.meta.lastBackup;
      db = incoming;
    } else {
      incoming.workouts.forEach(function (w) {
        var i = -1;
        d.workouts.forEach(function (x, idx) { if (x.id === w.id) i = idx; });
        if (i >= 0) d.workouts[i] = w; else d.workouts.push(w);
      });
      var known = {};
      d.sessions.forEach(function (s) { known[s.id] = true; });
      incoming.sessions.forEach(function (s) { if (!known[s.id]) d.sessions.push(s); });
      d.sessions.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      d.sessions = d.sessions.slice(-MAX_SESSIONS);
    }
    return save();
  }

  function requestPersistent() {
    try {
      if (navigator.storage && navigator.storage.persist) return navigator.storage.persist();
    } catch (e) {}
    return Promise.resolve(false);
  }

  root.Store = {
    uid: uid, load: load, get: get, save: save, sanitize: sanitize,
    saveWorkout: saveWorkout, deleteWorkout: deleteWorkout,
    addSession: addSession, sessionsOf: sessionsOf,
    exportJson: exportJson, markBackup: markBackup, importDb: importDb,
    requestPersistent: requestPersistent,
    isPersistent: function () { return canPersist; }
  };
})(window);

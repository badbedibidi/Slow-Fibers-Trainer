/* Schermata Impostazioni: tema, voce e suoni, backup. */
(function (root) {
  'use strict';

  var UI = root.UI, h = UI.h, t = root.I18n.t, I = root.I18n;
  var St = root.Store, Snd = root.Sound;

  /* Controllo a segmenti: una riga di pulsanti, uno solo attivo. */
  function seg(label, options, current, onPick) {
    var wrap = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    options.forEach(function (o) {
      var b = h('button', { class: 'seg-btn', text: o.label, 'aria-pressed': String(o.value === current) });
      b.addEventListener('click', function () {
        onPick(o.value);
        var all = wrap.querySelectorAll('.seg-btn');
        for (var i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', String(all[i] === b));
      });
      wrap.appendChild(b);
    });
    return wrap;
  }

  function section(title, children) {
    return h('section', { class: 'set-sec' }, h('h2', { text: title }), children);
  }

  function render(rootEl) {
    rootEl.replaceChildren();
    rootEl.appendChild(UI.backHeader(t('Impostazioni')));
    var body = h('div', { class: 'set-body' });
    rootEl.appendChild(body);

    /* ---- tema ---- */
    body.appendChild(section(t('Aspetto'), [
      seg(t('Aspetto'), [
        { value: 'auto', label: t('Automatico') }, { value: 'light', label: t('Chiaro') }, { value: 'dark', label: t('Scuro') }
      ], I.theme(), function (v) { I.setTheme(v); }),
      h('p', { class: 'muted', text: t('Automatico segue il tema del telefono.') })
    ]));

    /* ---- voce e suoni ---- */
    var cfg = Snd.getSettings();
    var voices = Snd.voices();
    var sel = h('select', { class: 'name-field', 'aria-label': t('Voce del conto alla rovescia') });
    sel.appendChild(h('option', { value: '', text: t('Automatica (la migliore disponibile)') }));
    voices.forEach(function (v) { sel.appendChild(h('option', { value: v.name, text: v.name + ' (' + v.lang + ')' })); });
    sel.value = cfg.voice;
    var noteEl = h('p', { class: 'muted' });
    function paintNote() {
      if (!Snd.hasVoice()) noteEl.textContent = t('Questo browser non ha la sintesi vocale: il conto alla rovescia userà dei bip.');
      else if (!voices.length) noteEl.textContent = t('Il browser non elenca voci inglesi: userà quella predefinita del telefono.');
      else noteEl.textContent = t('Voce in uso ora: {nome}.', { nome: Snd.currentVoiceName() || t('predefinita') });
    }
    sel.addEventListener('change', function () { Snd.setVoiceName(sel.value); paintNote(); });
    paintNote();

    body.appendChild(section(t('Voce e suoni'), [
      h('label', { class: 'field-label', text: t('Voce') }), sel, noteEl,
      h('label', { class: 'field-label', text: t('Conto alla rovescia a voce') }),
      seg(t('Conto alla rovescia a voce'), [
        { value: 'on', label: t('Attivo') }, { value: 'off', label: t('Disattivato (solo bip)') }
      ], cfg.voiceOn ? 'on' : 'off', function (v) { Snd.setVoiceOn(v === 'on'); }),
      h('p', { class: 'muted', text: t('Attivo: la voce dice in inglese quanto manca (one minute, thirty seconds, ten, five, four…). Disattivato: solo bip brevi. Le voci disponibili sono quelle installate sul telefono. Se non senti i bip controlla il volume e, su iPhone, il tasto laterale del silenzioso.') })
    ]));

    /* ---- backup ---- */
    var db = St.get();
    var last = db.meta.lastBackup ? t('Ultimo backup: {data}', { data: UI.fmtDate(db.meta.lastBackup) }) : t('Non hai ancora fatto nessun backup.');
    var file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    file.addEventListener('change', function () {
      if (file.files && file.files[0]) onImportFile(file.files[0], rootEl);
      file.value = '';
    });
    body.appendChild(section('Backup', [
      h('p', { text: t('Gli allenamenti sono salvati su questo telefono. Se il telefono pulisce la memoria del sito possono andare persi: esporta ogni tanto un backup.') }),
      h('p', { class: 'muted', text: last }),
      h('div', { class: 'set-actions' },
        h('button', { class: 'btn ghost', onclick: function () { exportBackup(rootEl); } }, UI.icon('save'), t('Esporta backup')),
        h('button', { class: 'btn ghost', text: t('Importa backup'), onclick: function () { file.click(); } })
      ),
      file
    ]));
  }

  /* ---------- backup ---------- */
  function exportBackup(rootEl) {
    var json = St.exportJson();
    var d = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var name = 'workouts-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.json';
    var blob = new Blob([json], { type: 'application/json' });
    var done = function () { St.markBackup(); UI.toast(t('Backup esportato')); render(rootEl); };
    try {
      var f = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        navigator.share({ files: [f], title: t('Backup allenamenti') }).then(done).catch(function (e) {
          if (e && e.name === 'AbortError') return;
          download(blob, name); done();
        });
        return;
      }
    } catch (e) { /* si passa al download */ }
    download(blob, name);
    done();
  }

  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  function onImportFile(file, rootEl) {
    var fr = new FileReader();
    fr.onerror = function () { UI.toast(t('Impossibile leggere il file.')); };
    fr.onload = function () {
      var obj, clean;
      try { obj = JSON.parse(String(fr.result)); } catch (e) { UI.toast(t('Il file non è un JSON valido.')); return; }
      try { clean = St.sanitize(obj); } catch (e) { UI.toast(e.message || t('File non valido.')); return; }
      UI.openSheet({
        title: t('Importare il backup?'),
        body: h('p', { text: t('{w} allenamenti e {s} sessioni registrate.', { w: clean.workouts.length, s: clean.sessions.length }) }),
        actions: [
          { label: t('Unisci ai dati attuali'), kind: 'primary', onClick: function () { doImport(obj, 'merge', rootEl); } },
          { label: t('Sostituisci tutto'), kind: 'danger', onClick: function () { doImport(obj, 'replace', rootEl); } },
          { label: t('Annulla') }
        ]
      });
    };
    fr.readAsText(file);
  }

  function doImport(obj, mode, rootEl) {
    try {
      St.importDb(obj, mode);
      UI.toast(t('Backup importato'));
      render(rootEl);
    } catch (e) {
      UI.toast(e.message || t('Importazione non riuscita.'));
    }
  }

  UI.views.settings = { render: render };
})(window);

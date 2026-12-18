/* Lingua (solo inglese) e tema (automatico / chiaro / scuro).
   Va caricato nell'<head> per applicare il tema prima che la pagina compaia.
   Le frasi italiane nel codice sono solo chiavi: t('testo') restituisce sempre il testo inglese
   (en.js); se manca, il testo stesso. Nei testi, {nome} è un segnaposto sostituito dai valori passati. */
(function (root) {
  'use strict';

  var KEY = 'allenamento-corpo-libero.prefs';
  var LANG = 'en';
  var prefs = { theme: 'auto' };
  var EN = {};

  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && typeof o === 'object') {
        prefs.theme = (o.theme === 'light' || o.theme === 'dark') ? o.theme : 'auto';
      }
    } catch (e) { /* si usano i valori predefiniti */ }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} }

  function t(s, vars) {
    var out = (LANG === 'en' && Object.prototype.hasOwnProperty.call(EN, s)) ? EN[s] : s;
    if (vars) out = out.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
    return out;
  }

  function locale() { return LANG === 'en' ? 'en-GB' : 'it-IT'; }

  /* ---------- tema ---------- */
  var THEME_COLORS = { light: '#ffffff', dark: '#0c0c0e' };
  function applyTheme() {
    var de = document.documentElement;
    if (prefs.theme === 'auto') de.removeAttribute('data-theme'); else de.setAttribute('data-theme', prefs.theme);
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      var m = metas[i];
      if (!m.hasAttribute('data-auto')) m.setAttribute('data-auto', m.getAttribute('content'));
      m.setAttribute('content', prefs.theme === 'auto' ? m.getAttribute('data-auto') : THEME_COLORS[prefs.theme]);
    }
    var cs = document.querySelector('meta[name="color-scheme"]');
    if (cs) cs.setAttribute('content', prefs.theme === 'auto' ? 'light dark' : prefs.theme);
  }

  function applyLang() {
    document.documentElement.setAttribute('lang', LANG);
    document.title = 'Slow Fibers Trainer';
  }

  load();
  var api = {
    t: t, locale: locale,
    lang: function () { return LANG; },
    theme: function () { return prefs.theme; },
    setTheme: function (th) { prefs.theme = (th === 'light' || th === 'dark') ? th : 'auto'; save(); applyTheme(); },
    addEn: function (dict) { Object.keys(dict).forEach(function (k) { EN[k] = dict[k]; }); },
    apply: function () { applyTheme(); applyLang(); },
    missing: function (keys) { return keys.filter(function (k) { return !Object.prototype.hasOwnProperty.call(EN, k); }); }
  };
  root.I18n = api;

  // il tema si applica subito; titolo e metadati appena il documento è pronto
  applyTheme();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { applyTheme(); applyLang(); });
  else { applyTheme(); applyLang(); }
})(window);

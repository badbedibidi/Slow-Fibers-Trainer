/* Suoni (bip), voce e schermo sempre acceso.
   Sui telefoni l'audio si sblocca solo da un tocco dell'utente: Sound.unlock() va chiamata dentro il gestore del pulsante "Avvia".

   - I bip sono un file audio generato qui (un unico "sprite" WAV) e riprodotto con un elemento <audio>:
     è il modo più affidabile per sentirli anche su iPhone.
   - La voce è la sintesi vocale del telefono: si può scegliere quale voce usare.
   - Il conto alla rovescia parla in anticipo di quanto la voce ci mette a partire (misurato mentre si usa),
     così la parola cade sul secondo giusto. */
(function (root) {
  'use strict';

  var SETTINGS_KEY = 'allenamento-corpo-libero.audio';
  var cfg = { voiceOn: true, voice: '' };
  try {
    var raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        cfg.voiceOn = o.voiceOn !== false;
        cfg.voice = typeof o.voice === 'string' ? o.voice : '';
      }
    }
  } catch (e) {}
  function saveCfg() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(cfg)); } catch (e) {} }

  var hasVoice = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  var ctx = null;          // WebAudio: solo di riserva per i bip
  var voice = null;
  var wakeLock = null;
  var wantLock = false;
  var video = null;

  var NOSLEEP_MP4 = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAANKbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAnR0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAEAAAABAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAAAAABAAAAAAHsbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAKABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABl21pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAVdzdGJsAAAAt3N0c2QAAAAAAAAAAQAAAKdhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAEAAQABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAALWF2Y0MBQsAK/+EAFmdCwAraEJsBEAAAAwAQAAADAUDxImoBAARozjyAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAF7gAABe4AAAAGHN0dHMAAAAAAAAAAQAAAAoAAAQAAAAAFHN0c3MAAAAAAAAAAQAAAAEAAAAcc3RzYwAAAAAAAAABAAAAAQAAAAoAAAABAAAAPHN0c3oAAAAAAAAAAAAAAAoAAAKdAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAAFHN0Y28AAAAAAAAAAQAAA3oAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMAAAAAhmcmVlAAAC/21kYXQAAAJ7BgX//3fcRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MCByZWY9MSBkZWJsb2NrPTE6MDowIGFuYWx5c2U9MHgxOjB4MSBtZT1oZXggc3VibWU9MiBwc3k9MSBwc3lfcmQ9MS4wMDowLjAwIG1peGVkX3JlZj0wIG1lX3JhbmdlPTE2IGNocm9tYV9tZT0xIHRyZWxsaXM9MCA4eDhkY3Q9MCBjcW09MCBkZWFkem9uZT0yMSwxMSBmYXN0X3Bza2lwPTEgY2hyb21hX3FwX29mZnNldD0wIHRocmVhZHM9MiBsb29rYWhlYWRfdGhyZWFkcz0xIHNsaWNlZF90aHJlYWRzPTAgbnI9MCBkZWNpbWF0ZT0xIGludGVybGFjZWQ9MCBibHVyYXlfY29tcGF0PTAgc3RpdGNoYWJsZT0xIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0wIHdlaWdodHA9MCBrZXlpbnQ9MjUwIGtleWludF9taW49MTAgc2NlbmVjdXQ9NDAgaW50cmFfcmVmcmVzaD0wIHJjX2xvb2thaGVhZD0xMCByYz1jcmYgbWJ0cmVlPTEgY3JmPTIzLjAgcWNvbXA9MC42MCBxcG1pbj0wIHFwbWF4PTY5IHFwc3RlcD00IGlwX3JhdGlvPTEuNDAgYXE9MToxLjAwAIAAAAAaZYiEBL///w9FAAEgXycnJ1111111111114AAAAAGQZogEvCMAAAABkGaQBLwjAAAAAZBmmAS8IwAAAAGQZqAEvCMAAAABkGaoBLwjAAAAAZBmsAS8IwAAAAGQZrgEvCMAAAABkGbABHwjAAAAAZBmyAQ8Iw=';
  var WORDS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 10: 'ten', 30: 'thirty seconds', 60: 'one minute' };

  /* ---------- bip: sprite WAV ---------- */
  /* Onde quadre quasi a fondo scala: a parità di volume del telefono sono molto più forti di una sinusoide. */
  var SR = 44100;
  var SPRITE = {
    tickAt: 0,    tickLen: 0.3,      // tic breve (conto alla rovescia senza voce)
    midAt: 0.4,   midLen: 1.0,       // bip dei 30 secondi (0,8 s)
    longAt: 1.6,  longLen: 1.8,      // bip lungo di inizio e fine set (1,5 s)
    unlockAt: 3.5                    // tratto silenzioso usato per sbloccare l'audio
  };
  var beepEl = null;
  var pauseTimer = null;

  function makeWav() {
    var total = Math.round(SR * 4.1);
    var pcm = new Int16Array(total);
    function add(at, dur, f) {
      var n0 = Math.round(at * SR), n = Math.round(dur * SR);
      for (var i = 0; i < n; i++) {
        var t = i / SR, env = 1, a = 0.008, r = 0.04;
        if (t < a) env = t / a; else if (t > dur - r) env = Math.max(0, (dur - t) / r);
        var v = 3 * Math.sin(2 * Math.PI * f * t);          // sinusoide amplificata e tagliata = onda quasi quadra
        if (v > 1) v = 1; else if (v < -1) v = -1;
        pcm[n0 + i] = Math.round(v * env * 0.98 * 32767);
      }
    }
    add(SPRITE.tickAt, 0.15, 1800);   // tic
    add(SPRITE.midAt, 0.8, 1700);     // 30 secondi
    add(SPRITE.longAt, 1.5, 1100);    // lungo
    var bytes = new ArrayBuffer(44 + pcm.length * 2), dv = new DataView(bytes);
    function str(o, t) { for (var k = 0; k < t.length; k++) dv.setUint8(o + k, t.charCodeAt(k)); }
    str(0, 'RIFF'); dv.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    str(36, 'data'); dv.setUint32(40, pcm.length * 2, true);
    for (var j = 0; j < pcm.length; j++) dv.setInt16(44 + j * 2, pcm[j], true);
    return new Blob([bytes], { type: 'audio/wav' });
  }

  function ensureBeepEl() {
    if (beepEl) return beepEl;
    try {
      var a = new Audio();
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      a.src = URL.createObjectURL(makeWav());
      a.load();
      beepEl = a;
    } catch (e) { beepEl = null; }
    return beepEl;
  }

  function playSprite(at, len, fallback) {
    var a = ensureBeepEl();
    if (!a) { fallback(); return; }
    try {
      clearTimeout(pauseTimer);
      a.currentTime = at;
      var p = a.play();
      pauseTimer = setTimeout(function () { try { a.pause(); } catch (e) {} }, len * 1000);
      if (p && p.catch) p.catch(function () { fallback(); });
    } catch (e) { fallback(); }
  }

  /* bip di riserva con WebAudio, se l'elemento audio non parte */
  function tone(freq, dur, vol, type) {
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      var t = ctx.currentTime;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.setValueAtTime(vol, t + Math.max(0.02, dur - 0.06));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.03);
    } catch (e) {}
  }

  function shortBeep() { playSprite(SPRITE.tickAt, SPRITE.tickLen, function () { tone(1800, 0.15, 0.9, 'square'); }); }
  function midBeep() { playSprite(SPRITE.midAt, SPRITE.midLen, function () { tone(1700, 0.8, 0.9, 'square'); }); }
  function longBeep() { playSprite(SPRITE.longAt, SPRITE.longLen, function () { tone(1100, 1.5, 1, 'square'); }); }

  /* ---------- voce ---------- */
  var NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph)\b/i;
  var ELOQUENCE = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;
  var GOOD = /^(Samantha|Ava|Allison|Susan|Zoe|Evan|Nathan|Tom|Aaron|Nicky|Daniel|Serena|Karen|Moira|Tessa|Oliver|Kate|Stephanie|Martha|Arthur|Gordon|Lee|Catherine|Matilda)\b/i;

  function score(v) {
    var n = v.name || '', s = 0;
    if (/premium|enhanced|natural|neural|siri/i.test(n)) s += 50;
    if (GOOD.test(n)) s += 30;
    if (/google/i.test(n)) s += 25;
    if (v.localService === false) s += 10;
    if (/^en[-_]US/i.test(v.lang)) s += 20; else if (/^en[-_](GB|AU|IE|ZA|IN)/i.test(v.lang)) s += 12;
    if (ELOQUENCE.test(n)) s -= 20;
    return s;
  }

  function englishVoices() {
    var list = [];
    try { list = (speechSynthesis.getVoices() || []).slice(); } catch (e) {}
    list = list.filter(function (v) { return /^en/i.test(v.lang || '') && !NOVELTY.test(v.name || ''); });
    list.sort(function (a, b) { return score(b) - score(a); });
    return list;
  }

  function pickVoice() {
    if (!hasVoice) return;
    var list = englishVoices(), chosen = null;
    if (cfg.voice) list.forEach(function (v) { if (!chosen && v.name === cfg.voice) chosen = v; });
    voice = chosen || list[0] || null;
  }

  if (hasVoice) {
    pickVoice();
    try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch (e) {}
  }

  /* Anticipo (ms) con cui chiamare speak() perché la voce parta sul secondo giusto. */
  var lead = 220;
  var samples = [];
  function noteLatency(d) {
    if (!(d >= 0 && d < 1500)) return;
    samples.push(d);
    if (samples.length > 7) samples.shift();
    var s = samples.slice().sort(function (a, b) { return a - b; });
    lead = Math.max(40, Math.min(800, s[Math.floor(s.length / 2)]));
  }

  function utter(text, rate) {
    try {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = (voice && voice.lang) || 'en-US';
      u.rate = rate || 1;
      u.pitch = 1;
      u.volume = 1;
      if (voice) { try { u.voice = voice; } catch (e) { /* si usa la voce predefinita */ } }
      var t0 = performance.now();
      u.onstart = function () { noteLatency(performance.now() - t0); };
      speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }

  /* Se la parola precedente non è ancora finita (o è rimasta in coda) la interrompe: meglio saltare
     una parola in ritardo che dirne due insieme fuori tempo. */
  function speak(text, rate) {
    if (!hasVoice || !cfg.voiceOn) return false;
    try {
      if (speechSynthesis.speaking || speechSynthesis.pending) {
        speechSynthesis.cancel();
        setTimeout(function () { utter(text, rate); }, 40);
        return true;
      }
    } catch (e) {}
    return utter(text, rate);
  }

  /* Annuncia un secondo del conto alla rovescia: 60, 30, 10, 5, 4, 3, 2, 1.
     Con la voce disattivata (o se manca) usa dei tic. */
  function countdown(sec) {
    var w = WORDS[sec];
    if (!w) return;
    if (!speak(w, sec <= 5 ? 1.1 : 1)) shortBeep();
  }

  function cancelSpeech() {
    try { if (hasVoice) speechSynthesis.cancel(); } catch (e) {}
  }

  /* Da chiamare dentro un tocco dell'utente. */
  function unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    // Elemento audio: parte da un tratto silenzioso dello sprite, così i bip successivi sono consentiti.
    var a = ensureBeepEl();
    if (a) {
      try {
        clearTimeout(pauseTimer);
        a.currentTime = SPRITE.unlockAt;
        var p = a.play();
        pauseTimer = setTimeout(function () { try { a.pause(); } catch (e) {} }, 200);
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
    // WebAudio di riserva
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC && !ctx) ctx = new AC();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    } catch (e) {}
    // voce
    try {
      if (hasVoice) {
        var u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        u.lang = 'en-US';
        speechSynthesis.speak(u);
      }
    } catch (e) {}
    pickVoice();
  }

  function vibrate(p) {
    try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {}
  }

  /* ---------- schermo sempre acceso ---------- */
  function ensureVideo() {
    if (video) return video;
    video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.muted = true;
    video.loop = true;
    video.setAttribute('aria-hidden', 'true');
    video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;';
    video.src = NOSLEEP_MP4;
    document.body.appendChild(video);
    return video;
  }

  function playFallback() {
    try {
      var v = ensureVideo();
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  function stopFallback() {
    try { if (video) video.pause(); } catch (e) {}
  }

  function requestLock() {
    if (!('wakeLock' in navigator)) { playFallback(); return; }
    navigator.wakeLock.request('screen').then(function (l) {
      wakeLock = l;
      stopFallback();
      l.addEventListener('release', function () { if (wakeLock === l) wakeLock = null; });
    }).catch(function () { playFallback(); });
  }

  function keepAwake() {
    wantLock = true;
    requestLock();
  }

  function release() {
    wantLock = false;
    try { if (wakeLock) wakeLock.release(); } catch (e) {}
    wakeLock = null;
    stopFallback();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && wantLock) {
      if (!wakeLock) requestLock();
      try { if (ctx && ctx.state === 'suspended') ctx.resume(); } catch (e) {}
    }
  });

  ensureBeepEl();   // prepara subito il file dei bip, così è pronto al primo tocco

  root.Sound = {
    unlock: unlock, shortBeep: shortBeep, midBeep: midBeep, longBeep: longBeep,
    speak: speak, countdown: countdown, cancelSpeech: cancelSpeech, vibrate: vibrate,
    keepAwake: keepAwake, release: release,
    hasVoice: function () { return hasVoice; },
    leadMs: function () { return lead; },
    voices: function () {
      return englishVoices().map(function (v) { return { name: v.name, lang: v.lang, local: v.localService !== false }; });
    },
    getSettings: function () { return { voiceOn: cfg.voiceOn, voice: cfg.voice }; },
    setVoiceOn: function (on) { cfg.voiceOn = !!on; saveCfg(); },
    setVoiceName: function (name) { cfg.voice = name || ''; saveCfg(); pickVoice(); },
    currentVoiceName: function () { return voice ? voice.name : ''; }
  };
})(window);

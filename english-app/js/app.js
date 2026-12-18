/* English Coach — app principal (sin dependencias, datos en este dispositivo). */
(function () {
  "use strict";
  const C = window.CURRICULUM;
  const PLAN = window.DAY_PLAN;
  const LEVELS = ["A1", "A2", "B1", "B2", "C1"];
  const STORE_KEY = "englishCoach.v1";
  const SRS_DAYS = [0, 1, 3, 7, 14, 30, 60, 120];
  const TEACHER = "Kate";      // profesora nativa (personaje de la app)
  const PASS = 80;             // % mínimo para aprobar una unidad (dominio antes de avanzar)
  const DAILY_XP = 60;         // meta diaria de puntos
  const LOCK_DUE = 10;         // con tantas tarjetas atrasadas, primero repaso
  const REVIEW_BATCH = 15;     // tanda diaria de repaso: suficiente para no olvidar, sin agotarte

  // ───────────────────────── Estado ─────────────────────────
  const defaults = () => ({
    profile: null,
    settings: { studyTime: "19:00", reviewTime: "08:00", days: [1, 2, 3, 4, 5, 6], notify: false, apiKey: "", model: "claude-opus-5-5", rate: 0.95, voice: "" },
    progress: { unit: 0, step: 0 },
    log: {},
    cards: {},
    topicStats: {},
    skillStats: { grammar: [0, 0], vocab: [0, 0], listening: [0, 0], speaking: [0, 0], writing: [0, 0] },
    mistakes: [],
    homework: [],
    streak: { count: 0, last: null },
    alarms: { study: null, review: null },
    unitScores: {},
    explanations: {},
    scenes: {},
    badges: {},
    curriculumVersion: 2
  });

  let S = load();
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaults();
      return mergeState(JSON.parse(raw));
    } catch (e) { return defaults(); }
  }
  function save() {
    S.updatedAt = Date.now();
    if (S.profile) { const cs = Object.values(S.cards); dayLog().snap = [cs.length, cs.filter((c) => c.box >= 4).length]; }
    trimState();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* almacenamiento no disponible */ }
    if (window.APP_PERSIST) window.APP_PERSIST(S); // copia en la nube cuando la app corre como Artifact
  }
  function trimState() {
    const keys = Object.keys(S.log).sort();
    keys.slice(0, Math.max(0, keys.length - 180)).forEach((k) => delete S.log[k]);
    if (S.mistakes.length > 120) S.mistakes = S.mistakes.slice(0, 120);
  }
  function mergeState(parsed) {
    // v1 no tenía nivel A1: las posiciones guardadas se corren 8 unidades
    if (parsed && parsed.profile && !parsed.curriculumVersion && parsed.progress) {
      parsed = { ...parsed, progress: { ...parsed.progress, unit: (parsed.progress.unit || 0) + 8 }, curriculumVersion: 2 };
    }
    const d = defaults();
    return { ...d, ...parsed, settings: { ...d.settings, ...(parsed.settings || {}) }, skillStats: { ...d.skillStats, ...(parsed.skillStats || {}) } };
  }
  // Permite restaurar un estado guardado fuera del navegador (más reciente gana)
  window.APP_HYDRATE = (remote) => {
    if (!remote || (S.updatedAt || 0) >= (remote.updatedAt || 0)) return false;
    const key = S.settings.apiKey;
    S = mergeState(remote); S.settings.apiKey = key || S.settings.apiKey || "";
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* ignorar */ }
    render(); return true;
  };
  window.APP_RERENDER = () => { if (view !== "speaking" || !ctx.recording) render(); };
  function saveFile(filename, text, type) {
    if (window.APP_SAVE_FILE) return window.APP_SAVE_FILE(filename, text, type);
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  window.APP_SETTINGS = () => S.settings;

  // ───────────────────────── Utilidades ─────────────────────────
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => dateKey(new Date());
  function dateKey(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function addDays(key, n) { const d = new Date(key + "T12:00:00"); d.setDate(d.getDate() + n); return dateKey(d); }
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pct = (r, w) => (r + w ? Math.round((r / (r + w)) * 100) : null);
  const words = (t) => (t || "").toLowerCase().replace(/[^a-z0-9'\s]/g, " ").split(/\s+/).filter(Boolean);
  const ytLink = (q) => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
  const spLink = (q) => "https://open.spotify.com/search/" + encodeURIComponent(q) + "/podcasts";
  const unitIndex = (id) => C.findIndex((u) => u.id === id);
  const curUnit = () => C[Math.min(S.progress.unit, C.length - 1)];
  const currentLevel = () => curUnit().level;
  const finished = () => S.progress.unit >= C.length;

  function dayLog(key = today()) {
    if (!S.log[key]) S.log[key] = { steps: [], minutes: 0, vocab: [], mistakes: [], speakingWords: 0, reviews: 0 };
    return S.log[key];
  }
  function similarity(a, b) {
    const x = words(a), y = words(b);
    if (!x.length || !y.length) return 0;
    const dp = Array(x.length + 1).fill(0).map(() => Array(y.length + 1).fill(0));
    for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) dp[i][j] = x[i - 1] === y[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    return Math.round((dp[x.length][y.length] / Math.max(x.length, y.length)) * 100);
  }
  function md(text) {
    // markdown mínimo y seguro para el feedback de la IA
    const lines = esc(text).split("\n");
    let html = "", inList = false;
    for (const l of lines) {
      const li = l.match(/^\s*[-*•]\s+(.*)/) || l.match(/^\s*\d+[.)]\s+(.*)/);
      if (li) { if (!inList) { html += "<ul>"; inList = true; } html += "<li>" + inline(li[1]) + "</li>"; continue; }
      if (inList) { html += "</ul>"; inList = false; }
      const h = l.match(/^#{1,4}\s+(.*)/);
      if (h) html += "<h4>" + inline(h[1]) + "</h4>";
      else if (l.trim()) html += "<p>" + inline(l) + "</p>";
    }
    if (inList) html += "</ul>";
    return html;
    function inline(s) { return s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>").replace(/`(.+?)`/g, "<code>$1</code>"); }
  }
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // ───────────────────────── Voz (TTS + reconocimiento) ─────────────────────────
  let voices = [];
  // Prefiere voces naturales de EE. UU. (las “mejoradas/premium” del iPhone, las “Natural/Online” de Windows, Google US)
  function voiceScore(v) {
    const n = v.name.toLowerCase(); let sc = 0;
    if (/en[-_]us/i.test(v.lang)) sc += 50; else if (/en[-_](ca)/i.test(v.lang)) sc += 20;
    if (/premium|enhanced|mejorada|natural|neural|online/.test(n)) sc += 40;
    if (/\b(ava|samantha|allison|susan|zoe|evan|nathan|joelle|noelle|aria|jenny|michelle|guy|google us english)\b/.test(n)) sc += 25;
    if (/compact|eloquence|novelty|bad news|bells|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|bahh|boing|fred|junior|ralph|kathy|grandma|grandpa|rocko|shelley|flo|eddy|reed|sandy/.test(n)) sc -= 80;
    return sc;
  }
  function loadVoices() { voices = (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter((v) => /^en[-_]/i.test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a)); }
  if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  // Kate es mujer: su voz siempre es femenina cuando el dispositivo tiene una
  const FEM_V = /\b(ava|samantha|allison|susan|zoe|joelle|noelle|aria|jenny|michelle|karen|moira|tessa|victoria|nicky|serena|zira|emma|salli|joanna|kendra|kimberly|ivy|linda|heather|catherine|martha|kate|fiona|veena|sara|nora|libby|sonia|natasha|female|woman|google us english)\b/i;
  const MASC_V = /\b(aaron|alex|fred|tom|evan|nathan|guy|daniel|arthur|gordon|oliver|rishi|mark|david|christopher|eric|roger|brian|matthew|justin|joey|ralph|reed|eddy|rocko|male|davis|tony|andrew|ryan|liam|james|george|thomas|william|steffan|jason)\b/i;
  const voiceGender = (v) => (FEM_V.test(v.name) ? "f" : MASC_V.test(v.name) ? "m" : "?");
  function pickVoice(i, g) {
    const good = voices.filter((x) => voiceScore(x) > 0);
    const pool0 = good.length ? good : voices;
    const want = i ? g || "" : "f"; // 0 = Kate (mujer)
    const byG = want ? pool0.filter((x) => voiceGender(x) === want) : [];
    const pool = byG.length ? byG.concat(pool0.filter((x) => !byG.includes(x) && voiceGender(x) !== (want === "f" ? "m" : "f"))) : pool0;
    const saved = pool0.find((x) => x.name === S.settings.voice);
    const main = i === 0 || !i ? (saved && voiceGender(saved) !== "m" ? saved : pool[0]) : pool.find((x) => x.name === S.settings.voice) || pool[0];
    if (!i) return main;
    if (g) { const kate = pickVoice(0); const alt = pool.filter((x) => x !== kate); return alt[(i - 1) % (alt.length || 1)] || main; }
    const others = pool.filter((x) => x !== main);
    return others.length ? others[(i - 1) % others.length] : main;
  }
  // Lee varias líneas seguidas; cada personaje con una voz distinta cuando es posible
  // Si las voces de Claude fallan (p. ej. en el celular), se usa la voz del teléfono y no se vuelve a intentar.
  const claudeTTS = () => {
    // Arreglo único: si quedó puesta la voz robótica del equipo (se elegía sin querer mientras cargaban las voces de Claude), volver a Claude.
    if (window.APP_TTS && S.settings.voiceSrc === "device" && !S.settings.vfix1) { S.settings.voiceSrc = "claude"; S.settings.vfix1 = true; save(); }
    return S.settings.voiceSrc !== "device" && !window.__ttsFail && !window.__ttsTmp ? window.APP_TTS : null;
  };
  // Solo si el servicio de voz de Claude no está disponible o falla de verdad. "stopped" (otra frase empezó),
  // "no_gesture", "busy" y "not_granted" no cuentan: ahí no se cambia de voz.
  function ttsFailed(retry) {
    return (e) => {
      const code = e && e.code;
      if (code === "rate_limited") { if (!window.__ttsLimit) { window.__ttsLimit = true; toast("🔊 Usaste mucho la voz de Kate en esta hora. Vuelve a sonar en un rato."); } return; }
      if (code !== "unavailable") return; // nunca cambiar a la voz robótica del equipo por un fallo pasajero
      window.__ttsFail = true;
      if (!(window.speechSynthesis && speechSynthesis.getVoices().length)) return;
      window.__ttsTmp = true; try { retry(); } finally { window.__ttsTmp = false; }
    };
  }
  function speakLines(lines, onLine) {
    const tts = claudeTTS();
    if (tts) {
      const names = ["buttery", "airy", "glassy", "rounded"];
      tts.speak(lines.map((l, i) => ({ text: l.text, voice: names[l.voice % names.length], rate: S.settings.rate, language: "en", id: String(i) }))).catch(ttsFailed(() => speakLines(lines, onLine)));
      return;
    }
    if (!window.speechSynthesis) { toast("Tu navegador no soporta lectura en voz alta"); return; }
    speechSynthesis.cancel();
    lines.forEach((l, i) => {
      const u = new SpeechSynthesisUtterance(l.text); u.lang = "en-US"; u.rate = S.settings.rate;
      const v = pickVoice(l.voice, l.g); if (v) u.voice = v;
      if (l.voice && (!v || pickVoice(0) === v)) u.pitch = l.g === "m" ? 0.8 : l.g === "f" ? 1.15 : l.voice % 2 ? 1.25 : 0.85;
      if (onLine) u.onstart = () => onLine(i);
      speechSynthesis.speak(u);
    });
  }
  // 🔔 Sonidos de acierto / error (cortos, generados con el navegador)
  function sfx(ok) {
    if (S.settings.sfx === false) return;
    try {
      const A = window.__ac || (window.__ac = new (window.AudioContext || window.webkitAudioContext)());
      if (A.state === "suspended") A.resume();
      const t = A.currentTime + 0.02;
      (ok ? [[659, 0, "sine"], [988, 0.1, "sine"]] : [[196, 0, "triangle"], [156, 0.14, "triangle"]]).forEach(([f, d, type]) => {
        const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(ok ? 0.22 : 0.18, t + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + (ok ? 0.28 : 0.24)); o.connect(g); g.connect(A.destination); o.start(t + d); o.stop(t + d + 0.32);
      });
      if (!ok && navigator.vibrate) navigator.vibrate(60);
    } catch (e) {}
  }
  const speakAfter = (text) => setTimeout(() => speak(text), S.settings.sfx === false ? 0 : 380);
  function speak(text, rate) {
    if (claudeTTS()) { claudeTTS().speak(text, { rate: rate || S.settings.rate, language: "en", voice: S.settings.claudeVoice || "buttery" }).catch(ttsFailed(() => speak(text, rate))); return; }
    if (!window.speechSynthesis) { toast("Tu navegador no soporta lectura en voz alta"); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = rate || S.settings.rate;
    const v = pickVoice(0);
    if (v) u.voice = v;
    deviceSay(u);
  }
  // Voz del dispositivo con arreglos para iPhone (cancel + speak seguidos se pierde) y aviso si no suena.
  function deviceSay(u) {
    let started = false; u.onstart = ((f) => () => { started = true; f && f(); })(u.onstart);
    u.onerror = (e) => { if (e && /interrupted|canceled/.test(e.error || "")) return; noVoiceHint(); };
    const go = () => { try { speechSynthesis.resume(); } catch (e) {} speechSynthesis.speak(u); };
    if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); setTimeout(go, 80); } else go();
    setTimeout(() => { if (!started && !speechSynthesis.speaking) noVoiceHint(); }, 3500);
  }
  function noVoiceHint() {
    if (window.__noVoiceShown) return; window.__noVoiceShown = true;
    toast("🔇 Este dispositivo no está reproduciendo la voz. Revisa el volumen y el botón de silencio. Si sigue igual, lee el texto en pantalla.");
  }
  function speakEs(text) {
    if (claudeTTS()) { claudeTTS().speak(text, { language: "es" }).catch(ttsFailed(() => speakEs(text))); return; }
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = "es-ES"; u.rate = 1;
    const fem = (x) => (/(paulina|m[oó]nica|marisol|helena|sabina|luc[ií]a|laura|elvira|ximena|dalia|paloma|elena|isabela|francisca|google español)/i.test(x.name) ? 3 : /(jorge|diego|juan|carlos|pablo|alvaro|álvaro|enrique|jose|josé|raul|raúl|andr[eé]s)/i.test(x.name) ? -3 : 0);
    const es = speechSynthesis.getVoices().filter((x) => /^es[-_]/i.test(x.lang)).sort((x, y) => fem(y) - fem(x) || (/(premium|enhanced|mejorada|natural|online)/i.test(y.name) ? 2 : 0) + (/es[-_](us|mx|co)/i.test(y.lang) ? 1 : 0) - ((/(premium|enhanced|mejorada|natural|online)/i.test(x.name) ? 2 : 0) + (/es[-_](us|mx|co)/i.test(x.lang) ? 1 : 0)));
    if (es[0]) u.voice = es[0];
    speechSynthesis.speak(u);
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function startRecognition({ onText, onEnd }) {
    if (!SR) { toast("Reconocimiento de voz no disponible. Usa Chrome o Edge (en Android/PC) o Safari reciente."); return null; }
    const rec = new SR();
    rec.lang = "en-US"; rec.interimResults = true; rec.continuous = true;
    let finalText = "", stopped = false;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + " "; else interim += r[0].transcript;
      }
      onText((finalText + interim).trim());
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      micBroken = true; // a partir de ahora, modo escribir con instrucciones claras
      toast(e.error === "not-allowed" ? "No hay permiso para el micrófono. Te paso al modo escribir." : "El micrófono no funcionó. Te paso al modo escribir.");
    };
    rec.onend = () => { if (!stopped) { try { rec.start(); } catch (e) { onEnd && onEnd(finalText.trim()); } } else onEnd && onEnd(finalText.trim()); };
    try { rec.start(); } catch (e) { micBroken = true; toast("El micrófono no está disponible aquí. Te paso al modo escribir."); setTimeout(rerenderKeepScroll, 50); return null; }
    return { stop() { stopped = true; rec.stop(); }, get text() { return finalText.trim(); } };
  }

  // ───────────────────────── Estadísticas y SRS ─────────────────────────
  function record(unitId, skill, ok, detail) {
    const t = (S.topicStats[unitId] = S.topicStats[unitId] || [0, 0]);
    t[ok ? 0 : 1]++;
    const k = S.skillStats[skill] || (S.skillStats[skill] = [0, 0]);
    k[ok ? 0 : 1]++;
    const dl = dayLog(); if (ok) dl.r = (dl.r || 0) + 1; else dl.w = (dl.w || 0) + 1;
    if (!ok && detail) {
      S.mistakes.unshift({ date: today(), unitId, skill, ...detail });
      S.mistakes = S.mistakes.slice(0, 200);
      dayLog().mistakes.push(detail);
    }
  }
  function addCards(unit) {
    unit.vocab.forEach(([en, es, ex]) => {
      const id = unit.id + ":" + en;
      if (!S.cards[id]) S.cards[id] = { id, en, es, ex, unitId: unit.id, box: 0, due: today() };
    });
  }
  function addMistakeCard(unitId, front, back) {
    const id = "err:" + front.slice(0, 60);
    S.cards[id] = { id, en: back, es: front, ex: "", unitId, box: 0, due: today(), mistake: true };
  }
  const overdueCards = () => Object.values(S.cards).filter((c) => c.due < today()).length;
  const reviewLeft = () => Math.max(0, Math.min(dueCards().length, REVIEW_BATCH - ((S.log[today()] || {}).reviews || 0)));
  const reviewOK = () => reviewLeft() === 0;
  const dueCards = () => Object.values(S.cards).filter((c) => c.due <= today()).sort((a, b) => (a.seen || 0) - (b.seen || 0));
  // Cuántos días tarda en volver la tarjeta con cada botón (sin cambiarla)
  // Nueva caja según el botón: Otra vez → 0 (hoy) · Difícil → no avanza (mín. 1 día) · Bien → +1 (mín. 3 días) · Fácil → +2 (mín. 7 días)
  function nextBox(card, q) {
    const top = SRS_DAYS.length - 1;
    if (q === 0) return 0;
    if (q === 1) return Math.max(1, card.box);
    if (q === 2) return Math.min(top, Math.max(2, card.box + 1));
    return Math.min(top, Math.max(3, card.box + 2));
  }
  function nextGap(card, q) { return q === 0 ? 0 : SRS_DAYS[nextBox(card, q)] || 1; }
  const gapLabel = (d) => (d === 0 ? "vuelve hoy" : d === 1 ? "vuelve mañana" : d < 30 ? `vuelve en ${d} días` : d < 60 ? "vuelve en 1 mes" : `vuelve en ${Math.round(d / 30)} meses`);
  function gradeCard(card, quality) {
    // quality: 0 otra vez, 1 difícil, 2 bien, 3 fácil
    card.due = addDays(today(), nextGap(card, quality));
    card.box = nextBox(card, quality);
    card.seen = Date.now(); // las falladas vuelven al final de la fila, no de inmediato
    card.reps = (card.reps || 0) + 1;
    record(card.unitId, "vocab", quality >= 2);
    dayLog().reviews++;
  }
  function touchStreak() {
    const t = today();
    if (S.streak.last === t) return;
    S.streak.count = S.streak.last === addDays(t, -1) ? S.streak.count + 1 : 1;
    S.streak.last = t;
  }
  function weakTopics(limit = 5) {
    return Object.entries(S.topicStats)
      .map(([id, [r, w]]) => ({ id, r, w, p: pct(r, w), unit: C[unitIndex(id)] }))
      .filter((x) => x.unit && x.r + x.w >= 3 && x.p < 75)
      .sort((a, b) => a.p - b.p)
      .slice(0, limit);
  }

  // ───────────────────────── Progreso ─────────────────────────
  function completeStep(minutes, score) {
    const u = curUnit();
    const step = PLAN[S.progress.step];
    const log = dayLog();
    log.steps.push({ unitId: u.id, step: step.key, title: u.title, score: score == null ? null : score });
    log.minutes += minutes || 15;
    touchStreak();
    if (step.key === "test") {
      S.unitScores[u.id] = Math.max(S.unitScores[u.id] || 0, score || 0);
      if ((score || 0) >= PASS) { S.progress.unit++; S.progress.step = 0;
        const nx = C[S.progress.unit]; if (nx && nx.level !== u.level && !(S.levelCert || {})[u.level]) S.progress.levelExam = u.level; }
      else { S.progress.step = 1; } // volver a practicar antes de repetir el examen
    } else S.progress.step++;
    save();
  }
  function dayXP(l) {
    if (!l) return 0;
    return l.steps.length * 20 + (l.reviews || 0) * 2 + Math.min(30, Math.floor((l.speakingWords || 0) / 3)) + (l.listened ? 10 : 0) + (l.drills || 0) * 2 + (l.hw || 0) * 15 + (l.scenes || 0) * 15 + (l.convs || 0) * 15 + (l.games || 0) * 10 + (l.reads || 0) * 15 + (l.connS || 0) * 15 + Math.min(30, (l.connEx || 0) * 2) + (l.pron || 0) * 10;
  }
  function weekStats(offset = 0) {
    const start = (S.profile && S.profile.created) || today();
    const end = addDays(today(), -7 * offset);
    const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6)).filter((d) => d >= start);
    if (!days.length) return null;
    const planned = days.filter((d) => S.settings.days.includes(new Date(d + "T12:00:00").getDay())).length || 1;
    const logs = days.map((d) => S.log[d]).filter(Boolean);
    const studied = logs.filter((l) => dayXP(l) >= 20).length;
    const xp = logs.reduce((n, l) => n + dayXP(l), 0);
    const minutes = logs.reduce((n, l) => n + (l.minutes || 0), 0);
    const speak = logs.reduce((n, l) => n + (l.speakingWords || 0), 0);
    const hw = logs.reduce((n, l) => n + (l.hw || 0), 0);
    const score = Math.round(100 * (0.4 * Math.min(1, studied / planned) + 0.3 * Math.min(1, xp / (DAILY_XP * planned)) + 0.3 * Math.min(1, speak / 300)));
    const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 55 ? "C" : score >= 35 ? "D" : "F";
    const r = logs.reduce((n, l) => n + (l.r || 0), 0), w = logs.reduce((n, l) => n + (l.w || 0), 0);
    const snaps = days.map((d) => S.log[d] && S.log[d].snap).filter(Boolean);
    return { planned, studied, xp, minutes, speak, hw, score, grade, acc: pct(r, w), end, snap: snaps.length ? snaps[snaps.length - 1] : null };
  }
  function goalPlan() {
    const goal = (S.profile && S.profile.goal) || "C1";
    const lastIdx = C.reduce((m, u, i) => (u.level === goal ? i : m), C.length - 1);
    const remaining = Math.max(0, (lastIdx + 1 - S.progress.unit) * 5 - S.progress.step);
    const steps14 = Array.from({ length: 14 }, (_, i) => S.log[addDays(today(), -i)]).reduce((n, l) => n + (l ? l.steps.length : 0), 0);
    const pace = steps14 / 2; // clases por semana (últimas 2 semanas)
    const date = S.settings.goalDate || "";
    const weeksLeft = date ? Math.max(0.5, (new Date(date + "T12:00:00") - new Date(today() + "T12:00:00")) / (7 * 864e5)) : null;
    const needed = weeksLeft ? Math.ceil(remaining / weeksLeft) : null;
    const projected = pace > 0 ? addDays(today(), Math.ceil((remaining / pace) * 7)) : null;
    return { goal, remaining, pace, date, needed, projected };
  }
  const fmtDate = (d) => new Date(d + "T12:00:00").toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });
  function objectives() {
    const w = weekStats() || { studied: 0, planned: 1, speak: 0 };
    const xp = dayXP(S.log[today()]);
    const od = overdueCards();
    const lateHw = S.homework.filter((h) => h.status === "pending" && h.due < today()).length;
    const g = goalPlan();
    const st = (ok, partial) => (ok ? ["good", "✅", "Cumplido"] : partial ? ["mid", "⏳", "En curso"] : ["bad", "⚠️", "Atrasado"]);
    const list = [
      { name: "Meta diaria de puntos", val: `${xp} / ${DAILY_XP} ⚡`, p: xp / DAILY_XP, s: st(xp >= DAILY_XP, true) },
      { name: "Días de estudio esta semana", val: `${w.studied} / ${w.planned}`, p: w.studied / w.planned, s: st(w.studied >= w.planned, w.studied > 0) },
      { name: "Speaking esta semana", val: `${w.speak} / 300 palabras`, p: w.speak / 300, s: st(w.speak >= 300, w.speak > 0) },
      { name: "Repaso al día", val: od ? `${od} tarjetas atrasadas` : "Sin atrasos", p: od ? Math.max(0, 1 - od / 20) : 1, s: st(!od, od < LOCK_DUE) },
      { name: "Tareas al día", val: lateHw ? `${lateHw} atrasada(s)` : "Sin atrasos", p: lateHw ? 0 : 1, s: st(!lateHw, false) }
    ];
    if (g.needed != null) list.push({ name: `Ritmo para llegar a ${g.goal}`, val: `${g.pace.toFixed(1)} / ${g.needed} clases por semana`, p: g.needed ? g.pace / g.needed : 1, s: g.pace >= g.needed ? ["good", "✅", "Vas a tiempo"] : g.pace >= g.needed * 0.75 ? ["mid", "⏳", "Ritmo justo"] : ["bad", "⚠️", "Vas con retraso"] });
    return list;
  }
  function scoreNow() {
    const o = objectives();
    return Math.round((o.reduce((n, x) => n + Math.min(1, Math.max(0, x.p)), 0) / o.length) * 100);
  }
  // Gráfica de barras de una sola serie con línea de meta (SVG, sin librerías)
  function barChart({ data, goal, goalLabel, max, fmt = (v) => v }) {
    const W = 320, H = 150, L = 28, B = 22, T = 14, iw = W - L - 6, ih = H - B - T;
    const raw = Math.max(max || 0, goal || 0, ...data.map((d) => d.v || 0), 1);
    const step = Math.pow(10, Math.floor(Math.log10(raw))) / 2;
    const top = max && raw <= max ? max : Math.ceil((raw * 1.08) / step) * step; // tope redondo
    const y = (v) => T + ih - (v / top) * ih;
    const bw = Math.min(26, iw / data.length - 6);
    const ticks = [0, Math.round(top / 2), Math.round(top)];
    const last = data.map((d) => d.v != null).lastIndexOf(true);
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img">
      ${ticks.map((t) => `<line x1="${L}" x2="${W - 4}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${L - 4}" y="${y(t) + 3}" class="tick" text-anchor="end">${t}</text>`).join("")}
      ${data.map((d, i) => { const x = L + 3 + i * (iw / data.length) + (iw / data.length - bw) / 2; const h = d.v ? Math.max(2, (d.v / top) * ih) : 0;
        return `<g class="bcol"><rect x="${x - 3}" y="${T}" width="${bw + 6}" height="${ih}" fill="transparent"><title>${esc(d.tip)}</title></rect>
          ${h ? `<path d="M${x},${T + ih} V${T + ih - h + 4} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${T + ih} Z" class="mark"><title>${esc(d.tip)}</title></path>` : ""}
          ${i === last && d.v != null ? `<text x="${x + bw / 2}" y="${y(d.v) - 4}" text-anchor="middle" class="vlabel">${fmt(d.v)}</text>` : ""}
          <text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" class="tick">${esc(d.label)}</text></g>`; }).join("")}
      ${goal ? `<line x1="${L}" x2="${W - 4}" y1="${y(goal)}" y2="${y(goal)}" class="goal"/><text x="${L + 4}" y="${y(goal) - 4}" text-anchor="start" class="goal-l">${esc(goalLabel)}</text>` : ""}
    </svg></div>
    <details class="tableview"><summary>Ver como tabla</summary><table>${data.map((d) => `<tr><td>${esc(d.label)}</td><td>${d.v == null ? "—" : esc(fmt(d.v))}</td></tr>`).join("")}</table></details>`;
  }
  function scoreboard(compact) {
    const now = scoreNow();
    const prev = weekStats(1);
    const o = objectives();
    const okN = o.filter((x) => x.s[0] === "good").length;
    const wk = weekStats();
    const delta = prev && wk ? wk.score - prev.score : null;
    if (compact) {
      return `<section class="card score-mini" data-action="go" data-view="progress">
        <div class="score-num">${now}<span>/100</span></div>
        <div><b>Marcador de evolución</b><div class="muted">${okN} de ${o.length} objetivos cumplidos${delta != null ? ` · semana ${delta >= 0 ? "↑ +" : "↓ "}${delta}` : ""}</div>
        <div class="bar"><span style="width:${now}%"></span></div></div></section>`;
    }
    const g = goalPlan();
    const weeks = Array.from({ length: 8 }, (_, i) => weekStats(7 - i));
    const wlab = (w) => new Date(w.end + "T12:00:00").toLocaleDateString("es", { day: "numeric", month: "numeric" });
    const xpData = weeks.map((w) => w ? { label: wlab(w), v: w.xp, tip: `Semana al ${wlab(w)}: ${w.xp} puntos (${w.studied}/${w.planned} días)` } : { label: "", v: null, tip: "Sin datos" });
    const accData = weeks.map((w) => w ? { label: wlab(w), v: w.acc, tip: w.acc == null ? `Semana al ${wlab(w)}: sin ejercicios` : `Semana al ${wlab(w)}: ${w.acc}% de acierto` } : { label: "", v: null, tip: "Sin datos" });
    const vocData = weeks.map((w) => w ? { label: wlab(w), v: w.snap ? w.snap[0] : null, tip: w.snap ? `Semana al ${wlab(w)}: ${w.snap[0]} tarjetas, ${w.snap[1]} dominadas` : "Sin datos" } : { label: "", v: null, tip: "Sin datos" });
    const planned = (wk && wk.planned) || S.settings.days.length;
    return `<section class="card scoreboard">
      <h2>🏆 Marcador de evolución</h2>
      <div class="score-head"><div class="score-num big">${now}<span>/100</span></div>
        <div><div><b>${okN} de ${o.length}</b> objetivos cumplidos</div>
        ${delta != null ? `<div class="${delta >= 0 ? "up" : "down"}">${delta >= 0 ? "↑ +" : "↓ "}${delta} puntos vs. la semana pasada</div>` : '<div class="muted">La comparación semanal aparece desde tu segunda semana.</div>'}</div></div>
      <div class="objs">${o.map((x) => `<div class="obj"><div class="obj-top"><span>${esc(x.name)}</span><span class="pill ${x.s[0]}">${x.s[1]} ${x.s[2]}</span></div>
        <div class="obj-val">${esc(x.val)}</div><div class="bar"><span class="${x.s[0] === "bad" ? "low" : ""}" style="width:${Math.round(Math.min(1, Math.max(0, x.p)) * 100)}%"></span></div></div>`).join("")}</div>
    </section>
    <section class="card"><h2>🎯 Tu meta: ${g.goal}</h2>
      <p>Te faltan <b>${g.remaining} clases</b> para terminar ${g.goal}. Tu ritmo actual: <b>${g.pace.toFixed(1)} clases por semana</b>.</p>
      ${g.projected ? `<p>A este ritmo terminarías el <b>${fmtDate(g.projected)}</b>.</p>` : `<p class="muted">Completa clases esta semana para calcular tu fecha estimada.</p>`}
      ${g.date ? `<p>Tu fecha meta es el <b>${fmtDate(g.date)}</b>: necesitas <b>${g.needed} clases por semana</b>. ${g.pace >= g.needed ? "✅ Vas a tiempo." : `⚠️ Te faltan ${(g.needed - g.pace).toFixed(1)} clases por semana para llegar.`}</p>` : `<p class="muted">Pon una fecha meta y ${TEACHER} te dirá cada semana si vas a tiempo.</p>`}
      <form data-form="goalDate" class="row"><input type="date" name="goalDate" value="${g.date}" min="${addDays(today(), 7)}" aria-label="Fecha meta"><button class="btn small">${g.date ? "Cambiar fecha" : "Guardar fecha meta"}</button></form>
    </section>
    <section class="card"><h2>⚡ Puntos por semana</h2><p class="muted">La línea es tu meta semanal (${DAILY_XP} puntos × ${planned} días).</p>
      ${barChart({ data: xpData, goal: DAILY_XP * planned, goalLabel: "meta " + DAILY_XP * planned })}</section>
    <section class="card"><h2>✅ Acierto por semana</h2><p class="muted">Porcentaje de respuestas correctas. La línea marca el ${PASS}% que pide el examen.</p>
      ${barChart({ data: accData, goal: PASS, goalLabel: PASS + "%", max: 100, fmt: (v) => v + "%" })}</section>
    <section class="card"><h2>🗂 Vocabulario acumulado</h2><p class="muted">Total de tarjetas al final de cada semana.</p>
      ${barChart({ data: vocData })}</section>`;
  }
  function lessonsDone() {
    return Object.values(S.log).reduce((n, d) => n + d.steps.length, 0);
  }
  function lastStudyDay() {
    const keys = Object.keys(S.log).filter((k) => k < today() && S.log[k].steps.length).sort();
    return keys.length ? keys[keys.length - 1] : null;
  }

  // ───────────────────────── Alarmas ─────────────────────────
  async function notify(title, body) {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return false;
      const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
      if (reg) await reg.showNotification(title, { body, icon: "icon.svg", badge: "icon.svg", tag: "english-coach" });
      else new Notification(title, { body, icon: "icon.svg" });
      return true;
    } catch (e) { return false; }
  }
  function checkAlarms() {
    if (!S.profile) return;
    const now = new Date();
    const t = today();
    const hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    const studyDay = S.settings.days.includes(now.getDay());
    const doneToday = dayLog().steps.length > 0;
    if (S.settings.notify && studyDay && !doneToday && hhmm >= S.settings.studyTime && S.alarms.study !== t) {
      S.alarms.study = t; save();
      const u = curUnit();
      notify("⏰ Hora de tu clase de inglés", `Hoy: ${u.title} — ${PLAN[S.progress.step].name}. ¡Mantén tu racha de ${S.streak.count} días!`);
      showBanner(`⏰ Es hora de tu clase: <b>${esc(u.title)}</b> — ${PLAN[S.progress.step].name}`);
    }
    const due = dueCards().length;
    if (S.settings.notify && due && hhmm >= S.settings.reviewTime && S.alarms.review !== t) {
      S.alarms.review = t; save();
      notify("🔁 Repaso pendiente", `Tienes ${due} tarjetas para repasar (5 minutos).`);
    }
    const overdue = S.homework.filter((h) => h.status === "pending" && h.due < t).length;
    if (overdue && S.alarms.hw !== t && S.settings.notify && hhmm >= S.settings.studyTime) {
      S.alarms.hw = t; save();
      notify("📝 Tarea atrasada", `Tienes ${overdue} tarea(s) de escritura pendientes.`);
    }
  }
  function showBanner(html) { const b = $("#banner"); b.innerHTML = html + ' <button class="link" data-action="go" data-view="class">Empezar</button>'; b.hidden = false; }
  function buildICS() {
    const map = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
    const byday = S.settings.days.map((d) => map[d]).join(",");
    const start = new Date();
    const stamp = (d) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    const t = (hhmm) => hhmm.replace(":", "") + "00";
    const ev = (uid, summary, time, mins, desc) => [
      "BEGIN:VEVENT", "UID:" + uid + "@english-coach", "DTSTAMP:" + stamp(start) + "T000000Z",
      "DTSTART:" + stamp(start) + "T" + t(time),
      "DURATION:PT" + mins + "M", "RRULE:FREQ=WEEKLY;BYDAY=" + byday, "SUMMARY:" + summary, "DESCRIPTION:" + desc,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + summary, "TRIGGER:-PT0M", "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + summary + " en 10 minutos", "TRIGGER:-PT10M", "END:VALARM",
      "END:VEVENT"
    ];
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//English Coach//ES", "CALSCALE:GREGORIAN",
      ...ev("study", "Clase de inglés (English Coach)", S.settings.studyTime, (S.profile && S.profile.minutes) || 30, "Abre English Coach y haz la clase del día."),
      ...ev("review", "Repaso de inglés 5 min (English Coach)", S.settings.reviewTime, 10, "Repasa tus flashcards en English Coach."),
      "END:VCALENDAR"];
    saveFile("english-coach-alarmas.ics", lines.join("\r\n"), "text/calendar");
  }

  // ───────────────────────── Router ─────────────────────────
  let view = "today";
  let ctx = {}; // estado temporal de la vista
  let lxView = null; // examen de nivel abierto a mano (no se guarda)
  function go(v, extra) { lxView = null; const vs = document.getElementById("vsheet"); if (vs) vs.hidden = true; view = v; ctx = extra || {}; render(); window.scrollTo(0, 0); }

  function render() {
    const main = $("#main");
    document.querySelectorAll(".nav button").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    $("#nav").hidden = !S.profile;
    $("#streak").textContent = S.profile ? "🔥 " + S.streak.count + "  ⚡ " + dayXP(S.log[today()]) + "/" + DAILY_XP : "";
    if (!S.profile) { main.innerHTML = viewOnboarding(); return; }
    const views = { today: viewToday, class: viewClass, review: viewReview, homework: viewHomework, speaking: viewSpeaking, progress: viewProgress, guide: viewGuide, settings: viewSettings, unit: viewUnitStudy };
    main.innerHTML = (views[view] || viewToday)();
    if (view === "class" || view === "unit") afterClassRender();
  }

  // ───────────────────────── Onboarding + test de nivel ─────────────────────────
  function placementQuestions() {
    const qs = [];
    LEVELS.forEach((lv) => {
      C.filter((u) => u.level === lv).filter((_, i) => i % 2 === 0).forEach((u) => qs.push({ ...u.quiz[0], level: lv, unitId: u.id }));
    });
    return qs;
  }
  function viewOnboarding() {
    if (!ctx.stage) {
      return `<section class="card hero">
        <h1>👋 Bienvenido a tu English Coach</h1>
        <p>Un plan diario <b>desde cero (A1) hasta C1</b>, pensado para que <b>hables y entiendas</b> desde el primer día: frases reales, escucha, repetición en voz alta y repaso de lo de ayer.</p>
      </section>
      <form class="card" data-form="onboard">
        <label>¿Cómo te llamas?<input name="name" required placeholder="Tu nombre"></label>
        <label>¿Cómo está tu inglés hoy?<select name="base">
          <option value="zero">Muy básico: entiendo y hablo muy poco (empiezo por los fundamentos)</option>
          <option value="test">Tengo bases: quiero hacer el test de nivel</option></select></label>
        <label>Tu meta<select name="goal"><option value="B2">B2 – comunicarme con seguridad</option><option value="C1" selected>C1 – hablar con fluidez y precisión</option></select></label>
        <label>Minutos al día que puedes estudiar<select name="minutes"><option>20</option><option selected>30</option><option>45</option><option>60</option></select></label>
        <label>Hora de tu clase diaria<input type="time" name="studyTime" value="19:00"></label>
        <label>Hora del repaso rápido<input type="time" name="reviewTime" value="08:00"></label>
        <button class="btn primary" type="submit">Continuar → test de nivel</button>
      </form>`;
    }
    if (ctx.stage === "test") {
      const q = ctx.qs[ctx.i];
      return `<section class="card">
        <div class="muted">Test de nivel · pregunta ${ctx.i + 1} de ${ctx.qs.length}</div>
        <div class="bar"><span style="width:${(ctx.i / ctx.qs.length) * 100}%"></span></div>
        <h2 class="q">${esc(q.q)}</h2>
        <div class="options">${q.o.map((o, i) => `<button class="opt" data-action="placement" data-i="${i}">${esc(o)}</button>`).join("")}</div>
        <button class="link" data-action="placement" data-i="-1">No lo sé</button>
      </section>`;
    }
    const lv = ctx.result;
    return `<section class="card hero">
      <h1>Tu punto de partida: ${lv}</h1>
      <p>${ctx.summary}</p>
      <p>Tu plan: <b>${C.length - unitIndex(lv.toLowerCase() + "-1")} unidades</b> × 5 clases hasta C1. Cada unidad: Aprende → Practica → Escucha → Habla → Evalúa.</p>
      <button class="btn primary" data-action="finishOnboard">¡Empezar mi primera clase!</button>
      <button class="link" data-action="chooseLevel">Prefiero elegir el nivel yo</button>
      ${ctx.choose ? `<div class="row">${LEVELS.map((l) => `<button class="btn" data-action="setStartLevel" data-level="${l}">${l}</button>`).join("")}</div>` : ""}
    </section>`;
  }
  function finishPlacement() {
    const by = {};
    ctx.answers.forEach((a) => { by[a.level] = by[a.level] || [0, 0]; by[a.level][a.ok ? 0 : 1]++; });
    let start = "A2";
    for (const lv of LEVELS) { const [r, w] = by[lv] || [0, 0]; start = lv; if (r / (r + w) < 0.75) break; }
    ctx.stage = "result"; ctx.result = start;
    ctx.summary = LEVELS.map((l) => `${l}: ${(by[l] || [0])[0]}/${(by[l] || [0, 0])[0] + (by[l] || [0, 0])[1]}`).join(" · ");
  }

  // ───────────────────────── HOY ─────────────────────────
  // ¿Qué hago ahora? Una sola recomendación, en el orden del método
  function nextActivity() {
    const l = dayLog(); const due = dueCards().length; const u = curUnit(); const step = PLAN[S.progress.step];
    { const cur = todayPlan(l).find((x) => !x.done); if (cur) return { icon: cur.icon, label: cur.t, why: cur.why, view: cur.view, extra: cur.extra }; }
    const hw = S.homework.find((h) => h.status === "pending" && h.due <= today());
    if (hw) return { icon: "📝", label: "Entregar tu tarea", why: "Tienes una tarea que vence hoy o ya venció.", view: "homework", extra: { hwId: hw.id } };
    if (!l.scenes) {
      const lv = LEVELS.indexOf(currentLevel());
      const sc = SCENES().find((x) => !(S.scenes || {})[x.id] && LEVELS.indexOf(x.level) <= lv + 1) || SCENES()[0];
      if (sc) return { icon: sc.icon, label: `Vida real: ${sc.title}`, why: "Escucha y actúa una situación real en EE. UU. (5 minutos).", view: "speaking", extra: { stab: "real", sceneId: sc.id } };
    }
    if (!l.connS) return { icon: "🔗", label: "Práctica de conectores (5 min)", why: "Une oraciones, cambia tiempos y dilo tú: así se aprende a hablar con fluidez.", view: "guide", extra: { gtab: "conn" } };
    if (!l.games) return { icon: "🎮", label: "Juego: imágenes y sonidos", why: "5 minutos: mira, escucha y escribe palabras nuevas.", view: "guide", extra: { gtab: "games" } };
    if (!l.reads && LEVELS.indexOf(currentLevel()) <= 2) { const r = (window.READINGS || []).find((x) => !(S.reads || {})[x.id]); if (r) return { icon: r.icon, label: `Lectura: ${r.title}`, why: "Lee y escucha una historia corta, y responde 3 preguntas.", view: "guide", extra: { gtab: "read", reading: r.id } }; }
    if (!finished() && dayXP(l) < DAILY_XP) return { icon: step.key === "test" ? step.icon : "👩‍🏫", label: `Clase: ${u.title} · ${step.key === "test" ? step.name : "con " + TEACHER}`, why: "Sigue avanzando hasta tu meta de " + DAILY_XP + " ⚡.", view: "class" };
    return { icon: "🏆", label: "¡Meta cumplida! ¿Una clase más?", why: "Ya cumpliste hoy. Todo lo que hagas extra suma.", view: finished() ? "speaking" : "class" };
  }
  function ring(value, max, label) {
    const r = 34, c = 2 * Math.PI * r, p = Math.min(1, value / max);
    return `<svg class="ring" viewBox="0 0 84 84" role="img" aria-label="${esc(label)}"><circle cx="42" cy="42" r="${r}" class="ring-bg"/>
      <circle cx="42" cy="42" r="${r}" class="ring-fg ${p >= 1 ? "full" : ""}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 42 42)"/>
      <text x="42" y="40" text-anchor="middle" class="ring-n">${value}</text><text x="42" y="55" text-anchor="middle" class="ring-l">/${max} ⚡</text></svg>`;
  }
  function levelProgress(lv) {
    const us = C.filter((u) => u.level === lv); const first = unitIndex(us[0].id);
    const done = Math.max(0, Math.min(us.length, S.progress.unit - first));
    const steps = done * 5 + (S.progress.unit >= first && S.progress.unit < first + us.length ? S.progress.step : 0);
    return { us, done, pct: Math.round((steps / (us.length * 5)) * 100) };
  }
  function pathNodes(lv, full) {
    const { us } = levelProgress(lv);
    return `<div class="${full ? "path-full" : "path"}">${us.map((u) => { const i = unitIndex(u.id); const st = i < S.progress.unit ? "done" : i === S.progress.unit ? "now" : "locked";
      const can = (window.CAN_DO || {})[u.id] || u.title;
      return full ? `<div class="pnode ${st}"><span class="pdot">${st === "done" ? "✓" : st === "now" ? "▶" : "🔒"}</span><div><b>${esc(u.title)}</b><div class="muted">${st === "done" ? "✅ Ya puedes: " : st === "now" ? "Aprendiendo: " : "Desbloquearás: "}${esc(can)}</div>
          ${st === "now" ? `<div class="mini-steps">${PLAN.map((p, k) => `<span class="${k < S.progress.step ? "d" : k === S.progress.step ? "n" : ""}" title="${p.name}">${p.icon}</span>`).join("")}</div>` : ""}</div></div>`
        : `<span class="pdot ${st}" title="${esc(u.title)}">${st === "done" ? "✓" : st === "now" ? "▶" : ""}</span>`; }).join(full ? "" : '<span class="pline"></span>')}</div>`;
  }
  const BADGES = [
    ["first", "🎉", "Primera clase", () => lessonsDone() >= 1],
    ["streak3", "🔥", "3 días seguidos", () => S.streak.count >= 3],
    ["streak7", "🔥", "Una semana seguida", () => S.streak.count >= 7],
    ["streak30", "🏅", "30 días seguidos", () => S.streak.count >= 30],
    ["words25", "🗂", "25 palabras", () => Object.keys(S.cards).length >= 25],
    ["words100", "📚", "100 palabras", () => Object.keys(S.cards).length >= 100],
    ["words300", "🧠", "300 palabras", () => Object.keys(S.cards).length >= 300],
    ["mastered25", "💪", "25 palabras dominadas", () => Object.values(S.cards).filter((c) => c.box >= 4).length >= 25],
    ["conv1", "💬", "Primera conversación con " + TEACHER, () => Object.values(S.log).some((l) => l.convs)],
    ["conn1", "🔗", "Primer conector dominado", () => CN().some((c) => connLevel(c.id).label === "Dominado")],
    ["conn5", "⛓️", "5 conectores dominados", () => CN().filter((c) => connLevel(c.id).label === "Dominado").length >= 5],
    ["game1", "🎮", "Primer juego", () => Object.values(S.log).some((l) => l.games)],
    ["read1", "📖", "Primera lectura", () => Object.keys(S.reads || {}).length >= 1],
    ["scene1", "🇺🇸", "Primera escena real", () => Object.keys(S.scenes || {}).length >= 1],
    ["scenes5", "🗽", "5 escenas reales", () => Object.keys(S.scenes || {}).length >= 5],
    ["scenesAll", "🌎", "Todas las escenas", () => Object.keys(S.scenes || {}).length >= SCENES().length],
    ["speak500", "🎤", "500 palabras habladas", () => Object.values(S.log).reduce((n, l) => n + (l.speakingWords || 0), 0) >= 500],
    ["unit1", "🏁", "Primera unidad aprobada", () => Object.keys(S.unitScores).length >= 1],
    ["perfect", "💯", "Examen perfecto", () => Object.values(S.unitScores).some((x) => x >= 100)],
    ["hw5", "📝", "5 tareas entregadas", () => S.homework.filter((h) => h.status !== "pending").length >= 5],
    ...LEVELS.map((lv) => ["lvl" + lv, "🎓", "Nivel " + lv + " completo", () => { const us = C.filter((u) => u.level === lv); return S.progress.unit > unitIndex(us[us.length - 1].id); }])
  ];
  function newBadges() {
    S.badges = S.badges || {}; const got = [];
    BADGES.forEach(([id, icon, name, test]) => { try { if (!S.badges[id] && test()) { S.badges[id] = today(); got.push([icon, name]); } } catch (e) { /* ignorar */ } });
    return got;
  }
  // Pantalla de celebración: puntos ganados, avance del día, logros y lo que ya puedes hacer
  function celebrate({ icon, title, sub, xpBefore, canDo, closeLabel }) {
    const xpNow = dayXP(S.log[today()]);
    const gained = Math.max(0, xpNow - (xpBefore || 0));
    const badges = newBadges(); save();
    const nx = nextActivity();
    const el = $("#celebrate");
    el.innerHTML = `<div class="cel-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <canvas id="confetti" aria-hidden="true"></canvas>
      <div class="cel-icon">${icon}</div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}
      ${gained ? `<div class="cel-xp">+${gained} ⚡</div>` : ""}
      <div class="cel-goal"><span>Meta de hoy</span><div class="bar"><span id="celbar" style="width:${Math.min(100, ((xpBefore || 0) / DAILY_XP) * 100)}%"></span></div><b>${xpNow}/${DAILY_XP} ⚡${xpNow >= DAILY_XP ? " ✅" : ""}</b></div>
      ${canDo ? `<div class="cel-can">🔓 <b>Desbloqueaste:</b> ya puedes ${esc(canDo.charAt(0).toLowerCase() + canDo.slice(1))}</div>` : ""}
      ${badges.map(([i, n]) => `<div class="cel-badge">${i} <b>¡Nuevo logro!</b> ${esc(n)}</div>`).join("")}
      <div class="cel-btns">${closeLabel ? `<button class="btn" data-action="celClose">${esc(closeLabel)}</button>` : `<button class="btn" data-action="celHome">Ir al inicio</button>`}
      <button class="btn primary" data-action="celNext">▶ Siguiente: ${esc(nx.label)}</button></div></div>`;
    el.hidden = false;
    requestAnimationFrame(() => { const b = $("#celbar"); if (b) b.style.width = Math.min(100, (xpNow / DAILY_XP) * 100) + "%"; });
    confetti();
  }
  function confetti() {
    const cv = $("#confetti"); if (!cv || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    const ctx2 = cv.getContext("2d"); const W = (cv.width = cv.offsetWidth), H = (cv.height = cv.offsetHeight);
    const cs = getComputedStyle(document.documentElement);
    const cols = ["--primary", "--good", "--mid", "--bad"].map((v) => cs.getPropertyValue(v).trim() || "#2f5bea");
    const ps = Array.from({ length: 70 }, () => ({ x: W / 2, y: H * 0.25, vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 7 - 2, r: Math.random() * 4 + 3, c: cols[Math.floor(Math.random() * cols.length)], a: Math.random() * 6 }));
    let t = 0;
    (function tick() { ctx2.clearRect(0, 0, W, H); ps.forEach((p) => { p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.a += 0.2; ctx2.save(); ctx2.translate(p.x, p.y); ctx2.rotate(p.a); ctx2.fillStyle = p.c; ctx2.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx2.restore(); });
      if (++t < 90) requestAnimationFrame(tick); else ctx2.clearRect(0, 0, W, H); })();
  }
  // Plan del día: 5 pasos en orden, cada uno sabe si ya está hecho
  function todayPlan(log) {
    const due = dueCards().length, u = curUnit(), step = PLAN[S.progress.step];
    const nRev = Math.min(REVIEW_BATCH, due + (log.reviews || 0));
    const lv = LEVELS.indexOf(currentLevel());
    const sc = SCENES().find((x) => !(S.scenes || {})[x.id] && LEVELS.indexOf(x.level) <= lv + 1) || SCENES()[0];
    const rd = lv <= 2 ? (window.READINGS || []).find((x) => !(S.reads || {})[x.id]) : null;
    const listen = !log.scenes && sc ? { view: "speaking", extra: { stab: "real", sceneId: sc.id }, t: "Escucha: " + sc.title, d: "Una escena real de EE. UU.: escúchala, entiéndela y actúala" }
      : rd && !log.reads ? { view: "guide", extra: { gtab: "read" }, t: "Lee y escucha: " + rd.title, d: "Una historia corta con audio y 3 preguntas" }
      : { view: "guide", extra: { gtab: "games" }, t: "Juego de imágenes y sonidos", d: "Mira, escucha y escribe palabras" };
    const items = [
      { icon: "🔁", t: nRev ? `Repaso: ${nRev} tarjetas` : "Repaso", m: "5 min", d: nRev ? "Lo que aprendiste antes, en voz alta, para no olvidarlo" : "Hoy no tienes tarjetas pendientes", why: "Empieza siempre por aquí: repasar justo antes de olvidar es lo que fija el inglés.", done: reviewOK(), view: "review" },
      { icon: step.key === "test" ? step.icon : "👩‍🏫", t: finished() ? "Clase" : step.key === "test" ? `Clase: ${step.name}` : `Clase con ${TEACHER}`, m: "10-15 min", d: finished() ? "Plan completo" : `${u.title} · ${u.grammar.name}`, why: "Aprendes el tema nuevo con el porqué de cada cosa.", done: log.steps.length > 0 || finished(), view: "class" },
      { icon: "🔗", t: "Conectores", m: "5 min", d: "Une oraciones, cambia tiempos y dilo tú", why: "Así pasas de frases sueltas a hablar con fluidez.", done: !!log.connS, view: "guide", extra: { gtab: "conn" } },
      { icon: "🎧", m: "5 min", why: "Entrenas el oído con inglés real de EE. UU.", done: !!(log.scenes || log.reads || log.games), ...listen },
      { icon: "🗣", t: "Habla con " + TEACHER, m: "5 min", d: TEACHER + " te hace preguntas y tú respondes en voz alta", why: "Hablar todos los días es lo que te quita el miedo.", done: !!log.convs || (log.speakingWords || 0) >= 30, view: "speaking", extra: { stab: "kate" } },
    ];
    items.forEach((x, i) => { x.act = `data-action="planStep" data-i="${i}"`; });
    return items;
  }
  function viewToday() {
    const u = curUnit();
    const step = PLAN[S.progress.step];
    const t = today();
    const log = dayLog(t);
    const due = dueCards().length;
    const pendingHw = S.homework.filter((h) => h.status === "pending");
    const prev = lastStudyDay();
    const prevLog = prev ? S.log[prev] : null;
    const weak = weakTopics(3);
    const hour = new Date().getHours();
    const hello = hour < 12 ? "Good morning" : hour < 19 ? "Good afternoon" : "Good evening";
    const res = window.RESOURCES[currentLevel()];
    const pick = res[new Date().getDate() % res.length];
    const goalDone = dayXP(log) >= DAILY_XP;

    const lp = levelProgress(currentLevel());
    const nextCan = (window.CAN_DO || {})[u.id];
    const plan = todayPlan(log);
    const cur = plan.find((x) => !x.done);
    const doneN = plan.filter((x) => x.done).length;
    const hwLate = pendingHw.find((h) => h.due <= t);
    return `
    <section class="card hero home">
      <div class="muted">${new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}</div>
      <h1>${hello}, ${esc(S.profile.name.split(" ")[0])}!</h1>
      <div class="home-top">${ring(dayXP(log), DAILY_XP, "Puntos de hoy")}
        <div class="home-stats"><div class="hs"><span class="hs-n">🔥 ${S.streak.count}</span><span class="muted">días seguidos</span></div>
          <div class="hs"><span class="hs-n">${u.level} · ${lp.pct}%</span><span class="muted">del nivel ${u.level}</span></div>
          <div class="hs"><span class="hs-n">${doneN}/${plan.length}</span><span class="muted">pasos de hoy</span></div></div></div>
    </section>

    ${currentLevel() === "A2" && !Object.keys(S.unitScores).some((k) => k.startsWith("a2")) ? `<section class="card hint">
      <b>¿Te sientes con muy poca base?</b> Te recomiendo empezar por <b>A1 · Fundamentos</b>: clases paso a paso desde cero, con el porqué de cada cosa.
      <button class="btn primary" data-action="changeLevel" data-level="A1">Empezar en A1</button></section>` : ""}

    <section class="card today-plan">
      <div class="row between"><h2>📋 Tu clase de hoy</h2><span class="muted">unos 30 min</span></div>
      <p class="muted">Toca el botón azul: la app te lleva paso a paso, en este orden.</p>
      ${cur ? `<button class="btn primary big continue" ${cur.act}><span>▶</span> ${doneN ? "Seguir" : "Empezar"}: paso ${plan.indexOf(cur) + 1} · ${esc(cur.t)}</button>
        <p class="muted center">${esc(cur.why)}</p>`
      : `<div class="center"><div class="cel-icon">🏆</div><b>¡Terminaste la clase de hoy!</b><p class="muted">Si quieres más, avanza otro paso de tu clase o practica lo que quieras en 📚 Aprender.</p>
        <button class="btn primary big" data-action="go" data-view="class">Una clase más</button></div>`}
      <ol class="tsteps">${plan.map((x, i) => `<li class="tstep ${x.done ? "done" : x === cur ? "now" : ""}">
        <button class="tstep-b" ${x.act}><span class="tnum">${x.done ? "✓" : i + 1}</span>
        <span class="tbody"><b>${x.icon} ${esc(x.t)}</b><small>${esc(x.d)}</small></span><span class="tmin">${x.m}</span></button></li>`).join("")}</ol>
      ${hwLate ? `<button class="btn small hw-chip" data-action="go" data-view="homework">📝 Además tienes una tarea ${hwLate.due < t ? "atrasada" : "para hoy"}: entrégala</button>` : ""}
    </section>

    <details class="more"><summary>Más: tu camino, tu profesora, marcador, lo de ayer, recomendados…</summary>
    <section class="card path-card" data-action="go" data-view="progress">
      <div class="row between"><h2>🗺 Mi camino · ${u.level}</h2><span class="muted">${lp.done}/${lp.us.length} unidades</span></div>
      ${pathNodes(u.level, false)}
      ${nextCan ? `<p>🔓 <b>Próximo logro:</b> ${esc(nextCan)}</p>` : ""}
    </section>
    ${teacherCard()}
    ${scoreboard(true)}


    ${prevLog ? `<section class="card">
      <h2>🧠 Lo que hiciste ${prev === addDays(t, -1) ? "ayer" : "la última vez (" + prev + ")"}</h2>
      <ul class="clean">${prevLog.steps.map((s) => `<li>${PLAN.find((p) => p.key === s.step).icon} ${esc(s.title)} — ${PLAN.find((p) => p.key === s.step).name}${s.score != null ? ` <span class="pill">${s.score}%</span>` : ""}</li>`).join("")}</ul>
      ${prevLog.mistakes.length ? `<p class="muted">Errores que cometiste: ${prevLog.mistakes.slice(0, 3).map((m) => `<span class="pill bad">${esc(m.q || m.front || "")}</span>`).join(" ")}</p>` : ""}
      <button class="btn" data-action="warmup">⚡ Calentamiento: 5 preguntas de lo de ${prev === addDays(t, -1) ? "ayer" : "la última vez"}</button>
    </section>` : ""}

    ${weak.length ? `<section class="card">
      <h2>🎯 Dónde debes repasar</h2>
      ${weak.map((w) => `<div class="weak"><div><b>${esc(w.unit.grammar.name)}</b><div class="muted">${w.unit.level} · ${esc(w.unit.title)} · acierto ${w.p}%</div></div>
        <div class="row"><button class="btn small" data-action="studyUnit" data-unit="${w.id}">Repasar</button>
        <a class="btn small" target="_blank" rel="noopener" href="${ytLink(w.unit.yt)}">▶ YouTube</a></div></div>`).join("")}
    </section>` : ""}

    <section class="card">
      <h2>🎧 Recomendado para hoy (${currentLevel()})</h2>
      <p><b>${esc(pick.t)}</b></p>
      <div class="row">
        ${pick.y ? `<a class="btn small" target="_blank" rel="noopener" href="${ytLink(pick.y)}">▶ YouTube</a>` : ""}
        ${pick.s ? `<a class="btn small" target="_blank" rel="noopener" href="${spLink(pick.s)}">🎙 Spotify</a>` : ""}
        <a class="btn small" target="_blank" rel="noopener" href="${ytLink(u.yt)}">▶ Video del tema: ${esc(u.grammar.name)}</a>
      </div>
      <p class="muted">Tip: escucha 10-15 min al día. Primero con subtítulos en inglés, luego sin ellos.</p>
    </section>
    <section class="card"><h2>🩺 ¿Funciona el micrófono y el profesor IA?</h2><p class="muted">Pruébalo con tu cuenta en un minuto.</p>
      <button class="btn" data-action="openDiag">Probar mi app</button></section></details>`;
  }

  // ───────────────────────── MÉTODO: rutina diaria ─────────────────────────
  function routineCard(log, due) {
    const blocks = [
      { done: log.reviews > 0 || (!due && Object.keys(S.cards).length > 0), icon: "🔁", t: "Repaso", m: "5 min", d: "Tarjetas de ayer en voz alta", act: `data-action="go" data-view="review"` },
      { done: log.steps.length > 0, icon: "📘", t: "Clase del día", m: "10-15 min", d: "Un paso del plan", act: `data-action="go" data-view="class"` },
      { done: !!log.listened, icon: "🎧", t: "Escucha real", m: "10 min", d: "Video o podcast del tema, repitiendo frases", act: `data-action="listened" href="${ytLink(curUnit().yt)}" target="_blank" rel="noopener"`, a: true },
      { done: log.speakingWords >= 30, icon: "🎤", t: "Habla", m: "5 min", d: "Una escena de la vida real en EE. UU., en voz alta", act: `data-action="go" data-view="speaking"` }
    ];
    const n = blocks.filter((b) => b.done).length;
    return `<section class="card">
      <h2>🗓 Tu rutina de hoy (30 min) <span class="pill ${n === 4 ? "good" : ""}">${n}/4</span></h2>
      <div class="routine">${blocks.map((b) => { const tag = b.a ? "a" : "button"; return `<${tag} class="rblock ${b.done ? "done" : ""}" ${b.act}><span class="ri">${b.done ? "✅" : b.icon}</span><span><b>${b.t}</b> <span class="muted">${b.m}</span><br><span class="muted">${b.d}</span></span></${tag}>`; }).join("")}</div>
      <details><summary>¿Por qué este método funciona?</summary>
        <p class="muted">La app combina los métodos con más evidencia de resultados:</p>
        <ul class="clean">
          <li><b>Recuerdo activo con voz:</b> en el entrenamiento ves el español y lo dices en inglés antes de ver la respuesta. Obligar al cerebro a producir la frase la fija mucho más que leerla.</li>
          <li><b>Dominio antes de avanzar:</b> no pasas de unidad sin ${PASS}% en el examen, la tarea entregada y el speaking hecho.</li>
          <li><b>Frases completas, no palabras sueltas:</b> los nativos hablan en bloques (“Can I have…?”, “I'm from…”). Memoriza bloques y podrás armar frases sin traducir.</li>
          <li><b>Escuchar mucho y entender:</b> el oído va primero. 10 minutos diarios de inglés real que casi entiendes valen más que una hora de gramática.</li>
          <li><b>Repetir en voz alta (shadowing):</b> imitar audio de nativos entrena pronunciación, ritmo y confianza al mismo tiempo.</li>
          <li><b>Hablar desde el día 1:</b> equivocarse es parte del método. Primero repites un ejemplo, después lo dices con tu vida.</li>
          <li><b>Repaso espaciado:</b> repasar justo antes de olvidar fija lo aprendido para siempre. Por eso cada día empiezas con lo de ayer.</li>
          <li><b>Poco pero todos los días:</b> 30 minutos diarios superan a 3 horas un solo día. La racha 🔥 y la meta de ${DAILY_XP} puntos ⚡ te mantienen constante.</li>
          <li><b>Feedback inmediato con el porqué:</b> cada error se explica al momento y vuelve a tu repaso hasta que lo domines.</li>
        </ul></details>
    </section>`;
  }

  // ───────────────────────── CLASE ─────────────────────────
  // ───────────────────────── 🎓 Examen de nivel ─────────────────────────
  // Decide si ya dominas un nivel (A1, A2…) midiendo 4 habilidades: gramática, escucha, armar oraciones y hablar.
  const LX_SEC = { grammar: ["🧩", "Gramática"], listen: ["🎧", "Entender al escuchar"], build: ["🧱", "Armar oraciones"], speak: ["🗣", "Hablar / producir"] };
  const LX_MIN_SEC = 60;
  function certLevel() { let top = null; LEVELS.forEach((l) => { if ((S.levelCert || {})[l]) top = l; }); return top; }
  function buildLevelExam(lv) {
    const us = C.filter((u) => u.level === lv);
    const items = [];
    shuffle(us.flatMap((u) => u.quiz.map((q) => ({ ...q, unitId: u.id })))).slice(0, 8)
      .forEach((q) => items.push({ sec: "grammar", q: q.q, o: q.o, a: q.a, w: q.w || "", unitId: q.unitId }));
    const voc = shuffle(us.flatMap((u) => u.vocab.map((v) => ({ en: v[0].split(" / ")[0], es: v[1], ex: v[2] || "", unitId: u.id }))));
    voc.slice(0, 6).forEach((v) => {
      const wrong = shuffle(voc.filter((x) => x.es !== v.es)).slice(0, 3).map((x) => x.es);
      const o = shuffle([v.es, ...wrong]); items.push({ sec: "listen", say: v.en, o, a: o.indexOf(v.es), unitId: v.unitId, w: `<b>${esc(v.en)}</b> = ${esc(v.es)}` });
    });
    shuffle(voc.filter((v) => { const n = (v.ex.match(/[A-Za-z']+/g) || []).length; return n >= 4 && n <= 9; })).slice(0, 4).forEach((v) => {
      const target = v.ex.replace(/[.!?]+$/, "").replace(/\s+/g, " ").trim();
      items.push({ sec: "build", target, pieces: shuffle(target.split(" ")), built: [], unitId: v.unitId });
    });
    shuffle(us.filter((u) => (window.SPEAKING_ES || {})[u.id])).slice(0, 2).forEach((u) => items.push({ sec: "speak", es: window.SPEAKING_ES[u.id], en: u.speaking, unitId: u.id }));
    return { lv, i: 0, items, res: [], started: today() };
  }
  function levelCard() {
    const lv = currentLevel(), cert = certLevel(), us = C.filter((u) => u.level === lv);
    const done = us.filter((u) => unitIndex(u.id) < S.progress.unit).length, nextLv = LEVELS[LEVELS.indexOf(lv) + 1];
    const hist = ((S.levelExams || {})[lv] || []).slice(-1)[0];
    return `<section class="card lvl-card"><h2>🎓 ¿En qué nivel estoy?</h2>
      <div class="lvl-now"><div><small class="muted">Nivel comprobado con examen</small><b>${cert || "Todavía ninguno"}</b></div><div><small class="muted">Nivel que estás estudiando</small><b>${lv}</b></div></div>
      ${nextLv ? `<p><b>Para pasar a ${nextLv}</b> necesitas dos cosas:</p>
      <div class="lvl-req ${done >= us.length ? "ok" : ""}">${done >= us.length ? "✅" : "⬜"} Terminar las ${us.length} unidades de ${lv} <span class="muted">(${done}/${us.length})</span></div>
      <div class="lvl-req ${(S.levelCert || {})[lv] ? "ok" : ""}">${(S.levelCert || {})[lv] ? "✅" : "⬜"} Aprobar el <b>examen de nivel ${lv}</b>: 80% o más en total y al menos ${LX_MIN_SEC}% en cada habilidad</div>` : ""}
      ${hist ? `<p class="muted small">Tu último examen de ${lv} (${hist.date}): <b>${hist.overall}%</b> ${hist.pass ? "✅ aprobado" : "— aún no"}</p>${lxBars(hist.sec)}` : ""}
      <p class="muted small">El examen mide 4 cosas: gramática, entender al escuchar, armar oraciones y hablar. Si crees que ya dominas ${lv}, puedes presentarlo antes de terminar las unidades: si lo apruebas, pasas directo a ${nextLv || "el final"}.</p>
      ${(S.levelCert || {})[lv] ? "" : `<button class="btn primary" data-action="lxIntro" data-lv="${lv}">🎓 Presentar el examen de nivel ${lv} (unos 10 minutos)</button>`}</section>`;
  }
  const lxBars = (sec) => `<div class="lx-bars">${Object.entries(LX_SEC).map(([k, [ic, n]]) => sec[k] == null ? "" : `<div class="lx-bar"><span>${ic} ${n}</span><div class="bar"><span style="width:${sec[k]}%" class="${sec[k] >= 80 ? "ok" : sec[k] >= LX_MIN_SEC ? "mid" : "no"}"></span></div><b>${sec[k]}%</b></div>`).join("")}</div>`;
  function levelExamPage(lv) {
    const X = ctx.lx && ctx.lx.lv === lv ? ctx.lx : null;
    if (window.__EC_TEST) window.__EC_TEST.lx = () => ctx.lx;
    const nextLv = LEVELS[LEVELS.indexOf(lv) + 1];
    if (!X) return `<section class="card hero slim"><h1>🎓 Examen de nivel ${lv}</h1></section>
      <section class="card"><p>${S.progress.levelExam === lv ? `¡Terminaste todas las unidades de <b>${lv}</b>! 🎉 Antes de pasar a <b>${nextLv}</b>, este examen comprueba que de verdad dominas ${lv}.` : `Este examen comprueba si ya dominas <b>${lv}</b>. Si lo apruebas, pasas directo a <b>${nextLv}</b>.`}</p>
        <p><b>Son 20 preguntas en 4 partes:</b></p>
        <div class="lx-parts">${Object.values(LX_SEC).map(([ic, n]) => `<div>${ic} ${n}</div>`).join("")}</div>
        <p>Para aprobar: <b>80% o más</b> en total y <b>al menos ${LX_MIN_SEC}%</b> en cada parte. Si no lo apruebas, te digo exactamente qué repasar y lo puedes repetir cuando quieras.</p>
        <p class="muted small">💡 No uses traductor: el examen sirve para saber dónde estás de verdad.</p>
        <button class="btn primary big" data-action="lxStart" data-lv="${lv}">Empezar el examen</button>
        ${S.progress.levelExam === lv ? "" : `<button class="link" data-action="lxCancel">Volver</button>`}</section>`;
    if (X.done) return lxResult(X);
    const it = X.items[X.i], [ic, secName] = LX_SEC[it.sec];
    const bar = `<div class="muted">${ic} ${secName} · pregunta ${X.i + 1} de ${X.items.length}</div><div class="bar"><span style="width:${(X.i / X.items.length) * 100}%"></span></div>`;
    const fb = it.result != null ? `<div class="lx-fb ${it.result ? "ok" : "no"}">${it.result ? "✅ ¡Correcto!" : "❌ No era esa."} ${it.sec === "build" && !it.result ? `<br>Era: <b>${esc(it.target)}</b>` : ""}${it.sec === "speak" ? it.note : ""}${it.w ? `<div class="small">${it.w}</div>` : ""}
      <button class="btn primary" data-action="lxNext">${X.i + 1 < X.items.length ? "Continuar" : "Ver mi resultado"}</button></div>` : "";
    let body = "";
    if (it.sec === "grammar") body = `<p class="muted small">Elige la respuesta correcta.</p><h2 class="q">${esc(it.q)}</h2>
      <div class="options">${it.o.map((o, k) => `<button class="opt ${it.pick === k ? (it.result ? "right" : "wrong") : it.pick != null && k === it.a ? "right" : ""}" data-action="lxAns" data-i="${k}" ${it.pick != null ? "disabled" : ""}>${esc(o)}</button>`).join("")}</div>`;
    else if (it.sec === "listen") body = `<p class="muted small">Escucha y elige qué significa. Puedes escucharla las veces que quieras.</p>
      <div class="row center"><button class="btn big" data-action="say" data-text="${esc(it.say)}">🔊 Escuchar</button><button class="btn" data-action="saySlow" data-text="${esc(it.say)}">🐢 Lento</button></div>
      <div class="options">${it.o.map((o, k) => `<button class="opt ${it.pick === k ? (it.result ? "right" : "wrong") : it.pick != null && k === it.a ? "right" : ""}" data-action="lxAns" data-i="${k}" ${it.pick != null ? "disabled" : ""}>${esc(o)}</button>`).join("")}</div>`;
    else if (it.sec === "build") body = `<p class="muted small">Toca las palabras en el orden correcto para armar la oración.</p>
      <div class="lx-built">${it.built.map((w, k) => `<button class="chip-btn" data-action="lxUnpick" data-j="${k}" ${it.result != null ? "disabled" : ""}>${esc(w)}</button>`).join("") || '<span class="muted">Tu oración aparecerá aquí…</span>'}</div>
      <div class="lx-pieces">${it.pieces.map((w, k) => `<button class="chip-btn ghost" data-action="lxPick" data-j="${k}">${esc(w)}</button>`).join("")}</div>
      ${it.result == null && !it.pieces.length ? `<button class="btn primary" data-action="lxBuildCheck">Revisar</button>` : ""}`;
    else body = `<p class="muted small">Responde en inglés. Escribe o usa el 🎤 de tu teclado para dictar.</p>
      <h2 class="q">${esc(it.es)}</h2><p class="muted small">🇺🇸 ${esc(it.en)}</p>
      ${it.result == null ? `<form data-form="lxSpeak"><textarea name="t" rows="5" placeholder="Write your answer in English…"></textarea><button class="btn primary">Enviar mi respuesta</button></form>` : `<div class="transcript">${esc(it.text)}</div>`}`;
    return `<section class="card hero slim"><h1>🎓 Examen de nivel ${lv}</h1></section><section class="card lx">${bar}${body}${fb}</section>`;
  }
  function lxScore(X) {
    const sec = {}; Object.keys(LX_SEC).forEach((k) => { const its = X.items.filter((x) => x.sec === k); if (its.length) sec[k] = Math.round((its.reduce((n, x) => n + (x.score != null ? x.score : x.result ? 1 : 0), 0) / its.length) * 100); });
    const vals = Object.values(sec); const overall = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    return { sec, overall, pass: overall >= 80 && vals.every((v) => v >= LX_MIN_SEC) };
  }
  function lxResult(X) {
    const r = X.r, lv = X.lv, nextLv = LEVELS[LEVELS.indexOf(lv) + 1];
    const weakUnits = [...new Set(X.items.filter((x) => !(x.score != null ? x.score >= 0.5 : x.result)).map((x) => x.unitId))].map((id) => C[unitIndex(id)]).filter(Boolean);
    const weakSecs = Object.entries(r.sec).filter(([, v]) => v < 80).map(([k]) => LX_SEC[k][1]);
    return `<section class="card hero slim"><h1>${r.pass ? `🎉 ¡Aprobaste ${lv}!` : `📋 Resultado del examen ${lv}`}</h1></section>
      <section class="card"><div class="lx-total ${r.pass ? "ok" : ""}"><b>${r.overall}%</b><span>${r.pass ? `Ya tienes el nivel <b>${lv}</b> comprobado.${nextLv ? ` Sigues con <b>${nextLv}</b>.` : ""}` : `Necesitas 80% en total y ${LX_MIN_SEC}% en cada parte. Todavía no pasas a ${nextLv || "el siguiente nivel"}.`}</span></div>
        ${lxBars(r.sec)}
        ${weakSecs.length ? `<p>💪 <b>Lo que más debes reforzar:</b> ${weakSecs.join(", ")}.</p>` : ""}
        ${!r.pass && weakUnits.length ? `<p><b>Repasa estas unidades:</b></p><ul>${weakUnits.map((u) => `<li>${esc(u.title)}</li>`).join("")}</ul><p class="muted small">Lo que fallaste quedó en tus tarjetas para repasarlo. Puedes repetir el examen cuando quieras (las preguntas cambian).</p>` : ""}
        <div class="row">${r.pass ? `<button class="btn primary big" data-action="lxDone">${nextLv ? `Empezar ${nextLv}` : "Continuar"}</button>` : `<button class="btn primary" data-action="lxStart" data-lv="${lv}">🔁 Repetir el examen</button><button class="btn" data-action="lxDone">Salir y repasar</button>`}</div></section>`;
  }
  function lxFinish() {
    const X = ctx.lx; X.r = lxScore(X); X.done = true;
    S.levelExams = S.levelExams || {}; (S.levelExams[X.lv] = S.levelExams[X.lv] || []).push({ date: today(), overall: X.r.overall, sec: X.r.sec, pass: X.r.pass });
    X.items.forEach((x) => { if (x.sec === "build" && !x.result) addCard("level", x.target, "🧱 Examen " + X.lv + ": arma esta oración", ""); if (x.sec === "listen" && !x.result) addCard("level", x.say, x.o[x.a], ""); });
    if (X.r.pass) {
      S.levelCert = S.levelCert || {}; S.levelCert[X.lv] = today();
      const first = C.findIndex((u) => u.level === LEVELS[LEVELS.indexOf(X.lv) + 1]);
      if (S.progress.levelExam === X.lv) S.progress.levelExam = null;
      else if (first > -1 && S.progress.unit < first) { S.progress.unit = first; S.progress.step = 0; }
    }
    save(); sfx(X.r.pass);
  }

  // ───────────── 💬 Pregúntale a Kate: dudas sueltas de lo que dicen los nativos ─────────────
  const ASK_EX = ["¿Por qué dicen “gonna” en vez de “going to”?", "¿Qué significa “I'm down” y cuándo lo dicen?", "¿Por qué dicen “How's it going?” y no “How are you?”", "¿Qué quiere decir “my bad”?", "Escuché “I'm good” cuando ofrecen algo, ¿por qué?"];
  function askPage() {
    const on = window.AI.enabled(); const list = (S.asks || []).slice().reverse(); const a = ctx.askBusy;
    return `<section class="card kl">
      ${klKate(`Hi ${firstName()}! Ask me anything you hear from native speakers.`, `¡Hola ${firstName()}! Pregúntame cualquier cosa que escuches a los nativos: una palabra, una frase o algo que no entiendas por qué lo dicen así. Escríbeme en español.`)}
      ${on ? `<form data-form="askKate"><textarea name="q" id="askInput" rows="3" placeholder="Ej: Escuché que dicen “I'm down”, ¿qué significa y por qué lo dicen?">${esc(ctx.askDraft || "")}</textarea>
          <div class="row"><button class="btn primary" ${a ? "disabled" : ""}>${a ? "Kate está pensando…" : "Preguntarle a Kate"}</button></div>
          <p class="muted small">💡 Puedes dictar tu pregunta con el 🎤 del teclado.</p></form>
        <div class="kl-sug"><div class="muted small">Ideas de preguntas (toca una):</div>${ASK_EX.map((q) => `<button class="kl-chip" data-action="askEx" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>`
      : `<div class="notice"><b>Esta sección necesita el profesor IA.</b> Para explicarte cualquier frase, Kate usa la IA de Claude con tu cuenta, y en este dispositivo no está disponible.<br><span class="muted">Revisa si funciona en <b>Hoy → “Más…” → 🩺 Probar mi app</b>. En el computador (Chrome o la app de escritorio de Claude) suele funcionar.</span></div>`}
    </section>
    ${list.map((x, i) => askCard(x, list.length - 1 - i)).join("")}`;
  }
  function askCard(x, idx) {
    const r = x.r || {}; const ph = r.phrase || "";
    const saved = ph && S.cards["ask:" + ph.toLowerCase().slice(0, 60)];
    return `<section class="card ask-card">
      <div class="kl-msg me"><div class="kl-bubble">${esc(x.q)}</div></div>
      ${r.error ? `<p class="pill bad">${esc(r.error)}</p>` : `
      ${ph ? `<div class="ask-ph"><button class="icon" data-action="say" data-text="${esc(ph)}">🔊</button><button class="icon" data-action="saySlow" data-text="${esc(ph)}">🐢</button> <b>${esc(ph)}</b></div>` : ""}
      ${r.meaning ? `<p>📍 <b>Qué significa:</b> ${esc(r.meaning)}</p>` : ""}
      ${r.literal ? `<p class="muted">🔤 <b>Palabra por palabra:</b> ${esc(r.literal)}</p>` : ""}
      ${r.why ? `<div class="kl-why">🤔 <b>¿Por qué lo dicen así?</b> ${md(r.why)}</div>` : ""}
      ${r.when ? `<p>🗣 <b>Cuándo y con quién:</b> ${esc(r.when)}</p>` : ""}
      ${r.sound ? `<p>👂 <b>Cómo suena:</b> ${esc(r.sound)}</p>` : ""}
      ${r.formal ? `<p>📘 <b>Forma “de libro”:</b> ${esc(r.formal)}</p>` : ""}
      ${(r.examples || []).length ? `<div class="kl-ex"><b>💬 Ejemplos de EE. UU.:</b>${r.examples.slice(0, 4).map((e) => `<div><button class="icon" data-action="say" data-text="${esc(e[0] || "")}">🔊</button> ${esc(e[0] || "")} <button class="reveal" data-action="reveal">👆</button><span class="es" hidden>${esc(e[1] || "")}</span></div>`).join("")}</div>` : ""}
      ${r.careful ? `<p>⚠️ <b>Ojo:</b> ${esc(r.careful)}</p>` : ""}
      ${r.answer ? `<div class="kl-why">${md(r.answer)}</div>` : ""}
      <div class="row">${ph ? `<button class="btn small" data-action="askSave" data-i="${idx}" ${saved ? "disabled" : ""}>${saved ? "✅ En tus tarjetas" : "➕ Guardar en mis tarjetas"}</button>` : ""}
        <button class="btn small" data-action="askListen" data-i="${idx}">🔊 Escuchar a Kate</button>
        <button class="link small" data-action="askMore" data-i="${idx}">Preguntar más sobre esto</button></div>`}
    </section>`;
  }
  async function askKate(q) {
    ctx.askBusy = true; ctx.askDraft = ""; rerenderKeepScroll();
    const item = { q, at: Date.now(), r: null };
    try {
      const txt = await window.AI.raw({ effort: "medium", system: `You are ${TEACHER}, a warm American English teacher. Your student is a native Spanish speaker at level ${currentLevel()} who wants to understand how people REALLY talk in the United States. She asks, in Spanish, about a word, phrase or expression she heard (or a general doubt). Explain it like to a child: very simple Spanish, short sentences, no grammar jargon (or explain any term you use). Always American English. Reply ONLY with JSON:
{"phrase": "the English phrase she asks about, correctly written (empty if none)",
 "meaning": "what it means, in Spanish (1 sentence)",
 "literal": "word-by-word translation in Spanish, if useful (else empty)",
 "why": "WHY natives say it this way, in simple Spanish (2-4 short sentences): the logic, the history or the sound change",
 "when": "when and with whom it is used (casual/formal, friends/work), in Spanish",
 "sound": "how it sounds in fast speech, with Spanish-style spelling, e.g. gonna = 'gána' (or empty)",
 "formal": "the 'textbook' equivalent (or empty)",
 "examples": [["natural US example 1", "traducción"], ["example 2", "traducción"], ["example 3", "traducción"]],
 "careful": "one typical mistake or warning for Spanish speakers (or empty)",
 "answer": "only if the question is not about a specific phrase: the full answer in simple Spanish, markdown bullets allowed (else empty)"}
If the phrase is offensive, explain it calmly and say when NOT to use it. If you are not sure what she heard, propose the most likely phrase and say so in "why".`, messages: [{ role: "user", content: q }] });
      item.r = JSON.parse((txt.match(/\{[\s\S]*\}/) || ["{}"])[0]);
    } catch (err) { item.r = { error: err && err.message ? err.message : "No se pudo responder. Intenta otra vez." }; }
    S.asks = (S.asks || []).concat(item).slice(-30); ctx.askBusy = false; save(); rerenderKeepScroll();
    if (item.r && item.r.phrase) speakAfter(item.r.phrase);
  }
  // ───────────────────────── 👩‍🏫 Clase con Kate ─────────────────────────
  // Una clase = una conversación guiada: escuchar → entender → aprender una cosa → Kate pregunta y tú respondes → repaso → cierre
  const klName = (t) => String(t || "").replace(/\{name\}/g, firstName());
  const klNorm = (t) => String(t || "").toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9'\s]/g, " ").replace(/\s+/g, " ").trim();
  const klSlow = (u) => (u.level === "A1" ? 0.8 : u.level === "A2" ? 0.9 : 1) * S.settings.rate;
  function klGenerate(u) {
    const E = (window.EXPLAIN || {})[u.id]; const v = u.vocab; const ui = unitIndex(u.id);
    const rot = (a, k) => a.slice(k % a.length).concat(a.slice(0, k % a.length));
    const scene = { where: "🎧 " + u.title, es: "Escucha frases reales con las palabras de hoy.", lines: v.slice(0, 6).map((x, i) => [i % 2 ? "Alex" : "Kate", x[2], x[0] + " = " + x[1]]) };
    const check = [0, 3, 5].map((k, j) => { const x = v[k]; const opts = rot([x[1], v[(k + 1) % v.length][1], v[(k + 4) % v.length][1]], ui + j); return { listen: x[0], q: "Escucha la palabra: ¿qué significa?", o: opts, a: opts.indexOf(x[1]), why: `“${x[0]}” = ${x[1]}. Ejemplo: <i>${esc(x[2])}</i>` }; });
    const teach = [{ t: u.grammar.name, why: E ? E.purpose + (E.why ? "<br><br>" + E.why : "") : u.grammar.explain, formulas: E ? E.formulas : null, ex: u.grammar.examples.slice(0, 3).map((e) => [e, ""]), say: u.grammar.examples[0] }];
    if (E && E.mistakes && E.mistakes.length) teach.push({ t: "Los errores típicos (y por qué)", why: E.mistakes.map((m) => `❌ <s>${esc(m[0])}</s> → ✅ <b>${esc(m[1])}</b><br><span class="muted">${m[2]}</span>`).join("<br><br>"), ex: [], say: E.mistakes[0][1] });
    const ask = [1, 2, 6].map((k) => { const x = v[k]; const w = x[0].toLowerCase().split(/[\s/]+/).filter((y) => y.length > 2)[0] || x[0].toLowerCase();
      return { k: `Tell me a sentence with “${x[0]}”.`, es: `Di una frase (sobre ti, si puedes) con “${x[0]}” (${x[1]}).`, need: [w.replace(/[^a-z']/g, "").slice(0, 5)], sug: [[x[2], ""]], fix: `Usa “${x[0]}”. Por ejemplo: <i>${esc(x[2])}</i>`, reply: "" }; });
    ask.push({ k: u.speaking, es: (window.SPEAKING_ES || {})[u.id] || "", need: [], min: u.level === "A2" ? 12 : 20, sug: [], fix: "Di más detalles: ¿cuándo?, ¿dónde?, ¿con quién?, ¿por qué?", reply: "Thanks for sharing that!" });
    return { intro: [`Today: ${u.title}. Listen first, then answer my questions.`, `Hoy: “${u.title}”. Primero escuchas y después respondes mis preguntas.`], scene, check, teach, ask };
  }
  function klBeats(u) {
    if (ctx.klB && ctx.klB.u === u.id) return ctx.klB.beats;
    const L = (window.KATE_LESSONS || {})[u.id] || klGenerate(u);
    const beats = [{ t: "intro", L }, { t: "scene", L }];
    L.check.forEach((c, j) => { c = Array.isArray(c) ? { q: c[0], o: c[1], a: c[2], why: c[3] } : c;
      const r = (unitIndex(u.id) + j * 2 + 1) % c.o.length; const o = c.o.slice(r).concat(c.o.slice(0, r)); // la respuesta correcta no siempre va primero
      beats.push({ t: "check", c: { ...c, o, a: o.indexOf(c.o[c.a]) }, L }); });
    L.teach.forEach((x) => beats.push({ t: "teach", x }));
    L.ask.forEach((q) => beats.push({ t: "ask", q, u: u.id }));
    const ui = unitIndex(u.id); const prev = C.slice(Math.max(0, ui - 3), ui).filter((p) => (window.KATE_LESSONS || {})[p.id]);
    prev.slice(-2).forEach((p, j) => { const asks = window.KATE_LESSONS[p.id].ask; beats.push({ t: "ask", q: asks[(ui + j) % asks.length], u: p.id, recall: p.title }); });
    beats.push({ t: "end" });
    ctx.klB = { u: u.id, beats };
    return beats;
  }
  function klState(u) {
    if (!S.kl || S.kl.u !== u.id) S.kl = { u: u.id, i: 0, ok: 0, n: 0, said: [], words: 0, started: Date.now() };
    return S.kl;
  }
  function klBar(u, k, beats) {
    return `<section class="card hero slim">
      <div class="muted">${u.level} · Unidad ${unitIndex(u.id) + 1}/${C.length} · 👩‍🏫 Clase con ${TEACHER}</div>
      <h1>${esc(u.title)}</h1>
      <div class="kl-bar"><span style="width:${Math.round((100 * k.i) / (beats.length - 1))}%"></span></div>
      <div class="muted small">Paso ${Math.min(k.i + 1, beats.length)} de ${beats.length} · después: 📝 examen de la unidad</div>
    </section>`;
  }
  const klKate = (en, es, extra) => `<div class="kl-msg"><span class="avatar">👩‍🏫</span><div class="kl-bubble">
      <div class="kl-en">${esc(en)} <button class="icon" data-action="klSay" data-text="${esc(en)}" aria-label="Escuchar">🔊</button></div>
      ${es ? `<button class="reveal" data-action="reveal">👆 Ver en español</button><div class="es" hidden>${esc(es)}</div>` : ""}${extra || ""}</div></div>`;
  function viewKateClass(u) {
    const beats = klBeats(u); const k = klState(u); if (k.i >= beats.length) k.i = beats.length - 1;
    const b = beats[k.i]; const st = ctx.kls || (ctx.kls = {});
    if (st.i !== k.i) { ctx.kls = { i: k.i }; ctx.klAuto = true; }
    const s = ctx.kls; let body = "";
    const next = (label) => `<button class="btn primary big" data-action="klNext">${label || "Siguiente →"}</button>`;
    if (b.t === "intro") {
      body = `<section class="card kl">${klKate(klName(b.L.intro[0]), klName(b.L.intro[1]))}
        <div class="kl-how"><b>Así es la clase de hoy:</b><ol>
          <li>🎧 <b>Escuchas</b> una conversación real de EE. UU. (sin leer).</li>
          <li>❓ Te pregunto si <b>entendiste</b>.</li>
          <li>💡 Te <b>enseño</b> lo importante, con el porqué.</li>
          <li>🗣 Yo te <b>pregunto</b> y tú <b>respondes</b> en inglés. Te corrijo al momento.</li>
          <li>🏁 Al final, las frases nuevas van a tus <b>tarjetas</b> y presentas el examen.</li></ol></div>
        ${next("▶ Empezar la clase")}</section>`;
    } else if (b.t === "scene") {
      const sc = b.L.scene;
      body = `<section class="card kl"><div class="kl-tag">🎧 Escucha primero</div>
        <h2>${esc(sc.where)}</h2><p class="muted">${esc(klName(sc.es))}</p>
        <p><b>No leas todavía.</b> Escucha la conversación completa e intenta entender la idea general. Puedes escucharla las veces que quieras.</p>
        <div class="row"><button class="btn primary" data-action="klScene">▶ Escuchar la conversación</button><button class="btn" data-action="klScene" data-slow="1">🐢 Más lento</button></div>
        <p class="muted small">Escuchada ${s.plays || 0} ${s.plays === 1 ? "vez" : "veces"}</p>
        ${s.plays ? next("Ya escuché → ¿Entendiste?") : `<p class="muted">Cuando la escuches, sigues a las preguntas.</p>`}
        ${s.plays ? `<details class="kl-text"><summary>📄 Ver el texto (solo si lo necesitas)</summary>${klTranscript(sc)}</details>` : ""}</section>`;
    } else if (b.t === "check") {
      const c = b.c; const ans = s.pick != null;
      body = `<section class="card kl"><div class="kl-tag">❓ ¿Entendiste?</div>
        ${c.listen ? `<p><button class="btn" data-action="klSay" data-text="${esc(c.listen)}">🔊 Escuchar</button></p>` : `<p class="row"><button class="btn small" data-action="klScene">🔊 Escuchar otra vez</button></p>`}
        <h2>${esc(c.q)}</h2>
        <div class="opts">${c.o.map((o, i) => `<button class="opt ${ans ? (i === c.a ? "good" : i === s.pick ? "bad" : "") : ""}" data-action="klPick" data-i="${i}" ${ans ? "disabled" : ""}>${esc(o)}</button>`).join("")}</div>
        ${ans ? `<div class="kl-fb ${s.pick === c.a ? "ok" : "no"}"><b>${s.pick === c.a ? "✅ ¡Bien!" : "❌ Casi."}</b> ${c.why}
          ${s.pick !== c.a && b.L ? `<details class="kl-text" open><summary>📄 Mira el texto y vuelve a escuchar</summary>${klTranscript(b.L.scene)}</details>` : ""}</div>${next()}` : ""}</section>`;
    } else if (b.t === "teach") {
      const x = b.x;
      body = `<section class="card kl"><div class="kl-tag">💡 ${TEACHER} te enseña</div>
        <h2>${x.t}</h2><div class="kl-why">${klName(x.why)}</div>
        ${x.formulas ? x.formulas.slice(0, 3).map((f) => `<div class="kl-formula"><div class="muted small">${esc(f.label)}</div><div class="parts">${f.parts.map((p) => `<span class="part">${esc(p)}</span>`).join(" + ")}</div>
          <div><button class="icon" data-action="klSay" data-text="${esc(f.ex)}">🔊</button> <b>${esc(f.ex)}</b> <button class="reveal" data-action="reveal">👆</button><span class="es" hidden>${esc(f.es)}</span></div></div>`).join("") : ""}
        ${x.ex.length ? `<div class="kl-ex">${x.ex.map(([en, es]) => `<div><button class="icon" data-action="klSay" data-text="${esc(klName(en))}">🔊</button> ${annotate(klName(en))}${es ? ` <button class="reveal" data-action="reveal">👆 Ver en español</button><span class="es" hidden>${esc(klName(es))}</span>` : ""}</div>`).join("")}</div>` : ""}
        <div class="kl-say"><b>🗣 Ahora dilo en voz alta 2 veces:</b><div class="kl-en">${esc(klName(x.say))}
          <button class="icon" data-action="klSay" data-text="${esc(klName(x.say))}">🔊</button><button class="icon" data-action="saySlow" data-text="${esc(klName(x.say))}">🐢</button></div></div>
        ${next("✅ Ya lo dije")}</section>`;
    } else if (b.t === "ask") {
      const q = b.q; const lvlA1 = u.level === "A1"; const fb = s.fb;
      body = `<section class="card kl"><div class="kl-tag">${b.recall ? "🔁 De una clase anterior: " + esc(b.recall) : `🗣 ${TEACHER} te pregunta`}</div>
        ${klKate(klName(q.k), klName(q.es))}
        ${(s.tries || []).map((t) => `<div class="kl-msg me"><div class="kl-bubble">${esc(t)}</div></div>`).join("")}
        ${fb ? klFeedback(q, fb) : `
          ${q.sug && q.sug.length && (lvlA1 || s.help) ? `<div class="kl-sug"><div class="muted small">💬 Puedes responder así (tócala, escúchala y dila en voz alta):</div>
            ${q.sug.map(([en, es]) => `<button class="kl-chip" data-action="klSug" data-text="${esc(klName(en))}"><b>${esc(klName(en))}</b>${es ? `<span class="muted"> · ${esc(klName(es))}</span>` : ""}</button>`).join("")}</div>`
          : q.sug && q.sug.length ? `<button class="link" data-action="klHelp">💡 Ayúdame a responder</button>` : ""}
          <form data-form="klAnswer"><textarea name="t" id="klInput" rows="2" placeholder="Responde en inglés: escríbelo o díctalo con el 🎤 del teclado">${esc(s.draft || "")}</textarea>
            <div class="row">${micMode() === "yes" ? `<button type="button" class="btn" data-action="klMic">${ctx.recording === "kl" ? "⏹ Terminar" : "🎙 Hablar"}</button>` : ""}
            <button class="btn primary" ${s.busy ? "disabled" : ""}>${s.busy ? "Revisando…" : "Responder"}</button>
            <button type="button" class="link small" data-action="klSkip">No sé, muéstrame</button></div></form>
          ${q.min ? `<p class="muted small">Meta: al menos ${q.min} palabras.</p>` : ""}`}
      </section>`;
    } else {
      const said = k.said.slice(-12);
      body = `<section class="card kl"><div class="kl-tag">🏁 Cierre de la clase</div>
        ${klKate(`Great job today, ${firstName()}! You answered ${k.ok} of ${k.n} questions well.`, `¡Muy buen trabajo hoy, ${firstName()}! Respondiste bien ${k.ok} de ${k.n} preguntas.`)}
        <h2>Lo que practicaste hoy</h2>
        <div class="kl-ex">${said.map(([en, es]) => `<div><button class="icon" data-action="klSay" data-text="${esc(en)}">🔊</button> <b>${esc(en)}</b>${es ? ` <button class="reveal" data-action="reveal">👆</button><span class="es" hidden>${esc(es)}</span>` : ""}</div>`).join("") || `<p class="muted">—</p>`}</div>
        <p>📇 Estas frases y las palabras de la unidad van a tus <b>tarjetas</b> para repasarlas.</p>
        <p>📝 Siguiente: la <b>tarea</b> y el <b>examen de la unidad</b> (necesitas ${PASS}%).</p>
        <button class="btn primary big" data-action="klFinish">Terminar la clase ✅</button></section>`;
    }
    if (ctx.klAuto && (b.t === "intro" || b.t === "ask") && !s.fb) { ctx.klAuto = false; const t = b.t === "intro" ? klName(b.L.intro[0]) : klName(b.q.k); setTimeout(() => speak(t, klSlow(u)), 250); }
    else ctx.klAuto = false;
    return klBar(u, k, beats) + body + `<p class="center"><button class="link small" data-action="klRestart">↺ Empezar la clase desde el principio</button></p>`;
  }
  function klTranscript(sc) {
    return `<div class="kl-script">${sc.lines.map(([who, en, es]) => `<div class="kl-line"><span class="who">${esc(klName(who))}:</span> <button class="icon" data-action="klSay" data-text="${esc(klName(en))}">🔊</button> ${annotate(klName(en))}
      ${es ? `<button class="reveal" data-action="reveal">👆</button><span class="es" hidden>${esc(klName(es))}</span>` : ""}</div>`).join("")}</div>`;
  }
  function klFeedback(q, fb) {
    const model = fb.fixed || (q.sug && q.sug[0] ? klName(q.sug[0][0]) : "");
    return `<div class="kl-fb ${fb.ok ? "ok" : "no"}">
      <b>${fb.ok ? "✅ ¡Muy bien!" : fb.skip ? "👀 Así se puede responder:" : "💡 Casi. Mira cómo se dice:"}</b>
      ${!fb.ok && !fb.skip ? `<div>${fb.why ? klName(fb.why) : klName(q.fix || "")}</div>` : ""}
      ${model ? `<div class="kl-native">🇺🇸 ${fb.ok ? "Un nativo también diría" : "Dilo así"}: <b>${esc(model)}</b>
        <button class="icon" data-action="klSay" data-text="${esc(model)}">🔊</button><button class="icon" data-action="saySlow" data-text="${esc(model)}">🐢</button></div>` : ""}
      ${!fb.ok ? `<p class="muted small">🗣 Repítela en voz alta 2 veces.</p>` : ""}
      ${fb.note ? `<p class="muted small">${fb.note}</p>` : ""}
      ${fb.reply ? klKate(fb.reply, "") : ""}
    </div>
    <div class="row">${!fb.ok ? `<button class="btn" data-action="klRetry">↺ Intentar otra vez</button>` : ""}<button class="btn primary big" data-action="klNext">Siguiente →</button></div>`;
  }
  async function klEvaluate(u, t) {
    const beats = klBeats(u); const k = klState(u); const b = beats[k.i]; const q = b.q; const s = ctx.kls;
    s.tries = (s.tries || []).concat(t); s.draft = "";
    const n = klNorm(t); const wordsN = words(t).length; k.words += wordsN; dayLog().speakingWords += wordsN;
    const sugs = (q.sug || []).map((x) => klNorm(klName(x[0])));
    const needOK = (q.need || []).every((re) => new RegExp(re, "i").test(n));
    const english = /\b(i|you|the|a|an|is|am|are|my|it|and|to|in|at|was|have|has|do|can|please|thanks|yes|no|hi|hello|bye|see|nice)\b/.test(n);
    const minOK = !q.min || wordsN >= q.min;
    let fb;
    if (sugs.includes(n)) fb = { ok: true, reply: klName(q.reply || "") };
    else if (window.AI.enabled()) {
      s.busy = true; rerenderKeepScroll();
      try {
        const txt = await window.AI.raw({ effort: "low", system: `You are ${TEACHER}, a friendly American English teacher talking with a Spanish-speaking student at CEFR level ${u.level}. You asked: "${klName(q.k)}". Judge the student's answer. Reply ONLY with JSON: {"ok": true or false, "fixed": "the answer corrected into natural American English, keeping the student's own information (same as the answer if it is already fine)", "why_es": "if not ok: one short, simple sentence in Spanish explaining the main correction; else empty", "reply": "your short natural reply as ${TEACHER} (max 12 words, simple for ${u.level})"}. ok=false only if there is a grammar mistake, it does not answer the question, or it is not English.`, messages: [{ role: "user", content: t }] });
        const j = JSON.parse((txt.match(/\{[\s\S]*\}/) || ["{}"])[0]);
        fb = { ok: !!j.ok && minOK, fixed: j.fixed && klNorm(j.fixed) !== n ? j.fixed : "", why: j.why_es || (!minOK ? q.fix : ""), reply: j.reply || klName(q.reply || ""), ai: true };
      } catch (err) { fb = null; }
      s.busy = false;
    }
    if (!fb) {
      const ok = english && needOK && minOK;
      fb = { ok, reply: ok ? klName(q.reply || "") : "", note: ok && !sugs.includes(n) ? `Revisé que respondieras la pregunta. ${window.AI.enabled() ? "" : "Para una corrección completa de gramática hace falta el profesor IA."}` : !english ? "Responde en inglés 🙂" : !minOK ? `Te faltan palabras: llevas ${wordsN} de ${q.min}.` : "" };
    }
    s.fb = fb; k.n += s.tries.length === 1 ? 1 : 0; if (fb.ok && s.tries.length === 1) k.ok++;
    record(b.u || u.id, "speaking", fb.ok);
    sfx(fb.ok);
    const model = fb.fixed || (q.sug && q.sug[0] ? klName(q.sug[0][0]) : "");
    if (model && !k.said.some((x) => x[0] === model)) k.said.push([model, q.sug && q.sug[0] && klNorm(klName(q.sug[0][0])) === klNorm(model) ? klName(q.sug[0][1]) : ""]);
    save(); rerenderKeepScroll();
    speakAfter(fb.ok ? fb.reply || "Great!" : model);
  }
  function klFinish(u) {
    const k = klState(u); const log = dayLog(); const ti = PLAN.findIndex((p) => p.key === "test");
    for (let i = S.progress.step; i < ti; i++) log.steps.push({ unitId: u.id, step: PLAN[i].key, title: u.title, score: k.n ? Math.round((100 * k.ok) / k.n) : null });
    log.minutes += Math.max(5, Math.round((Date.now() - (k.started || Date.now())) / 60000));
    touchStreak(); addCards(u);
    k.said.forEach(([en, es]) => { const id = "kate:" + en.toLowerCase().slice(0, 60); if (es && !S.cards[id]) S.cards[id] = { id, en, es, ex: "", unitId: u.id, box: 0, due: today() }; });
    if (!S.homework.find((h) => h.unitId === u.id)) S.homework.push({ id: u.id + "-" + Date.now(), unitId: u.id, task: u.writing, assigned: today(), due: addDays(today(), 2), status: "pending" });
    S.progress.step = ti; S.kl = null; ctx.klB = null; save();
  }
  function viewClass() {
    if (S.progress.levelExam) return levelExamPage(S.progress.levelExam);
    if (lxView) return levelExamPage(lxView);
    if (finished()) return `<section class="card"><h2>🏆 Plan completado</h2><p>Repasa unidades desde Progreso → Temario o practica speaking con IA.</p></section>`;
    const u = curUnit(); const step = PLAN[S.progress.step];
    ctx.unit = u; ctx.mode = "class";
    if (!ctx.started) ctx.started = Date.now();
    const head = `<section class="card hero slim">
      <div class="muted">${u.level} · Unidad ${unitIndex(u.id) + 1}/${C.length} · Paso ${S.progress.step + 1}/5</div>
      <h1>${step.icon} ${esc(u.title)} — ${step.name}</h1>
      <div class="steps">${PLAN.map((p, i) => `<span class="dot ${i < S.progress.step ? "done" : i === S.progress.step ? "now" : ""}">${p.icon}</span>`).join("")}</div>
    </section>`;
    const due = overdueCards();
    if (due >= LOCK_DUE && !reviewOK()) {
      return head + `<section class="card lock"><div class="teacher-line"><span class="avatar">👩‍🏫</span><div><b>${TEACHER}:</b> “Stop! First, your review.”
        <div class="muted">Tienes <b>${due}</b> tarjetas atrasadas de días anteriores. Lo que no repasas se olvida: la clase se abre cuando termines el repaso de hoy (${reviewLeft()} tarjetas).</div></div></div>
        <button class="btn primary big" data-action="go" data-view="review">Ir al repaso</button></section>`;
    }
    if (step.key !== "test") return viewKateClass(u);
    const body = { learn: stepLearn, practice: stepPractice, listen: stepListen, speak: stepSpeak, test: stepTest }[step.key](u);
    return head + teacherSays(step.key, u) + body;
  }
  function teacherSays(key, u) {
    const lines = {
      learn: [`Today we're learning: ${u.title}. Listen to every example and repeat it out loud. Don't just read!`, `Hoy aprendemos “${u.title}”. Escucha cada ejemplo y repítelo en voz alta. ¡No solo lo leas!`],
      practice: [`Now, practice. When you see Spanish, say it in English out loud before you look at the answer.`, `Ahora practicamos. Cuando veas la frase en español, dila en inglés EN VOZ ALTA antes de ver la respuesta.`],
      listen: [`Listening time. Copy my rhythm and my sounds. Imitate me like an actor.`, `Hora de escuchar. Copia mi ritmo y mis sonidos. Imítame como si fueras actor o actriz.`],
      speak: [`Your turn to speak. Mistakes are OK, silence is not. Talk for at least one minute.`, `Te toca hablar. Equivocarse está bien, quedarse en silencio no. Habla al menos un minuto.`],
      test: [`Test day. You need ${PASS} percent to pass. I know you can do it.`, `Día de examen. Necesitas ${PASS}% para pasar. Sé que puedes.`]
    }[key];
    return `<section class="card teacher"><div class="teacher-line"><span class="avatar">👩‍🏫</span>
      <div><b>${TEACHER}</b> <button class="icon" data-action="say" data-text="${esc(lines[0])}" aria-label="Escuchar">🔊</button>
      <div class="en">“${esc(lines[0])}”</div><div class="muted">${esc(lines[1])}</div></div></div></section>`;
  }
  function teacherCard() {
    const t = today(); const due = overdueCards();
    const name = S.profile.name.split(" ")[0];
    const msgs = [];
    const yest = addDays(t, -1);
    const yestPlanned = S.settings.days.includes(new Date(yest + "T12:00:00").getDay());
    if (yestPlanned && dayXP(S.log[yest]) < 20 && Object.keys(S.log).length > 1) msgs.push(["bad", "Ayer no estudiaste. Hoy no hay excusas: completa la rutina entera y recupera el ritmo."]);
    if (due >= LOCK_DUE && !reviewOK()) msgs.push(["bad", `Tienes ${due} tarjetas atrasadas. Tu clase nueva está bloqueada hasta que hagas el repaso.`]);
    const late = S.homework.filter((h) => h.status === "pending" && h.due < t);
    if (late.length) msgs.push(["bad", `Tu tarea de “${C[unitIndex(late[0].unitId)].title}” está atrasada. Sin tarea no puedes presentar el examen de la unidad.`]);
    const weak = weakTopics(1)[0];
    if (weak) msgs.push(["mid", `Tu punto débil ahora es “${weak.unit.grammar.name}” (${weak.p}% de acierto). Repásalo hoy.`]);
    const w = weekStats() || { speak: 0 };
    if (w.speak < 150 && Object.keys(S.log).length > 2) msgs.push(["mid", `Esta semana hablaste solo ${w.speak} palabras. La meta es 300: para hablar, hay que hablar.`]);
    if (!msgs.length) msgs.push(["good", S.streak.count >= 3 ? `¡${S.streak.count} días seguidos! Así se aprende. Sigue exactamente así.` : "Vamos paso a paso. Haz tu rutina de hoy completa y mañana estarás mejor que hoy."]);
    const hello = `Hi ${name}! Ready for today's class? Let's go!`;
    return `<section class="card teacher">
      <div class="teacher-line"><span class="avatar">👩‍🏫</span><div><b>${TEACHER}, tu profesora</b> <button class="icon" data-action="say" data-text="${esc(hello)}" aria-label="Escuchar">🔊</button>
      <div class="en">“${esc(hello)}”</div></div></div>
      <ul class="tmsgs">${msgs.slice(0, 3).map(([k, m]) => `<li class="${k}">${esc(m)}</li>`).join("")}</ul>
    </section>`;
  }
  function viewUnitStudy() {
    const u = C[unitIndex(ctx.unitId)];
    ctx.unit = u; ctx.mode = "study";
    return `<section class="card hero slim"><div class="muted">Repaso libre · ${u.level}</div><h1>📚 ${esc(u.title)}</h1>
      <button class="link" data-action="go" data-view="progress">← Volver al temario</button></section>`
      + grammarBlock(u) + vocabBlock(u) + quizBlock(u, u.quiz, "studyquiz")
      + resourcesBlock(u);
  }

  function explainedLesson(u) {
    const ex = (window.EXPLAIN || {})[u.id];
    if (ex) {
      return `<div class="lesson">
        <h3>1. ¿Para qué sirve?</h3><p>${ex.purpose}</p>
        <h3>2. El orden de la frase</h3>
        ${ex.formulas.map((f) => `<div class="formula"><div class="flabel">${esc(f.label)}</div>
          <div class="parts">${f.parts.map((p, i) => `${i ? '<span class="plus">+</span>' : ""}<span class="part">${esc(p)}</span>`).join("")}</div>
          <div class="fex"><button class="icon" data-action="say" data-text="${esc(f.ex)}">🔊</button> <b>${annotate(f.ex)}</b> <span class="muted">→ ${esc(f.es)}</span></div></div>`).join("")}
        ${ex.table ? `<div class="tablewrap"><table>${ex.table.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(b)}</td></tr>`).join("")}</table></div>` : ""}
        <h3>3. ¿Por qué es así?</h3><p>${ex.why}</p>
        <h3>4. Diferencias con el español</h3><p>${ex.spanish}</p>
        <h3>5. Errores típicos (evítalos)</h3>
        <div class="mistakes">${ex.mistakes.map(([bad, good, why]) => `<div class="mk"><div class="bad-l">❌ ${esc(bad)}</div><div class="good-l">✅ ${esc(good)}</div><div class="muted">${esc(why)}</div></div>`).join("")}</div>
        <h3>6. Ejemplos para escuchar y repetir</h3>
      </div>`;
    }
    const cached = S.explanations[u.id];
    return `<p>${u.grammar.explain}</p>
      <div class="lesson">${cached ? md(cached) : window.AI.enabled()
        ? `<button class="btn" data-action="explainUnit" data-unit="${u.id}">🤖 Explícame esta clase paso a paso (orden de la frase, por qué, errores típicos)</button><div id="explain-${u.id}"></div>`
        : ""}</div>`;
  }
  function grammarBlock(u) {
    return `<section class="card">
      <h2>📐 ${esc(u.grammar.name)}</h2>
      ${explainedLesson(u)}
      <p class="muted small-note">Toca los <span class="vw demo">verbos subrayados</span> para ver qué forma es y por qué.</p>
      <ul class="examples">${u.grammar.examples.map((e) => `<li><button class="icon" data-action="say" data-text="${esc(e)}">🔊</button> ${annotate(e)}</li>`).join("")}</ul>
      ${u.sound ? `<div class="sound"><b>🗣 Suena como nativo:</b> ${u.sound}</div>` : ""}
      <p class="muted">Escucha cada ejemplo y repítelo en voz alta 3 veces, imitando el ritmo. Así se aprende a hablar, no solo a leer.</p>
      <button class="btn small" data-action="go" data-view="guide">📐 Ver en la Guía cómo armar oraciones y los tiempos verbales</button>
      ${window.AI.enabled() ? `<details><summary>🤖 Pregúntale al profesor IA sobre este tema</summary>
        <form data-form="askAI"><input name="q" placeholder="Ej: ¿cuándo uso 'since' y cuándo 'for'?" required><button class="btn small">Preguntar</button></form><div id="aiAnswer"></div></details>` : ""}
    </section>`;
  }
  // Ficha de contexto de una palabra: cuándo, hablado vs. escrito, cómo suena, diálogo, cómo armar frases, ojo
  function vocabContext(unitId, en) {
    const u = C[unitIndex(unitId)]; if (!u) return null;
    const i = u.vocab.findIndex((v) => v[0] === en);
    return i >= 0 && window.CONTEXT && window.CONTEXT[unitId] ? window.CONTEXT[unitId][i] : null;
  }
  function contextHTML(c) {
    return `<div class="ctx">
      <div class="ctx-row"><span>📍</span><div><b>Cuándo la usas:</b> ${esc(c.when)}</div></div>
      <div class="ctx-row"><span>🗣</span><div><b>Hablado:</b> ${esc(c.spoken)}</div></div>
      <div class="ctx-row"><span>✍️</span><div><b>Escrito:</b> ${esc(c.written)}</div></div>
      <div class="ctx-row"><span>👂</span><div><b>Cómo suena:</b> ${c.sound}</div></div>
      <div class="ctx-dialog"><b>💬 En una conversación real:</b>
        ${c.dialog.map(([who, line]) => `<div class="cline"><span class="who">${esc(who)}</span><button class="icon" data-action="say" data-text="${esc(line)}" aria-label="Escuchar">🔊</button><span class="ctext">${annotate(line)}</span></div>`).join("")}
        <button class="link small" data-action="sayDialog" data-lines="${esc(JSON.stringify(c.dialog.map((d) => d[1])))}">▶ Escuchar el diálogo completo</button></div>
      <div class="ctx-row build"><span>🧩</span><div><b>Arma tu frase:</b> ${c.build}</div></div>
      <div class="ctx-row watch"><span>⚠️</span><div><b>Ojo:</b> ${esc(c.watch)}</div></div>
    </div>`;
  }
  function vocabBlock(u) {
    const has = !!(window.CONTEXT && window.CONTEXT[u.id]);
    return `<section class="card">
      <h2>🗂 Vocabulario en contexto (${u.vocab.length})</h2>
      <p class="muted">${has ? "Toca cada palabra para ver <b>cuándo se usa, cómo se dice al hablar y al escribir, un diálogo real y cómo armar tus frases</b>." : window.AI.enabled() ? `Toca “Contexto” en cada palabra y ${TEACHER} te explica cuándo y cómo usarla.` : ""}</p>
      <div class="vocab">${u.vocab.map(([en, es, ex], i) => { const c = has ? window.CONTEXT[u.id][i] : null; const key = "word:" + u.id + ":" + i; const ai = S.explanations[key];
        return `<details class="vctx" ${ctx.openWord === key ? "open" : ""}><summary class="v"><div><b>${esc(en)}</b> <span class="muted">— ${esc(es)}</span><div class="ex">${esc(ex)}</div></div>
          <span class="vbtns"><button class="icon" data-action="say" data-text="${esc(en + ". " + ex)}" aria-label="Escuchar">🔊</button>${c || ai || window.AI.enabled() ? '<span class="ctx-tag">Contexto ▾</span>' : ""}</span></summary>
          ${c ? contextHTML(c) : ai ? `<div class="ctx">${md(ai)}</div>` : window.AI.enabled() ? `<div class="ctx"><button class="btn small" data-action="wordAI" data-unit="${u.id}" data-i="${i}">🤖 Explícame “${esc(en)}” en contexto</button><div id="wctx-${u.id}-${i}"></div></div>` : ""}
        </details>`; }).join("")}</div>
    </section>`;
  }
  function resourcesBlock(u) {
    return `<section class="card"><h2>🎬 Recursos para este tema</h2>
      <div class="row"><a class="btn small" target="_blank" rel="noopener" href="${ytLink(u.yt)}">▶ YouTube: ${esc(u.grammar.name)}</a>
      <a class="btn small" target="_blank" rel="noopener" href="${spLink(u.sp)}">🎙 Spotify: ${esc(u.sp)}</a></div></section>`;
  }
  function quizBlock(u, items, name) {
    ctx.quiz = ctx.quiz || {};
    const st = (ctx.quiz[name] = ctx.quiz[name] || { items: items.map((q) => ({ ...q })), answers: {} });
    const done = Object.keys(st.answers).length === st.items.length;
    const right = Object.values(st.answers).filter((a) => a.ok).length;
    return `<section class="card" id="quiz-${name}">
      <h2>✅ Ejercicios ${done ? `<span class="pill ${right / st.items.length >= 0.7 ? "good" : "bad"}">${right}/${st.items.length}</span>` : ""}</h2>
      ${st.items.map((q, qi) => {
        const ans = st.answers[qi];
        return `<div class="qblock"><div class="q">${qi + 1}. ${esc(q.q)}</div><div class="options">
          ${q.o.map((o, oi) => `<button class="opt ${ans ? (oi === q.a ? "right" : oi === ans.pick ? "wrong" : "") : ""}" ${ans ? "disabled" : ""} data-action="answer" data-quiz="${name}" data-q="${qi}" data-o="${oi}">${esc(o)}</button>`).join("")}
        </div>${ans ? `<div class="why ${ans.ok ? "ok" : "no"}"><b>${ans.ok ? "✅ ¡Correcto!" : "❌ La respuesta es: " + esc(q.o[q.a])}</b>
          ${q.w ? `<div><b>¿Por qué?</b> ${q.w}</div>` : ans.why ? md(ans.why) : window.AI.enabled() ? `<button class="link" data-action="whyAI" data-quiz="${name}" data-q="${qi}">🤖 ¿Por qué? Explícamelo</button>` : ""}</div>` : ""}</div>`;
      }).join("")}
    </section>`;
  }
  function quizScore(name) {
    const st = ctx.quiz && ctx.quiz[name]; if (!st) return 0;
    const n = st.items.length; const r = Object.values(st.answers).filter((a) => a.ok).length;
    return Math.round((r / n) * 100);
  }
  function quizDone(name) { const st = ctx.quiz && ctx.quiz[name]; return st && Object.keys(st.answers).length === st.items.length; }

  function nativeBlock(u) {
    const pairs = ((window.NATIVE || {}).units || {})[u.id];
    if (!pairs) {
      return window.AI.enabled() ? `<section class="card native"><h2>🇺🇸 Así lo dice un nativo</h2>
        ${S.explanations["native:" + u.id] ? md(S.explanations["native:" + u.id]) : `<p class="muted">Pídele a ${TEACHER} las formas naturales y la jerga de EE. UU. para este tema.</p>
        <button class="btn" data-action="nativeAI" data-unit="${u.id}">🤖 ¿Cómo lo dice un nativo de EE. UU.?</button><div id="native-${u.id}"></div>`}</section>` : "";
    }
    return `<section class="card native"><h2>🇺🇸 Así lo dice un nativo</h2>
      <p class="muted">Lo de la izquierda es correcto, pero suena a libro. Lo de la derecha es como hablan de verdad en EE. UU. Escúchalo y repítelo.</p>
      ${pairs.map(([learner, nat, why]) => `<div class="npair"><div class="nlearner">📘 ${esc(learner)}</div>
        <div class="nnative"><button class="icon" data-action="say" data-text="${esc(nat.split(" / ")[0])}" aria-label="Escuchar">🔊</button> 🇺🇸 <b>${esc(nat)}</b></div>
        <div class="muted">${esc(why)}</div></div>`).join("")}
    </section>`;
  }
  function stepLearn(u) {
    return grammarBlock(u) + nativeBlock(u) + vocabBlock(u) + quizBlock(u, u.quiz.slice(0, 2), "learn") + `
      <section class="card"><p class="muted">Al terminar, las ${u.vocab.length} palabras se agregan a tu repaso inteligente (flashcards).</p>
      <button class="btn primary big" data-action="finishStep" data-need="learn">Terminar clase ✔</button></section>`;
  }
  function stepPractice(u) {
    if (!ctx.order) {
      ctx.order = u.grammar.examples.slice(0, 2).map((s) => ({ target: s, pieces: shuffle(s.replace(/[.?!]$/, "").split(" ")), built: [] }));
      const others = C.flatMap((x) => x.vocab.map((v) => v[0]));
      ctx.trans = shuffle(u.vocab).slice(0, 4).map(([en, es]) => ({ es, en, opts: shuffle([en, ...shuffle(others.filter((o) => o !== en)).slice(0, 3)]) }));
    }
    return drillBlock(u) + quizBlock(u, u.quiz, "practice") + `
      <section class="card"><h2>🧩 Ordena la frase</h2>
      ${ctx.order.map((o, i) => `<div class="qblock"><div class="built">${o.built.map((w, j) => `<button class="chip-btn" data-action="unpick" data-i="${i}" data-j="${j}">${esc(w)}</button>`).join("") || '<span class="muted">Toca las palabras en orden…</span>'}</div>
        <div class="row">${o.pieces.map((w, j) => `<button class="chip-btn ghost" data-action="pick" data-i="${i}" data-j="${j}">${esc(w)}</button>`).join("")}</div>
        ${o.result ? `<div class="pill ${o.result === "ok" ? "good" : "bad"}">${o.result === "ok" ? "¡Correcto!" : "Correcta: " + esc(o.target)}</div>` : ""}</div>`).join("")}
      </section>
      <section class="card"><h2>🔤 ¿Cómo se dice en inglés?</h2>
      ${ctx.trans.map((t, i) => `<div class="qblock"><div class="q">${esc(t.es)}</div><div class="options">
        ${t.opts.map((o) => `<button class="opt ${t.pick ? (o === t.en ? "right" : o === t.pick ? "wrong" : "") : ""}" ${t.pick ? "disabled" : ""} data-action="trans" data-i="${i}" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div></div>`).join("")}
      </section>
      <section class="card"><h2>📝 Tarea asignada</h2><p>${esc(u.writing)}</p><p class="muted">Se guardará en Tareas con fecha de entrega en 2 días. Te la reviso cuando la envíes.</p>
      <button class="btn primary big" data-action="finishStep" data-need="practice">Terminar clase ✔</button></section>`;
  }
  // Entrenamiento de recuerdo activo con voz: ves español → lo dices en inglés en voz alta → escuchas la respuesta.
  // Los fallos vuelven más adelante en la misma sesión (repetición graduada) y pasan a tu repaso.
  function buildDrill(u) {
    const ex = (window.EXPLAIN || {})[u.id];
    let items = u.vocab.map(([en, es]) => ({ es, en }));
    if (ex) items = items.concat(ex.formulas.map((f) => ({ es: f.es.replace(/\s*\+\s*/g, " ").replace(/\(.*?\)/g, "").trim(), en: f.ex })));
    items = shuffle(items).slice(0, 8);
    const prev = C[unitIndex(u.id) - 1];
    if (prev) items = items.concat(shuffle(prev.vocab).slice(0, 2).map(([en, es]) => ({ es, en, old: true })));
    return { queue: items, i: 0, phase: "prompt", right: 0, wrong: 0, done: false, total: items.length };
  }
  function drillBlock(u) {
    const d = (ctx.drill = ctx.drill || buildDrill(u));
    if (d.done) return `<section class="card drill"><h2>🎯 Entrenamiento con ${TEACHER} ✅</h2><p>Primera vez correctas: <b>${d.right}</b> · repetidas hasta dominarlas: <b>${d.wrong}</b>. Lo que fallaste quedó en tu repaso.</p></section>`;
    const it = d.queue[d.i];
    const left = d.queue.length - d.i;
    return `<section class="card drill"><h2>🎯 Entrenamiento con ${TEACHER} <span class="pill">${left} por dominar</span></h2>
      <p class="muted">Método de recuerdo activo: lee la frase en español, <b>dila en inglés en voz alta</b> y solo después mira la respuesta. Las que falles vuelven a salir hasta que las domines.</p>
      <div class="flash drillcard">
        <div class="muted">${it.old ? "Repaso de la unidad anterior · " : ""}¿Cómo se dice en inglés?</div>
        <div class="front">${esc(it.es)} <button class="icon" data-action="sayEs" data-text="${esc(it.es)}" aria-label="Escuchar en español">🔊</button></div>
        ${d.phase === "reveal" ? `<div class="back"><b>${esc(it.en)}</b> <button class="icon" data-action="say" data-text="${esc(it.en)}">🔊</button></div><div class="muted">Repítela 2 veces imitando el audio.</div>` : `<div class="muted">🗣 Dila en voz alta ahora…</div>`}
      </div>
      ${d.phase === "reveal" ? `<div class="grade two"><button class="btn bad" data-action="drillGrade" data-ok="0">❌ Me equivoqué</button><button class="btn good" data-action="drillGrade" data-ok="1">✅ La dije bien</button></div>`
        : `<button class="btn primary big" data-action="drillReveal">Ya la dije → ver respuesta</button>`}
    </section>`;
  }

  function stepListen(u) {
    if (!ctx.shadow) {
      ctx.shadow = u.grammar.examples.map((s) => ({ s, said: "", score: null }));
      ctx.dict = shuffle(u.vocab.map((v) => v[2]).concat(u.grammar.examples)).slice(0, 3).map((s) => ({ s, typed: "", score: null }));
    }
    return `<section class="card"><h2>🗣 Shadowing (escucha y repite)</h2>
      <p class="muted">Escucha la frase, luego pulsa 🎙 y repítela imitando ritmo y entonación.</p>
      ${ctx.shadow.map((x, i) => `<div class="qblock"><div class="q">${esc(x.s)}</div>
        <div class="row"><button class="btn small" data-action="say" data-text="${esc(x.s)}">🔊 Normal</button>
        <button class="btn small" data-action="saySlow" data-text="${esc(x.s)}">🐢 Lento</button>
        <button class="btn small" data-action="shadow" data-i="${i}">${ctx.recording === "sh" + i ? "⏹ Parar" : "🎙 Repetir"}</button></div>
        ${x.said ? `<div class="muted">Dijiste: “${esc(x.said)}”</div>` : ""}
        ${x.score != null ? `<div class="pill ${x.score >= 80 ? "good" : x.score >= 50 ? "mid" : "bad"}">Precisión ${x.score}%</div>` : ""}</div>`).join("")}
    </section>
    <section class="card"><h2>✍️ Dictado</h2><p class="muted">Escucha y escribe exactamente lo que oyes.</p>
      ${ctx.dict.map((x, i) => `<div class="qblock"><div class="row"><button class="btn small" data-action="say" data-text="${esc(x.s)}">🔊 Escuchar</button><button class="btn small" data-action="saySlow" data-text="${esc(x.s)}">🐢</button></div>
        <form data-form="dict" data-i="${i}" class="row"><input name="t" value="${esc(x.typed)}" placeholder="Escribe lo que oyes" ${x.score != null ? "disabled" : ""}><button class="btn small" ${x.score != null ? "disabled" : ""}>Comprobar</button></form>
        ${x.score != null ? `<div class="pill ${x.score >= 80 ? "good" : "bad"}">${x.score}% — ${esc(x.s)}</div>` : ""}</div>`).join("")}
    </section>` + resourcesBlock(u) + `<section class="card"><p class="muted">Tarea de escucha: mira el video o episodio sugerido 10-15 min y anota 5 frases nuevas en tu cuaderno.</p>
      <button class="btn primary big" data-action="finishStep" data-need="listen">Terminar clase ✔</button></section>`;
  }
  // ¿Se puede usar el micrófono aquí? "yes" | "no" | "checking"
  let micBroken = false;
  function micMode() {
    if (micBroken) return "no";
    if (window.ARTIFACT_MODE) return window.MIC_STATE || "checking";
    return SR ? "yes" : "no";
  }
  const minWords = (u) => (u.level === "A1" ? 25 : 45);
  // Guía frase por frase (A1): una frase a la vez, con tu nombre
  function speakGuideHTML(u, id, guide) {
    const name = firstName();
    const fill = (t) => t.replace(/\{name\}/g, name);
    const g = (ctx.sg = ctx.sg || {}); const i = g[id] || 0;
    const done = guide.slice(0, i).map(([, en]) => `<div class="sg-done">✓ <button class="icon" data-action="say" data-text="${esc(fill(en))}">🔊</button> ${esc(fill(en))}</div>`).join("");
    const dots = `<div class="sg-dots">${guide.map((_, k) => `<span class="${k < i ? "ok" : k === i ? "on" : ""}"></span>`).join("")}</div>`;
    if (i >= guide.length) {
      const all = guide.map(([, en]) => fill(en)).join(" ");
      return `${dots}<div class="sg-card sg-end"><b>🎉 ¡Ya armaste tu respuesta completa!</b>
        <p class="sg-en"><button class="icon" data-action="say" data-text="${esc(all)}">🔊</button> ${esc(all)}</p>
        <p>Ahora dila <b>toda seguida</b> en voz alta en el paso 3. Puedes cambiar los datos por los tuyos.</p>
        <button class="link" data-action="sgRestart" data-id="${id}">🔁 Practicar otra vez frase por frase</button></div>`;
    }
    const [inst, en, esT, tip] = guide[i];
    return `${dots}${done}<div class="sg-card"><small class="muted">Frase ${i + 1} de ${guide.length}</small>
      <div class="sg-inst">🎯 ${esc(inst)}</div>
      <p class="sg-en">${annotate(fill(en), true)}</p>
      <div class="row"><button class="btn small" data-action="say" data-text="${esc(fill(en))}">🔊 Escuchar</button><button class="btn small" data-action="saySlow" data-text="${esc(fill(en))}">🐢 Lento</button>
        <button class="reveal" data-action="reveal">👆 Ver en español</button><span class="es" hidden>${esc(fill(esT))}</span></div>
      ${tip ? `<p class="muted small">💡 ${esc(tip)}</p>` : ""}
      <p class="small">🗣 Repítela <b>2 veces en voz alta</b>, imitando la voz.</p>
      <button class="btn primary" data-action="sgNext" data-id="${id}">✅ Ya la dije</button></div>`;
  }
  function speakingPanel(u, id) {
    const sp = (ctx.sp = ctx.sp || {});
    const st = (sp[id] = sp[id] || { text: "", secs: 0, feedback: "", score: null });
    ctx.writeMode = ctx.writeMode || {};
    const mic = micMode();
    const writing = mic === "no" || ctx.writeMode[id];
    const n = words(st.text).length, need = minWords(u);
    const recording = ctx.recording === id;
    const es = (window.SPEAKING_ES || {})[u.id] || "";
    const guide = (window.SPEAK_GUIDE || {})[u.id];
    return `<div class="speak">${guide ? `
      <div class="sstep"><span class="snum">1</span><div class="sbody"><b>Qué vas a hacer</b>
        <p class="sg-es">${esc(es)}</p>
        <p class="prompt"><button class="icon" data-action="say" data-text="${esc(u.speaking)}" aria-label="Escuchar">🔊</button> ${annotate(u.speaking, true)}</p>
        <p class="muted small">👆 Esto es lo mismo en inglés. Toca cualquier palabra para ver qué significa.</p></div></div>
      <div class="sstep"><span class="snum">2</span><div class="sbody"><b>Arma tu respuesta frase por frase</b>
        <p class="muted small">Te guío una frase a la vez: escúchala, repítela en voz alta y toca <b>“Ya la dije”</b>.</p>
        ${speakGuideHTML(u, id, guide)}</div></div>` : `
      <div class="sstep"><span class="snum">1</span><div class="sbody"><b>Qué te piden</b>
        <p class="prompt"><button class="icon" data-action="say" data-text="${esc(u.speaking)}" aria-label="Escuchar">🔊</button> ${esc(u.speaking)}</p>
        ${es ? `<p class="muted">🇪🇸 ${esc(es)}</p>` : ""}</div></div>

      <div class="sstep"><span class="snum">2</span><div class="sbody"><b>Prepárate (30 segundos)</b>
        <p>Piensa 3 ideas sobre el tema. Intenta usar estas palabras: ${u.vocab.slice(0, 5).map((v) => `<span class="pill">${esc(v[0])}</span>`).join(" ")}</p>
        ${u.model ? `<div class="model"><b>Ejemplo para guiarte:</b> escúchalo y repítelo 2 veces. Luego dilo cambiando los datos por los tuyos.
          <p><button class="icon" data-action="say" data-text="${esc(u.model)}" aria-label="Escuchar ejemplo">🔊</button> ${esc(u.model)}</p></div>` : ""}</div></div>`}

      <div class="sstep"><span class="snum">3</span><div class="sbody"><b>Responde en voz alta</b> <span class="muted">(mínimo ${need} palabras)</span>
        ${writing ? `
          <div class="notice">${mic === "no" ? `<b>🎙 Usa el micrófono de tu teclado</b><br><span class="muted">Dentro de la app de Claude en el celular, esta página no puede encender el micrófono por sí sola (es una regla de seguridad de la app, no un problema de tu teléfono). Pero el micrófono de tu teclado sí funciona:</span>` : `<b>✍️ Modo escribir:</b>`}
            <ol><li>Toca el cuadro de abajo para que se abra el teclado.</li>
            <li>Toca el <b>🎤 del teclado</b> (abajo a la derecha en iPhone) y <b>habla en inglés</b>: lo que digas se escribe solo.</li>
            <li>Toca <b>“Listo, revisar mi respuesta”</b>.</li></ol>
            <p class="muted">Si el teclado escribe en español, cambia el idioma del teclado a inglés con el 🌐 (globo).</p></div>
          <form data-form="typedSpeak" data-id="${id}"><textarea name="t" rows="5" placeholder="Write your answer in English here…">${esc(st.text)}</textarea>
            <button class="btn primary">Listo, revisar mi respuesta</button></form>
          ${mic !== "no" ? `<button class="link" data-action="writeMode" data-id="${id}" data-on="0">🎙 Mejor usar el micrófono</button>` : ""}`
        : mic === "checking" ? `<p class="muted">Revisando el micrófono…</p><button class="link" data-action="writeMode" data-id="${id}" data-on="1">✍️ Prefiero escribir mi respuesta</button>`
        : `<p>Toca <b>Grabar</b>, habla en inglés y toca <b>Terminar</b> cuando acabes. Lo que digas aparecerá escrito.</p>
          <div class="row"><button class="btn primary big-rec ${recording ? "rec-on" : ""}" data-action="rec" data-id="${id}">${recording ? "⏹ Terminar" : "🎙 Grabar"}</button>
          <span class="timer" id="timer-${id}">${recording ? "⏺ grabando…" : st.secs ? st.secs + " s" : "Meta: 1 a 2 minutos"}</span></div>
          <div class="transcript" id="tr-${id}">${esc(st.text) || '<span class="muted">Aquí aparecerá lo que digas…</span>'}</div>
          <button class="link" data-action="writeMode" data-id="${id}" data-on="1">¿El micrófono no funciona? Escribe tu respuesta</button>`}
      </div></div>

      <div class="sstep ${st.text && !recording ? "" : "dim"}"><span class="snum">4</span><div class="sbody"><b>Tu resultado</b>
        ${st.text && !recording ? `
          <p>${n >= need ? `<span class="pill good">✅ ${n} palabras: cumples el mínimo</span>` : `<span class="pill bad">${n} de ${need} palabras: te faltan ${need - n}</span>`}</p>
          ${n < need ? `<p class="muted">${TEACHER}: “Say more! Añade detalles: ¿cuándo?, ¿dónde?, ¿con quién?, ¿por qué?”</p>` : ""}
          <p class="muted">Revisa: ¿usaste la gramática de la clase? ¿usaste palabras nuevas? ¿lo dijiste en voz alta?</p>
          ${window.AI.enabled() ? `<button class="btn" data-action="aiSpeak" data-id="${id}" data-unit="${u.id}">🤖 Que ${TEACHER} corrija mi respuesta</button>` : ""}
          <div class="feedback" id="fb-${id}">${st.feedback ? md(st.feedback) : ""}</div>`
        : `<p class="muted">Aparece cuando termines el paso 3.</p>`}
      </div></div>
    </div>`;
  }
  function stepSpeak(u) {
    return `<section class="card"><h2>🎤 Speaking: ${esc(u.title)}</h2>
      ${speakingPanel(u, "unit-" + u.id)}
    </section>
    <section class="card"><button class="btn primary big" data-action="finishStep" data-need="speak">Terminar clase ✔</button>
      <p class="muted center">Para terminar necesitas al menos ${minWords(u)} palabras en el paso 3.</p></section>`;
  }
  function stepTest(u) {
    if (!ctx.testItems) {
      const prevUnit = C[unitIndex(u.id) - 1];
      const vocabQs = shuffle(u.vocab).slice(0, 4).map(([en, es]) => {
        const others = shuffle(C.flatMap((x) => x.vocab.map((v) => v[1])).filter((x) => x !== es)).slice(0, 3);
        const o = shuffle([es, ...others]); return { q: `¿Qué significa “${en}”?`, o, a: o.indexOf(es) };
      });
      const recall = prevUnit && prevUnit.level === u.level ? [{ ...prevUnit.quiz[3], unitId: prevUnit.id }] : [];
      ctx.testItems = shuffle(u.quiz).concat(vocabQs, recall);
    }
    const hw = S.homework.find((h) => h.unitId === u.id);
    const hwPending = hw && hw.status === "pending";
    const done = quizDone("test");
    const score = done ? quizScore("test") : null;
    return quizBlock(u, ctx.testItems, "test") + `
      <section class="card"><h2>📝 Tu tarea de esta unidad</h2>
      ${hw ? (hw.status === "pending" ? `<p class="pill bad">Pendiente</p><p>Envíala antes de cerrar la unidad para recibir corrección.</p><button class="btn" data-action="openHw" data-id="${hw.id}">Hacer tarea ahora</button>` : `<p class="pill good">Entregada${hw.score != null ? " · nota " + hw.score + "/10" : ""}</p>`) : '<p class="muted">Sin tarea registrada.</p>'}
      </section>
      <section class="card">${done ? `<h2>Resultado: ${score}%</h2><p>${score >= PASS ? "🎉 ¡Unidad aprobada! Pasas a la siguiente." : `Necesitas ${PASS}% para avanzar. ${TEACHER} no te deja pasar con bases flojas: vuelves a <b>Practica</b> y luego repites el examen.`}</p>` : `<p class="muted">Responde todas las preguntas para ver tu resultado (necesitas ${PASS}%).</p>`}
      ${hwPending ? `<p class="pill bad">Primero entrega tu tarea de esta unidad: sin tarea no se presenta el examen.</p>` : ""}
      <button class="btn primary big" data-action="finishStep" data-need="test" ${done && !hwPending ? "" : "disabled"}>${done && score >= PASS ? "Cerrar unidad 🏁" : "Terminar"}</button></section>`;
  }

  function afterClassRender() { /* hook para futuras animaciones */ }

  // ───────────────────────── REPASO (SRS) ─────────────────────────
  function reviewTabs() {
    const n = dueCards().length, total = Object.keys(S.cards).length, tab = ctx.tab || "today";
    return `<div class="tabs" role="tablist">
      <button class="${tab === "today" ? "on" : ""}" data-action="tab" data-tab="today">🔁 Repasar hoy <span class="pill">${n}</span></button>
      <button class="${tab === "vocab" ? "on" : ""}" data-action="tab" data-tab="vocab">🗂 Mi vocabulario <span class="pill">${total}</span></button></div>`;
  }
  function cardStatus(c) {
    if (c.box >= 4) return ["good", "Dominada"];
    if (c.box === 0 && !c.seen) return ["", "Nueva"];
    return ["mid", "Aprendiendo"];
  }
  function viewVocab() {
    const f = ctx.vfilter || "all";
    const all = Object.values(S.cards);
    const filters = [["all", "Todas"], ["learning", "Por dominar"], ["mastered", "Dominadas"], ["mistakes", "Mis errores"], ["mine", "Conversaciones y mías"]];
    const pass = (c) => f === "all" ? true : f === "mastered" ? c.box >= 4 : f === "learning" ? c.box < 4 && !c.mistake : f === "mistakes" ? !!c.mistake : f === "mine" ? ["custom", "conv", "real", "verb", "topic", "conn"].includes(c.unitId) : true;
    const list = all.filter(pass);
    const groups = {};
    list.forEach((c) => { (groups[c.unitId] = groups[c.unitId] || []).push(c); });
    const rank = (g) => ({ level: -7, conn: -6, conv: -5, real: -4, verb: -3, topic: -2, custom: -1 }[g] || 0);
    const order = Object.keys(groups).sort((a, b) => rank(a) - rank(b) || unitIndex(b) - unitIndex(a));
    const fmt = (d) => d <= today() ? "hoy" : d === addDays(today(), 1) ? "mañana" : new Date(d + "T12:00:00").toLocaleDateString("es", { day: "numeric", month: "short" });
    return `<section class="card">
      <div class="vstats"><div><b>${all.length}</b><span>tarjetas</span></div><div><b>${all.filter((c) => c.box >= 4).length}</b><span>dominadas</span></div><div><b>${all.filter((c) => c.box < 4).length}</b><span>por dominar</span></div><div><b>${all.filter((c) => c.mistake).length}</b><span>errores</span></div></div>
      <input id="vsearch" type="search" placeholder="Buscar en inglés o en español…" autocomplete="off">
      <div class="row">${filters.map(([k, n]) => `<button class="chip-btn ${f === k ? "" : "ghost"}" data-action="vfilter" data-f="${k}">${n}</button>`).join("")}</div>
      ${list.length && f !== "mastered" ? `<button class="btn small" data-action="studyFiltered">▶ Repasar estas ${list.length} ahora</button>` : ""}
    </section>
    <details class="card addword"><summary><b>➕ Agregar mi propia palabra o frase</b></summary>
      <form data-form="addCard" class="addform">
        <label>En inglés<input name="en" required placeholder="Ej: I'm looking forward to it"></label>
        <label>En español<input name="es" required placeholder="Ej: tengo muchas ganas"></label>
        <label>Ejemplo (opcional)<input name="ex" placeholder="Ej: The trip? I'm looking forward to it!"></label>
        <button class="btn primary">Guardar tarjeta</button></form></details>
    ${list.length ? order.map((id) => { const u = C[unitIndex(id)];
      const special = { custom: "✍️ Mis palabras", conv: "💬 De mis conversaciones con " + TEACHER, real: "🇺🇸 De la vida real (escenas)", verb: "📖 Verbos", topic: "🗂 Vocabulario por temas", conn: "🔗 Conectores", level: "🎓 Del examen de nivel" };
      return `<section class="card vgroup"><h3>${special[id] || (u ? `${u.level} · ${esc(u.title)}` : esc(id))} <span class="muted">(${groups[id].length})</span></h3>
        ${groups[id].map((c) => { const [k, label] = cardStatus(c);
          return `<div class="vrow" data-search="${esc((c.en + " " + c.es + " " + (c.ex || "")).toLowerCase())}">
            <button class="icon" data-action="say" data-text="${esc(c.en + (c.ex ? ". " + c.ex : ""))}" aria-label="Escuchar">🔊</button>
            <div class="vtext"><b>${esc(c.en)}</b> <span class="muted">— ${esc(c.es)}</span>${c.ex ? `<div class="ex">${esc(c.ex)}</div>` : ""}
              ${(() => { const cx = vocabContext(c.unitId, c.en); return cx ? `<details class="mini-ctx"><summary>Ver contexto</summary>${contextHTML(cx)}</details>` : ""; })()}</div>
            <div class="vmeta"><span class="pill ${k}">${c.mistake ? "Error · " : ""}${label}</span><span class="muted">Repaso: ${fmt(c.due)}</span>
            ${["custom", "conv", "real", "verb", "topic", "conn"].includes(c.unitId) || c.mistake ? `<button class="link small" data-action="delCard" data-id="${esc(c.id)}">Quitar</button>` : ""}</div>
          </div>`; }).join("")}</section>`; }).join("")
      : `<section class="card"><p>${all.length ? "No hay tarjetas con este filtro." : "Todavía no tienes tarjetas. Se crean solas al terminar la clase “Aprende” de cada unidad, y también puedes agregar las tuyas."}</p></section>`}`;
  }
  function viewReview() {
    if (ctx.warm) return viewWarmup();
    if ((ctx.tab || "today") === "vocab") return reviewTabs() + viewVocab();
    return reviewTabs() + viewReviewToday();
  }
  function viewReviewToday() {
    const due = dueCards();
    if (!due.length) {
      const total = Object.keys(S.cards).length;
      return `<section class="card hero"><h1>🔁 Repaso</h1><p>${total ? "¡Al día! No tienes tarjetas pendientes hoy. 🎉" : "Aún no tienes tarjetas. Haz tu primera clase y se crearán automáticamente."}</p>
        <p class="muted">Total de tarjetas: ${total} · Dominadas (caja ≥4): ${Object.values(S.cards).filter((c) => c.box >= 4).length}</p></section>` + mistakesBlock();
    }
    if (reviewOK() && !ctx.moreRev && !ctx.flip) {
      const nx = nextActivity();
      return `<section class="card hero center"><div class="cel-icon">✅</div><h1>Repaso de hoy listo</h1>
        <p>Repasaste ${dayLog().reviews} tarjetas. Con eso basta por hoy: las otras <b>${due.length}</b> vuelven en los próximos días, sin que se te olviden.</p>
        <button class="btn primary big continue" data-action="nextAct"><span>${nx.icon}</span> Siguiente: ${esc(nx.label)}</button>
        <button class="link" data-action="moreRev">Quiero repasar más tarjetas ahora</button></section>`;
    }
    const card = due[0];
    const showBack = ctx.flip;
    const isVerb = card.unitId === "verb";
    const a = isVerb ? null : analyzeSentence(card.en);
    const cx = vocabContext(card.unitId, card.en);
    const tom = addDays(today(), 1), wk = addDays(today(), 7);
    const all = Object.values(S.cards);
    const sched = { tomorrow: all.filter((c) => c.due === tom).length, week: all.filter((c) => c.due > today() && c.due <= wk).length, mastered: all.filter((c) => c.box >= 4).length };
    const typed = ctx.revTyped && ctx.revTyped.id === card.id ? ctx.revTyped : null;
    const origin = { conn: "🔗 Práctica de conectores", conv: "💬 De tus conversaciones con " + TEACHER, real: "🇺🇸 De una escena de vida real", verb: "📖 Verbo", topic: "🗂 Vocabulario por temas", custom: "✍️ Tus palabras" }[card.unitId] || (C[unitIndex(card.unitId)] ? "📘 Clase: " + C[unitIndex(card.unitId)].title : "");
    const help = `<details class="card srs-help" ${Object.values(S.log).reduce((n, l) => n + (l.reviews || 0), 0) < 15 ? "open" : ""}><summary><b>❓ ¿Cómo funcionan las tarjetas?</b></summary>
      <ol><li>Lee la frase en <b>español</b> y mira qué tipo de frase es (pregunta, afirmación…).</li><li><b>Dila en inglés en voz alta</b>, sin mirar. Si quieres, escríbela o díctala con el 🎤 de tu teclado y la app la compara.</li><li><b>Toca la tarjeta</b>: verás la respuesta, qué significa, cómo decirla y qué tener en cuenta.</li><li>Dile a la app <b>qué tan bien la recordaste</b> (sé honesta):</li></ol>
      <div class="srs-legend"><div><b class="t-bad">Otra vez</b> No la recordé o me equivoqué → vuelve hoy mismo.</div><div><b class="t-mid">Difícil</b> La recordé, pero me costó → vuelve mañana.</div>
      <div><b class="t-good">Bien</b> La recordé bien → vuelve en unos días.</div><div><b>Fácil</b> La sabía sin pensar → vuelve mucho después.</div></div>
      <p class="muted">Así repasas cada frase justo antes de olvidarla. Cada vez que aciertas, la espera crece (1, 3, 7, 14, 30 días…) hasta que la tarjeta queda <b>dominada</b>.</p></details>`;
    return `<section class="card sched"><div><b>${due.length}</b><span>para hoy</span></div><div><b>${sched.tomorrow}</b><span>mañana</span></div><div><b>${sched.week}</b><span>próximos 7 días</span></div><div><b>${sched.mastered}</b><span>dominadas</span></div></section>`
      + help + `<section class="card"><div class="row between"><span class="muted">${ctx.moreRev || reviewOK() ? `Quedan ${due.length}` : `Tarjeta ${(dayLog().reviews || 0) + 1} de ${(dayLog().reviews || 0) + reviewLeft()} de hoy`}</span><span class="muted small">${esc(origin)}</span></div>
      <div class="flash" data-action="flip">
        <div class="muted">${isVerb ? "Di el verbo en inglés con sus formas (base · pasado · participio)" : `Dilo en inglés · ${a.icon} ${esc(a.kind.split(" (")[0])}`}</div>
        <div class="front">${esc(card.es)}${card.mistake ? ' <span class="pill bad">tu error</span>' : ""}</div>
        ${showBack ? `<div class="back"><b>${isVerb ? esc(card.en) : annotate(card.en, true)}</b>${card.ex ? `<div class="ex">${annotate(card.ex)}</div>` : ""}</div>` : '<div class="muted">Toca aquí para ver la respuesta</div>'}
      </div>
      ${showBack ? "" : `<form data-form="revCheck" class="row rev-check"><input name="t" placeholder="Escríbela o díctala con el 🎤 del teclado" autocomplete="off" autocapitalize="off"><button class="btn small">Comprobar</button></form>`}
      ${showBack ? `${isVerb ? `<div class="row center"><button class="btn small" data-action="say" data-text="${esc(card.en.split(" / ")[0])}">🔊 Escuchar</button><button class="btn small" data-action="saySlow" data-text="${esc(card.en.split(" / ")[0])}">🐢 Lento</button></div>` : ""}
        ${typed ? `<div class="typed-res ${typed.score >= 85 ? "ok" : typed.score >= 60 ? "mid" : "no"}">Tu respuesta: “${esc(typed.text)}” → <b>${typed.score}% igual</b> ${typed.score >= 85 ? "✅ ¡Muy bien!" : typed.score >= 60 ? "Casi: revisa las palabras que cambian." : "Compárala con la respuesta y repítela en voz alta."}</div>` : ""}
        <div class="meaning">🇪🇸 <b>Significa:</b> ${esc(card.es)}${cx ? `<br>📍 <b>Cuándo se usa:</b> ${esc(cx.when)}` : ""}</div>
        ${isVerb ? "" : wordMapHTML(card.en)}
        ${isVerb ? `<div class="an"><div class="an-row"><span>📖</span><div>Las formas del verbo: <b>${esc(card.en)}</b>. ${esc(card.ex || "")}<br><button class="link small" data-action="openVerb" data-v="${esc(card.en.split(" · ")[0])}">Ver ejemplos en todos los tiempos</button></div></div></div>` : pronHTML(card.en, a)}
        ${cx ? `<div class="an"><div class="an-row tip"><span>🧩</span><div><b>Arma tu frase:</b> ${cx.build}<br>⚠️ ${esc(cx.watch)}</div></div></div>` : ""}
      <p class="muted center">¿Qué tan bien la recordaste?</p>
      <div class="grade">${[["bad", 0, "Otra vez", "No la recordé"], ["mid", 1, "Difícil", "Me costó"], ["good", 2, "Bien", "La recordé"], ["", 3, "Fácil", "Sin pensar"]].map(([c, q, n, d]) => `<button class="btn gbtn ${c}" data-action="grade" data-q="${q}"><b>${n}</b><small>${d} · ${gapLabel(nextGap(card, q))}</small></button>`).join("")}</div>
      <p class="muted center small">Has repasado esta tarjeta ${card.reps || 0} ${card.reps === 1 ? "vez" : "veces"}.</p>` : `<p class="muted center">Primero di la respuesta en voz alta. Luego toca la tarjeta.</p>`}
    </section>` + mistakesBlock();
  }
  function mistakesBlock() {
    if (!S.mistakes.length) return "";
    return `<section class="card"><h2>❌ Tus errores recientes</h2><ul class="clean">${S.mistakes.slice(0, 10).map((m) => `<li><span class="muted">${m.date}</span> ${esc(m.q || "")} → <b>${esc(m.correct || "")}</b>${m.pick ? ` <span class="muted">(pusiste: ${esc(m.pick)})</span>` : ""}</li>`).join("")}</ul></section>`;
  }
  function viewWarmup() {
    const w = ctx.warm;
    if (w.i >= w.items.length) {
      return `<section class="card hero"><h1>⚡ Calentamiento terminado</h1><p>${w.right}/${w.items.length} correctas.</p><button class="btn primary" data-action="go" data-view="class">Ir a la clase de hoy</button></section>`;
    }
    const q = w.items[w.i];
    return `<section class="card"><div class="muted">Calentamiento · ${w.i + 1}/${w.items.length}</div><h2 class="q">${esc(q.q)}</h2>
      <div class="options">${q.o.map((o, i) => `<button class="opt" data-action="warmAns" data-i="${i}">${esc(o)}</button>`).join("")}</div></section>`;
  }
  function buildWarmup() {
    const prev = lastStudyDay(); const log = prev && S.log[prev];
    const ids = log ? [...new Set(log.steps.map((s) => s.unitId))] : [curUnit().id];
    let items = [];
    ids.forEach((id) => { const u = C[unitIndex(id)]; if (u) items = items.concat(u.quiz.map((q) => ({ ...q, unitId: id }))); });
    ids.forEach((id) => { const u = C[unitIndex(id)]; if (u) u.vocab.slice(0, 4).forEach(([en, es]) => { const others = shuffle(C.flatMap((x) => x.vocab.map((v) => v[0])).filter((x) => x !== en)).slice(0, 3); const o = shuffle([en, ...others]); items.push({ q: `“${es}” en inglés:`, o, a: o.indexOf(en), unitId: id }); }); });
    return { items: shuffle(items).slice(0, 5), i: 0, right: 0 };
  }

  // ───────────────────────── TAREAS ─────────────────────────
  function viewHomework() {
    if (ctx.hwId) {
      const h = S.homework.find((x) => x.id === ctx.hwId);
      const u = C[unitIndex(h.unitId)];
      const draft = h.submission || "";
      return `<section class="card"><button class="link" data-action="go" data-view="homework">← Todas las tareas</button>
        <h2>📝 ${esc(u.title)} (${u.level})</h2><p>${esc(h.task)}</p>
        <p class="muted">Usa: <b>${esc(u.grammar.name)}</b> · Vocabulario: ${u.vocab.map((v) => esc(v[0])).join(", ")}</p>
        <form data-form="hw" data-id="${h.id}">
          <textarea name="text" rows="10" placeholder="Write in English here...">${esc(draft)}</textarea>
          <div class="row"><span class="muted" id="wc">${words(draft).length} palabras</span>
          <button class="btn" name="act" value="save">Guardar borrador</button>
          <button class="btn primary" name="act" value="submit">Entregar y revisar</button></div>
        </form>
        <div class="feedback" id="hwfb">${h.feedback ? md(h.feedback) : ""}</div>
      </section>`;
    }
    const list = S.homework.slice().sort((a, b) => (a.status === "pending" ? -1 : 1) - (b.status === "pending" ? -1 : 1) || a.due.localeCompare(b.due));
    return `<section class="card hero slim"><h1>📝 Tareas</h1><p class="muted">Se asignan en el paso “Practica” de cada unidad. Entrega antes de la fecha para mantener el ritmo.</p></section>
      ${list.length ? list.map((h) => { const u = C[unitIndex(h.unitId)]; return `<section class="card hw" data-action="openHw" data-id="${h.id}">
        <div><b>${esc(u.title)}</b> <span class="muted">${u.level}</span><div class="muted">Entrega: ${h.due}</div></div>
        <span class="pill ${h.status === "pending" ? (h.due < today() ? "bad" : "mid") : "good"}">${h.status === "pending" ? (h.due < today() ? "Atrasada" : "Pendiente") : "Revisada" + (h.score != null ? " · " + h.score + "/10" : "")}</span></section>`; }).join("") : '<section class="card"><p>No tienes tareas todavía.</p></section>'}`;
  }
  function autoReview(u, text) {
    const w = words(text);
    const target = /(\d+)(?:-(\d+))?\s*palabras/.exec(u.writing);
    const sentencesTarget = /(\d+)(?:-(\d+))?\s*(?:frases|líneas)/.exec(u.writing);
    const min = target ? parseInt(target[1], 10) : sentencesTarget ? parseInt(sentencesTarget[1], 10) * 6 : 100;
    const core = (en) => en.toLowerCase().split(" (")[0].split(" / ")[0].replace(/\.\.\.|…/g, "").trim();
    const used = u.vocab.filter(([en]) => core(en) && text.toLowerCase().includes(core(en)));
    const connectors = ["however", "although", "because", "so", "then", "also", "moreover", "therefore", "despite", "while", "when", "but", "first", "finally"].filter((c) => w.includes(c));
    const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 2);
    const avg = sentences.length ? Math.round(w.length / sentences.length) : 0;
    const lowerI = (text.match(/\bi\b/g) || []).length;
    let score = 4;
    if (w.length >= min) score += 2; else if (w.length >= min * 0.7) score += 1;
    if (used.length >= 3) score += 2; else if (used.length >= 1) score += 1;
    if (connectors.length >= 3) score += 1;
    if (avg >= 8 && avg <= 25) score += 1;
    score = Math.min(10, score);
    const fb = `## Revisión automática (sin IA)
- Extensión: **${w.length} palabras** (objetivo: ${min}+) ${w.length >= min ? "✅" : "⚠️ escribe un poco más"}
- Vocabulario de la unidad usado (${used.length}): ${used.map((v) => v[0]).join(", ") || "ninguno — intenta incluir al menos 3"}
- Conectores (${connectors.length}): ${connectors.join(", ") || "ninguno — usa because, however, although…"}
- Longitud media de frase: ${avg} palabras ${avg > 25 ? "(frases muy largas, divídelas)" : ""}
${lowerI ? `- ⚠️ Escribiste “i” en minúscula ${lowerI} vez/veces: en inglés el pronombre **I** siempre va en mayúscula.` : ""}
## Autocorrección
- ¿Usaste correctamente: ${u.grammar.name}?
- Lee tu texto en voz alta (o con 🔊) y marca lo que suena raro.
- Para corrección real de errores gramaticales y versión mejorada, activa el Profesor IA en Ajustes.
SCORE: ${score}/10`;
    return { text: fb, score };
  }

  // ───────────────────────── SPEAKING ─────────────────────────
  // Situaciones de conversación: qué es, tu objetivo y frases para arrancar
  const SCENARIOS = [
    { en: "Ordering at a coffee shop in Los Angeles. The student is the customer; you are the barista.", es: "Pedir en una cafetería", icon: "☕", goal: "Pedir una bebida, decir el tamaño y pagar.", stages: [["Saludo", "greet the customer"], ["Pedir la bebida", "ask what they'd like to drink"], ["Tamaño", "ask the size (small, medium, large)"], ["Leche o extras", "ask about milk, ice or extras"], ["¿Algo más?", "ask if they want anything else (food, a pastry)"], ["Nombre", "ask for a name for the order"], ["Total y pago", "say the total price and ask how they want to pay (card or cash)"], ["Despedida", "say where to pick up the drink and say goodbye"]], starters: [["Hi! Can I get a coffee, please?", "¡Hola! ¿Me das un café, por favor?"], ["A medium, please.", "Uno mediano, por favor."], ["How much is it?", "¿Cuánto es?"], ["That's it, thanks.", "Eso es todo, gracias."]] },
    { en: "Small talk with the student's neighbor in the elevator of their apartment building in Miami.", es: "Saludar a tu vecino", icon: "👋", goal: "Saludar, hablar del clima y despedirte.", stages: [["Saludo", "greet each other"], ["¿Cómo estás?", "ask how they are and answer"], ["El clima", "comment on the weather"], ["El día", "ask what they're up to today"], ["Fin de semana", "ask about weekend plans"], ["Despedida", "say goodbye naturally"]], starters: [["Hi! How's it going?", "¡Hola! ¿Cómo va todo?"], ["Pretty good, thanks. And you?", "Bastante bien, gracias. ¿Y tú?"], ["It's so hot today!", "¡Qué calor hace hoy!"], ["Have a good one!", "¡Que te vaya bien!"]] },
    { en: "Checking out at a grocery store in Texas. You are the cashier.", es: "Pagar en el supermercado", icon: "🛒", goal: "Responder las preguntas del cajero y pagar.", stages: [["Saludo", "greet the customer"], ["¿Encontraste todo?", "ask if they found everything okay"], ["Tarjeta de puntos", "ask if they have a rewards card"], ["Bolsa", "ask if they need a bag (paper or plastic)"], ["Total", "say the total"], ["Forma de pago", "ask debit or credit and guide the payment"], ["Recibo", "ask if they want the receipt"], ["Despedida", "say goodbye"]], starters: [["Yes, I found everything, thanks.", "Sí, encontré todo, gracias."], ["No, I don't have a rewards card.", "No, no tengo tarjeta de puntos."], ["Yes, I need a bag, please.", "Sí, necesito una bolsa, por favor."], ["Debit, please.", "Débito, por favor."]] },
    { en: "Ordering dinner at a diner in New York; you are the server.", es: "Pedir comida en un restaurante", icon: "🍔", goal: "Pedir mesa, bebida, comida y la cuenta.", stages: [["Mesa", "greet and ask how many people"], ["Bebida", "ask what they'd like to drink"], ["Pedir comida", "ask if they're ready to order"], ["Detalles", "ask how they want it or which side"], ["¿Qué tal todo?", "check how the food is"], ["Postre", "offer dessert or anything else"], ["La cuenta", "bring the check, say the total and take payment"], ["Despedida", "thank them and say goodbye"]], starters: [["Hi, a table for two, please.", "Hola, una mesa para dos, por favor."], ["Can I get a lemonade?", "¿Me trae una limonada?"], ["I'll have the burger, please.", "Quiero la hamburguesa, por favor."], ["Can we get the check, please?", "¿Nos trae la cuenta, por favor?"]] },
    { en: "First day at a new job in an American office; you are a friendly coworker.", es: "Primer día de trabajo", icon: "💼", goal: "Presentarte, decir de dónde eres y aceptar una invitación.", stages: [["Saludo", "say hi to the new coworker"], ["Presentarse", "introduce yourselves"], ["De dónde eres", "ask where they're from"], ["Tu puesto", "ask what their role is"], ["Cómo va el día", "ask how the first day is going"], ["Invitación", "invite them to grab lunch or coffee"], ["Despedida", "agree on the plan and say see you"]], starters: [["Hi, I'm new here. My name is…", "Hola, soy nueva aquí. Me llamo…"], ["I'm from Colombia.", "Soy de Colombia."], ["Nice to meet you!", "¡Mucho gusto!"], ["Sure, sounds good!", "¡Claro, suena bien!"]] },
    { en: "The student calls a doctor's office to make an appointment; you are the receptionist.", es: "Pedir una cita médica por teléfono", icon: "📞", goal: "Pedir una cita y elegir día y hora.", stages: [["Saludo", "answer the phone professionally"], ["Motivo", "ask what the appointment is for"], ["¿Paciente nueva?", "ask if they're a new patient"], ["Datos", "ask for name and date of birth"], ["Día", "offer days"], ["Hora", "offer times"], ["Confirmación", "confirm the appointment and reminder"], ["Despedida", "say goodbye"]], starters: [["Hi, I'd like to make an appointment.", "Hola, quisiera pedir una cita."], ["Yes, I'm a new patient.", "Sí, soy paciente nueva."], ["Afternoons are better for me.", "Las tardes me quedan mejor."], ["That works, thank you.", "Me sirve, gracias."]] },
    { en: "Chatting with a new friend at a house party about work, hobbies and weekend plans.", es: "Conocer a alguien en una fiesta", icon: "🎉", goal: "Presentarte, hablar de tu trabajo y de lo que te gusta.", stages: [["Saludo", "say hi and introduce yourselves"], ["El anfitrión", "ask how they know the host"], ["Trabajo", "ask what they do"], ["Pasatiempos", "ask what they like to do for fun"], ["Planes", "talk about weekend plans"], ["Despedida", "say it was nice talking and goodbye"]], starters: [["Hi, I'm…. How do you know Sarah?", "Hola, soy…. ¿De dónde conoces a Sarah?"], ["I work in…", "Trabajo en…"], ["I like music and movies.", "Me gusta la música y el cine."], ["It was great talking to you!", "¡Fue un gusto hablar contigo!"]] },
    { en: "A simple job interview for a position the student would love at an American company; you are the interviewer.", es: "Entrevista de trabajo", icon: "🧑‍💼", goal: "Hablar de ti, tu experiencia y por qué quieres el trabajo.", stages: [["Saludo", "greet and thank them for coming"], ["Háblame de ti", "ask them to tell you about themselves"], ["Experiencia", "ask about their experience"], ["Fortalezas", "ask about their strengths"], ["¿Por qué este trabajo?", "ask why they want this job"], ["Sus preguntas", "ask if they have any questions"], ["Despedida", "explain next steps and say goodbye"]], starters: [["Thank you for having me.", "Gracias por recibirme."], ["I have three years of experience in…", "Tengo tres años de experiencia en…"], ["I'm a hard worker and I learn fast.", "Soy trabajadora y aprendo rápido."], ["I really want to grow with your company.", "De verdad quiero crecer con su empresa."]] },
    { en: "Returning something the student bought at a store and asking for a refund; you are the store clerk.", es: "Devolver algo en una tienda", icon: "🧾", goal: "Explicar el problema y pedir que te devuelvan el dinero.", stages: [["Saludo", "greet the customer"], ["¿Qué devuelves?", "ask what they want to return"], ["El motivo", "ask why they're returning it"], ["Recibo", "ask for the receipt"], ["Reembolso o cambio", "ask refund or exchange"], ["El dinero", "process the refund on their card"], ["Despedida", "say goodbye"]], starters: [["Hi, I'd like to return this.", "Hola, quisiera devolver esto."], ["It doesn't fit.", "No me queda bien."], ["Here's my receipt.", "Aquí está mi recibo."], ["Can I get a refund?", "¿Me pueden devolver el dinero?"]] },
    { en: "Talking with a friend about a TV show you both watched.", es: "Hablar de una serie con una amiga", icon: "📺", goal: "Decir qué viste, si te gustó y por qué.", stages: [["Saludo", "say hi"], ["¿Qué viste?", "ask what they've been watching"], ["¿De qué se trata?", "ask what it's about"], ["Lo que gustó", "ask what they liked"], ["Recomendación", "say if you'll watch it"], ["Despedida", "say goodbye"]], starters: [["I watched a really good show.", "Vi una serie muy buena."], ["It's about…", "Se trata de…"], ["I loved it!", "¡Me encantó!"], ["You have to watch it!", "¡Tienes que verla!"]] }
  ];
  const LIFELINES = [["Sorry, I don't understand.", "Perdón, no entiendo."], ["Can you say that again, please?", "¿Puedes repetirlo, por favor?"], ["Can you speak more slowly?", "¿Puedes hablar más despacio?"], ["How do you say … in English?", "¿Cómo se dice … en inglés?"], ["What does … mean?", "¿Qué significa …?"], ["Give me a second.", "Dame un segundo."]];
  // Guarda una frase en las tarjetas (no duplica). group: "conv" (conversaciones) | "real" (vida real) | "custom"
  function addCard(group, en, es, ex) {
    en = (en || "").trim(); es = (es || "").trim(); if (!en || !es) return false;
    const id = group + ":" + en.toLowerCase().replace(/[^a-z0-9' ]/g, "").slice(0, 60);
    if (S.cards[id]) return false;
    S.cards[id] = { id, en, es, ex: ex || "", unitId: group, box: 0, due: addDays(today(), 1) };
    return true;
  }
  // Separa el mensaje de Kate en: inglés, traducción, corrección y respuestas sugeridas
  function parseKate(text) {
    const out = { en: [], es: "", tip: "", options: [] };
    text.split("\n").map((l) => l.trim()).filter(Boolean).forEach((l) => {
      if (l.startsWith("🏁")) out.end = true;
      else if (l.startsWith("📍")) out.stage = parseInt(l.replace(/\D+/g, ""), 10) || null;
      else if (l.startsWith("🇪🇸")) out.es = l.replace(/^🇪🇸\s*/, "");
      else if (l.startsWith("💡")) out.tip = l.replace(/^💡\s*/, "");
      else if (l.startsWith("➡️") || l.startsWith("➡")) { const [en, es] = l.replace(/^➡️?\s*/, "").split("|").map((x) => x.trim()); if (en) out.options.push([en, es || ""]); }
      else out.en.push(l.replace(/^\d\)\s*/, ""));
    });
    out.en = out.en.join(" ");
    return out;
  }
  const firstName = () => ((S.profile && S.profile.name) || "Ana").split(" ")[0];
  const sceneText = (t) => t.replace(/\bAna\b/g, firstName());
  const SCENES = () => (window.NATIVE || {}).scenes || [];
  function sceneList() {
    const done = S.scenes || {};
    const lvl = LEVELS.indexOf(currentLevel());
    return `<section class="card"><h2>🇺🇸 Vida real en EE. UU.</h2>
      <p class="muted">Situaciones del día a día, con la forma en que hablan de verdad. En cada escena: <b>1. Escucha</b> sin leer → <b>2. Entiende</b> (preguntas) → <b>3. Actúa tu papel</b> en voz alta.</p>
      <div class="scenes">${SCENES().map((sc) => { const d = done[sc.id]; const hard = LEVELS.indexOf(sc.level) > lvl + 1;
        return `<button class="scene ${d ? "done" : ""}" data-action="openScene" data-id="${sc.id}"><span class="sicon">${sc.icon}</span>
          <span class="sbody"><b>${esc(sc.title)}</b><span class="muted">${sc.level}${hard ? " · un poco difícil para ti todavía" : ""}</span></span>
          <span>${d ? `<span class="pill good">✅ ${d.score}%</span>` : ""}</span></button>`; }).join("")}</div></section>
    <section class="card"><h2>🗣 Cómo suena el inglés de verdad</h2>
      <p class="muted">Al hablar rápido, los estadounidenses juntan palabras. Si no conoces estas formas, no entiendes a los nativos aunque sepas el vocabulario. Úsalas al hablar, no en textos formales.</p>
      <div class="reds">${(window.NATIVE.reductions || []).map(([r, full, ex]) => `<div class="red"><button class="icon" data-action="say" data-text="${esc(ex)}" aria-label="Escuchar">🔊</button>
        <div><b>${esc(r)}</b> <span class="muted">= ${esc(full)}</span><div class="ex">${esc(ex)}</div></div></div>`).join("")}</div>
      <button class="btn small" data-action="addReductions">➕ Agregar estas formas a mis tarjetas</button></section>`;
  }
  function sceneView(sc) {
    const st = (ctx.sc = ctx.sc && ctx.sc.id === sc.id ? ctx.sc : { id: sc.id, mode: "listen", show: false, es: false, quiz: {}, i: 0, phase: "prompt", ok: 0, miss: 0 });
    const lines = sc.lines.map(([who, en, es, spoken]) => ({ who, en: sceneText(en), es: sceneText(es), spoken: spoken ? sceneText(spoken) : null }));
    const speakers = [...new Set(lines.map((l) => l.who))];
    const tabs = [["listen", "1. Escucha"], ["quiz", "2. Entiende"], ["role", "3. Actúa"]];
    let body = "";
    if (st.mode === "listen") {
      body = `<p>${st.show ? "Ahora lee mientras escuchas. Repite en voz alta las frases que te cuesten." : "Primero <b>escucha sin leer</b>, como en la vida real. Intenta entender la idea general. Luego muestra el texto."}</p>
        <button class="btn primary big" data-action="playScene">▶ Escuchar la conversación</button>
        <div class="row"><button class="btn small" data-action="sceneToggle" data-k="show">${st.show ? "🙈 Ocultar texto" : "👀 Mostrar texto"}</button>
        ${st.show ? `<button class="btn small" data-action="sceneToggle" data-k="es">${st.es ? "Ocultar traducción" : "🇪🇸 Ver traducción"}</button>` : ""}</div>
        ${st.show ? `<div class="dialog">${lines.map((l, i) => `<div class="dline ${l.who === "Tú" ? "me" : ""}"><span class="who">${esc(l.who === "Tú" ? "Tú" : l.who)}</span>
          <div><button class="icon" data-action="say" data-text="${esc(l.spoken || l.en)}" aria-label="Escuchar">🔊</button> ${annotate(l.en)}${st.es ? `<div class="muted">${esc(l.es)}</div>` : ""}${l.spoken && st.es ? `<div class="muted">Dicho completo: ${esc(l.spoken)}</div>` : ""}</div></div>`).join("")}</div>
        <h3>Expresiones nativas de esta escena</h3>
        <div class="exprs">${sc.expressions.map(([e, m]) => `<div><button class="icon" data-action="say" data-text="${esc(e)}">🔊</button> <b>${esc(e)}</b> <span class="muted">— ${esc(m)}</span></div>`).join("")}</div>
        <button class="btn small" data-action="addSceneCards" data-id="${sc.id}">➕ Agregar estas expresiones a mis tarjetas</button>
        <p class="muted">Al terminar la escena, estas expresiones y tus frases se guardan solas en tus tarjetas.</p>` : ""}
        <button class="btn big" data-action="sceneMode" data-m="quiz">Siguiente: 2. Entiende →</button>`;
    } else if (st.mode === "quiz") {
      const answered = Object.keys(st.quiz).length;
      body = `<p>¿Entendiste? Si dudas, vuelve a escuchar (puedes hacerlo las veces que quieras).</p>
        <button class="btn small" data-action="playScene">▶ Escuchar otra vez</button>
        ${sc.quiz.map(([q, opts, a], qi) => { const pick = st.quiz[qi];
          return `<div class="qblock"><div class="q">${qi + 1}. ${esc(q)}</div><div class="options">${opts.map((o, oi) => `<button class="opt ${pick != null ? (oi === a ? "right" : oi === pick ? "wrong" : "") : ""}" ${pick != null ? "disabled" : ""} data-action="sceneQuiz" data-q="${qi}" data-o="${oi}">${esc(o)}</button>`).join("")}</div></div>`; }).join("")}
        ${answered === sc.quiz.length ? `<button class="btn primary big" data-action="sceneMode" data-m="role">Siguiente: 3. Actúa tu papel →</button>` : ""}`;
    } else {
      if (st.i >= lines.length) {
        const mine = lines.filter((l) => l.who === "Tú").length;
        const score = Math.round((st.ok / Math.max(1, mine)) * 100);
        body = `<div class="flash"><div class="front">🎬 ¡Escena completada!</div><div>Dijiste bien a la primera <b>${st.ok} de ${mine}</b> frases (${score}%).</div>
          <div class="muted">${score >= 80 ? `${TEACHER}: “That was so natural! Nice job.”` : `${TEACHER}: “Good try! Do it one more time and it'll sound way better.”`}</div></div>
          <div class="row"><button class="btn" data-action="sceneRestart">🔁 Repetir la escena</button><button class="btn primary" data-action="sceneBack">Elegir otra escena</button></div>`;
      } else {
        const l = lines[st.i];
        const prev = lines.slice(Math.max(0, st.i - 2), st.i);
        body = `<p class="muted">Tú haces el papel de <b>“Tú”</b>. Cuando sea tu turno, verás en español lo que debes decir: <b>dilo en inglés en voz alta</b> y luego compara con la versión nativa.</p>
          <div class="dialog">${prev.map((p) => `<div class="dline ${p.who === "Tú" ? "me" : ""} past"><span class="who">${esc(p.who)}</span><div>${annotate(p.en)}</div></div>`).join("")}
          ${l.who !== "Tú" ? `<div class="dline"><span class="who">${esc(l.who)}</span><div><button class="icon" data-action="say" data-text="${esc(l.spoken || l.en)}">🔊</button> <b>${annotate(l.en)}</b><div class="muted">${esc(l.es)}</div></div></div>`
            : `<div class="dline me turn"><span class="who">Tú</span><div><div class="muted">Tu turno. Di en inglés:</div><b>🇪🇸 ${esc(l.es)}</b>
              ${st.phase === "reveal" ? `<div class="native-say"><button class="icon" data-action="say" data-text="${esc(l.spoken || l.en)}">🔊</button> 🇺🇸 <b>${annotate(l.en)}</b></div>` : ""}</div></div>`}</div>
          ${l.who !== "Tú" ? `<button class="btn primary big" data-action="sceneNext">Siguiente →</button>`
            : st.phase === "reveal" ? `<div class="grade two"><button class="btn bad" data-action="sceneGrade" data-ok="0">🔁 La repito</button><button class="btn good" data-action="sceneGrade" data-ok="1">✅ La dije bien</button></div>`
            : `<button class="btn primary big" data-action="sceneReveal">Ya la dije → escuchar cómo lo dice un nativo</button>`}
          <div class="muted center">Línea ${st.i + 1} de ${lines.length}</div>`;
      }
    }
    return `<section class="card hero slim"><button class="link" data-action="sceneBack">← Todas las escenas</button>
      <h1>${sc.icon} ${esc(sc.title)}</h1><p class="muted">${esc(sc.setting)} · Nivel ${sc.level}</p>
      <div class="tip">💡 <b>Tip cultural:</b> ${esc(sc.tip)}</div></section>
      <div class="tabs three">${tabs.map(([k, n]) => `<button class="${st.mode === k ? "on" : ""}" data-action="sceneMode" data-m="${k}">${n}</button>`).join("")}</div>
      <section class="card">${body}</section>`;
  }
  function viewSpeaking() {
    const done = C.slice(0, Math.max(1, S.progress.unit + 1));
    if (!ctx.freeUnit) ctx.freeUnit = done[Math.floor(Math.random() * done.length)].id;
    const fu = C[unitIndex(ctx.freeUnit)];
    const chat = (ctx.chat = ctx.chat || { si: 0, history: [] });
    const stab = ctx.stab || "call";
    if (stab === "real" && ctx.sceneId) { const sc = SCENES().find((x) => x.id === ctx.sceneId); if (sc) return sceneView(sc); }
    const tabs = `<div class="tabs four">${[["call", "📞 Llamada"], ["kate", "🗣 Preguntas"], ["real", "🇺🇸 Vida real"], ["reto", "🎯 Reto"], ["chat", "💬 Situaciones"]].map(([k, n]) => `<button class="${stab === k ? "on" : ""}" data-action="stab" data-t="${k}">${n}</button>`).join("")}</div>`;
    const head = `<section class="card hero slim"><h1>🎤 Escucha y habla</h1><p class="muted">Practica como se habla en la vida real en EE. UU. 2 minutos hablando valen más que 20 leyendo.</p></section>` + tabs;
    if (stab === "call") return tabs + callView();
    if (stab === "kate") return head + kateTalk();
    if (stab === "real") return head + sceneList();
    if (stab === "reto") return head + `
      <section class="card"><h2>🎯 Reto de speaking</h2>
        <p class="muted">Practica hablar 1 o 2 minutos sobre un tema de tus clases. Sigue los 4 pasos en orden.</p>
        ${speakingPanel(fu, "free")}
        <button class="btn small" data-action="newPrompt">🔄 Darme otro tema</button></section>`;
    return head + `
      ${chatSection(chat)}`;
  }

  // ───────────────────────── 🗣 Kate te pregunta: conversación por voz, pregunta a pregunta ─────────────────────────
  const KQ = () => window.KATE_QUESTIONS || [];
  const CLAUDE_VOICES = [["buttery", "Cálida"], ["airy", "Suave"], ["glassy", "Clara"], ["rounded", "Redonda"]];
  function voicePicker() {
    if (window.ARTIFACT_MODE && window.CAPS && window.CAPS.tts === undefined) return `<div class="vpick"><span class="muted">🎙 Cargando las voces…</span></div>`;
    if (window.APP_TTS && S.settings.voiceSrc !== "device") {
      return `<div class="vpick"><span class="muted">🎙 Voz de ${TEACHER}:</span>${CLAUDE_VOICES.map(([k, n]) => `<button class="chip-btn ${(S.settings.claudeVoice || "buttery") === k ? "" : "ghost"}" data-action="pickKateVoice" data-src="claude" data-v="${k}">${n}</button>`).join("")}</div>`;
    }
    const fem = voices.filter((v) => voiceScore(v) > 0 && voiceGender(v) !== "m");
    const top = (fem.filter((v) => voiceGender(v) === "f").length ? fem.filter((v) => voiceGender(v) === "f") : fem).slice(0, 4);
    if (!top.length) return "";
    const cur = pickVoice(0);
    return `<div class="vpick"><span class="muted">🎙 Voz de ${TEACHER}:</span>${top.map((v) => `<button class="chip-btn ${cur === v ? "" : "ghost"}" data-action="pickKateVoice" data-src="device" data-v="${esc(v.name)}">${esc(v.name.split(/[ (]/)[0])}${voiceScore(v) >= 90 ? " ⭐" : ""}</button>`).join("")}
      <button class="link small" data-action="go" data-view="settings">Más voces</button></div>`;
  }

  // ───────────────────────── 📞 Llamada con Kate: 1 a 1, en vivo ─────────────────────────
  const CALL_TOPICS = [["day", "☀️ Mi día"], ["work", "💼 Mi trabajo"], ["food", "🍔 Comida"], ["weekend", "🎉 El fin de semana"], ["family", "👨‍👩‍👧 Mi familia"], ["free", "💬 Lo que yo quiera"]];
  function kateFace(talking, big) {
    return `<div class="call-face ${talking ? "talking" : ""} ${big ? "big" : ""}"><svg viewBox="0 0 120 120" aria-hidden="true">
      <defs><radialGradient id="kbg" cx="50%" cy="40%" r="70%"><stop offset="0" stop-color="#ffe3cf"/><stop offset="1" stop-color="#f6c7a4"/></radialGradient></defs>
      <circle cx="60" cy="60" r="58" fill="#cfe0ff"/>
      <path d="M18 96 Q14 26 60 22 Q106 26 102 96 Q90 104 60 104 Q30 104 18 96Z" fill="#6b3f22"/>
      <path d="M34 104 Q60 92 86 104 L92 120 L28 120Z" fill="#2f5bea"/>
      <rect x="52" y="86" width="16" height="14" rx="6" fill="#f2bf9b"/>
      <ellipse cx="60" cy="62" rx="29" ry="33" fill="url(#kbg)"/>
      <path d="M31 58 Q32 30 60 30 Q88 30 89 58 Q82 40 64 38 Q50 46 31 58Z" fill="#6b3f22"/>
      <g class="eyes"><ellipse cx="48" cy="62" rx="3.4" ry="4" fill="#2b2b2b"/><ellipse cx="72" cy="62" rx="3.4" ry="4" fill="#2b2b2b"/></g>
      <path d="M42 54 Q48 51 54 54 M66 54 Q72 51 78 54" stroke="#5a341c" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M60 64 Q58 72 61 73" stroke="#d99a7a" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <ellipse class="mouth" cx="60" cy="82" rx="8" ry="2.6" fill="#b8434e"/>
      <circle cx="41" cy="74" r="4.5" fill="#f29a9a" opacity=".4"/><circle cx="79" cy="74" r="4.5" fill="#f29a9a" opacity=".4"/>
    </svg></div>`;
  }
  // Habla y avisa cuando termina (para que Kate "mueva la boca" mientras habla de verdad).
  function speakP(text, rate) {
    return new Promise((res) => {
      let done = false; const fin = () => { if (!done) { done = true; res(); } };
      setTimeout(fin, 2500 + text.length * 95);
      const tts = claudeTTS();
      if (tts) { tts.speak(text, { rate: rate || S.settings.rate, language: "en", voice: S.settings.claudeVoice || "buttery" }).then(fin, (e) => { ttsFailed(() => speak(text, rate))(e); fin(); }); return; }
      if (!window.speechSynthesis) return fin();
      const u = new SpeechSynthesisUtterance(text); u.lang = "en-US"; u.rate = rate || S.settings.rate;
      const v = pickVoice(0); if (v) u.voice = v; u.onend = fin; deviceSay(u);
    });
  }
  function callTalk(text) {
    const c = ctx.call; if (!c) return;
    c.talking = true; rerenderKeepScroll();
    speakP(text, S.settings.rate).then(() => { if (ctx.call === c) { c.talking = false; rerenderKeepScroll(); } });
  }
  function callRing() {
    try { const A = window.__ac || (window.__ac = new (window.AudioContext || window.webkitAudioContext)()); if (A.state === "suspended") A.resume();
      [0, 0.5].forEach((d) => { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = 440; const t = A.currentTime + d; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38); o.connect(g); g.connect(A.destination); o.start(t); o.stop(t + 0.4); });
    } catch (e) {}
  }
  const callClock = (c) => { const s = Math.floor((Date.now() - c.t0) / 1000); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
  function callView() {
    const c = ctx.call;
    if (!window.AI.enabled()) return `<section class="card call"><div class="call-top">${kateFace(false)}<h2>📞 Llamada con ${TEACHER}</h2></div>
      <p>Para la llamada, ${TEACHER} necesita el <b>profesor IA</b>, porque tiene que entender lo que le digas (en inglés o en español).</p>
      <p class="muted">Haz la prueba en <b>Hoy → Más… → 🩺 Probar mi app</b>. Mientras tanto puedes practicar en <b>🗣 Preguntas</b>, que funciona siempre.</p>
      <button class="btn primary" data-action="stab" data-t="kate">Ir a 🗣 Preguntas</button></section>`;
    if (!c) return `<section class="card call"><div class="call-top">${kateFace(false)}<h2>📞 Llamar a ${TEACHER}</h2>
      <p class="muted">Tu profesora 1 a 1. Le hablas como a una persona. Si no sabes cómo decir algo, <b>dilo en español</b> y ella te enseña.</p></div>
      ${voicePicker()}
      <p><b>¿De qué quieres hablar hoy?</b></p>
      <div class="call-topics">${CALL_TOPICS.map(([k, n]) => `<button class="btn" data-action="callStart" data-t="${k}">${n}</button>`).join("")}</div></section>`;
    if (c.ended) {
      return `<section class="card call"><div class="call-top">${kateFace(false)}<h2>📴 Llamada terminada · ${esc(c.dur || "")}</h2></div>
        <p>Hablaste <b>${c.turns}</b> veces con ${TEACHER}. ${c.fixes.length ? `Estas son las frases que aprendiste (ya están en tus tarjetas):` : "¡Todo te salió bien!"}</p>
        ${c.fixes.map((f) => `<div class="call-fix-row"><button class="icon" data-action="say" data-text="${esc(f.en)}">🔊</button> <b>${annotate(f.en, true)}</b><div class="muted small">${esc(f.why)}</div></div>`).join("")}
        <button class="btn primary big" data-action="callNew">📞 Llamar otra vez</button></section>`;
    }
    const last = [...c.hist].reverse().find((h) => h.who === "kate");
    const p = c.pending; const rec = ctx.recording === "call"; const mic = micMode() === "yes";
    const status = c.ringing ? "Llamando…" : c.busy ? "está pensando…" : c.talking ? "está hablando…" : rec ? "te está escuchando…" : p ? "espera que repitas" : "tu turno";
    return `<div class="call-live">
      <div class="cl-top"><span>🔒 ${TEACHER} · tu profesora</span><span id="callTimer">${callClock(c)}</span></div>
      <div class="cl-center">${kateFace(c.talking, true)}<div class="cl-name">${TEACHER}</div><div class="cl-status ${c.busy ? "dots" : ""}">${status}</div></div>
      <div class="cl-cap">
        ${p ? `<div class="cl-fix"><div class="cl-fix-t">${p.spanish ? "🇺🇸 En inglés se dice:" : "💡 Dilo así:"}</div>
            <div class="cl-fix-en">${annotate(p.fix, true)} <button class="icon" data-action="say" data-text="${esc(p.fix)}">🔊</button></div>
            <div class="cl-why">${esc(p.why)}</div><div class="cl-rep">🔁 Ahora repítela${mic ? " con el 🎙" : ""} · <button class="link" data-action="callSkip">seguir</button></div></div>`
        : last && c.cc && !c.ringing ? `<div class="cl-line">${annotate(last.en, true)}</div>${c.showEs ? `<div class="cl-es">${esc(last.es || "")}</div>` : `<button class="cl-eslink" data-action="callEs">👆 Ver en español</button>`}` : ""}
        ${c.hint && !p ? `<div class="cl-hint">💡 <b>${esc(c.hint.en)}</b> <button class="icon" data-action="say" data-text="${esc(c.hint.en)}">🔊</button><div>${esc(c.hint.es || "")}</div></div>` : ""}
        <div class="cl-you" id="callLive">${rec ? "🎙 …" : c.lastMe ? "🗣 " + esc(c.lastMe) : ""}</div>
      </div>
      ${c.kb || !mic ? `<form data-form="callSend" class="cl-kb"><input name="t" id="callInput" autocomplete="off" placeholder="${p ? "Repite la frase" : "Escribe en inglés o en español"}" value="${esc(ctx.callDraft || "")}"><button class="cl-send" ${c.busy ? "disabled" : ""}>➤</button></form>
        ${!mic ? `<div class="cl-note">🎤 Dicta con el micrófono de tu teclado.</div>` : ""}` : ""}
      <div class="cl-bar">
        <button class="cl-btn" data-action="callHint"><span>💡</span>Pista</button>
        <button class="cl-btn ${c.cc ? "on" : ""}" data-action="callCC"><span>CC</span>Subtítulos</button>
        ${mic ? `<button class="cl-btn talk ${rec ? "rec" : ""}" data-action="callMic" ${c.busy || c.ringing ? "disabled" : ""}><span>${rec ? "⏹" : "🎙"}</span>${rec ? "Enviar" : "Hablar"}</button>` : ""}
        <button class="cl-btn" data-action="callKb"><span>⌨️</span>Escribir</button>
        <button class="cl-btn hang" data-action="callEnd"><span>📞</span>Colgar</button>
      </div>
    </div>`;
  }
  async function callAsk(userText) {
    const c = ctx.call; const lv = currentLevel();
    const topic = (CALL_TOPICS.find((x) => x[0] === c.topic) || CALL_TOPICS[5])[1].replace(/^\S+\s/, "");
    const system = `You are ${TEACHER}, a warm American woman and English teacher, on a live 1-on-1 phone call with ${firstName()}, a Spanish-speaking student at CEFR level ${lv}. Topic: ${topic}. Use natural, casual US English (never British).
${lv === "A1" ? "She is a beginner: use very short, very simple sentences (max 10 words) and ONE easy question at a time." : lv === "A2" ? "Use short, simple sentences (max 14 words) and one question at a time." : "Talk naturally, but keep each turn short (max 25 words) and ask one question."}
The student may answer in English, in Spanish, or mixing both.
Reply ONLY with JSON: {"status":"ok"|"fix"|"spanish","fix_en":"","why_es":"","kate_en":"","kate_es":"","hint_en":"","hint_es":""}
- status "ok": her English is correct and natural (tiny issues are fine). fix_en = "".
- status "fix": her English has a mistake or sounds unnatural. fix_en = her same idea said correctly the way an American would say it. why_es = ONE very simple sentence in Spanish (max 18 words) saying what changed and why, like explaining to a child.
- status "spanish": she said it (all or part) in Spanish. fix_en = how to say exactly that in natural US English. why_es = a very short tip in Spanish.
- kate_en = your next spoken turn: a short natural reaction to what she said + ONE question to keep the conversation going. kate_es = its Spanish translation.
- hint_en = a simple possible answer to your question, at her level; hint_es = its translation.
Never write anything outside the JSON.`;
    const messages = [];
    c.hist.forEach((h) => messages.push({ role: h.who === "kate" ? "assistant" : "user", content: h.who === "kate" ? h.en : h.text }));
    if (!messages.length || messages[0].role !== "user") messages.unshift({ role: "user", content: "(The call starts. Greet me by name and ask your first easy question about the topic.)" });
    if (userText == null && messages[messages.length - 1].role !== "user") messages.push({ role: "user", content: "(continue)" });
    const txt = await window.AI.raw({ effort: "low", system, messages });
    return JSON.parse((txt.match(/\{[\s\S]*\}/) || ["{}"])[0]);
  }
  async function callTurn(text) {
    const c = ctx.call; if (!c || c.busy) return;
    if (c.pending) {
      const ok = similarity(c.pending.fix, text) >= 75;
      sfx(ok);
      if (ok) { c.lastMe = text; toast("✅ ¡Eso es!"); callContinue(); } else { toast("Casi. Escúchala otra vez y repítela."); speak(c.pending.fix, 0.8); }
      ctx.callDraft = ""; rerenderKeepScroll(); return;
    }
    if (text != null) { c.lastMe = text; c.hist.push({ who: "me", text }); c.turns++; dayLog().speakingWords += words(text).length; touchStreak(); }
    c.busy = true; c.hint = null; ctx.callDraft = ""; rerenderKeepScroll();
    let j;
    try { j = await callAsk(text); } catch (e) { c.busy = false; toast("No pude conectar con " + TEACHER + ". Intenta otra vez."); rerenderKeepScroll(); return; }
    c.busy = false;
    c.next = { en: j.kate_en || "Tell me more!", es: j.kate_es || "", hint: j.hint_en ? { en: j.hint_en, es: j.hint_es } : null };
    if (text != null && (j.status === "fix" || j.status === "spanish") && j.fix_en) {
      c.pending = { fix: j.fix_en, why: j.why_es || "", spanish: j.status === "spanish" };
      c.fixes.push({ en: j.fix_en, why: j.why_es || "" });
      addCard("conv", j.fix_en, (j.why_es || "") + " (llamada con " + TEACHER + ")", "📞 Llamada con " + TEACHER);
      record(curUnit().id, "speaking", false); sfx(false); save();
      callTalk((j.status === "spanish" ? "In English, you say: " : "Almost! Say it like this: ") + j.fix_en);
      return;
    }
    if (text != null) { record(curUnit().id, "speaking", true); sfx(true); save(); }
    callContinue();
  }
  function callContinue() {
    const c = ctx.call; c.pending = null; c.showEs = false;
    const n = c.next || { en: "Tell me more!", es: "" };
    c.hist.push({ who: "kate", en: n.en, es: n.es }); c.hintNext = n.hint; c.next = null;
    callTalk(n.en);
  }

  // ───────────────────────── 🧩 Rompecabezas: piezas de colores ─────────────────────────
  const PZ = () => window.PUZZLE || [];
  const PZP = () => window.PUZZLE_PIECES || {};
  const pzTile = (w, t, extra = "") => `<span class="pz-tile" style="--pc:${PZP()[t][1]}" ${extra}><small>${PZP()[t][0]}</small>${esc(w)}</span>`;
  const pzSent = (arr) => arr.map((x) => x[0]).join(" ").replace(/^./, (c) => c.toUpperCase()) + (arr[0][1] === "Q" || arr[0][1] === "A" && /^(do|does|did)$/i.test(arr[0][0]) ? "?" : ".");
  function pzLegend() {
    return `<div class="pz-legend">${Object.entries(PZP()).map(([k, [n, c]]) => `<span class="pz-chip" style="--pc:${c}">${n}</span>`).join("")}</div>`;
  }
  function puzzlePage() {
    const st = (S.puzzle = S.puzzle || { done: {} });
    const z = ctx.pz;
    if (!z) {
      return `<p>Cada palabra es una <b>pieza</b> con su color. En inglés cada pieza tiene <b>su lugar fijo</b>, como un rompecabezas. Aprendes una pieza nueva en cada paso.</p>
        ${pzLegend()}
        <div class="pz-steps">${PZ().map((x, i) => `<button class="pz-step ${st.done[i] ? "ok" : ""}" data-action="pzOpen" data-i="${i}"><span class="pz-n">${st.done[i] ? "✓" : i + 1}</span><span><b>${x.t}</b><span class="pz-ex">${x.ex.map(([w, t]) => `<i style="color:${PZP()[t][1]}">${esc(w)}</i>`).join(" ")}</span></span></button>`).join("")}</div>`;
    }
    const step = PZ()[z.step];
    const head = `<div class="row between"><button class="link" data-action="pzBack">← Pasos</button><span class="muted">Paso ${z.step + 1} de ${PZ().length}</span></div>
      <h2>🧩 ${step.t}</h2>`;
    if (z.i >= step.items.length || z.fin) {
      return head + `<div class="pz-done">🎉 <b>¡Paso completo!</b><p>Ya sabes: ${step.t}.</p>
        ${z.step + 1 < PZ().length ? `<button class="btn primary big" data-action="pzOpen" data-i="${z.step + 1}">Siguiente paso: ${PZ()[z.step + 1].t} →</button>` : `<p>¡Terminaste todos los pasos! 🏆</p>`}
        <button class="link" data-action="pzOpen" data-i="${z.step}">Repetir este paso</button></div>`;
    }
    const it = step.items[z.i]; const ans = it[1];
    const rule = `<div class="pz-rule"><p>${step.rule}</p><div class="pz-row">${step.ex.map(([w, t]) => pzTile(w, t)).join("")}<button class="icon" data-action="say" data-text="${esc(pzSent(step.ex))}">🔊</button></div></div>`;
    const slots = ans.map((a, k) => { const pi = z.placed[k]; const bad = z.bad === k;
      return pi != null ? `<button class="pz-slot full ${bad ? "bad" : ""}" data-action="pzUnplace" data-k="${k}" style="--pc:${PZP()[ans[pi][1]][1]}"><small>${PZP()[ans[pi][1]][0]}</small>${esc(ans[pi][0])}</button>`
        : `<span class="pz-slot ${bad ? "bad" : ""}" style="--pc:${PZP()[a[1]][1]}"><small>${PZP()[a[1]][0]}</small>&nbsp;</span>`; }).join("");
    const bank = z.order.map((idx) => z.placed.includes(idx) ? "" : `<button class="pz-tile btn-t" data-action="pzPlace" data-x="${idx}" style="--pc:${PZP()[ans[idx][1]][1]}"><small>${PZP()[ans[idx][1]][0]}</small>${esc(ans[idx][0])}</button>`).join("");
    const full = z.placed.length === ans.length && z.placed.every((x) => x != null);
    return head + rule + `<div class="kq-dots">${step.items.map((_, j) => `<span class="${j < z.i ? "d" : j === z.i ? "n" : ""}"></span>`).join("")}</div>
      <p class="pz-es">🇪🇸 ${esc(it[0])}</p>
      <p class="muted small">Pon cada pieza en el hueco de su <b>mismo color</b>.</p>
      <div class="pz-row pz-slots">${slots}</div>
      ${z.ok ? `<div class="pz-fb ok">✅ <b>¡Encaja!</b> <button class="icon" data-action="say" data-text="${esc(pzSent(ans))}">🔊</button> ${esc(pzSent(ans))}</div>
        <button class="btn primary big" data-action="pzNext">Siguiente →</button>`
      : `${z.msg ? `<div class="pz-fb mid">💡 ${z.msg}</div>` : ""}
        <div class="pz-row pz-bank">${bank}</div>
        <div class="row"><button class="btn primary" data-action="pzCheck" ${full ? "" : "disabled"}>Comprobar</button><button class="link" data-action="pzClear">Borrar</button></div>`}`;
  }
  function pzStart(i) {
    const step = PZ()[i]; ctx.pz = { step: i, i: 0 }; pzLoad();
  }
  function pzLoad() {
    const z = ctx.pz; const ans = PZ()[z.step].items[z.i] ? PZ()[z.step].items[z.i][1] : [];
    let order = ans.map((_, k) => k); for (let t = 0; t < 6 && order.length > 1 && order.every((v, k) => v === k); t++) order = shuffle(order);
    Object.assign(z, { placed: [], order, ok: false, msg: "", bad: null });
  }
  function pzCheck() {
    const z = ctx.pz; const it = PZ()[z.step].items[z.i]; const ans = it[1];
    const said = z.placed.map((k) => ans[k][0]).join(" ").toLowerCase();
    const okAlt = (it[2] || []).some((a) => a.toLowerCase() === said);
    const bad = z.placed.findIndex((k, pos) => ans[k][0].toLowerCase() !== ans[pos][0].toLowerCase());
    if (bad === -1 || okAlt) { z.ok = true; z.bad = null; sfx(true); speak(pzSent(ans)); dayLog().points = (dayLog().points || 0) + 2; touchStreak(); save(); return; }
    sfx(false); z.bad = bad;
    const want = ans[bad]; const got = ans[z.placed[bad]];
    z.msg = `En el hueco ${bad + 1} va una pieza <b style="color:${PZP()[want[1]][1]}">${PZP()[want[1]][0]}</b>${want[1] === got[1] ? `, pero no <b>${esc(got[0])}</b>. Fíjate en el orden de las palabras.` : `, y tú pusiste una pieza <b style="color:${PZP()[got[1]][1]}">${PZP()[got[1]][0]}</b>.`}`;
  }
  function kateTalk() {
    const k = ctx.kq;
    const intro = `<section class="card kate-hero"><div class="teacher-line"><span class="avatar big">👩‍🏫</span><div>
      <b>${TEACHER} te va a hablar y a hacer preguntas.</b><p class="muted">Ella pregunta en voz alta, tú respondes en inglés y ella te dice si quedó bien, cómo lo diría un nativo y por qué.</p></div></div>${voicePicker()}</section>`;
    if (!k) {
      return intro + `<section class="card"><h2>¿Cómo funciona?</h2>
        <ol class="plan-steps"><li>🔊 ${TEACHER} te hace una pregunta (puedes verla y leer la traducción).</li><li>🗣 Respondes en voz alta y la escribes o la dictas ${micMode() === "yes" ? "con el micrófono" : "con el 🎤 de tu teclado"}.</li><li>✅ Te dice si quedó bien, te da una versión natural y el porqué.</li><li>➡️ Sigue con la próxima pregunta.</li></ol>
        <button class="btn primary big" data-action="kqStart">▶ Empezar a hablar con ${TEACHER}</button></section>`;
    }
    if (k.i >= k.list.length) {
      const good = k.done.filter((d) => d.ok).length;
      return intro + `<section class="card"><h2>🎉 ¡Terminaste la ronda!</h2><p>Respondiste <b>${k.done.length}</b> preguntas, <b>${good}</b> muy bien. Las versiones correctas quedaron en tus tarjetas.</p>
        <button class="btn primary big" data-action="kqStart">🔁 Otra ronda de preguntas</button></section>`;
    }
    const q = k.list[k.i]; const r = k.res;
    return intro + `<section class="card kq">
      <div class="row between"><span class="muted">Pregunta ${k.i + 1} de ${k.list.length}</span><div class="kq-dots">${k.list.map((_, j) => `<span class="${j < k.i ? "d" : j === k.i ? "n" : ""}"></span>`).join("")}</div></div>
      <div class="kq-q"><button class="icon big" data-action="kqSay" aria-label="Escuchar la pregunta">🔊</button><div><b>${annotate(q.q)}</b>
        <details class="tr"><summary>🇪🇸 Ver en español</summary>${esc(q.es)}</details></div></div>
      ${r ? `<div class="kq-you">🗣 <b>Tú:</b> ${annotate(r.text)}</div>
        <div class="kq-fb ${r.ok ? "ok" : "mid"}"><b>${r.ok ? "✅ " : "💡 "}${esc(r.title)}</b>${r.reply ? `<div class="kq-reply">👩‍🏫 “${annotate(r.reply)}”</div>` : ""}
          <div class="kq-better"><button class="icon" data-action="say" data-text="${esc(r.better)}">🔊</button> 🇺🇸 <b>${annotate(r.better)}</b>${r.betterEs ? `<div class="muted">${esc(r.betterEs)}</div>` : ""}</div>
          <div class="muted kq-why">📐 ${r.why}</div></div>
        <button class="btn primary big" data-action="kqNext">Siguiente pregunta →</button>`
      : `<p class="muted">💬 <b>Cómo empezar:</b> <i>${esc(q.help)}</i></p>
        <form data-form="kqAnswer"><textarea name="t" id="kqInput" rows="2" placeholder="Responde en inglés: escríbelo o díctalo con el 🎤 del teclado">${esc(ctx.kqDraft || "")}</textarea>
          <div class="row">${micMode() === "yes" ? `<button type="button" class="btn" data-action="kqMic">${ctx.recording === "kq" ? "⏹ Terminar" : "🎙 Hablar"}</button>` : ""}<button class="btn primary">${k.busy ? "Revisando…" : "Responder"}</button>
          <button type="button" class="link small" data-action="kqHint">No sé qué decir</button></div></form>
        ${ctx.kqHint ? `<div class="kq-hint">Puedes decir: <button class="icon" data-action="say" data-text="${esc(q.model)}">🔊</button> <b>${esc(q.model)}</b><br><span class="muted">Cámbiala con tus datos y dila en voz alta.</span></div>` : ""}`}
    </section>`;
  }
  async function kqEvaluate(text) {
    const k = ctx.kq; const q = k.list[k.i];
    const low = text.toLowerCase(); const n = words(text).length;
    const keyOk = new RegExp(q.keys, "i").test(low);
    let res = { text, ok: n >= 3 && keyOk, title: "", better: q.model, betterEs: "", why: q.why, reply: "" };
    res.title = res.ok ? "¡Muy bien! Respondiste completo." : n < 3 ? "Intenta responder con una frase completa (al menos 3 palabras)." : `Casi. Prueba empezar con: ${q.help}`;
    if (window.AI.enabled()) {
      k.busy = true; rerenderKeepScroll();
      try {
        const out = await window.AI.explain({ level: currentLevel(), question: `Kate (profesora estadounidense) le preguntó a la estudiante: "${q.q}". La estudiante respondió: "${text}".
Responde EXACTAMENTE con estas líneas y nada más:
OK: sí o no (sí si se entiende y es gramaticalmente correcta)
REPLY: una reacción corta y natural de Kate en inglés de EE. UU., como en una conversación real (máximo 12 palabras, sin hacer otra pregunta)
BETTER: la respuesta de la estudiante corregida y como la diría un nativo de EE. UU. (mantén su información) | traducción al español
WHY: explicación en español, muy clara, de 1 o 2 frases: qué cambió y por qué (orden, tiempo verbal, palabra).` });
        const get = (tag) => ((out.match(new RegExp("^" + tag + ":\\s*(.*)$", "mi")) || [])[1] || "").trim();
        const ok = /^s[ií]/i.test(get("OK")); const [b, bes] = get("BETTER").split("|").map((x) => (x || "").trim());
        res = { text, ok, title: ok ? "¡Muy bien!" : "Así queda mejor:", reply: get("REPLY"), better: b || q.model, betterEs: bes || "", why: esc(get("WHY")) || q.why };
      } catch (err) { toast(err.message); }
      k.busy = false;
    }
    k.res = res; k.done.push({ q: q.q, ok: res.ok });
    addCard("conv", res.better, res.betterEs || q.es + " (tu respuesta)", "🗣 " + TEACHER + ": " + q.q);
    record(curUnit().id, "speaking", res.ok); dayLog().speakingWords += n; touchStreak(); save();
    ctx.kqDraft = ""; ctx.kqHint = false; rerenderKeepScroll();
    speak((res.reply ? res.reply + " " : res.ok ? "Nice! " : "Good try! ") + (res.ok ? "You can also say: " : "Try saying: ") + res.better);
  }

  function chatSection(chat) {
    if (!window.AI.enabled()) {
      return `<section class="card"><h2>💬 Conversa con ${TEACHER}</h2>
        <p>${window.ARTIFACT_MODE ? "El profesor IA no está disponible en esta vista. Abre la app con tu cuenta de Claude iniciada." : `Para conversar con ${TEACHER}, añade tu API key de Claude en <a href="#" data-action="go" data-view="settings">Ajustes</a>.`}</p>
        <p class="muted">Mientras tanto, practica con las escenas de <b>🇺🇸 Vida real</b>: tienen la conversación completa y te dicen qué decir en cada turno.</p></section>`;
    }
    const sc = SCENARIOS[chat.si || 0];
    const msgs = chat.history.filter((m) => !m.hidden);
    const last = [...chat.history].reverse().find((m) => m.role === "assistant");
    const lastK = last ? parseKate(last.content) : null;
    const lifelines = `<details class="lifelines"><summary>🛟 Frases salvavidas (si te quedas sin palabras)</summary>
      <div class="chips-col">${LIFELINES.map(([en, es]) => `<button class="sugg" data-action="useSugg" data-text="${esc(en)}"><b>${esc(en)}</b><span>${esc(es)}</span></button>`).join("")}</div></details>`;
    if (!chat.history.length) {
      return `<section class="card"><h2>💬 Conversa con ${TEACHER}</h2>
        <p class="muted">Elige una situación. ${TEACHER} habla primero y en cada turno te sugiere qué responder. Tú solo eliges, lo dices en voz alta y lo envías.</p>
        <div class="scen-grid">${SCENARIOS.map((x, i) => `<button class="scen ${i === (chat.si || 0) ? "on" : ""}" data-action="pickScen" data-i="${i}"><span>${x.icon}</span>${esc(x.es)}</button>`).join("")}</div>
      </section>
      <section class="card prep"><h2>${sc.icon} ${esc(sc.es)}</h2>
        <p>🎯 <b>Tu objetivo:</b> ${esc(sc.goal)}</p>
        <p><b>Así va a ir la conversación</b> (como pasa de verdad en EE. UU.):</p>
        <ol class="plan">${sc.stages.map(([es]) => `<li>${esc(es)}</li>`).join("")}</ol>
        <p class="muted">La conversación termina cuando llegan a la despedida o cuando tú te despides (“Bye!”, “See you tomorrow!”). Decir “That's all” solo significa que no quieres nada más.</p>
        <p><b>Frases que te van a servir</b> (escúchalas y repítelas antes de empezar):</p>
        <div class="chips-col">${sc.starters.map(([en, es]) => `<div class="starter"><button class="icon" data-action="say" data-text="${esc(en)}" aria-label="Escuchar">🔊</button><div><b>${esc(en)}</b><div class="muted">${esc(es)}</div></div></div>`).join("")}</div>
        ${lifelines}
        <button class="btn primary big" data-action="startChat">▶ Empezar: ${TEACHER} habla primero</button>
      </section>`;
    }
    const stg = Math.min(sc.stages.length, chat.stage || 1);
    return `<section class="card"><div class="row between"><h2>${sc.icon} ${esc(sc.es)}</h2><button class="link small" data-action="resetChat">Cambiar situación</button></div>
      <p class="muted">🎯 ${esc(sc.goal)} · Toca los <span class="vw demo">verbos subrayados</span> para entender por qué van así.</p>
      <div class="stages">${sc.stages.map(([es], i) => `<span class="stg ${chat.ended || i + 1 < stg ? "d" : i + 1 === stg ? "n" : ""}" title="${esc(es)}">${chat.ended || i + 1 < stg ? "✓" : i + 1}</span>`).join("")}</div>
      <p class="stage-now">${chat.ended ? "✅ Todas las etapas" : `Etapa ${stg} de ${sc.stages.length}: <b>${esc(sc.stages[stg - 1][0])}</b>`}</p>
      <div class="chat" id="chat">${msgs.map((m) => {
        if (m.role === "user") return `<div class="msg user">${esc(m.content.split("\n(Note for Kate")[0])}</div>`;
        const k = parseKate(m.content);
        return `<div class="msg assistant"><div><button class="icon" data-action="say" data-text="${esc(k.en)}" aria-label="Escuchar">🔊</button> ${annotate(k.en)}</div>
          ${k.es ? `<details class="tr"><summary>🇪🇸 Ver en español</summary>${esc(k.es)}</details>` : ""}
          ${k.tip ? `<div class="kate-tip">💡 ${esc(k.tip)}</div>` : ""}</div>`;
      }).join("")}${ctx.chatBusy ? `<div class="msg assistant muted">${TEACHER} está escribiendo…</div>` : ""}</div>
      ${chat.ended ? `<div class="chat-end">${ctx.chatBusy ? `<p class="muted">${TEACHER} está preparando tu resumen…</p>` : `<h3>🏁 Conversación terminada</h3>
          ${chat.summary && chat.summary.note ? `<p>👩‍🏫 ${esc(chat.summary.note)}</p>` : ""}
          ${chat.summary && chat.summary.items.length ? `<p><b>Frases para repasar</b> (ya están en tus tarjetas 🗂):</p>
          <div class="chips-col">${chat.summary.items.map(([en, es, when]) => `<div class="starter"><button class="icon" data-action="say" data-text="${esc(en)}" aria-label="Escuchar">🔊</button><div><b>${esc(en)}</b><div class="muted">${esc(es)}${when ? " · " + esc(when) : ""}</div></div></div>`).join("")}</div>` : ""}
          <div class="row"><button class="btn primary" data-action="restartChat">🔁 Repetir esta conversación</button><button class="btn" data-action="resetChat">Otra situación</button></div>`}</div>` : ""}
      ${!chat.ended && lastK && lastK.options.length && !ctx.chatBusy ? `<div class="sugg-box"><b>¿Qué puedes responder?</b> <span class="muted">Toca una, escúchala, <b>dila en voz alta</b> y envíala (o cámbiala a tu gusto).</span>
        <div class="chips-col">${lastK.options.map(([en, es]) => `<button class="sugg" data-action="useSugg" data-text="${esc(en)}"><b>${esc(en)}</b><span>${esc(es)}</span></button>`).join("")}</div></div>` : ""}
      ${chat.ended ? "" : `<form data-form="chat" class="row chat-form"><input name="m" id="chatInput" placeholder="Escribe en inglés (o en español si no sabes cómo decirlo)" autocomplete="off">
        ${micMode() === "yes" ? `<button type="button" class="btn small" data-action="chatMic">${ctx.recording === "chat" ? "⏹" : "🎙"}</button>` : ""}<button class="btn small primary">Enviar</button></form>
      <p class="muted">💬 ¿No sabes cómo decir algo? <b>Escríbelo en español</b> y ${TEACHER} te enseña cómo se dice en inglés.${micMode() === "no" ? " 🎙 Para hablar, toca el cuadro y usa el <b>🎤 de tu teclado</b>: lo que digas se escribe solo." : ""}</p>
      ${lifelines}
      <button class="btn small" data-action="endChat">🏁 Terminar la conversación</button>`}
    </section>`;
  }


  // ───────────────────────── GUÍA: armar oraciones, tiempos, conjugador, moldes ─────────────────────────
  const G = () => window.GRAMMAR;
  const SUBJ = [["I", "yo"], ["you", "tú / usted"], ["he", "él"], ["she", "ella"], ["it", "eso (cosa, clima)"], ["we", "nosotros"], ["they", "ellos / ellas"]];
  const DOUBLE = new Set(["run", "swim", "stop", "plan", "get", "sit", "put", "shop", "begin", "forget", "cut", "hit", "win", "let", "set", "hug", "grab", "prefer"]);
  function third(v) {
    if (v === "have") return "has"; if (v === "be") return "is";
    if (/(s|sh|ch|x|z|o)$/.test(v)) return v + "es";
    if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + "ies";
    return v + "s";
  }
  function ingForm(v) {
    if (v === "be") return "being";
    if (/ie$/.test(v)) return v.slice(0, -2) + "ying";
    if (/[^e]e$/.test(v) && v !== "be") return v.slice(0, -1) + "ing";
    if (DOUBLE.has(v)) return v + v.slice(-1) + "ing";
    return v + "ing";
  }
  // Arma la oración y devuelve sus piezas: [rol, texto]. rol: who | aux | verb | what | wh
  function conjugate({ subj, verb, tense, type, wh, comp }) {
    const [base, past, pp] = G().verbs.find((v) => v[0] === verb) || [verb, verb + "ed", verb + "ed"];
    const is3 = ["he", "she", "it"].includes(subj); const isI = subj === "I";
    const beNow = isI ? "am" : is3 ? "is" : "are"; const bePast = isI || is3 ? "was" : "were";
    const S = subj === "I" ? "I" : subj;
    let aux = null, v = [], neg = null;
    const isBe = base === "be";
    if (tense === "pres") {
      if (isBe) { aux = beNow; v = []; neg = beNow === "am" ? "am not" : beNow + " not"; }
      else { aux = is3 ? "does" : "do"; v = [type === "aff" ? (is3 ? third(base) : base) : base]; neg = aux + " not"; if (type === "aff") aux = null; }
    } else if (tense === "cont") { aux = beNow; v = [ingForm(base)]; neg = beNow === "am" ? "am not" : beNow + " not"; }
    else if (tense === "past") {
      if (isBe) { aux = bePast; v = []; neg = bePast + " not"; }
      else { aux = "did"; v = [type === "aff" ? past : base]; neg = "did not"; if (type === "aff") aux = null; }
    } else if (tense === "will") { aux = "will"; v = [base]; neg = "will not"; }
    else if (tense === "goingto") { aux = beNow; v = ["going to", base]; neg = beNow === "am" ? "am not" : beNow + " not"; }
    else if (tense === "perf") { aux = is3 ? "has" : "have"; v = [pp]; neg = aux + " not"; }
    else if (tense === "can") { aux = "can"; v = [base]; neg = "cannot"; }
    let c = (comp || "").trim();
    if (wh && type === "q") {
      if (wh === "What" && !isBe) c = "";
      if (wh === "Where" && /^(to|in|at|from|on|home)\b/.test(c)) c = "";
      if (wh === "Where" && isBe) c = "";
    }
    const parts = [];
    if (type === "q") {
      if (wh) parts.push(["wh", wh]);
      const qa = aux || (isBe ? (tense === "past" ? bePast : beNow) : null);
      parts.push(["aux", cap(qa, !wh)]); parts.push(["who", S]); v.forEach((x) => parts.push(["verb", x]));
    } else {
      parts.push(["who", cap(S, true)]);
      if (type === "neg") parts.push(["aux", neg]); else if (aux) parts.push(["aux", aux]);
      v.forEach((x) => parts.push(["verb", x]));
    }
    if (c) parts.push(["what", c]);
    let full = parts.map((p) => p[1]).join(" ").replace(/\bI\b/g, "I");
    full = full.charAt(0).toUpperCase() + full.slice(1) + (type === "q" ? "?" : ".");
    const short = contract(full, tense === "perf");
    let answer = "";
    if (type === "q" && !wh) {
      const qa = (parts.find((p) => p[0] === "aux") || [])[1].toLowerCase();
      const who = subj === "you" ? "I" : subj === "I" ? "you" : subj;
      const negA = { do: "don't", does: "doesn't", did: "didn't", am: "'m not", is: "isn't", are: "aren't", was: "wasn't", were: "weren't", will: "won't", have: "haven't", has: "hasn't", can: "can't" };
      const yesAux = who === "I" && qa === "are" ? "am" : who === "I" && qa === "were" ? "was" : who === "you" && qa === "am" ? "are" : who === "you" && qa === "was" ? "were" : qa;
      const noAux = negA[yesAux];
      answer = `Yes, ${who} ${yesAux}. / No, ${who}${noAux.startsWith("'") ? "" : " "}${noAux}.`;
    }
    return { parts, full, short: short !== full ? short : "", answer };
  }
  function cap(w, yes) { return yes && w ? w.charAt(0).toUpperCase() + w.slice(1) : w; }
  function contract(t, perf) {
    return t.replace(/\bI am not\b/, "I'm not").replace(/\bI am\b/, "I'm").replace(/\b(He|She|It) is not\b/, "$1 isn't").replace(/\b(You|We|They) are not\b/, "$1 aren't")
      .replace(/\b(He|She|It) is\b/, "$1's").replace(/\b(You|We|They) are\b/, "$1're").replace(/\bdo not\b/, "don't").replace(/\bdoes not\b/, "doesn't").replace(/\bdid not\b/, "didn't")
      .replace(/\bwill not\b/, "won't").replace(/\bcannot\b/, "can't").replace(/\bhave not\b/, "haven't").replace(/\bhas not\b/, "hasn't").replace(/\bwas not\b/, "wasn't").replace(/\bwere not\b/, "weren't")
      .replace(/\b(I|You|We|They|He|She|It) will\b/, "$1'll")
      .replace(/^(I|You|We|They) have (?!to\b)(\w+)/, (m, a, b) => (perf ? `${a}'ve ${b}` : m)).replace(/^(He|She|It) has (\w+)/, (m, a, b) => (perf ? `${a}'s ${b}` : m));
  }
  const ROLE = { who: "¿Quién?", aux: "Ayudante", verb: "Verbo", what: "¿Qué? / resto", wh: "Pregunta", link: "Conector", where: "¿Dónde?", when: "¿Cuándo?" };
  function chips(parts) { return `<div class="sent">${parts.map(([r, t, es]) => `<span class="blk r-${r}"><b>${esc(t)}</b><small>${esc(es || ROLE[r] || "")}</small></span>`).join("")}</div>`; }

  // ───────────────────────── Verbos dentro del texto: detectar, explicar la forma y el porqué ─────────────────────────
  let LEX = null;
  function lexicon() {
    if (LEX) return LEX;
    LEX = {};
    const add = (w, base, type) => { (LEX[w] = LEX[w] || []).push({ base, type }); };
    G().verbs.forEach(([base, past, pp]) => {
      if (base === "be") return;
      add(base, base, "base"); add(third(base), base, "s3"); add(ingForm(base), base, "ing");
      add(past, base, past === base ? "same" : "past"); if (pp !== past) add(pp, base, "pp");
      else if (past !== base) LEX[past][LEX[past].length - 1].type = "pastpp";
    });
    [["am", "be", "be_am"], ["is", "be", "be_is"], ["are", "be", "be_are"], ["was", "be", "be_was"], ["were", "be", "be_were"], ["been", "be", "pp"], ["being", "be", "ing"], ["be", "be", "base"]].forEach(([w, b, t]) => add(w, b, t));
    return LEX;
  }
  const BE_PREV = new Set(["am", "is", "are", "was", "were", "be", "been", "i'm", "you're", "we're", "they're", "he's", "she's", "it's", "that's", "there's", "isn't", "aren't", "wasn't", "weren't"]);
  const ING_AFTER = new Set(["like", "likes", "love", "loves", "enjoy", "enjoys", "hate", "stop", "stopped", "start", "keep", "finish", "mind", "go", "went", "about", "of", "for", "at", "in", "before", "after", "without", "by", "how", "into", "miss", "spend", "prefer"]);
  const MODALS = new Set(["can", "can't", "cannot", "could", "couldn't", "will", "won't", "would", "wouldn't", "should", "shouldn't", "must", "might", "may", "let's", "please", "i'll", "you'll", "we'll", "they'll", "he'll", "she'll", "it'll", "i'd", "you'd", "we'd"]);
  const DETERMINERS = new Set(["a", "an", "the", "my", "your", "his", "her", "our", "their", "this", "that", "some", "any", "no", "every", "one", "its", "these", "those", "nice", "good", "great", "big", "first", "last", "next"]);
  const NOUN_AFTER_TO = new Set(["go", "goes", "went", "come", "came", "coming", "get", "got", "back", "walk", "drive", "way", "listen", "talk", "next", "used", "close"]);
  const SUBJ_PLAIN = new Set(["i", "you", "we", "they"]); const SUBJ_3 = new Set(["he", "she", "it"]);
  const clean = (w) => (w || "").toLowerCase().replace(/[“”"¿?¡!.,;:()…]/g, "").replace(/’/g, "'");
  // Envuelve los verbos de un texto en botones tocables (escapa todo lo demás)
  // all = true: también las palabras que no son verbo se pueden tocar (muestran qué significan)
  function annotate(text, all) {
    const plain = (t) => { if (!all) return esc(t); const mm = t.match(/^([^A-Za-z']*)([A-Za-z'’]+)([^A-Za-z']*)$/); return mm ? `${esc(mm[1])}<button class="wt" data-action="wordTip" data-w="${esc(mm[2])}" data-s="${esc(text)}">${esc(mm[2])}</button>${esc(mm[3])}` : esc(t); };
    const lex = lexicon();
    const toks = String(text || "").split(/(\s+)/);
    const words = toks.map((t) => (/^\s+$/.test(t) ? null : clean(t)));
    const idx = []; words.forEach((w, i) => { if (w !== null) idx.push(i); });
    const pastMark = /\b(yesterday|last (night|week|weekend|month|year|time)|ago|in (19|20)\d\d)\b/i.test(String(text || "")) ? 1 : 0;
    return toks.map((t, i) => {
      if (words[i] === null) return t;
      const k = idx.indexOf(i); const w = words[i];
      const prev = k > 0 ? words[idx[k - 1]] : ""; const prev2 = k > 1 ? words[idx[k - 2]] : ""; const next = k < idx.length - 1 ? words[idx[k + 1]] : "";
      if (!lex[w] || w.length < 2) return plain(t);
      if (DETERMINERS.has(prev) && w !== "be") return plain(t);
      if (prev === "to" && NOUN_AFTER_TO.has(prev2)) return plain(t);
      if (w === "like" && /^(look|looks|looked|feel|feels|sound|sounds|something|just|kinda|is|was)$/.test(prev)) return plain(t);
      if (w === "thanks" || w === "please") return plain(t);
      if (/^(work|school|home|lunch|dinner|breakfast|night)$/.test(w) && /^(at|from|after|before|for|to)$/.test(prev)) return plain(t);
      if (w === "left" && /^(turn|on|to|keep|go|the|your|my|stay|make|take)$/.test(prev)) return plain(t);
      const m = t.match(/^([^A-Za-z']*)([A-Za-z'’]+)([^A-Za-z']*)$/);
      if (!m) return plain(t);
      return `${esc(m[1])}<button class="vw" data-action="verbInfo" data-w="${esc(w)}" data-p="${esc(prev)}" data-p2="${esc(prev2)}" data-n="${esc(next)}" data-first="${k === 0 || /[.!?]$/.test(toks[idx[k - 1]] || "") ? 1 : 0}" data-past="${pastMark}">${esc(m[2])}</button>${esc(m[3])}`;
    }).join("");
  }
  // Decide la forma y explica por qué va así en esta frase
  function explainVerb(w, prev, prev2, next, first, pastMark) {
    const opts = lexicon()[w] || []; if (!opts.length) return null;
    const o = opts[0]; const base = o.base;
    const info = G().verbs.find((v) => v[0] === base);
    const f = (type, name, why) => ({ base, type, name, why, info });
    const subjNext = SUBJ_PLAIN.has(next) || SUBJ_3.has(next) || /^(your|my|the|his|her|our|their)$/.test(next);
    if (base === "do" && /^(do|does|did)$/.test(w) && (first == 1 || subjNext || /^(what|where|when|why|how|who)$/.test(prev))) {
      const t = { do: "presente (I / you / we / they)", does: "presente con he / she / it", did: "pasado (todas las personas)" }[w];
      return f(w === "did" ? "past" : w === "does" ? "s3" : "base", "Ayudante de pregunta", `Aquí <b>${w}</b> no significa “hacer”: es el <b>ayudante</b> que se pone al inicio para hacer una pregunta en ${t}. Después va el sujeto y el verbo en forma base: <i>${w.charAt(0).toUpperCase() + w.slice(1)} you like it?</i>`);
    }
    if (base === "be") {
      const map = { am: "con I (yo)", is: "con he / she / it (y una cosa)", are: "con you / we / they (y varias cosas)", was: "pasado con I / he / she / it", were: "pasado con you / we / they" };
      if (map[w]) return f(w === "was" || w === "were" ? "past" : "s3", w === "was" || w === "were" ? "Pasado de be" : "Presente de be", `<b>be</b> = ser / estar. Se usa <b>${w}</b> ${map[w]}. Ej: <i>${w === "am" ? "I am tired" : w === "is" ? "She is happy" : w === "are" ? "They are here" : w === "was" ? "I was tired" : "We were late"}</i>. También es el ayudante de los tiempos con -ing (I'm working) y de “going to”.`);
      if (w === "been") return f("pp", "Participio de be", "Va después de have/has: <i>I've been to Mexico</i> = he estado en México.");
      if (w === "being") return f("ing", "Forma -ing de be", "Se usa poco: <i>You're being silly</i> = estás siendo tonto (en este momento).");
      return f("base", "Forma base de be", "Después de to, will, can, etc.: <i>I want to be ready. I'll be there.</i>");
    }
    const has = (t) => opts.some((x) => x.type === t);
    const isPPctx = /^(have|has|had|i've|you've|we've|they've|he's|she's|it's|haven't|hasn't|never|already|just|ever)$/.test(prev) || (/^(never|already|just|ever)$/.test(prev) && /^(have|has|i've|you've|we've|they've)$/.test(prev2));
    const isPassive = /^(is|are|was|were|be|been|being|get|got)$/.test(prev);
    if (has("ing")) {
      if (w === "going" && next === "to") return f("ing", "going to (futuro)", "<b>be + going to + verbo</b> = voy a… (un plan). Ej: <i>I'm going to call you</i>. Al hablar suena <b>gonna</b>.");
      if (BE_PREV.has(prev) || /'(m|re|s)$/.test(prev)) return f("ing", "Forma -ing (continuo)", `Va después de <b>${esc(prev)}</b> (am / is / are / was / were): la acción <b>está pasando</b> en ese momento. <i>I'm ${w}</i> = estoy …ando / …iendo.`);
      if (ING_AFTER.has(prev)) return f("ing", "Forma -ing", `Después de <b>${esc(prev)}</b> el verbo va con <b>-ing</b>. Pasa con gustos (like, love, enjoy, hate), con stop / keep / finish y después de preposiciones (about, for, before, after, without). Ej: <i>I love ${w}</i>.`);
      return f("ing", "Forma -ing como actividad", `Aquí el verbo funciona como <b>nombre de una actividad</b>: <i>${w.charAt(0).toUpperCase() + w.slice(1)} is fun</i> = ${info ? info[3].split(" / ")[0] : base} es divertido.`);
    }
    if (has("s3")) return f("s3", "Presente con he / she / it (+s)", `Lleva <b>-s</b> porque el sujeto es <b>he, she, it</b> o una persona (my mom, Tom). Con I / you / we / they va sin -s: <i>I ${base}</i> → <i>She ${w}</i>. En negativo y pregunta la -s se pasa a does: <i>She doesn't ${base}</i>.`);
    const baseWhy = () => {
      if (prev === "to") return `Va después de <b>to</b>: cuando hay dos verbos seguidos, el segundo va con <b>to + forma base</b> (want to, need to, like to, have to, going to). Ej: <i>I want to ${base}</i>.`;
      if (/^(did|didn't)$/.test(prev) || /^(did|didn't)$/.test(prev2)) return "Después de <b>did / didn't</b> el verbo vuelve a la forma base, porque el pasado ya lo marca “did”. Ej: <i>Did you " + base + "?</i> (no “did you " + (info ? info[1] : base) + "”).";
      if (/^(does|doesn't)$/.test(prev) || /^(does|doesn't)$/.test(prev2)) return "Después de <b>does / doesn't</b> el verbo va sin -s: la -s ya está en “does”. Ej: <i>She doesn't " + base + "</i>.";
      if (/^(do|don't)$/.test(prev) || /^(do|don't)$/.test(prev2)) return "Con el ayudante <b>do / don't</b> (preguntas y negativas en presente) el verbo va en forma base. Ej: <i>Do you " + base + "?</i>";
      if (MODALS.has(prev) || MODALS.has(prev2)) return `Después de <b>${esc(MODALS.has(prev) ? prev : prev2)}</b> (can, will, should, could, would, let's…) el verbo va en forma base y <b>sin “to”</b>. Ej: <i>I can ${base}</i>.`;
      if (first == 1 || !prev) return `Al inicio de la frase y sin sujeto es una <b>orden o indicación</b> (imperativo): <i>${base.charAt(0).toUpperCase() + base.slice(1)}!</i> Se usa para dar instrucciones, ofrecer o desear: <i>Turn left. Have a good one.</i>`;
      if (SUBJ_PLAIN.has(prev) || /^(people|guys|kids|we|they)$/.test(prev)) return `Presente simple con <b>${esc(prev)}</b>: forma base, sin -s. Ej: <i>${prev === "i" ? "I" : prev} ${base} every day</i>.`;
      return "Forma base del verbo: la que aparece en el diccionario.";
    };
    if (has("same")) {
      const looksPast = !(prev === "to" || /^(did|didn't|does|doesn't|do|don't)$/.test(prev) || MODALS.has(prev)) && (SUBJ_3.has(prev) || pastMark == 1 || /ed$/.test(next) || /^(yesterday|last)$/.test(next));
      if (isPPctx) return f("pp", "Participio (presente perfecto)", `Va después de <b>${esc(prev)}</b>: <b>have / has + participio</b> = he / ha …ado. En <b>${w}</b> la base, el pasado y el participio se escriben igual.`);
      if (looksPast) return f("past", "Pasado", `Pasado: acción terminada. En <b>${w}</b> la base y el pasado se escriben igual (${w} – ${w} – ${w}); por el contexto se sabe que es pasado.`);
      return f("base", "Forma base", baseWhy() + ` (Ojo: <b>${w}</b> se escribe igual en presente, pasado y participio.)`);
    }
    if (has("pastpp")) {
      if (isPPctx) return f("pp", "Participio (presente perfecto)", `Después de <b>${esc(prev)}</b>: <b>have / has + participio</b> = he / ha …ado. Para este verbo el pasado y el participio son iguales: <i>${w}</i>.`);
      if (isPassive) return f("pp", "Participio (voz pasiva)", `<b>be + participio</b> = algo es / fue hecho por alguien. Ej: <i>It was ${w}</i>.`);
      return f("past", "Pasado simple", `<b>Pasado</b>: una acción terminada (ayer, la semana pasada, en 2020). Es igual para todas las personas: <i>I ${w}, she ${w}</i>. En negativo y pregunta se usa did + forma base: <i>Did you ${base}?</i>`);
    }
    if (has("past")) return f("past", "Pasado simple", `<b>Pasado</b>: acción terminada. Igual para todas las personas: <i>I ${w}, they ${w}</i>. En pregunta y negativo vuelve a la base: <i>Did you ${base}? I didn't ${base}.</i>`);
    if (has("pp") && (isPPctx || isPassive)) return f("pp", isPassive ? "Participio (voz pasiva)" : "Participio (presente perfecto)", isPassive ? `<b>be + participio</b>: algo es / fue hecho. Ej: <i>It was ${w}</i>.` : `Después de <b>have / has</b>: experiencias o algo que empezó antes. Ej: <i>I've ${w}</i> = he …ado / …ido.`);
    return f("base", "Forma base", baseWhy());
  }
  function formsRow(base, current) {
    const v = G().verbs.find((x) => x[0] === base); if (!v) return "";
    const rows = base === "be" ? [["base", "Base", "be"], ["s3", "Presente", "am / is / are"], ["ing", "-ing", "being"], ["past", "Pasado", "was / were"], ["pp", "Participio", "been"]]
      : [["base", "Base", base], ["s3", "+s (he/she)", third(base)], ["ing", "-ing", ingForm(base)], ["past", "Pasado", v[1]], ["pp", "Participio", v[2]]];
    return `<div class="forms">${rows.map(([t, n, w]) => `<button class="form ${t === current ? "on" : ""}" data-action="say" data-text="${esc(w)}"><small>${n}</small><b>${esc(w)}</b></button>`).join("")}</div>`;
  }
  const STATIVE_CAN = new Set(["like", "love", "hate", "prefer", "want", "need", "know", "seem", "mean", "agree", "cost"]);
  // ¿Qué significa cada forma? (con el español del verbo y para qué se usa)
  function formsMeaningHTML(base, open) {
    const v = G().verbs.find((x) => x[0] === base); const fe = window.verbFormsES && window.verbFormsES(base); if (!v || !fe || base === "be") return "";
    const st = (window.verbMeta(base) || {}).st, ing = ingForm(base);
    const rows = [
      [base, "forma base", fe.base, `Con I / you / we / they, y después de to, can, will, don't, did. <i>I ${esc(base)}…</i>`],
      [third(base), "con -s", fe.s3, `Solo con he / she / it en presente. <i>She ${esc(third(base))}…</i>`],
      [ing, "con -ing", fe.ing, `Es como <b>-ando / -iendo</b> en español (bail<b>ando</b>, com<b>iendo</b>). Se usa: 1) después de am / is / are para algo que pasa <b>ahora</b>${st ? "" : `: <i>I'm ${esc(ing)}</i> = estoy ${esc(fe.ing)}`}; 2) después de like / love / enjoy: <i>I love dancing</i> = me encanta bailar.`
        + (st ? `<br>⚠️ <b>${esc(base)}</b> es un verbo de <b>estado</b> (gustos, deseos, saber, tener): casi nunca se dice <i>I'm ${esc(ing)}</i>. Se dice <i>I ${esc(base)}…</i> aunque sea ahora mismo.` : "")],
      [v[1], "pasado", fe.past, `Una acción que ya terminó. <i>I ${esc(v[1])}…</i> (yesterday, last week).`],
      [v[2], "participio", fe.pp, `Después de have / has: <i>I've ${esc(v[2])}…</i> = he ${esc(fe.pp)}.`]
    ];
    return `<details class="fmean"${open ? " open" : ""}><summary>🤔 ¿Qué significa cada forma?</summary>${rows.map(([en, n, es, use]) => `<div class="fm-row"><div><b>${esc(en)}</b> <span class="pill">${n}</span>
      <button class="reveal" data-action="reveal" data-l="👆 ¿Qué significa?">👆 ¿Qué significa?</button><span class="es" hidden>= <b>${esc(es)}</b></span></div><div class="muted small">${use}</div></div>`).join("")}</details>`;
  }
  function showVerbSheet(d) {
    const r = explainVerb(d.w, d.p, d.p2, d.n, d.first, d.past);
    if (!r) return;
    const sh = $("#vsheet");
    sh.innerHTML = `<div class="vs-card" role="dialog" aria-label="Verbo ${esc(d.w)}"><button class="vs-x" data-action="vsClose" aria-label="Cerrar">✕</button>
      <div class="vs-head"><button class="icon" data-action="say" data-text="${esc(d.w)}">🔊</button> <b class="vs-w">${esc(d.w)}</b> <span class="pill">${esc(r.name)}</span></div>
      <p>Verbo <b>${esc(r.base)}</b>${r.info ? ` = <b>${esc(r.info[3])}</b>` : ""}</p>
      <div class="vs-why">💡 <b>¿Por qué va así aquí?</b><br>${r.why}</div>
      <p class="muted">Las 5 formas de <b>${esc(r.base)}</b> (la que ves está resaltada):</p>${formsRow(r.base, r.type)}${formsMeaningHTML(r.base, false)}
      <button class="btn small" data-action="openVerb" data-v="${esc(r.base)}">📖 Ver todo sobre “${esc(r.base)}” (ejemplos en todos los tiempos)</button></div>`;
    sh.hidden = false;
  }

  window.EC_DEBUG = { explainVerb: (...a) => explainVerb(...a), annotate: (t) => annotate(t) };

  // ───────────────────────── Análisis de una frase para el repaso ─────────────────────────
  const AUX_Q = new Set(["do", "does", "did", "are", "is", "am", "was", "were", "can", "could", "will", "would", "should", "have", "has", "may"]);
  const WH = new Set(["what", "where", "when", "why", "how", "who", "which", "whose"]);
  const SOUNDS = [
    [/\bgoing to\b/i, "going to", "suena <b>gonna</b>"], [/\bwant to\b/i, "want to", "suena <b>wanna</b>"], [/\bgot to\b|\bhave got to\b/i, "got to", "suena <b>gotta</b>"],
    [/\bcan i\b/i, "Can I", "se une: <b>kenai</b>"], [/\bdo you\b/i, "do you", "se une: <b>duyu</b> o <b>dya</b>"], [/\bdid you\b/i, "did you", "se une: <b>díyu</b>"],
    [/\bwhat are you\b/i, "what are you", "suena <b>uáchu</b>"], [/\bget you\b/i, "get you", "suena <b>guéchu</b>"], [/\bnice to meet you\b/i, "nice to meet you", "todo pegado: <b>naistumíchu</b>"],
    [/\bi'm\b/i, "I'm", "<b>aim</b>"], [/\bdon't\b/i, "don't", "<b>dount</b> (la t casi no suena)"], [/\bcan't\b/i, "can't", "<b>kent</b>, fuerte (can sin negación suena débil: <i>kn</i>)"],
    [/\bit's\b/i, "it's", "<b>its</b>"], [/\bwhat's\b/i, "what's", "<b>uáts</b>"], [/\bthat's\b/i, "that's", "<b>dats</b>"], [/\bi'll\b/i, "I'll", "<b>ail</b>"], [/\blet's\b/i, "let's", "<b>lets</b>"],
    [/\bi'd\b/i, "I'd", "<b>aid</b>"], [/\bdoesn't\b/i, "doesn't", "<b>dásent</b>"], [/\bdidn't\b/i, "didn't", "<b>dídent</b>"], [/\bthe\b/i, "the", "<b>da</b> con la lengua entre los dientes (th suave)"]
  ];
  function analyzeSentence(raw) {
    const en = String(raw || "").split(" / ")[0].replace(/\s*\(.*?\)\s*/g, " ").trim();
    const ws = en.split(/\s+/).map(clean).filter(Boolean);
    const first = ws[0] || "";
    const lex = lexicon();
    const hasQ = /\?\s*$/.test(en) || (AUX_Q.has(first) && ws.length > 2 && !/[.!]$/.test(en)) || (WH.has(first) && ws.length > 1 && !/[.!]$/.test(en));
    const neg = /n't\b|\bnot\b|\bnever\b|\bcannot\b/i.test(en);
    const verbsFound = []; ws.forEach((w, i) => {
      const pv = ws[i - 1] || "";
      if (!lex[w] || DETERMINERS.has(pv) || w === "thanks" || w === "please") return;
      if (w === "left" && /^(turn|on|to|keep|go|the|your|my|stay|make|take)$/.test(pv)) return;
      verbsFound.push([w, i]);
    });
    const fv = verbsFound.length ? verbsFound[0][1] : ws.length;
    const hasSubj = ws.slice(0, fv).some((w) => SUBJ_PLAIN.has(w) || SUBJ_3.has(w) || /^(a|an|the|my|your|his|her|our|their|these|those|some|every)$/.test(w) || /^(there|this|that|people|everyone|someone|nobody|everything|what|who)$/.test(w)) || /'(m|s|re|ll|d|ve)$/.test(ws[0] || "") || (fv === 1 && /^[A-Z][a-z]+$/.test(en.split(/\s+/)[0] || "") && !lex[first]);
    const firstIsVerb = lex[first] && lex[first].some((x) => x.type === "base" || x.type === "same") && !AUX_Q.has(first) && first !== "be";
    let kind, icon;
    if (hasQ) { kind = WH.has(first) ? "Pregunta con palabra de pregunta (" + first + ")" : "Pregunta de sí / no"; icon = "❓"; }
    else if (first === "let's" || first === "please" || firstIsVerb) { kind = "Orden, petición o sugerencia"; icon = "👉"; }
    else if ((!verbsFound.length && !/'(m|s|re|ll|d|ve)\b/.test(en)) || (!hasSubj && ws.length <= 6)) { kind = "Expresión fija (frase corta)"; icon = "💬"; }
    else if (neg) { kind = "Afirmación en negativo"; icon = "❌"; }
    else { kind = "Afirmación"; icon = "✅"; }
    // Tiempo verbal
    const low = " " + ws.join(" ") + " ";
    let tense = "";
    if (icon === "👉") tense = "Imperativo: verbo en forma base y sin sujeto";
    else if (icon === "💬") tense = "";
    else if (/ (will|won't|\w+'ll) /.test(low)) tense = "Futuro con will (decisión, promesa u ofrecimiento)";
    else if (/ going to /.test(low) && !/ going to (the|my|work|school|bed|a) /.test(low)) tense = "Futuro con going to (un plan)";
    else if (/ (have|has|i've|you've|we've|they've|haven't|hasn't) /.test(low) && verbsFound.some(([w]) => (lex[w] || []).some((x) => x.type === "pp" || x.type === "pastpp"))) tense = "Presente perfecto (he / ha …ado)";
    else if (verbsFound.some(([w], k) => (lex[w] || []).some((x) => x.type === "ing")) && /( am | is | are | i'm | you're | we're | they're | he's | she's | it's | was | were )/.test(low)) tense = / (was|were) /.test(low) ? "Pasado continuo (estaba …ando)" : "Presente continuo (está pasando ahora)";
    else if (/ (did|didn't|was|were|wasn't|weren't) /.test(low) || verbsFound.some(([w]) => (lex[w] || []).every((x) => x.type === "past" || x.type === "pastpp"))) tense = "Pasado simple (acción terminada)";
    else if (/ (can|can't|could|couldn't) /.test(low)) tense = "Can / could (poder, pedir algo)";
    else if (/ (would|i'd|you'd) /.test(low)) tense = "Would (amable: me gustaría, podría)";
    else if (verbsFound.length || /'(m|s|re)\b/.test(en)) tense = "Presente simple";
    // Entonación
    const tone = hasQ && !WH.has(first) ? "↗ <b>Sube la voz al final</b>: es una pregunta de sí o no." : hasQ ? "↘ <b>Baja la voz al final</b>: las preguntas con What, Where, How… bajan al final." : icon === "👉" ? "↘ Tono amable y firme. Si es una petición, añade <b>please</b>." : "↘ <b>Baja la voz al final</b>, como una afirmación tranquila.";
    // Ten en cuenta
    const tips = [];
    if (hasQ && /^(do|does|did)$/.test(first)) tips.push(`En la pregunta, el ayudante <b>${first}</b> va primero y el verbo queda en forma base.`);
    else if (hasQ && /^(are|is|am|was|were)$/.test(first)) tips.push("Con <b>be</b>, para preguntar el verbo pasa delante del sujeto: <i>You are → Are you…?</i>");
    else if (hasQ && /^(can|could|will|would|should)$/.test(first)) tips.push(`<b>${first}</b> va primero y el verbo va en forma base, sin “to”.`);
    else if (hasQ && WH.has(first)) tips.push(`<b>${first}</b> va primero, luego el ayudante (do / does / did / is / are / can) y después el sujeto.`);
    if (neg) tips.push("Negativo: <b>don't / doesn't / didn't + verbo base</b>, o <b>be + not</b> (isn't, aren't).");
    if (icon === "👉") tips.push("No lleva sujeto: es una orden, petición o sugerencia. Con <b>please</b> suena amable.");
    if (icon === "💬") tips.push("Es una frase fija: apréndela completa, como un bloque, sin traducir palabra por palabra.");
    if (verbsFound.some(([w]) => (lex[w] || []).some((x) => x.type === "s3")) && !hasQ) tips.push("El verbo lleva <b>-s</b> porque el sujeto es he / she / it (o una persona).");
    if (/ (want|need|like|love|have|going|try|decide|plan|hope) to /.test(low)) tips.push("Dos verbos seguidos se unen con <b>to</b>: <i>want to go, need to rest</i>.");
    if (/ (can|will|should|could|would|must|let's) /.test(low)) tips.push("Después de can / will / should / let's, el verbo va solo (sin “to”).");
    const sounds = SOUNDS.filter(([re]) => re.test(en)).slice(0, 4).map(([, a, b]) => `<b>${esc(a)}</b> → ${b}`);
    return { en, kind, icon, tense, tone, tips, sounds };
  }
  // ───── 🧩 Palabra por palabra: qué papel cumple cada palabra y por qué va ahí ─────
  const ROLE_NAME = { wh: "Pregunta", aux: "Verbo ayudante", who: "¿Quién?", verb: "Verbo", what: "¿Qué? / ¿a quién?", where: "¿Dónde? / ¿para quién?", when: "¿Cuándo?", link: "Conector", neg: "No" };
  const ROLE_CLS = { wh: "r-wh", aux: "r-aux", who: "r-who", verb: "r-verb", what: "r-what", where: "r-where", when: "r-when", link: "r-link", neg: "r-aux" };
  let VERB_ES = null;
  const verbEs = (b) => { if (!VERB_ES) { VERB_ES = {}; G().verbs.forEach((v) => { VERB_ES[v[0]] = v[3]; }); VERB_ES.be = "ser / estar"; } return VERB_ES[b] || ""; };
  const FORM_NAME = { base: "forma base (sin cambios)", s3: "con -s (he / she / it)", ing: "con -ing", past: "pasado", pp: "participio", pastpp: "pasado / participio", same: "base o pasado (es igual)" };
  const NO_TO = new Set(["can", "could", "will", "would", "should", "must", "may", "might", "do", "does", "did", "don't", "doesn't", "didn't", "can't", "won't", "couldn't", "wouldn't", "shouldn't", "let's", "i'll", "you'll", "we'll", "i'd", "you'd", "let", "make", "help"]);
  const AUX_EXPLAIN = {
    do: "No se traduce. Solo avisa “esto es una pregunta (o un no)” y dice el tiempo: <b>presente</b>.",
    does: "No se traduce. Es como do, pero cuando quien hace la acción es <b>he / she / it</b>. La -s ya va aquí, por eso el verbo queda sin -s.",
    did: "No se traduce. Avisa “pregunta (o no)” y dice el tiempo: <b>pasado</b>. Como did ya dice “pasado”, el verbo se queda en forma base.",
    can: "Significa <b>poder</b>. Sirve para pedir, ofrecer o decir que eres capaz.", could: "Significa <b>podría</b>: pedir algo de forma más amable.",
    will: "Marca que algo pasa <b>después</b> (futuro). Sola no se traduce: se une al verbo (be → will be = será).", would: "Hace la frase <b>amable</b> (-ría): <i>Would you like…?</i> = ¿Te gustaría…?",
    should: "Significa <b>deberías</b>: un consejo.", am: "Es el verbo be (ser / estar) con I.", is: "Es el verbo be (ser / estar) con he / she / it.", are: "Es el verbo be (ser / estar) con you / we / they.",
    was: "Es be en pasado (era / estaba) con I / he / she / it.", were: "Es be en pasado (eran / estaban) con you / we / they.", have: "Ayudante de “he hecho” (presente perfecto).", has: "Ayudante de “ha hecho” con he / she / it.",
  };
  function wordMap(raw) {
    const en = String(raw || "").split(" / ")[0].replace(/\s*\(.*?\)\s*/g, " ").trim();
    const toks = en.split(/\s+/).filter(Boolean).map((t) => t.replace(/^[“”"¿¡(]+|[“”"?!.,;:)…]+$/g, "")).filter(Boolean);
    const TO_VERBS = new Set(["want", "wants", "wanted", "need", "needs", "needed", "like", "likes", "love", "loves", "try", "tried", "have", "has", "had", "going", "would", "decided", "plan", "hope", "forgot", "learn", "started", "'d"]);
    const W = window.WORDS || {}, CH = window.CHUNKS || [], lex = lexicon();
    // Contracciones: That'll → That + will, I'm → I + am… (para explicar cada parte)
    const SUBJ_LIKE = /^(i|you|he|she|it|we|they|that|this|there|here|what|where|who|how|when|everything|everyone|nobody|somebody|something|which)$/;
    const parts = [];
    toks.forEach((t, i) => {
      const m = t.match(/^(.+?)['’](ll|m|re|ve|d|s)$/i); const pre = m && m[1].toLowerCase();
      if (!m || pre === "let" || !SUBJ_LIKE.test(pre)) { parts.push({ t }); return; }
      const nx = clean(toks[i + 1] || ""); const nl = lex[nx] || [];
      const suf = m[2].toLowerCase();
      const full = { ll: "will", m: "am", re: "are", ve: "have", d: nl.some((x) => x.type === "pp" || x.type === "pastpp") && !nl.some((x) => x.type === "base") ? "had" : "would", s: nx === "got" || nx === "been" || (nl.some((x) => x.type === "pp") && !nl.some((x) => x.type === "base")) ? "has" : "is" }[suf];
      parts.push({ t: m[1], from: t, lw: pre }, { t: "'" + m[2] + " (" + full + ")", from: t, lw: full });
    });
    const toks2 = parts.map((x) => x.t);
    const low = parts.map((x) => x.lw || clean(x.t));
    const isQ = /\?\s*$/.test(en);
    const items = [];
    for (let i = 0; i < toks2.length;) {
      let hit = null;
      for (const [c, role, es] of CH) { const n = c.split(" ").length; if (c === "to go" && (i + n < low.length || TO_VERBS.has(low[i - 1] || ""))) continue; if (c === "have to" || c === "has to") { if (!lex[low[i + 2]]) continue; } if (low.slice(i, i + n).join(" ") === c && !parts.slice(i, i + n).some((x) => x.from)) { hit = { w: toks2.slice(i, i + n).join(" "), lw: c, role, es, chunk: true, n }; break; } }
      if (!hit) {
        const w = low[i]; let role = W[w] ? W[w][0] : null, es = W[w] ? W[w][1] : "";
        const lv = lex[w];
        const laterVerb = low.slice(i + 1).some((x) => lex[x] && !W[x]);
        if (["do", "does", "did", "have", "has", "had"].includes(w) && !laterVerb) { role = "verb"; es = ""; }
        if (w === "to" && ((lex[low[i + 1]] && !W[low[i + 1]] && !NOUN_AFTER_TO.has(low[i - 1] || "")) || (TO_VERBS.has(low[i - 1] || "") && low[i + 1] && !W[low[i + 1]]))) { role = "link"; es = "(une dos verbos: no se traduce o es “a / para”)"; }
        if (low[i - 1] === "to" && items.length && items[items.length - 1].role === "link" && !W[w]) role = "verb";
        if ((w === "you" || w === "it") && items.some((y) => y.role === "who") && items.length && ["where", "verb", "link"].includes(items[items.length - 1].role) && !(items[items.length - 1].role === "aux")) { role = "what"; es = w === "you" ? "ti / te / a usted" : "lo / la / eso"; }
        if (!role && lv) role = "verb";
        if (w === "there" && i > 0 && !parts[i].from && low[i + 1] !== "is" && low[i + 1] !== "are" && low[i + 1] !== "was") { role = "where"; es = "allí / ahí"; }
        if (parts[i].from && !/^'/.test(toks2[i])) { role = "who"; if (!es) es = (W[w] || [, ""])[1]; }
        if (parts[i].from && /^'/.test(toks2[i])) { role = "aux"; es = (W[w] || [, ""])[1]; }
        hit = { w: toks2[i], lw: w, role: role || "what", es, n: 1, lv: role === "aux" || role === "who" ? null : lv, from: parts[i].from };
      }
      items.push(hit); i += hit.n;
    }
    // am / is / are / was / were sin otro verbo después = verbo principal (ser / estar), no ayudante
    // palabras que siguen hasta el próximo conector (la misma oración)
    const clause = (k) => { const out = []; for (const y of items.slice(k + 1)) { if (y.role === "link" && y.lw !== "to") break; out.push(y); } return out; };
    { const si = items.findIndex((x) => x.role === "who");
      items.forEach((x, k) => { if (x.role === "aux" && /^(am|is|are|was|were)$/.test(x.lw) && si > -1 && si < k && !clause(k).some((y) => y.role === "verb" || y.role === "aux")) {
        x.role = "verb"; x.verb = { base: "be", es: "ser / estar", form: /^(was|were)$/.test(x.lw) ? "pasado" : "presente (" + x.lw + ")", tense: /^(was|were)$/.test(x.lw) ? "pasado" : "presente" }; x.beMain = true; } }); }
    // ¿dónde está el sujeto y el primer ayudante?
    const subjIdx = items.findIndex((x) => x.role === "who");
    const auxIdx = items.findIndex((x) => x.role === "aux");
    const prevOf = (k) => (k > 0 ? items[k - 1].lw : "");
    const firstVerbIdx = items.findIndex((x) => x.role === "verb");
    items.forEach((x, k) => {
      const p = prevOf(k), pl = p.split(" ").pop();
      if (x.role === "wh") x.why = k === 0 ? "Va <b>primero</b> porque es lo que estás preguntando. En inglés la pregunta empieza con la palabra de pregunta (What, Where, How…), igual que en español (¿Qué…?)." : "Es una palabra de pregunta dentro de la frase.";
      else if (x.role === "aux") {
        const base = x.lw.replace("n't", "").replace("can", "can");
        const meaning = (window.AUX_LESSON || {})[x.lw] ? "" : AUX_EXPLAIN[x.lw] || AUX_EXPLAIN[base] || "";
        if (x.from) x.why = `Va pegado a la palabra de antes: <b>${esc(x.from)}</b> = ${esc(x.from.split(/['’]/)[0])} + <b>${esc(x.lw)}</b>. El apóstrofo (') reemplaza las letras que se quitan al hablar rápido. ${meaning}`;
        else if (x.lw === "let's") x.why = "Va al principio y <b>sin quién</b>: es una invitación (hagamos…). Después va el verbo <b>solo, sin to</b>.";
        else if (x.lw === "going to") x.why = "Futuro con un plan ya decidido: <b>be + going to + verbo base</b>.";
        else if (x.lw === "have to" || x.lw === "has to") x.why = "Obligación: <b>have to + verbo base</b> (tengo que…).";
        else if (x.lw === "would like") x.why = "Forma amable de querer: <b>would like + to + verbo</b> o + una cosa.";
        else if (isQ && subjIdx > k) x.why = `Va <b>antes de “${esc(items[subjIdx].w)}”</b> porque así se arma una pregunta en inglés: el ayudante salta delante de quién hace la acción. En español solo cambiamos el tono (¿Puedo…?); en inglés cambiamos el orden. ${meaning}`;
        else if (/n't$/.test(x.lw)) x.why = `Es el ayudante + <b>not</b> pegado (n't): así se dice “no”. Va después de quién y antes del verbo. ${meaning}`;
        else x.why = `Va después de quién y antes del verbo: da el tiempo o el sentido de la frase. ${meaning}`;
        { const mv = clause(k).find((y) => y.role === "verb"); if (mv && !x.from) x.why += ` <span class="aux-who">Aquí es <b>ayudante</b> porque la acción la dice otro verbo: <b>${esc(mv.w)}</b>.</span>`; else if (mv && x.from) x.why += ` <span class="aux-who">Es <b>ayudante</b> porque la acción la dice <b>${esc(mv.w)}</b>.</span>`; }
      } else if (x.role === "who") {
        x.why = isQ && auxIdx > -1 && auxIdx < k ? "Es <b>quién</b> hace la acción. En la pregunta va <b>después del ayudante</b>. En inglés nunca se omite: en español “preparo” ya dice “yo”, pero en inglés hay que decir el sujeto." : "Es <b>quién</b> hace la acción. Va antes del verbo. En inglés siempre se dice (en español a veces lo quitamos; en inglés no).";
        if (/'/.test(x.lw)) x.why += " Está <b>contraído</b> (dos palabras en una), como hablan los nativos.";
        if (x.from) x.why = `<b>${esc(x.w)}</b> = ${esc(x.es || "")}. Es <b>quién</b> (o de qué hablas) en la frase. Aquí viene pegado a la palabra que sigue: <b>${esc(x.from)}</b> es una contracción (dos palabras en una).`;
      } else if (x.role === "verb") {
        const info = x.lv ? x.lv[0] : null; const base = x.chunk ? x.lw : info ? info.base : x.lw;
        const type = x.chunk ? "base" : info ? (x.lv.find((y) => (["can", "could", "will", "would", "should", "must", "may", "might", "do", "does", "did", "to", "let's"].includes(pl) || /n't$/.test(pl)) && y.type === "base") || x.lv.find((y) => (pl === "have" || pl === "has" || pl === "had") && (y.type === "pp" || y.type === "pastpp")) || info).type : "base";
        x.verb = { base, es: x.chunk ? x.es : verbEs(base), form: FORM_NAME[type] || "" };
        const auxBefore = items.slice(0, k).reverse().find((y) => y.role === "aux" || y.role === "who" && /'(ll|m|re|s|ve|d)$/.test(y.lw));
        const ab = auxBefore ? auxBefore.lw : "";
        x.verb.tense = pl === "to" ? "forma base después de to" : /^(did|didn't)$/.test(ab) ? "pasado" : /^(will|won't|going to)$/.test(ab) || /'ll$/.test(ab) ? "futuro" : /^(can|can't)$/.test(ab) ? "presente con poder (can)" : /^(could|couldn't|would|wouldn't)$/.test(ab) || /'d$/.test(ab) ? "amable / condicional" : /^(should|shouldn't)$/.test(ab) ? "consejo (should)" : ab === "let's" ? "invitación (let's)"
          : type === "ing" ? (/^(was|were)$/.test(ab) ? "pasado continuo (estaba …ando)" : "ahora mismo (…ando / …endo)") : type === "past" || (type === "pastpp" && !/^(have|has|had|haven't|hasn't)$/.test(ab) && !/'ve$/.test(ab)) ? "pasado" : type === "pp" || type === "pastpp" ? "presente perfecto (he …ado)"
          : pl === "to" ? "forma base después de to" : k === 0 ? "orden / petición" : "presente";
        if (NO_TO.has(pl) || /n't$/.test(pl) || items.slice(0, k).some((y) => y.role === "aux" && NO_TO.has(y.lw)) && type === "base" && isQ) x.why = `Va en <b>forma base</b> (sin -s, sin -ed y <b>sin to</b>) porque antes está <b>${esc(items.slice(0, k).reverse().find((y) => y.role === "aux" || NO_TO.has(y.lw)) ? items.slice(0, k).reverse().find((y) => y.role === "aux" || NO_TO.has(y.lw)).w : p)}</b>: el ayudante ya dice el tiempo y la persona, así que el verbo no cambia.`;
        else if (pl === "to") x.why = "Va después de <b>to</b> porque son dos verbos seguidos (want <b>to</b> go, need <b>to</b> rest). El segundo va en forma base.";
        else if (type === "s3") x.why = "Lleva <b>-s</b> porque quien hace la acción es he / she / it (una sola persona o cosa) y es presente.";
        else if (type === "ing") x.why = BE_PREV.has(pl) ? "Termina en <b>-ing</b> porque antes está am / is / are: está pasando <b>ahora</b> (o es un plan)." : "Termina en <b>-ing</b> porque va después de una palabra como like, enjoy o una preposición.";
        else if (type === "past" || (type === "pastpp" && !["have", "has", "had"].includes(pl))) x.why = "Está en <b>pasado</b>: la acción ya terminó.";
        else if (type === "pp" || type === "pastpp") x.why = "Es el <b>participio</b> porque antes está have / has: “he / ha …ado”.";
        else if (k === 0 || (k === 1 && items[0].lw === "please")) x.why = "Va <b>al principio y sin quién</b> porque es una orden o una petición.";
        else x.why = "Presente: algo que haces normalmente. Con I / you / we / they el verbo <b>no cambia</b>.";
        if (x.beMain) x.verb = { base: "be", es: "ser / estar", form: "", tense: /^(was|were)$/.test(x.lw) ? "pasado" : "presente" };
        if (x.beMain) x.why = `${x.from ? `Va pegado a la palabra de antes: <b>${esc(x.from)}</b> = ${esc(x.from.split(/['’]/)[0])} + <b>${esc(x.lw)}</b>. ` : "Va después de quién. "}<b>${esc(x.lw)}</b> es el verbo <b>be</b> (ser / estar) en ${/^(was|were)$/.test(x.lw) ? "pasado" : "presente"}.`;
        if (/^(be|am|is|are|was|were|have|has|had|do|does|did)$/.test(x.lw) && !clause(k).some((y) => y.role === "verb")) x.why += ` <span class="aux-who">Ojo: <b>${esc(x.lw)}</b> a veces es ayudante, pero <b>aquí es el verbo principal</b> (${esc(x.verb && x.verb.es || "")}) porque no hay otro verbo después que diga la acción.</span>`;
        if (x.lw === "get started") x.why = "Es una expresión de dos palabras que va junta: <b>get started</b> = empezar. " + x.why;
        if (x.verb.tense === "futuro") x.why += base === "be" ? " 👉 <b>will + be = será / estará</b>." : ` 👉 <b>will + ${esc(base)}</b> = futuro de “${esc((x.verb.es || base).split(" / ")[0])}”.`;
      } else if (x.role === "link" && (window.CONNECTORS || []).some((c) => c.en === x.lw)) {
        const c = window.CONNECTORS.find((c) => c.en === x.lw); x.conn = c.id;
        x.why = `<b>${esc(c.en)}</b> = ${esc(c.es)}. <b>Para qué sirve:</b> ${c.what}<br>📍 <b>Dónde va:</b> ${c.where}<br>💡 <b>Por qué:</b> ${c.why}`;
      } else if (x.role === "link") x.why = x.lw === "to" ? "Une dos verbos: el primero (want, need, like…) y el segundo en forma base. Ojo: después de can, will, do, did y let's <b>no</b> se pone to." : "Une ideas o hace la frase amable.";
      else if (x.role === "neg") x.why = "Hace la frase negativa. Va pegado al ayudante (don't, can't, isn't) o después de am / is / are.";
      else if (x.role === "where") x.why = "Va <b>antes</b> de la persona, cosa o lugar: dice para quién, dónde o hacia dónde.";
      else if (x.role === "when") x.why = /^(always|usually|often|sometimes|never)$/.test(x.lw) ? "Dice cada cuánto. Va <b>antes del verbo</b> (pero después de am / is / are)." : "Dice cuándo. Las palabras de tiempo van casi siempre <b>al final</b> (o al principio).";
      else x.why = /^(a|an|the|my|your|his|her|our|their|this|that|these|those|some|any)$/.test(x.lw) ? "Va <b>antes de la cosa</b> de la que hablas." : /^(me|him|her|us|them|you|it)$/.test(x.lw) ? (k > 0 && items[k - 1].role === "where" ? `Va <b>después de “${esc(items[k - 1].w)}”</b>: es la persona o cosa a la que va dirigido. Con for / to / with se usa me, you, him, her, us, them (no I, he, she).` : "Va <b>después del verbo</b>: es a quién le pasa la acción.") : "Es el resto de la frase: qué, cuál o cómo.";
    });
    return { en, items, isQ };
  }
  function wordRules(m) {
    const it = m.items, out = [], low = it.map((x) => x.lw);
    const wh = it[0] && it[0].role === "wh", aux0 = it[0] && it[0].role === "aux";
    if (m.isQ && wh) out.push(["❓", "Así se arma una pregunta con What, Where, How…", "<div class='parts'>" + ["Pregunta", "Ayudante", "¿Quién?", "Verbo", "El resto"].map((t, i) => `<span class="blk ${["r-wh", "r-aux", "r-who", "r-verb", "r-what"][i]}">${t}</span>`).join("<span class='plus'>→</span>") + "</div>Siempre en ese orden. En español decimos “¿Qué te preparo?”, pero el inglés necesita todas las piezas: “¿Qué <b>puedo yo</b> preparar para ti?”."]);
    else if (m.isQ && aux0) out.push(["❓", "Así se arma una pregunta de sí o no", "<div class='parts'>" + ["Ayudante", "¿Quién?", "Verbo", "El resto"].map((t, i) => `<span class="blk ${["r-aux", "r-who", "r-verb", "r-what"][i]}">${t}</span>`).join("<span class='plus'>→</span>") + "</div>El ayudante salta al principio y la voz <b>sube</b> al final ↗."]);
    else if (!m.isQ && it.some((x) => x.role === "who")) out.push(["✅", "Orden de una afirmación", "<div class='parts'>" + ["¿Quién?", "Verbo", "¿Qué?", "¿Dónde?", "¿Cuándo?"].map((t, i) => `<span class="blk ${["r-who", "r-verb", "r-what", "r-where", "r-when"][i]}">${t}</span>`).join("<span class='plus'>→</span>") + "</div>Casi siempre en este orden."]);
    const noTo = it.find((x) => NO_TO.has(x.lw) || /n't$/.test(x.lw)), withTo = it.some((x) => x.lw === "to" && x.role === "link") || low.some((w) => /^(going to|have to|has to)$/.test(w));
    if (noTo || withTo) out.push(["📏", "¿Con <b>to</b> o sin <b>to</b>?", `${noTo ? `Aquí hay <b>${esc(noTo.w)}</b>, por eso el verbo va <b>sin to</b>.<br>` : ""}${withTo ? "Aquí hay dos verbos unidos con <b>to</b>.<br>" : ""}
      <b>SIN to</b> después de: can, could, will, would, should, must, do, does, did, don't, let's → <i>I can <b>help</b>. Let's <b>go</b>. Did you <b>see</b>?</i><br>
      <b>CON to</b> entre dos verbos: want, need, like, love, have, going, try, would like → <i>I want <b>to</b> go. I need <b>to</b> rest. I'd like <b>to</b> order.</i><br>
      Truco: si el primero es un <b>ayudante</b>, no lleva to; si es un <b>verbo normal</b> (querer, necesitar, gustar), sí lleva to.`]);
    const ctr = [...new Set(it.filter((x) => x.from).map((x) => x.from))];
    const nt = it.filter((x) => /n't$/.test(x.lw)).map((x) => x.w);
    if (ctr.length || nt.length) out.push(["✂️", "Contracciones: dos palabras pegadas", `${ctr.map((f) => { const ps = it.filter((x) => x.from === f); return `<b>${esc(f)}</b> = ${esc(ps[0].w)} + ${esc(ps[1] ? ps[1].lw : "")}`; }).concat(nt.map((w) => `<b>${esc(w)}</b> = ${esc(w.toLowerCase() === "can't" ? "can + not" : w.toLowerCase() === "won't" ? "will + not" : w.toLowerCase().replace("n't", "") + " + not")}`)).join(" · ")}<br>Los nativos casi siempre hablan así. Las más comunes: I'm = I am · it's = it is · that's = that is · I'll = I will · that'll = that will · don't = do not · can't = cannot.`]);
    if (it.some((x) => x.role === "neg" || /n't$/.test(x.lw))) out.push(["❌", "Cómo se dice “no”", "Ayudante + not: <b>don't / doesn't / didn't / can't / won't + verbo base</b>, o <b>am / is / are + not</b>."]);
    return out;
  }
  // Futuro / condicional en español a partir del infinitivo (para "En esta frase")
  const ES_IRR = { tener: "tendr", hacer: "har", poder: "podr", decir: "dir", salir: "saldr", venir: "vendr", poner: "pondr", querer: "querr", saber: "sabr", haber: "habr", caber: "cabr", valer: "valdr" };
  function esConj(inf, end) { inf = (inf || "").split(" / ")[0].split(" (")[0].trim(); if (!/(ar|er|ir)$/.test(inf)) return ""; const st = ES_IRR[inf]; return st ? st + end : inf + end; }
  // Significado de palabras sueltas desde el vocabulario por temas (hot, cold, big…)
  let VOC_ES = null;
  const vocabEs = (w) => { if (!VOC_ES) { VOC_ES = { iced: "con hielo / helado", hot: "caliente", introduce: "presentar (introduce yourself = preséntate)", yourself: "tú misma / a ti misma", hello: "hola", name: "nombre", goodbye: "adiós", age: "edad", family: "familia", phone: "teléfono", number: "número", time: "hora / tiempo", things: "cosas", describe: "describir", day: "día", using: "usando", least: "menos (at least = al menos)", verbs: "verbos", people: "personas / gente", friends: "amigos", role: "papel (role-play = actuar un papel)", "role-play": "actuar un papel (simulación)", "café": "cafetería", caf: "cafetería", food: "comida", neighborhood: "barrio / vecindario" }; (window.VOCAB || []).forEach((t) => t.words.forEach(([en, es]) => en.split(" / ").forEach((x) => { const k = x.toLowerCase(); if (!VOC_ES[k] && !k.includes(" ")) VOC_ES[k] = es; }))); } return VOC_ES[(w || "").toLowerCase()] || ""; };
  function auxInThis(m, k) {
    const x = m.items[k], v = m.items.slice(k + 1).find((y) => y.role === "verb"); if (!v || !v.verb) return "";
    const inf = (v.verb.es || "").split(" / "), subj = m.items.slice(0, k + 1).reverse().find((y) => y.role === "who");
    let es = "";
    if (/^(will|'ll)$/.test(x.lw) || x.lw === "will") es = v.verb.base === "be" ? "será / estará" : inf.map((i) => esConj(i, "á")).filter(Boolean).join(" / ");
    else if (x.lw === "won't") es = "no " + (v.verb.base === "be" ? "será / estará" : inf.map((i) => esConj(i, "á")).filter(Boolean).join(" / "));
    else if (x.lw === "would" || x.lw === "would like") es = v.verb.base === "be" ? "sería / estaría" : inf.map((i) => esConj(i, "ía")).filter(Boolean).join(" / ");
    if (!es) return "";
    return `<b>${subj ? esc(subj.w) + " + " : ""}${esc(x.lw)} + ${esc(v.w)}</b> = ${subj && subj.es ? esc(subj.lw === "that" || subj.lw === "it" ? "eso" : subj.es.split(" / ")[0].split(" (")[0]) + " " : ""}<b>${esc(es)}</b>`;
  }
  function auxLessonHTML(m, k) {
    const x = m.items[k], L = (window.AUX_LESSON || {})[x.lw]; if (!L) return "";
    const here = auxInThis(m, k);
    return `<div class="aux-l"><div class="aux-tag">🔧 <b>${esc(x.lw)}</b> = ${esc(L.tag)}</div>
      <p>🧠 ${L.que}</p><p>🔁 <b>Fórmula:</b> ${esc(L.como)}</p>
      <div class="aux-ex">${L.ej.map(([b, bes, en, es]) => `<div>${b ? `${esc(b)} (${esc(bes)}) → ` : ""}<b>${esc(en)}</b> = ${esc(es)}</div>`).join("")}</div>
      ${here ? `<p class="aux-here">📍 <b>En esta frase:</b> ${here}</p>` : ""}
      <p class="muted small">🕐 ${L.cuando}</p></div>`;
  }
  function wordMapHTML(raw) {
    const m = wordMap(raw); if (!m.items.length) return "";
    const lit = m.items.map((x) => x.verb ? (x.verb.tense === "futuro" ? (x.verb.base === "be" ? "será" : (x.verb.es || x.verb.base).split(" / ")[0] + " (futuro)") : (x.verb.es || x.verb.base).split(" / ")[0]) : x.lw === "will" ? "" : (x.es || "").replace(/\(.*?\)/g, "").split(" / ")[0].trim()).filter(Boolean).join(" · ");
    const a = analyzeSentence(raw);
    const nl = " " + m.items.map((x) => x.from || x.w).join(" ").toLowerCase().replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ") + " ";
    const note = (window.PHRASE_NOTES || []).filter(([k]) => nl.includes(" " + k + " ")).sort((x, y) => y[0].length - x[0].length)[0];
    return `${note ? `<div class="simple-note">💡 <b>En palabras simples:</b> ${note[1]}</div>` : ""}
      <div class="sum-line">${a.icon} <b>${esc(a.kind.split(" (")[0])}</b>${a.tense ? ` · ⏱ ${esc(a.tense)}` : ""}</div>
      <details class="wmap" open><summary><b>🧩 Palabra por palabra</b> <span class="muted small">por qué va cada una ahí</span></summary>
      ${m.items.some((x) => x.role === "aux") ? `<div class="aux-what"><b>🔧 ¿“Verbo ayudante”? ¿will y can no son verbos?</b> Sí, <b>son verbos</b>. Lo que pasa es que hay <b>dos clases</b> de verbos:
        <div class="two-kinds"><div><span class="blk r-verb">Verbo principal</span> dice <b>qué pasa</b> (la acción): eat, go, work, be… <i>I <b>work</b>.</i></div>
        <div><span class="blk r-aux">Verbo ayudante</span> va <b>antes</b> del principal y dice <b>cuándo o cómo</b>: futuro (will), pasado (did), poder (can), pregunta o “no” (do, does). <i>I <b>will</b> work. I <b>can</b> work.</i></div></div>
        👉 <b>will, can, would, should, must</b> siempre son ayudantes: necesitan otro verbo al lado. <b>be, have, do</b> pueden ser las dos cosas: <i>I <b>have</b> a car</i> (principal: tengo) · <i>I <b>have</b> eaten</i> (ayudante: he comido).<br>
        🔎 <b>Truco para saberlo:</b> si después viene otro verbo que dice la acción, es ayudante.</div>` : ""}
      <div class="sent">${m.items.map((x) => `<span class="blk ${ROLE_CLS[x.role]}">${esc(x.w)}<small>${ROLE_NAME[x.role]}</small></span>`).join("")}</div>
      ${lit ? `<p class="muted small">Traducción literal (palabra por palabra): <i>${esc(lit)}</i></p>` : ""}
      <div class="wrows">${m.items.map((x, i) => `<div class="wrow"><div class="wtop"><span class="blk ${ROLE_CLS[x.role]}">${esc(x.w)}</span><span class="wrole">${ROLE_NAME[x.role]}</span>
        <span>${x.verb ? `<b>${esc(x.verb.base)}</b> = ${esc(x.verb.es || "—")}${x.verb.form ? ` · <span class="pill">${esc(x.verb.form)}</span>` : ""}${x.verb.tense ? ` · <span class="pill good">⏱ ${esc(x.verb.tense)}</span>` : ""}` : x.role === "aux" && (window.AUX_LESSON || {})[x.lw] ? "" : x.es || vocabEs(x.lw) ? esc(x.es || vocabEs(x.lw)) : ""}</span></div>
        ${x.role === "aux" ? auxLessonHTML(m, m.items.indexOf(x)) : ""}
        <div class="wwhy">📌 <b>Por qué va aquí:</b> ${x.why}</div>
        ${x.conn ? `<button class="btn small" data-action="goConn" data-id="${x.conn}">🔗 Ver la lección completa de “${esc(x.w)}”</button>` : ""}</div>`).join("")}</div>
      ${wordRules(m).map(([ic, t, b]) => `<div class="an-row tip"><span>${ic}</span><div><b>${t}</b><br>${b}</div></div>`).join("")}
    </details>`;
  }
  // ───── 🗣 Pronunciación: escuchar, repetir y comparar ─────
  function pronResult(target) {
    const r = ctx.pron && ctx.pron.target === target ? ctx.pron : null; if (!r) return "";
    if (r.state === "rec") return `<div class="pron-res">🎙 Escuchando… di la frase y toca <b>Terminar</b>.<div class="kq-you">${esc(r.said || "…")}</div></div>`;
    if (r.state === "nomic") return `<div class="pron-res mid">🎙 Aquí la página no puede usar el micrófono (pasa en la app de Claude del celular). Haz esto: toca <b>🐢 Lento</b>, repite la frase <b>3 veces en voz alta</b> imitando el ritmo, y luego <b>🔊 Normal</b> otra vez.</div>`;
    const tw = words(target), sw = new Set(words(r.said || ""));
    const ok = tw.filter((w) => sw.has(w)).length; const pct = tw.length ? Math.round((ok / tw.length) * 100) : 0;
    return `<div class="pron-res ${pct >= 85 ? "ok" : pct >= 60 ? "mid" : "no"}"><b>${pct >= 85 ? "✅ ¡Se te entendió muy bien!" : pct >= 60 ? "👍 Casi: repite las palabras en rojo." : "🔁 Repítela más despacio, palabra por palabra."}</b>
      <div class="pron-words">${tw.map((w) => `<span class="${sw.has(w) ? "pw-ok" : "pw-no"}">${esc(w)}</span>`).join(" ")}</div>
      <div class="muted small">Entendí: “${esc(r.said || "")}”. Las palabras en rojo no se escucharon claras: tócalas en 🐢 Lento y repítelas.</div></div>`;
  }
  function pronButtons(target) {
    const rec = ctx.pron && ctx.pron.target === target && ctx.pron.state === "rec";
    return `<div class="row center"><button class="btn small" data-action="say" data-text="${esc(target)}">🔊 Normal</button><button class="btn small" data-action="saySlow" data-text="${esc(target)}">🐢 Lento</button>
      <button class="btn small ${rec ? "rec-on" : "primary"}" data-action="pronRec" data-text="${esc(target)}">${rec ? "⏹ Terminar" : "🎙 Repite y compara"}</button></div>${pronResult(target)}`;
  }
  function pronHTML(raw, a) {
    const en = String(raw || "").split(" / ")[0].replace(/\s*\(.*?\)\s*/g, " ").trim();
    return `<div class="pron-box"><b>🗣 Pronúnciala</b>
      <ol class="pron-steps"><li>Escúchala en <b>🐢 Lento</b>.</li><li>Repítela en voz alta 3 veces, imitando el ritmo.</li><li>Toca <b>🎙 Repite y compara</b> y dila: la app te muestra qué palabras se entendieron.</li></ol>
      <p>🎵 ${a.tone}${a.sounds.length ? `<br>👂 Así suena de verdad: ${a.sounds.join(" · ")}` : ""}</p>
      ${pronButtons(en)}</div>`;
  }
  function startPronRec(target) {
    if (ctx.pron && ctx.pron.target === target && ctx.pron.state === "rec" && ctx.pron.h) { ctx.pron.h.stop(); return; }
    if ((window.ARTIFACT_MODE && window.MIC_STATE === "no") || !SR || micBroken) { ctx.pron = { target, state: "nomic" }; rerenderKeepScroll(); return; }
    ctx.pron = { target, state: "rec", said: "" };
    const h = startRecognition({
      onText: (t) => { if (ctx.pron && ctx.pron.target === target) { ctx.pron.said = t; const el = document.querySelector(".pron-res .kq-you"); if (el) el.textContent = t; } },
      onEnd: (t) => { if (!ctx.pron || ctx.pron.target !== target) return; ctx.pron = { target, state: "done", said: (t || ctx.pron.said || "").trim() }; if (!ctx.pron.said) ctx.pron.state = micBroken ? "nomic" : "done"; else { const tw = words(target), sw = new Set(words(ctx.pron.said)); sfx(tw.length && tw.filter((w) => sw.has(w)).length / tw.length >= 0.85); } dayLog().speakingWords += words(ctx.pron.said).length; save(); rerenderKeepScroll(); },
    });
    if (!h) { ctx.pron = { target, state: "nomic" }; rerenderKeepScroll(); return; }
    ctx.pron.h = h; rerenderKeepScroll();
  }
  function pronPage() {
    const L = window.PRON || []; const cur = L.find((x) => x.id === ctx.pronL);
    if (!cur) return `<section class="card"><p>El inglés no se lee como se escribe. Aquí aprendes los <b>sonidos de EE. UU.</b> que más nos cuestan a los hispanohablantes, uno por uno: qué es, cómo poner la boca, y practicas escuchando y grabándote.</p>
      <div class="hub">${L.map((x) => `<button class="hub-tile" data-action="pronOpen" data-id="${x.id}"><span class="hub-i">${x.icon}</span><span><b>${esc(x.title)}</b><small>${x.level}${(S.pronDone || {})[x.id] ? " · ✅ practicado" : ""}</small></span></button>`).join("")}</div></section>`;
    return `<section class="card"><button class="link" data-action="pronOpen" data-id="">← Todos los sonidos</button>
      <h2>${cur.icon} ${esc(cur.title)}</h2>
      <div class="an"><div class="an-row"><span>❓</span><div><b>Qué es:</b> ${cur.what}</div></div><div class="an-row tip"><span>👄</span><div><b>Cómo poner la boca:</b> ${cur.mouth}</div></div></div>
      <h3>1. Escucha la diferencia</h3><p class="muted">Toca cada palabra. Fíjate en lo que cambia.</p>
      <div class="pairs">${cur.pairs.map(([a, b, es]) => `<div class="pair"><button class="btn small" data-action="say" data-text="${esc(a)}">🔊 ${esc(a)}</button><span class="muted">vs</span><button class="btn small" data-action="say" data-text="${esc(b)}">🔊 ${esc(b)}</button><small class="muted">${esc(es)}</small></div>`).join("")}</div>
      <h3>2. Repite y compara</h3>${cur.say.map((t) => `<div class="pron-say"><b>${esc(t)}</b>${pronButtons(t)}</div>`).join("")}
      <button class="btn primary big" data-action="pronFinish" data-id="${cur.id}">✅ Ya lo practiqué</button></section>`;
  }
  function analysisHTML(a, card) {
    return `<div class="an">
      <div class="an-row"><span>${a.icon}</span><div><b>Tipo de frase:</b> ${esc(a.kind)}${a.tense ? `<br><b>Tiempo:</b> ${esc(a.tense)}` : ""}</div></div>
      <div class="an-row"><span>🎵</span><div><b>Cómo decirla:</b> ${a.tone}${a.sounds.length ? `<br>${a.sounds.join(" · ")}` : ""}</div></div>
      ${a.tips.length ? `<div class="an-row tip"><span>⚠️</span><div><b>Ten en cuenta:</b><ul>${a.tips.map((t) => `<li>${t}</li>`).join("")}</ul></div></div>` : ""}
    </div>`;
  }

  function viewGuide() {
    const tab = ctx.gtab || "hub";
    const HUB = [["puzzle", "🧩", "Rompecabezas: arma oraciones", "El inglés por piezas de colores. Un paso a la vez, sin memorizar"], ["ask", "💬", "Pregúntale a Kate", "Escribe en español una frase que escuchaste: te explica qué significa y por qué la dicen así"], ["pron", "🗣", "Pronunciación de EE. UU.", "Los sonidos que más nos cuestan: escucha, repite y grábate"], ["conn", "🔗", "Conectores: cómo unir oraciones", "Por qué va cada conector y cómo cambia en cada tiempo"], ["games", "🎮", "Juegos: imágenes y sonidos", "Mira, escucha, escribe y empareja 130 palabras"], ["read", "📖", "Lecturas cortas", "Historias ilustradas con audio y preguntas"], ["verbs", "📗", "Verbos", "Más de 130 verbos importantes: sus 5 formas y ejemplos"], ["vocab", "🗂", "Vocabulario por temas", "255 palabras: casa, comida, trabajo, salud, ciudad…"], ["build", "🧱", "Armar oraciones", "El orden de las piezas y ejemplos resueltos"], ["tenses", "⏱", "Tiempos verbales", "Presente, pasado, futuro: afirmativo, negativo y pregunta"], ["conj", "🔧", "Conjugador", "Arma cualquier oración y mira cómo cambia"], ["patterns", "🧩", "Moldes de frases", "I want to…, I'd like to…, because, so…"], ["kate", "🤖", "Arma tu frase con " + TEACHER, "Escribe en español y te lo arma en inglés"]];
    if (tab === "hub") {
      return `<section class="card hero slim"><h1>📚 Aprender</h1><p class="muted">Todo lo que necesitas para entender y armar el inglés. Elige qué estudiar.</p></section>
        <section class="card"><div class="hub">${HUB.map(([k, i, t, d]) => `<button class="hub-tile" data-action="gtab" data-t="${k}"><span class="hub-i">${i}</span><span><b>${esc(t)}</b><small>${esc(d)}</small></span></button>`).join("")}</div></section>
        <section class="card tip-card">💡 <b>Tip:</b> en las conversaciones, escenas y ejemplos, los <span class="vw demo">verbos subrayados</span> se pueden tocar: te dicen qué forma es y por qué va así en esa frase.</section>`;
    }
    const cur = HUB.find((h) => h[0] === tab) || HUB[0];
    let body = "";
    if (tab === "puzzle") body = puzzlePage();
    else if (tab === "ask") body = askPage();
    else if (tab === "conn") body = connPage();
    else if (tab === "games") body = gamesPage();
    else if (tab === "read") body = readingPage();
    else if (tab === "pron") body = pronPage();
    else if (tab === "verbs") body = verbsPage();
    else if (tab === "vocab") body = vocabPage();
    else if (tab === "build") {
      body = `<section class="card"><h2>🧱 El orden de una oración en inglés</h2>
        <p>En inglés el orden de las piezas casi nunca cambia. Si lo aprendes, puedes armar cualquier oración con tu vocabulario:</p>
        <div class="order">${G().order.map(([r, q, n, ex, note]) => `<div class="ord r-${r}"><b>${q}</b><span>${n}</span><small>${esc(ex)}</small></div>`).join('<span class="arrow">→</span>')}</div>
        ${chips([["who", "I", "yo"], ["verb", "study", "estudio"], ["what", "English", "inglés"], ["where", "at home", "en casa"], ["when", "every day", "todos los días"]])}
        <p class="center"><button class="icon" data-action="say" data-text="I study English at home every day.">🔊</button> <b>I study English at home every day.</b></p></section>
      <section class="card"><h2>📏 7 reglas para no equivocarte</h2>${G().rules.map(([t, d], i) => `<div class="rule"><span class="rnum">${i + 1}</span><div><b>${t}</b><p>${d}</p></div></div>`).join("")}</section>
      <section class="card"><h2>✍️ Ejemplos resueltos (del español al inglés)</h2><p class="muted">Así se piensa una oración: separa la idea en piezas y pon cada una en su lugar.</p>
        ${G().examples.map((x) => `<div class="worked"><div class="w-es">🇪🇸 ${esc(x.es)}</div>${chips(x.blocks)}
          <div class="w-en"><button class="icon" data-action="say" data-text="${esc(x.en)}">🔊</button> 🇺🇸 <b>${annotate(x.en)}</b></div><p class="muted">${x.why}</p></div>`).join("")}</section>`;
    } else if (tab === "tenses") {
      const t = G().tenses.find((x) => x.id === (ctx.tense || "pres"));
      body = `<section class="card"><div class="tchips">${G().tenses.map((x) => `<button class="chip-btn ${x.id === t.id ? "" : "ghost"}" data-action="pickTense" data-t="${x.id}">${esc(x.name)}</button>`).join("")}</div></section>
        <section class="card"><h2>⏱ ${esc(t.name)} <span class="muted">(${esc(t.es)})</span></h2>
          <p>📍 <b>Cuándo se usa:</b> ${esc(t.use)}</p><p>🔑 <b>Palabras que lo acompañan:</b> <i>${esc(t.words)}</i></p>
          <div class="tform"><h3>✅ Afirmativo</h3>${t.aff.map(([a, b]) => `<div class="frow"><span class="blk r-who"><b>${esc(a)}</b></span><span class="blk r-verb"><b>${esc(b)}</b></span></div>`).join("")}
          <h3>❌ Negativo</h3>${t.neg.map(([a, b]) => `<div class="frow"><span class="blk r-who"><b>${esc(a)}</b></span><span class="blk r-aux"><b>${esc(b)}</b></span></div>`).join("")}
          <h3>❓ Pregunta</h3>${t.q.map(([a, b, c]) => `<div class="frow"><span class="blk r-aux"><b>${esc(a)}</b></span><span class="blk r-who"><b>${esc(b)}</b></span><span class="blk r-verb"><b>${esc(c)}</b></span></div>`).join("")}
          <p>💬 <b>Respuesta corta:</b> ${esc(t.short)}</p><p>🔹 <b>Con “be”:</b> ${esc(t.be)}</p></div>
          <h3>Ejemplos</h3>${t.ex.map(([en, es]) => `<div class="starter"><button class="icon" data-action="say" data-text="${esc(en)}">🔊</button><div><b>${annotate(en)}</b><div class="muted">${esc(es)}</div></div></div>`).join("")}
          <div class="ctx-row watch"><span>⚠️</span><div>${esc(t.tip)}</div></div>
          <button class="btn" data-action="tryConj" data-t="${t.id}">🔧 Practicarlo en el conjugador</button></section>`;
    } else if (tab === "conj") {
      const cj = (ctx.cj = ctx.cj || { subj: "she", verb: "work", tense: "pres", type: "aff", wh: "", comp: "from home" });
      const r = conjugate(cj);
      const vinfo = G().verbs.find((v) => v[0] === cj.verb);
      const tinfo = G().tenses.find((x) => x.id === cj.tense);
      body = `<section class="card result"><div class="big-sent"><button class="icon" data-action="say" data-text="${esc(r.short || r.full)}">🔊</button> ${esc(r.full)}</div>
          ${r.short ? `<p>🗣 <b>Al hablar (contraído):</b> ${esc(r.short)}</p>` : ""}
          ${chips(r.parts)}
          ${r.answer ? `<p>💬 <b>Respuesta corta:</b> ${esc(r.answer)}</p>` : ""}
          <p class="muted">⏱ <b>${esc(tinfo.name)}</b>: ${esc(tinfo.use)} ${cj.verb === "be" && cj.tense === "cont" ? "<br>⚠️ “be” casi nunca se usa en -ing (being); usa el presente simple." : cj.tense === "cont" && (window.verbMeta(cj.verb) || {}).st ? `<br>⚠️ “${esc(cj.verb)}” es un verbo de <b>estado</b> (gustos, deseos, saber, tener): casi nunca va en -ing. Mejor usa el presente simple, aunque sea ahora mismo.` : ""}</p>
          ${vinfo ? `<p class="muted">📚 <b>${vinfo[0]}</b> (${vinfo[3]}) · pasado: <b>${vinfo[1]}</b> · participio: <b>${vinfo[2]}</b>${vinfo[1].endsWith("ed") ? " (regular)" : " (irregular: apréndelo de memoria)"}</p>` : ""}
          <button class="btn small" data-action="cjCard">➕ Guardar esta oración en mis tarjetas</button></section>
        <section class="card"><h2>🔧 Conjugador: arma tu oración</h2><p class="muted">Elige las piezas y mira cómo se arma la oración, pieza por pieza. Cambia una sola cosa a la vez para ver qué cambia.</p>
        <div class="conj">
          <label>¿Quién?<select data-action="cj" data-k="subj">${SUBJ.map(([e, es]) => `<option value="${e}" ${cj.subj === e ? "selected" : ""}>${e} — ${es}</option>`).join("")}</select></label>
          <label>Verbo<select data-action="cj" data-k="verb">${G().verbs.map((v) => `<option value="${v[0]}" ${cj.verb === v[0] ? "selected" : ""}>${v[0]} — ${v[3]}</option>`).join("")}</select></label>
          <label>Tiempo<select data-action="cj" data-k="tense">${G().tenses.map((x) => `<option value="${x.id}" ${cj.tense === x.id ? "selected" : ""}>${x.name}</option>`).join("")}</select></label>
          <label>Tipo<select data-action="cj" data-k="type"><option value="aff" ${cj.type === "aff" ? "selected" : ""}>✅ Afirmativo</option><option value="neg" ${cj.type === "neg" ? "selected" : ""}>❌ Negativo</option><option value="q" ${cj.type === "q" ? "selected" : ""}>❓ Pregunta</option></select></label>
          ${cj.type === "q" ? `<label>Palabra de pregunta<select data-action="cj" data-k="wh"><option value="">(ninguna: sí/no)</option>${["What", "Where", "When", "Why", "How often"].map((w) => `<option ${cj.wh === w ? "selected" : ""}>${w}</option>`).join("")}</select></label>` : ""}
          <label>Resto (opcional)<input data-action="cjc" value="${esc(cj.comp)}" placeholder="${esc(vinfo ? vinfo[4] : "")}"></label>
        </div></section>`;
    } else if (tab === "patterns") {
      body = `<section class="card"><h2>🧩 Moldes para armar frases</h2><p class="muted">Toma un molde y cambia el verbo por el que necesites. Así usas tu vocabulario sin pensar en la gramática.</p>
        ${G().patterns.map(([m, es, ex, use]) => `<div class="pat"><div><b class="pm">${esc(m)}</b> <span class="muted">= ${esc(es)}</span></div>
          <div><button class="icon" data-action="say" data-text="${esc(ex)}">🔊</button> <i>${annotate(ex)}</i></div><small class="muted">${esc(use)}</small></div>`).join("")}</section>`;
    } else {
      const k = ctx.kb || {};
      body = `<section class="card"><h2>🤖 Arma tu frase con ${TEACHER}</h2>
        <p>Escribe en español lo que quieres decir. ${TEACHER} te lo arma en inglés de EE. UU., <b>pieza por pieza</b>, y te explica por qué va así.</p>
        ${window.AI.enabled() ? `<form data-form="kateBuild"><textarea name="es" rows="3" placeholder="Ej: Quiero ir al cine con mi hermana el sábado en la noche.">${esc(k.es || "")}</textarea>
          <button class="btn primary" ${k.busy ? "disabled" : ""}>${k.busy ? "Armando…" : "Armar en inglés"}</button></form>
          ${k.res ? `<div class="kb-res">${k.res.en ? `<div class="big-sent"><button class="icon" data-action="say" data-text="${esc(k.res.en)}">🔊</button> ${esc(k.res.en)}</div>` : ""}
            ${k.res.blocks.length ? chips(k.res.blocks) : ""}<div class="feedback">${md(k.res.rest)}</div>
            ${k.res.en ? `<button class="btn small" data-action="kbCard">➕ Guardar en mis tarjetas</button>` : ""}</div>` : ""}`
        : `<p class="muted">${window.ARTIFACT_MODE ? "El profesor IA no está disponible en esta vista. Abre la app con tu cuenta de Claude iniciada." : "Activa el profesor IA en Ajustes para usar esta parte."} Mientras tanto, mira los ejemplos resueltos en “🧱 Armar” y usa los “🧩 Moldes”.</p>`}
      </section>`;
    }
    return `<section class="card hero slim"><button class="link" data-action="gtab" data-t="hub">← Aprender</button><h1>${cur[1]} ${esc(cur[2])}</h1><p class="muted">${esc(cur[3])}</p></section>${body}`;
  }

  // ───────────────────────── 🔗 Conectores: entender, ver cómo cambian y producir ─────────────────────────
  const CN = () => window.CONNECTORS || [];
  const TENSE3 = [["pres", "Presente"], ["past", "Pasado"], ["fut", "Futuro"]];
  const TYPE3 = [["aff", "✅ Afirmativa"], ["neg", "❌ Negativa"], ["q", "❓ Pregunta"]];
  // Contracciones en cualquier parte de la frase (para la versión hablada)
  function contractAll(t) {
    return t.replace(/\b(I) am not\b/g, "I'm not").replace(/\b(I) am\b/g, "I'm").replace(/\b(he|she|it|that|there|what) is not\b/gi, "$1 isn't").replace(/\b(you|we|they) are not\b/gi, "$1 aren't")
      .replace(/\b(he|she|it|that|there|what) is\b/gi, "$1's").replace(/\b(you|we|they) are\b/gi, "$1're").replace(/\bdo not\b/gi, "don't").replace(/\bdoes not\b/gi, "doesn't").replace(/\bdid not\b/gi, "didn't")
      .replace(/\bwill not\b/gi, "won't").replace(/\bcannot\b/gi, "can't").replace(/\bwas not\b/gi, "wasn't").replace(/\bwere not\b/gi, "weren't").replace(/\bhave not\b/gi, "haven't").replace(/\bhas not\b/gi, "hasn't")
      .replace(/\b(I|you|we|they|he|she|it) will\b/gi, "$1'll").replace(/\b(I|you|we|they|he|she|it) would\b/gi, "$1'd");
  }
  const lowerFirst = (s) => (/^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
  const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const youify = (o) => o && { ...o, subj: o.subj === "I" ? "you" : o.subj === "we" ? "you" : o.subj, comp: (o.comp || "").replace(/\bmy\b/g, "your") };
  // Una parte de la oración en un tiempo y tipo. Devuelve { text, parts }
  function clausePart(o, tense, type) {
    if (tense === "pcont") {
      const be = ["I", "he", "she", "it"].includes(o.subj) ? "was" : "were";
      const parts = [["who", o.subj], ["aux", be], ["verb", ingForm(o.verb)]]; if (o.comp) parts.push(["what", o.comp]);
      return { text: parts.map((p) => p[1]).join(" "), parts };
    }
    const tt = tense === "fut" ? "will" : tense;
    const r = conjugate({ subj: o.subj, verb: o.verb, tense: tt, type, wh: "", comp: o.comp || "" });
    const parts = r.parts.map(([role, t]) => [role, role === "who" ? (o.subj === "I" ? "I" : o.subj) : t]);
    return { text: lowerFirst(r.full.replace(/[.?]$/, "")), parts };
  }
  // Arma la oración de un conector en un tiempo y tipo, con el porqué de cada cambio
  function connectorSentence(c, tense, type) {
    const sd = c.seed; if (!sd) return { unavailable: "Este conector se practica con los ejemplos y ejercicios de abajo." };
    const tName = { pres: "presente", past: "pasado", fut: "futuro" }[tense];
    if (type === "q" && sd.noQ) return { unavailable: c.forms.q };
    if (type === "neg" && sd.noNeg) return { unavailable: c.forms.neg };
    if (sd.noTense && sd.noTense[tense]) return { unavailable: sd.noTense[tense] };
    const notes = [];
    // "or": una sola parte con dos opciones
    if (c.id === "or") {
      const a = { subj: type === "q" ? "you" : "I", verb: "drink", comp: "coffee or tea in the morning" };
      const A = clausePart(a, tense, type);
      const full = capFirst(A.text) + (type === "q" ? "?" : ".");
      notes.push(type === "neg" ? "En negativo, <b>or</b> significa “ni”: no quiero café <b>ni</b> té." : type === "q" ? "Pregunta de opciones: se responde eligiendo una (Coffee, please), no con yes/no. La voz sube en la primera opción y baja en la última." : "<b>or</b> separa las opciones; el verbo se dice una sola vez.");
      const parts = []; A.parts.forEach((p) => { if (p[1] === "coffee or tea in the morning") parts.push(["what", "coffee"], ["link", "or"], ["what", "tea"], ["when", "in the morning"]); else parts.push(p); });
      return { full, short: contractAll(full), parts, notes };
    }
    const q = type === "q";
    let a = q ? youify(sd.a) : type === "neg" && sd.aNeg ? sd.aNeg : sd.a;
    let b = sd.b ? (q ? youify(sd.b) : sd.b) : null;
    const negOnB = type === "neg" && sd.negOn === "b";
    if (type === "neg" && sd.bNeg) b = sd.bNeg;
    const aTense = tense === "fut" && sd.aFut ? sd.aFut : tense;
    const bT = sd.bTense[tense] || tense;
    const A = clausePart(a, aTense, negOnB ? "aff" : type);
    let B;
    if (c.id === "to") B = { text: sd.b.purpose, parts: [["link", "to"], ["verb", "buy"], ["what", "some milk"]] };
    else if (c.id === "and") {
      // mismo sujeto: no se repite. En negativo se usa "or"; en pregunta y negativo, verbo base
      const vb = type === "aff" ? (tense === "past" ? G().verbs.find((v) => v[0] === b.verb)[1] : b.verb) : b.verb;
      B = { text: vb + (b.comp ? " " + b.comp : ""), parts: [["verb", vb], ["what", b.comp]] };
    } else B = clausePart(b, bT === "fut" ? "will" : bT, negOnB ? "neg" : "aff");
    let con = c.id === "and" && type === "neg" ? "or" : c.id === "then" ? "and then" : c.id === "that" ? "(that)" : c.id === "assoon" ? "as soon as" : c.id === "although" ? "although" : c.en.split(" ")[0];
    let full, parts;
    if (c.id === "to") { full = capFirst(A.text) + " " + B.text; parts = A.parts.concat(B.parts); }
    else if (sd.first) {
      full = capFirst(con) + " " + B.text + ", " + A.text; parts = [["link", capFirst(con)]].concat(B.parts, [["link", ","]], A.parts);
    } else {
      full = capFirst(A.text) + (["but", "so"].includes(c.id) ? ", " : " ") + con + " " + B.text; parts = A.parts.concat([["link", con]], B.parts);
    }
    full = full.replace(/\s+/g, " ").replace(" (that) ", " ") + (q ? "?" : ".");
    if (c.id === "that") parts = parts.map((p) => (p[1] === "(that)" ? ["link", "(that)"] : p));
    // ¿Por qué cambia así?
    const timeLike = ["when", "if", "before", "after", "while", "until", "assoon", "unless"].includes(c.id);
    if (tense === "pres") notes.push(`<b>Presente:</b> algo que pasa normalmente (hábito).${c.id === "if" ? " Las dos partes en presente: “cada vez que…”." : ""}`);
    if (tense === "past") notes.push(c.id === "while" ? "<b>Pasado:</b> la acción larga (la que va con <b>while</b>) va en pasado continuo: <b>was / were + -ing</b>." : "<b>Pasado:</b> las dos acciones ya pasaron, así que <b>las dos partes van en pasado</b>.");
    if (tense === "fut") notes.push(timeLike ? `<b>Futuro:</b> la parte principal lleva <b>will</b> ('ll), pero ⚠️ la parte con <b>${c.en.split(" / ")[0]}</b> va en <b>PRESENTE</b> (nunca “${c.en.split(" / ")[0]} I will…”). En español decimos “cuando llegue”; en inglés, presente.` : c.id === "so" ? "<b>Futuro:</b> la causa va en presente y la consecuencia con <b>going to</b> (un plan que decides por esa causa)." : c.id === "that" ? "<b>Futuro:</b> “I think” queda en presente; lo que crees que va a pasar va con <b>will</b>." : "<b>Futuro:</b> <b>will</b> ('ll) + verbo base.");
    if (type === "aff") notes.push(tense === "fut" ? "<b>Afirmativa:</b> sujeto + will + verbo." : "<b>Afirmativa:</b> sujeto + verbo, sin ayudante.");
    if (type === "neg") notes.push(c.id === "and" ? "<b>Negativa:</b> con dos acciones negadas, <b>and</b> se cambia por <b>or</b> (= ni). El sujeto se dice una vez y el segundo verbo va en forma base." : negOnB ? `<b>Negativa:</b> el “no” va en la parte que lo necesita, después de <b>${con}</b>. El conector no cambia.` : `<b>Negativa:</b> el “no” va en la parte principal (<b>${tense === "pres" ? (["he", "she", "it"].includes(a.subj) ? "doesn't" : "don't") : tense === "past" ? "didn't" : "won't"}</b> + verbo base). El conector y la otra parte no cambian.`);
    if (q) notes.push(`<b>Pregunta:</b> solo la parte principal se vuelve pregunta: el ayudante (<b>${tense === "pres" ? "do / does" : tense === "past" ? "did" : "will"}</b>) va antes del sujeto. La parte con <b>${con.replace(/[()]/g, "")}</b> se queda como afirmación.`);
    if (c.id === "and" && type === "aff") notes.push("Mismo sujeto en las dos acciones: <b>no se repite</b> (I cook dinner and <s>I</s> watch a movie). Repetirlo suena a aprendiz.");
    if (c.id === "that") notes.push("El <b>that</b> se puede quitar, y al hablar los nativos casi siempre lo quitan.");
    if (c.id === "until" && type === "neg") notes.push("<b>not … until</b> = no … hasta que: la acción (irte) pasa justo cuando pasa lo otro. Por eso aquí se usa <b>leave</b> (algo que pasa en un momento) y no wait.");
    let alt = "";
    if (sd.first) { alt = capFirst(A.text) + " " + con + " " + B.text + (q ? "?" : "."); notes.push(`<b>Comas:</b> si empiezas con <b>${con}</b>, va una coma entre las dos partes. Si el conector va en el medio, sin coma.`); }
    return { full, short: contractAll(full), parts, notes, alt: alt ? alt.replace(/\s+/g, " ") : "" };
  }
  // Mastery por conector y por tipo de capacidad: reconocer (rec), construir (prod), regla (rule), hablar (speak)
  function connStat(id) { S.mastery = S.mastery || {}; return (S.mastery[id] = S.mastery[id] || { rec: [0, 0], prod: [0, 0], rule: [0, 0], speak: [0, 0], last: null }); }
  function recordConn(id, kind, ok) {
    const st = connStat(id); st[kind][ok ? 0 : 1]++; st.last = today();
    const sk = kind === "rec" ? "grammar" : kind === "speak" ? "speaking" : "writing"; const k = S.skillStats[sk] || (S.skillStats[sk] = [0, 0]); k[ok ? 0 : 1]++;
    const dl = dayLog(); if (ok) dl.r = (dl.r || 0) + 1; else dl.w = (dl.w || 0) + 1; dl.connEx = (dl.connEx || 0) + 1;
  }
  function connLevel(id) {
    const st = (S.mastery || {})[id]; if (!st) return { label: "Nuevo", cls: "", pct: 0 };
    const r = ["rec", "prod", "rule", "speak"].reduce((n, k) => n + st[k][0], 0), w = ["rec", "prod", "rule", "speak"].reduce((n, k) => n + st[k][1], 0);
    const p = pct(r, w) || 0; const built = st.prod[0] + st.rule[0] + st.speak[0];
    if (r + w >= 6 && p >= 80 && built >= 3) return { label: "Dominado", cls: "good", pct: p };
    return { label: `Practicando · ${p}%`, cls: p < 60 ? "bad" : "mid", pct: p };
  }
  const connWord = (c) => c.en.split(" / ")[0].replace(/ \(.*\)$/, "");
  const normAns = (t) => String(t || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  function connList() {
    const fns = window.CONNECTOR_FNS; const lv = LEVELS.indexOf(currentLevel());
    const groups = {}; CN().forEach((c) => { (groups[c.fn] = groups[c.fn] || []).push(c); });
    const dom = CN().filter((c) => connLevel(c.id).label === "Dominado").length;
    return `<section class="card"><h2>¿Por qué los conectores son tan importantes?</h2>
        <p>Los conectores son el <b>pegamento</b> del inglés: unen ideas cortas en oraciones naturales. Cada uno tiene una <b>función</b> (sumar, contrastar, dar la razón…) y algunos <b>cambian las reglas de los tiempos</b>. Por ejemplo, con <i>when</i> o <i>if</i>, el futuro va en presente: <i>When I <b>get</b> home, I'll call you</i>.</p>
        <p class="muted">Cada conector te explica qué hace, dónde va, por qué, y cómo cambia la oración en presente, pasado y futuro, en afirmativa, negativa y pregunta.</p>
        <div class="row"><button class="btn primary" data-action="connPractice">🎯 Practicar conectores (8 ejercicios)</button><button class="btn" data-action="openCompress">🗜 Cómo hablan los nativos</button></div>
        <p class="muted small">Dominas <b>${dom} de ${CN().length}</b> conectores.</p></section>
      ${Object.entries(fns).filter(([k]) => groups[k]).map(([k, [ic, name]]) => `<section class="card"><h3 class="fn-h">${ic} ${esc(name)}</h3><div class="hub">${groups[k].map((c) => { const m = connLevel(c.id); const hard = LEVELS.indexOf(c.level) > lv + 1;
        return `<button class="hub-tile" data-action="openConn" data-id="${c.id}"><span class="conn-en">${esc(c.en)}</span><span><b>${esc(c.es)}</b><small>${c.level}${hard ? " · más adelante" : ""} · <span class="pill ${m.cls}">${esc(m.label)}</span></small></span></button>`; }).join("")}</div></section>`).join("")}`;
  }
  function connDetail(c) {
    const mx = (ctx.mx = ctx.mx && ctx.mx.id === c.id ? ctx.mx : { id: c.id, tense: "pres", type: "aff" });
    const r = connectorSentence(c, mx.tense, mx.type);
    const m = connLevel(c.id); const st = (S.mastery || {})[c.id];
    return `<section class="card"><button class="link" data-action="connBack">← Todos los conectores</button>
        <h2><span class="conn-en big">${esc(c.en)}</span> = ${esc(c.es)} <span class="pill ${m.cls}">${esc(m.label)}</span></h2>
        <p class="muted">${window.CONNECTOR_FNS[c.fn][0]} ${esc(window.CONNECTOR_FNS[c.fn][1])} · Nivel ${c.level}</p>
        <div class="an"><div class="an-row"><span>🎯</span><div><b>Qué hace:</b> ${c.what}</div></div>
          <div class="an-row"><span>📍</span><div><b>Dónde va:</b> ${c.where}</div></div>
          <div class="an-row"><span>💡</span><div><b>Por qué:</b> ${c.why}</div></div>
          <div class="an-row tip"><span>⏱</span><div><b>Con los tiempos:</b> ${c.tense}</div></div></div></section>
      ${!c.seed ? "" : `<section class="card"><h2>🔄 Mira cómo cambia la oración</h2><p class="muted">Elige el tiempo y el tipo de frase. La app arma la oración y te dice qué cambió y por qué.</p>
        <div class="seg">${TENSE3.map(([k, n]) => `<button class="${mx.tense === k ? "on" : ""}" data-action="mxSet" data-k="tense" data-v="${k}">${n}</button>`).join("")}</div>
        <div class="seg">${TYPE3.map(([k, n]) => `<button class="${mx.type === k ? "on" : ""}" data-action="mxSet" data-k="type" data-v="${k}">${n}</button>`).join("")}</div>
        ${r.unavailable ? `<div class="an-row tip"><span>ℹ️</span><div>${r.unavailable}</div></div>` : `<div class="result"><div class="big-sent"><button class="icon" data-action="say" data-text="${esc(r.short)}" aria-label="Escuchar">🔊</button> ${esc(r.full)}</div>
          ${r.short !== r.full ? `<p>🗣 <b>Al hablar:</b> ${esc(r.short)}</p>` : ""}
          ${chips(r.parts.filter((p) => p[1]))}
          <ul class="why-list">${r.notes.map((n) => `<li>${n}</li>`).join("")}</ul>
          ${r.alt ? `<p class="muted">También se puede decir: <b>${esc(r.alt)}</b> <button class="icon" data-action="say" data-text="${esc(contractAll(r.alt))}">🔊</button></p>` : ""}</div>`}
      </section>`}
      <section class="card"><h2>❌ ✅ ❓ En cada tipo de frase</h2>
        <div class="an"><div class="an-row"><span>❌</span><div><b>Negativa:</b> ${c.forms.neg}</div></div><div class="an-row"><span>❓</span><div><b>Pregunta:</b> ${c.forms.q}</div></div></div>
        <h3>Ejemplos reales</h3>${c.examples.map(([en, es]) => `<div class="starter"><button class="icon" data-action="say" data-text="${esc(en)}">🔊</button><div><b>${annotate(en)}</b><div class="muted">${esc(es)}</div></div></div>`).join("")}
        <h3>🇺🇸 Cómo lo dicen los nativos</h3><p>${c.native}</p>
        <h3>⚠️ Errores típicos</h3><div class="mistakes">${c.mistakes.map(([bad, good, why]) => `<div class="mk"><div class="bad-l">❌ ${esc(bad)}</div><div class="good-l">✅ ${esc(good)}</div><div class="muted">${esc(why)}</div></div>`).join("")}</div></section>
      <section class="card"><h2>💪 Ahora te toca a ti</h2><p>Practica solo <b>${esc(c.en)}</b>: elegir, unir oraciones, cambiar el tiempo y decirlo tú.</p>
        ${st ? `<p class="muted small">Tu registro: reconocer ${st.rec[0]}/${st.rec[0] + st.rec[1]} · construir ${st.prod[0]}/${st.prod[0] + st.prod[1]} · aplicar la regla ${st.rule[0]}/${st.rule[0] + st.rule[1]} · hablar ${st.speak[0]}/${st.speak[0] + st.speak[1]}</p>` : ""}
        <button class="btn primary big" data-action="connPractice" data-id="${c.id}">🎯 Practicar “${esc(c.en)}”</button></section>`;
  }
  // Ejercicios: elegir (reconocer), unir (construir), transformar (aplicar la regla), comprimir (nativo), hablar
  function connItems(onlyId) {
    const lv = LEVELS.indexOf(currentLevel());
    let pool = CN().filter((c) => (onlyId ? c.id === onlyId : LEVELS.indexOf(c.level) <= Math.max(1, lv + 1)));
    if (!onlyId) {
      const score = (c) => { const m = (S.mastery || {})[c.id]; if (!m) return 1; const r = ["rec", "prod", "rule", "speak"].reduce((n, k) => n + m[k][0], 0), w = ["rec", "prod", "rule", "speak"].reduce((n, k) => n + m[k][1], 0); return 2 - (r + 1) / (r + w + 2) - (m.last === today() ? 0.4 : 0); };
      pool = pool.map((c) => ({ c, s: score(c) + Math.random() * 0.6 })).sort((x, y) => y.s - x.s).map((x) => x.c).slice(0, 5);
    }
    const kinds = onlyId ? ["choose", "join", "transform", "choose", "speak", "join", "transform", "speak"] : ["choose", "join", "transform", "compress", "choose", "speak", "join", "transform"];
    return kinds.map((k, i) => {
      const c = pool[i % pool.length];
      if (k === "choose") { const [s, ans, dis, why] = c.choose[Math.floor(Math.random() * c.choose.length)]; return { k, c, s, ans, opts: shuffle([ans, ...dis]), why }; }
      if (k === "join") { const j = Math.floor(Math.random() * c.join.length); const [s1, s2, acc, es] = c.join[j]; const o = c.join[(j + 1) % c.join.length]; return { k, c, s1, s2, acc, es, ex: o !== c.join[j] ? o : null }; }
      if (k === "speak") { const [es, model] = c.speak[Math.floor(Math.random() * c.speak.length)]; return { k, c, es, model }; }
      if (k === "compress") { const cp = window.COMPRESS[Math.floor(Math.random() * window.COMPRESS.length)]; const j = Math.floor(Math.random() * cp.pairs.length); const [before, after] = cp.pairs[j]; const o = cp.pairs[(j + 1) % cp.pairs.length]; return { k, c, cp, before, after, ex: o !== cp.pairs[j] ? o : null }; }
      // transformar: de una forma a otra, generadas por el motor
      const opts = []; TENSE3.forEach(([t]) => TYPE3.forEach(([ty]) => { const r = connectorSentence(c, t, ty); if (!r.unavailable) opts.push({ t, ty, r }); }));
      if (opts.length < 2) { const [s, ans, dis, why] = c.choose[0]; return { k: "choose", c, s, ans, opts: shuffle([ans, ...dis]), why }; }
      const from = opts.find((o) => o.t === "pres" && o.ty === "aff") || opts[0];
      const others = opts.filter((o) => o !== from); const to = others[Math.floor(Math.random() * others.length)];
      return { k: "transform", c, from, to };
    });
  }
  // 👀 Ejemplo resuelto antes del ejercicio: primero te muestra cómo se hace, después lo haces tú
  const cpNice = (t) => { t = String(t || "").replace(/\bi\b/g, "I").replace(/\bi'(m|ll|ve|d)\b/g, "I'$1"); return t.charAt(0).toUpperCase() + t.slice(1) + (/[.?!]$/.test(t) ? "" : "."); };
  function cpHow(title, from, to, note) {
    return `<div class="cp-how"><div class="cp-how-t">👀 Mira cómo se hace</div><p>${title}</p>
      ${from.length ? `<div class="cp-how-ex">${from.map((x) => `<div>📘 ${annotate(x, true)}</div>`).join("")}<div class="cp-arrow">⬇️</div>
        <div>🇺🇸 <b>${annotate(to, true)}</b> <button class="icon" data-action="say" data-text="${esc(to)}">🔊</button></div></div>` : ""}
      ${note ? `<p class="muted small">${note}</p>` : ""}</div>`;
  }
  const nice = (x) => prettyAns(normAns(x)).replace(/\.$/, "");
  // Une: muestra el conector como un "bloque" que se mueve, con los dos órdenes posibles y la coma.
  function joinParts(c, s1, s2, accs) {
    const w = normAns(connWord(c)); const n1 = normAns(s1), n2 = normAns(s2);
    return (accs || []).map((a) => {
      const na = normAns(a);
      if (na.startsWith(w + " ")) {
        const rest = na.slice(w.length + 1); const glued = rest.startsWith(n1) ? n1 : rest.startsWith(n2) ? n2 : null;
        if (glued) return { start: true, glued, other: glued === n1 ? n2 : n1, text: nice(w + " " + glued) + ", " + lowerFirst(nice(rest.slice(glued.length).trim())) + "." };
      }
      const k = na.indexOf(" " + w + " ");
      if (k > 0) { const glued = na.slice(k + w.length + 2); return { start: false, glued, other: na.slice(0, k), text: prettyAns(na) }; }
      return { start: false, glued: "", other: "", text: prettyAns(na) };
    });
  }
  function joinHow(it) {
    const c = it.c, w = connWord(c);
    const src = it.ex || [it.s1, it.s2, it.acc, it.es];
    const parts = joinParts(c, src[0], src[1], src[2]);
    const mid = parts.find((p) => !p.start), st = parts.find((p) => p.start);
    const g = (mid || st || {}).glued;
    const gs = [src[0], src[1]].find((x) => normAns(x) === g) || [src[0], src[1]].find((x) => g && normAns(x).endsWith(" " + g));
    const dropped = gs && normAns(gs) !== g ? gs.split(" ")[0] : "";
    return `<div class="cp-how"><div class="cp-how-t">👀 Así se hace · <b>${esc(w)}</b> = ${esc(c.es)}</div>
      <div class="cp-how-ex"><div>1️⃣ ${annotate(src[0], true)}</div><div>2️⃣ ${annotate(src[1], true)}</div></div>
      ${g ? `<p>🧱 <b>${esc(w)}</b> se pega a una oración y forman un bloque: <span class="cp-block"><span class="kc">${esc(w)}</span> ${esc(lowerFirst(nice(g)))}</span></p>` : ""}
      ${dropped ? `<p class="muted small">✂️ Es la misma persona, así que <b>${esc(dropped)}</b> se dice una sola vez.</p>` : ""}
      <div class="cp-how-ex">
        ${mid ? `<div>🇺🇸 <b>${annotate(mid.text, true)}</b> <button class="icon" data-action="say" data-text="${esc(mid.text)}">🔊</button></div>` : ""}
        ${st ? `<div>🇺🇸 <b>${annotate(st.text, true)}</b> <button class="icon" data-action="say" data-text="${esc(st.text)}">🔊</button> <span class="muted small">(bloque primero = con coma)</span></div>` : ""}
      </div>
    </div>`;
  }
  function joinSteps(it) {
    const parts = joinParts(it.c, it.s1, it.s2, it.acc); const p = parts.find((x) => !x.start) || parts[0];
    if (!p || !p.glued) return "";
    const gs = [it.s1, it.s2].find((x) => normAns(x) === p.glued) || [it.s1, it.s2].find((x) => normAns(x).endsWith(" " + p.glued)) || nice(p.glued);
    const os = [it.s1, it.s2].find((x) => x !== gs) || nice(p.other);
    const w = connWord(it.c); const both = parts.some((x) => x.start) && parts.some((x) => !x.start);
    return `<details class="cp-how-d"><summary>🆘 Ayúdame paso a paso con esta</summary>
      <ol class="why-list">
        <li><b>${esc(w)}</b> significa <b>${esc(it.c.es)}</b>.</li>
        <li>¿Cuál de las dos oraciones va con <b>${esc(w)}</b>? → <i>“${esc(gs.replace(/\.$/, ""))}”</i>. Ese es tu bloque: <b>${esc(w)} ${esc(lowerFirst(nice(p.glued)))}</b>.${normAns(gs) !== p.glued ? ` (Sin repetir <b>${esc(gs.split(" ")[0])}</b>, porque es la misma persona.)` : ""}</li>
        <li>La otra oración, <i>“${esc(os.replace(/\.$/, ""))}”</i>, queda igual.</li>
        <li>${both ? "Pon el bloque <b>al final</b> (sin coma) o <b>al principio</b> (con coma). Las dos están bien." : "Pon el bloque <b>después</b> de la otra oración."}</li>
      </ol></details>`;
  }
  function connPracticeView() {
    const P = ctx.cp; const head = `<div class="row between"><b>🎯 Práctica de conectores${P.only ? ": " + esc(CN().find((x) => x.id === P.only).en) : ""}</b><button class="link small" data-action="connQuit">Salir</button></div>
      <div class="kq-dots">${P.items.map((_, j) => `<span class="${j < P.i ? "d" : j === P.i ? "n" : ""}"></span>`).join("")}</div>`;
    if (P.i >= P.items.length) {
      const ok = P.res.filter((x) => x).length;
      return `<section class="card">${head}<h2>Resultado: ${ok} de ${P.items.length}</h2><p class="muted">Lo que fallaste quedó en tus tarjetas, con la explicación, para repasarlo.</p><button class="btn primary big" data-action="connEnd">Terminar</button></section>`;
    }
    const it = P.items[P.i]; const fb = P.fb;
    const kindName = { choose: "Elige el conector · <i>reconocer</i>", join: "Une las dos oraciones · <i>construir</i>", transform: "Cambia la oración · <i>aplicar la regla</i>", compress: "Dilo como un nativo · <i>comprimir</i>", speak: "Dilo tú · <i>hablar</i>" }[it.k];
    let body = "";
    if (it.k === "choose") body = `<p class="q big-q">${esc(it.s).replace("___", "<span class='blank'>___</span>")}</p>
      <div class="options">${it.opts.map((o) => `<button class="opt ${fb ? (o === it.ans ? "right" : o === fb.pick ? "wrong" : "") : ""}" ${fb ? "disabled" : ""} data-action="cpChoose" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
    else if (it.k === "join") body = `${!fb ? joinHow(it) : ""}
      <p><b>👉 Ahora tú:</b> une estas dos en una sola oración usando <b>${esc(connWord(it.c))}</b> (${esc(it.c.es)}).</p>
      <div class="join-pair"><div>1️⃣ ${annotate(it.s1, true)}</div><div>2️⃣ ${annotate(it.s2, true)}</div></div><p class="muted">Significa: ${esc(it.es)}</p>
      ${!fb ? joinSteps(it) : ""}`;
    else if (it.k === "transform") body = `<p class="muted">Esta oración está en <b>${TENSE3.find((x) => x[0] === it.from.t)[1]} · ${TYPE3.find((x) => x[0] === it.from.ty)[1]}</b>:</p>
      <div class="big-sent"><button class="icon" data-action="say" data-text="${esc(it.from.r.short)}">🔊</button> ${annotate(it.from.r.full, true)}</div>
      ${!fb ? `<details class="cp-how-d"><summary>💡 ¿Cómo se hace? (recuérdame la regla)</summary><p>${it.c.tense}</p><p>❌ <b>Negativa:</b> ${it.c.forms.neg}</p><p>❓ <b>Pregunta:</b> ${it.c.forms.q}</p></details>` : ""}
      <p>👉 Cámbiala a: <b class="pill">${TENSE3.find((x) => x[0] === it.to.t)[1]}</b> <b class="pill">${TYPE3.find((x) => x[0] === it.to.ty)[1]}</b></p>`;
    else if (it.k === "compress") body = `${!fb ? cpHow(`<b>${esc(it.cp.title)}:</b> ${esc(it.cp.why)}`, it.ex ? [it.ex[0]] : [], it.ex ? it.ex[1] : "", "") : ""}
      <p><b>👉 Ahora tú:</b> haz lo mismo con esta frase “de libro”. Escríbela como la diría un nativo de EE. UU. al hablar.</p>
      <div class="big-sent"><button class="icon" data-action="say" data-text="${esc(it.before)}">🔊</button> 📘 ${annotate(it.before, true)}</div>
      <p class="muted small">👆 Toca cualquier palabra para ver qué significa.</p>`;
    else body = `<p class="q big-q">🇪🇸 ${esc(it.es)}</p><p class="muted">Dilo <b>en voz alta</b> en inglés usando <b>${esc(connWord(it.c))}</b>, y luego escríbelo o díctalo con el 🎤 del teclado.</p>`;
    const needsText = it.k !== "choose";
    return `<section class="card cp">${head}<p class="cp-kind">${kindName}</p>${body}
      ${needsText && !fb ? `<form data-form="cpAnswer" class="cp-form"><textarea name="t" rows="2" autocomplete="off" autocapitalize="sentences" placeholder="Escribe en inglés (o dicta con el 🎤 del teclado)"></textarea><button class="btn primary">Comprobar</button></form>
        <button class="link small" data-action="cpSkip">No sé: muéstrame la respuesta</button>` : ""}
      ${fb ? `<div class="kq-fb ${fb.ok ? "ok" : fb.close ? "mid" : "no"}"><b>${fb.ok ? "✅ ¡Correcto!" : fb.close ? "🟡 Casi." : "❌ Revisa la respuesta:"}</b>
        ${fb.yours ? `<div>Tú: “${esc(fb.yours)}”</div>` : ""}<div class="kq-better"><button class="icon" data-action="say" data-text="${esc(fb.correct)}">🔊</button> 🇺🇸 <b>${annotate(fb.correct, true)}</b></div>
        <p class="muted small">👆 Toca cualquier palabra para ver qué significa y por qué va ahí.</p>
        <div class="kq-why">${fb.why}</div></div>
        <button class="btn primary big" data-action="cpNext">${P.i + 1 < P.items.length ? "Siguiente →" : "Ver resultado"}</button>` : ""}
    </section>`;
  }
  function cpCheck(text) {
    const P = ctx.cp; const it = P.items[P.i]; const t = (text || "").trim(); const n = normAns(t);
    let ok = false, close = false, correct = "", why = "", kind = "prod";
    if (it.k === "join") { ok = it.acc.some((a) => normAns(a) === n); close = !ok && it.acc.some((a) => similarity(a, t) >= 80); correct = prettyAns(it.acc[0]); why = it.c.where; kind = "prod"; }
    else if (it.k === "transform") { const tgt = it.to.r; ok = [tgt.full, tgt.short, tgt.alt, contractAll(tgt.alt || "")].filter(Boolean).some((x) => normAns(x) === n); close = !ok && similarity(tgt.full, t) >= 80; correct = tgt.short; why = "<ul class='why-list'>" + tgt.notes.map((x) => `<li>${x}</li>`).join("") + "</ul>"; kind = "rule"; }
    else if (it.k === "compress") { const alts = it.after.split(" / "); ok = alts.some((a) => normAns(a) === n || normAns(a.split(" — ").pop()) === n); close = !ok && alts.some((a) => similarity(a, t) >= 75); correct = it.after; why = `<b>${esc(it.cp.title)}:</b> ${esc(it.cp.why)} <span class="muted">(${esc(it.cp.use)})</span>`; kind = "prod"; }
    else if (it.k === "speak") { const sim = similarity(it.model, t); const word = connWord(it.c).toLowerCase(); const has = normAns(t).includes(normAns(word)) || (it.c.id === "that" && sim >= 70) || sim >= 85; ok = has && sim >= 55 && words(t).length >= 4; close = !ok && has && words(t).length >= 3; correct = it.model; why = ok ? `¡Bien! Usaste <b>${esc(word)}</b>. Compara con la versión modelo y repítela en voz alta.` : has ? "Usaste el conector, pero revisa el resto de la oración comparándola con el modelo." : `Te faltó usar <b>${esc(word)}</b>. Repite la versión modelo en voz alta.`; kind = "speak"; dayLog().speakingWords += words(t).length; }
    P.fb = { ok, close, yours: t, correct, why }; P.res.push(ok); sfx(ok);
    recordConn(it.c.id, kind, ok);
    if (!ok) addCard("conn", correct, `🔗 ${it.c.en.split(" / ")[0]} (${it.c.es})${it.es ? ": " + it.es : ""}`, it.k === "transform" ? `Cámbiala a ${TENSE3.find((x) => x[0] === it.to.t)[1]} ${TYPE3.find((x) => x[0] === it.to.ty)[1]}` : "🔗 Práctica de conectores");
    save(); rerenderKeepScroll(); speakAfter(correct);
  }
  const prettyAns = (a) => { let s = a.replace(/\bi\b/g, "I").replace(/\bim\b/g, "I'm").replace(/\bill\b/g, "I'll").replace(/\bdont\b/g, "don't").replace(/\bdidnt\b/g, "didn't").replace(/\bits\b/g, "it's").replace(/\bwell\b(?= (stay|be))/g, "we'll").replace(/\byoure\b/g, "you're").replace(/\bcali\b/g, "Cali").replace(/\bmiami\b/g, "Miami"); return s.charAt(0).toUpperCase() + s.slice(1) + "."; };
  function compressPage() {
    return `<section class="card"><button class="link" data-action="connBack">← Conectores</button><h2>🗜 Cómo hablan los nativos: oraciones comprimidas</h2>
      <p>Lo que más escuchas con nativos no es la oración “de libro”, sino su versión <b>comprimida</b>: palabras unidas, palabras que se quitan y respuestas cortas. Aquí ves cada regla, <b>por qué</b> se hace y <b>cuándo</b> está bien usarla.</p></section>
      ${window.COMPRESS.map((cp) => `<section class="card"><h3>${esc(cp.title)}</h3><p>${esc(cp.why)}</p>
        ${cp.pairs.map(([b, a]) => `<div class="cmp"><div class="nlearner">📘 ${esc(b)}</div><div class="nnative"><button class="icon" data-action="say" data-text="${esc(a.split(" / ")[0])}">🔊</button> 🇺🇸 <b>${esc(a)}</b></div></div>`).join("")}
        <p class="muted small">✔ ${esc(cp.use)}</p></section>`).join("")}
      <section class="card"><button class="btn primary big" data-action="connPractice">🎯 Practicar (incluye ejercicios de comprimir)</button></section>`;
  }
  function connPage() {
    if (window.__EC_TEST) { window.__EC_TEST.ctx = ctx; window.__EC_TEST.wordMap = wordMap; window.__EC_TEST.wordRules = wordRules; }
    if (ctx.cp) return connPracticeView();
    if (ctx.compress) return compressPage();
    if (ctx.conn) { const c = CN().find((x) => x.id === ctx.conn); if (c) return connDetail(c); }
    return connList();
  }

  // ───────────────────────── 🎮 Juegos multisensoriales: imagen · sonido · escritura · emparejar ─────────────────────────
  const GAMES = [["img", "🖼", "Mira y elige", "Ves la imagen y eliges la palabra en inglés"], ["sound", "👂", "Escucha y toca", "Oyes la palabra y tocas la imagen correcta"], ["spell", "⌨️", "Escucha y escribe", "Oyes la palabra y la escribes (ortografía)"], ["match", "🧩", "Empareja", "Une cada palabra con su imagen"]];
  function picPool(cat) {
    const all = window.PICS || []; const seen = new Set();
    return (cat === "mix" ? all : all.filter((x) => x[3] === cat)).filter((x) => (seen.has(x[0]) ? false : seen.add(x[0])));
  }
  function startGame(mode, cat) {
    const pool = picPool(cat);
    if (mode === "match") {
      const items = shuffle(pool).slice(0, 6);
      ctx.game = { mode, cat, items, right: shuffle(items.map((x) => x[0])), done: [], sel: null, miss: 0, missed: [] };
    } else {
      const items = shuffle(pool).slice(0, 8).map((it) => ({ it, opts: shuffle([it, ...shuffle(pool.filter((x) => x[0] !== it[0] && x[2] !== it[2])).slice(0, 3)]) }));
      ctx.game = { mode, cat, items, i: 0, ok: 0, pick: null, missed: [], typed: "" };
      if (mode !== "img") setTimeout(() => speak(items[0].it[0]), 150);
    }
  }
  function gamesPage() {
    const g = ctx.game;
    if (!g) {
      const cat = ctx.gcat || "food";
      return `<section class="card"><h2>¿Por qué jugar?</h2><p>Recuerdas mucho mejor una palabra cuando la <b>ves</b> (imagen), la <b>oyes</b> (sonido), la <b>escribes</b> y la <b>dices</b>. Cada juego entrena un sentido distinto.</p></section>
        <section class="card"><h2>1. Elige un tema</h2><div class="row">${Object.entries(window.PIC_CATS).map(([k, n]) => `<button class="chip-btn ${cat === k ? "" : "ghost"}" data-action="gcat" data-c="${k}">${n}</button>`).join("")}<button class="chip-btn ${cat === "mix" ? "" : "ghost"}" data-action="gcat" data-c="mix">🎲 Mezcla</button></div>
          <div class="pic-preview">${picPool(cat).slice(0, 12).map((x) => `<button class="pic-mini" data-action="say" data-text="${esc(x[0])}" title="${esc(x[0])}">${x[2]}</button>`).join("")}</div>
          <p class="muted small">Toca una imagen para escuchar la palabra.</p></section>
        <section class="card"><h2>2. Elige el juego</h2><div class="hub">${GAMES.map(([k, i, t, d]) => `<button class="hub-tile" data-action="gameStart" data-m="${k}"><span class="hub-i">${i}</span><span><b>${t}</b><small>${d}</small></span></button>`).join("")}</div></section>`;
    }
    const title = GAMES.find((x) => x[0] === g.mode);
    const head = `<div class="row between"><b>${title[1]} ${title[2]}</b><button class="link small" data-action="gameQuit">Salir</button></div>`;
    if (g.mode === "match") {
      const done = g.done.length === g.items.length;
      return `<section class="card game">${head}<p class="muted">Toca una imagen y luego su palabra. Escucharás cada palabra.</p>
        <div class="match"><div class="mcol">${g.items.map((x) => `<button class="mcard pic ${g.done.includes(x[0]) ? "ok" : g.sel === x[0] ? "sel" : ""}" data-action="mPick" data-w="${esc(x[0])}" ${g.done.includes(x[0]) ? "disabled" : ""}>${x[2]}</button>`).join("")}</div>
        <div class="mcol">${g.right.map((w) => `<button class="mcard ${g.done.includes(w) ? "ok" : ""}" data-action="mWord" data-w="${esc(w)}" ${g.done.includes(w) ? "disabled" : ""}>${esc(w)}</button>`).join("")}</div></div>
        ${done ? `<div class="tq done"><b>🧩 ¡Completo! Errores: ${g.miss}</b></div><button class="btn primary big" data-action="gameEnd">Terminar</button>` : ""}</section>`;
    }
    if (g.i >= g.items.length) return `<section class="card game">${head}<div class="tq done"><b>Resultado: ${g.ok} de ${g.items.length}</b></div><button class="btn primary big" data-action="gameEnd">Terminar</button></section>`;
    const { it, opts } = g.items[g.i];
    const fb = g.pick ? `<div class="g-fb ${g.pickOk ? "ok" : "no"}">${g.pickOk ? "✅ ¡Correcto!" : "❌ Era:"} <span class="big-pic">${it[2]}</span> <b>${esc(it[0])}</b> = ${esc(it[1])} <button class="icon" data-action="say" data-text="${esc(it[0])}">🔊</button></div>
      <button class="btn primary big" data-action="gNext">${g.i + 1 < g.items.length ? "Siguiente →" : "Ver resultado"}</button>` : "";
    let body = "";
    if (g.mode === "img") body = `<div class="g-pic">${it[2]}</div><p class="center muted">¿Cómo se dice en inglés?</p>
      <div class="options">${opts.map((o) => `<button class="opt ${g.pick ? (o[0] === it[0] ? "right" : o[0] === g.pick ? "wrong" : "") : ""}" ${g.pick ? "disabled" : ""} data-action="gAns" data-v="${esc(o[0])}">${esc(o[0])}</button>`).join("")}</div>`;
    else if (g.mode === "sound") body = `<div class="center"><button class="btn big-sound" data-action="say" data-text="${esc(it[0])}">🔊 Escuchar otra vez</button></div><p class="center muted">Toca la imagen de la palabra que oíste</p>
      <div class="pic-opts">${opts.map((o) => `<button class="pic-opt ${g.pick ? (o[0] === it[0] ? "right" : o[0] === g.pick ? "wrong" : "") : ""}" ${g.pick ? "disabled" : ""} data-action="gAns" data-v="${esc(o[0])}">${o[2]}</button>`).join("")}</div>`;
    else body = `<div class="g-pic small-pic">${it[2]}</div><div class="center"><button class="btn" data-action="say" data-text="${esc(it[0])}">🔊 Escuchar</button> <button class="btn" data-action="saySlow" data-text="${esc(it[0])}">🐢 Lento</button></div>
      <p class="center muted">Escribe la palabra en inglés (${it[0].length} letras): <b class="hint-letters">${it[0].split("").map((c) => (c === " " ? "&nbsp;&nbsp;" : "_")).join(" ")}</b></p>
      ${g.pick ? "" : `<form data-form="gSpell" class="row"><input name="t" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Escribe aquí"><button class="btn primary">Comprobar</button></form>`}`;
    return `<section class="card game">${head}<div class="kq-dots">${g.items.map((_, j) => `<span class="${j < g.i ? "d" : j === g.i ? "n" : ""}"></span>`).join("")}</div>${body}${fb}</section>`;
  }
  function gameAnswer(ok, picked) {
    const g = ctx.game; const it = g.items[g.i].it;
    g.pick = picked || "x"; g.pickOk = ok; if (ok) g.ok++; else g.missed.push(it); sfx(ok);
    record(curUnit().id, "vocab", ok); speakAfter(it[0]); save(); rerenderKeepScroll();
  }
  function endGame() {
    const g = ctx.game; const xpBefore = dayXP(S.log[today()]);
    g.missed.forEach((x) => addCard("topic", x[0], x[2] + " " + x[1], "🎮 " + window.PIC_CATS[x[3]]));
    const total = g.items.length; const ok = g.mode === "match" ? Math.max(0, total - g.miss) : g.ok;
    const lg = dayLog(); lg.games = (lg.games || 0) + 1; touchStreak(); save();
    ctx.game = null; render();
    celebrate({ icon: "🎮", title: "¡Juego terminado!", sub: `${ok} de ${total} a la primera.${g.missed.length ? " Las que fallaste quedaron en tus tarjetas, con su imagen." : ""}`, xpBefore, closeLabel: "Jugar otro" });
  }
  // ───────────────────────── 📖 Lecturas cortas ilustradas ─────────────────────────
  function readingPage() {
    const R = window.READINGS || [];
    if (!ctx.reading) {
      return `<section class="card"><p>Leer y escuchar al mismo tiempo une la palabra escrita con su sonido. Lee cada historia mientras la escuchas, toca los verbos para entenderlos y responde las preguntas.</p>
        <div class="hub">${R.map((r) => `<button class="hub-tile" data-action="openRead" data-id="${r.id}"><span class="hub-i">${r.icon}</span><span><b>${esc(r.title)}</b><small>${esc(r.es)} · ${r.level} · ${esc(r.focus)}${(S.reads || {})[r.id] ? " · ✅" : ""}</small></span></button>`).join("")}</div></section>`;
    }
    const r = R.find((x) => x.id === ctx.reading); const st = (ctx.rd = ctx.rd && ctx.rd.id === r.id ? ctx.rd : { id: r.id, es: false, open: {}, quiz: {} });
    const answered = Object.keys(st.quiz).length;
    return `<section class="card"><button class="link" data-action="readBack">← Todas las lecturas</button>
      <h2>${r.icon} ${esc(r.title)} <span class="muted">(${esc(r.es)})</span></h2><p class="muted">Nivel ${r.level} · Practicas: <b>${esc(r.focus)}</b></p>
      <div class="row"><button class="btn primary" data-action="readAll">▶ Escuchar toda la historia</button><button class="btn" data-action="readSlow">🐢 Lento</button><button class="btn small" data-action="readEs">${st.es ? "Ocultar traducción" : "🇪🇸 Ver traducción"}</button></div>
      <div class="reading">${r.lines.map(([en, es], i) => `<div class="rline"><button class="icon" data-action="say" data-text="${esc(en)}" aria-label="Escuchar">🔊</button><div><span>${annotate(en)}</span>${st.es || st.open[i] ? `<div class="muted">${esc(es)}</div>` : `<button class="link small" data-action="readLine" data-i="${i}">¿qué significa?</button>`}</div></div>`).join("")}</div>
      <p class="muted small">Toca los <span class="vw demo">verbos subrayados</span> para ver su forma y por qué van así.</p></section>
      <section class="card"><h2>¿Entendiste?</h2>
      ${r.quiz.map(([q, opts, a], qi) => { const pk = st.quiz[qi]; return `<div class="qblock"><div class="q">${qi + 1}. ${annotate(q)}</div><div class="options">${opts.map((o, oi) => `<button class="opt ${pk != null ? (oi === a ? "right" : oi === pk ? "wrong" : "") : ""}" ${pk != null ? "disabled" : ""} data-action="readQ" data-q="${qi}" data-o="${oi}">${esc(o)}</button>`).join("")}</div></div>`; }).join("")}
      ${answered === r.quiz.length ? `<button class="btn primary big" data-action="readDone">Terminar lectura ✔</button>` : ""}</section>`;
  }

  // 📖 Verbos: lista, búsqueda y ficha con las 5 formas + ejemplos en todos los tiempos
  function verbsPage() {
    if (ctx.verb) {
      const v = G().verbs.find((x) => x[0] === ctx.verb);
      const [base, past, pp, es, comp] = v;
      const ex = (o) => conjugate(Object.assign({ verb: base, comp, wh: "" }, o));
      const meta = (window.verbMeta && window.verbMeta(base)) || {}, ES = (window.verbES && window.verbES(base)) || {};
      const I = meta.it ? "it" : "I", Y = meta.it ? "it" : "you";
      const lines = [
        ["pres", meta.it ? "Presente" : "Presente (I / you / we / they)", ex({ subj: I, tense: "pres", type: "aff" }), meta.it ? "Con it lleva -s" : "Hábitos y rutinas"],
        ["she", "Presente (he / she / it)", ex({ subj: "she", tense: "pres", type: "aff" }), "Con he / she / it lleva -s"],
        ["neg", "Presente negativo", ex({ subj: I, tense: "pres", type: "neg" }), "don't / doesn't + base"],
        ["q", "Pregunta en presente", ex({ subj: Y, tense: "pres", type: "q" }), "Do / Does + sujeto + base"],
        ["cont", "Ahora mismo (continuo)", ex({ subj: I, tense: "cont", type: "aff" }), "am / is / are + -ing"],
        ["past", "Pasado", ex({ subj: I, tense: "past", type: "aff" }), "Acción terminada"],
        ["pastneg", "Pasado negativo", ex({ subj: I, tense: "past", type: "neg" }), "didn't + base"],
        ["pastq", "Pregunta en pasado", ex({ subj: Y, tense: "past", type: "q" }), "Did + sujeto + base"],
        ["goingto", "Futuro (plan)", ex({ subj: I, tense: "goingto", type: "aff" }), "am / is / are going to + base"],
        ["will", "Futuro (decisión / promesa)", ex({ subj: I, tense: "will", type: "aff" }), "will + base"],
        ["perf", "Experiencia (presente perfecto)", ex({ subj: I, tense: "perf", type: "aff" }), "have / has + participio"],
        ["can", "Puedo", ex({ subj: I, tense: "can", type: "aff" }), "can + base"]
      ].filter(([k]) => !(base === "be" && k === "cont") && !(meta.it && k === "she") && !(STATIVE_CAN.has(base) && k === "can"));
      const plain = (r) => esc(r.short || r.full);
      return `<section class="card"><button class="link" data-action="verbBack">← Todos los verbos</button>
        <h2><button class="icon" data-action="say" data-text="${esc(base)}">🔊</button> ${esc(base)} <span class="muted">= ${esc(es)}</span></h2>
        ${formsRow(base, "")}${formsMeaningHTML(base, true)}
        <p class="muted">${past.endsWith("ed") || past === base + "d" ? "✅ Verbo <b>regular</b>: el pasado se forma con -ed." : "⚠️ Verbo <b>irregular</b>: el pasado y el participio se aprenden de memoria."}</p></section>
        <section class="card"><h2>Cómo se usa en cada tiempo</h2>
        <p class="muted small">💪 Primero intenta entender la frase tú sola. Si no la entiendes, toca <b>👆 Ver en español</b>.</p>
        ${lines.map(([k, n, r, why]) => k === "cont" && meta.st ? `<div class="vex stative"><small>${esc(n)} · <span class="muted">${esc(why)}</span></small>
          <div>❌ <s>${esc(r.full)}</s> → ✅ <button class="icon" data-action="say" data-text="${esc(ex({ subj: I, tense: "pres", type: "aff" }).full)}">🔊</button> <b>${esc(ex({ subj: I, tense: "pres", type: "aff" }).full)}</b></div>
          <div class="small">⚠️ <b>${esc(base)}</b> es un verbo de <b>estado</b> (gustos, deseos, saber, tener, entender). Estos verbos casi nunca van en -ing, aunque hables de ahora mismo: se dice <i>${esc(ex({ subj: I, tense: "pres", type: "aff" }).full.replace(/\.$/, ""))}</i>, no <i>${esc(r.full.replace(/\.$/, ""))}</i>.</div>
          ${ES.pres ? `<button class="reveal" data-action="reveal">👆 Ver en español</button><span class="es" hidden>${esc(ES.pres)}</span>` : ""}</div>`
          : `<div class="vex"><small>${esc(n)} · <span class="muted">${esc(why)}</span></small>
          <div><button class="icon" data-action="say" data-text="${plain(r)}">🔊</button> <b>${esc(r.full)}</b>${r.short ? ` <span class="muted">(al hablar: ${esc(r.short)})</span>` : ""}</div>
          ${ES[k] ? `<button class="reveal" data-action="reveal">👆 Ver en español</button><span class="es" hidden>${esc(ES[k])}</span>` : ""}</div>`).join("")}
        <div class="row"><button class="btn small" data-action="verbCard" data-v="${esc(base)}">➕ Guardar en mis tarjetas</button>
        <button class="btn small" data-action="verbConj" data-v="${esc(base)}">🔧 Practicarlo en el conjugador</button></div></section>`;
    }
    const cat = ctx.vcat || "top";
    const cats = G().verbCats;
    const list = G().verbs.filter((v) => cat === "all" || v[5] === cat);
    return `<section class="card"><h2>🧩 Las 5 formas de un verbo</h2>
        <p>Cada verbo cambia de forma según la frase. Con <b>dance</b> (bailar):</p>
        ${formsRow("dance", "")}
        <div class="five">
          <div><b>dance</b> — forma base: con I / you / we / they, después de <i>to</i>, <i>can</i>, <i>will</i>, <i>don't</i>, <i>did</i>. <i>I dance. I want to dance.</i></div>
          <div><b>dances</b> — presente con he / she / it. <i>She dances every Friday.</i></div>
          <div><b>dancing</b> — después de am / is / are (está pasando), de like / love / enjoy, o como actividad. <i>I'm dancing. I love dancing.</i></div>
          <div><b>danced</b> — pasado: acción terminada. <i>We danced all night.</i></div>
          <div><b>danced</b> — participio: después de have / has. <i>I've never danced salsa.</i></div>
        </div></section>
      <section class="card"><input id="verbSearch" type="search" placeholder="Buscar un verbo en inglés o en español…" autocomplete="off">
        <div class="row">${Object.entries(cats).map(([k, n]) => `<button class="chip-btn ${cat === k ? "" : "ghost"}" data-action="vcat" data-c="${k}">${n}</button>`).join("")}<button class="chip-btn ${cat === "all" ? "" : "ghost"}" data-action="vcat" data-c="all">Todos (${G().verbs.length})</button></div>
        <div class="vlist">${list.map(([b, pa, pp, es]) => `<button class="vitem" data-action="openVerb" data-v="${esc(b)}" data-search="${esc((b + " " + pa + " " + pp + " " + es).toLowerCase())}"><b>${esc(b)}</b><span class="muted">${esc(es)}</span><small>${esc(b)} · ${esc(pa)} · ${esc(pp)}</small></button>`).join("")}</div></section>`;
  }
  // 🗂 Vocabulario por temas
  function vocabPage() {
    const V = window.VOCAB || [];
    if (ctx.topic) {
      const t = V.find((x) => x.id === ctx.topic);
      const q = ctx.vq && ctx.vq.topic === t.id ? ctx.vq : null;
      return `<section class="card"><button class="link" data-action="topicBack">← Todos los temas</button>
        <h2>${t.icon} ${esc(t.title)} <span class="muted">(${t.words.length})</span></h2>
        <div class="row"><button class="btn small primary" data-action="topicQuiz" data-id="${t.id}">🎯 Practicar este tema</button><button class="btn small" data-action="topicCards" data-id="${t.id}">➕ Pasar todo a mis tarjetas</button></div>
        ${q ? topicQuizHTML(q) : ""}
        <div class="vocab">${t.words.map(([en, es, ex]) => `<div class="v"><div><b>${esc(en)}</b> <span class="muted">— ${esc(es)}</span><div class="ex">${annotate(ex)}</div></div>
          <button class="icon" data-action="say" data-text="${esc(en.split(" / ")[0] + ". " + ex)}" aria-label="Escuchar">🔊</button></div>`).join("")}</div></section>`;
    }
    const total = V.reduce((n, t) => n + t.words.length, 0);
    return `<section class="card"><p>${total} palabras y expresiones de uso diario en EE. UU., organizadas por tema. Toca un tema para estudiarlo, escucharlo y practicarlo.</p>
      <div class="hub">${V.map((t) => { const inCards = t.words.filter(([en]) => S.cards["topic:" + en.toLowerCase().replace(/[^a-z0-9' ]/g, "").slice(0, 60)]).length;
        return `<button class="hub-tile" data-action="openTopic" data-id="${t.id}"><span class="hub-i">${t.icon}</span><span><b>${esc(t.title)}</b><small>${t.words.length} palabras${inCards ? ` · ${inCards} en tus tarjetas` : ""}</small></span></button>`; }).join("")}</div></section>`;
  }
  function topicQuizHTML(q) {
    if (q.i >= q.items.length) return `<div class="tq done"><b>🎯 Resultado: ${q.ok} de ${q.items.length}</b><p class="muted">${q.ok === q.items.length ? "¡Perfecto!" : "Las que fallaste quedaron en tus tarjetas para repasarlas."}</p><button class="btn small" data-action="topicQuiz" data-id="${q.topic}">🔁 Otra ronda</button></div>`;
    const it = q.items[q.i];
    return `<div class="tq"><small class="muted">Pregunta ${q.i + 1} de ${q.items.length}</small><div class="q">¿Cómo se dice “${esc(it.es)}”?</div>
      <div class="options">${it.opts.map((o) => `<button class="opt ${q.pick ? (o === it.en ? "right" : o === q.pick ? "wrong" : "") : ""}" ${q.pick ? "disabled" : ""} data-action="tqAns" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div>
      ${q.pick ? `<button class="btn small primary" data-action="tqNext">Siguiente →</button>` : ""}</div>`;
  }

  // ───────────────────────── PROGRESO ─────────────────────────
  function viewProgress() {
    const unitsDone = Math.min(S.progress.unit, C.length);
    const byLevel = LEVELS.map((l) => { const us = C.filter((u) => u.level === l); const d = us.filter((u) => unitIndex(u.id) < unitsDone).length; return { l, d, n: us.length }; });
    const last30 = Array.from({ length: 35 }, (_, i) => addDays(today(), i - 34));
    const totalMin = Object.values(S.log).reduce((n, d) => n + (d.minutes || 0), 0);
    const skills = { grammar: "Gramática", vocab: "Vocabulario", listening: "Escucha", speaking: "Speaking", writing: "Escritura" };
    const weak = weakTopics(6);
    return `<section class="card hero slim"><h1>📈 Tu progreso</h1>
      <div class="chips"><span class="chip">Clases: <b>${lessonsDone()}</b></span><span class="chip">Horas: <b>${(totalMin / 60).toFixed(1)}</b></span><span class="chip">Palabras: <b>${Object.keys(S.cards).length}</b></span><span class="chip">🔥 <b>${S.streak.count}</b></span></div></section>
      ${levelCard()}
      <section class="card"><h2>🗺 Mi camino</h2>
        <div class="lvl-tabs">${LEVELS.map((lv) => { const p = levelProgress(lv); return `<button class="${(ctx.pathLv || currentLevel()) === lv ? "on" : ""}" data-action="pathLv" data-lv="${lv}"><b>${lv}</b><span>${p.pct}%</span></button>`; }).join("")}</div>
        ${pathNodes(ctx.pathLv || currentLevel(), true)}</section>
      ${(newBadges(), "")}
      <section class="card"><h2>🏅 Mis logros <span class="muted">(${Object.keys(S.badges || {}).length}/${BADGES.length})</span></h2>
        <div class="badges">${BADGES.map(([id, icon, name]) => { const d = (S.badges || {})[id]; return `<div class="badge ${d ? "on" : ""}" title="${d ? "Logrado el " + d : "Por lograr"}"><span>${d ? icon : "🔒"}</span><b>${esc(name)}</b></div>`; }).join("")}</div></section>
      ${scoreboard(false)}
      ${(() => { const w = weekStats() || { grade: "C", studied: 0, planned: 1, xp: 0, speak: 0, minutes: 0, hw: 0 }; const verdict = { A: `Excelente. Así se llega a ${S.profile.goal}.`, B: "Bien, pero puedes más. Completa todos los días planeados.", C: "Te falta constancia. Esta semana: rutina completa todos los días.", D: "Así no vas a avanzar. Vuelve a lo básico: 30 minutos diarios, sin excepción.", F: "Semana perdida. Hoy empezamos de nuevo: no rompas la racha." }[w.grade];
        return `<section class="card report"><h2>📋 Boletín semanal de ${TEACHER}</h2>
        <div class="report-row"><div class="grade-big g-${w.grade}">${w.grade}</div>
        <div><div>Días estudiados: <b>${w.studied}/${w.planned}</b></div><div>Puntos: <b>${w.xp}</b> / ${DAILY_XP * w.planned}</div><div>Palabras de speaking: <b>${w.speak}</b> / 300</div><div>Minutos: <b>${w.minutes}</b> · Tareas: <b>${w.hw}</b></div></div></div>
        <p class="teacher-verdict">👩‍🏫 “${verdict}”</p></section>`; })()}
      <section class="card"><h2>Camino a ${S.profile.goal}</h2>
        ${byLevel.map((b) => `<div class="lvl"><b>${b.l}</b><div class="bar"><span style="width:${(b.d / b.n) * 100}%"></span></div><span class="muted">${b.d}/${b.n}</span></div>`).join("")}
        <p class="muted">Estimado: ${Math.max(0, (C.length - unitsDone) * 5)} clases restantes hasta terminar C1 (≈ ${Math.ceil(((C.length - unitsDone) * 5) / Math.max(1, S.settings.days.length))} semanas a tu ritmo). Complementa con 15 min de escucha diaria para llegar de verdad.</p></section>
      <section class="card"><h2>Habilidades</h2>
        ${Object.entries(skills).map(([k, name]) => { const [r, w] = S.skillStats[k] || [0, 0]; const p = pct(r, w); return `<div class="lvl"><span>${name}</span><div class="bar"><span style="width:${p || 0}%" class="${p != null && p < 70 ? "low" : ""}"></span></div><span class="muted">${p == null ? "—" : p + "%"}</span></div>`; }).join("")}
      </section>
      <section class="card"><h2>Constancia (últimas 5 semanas)</h2><div class="heat">${last30.map((d) => { const l = S.log[d]; const n = l ? l.steps.length + (l.reviews ? 1 : 0) : 0; return `<span class="h${Math.min(3, n)}" title="${d}"></span>`; }).join("")}</div></section>
      ${weak.length ? `<section class="card"><h2>🎯 Temas a reforzar</h2>${weak.map((w) => `<div class="weak"><div><b>${esc(w.unit.grammar.name)}</b><div class="muted">${w.unit.level} · ${w.p}% acierto (${w.r + w.w} intentos)</div></div>
        <div class="row"><button class="btn small" data-action="studyUnit" data-unit="${w.id}">Repasar</button><a class="btn small" target="_blank" rel="noopener" href="${ytLink(w.unit.yt)}">▶</a><a class="btn small" target="_blank" rel="noopener" href="${spLink(w.unit.sp)}">🎙</a></div></div>`).join("")}</section>` : ""}
      <section class="card"><h2>📚 Temario completo</h2>
        ${LEVELS.map((l) => `<h3>${l}</h3><div class="units">${C.filter((u) => u.level === l).map((u) => { const i = unitIndex(u.id); const st = i < unitsDone ? "done" : i === S.progress.unit ? "now" : "locked"; return `<button class="unit ${st}" data-action="studyUnit" data-unit="${u.id}" ${st === "locked" ? "disabled" : ""}><b>${esc(u.title)}</b><span>${esc(u.grammar.name)}</span>${S.unitScores[u.id] ? `<span class="pill good">${S.unitScores[u.id]}%</span>` : ""}</button>`; }).join("")}</div>`).join("")}
      </section>
      <section class="card"><h2>📚 Recursos por nivel</h2>${LEVELS.map((l) => `<details ${l === currentLevel() ? "open" : ""}><summary>${l}</summary><ul class="clean">${window.RESOURCES[l].map((r) => `<li>${esc(r.t)} ${r.y ? `<a target="_blank" rel="noopener" href="${ytLink(r.y)}">▶ YouTube</a>` : ""} ${r.s ? `<a target="_blank" rel="noopener" href="${spLink(r.s)}">🎙 Spotify</a>` : ""}</li>`).join("")}</ul></details>`).join("")}</section>`;
  }

  // ───────────────────────── AJUSTES ─────────────────────────
  // 🩺 Probar mi app: revisa con tu cuenta el profesor IA, el micrófono, la voz y el guardado
  function diagCard() {
    const d = ctx.diag || {}; const C = window.CAPS || {};
    const row = (ic, name, st, msg) => `<div class="an-row ${st === "no" ? "tip" : ""}"><span>${st === "ok" ? "✅" : st === "no" ? "⚠️" : st === "run" ? "⏳" : ic}</span><div><b>${name}</b>${msg ? `<div class="muted">${msg}</div>` : ""}</div></div>`;
    const inArtifact = !!window.ARTIFACT_MODE;
    const ai = d.ai || {}, mic = d.mic || {}, voice = d.voice || {};
    const saveMsg = !inArtifact ? "Tu progreso se guarda en este navegador." : !C.db ? "No se pudo conectar el guardado en tu cuenta: tu progreso queda solo en este dispositivo." : typeof C.lastSave === "number" ? "Guardado en tu cuenta de Claude a las " + new Date(C.lastSave).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) + "." : C.lastSave === "error" ? "El último guardado en tu cuenta falló; se reintenta con tu próximo cambio." : "Conectado a tu cuenta; se guarda con tu próximo cambio.";
    return `<section class="card"><h2>🩺 Probar mi app</h2>
      <p class="muted">Revisa en tu teléfono o computador, con tu cuenta, que todo funcione. Toca cada prueba.</p>
      <div class="an">
        ${row("🤖", "Profesor IA (Kate)", ai.st, ai.msg || "Le pide a Kate una respuesta corta con tu cuenta de Claude.")}
        <button class="btn small" data-action="diagAI" ${ai.st === "run" ? "disabled" : ""}>Probar el profesor IA</button>
        ${row("🎙", "Micrófono (dictado)", mic.st, mic.msg || "Toca Probar, di en inglés <i>Hello, my name is…</i> y toca Terminar.")}
        ${mic.text != null ? `<div class="kq-you">${esc(mic.text || "…")}</div>` : ""}
        <button class="btn small ${mic.st === "run" ? "rec-on" : ""}" data-action="diagMic">${mic.st === "run" ? "⏹ Terminar" : "Probar el micrófono"}</button>
        ${row("🔊", "Voz", voice.st, voice.msg || "Lee una frase en voz alta.")}
        <button class="btn small" data-action="diagVoice">Probar la voz</button>
        ${row("💾", "Guardado del progreso", inArtifact && !C.db ? "no" : "ok", saveMsg)}
      </div>
      ${d.ai || d.mic || d.voice ? `<p class="muted">Si algo sale con ⚠️, mándale una captura de esta tarjeta a Claude.</p>` : ""}
    </section>`;
  }
  let diagRec = null;
  function setDiag(k, v) { ctx.diag = ctx.diag || {}; ctx.diag[k] = { ...(ctx.diag[k] || {}), ...v }; if (view === "settings") rerenderKeepScroll(); }
  async function diagAI() {
    if (window.ARTIFACT_MODE && window.CAPS && window.CAPS.sample === false) return setDiag("ai", { st: "no", msg: "Esta vista de Claude no permite usar el profesor IA (pasa a veces en la app del celular). Prueba abriendo el enlace en el navegador o en la app de escritorio." });
    if (!window.AI || !window.AI.enabled()) return setDiag("ai", { st: "no", msg: window.ARTIFACT_MODE ? "El profesor IA todavía no se conectó. Espera unos segundos y vuelve a probar." : "Falta la clave de API (más abajo, en Profesor IA)." });
    setDiag("ai", { st: "run", msg: "Preguntándole a Kate… (la primera vez Claude te pide permiso: tócalo para permitir)" });
    const t0 = Date.now();
    try {
      const txt = await window.AI.raw({ system: "You are Kate, a friendly American English teacher. Reply in ONE short sentence in casual US English, then its Spanish translation in parentheses.", messages: [{ role: "user", content: "Say hi to your student and ask how her day is going." }], effort: "low", maxTokens: 120 });
      setDiag("ai", { st: txt ? "ok" : "no", msg: txt ? `Kate respondió en ${((Date.now() - t0) / 1000).toFixed(1)} s: “${esc(txt.slice(0, 220))}”` : "Kate respondió vacío. Vuelve a probar." });
      if (txt) speak(txt.split("(")[0]);
    } catch (e) { setDiag("ai", { st: "no", msg: esc(e.message || "No respondió.") }); }
  }
  function diagMic() {
    if (diagRec) { diagRec.stop(); return; }
    if (window.ARTIFACT_MODE && window.MIC_STATE === "no") return setDiag("mic", { st: "no", msg: "En esta vista de Claude la página no puede usar el micrófono (es normal en la app del celular). Usa el 🎤 del teclado para dictar en los cuadros de texto; en el computador (Chrome o la app de escritorio) sí funciona." });
    if (!SR) return setDiag("mic", { st: "no", msg: "Este navegador no tiene reconocimiento de voz. Usa el 🎤 del teclado para dictar." });
    let got = "";
    setDiag("mic", { st: "run", text: "", msg: "Escuchando… habla en inglés y luego toca Terminar." });
    diagRec = startRecognition({
      onText: (t) => { got = t; const el = document.querySelector(".kq-you"); if (el) el.textContent = t; ctx.diag.mic.text = t; },
      onEnd: (fin) => { diagRec = null; got = (fin || got || "").trim(); setDiag("mic", got ? { st: "ok", msg: "¡Funciona! Esto es lo que entendió:", text: got } : { st: "no", msg: micBroken ? "No se pudo usar el micrófono (permiso denegado o no disponible). Revisa el permiso del micrófono o usa el 🎤 del teclado." : "No escuchó nada. Revisa que el micrófono tenga permiso y habla un poco más fuerte.", text: null }); },
    });
    if (!diagRec) setDiag("mic", { st: "no", msg: "No se pudo iniciar el micrófono. Usa el 🎤 del teclado para dictar." });
  }
  function diagVoice() {
    const claude = !!window.APP_TTS && S.settings.voiceSrc !== "device";
    speak("Hi! This is Kate. Let's practice your English today.");
    setDiag("voice", { st: "ok", msg: (claude ? "Usando una voz de Claude." : "Usando una voz de tu dispositivo" + (window.ARTIFACT_MODE && window.CAPS && window.CAPS.tts === false ? " (las voces de Claude no están disponibles en esta vista)." : ".")) + " ¿La escuchaste? Si no, sube el volumen y quita el modo silencio." });
  }
  function viewSettings() {
    const s = S.settings;
    const dn = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
    const perm = "Notification" in window ? Notification.permission : "unsupported";
    return `<section class="card hero slim"><h1>⚙️ Ajustes</h1></section>
      ${diagCard()}
      <form class="card" data-form="settings">
        <h2>⏰ Horario y alarmas</h2>
        <label>Hora de la clase<input type="time" name="studyTime" value="${s.studyTime}"></label>
        <label>Hora del repaso rápido<input type="time" name="reviewTime" value="${s.reviewTime}"></label>
        <div class="days">${dn.map((d, i) => `<label class="day"><input type="checkbox" name="day" value="${i}" ${s.days.includes(i) ? "checked" : ""}>${d}</label>`).join("")}</div>
        <label class="inline"><input type="checkbox" name="notify" ${s.notify ? "checked" : ""}> Notificaciones en este dispositivo ${perm === "denied" ? '<span class="pill bad">bloqueadas por el navegador</span>' : ""}</label>
        <p class="muted">Las notificaciones del navegador solo funcionan con la app abierta o instalada. Para alarmas 100% fiables en el celular, descarga el calendario y ábrelo con Google Calendar / Calendario de iPhone:</p>
        <button type="button" class="btn" data-action="ics">📅 Descargar alarmas (.ics)</button>
        <h2>🔊 Voz</h2>
        <div class="row between"><span>🔔 Sonidos de acierto y error</span><button type="button" class="btn small ${s.sfx === false ? "" : "primary"}" data-action="toggleSfx">${s.sfx === false ? "Apagados" : "Encendidos"}</button></div>
        <label>Velocidad de lectura<input type="range" name="rate" min="0.6" max="1.2" step="0.05" value="${s.rate}"></label>
        ${window.APP_TTS ? `<label>Voces<select name="voiceSrc"><option value="claude" ${s.voiceSrc !== "device" ? "selected" : ""}>Voces de Claude (más naturales)</option><option value="device" ${s.voiceSrc === "device" ? "selected" : ""}>Voces de este dispositivo</option></select></label>
        <label>Voz de Claude<select name="claudeVoice">${[["buttery", "Buttery (cálida)"], ["airy", "Airy (suave)"], ["glassy", "Glassy (clara)"], ["rounded", "Rounded (redonda)"]].map(([k, n]) => `<option value="${k}" ${(s.claudeVoice || "buttery") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>` : ""}
        <label>Voz del dispositivo<select name="voice"><option value="">Automática (la más natural disponible)</option>${voices.map((v, i) => `<option value="${esc(v.name)}" ${v.name === s.voice ? "selected" : ""}>${voiceScore(v) >= 90 ? "⭐ " : ""}${esc(v.name)} (${esc(v.lang)})${voiceGender(v) === "f" ? " · mujer" : voiceGender(v) === "m" ? " · hombre (no se usa para Kate)" : ""}</option>`).join("")}</select></label>
        <button type="button" class="btn small" data-action="testVoice">▶ Probar la voz</button>
        <details class="voice-tip"><summary>📲 ¿Suena robótica? Descarga una voz mejor (gratis)</summary>
          <p><b>iPhone:</b> Ajustes → Accesibilidad → Contenido leído → Voces → Inglés → elige <b>Ava</b> o <b>Samantha</b> y descarga la versión <b>“Mejorada”</b> o <b>“Premium”</b>. Después vuelve aquí, elígela en “Voz del dispositivo” (aparece con ⭐) y toca “Guardar ajustes”.</p>
          <p><b>Android:</b> Ajustes → Accesibilidad → Salida de texto a voz → Motor de Google → Instalar datos de voz → Inglés (Estados Unidos) → descarga una voz de alta calidad.</p>
          <p class="muted">Dentro de la app de Claude es posible que solo aparezcan algunas voces del teléfono.</p></details>
        <h2>🤖 Profesor IA (opcional)</h2>
        ${window.ARTIFACT_MODE ? `<p class="muted">${window.AI.enabled() ? "✅ Activo: el profesor usa tu cuenta de Claude. La primera vez te pedirá permiso." : "No disponible en esta vista. Ábrela con tu cuenta de Claude iniciada."}</p>` : `
        <p class="muted">Con una API key de Claude (console.anthropic.com) obtienes: corrección detallada de tareas, feedback de speaking y conversación por voz. Se guarda solo en este navegador. Tiene costo por uso según tu cuenta de Anthropic.</p>
        <label>API key<input type="password" name="apiKey" value="${esc(s.apiKey)}" placeholder="sk-ant-..." autocomplete="off"></label>
        <label>Modelo<select name="model">
          <option value="claude-opus-5-5" ${s.model === "claude-opus-5-5" ? "selected" : ""}>Claude Opus 5.5 — mejor calidad</option>
          <option value="claude-sonnet-5-5" ${s.model === "claude-sonnet-5-5" ? "selected" : ""}>Claude Sonnet 5.5 — equilibrado</option>
          <option value="claude-haiku-5-5" ${s.model === "claude-haiku-5-5" ? "selected" : ""}>Claude Haiku 5.5 — más económico</option></select></label>`}
        <h2>📍 Mi nivel</h2>
        <p class="muted">Estás en <b>${currentLevel()}</b> · ${esc(curUnit().title)}. Si te parece muy difícil o muy fácil, cambia el punto de inicio (no pierdes tu repaso ni tus tareas).</p>
        <div class="row"><select id="levelSel">${LEVELS.map((l) => `<option ${l === currentLevel() ? "selected" : ""} value="${l}">${l}${l === "A1" ? " – Fundamentos (desde cero)" : ""}</option>`).join("")}</select>
        <button type="button" class="btn" data-action="changeLevel">Empezar en este nivel</button></div>
        <h2>👤 Perfil</h2>
        <label>Nombre<input name="name" value="${esc(S.profile.name)}"></label>
        <label>Meta<select name="goal"><option ${S.profile.goal === "B2" ? "selected" : ""}>B2</option><option ${S.profile.goal === "C1" ? "selected" : ""}>C1</option></select></label>
        <button class="btn primary big">Guardar ajustes</button>
      </form>
      <section class="card"><h2>💾 Copia de seguridad</h2><p class="muted">${window.ARTIFACT_MODE ? "Tu progreso se guarda en tu cuenta de Claude y en este navegador." : "Tus datos viven en este dispositivo."} Exporta para guardar una copia o pasarla a otro dispositivo.</p>
        <div class="row"><button class="btn" data-action="export">Exportar</button><label class="btn">Importar<input type="file" accept="application/json" data-action="import" hidden></label>
        <button class="btn bad" data-action="reset">${ctx.confirmReset ? "Sí, borrar todo" : "Borrar todo"}</button>
        ${ctx.confirmReset ? '<button class="btn" data-action="cancelReset">Cancelar</button>' : ""}</div>
        ${ctx.confirmReset ? '<p class="pill bad">Se borrará todo tu progreso y no se puede deshacer.</p>' : ""}</section>`;
  }

  // ───────────────────────── Eventos ─────────────────────────
  let recHandle = null, recStart = 0, recTimer = null;
  function stopRec() { if (recHandle) recHandle.stop(); recHandle = null; clearInterval(recTimer); }

  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || el.tagName === "SELECT" || (el.tagName === "INPUT" && el.type === "file")) return;
    const a = el.dataset.action;
    if (el.closest("summary") && el.tagName === "BUTTON") e.preventDefault();
    if (el.tagName === "A" && a !== "go" && a !== "listened") return;
    if (a === "go") { e.preventDefault(); stopRec(); $("#banner").hidden = true; return go(el.dataset.view); }

    switch (a) {
      case "say": speak(el.dataset.text); break;
      case "saySlow": speak(el.dataset.text, 0.7); break;
      case "placement": {
        const q = ctx.qs[ctx.i]; const i = +el.dataset.i;
        ctx.answers.push({ level: q.level, ok: i === q.a }); ctx.i++;
        if (ctx.i >= ctx.qs.length) finishPlacement();
        render(); break;
      }
      case "chooseLevel": ctx.choose = true; render(); break;
      case "setStartLevel": ctx.result = el.dataset.level; finishOnboarding(); break;
      case "finishOnboard": finishOnboarding(); break;
      case "answer": {
        const st = ctx.quiz[el.dataset.quiz]; const qi = +el.dataset.q; const oi = +el.dataset.o; const q = st.items[qi];
        if (st.answers[qi]) break;
        const ok = oi === q.a; st.answers[qi] = { pick: oi, ok }; sfx(ok);
        const u = ctx.unit; const uid = q.unitId || u.id;
        record(uid, "grammar", ok, ok ? null : { q: q.q, correct: q.o[q.a], pick: q.o[oi] });
        if (!ok) addMistakeCard(uid, q.q.replace("___", "…"), q.q.replace("___", q.o[q.a]));
        save(); rerenderKeepScroll(); break;
      }
      case "sayEs": speakEs(el.dataset.text); break;
      case "diagAI": diagAI(); break;
      case "moreRev": ctx.moreRev = true; render(); break;
      case "pronRec": startPronRec(el.dataset.text); break;
      case "pronOpen": ctx.pronL = el.dataset.id || null; ctx.pron = null; stopRec(); render(); window.scrollTo(0, 0); break;
      case "pronFinish": { S.pronDone = S.pronDone || {}; const first = !S.pronDone[el.dataset.id]; const xpBefore = dayXP(S.log[today()]); S.pronDone[el.dataset.id] = today(); const lg = dayLog(); lg.pron = (lg.pron || 0) + 1; touchStreak(); save(); ctx.pronL = null; render(); if (first) celebrate({ icon: "🗣", title: "¡Sonido practicado!", sub: "Repite estas frases unos días seguidos y el sonido se vuelve natural.", xpBefore }); else toast("¡Bien! Practicado otra vez."); break; }
      case "planStep": { const x = todayPlan(dayLog())[+el.dataset.i]; stopRec(); go(x.view, x.extra); break; }
      case "openDiag": go("settings", { diag: {} }); break;
      case "diagMic": diagMic(); break;
      case "diagVoice": diagVoice(); break;
      case "testVoice": {
        const f = el.closest("form"); const fd2 = new FormData(f);
        const old = { voice: S.settings.voice, voiceSrc: S.settings.voiceSrc, claudeVoice: S.settings.claudeVoice, rate: S.settings.rate };
        S.settings.voice = fd2.get("voice") || ""; if (fd2.has("voiceSrc")) { S.settings.voiceSrc = fd2.get("voiceSrc"); S.settings.vfix1 = true; } if (fd2.has("claudeVoice")) S.settings.claudeVoice = fd2.get("claudeVoice"); S.settings.rate = parseFloat(fd2.get("rate")) || old.rate;
        speak("Hi! How's it going? Can I get you anything today?");
        Object.assign(S.settings, old); break;
      }
      case "gtab": ctx.gtab = el.dataset.t === "hub" ? null : el.dataset.t; ctx.verb = null; ctx.topic = null; render(); window.scrollTo(0, 0); break;
      case "openConn": ctx.conn = el.dataset.id; ctx.mx = null; ctx.compress = false; render(); window.scrollTo(0, 0); break;
      case "goConn": stopRec(); go("guide", { gtab: "conn", conn: el.dataset.id }); break;
      case "lxIntro": go("class"); lxView = el.dataset.lv; render(); break;
      case "lxStart": { const lx = buildLevelExam(el.dataset.lv); go("class"); if (!S.progress.levelExam) lxView = el.dataset.lv; ctx = { lx }; render(); window.scrollTo(0, 0); break; }
      case "lxCancel": go("progress"); break;
      case "lxAns": { const it = ctx.lx.items[ctx.lx.i]; if (it.pick != null) break; it.pick = +el.dataset.i; it.result = it.pick === it.a; sfx(it.result); record(it.unitId, it.sec === "listen" ? "listening" : "grammar", it.result); save(); rerenderKeepScroll(); break; }
      case "lxPick": { const it = ctx.lx.items[ctx.lx.i]; if (it.result != null) break; it.built.push(it.pieces.splice(+el.dataset.j, 1)[0]); rerenderKeepScroll(); break; }
      case "lxUnpick": { const it = ctx.lx.items[ctx.lx.i]; if (it.result != null) break; it.pieces.push(it.built.splice(+el.dataset.j, 1)[0]); rerenderKeepScroll(); break; }
      case "lxBuildCheck": { const it = ctx.lx.items[ctx.lx.i]; it.result = normAns(it.built.join(" ")) === normAns(it.target); sfx(it.result); record(it.unitId, "grammar", it.result); save(); rerenderKeepScroll(); speakAfter(it.target); break; }
      case "lxNext": { ctx.lx.i++; if (ctx.lx.i >= ctx.lx.items.length) lxFinish(); render(); window.scrollTo(0, 0); break; }
      case "lxDone": { const pass = ctx.lx && ctx.lx.r && ctx.lx.r.pass; save(); go(pass ? "class" : "progress"); break; }
      case "sgNext": { ctx.sg = ctx.sg || {}; ctx.sg[el.dataset.id] = (ctx.sg[el.dataset.id] || 0) + 1; sfx(true); rerenderKeepScroll(); break; }
      case "sgRestart": { ctx.sg = ctx.sg || {}; ctx.sg[el.dataset.id] = 0; rerenderKeepScroll(); break; }
      case "toggleSfx": S.settings.sfx = S.settings.sfx === false; save(); if (S.settings.sfx) sfx(true); rerenderKeepScroll(); break;
      case "reveal": { const t = el.nextElementSibling; if (t) { t.hidden = !t.hidden; el.classList.toggle("on", !t.hidden); el.textContent = t.hidden ? el.dataset.l || "👆 Ver en español" : "🙈 Ocultar"; } break; }
      case "connBack": ctx.conn = null; ctx.compress = false; render(); window.scrollTo(0, 0); break;
      case "openCompress": ctx.compress = true; ctx.conn = null; render(); window.scrollTo(0, 0); break;
      case "mxSet": ctx.mx[el.dataset.k] = el.dataset.v; rerenderKeepScroll(); { const c = CN().find((x) => x.id === ctx.conn); const r = c && connectorSentence(c, ctx.mx.tense, ctx.mx.type); if (r && !r.unavailable) speak(r.short); } break;
      case "connPractice": ctx.gtab = "conn"; ctx.cp = { only: el.dataset.id || null, items: connItems(el.dataset.id || null), i: 0, res: [], fb: null }; render(); window.scrollTo(0, 0); break;
      case "connQuit": ctx.cp = null; render(); break;
      case "cpChoose": {
        const P = ctx.cp; const it = P.items[P.i]; if (P.fb) break; const ok = el.dataset.v === it.ans;
        P.fb = { ok, pick: el.dataset.v, correct: it.s.replace("___", it.ans), why: esc(it.why) + `<br><span class="muted">${it.c.where}</span>` }; P.res.push(ok);
        recordConn(it.c.id, "rec", ok); if (!ok) addCard("conn", it.s.replace("___", it.ans), `🔗 Completa con el conector: ${it.s}`, it.why); save(); rerenderKeepScroll(); speak(it.s.replace("___", it.ans)); break;
      }
      case "cpSkip": cpCheck(""); break;
      case "cpNext": ctx.cp.i++; ctx.cp.fb = null; rerenderKeepScroll(); window.scrollTo(0, 0); break;
      case "connEnd": {
        const P = ctx.cp; const ok = P.res.filter((x) => x).length; const xpBefore = dayXP(S.log[today()]);
        const lg = dayLog(); lg.connS = (lg.connS || 0) + 1; touchStreak(); save(); ctx.cp = null; render();
        celebrate({ icon: "🔗", title: "¡Práctica de conectores terminada!", sub: `${ok} de ${P.items.length} correctas. Lo que fallaste está en tus tarjetas.`, xpBefore, closeLabel: "Ver conectores" }); break;
      }
      case "gcat": ctx.gcat = el.dataset.c; rerenderKeepScroll(); break;
      case "gameStart": startGame(el.dataset.m, ctx.gcat || "food"); render(); window.scrollTo(0, 0); break;
      case "gameQuit": ctx.game = null; render(); break;
      case "gAns": { const g = ctx.game; if (g.pick) break; gameAnswer(el.dataset.v === g.items[g.i].it[0], el.dataset.v); break; }
      case "gNext": { const g = ctx.game; g.i++; g.pick = null; rerenderKeepScroll(); if (g.i < g.items.length && g.mode !== "img") speak(g.items[g.i].it[0]); break; }
      case "gameEnd": endGame(); break;
      case "mPick": { const g = ctx.game; g.sel = el.dataset.w; const it = g.items.find((x) => x[0] === g.sel); speak(it[0]); rerenderKeepScroll(); break; }
      case "mWord": {
        const g = ctx.game; if (!g.sel) { toast("Primero toca una imagen"); speak(el.dataset.w); break; }
        if (g.sel === el.dataset.w) { g.done.push(g.sel); speak(g.sel); record(curUnit().id, "vocab", true); }
        else { g.miss++; const it = g.items.find((x) => x[0] === g.sel); if (!g.missed.includes(it)) g.missed.push(it); toast("❌ No. Escucha: " + g.sel); speak(g.sel); }
        g.sel = null; rerenderKeepScroll(); break;
      }
      case "openRead": ctx.reading = el.dataset.id; ctx.rd = null; render(); window.scrollTo(0, 0); break;
      case "readBack": ctx.reading = null; render(); break;
      case "readEs": ctx.rd.es = !ctx.rd.es; rerenderKeepScroll(); break;
      case "readLine": ctx.rd.open[el.dataset.i] = true; rerenderKeepScroll(); break;
      case "readAll": case "readSlow": { const r = window.READINGS.find((x) => x.id === ctx.reading); if (a === "readSlow") { const old = S.settings.rate; S.settings.rate = 0.7; speakLines(r.lines.map(([en]) => ({ text: en, voice: 0 }))); S.settings.rate = old; } else speakLines(r.lines.map(([en]) => ({ text: en, voice: 0 }))); const lg = dayLog(); if (!lg.listened) { lg.listened = true; save(); } break; }
      case "readQ": { const r = window.READINGS.find((x) => x.id === ctx.reading); const qi = +el.dataset.q; if (ctx.rd.quiz[qi] != null) break; ctx.rd.quiz[qi] = +el.dataset.o; sfx(+el.dataset.o === r.quiz[qi][2]); record(curUnit().id, "listening", +el.dataset.o === r.quiz[qi][2]); save(); rerenderKeepScroll(); break; }
      case "readDone": {
        const r = window.READINGS.find((x) => x.id === ctx.reading); const ok = r.quiz.filter(([, , a], qi) => ctx.rd.quiz[qi] === a).length;
        const xpBefore = dayXP(S.log[today()]); S.reads = S.reads || {}; S.reads[r.id] = { date: today(), score: ok };
        const lg = dayLog(); lg.reads = (lg.reads || 0) + 1; touchStreak(); save(); ctx.reading = null; render();
        celebrate({ icon: r.icon, title: "¡Lectura terminada!", sub: `${r.title}: ${ok} de ${r.quiz.length} preguntas bien.`, xpBefore, closeLabel: "Leer otra" }); break;
      }
      case "verbInfo": showVerbSheet({ w: el.dataset.w, p: el.dataset.p, p2: el.dataset.p2, n: el.dataset.n, first: el.dataset.first, past: el.dataset.past }); break;
      case "vsClose": $("#vsheet").hidden = true; break;
      case "wordTip": {
        const m = wordMap(el.dataset.s); const tok = el.dataset.w.toLowerCase().replace(/’/g, "'");
        let its = m.items.filter((x) => x.w.toLowerCase() === tok || (x.from || "").toLowerCase().replace(/’/g, "'") === tok);
        if (!its.length) its = m.items.filter((x) => x.w.toLowerCase().split(" ").includes(tok));
        const sh = $("#vsheet");
        sh.innerHTML = `<div class="vs-card" role="dialog" aria-label="Palabra ${esc(el.dataset.w)}"><button class="vs-x" data-action="vsClose" aria-label="Cerrar">✕</button>
          <h3><button class="icon" data-action="say" data-text="${esc(el.dataset.w)}">🔊</button> ${esc(el.dataset.w)}</h3>
          ${its.length ? its.map((x) => `<div class="wrow"><div class="wtop"><span class="blk ${ROLE_CLS[x.role]}">${esc(x.w)}</span><span class="wrole">${ROLE_NAME[x.role]}</span>
            <span>${x.verb ? `<b>${esc(x.verb.base)}</b> = ${esc(x.verb.es || "—")}` : x.role === "aux" && (window.AUX_LESSON || {})[x.lw] ? "" : esc(x.es || vocabEs(x.lw) || "")}</span></div>
            ${x.role === "aux" ? auxLessonHTML(m, m.items.indexOf(x)) : ""}
            ${/^Es el resto de la frase/.test(x.why || "") ? "" : `<div class="wwhy">📌 <b>Por qué va aquí:</b> ${x.why}</div>`}</div>`).join("") : `<p>${esc(vocabEs(tok) || "Mira la explicación en “Palabra por palabra”, más abajo.")}</p>`}
          <button class="btn small" data-action="vsClose">Entendido</button></div>`;
        sh.hidden = false; break;
      }
      case "openVerb": $("#vsheet").hidden = true; stopRec(); go("guide", { gtab: "verbs", verb: el.dataset.v }); break;
      case "verbBack": ctx.verb = null; render(); break;
      case "vcat": ctx.vcat = el.dataset.c; rerenderKeepScroll(); break;
      case "verbCard": { const v = G().verbs.find((x) => x[0] === el.dataset.v); toast(addCard("verb", `${v[0]} · ${v[1]} · ${v[2]}`, v[3], `-s: ${third(v[0])} · -ing: ${ingForm(v[0])}`) ? "Verbo guardado en tus tarjetas" : "Ya estaba en tus tarjetas"); save(); break; }
      case "verbConj": { const v = G().verbs.find((x) => x[0] === el.dataset.v); ctx.gtab = "conj"; ctx.verb = null; ctx.cj = { subj: "she", verb: v[0], tense: "pres", type: "aff", wh: "", comp: v[4] }; render(); window.scrollTo(0, 0); break; }
      case "openTopic": ctx.topic = el.dataset.id; ctx.vq = null; render(); window.scrollTo(0, 0); break;
      case "topicBack": ctx.topic = null; ctx.vq = null; render(); break;
      case "topicCards": { const t = window.VOCAB.find((x) => x.id === el.dataset.id); let n = 0; t.words.forEach(([en, es, ex]) => { if (addCard("topic", en, es, ex)) n++; }); save(); toast(n ? `${n} palabras agregadas a tus tarjetas` : "Ya estaban todas en tus tarjetas"); rerenderKeepScroll(); break; }
      case "topicQuiz": {
        const t = window.VOCAB.find((x) => x.id === el.dataset.id); const pool = t.words.map((w) => w[0]);
        ctx.vq = { topic: t.id, i: 0, ok: 0, pick: null, items: shuffle(t.words).slice(0, 8).map(([en, es]) => ({ en, es, opts: shuffle([en, ...shuffle(pool.filter((x) => x !== en)).slice(0, 3)]) })) };
        rerenderKeepScroll(); break;
      }
      case "tqAns": { const q = ctx.vq; const it = q.items[q.i]; if (q.pick) break; q.pick = el.dataset.v; const ok = q.pick === it.en; sfx(ok); if (ok) q.ok++; else { addCard("topic", it.en, it.es, ""); } record(curUnit().id, "vocab", ok); speak(it.en); save(); rerenderKeepScroll(); break; }
      case "tqNext": ctx.vq.i++; ctx.vq.pick = null; rerenderKeepScroll(); break;
      case "pickTense": ctx.tense = el.dataset.t; rerenderKeepScroll(); break;
      case "tryConj": ctx.gtab = "conj"; ctx.cj = Object.assign(ctx.cj || { subj: "she", verb: "work", type: "aff", wh: "", comp: "from home" }, { tense: el.dataset.t }); render(); window.scrollTo(0, 0); break;
      case "cjCard": { const r = conjugate(ctx.cj); const t = G().tenses.find((x) => x.id === ctx.cj.tense); toast(addCard("custom", r.short || r.full, t.name + " · " + t.es, "🔧 " + r.parts.map((p) => p[1]).join(" + ")) ? "Guardada en tus tarjetas" : "Ya estaba en tus tarjetas"); save(); break; }
      case "kbCard": { const k = ctx.kb; toast(addCard("custom", k.res.en, k.res.es || k.es, "🤖 " + TEACHER) ? "Guardada en tus tarjetas" : "Ya estaba en tus tarjetas"); save(); break; }
      case "sayDialog": { const ls = JSON.parse(el.dataset.lines); speakLines(ls.map((t, i) => ({ text: t, voice: i % 2 }))); break; }
      case "wordAI": {
        const u = C[unitIndex(el.dataset.unit)]; const i = +el.dataset.i; const [en, es, ex] = u.vocab[i]; const out = $(`#wctx-${u.id}-${i}`);
        el.disabled = true; out.innerHTML = '<p class="muted">Preparando la explicación…</p>';
        try {
          const txt = await window.AI.explain({ level: u.level, question: `Explica la palabra o frase "${en}" (significa: ${es}; ejemplo: "${ex}") a una persona hispanohablante de nivel ${u.level}, en inglés de Estados Unidos y con mucho contexto real.
Usa exactamente estas secciones, cortas y claras:
## 📍 Cuándo la usas (situaciones reales concretas)
## 🗣 Hablado vs ✍️ escrito (cómo la dicen al hablar en EE. UU. y cómo se escribe en un mensaje o un email)
## 👂 Cómo suena (pronunciación aproximada en español y si se une con otras palabras)
## 💬 En una conversación real (diálogo de 3 o 4 líneas en EE. UU., con traducción de cada línea)
## 🧩 Arma tu frase (el patrón y 3 ejemplos que pueda adaptar a su vida)
## ⚠️ Ojo (confusiones o errores típicos de hispanohablantes)` });
          S.explanations["word:" + u.id + ":" + i] = txt; ctx.openWord = "word:" + u.id + ":" + i; save(); rerenderKeepScroll();
        } catch (err) { out.innerHTML = `<p class="pill bad">${esc(err.message)}</p>`; el.disabled = false; }
        break;
      }
      case "nextAct": case "celNext": { $("#celebrate").hidden = true; const nx = nextActivity(); stopRec(); go(nx.view, nx.extra); break; }
      case "celHome": $("#celebrate").hidden = true; go("today"); break;
      case "celClose": $("#celebrate").hidden = true; break;
      case "pathLv": ctx.pathLv = el.dataset.lv; rerenderKeepScroll(); break;
      case "stab": ctx.stab = el.dataset.t; ctx.sceneId = null; ctx.sc = null; stopRec(); ctx.recording = null; render(); break;
      case "openScene": ctx.stab = "real"; ctx.sceneId = el.dataset.id; ctx.sc = null; render(); window.scrollTo(0, 0); break;
      case "sceneBack": ctx.sceneId = null; ctx.sc = null; if (window.speechSynthesis) speechSynthesis.cancel(); render(); window.scrollTo(0, 0); break;
      case "sceneMode": ctx.sc.mode = el.dataset.m; if (el.dataset.m === "role") { ctx.sc.i = 0; ctx.sc.phase = "prompt"; ctx.sc.ok = 0; ctx.sc.finished = false; window.scrollTo(0, 0); afterSceneStep(); break; } render(); window.scrollTo(0, 0); break;
      case "sceneToggle": ctx.sc[el.dataset.k] = !ctx.sc[el.dataset.k]; rerenderKeepScroll(); break;
      case "playScene": {
        const sc = SCENES().find((x) => x.id === ctx.sceneId);
        const who = [...new Set(sc.lines.map((l) => l[0]))];
        speakLines(sc.lines.map((l) => ({ text: sceneText(l[3] || l[1]), voice: who.indexOf(l[0]) })));
        const lg = dayLog(); if (!lg.listened) { lg.listened = true; lg.minutes += 5; save(); }
        break;
      }
      case "sceneQuiz": {
        const sc = SCENES().find((x) => x.id === ctx.sceneId); const qi = +el.dataset.q; const oi = +el.dataset.o;
        if (ctx.sc.quiz[qi] != null) break; ctx.sc.quiz[qi] = oi;
        record(curUnit().id, "listening", oi === sc.quiz[qi][2]); save(); rerenderKeepScroll(); break;
      }
      case "sceneNext": ctx.sc.i++; ctx.sc.phase = "prompt"; afterSceneStep(); break;
      case "sceneReveal": {
        const sc = SCENES().find((x) => x.id === ctx.sceneId); const l = sc.lines[ctx.sc.i];
        ctx.sc.phase = "reveal"; speak(sceneText(l[3] || l[1])); rerenderKeepScroll(); break;
      }
      case "sceneGrade": {
        const ok = el.dataset.ok === "1"; sfx(ok);
        if (ok) { if (!ctx.sc.missed) ctx.sc.ok++; ctx.sc.missed = false; ctx.sc.i++; ctx.sc.phase = "prompt"; }
        else { ctx.sc.missed = true; ctx.sc.phase = "prompt"; toast("Escúchala otra vez y repítela 🔁"); }
        record(curUnit().id, "speaking", ok); dayLog().speakingWords += 4; save(); afterSceneStep(); break;
      }
      case "sceneRestart": ctx.sc.i = 0; ctx.sc.ok = 0; ctx.sc.phase = "prompt"; ctx.sc.finished = false; afterSceneStep(); break;
      case "addSceneCards": {
        const sc = SCENES().find((x) => x.id === el.dataset.id); let n = 0;
        sc.expressions.forEach(([e, m]) => { if (addCard("real", e, m, "📍 " + sc.title)) n++; });
        save(); toast(n ? `${n} expresiones agregadas a tus tarjetas` : "Ya estaban en tus tarjetas"); break;
      }
      case "addReductions": {
        let n = 0;
        window.NATIVE.reductions.forEach(([r, full, ex]) => { const id = "native:" + r; if (!S.cards[id]) { S.cards[id] = { id, en: r, es: "= " + full, ex, unitId: "custom", box: 0, due: today() }; n++; } });
        save(); toast(n ? `${n} formas agregadas a tus tarjetas` : "Ya estaban en tus tarjetas"); break;
      }
      case "nativeAI": {
        const u = C[unitIndex(el.dataset.unit)]; const out = $("#native-" + u.id);
        el.disabled = true; out.innerHTML = '<p class="muted">Preparando…</p>';
        try {
          const txt = await window.AI.explain({ level: u.level, question: `Tema de la clase: "${u.grammar.name}" (${u.title}). Ejemplos de libro: ${u.grammar.examples.join(" | ")}.
Muestra cómo hablan de verdad en Estados Unidos sobre este tema, en lenguaje cotidiano y jerga actual (sin groserías):
## Suena a libro → Así lo dice un nativo (5 pares: frase de libro → frase nativa de EE. UU. → explicación corta en español)
## Expresiones y jerga útiles (5, con significado y ejemplo)
## Cómo se pronuncia al hablar rápido (reducciones como gonna, wanna, contracciones)
## Mini diálogo real (6 líneas en una situación cotidiana en EE. UU., con traducción)` });
          S.explanations["native:" + u.id] = txt; save(); rerenderKeepScroll();
        } catch (err) { out.innerHTML = `<p class="pill bad">${esc(err.message)}</p>`; el.disabled = false; }
        break;
      }
      case "tab": ctx.tab = el.dataset.tab; ctx.flip = false; render(); break;
      case "vfilter": ctx.vfilter = el.dataset.f; render(); break;
      case "studyFiltered": {
        const f = ctx.vfilter || "all"; let n = 0;
        Object.values(S.cards).forEach((c) => { const ok = f === "all" ? true : f === "learning" ? c.box < 4 && !c.mistake : f === "mistakes" ? !!c.mistake : f === "mine" ? ["custom", "conv", "real", "verb", "topic", "conn"].includes(c.unitId) : c.box >= 4; if (ok && c.due > today()) { c.due = today(); n++; } });
        save(); ctx.tab = "today"; render(); toast(n ? `${n} tarjetas añadidas al repaso de hoy` : "Ya estaban en tu repaso de hoy"); break;
      }
      case "delCard": {
        if (ctx.confirmDel !== el.dataset.id) { ctx.confirmDel = el.dataset.id; el.textContent = "¿Seguro? Toca otra vez"; break; }
        delete S.cards[el.dataset.id]; ctx.confirmDel = null; save(); rerenderKeepScroll(); toast("Tarjeta quitada"); break;
      }
      case "drillReveal": { const d = ctx.drill; d.phase = "reveal"; speak(d.queue[d.i].en); rerenderKeepScroll(); break; }
      case "drillGrade": {
        const d = ctx.drill; const it = d.queue[d.i]; const ok = el.dataset.ok === "1"; sfx(ok);
        if (ok) { if (!it.missed) d.right++; } else {
          if (!it.missed) d.wrong++;
          it.missed = true; d.queue.splice(Math.min(d.queue.length, d.i + 4), 0, { ...it }); // vuelve 3 tarjetas después
          addMistakeCard(ctx.unit.id, it.es, it.en);
        }
        record(ctx.unit.id, "speaking", ok);
        const l = dayLog(); l.drills = (l.drills || 0) + 1;
        d.i++; d.phase = "prompt"; if (d.i >= d.queue.length) { d.done = true; toast("🎯 ¡Entrenamiento completado!"); }
        save(); rerenderKeepScroll(); break;
      }
      case "whyAI": {
        const st = ctx.quiz[el.dataset.quiz]; const qi = +el.dataset.q; const q = st.items[qi]; const ans = st.answers[qi];
        el.disabled = true; el.textContent = "Pensando…";
        try {
          ans.why = await window.AI.explain({ level: currentLevel(), question: `Ejercicio: "${q.q}". Opciones: ${q.o.join(" | ")}. Respuesta correcta: "${q.o[q.a]}". El estudiante eligió: "${q.o[ans.pick]}".
Explica en español, muy claro y para principiante, en máximo 5 líneas: por qué la correcta es correcta (la regla y el orden de la frase) y, si se equivocó, por qué su opción no funciona. Da 1 ejemplo extra.` });
          rerenderKeepScroll();
        } catch (err) { toast(err.message); el.disabled = false; el.textContent = "🤖 ¿Por qué? Explícamelo"; }
        break;
      }
      case "explainUnit": {
        const u = C[unitIndex(el.dataset.unit)]; const out = $("#explain-" + u.id);
        el.disabled = true; out.innerHTML = '<p class="muted">El profesor está preparando tu clase…</p>';
        try {
          const txt = await window.AI.explain({ level: u.level, question: `Explica la clase "${u.grammar.name}" a una persona hispanohablante principiante que necesita entender el porqué de todo y el orden de las cosas.
Base de la clase: ${u.grammar.explain.replace(/<[^>]+>/g, "")}
Ejemplos: ${u.grammar.examples.join(" | ")}
Usa exactamente estas secciones:
## 1. ¿Para qué sirve? (situaciones reales)
## 2. El orden de la frase (fórmulas tipo: Sujeto + verbo + ...; afirmativa, negativa y pregunta, cada una con 1 ejemplo desglosado palabra por palabra con su traducción)
## 3. ¿Por qué es así? (la lógica, sin tecnicismos)
## 4. ¿Cuándo uso esto y cuándo lo otro? (compara con la estructura que más se confunde)
## 5. Diferencias con el español
## 6. Errores típicos (❌ incorrecto → ✅ correcto → por qué)
## 7. Resumen en 3 líneas` });
          S.explanations[u.id] = txt; save(); rerenderKeepScroll();
        } catch (err) { out.innerHTML = `<p class="pill bad">${esc(err.message)}</p>`; el.disabled = false; }
        break;
      }
      case "changeLevel": {
        const lv = el.dataset.level || ($("#levelSel") && $("#levelSel").value);
        S.progress = { unit: unitIndex(lv.toLowerCase() + "-1"), step: 0 }; save();
        toast("Listo: ahora empiezas en " + lv + ". Tu repaso y tareas se conservan."); go("class"); break;
      }
      case "pick": case "unpick": {
        const o = ctx.order[+el.dataset.i]; if (o.result) break;
        if (a === "pick") { o.built.push(o.pieces.splice(+el.dataset.j, 1)[0]); }
        else { o.pieces.push(o.built.splice(+el.dataset.j, 1)[0]); }
        if (!o.pieces.length) { const ok = o.built.join(" ") === o.target.replace(/[.?!]$/, ""); o.result = ok ? "ok" : "bad"; sfx(ok); record(ctx.unit.id, "grammar", ok, ok ? null : { q: "Ordenar: " + o.target, correct: o.target, pick: o.built.join(" ") }); save(); }
        rerenderKeepScroll(); break;
      }
      case "trans": {
        const t = ctx.trans[+el.dataset.i]; if (t.pick) break; t.pick = el.dataset.v;
        const ok = t.pick === t.en; sfx(ok); record(ctx.unit.id, "vocab", ok, ok ? null : { q: t.es, correct: t.en, pick: t.pick }); save(); rerenderKeepScroll(); break;
      }
      case "shadow": {
        const id = "sh" + el.dataset.i; const x = ctx.shadow[+el.dataset.i];
        if (ctx.recording === id) { stopRec(); ctx.recording = null; rerenderKeepScroll(); break; }
        stopRec(); ctx.recording = id; if (window.speechSynthesis) window.speechSynthesis.cancel();
        recHandle = startRecognition({
          onText: (t) => { x.said = t; },
          onEnd: (t) => { x.said = t || x.said; x.score = similarity(x.s, x.said); record(ctx.unit.id, "listening", x.score >= 70); dayLog().speakingWords += words(x.said).length; save(); ctx.recording = null; rerenderKeepScroll(); }
        });
        if (!recHandle) ctx.recording = null;
        rerenderKeepScroll(); break;
      }
      case "rec": {
        const id = el.dataset.id; const st = ctx.sp[id];
        if (ctx.recording === id) { stopRec(); break; }
        stopRec(); ctx.recording = id; recStart = Date.now(); st.text = ""; st.feedback = "";
        recHandle = startRecognition({
          onText: (t) => { st.text = t; const tr = $("#tr-" + id); if (tr) tr.textContent = t; },
          onEnd: (t) => { st.text = t || st.text; st.secs = Math.round((Date.now() - recStart) / 1000); ctx.recording = null; record(ctx.unit ? ctx.unit.id : curUnit().id, "speaking", words(st.text).length >= 40); dayLog().speakingWords += words(st.text).length; save(); rerenderKeepScroll(); }
        });
        if (!recHandle) { ctx.recording = null; break; }
        rerenderKeepScroll();
        recTimer = setInterval(() => { const tm = $("#timer-" + id); if (tm) tm.textContent = "⏺ " + Math.round((Date.now() - recStart) / 1000) + " s"; }, 500);
        break;
      }
      case "aiSpeak": {
        const id = el.dataset.id; const st = ctx.sp[id]; const fb = $("#fb-" + id);
        el.disabled = true; fb.innerHTML = '<p class="muted">El profesor está escuchando tu respuesta…</p>';
        try {
          const su = C[unitIndex(el.dataset.unit)] || curUnit();
          const r = await window.AI.reviewSpeaking({ level: su.level, prompt: su.speaking, transcript: st.text, seconds: st.secs });
          st.feedback = r.text; st.score = r.score; if (r.score != null) record(ctx.unit ? ctx.unit.id : curUnit().id, "speaking", r.score >= 7);
          save(); fb.innerHTML = md(r.text);
        } catch (err) { fb.innerHTML = `<p class="pill bad">${esc(err.message)}</p>`; }
        el.disabled = false; break;
      }
      case "finishStep": {
        const need = el.dataset.need; const u = curUnit();
        if (need === "learn") { if (!quizDone("learn")) return toast("Responde los ejercicios primero"); addCards(u); }
        if (need === "practice") {
          if (!quizDone("practice")) return toast("Completa los ejercicios primero");
          if (!S.homework.find((h) => h.unitId === u.id)) S.homework.push({ id: u.id + "-" + Date.now(), unitId: u.id, task: u.writing, assigned: today(), due: addDays(today(), 2), status: "pending" });
          addCards(u);
        }
        if (need === "listen" && !ctx.shadow.some((x) => x.score != null) && !ctx.dict.some((x) => x.score != null)) return toast("Haz al menos un shadowing o dictado");
        if (need === "speak") {
          const minW = minWords(u);
          const best = Math.max(0, ...Object.values(ctx.sp || {}).map((x) => words(x.text).length));
          if (!best) return toast("Graba tu respuesta primero 🎙");
          if (best < minW) return toast(`${TEACHER} dice: necesitas al menos ${minW} palabras. Llevas ${best}. ¡Habla un poco más!`);
        }
        if (need === "practice" && !(ctx.drill && ctx.drill.done)) return toast("Termina el entrenamiento con " + TEACHER + " (responder en voz alta)");
        const score = need === "test" ? quizScore("test") : need === "learn" || need === "practice" ? quizScore(need) : null;
        const mins = Math.max(5, Math.round((Date.now() - (ctx.started || Date.now())) / 60000));
        const wasUnit = S.progress.unit; const xpBefore = dayXP(S.log[today()]);
        const stepName = PLAN[S.progress.step].name;
        completeStep(mins, score);
        go("today");
        if (need === "test" && S.progress.unit > wasUnit) celebrate({ icon: "🏁", title: "¡Unidad aprobada!", sub: `${u.title}: ${score}% en el examen.`, xpBefore, canDo: (window.CAN_DO || {})[u.id] });
        else if (need === "test") { toast("Necesitas " + PASS + "%. Repasa y vuelve a intentarlo 💪"); }
        else celebrate({ icon: "✅", title: `¡Clase completada!`, sub: `${u.title} · ${stepName}${score != null ? " · " + score + "% de aciertos" : ""}`, xpBefore });
        break;
      }
      case "flip": ctx.flip = true; render(); break;
      case "grade": {
        const xpBefore = ctx.revXp != null ? ctx.revXp : (ctx.revXp = dayXP(S.log[today()]));
        const c = dueCards()[0]; if (c) { sfx(+el.dataset.q > 0); gradeCard(c, +el.dataset.q); touchStreak(); save(); }
        ctx.flip = false; ctx.revN = (ctx.revN || 0) + 1; render();
        if (!dueCards().length) { celebrate({ icon: "🔁", title: "¡Repaso al día!", sub: `Repasaste ${ctx.revN} tarjetas. Tu memoria te lo agradece.`, xpBefore }); ctx.revXp = null; ctx.revN = 0; }
        break;
      }
      case "warmup": go("review", { warm: buildWarmup() }); break;
      case "listened": {
        const l = dayLog();
        if (!l.listened) { l.listened = true; l.minutes += 10; touchStreak(); save(); setTimeout(render, 300); toast("🎧 Escucha marcada. Repite en voz alta las frases que entiendas."); }
        break;
      }
      case "warmAns": {
        const w = ctx.warm; const q = w.items[w.i]; const ok = +el.dataset.i === q.a; sfx(ok);
        if (ok) w.right++; record(q.unitId, "grammar", ok, ok ? null : { q: q.q, correct: q.o[q.a], pick: q.o[+el.dataset.i] });
        toast(ok ? "✅ Correcto" : "❌ Era: " + q.o[q.a]); w.i++; save(); render(); break;
      }
      case "openHw": stopRec(); go("homework", { hwId: el.dataset.id }); break;
      case "studyUnit": go("unit", { unitId: el.dataset.unit }); break;
      case "newPrompt": {
        const done = C.slice(0, Math.max(1, S.progress.unit + 1)); const cur = ctx.freeUnit;
        const pool = done.length > 1 ? done.filter((u) => u.id !== cur) : done;
        ctx.freeUnit = pool[Math.floor(Math.random() * pool.length)].id; ctx.sp = {}; ctx.writeMode = {}; render(); break;
      }
      case "writeMode": { ctx.writeMode = ctx.writeMode || {}; ctx.writeMode[el.dataset.id] = el.dataset.on === "1"; stopRec(); ctx.recording = null; rerenderKeepScroll(); break; }
      case "resetChat": ctx.chat.history = []; ctx.chat.ended = false; ctx.chat.summary = null; ctx.chat.stage = 1; ctx.chatBusy = false; render(); break;
      case "pickScen": ctx.chat.si = +el.dataset.i; ctx.chat.history = []; ctx.chat.ended = false; ctx.chat.summary = null; ctx.chat.stage = 1; rerenderKeepScroll(); break;
      case "kqStart": {
        const lv = LEVELS.indexOf(currentLevel());
        const list = shuffle(KQ()).slice(0, lv <= 1 ? 6 : 8);
        ctx.kq = { i: 0, list, done: [], res: null }; ctx.kqHint = false; render();
        speak(`Hi ${firstName()}! I'm ${TEACHER}. Let's talk. ${list[0].q}`);
        break;
      }
      case "kqSay": speak(ctx.kq.list[ctx.kq.i].q); break;
      case "kqHint": ctx.kqHint = true; { const inp = $("#kqInput"); ctx.kqDraft = inp ? inp.value : ""; } rerenderKeepScroll(); break;
      case "kqNext": {
        const k = ctx.kq; k.i++; k.res = null;
        if (k.i >= k.list.length) { const xpBefore = dayXP(S.log[today()]); dayLog().convs = (dayLog().convs || 0) + 1; save(); render(); celebrate({ icon: "🗣", title: "¡Hablaste con " + TEACHER + "!", sub: `${k.done.length} preguntas respondidas en inglés.`, xpBefore }); speak("Great job today! See you next time!"); }
        else { rerenderKeepScroll(); speak(k.list[k.i].q); }
        break;
      }
      case "askEx": { const t = $("#askInput"); if (t) { t.value = el.dataset.q; t.focus(); } ctx.askDraft = el.dataset.q; break; }
      case "askMore": { const x = (S.asks || [])[+el.dataset.i]; ctx.askDraft = x && x.r && x.r.phrase ? `Sobre “${x.r.phrase}”: ` : ""; rerenderKeepScroll(); const t = $("#askInput"); if (t) { t.focus(); window.scrollTo(0, 0); } break; }
      case "askSave": {
        const x = (S.asks || [])[+el.dataset.i]; const r = x && x.r; if (!r || !r.phrase) break;
        const id = "ask:" + r.phrase.toLowerCase().slice(0, 60);
        S.cards[id] = { id, en: r.phrase, es: r.meaning || "", ex: (r.examples && r.examples[0] && r.examples[0][0]) || "", unitId: "custom", box: 0, due: today() };
        save(); sfx(true); toast("➕ Guardada en tus tarjetas"); rerenderKeepScroll(); break;
      }
      case "askListen": { const r = ((S.asks || [])[+el.dataset.i] || {}).r || {}; speakEs([r.meaning, r.why, r.when, r.careful].filter(Boolean).join(". ").replace(/[*_#`]/g, "")); break; }
      case "klNext": { const u = curUnit(); const k = klState(u); try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {} k.i++; save(); render(); window.scrollTo(0, 0); break; }
      case "klRestart": { const u = curUnit(); S.kl = null; ctx.klB = null; ctx.kls = null; save(); render(); window.scrollTo(0, 0); break; }
      case "klSay": speak(el.dataset.text, klSlow(curUnit())); break;
      case "klScene": {
        const u = curUnit(); const b = klBeats(u)[klState(u).i]; const sc = (b.L || klBeats(u)[1].L).scene;
        const who = [...new Set(sc.lines.map((l) => l[0]))];
        const r0 = S.settings.rate; if (el.dataset.slow) S.settings.rate = r0 * 0.75;
        const FEM_N = /^(kate|ana|rosa|lucy|julia|eva|kim|paula|nora|sara|sofia|emma|mia|lisa|amy|nina|meg|tina|hannah|gina|liz|grandma|emily|carla|rachel|anna|laura|jen|maya|dana|anna|mom|her|she|amy|\{name\})$/i;
        speakLines(sc.lines.map(([w, en]) => { const f = w === "Kate" || /^kate$/i.test(w); const g = FEM_N.test(w) ? "f" : /^(guests|guide|clerk|barista|man|manager|receptionist|reporter|host|guest|visitor|landlord|best man|consultant|client)$/i.test(w) ? "" : "m";
          return { text: klName(en), voice: f ? 0 : who.indexOf(w) + 1, g }; }));
        S.settings.rate = r0;
        if (b.t === "scene") { ctx.kls.plays = (ctx.kls.plays || 0) + 1; rerenderKeepScroll(); }
        break;
      }
      case "klPick": {
        const u = curUnit(); const k = klState(u); const b = klBeats(u)[k.i]; if (ctx.kls.pick != null) break;
        const i = +el.dataset.i; const ok = i === b.c.a; ctx.kls.pick = i; k.n++; if (ok) k.ok++;
        sfx(ok); record(u.id, "listening", ok); save(); rerenderKeepScroll(); break;
      }
      case "klSug": { const inp = $("#klInput"); if (inp) inp.value = el.dataset.text; ctx.kls.draft = el.dataset.text; speak(el.dataset.text, klSlow(curUnit())); break; }
      case "klHelp": ctx.kls.help = true; rerenderKeepScroll(); break;
      case "klRetry": ctx.kls.fb = null; rerenderKeepScroll(); break;
      case "klSkip": {
        const u = curUnit(); const k = klState(u); const q = klBeats(u)[k.i].q; k.n++;
        ctx.kls.fb = { ok: false, skip: true, why: "" }; record(u.id, "speaking", false);
        const m = q.sug && q.sug[0] ? klName(q.sug[0][0]) : ""; if (m && !k.said.some((x) => x[0] === m)) k.said.push([m, klName(q.sug[0][1] || "")]);
        save(); rerenderKeepScroll(); if (m) speak(m, klSlow(u)); break;
      }
      case "klMic": {
        const input = $("#klInput");
        if (ctx.recording === "kl") { stopRec(); ctx.recording = null; el.textContent = "🎙 Hablar"; break; }
        stopRec(); ctx.recording = "kl"; el.textContent = "⏹ Terminar";
        recHandle = startRecognition({ onText: (t) => { input.value = t; }, onEnd: (t) => { ctx.recording = null; el.textContent = "🎙 Hablar"; if (t) input.value = t; } });
        if (!recHandle) { ctx.recording = null; el.textContent = "🎙 Hablar"; }
        break;
      }
      case "klFinish": {
        const u = curUnit(); const xpBefore = dayXP(S.log[today()]); const k = klState(u); const sc = k.n ? Math.round((100 * k.ok) / k.n) : null;
        klFinish(u); go("today");
        celebrate({ icon: "👩‍🏫", title: "¡Clase con " + TEACHER + " completada!", sub: `${u.title}${sc != null ? " · " + sc + "% de respuestas bien" : ""}. Ahora: la tarea y el examen.`, xpBefore });
        break;
      }
      case "pzOpen": pzStart(+el.dataset.i); render(); window.scrollTo(0, 0); break;
      case "pzBack": ctx.pz = null; render(); break;
      case "pzPlace": { const z = ctx.pz; const k = z.placed.findIndex((x) => x == null); const x = +el.dataset.x; if (k >= 0) z.placed[k] = x; else z.placed.push(x); z.msg = ""; z.bad = null; rerenderKeepScroll(); break; }
      case "pzUnplace": { const z = ctx.pz; const k = +el.dataset.k; z.placed[k] = null; while (z.placed.length && z.placed[z.placed.length - 1] == null) z.placed.pop(); z.msg = ""; z.bad = null; rerenderKeepScroll(); break; }
      case "pzClear": Object.assign(ctx.pz, { placed: [], msg: "", bad: null }); rerenderKeepScroll(); break;
      case "pzCheck": pzCheck(); rerenderKeepScroll(); break;
      case "pzNext": { const z = ctx.pz; z.i++; if (z.i >= PZ()[z.step].items.length) { S.puzzle = S.puzzle || { done: {} }; S.puzzle.done[z.step] = true; save(); z.fin = true; sfx(true); } else pzLoad(); rerenderKeepScroll(); break; }
      case "callStart": {
        const c = (ctx.call = { topic: el.dataset.t, hist: [], fixes: [], turns: 0, cc: true, busy: false, ringing: true, t0: Date.now() });
        document.body.classList.add("in-call"); callRing(); render();
        clearInterval(window.__callTick); window.__callTick = setInterval(() => { const t = document.getElementById("callTimer"); if (!ctx.call || ctx.call.ended) return clearInterval(window.__callTick); if (t) t.textContent = callClock(ctx.call); }, 1000);
        setTimeout(() => { if (ctx.call === c) { c.ringing = false; callTurn(null); } }, 1300);
        break;
      }
      case "callKb": if (ctx.call) { ctx.call.kb = !ctx.call.kb; rerenderKeepScroll(); const i = $("#callInput"); if (i) i.focus(); } break;
      case "callNew": ctx.call = null; document.body.classList.remove("in-call"); render(); break;
      case "callSkip": callContinue(); break;
      case "callEs": if (ctx.call) { ctx.call.showEs = true; rerenderKeepScroll(); } break;
      case "callCC": if (ctx.call) { ctx.call.cc = !ctx.call.cc; rerenderKeepScroll(); } break;
      case "callHint": if (ctx.call) { const inp = $("#callInput"); ctx.callDraft = inp ? inp.value : ""; ctx.call.hint = ctx.call.hintNext || { en: "Can you say that again, please?", es: "¿Puedes repetirlo, por favor?" }; rerenderKeepScroll(); if (ctx.call.hint) speak(ctx.call.hint.en, 0.85); } break;
      case "callRepeat": if (ctx.call) { const p = ctx.call.pending; const last = [...ctx.call.hist].reverse().find((h) => h.who === "kate"); const t = p ? p.fix : last ? last.en : ""; if (t) callTalk(t); } break;
      case "callEnd": if (ctx.call) { stopRec(); ctx.recording = null; ctx.call.dur = callClock(ctx.call); ctx.call.ended = true; document.body.classList.remove("in-call"); clearInterval(window.__callTick); speak(`Bye ${firstName()}! Great talking to you.`); save(); render(); } break;
      case "callMic": {
        const c = ctx.call; if (!c) break;
        if (ctx.recording === "call") { clearTimeout(c.sil); stopRec(); break; }
        try { if (window.APP_TTS) window.APP_TTS.stop().catch(() => {}); if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
        c.talking = false; stopRec(); ctx.recording = "call"; rerenderKeepScroll();
        recHandle = startRecognition({
          onText: (t) => { const l = $("#callLive"); if (l) l.textContent = "🎙 " + t; clearTimeout(c.sil); if (t.trim()) c.sil = setTimeout(() => { if (ctx.recording === "call") stopRec(); }, 2200); },
          onEnd: (t) => { clearTimeout(c.sil); ctx.recording = null; if (t && t.trim()) callTurn(t.trim()); else rerenderKeepScroll(); } });
        if (!recHandle) { ctx.recording = null; c.kb = true; rerenderKeepScroll(); }
        break;
      }
      case "kqMic": {
        const input = $("#kqInput");
        if (ctx.recording === "kq") { stopRec(); ctx.recording = null; el.textContent = "🎙 Hablar"; break; }
        stopRec(); ctx.recording = "kq"; el.textContent = "⏹ Terminar";
        recHandle = startRecognition({ onText: (t) => { input.value = t; }, onEnd: (t) => { ctx.recording = null; el.textContent = "🎙 Hablar"; if (t) input.value = t; } });
        if (!recHandle) { ctx.recording = null; el.textContent = "🎙 Hablar"; }
        break;
      }
      case "pickKateVoice": {
        if (el.dataset.src === "claude") { S.settings.voiceSrc = "claude"; S.settings.claudeVoice = el.dataset.v; }
        else { S.settings.voiceSrc = "device"; S.settings.voice = el.dataset.v; S.settings.vfix1 = true; }
        save(); rerenderKeepScroll(); speak(`Hi ${firstName()}! I'm ${TEACHER}. Do you like my voice?`); break;
      }
      case "endChat": sendChat("(Wrap up now: the student wants to finish. Close the conversation naturally in character, one or two sentences, then the 🏁 line.)", true); break;
      case "restartChat": ctx.chat.history = []; ctx.chat.ended = false; ctx.chat.summary = null; ctx.chat.stage = 1; sendChat(`(The student is ready. Start the conversation in character with a short, friendly greeting and ONE easy question. Name: ${firstName()}.)`, true); break;
      case "startChat": sendChat(`(The student is ready. Start the conversation in character with a short, friendly greeting and ONE easy question. Name: ${firstName()}.)`, true); break;
      case "useSugg": { const inp = $("#chatInput"); speak(el.dataset.text); if (inp) { inp.value = el.dataset.text; inp.focus(); } else toast("Primero toca “Empezar”"); break; }
      case "chatMic": {
        const input = $("#chatInput");
        if (ctx.recording === "chat") { stopRec(); ctx.recording = null; el.textContent = "🎙"; break; }
        stopRec(); ctx.recording = "chat"; el.textContent = "⏹";
        recHandle = startRecognition({ onText: (t) => { input.value = t; }, onEnd: (t) => { ctx.recording = null; el.textContent = "🎙"; if (t) { input.value = t; sendChat(t); } } });
        if (!recHandle) { ctx.recording = null; el.textContent = "🎙"; }
        break;
      }
      case "ics": buildICS(); break;
      case "export": {
        saveFile("english-coach-backup-" + today() + ".json", JSON.stringify({ ...S, settings: { ...S.settings, apiKey: "" } }, null, 1), "application/json"); break;
      }
      case "reset":
        if (!ctx.confirmReset) { ctx.confirmReset = true; rerenderKeepScroll(); break; }
        S = defaults(); save(); go("today"); toast("Progreso borrado"); break;
      case "cancelReset": ctx.confirmReset = false; rerenderKeepScroll(); break;
    }
  });

  function afterSceneStep() {
    const sc = SCENES().find((x) => x.id === ctx.sceneId); const st = ctx.sc;
    if (st.i >= sc.lines.length && !st.finished) {
      st.finished = true;
      const mine = sc.lines.filter((l) => l[0] === "Tú").length;
      const score = Math.round((st.ok / Math.max(1, mine)) * 100);
      S.scenes = S.scenes || {};
      S.scenes[sc.id] = { date: today(), score: Math.max(score, (S.scenes[sc.id] || {}).score || 0) };
      sc.expressions.forEach(([e, m]) => addCard("real", e, m, "📍 " + sc.title));
      sc.lines.filter((l) => l[0] === "Tú").forEach((l) => addCard("real", sceneText(l[1]), sceneText(l[2]), "📍 " + sc.title));
      const xpBefore = dayXP(S.log[today()]);
      const lg = dayLog(); lg.scenes = (lg.scenes || 0) + 1; touchStreak(); save();
      setTimeout(() => celebrate({ icon: sc.icon, title: "¡Escena completada!", sub: `${sc.title}: ${score}% a la primera.`, xpBefore, closeLabel: "Ver mi resultado" }), 50);
    } else if (st.i < sc.lines.length && sc.lines[st.i][0] !== "Tú" && st.phase === "prompt") {
      speak(sceneText(sc.lines[st.i][3] || sc.lines[st.i][1]));
    }
    rerenderKeepScroll();
  }
  function rerenderKeepScroll() { const y = window.scrollY; render(); window.scrollTo(0, y); }

  async function sendChat(text, hidden) {
    const chat = ctx.chat; if (!text.trim() || ctx.chatBusy) return;
    const turns = chat.history.filter((m) => m.role === "user" && !m.hidden).length;
    if (!hidden && turns >= 14) text = text.trim() + "\n(Note for Kate: this conversation is long enough. Reply to this, then close it naturally and add the 🏁 line.)";
    chat.history.push({ role: "user", content: text.trim(), hidden: !!hidden });
    ctx.chatBusy = true; render(); scrollChat();
    try {
      const sc = SCENARIOS[chat.si || 0];
      let reply = await window.AI.chat({ level: currentLevel(), scenario: sc.en, history: chat.history, stages: sc.stages });
      // Si Kate quiere cerrar antes de la última etapa y no te despediste, sigue con la siguiente etapa
      const kk = parseKate(reply);
      const bye = /\b(bye|see (you|ya)|good ?night|take care|have a (good|great|nice)|tomorrow|later|gotta go|have to go|leav(e|ing))\b/i.test(text);
      if (kk.end && !hidden && !bye && sc.stages && (kk.stage || 0) < sc.stages.length - 1) {
        const next = sc.stages[Math.min(sc.stages.length - 1, (kk.stage || chat.stage || 1))];
        reply = await window.AI.chat({ level: currentLevel(), scenario: sc.en, stages: sc.stages, history: chat.history.concat([{ role: "assistant", content: reply }, { role: "user", content: `(Kate, don't end the conversation yet: the student didn't say goodbye. Continue naturally with the next stage: ${next[1]}. Follow the output format, without the 🏁 line.)` }]) });
      }
      const st = parseKate(reply).stage; if (st) chat.stage = st;
      chat.history.push({ role: "assistant", content: reply });
      if (!hidden) dayLog().speakingWords += words(text).length;
      touchStreak(); save();
      const k = parseKate(reply);
      if (k.tip) { const [fix, why] = k.tip.split(" — "); addCard("conv", fix.replace(/[“”"]/g, ""), why ? "✔ forma correcta: " + why.slice(0, 120) : "forma correcta"); save(); }
      ctx.chatBusy = false; render(); speak(k.en); scrollChat();
      if (k.end) finishChat();
    } catch (err) { chat.history.pop(); ctx.chatBusy = false; render(); toast(err.message); }
  }
  // Cierre: resumen, frases a las tarjetas y celebración
  async function finishChat() {
    const chat = ctx.chat; if (chat.ended) return;
    chat.ended = true; chat.summary = null; ctx.chatBusy = true; render(); scrollChat();
    const xpBefore = dayXP(S.log[today()]);
    const sc = SCENARIOS[chat.si || 0];
    const transcript = chat.history.filter((m) => !m.hidden).map((m) => (m.role === "user" ? "Student: " + m.content : "Kate: " + parseKate(m.content).en)).join("\n");
    let items = [], note = "";
    try {
      const txt = await window.AI.chatSummary({ level: currentLevel(), scenario: sc.es, transcript });
      txt.split("\n").map((l) => l.trim()).forEach((l) => {
        if (l.startsWith("📌")) { const [en, es, when] = l.replace(/^📌\s*/, "").split("|").map((x) => (x || "").trim()); if (en && es) items.push([en, es, when || ""]); }
        else if (l.startsWith("⭐")) note = l.replace(/^⭐\s*/, "");
      });
    } catch (err) { /* sin resumen: guardamos las frases sugeridas que usó */ }
    if (!items.length) {
      chat.history.filter((m) => m.role === "assistant").forEach((m) => parseKate(m.content).options.forEach(([en, es]) => items.push([en, es, sc.es])));
      items = items.slice(0, 8);
    }
    let added = 0; items.forEach(([en, es, when]) => { if (addCard("conv", en, es, when ? "📍 " + when + " (" + sc.es + ")" : sc.es)) added++; });
    const lg = dayLog(); lg.convs = (lg.convs || 0) + 1; touchStreak(); save();
    chat.summary = { items, note, added };
    ctx.chatBusy = false; render(); scrollChat();
    celebrate({ icon: sc.icon, title: "¡Conversación completada!", sub: `${sc.es}. ${items.length} frases guardadas en tus tarjetas para repasar.`, xpBefore, closeLabel: "Ver mi resumen" });
  }
  function scrollChat() { const b = $("#chat"); if (b) b.scrollTop = b.scrollHeight; const f = $(".chat-form"); if (f) f.scrollIntoView({ block: "nearest" }); }

  document.addEventListener("click", (e) => { if (e.target.id === "celebrate" || e.target.id === "vsheet") e.target.hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { $("#celebrate").hidden = true; $("#vsheet").hidden = true; } });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.action === "cj") { ctx.cj[el.dataset.k] = el.value; if (el.dataset.k === "verb") { const v = G().verbs.find((x) => x[0] === el.value); ctx.cj.comp = v ? v[4] : ""; } if (el.dataset.k === "type" && el.value !== "q") ctx.cj.wh = ""; rerenderKeepScroll(); return; }
    if (el.dataset.action === "import" && el.files[0]) {
      const r = new FileReader();
      r.onload = () => { try { const d = JSON.parse(r.result); const key = S.settings.apiKey; S = { ...defaults(), ...d }; S.settings.apiKey = key; save(); toast("Datos importados"); go("today"); } catch (err) { toast("Archivo no válido"); } };
      r.readAsText(el.files[0]);
    }
  });
  document.addEventListener("input", (e) => {
    if (e.target.name === "text" && $("#wc")) $("#wc").textContent = words(e.target.value).length + " palabras";
    if (e.target.dataset && e.target.dataset.action === "cjc") {
      ctx.cj.comp = e.target.value; const r = conjugate(ctx.cj); const b = $(".big-sent");
      if (b) b.lastChild.textContent = " " + r.full; const sc = $(".result .sent"); if (sc) sc.outerHTML = chips(r.parts);
    }
    if (e.target.id === "verbSearch") {
      const q = e.target.value.toLowerCase().trim();
      document.querySelectorAll(".vitem").forEach((r) => { r.hidden = !!q && !r.dataset.search.includes(q); });
      if (q && !document.querySelector(".vitem:not([hidden])") && ctx.vcat !== "all") { ctx.vcat = "all"; rerenderKeepScroll(); const i = $("#verbSearch"); if (i) { i.value = q; i.focus(); i.dispatchEvent(new Event("input", { bubbles: true })); } }
    }
    if (e.target.id === "vsearch") {
      const q = e.target.value.toLowerCase().trim();
      document.querySelectorAll(".vrow").forEach((r) => { r.hidden = !!q && !r.dataset.search.includes(q); });
      document.querySelectorAll(".vgroup").forEach((g) => { g.hidden = !!q && !g.querySelector(".vrow:not([hidden])"); });
    }
  });

  document.addEventListener("submit", async (e) => {
    const f = e.target; const kind = f.dataset.form; if (!kind) return;
    e.preventDefault();
    const fd = new FormData(f);
    if (kind === "onboard") {
      S.profile = { name: fd.get("name").trim(), goal: fd.get("goal"), minutes: +fd.get("minutes"), created: today() };
      S.settings.studyTime = fd.get("studyTime") || "19:00"; S.settings.reviewTime = fd.get("reviewTime") || "08:00";
      const tmp = S.profile; S.profile = null; // aún en onboarding
      if (fd.get("base") === "zero") { ctx = { result: "A1", pending: tmp }; finishOnboarding(); return; }
      ctx = { stage: "test", qs: placementQuestions(), i: 0, answers: [], pending: tmp };
      render(); return;
    }
    if (kind === "dict") {
      const x = ctx.dict[+f.dataset.i]; x.typed = fd.get("t"); x.score = similarity(x.s, x.typed);
      record(ctx.unit.id, "listening", x.score >= 80, x.score >= 80 ? null : { q: "Dictado", correct: x.s, pick: x.typed }); save(); rerenderKeepScroll(); return;
    }
    if (kind === "askAI") {
      const out = $("#aiAnswer"); out.innerHTML = '<p class="muted">Pensando…</p>';
      try { out.innerHTML = md(await window.AI.explain({ level: currentLevel(), question: `Tema: ${ctx.unit.grammar.name}. Pregunta del estudiante: ${fd.get("q")}. Responde breve con 3 ejemplos.` })); }
      catch (err) { out.innerHTML = `<p class="pill bad">${esc(err.message)}</p>`; }
      return;
    }
    if (kind === "hw") {
      const h = S.homework.find((x) => x.id === f.dataset.id); const text = fd.get("text") || "";
      h.submission = text; save();
      if (e.submitter && e.submitter.value === "save") { toast("Borrador guardado"); return; }
      if (words(text).length < 20) { toast("Escribe al menos 20 palabras"); return; }
      const u = C[unitIndex(h.unitId)]; const out = $("#hwfb");
      e.submitter.disabled = true;
      let r;
      if (window.AI.enabled()) {
        out.innerHTML = '<p class="muted">El profesor está corrigiendo tu tarea…</p>';
        try { r = await window.AI.reviewWriting({ level: u.level, unit: u, task: h.task, text }); }
        catch (err) { toast(err.message); r = autoReview(u, text); r.text = `> ⚠️ ${err.message}\n\n` + r.text; }
      } else r = autoReview(u, text);
      h.feedback = r.text; h.score = r.score; h.status = "reviewed"; h.reviewed = today(); dayLog().hw = (dayLog().hw || 0) + 1;
      record(u.id, "writing", (r.score || 0) >= 7);
      const xpBeforeHw = dayXP(S.log[today()]);
      dayLog().minutes += 20; touchStreak(); save();
      out.innerHTML = md(r.text); e.submitter.disabled = false;
      celebrate({ icon: "📝", title: "¡Tarea entregada!", sub: r.score != null ? `Nota: ${r.score}/10. Revisa la corrección debajo.` : "Revisa la corrección debajo.", xpBefore: xpBeforeHw, closeLabel: "Ver la corrección" }); return;
    }
    if (kind === "kateBuild") {
      const es = (fd.get("es") || "").trim(); if (!es) return;
      ctx.kb = { es, busy: true }; rerenderKeepScroll();
      try {
        const txt = await window.AI.explain({ level: currentLevel(), question: `La estudiante quiere decir en inglés (de Estados Unidos, natural, como lo diría un nativo): "${es}"
Responde EXACTAMENTE con este formato:
✅ oración en inglés | traducción literal al español
🧱 pieza en inglés = pieza en español (función: quién / verbo / ayudante / qué / dónde / cuándo / conector)
(una línea 🧱 por cada pieza, en el orden de la oración en inglés)
## ¿Por qué se arma así?
(3 a 5 viñetas cortas: orden, tiempo verbal, “to” entre verbos, preposiciones, diferencias con el español)
## Otras formas naturales de decirlo
(2 variaciones: una más casual y una más formal)` });
        const res = { en: "", es: "", blocks: [], rest: [] };
        const roleOf = (f) => /quién/i.test(f) ? "who" : /ayudante/i.test(f) ? "aux" : /verbo/i.test(f) ? "verb" : /dónde/i.test(f) ? "where" : /cuándo/i.test(f) ? "when" : /conector/i.test(f) ? "link" : "what";
        txt.split("\n").forEach((l) => {
          const t = l.trim();
          if (t.startsWith("✅")) { const [en, es2] = t.replace(/^✅\s*/, "").split("|").map((x) => x.trim()); res.en = en; res.es = es2 || ""; }
          else if (t.startsWith("🧱")) { const m = t.replace(/^🧱\s*/, "").match(/^(.*?)\s*=\s*(.*?)\s*\((?:función:\s*)?(.*?)\)\s*$/i); if (m) res.blocks.push([roleOf(m[3]), m[1], m[2]]); }
          else res.rest.push(l);
        });
        res.rest = res.rest.join("\n");
        ctx.kb = { es, res }; save();
      } catch (err) { ctx.kb = { es }; toast(err.message); }
      rerenderKeepScroll(); return;
    }
    if (kind === "cpAnswer") { const t = (fd.get("t") || "").trim(); if (!t) { toast("Escribe tu respuesta, o toca “No sé”"); return; } cpCheck(t); return; }
    if (kind === "gSpell") {
      const g = ctx.game; const it = g.items[g.i].it; const t = (fd.get("t") || "").trim().toLowerCase().replace(/^(a|an|the)\s+/, "");
      if (!t) return; gameAnswer(t === it[0].toLowerCase(), t); return;
    }
    if (kind === "askKate") {
      const q = (fd.get("q") || "").trim(); if (!q) { toast("Escribe tu pregunta"); return; } if (ctx.askBusy) return;
      askKate(q); return;
    }
    if (kind === "klAnswer") {
      const t = (fd.get("t") || "").trim(); if (!t) { toast("Escribe o dicta tu respuesta, o toca “No sé, muéstrame”"); return; }
      if (ctx.kls && ctx.kls.busy) return; stopRec(); ctx.recording = null; klEvaluate(curUnit(), t); return;
    }
    if (kind === "callSend") { const t = (fd.get("t") || "").toString().trim(); if (t) callTurn(t); return; }
    if (kind === "kqAnswer") {
      const t = (fd.get("t") || "").trim(); if (!t || (ctx.kq && ctx.kq.busy)) return;
      stopRec(); ctx.recording = null; kqEvaluate(t); return;
    }
    if (kind === "revCheck") {
      const card = dueCards()[0]; const t = (fd.get("t") || "").trim(); if (!card) return;
      ctx.revTyped = { id: card.id, text: t, score: t ? similarity(card.en.split(" / ")[0], t) : 0 };
      ctx.flip = true; if (t) dayLog().speakingWords += words(t).length; save(); rerenderKeepScroll(); return;
    }
    if (kind === "goalDate") {
      S.settings.goalDate = fd.get("goalDate") || ""; save(); rerenderKeepScroll();
      toast(S.settings.goalDate ? "Fecha meta guardada" : "Fecha meta quitada"); return;
    }
    if (kind === "addCard") {
      const en = (fd.get("en") || "").trim(), es = (fd.get("es") || "").trim();
      if (!en || !es) return;
      const id = "custom:" + en.toLowerCase().slice(0, 60);
      S.cards[id] = { id, en, es, ex: (fd.get("ex") || "").trim(), unitId: "custom", box: 0, due: today() };
      save(); ctx.vfilter = "mine"; render(); toast("Tarjeta guardada: la repasarás hoy"); return;
    }
    if (kind === "lxSpeak") {
      const it = ctx.lx.items[ctx.lx.i]; it.text = (fd.get("t") || "").trim(); const n = words(it.text).length;
      const need = ctx.lx.lv === "A1" ? 12 : ctx.lx.lv === "A2" ? 25 : 40;
      const en = (it.text.toLowerCase().match(/\b(i|you|he|she|we|they|is|are|am|the|a|and|my|to|in|have|was|it)\b/g) || []).length;
      it.score = n >= need && en >= 3 ? 1 : n >= need / 2 && en >= 2 ? 0.5 : 0; it.result = it.score >= 0.5;
      it.note = `<br>Escribiste <b>${n}</b> palabras (meta: ${need}). ${it.score === 1 ? "¡Muy bien, cumpliste la meta!" : it.score ? "Vas bien, pero di más: cuándo, dónde, con quién, por qué." : "Necesitas decir mucho más en inglés."}`;
      sfx(it.result); record(it.unitId, "speaking", it.result); dayLog().speakingWords += n; save(); rerenderKeepScroll(); return;
    }
    if (kind === "typedSpeak") {
      const st = ctx.sp[f.dataset.id]; st.text = (fd.get("t") || "").trim(); st.secs = 0; st.feedback = ""; st.typed = true;
      if (st.text) { record(ctx.unit ? ctx.unit.id : curUnit().id, "speaking", words(st.text).length >= 40); dayLog().speakingWords += words(st.text).length; save(); toast("Respuesta guardada: mira tu resultado en el paso 4"); }
      rerenderKeepScroll(); return;
    }
    if (kind === "chat") { const v = fd.get("m"); f.reset(); stopRec(); ctx.recording = null; sendChat(v); return; }
    if (kind === "settings") {
      const s = S.settings;
      s.studyTime = fd.get("studyTime"); s.reviewTime = fd.get("reviewTime");
      s.days = fd.getAll("day").map(Number); s.rate = parseFloat(fd.get("rate")); s.voice = fd.get("voice");
      if (fd.has("voiceSrc")) { s.voiceSrc = fd.get("voiceSrc"); s.vfix1 = true; }
      if (fd.has("claudeVoice")) s.claudeVoice = fd.get("claudeVoice");
      if (fd.has("apiKey")) { s.apiKey = (fd.get("apiKey") || "").trim(); s.model = fd.get("model"); }
      S.profile.name = fd.get("name") || S.profile.name; S.profile.goal = fd.get("goal");
      const wantNotify = fd.get("notify") === "on";
      if (wantNotify && "Notification" in window && Notification.permission !== "granted") {
        const p = await Notification.requestPermission(); s.notify = p === "granted";
        if (p === "granted") notify("✅ Alarmas activadas", `Te avisaré a las ${s.studyTime} para tu clase.`);
      } else s.notify = wantNotify;
      save(); toast("Ajustes guardados"); render(); return;
    }
  });

  function finishOnboarding() {
    const p = ctx.pending || { name: "Student", goal: "C1", minutes: 30, created: today() };
    p.startLevel = ctx.result;
    S.profile = p;
    S.progress = { unit: unitIndex(ctx.result.toLowerCase() + "-1"), step: 0 };
    save(); go("class");
  }

  // ───────────────────────── Inicio ─────────────────────────
  document.querySelectorAll(".nav button").forEach((b) => b.addEventListener("click", () => { stopRec(); go(b.dataset.view); }));
  $("#settingsBtn").addEventListener("click", () => S.profile && go("settings"));
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
  render();
  checkAlarms();
  setInterval(checkAlarms, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { checkAlarms(); if (view === "today") render(); } });
})();

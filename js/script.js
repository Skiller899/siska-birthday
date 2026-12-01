/* =========================================================
   Narodeninový kvíz pre Sisku – BRAINIT BOX
   ========================================================= */
(() => {
  "use strict";

  /* ---------- NASTAVENIA ---------- */
  const CONFIG = {
    hintAfter: 2,                // po koľkých zlých pokusoch sa ukáže nápoveda
    musicVolume: 0.35,
    saveProgress: true,          // pamätá si, kde Siska skončila (reset: pridaj ?reset na koniec odkazu)
    // Krúžok na fotke BRAINIT boxu. Pozícia v % od ľavého a horného okraja fotky.
    boxMarker: { show: false, x: 50, y: 50 }
  };

  const FILES = {
    questions: "data/questions.txt",
    options: "data/options.txt",
    answers: "data/answers.txt",
    hints: "data/hints.txt",
    wrong: "data/wrong.txt"
  };
  const STORAGE_KEY = "siska-quiz-progress-abcd";
  const LETTERS = ["A", "B", "C", "D"];
  const GIFT_STAGES = 5;         // mašľa, pásky, obal vrchnáka, obal krabice, otvorenie

  /* ---------- POMOCNÍCI ---------- */
  const $ = (id) => document.getElementById(id);

  // Riadky súboru: prázdne riadky a riadky začínajúce # sa ignorujú
  const parseLines = (text) =>
    text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

  const store = {
    load() {
      if (!CONFIG.saveProgress) return null;
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
    },
    save(data) {
      if (!CONFIG.saveProgress) return;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { /* nič */ }
    },
    clear() { try { localStorage.removeItem(STORAGE_KEY); } catch { /* nič */ } }
  };

  /* ---------- STAV ---------- */
  let quiz = [];       // [{ q, options: [A, B, C, D], correct: 0–3, hint }]
  let wrongLines = [];
  let current = 0;
  let wrongCount = 0;
  let lastWrong = -1;
  let busy = false;

  /* ---------- OBRAZOVKY ---------- */
  function show(screenId) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("is-active"));
    $(screenId).classList.add("is-active");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------- DARČEK ---------- */
  // Darček sa rozbaľuje po krokoch, každá správna odpoveď = jeden krok:
  // 1 celá mašľa → 2 pásky → 3 obal vrchnáka → 4 obal krabice → 5 vrchnák odletí a darček sa otvorí
  function updateGift(animate) {
    const g = $("gift");
    const stage = quiz.length ? Math.round(current * GIFT_STAGES / quiz.length) : 0;
    if (!animate) g.classList.add("no-anim");
    g.querySelectorAll("[data-step]").forEach((p) => p.classList.toggle("is-gone", Number(p.dataset.step) <= stage));
    g.classList.toggle("is-open", stage >= GIFT_STAGES);
    if (!animate) { void g.offsetWidth; requestAnimationFrame(() => g.classList.remove("no-anim")); }
  }

  function shakeGift() {
    const g = $("gift");
    g.classList.remove("is-shake");
    void g.offsetWidth;
    g.classList.add("is-shake");
  }

  /* ---------- KVÍZ ---------- */
  function renderQuestion(animate) {
    const item = quiz[current];
    $("qStep").textContent = "Otázka " + (current + 1) + " z " + quiz.length;
    $("qText").textContent = item.q;
    $("feedback").textContent = "";
    $("feedback").className = "feedback";
    const box = $("choices");
    box.innerHTML = "";
    item.options.forEach((text, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "choice";
      b.dataset.index = i;
      const letter = document.createElement("span");
      letter.className = "choice__letter";
      letter.textContent = LETTERS[i];
      const label = document.createElement("span");
      label.className = "choice__text";
      label.textContent = text;
      b.append(letter, label);
      b.addEventListener("click", () => choose(i));
      box.appendChild(b);
    });
    $("hintText").textContent = item.hint;
    $("hint").hidden = wrongCount < CONFIG.hintAfter;
    renderAttempts();

    if (animate) {
      const card = $("qCard");
      card.classList.remove("is-swapping");
      void card.offsetWidth;
      card.classList.add("is-swapping");
    }
  }

  function renderAttempts() {
    const el = $("attempts");
    el.innerHTML = "";
    if (wrongCount === 0 || wrongCount >= CONFIG.hintAfter) return;
    for (let i = 0; i < CONFIG.hintAfter; i++) {
      const dot = document.createElement("span");
      if (i < wrongCount) dot.className = "on";
      el.appendChild(dot);
    }
  }

  function randomWrong() {
    if (!wrongLines.length) return "Nie, nie. Skús to znova!";
    let i;
    do { i = Math.floor(Math.random() * wrongLines.length); }
    while (wrongLines.length > 1 && i === lastWrong);
    lastWrong = i;
    return wrongLines[i];
  }

  function choose(index) {
    if (busy || current >= quiz.length) return;
    const btn = $("choices").children[index];
    if (!btn || btn.disabled) return;
    const fb = $("feedback");

    if (index !== quiz[current].correct) {
      wrongCount++;
      btn.classList.add("is-wrong");
      btn.disabled = true;
      fb.textContent = randomWrong();
      fb.className = "feedback is-wrong";
      if (wrongCount === CONFIG.hintAfter) $("hint").hidden = false;
      renderAttempts();
      shakeGift();
      store.save({ current, wrongCount });
      if (navigator.vibrate) navigator.vibrate(80);
      return;
    }

    // Správne
    busy = true;
    btn.classList.add("is-right");
    [...$("choices").children].forEach((b) => { b.disabled = true; });
    fb.textContent = current === quiz.length - 1 ? "Áno! Darček sa otvára…" : "Správne! Ideme ďalej…";
    fb.className = "feedback is-right";

    current++;
    wrongCount = 0;
    updateGift(true);
    // posledná otázka: krabica sa otvára – hneď spusti pesničku; inak krátka fanfára
    if (current >= quiz.length) fanfare(); else correctSound();
    const r = $("gift").getBoundingClientRect();
    confetti.burst((r.left + r.width / 2) / innerWidth, (r.top + r.height * 0.35) / innerHeight, 40);

    setTimeout(() => {
      busy = false;
      if (current >= quiz.length) {
        store.save({ current, wrongCount: 0, done: true });
        showEnvelope();
      } else {
        store.save({ current, wrongCount });
        renderQuestion(true);
      }
    }, current >= quiz.length ? 1300 : 1600);
  }

  /* ---------- OBÁLKA A LIST ---------- */
  // Po otvorení krabice z nej vyjde obálka so šípkou; po kliknutí sa otvorí list s básňou.
  function showEnvelope() {
    const card = $("qCard");
    card.classList.add("is-done");
    $("qStep").textContent = "Hotovo! 🎉";
    $("qText").textContent = "Krabica je otvorená… a niečo v nej na teba čaká. Klikni na obálku. 💌";
    $("choices").innerHTML = "";
    $("feedback").textContent = "";
    $("feedback").className = "feedback";
    $("attempts").innerHTML = "";
    $("hint").hidden = true;
    card.classList.remove("is-swapping");
    void card.offsetWidth;
    card.classList.add("is-swapping");
    $("envelopeBtn").hidden = false;
    $("envelopeHint").hidden = false;
  }

  function renderLetter(text) {
    const stanzas = [];
    let cur = [];
    text.split(/\r?\n/).forEach((raw) => {
      const line = raw.trim();
      if (line.startsWith("#")) return;
      if (!line) { if (cur.length) { stanzas.push(cur); cur = []; } return; }
      cur.push(line);
    });
    if (cur.length) stanzas.push(cur);
    const body = $("letterBody");
    body.innerHTML = "";
    stanzas.forEach((lines) => {
      const p = document.createElement("p");
      lines.forEach((line) => {
        const span = document.createElement("span");
        span.className = "letter__line";
        span.textContent = line;
        p.appendChild(span);
      });
      body.appendChild(p);
    });
  }

  const letter = {
    timers: [],
    reread: false,   // true = list otvorený znova z konca, tlačidlo ho len zavrie
    clear() { this.timers.forEach(clearTimeout); this.timers = []; },
    open(reread = false) {
      this.reread = reread;
      $("letterNext").textContent = reread ? "Zavrieť list ❤️" : "Pokračovať 🎉";
      const el = $("letter");
      const paper = el.querySelector(".letter__paper");
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.clear();
      el.className = "letter";
      el.hidden = false;
      paper.scrollTop = 0;
      document.body.classList.add("no-scroll");
      $("envelopeHint").hidden = true;
      void el.offsetWidth;
      if (reduce) {
        el.classList.add("is-in", "is-opening", "is-reading");
      } else {
        el.classList.add("is-in");
        this.timers.push(setTimeout(() => el.classList.add("is-opening"), 550));
        this.timers.push(setTimeout(() => el.classList.add("is-reading"), 1550));
      }
      this.timers.push(setTimeout(() => paper.focus({ preventScroll: true }), reduce ? 50 : 1650));
    },
    close() {
      this.clear();
      const el = $("letter");
      el.hidden = true;
      el.className = "letter";
      document.body.classList.remove("no-scroll");
    },
    isOpen() { return !$("letter").hidden; }
  };

  // Klávesnica: A/B/C/D alebo 1–4
  function onKey(e) {
    if (letter.isOpen()) { if (e.key === "Escape") letter.close(); return; }
    if (!$("screen-quiz").classList.contains("is-active") || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toUpperCase();
    let i = LETTERS.indexOf(k);
    if (i < 0 && k >= "1" && k <= "4") i = Number(k) - 1;
    if (i >= 0) { e.preventDefault(); choose(i); }
  }

  /* ---------- FINÁLE ---------- */
  function startFinale() {
    music.stop();
    show("screen-final1");
    fanfare();
    confetti.rain(5000);
  }

  function setupBoxPhoto() {
    const img = $("boxImg");
    const marker = $("boxMarker");
    const showFallback = () => { img.hidden = true; marker.hidden = true; $("boxFallback").hidden = false; };
    img.addEventListener("error", showFallback);
    if (img.complete && img.naturalWidth === 0) showFallback();
    if (CONFIG.boxMarker.show) {
      marker.style.left = CONFIG.boxMarker.x + "%";
      marker.style.top = CONFIG.boxMarker.y + "%";
      marker.hidden = false;
    }
  }

  /* ---------- ZVUK ---------- */
  let audioCtx = null;
  const getCtx = () => {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    return audioCtx;
  };

  const music = {
    el: null, available: true, muted: false,
    init() {
      this.el = $("quizMusic");
      this.el.volume = CONFIG.musicVolume;
      this.el.addEventListener("error", () => { this.available = false; $("musicToggle").hidden = true; });
      $("musicToggle").addEventListener("click", () => this.toggle());
    },
    play() {
      if (!this.available || this.muted) return;
      const p = this.el.play();
      if (p) p.then(() => { $("musicToggle").hidden = false; }).catch(() => {});
    },
    stop() { this.el.pause(); $("musicToggle").hidden = true; },
    toggle() {
      this.muted = !this.muted;
      const btn = $("musicToggle");
      btn.classList.toggle("is-muted", this.muted);
      btn.setAttribute("aria-label", this.muted ? "Zapnúť hudbu" : "Vypnúť hudbu");
      this.muted ? this.el.pause() : this.el.play().catch(() => {});
    }
  };

  // Finále: zahrá The Birthday Song.mp3, ak chýba, zahrá sa syntetizovaná fanfára
  function fanfare() {
    const el = $("celebrationSound");
    if (!el.paused && !el.ended) return; // pesnička už hrá – nespúšťaj znova
    el.currentTime = 0;
    el.volume = 0.8;
    const p = el.play();
    if (p) p.catch(synthFanfare); else synthFanfare();
  }

  // Krátka "ta-da" fanfára pri správnej odpovedi (otázky 1 až predposledná)
  function correctSound() {
    const ctx = getCtx();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    // G4 C5 E5 rýchlo hore, potom akord C dur (C5 E5 G5 C6)
    const notes = [
      [392.00, 0, .12], [523.25, .1, .12], [659.25, .2, .12],
      [523.25, .32, .75], [659.25, .32, .75], [783.99, .32, .75], [1046.5, .32, .8]
    ];
    const t0 = ctx.currentTime + 0.03;
    const master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    notes.forEach(([f, start, dur]) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + start);
      g.gain.linearRampToValueAtTime(.5, t0 + start + .015);
      g.gain.exponentialRampToValueAtTime(.001, t0 + start + dur);
      osc.connect(g).connect(master);
      osc.start(t0 + start);
      osc.stop(t0 + start + dur + .05);
    });
    // trblietky navrchu
    [2093, 2637, 3136].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const s = t0 + .38 + i * .07;
      osc.type = "sine";
      osc.frequency.value = f;
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(.18, s + .01);
      g.gain.exponentialRampToValueAtTime(.001, s + .35);
      osc.connect(g).connect(master);
      osc.start(s);
      osc.stop(s + .4);
    });
  }

  function synthFanfare() {
    const ctx = getCtx();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    // C5 C5 C5 G5 … E5 G5 C6
    const notes = [
      [523.25, 0, .14], [523.25, .16, .14], [523.25, .32, .14], [783.99, .48, .5],
      [659.25, 1.05, .16], [783.99, 1.23, .16], [1046.5, 1.41, .9]
    ];
    const t0 = ctx.currentTime + 0.05;
    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
    notes.forEach(([f, start, dur]) => {
      [1, 2.005].forEach((mult, k) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = k ? "triangle" : "sawtooth";
        osc.frequency.value = f * (k ? 1 : 0.5) * (k ? 1 : mult);
        g.gain.setValueAtTime(0, t0 + start);
        g.gain.linearRampToValueAtTime(k ? .6 : .35, t0 + start + .02);
        g.gain.exponentialRampToValueAtTime(.001, t0 + start + dur);
        osc.connect(g).connect(master);
        osc.start(t0 + start);
        osc.stop(t0 + start + dur + .05);
      });
    });
  }

  /* ---------- KONFETY ---------- */
  // Plátno sa pri každom snímku meria podľa svojej skutočnej veľkosti na obrazovke,
  // takže na mobile (skrývanie lišty prehliadača, otočenie) sa konfety nedeformujú.
  const confetti = (() => {
    const canvas = $("confetti");
    const ctx = canvas.getContext("2d");
    const colors = ["#FF5FA2", "#FFC94D", "#3EE0B0", "#B98CFF", "#6EC8FF", "#FFFFFF"];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let parts = [], running = false, rainUntil = 0, dpr = 1, W = 0, H = 0;

    function fit() {
      const w = canvas.clientWidth || innerWidth;
      const h = canvas.clientHeight || innerHeight;
      const d = Math.min(window.devicePixelRatio || 1, 2);
      if (w === W && h === H && d === dpr) return;
      W = w; H = h; dpr = d;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    const small = () => W < 600;
    const limit = () => (small() ? 280 : 650);

    const make = (x, y, burst) => {
      const s = small() ? .8 : 1;
      return {
        x, y,
        vx: burst ? (Math.random() - .5) * 10 * s : (Math.random() - .5) * 2,
        vy: burst ? -(Math.random() * 8 + 4) * s : Math.random() * 2 + 2,
        w: (Math.random() * 6 + 5) * s, h: (Math.random() * 9 + 6) * s,
        rot: Math.random() * Math.PI, vr: (Math.random() - .5) * .3,
        color: colors[(Math.random() * colors.length) | 0],
        shape: Math.random() < .25 ? "circle" : "rect",
        life: 0
      };
    };

    function loop() {
      fit();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (Date.now() < rainUntil && parts.length < limit()) {
        const n = reduce ? 1 : small() ? 2 : 4;
        for (let i = 0; i < n; i++) parts.push(make(Math.random() * W, -20, false));
      }
      parts.forEach((p) => {
        p.vy += .18; p.vx *= .99; p.vy = Math.min(p.vy, 6);
        p.x += p.vx + Math.sin(p.life / 12) * .6; p.y += p.vy; p.rot += p.vr; p.life++;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.scale(1, Math.cos(p.life / 8)); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
        ctx.restore();
      });
      parts = parts.filter((p) => p.y < H + 40 && p.x > -60 && p.x < W + 60);
      if (parts.length || Date.now() < rainUntil) requestAnimationFrame(loop);
      else { running = false; ctx.clearRect(0, 0, W, H); }
    }
    const start = () => { if (!running) { running = true; requestAnimationFrame(loop); } };

    return {
      burst(fx, fy, n = 60) {
        fit();
        const x = fx * W, y = fy * H;
        const count = Math.round(n * (reduce ? .25 : small() ? .6 : 1));
        for (let i = 0; i < count; i++) parts.push(make(x, y, true));
        start();
      },
      rain(ms) {
        rainUntil = Date.now() + ms;
        this.burst(.2, .35, 80); this.burst(.8, .35, 80);
        start();
      }
    };
  })();

  /* ---------- NAČÍTANIE DÁT ---------- */
  async function loadData() {
    const entries = await Promise.all(
      Object.entries(FILES).map(async ([key, url]) => {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(url + " (" + res.status + ")");
        return [key, parseLines(await res.text())];
      })
    );
    const d = Object.fromEntries(entries);
    if (!d.questions.length) throw new Error("questions.txt je prázdny");
    const n = d.questions.length;
    if (d.options.length !== n || d.answers.length !== n || d.hints.length !== n) {
      throw new Error("počet riadkov nesedí (otázky " + n + ", možnosti " + d.options.length + ", odpovede " + d.answers.length + ", nápovedy " + d.hints.length + ")");
    }
    quiz = d.questions.map((q, i) => {
      const options = d.options[i].split("|").map((o) => o.trim());
      if (options.length !== 4 || options.some((o) => !o)) throw new Error("otázka " + (i + 1) + " nemá presne 4 možnosti A–D");
      const correct = LETTERS.indexOf(d.answers[i].trim().toUpperCase());
      if (correct < 0) throw new Error("odpoveď k otázke " + (i + 1) + " musí byť A, B, C alebo D");
      return { q, options, correct, hint: d.hints[i] };
    });
    wrongLines = d.wrong;

    try {
      const res = await fetch("data/letter.txt", { cache: "no-store" });
      if (res.ok) renderLetter(await res.text());
    } catch { /* list je nepovinný */ }
  }

  /* ---------- ŠTART ---------- */
  async function init() {
    if (new URLSearchParams(location.search).has("reset")) store.clear();

    music.init();
    setupBoxPhoto();

    document.addEventListener("keydown", onKey);
    $("envelopeBtn").addEventListener("click", () => letter.open());
    $("letterNext").addEventListener("click", () => {
      const reread = letter.reread;
      letter.close();
      if (reread) $("backToLetter").focus({ preventScroll: true }); else startFinale();
    });
    $("backToLetter").addEventListener("click", () => letter.open(true));
    $("toFinal2").addEventListener("click", () => { show("screen-final2"); confetti.burst(.5, .3, 50); });
    $("toFinal3").addEventListener("click", () => {
      show("screen-final3");
      fanfare();
      confetti.rain(3000);
    });

    const startBtn = $("startBtn");
    try {
      await loadData();
    } catch (err) {
      startBtn.textContent = "Nedá sa načítať";
      const e = $("loadError");
      e.textContent = location.protocol === "file:"
        ? "Stránku treba otvoriť cez webový server (napr. GitHub Pages), nie priamo zo súboru."
        : "Chyba v dátach: " + err.message;
      e.hidden = false;
      return;
    }

    const saved = store.load();
    if (saved && saved.current > 0 && saved.current <= quiz.length) {
      current = saved.current;
      wrongCount = saved.wrongCount || 0;
    }
    updateGift(false);

    startBtn.disabled = false;
    startBtn.textContent = current >= quiz.length ? "Znova k darčeku" : current > 0 ? "Pokračovať" : "Začať";

    startBtn.addEventListener("click", () => {
      getCtx() && audioCtx.state === "suspended" && audioCtx.resume();
      // odomknutie zvuku pre mobily (hlavne iPhone), aby pesnička vo finále zahrala
      const song = $("celebrationSound");
      if (song.paused) {
        song.muted = true;
        const u = song.play();
        if (u) u.then(() => { song.pause(); song.currentTime = 0; song.muted = false; }).catch(() => { song.muted = false; });
      }
      if (current >= quiz.length) { show("screen-quiz"); showEnvelope(); fanfare(); return; }
      show("screen-quiz");
      renderQuestion(false);
    });
  }

  init();
})();

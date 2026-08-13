(function () {
  const STORAGE_SETTINGS = "afterimage-settings";
  const STORAGE_RECORDS = "afterimage-records";
  const game = window.Afterimage;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const els = {
    themeBtn: document.getElementById("theme-btn"),
    themeLabel: document.getElementById("theme-label"),
    soundBtn: document.getElementById("sound-btn"),
    modeGrid: document.getElementById("mode-grid"),
    startBtn: document.getElementById("start-btn"),
    records: document.getElementById("records"),
    legend: document.getElementById("legend"),
    playKey: document.getElementById("play-key"),
    menu: document.getElementById("view-menu"),
    play: document.getElementById("view-play"),
    summary: document.getElementById("view-summary"),
    score: document.getElementById("stat-score"),
    streak: document.getElementById("stat-streak"),
    livesStat: document.getElementById("lives-stat"),
    lives: document.getElementById("stat-lives"),
    clockLabel: document.getElementById("clock-label"),
    clock: document.getElementById("stat-clock"),
    kicker: document.getElementById("progress-kicker"),
    iris: document.getElementById("iris"),
    field: document.getElementById("field"),
    prompt: document.getElementById("prompt"),
    hint: document.getElementById("hint"),
    form: document.getElementById("answer-form"),
    input: document.getElementById("answer-input"),
    submit: document.getElementById("submit-btn"),
    chips: document.getElementById("chips"),
    feedback: document.getElementById("feedback"),
    leaveBtn: document.getElementById("leave-btn"),
    overlay: document.getElementById("leave"),
    leaveCancel: document.getElementById("leave-cancel"),
    leaveConfirm: document.getElementById("leave-confirm"),
    summaryTitle: document.getElementById("summary-title"),
    summaryGrid: document.getElementById("summary-grid"),
    review: document.getElementById("review"),
    againBtn: document.getElementById("again-btn"),
    menuBtn: document.getElementById("menu-btn"),
    live: document.getElementById("live"),
  };

  const state = {
    config: game.normalizeConfig(loadSettings()),
    records: loadRecords(),
    session: null,
    current: null,
    resolving: false,
    raf: 0,
    flashTimer: 0,
    tickArmed: false,
    audio: null,
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(state.config));
    } catch {
      // Ignore quota / private-mode failures.
    }
  }

  function loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_RECORDS);
      return raw ? game.applyRecord(JSON.parse(raw), {}) : game.emptyRecords();
    } catch {
      return game.emptyRecords();
    }
  }

  function saveRecords() {
    try {
      localStorage.setItem(STORAGE_RECORDS, JSON.stringify(state.records));
    } catch {
      // Ignore quota / private-mode failures.
    }
  }

  function announce(text) {
    els.live.textContent = text;
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.config.theme);
    const daylight = state.config.theme === "daylight";
    els.themeLabel.textContent = daylight ? "Daylight" : "Safelight";
    els.themeBtn.setAttribute("aria-pressed", String(daylight));
  }

  function applySound() {
    els.soundBtn.setAttribute("aria-pressed", String(state.config.sound));
    els.soundBtn.setAttribute("aria-label", state.config.sound ? "Sound on" : "Sound off");
    els.soundBtn.textContent = state.config.sound ? "Sound" : "Muted";
  }

  function ensureAudio() {
    if (!state.config.sound) {
      return null;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) {
      return null;
    }
    if (!state.audio) {
      state.audio = new Ctor();
    }
    if (state.audio.state === "suspended") {
      state.audio.resume();
    }
    return state.audio;
  }

  function tone(freq, duration, type, gain) {
    const ctx = ensureAudio();
    if (!ctx) {
      return;
    }
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.value = freq;
    amp.gain.value = gain || 0.035;
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.stop(ctx.currentTime + duration);
  }

  function playCorrect() {
    tone(880, 0.08, "sine", 0.03);
    window.setTimeout(function () {
      tone(1320, 0.1, "sine", 0.03);
    }, 70);
  }

  function playMiss() {
    tone(160, 0.16, "triangle", 0.05);
  }

  function playTick() {
    tone(740, 0.05, "square", 0.018);
  }

  function showView(name) {
    els.menu.hidden = name !== "menu";
    els.play.hidden = name !== "play";
    els.summary.hidden = name !== "summary";
  }

  function renderModes() {
    els.modeGrid.innerHTML = "";
    game.MODE_LIST.forEach(function (id) {
      const spec = game.MODES[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.setAttribute("aria-pressed", String(state.config.mode === id));
        btn.innerHTML =
          '<span class="choice-label">' +
          spec.label +
          '</span><span class="choice-blurb">' +
          (id === "daily"
            ? "Today is " + game.dailyId() + ". Same twenty on every machine."
            : spec.blurb) +
          "</span>";
      btn.addEventListener("click", function () {
        state.config.mode = id;
        saveSettings();
        renderModes();
      });
      els.modeGrid.appendChild(btn);
    });
  }

  function markEl(shape, color, size) {
    const wrap = document.createElement("span");
    wrap.className = "legend-item";
    wrap.setAttribute("data-color", color || "blue");
    const mark = document.createElement("span");
    mark.className = "mark " + shape;
    if (size) {
      mark.style.width = size;
      mark.style.height = size;
    }
    wrap.appendChild(mark);
    return wrap;
  }

  function renderLegend(node, compact) {
    node.innerHTML = "";
    game.SHAPES.forEach(function (shape) {
      const item = markEl(shape.id, "blue", compact ? "18px" : "22px");
      const label = document.createElement("span");
      label.textContent = shape.label;
      item.appendChild(label);
      node.appendChild(item);
    });
    game.COLORS.forEach(function (color) {
      const item = markEl("square", color.id, compact ? "16px" : "20px");
      const label = document.createElement("span");
      label.textContent = color.label;
      item.appendChild(label);
      node.appendChild(item);
    });
  }

  function recordLine(mode) {
    const spec = game.MODES[mode];
    const slot = state.records[mode] || {};
    if (mode === "daily") {
      if (!slot.date) {
        return "—";
      }
      return slot.score + " · " + slot.accuracy + "% · " + slot.date;
    }
    if (!slot.plays) {
      return "—";
    }
    if (mode === "drift") {
      return slot.bestScore + " · streak " + (slot.bestStreak || 0);
    }
    if (mode === "warmup") {
      return slot.bestScore + " · " + slot.plays + " play" + (slot.plays === 1 ? "" : "s");
    }
    return slot.bestScore + " · " + (slot.bestAccuracy || 0) + "%";
  }

  function renderRecords() {
    els.records.innerHTML = "";
    game.MODE_LIST.forEach(function (id) {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = game.MODES[id].label;
      const value = document.createElement("strong");
      value.textContent = recordLine(id);
      li.appendChild(name);
      li.appendChild(value);
      els.records.appendChild(li);
    });
  }

  function stopTimers() {
    if (state.raf) {
      window.cancelAnimationFrame(state.raf);
      state.raf = 0;
    }
    if (state.flashTimer) {
      window.clearTimeout(state.flashTimer);
      state.flashTimer = 0;
    }
    state.tickArmed = false;
  }

  function livesMarkup(lives, max) {
    if (!max) {
      return "—";
    }
    const on = "●";
    const off = "○";
    let text = "";
    for (let i = 0; i < max; i += 1) {
      text += i < lives ? on : off;
    }
    return text;
  }

  function renderHud() {
    const session = state.session;
    const spec = game.modeSpec(session.mode);
    const current = state.current;
    els.score.textContent = String(session.score);
    els.streak.textContent = String(session.streak);
    if (spec.lives) {
      els.livesStat.hidden = false;
      els.lives.textContent = livesMarkup(session.lives, spec.lives);
    } else {
      els.livesStat.hidden = true;
    }
    const total = spec.endless ? 0 : spec.trials;
    els.kicker.textContent = spec.endless
      ? "Prompt " + (session.index + 1)
      : "Prompt " + Math.min(session.index + 1, total) + " / " + total;
    if (current && current.params.timeLimit) {
      els.clockLabel.textContent = "Time";
    } else {
      els.clockLabel.textContent = "Elapsed";
    }
  }

  function renderBoard(board, faded) {
    els.field.innerHTML = "";
    els.field.classList.toggle("is-afterimage", Boolean(faded));
    board.forEach(function (glyph) {
      const card = document.createElement("article");
      card.className = "glyph";
      card.setAttribute("data-color", glyph.color);
      const mark = document.createElement("div");
      mark.className = "mark " + glyph.shape;
      const word = document.createElement("div");
      word.className = "glyph-word";
      word.textContent = glyph.word;
      card.appendChild(mark);
      card.appendChild(word);
      els.field.appendChild(card);
    });
  }

  function renderChips(question, board) {
    els.chips.innerHTML = "";
    game.chipsFor(question, board).forEach(function (label) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = label;
      btn.addEventListener("click", function () {
        if (state.resolving || !state.current || !state.current.open) {
          return;
        }
        els.input.value = label;
        submitAnswer();
      });
      els.chips.appendChild(btn);
    });
  }

  function setPrompt(text, hint) {
    els.prompt.textContent = text;
    if (hint) {
      els.hint.hidden = false;
      els.hint.textContent = hint;
    } else {
      els.hint.hidden = true;
      els.hint.textContent = "";
    }
  }

  function setFeedback(text, kind) {
    els.feedback.textContent = text;
    els.feedback.classList.toggle("is-success", kind === "ok");
    els.feedback.classList.toggle("is-error", kind === "bad");
  }

  function setIris(remaining, limit) {
    if (!limit) {
      els.iris.style.setProperty("--t", "100%");
      els.iris.classList.remove("is-warn");
      return;
    }
    const ratio = Math.max(0, Math.min(1, remaining / limit));
    els.iris.style.setProperty("--t", (ratio * 100).toFixed(2) + "%");
    els.iris.classList.toggle("is-warn", remaining <= 2000);
  }

  function formatClock(remaining, limit, elapsed) {
    if (limit) {
      const seconds = Math.max(0, remaining / 1000);
      return seconds.toFixed(1) + "s";
    }
    return game.formatElapsed(elapsed);
  }

  function tick(now) {
    const current = state.current;
    if (!current || !current.open) {
      return;
    }
    const elapsed = now - current.startedAt;
    const remaining = current.deadline ? current.deadline - now : 0;
    els.clock.textContent = formatClock(remaining, current.params.timeLimit, elapsed);
    setIris(remaining, current.params.timeLimit);
    if (current.params.timeLimit && remaining <= 2000 && remaining > 0 && !state.tickArmed) {
      state.tickArmed = true;
      playTick();
    }
    if (current.params.timeLimit && remaining <= 0) {
      resolveTrial({ timedOut: true });
      return;
    }
    state.raf = window.requestAnimationFrame(tick);
  }

  function startClock() {
    const current = state.current;
    current.startedAt = performance.now();
    current.deadline = current.params.timeLimit ? current.startedAt + current.params.timeLimit : 0;
    current.open = true;
    els.input.disabled = false;
    els.submit.disabled = false;
    els.input.focus();
    state.raf = window.requestAnimationFrame(tick);
  }

  function presentTrial() {
    const current = state.current;
    const flashMs = reducedMotion ? 0 : current.params.flashMs;
    renderHud();
    renderBoard(current.board, false);
    els.playKey.hidden = !current.params.showKey;
    setFeedback("", "");
    els.input.value = "";
    els.input.disabled = true;
    els.submit.disabled = true;
    els.chips.innerHTML = "";
    current.open = false;

    if (flashMs) {
      setPrompt("Look.");
      announce("Look at the field.");
      state.flashTimer = window.setTimeout(function () {
        renderBoard(current.board, true);
        revealQuestion();
      }, flashMs);
    } else {
      revealQuestion();
    }
  }

  function revealQuestion() {
    const question = state.current.question;
    setPrompt(question.prompt, question.hint || "");
    renderChips(question, state.current.board);
    announce(question.prompt + (question.hint ? ". " + question.hint : ""));
    startClock();
  }

  function highlightFocus(ok) {
    const cards = els.field.querySelectorAll(".glyph");
    const focus = state.current.question.focus || [];
    cards.forEach(function (card, index) {
      if (focus.indexOf(index) !== -1) {
        card.classList.add(ok ? "is-focus" : "is-miss");
      }
    });
    els.field.classList.remove("is-afterimage");
  }

  function nextRng() {
    const session = state.session;
    if (session.rng) {
      return session.rng;
    }
    return game.createRng();
  }

  function beginSession() {
    stopTimers();
    const spec = game.modeSpec(state.config.mode);
    const rng = spec.seeded ? game.rngForDaily(new Date()) : game.createRng();
    state.session = {
      mode: spec.id,
      spec: spec,
      rng: rng,
      date: game.dailyId(),
      index: 0,
      score: 0,
      lives: spec.lives || 0,
      streak: 0,
      bestStreak: 0,
      correct: 0,
      total: 0,
      startedAt: Date.now(),
      history: [],
      unfinished: false,
    };
    state.resolving = false;
    showView("play");
    nextTrial();
  }

  function nextTrial() {
    const session = state.session;
    state.current = game.generateTrial(session.mode, session.index, nextRng());
    presentTrial();
  }

  function resolveTrial(result) {
    if (state.resolving || !state.current) {
      return;
    }
    state.resolving = true;
    stopTimers();
    const session = state.session;
    const current = state.current;
    current.open = false;
    const now = performance.now();
    const elapsed = Math.max(0, now - current.startedAt);
    const remaining = current.deadline ? Math.max(0, current.deadline - now) : Math.max(0, 10000 - elapsed);
    const timedOut = Boolean(result.timedOut);
    const given = timedOut ? "" : result.given;
    const check = timedOut
      ? { empty: true, correct: false }
      : game.checkAnswer(current.question, given);
    const correct = !timedOut && check.correct;

    session.total += 1;
    let points = 0;
    if (correct) {
      session.correct += 1;
      session.streak += 1;
      session.bestStreak = Math.max(session.bestStreak, session.streak);
      points = game.scoreTrial({
        correct: true,
        remainingMs: remaining,
        timeLimit: current.params.timeLimit,
        streak: session.streak,
        flash: Boolean(current.params.flashMs),
      });
      session.score += points;
      playCorrect();
    } else {
      session.streak = 0;
      if (session.spec.lives) {
        session.lives = Math.max(0, session.lives - 1);
      }
      playMiss();
    }

    const shown = timedOut ? "(time)" : given || "—";
    session.history.push({
      prompt: current.question.prompt,
      given: shown,
      answer: game.displayAnswer(current.question),
      correct: correct,
      ms: elapsed,
    });

    highlightFocus(correct);
    renderHud();
    if (correct) {
      setFeedback("+" + points + "  ·  " + game.displayAnswer(current.question), "ok");
    } else if (timedOut) {
      setFeedback("Time. " + game.displayAnswer(current.question), "bad");
    } else {
      setFeedback(game.displayAnswer(current.question), "bad");
    }
    announce(els.feedback.textContent);
    els.input.disabled = true;
    els.submit.disabled = true;

    const lastMiss = !correct;
    session.index += 1;
    const done = game.sessionOver(session.spec, session.lives, session.index, lastMiss);

    window.setTimeout(function () {
      state.resolving = false;
      if (done) {
        finishSession(false);
      } else {
        nextTrial();
      }
    }, reducedMotion ? 180 : 720);
  }

  function submitAnswer() {
    if (state.resolving || !state.current || !state.current.open) {
      return;
    }
    const given = els.input.value;
    const check = game.checkAnswer(state.current.question, given);
    if (check.empty) {
      return;
    }
    resolveTrial({ given: given });
  }

  function finishSession(unfinished) {
    stopTimers();
    const session = state.session;
    if (!session) {
      showView("menu");
      return;
    }
    session.unfinished = unfinished;
    const elapsed = Date.now() - session.startedAt;
    const accuracy = game.accuracyPercent(session.correct, session.total);
    const summary = {
      mode: session.mode,
      date: session.date,
      score: session.score,
      accuracy: accuracy,
      bestStreak: session.bestStreak,
    };
    if (!unfinished) {
      state.records = game.applyRecord(state.records, summary);
      saveRecords();
      renderRecords();
    }

    const spec = session.spec;
    els.summaryTitle.textContent = unfinished
      ? "Left the darkroom"
      : spec.endless
        ? "Drift ended"
        : "Trial complete";

    const cells = [
      ["Score", String(session.score)],
      ["Accuracy", accuracy + "%"],
      ["Answered", session.correct + " / " + session.total],
      ["Best streak", String(session.bestStreak)],
      ["Time", game.formatElapsed(elapsed)],
    ];
    els.summaryGrid.innerHTML = "";
    cells.forEach(function (cell) {
      const li = document.createElement("li");
      li.innerHTML = "<span>" + cell[0] + "</span><strong>" + cell[1] + "</strong>";
      els.summaryGrid.appendChild(li);
    });

    els.review.innerHTML = "";
    session.history.slice(-12).forEach(function (row) {
      const item = document.createElement("div");
      item.className = "review-row" + (row.correct ? "" : " is-miss");
      item.innerHTML =
        '<span class="mark-tiny">' +
        (row.correct ? "✓" : "✗") +
        "</span><p>" +
        row.prompt +
        "</p><strong>" +
        row.given +
        " → " +
        row.answer +
        "</strong>";
      els.review.appendChild(item);
    });

    showView("summary");
    announce(els.summaryTitle.textContent + ". Score " + session.score);
  }

  function openLeave() {
    if (els.play.hidden) {
      return;
    }
    els.overlay.hidden = false;
    els.leaveCancel.focus();
  }

  function closeLeave() {
    els.overlay.hidden = true;
    if (!els.play.hidden) {
      els.input.focus();
    }
  }

  function toggleTheme() {
    state.config.theme = state.config.theme === "daylight" ? "safelight" : "daylight";
    saveSettings();
    applyTheme();
  }

  function toggleSound() {
    state.config.sound = !state.config.sound;
    saveSettings();
    applySound();
    if (state.config.sound) {
      playCorrect();
    }
  }

  function onDocumentKey(event) {
    if (event.key === "Escape") {
      if (!els.overlay.hidden) {
        event.preventDefault();
        closeLeave();
        return;
      }
      if (!els.play.hidden) {
        event.preventDefault();
        openLeave();
      }
    }
  }

  function init() {
    applyTheme();
    applySound();
    renderModes();
    renderLegend(els.legend, false);
    renderLegend(els.playKey, true);
    renderRecords();
    showView("menu");

    els.themeBtn.addEventListener("click", toggleTheme);
    els.soundBtn.addEventListener("click", toggleSound);
    els.startBtn.addEventListener("click", beginSession);
    els.form.addEventListener("submit", function (event) {
      event.preventDefault();
      submitAnswer();
    });
    els.leaveBtn.addEventListener("click", openLeave);
    els.leaveCancel.addEventListener("click", closeLeave);
    els.leaveConfirm.addEventListener("click", function () {
      closeLeave();
      finishSession(true);
    });
    els.againBtn.addEventListener("click", beginSession);
    els.menuBtn.addEventListener("click", function () {
      stopTimers();
      state.session = null;
      showView("menu");
    });
    document.addEventListener("keydown", onDocumentKey);
  }

  init();
})();

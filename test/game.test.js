const test = require("node:test");
const assert = require("node:assert/strict");
const game = require("../game.js");

function seeded(n) {
  return game.createRng(game.mulberry32(n));
}

test("normalizeConfig fills defaults and drops unknown values", () => {
  assert.deepEqual(game.normalizeConfig(null), {
    mode: "trial",
    theme: "safelight",
    sound: true,
  });
  assert.deepEqual(game.normalizeConfig({ mode: "arcade", theme: "neon", sound: false }), {
    mode: "trial",
    theme: "safelight",
    sound: false,
  });
  assert.deepEqual(game.normalizeConfig({ mode: "flash", theme: "daylight" }), {
    mode: "flash",
    theme: "daylight",
    sound: true,
  });
});

test("seeded rng is deterministic", () => {
  const a = seeded(42);
  const b = seeded(42);
  const seqA = [a.int(0, 9), a.pick(["x", "y", "z"]), a.unit()];
  const seqB = [b.int(0, 9), b.pick(["x", "y", "z"]), b.unit()];
  assert.deepEqual(seqA, seqB);
});

test("dailyId formats local calendar dates", () => {
  assert.equal(game.dailyId(new Date(2026, 7, 13)), "2026-08-13");
});

test("daily rng is stable for a given date", () => {
  const date = new Date(2026, 7, 13);
  const first = game.rngForDaily(date);
  const second = game.rngForDaily(date);
  const trialA = game.generateTrial("daily", 0, first);
  const trialB = game.generateTrial("daily", 0, second);
  assert.deepEqual(trialA.board, trialB.board);
  assert.equal(trialA.question.prompt, trialB.question.prompt);
  assert.equal(trialA.question.answer, trialB.question.answer);
});

test("generateBoard keeps unique words and requested length", () => {
  const rng = seeded(7);
  const board = game.generateBoard(5, 0.8, rng);
  assert.equal(board.length, 5);
  const words = board.map((glyph) => glyph.word);
  assert.equal(new Set(words).size, words.length);
  board.forEach((glyph) => {
    assert.ok(game.SHAPES.some((item) => item.id === glyph.shape));
    assert.ok(game.COLORS.some((item) => item.id === glyph.color));
    assert.ok(glyph.word.length > 0);
  });
});

test("generated questions match the board for many seeds", () => {
  game.MODE_LIST.forEach((mode) => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = seeded(seed * 17 + mode.length);
      const trial = game.generateTrial(mode, seed % 12, rng);
      assert.equal(
        game.verifyQuestion(trial.board, trial.question),
        true,
        mode + " seed " + seed + " " + trial.question.kind
      );
      const chips = game.chipsFor(trial.question, trial.board);
      assert.ok(chips.length > 0);
    }
  });
});

test("checkAnswer accepts aliases, prefixes, and count words", () => {
  const colorQ = { domain: "color", answer: "purple" };
  assert.equal(game.checkAnswer(colorQ, "Purple").correct, true);
  assert.equal(game.checkAnswer(colorQ, "violet").correct, true);
  assert.equal(game.checkAnswer(colorQ, "pu").correct, true);
  assert.equal(game.checkAnswer(colorQ, "blue").correct, false);
  assert.equal(game.checkAnswer(colorQ, "   ").empty, true);

  const shapeQ = { domain: "shape", answer: "triangle" };
  assert.equal(game.checkAnswer(shapeQ, "tri").correct, true);
  assert.equal(game.checkAnswer(shapeQ, "hex").correct, false);

  const countQ = { domain: "count", answer: "3" };
  assert.equal(game.checkAnswer(countQ, "3").correct, true);
  assert.equal(game.checkAnswer(countQ, "three").correct, true);
  assert.equal(game.checkAnswer(countQ, "four").correct, false);

  const wordQ = { domain: "word", answer: "house" };
  assert.equal(game.checkAnswer(wordQ, "HOUSE").correct, true);
  assert.equal(game.checkAnswer(wordQ, "hou").correct, true);
  assert.equal(game.checkAnswer(wordQ, "hause").correct, true);
  assert.equal(game.checkAnswer(wordQ, "river").correct, false);
});

test("displayAnswer uses catalog labels", () => {
  assert.equal(game.displayAnswer({ domain: "color", answer: "red" }), "Red");
  assert.equal(game.displayAnswer({ domain: "shape", answer: "hexagon" }), "Hexagon");
  assert.equal(game.displayAnswer({ domain: "count", answer: "2" }), "2");
  assert.equal(game.displayAnswer({ domain: "word", answer: "maple" }), "MAPLE");
});

test("scoreTrial rewards speed, streaks, and flash", () => {
  assert.equal(game.scoreTrial({ correct: false }), 0);
  const slow = game.scoreTrial({ correct: true, timeLimit: 7000, remainingMs: 0, streak: 1 });
  const fast = game.scoreTrial({ correct: true, timeLimit: 7000, remainingMs: 7000, streak: 1 });
  assert.equal(slow, 100);
  assert.equal(fast, 150);
  const streaked = game.scoreTrial({
    correct: true,
    timeLimit: 7000,
    remainingMs: 7000,
    streak: 10,
  });
  assert.equal(streaked, 450);
  const flash = game.scoreTrial({
    correct: true,
    timeLimit: 8000,
    remainingMs: 4000,
    streak: 1,
    flash: true,
  });
  assert.equal(flash, 165);
});

test("driftParams grows harder and stays bounded", () => {
  const early = game.driftParams(0);
  const later = game.driftParams(20);
  assert.equal(early.glyphCount, 3);
  assert.ok(later.glyphCount > early.glyphCount);
  assert.ok(later.timeLimit < early.timeLimit);
  assert.ok(later.stroop > early.stroop);
  assert.ok(later.flashMs > 0);
  assert.equal(game.driftParams(99).glyphCount, 6);
  assert.ok(game.driftParams(99).timeLimit >= 2800);
  assert.ok(game.driftParams(99).stroop <= 0.88);
});

test("sessionOver ends trial after N prompts and drift after lives", () => {
  const trial = game.modeSpec("trial");
  assert.equal(game.sessionOver(trial, 3, 20, false), true);
  assert.equal(game.sessionOver(trial, 3, 19, false), false);
  assert.equal(game.sessionOver(trial, 0, 4, true), true);

  const drift = game.modeSpec("drift");
  assert.equal(game.sessionOver(drift, 1, 40, false), false);
  assert.equal(game.sessionOver(drift, 0, 40, true), true);

  const warmup = game.modeSpec("warmup");
  assert.equal(game.sessionOver(warmup, 0, 8, false), true);
});

test("applyRecord keeps best scores and daily highs", () => {
  let records = game.emptyRecords();
  records = game.applyRecord(records, {
    mode: "trial",
    score: 400,
    accuracy: 80,
  });
  records = game.applyRecord(records, {
    mode: "trial",
    score: 300,
    accuracy: 95,
  });
  assert.equal(records.trial.plays, 2);
  assert.equal(records.trial.bestScore, 400);
  assert.equal(records.trial.bestAccuracy, 95);

  records = game.applyRecord(records, {
    mode: "daily",
    date: "2026-08-13",
    score: 500,
    accuracy: 70,
  });
  records = game.applyRecord(records, {
    mode: "daily",
    date: "2026-08-13",
    score: 450,
    accuracy: 90,
  });
  assert.equal(records.daily.score, 500);
  records = game.applyRecord(records, {
    mode: "daily",
    date: "2026-08-14",
    score: 200,
    accuracy: 50,
  });
  assert.equal(records.daily.date, "2026-08-14");
  assert.equal(records.daily.score, 200);
});

test("formatElapsed and accuracyPercent", () => {
  assert.equal(game.formatElapsed(0), "00:00");
  assert.equal(game.formatElapsed(65000), "01:05");
  assert.equal(game.accuracyPercent(0, 0), 100);
  assert.equal(game.accuracyPercent(3, 4), 75);
});

test("levenshtein distance", () => {
  assert.equal(game.levenshtein("house", "house"), 0);
  assert.equal(game.levenshtein("house", "hause"), 1);
  assert.equal(game.levenshtein("red", "blue"), 4);
});

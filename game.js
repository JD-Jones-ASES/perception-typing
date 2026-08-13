/**
 * Board generation, prompts, and scoring for Afterimage.
 * Works in the browser (global Afterimage) and in Node (module.exports).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.Afterimage = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const SHAPES = [
    { id: "circle", label: "Circle", aliases: ["circle", "circ"] },
    { id: "square", label: "Square", aliases: ["square", "sq"] },
    { id: "triangle", label: "Triangle", aliases: ["triangle", "tri"] },
    { id: "diamond", label: "Diamond", aliases: ["diamond", "dia", "rhombus"] },
    { id: "hexagon", label: "Hexagon", aliases: ["hexagon", "hex"] },
  ];

  const COLORS = [
    { id: "red", label: "Red", aliases: ["red"] },
    { id: "blue", label: "Blue", aliases: ["blue"] },
    { id: "yellow", label: "Yellow", aliases: ["yellow"] },
    { id: "green", label: "Green", aliases: ["green"] },
    { id: "purple", label: "Purple", aliases: ["purple", "violet"] },
    { id: "orange", label: "Orange", aliases: ["orange"] },
  ];

  const NEUTRAL_WORDS = [
    "HOUSE",
    "RIVER",
    "STONE",
    "CLOUD",
    "FLAME",
    "MAPLE",
    "QUIET",
    "NORTH",
    "FIELD",
    "GLASS",
    "MUSIC",
    "PAPER",
    "WHEAT",
    "IVORY",
    "STORM",
    "PEARL",
  ];

  const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth"];

  const COUNT_WORDS = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    "0": 0,
    "1": 1,
    "2": 2,
    "3": 3,
    "4": 4,
    "5": 5,
    "6": 6,
  };

  const MODES = {
    warmup: {
      id: "warmup",
      label: "Warmup",
      blurb: "Eight untimed glances. The legend stays on the desk.",
      trials: 8,
      lives: 0,
      timeLimit: 0,
      glyphCount: 3,
      stroop: 0.12,
      flashMs: 0,
      showKey: true,
      endless: false,
      seeded: false,
    },
    trial: {
      id: "trial",
      label: "Trial",
      blurb: "Twenty prompts. Seven seconds. Three misses.",
      trials: 20,
      lives: 3,
      timeLimit: 7000,
      glyphCount: 4,
      stroop: 0.42,
      flashMs: 0,
      showKey: false,
      endless: false,
      seeded: false,
    },
    flash: {
      id: "flash",
      label: "Flash",
      blurb: "The field vanishes. Type the afterimage.",
      trials: 12,
      lives: 3,
      timeLimit: 8000,
      glyphCount: 3,
      stroop: 0.32,
      flashMs: 1300,
      showKey: false,
      endless: false,
      seeded: false,
    },
    drift: {
      id: "drift",
      label: "Drift",
      blurb: "The board grows. The clock shrinks. Interference creeps in.",
      trials: 0,
      lives: 3,
      timeLimit: 9000,
      glyphCount: 3,
      stroop: 0.2,
      flashMs: 0,
      showKey: false,
      endless: true,
      seeded: false,
    },
    daily: {
      id: "daily",
      label: "Daily",
      blurb: "Today’s twenty. Same sequence on every machine.",
      trials: 20,
      lives: 3,
      timeLimit: 7000,
      glyphCount: 4,
      stroop: 0.46,
      flashMs: 0,
      showKey: false,
      endless: false,
      seeded: true,
    },
  };

  const MODE_LIST = ["warmup", "trial", "flash", "drift", "daily"];

  const DEFAULT_CONFIG = {
    mode: "trial",
    theme: "safelight",
    sound: true,
  };

  const EMPTY_RECORDS = {
    warmup: { plays: 0, bestScore: 0 },
    trial: { plays: 0, bestScore: 0, bestAccuracy: 0 },
    flash: { plays: 0, bestScore: 0, bestAccuracy: 0 },
    drift: { plays: 0, bestScore: 0, bestStreak: 0 },
    daily: { date: "", score: 0, accuracy: 0 },
  };

  function createRng(random = Math.random) {
    function unit() {
      const value = typeof random === "function" ? random() : Math.random();
      if (value >= 1) {
        return 0.999999999999;
      }
      if (value < 0) {
        return 0;
      }
      return value;
    }

    return {
      int(min, max) {
        if (max < min) {
          const swap = min;
          min = max;
          max = swap;
        }
        return Math.floor(unit() * (max - min + 1)) + min;
      },
      pick(list) {
        if (!list || !list.length) {
          return undefined;
        }
        return list[Math.floor(unit() * list.length)];
      },
      unit,
    };
  }

  function hashString(text) {
    let h = 1779033703 ^ String(text).length;
    for (let i = 0; i < text.length; i += 1) {
      h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dailyId(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  function rngForDaily(date) {
    return createRng(mulberry32(hashString("afterimage:" + dailyId(date))));
  }

  function findById(list, id) {
    return list.find((item) => item.id === id) || null;
  }

  function colorLabel(id) {
    const found = findById(COLORS, id);
    return found ? found.label : String(id);
  }

  function shapeLabel(id) {
    const found = findById(SHAPES, id);
    return found ? found.label : String(id);
  }

  function shapePlural(id) {
    return shapeLabel(id) + "s";
  }

  function normalizeConfig(raw) {
    const input = raw && typeof raw === "object" ? raw : {};
    const mode = MODE_LIST.includes(input.mode) ? input.mode : DEFAULT_CONFIG.mode;
    const theme = input.theme === "daylight" ? "daylight" : "safelight";
    return {
      mode,
      theme,
      sound: input.sound !== false,
    };
  }

  function modeSpec(modeId) {
    return MODES[MODE_LIST.includes(modeId) ? modeId : "trial"];
  }

  function driftParams(index) {
    const n = Math.max(0, index | 0);
    return {
      glyphCount: Math.min(6, 3 + Math.floor(n / 5)),
      timeLimit: Math.max(2800, 9000 - Math.floor(n / 3) * 450),
      stroop: Math.min(0.88, 0.18 + n * 0.035),
      flashMs: n >= 16 ? Math.max(650, 1500 - (n - 16) * 40) : 0,
    };
  }

  function trialParams(modeId, index) {
    const spec = modeSpec(modeId);
    if (spec.endless) {
      const drift = driftParams(index);
      return {
        glyphCount: drift.glyphCount,
        timeLimit: drift.timeLimit,
        stroop: drift.stroop,
        flashMs: drift.flashMs,
        showKey: false,
        lives: spec.lives,
      };
    }
    return {
      glyphCount: spec.glyphCount,
      timeLimit: spec.timeLimit,
      stroop: spec.stroop,
      flashMs: spec.flashMs,
      showKey: spec.showKey,
      lives: spec.lives,
    };
  }

  function colorNameSet() {
    return new Set(COLORS.map((item) => item.label.toUpperCase()));
  }

  function generateBoard(count, stroop, rng) {
    const size = Math.max(2, Math.min(6, count | 0));
    const board = [];
    const usedWords = new Set();

    for (let i = 0; i < size; i += 1) {
      const shape = rng.pick(SHAPES).id;
      const color = rng.pick(COLORS).id;
      let word;

      if (rng.unit() < stroop) {
        if (rng.unit() < 0.62) {
          word = rng.pick(COLORS.filter((item) => item.id !== color)).label.toUpperCase();
        } else {
          word = rng.pick(SHAPES.filter((item) => item.id !== shape)).label.toUpperCase();
        }
      } else if (rng.unit() < 0.18) {
        word =
          rng.unit() < 0.5
            ? colorLabel(color).toUpperCase()
            : shapeLabel(shape).toUpperCase();
      } else {
        word = rng.pick(NEUTRAL_WORDS);
      }

      let guard = 0;
      while ((!word || usedWords.has(word)) && guard < 20) {
        const unused = NEUTRAL_WORDS.filter((item) => !usedWords.has(item));
        word = unused.length ? rng.pick(unused) : "MARK" + (i + 1);
        guard += 1;
      }
      if (!word || usedWords.has(word)) {
        word = "MARK" + (i + 1);
      }
      usedWords.add(word);
      board.push({ shape, color, word });
    }

    return board;
  }

  function positionPhrase(index, length, rng) {
    const options = [ORDINALS[index]];
    if (index === 0) {
      options.push("leftmost");
    }
    if (index === length - 1) {
      options.push("rightmost");
    }
    if (length % 2 === 1 && index === Math.floor(length / 2) && length >= 3) {
      options.push("middle");
    }
    return rng.pick(options);
  }

  function positionQuestion(board, rng, attr) {
    const index = rng.int(0, board.length - 1);
    const glyph = board[index];
    const where = positionPhrase(index, board.length, rng);
    const answer = attr === "color" ? glyph.color : attr === "shape" ? glyph.shape : glyph.word;
    const prompt =
      attr === "word"
        ? "Word on the " + where + " glyph"
        : capitalize(attr) + " of the " + where + " glyph";
    return {
      kind: "position-" + attr,
      prompt,
      answer: String(answer).toLowerCase(),
      domain: attr === "word" ? "word" : attr,
      focus: [index],
    };
  }

  function countQuestion(board, rng, attr) {
    if (attr === "color") {
      const color = rng.pick(COLORS).id;
      const focus = [];
      board.forEach((glyph, index) => {
        if (glyph.color === color) {
          focus.push(index);
        }
      });
      return {
        kind: "count-color",
        prompt: "How many " + colorLabel(color).toLowerCase() + "?",
        answer: String(focus.length),
        domain: "count",
        focus,
      };
    }
    const shape = rng.pick(SHAPES).id;
    const focus = [];
    board.forEach((glyph, index) => {
      if (glyph.shape === shape) {
        focus.push(index);
      }
    });
    return {
      kind: "count-shape",
      prompt: "How many " + shapePlural(shape).toLowerCase() + "?",
      answer: String(focus.length),
      domain: "count",
      focus,
    };
  }

  function uniqueShapeColor(board, rng) {
    const unique = SHAPES.filter(
      (shape) => board.filter((glyph) => glyph.shape === shape.id).length === 1
    );
    if (!unique.length) {
      return null;
    }
    const shape = rng.pick(unique);
    const index = board.findIndex((glyph) => glyph.shape === shape.id);
    return {
      kind: "unique-shape-color",
      prompt: "Color of the " + shape.label.toLowerCase(),
      answer: board[index].color,
      domain: "color",
      focus: [index],
    };
  }

  function uniqueColorShape(board, rng) {
    const unique = COLORS.filter(
      (color) => board.filter((glyph) => glyph.color === color.id).length === 1
    );
    if (!unique.length) {
      return null;
    }
    const color = rng.pick(unique);
    const index = board.findIndex((glyph) => glyph.color === color.id);
    return {
      kind: "unique-color-shape",
      prompt: "Shape of the " + color.label.toLowerCase() + " glyph",
      answer: board[index].shape,
      domain: "shape",
      focus: [index],
    };
  }

  function uniqueWordAttr(board, rng) {
    const index = rng.int(0, board.length - 1);
    const glyph = board[index];
    const attr = rng.unit() < 0.5 ? "color" : "shape";
    return {
      kind: "unique-word-attr",
      prompt: capitalize(attr) + " of " + glyph.word,
      answer: glyph[attr],
      domain: attr,
      focus: [index],
    };
  }

  function stroopInk(board, rng) {
    const names = colorNameSet();
    const hits = [];
    board.forEach((glyph, index) => {
      if (!names.has(glyph.word)) {
        return;
      }
      const named = COLORS.find((item) => item.label.toUpperCase() === glyph.word);
      if (named && named.id !== glyph.color) {
        hits.push({ glyph, index });
      }
    });
    if (!hits.length) {
      return null;
    }
    const hit = rng.pick(hits);
    return {
      kind: "stroop-ink",
      prompt: "Ink of " + hit.glyph.word,
      hint: "The paint, not the letters.",
      answer: hit.glyph.color,
      domain: "color",
      focus: [hit.index],
    };
  }

  function wordOnCombo(board, rng) {
    const hits = [];
    board.forEach((glyph, index) => {
      const copies = board.filter(
        (other) => other.color === glyph.color && other.shape === glyph.shape
      );
      if (copies.length === 1) {
        hits.push({ glyph, index });
      }
    });
    if (!hits.length) {
      return null;
    }
    const hit = rng.pick(hits);
    return {
      kind: "word-on",
      prompt:
        "Word on the " +
        colorLabel(hit.glyph.color).toLowerCase() +
        " " +
        shapeLabel(hit.glyph.shape).toLowerCase(),
      answer: hit.glyph.word.toLowerCase(),
      domain: "word",
      focus: [hit.index],
    };
  }

  const BUILDERS = {
    "position-color": (board, rng) => positionQuestion(board, rng, "color"),
    "position-shape": (board, rng) => positionQuestion(board, rng, "shape"),
    "position-word": (board, rng) => positionQuestion(board, rng, "word"),
    "count-color": (board, rng) => countQuestion(board, rng, "color"),
    "count-shape": (board, rng) => countQuestion(board, rng, "shape"),
    "unique-shape-color": uniqueShapeColor,
    "unique-color-shape": uniqueColorShape,
    "unique-word-attr": uniqueWordAttr,
    "stroop-ink": stroopInk,
    "word-on": wordOnCombo,
  };

  function questionWeights(modeId) {
    if (modeId === "warmup") {
      return [
        ["position-color", 3],
        ["position-shape", 3],
        ["position-word", 2],
        ["count-color", 2],
        ["count-shape", 2],
        ["unique-shape-color", 2],
        ["unique-color-shape", 2],
      ];
    }
    if (modeId === "flash") {
      return [
        ["position-color", 3],
        ["position-shape", 3],
        ["position-word", 3],
        ["unique-shape-color", 2],
        ["unique-color-shape", 2],
        ["unique-word-attr", 2],
        ["count-color", 1],
        ["stroop-ink", 1],
      ];
    }
    return [
      ["position-color", 2],
      ["position-shape", 2],
      ["position-word", 2],
      ["count-color", 2],
      ["count-shape", 2],
      ["unique-shape-color", 2],
      ["unique-color-shape", 2],
      ["unique-word-attr", 2],
      ["stroop-ink", 3],
      ["word-on", 2],
    ];
  }

  function pickWeighted(pairs, rng) {
    const bag = [];
    pairs.forEach(([id, weight]) => {
      for (let i = 0; i < weight; i += 1) {
        bag.push(id);
      }
    });
    return rng.pick(bag);
  }

  function generateQuestion(board, rng, modeId) {
    const weights = questionWeights(modeId);
    const order = [];
    const preferred = pickWeighted(weights, rng);
    order.push(preferred);
    weights.forEach(([id]) => {
      if (id !== preferred) {
        order.push(id);
      }
    });
    order.push("position-color");

    for (let i = 0; i < order.length; i += 1) {
      const builder = BUILDERS[order[i]];
      if (!builder) {
        continue;
      }
      const question = builder(board, rng);
      if (question) {
        return question;
      }
    }

    return positionQuestion(board, rng, "color");
  }

  function generateTrial(modeId, index, rng) {
    const params = trialParams(modeId, index);
    const board = generateBoard(params.glyphCount, params.stroop, rng);
    const question = generateQuestion(board, rng, modeId);
    return {
      board,
      question,
      params,
    };
  }

  function capitalize(text) {
    const value = String(text || "");
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function normalizeText(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }

  function levenshtein(a, b) {
    const left = String(a);
    const right = String(b);
    const rows = left.length + 1;
    const cols = right.length + 1;
    const grid = new Array(rows);
    for (let i = 0; i < rows; i += 1) {
      grid[i] = new Array(cols);
      grid[i][0] = i;
    }
    for (let j = 0; j < cols; j += 1) {
      grid[0][j] = j;
    }
    for (let i = 1; i < rows; i += 1) {
      for (let j = 1; j < cols; j += 1) {
        const cost = left[i - 1] === right[j - 1] ? 0 : 1;
        grid[i][j] = Math.min(
          grid[i - 1][j] + 1,
          grid[i][j - 1] + 1,
          grid[i - 1][j - 1] + cost
        );
      }
    }
    return grid[left.length][right.length];
  }

  function resolveCatalog(text, catalog) {
    const needle = normalizeText(text);
    if (!needle) {
      return null;
    }
    for (let i = 0; i < catalog.length; i += 1) {
      const item = catalog[i];
      const names = [item.id, item.label.toLowerCase()].concat(item.aliases);
      if (names.indexOf(needle) !== -1) {
        return item.id;
      }
    }
    if (needle.length >= 2) {
      const hits = catalog.filter((item) => {
        const names = [item.id, item.label.toLowerCase()].concat(item.aliases);
        return names.some((name) => name.indexOf(needle) === 0);
      });
      if (hits.length === 1) {
        return hits[0].id;
      }
    }
    return null;
  }

  function checkAnswer(question, raw) {
    const text = normalizeText(raw);
    if (!text) {
      return { empty: true, correct: false };
    }
    if (!question) {
      return { empty: false, correct: false };
    }

    if (question.domain === "count") {
      const parsed = Object.prototype.hasOwnProperty.call(COUNT_WORDS, text)
        ? COUNT_WORDS[text]
        : NaN;
      return {
        empty: false,
        correct: parsed === Number(question.answer),
      };
    }

    if (question.domain === "word") {
      const expected = normalizeText(question.answer);
      if (text === expected) {
        return { empty: false, correct: true };
      }
      if (text.length >= 3 && expected.indexOf(text) === 0) {
        return { empty: false, correct: true };
      }
      if (expected.length >= 5 && levenshtein(text, expected) === 1) {
        return { empty: false, correct: true };
      }
      return { empty: false, correct: false };
    }

    const catalog = question.domain === "color" ? COLORS : SHAPES;
    const resolved = resolveCatalog(text, catalog);
    return {
      empty: false,
      correct: resolved === question.answer,
    };
  }

  function chipsFor(question, board) {
    if (!question) {
      return [];
    }
    if (question.domain === "count") {
      const max = board ? board.length : 6;
      const chips = [];
      for (let i = 0; i <= max; i += 1) {
        chips.push(String(i));
      }
      return chips;
    }
    if (question.domain === "color") {
      return COLORS.map((item) => item.label);
    }
    if (question.domain === "shape") {
      return SHAPES.map((item) => item.label);
    }
    return (board || []).map((glyph) => glyph.word);
  }

  function displayAnswer(question) {
    if (!question) {
      return "";
    }
    if (question.domain === "color") {
      return colorLabel(question.answer);
    }
    if (question.domain === "shape") {
      return shapeLabel(question.answer);
    }
    if (question.domain === "count") {
      return String(question.answer);
    }
    return String(question.answer || "").toUpperCase();
  }

  function scoreTrial(options) {
    const opts = options || {};
    if (!opts.correct) {
      return 0;
    }
    let points = 100;
    const timeLimit = opts.timeLimit || 0;
    const remainingMs = Math.max(0, opts.remainingMs || 0);
    if (timeLimit > 0) {
      points += Math.round((50 * remainingMs) / timeLimit);
    } else {
      const elapsed = Math.max(0, 10000 - remainingMs);
      points += Math.max(0, 40 - Math.floor(elapsed / 250));
    }
    const streak = opts.streak || 0;
    const mult = streak >= 10 ? 3 : streak >= 6 ? 2 : streak >= 3 ? 1.5 : 1;
    points = Math.round(points * mult);
    if (opts.flash) {
      points += 40;
    }
    return points;
  }

  function formatElapsed(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
  }

  function formatMs(ms) {
    const value = Math.max(0, ms);
    if (value < 1000) {
      return value + " ms";
    }
    return (value / 1000).toFixed(1) + " s";
  }

  function accuracyPercent(correct, total) {
    if (total <= 0) {
      return 100;
    }
    return Math.round((correct / total) * 100);
  }

  function sessionOver(spec, lives, index, lastMiss) {
    if (spec.lives > 0 && lives <= 0 && lastMiss) {
      return true;
    }
    if (!spec.endless && spec.trials > 0 && index >= spec.trials) {
      return true;
    }
    return false;
  }

  function emptyRecords() {
    return JSON.parse(JSON.stringify(EMPTY_RECORDS));
  }

  function applyRecord(records, summary) {
    const next = records && typeof records === "object" ? { ...emptyRecords(), ...records } : emptyRecords();
    MODE_LIST.forEach((id) => {
      next[id] = { ...emptyRecords()[id], ...(next[id] || {}) };
    });
    const mode = summary && summary.mode;
    if (!MODE_LIST.includes(mode)) {
      return next;
    }
    if (mode === "daily") {
      const better =
        !next.daily.date ||
        next.daily.date !== summary.date ||
        summary.score > next.daily.score;
      if (better) {
        next.daily = {
          date: summary.date,
          score: summary.score,
          accuracy: summary.accuracy,
        };
      }
      return next;
    }
    const slot = next[mode];
    slot.plays = (slot.plays || 0) + 1;
    slot.bestScore = Math.max(slot.bestScore || 0, summary.score || 0);
    if (mode === "drift") {
      slot.bestStreak = Math.max(slot.bestStreak || 0, summary.bestStreak || 0);
    } else if (mode !== "warmup") {
      slot.bestAccuracy = Math.max(slot.bestAccuracy || 0, summary.accuracy || 0);
    }
    next[mode] = slot;
    return next;
  }

  function verifyQuestion(board, question) {
    if (!board || !question) {
      return false;
    }
    const focus = question.focus || [];
    if (question.kind.indexOf("position-") === 0) {
      const index = focus[0];
      const glyph = board[index];
      if (!glyph) {
        return false;
      }
      if (question.domain === "color") {
        return glyph.color === question.answer;
      }
      if (question.domain === "shape") {
        return glyph.shape === question.answer;
      }
      return normalizeText(glyph.word) === normalizeText(question.answer);
    }
    if (question.kind === "count-color") {
      return true;
    }
    if (question.kind === "count-shape") {
      return true;
    }
    if (question.kind === "stroop-ink") {
      const glyph = board[focus[0]];
      return glyph && glyph.color === question.answer;
    }
    const glyph = board[focus[0]];
    if (!glyph) {
      return false;
    }
    if (question.domain === "color") {
      return glyph.color === question.answer;
    }
    if (question.domain === "shape") {
      return glyph.shape === question.answer;
    }
    if (question.domain === "word") {
      return normalizeText(glyph.word) === normalizeText(question.answer);
    }
    return true;
  }

  return {
    SHAPES,
    COLORS,
    NEUTRAL_WORDS,
    MODES,
    MODE_LIST,
    DEFAULT_CONFIG,
    EMPTY_RECORDS,
    createRng,
    hashString,
    mulberry32,
    dailyId,
    rngForDaily,
    colorLabel,
    shapeLabel,
    shapePlural,
    normalizeConfig,
    modeSpec,
    driftParams,
    trialParams,
    generateBoard,
    generateQuestion,
    generateTrial,
    normalizeText,
    levenshtein,
    checkAnswer,
    chipsFor,
    displayAnswer,
    scoreTrial,
    formatElapsed,
    formatMs,
    accuracyPercent,
    sessionOver,
    emptyRecords,
    applyRecord,
    verifyQuestion,
  };
});

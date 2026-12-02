/* Crack the Equation: shared game logic and board for index.html (class) and quiz.html (student).
   One secret equation, six guesses. Every guess must be a true equation.
   Each box is marked green (right symbol, right place), yellow (in the equation, somewhere else)
   or grey (not in the equation, or already used up). */
(function () {
  "use strict";

  var LEVELS = {
    sweet:  { key: "sweet",  label: "Sweet",  heat: "🍬", len: 6, ops: ["+", "−"], maxOps: 1,
              blurb: "6 boxes · add and subtract", colour: "#db2777", wash: "#fce7f3" },
    mild:   { key: "mild",   label: "Mild",   heat: "🌱", len: 7, ops: ["+", "−"], maxOps: 2,
              blurb: "7 boxes · add and subtract", colour: "#16a34a", wash: "#dcfce7" },
    medium: { key: "medium", label: "Medium", heat: "🌶️", len: 8, ops: ["+", "−", "×", "÷"], maxOps: 2,
              blurb: "8 boxes · + − × ÷", colour: "#ea580c", wash: "#ffedd5" },
    spicy:  { key: "spicy",  label: "Spicy",  heat: "🔥", len: 8, ops: ["+", "−", "×", "÷"], maxOps: 2, orderMatters: true,
              blurb: "8 boxes · two operations where the order matters", colour: "#dc2626", wash: "#fee2e2" }
  };
  var ORDER = ["sweet", "mild", "medium", "spicy"];
  var GUESSES = 6;
  var OPS = ["+", "−", "×", "÷"];
  var ASCII = { "-": "−", "*": "×", "x": "×", "X": "×", "/": "÷" };

  function isDigit(c) { return c >= "0" && c <= "9"; }
  function isOp(c) { return OPS.indexOf(c) >= 0; }

  // Split "12+3×4" into [12, "+", 3, "×", 4]. Returns null if it isn't number op number ...
  function tokens(s) {
    var out = [], num = "";
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (isDigit(c)) { num += c; continue; }
      if (!isOp(c) || num === "") return null;
      out.push(num, c); num = "";
    }
    if (num === "") return null;
    out.push(num);
    return out;
  }
  function badZero(n) { return n.length > 1 && n[0] === "0"; }

  // Order of operations with working: × and ÷ first (left to right), then + and −.
  function evaluate(toks) {
    var t = toks.map(function (x, i) { return i % 2 ? x : +x; });
    var steps = [];
    function show(a) { return a.join(" ").replace(/-/g, "−"); }
    for (var i = 1; i < t.length; i += 2) {
      if (t[i] === "×" || t[i] === "÷") {
        var a = t[i - 1], b = t[i + 1];
        if (t[i] === "÷") {
          if (b === 0) return { error: "You can't divide by 0." };
          if (a % b !== 0) return { error: a + " ÷ " + b + " isn't a whole number." };
        }
        var r = t[i] === "×" ? a * b : a / b;
        t.splice(i - 1, 3, r); i -= 2;
        if (t.length > 1) steps.push(show(t));
      }
    }
    while (t.length > 1) {
      var v = t[1] === "+" ? t[0] + t[2] : t[0] - t[2];
      t.splice(0, 3, v);
      if (t.length > 1) steps.push(show(t));
    }
    steps.push(String(t[0]).replace("-", "−"));
    return { value: t[0], steps: steps };
  }

  // Is this a valid, true equation for this level? { ok, reason, working, value }
  function check(eq, level) {
    var lv = LEVELS[level] || level;
    if (eq.length !== lv.len) return { ok: false, reason: "Fill all " + lv.len + " boxes." };
    var parts = eq.split("=");
    if (parts.length !== 2) return { ok: false, reason: parts.length < 2 ? "Your equation needs an = sign." : "Use only one = sign." };
    var left = parts[0], right = parts[1];
    if (!/^[0-9]+$/.test(right)) return { ok: false, reason: "After the = there must be just a number." };
    if (badZero(right)) return { ok: false, reason: "A number can't start with 0." };
    var toks = tokens(left);
    if (!toks) return { ok: false, reason: "Before the = write number, sign, number (no two signs together)." };
    if (toks.length < 3) return { ok: false, reason: "Use at least one + − × or ÷ before the =." };
    for (var i = 0; i < toks.length; i += 2) if (badZero(toks[i])) return { ok: false, reason: "A number can't start with 0." };
    for (i = 1; i < toks.length; i += 2) if (lv.ops.indexOf(toks[i]) < 0) return { ok: false, reason: lv.label + " uses " + lv.ops.join(" and ") + " only." };
    var e = evaluate(toks);
    if (e.error) return { ok: false, reason: e.error };
    var working = left.replace(/([+−×÷])/g, " $1 ") + (e.steps.length ? " → " + e.steps.join(" → ") : "");
    if (e.value < 0) return { ok: false, reason: "The left side comes to " + e.value + ". Answers can't be negative.", working: working };
    if (e.value !== +right) return { ok: false, reason: "The left side comes to " + e.value + ", not " + right + ".", working: working, value: e.value };
    return { ok: true, working: working, value: e.value, toks: toks };
  }

  // Colours for one guess: "G" green, "Y" yellow, "X" grey. Greens first, then yellows left to right.
  function mark(secret, guess) {
    var res = [], left = {}, i;
    for (i = 0; i < guess.length; i++) {
      if (guess[i] === secret[i]) res[i] = "G";
      else { res[i] = "X"; left[secret[i]] = (left[secret[i]] || 0) + 1; }
    }
    for (i = 0; i < guess.length; i++) {
      if (res[i] === "G") continue;
      if (left[guess[i]] > 0) { res[i] = "Y"; left[guess[i]]--; }
    }
    return res;
  }

  // Plain-English reason for each box, for the "Why these colours?" panel.
  function explain(secret, guess, marks) {
    return marks.map(function (m, i) {
      var c = guess[i], n = i + 1;
      if (m === "G") return { m: m, c: c, text: c + " is in box " + n + ". Right symbol, right place." };
      if (m === "Y") return { m: m, c: c, text: c + " is in the equation, but not in box " + n + "." };
      var inIt = secret.indexOf(c) >= 0;
      return { m: m, c: c, text: inIt ? c + " is in the equation, but it has already been coloured as many times as it appears." : c + " is not in the equation." };
    });
  }

  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function randNum() { var r = Math.random(); return r < 0.45 ? rnd(2, 9) : r < 0.95 ? rnd(10, 99) : rnd(100, 150); }

  function leftToRight(toks) {
    var v = +toks[0];
    for (var i = 1; i < toks.length; i += 2) {
      var b = +toks[i + 1], o = toks[i];
      v = o === "+" ? v + b : o === "−" ? v - b : o === "×" ? v * b : v / b;
    }
    return v;
  }

  // A random secret equation that suits the level.
  function generate(level) {
    var lv = LEVELS[level];
    for (var tries = 0; tries < 200000; tries++) {
      var k = lv.orderMatters ? 2 : rnd(1, lv.maxOps);
      var toks = [String(randNum())];
      for (var j = 0; j < k; j++) toks.push(pick(lv.ops), String(randNum()));
      var ops = toks.filter(function (x, i) { return i % 2; });
      var nums = toks.filter(function (x, i) { return !(i % 2); }).map(Number);
      // Keep it sensible: no × or ÷ by 1, no ÷ giving 1, no repeated sign in a two-sign equation for Spicy.
      var silly = false;
      for (var q = 1; q < toks.length; q += 2) {
        if ((toks[q] === "×" || toks[q] === "÷") && (+toks[q + 1] === 1 || +toks[q - 1] === 1)) silly = true;
        if (toks[q] === "÷" && +toks[q + 1] > 12) silly = true;
        if (toks[q] === "×" && +toks[q + 1] > 12 && +toks[q - 1] > 12) silly = true;
      }
      if (silly) continue;
      var e = evaluate(toks);
      if (e.error || e.value <= 0) continue;
      var eq = toks.join("") + "=" + e.value;
      if (eq.length !== lv.len) continue;
      var hasMD = ops.some(function (o) { return o === "×" || o === "÷"; });
      var hasAS = ops.some(function (o) { return o === "+" || o === "−"; });
      var matters = leftToRight(toks) !== e.value;
      if (lv.orderMatters && !(hasMD && hasAS && matters)) continue;
      if (level === "medium" && (matters || e.value > 200 || (!hasMD && Math.random() < 0.6))) continue;
      if (lv.ops.length > 2 && e.value > 400) continue;
      if (!check(eq, lv).ok) continue;
      return eq;
    }
    return { sweet: "9+8=17", mild: "45−8=37", medium: "12×4=48", spicy: "2+3×6=20" }[level];
  }

  // ---------- The board ----------
  // new CrackEq.Board(el, { level, secret, explain: true, hard: false, onGuess(info), onEnd(info) })
  function Board(el, opts) {
    this.el = el; this.opts = opts || {};
    this.el.classList.add("ce-board");
    var self = this;
    this.keyHandler = function (e) { self.onKey(e); };
    document.addEventListener("keydown", this.keyHandler);
  }
  Board.prototype.start = function (level, secret) {
    this.level = level; this.lv = LEVELS[level];
    this.secret = secret || generate(level);
    this.rows = []; this.cur = []; this.pos = 0; this.over = false; this.won = false;
    this.best = {}; this.flipRow = -1;
    for (var i = 0; i < this.lv.len; i++) this.cur.push("");
    this.render(); this.message("");
  };
  Board.prototype.render = function () {
    var lv = this.lv, self = this, h = "";
    h += '<div class="ce-grid" style="--len:' + lv.len + '">';
    for (var r = 0; r < GUESSES; r++) {
      var done = this.rows[r], active = !this.over && r === this.rows.length;
      h += '<div class="ce-row' + (active ? " active" : "") + '" data-row="' + r + '">';
      for (var c = 0; c < lv.len; c++) {
        var ch = done ? done.guess[c] : active ? this.cur[c] : "";
        var cls = "ce-tile" + (done ? " m" + done.marks[c] + (r === this.flipRow ? " flip" : "") : "") + (active && c === this.pos ? " cursor" : "") + (ch && !done ? " filled" : "");
        h += '<div class="' + cls + '" data-col="' + c + '"' + (done ? ' style="animation-delay:' + (c * 80) + 'ms"' : "") + '>' + (ch || "") + "</div>";
      }
      h += "</div>";
    }
    h += "</div>";
    var k = '<div class="ce-msg" aria-live="polite"></div>';
    k += '<div class="ce-keys">';
    var rows = [["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"], lv.ops.concat(["="]), ["⌫", "Enter"]];
    rows.forEach(function (row) {
      k += '<div class="ce-keyrow">';
      row.forEach(function (key) {
        var st = self.best[key] ? " m" + self.best[key] : "";
        var wide = key === "Enter" || key === "⌫" ? " wide" : "";
        k += '<button type="button" class="ce-key' + st + wide + '" data-key="' + key + '">' + (key === "⌫" ? "⌫ Delete" : key === "Enter" ? "Enter ↵" : key) + "</button>";
      });
      k += "</div>";
    });
    k += "</div>";
    var side = this.opts.sideEl;
    var root = side || this.el;
    var msg = root.querySelector(".ce-msg"), keep = msg ? msg.innerHTML : "", keepCls = msg ? msg.className : "ce-msg";
    if (side) { this.el.innerHTML = h; side.innerHTML = k; side.classList.add("ce-board"); } else this.el.innerHTML = h + k;
    var m2 = root.querySelector(".ce-msg"); m2.innerHTML = keep; m2.className = keepCls;
    root.querySelectorAll(".ce-key").forEach(function (b) {
      b.addEventListener("click", function () { self.press(b.dataset.key); });
    });
    var act = this.el.querySelector(".ce-row.active");
    if (act) act.querySelectorAll(".ce-tile").forEach(function (t) {
      t.addEventListener("click", function () { self.pos = +t.dataset.col; self.render(); });
    });
  };
  Board.prototype.message = function (html, kind) {
    var m = (this.opts.sideEl || this.el).querySelector(".ce-msg"); if (!m) return;
    m.innerHTML = html || ""; m.className = "ce-msg" + (kind ? " " + kind : "");
  };
  Board.prototype.onKey = function (e) {
    if (this.over || this.paused || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (!this.el.offsetParent) return;          // board hidden
    var k = e.key;
    if (ASCII[k]) k = ASCII[k];
    if (k === "Backspace") k = "⌫";
    if (k === "ArrowLeft") { this.pos = Math.max(0, this.pos - 1); this.render(); e.preventDefault(); return; }
    if (k === "ArrowRight") { this.pos = Math.min(this.lv.len - 1, this.pos + 1); this.render(); e.preventDefault(); return; }
    if (isDigit(k) || k === "=" || k === "Enter" || k === "⌫" || isOp(k)) { e.preventDefault(); this.press(k); }
  };
  Board.prototype.press = function (k) {
    if (this.over || this.paused) return;
    if (k === "Enter") return this.submit();
    if (k === "⌫") {
      if (this.cur[this.pos] === "" && this.pos > 0) this.pos--;
      this.cur[this.pos] = "";
    } else {
      if (isOp(k) && this.lv.ops.indexOf(k) < 0) return;
      this.cur[this.pos] = k;
      if (this.pos < this.lv.len - 1) this.pos++;
    }
    this.message("");
    this.render();
  };
  Board.prototype.hardProblem = function (guess) {
    for (var r = 0; r < this.rows.length; r++) {
      var row = this.rows[r], need = {};
      for (var i = 0; i < row.marks.length; i++) {
        if (row.marks[i] === "G" && guess[i] !== row.guess[i]) return "Hard mode: box " + (i + 1) + " must be " + row.guess[i] + ".";
        if (row.marks[i] !== "X") need[row.guess[i]] = (need[row.guess[i]] || 0) + 1;
      }
      for (var c in need) {
        var have = guess.split(c).length - 1;
        if (have < need[c]) return "Hard mode: your guess must use " + c + (need[c] > 1 ? " " + need[c] + " times" : "") + ".";
      }
    }
    return "";
  };
  Board.prototype.submit = function () {
    var guess = this.cur.join("");
    if (guess.length < this.lv.len || this.cur.indexOf("") >= 0) { this.shake(); return this.message("Fill all " + this.lv.len + " boxes first.", "warn"); }
    var c = check(guess, this.lv);
    if (!c.ok) {
      this.shake();
      var w = this.opts.explain !== false && c.working ? '<div class="ce-working">' + c.working + "</div>" : "";
      if (this.opts.onUntrue) this.opts.onUntrue(guess, c);
      return this.message("<b>Not true.</b> " + c.reason + w + '<div class="ce-small">It doesn\'t count as a guess. Fix it and press Enter.</div>', "warn");
    }
    if (this.opts.hard) { var hp = this.hardProblem(guess); if (hp) { this.shake(); return this.message(hp, "warn"); } }
    var marks = mark(this.secret, guess);
    this.rows.push({ guess: guess, marks: marks });
    for (var i = 0; i < guess.length; i++) {
      var rank = { G: 3, Y: 2, X: 1 }, was = this.best[guess[i]];
      if (!was || rank[marks[i]] > rank[was]) this.best[guess[i]] = marks[i];
    }
    this.won = guess === this.secret;
    this.over = this.won || this.rows.length >= GUESSES;
    this.cur = []; for (i = 0; i < this.lv.len; i++) this.cur.push(""); this.pos = 0;
    this.message("");
    this.flipRow = this.rows.length - 1; this.render(); this.flipRow = -1;
    var info = { guess: guess, marks: marks, working: c.working, n: this.rows.length, won: this.won, over: this.over, secret: this.secret };
    if (this.opts.onGuess) this.opts.onGuess(info);
    if (this.over && this.opts.onEnd) this.opts.onEnd(info);
  };
  Board.prototype.shake = function () {
    var r = this.el.querySelector(".ce-row.active"); if (!r) return;
    r.classList.remove("shake"); void r.offsetWidth; r.classList.add("shake");
  };
  Board.prototype.giveUp = function () {
    if (this.over) return; this.over = true; this.won = false; this.render();
    if (this.opts.onEnd) this.opts.onEnd({ won: false, over: true, gaveUp: true, n: this.rows.length, secret: this.secret });
  };
  Board.prototype.lastExplain = function () {
    var r = this.rows[this.rows.length - 1]; if (!r) return null;
    return { guess: r.guess, reasons: explain(this.secret, r.guess, r.marks) };
  };

  // A row of coloured tiles as HTML (for answers and examples).
  function tilesHTML(eq, marks, small) {
    var h = '<span class="ce-mini' + (small ? " small" : "") + '">';
    for (var i = 0; i < eq.length; i++) h += '<span class="ce-tile' + (marks ? " m" + marks[i] : " mG") + '">' + eq[i] + "</span>";
    return h + "</span>";
  }

  window.CrackEq = { LEVELS: LEVELS, ORDER: ORDER, GUESSES: GUESSES, check: check, mark: mark, explain: explain, generate: generate, evaluate: evaluate, tokens: tokens, Board: Board, tilesHTML: tilesHTML, DEFAULT_LEVEL: "sweet" };
})();

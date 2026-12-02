/**
 * HIT THE TARGET — shared game logic for the class version (index.html)
 * and the student version (quiz.html). No maths here needs changing to add
 * levels: edit LEVELS below.
 *
 * Rules: use ALL of the numbers, each number exactly once, with the level's signs.
 * Every answer along the way must be a whole number bigger than 0.
 */
(function () {
  "use strict";

  var BIG = [25, 50, 75, 100];
  var SMALL = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10];

  // The site-wide Sweet / Mild / Medium / Spicy levels.
  // count: how many number cards. big: [fewest, most, default] big numbers.
  // ops: the signs allowed. min/max: the range the target is picked from.
  // secs: suggested timer. heat/colour match the other Maths in Action quizzes.
  var LEVELS = {
    sweet:  { id: "sweet",  label: "Sweet",  heat: "🍬", colour: "#16a34a", wash: "#dcfce7", count: 5, big: [0, 0, 0], ops: ["+", "−"],
              min: 11,  max: 40,  secs: 120, blurb: "5 small numbers. Add and subtract only. Target 11 to 40." },
    mild:   { id: "mild",   label: "Mild",   heat: "🌱", colour: "#2563eb", wash: "#dbeafe", count: 6, big: [0, 2, 1], ops: ["+", "−"],
              min: 20,  max: 199, secs: 120, blurb: "6 numbers. Add and subtract only. Target 20 to 199." },
    medium: { id: "medium", label: "Medium", heat: "🌶️", colour: "#f59e0b", wash: "#fef3c7", count: 6, big: [0, 1, 1], ops: ["+", "−", "×", "÷"],
              min: 30,  max: 200, secs: 120, blurb: "6 numbers. All four operations. Target 30 to 200." },
    spicy:  { id: "spicy",  label: "Spicy",  heat: "🔥", colour: "#ea580c", wash: "#ffedd5", count: 6, big: [0, 4, 2], ops: ["+", "−", "×", "÷"],
              min: 100, max: 999, secs: 120, blurb: "6 numbers. All four operations. Target 100 to 999." },
  };
  var DEFAULT_LEVEL = "sweet";

  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function dealNumbers(level, bigCount) {
    var L = LEVELS[level] || LEVELS[DEFAULT_LEVEL];
    var b = bigCount == null ? L.big[2] : Math.max(L.big[0], Math.min(L.big[1], bigCount));
    var big = shuffle(BIG).slice(0, b);
    var small = shuffle(SMALL).slice(0, L.count - b);
    return big.concat(small);
  }

  /* ---------- Solver ----------
     For every group of the cards (a "mask"), work out every number that
     group can make, and remember one way of making it. */
  var OPS = { "+": function (a, b) { return a + b; }, "−": function (a, b) { return a - b; },
              "×": function (a, b) { return a * b; }, "÷": function (a, b) { return a / b; } };
  var LIMIT = 200000; // ignore huge in-between numbers: they never help

  function solveAll(nums, ops) {
    var ok = {}; (ops || ["+", "−", "×", "÷"]).forEach(function (o) { ok[o] = true; });
    var n = nums.length, full = (1 << n) - 1, maps = new Array(full + 1);
    for (var i = 0; i < n; i++) { var m0 = new Map(); m0.set(nums[i], { v: nums[i] }); maps[1 << i] = m0; }
    for (var mask = 1; mask <= full; mask++) {
      if (maps[mask]) continue;
      var m = new Map();
      for (var a = (mask - 1) & mask; a > 0; a = (a - 1) & mask) {
        var b = mask ^ a;
        if (a < b) continue;
        var A = maps[a], B = maps[b];
        A.forEach(function (na, x) {
          B.forEach(function (nb, y) {
            var hi = x >= y ? na : nb, lo = x >= y ? nb : na, H = hi.v, Lo = lo.v;
            if (ok["+"]) put(m, H + Lo, hi, "+", lo);
            if (ok["×"]) put(m, H * Lo, hi, "×", lo);
            if (ok["−"] && H > Lo) put(m, H - Lo, hi, "−", lo);
            if (ok["÷"] && H % Lo === 0) put(m, H / Lo, hi, "÷", lo);
          });
        });
      }
      maps[mask] = m;
    }
    return maps;
  }
  function put(m, v, l, op, r) { if (v > 0 && v <= LIMIT && !m.has(v)) m.set(v, { v: v, l: l, op: op, r: r }); }
  function bits(x) { var c = 0; while (x) { c += x & 1; x >>= 1; } return c; }

  // Every number that can be made, each with its simplest known way (fewest cards).
  function reachable(nums, ops) {
    var maps = solveAll(nums, ops), best = new Map();
    for (var mask = 1; mask < maps.length; mask++) {
      var k = bits(mask);
      maps[mask].forEach(function (node, v) {
        var cur = best.get(v);
        if (!cur || k < cur.k) best.set(v, { k: k, node: node });
      });
    }
    return best;
  }

  // Turn a solution tree into steps like "75 + 25 = 100".
  function stepsOf(node) {
    var out = [];
    (function walk(nd) {
      if (!nd.op) return;
      walk(nd.l); walk(nd.r);
      out.push({ a: nd.l.v, op: nd.op, b: nd.r.v, c: nd.v });
    })(node);
    return out;
  }

  // Deal a round: numbers plus a target that CAN be made exactly using every card.
  // Add-and-subtract levels (Sweet, Mild): adding every number only gives one answer (the total),
  // so the target is always the total with ONE or TWO numbers subtracted instead of added.
  // The solution adds the others first, then takes those numbers away.
  function plusMinusRound(L, bigCount) {
    for (var tries = 0; tries < 60; tries++) {
      var nums = dealNumbers(L.id, bigCount), total = 0, n = nums.length, picks = [];
      nums.forEach(function (x) { total += x; });
      for (var i = 0; i < n; i++) {
        picks.push([i]);
        for (var j = i + 1; j < n; j++) picks.push([i, j]);
      }
      var ok = picks.map(function (p) {
        var t = total; p.forEach(function (k) { t -= 2 * nums[k]; });
        return { p: p, t: t };
      }).filter(function (c) {
        if (c.t < L.min || c.t > L.max) return false;
        // Skip ones that add a number and take the same number away again (e.g. + 5 − 5).
        var sub = c.p.map(function (k) { return nums[k]; });
        return !nums.some(function (x, k) { return c.p.indexOf(k) < 0 && sub.indexOf(x) >= 0; });
      });
      if (!ok.length) continue;
      var c = ok[Math.floor(Math.random() * ok.length)];
      var adds = nums.filter(function (_, k) { return c.p.indexOf(k) < 0; }).sort(function (x, y) { return y - x; });
      var subs = c.p.map(function (k) { return nums[k]; });
      var steps = [], run = adds[0];
      adds.slice(1).forEach(function (x) { steps.push({ a: run, op: "+", b: x, c: run + x }); run += x; });
      subs.forEach(function (x) { steps.push({ a: run, op: "−", b: x, c: run - x }); run -= x; });
      return { level: L.id, ops: L.ops, numbers: nums, target: c.t, solution: steps };
    }
    return null;
  }

  function newRound(level, bigCount) {
    var L = LEVELS[level] || LEVELS[DEFAULT_LEVEL];
    if (L.ops.join("") === "+−") { var r = plusMinusRound(L, bigCount); if (r) return r; }
    for (var tries = 0; tries < 30; tries++) {
      var nums = dealNumbers(L.id, bigCount), maps = solveAll(nums, L.ops), full = maps[maps.length - 1], ok = [];
      for (var t = L.min; t <= L.max; t++) if (full.has(t)) ok.push(t);
      if (ok.length) {
        var target = ok[Math.floor(Math.random() * ok.length)];
        return { level: L.id, ops: L.ops, numbers: nums, target: target, solution: stepsOf(full.get(target)) };
      }
    }
    return { level: L.id, ops: ["+", "−"], numbers: [9, 8, 7, 3, 2], target: 25, solution: [{ a: 9, op: "+", b: 8, c: 17 }, { a: 17, op: "+", b: 7, c: 24 }, { a: 24, op: "+", b: 3, c: 27 }, { a: 27, op: "−", b: 2, c: 25 }] };
  }

  /* ---------- Quick-finisher challenges ----------
     Same rules, plus: use + − × and ÷ at least once each. The solver tracks
     which signs each way of making a number has used (a 4-bit "sign mask"). */
  var BIT = { "+": 1, "−": 2, "×": 4, "÷": 8 };
  function solveAllSigns(nums) {
    var n = nums.length, full = (1 << n) - 1, maps = new Array(full + 1);
    for (var i = 0; i < n; i++) { var m0 = new Map(); m0.set(nums[i] * 16, { v: nums[i], s: 0 }); maps[1 << i] = m0; }
    for (var mask = 1; mask <= full; mask++) {
      if (maps[mask]) continue;
      var m = new Map();
      for (var a = (mask - 1) & mask; a > 0; a = (a - 1) & mask) {
        var b = mask ^ a;
        if (a < b) continue;
        maps[a].forEach(function (na) {
          maps[b].forEach(function (nb) {
            var hi = na.v >= nb.v ? na : nb, lo = na.v >= nb.v ? nb : na, H = hi.v, Lo = lo.v, sm = hi.s | lo.s;
            putS(m, H + Lo, sm | 1, hi, "+", lo);
            putS(m, H * Lo, sm | (Lo !== 1 ? 4 : 0), hi, "×", lo);
            if (H > Lo) putS(m, H - Lo, sm | 2, hi, "−", lo);
            if (H % Lo === 0) putS(m, H / Lo, sm | (Lo !== 1 ? 8 : 0), hi, "÷", lo);
          });
        });
      }
      maps[mask] = m;
    }
    return maps[full];
  }
  function putS(m, v, sm, l, op, r) {
    if (v <= 0 || v > 1000) return; // keep in-between numbers friendly
    var k = v * 16 + sm;
    if (!m.has(k)) m.set(k, { v: v, s: sm, l: l, op: op, r: r });
  }
  // A challenge: 1 big number + 5 small, target 100 to 400, solvable using every number and all four signs.
  // bigCount: how many big numbers (0 to 3, default 1). The numbers come out
  // in a mixed order, so the big ones aren't always at the front.
  function newChallenge(bigCount) {
    var b = bigCount == null ? 1 : Math.max(0, Math.min(3, bigCount));
    for (var tries = 0; tries < 40; tries++) {
      var nums = shuffle(shuffle(BIG).slice(0, b).concat(shuffle(SMALL).slice(0, 6 - b)));
      var full = solveAllSigns(nums), ok = [];
      for (var t = 100; t <= 400; t++) if (full.has(t * 16 + 15)) ok.push(t);
      if (ok.length) {
        var target = ok[Math.floor(Math.random() * ok.length)];
        return { numbers: nums, target: target, solution: stepsOf(full.get(target * 16 + 15)) };
      }
    }
    return null;
  }

  // One step a student tries. Returns { ok, value } or { ok:false, msg }.
  function tryStep(a, op, b) {
    if (op === "−" && b >= a) return { ok: false, msg: b === a ? "That makes 0. Answers must be bigger than 0." : "Take the smaller number from the bigger one. Pick the bigger number first." };
    if (op === "÷" && a % b !== 0) return { ok: false, msg: a + " ÷ " + b + " doesn't give a whole number. Try a different pair." };
    var v = OPS[op](a, b);
    return { ok: true, value: v };
  }

  // Stars: 3 if exact, 2 if within 5, 1 if within 10.
  function stars(distance) { return distance === 0 ? 3 : distance <= 5 ? 2 : distance <= 10 ? 1 : 0; }

  window.HitTarget = { LEVELS: LEVELS, DEFAULT_LEVEL: DEFAULT_LEVEL, solveAll: solveAll, newChallenge: newChallenge, newRound: newRound, tryStep: tryStep, stars: stars, reachable: reachable, stepsOf: stepsOf };
})();

/* ---------- Builder: click a number, a sign, then another number ----------
   Used by students to build their answer, and by the teacher to try a
   student's answer on the board. */
(function () {
  "use strict";
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function Builder(root, opts) {
    this.root = root; this.opts = opts || {};
    this.root.classList.add("ht-builder");
    this.load([], 0);
  }
  Builder.prototype.load = function (numbers, target, ops) {
    this.ops = ops || ["+", "−", "×", "÷"];
    this.target = target; this.nextId = 0; this.steps = []; this.first = null; this.op = null; this.locked = false;
    var self = this;
    this.tiles = numbers.map(function (v) { return { id: self.nextId++, v: v, used: false, made: false, n: 1 }; });
    this.count = numbers.length;
    this.msg = "";
    this.render();
  };
  Builder.prototype.tile = function (id) { for (var i = 0; i < this.tiles.length; i++) if (this.tiles[i].id === id) return this.tiles[i]; return null; };
  // The answer only counts once every number has been used: one tile left, built from all the cards.
  Builder.prototype.finalTile = function () {
    var n = this.count;
    for (var i = 0; i < this.tiles.length; i++) { var x = this.tiles[i]; if (!x.used && x.n === n && n > 0) return x; }
    return null;
  };
  Builder.prototype.closest = function () {
    var f = this.finalTile();
    return f ? { v: f.v, d: Math.abs(f.v - this.target), made: f.made } : null;
  };
  Builder.prototype.left = function () { return this.tiles.filter(function (x) { return !x.used; }).length; };
  Builder.prototype.clickTile = function (id) {
    if (this.locked) return;
    var t = this.tile(id); if (!t || t.used) return;
    this.msg = "";
    if (this.first === null || this.op === null) {
      this.first = this.first === id ? null : id;
    } else if (id === this.first) {
      this.op = null;
    } else {
      var a = this.tile(this.first), r = window.HitTarget.tryStep(a.v, this.op, t.v);
      if (!r.ok) { this.msg = r.msg; this.op = null; }
      else {
        a.used = true; t.used = true;
        var made = { id: this.nextId++, v: r.value, used: false, made: true, n: a.n + t.n };
        this.tiles.push(made);
        this.steps.push({ a: a.v, op: this.op, b: t.v, c: r.value, ids: [a.id, t.id, made.id] });
        this.first = null; this.op = null;
        if (r.value === this.target) this.msg = made.n === this.count ? "🎯 You hit the target using every number!" : "That's the target, but you still need to use every number.";
      }
    }
    this.render();
  };
  Builder.prototype.clickOp = function (op) {
    if (this.locked) return;
    if (this.first === null) { this.msg = "Pick a number first, then a sign."; this.render(); return; }
    if (this.ops.indexOf(op) < 0) return;
    this.op = this.op === op ? null : op; this.msg = ""; this.render();
  };
  Builder.prototype.undo = function () {
    if (this.locked) return;
    var s = this.steps.pop(); if (!s) return;
    this.tile(s.ids[0]).used = false; this.tile(s.ids[1]).used = false;
    this.tiles = this.tiles.filter(function (x) { return x.id !== s.ids[2]; });
    this.first = null; this.op = null; this.msg = ""; this.render();
  };
  Builder.prototype.reset = function () {
    if (this.locked) return;
    this.tiles = this.tiles.filter(function (x) { return !x.made; });
    this.tiles.forEach(function (x) { x.used = false; });
    this.steps = []; this.first = null; this.op = null; this.msg = ""; this.render();
  };
  Builder.prototype.lock = function (on) { this.locked = on !== false; this.first = null; this.op = null; this.render(); };

  Builder.prototype.render = function () {
    var self = this, root = this.root;
    root.innerHTML = "";
    var tiles = el("div", "ht-tiles ht-tiles-build");
    this.tiles.forEach(function (t) {
      var b = el("button", "ht-tile" + (t.v >= 25 && !t.made ? " big" : "") + (t.made ? " made" : "") + (t.used ? " used" : "") + (self.first === t.id ? " sel" : ""), String(t.v));
      b.type = "button"; b.disabled = t.used || self.locked;
      b.setAttribute("aria-label", (t.made ? "Made number " : "Number ") + t.v + (t.used ? ", used" : ""));
      b.addEventListener("click", function () { self.clickTile(t.id); });
      tiles.appendChild(b);
    });
    root.appendChild(tiles);

    var ops = el("div", "ht-ops");
    self.ops.forEach(function (o) {
      var b = el("button", "ht-op" + (self.op === o ? " sel" : ""), o);
      b.type = "button"; b.disabled = self.locked;
      b.setAttribute("aria-label", { "+": "add", "−": "subtract", "×": "multiply", "÷": "divide" }[o]);
      b.addEventListener("click", function () { self.clickOp(o); });
      ops.appendChild(b);
    });
    var undo = el("button", "ht-btn ghost", "↶ Undo"); undo.type = "button"; undo.disabled = self.locked || !self.steps.length;
    undo.addEventListener("click", function () { self.undo(); });
    var reset = el("button", "ht-btn ghost", "Start again"); reset.type = "button"; reset.disabled = self.locked || !self.steps.length;
    reset.addEventListener("click", function () { self.reset(); });
    ops.appendChild(undo); ops.appendChild(reset);
    root.appendChild(ops);

    var hint = el("div", "ht-hint");
    if (this.msg) { hint.textContent = this.msg; hint.classList.add(this.msg.indexOf("🎯") === 0 ? "good" : "warn"); }
    else if (!this.locked) {
      var a = this.first !== null ? this.tile(this.first).v : null;
      hint.textContent = a === null ? "Click a number to start." : this.op === null ? a + " … now click " + this.ops.join(" ") : a + " " + this.op + " … now click another number";
    }
    root.appendChild(hint);

    var list = el("ol", "ht-steps");
    if (!this.steps.length) { var li0 = el("li", "empty", "Your working will show here."); list.appendChild(li0); }
    this.steps.forEach(function (s) { list.appendChild(el("li", s.c === self.target ? "hit" : "", s.a + " " + s.op + " " + s.b + " = " + s.c)); });
    root.appendChild(list);

    if (this.target) {
      var c = this.closest(), info = el("div", "ht-closest");
      if (c) info.innerHTML = c.d === 0 ? "<b>Exact!</b> You made " + this.target + " using every number." : "Your answer: <b>" + c.v + "</b> (" + c.d + " away)";
      else { var k = this.left() - 1; info.textContent = "Use every number. " + k + " more step" + (k === 1 ? "" : "s") + " to go."; }
      root.appendChild(info);
    }
    if (this.opts.onChange) this.opts.onChange(this);
  };

  window.HitTarget.Builder = Builder;

  // A soft two-note chime for "time's up" (no sound files needed).
  window.HitTarget.chime = function () {
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      var ctx = window.HitTarget._ctx || (window.HitTarget._ctx = new C());
      [660, 880].forEach(function (f, i) {
        var o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + i * 0.22;
        o.frequency.value = f; o.type = "sine";
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
        o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + 0.55);
      });
    } catch (e) { /* no sound: fine */ }
  };

  // Countdown timer. onTick(secsLeft, fraction), onEnd().
  window.HitTarget.Timer = function (secs, onTick, onEnd) {
    var end = Date.now() + secs * 1000, id = null, stopped = false;
    function tick() {
      if (stopped) return;
      var left = Math.max(0, (end - Date.now()) / 1000);
      onTick(Math.ceil(left), left / secs);
      if (left <= 0) { stopped = true; clearInterval(id); onEnd(); }
    }
    id = setInterval(tick, 200); tick();
    return { stop: function () { stopped = true; clearInterval(id); } };
  };
})();

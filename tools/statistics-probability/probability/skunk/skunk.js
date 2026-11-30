/* Skunk: shared logic for index.html (class) and quiz.html (student).
   Every roll is recorded in the log, but no running totals, round scores or
   game totals are ever worked out on screen: that is the students' job. */
window.Skunk = (function () {
  "use strict";
  var LETTERS = ["S", "K", "U", "N", "K"];
  var PIPS = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]]
  };
  var WORDS = ["", "one", "two", "three", "four", "five", "six"];

  function dieSVG(n, extra) {
    var dots = PIPS[n].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="9"/>'; }).join("");
    return '<svg class="sk-die' + (n === 1 ? " one" : "") + (extra ? " " + extra : "") + '" viewBox="0 0 100 100" role="img" aria-label="' + WORDS[n] + '">' +
      '<rect x="4" y="4" width="92" height="92" rx="18"/>' + dots + "</svg>";
  }

  function d6() { return 1 + Math.floor(Math.random() * 6); }
  function d6NoOne() { return 2 + Math.floor(Math.random() * 5); }
  // "Fewer 1s" setting: each dice shows a 1 one time in 8 instead of one time in 6.
  // The other faces share the rest equally (7/40 each). Not fair dice: see the teacher guide.
  var ONE_CHANCE = 1 / 8;
  function d6FewerOnes() {
    var r = Math.random();
    return r < ONE_CHANCE ? 1 : 2 + Math.min(4, Math.floor((r - ONE_CHANCE) / (1 - ONE_CHANCE) * 5));
  }

  /** Roll `count` dice. safeFirst: no 1s on this roll (used for the first roll of a round).
      fewerOnes: each dice shows a 1 one time in 8 (not fair dice). */
  function roll(count, safeFirst, wipeRule, fewerOnes) {
    var faces = [];
    for (var i = 0; i < count; i++) faces.push(safeFirst ? d6NoOne() : fewerOnes ? d6FewerOnes() : d6());
    var ones = faces.filter(function (f) { return f === 1; }).length;
    return {
      faces: faces,
      value: faces.reduce(function (a, b) { return a + b; }, 0),   // used only to mark the student version; never shown
      bust: ones >= 1,
      wipe: !!wipeRule && ones >= 2
    };
  }

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Tumble the dice in `el`, then land on `faces` and call done(). */
  function animate(el, faces, done) {
    if (reduced) { el.innerHTML = faces.map(function (f) { return dieSVG(f, "land"); }).join(""); done(); return; }
    var ticks = 0;
    var t = setInterval(function () {
      el.innerHTML = faces.map(function () { return dieSVG(d6(), "spin"); }).join("");
      if (++ticks >= 9) {
        clearInterval(t);
        el.innerHTML = faces.map(function (f) { return dieSVG(f, "land"); }).join("");
        done();
      }
    }, 70);
  }

  function blankDice(el, count) {
    var html = "";
    for (var i = 0; i < count; i++) html += '<svg class="sk-die" viewBox="0 0 100 100" aria-hidden="true"><rect x="4" y="4" width="92" height="92" rx="18" style="fill:#eef0f8;stroke:#d7dbec;stroke-dasharray:8 6"/></svg>';
    el.innerHTML = html;
  }

  function newGame() {
    return LETTERS.map(function (L, i) { return { letter: L, name: (i + 1) + " (" + L + ")", rolls: [], ended: false, satAt: null }; });
  }

  /** Paint the roll log: dice faces only, never a number. rounds: from newGame(); now: current round index. */
  function renderLog(table, rounds, now, opts) {
    opts = opts || {};
    var longest = rounds.reduce(function (m, r) { return Math.max(m, r.rolls.length + (r.satAt != null ? 1 : 0)); }, 0);
    var rows = Math.max(opts.minRows || 6, longest);
    var h = '<thead><tr><th class="rowhead" scope="col">Roll</th>';
    rounds.forEach(function (r, i) { h += '<th scope="col" class="' + (i === now ? "now" : "") + '">' + r.letter + "</th>"; });
    h += "</tr></thead><tbody>";
    for (var row = 0; row < rows; row++) {
      h += '<tr><th class="rowhead" scope="row">' + (row + 1) + "</th>";
      rounds.forEach(function (r, i) {
        var x = r.rolls[row], cls = [], inner = "";
        if (x) {
          var mini = '<span class="mini">' + x.faces.map(function (f) { return dieSVG(f); }).join("") + "</span>";
          if (x.wipe) { cls.push("wipe"); inner = mini + " Wiped!"; }
          else if (x.bust) { cls.push("bust"); inner = mini + " Out"; }
          else inner = mini;
          if (opts.fresh && i === now && row === r.rolls.length - 1) cls.push("fresh");
          inner = '<span class="sk-cell">' + inner + "</span>";
        } else if (r.satAt != null && row === r.rolls.length) {
          cls.push("sat"); inner = "Sat down ✓";
        } else if (r.ended) {
          cls.push("ended");
        }
        h += '<td class="' + cls.join(" ") + '">' + inner + "</td>";
      });
      h += "</tr>";
    }
    table.innerHTML = h + "</tbody>";
  }

  function chime(low) {
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      var ctx = chime.ctx || (chime.ctx = new C());
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "triangle"; o.frequency.value = low ? 180 : 660;
      g.gain.setValueAtTime(0.18, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.5);
    } catch (e) {}
  }

  return { LETTERS: LETTERS, dieSVG: dieSVG, roll: roll, animate: animate, blankDice: blankDice, newGame: newGame, renderLog: renderLog, chime: chime };
})();

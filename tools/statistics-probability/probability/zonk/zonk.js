/* Zonk: dice scoring, the computer player and dice drawing.
   Rules come from the Zonk scoring card in extra-notes.pdf:
     each 1 = 100, each 5 = 50, three 1s = 1000, three 2s-6s = 100 x face,
     a run 1-6 = 1000, three pairs = 1000, six 1s wins the game.
   Every die that scores is set aside. Combinations only count in one roll. */
(function (root) {
  "use strict";

  var WORDS = ["", "one", "two", "three", "four", "five", "six"];
  var NAMES = ["", "1", "2", "3", "4", "5", "6"];
  var COUNT = ["", "A", "Two", "Three", "Four", "Five", "Six"];

  // Chance of a Zonk when rolling n dice (checked against every outcome; matches the extra notes).
  var ZONK = {
    1: { frac: "4/6", pct: 67, about: "2 in 3" },
    2: { frac: "16/36", pct: 44, about: "4 in 9" },
    3: { frac: "60/216", pct: 28, about: "1 in 4" },
    4: { frac: "204/1296", pct: 16, about: "1 in 6" },
    5: { frac: "600/7776", pct: 8, about: "1 in 13" },
    6: { frac: "1080/46656", pct: 2, about: "1 in 43" }
  };

  /** Score one roll. Returns { pts, used: [bool per die], parts: [{label, pts}], sixOnes, zonk }. */
  function score(faces) {
    var n = faces.length, c = [0, 0, 0, 0, 0, 0, 0], i, f;
    for (i = 0; i < n; i++) c[faces[i]]++;
    var allUsed = faces.map(function () { return true; });

    if (n === 6 && c[1] === 6) {
      return { pts: 0, used: allUsed, parts: [{ label: "Six 1s in one roll", pts: 0 }], sixOnes: true, zonk: false };
    }

    // Standard scoring: triples, then single 1s and 5s.
    var parts = [], pts = 0, take = [0, 0, 0, 0, 0, 0, 0];
    for (f = 1; f <= 6; f++) {
      var triples = Math.floor(c[f] / 3);
      for (var t = 0; t < triples; t++) {
        var v = f === 1 ? 1000 : f * 100;
        parts.push({ label: "Three " + NAMES[f] + "s", pts: v }); pts += v; take[f] += 3;
      }
      var rest = c[f] - triples * 3;
      if ((f === 1 || f === 5) && rest > 0) {
        var each = f === 1 ? 100 : 50;
        parts.push({ label: rest === 1 ? "A " + NAMES[f] : COUNT[rest] + " " + NAMES[f] + "s (" + rest + " × " + each + ")", pts: rest * each });
        pts += rest * each; take[f] += rest;
      }
    }

    // Six-dice specials: a run, or three pairs (a four of a kind plus a pair counts as two pairs plus a pair).
    if (n === 6) {
      var run = c[1] && c[2] && c[3] && c[4] && c[5] && c[6];
      var pairs = !run && c.slice(1).every(function (k) { return k % 2 === 0; });
      if ((run || pairs) && 1000 > pts) {
        return { pts: 1000, used: allUsed, parts: [{ label: run ? "A run, 1 to 6" : "Three pairs", pts: 1000 }], sixOnes: false, zonk: false };
      }
    }

    var used = faces.map(function (x) { if (take[x] > 0) { take[x]--; return true; } return false; });
    return { pts: pts, used: used, parts: parts, sixOnes: false, zonk: pts === 0 };
  }

  function rollDice(n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(1 + Math.floor(Math.random() * 6));
    return out;
  }

  // How much the computer wants this turn before it banks, by dice it would roll next.
  var STYLES = {
    careful:  { 6: Infinity, 5: 700,  4: 350,  3: 250, 2: 150, 1: 100 },
    balanced: { 6: Infinity, 5: 1500, 4: 700,  3: 400, 2: 300, 1: 300 },
    bold:     { 6: Infinity, 5: 3000, 4: 1500, 3: 700, 2: 550, 1: 500 }
  };

  /** Decide whether the computer banks. Returns { bank, why }. */
  function computerDecides(o) {
    // o: { style, turnPts, diceLeft, mine, theirs, target }
    var z = ZONK[o.diceLeft], need = o.target - o.mine;
    if (o.mine + o.turnPts >= o.target) {
      return { bank: true, why: "Banking " + o.turnPts + " takes me to " + (o.mine + o.turnPts) + ". That's the game!" };
    }
    var want = STYLES[o.style][o.diceLeft];
    var behind = o.theirs - o.mine, close = o.target - o.theirs;
    var chasing = close <= 1000 && behind >= 1000;
    if (chasing) want = want * 2;
    var chance = "Rolling " + o.diceLeft + (o.diceLeft === 1 ? " die" : " dice") + " is a Zonk about " + z.about + " times (" + z.pct + "%).";
    if (o.diceLeft === 6) return { bank: false, why: "All six dice to roll. A Zonk is only " + z.about + ", so I'll keep going." };
    if (o.turnPts >= want) {
      return { bank: true, why: "I have " + o.turnPts + " this turn and " + o.diceLeft + (o.diceLeft === 1 ? " die" : " dice") + " left. " + chance + " I'll bank." };
    }
    return {
      bank: false,
      why: (chasing ? "You're nearly at " + o.target + " and I'm well behind, so I have to take risks. " : "Only " + o.turnPts + " this turn. ") + chance + " I'll risk it."
    };
  }

  // ---------- Choosy rule: keep at least one scoring die, roll the rest ----------
  /** Every way to set aside a group of dice that all score. Returns [{ idx: [die positions], faces, r }]. */
  function scoringGroups(faces) {
    var out = [], seen = {}, n = faces.length;
    for (var m = 1; m < (1 << n); m++) {
      var idx = [], sub = [];
      for (var i = 0; i < n; i++) if (m & (1 << i)) { idx.push(i); sub.push(faces[i]); }
      var r = score(sub);
      if (r.sixOnes || r.pts === 0 || !r.used.every(Boolean)) continue;
      var key = sub.slice().sort().join("");
      if (seen[key]) continue;
      seen[key] = 1;
      out.push({ idx: idx, faces: sub, r: r });
    }
    return out;
  }
  /** Is this group of dice a legal set-aside under the Choosy rule? (every picked die scores within the group) */
  function choosyCheck(picked) {
    var r = score(picked);
    var dud = picked.filter(function (f, i) { return !r.used[i]; });
    return { ok: picked.length > 0 && !r.sixOnes && r.pts > 0 && !dud.length, r: r, dud: dud };
  }
  // Rough worth of having n dice still to roll, used only to compare choices.
  var DICE_WORTH = { 1: 40, 2: 60, 3: 100, 4: 150, 5: 220, 6: 350 };
  /** Computer, Choosy rule: which scoring dice to keep. o: { faces, r, style, turnPts, diceLeft, mine, theirs, target }.
      Returns { idx, faces, r, why } (why is empty when it keeps every scoring die). */
  function computerKeeps(o) {
    var allIdx = o.r.used.map(function (u, i) { return u ? i : -1; }).filter(function (i) { return i >= 0; });
    var all = { idx: allIdx, faces: allIdx.map(function (i) { return o.faces[i]; }), r: { pts: o.r.pts, parts: o.r.parts, used: allIdx.map(function () { return true; }) }, why: "" };
    var leftAll = o.diceLeft - allIdx.length;
    if (leftAll === 0) return all;   // hot dice: keep the lot
    var d = computerDecides({ style: o.style, turnPts: o.turnPts + o.r.pts, diceLeft: leftAll, mine: o.mine, theirs: o.theirs, target: o.target });
    if (d.bank) return all;          // about to bank, so take every point
    var best = all, bestVal = o.r.pts + DICE_WORTH[leftAll];
    scoringGroups(o.faces).forEach(function (gp) {
      var left = o.diceLeft - gp.faces.length;
      var val = gp.r.pts + DICE_WORTH[left === 0 ? 6 : left];
      if (val > bestVal) { best = gp; bestVal = val; }
    });
    if (best === all) return all;
    var left = o.diceLeft - best.faces.length;
    return { idx: best.idx, faces: best.faces, r: best.r,
      why: "Choosy: I'll keep just " + best.faces.join(" ") + " (" + best.r.pts + ") so I can roll " + left + (left === 1 ? " die" : " dice") + ". More dice means less chance of a Zonk." };
  }

  var PIPS = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]]
  };
  function dieSVG(n, cls) {
    var dots = PIPS[n].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="9"/>'; }).join("");
    return '<svg class="zk-die' + (cls ? " " + cls : "") + '" viewBox="0 0 100 100" role="img" aria-label="' + WORDS[n] + '">' +
      '<rect x="4" y="4" width="92" height="92" rx="18"/>' + dots + "</svg>";
  }
  function blankSVG() {
    return '<svg class="zk-die blank" viewBox="0 0 100 100" aria-hidden="true"><rect x="4" y="4" width="92" height="92" rx="18"/></svg>';
  }

  var api = { score: score, scoringGroups: scoringGroups, choosyCheck: choosyCheck, computerKeeps: computerKeeps, rollDice: rollDice, computerDecides: computerDecides, ZONK: ZONK, STYLES: STYLES, dieSVG: dieSVG, blankSVG: blankSVG };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Zonk = api;
})(this);

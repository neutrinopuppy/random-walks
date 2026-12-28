// Figures for the conditional expectation chapter.
// Plain JavaScript, no libraries. Each figure fills an empty <div> in the chapter:
//   <div id="ce-tree"></div>      what can happen in the first few flips; T and HT loop around to Start
//   <div id="ce-disjoint"></div>  a die roll: the chances of 1 and of 2 add
//   <div id="ce-loop"></div>      flipping until HHHH: every T goes back to the start
//   <div id="ce-games"></div>     simulated games, grouped by how they opened, with a between / within toggle
// To change the wording on a figure, search this file for the text and edit it.
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var C = { ink: "#262624", dim: "#5a5a5a", grid: "#e9e6de", vari: "#c4592f", bias: "#2a78d6", noise: "#8a8780", paper: "#ffffff" };

  // ------------------------------------------------------------------ small helpers
  function svg(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function el(tag, attrs, parent, text) {
    var e = document.createElement(tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function rng(seed) {                       // small seeded random number generator (mulberry32)
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function f1(v) { return v.toFixed(1); }
  function figure(root, title) {
    root.classList.add("wt-fig");
    root.innerHTML = "";
    el("p", { "class": "wt-fig-title" }, root, title);
    return root;
  }
  function canvas(root, W, H, label) {
    return svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": label }, root);
  }
  var markerCount = 0;
  function arrowHead(s, color) {             // returns the url(...) of a new arrowhead in this drawing
    var id = "ce-arrow-" + (++markerCount);
    var defs = svg("defs", {}, s);
    var m = svg("marker", { id: id, viewBox: "0 0 10 10", refX: 8.5, refY: 5, markerWidth: 7.5, markerHeight: 7.5, orient: "auto-start-reverse" }, defs);
    svg("path", { d: "M1 1 L9 5 L1 9 z", fill: color }, m);
    return "url(#" + id + ")";
  }
  // A rounded label. kind: "plain" (white), "ghost" (dashed outline), "done" (orange)
  function pill(s, cx, cy, w, text, kind) {
    var a = { x: cx - w / 2, y: cy - 15, width: w, height: 30, rx: 15 };
    if (kind === "done") { a.fill = C.vari; }
    else if (kind === "ghost") { a.fill = "none"; a.stroke = C.noise; a["stroke-width"] = 1.5; a["stroke-dasharray"] = "5 4"; }
    else { a.fill = C.paper; a.stroke = C.ink; a["stroke-width"] = 1.5; }
    svg("rect", a, s);
    var t = svg("text", { x: cx, y: cy + 0.5, "text-anchor": "middle", "dominant-baseline": "central", "class": "wt-note" }, s, text);
    if (kind === "done") t.style.fill = "#fff";
    if (kind === "ghost") t.style.fill = C.dim;
    return t;
  }
  function edge(s, x1, y1, x2, y2, head, dashed) {
    var a = { x1: x1, y1: y1, x2: x2, y2: y2, stroke: dashed ? C.noise : C.ink, "stroke-width": 1.5, "marker-end": head };
    if (dashed) a["stroke-dasharray"] = "5 4";
    return svg("line", a, s);
  }
  function label(s, x, y, text, anchor) {
    return svg("text", { x: x, y: y, "text-anchor": anchor || "middle", "class": "wt-tick" }, s, text);
  }

  // ================================================================== 1. the first few flips
  function initTree(root) {
    figure(root, "What can happen when we start flipping");
    var s = canvas(root, 600, 306, "A tree of the first flips. Tails first: one flip used, and a dashed arrow loops back to the start. Heads then tails: two flips used, and a dashed arrow loops back to the start. Heads then heads: done in two flips.");
    var solid = arrowHead(s, C.ink), faint = arrowHead(s, C.noise);
    var back = { fill: "none", stroke: C.noise, "stroke-width": 1.5, "stroke-dasharray": "5 4", "marker-end": faint };

    edge(s, 105, 129, 203, 90, solid);   label(s, 146, 98, "1/2");
    edge(s, 105, 151, 203, 190, solid);  label(s, 146, 190, "1/2");
    edge(s, 252, 193, 347, 176, solid);  label(s, 297, 173, "1/2");
    edge(s, 252, 207, 347, 229, solid);  label(s, 297, 238, "1/2");

    // tails first: loop over the top, back to Start
    back.d = "M230 64 C230 12 70 12 70 122";  svg("path", back, s);  label(s, 150, 22, "+1 flip");
    // heads then tails: loop under the bottom, back to Start
    back.d = "M380 251 C380 300 70 300 70 158"; svg("path", back, s); label(s, 225, 298, "+2 flips");

    pill(s, 70, 140, 70, "Start");
    pill(s, 230, 80, 44, "T");
    pill(s, 230, 200, 44, "H");
    pill(s, 380, 170, 56, "HH", "done");
    pill(s, 380, 235, 56, "HT");
    label(s, 417, 174, "done in 2 flips!", "start");
  }

  // ================================================================== 2. disjoint events
  function initDisjoint(root) {
    figure(root, "A die roll can't be both 1 and 2, so their chances add");
    var s = canvas(root, 600, 128, "Six equal boxes for the faces of a die. Faces 1 and 2 are highlighted: one sixth plus one sixth is one third.");
    var size = 56, gap = 10, x0 = 107, y0 = 42;
    for (var i = 0; i < 6; i++) {
      var x = x0 + i * (size + gap), on = i < 2;
      svg("rect", { x: x, y: y0, width: size, height: size, rx: 8, fill: on ? C.vari : C.paper, "fill-opacity": on ? 0.16 : 1, stroke: on ? C.vari : C.noise, "stroke-width": 1.5 }, s);
      svg("text", { x: x + size / 2, y: y0 + size / 2 + 1, "text-anchor": "middle", "dominant-baseline": "central", "class": "wt-note" }, s, String(i + 1));
      label(s, x + size / 2, y0 + size + 20, "1/6");
    }
    var xa = x0, xb = x0 + 2 * size + gap;
    svg("path", { d: "M" + xa + " 34 V26 H" + xb + " V34", fill: "none", stroke: C.vari, "stroke-width": 1.5 }, s);
    var t = label(s, (xa + xb) / 2, 17, "1 or 2:  1/6 + 1/6 = 1/3");
    t.style.fill = C.vari; t.style.fontWeight = 500;
  }

  // ================================================================== 3. flipping until HHHH
  function initLoop(root) {
    figure(root, "Flipping until HHHH");
    var s = canvas(root, 600, 212, "Five steps in a row: start, H, HH, HHH and HHHH. Each heads moves one step forward. A tails at any step goes all the way back to the start.");
    var solid = arrowHead(s, C.ink), faint = arrowHead(s, C.noise);
    var nodes = [ { x: 55, w: 60, t: "Start" }, { x: 180, w: 44, t: "H" }, { x: 305, w: 50, t: "HH" }, { x: 430, w: 58, t: "HHH" }, { x: 548, w: 66, t: "HHHH", done: true } ];
    var y = 80, i;

    for (i = 0; i < nodes.length - 1; i++) {     // heads: one step forward
      var a = nodes[i], b = nodes[i + 1];
      edge(s, a.x + a.w / 2 + 3, y, b.x - b.w / 2 - 5, y, solid);
      label(s, (a.x + a.w / 2 + b.x - b.w / 2) / 2, y - 9, "H");
    }
    // tails at the start: stay at the start
    svg("path", { d: "M43 64 C33 27 77 27 67 62", fill: "none", stroke: C.noise, "stroke-width": 1.5, "stroke-dasharray": "5 4", "marker-end": faint }, s);
    label(s, 55, 22, "T");
    // tails anywhere else: all the way back
    var depth = [0, 145, 185, 225], land = [0, 63, 55, 47];
    for (i = 1; i <= 3; i++) {
      var n = nodes[i];
      svg("path", { d: "M" + n.x + " 97 C" + n.x + " " + depth[i] + " " + land[i] + " " + depth[i] + " " + land[i] + " 99",
        fill: "none", stroke: C.noise, "stroke-width": 1.5, "stroke-dasharray": "5 4", "marker-end": faint }, s);
      label(s, n.x + 12, 117, "T");
    }
    for (i = 0; i < nodes.length; i++) pill(s, nodes[i].x, y, nodes[i].w, nodes[i].t, nodes[i].done ? "done" : "plain");

    el("p", { "class": "wt-fig-cap" }, root, "Every T, no matter how far along we are, sends us all the way back to the start.");
  }

  // ================================================================== 4. simulated games: between and within
  function playGames(count, seed) {
    var r = rng(seed), games = [];
    for (var g = 0; g < count; g++) {
      var flips = 0, run = 0, first = null, second = null;
      while (run < 2) {
        var heads = r() < 0.5;
        flips++;
        if (flips === 1) first = heads;
        if (flips === 2) second = heads;
        run = heads ? run + 1 : 0;
      }
      var group = !first ? 0 : (second ? 2 : 1);      // 0: T first, 1: HT, 2: HH
      games.push({ flips: flips, group: group, jx: r() - 0.5, jy: r() - 0.5 });
    }
    return games;
  }
  function summarise(games) {
    var N = games.length, total = 0, i, k;
    var g = [0, 1, 2].map(function () { return { n: 0, sum: 0, sq: 0 }; });
    for (i = 0; i < N; i++) { var y = games[i].flips, q = g[games[i].group]; q.n++; q.sum += y; q.sq += y * y; total += y; }
    var mean = total / N, between = 0, within = 0;
    for (k = 0; k < 3; k++) {
      g[k].mean = g[k].n ? g[k].sum / g[k].n : 0;
      g[k].vari = g[k].n ? g[k].sq / g[k].n - g[k].mean * g[k].mean : 0;
      between += g[k].n / N * (g[k].mean - mean) * (g[k].mean - mean);
      within += g[k].n / N * g[k].vari;
    }
    return { N: N, mean: mean, groups: g, between: between, within: within };
  }

  function initGames(root) {
    figure(root, "400 games, sorted by how they opened");
    var W = 600, H = 324, m = { l: 52, r: 12 }, MAX = 30, COUNT = 400;
    var lanes = [ { name: "T", y: 78, color: C.bias }, { name: "HT", y: 160, color: C.vari }, { name: "HH", y: 242, color: C.noise } ];
    var X = function (v) { return m.l + Math.min(v, MAX) / MAX * (W - m.l - m.r); };
    var seed = 243, mode = "between";   // 243: a starting set whose numbers land close to the exact answers

    var controls = el("div", { "class": "wt-controls" }, root);
    var seg = el("div", { "class": "wt-seg", role: "group", "aria-label": "Which spread to show" }, controls);
    var bBetween = el("button", { type: "button", "class": "wt-seg-btn" }, seg, "Spread of the averages");
    var bWithin = el("button", { type: "button", "class": "wt-seg-btn" }, seg, "Spread inside each group");
    var bNew = el("button", { type: "button", "class": "wt-btn" }, controls, "Play 400 new games");

    var s = canvas(root, W, H, "Each dot is one game, placed by how many flips it took and grouped by its first flips: tails first, heads then tails, or heads then heads.");
    var layer = svg("g", {}, s);
    var readout = el("p", { "class": "wt-readout", "aria-live": "polite" }, root);
    var readout2 = el("p", { "class": "wt-readout wt-readout-dim" }, root);
    el("p", { "class": "wt-fig-cap" }, root, "Each dot is one game: how many flips it took to get HH. The games are grouped by their first flips, and each group's average is marked with a bar.");

    function draw() {
      var games = playGames(COUNT, seed), st = summarise(games), i, k;
      while (layer.firstChild) layer.removeChild(layer.firstChild);
      var between = mode === "between";

      // axis
      svg("line", { x1: m.l, y1: 280, x2: W - m.r, y2: 280, stroke: C.grid, "stroke-width": 1.5 }, layer);
      [2, 6, 10, 15, 20, 25, 30].forEach(function (v) {
        svg("line", { x1: X(v), y1: 280, x2: X(v), y2: 285, stroke: C.noise, "stroke-width": 1 }, layer);
        label(layer, X(v), 299, v === MAX ? "30+" : String(v));
      });
      svg("text", { x: (m.l + W - m.r) / 2, y: 319, "text-anchor": "middle", "class": "wt-axis" }, layer, "number of flips");

      // lanes, their names, and the within-group band
      for (k = 0; k < 3; k++) {
        var L = lanes[k], q = st.groups[k];
        svg("text", { x: 8, y: L.y + 1, "dominant-baseline": "central", "class": "wt-note" }, layer, L.name);
        if (!between && q.vari > 0.01) {
          var sd = Math.sqrt(q.vari), lo = Math.max(q.mean - sd, 0), hi = Math.min(q.mean + sd, MAX);
          svg("rect", { x: X(lo), y: L.y - 27, width: X(hi) - X(lo), height: 54, rx: 6, fill: L.color, "fill-opacity": 0.13 }, layer);
        }
      }
      // one dot per game
      for (i = 0; i < games.length; i++) {
        var gm = games[i], lane = lanes[gm.group];
        svg("circle", { cx: X(gm.flips + gm.jx * 0.7), cy: lane.y + gm.jy * 46, r: 2.7, fill: lane.color, "fill-opacity": between ? 0.14 : 0.5 }, layer);
      }
      // the overall average
      var xm = X(st.mean);
      svg("line", { x1: xm, y1: 22, x2: xm, y2: 280, stroke: C.ink, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, layer);
      svg("text", { x: xm + 7, y: 15, "class": "wt-note" }, layer, "overall average " + f1(st.mean));

      // each group's average, and what this view measures
      for (k = 0; k < 3; k++) {
        var Lk = lanes[k], g = st.groups[k], xk = X(g.mean), right = W - m.r;
        if (between) {
          svg("line", { x1: xm, y1: Lk.y, x2: xk, y2: Lk.y, stroke: Lk.color, "stroke-width": 4, "stroke-linecap": "round" }, layer);
          var d = g.mean - st.mean;
          svg("text", { x: right, y: Lk.y - 34, "text-anchor": "end", "class": "wt-tick" }, layer,
            "average " + f1(g.mean) + ":  (" + f1(g.mean) + " − " + f1(st.mean) + ")² = " + f1(d * d));
        } else {
          svg("text", { x: right, y: Lk.y - 34, "text-anchor": "end", "class": "wt-tick" }, layer,
            "average " + f1(g.mean) + ", variance inside " + f1(g.vari));
        }
        svg("line", { x1: xk, y1: Lk.y - 27, x2: xk, y2: Lk.y + 27, stroke: C.ink, "stroke-width": 3, "stroke-linecap": "round" }, layer);
      }

      bBetween.setAttribute("aria-pressed", between ? "true" : "false");
      bWithin.setAttribute("aria-pressed", between ? "false" : "true");
      readout.textContent = between
        ? "Spread of the three averages around the overall average: " + f1(st.between) + "  (exact answer: 5.5)"
        : "Average spread inside a group: " + f1(st.within) + "  (exact answer: 16.5)";
      readout2.textContent = "In these " + st.N + " games: " + f1(st.between) + " between the groups + " + f1(st.within) +
        " inside them = " + f1(st.between + st.within) + " in total. Exactly: 5.5 + 16.5 = 22.";
    }

    bBetween.addEventListener("click", function () { mode = "between"; draw(); });
    bWithin.addEventListener("click", function () { mode = "within"; draw(); });
    bNew.addEventListener("click", function () { seed += 1; draw(); });
    draw();
  }

  // ------------------------------------------------------------------ start
  function start() {
    var jobs = [["ce-tree", initTree], ["ce-disjoint", initDisjoint], ["ce-loop", initLoop], ["ce-games", initGames]];
    jobs.forEach(function (j) { var root = document.getElementById(j[0]); if (root) j[1](root); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

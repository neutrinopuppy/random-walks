// Figures for the Markov chains chapter.
// Plain JavaScript, no libraries. Each figure fills an empty <div> in the chapter:
//   <div id="mc-last-week"></div>   last week's tree of first flips (same drawing as chapter 1)
//   <div id="mc-hh"></div>          the HH game redrawn as a weighted graph
//   <div id="mc-coin"></div>        the transition graph for the 51/49 coin
//   <div id="mc-routes"></div>      one dot starts on heads and splits three times; the four routes back to heads
//   <div id="mc-steady"></div>      200 coins: the piles stop changing but the coins keep flipping
//   <div id="mc-square"></div>      a walk around a square (flip-flops forever)
//   <div id="mc-islands"></div>     one start state and two islands
//   <div id="mc-lazy"></div>        the square again, with self-loops
//   <div id="mc-rows"></div>        the coffee line and gambler's ruin, both on a row of vertices
//   <div id="mc-cut"></div>         the coffee line: flows across each cut, with a slider for the guess of pi
//   <div id="mc-triangle"></div>    a walk around a triangle: a steady state that is not time reversible
//   <div id="mc-loop-tree"></div>   two panels: weight passed around a loop vs. piling up when the loop is cut
//   <div id="mc-ruin-graph"></div>  gambler's ruin as a graph
//   <div id="mc-ruin"></div>        gambler's ruin: the probability moving over time
//   <div id="mc-memory"></div>      the HH game played one flip at a time: the state carries the memory
// To change the wording on a figure, search this file for the text and edit it.
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var C = { ink: "#262624", dim: "#5a5a5a", grid: "#e9e6de", vari: "#c4592f", bias: "#2a78d6", noise: "#8a8780", good: "#2f8f6b", paper: "#ffffff" };
  var STILL = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  function arrowHead(s, color) {             // returns the url(...) of an arrowhead in this drawing (one per colour)
    s._heads = s._heads || {};
    if (s._heads[color]) return s._heads[color];
    var id = "mc-arrow-" + (++markerCount);
    var defs = svg("defs", {}, s);
    var m = svg("marker", { id: id, viewBox: "0 0 10 10", refX: 8.5, refY: 5, markerWidth: 10, markerHeight: 10, markerUnits: "userSpaceOnUse", orient: "auto-start-reverse" }, defs);
    svg("path", { d: "M1 1 L9 5 L1 9 z", fill: color }, m);
    return (s._heads[color] = "url(#" + id + ")");
  }
  function label(s, x, y, text, anchor) {
    return svg("text", { x: x, y: y, "text-anchor": anchor || "middle", "class": "wt-tick" }, s, text);
  }
  function note(s, x, y, text, anchor) {
    return svg("text", { x: x, y: y, "text-anchor": anchor || "middle", "dominant-baseline": "central", "class": "wt-note" }, s, text);
  }
  // Numbers: a small fraction when the value is one (1/2, 2/3, ...), otherwise decimals.
  function frac(v, places) {
    var dens = [1, 2, 3, 4, 6, 7, 8, 9, 12, 16];
    for (var i = 0; i < dens.length; i++) {
      var n = v * dens[i];
      if (Math.abs(n - Math.round(n)) < 1e-9) { n = Math.round(n); return n === 0 ? "0" : (dens[i] === 1 ? String(n) : n + "/" + dens[i]); }
    }
    return v.toFixed(places == null ? 3 : places);
  }
  // A whole list of numbers: fractions only when every one of them is a small fraction, so they all match.
  function fracs(list, places) {
    var nice = list.every(function (v) { return !/\./.test(frac(v)); });
    return list.map(function (v) { return nice ? frac(v) : v.toFixed(places == null ? 3 : places); });
  }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function clamp01(t) { return t < 0 ? 0 : (t > 1 ? 1 : t); }
  // Run fn(t) with t going 0 -> 1 over `ms`; returns a function that jumps straight to the end.
  function tween(ms, fn, done) {
    var raf = 0, over = false;
    function finish() { if (over) return; over = true; cancelAnimationFrame(raf); fn(1); if (done) done(); }
    if (STILL || ms <= 0) { finish(); return finish; }
    var t0 = performance.now();
    function frame(now) {
      if (over) return;
      var t = (now - t0) / ms;
      if (t >= 1) { finish(); return; }
      fn(t);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return finish;
  }

  // ------------------------------------------------------------------ drawing a transition graph
  // A graph is { nodes: [{x, y, r, name, at, ...}], edges: [{a, b, label, bend, loop, color, width, p}] }.
  //   a, b    indices into nodes (an arrow from a to b)
  //   bend    how far the arrow bows to the left of its direction of travel (so a pair of opposite arrows
  //           with the same bend curve away from each other)
  //   loop    for an arrow from a vertex to itself: the angle (in degrees) the loop sticks out at.
  //           0 is to the right, -90 is up, 90 is down, 180 is to the left
  //   p       the probability on the arrow (used by the moving-dots figures)
  function quadAt(p0, c, p1, t) { var u = 1 - t; return { x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x, y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y }; }
  function cubicAt(p0, c1, c2, p1, t) {
    var u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return { x: a * p0.x + b * c1.x + c * c2.x + d * p1.x, y: a * p0.y + b * c1.y + c * c2.y + d * p1.y };
  }
  function edgeShape(g, e) {
    var A = g.nodes[e.a], B = g.nodes[e.b];
    if (e.a === e.b) {
      var th = (e.loop == null ? -90 : e.loop) * Math.PI / 180, sp = 0.38, far = A.r + (e.size || 38);
      var s = { x: A.x + A.r * Math.cos(th - sp), y: A.y + A.r * Math.sin(th - sp) };
      var t = { x: A.x + (A.r + 4) * Math.cos(th + sp), y: A.y + (A.r + 4) * Math.sin(th + sp) };
      var c1 = { x: A.x + far * Math.cos(th - sp * 1.7), y: A.y + far * Math.sin(th - sp * 1.7) };
      var c2 = { x: A.x + far * Math.cos(th + sp * 1.7), y: A.y + far * Math.sin(th + sp * 1.7) };
      var peak = A.r + (e.size || 38) * 0.6 + 11;
      return { d: "M" + s.x + " " + s.y + " C" + c1.x + " " + c1.y + " " + c2.x + " " + c2.y + " " + t.x + " " + t.y,
        at: function (q) { return cubicAt(s, c1, c2, t, q); },
        lx: A.x + peak * Math.cos(th), ly: A.y + peak * Math.sin(th) + 4 };
    }
    var dx = B.x - A.x, dy = B.y - A.y, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
    var nx = uy, ny = -ux, bend = e.bend || 0;
    var c = { x: (A.x + B.x) / 2 + nx * bend * 2, y: (A.y + B.y) / 2 + ny * bend * 2 };
    var da = Math.sqrt((c.x - A.x) * (c.x - A.x) + (c.y - A.y) * (c.y - A.y)), db = Math.sqrt((c.x - B.x) * (c.x - B.x) + (c.y - B.y) * (c.y - B.y));
    var p0 = { x: A.x + (c.x - A.x) / da * (A.r + 1), y: A.y + (c.y - A.y) / da * (A.r + 1) };
    var p1 = { x: B.x + (c.x - B.x) / db * (B.r + 5), y: B.y + (c.y - B.y) / db * (B.r + 5) };
    var mid = quadAt(p0, c, p1, e.labelT == null ? 0.5 : e.labelT), off = (e.labelOff == null ? 11 : e.labelOff) * (bend < 0 ? -1 : 1);
    return { d: "M" + p0.x + " " + p0.y + " Q" + c.x + " " + c.y + " " + p1.x + " " + p1.y,
      at: function (q) { return quadAt(p0, c, p1, q); }, nx: nx, ny: ny, bend: bend,
      lx: mid.x + nx * off, ly: mid.y + ny * off + 4 };
  }
  function drawGraph(s, g) {
    var edgeLayer = svg("g", {}, s), i;
    g.shapes = [];
    for (i = 0; i < g.edges.length; i++) {
      var e = g.edges[i], shape = edgeShape(g, e), col = e.color || C.ink;
      g.shapes.push(shape);
      e.el = svg("path", { d: shape.d, fill: "none", stroke: col, "stroke-width": e.width || 1.5, "marker-end": arrowHead(s, col) }, edgeLayer);
      if (e.label != null) { e.text = label(edgeLayer, shape.lx, shape.ly, e.label); if (e.color) e.text.style.fill = e.color; }
    }
    var nodeLayer = svg("g", {}, s);
    for (i = 0; i < g.nodes.length; i++) {
      var n = g.nodes[i];
      n.el = svg("circle", { cx: n.x, cy: n.y, r: n.r, fill: n.fill || C.paper, stroke: n.stroke || C.ink, "stroke-width": 1.5 }, nodeLayer);
      if (n.ring) svg("circle", { cx: n.x, cy: n.y, r: n.r + 4, fill: "none", stroke: n.stroke || C.ink, "stroke-width": 1 }, nodeLayer);
      var at = n.at || "in", tx = n.x, ty = n.y + 0.5, anchor = "middle";
      if (at === "below") ty = n.y + n.r + 15;
      if (at === "above") ty = n.y - n.r - 27;
      if (at === "left") { tx = n.x - n.r - 9; ty = n.y - 7; anchor = "end"; }
      if (at === "right") { tx = n.x + n.r + 9; ty = n.y - 7; anchor = "start"; }
      if (n.name != null) { n.text = note(nodeLayer, tx, ty, n.name, anchor); if (n.ink) n.text.style.fill = n.ink; }
      n.sub = svg("text", { x: tx, y: (at === "in" ? n.y + n.r + 21 : ty + 19), "text-anchor": anchor, "class": "wt-tick" }, nodeLayer, n.subText || "");
    }
    return g;
  }
  function matrixOf(g) {                     // the transition matrix, read off the arrows
    var k = g.nodes.length, P = [], i, j;
    for (i = 0; i < k; i++) { P.push([]); for (j = 0; j < k; j++) P[i].push(0); }
    g.edges.forEach(function (e) { P[e.a][e.b] += e.p; });
    return P;
  }
  function stepDist(d, P) {
    var out = d.map(function () { return 0; });
    for (var i = 0; i < d.length; i++) for (var j = 0; j < d.length; j++) out[j] += d[i] * P[i][j];
    return out;
  }

  // ------------------------------------------------------------------ dots moving on a graph
  // N dots sit on the vertices, packed into a disc (so the area of a pile shows its probability). On each step every
  // pile sends its dots along the arrows in proportion to the probabilities on them. `engine.dist` is the exact
  // distribution, kept alongside the dots.
  function dots(s, g, opt) {
    var N = opt.N, P = matrixOf(g), layer = svg("g", {}, s), rand, parts = [], dist, steps = 0, finish = null, moved = null;
    var cFor = function (n) { return (n.r - 5) / Math.sqrt(N); };
    function slot(n, j) {
      var c = cFor(n), rr = c * Math.sqrt(j + 0.5), th = j * 2.399963;
      return { x: n.x + rr * Math.cos(th), y: n.y + rr * Math.sin(th) };
    }
    function counts() { var c = g.nodes.map(function () { return 0; }); parts.forEach(function (p) { c[p.at]++; }); return c; }
    function share(n, row) {               // split n dots among the arrows: whole parts first, leftovers at random
      var out = row.map(function (p) { return Math.floor(n * p + 1e-9); }), left = n - out.reduce(function (a, b) { return a + b; }, 0);
      var rest = row.map(function (p, j) { return Math.max(n * p - out[j], 0); });
      while (left > 0) {
        var tot = rest.reduce(function (a, b) { return a + b; }, 0), pick = rand() * tot, j = 0;
        if (tot < 1e-9) { j = row.indexOf(Math.max.apply(null, row)); }
        else { while (j < rest.length - 1 && pick > rest[j]) { pick -= rest[j]; j++; } }
        out[j]++; rest[j] = 0; left--;
      }
      return out;
    }
    function place() { parts.forEach(function (p) { p.el.setAttribute("cx", p.x); p.el.setAttribute("cy", p.y); p.el.setAttribute("fill", p.color); }); }
    function showDist() {
      var text = opt.fmt ? dist.map(opt.fmt) : fracs(dist);
      g.nodes.forEach(function (n, i) { if (!n.quiet) n.sub.textContent = text[i]; });
    }
    function reset(start) {
      if (finish) finish();
      rand = rng(opt.seed || 7); steps = 0; moved = null;
      dist = start.slice();
      while (layer.firstChild) layer.removeChild(layer.firstChild);
      parts = [];
      var want = share(N, dist), i, j;
      for (i = 0; i < g.nodes.length; i++) for (j = 0; j < want[i]; j++) {
        var q = slot(g.nodes[i], j);
        parts.push({ at: i, slot: j, x: q.x, y: q.y, color: opt.color || C.vari,
          el: svg("circle", { r: Math.min(2.6, cFor(g.nodes[i]) * 0.7), "fill-opacity": 0.9 }, layer) });
      }
      place(); showDist();
    }
    function step(ms, done) {
      if (finish) finish();
      var k = g.nodes.length, piles = [], i, j;
      for (i = 0; i < k; i++) piles.push([]);
      parts.forEach(function (p) { piles[p.at].push(p); });
      moved = [];
      var arriving = [], staying = [];
      for (i = 0; i < k; i++) { arriving.push([]); staying.push([]); moved.push(g.nodes.map(function () { return 0; })); }
      for (i = 0; i < k; i++) {
        var pile = piles[i], out = share(pile.length, P[i]);
        for (j = pile.length - 1; j > 0; j--) { var r = Math.floor(rand() * (j + 1)), tmp = pile[j]; pile[j] = pile[r]; pile[r] = tmp; }
        var at = 0;
        for (j = 0; j < k; j++) {
          moved[i][j] = out[j];
          for (var c = 0; c < out[j]; c++) { var p = pile[at++]; p.from = i; if (j === i) staying[i].push(p); else arriving[j].push(p); }
        }
      }
      for (j = 0; j < k; j++) {              // new places: dots that stay keep theirs when they can
        var total = staying[j].length + arriving[j].length, used = {}, free = [], movers = [];
        staying[j].forEach(function (p) { if (p.slot < total) used[p.slot] = true; else movers.push(p); });
        for (var q = 0; q < total; q++) if (!used[q]) free.push(q);
        movers.concat(arriving[j]).forEach(function (p) { p.slot = free.shift(); });
        staying[j].concat(arriving[j]).forEach(function (p) {
          var to = slot(g.nodes[j], p.slot), e = null;
          p.x0 = p.x; p.y0 = p.y; p.x1 = to.x; p.y1 = to.y; p.cx = (p.x + to.x) / 2; p.cy = (p.y + to.y) / 2;
          if (p.from !== j) {
            for (var m = 0; m < g.edges.length; m++) if (g.edges[m].a === p.from && g.edges[m].b === j) e = m;
            var sh = g.shapes[e];
            p.cx += sh.nx * sh.bend * 2; p.cy += sh.ny * sh.bend * 2;
            if (opt.colorMoves) p.color = g.edges[e].color || C.vari;
          } else if (opt.colorMoves) p.color = C.noise;
          p.at = j; p.delay = rand() * 0.25;
        });
      }
      dist = stepDist(dist, P); steps++;
      parts.forEach(function (p) { p.el.setAttribute("fill", p.color); });
      finish = tween(ms == null ? 900 : ms, function (t) {
        parts.forEach(function (p) {
          var u = ease(clamp01((t - p.delay) / 0.75)), v = 1 - u;
          p.x = v * v * p.x0 + 2 * v * u * p.cx + u * u * p.x1;
          p.y = v * v * p.y0 + 2 * v * u * p.cy + u * u * p.y1;
          p.el.setAttribute("cx", p.x); p.el.setAttribute("cy", p.y);
        });
      }, function () { finish = null; showDist(); if (done) done(); });
    }
    reset(opt.start);
    return { step: step, reset: reset, counts: counts, P: P,
      dist: function () { return dist; }, steps: function () { return steps; }, moved: function () { return moved; } };
  }

  // Step / Play / Reset buttons (and a choice of starting points) for one or more sets of moving dots.
  function player(root, opt) {
    var controls = el("div", { "class": "wt-controls" }, root), timer = 0, playing = false, left = 0, startAt = 0;
    var bStep = el("button", { type: "button", "class": "wt-btn" }, controls, opt.stepWord || "Step");
    var bPlay = el("button", { type: "button", "class": "wt-btn is-primary" }, controls, "Play");
    var bReset = el("button", { type: "button", "class": "wt-btn" }, controls, "Reset");
    var segBtns = [];
    if (opt.starts) {
      var seg = el("div", { "class": "wt-seg", role: "group", "aria-label": "Where to start" }, controls);
      opt.starts.forEach(function (st, i) {
        var b = el("button", { type: "button", "class": "wt-seg-btn", "aria-pressed": i === 0 ? "true" : "false" }, seg, st.name);
        b.addEventListener("click", function () { startAt = i; segBtns.forEach(function (x, k) { x.setAttribute("aria-pressed", k === i ? "true" : "false"); }); reset(); });
        segBtns.push(b);
      });
    }
    var api = { controls: controls };
    function show() { if (opt.show) opt.show(api); }
    function stop() { playing = false; clearTimeout(timer); bPlay.textContent = "Play"; }
    function one(done) {
      var pending = opt.engines().length;
      opt.engines().forEach(function (e) { e.step(opt.ms, function () { if (--pending === 0) { show(); if (done) done(); } }); });
      show();
    }
    function reset() {
      stop();
      opt.engines().forEach(function (e, i) { var st = opt.starts ? opt.starts[startAt].dist : opt.start; e.reset(Array.isArray(st[0]) ? st[i] : st); });
      show();
    }
    function loop() {
      if (!playing) return;
      if (left-- <= 0) { stop(); return; }
      one(function () { if (playing) timer = setTimeout(loop, STILL ? 700 : 260); });
    }
    bStep.addEventListener("click", function () { stop(); one(); });
    bPlay.addEventListener("click", function () {
      if (playing) { stop(); return; }
      playing = true; left = opt.run || 10; bPlay.textContent = "Pause"; loop();
    });
    bReset.addEventListener("click", reset);
    api.startAt = function () { return startAt; };
    api.show = show;
    return api;
  }
  function readouts(root) {
    return [el("p", { "class": "wt-readout", "aria-live": "polite" }, root), el("p", { "class": "wt-readout wt-readout-dim" }, root)];
  }
  function vec(d, places) { return "[" + fracs(d, places).join("   ") + "]"; }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

  // ================================================================== 1. last week's tree (as drawn in chapter 1)
  function pill(s, cx, cy, w, text, kind) {
    var a = { x: cx - w / 2, y: cy - 15, width: w, height: 30, rx: 15 };
    if (kind === "done") { a.fill = C.vari; }
    else { a.fill = C.paper; a.stroke = C.ink; a["stroke-width"] = 1.5; }
    svg("rect", a, s);
    var t = note(s, cx, cy + 0.5, text);
    if (kind === "done") t.style.fill = "#fff";
    return t;
  }
  function line(s, x1, y1, x2, y2, head) { return svg("line", { x1: x1, y1: y1, x2: x2, y2: y2, stroke: C.ink, "stroke-width": 1.5, "marker-end": head }, s); }
  function initLastWeek(root) {
    figure(root, "Last week: what can happen when we start flipping");
    var s = canvas(root, 600, 306, "A tree of the first flips. Tails first: one flip used, and a dashed arrow loops back to the start. Heads then tails: two flips used, and a dashed arrow loops back to the start. Heads then heads: done in two flips.");
    var solid = arrowHead(s, C.ink), faint = arrowHead(s, C.noise);
    var back = { fill: "none", stroke: C.noise, "stroke-width": 1.5, "stroke-dasharray": "5 4", "marker-end": faint };
    line(s, 105, 129, 203, 90, solid);   label(s, 146, 98, "1/2");
    line(s, 105, 151, 203, 190, solid);  label(s, 146, 190, "1/2");
    line(s, 252, 193, 347, 176, solid);  label(s, 297, 173, "1/2");
    line(s, 252, 207, 347, 229, solid);  label(s, 297, 238, "1/2");
    back.d = "M230 64 C230 12 70 12 70 122";  svg("path", back, s);  label(s, 150, 22, "+1 flip");
    back.d = "M380 251 C380 300 70 300 70 158"; svg("path", back, s); label(s, 225, 298, "+2 flips");
    pill(s, 70, 140, 70, "Start");
    pill(s, 230, 80, 44, "T");
    pill(s, 230, 200, 44, "H");
    pill(s, 380, 170, 56, "HH", "done");
    pill(s, 380, 235, 56, "HT");
    label(s, 417, 174, "done in 2 flips!", "start");
  }

  // ================================================================== 2. the HH game as a weighted graph
  function hhGraph(subs, y) {
    return {
      nodes: [
        { x: 105, y: y, r: 34, name: "Start", subText: subs ? "0 heads in a row" : "" },
        { x: 300, y: y, r: 34, name: "H", subText: subs ? "1 head in a row" : "" },
        { x: 495, y: y, r: 34, name: "HH", fill: C.vari, stroke: C.vari, ink: "#fff", subText: subs ? "2 heads in a row: done!" : "" }
      ],
      edges: [
        { a: 0, b: 0, loop: -90, label: "T  1/2", p: 0.5 },
        { a: 0, b: 1, bend: 15, label: "H  1/2", p: 0.5 },
        { a: 1, b: 0, bend: 15, label: "T  1/2", p: 0.5 },
        { a: 1, b: 2, bend: 0, label: "H  1/2", p: 0.5 },
        { a: 2, b: 2, loop: -90, label: "1", p: 1 }
      ]
    };
  }
  function initHH(root) {
    figure(root, "Last week's game as a weighted graph");
    var s = canvas(root, 600, 138, "Three vertices: Start, H and HH. From Start, tails loops back to Start and heads goes to H, each with probability one half. From H, tails goes back to Start and heads goes to HH, each with probability one half. HH loops to itself with probability 1.");
    drawGraph(s, hhGraph(false, 92));
  }

  // ================================================================== 3. the 51/49 coin
  function coinGraph(big) {
    var r = big ? 44 : 36, at = big ? "below" : "in";
    return {
      nodes: [ { x: 190, y: big ? 84 : 70, r: r, name: "heads", at: at }, { x: 410, y: big ? 84 : 70, r: r, name: "tails", at: at } ],
      edges: [
        { a: 0, b: 0, loop: 180, label: "0.51", p: 0.51 },
        { a: 0, b: 1, bend: 22, label: "0.49", p: 0.49 },
        { a: 1, b: 0, bend: 22, label: "0.49", p: 0.49 },
        { a: 1, b: 1, loop: 0, label: "0.51", p: 0.51 }
      ]
    };
  }
  function initCoin(root) {
    figure(root, "The transition graph for our (slightly unfair) coin");
    var s = canvas(root, 600, 140, "Two vertices, heads and tails. Each has a loop back to itself with weight 0.51, and an arrow to the other with weight 0.49.");
    drawGraph(s, coinGraph(false));
  }

  // ================================================================== 4. three flips: one dot splits, and the routes back to heads
  function initRoutes(root) {
    figure(root, "Three flips, starting heads-up");
    var controls = el("div", { "class": "wt-controls" }, root);
    var bStep = el("button", { type: "button", "class": "wt-btn" }, controls, "Flip once");
    var bPlay = el("button", { type: "button", "class": "wt-btn is-primary" }, controls, "Play");
    var bReset = el("button", { type: "button", "class": "wt-btn" }, controls, "Reset");
    var s = canvas(root, 600, 236, "On the left, the coin's transition graph, with a dot on heads that splits along the arrows on every flip. On the right, the same three flips laid out in time: each column is one flip, and every route of three arrows is a path from left to right.");

    // left: the graph
    var g = { nodes: [ { x: 78, y: 124, r: 31, name: "heads", at: "below", quiet: true }, { x: 200, y: 124, r: 31, name: "tails", at: "below", quiet: true } ],
      edges: [ { a: 0, b: 0, loop: -90, label: "0.51", p: 0.51 }, { a: 0, b: 1, bend: 20, label: "0.49", p: 0.49 },
               { a: 1, b: 0, bend: 20, label: "0.49", p: 0.49 }, { a: 1, b: 1, loop: -90, label: "0.51", p: 0.51 } ] };
    drawGraph(s, g);
    var blobLayer = svg("g", {}, s);
    var resident = g.nodes.map(function (n) { return svg("circle", { cx: n.x, cy: n.y, r: 0, fill: C.vari, "fill-opacity": 0.85 }, blobLayer); });
    function rad(m) { return 26 * Math.sqrt(m); }

    // right: the same flips laid out in time
    var X = [330, 410, 490, 570], Y = [76, 172], heads = ["start", "flip 1", "flip 2", "flip 3"], k;
    for (k = 0; k < 4; k++) label(s, X[k], 18, heads[k]);
    var faintLayer = svg("g", {}, s), lineLayer = svg("g", {}, s), hotLayer = svg("g", {}, s), dotLayer = svg("g", {}, s);
    var cells = [], massText = [];
    for (k = 0; k < 4; k++) {
      cells.push([]); massText.push([]);
      for (var r = 0; r < 2; r++) {
        cells[k].push(svg("circle", { cx: X[k], cy: Y[r], r: 15, fill: C.paper, stroke: C.noise, "stroke-width": 1.5 }, dotLayer));
        note(dotLayer, X[k], Y[r] + 0.5, r === 0 ? "H" : "T");
        massText[k].push(label(dotLayer, X[k], r === 0 ? Y[r] - 24 : Y[r] + 34, ""));
      }
    }
    for (k = 0; k < 3; k++) for (var a0 = 0; a0 < 2; a0++) for (var b0 = 0; b0 < 2; b0++)
      svg("line", { x1: X[k] + 15, y1: Y[a0], x2: X[k + 1] - 15, y2: Y[b0], stroke: C.grid, "stroke-width": 1.5 }, faintLayer);

    var routeBox = el("div", { "class": "wt-controls" }, root);
    var seg = el("div", { "class": "wt-seg", role: "group", "aria-label": "Routes from heads back to heads" }, routeBox);
    var routes = [[0, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 1, 1, 0]], routeBtns = [];
    var out = readouts(root), mass, flips, finish = null, timer = 0, playing = false, picked = -2;

    function w(a, b) { return a === b ? 0.51 : 0.49; }
    function name(r) { return r.map(function (v) { return v ? "T" : "H"; }).join(" → "); }
    routes.forEach(function (r, i) {
      var b = el("button", { type: "button", "class": "wt-seg-btn" }, seg, name(r));
      b.addEventListener("click", function () { stop(); pick(i); });
      routeBtns.push(b);
    });
    var bAll = el("button", { type: "button", "class": "wt-seg-btn" }, seg, "All four");
    bAll.addEventListener("click", function () { stop(); pick(-1); });
    routeBtns.push(bAll);

    function pick(i) {                          // i: 0..3 one route, -1 all four, -2 none
      picked = i;
      while (hotLayer.firstChild) hotLayer.removeChild(hotLayer.firstChild);
      routeBtns.forEach(function (b, n) { b.setAttribute("aria-pressed", (i === -1 ? n === 4 : n === i) ? "true" : "false"); });
      if (i === -2) return;
      var list = i === -1 ? routes : [routes[i]];
      lineLayer.style.opacity = 0.3;
      list.forEach(function (r) {
        for (var q = 0; q < 3; q++) svg("line", { x1: X[q] + 15, y1: Y[r[q]], x2: X[q + 1] - 15, y2: Y[r[q + 1]], stroke: C.vari, "stroke-width": 3.5, "stroke-linecap": "round" }, hotLayer);
      });
      if (i === -1) {
        out[0].textContent = "0.132651 + 0.122451 + 0.122451 + 0.122451 = 0.500004";
        out[1].textContent = "Adding up all four routes gives the top-left entry of P³.";
      } else {
        var r = routes[i], ws = [w(r[0], r[1]), w(r[1], r[2]), w(r[2], r[3])];
        out[0].textContent = name(r) + ":   " + ws.map(function (v) { return v.toFixed(2); }).join(" × ") + " = " + (ws[0] * ws[1] * ws[2]).toFixed(6);
        out[1].textContent = "One route of three arrows; its weight is the three probabilities multiplied together.";
      }
    }
    function show() {
      for (var q = 0; q < 2; q++) {
        resident[q].setAttribute("r", rad(mass[flips][q]));
        g.nodes[q].sub.textContent = mass[flips][q] === 0 ? "0" : mass[flips][q].toFixed(flips === 3 ? 6 : (flips === 2 ? 4 : 2));
      }
      for (var c = 0; c < 4; c++) for (q = 0; q < 2; q++) {
        var on = c <= flips && mass[c][q] > 0;
        cells[c][q].setAttribute("stroke", on ? C.ink : C.noise);
        cells[c][q].setAttribute("fill", on && c === flips ? "#f7dfd5" : C.paper);
        massText[c][q].textContent = c <= flips ? (mass[c][q] === 0 ? "0" : mass[c][q].toFixed(c === 3 ? 6 : (c === 2 ? 4 : 2))) : "";
      }
      seg.style.visibility = flips === 3 ? "visible" : "hidden";
      bStep.disabled = flips === 3;
      if (picked === -2) {
        out[0].textContent = flips === 0 ? "We hand over the coin heads-up: all of the probability starts on heads."
          : "After " + plural(flips, "flip") + ": heads " + massText[flips][0].textContent + ", tails " + massText[flips][1].textContent;
        out[1].textContent = flips === 3 ? "There are four routes that start and end on heads. Pick one to see its weight." : "";
      }
    }
    function reset() {
      stop(); if (finish) finish();
      mass = [[1, 0]]; flips = 0;
      while (lineLayer.firstChild) lineLayer.removeChild(lineLayer.firstChild);
      lineLayer.style.opacity = 1;
      pick(-2); show();
    }
    function flip(done) {
      if (finish) finish();
      if (flips === 3) { if (done) done(); return; }
      var from = mass[flips], col = flips, movers = [], lines = [];
      g.edges.forEach(function (e, i) {
        var m = from[e.a] * e.p;
        if (m <= 0) return;
        movers.push({ shape: g.shapes[i], a: g.nodes[e.a], b: g.nodes[e.b], el: svg("circle", { r: rad(m), fill: C.vari, "fill-opacity": 0.85 }, blobLayer) });
        lines.push({ a: e.a, b: e.b, el: svg("line", { x1: X[col] + 15, y1: Y[e.a], x2: X[col] + 15, y2: Y[e.a], stroke: C.ink, "stroke-width": 1 + 5 * m, "stroke-linecap": "round" }, lineLayer) });
      });
      resident[0].setAttribute("r", 0); resident[1].setAttribute("r", 0);
      mass.push([from[0] * 0.51 + from[1] * 0.49, from[0] * 0.49 + from[1] * 0.51]);
      finish = tween(1100, function (t) {
        var u = ease(t);
        movers.forEach(function (m) {
          var p;
          if (u < 0.12) { var s0 = m.shape.at(0), q = u / 0.12; p = { x: m.a.x + (s0.x - m.a.x) * q, y: m.a.y + (s0.y - m.a.y) * q }; }
          else if (u > 0.88) { var s1 = m.shape.at(1), q2 = (u - 0.88) / 0.12; p = { x: s1.x + (m.b.x - s1.x) * q2, y: s1.y + (m.b.y - s1.y) * q2 }; }
          else p = m.shape.at((u - 0.12) / 0.76);
          m.el.setAttribute("cx", p.x); m.el.setAttribute("cy", p.y);
        });
        lines.forEach(function (l) {
          l.el.setAttribute("x2", X[col] + 15 + (X[col + 1] - X[col] - 30) * u);
          l.el.setAttribute("y2", Y[l.a] + (Y[l.b] - Y[l.a]) * u);
        });
      }, function () {
        finish = null;
        movers.forEach(function (m) { blobLayer.removeChild(m.el); });
        flips++; show();
        if (done) done();
      });
    }
    function stop() { playing = false; clearTimeout(timer); bPlay.textContent = "Play"; }
    function tour(i) {                          // after the third flip, light up the four routes one at a time
      if (!playing) return;
      if (i > 3) { pick(-1); stop(); return; }
      pick(i);
      timer = setTimeout(function () { tour(i + 1); }, 1500);
    }
    function loop() {
      if (!playing) return;
      if (flips === 3) { timer = setTimeout(function () { tour(0); }, 500); return; }
      flip(function () { if (playing) timer = setTimeout(loop, 450); });
    }
    bStep.addEventListener("click", function () { stop(); flip(); });
    bPlay.addEventListener("click", function () {
      if (playing) { stop(); return; }
      if (flips === 3) reset();
      playing = true; bPlay.textContent = "Pause"; loop();
    });
    bReset.addEventListener("click", reset);
    reset();
  }

  // ================================================================== 5. the steady state: 200 coins
  function initSteady(root) {
    figure(root, "200 coins, all flipped at once, over and over");
    var g = coinGraph(true), engine;
    var api = player(root, {
      stepWord: "Flip them all", run: 8,
      starts: [ { name: "All heads-up", dist: [1, 0] }, { name: "All tails-up", dist: [0, 1] }, { name: "Half and half", dist: [0.5, 0.5] } ],
      engines: function () { return [engine]; },
      show: function () {
        var c = engine.counts(), m = engine.moved(), n = engine.steps();
        out[0].textContent = (n === 0 ? "At the start: " : "After " + plural(n, "flip") + ": ") + c[0] + " heads-up, " + c[1] + " tails-up";
        out[1].textContent = m ? "On that flip, " + m[0][1] + " coins went from heads to tails, and " + m[1][0] + " went from tails to heads."
          : "Each dot is one coin. On every flip, 49% of each pile crosses over to the other side.";
      }
    });
    var s = canvas(root, 600, 178, "Two piles of dots, one on heads and one on tails. On every flip, 49 percent of each pile crosses to the other side. After two flips there are 100 coins in each pile, and from then on 49 coins cross each way on every flip, so the piles stay the same size.");
    drawGraph(s, g);
    engine = dots(s, g, { N: 200, start: [1, 0], fmt: function (v) { return v.toFixed(4); }, seed: 11 });
    var out = readouts(root);
    api.show();
  }

  // ================================================================== 6. a walk around a square
  function squareGraph(lazy) {
    var r = 40, move = lazy ? 0.25 : 0.5, lab = lazy ? "1/4" : "1/2", y0 = lazy ? 92 : 58;
    var g = { nodes: [
        { x: 200, y: y0, r: r, name: "corner 1", at: "left" }, { x: 400, y: y0, r: r, name: "corner 2", at: "right" },
        { x: 400, y: y0 + 174, r: r, name: "corner 3", at: "right" }, { x: 200, y: y0 + 174, r: r, name: "corner 4", at: "left" } ], edges: [] };
    for (var i = 0; i < 4; i++) {
      g.edges.push({ a: i, b: (i + 1) % 4, bend: 13, label: lab, p: move });
      g.edges.push({ a: (i + 1) % 4, b: i, bend: 13, label: lab, p: move });
    }
    if (lazy) [-90, -90, 90, 90].forEach(function (ang, i) { g.edges.push({ a: i, b: i, loop: ang, label: "1/2", p: 0.5, size: 26 }); });
    return g;
  }
  function initSquare(root, lazy) {
    figure(root, lazy ? "The same square, but now we can also stay where we are" : "A walk around a square");
    var g = squareGraph(lazy), engine;
    var api = player(root, {
      run: lazy ? 10 : 6,
      starts: [ { name: "Start at corner 1", dist: [1, 0, 0, 0] }, { name: "Start spread evenly", dist: [0.25, 0.25, 0.25, 0.25] } ],
      engines: function () { return [engine]; },
      show: function () {
        var n = engine.steps(), d = engine.dist();
        out[0].textContent = (n === 0 ? "At the start: " : "After " + plural(n, "step") + ": ") + vec(d, 3);
        if (lazy) out[1].textContent = "Every row of Pⁿ is heading to [1/4   1/4   1/4   1/4].";
        else if (api.startAt() === 1) out[1].textContent = "Spread evenly, nothing changes: this is the stationary distribution.";
        else out[1].textContent = n === 0 ? "Every arrow goes from an odd corner to an even corner, or the other way around."
          : (n % 2 ? "An odd number of steps: we have to be on an even corner." : "An even number of steps: we have to be on an odd corner.");
      }
    });
    var s = canvas(root, 600, lazy ? 358 : 290, "Four corners of a square, numbered 1 to 4 going around. Arrows go both ways along every side." + (lazy ? " Every corner also has a loop back to itself." : ""));
    drawGraph(s, g);
    engine = dots(s, g, { N: 200, start: [1, 0, 0, 0], seed: 5 });
    var out = readouts(root);
    api.show();
  }

  // ================================================================== 7. one start state, two islands
  function initIslands(root) {
    figure(root, "One start, two islands");
    var g = { nodes: [
        { x: 80, y: 189, r: 40, name: "S", at: "below" },
        { x: 306, y: 92, r: 36, name: "a₁", at: "below" }, { x: 470, y: 92, r: 36, name: "a₂", at: "below" },
        { x: 306, y: 286, r: 36, name: "b₁", at: "above" }, { x: 470, y: 286, r: 36, name: "b₂", at: "above" } ],
      edges: [
        { a: 0, b: 0, loop: -90, label: "1/2", p: 1 / 2 },
        { a: 0, b: 1, bend: 0, label: "1/3", p: 1 / 3 }, { a: 0, b: 3, bend: 0, label: "1/6", p: 1 / 6, labelOff: -12 },
        { a: 1, b: 1, loop: -90, label: "1/2", p: 0.5, size: 26 }, { a: 2, b: 2, loop: -90, label: "1/2", p: 0.5, size: 26 },
        { a: 1, b: 2, bend: 13, label: "1/2", p: 0.5 }, { a: 2, b: 1, bend: 13, label: "1/2", p: 0.5 },
        { a: 3, b: 3, loop: 90, label: "1/2", p: 0.5, size: 26 }, { a: 4, b: 4, loop: 90, label: "1/2", p: 0.5, size: 26 },
        { a: 3, b: 4, bend: 13, label: "1/2", p: 0.5 }, { a: 4, b: 3, bend: 13, label: "1/2", p: 0.5 } ] };
    var engine;
    var api = player(root, {
      run: 10,
      starts: [ { name: "Start at S", dist: [1, 0, 0, 0, 0] }, { name: "Start at a₁", dist: [0, 1, 0, 0, 0] }, { name: "Start at b₁", dist: [0, 0, 0, 1, 0] } ],
      engines: function () { return [engine]; },
      show: function () {
        var n = engine.steps(), d = engine.dist();
        out[0].textContent = (n === 0 ? "At the start: " : "After " + plural(n, "step") + ": ") + "still at S " + d[0].toFixed(3) + " · island A " + (d[1] + d[2]).toFixed(3) + " · island B " + (d[3] + d[4]).toFixed(3);
        out[1].textContent = ["From S, we end up on island A 2/3 of the time and on island B 1/3 of the time.",
          "Starting on island A, we never leave it.", "Starting on island B, we never leave it."][api.startAt()];
      }
    });
    var s = canvas(root, 600, 378, "A start vertex S on the left with a loop to itself (one half), an arrow to a1 (one third) and an arrow to b1 (one sixth). Island A is a1 and a2; island B is b1 and b2. Inside each island, every arrow, including the loops, has weight one half. No arrow leaves an island.");
    [[240, 10, 352, 168, "island A", 96], [240, 200, 352, 168, "island B", 290]].forEach(function (b) {
      svg("rect", { x: b[0], y: b[1], width: b[2], height: b[3], rx: 14, fill: "none", stroke: C.noise, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, s);
      label(s, b[0] + b[2] - 12, b[5], b[4], "end");
    });
    drawGraph(s, g);
    engine = dots(s, g, { N: 216, start: [1, 0, 0, 0, 0], seed: 3 });
    var out = readouts(root);
    api.show();
  }

  // ================================================================== 8. two chains on a row of vertices
  function rowGraph(y, names, right, left, loops, r) {
    var g = { nodes: [], edges: [] }, n = names.length, i;
    for (i = 0; i < n; i++) g.nodes.push({ x: 92 + i * 104, y: y, r: r || 18, name: names[i] });
    for (i = 0; i < n; i++) {
      if (right[i] != null) g.edges.push({ a: i, b: i + 1, bend: 9, label: right[i][0], p: right[i][1] });
      if (left[i] != null) g.edges.push({ a: i, b: i - 1, bend: 9, label: left[i][0], p: left[i][1] });
      if (loops[i] != null) g.edges.push({ a: i, b: i, loop: -90, size: 22, label: loops[i][0], p: loops[i][1] });
    }
    return g;
  }
  function coffeeGraph(y, r) {
    return rowGraph(y, ["0", "1", "2", "3", "4"],
      [["0.3", 0.3], ["0.3", 0.3], ["0.3", 0.3], ["0.3", 0.3], null],
      [null, ["0.5", 0.5], ["0.5", 0.5], ["0.5", 0.5], ["0.5", 0.5]],
      [["0.7", 0.7], ["0.2", 0.2], ["0.2", 0.2], ["0.2", 0.2], ["0.5", 0.5]], r);
  }
  function ruinGraph(y, r) {
    var g = rowGraph(y, ["$0", "$1", "$2", "$3", "$4"],
      [null, ["1/2", 0.5], ["1/2", 0.5], ["1/2", 0.5], null],
      [null, ["1/2", 0.5], ["1/2", 0.5], ["1/2", 0.5], null],
      [["1", 1], null, null, null, ["1", 1]], r);
    g.nodes[0].ring = true; g.nodes[4].ring = true;
    return g;
  }
  function initRows(root) {
    figure(root, "Two chains on the same simple graph");
    var s = canvas(root, 600, 266, "Two rows of five vertices. Top row: the number of people in a coffee line, 0 to 4, with arrows to the right of weight 0.3 and arrows to the left of weight 0.5, and a loop on every vertex. Bottom row: gambler's ruin, 0 to 4 dollars, with arrows of weight one half each way between the middle vertices, and loops of weight 1 on 0 dollars and 4 dollars.");
    note(s, 20, 14, "People in line at the coffee shop", "start");
    drawGraph(s, coffeeGraph(82));
    note(s, 20, 150, "Dollars in gambler's ruin", "start");
    drawGraph(s, ruinGraph(218));
  }

  // ================================================================== 9. the coffee line: flows across each cut
  function initCut(root) {
    figure(root, "Guess a π for the coffee line, and see if the flows balance");
    var W = 600, H = 266, xs = [70, 185, 300, 415, 530], yNode = 164, base = 90, top = 14, JOIN = 0.3, LEAVE = 0.5;
    var P = matrixOf(coffeeGraph(0));
    var controls = el("div", { "class": "wt-controls" }, root);
    var lab = el("label", { "class": "wt-slider" }, controls);
    el("span", {}, lab, "Each state is");
    var slider = el("input", { type: "range", min: "0.2", max: "1.4", step: "0.01", value: "1", "aria-label": "How many times as likely each state is as the one before it" }, lab);
    var outR = el("output", {}, lab, "1.00");
    el("span", {}, lab, "times as likely as the one before");
    var bRun = el("button", { type: "button", "class": "wt-btn is-primary" }, controls, "Let the chain run");
    var bStep = el("button", { type: "button", "class": "wt-btn" }, controls, "One step");
    var s = canvas(root, W, H, "Five vertices in a row, for 0 to 4 people in line, with a bar above each showing our guess for its probability. Between each pair of neighbours a dashed line cuts the graph in two, with an arrow for the probability flowing right across the cut and an arrow for the probability flowing back to the left.");
    var legend = el("div", { "class": "wt-legend" }, root);
    [["block", C.vari, "flowing right (someone joins): π × 0.3"], ["block", C.bias, "flowing left (someone leaves): π × 0.5"], ["block", C.good, "balanced"]].forEach(function (k) {
      var key = el("span", { "class": "wt-key" }, legend);
      el("span", { "class": "wt-swatch wt-swatch-" + k[0], style: "--c:" + k[1] }, key);
      el("span", {}, key, k[2]);
    });
    var out = readouts(root), layer = svg("g", {}, s), pi, timer = 0, running = false, ran = 0;

    function fat(x1, x2, y, w, color) {         // an arrow whose thickness shows how much is flowing
      var dir = x2 > x1 ? 1 : -1, head = 11, hw = w / 2 + 4.5, neck = x2 - dir * head;
      svg("path", { d: "M" + x1 + " " + (y - w / 2) + " L" + neck + " " + (y - w / 2) + " L" + neck + " " + (y - hw) + " L" + x2 + " " + y +
        " L" + neck + " " + (y + hw) + " L" + neck + " " + (y + w / 2) + " L" + x1 + " " + (y + w / 2) + " z", fill: color }, layer);
    }
    function guess(r) { var v = [1, r, r * r, r * r * r, r * r * r * r], t = v.reduce(function (a, b) { return a + b; }, 0); return v.map(function (x) { return x / t; }); }
    function draw() {
      while (layer.firstChild) layer.removeChild(layer.firstChild);
      var scale = (base - top) / 0.82, i, worst = 0, net = 0;
      svg("line", { x1: 24, y1: base, x2: W - 24, y2: base, stroke: C.grid, "stroke-width": 1.5 }, layer);
      for (i = 0; i < 5; i++) {
        var h = Math.min(pi[i], 0.82) * scale;
        svg("rect", { x: xs[i] - 22, y: base - h, width: 44, height: h, rx: 3, fill: C.noise, "fill-opacity": 0.45 }, layer);
        label(layer, xs[i], base - h - 6, pi[i].toFixed(3));
        svg("circle", { cx: xs[i], cy: yNode, r: 19, fill: C.paper, stroke: C.ink, "stroke-width": 1.5 }, layer);
        note(layer, xs[i], yNode + 0.5, String(i));
      }
      for (i = 0; i < 4; i++) {
        var xm = (xs[i] + xs[i + 1]) / 2, right = pi[i] * JOIN, left = pi[i + 1] * LEAVE, even = Math.abs(right - left) < 0.0006;
        worst = Math.max(worst, Math.abs(right - left)); net += right - left;
        svg("line", { x1: xm, y1: base + 10, x2: xm, y2: H - 30, stroke: C.noise, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, layer);
        var cr = even ? C.good : C.vari, cl = even ? C.good : C.bias;
        fat(xs[i] + 25, xs[i + 1] - 25, yNode - 9, 1.5 + right * 44, cr);
        fat(xs[i + 1] - 25, xs[i] + 25, yNode + 9, 1.5 + left * 44, cl);
        var t1 = label(layer, xm, yNode - 32, "→ " + right.toFixed(3)); t1.style.fill = cr; t1.style.fontWeight = 500;
        var t2 = label(layer, xm, yNode + 44, "← " + left.toFixed(3)); t2.style.fill = cl; t2.style.fontWeight = 500;
        svg("rect", { x: xm - 26, y: yNode - 45, width: 52, height: 18, fill: C.paper, "fill-opacity": 0.85 }, layer); layer.appendChild(t1);
        svg("rect", { x: xm - 26, y: yNode + 31, width: 52, height: 18, fill: C.paper, "fill-opacity": 0.85 }, layer); layer.appendChild(t2);
      }
      label(layer, W / 2, H - 8, "number of people in line");
      if (worst < 0.0006) {
        out[0].textContent = "Every cut balances: this is the steady state!";
        out[1].textContent = "π ≈ " + vec(pi, 3) + (ran ? "   (after " + plural(ran, "step") + ")" : "");
      } else {
        out[0].textContent = net > 0 ? "More probability is flowing right than left, so the line is about to get longer."
          : "More probability is flowing left than right, so the line is about to get shorter.";
        out[1].textContent = ran ? "After " + plural(ran, "step") + " of the chain. The flows are getting closer…" : "Move the slider until every cut balances, or let the chain run and watch it fix our guess.";
      }
    }
    function stop() { running = false; clearTimeout(timer); bRun.textContent = "Let the chain run"; }
    function one() { pi = stepDist(pi, P); ran++; outR.textContent = "—"; draw(); }
    function loop() {
      if (!running) return;
      var before = pi; one();
      var change = 0; for (var i = 0; i < 5; i++) change = Math.max(change, Math.abs(pi[i] - before[i]));
      if (change < 0.00005 || ran > 120) { stop(); return; }
      timer = setTimeout(loop, STILL ? 250 : 110);
    }
    slider.addEventListener("input", function () { stop(); ran = 0; pi = guess(+slider.value); outR.textContent = (+slider.value).toFixed(2); draw(); });
    bStep.addEventListener("click", function () { stop(); one(); });
    bRun.addEventListener("click", function () { if (running) { stop(); return; } running = true; bRun.textContent = "Pause"; loop(); });
    pi = guess(1); draw();
  }

  // ================================================================== 10. a walk around a triangle
  function triGraph(x0, y0, withC, r) {
    // corners a (top), b (bottom right), c (bottom left); clockwise is a -> b -> c -> a
    var g = { nodes: [ { x: x0, y: y0, r: r, name: "a", at: "above" }, { x: x0 + 92, y: y0 + 146, r: r, name: "b", at: "below" }, { x: x0 - 92, y: y0 + 146, r: r, name: "c", at: "below" } ], edges: [] };
    var cw = { color: C.vari, width: 3.2 }, ccw = { color: C.bias, width: 1.6 };
    function add(a, b, style, p, text) { g.edges.push({ a: a, b: b, bend: 11, p: p, label: text, color: style.color, width: style.width, labelOff: style.width > 2 ? 15 : 12 }); }
    add(0, 1, cw, 2 / 3, "2/3"); add(1, 2, cw, 2 / 3, "2/3");
    add(1, 0, ccw, 1 / 3, "1/3"); add(2, 1, ccw, 1 / 3, "1/3");
    if (withC) { add(2, 0, cw, 2 / 3, "2/3"); add(0, 2, ccw, 1 / 3, "1/3"); }
    else { g.edges.push({ a: 2, b: 2, loop: 180, size: 26, p: 2 / 3, label: "2/3" }); g.edges.push({ a: 0, b: 0, loop: 180, size: 26, p: 1 / 3, label: "1/3" }); }
    return g;
  }
  function initTriangle(root) {
    figure(root, "A walk around a triangle: every vertex balances, but no pair of arrows does");
    var s = canvas(root, 600, 232, "Three vertices in a triangle, each with probability one third. The clockwise arrows each carry two ninths; the counterclockwise arrows each carry one ninth.");
    var g = triGraph(300, 38, true, 30);
    g.nodes.forEach(function (n) { n.name = "1/3"; n.at = "in"; });
    g.edges.forEach(function (e) { e.label = e.p > 0.5 ? "2/9" : "1/9"; e.bend = 13; e.labelOff = e.p > 0.5 ? 16 : 12; });
    drawGraph(s, g);
    var legend = el("div", { "class": "wt-legend" }, root);
    [[C.vari, "clockwise: 1/3 × 2/3 = 2/9 on each arrow"], [C.bias, "counterclockwise: 1/3 × 1/3 = 1/9 on each arrow"]].forEach(function (k) {
      var key = el("span", { "class": "wt-key" }, legend);
      el("span", { "class": "wt-swatch wt-swatch-line", style: "--c:" + k[0] }, key);
      el("span", {}, key, k[1]);
    });
  }

  // ================================================================== 11. a loop vs. no loop
  function initLoopTree(root) {
    figure(root, "The same uneven arrows, with a loop and without one");
    var loopG = triGraph(150, 104, true, 34), treeG = triGraph(450, 104, false, 34), engines = [];
    var api = player(root, {
      run: 14, start: [1 / 3, 1 / 3, 1 / 3],
      engines: function () { return engines; },
      show: function () {
        var n = engines[0].steps(), d = engines[1].dist();
        var ab = d[0] * 2 / 3, ba = d[1] / 3, bc = d[1] * 2 / 3, cb = d[2] / 3;
        out[0].textContent = "Loop: every pile stays at 1/3, even though each clockwise arrow carries 2/9 and each counterclockwise arrow only 1/9.";
        out[1].textContent = "No loop" + (n ? ", after " + plural(n, "step") : "") + ":   a → b " + ab.toFixed(3) + " vs b → a " + ba.toFixed(3) + "   ·   b → c " + bc.toFixed(3) + " vs c → b " + cb.toFixed(3) +
          (Math.abs(ab - ba) < 0.002 && Math.abs(bc - cb) < 0.002 ? "   (balanced!)" : "");
      }
    });
    var s = canvas(root, 600, 328, "Two panels. On the left, a walk around a triangle that goes clockwise with probability two thirds: the dots keep circulating and the three piles stay the same size. On the right, the same walk with the edge between c and a removed: the dots pile up at c until the flow along each remaining edge is the same in both directions.");
    note(s, 150, 14, "A loop: the weight gets passed around");
    note(s, 450, 14, "No loop: the weight piles up at c");
    svg("line", { x1: 300, y1: 34, x2: 300, y2: 318, stroke: C.grid, "stroke-width": 1.5 }, s);
    drawGraph(s, loopG); drawGraph(s, treeG);
    engines.push(dots(s, loopG, { N: 90, start: [1 / 3, 1 / 3, 1 / 3], colorMoves: true, color: C.noise, seed: 2 }));
    engines.push(dots(s, treeG, { N: 90, start: [1 / 3, 1 / 3, 1 / 3], colorMoves: true, color: C.noise, seed: 4 }));
    var legend = el("div", { "class": "wt-legend" }, root);
    [[C.vari, "just moved clockwise"], [C.bias, "just moved counterclockwise"], [C.noise, "stayed put"]].forEach(function (k) {
      var key = el("span", { "class": "wt-key" }, legend);
      el("span", { "class": "wt-swatch wt-swatch-dot", style: "--c:" + k[0] + ";opacity:1" }, key);
      el("span", {}, key, k[1]);
    });
    var out = readouts(root);
    api.show();
  }

  // ================================================================== 12. gambler's ruin
  function initRuinGraph(root) {
    figure(root, "Gambler's ruin with a fair coin and a $4 goal");
    var s = canvas(root, 600, 118, "Five vertices in a row, from 0 dollars to 4 dollars. From 1, 2 and 3 dollars there is an arrow of weight one half to each neighbour. 0 dollars and 4 dollars each have only a loop back to themselves, with weight 1.");
    var g = ruinGraph(70, 22);
    g.nodes[0].subText = "ruin!"; g.nodes[4].subText = "goal!";
    drawGraph(s, g);
  }
  function initRuin(root) {
    figure(root, "Where the probability goes, flip by flip");
    var g = ruinGraph(86, 36), engine;
    g.nodes.forEach(function (n) { n.at = "below"; n.ring = false; });
    g.edges.forEach(function (e) { if (e.a !== e.b) e.bend = 12; else e.size = 26; });
    var starts = [1, 2, 3].map(function (k) { var d = [0, 0, 0, 0, 0]; d[k] = 1; return { name: "Start with $" + k, dist: d }; });
    var api = player(root, {
      stepWord: "One bet", run: 16,
      starts: [starts[1], starts[0], starts[2]],
      engines: function () { return [engine]; },
      show: function () {
        var n = engine.steps(), d = engine.dist(), k = [2, 1, 3][api.startAt()];
        out[0].textContent = (n === 0 ? "At the start: " : "After " + plural(n, "bet") + ": ") + "ruined " + d[0].toFixed(3) + " · still playing " + (d[1] + d[2] + d[3]).toFixed(3) + " · reached $4 " + d[4].toFixed(3);
        out[1].textContent = "In the end, starting with $" + k + ": ruined " + frac(1 - k / 4) + " of the time, and at $4 the other " + frac(k / 4) + ".";
      }
    });
    var s = canvas(root, 600, 166, "Five vertices in a row, from 0 dollars to 4 dollars, with a pile of dots that starts on one of the middle vertices. On every bet, half of each middle pile moves one vertex to the left and half moves one to the right. Dots that reach 0 dollars or 4 dollars never leave.");
    drawGraph(s, g);
    engine = dots(s, g, { N: 128, start: starts[1].dist, seed: 9 });
    var out = readouts(root);
    api.show();
  }

  // ================================================================== 13. the HH game, one flip at a time
  function initMemory(root) {
    figure(root, "The HH game: the state carries the memory");
    var controls = el("div", { "class": "wt-controls" }, root);
    var bFlip = el("button", { type: "button", "class": "wt-btn is-primary" }, controls, "Flip");
    var bNew = el("button", { type: "button", "class": "wt-btn" }, controls, "New game");
    var s = canvas(root, 600, 160, "Three vertices: Start (0 heads in a row), H (1 head in a row) and HH (2 heads in a row, done). A marker shows which state the game is in.");
    var g = hhGraph(true, 92);
    drawGraph(s, g);
    var token = svg("circle", { r: 39, fill: "none", stroke: C.vari, "stroke-width": 3 }, s);
    var out = readouts(root), rand = rng(17), state, flips, finish = null, games = 0, total = 0;
    var names = ["Start (0 heads in a row)", "H (1 head in a row)", "HH"];

    function show() {
      token.setAttribute("cx", g.nodes[state].x); token.setAttribute("cy", g.nodes[state].y);
      bFlip.disabled = state === 2;
      out[0].textContent = "Flips so far: " + (flips.length ? flips.join(" ") : "none yet") +
        (state === 2 ? "   (done in " + flips.length + "!)" : "");
      out[1].textContent = (state === 2 ? "We made it to HH." : "All we need to know for the next flip: we are at " + names[state] + ".") +
        (games ? "   " + plural(games, "game") + " finished, " + (total / games).toFixed(1) + " flips on average (expected: 6)." : "");
    }
    function reset() { if (finish) finish(); state = 0; flips = []; show(); }
    function flip() {
      if (finish) finish();
      if (state === 2) return;
      var heads = rand() < 0.5, next = heads ? state + 1 : 0, shape = null, from = g.nodes[state], to = g.nodes[next];
      g.edges.forEach(function (e, i) { if (e.a === state && e.b === next) shape = g.shapes[i]; });
      flips.push(heads ? "H" : "T");
      var was = state; state = next;
      if (state === 2) { games++; total += flips.length; }
      finish = tween(520, function (t) {
        var u = ease(t), p;
        if (was === next) { p = shape.at(u); p = { x: from.x + (p.x - from.x) * 0.35 * Math.sin(Math.PI * u), y: from.y + (p.y - from.y) * 0.35 * Math.sin(Math.PI * u) }; }
        else p = { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u };
        token.setAttribute("cx", p.x); token.setAttribute("cy", p.y);
      }, function () { finish = null; show(); });
      out[0].textContent = "Flips so far: " + flips.join(" ");
    }
    bFlip.addEventListener("click", flip);
    bNew.addEventListener("click", reset);
    reset();
  }

  // ------------------------------------------------------------------ start
  function start() {
    var jobs = [["mc-last-week", initLastWeek], ["mc-hh", initHH], ["mc-coin", initCoin], ["mc-routes", initRoutes], ["mc-steady", initSteady],
      ["mc-square", function (r) { initSquare(r, false); }], ["mc-islands", initIslands], ["mc-lazy", function (r) { initSquare(r, true); }],
      ["mc-rows", initRows], ["mc-cut", initCut], ["mc-triangle", initTriangle], ["mc-loop-tree", initLoopTree],
      ["mc-ruin-graph", initRuinGraph], ["mc-ruin", initRuin], ["mc-memory", initMemory]];
    jobs.forEach(function (j) { var root = document.getElementById(j[0]); if (root) j[1](root); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

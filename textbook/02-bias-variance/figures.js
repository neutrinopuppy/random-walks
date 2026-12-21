// Interactive figures for the bias-variance chapter.
// Plain JavaScript, no libraries. Each figure fills an empty <div> in the chapter:
//   <div id="bv-guess"></div>   the die-guess slider
//   <div id="bv-boxes"></div>   train many black boxes, watch bias and variance
//   <div id="bv-knobs"></div>   error by number of knobs, with data and noise sliders
// To change the wording on a figure, search this file for the text and edit it.
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var C = { ink: "#262624", dim: "#5a5a5a", grid: "#e9e6de", vari: "#c4592f", bias: "#2a78d6", noise: "#8a8780", paper: "#ffffff" };
  var REDUCE = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // ------------------------------------------------------------------ small helpers
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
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
  function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); }
  function f2(v) { return v.toFixed(2); }
  function truth(x) { return Math.sin(2 * Math.PI * x); }   // the "perfect" f used in the figures

  // Polynomial least squares in a Chebyshev basis (better behaved than 1, x, x^2, ...)
  function basis(x, p) {
    var t = 2 * x - 1, b = new Array(p);
    b[0] = 1;
    if (p > 1) b[1] = t;
    for (var k = 2; k < p; k++) b[k] = 2 * t * b[k - 1] - b[k - 2];
    return b;
  }
  function invert(M) {                       // Gauss-Jordan with partial pivoting
    var n = M.length, A = [], i, j, k;
    for (i = 0; i < n; i++) { A.push(M[i].slice()); for (j = 0; j < n; j++) A[i].push(i === j ? 1 : 0); }
    for (i = 0; i < n; i++) {
      var piv = i;
      for (k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[piv][i])) piv = k;
      var tmp = A[i]; A[i] = A[piv]; A[piv] = tmp;
      var d = A[i][i];
      for (j = 0; j < 2 * n; j++) A[i][j] /= d;
      for (k = 0; k < n; k++) if (k !== i) {
        var m = A[k][i];
        if (m !== 0) for (j = 0; j < 2 * n; j++) A[k][j] -= m * A[i][j];
      }
    }
    return A.map(function (row) { return row.slice(n); });
  }
  function gram(xs, p) {                     // V'V, where V has one row of basis values per input
    var G = [], i, j, k;
    for (i = 0; i < p; i++) { G.push([]); for (j = 0; j < p; j++) G[i].push(i === j ? 1e-10 : 0); }
    for (k = 0; k < xs.length; k++) {
      var b = basis(xs[k], p);
      for (i = 0; i < p; i++) for (j = 0; j < p; j++) G[i][j] += b[i] * b[j];
    }
    return G;
  }
  function polyfit(xs, ys, p) {              // returns the p coefficients
    var Gi = invert(gram(xs, p)), rhs = new Array(p).fill(0), i, j, k;
    for (k = 0; k < xs.length; k++) { var b = basis(xs[k], p); for (i = 0; i < p; i++) rhs[i] += b[i] * ys[k]; }
    var c = new Array(p).fill(0);
    for (i = 0; i < p; i++) for (j = 0; j < p; j++) c[i] += Gi[i][j] * rhs[j];
    return c;
  }
  function polyval(c, x) { var b = basis(x, c.length), s = 0; for (var i = 0; i < c.length; i++) s += c[i] * b[i]; return s; }

  function figure(root, title) {
    root.classList.add("wt-fig");
    root.innerHTML = "";
    el("p", { "class": "wt-fig-title" }, root, title);
    return root;
  }
  function slider(parent, label, min, max, step, value, onInput) {
    var wrap = el("label", { "class": "wt-slider" }, parent);
    var name = el("span", { "class": "wt-slider-name" }, wrap, label);
    var input = el("input", { type: "range", min: min, max: max, step: step, value: value }, wrap);
    var out = el("output", {}, wrap);
    input.addEventListener("input", function () { onInput(parseFloat(input.value)); });
    return { input: input, out: out, name: name };
  }
  function swatch(parent, kind, color, text) {
    var item = el("span", { "class": "wt-key" }, parent);
    var s = el("span", { "class": "wt-swatch wt-swatch-" + kind }, item);
    s.style.setProperty("--c", color);
    el("span", {}, item, text);
    return item;
  }

  // ================================================================== 1. guess the die
  function initGuess(root) {
    figure(root, "Try to beat the average");
    var FX = 3.5, VAR = 35 / 12;
    var W = 600, H = 230, m = { l: 44, r: 16, t: 14, b: 38 };
    var X = function (c) { return m.l + (c - 1) / 5 * (W - m.l - m.r); };
    var Y = function (v) { return m.t + (1 - v / 10) * (H - m.t - m.b); };
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Expected squared error of guessing c for a fair die roll. The curve is lowest at c = 3.5, where it equals the variance of the die, about 2.92." }, root);

    [0, 2.5, 5, 7.5, 10].forEach(function (v) {
      svg("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: C.grid, "stroke-width": 1 }, s);
      var t = svg("text", { x: m.l - 8, y: Y(v) + 4, "text-anchor": "end", "class": "wt-tick" }, s); t.textContent = v;
    });
    for (var c = 1; c <= 6; c++) { var t = svg("text", { x: X(c), y: H - m.b + 18, "text-anchor": "middle", "class": "wt-tick" }, s); t.textContent = c; }
    var xl = svg("text", { x: (m.l + W - m.r) / 2, y: H - 4, "text-anchor": "middle", "class": "wt-axis" }, s); xl.textContent = "our guess, c";

    svg("line", { x1: m.l, x2: W - m.r, y1: Y(VAR), y2: Y(VAR), stroke: C.dim, "stroke-width": 1.5, "stroke-dasharray": "6 4" }, s);
    var fl = svg("text", { x: W - m.r, y: Y(VAR) + 16, "text-anchor": "end", "class": "wt-note" }, s); fl.textContent = "the floor: Var(e) ≈ 2.92";

    var d = "";
    for (var i = 0; i <= 100; i++) { var cc = 1 + i / 20; d += (i ? "L" : "M") + X(cc).toFixed(1) + " " + Y((FX - cc) * (FX - cc) + VAR).toFixed(1); }
    svg("path", { d: d, fill: "none", stroke: C.vari, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, s);

    // what the simulated rolls say, drawn over the formula's curve once the dice have been rolled
    var meanTick = svg("line", { stroke: C.ink, "stroke-width": 1.5, display: "none" }, s);
    var gSim = svg("g", {}, s);
    var meanLab = svg("text", { "text-anchor": "middle", "class": "wt-note", display: "none" }, s);
    var drop = svg("line", { stroke: C.ink, "stroke-width": 1, opacity: .35 }, s);
    var dot = svg("circle", { r: 6, fill: C.vari, stroke: C.paper, "stroke-width": 2 }, s);
    var simRing = svg("circle", { r: 8, fill: "none", stroke: C.ink, "stroke-width": 2, display: "none" }, s);
    var keys = el("div", { "class": "wt-legend" }, root);
    swatch(keys, "line", C.vari, "the formula");
    swatch(keys, "dot", C.ink, "1,000 simulated rolls (after you roll)");

    var controls = el("div", { "class": "wt-controls" }, root);
    var sl = slider(controls, "Guess", 1, 6, 0.1, 5, update);
    var roll = el("button", { type: "button", "class": "wt-btn" }, controls, "Roll 1,000 dice and check");
    var read = el("p", { "class": "wt-readout", "aria-live": "polite" }, root);
    var sim = el("p", { "class": "wt-readout wt-readout-dim", "aria-live": "polite" }, root);
    var r = rng(20261223), rolls = null;                 // rolls: the average face and average squared face of the last 1,000
    function simAt(c) { return rolls.m2 - 2 * c * rolls.m1 + c * c; }   // average of (face - c)^2 over those rolls

    function update(c) {
      var pen = (FX - c) * (FX - c), err = pen + VAR;
      dot.setAttribute("cx", X(c)); dot.setAttribute("cy", Y(err));
      drop.setAttribute("x1", X(c)); drop.setAttribute("x2", X(c)); drop.setAttribute("y1", Y(err)); drop.setAttribute("y2", Y(0));
      sl.out.textContent = c.toFixed(1);
      read.textContent = "Guess " + c.toFixed(1) + ": error = (3.5 − " + c.toFixed(1) + ")² + Var(e) = " + f2(pen) + " + 2.92 = " + f2(err);
      if (!rolls) { sim.textContent = ""; return; }
      simRing.setAttribute("cx", X(c)); simRing.setAttribute("cy", Y(simAt(c)));
      sim.textContent = "1,000 simulated rolls: average squared miss at this guess = " + f2(simAt(c)) + " (the formula said " + f2(err) + "). The rolls averaged " + f2(rolls.m1) + ", which is where the dots bottom out.";
    }
    roll.addEventListener("click", function () {
      var s1 = 0, s2 = 0, i;
      for (i = 0; i < 1000; i++) { var face = 1 + Math.floor(r() * 6); s1 += face; s2 += face * face; }
      rolls = { m1: s1 / 1000, m2: s2 / 1000 };
      gSim.innerHTML = "";
      for (i = 0; i <= 10; i++) { var cc = 1 + i / 2; svg("circle", { cx: X(cc), cy: Y(simAt(cc)), r: 4, fill: C.ink, stroke: C.paper, "stroke-width": 2 }, gSim); }
      var low = simAt(rolls.m1);                          // the simulated curve is lowest at the rolls' own average
      meanTick.setAttribute("x1", X(rolls.m1)); meanTick.setAttribute("x2", X(rolls.m1));
      meanTick.setAttribute("y1", Y(0)); meanTick.setAttribute("y2", Y(low));
      meanLab.setAttribute("x", X(rolls.m1)); meanLab.setAttribute("y", Y(low) - 20);
      meanLab.textContent = "the rolls averaged " + f2(rolls.m1);
      [meanTick, meanLab, simRing].forEach(function (e) { e.removeAttribute("display"); });
      update(parseFloat(sl.input.value));
    });
    update(5);
    el("p", { "class": "wt-fig-cap" }, root, "A fair die: f = 3.5, and e is whatever the die does on top of that. Slide the guess around. Nothing gets under the dashed line. Then roll the dice: the dots are what 1,000 real-ish rolls say, and they sit lowest at the rolls’ own average.");
  }

  // ================================================================== 2. train many boxes
  function initBoxes(root) {
    figure(root, "Train a lot of black boxes");
    var SIG = 0.3, GRID = 101, NS_OPTS = [8, 12, 20, 40, 80, 160];
    var MODELS = [
      { id: "zero", name: "Always guess 0" },
      { id: "line", name: "Straight line" },
      { id: "wiggly", name: "Wiggly curve" },
      { id: "nearest", name: "Copy the nearest point" }
    ];
    var gx = []; for (var i = 0; i < GRID; i++) gx.push(i / (GRID - 1));
    var st = { model: "line", n: 20, x0: 25, s1: null, s2: null, count: 0, rand: null, timer: null };

    // controls
    var row1 = el("div", { "class": "wt-controls" }, root);
    var seg = el("div", { "class": "wt-seg", role: "group", "aria-label": "Kind of black box" }, row1);
    var segBtns = MODELS.map(function (mo) {
      var b = el("button", { type: "button", "class": "wt-seg-btn" }, seg, mo.name);
      b.addEventListener("click", function () { st.model = mo.id; reset(); });
      return b;
    });
    var row2 = el("div", { "class": "wt-controls" }, root);
    var nSl = slider(row2, "Training points", 0, NS_OPTS.length - 1, 1, 2, function (v) { st.n = NS_OPTS[v]; reset(); });
    var xSl = slider(row2, "Predict at x", 0, GRID - 1, 1, st.x0, function (v) { st.x0 = v; drawStats(); });

    // plot
    var W = 600, H = 300, m = { l: 6, r: 6, t: 8, b: 8 };
    var X = function (x) { return m.l + x * (W - m.l - m.r); };
    var Y = function (y) { return m.t + (1.9 - y) / 3.8 * (H - m.t - m.b); };
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "class": "wt-plot", "aria-label": "The true curve f, with fitted curves from many different training sets drawn over it." }, root);
    var defs = svg("defs", {}, s);
    var clip = svg("clipPath", { id: "bv-boxes-clip" }, defs);
    svg("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b }, clip);
    svg("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "#fcfbf8", rx: 6 }, s);
    svg("line", { x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0), stroke: C.grid, "stroke-width": 1 }, s);
    var gOld = svg("g", { "clip-path": "url(#bv-boxes-clip)", fill: "none", stroke: C.vari, "stroke-width": 1.25, opacity: .28 }, s);
    var gBand = svg("g", { "clip-path": "url(#bv-boxes-clip)" }, s);
    var pTruth = svg("path", { fill: "none", stroke: C.ink, "stroke-width": 2.5, "stroke-linejoin": "round", "clip-path": "url(#bv-boxes-clip)" }, s);
    var pMean = svg("path", { fill: "none", stroke: C.dim, "stroke-width": 1.75, "stroke-dasharray": "6 4", "clip-path": "url(#bv-boxes-clip)" }, s);
    var pNow = svg("path", { fill: "none", stroke: C.vari, "stroke-width": 2.25, "stroke-linejoin": "round", "clip-path": "url(#bv-boxes-clip)" }, s);
    var gPts = svg("g", { "clip-path": "url(#bv-boxes-clip)" }, s);
    var gX0 = svg("g", {}, s);
    var hit = svg("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "transparent", "class": "wt-drag" }, s);

    var d = "";
    gx.forEach(function (x, i) { d += (i ? "L" : "M") + X(x).toFixed(1) + " " + Y(truth(x)).toFixed(1); });
    pTruth.setAttribute("d", d);

    function setX0(ev) {
      var r = s.getBoundingClientRect();
      var x = ((ev.clientX - r.left) / r.width * W - m.l) / (W - m.l - m.r);
      st.x0 = Math.max(0, Math.min(GRID - 1, Math.round(x * (GRID - 1))));
      xSl.input.value = st.x0;
      drawStats();
    }
    var dragging = false;
    hit.addEventListener("pointerdown", function (ev) { dragging = true; hit.setPointerCapture(ev.pointerId); setX0(ev); });
    hit.addEventListener("pointermove", function (ev) { if (dragging) setX0(ev); });
    hit.addEventListener("pointerup", function () { dragging = false; });
    hit.addEventListener("pointercancel", function () { dragging = false; });

    var keys = el("div", { "class": "wt-legend" }, root);
    swatch(keys, "line", C.ink, "f, the “perfect” box");
    swatch(keys, "line", C.vari, "the newest box");
    swatch(keys, "faint", C.vari, "earlier boxes");
    swatch(keys, "dash", C.dim, "the average box, μ");
    swatch(keys, "dot", C.ink, "newest training set");

    var row3 = el("div", { "class": "wt-controls" }, root);
    var bOne = el("button", { type: "button", "class": "wt-btn" }, row3, "Train one more box");
    var bMany = el("button", { type: "button", "class": "wt-btn is-primary" }, row3, "Train 25 more");
    var bReset = el("button", { type: "button", "class": "wt-btn" }, row3, "Start over");
    var countOut = el("span", { "class": "wt-count", "aria-live": "polite" }, row3);

    el("p", { "class": "wt-stack-label" }, root, "Error at the dashed line, measured from the boxes trained so far");
    var stack = el("div", { "class": "wt-stack", role: "img" }, root);
    var segNoise = el("div", { "class": "wt-stack-seg" }, stack); segNoise.style.background = C.noise;
    var segBias = el("div", { "class": "wt-stack-seg" }, stack); segBias.style.background = C.bias;
    var segVar = el("div", { "class": "wt-stack-seg" }, stack); segVar.style.background = C.vari;
    var keys2 = el("div", { "class": "wt-legend wt-legend-values", "aria-live": "polite" }, root);
    var kNoise = swatch(keys2, "block", C.noise, ""), kBias = swatch(keys2, "block", C.bias, ""), kVar = swatch(keys2, "block", C.vari, "");
    var kTotal = el("span", { "class": "wt-key wt-key-total" }, keys2);

    bOne.addEventListener("click", function () { stop(); trainOne(true); });
    bMany.addEventListener("click", function () {
      if (REDUCE) { stop(); for (var i = 0; i < 25; i++) trainOne(i === 24); return; }
      st.left = (st.timer ? st.left : 0) + 25;          // clicking again while it runs queues another 25
      if (!st.timer) st.timer = setInterval(function () { trainOne(true); if (--st.left <= 0) stop(); }, 70);
    });
    bReset.addEventListener("click", function () { reset(); });

    function stop() { if (st.timer) { clearInterval(st.timer); st.timer = null; } st.left = 0; }

    function predict(xs, ys) {                // one trained box, evaluated on the grid
      var out = new Array(GRID), i, k;
      if (st.model === "zero") { for (i = 0; i < GRID; i++) out[i] = 0; return out; }
      if (st.model === "nearest") {
        for (i = 0; i < GRID; i++) {
          var best = 0, bd = Infinity;
          for (k = 0; k < xs.length; k++) { var dd = Math.abs(xs[k] - gx[i]); if (dd < bd) { bd = dd; best = k; } }
          out[i] = ys[best];
        }
        return out;
      }
      var c = polyfit(xs, ys, st.model === "line" ? 2 : 6);
      for (i = 0; i < GRID; i++) out[i] = polyval(c, gx[i]);
      return out;
    }
    function pathOf(vals) {
      var d = "", i;
      if (st.model === "nearest") {           // draw steps, not slanted joins
        for (i = 0; i < GRID; i++) {
          var x0 = i === 0 ? 0 : (gx[i - 1] + gx[i]) / 2, x1 = i === GRID - 1 ? 1 : (gx[i] + gx[i + 1]) / 2;
          var y = Y(Math.max(-3, Math.min(3, vals[i]))).toFixed(1);
          d += (i ? "L" : "M") + X(x0).toFixed(1) + " " + y + "L" + X(x1).toFixed(1) + " " + y;
        }
        return d;
      }
      for (i = 0; i < GRID; i++) d += (i ? "L" : "M") + X(gx[i]).toFixed(1) + " " + Y(Math.max(-3, Math.min(3, vals[i]))).toFixed(1);
      return d;
    }
    function trainOne(draw) {
      var xs = [], ys = [], i;
      for (i = 0; i < st.n; i++) xs.push(st.rand());
      xs.sort(function (a, b) { return a - b; });
      for (i = 0; i < st.n; i++) ys.push(truth(xs[i]) + SIG * gauss(st.rand));
      var vals = predict(xs, ys);
      for (i = 0; i < GRID; i++) { st.s1[i] += vals[i]; st.s2[i] += vals[i] * vals[i]; }
      st.count++;
      var prev = pNow.getAttribute("d");
      if (prev) {
        svg("path", { d: prev }, gOld);
        while (gOld.childNodes.length > 40) gOld.removeChild(gOld.firstChild);
      }
      pNow.setAttribute("d", pathOf(vals));
      if (draw) {
        gPts.innerHTML = "";
        for (i = 0; i < st.n; i++) svg("circle", { cx: X(xs[i]).toFixed(1), cy: Y(ys[i]).toFixed(1), r: 3.5, fill: C.ink, "fill-opacity": .55, stroke: C.paper, "stroke-width": 1.5 }, gPts);
        drawStats();
      }
    }
    function drawStats() {
      var n = st.count, i, d = "";
      var mean = st.s1.map(function (v) { return v / n; });
      if (st.model === "nearest") { pMean.setAttribute("d", pathOf(mean)); }
      else { for (i = 0; i < GRID; i++) d += (i ? "L" : "M") + X(gx[i]).toFixed(1) + " " + Y(Math.max(-3, Math.min(3, mean[i]))).toFixed(1); pMean.setAttribute("d", d); }
      pMean.style.display = n >= 2 ? "" : "none";

      var k = st.x0, mu = mean[k], fx = truth(gx[k]);
      var vr = n >= 2 ? Math.max(0, (st.s2[k] - n * mu * mu) / (n - 1)) : 0;
      var b2 = (mu - fx) * (mu - fx), noise = SIG * SIG, total = b2 + vr + noise, sd = Math.sqrt(vr);

      gX0.innerHTML = ""; gBand.innerHTML = "";
      var px = X(gx[k]);
      svg("line", { x1: px, x2: px, y1: m.t, y2: H - m.b, stroke: C.ink, "stroke-width": 1, "stroke-dasharray": "3 4", opacity: .55 }, gX0);
      if (n >= 2 && sd > 0.004) svg("rect", { x: px + 5, y: Y(mu + sd), width: 7, height: Math.max(2, Y(mu - sd) - Y(mu + sd)), rx: 3.5, fill: C.vari, opacity: .85 }, gBand);
      if (Math.abs(mu - fx) > 0.01) svg("line", { x1: px - 8, x2: px - 8, y1: Y(mu), y2: Y(fx), stroke: C.bias, "stroke-width": 4, "stroke-linecap": "round" }, gBand);
      svg("circle", { cx: px, cy: Y(Math.max(-1.85, Math.min(1.85, mu))), r: 5, fill: C.paper, stroke: C.dim, "stroke-width": 2 }, gX0);
      svg("circle", { cx: px, cy: Y(fx), r: 5, fill: C.ink, stroke: C.paper, "stroke-width": 2 }, gX0);

      var SCALE = 1.3;
      function w(v) { return (v / Math.max(total, SCALE) * 100).toFixed(2) + "%"; }
      segNoise.style.width = w(noise); segBias.style.width = w(b2); segVar.style.width = w(vr);
      segBias.style.display = b2 < 0.002 ? "none" : ""; segVar.style.display = vr < 0.002 ? "none" : "";
      kNoise.lastChild.textContent = "noise, Var(e): " + f2(noise);
      kBias.lastChild.textContent = "bias²: " + f2(b2);
      kVar.lastChild.textContent = "variance: " + f2(vr);
      kTotal.textContent = "total: " + f2(total) + (total > SCALE ? " (off the chart)" : "");
      stack.setAttribute("aria-label", "Stacked bar. Noise " + f2(noise) + ", squared bias " + f2(b2) + ", variance " + f2(vr) + ", total " + f2(total) + ".");
      countOut.textContent = n + (n === 1 ? " box trained" : " boxes trained");
      nSl.out.textContent = st.n;
      xSl.out.textContent = gx[k].toFixed(2);
    }
    function reset() {
      stop();
      st.s1 = new Array(GRID).fill(0); st.s2 = new Array(GRID).fill(0); st.count = 0;
      st.rand = rng(1000 + st.n * 7 + MODELS.map(function (mo) { return mo.id; }).indexOf(st.model) * 101);
      gOld.innerHTML = ""; pNow.removeAttribute("d");
      segBtns.forEach(function (b, i) { b.setAttribute("aria-pressed", MODELS[i].id === st.model ? "true" : "false"); });
      for (var i = 0; i < 12; i++) trainOne(i === 11);
    }
    reset();
    el("p", { "class": "wt-fig-cap" }, root, "Every orange curve is one black box, trained on its own fresh set of points. Drag the dashed line to pick where we predict. The blue bar is the gap between the average box and f (bias); the orange bar is how much the boxes disagree with each other (variance).");
  }

  // ================================================================== 3. error by number of knobs
  function initKnobs(root) {
    figure(root, "More knobs: less bias, more variance");
    var N_OPTS = [10, 12, 15, 20, 30, 50, 100, 200], SIG_OPTS = [0.2, 0.3, 0.4, 0.5, 0.6], P_MAX = 9, YMAX = 0.9;
    var st = { n: 12, sig: 0.4, pick: null };
    var test = []; for (var i = 0; i < 97; i++) test.push(0.02 + 0.96 * i / 96);

    var controls = el("div", { "class": "wt-controls" }, root);
    var nSl = slider(controls, "Training points", 0, N_OPTS.length - 1, 1, 1, function (v) { st.n = N_OPTS[v]; st.pick = null; draw(); });
    var sSl = slider(controls, "Noise", 0, SIG_OPTS.length - 1, 1, 2, function (v) { st.sig = SIG_OPTS[v]; st.pick = null; draw(); });
    var keys = el("div", { "class": "wt-legend" }, root);
    swatch(keys, "block", C.vari, "variance");
    swatch(keys, "block", C.bias, "bias²");
    swatch(keys, "block", C.noise, "noise, Var(e)");

    var W = 600, H = 300, m = { l: 44, r: 12, t: 26, b: 44 };
    var Y = function (v) { return m.t + (1 - Math.min(v, YMAX) / YMAX) * (H - m.t - m.b); };
    var slot = (W - m.l - m.r) / P_MAX, BW = 24;
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "group", "class": "wt-plot", "aria-label": "Stacked columns of expected squared error for black boxes with 1 to 9 knobs." }, root);
    [0, 0.3, 0.6, 0.9].forEach(function (v) {
      svg("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: C.grid, "stroke-width": 1 }, s);
      var t = svg("text", { x: m.l - 8, y: Y(v) + 4, "text-anchor": "end", "class": "wt-tick" }, s); t.textContent = v.toFixed(1);
    });
    for (var p = 1; p <= P_MAX; p++) { var t = svg("text", { x: m.l + slot * (p - 0.5), y: H - m.b + 18, "text-anchor": "middle", "class": "wt-tick" }, s); t.textContent = p; }
    var xl = svg("text", { x: (m.l + W - m.r) / 2, y: H - 6, "text-anchor": "middle", "class": "wt-axis" }, s); xl.textContent = "number of knobs in the black box";
    var gCols = svg("g", {}, s);
    var best = svg("text", { "text-anchor": "middle", "class": "wt-note" }, s);
    var read = el("p", { "class": "wt-readout", "aria-live": "polite" }, root);

    function compute(n, sig, p) {             // exact, no simulation: average over new inputs between the training points
      var xs = [], fv = [], i, j, k;
      for (i = 0; i < n; i++) { xs.push((i + 0.5) / n); fv.push(truth(xs[i])); }
      var Gi = invert(gram(xs, p)), c = polyfit(xs, fv, p), b2 = 0, vr = 0;
      for (k = 0; k < test.length; k++) {
        var b = basis(test[k], p), q = 0;
        for (i = 0; i < p; i++) for (j = 0; j < p; j++) q += b[i] * Gi[i][j] * b[j];
        var gap = polyval(c, test[k]) - truth(test[k]);
        b2 += gap * gap; vr += sig * sig * q;
      }
      return { bias: b2 / test.length, vari: vr / test.length, noise: sig * sig };
    }
    function say(p, r) {
      var total = r.bias + r.vari + r.noise;
      read.textContent = p + (p === 1 ? " knob" : " knobs") + ": noise " + f2(r.noise) + " + bias² " + f2(r.bias) + " + variance " + f2(r.vari) + " = " + f2(total);
    }
    function draw() {
      var res = [], bestP = 1, p;
      for (p = 1; p <= P_MAX; p++) { res.push(compute(st.n, st.sig, p)); }
      res.forEach(function (r, i) { r.total = r.bias + r.vari + r.noise; if (r.total < res[bestP - 1].total) bestP = i + 1; });
      gCols.innerHTML = "";
      res.forEach(function (r, i) {
        var p = i + 1, x = m.l + slot * (p - 0.5) - BW / 2, g = svg("g", { "class": "wt-col", tabindex: 0, role: "img", "aria-label": p + " knobs: noise " + f2(r.noise) + ", squared bias " + f2(r.bias) + ", variance " + f2(r.vari) + ", total " + f2(r.total) }, gCols);
        var parts = [[r.noise, C.noise], [r.bias, C.bias], [r.vari, C.vari]], base = 0, top = null;
        parts.forEach(function (pt) {
          var y1 = Y(base), y0 = Y(base + pt[0]), h = y1 - y0;
          if (h >= 1.5) top = svg("rect", { x: x, y: y0 + 1, width: BW, height: Math.max(0.5, h - 2), fill: pt[1] }, g);
          base += pt[0];
        });
        if (top) {                             // round only the free end of the stack
          var ty = parseFloat(top.getAttribute("y")), th = parseFloat(top.getAttribute("height")), rr = Math.min(4, th);
          var d = "M" + x + " " + (ty + th) + "V" + (ty + rr) + "Q" + x + " " + ty + " " + (x + rr) + " " + ty + "H" + (x + BW - rr) + "Q" + (x + BW) + " " + ty + " " + (x + BW) + " " + (ty + rr) + "V" + (ty + th) + "Z";
          var path = svg("path", { d: d, fill: top.getAttribute("fill") }, g); g.removeChild(top); top = path;
        }
        if (r.total > YMAX) { var up = svg("text", { x: x + BW / 2, y: m.t - 6, "text-anchor": "middle", "class": "wt-note" }, g); up.textContent = "↑ " + f2(r.total); }
        svg("rect", { x: m.l + slot * i, y: m.t - 20, width: slot, height: H - m.t - m.b + 20, fill: "transparent" }, g);
        var show = function () { st.pick = p; say(p, r); mark(); };
        var hide = function () { st.pick = null; say(bestP, res[bestP - 1]); mark(); };
        g.addEventListener("pointerenter", show); g.addEventListener("focus", show); g.addEventListener("click", show);
        g.addEventListener("pointerleave", hide); g.addEventListener("blur", hide);
      });
      var bx = m.l + slot * (bestP - 0.5);
      best.setAttribute("x", bx); best.setAttribute("y", Math.max(12, Y(res[bestP - 1].total) - 8)); best.textContent = "lowest";
      nSl.out.textContent = st.n; sSl.out.textContent = "Var(e) = " + f2(st.sig * st.sig);
      say(st.pick == null ? bestP : st.pick, res[(st.pick == null ? bestP : st.pick) - 1]); mark();
      function mark() { Array.prototype.forEach.call(gCols.childNodes, function (g, i) { g.classList.toggle("is-picked", i + 1 === st.pick); }); }
    }
    draw();
    el("p", { "class": "wt-fig-cap" }, root, "Each column is a black box with that many knobs (a polynomial with that many coefficients, if you’re curious), predicting at brand-new inputs. Give it more training points and the orange shrinks. Nothing shrinks the gray. These numbers are computed exactly, not simulated.");
  }

  function boot() {
    var a = document.getElementById("bv-guess"), b = document.getElementById("bv-boxes"), c = document.getElementById("bv-knobs");
    if (a) initGuess(a);
    if (b) initBoxes(b);
    if (c) initKnobs(c);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

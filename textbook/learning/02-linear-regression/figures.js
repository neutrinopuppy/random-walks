// Interactive figures for the linear regression chapter.
// Plain JavaScript, no libraries. Each figure fills an empty <div> in the chapter:
//   <div id="lr-line"></div>     a line: the same step up, wherever you stand
//   <div id="lr-rss"></div>      move the line by hand and watch the squares (the RSS)
//   <div id="lr-space"></div>    one axis per company: the plane of guesses, in 3D (drag to turn)
//   <div id="lr-drop"></div>     the plane laid flat, y above it, the drop to y-hat
//   <div id="lr-rival"></div>    the same, with a rival point you can drag: the right triangle
//   <div id="lr-refit"></div>    same inputs, new noise each time: the fits pile up
//   <div id="lr-bias"></div>     f above the plane: the bias is the part sticking out
//   <div id="lr-noise"></div>    noise around f, and the part of it the plane catches
//   <div id="lr-nested"></div>   a small model inside a bigger one: the bias triangle
//   <div id="lr-steps"></div>    the "show every step / hide the steps" buttons
// To change the wording on a figure, search this file for the text and edit it.
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var C = { ink: "#262624", dim: "#5a5a5a", grid: "#e9e6de", vari: "#c4592f", bias: "#2a78d6", noise: "#8a8780", paper: "#ffffff",
            plane: "#2f8f6b", planeInk: "#1f6b50" };
  var REDUCE = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // ------------------------------------------------------------------ small helpers (same as the bias-variance chapter)
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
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
  function f1(v) { return v.toFixed(1); }
  function f2(v) { return v.toFixed(2); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function figure(root, title) {
    root.classList.add("wt-fig");
    root.innerHTML = "";
    el("p", { "class": "wt-fig-title" }, root, title);
    return root;
  }
  function slider(parent, label, min, max, step, value, onInput) {
    var wrap = el("label", { "class": "wt-slider" }, parent);
    el("span", { "class": "wt-slider-name" }, wrap, label);
    var input = el("input", { type: "range", min: min, max: max, step: step, value: value }, wrap);
    var out = el("output", {}, wrap);
    input.addEventListener("input", function () { onInput(parseFloat(input.value)); });
    return { input: input, out: out };
  }
  function button(parent, text, primary, onClick) {
    var b = el("button", { type: "button", "class": "wt-btn" + (primary ? " is-primary" : "") }, parent, text);
    b.addEventListener("click", onClick);
    return b;
  }
  function swatch(parent, kind, color, text) {
    var item = el("span", { "class": "wt-key" }, parent);
    var s = el("span", { "class": "wt-swatch wt-swatch-" + kind }, item);
    s.style.setProperty("--c", color);
    el("span", {}, item, text);
    return item;
  }
  function tween(ms, step, done) {           // runs step(t) for t from 0 to 1; jumps straight to the end for reduced motion
    if (REDUCE || ms <= 0) { step(1); if (done) done(); return; }
    var t0 = null;
    function frame(now) {
      if (t0 == null) t0 = now;
      var t = Math.min(1, (now - t0) / ms), e = t * t * (3 - 2 * t);
      step(e);
      if (t < 1) requestAnimationFrame(frame); else if (done) done();
    }
    requestAnimationFrame(frame);
  }

  // ================================================================== 1 and 2. a line through some points
  // Made-up data: profit (in $bn) against share price (in $) for eleven companies.
  var LX = [1.0, 1.8, 2.6, 3.3, 4.1, 5.0, 5.8, 6.7, 7.4, 8.3, 9.0], LY = (function () {
    var r = rng(77), ys = [];
    LX.forEach(function (x) { ys.push(12 + 4 * x + 5.5 * gauss(r)); });
    return ys;
  })();
  var OLS = (function () {
    var n = LX.length, mx = 0, my = 0, sxy = 0, sxx = 0, i;
    for (i = 0; i < n; i++) { mx += LX[i] / n; my += LY[i] / n; }
    for (i = 0; i < n; i++) { sxy += (LX[i] - mx) * (LY[i] - my); sxx += (LX[i] - mx) * (LX[i] - mx); }
    var b = sxy / sxx, a = my - b * mx, rss = 0;
    for (i = 0; i < n; i++) rss += Math.pow(LY[i] - a - b * LX[i], 2);
    return { a: a, b: b, mx: mx, my: my, rss: rss };
  })();

  function linePlot(root, aria) {
    var W = 600, H = 320, m = { l: 46, r: 14, t: 10, b: 40 }, xr = [0, 10], yr = [0, 60];
    var X = function (x) { return m.l + (x - xr[0]) / (xr[1] - xr[0]) * (W - m.l - m.r); };
    var Y = function (y) { return m.t + (yr[1] - y) / (yr[1] - yr[0]) * (H - m.t - m.b); };
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "class": "wt-plot", "aria-label": aria }, root), k;
    for (k = 0; k <= 60; k += 10) {
      svg("line", { x1: m.l, x2: W - m.r, y1: Y(k), y2: Y(k), stroke: C.grid, "stroke-width": 1 }, s);
      svg("text", { x: m.l - 8, y: Y(k) + 4, "text-anchor": "end", "class": "wt-tick" }, s).textContent = "$" + k;
    }
    for (k = 0; k <= 10; k += 2) svg("text", { x: X(k), y: H - m.b + 18, "text-anchor": "middle", "class": "wt-tick" }, s).textContent = k;
    svg("text", { x: (m.l + W - m.r) / 2, y: H - 4, "text-anchor": "middle", "class": "wt-axis" }, s).textContent = "Profit ($bn)";
    svg("text", { x: m.l, y: m.t + 4, "class": "wt-axis" }, s).textContent = "Share price";
    return { s: s, X: X, Y: Y, W: W, H: H, m: m, xr: xr, yr: yr };
  }
  function lineD(p, a, b) {                  // the line y = a + b x, clipped to the plot's box
    var x0 = p.xr[0], x1 = p.xr[1], pts = [], lo = p.yr[0], hi = p.yr[1];
    [x0, x1].forEach(function (x) { pts.push([x, a + b * x]); });
    if (b !== 0) [lo, hi].forEach(function (y) { pts.push([(y - a) / b, y]); });
    pts = pts.filter(function (q) { return q[0] >= x0 - 1e-9 && q[0] <= x1 + 1e-9 && q[1] >= lo - 1e-9 && q[1] <= hi + 1e-9; });
    pts.sort(function (u, v) { return u[0] - v[0]; });
    if (pts.length < 2) return "";
    var u = pts[0], v = pts[pts.length - 1];
    return "M" + f1(p.X(u[0])) + " " + f1(p.Y(u[1])) + "L" + f1(p.X(v[0])) + " " + f1(p.Y(v[1]));
  }

  function initLine(root) {
    figure(root, "A line: the same step up, wherever you stand");
    var p = linePlot(root, "Eleven companies plotted by profit and share price, with a straight line through them. A small staircase step on the line shows that one more billion dollars of profit raises the price by the same amount wherever the step is placed. A slider changes the slope.");
    var st = { b: Math.round(OLS.b * 10) / 10, x0: 3 };
    var gLine = svg("path", { fill: "none", stroke: C.ink, "stroke-width": 2.5, "stroke-linecap": "round" }, p.s);
    LX.forEach(function (x, i) { svg("circle", { cx: p.X(x), cy: p.Y(LY[i]), r: 4, fill: C.noise, stroke: C.paper, "stroke-width": 1.5 }, p.s); });
    var gStep = svg("path", { fill: "none", stroke: C.vari, "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" }, p.s);
    var tRun = svg("text", { "class": "wt-note", "text-anchor": "middle" }, p.s), tRise = svg("text", { "class": "wt-note" }, p.s);
    tRun.style.fill = C.vari; tRise.style.fill = C.vari;
    var hit = svg("rect", { x: p.m.l, y: p.m.t, width: p.W - p.m.l - p.m.r, height: p.H - p.m.t - p.m.b, fill: "transparent", "class": "wt-drag" }, p.s);
    var dragging = false;
    function setX0(ev) {
      var r = p.s.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * p.W;
      st.x0 = clamp(p.xr[0] + (x - p.m.l) / (p.W - p.m.l - p.m.r) * (p.xr[1] - p.xr[0]) - 0.5, 0.2, 8.6);
      update();
    }
    hit.addEventListener("pointerdown", function (ev) { dragging = true; hit.setPointerCapture(ev.pointerId); setX0(ev); });
    hit.addEventListener("pointermove", function (ev) { if (dragging) setX0(ev); });
    hit.addEventListener("pointerup", function () { dragging = false; });
    hit.addEventListener("pointercancel", function () { dragging = false; });

    var controls = el("div", { "class": "wt-controls" }, root);
    var sl = slider(controls, "Slope", 0, 8, 0.1, st.b, function (v) { st.b = v; update(); });
    var sx = slider(controls, "Where the step sits", 0.2, 8.6, 0.1, st.x0, function (v) { st.x0 = v; update(); });
    var read = el("p", { "class": "wt-readout", "aria-live": "polite" }, root);
    function update() {
      var a = OLS.my - st.b * OLS.mx, y0 = a + st.b * st.x0, y1 = y0 + st.b;
      gLine.setAttribute("d", lineD(p, a, st.b));
      gStep.setAttribute("d", "M" + f1(p.X(st.x0)) + " " + f1(p.Y(y0)) + "L" + f1(p.X(st.x0 + 1)) + " " + f1(p.Y(y0)) + "L" + f1(p.X(st.x0 + 1)) + " " + f1(p.Y(y1)));
      tRun.setAttribute("x", p.X(st.x0 + 0.5)); tRun.setAttribute("y", p.Y(y0) + 17); tRun.textContent = "+$1bn";
      tRise.setAttribute("x", p.X(st.x0 + 1) + 8); tRise.setAttribute("y", (p.Y(y0) + p.Y(y1)) / 2 + 4); tRise.textContent = "+$" + f2(st.b);
      sl.out.textContent = f1(st.b); sx.out.textContent = f1(st.x0); sx.input.value = st.x0;
      read.textContent = "Anywhere on this line, $1bn more profit adds $" + f2(st.b) + " to the share price.";
    }
    update();
  }

  function initRss(root) {
    figure(root, "Least squares by hand: make the squares as small as you can");
    var p = linePlot(root, "The same eleven companies with a line you can move using two sliders. Each company's miss is drawn as a square whose side is its residual, and the total area of the squares is the residual sum of squares. A button moves the line to the least squares answer.");
    var st = { a: 34, b: 1.2 };
    var gSq = svg("g", {}, p.s), gRes = svg("g", { stroke: C.vari, "stroke-width": 1.5 }, p.s);
    var gLine = svg("path", { fill: "none", stroke: C.ink, "stroke-width": 2.5, "stroke-linecap": "round" }, p.s);
    var sq = [], res = [];
    LX.forEach(function (x, i) {
      sq.push(svg("rect", { fill: C.vari, "fill-opacity": .14, stroke: C.vari, "stroke-opacity": .45, "stroke-width": 1 }, gSq));
      res.push(svg("line", { x1: p.X(x), x2: p.X(x), y1: p.Y(LY[i]) }, gRes));
      svg("circle", { cx: p.X(x), cy: p.Y(LY[i]), r: 4, fill: C.noise, stroke: C.paper, "stroke-width": 1.5 }, p.s);
    });
    var keys = el("div", { "class": "wt-legend" }, root);
    swatch(keys, "line", C.ink, "our line");
    swatch(keys, "line", C.vari, "a residual (how far off we are)");
    swatch(keys, "block", C.vari, "that residual, squared");
    var controls = el("div", { "class": "wt-controls" }, root);
    var sa = slider(controls, "Intercept", 0, 50, 0.5, st.a, function (v) { st.a = v; update(); });
    var sb = slider(controls, "Slope", 0, 8, 0.1, st.b, function (v) { st.b = v; update(); });
    button(controls, "Snap to the least squares line", true, function () {
      var a0 = st.a, b0 = st.b;
      tween(450, function (t) { st.a = a0 + (OLS.a - a0) * t; st.b = b0 + (OLS.b - b0) * t; update(); });
    });
    var read = el("p", { "class": "wt-readout", "aria-live": "polite" }, root);
    function update() {
      var rss = 0;
      gLine.setAttribute("d", lineD(p, st.a, st.b));
      LX.forEach(function (x, i) {
        var yh = st.a + st.b * x, r = LY[i] - yh, top = Math.min(p.Y(LY[i]), p.Y(yh)), side = Math.abs(p.Y(LY[i]) - p.Y(yh));
        rss += r * r;
        res[i].setAttribute("y2", p.Y(yh));
        var left = p.X(x) + side > p.W - p.m.r ? p.X(x) - side : p.X(x);
        sq[i].setAttribute("x", f1(left)); sq[i].setAttribute("y", f1(top)); sq[i].setAttribute("width", f1(side)); sq[i].setAttribute("height", f1(side));
      });
      sa.input.value = st.a; sb.input.value = st.b;
      sa.out.textContent = f1(st.a); sb.out.textContent = f2(st.b);
      read.textContent = "RSS = " + f1(rss) + (rss < OLS.rss + 0.05 ? " (that's the lowest it goes!)" : "");
    }
    update();
  }

  // ================================================================== a tiny 3D drawing kit
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function len2(a) { return dot(a, a); }
  function unit(a) { return mul(a, 1 / len(a)); }

  // A scene is drawn flat (no perspective) and redrawn from scratch whenever the view or its state changes.
  //   o.up      which direction is "up" on screen      o.front   a direction the camera starts out facing from
  //   o.az/el   starting view angles, in radians       o.center  the point the view turns around
  //   o.plane   { n: normal } the see-through plane: things behind it are drawn first, so they show through it
  //   o.draw(g, st)   draws the scene with g.plane / g.seg / g.arrow / g.dot / g.label / g.corner / g.tri / g.handle
  function scene3d(root, o) {
    var W = o.W, H = o.H, st = o.state || {};
    st.az = o.az; st.el = o.el;
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", tabindex: 0, "class": "wt-plot wt-spin", "aria-label": o.aria + " Drag to turn it, or use the arrow keys." }, root);
    s.style.cursor = "grab"; s.style.touchAction = "pan-y"; s.style.userSelect = "none";
    var clipId = root.id + "-clip", layers = [], i;      // nothing is drawn outside the picture's own box
    svg("rect", { x: 0, y: 0, width: W, height: H }, svg("clipPath", { id: clipId }, svg("defs", {}, s)));
    var all = svg("g", { "clip-path": "url(#" + clipId + ")" }, s);
    for (i = 0; i < 5; i++) layers.push(svg("g", {}, all));
    var gBack = layers[0], gPlane = layers[1], gFront = layers[2], gText = layers[3], gTop = layers[4];
    var up = unit(o.up), r0 = unit(sub(o.front, mul(up, dot(o.front, up)))), r1 = cross(up, r0);
    var pn = o.plane ? unit(o.plane.n) : null, cam, handles = [];

    function setCam() {
      var ce = Math.cos(st.el), d = add(add(mul(r0, ce * Math.cos(st.az)), mul(r1, ce * Math.sin(st.az))), mul(up, Math.sin(st.el)));
      var right = unit(cross(up, d));
      cam = { d: d, right: right, upS: cross(d, right) };
    }
    function P(p) { var q = sub(p, o.center); return [W / 2 + o.scale * dot(q, cam.right), H / 2 - o.scale * dot(q, cam.upS)]; }
    function pt(p) { var q = P(p); return f1(q[0]) + "," + f1(q[1]); }
    function layer(p, at) {                  // in front of the plane as the camera sees it, or behind it
      if (at && at.top) return gTop;
      if (!pn) return gFront;
      var side = dot(p, pn);
      return (Math.abs(side) < 1e-6 || side * dot(cam.d, pn) > 0) ? gFront : gBack;
    }
    var g = {
      plane: function (corners, color) {
        svg("polygon", { points: corners.map(pt).join(" "), fill: color, "fill-opacity": .15, stroke: color, "stroke-opacity": .55, "stroke-width": 1, "stroke-linejoin": "round" }, gPlane);
      },
      seg: function (a, b, at) {
        at = at || {};
        var A = P(a), B = P(b);
        return svg("line", { x1: f1(A[0]), y1: f1(A[1]), x2: f1(B[0]), y2: f1(B[1]), stroke: at.color || C.ink, "stroke-width": at.w || 1.5, "stroke-linecap": "round",
                             "stroke-dasharray": at.dash, opacity: at.opacity }, layer(mul(add(a, b), .5), at));
      },
      arrow: function (a, b, at) {
        at = at || {};
        var A = P(a), B = P(b), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.sqrt(dx * dx + dy * dy), par = layer(mul(add(a, b), .5), at), col = at.color || C.ink;
        if (L < 2) return;
        var ux = dx / L, uy = dy / L, h = Math.min(10, L * .6), bx = B[0] - ux * h, by = B[1] - uy * h, w = h * .42;
        svg("line", { x1: f1(A[0]), y1: f1(A[1]), x2: f1(B[0] - ux * h * .7), y2: f1(B[1] - uy * h * .7), stroke: col, "stroke-width": at.w || 2.25, "stroke-linecap": "round", opacity: at.opacity }, par);
        svg("polygon", { points: f1(B[0]) + "," + f1(B[1]) + " " + f1(bx - uy * w) + "," + f1(by + ux * w) + " " + f1(bx + uy * w) + "," + f1(by - ux * w), fill: col, opacity: at.opacity }, par);
      },
      dot: function (p, at) {
        at = at || {};
        var q = P(p);
        return svg("circle", { cx: f1(q[0]), cy: f1(q[1]), r: at.r || 4, fill: at.color || C.ink, stroke: at.stroke || C.paper, "stroke-width": at.sw == null ? 1.5 : at.sw, opacity: at.opacity }, layer(p, at));
      },
      label: function (p, text, at) {
        at = at || {};
        var q = P(p), t = svg("text", { x: f1(q[0] + (at.dx || 0)), y: f1(q[1] + (at.dy || 0)), "text-anchor": at.anchor || "start", "class": at.cls || "wt-note",
                                        "paint-order": "stroke", stroke: "#fff", "stroke-width": 3.5, "stroke-linejoin": "round" }, gText);
        if (at.color) t.style.fill = at.color;
        text.split(/(_.)/).forEach(function (part, k) {     // "H_q f" draws the q as a subscript
          if (!part) return;
          var sub = part.charAt(0) === "_" && part.length === 2, ts = svg("tspan", sub ? { "font-size": "78%", dy: 3 } : (k > 0 ? { dy: -3 } : {}), t);
          ts.textContent = sub ? part.charAt(1) : part;
        });
        return t;
      },
      corner: function (p, d1, d2, size, color) {   // the little square that marks a right angle at p
        var a = add(p, mul(d1, size)), c = add(p, mul(d2, size)), b = add(a, mul(d2, size));
        svg("polyline", { points: pt(a) + " " + pt(b) + " " + pt(c), fill: "none", stroke: color || C.ink, "stroke-width": 1.25, "stroke-linejoin": "round" }, gTop);
      },
      tri: function (a, b, c, color) {
        svg("polygon", { points: pt(a) + " " + pt(b) + " " + pt(c), fill: color, "fill-opacity": .1, stroke: "none" }, gFront);
      },
      handle: function (p, a, b, onMove) {          // a point the reader can drag within the plane spanned by a and b
        var q = P(p);
        svg("circle", { cx: f1(q[0]), cy: f1(q[1]), r: 11, fill: C.ink, "fill-opacity": .08, stroke: C.ink, "stroke-opacity": .35, "stroke-width": 1 }, gTop).style.cursor = "move";
        svg("circle", { cx: f1(q[0]), cy: f1(q[1]), r: 5, fill: C.ink, stroke: C.paper, "stroke-width": 1.5 }, gTop).style.cursor = "move";
        handles.push({ q: q, a: a, b: b, onMove: onMove });
      }
    };
    function render() {
      setCam();
      handles = [];
      layers.forEach(function (n) { while (n.firstChild) n.removeChild(n.firstChild); });
      o.draw(g, st, cam);
    }

    // dragging: a handle if the pointer starts on one, otherwise the whole view
    var drag = null;
    function vb(ev) { var r = s.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * W, (ev.clientY - r.top) / r.height * H]; }
    s.addEventListener("pointerdown", function (ev) {
      var m = vb(ev), hit = null;
      handles.forEach(function (h) { if (Math.pow(m[0] - h.q[0], 2) + Math.pow(m[1] - h.q[1], 2) < 18 * 18) hit = h; });
      drag = { x: ev.clientX, y: ev.clientY, m: m, handle: hit };
      s.setPointerCapture(ev.pointerId);
      s.style.cursor = hit ? "move" : "grabbing";
      if (hit || ev.pointerType === "mouse") ev.preventDefault();
    });
    s.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      if (drag.handle) {
        var m = vb(ev), dx = m[0] - drag.m[0], dy = m[1] - drag.m[1], h = drag.handle;
        var m11 = o.scale * dot(h.a, cam.right), m12 = o.scale * dot(h.b, cam.right), m21 = -o.scale * dot(h.a, cam.upS), m22 = -o.scale * dot(h.b, cam.upS);
        var det = m11 * m22 - m12 * m21;
        if (Math.abs(det) > 60) { h.onMove((dx * m22 - m12 * dy) / det, (m11 * dy - m21 * dx) / det); drag.m = m; render(); }
      } else {
        st.az -= (ev.clientX - drag.x) * 0.008;
        st.el = clamp(st.el + (ev.clientY - drag.y) * 0.008, -1.45, 1.45);
        drag.x = ev.clientX; drag.y = ev.clientY;
        render();
      }
    });
    function end() { drag = null; s.style.cursor = "grab"; }
    s.addEventListener("pointerup", end);
    s.addEventListener("pointercancel", end);
    s.addEventListener("keydown", function (ev) {
      var k = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[ev.key];
      if (!k) return;
      ev.preventDefault();
      st.az += k[0]; st.el = clamp(st.el + k[1], -1.45, 1.45);
      render();
    });

    var api = {
      st: st, render: render,
      view: function (az, el) {              // turn smoothly to a new view
        var a0 = st.az, e0 = st.el, da = az - a0;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        tween(450, function (t) { st.az = a0 + da * t; st.el = e0 + (el - e0) * t; render(); });
      },
      views: function (parent, list) {       // a row of "look from here" buttons
        var seg = el("div", { "class": "wt-seg", role: "group", "aria-label": "View" }, parent);
        list.forEach(function (v) {
          var b = el("button", { type: "button", "class": "wt-seg-btn" }, seg, v[0]);
          b.addEventListener("click", function () { api.view(v[1], v[2]); });
        });
      }
    };
    s.__scene = api;                         // handy in the browser console: $0.__scene.view(az, el)
    render();
    return api;
  }

  // ------------------------------------------------------------------ the running example, as three points in "company space"
  // One axis per company (A, B, C). Net income in $bn; market cap in tens of $bn, so everything fits on the same axes.
  var ONE = [1, 1, 1], NI = [1, 2, 3], MC = [1, 5, 3], YH = [2, 3, 4];            // YH = 1 * ONE + 1 * NI is the closest point to MC
  var U1 = unit(ONE), U2 = unit([-1, 0, 1]), PN = unit([-1, 2, -1]);               // two directions in the plane, and the one straight out of it
  function inPlane(a, b) { return add(mul(U1, a), mul(U2, b)); }
  var PATCH = [inPlane(-1, -2.7), inPlane(6.9, -2.7), inPlane(6.9, 3.1), inPlane(-1, 3.1)];
  var PATCH_SMALL = [inPlane(-0.7, -1.7), inPlane(6.3, -1.7), inPlane(6.3, 2.5), inPlane(-0.7, 2.5)];
  function proj(v) { return sub(v, mul(PN, dot(v, PN))); }                          // what the hat matrix does to a vector
  var O3 = [0, 0, 0];
  var FLAT_VIEWS = [["Starting view", 0.8, 0.36], ["Side-on", 0.8, 0.0], ["From above", 0.8, 1.45]];
  function flat(root, aria, state, draw, H) {   // a scene with the plane lying flat and "up" pointing straight out of it
    return scene3d(root, { W: 640, H: H || 320, scale: 66, center: add(inPlane(2.9, 0.2), mul(PN, 0.45)), up: PN, front: U2, az: 0.8, el: 0.36,
                           plane: { n: PN }, aria: aria, state: state, draw: draw });
  }
  function axes(g) {                         // the A, B and C axes, with a dot at each whole number
    [["A", [1, 0, 0], 3.4], ["B", [0, 1, 0], 5.8], ["C", [0, 0, 1], 4.8]].forEach(function (ax) {
      g.seg(O3, mul(ax[1], ax[2]), { color: C.noise, w: 1.25 });
      for (var k = 1; k <= ax[2]; k++) g.dot(mul(ax[1], k), { r: 1.8, color: C.noise, sw: 0 });
      g.label(mul(ax[1], ax[2] + 0.3), ax[0] + "-axis", { cls: "wt-axis", anchor: "middle", dy: 4 });
    });
  }
  function origin(g) { g.dot(O3, { r: 3, color: C.dim }); g.label(O3, "0", { dx: -6, dy: 16, anchor: "end", cls: "wt-axis" }); }

  // ================================================================== 3. one axis per company
  function initSpace(root) {
    figure(root, "Every guess lives in the green plane");
    var st = { b0: 2.2, b1: 0.2 };
    var controlsTop = el("div", { "class": "wt-controls" }, root);
    var sc = scene3d(root, {
      W: 640, H: 450, scale: 62, center: [1.3, 2.6, 2.15], up: [0, 0, 1], front: [1, 0, 0], az: 0.2, el: 0.85, plane: { n: PN }, state: st,
      aria: "Three axes, one for each company A, B and C. A blue arrow for the constant vector (1, 1, 1) and a blue arrow for the net income vector (1, 2, 3) both lie in a green plane. An orange arrow for the market cap vector (1, 5, 3) sticks out of the plane. A dark dot in the plane marks the current guess, which two sliders move.",
      draw: function (g, st) {
        g.plane(PATCH_SMALL, C.plane);
        axes(g);
        var a = mul(ONE, st.b0), p = add(a, mul(NI, st.b1));
        g.seg(O3, a, { color: C.planeInk, w: 1.5, dash: "5 4" }); g.seg(a, p, { color: C.planeInk, w: 1.5, dash: "5 4" });
        g.seg(p, MC, { color: C.ink, w: 1.25, dash: "2 4" });
        g.arrow(O3, ONE, { color: C.bias }); g.arrow(O3, NI, { color: C.bias }); g.arrow(O3, MC, { color: C.vari });
        g.dot(p, { r: 5, color: C.planeInk });
        g.label(ONE, "(1, 1, 1)", { dx: 0, dy: -10, anchor: "middle", color: C.bias });
        g.label(NI, "net income (1, 2, 3)", { dx: 6, dy: -9, color: C.bias });
        g.label(MC, "market cap (1, 5, 3)", { dx: 8, dy: -6, color: C.vari });
        g.label(p, "our guess", { dx: 9, dy: 15, color: C.planeInk });
      }
    });
    sc.views(controlsTop, [["Starting view", 0.2, 0.85], ["Side-on to the plane", Math.PI, Math.PI / 4], ["Straight down onto the plane", Math.atan2(2, -1), -Math.asin(1 / Math.sqrt(6))]]);
    var controls = el("div", { "class": "wt-controls" }, root);
    var s0 = slider(controls, "β₀", -1, 4, 0.1, st.b0, function (v) { st.b0 = v; update(); });
    var s1 = slider(controls, "β₁", -1, 2, 0.1, st.b1, function (v) { st.b1 = v; update(); });
    button(controls, "Go to the closest point", true, function () {
      var a0 = st.b0, b0 = st.b1;
      tween(500, function (t) { st.b0 = a0 + (1 - a0) * t; st.b1 = b0 + (1 - b0) * t; update(); });
    });
    var read = el("p", { "class": "wt-readout", "aria-live": "polite" }, root);
    function update() {
      var p = add(mul(ONE, st.b0), mul(NI, st.b1)), d2 = len2(sub(MC, p));
      s0.input.value = st.b0; s1.input.value = st.b1;
      s0.out.textContent = f1(st.b0); s1.out.textContent = f1(st.b1);
      read.textContent = "Our guess is " + f1(st.b0) + " × (1, 1, 1) + " + f1(st.b1) + " × (1, 2, 3) = (" + f1(p[0]) + ", " + f1(p[1]) + ", " + f1(p[2]) + "). Squared distance to the market cap vector: " + f2(d2) + (d2 < 6.005 ? " (as close as the plane gets!)" : "");
      sc.render();
    }
    update();
  }

  // ================================================================== 4 and 5. the plane laid flat: the drop, and the rival
  function drawDrop(g, withY) {
    g.plane(PATCH, C.plane);
    origin(g);
    g.arrow(O3, YH, { color: C.planeInk });
    if (withY !== false) g.arrow(O3, MC, { color: C.vari });
    g.seg(MC, YH, { color: C.ink, w: 2 });
    g.corner(YH, unit(mul(YH, -1)), PN, 0.3);
    g.dot(YH, { color: C.planeInk }); g.dot(MC, { color: C.vari });
    g.label(MC, "y", { dx: 9, dy: -5, color: C.vari });
    g.label(YH, "ŷ", { dx: 10, dy: 15, color: C.planeInk });
  }
  function initDrop(root) {
    figure(root, "Projecting: drop straight down onto the plane");
    var controls = el("div", { "class": "wt-controls" }, root);
    var sc = flat(root, "The green plane lying flat. The orange market cap vector y rises above it. A straight line drops from the tip of y to the point y-hat in the plane, meeting the plane at a right angle.", {}, function (g) {
      drawDrop(g);
      g.label(mul(add(MC, YH), .5), "y − ŷ", { dx: 9, dy: 4 });
    });
    sc.views(controls, FLAT_VIEWS);
  }
  function initRival(root) {
    figure(root, "Pick a fight: drag the rival's point around the plane");
    var st = { b0: 3, b1: 0 };
    var controls = el("div", { "class": "wt-controls" }, root);
    var sc = flat(root, "The same flat plane with y above it and y-hat directly below. A third point y-tilde, the rival's guess, sits elsewhere in the plane and can be dragged. The three points make a right triangle with the right angle at y-hat.", st, function (g, st) {
      var p = add(mul(ONE, st.b0), mul(NI, st.b1));
      g.plane(PATCH, C.plane);
      origin(g);
      g.tri(MC, YH, p, C.ink);
      g.seg(MC, YH, { color: C.ink, w: 2 });
      g.seg(YH, p, { color: C.planeInk, w: 2 });
      g.seg(MC, p, { color: C.vari, w: 2, dash: "5 4" });
      if (len(sub(p, YH)) > 0.45) g.corner(YH, unit(sub(p, YH)), PN, 0.3);
      g.dot(YH, { color: C.planeInk }); g.dot(MC, { color: C.vari });
      g.handle(p, U1, U2, function (da, db) {
        var q = add(inPlane(da, db), add(mul(ONE, st.b0), mul(NI, st.b1))), a = clamp(dot(q, U1), -0.8, 6.7), b = clamp(dot(q, U2), -2.5, 2.9);
        st.b1 = b / Math.SQRT2; st.b0 = a / Math.sqrt(3) - Math.SQRT2 * b;      // back from plane coordinates to the two coefficients
        update();
      });
      g.label(MC, "y", { dx: 9, dy: -5, color: C.vari });
      g.label(YH, "ŷ", { dx: 10, dy: 15, color: C.planeInk });
      g.label(p, "ỹ (the rival)", { dx: 14, dy: 16 });
    });
    sc.views(controls, FLAT_VIEWS);
    var keys = el("div", { "class": "wt-legend" }, root);
    swatch(keys, "line", C.ink, "y − ŷ: the drop");
    swatch(keys, "line", C.planeInk, "ŷ − ỹ: stays in the plane");
    swatch(keys, "dash", C.vari, "y − ỹ: the rival's residual");
    var read = el("p", { "class": "wt-readout", "aria-live": "polite" }, root);
    var read2 = el("p", { "class": "wt-readout wt-readout-dim" }, root);
    function update() {
      var p = add(mul(ONE, st.b0), mul(NI, st.b1)), hyp = len2(sub(MC, p)), leg = len2(sub(YH, p));
      read.textContent = "‖y − ỹ‖² = ‖y − ŷ‖² + ‖ŷ − ỹ‖²:   " + f2(hyp) + " = 6.00 + " + f2(leg);
      read2.textContent = "The rival's coefficients: b₀ = " + f2(st.b0) + ", b₁ = " + f2(st.b1) + ".";
    }
    update();
  }

  // ================================================================== 6. same inputs, new noise each time
  function initRefit(root) {
    figure(root, "Same inputs, new noise each time");
    var W = 600, H = 300, m = { l: 14, r: 14, t: 10, b: 30 }, xr = [0, 10], yr = [0, 9];
    var X = function (x) { return m.l + (x - xr[0]) / (xr[1] - xr[0]) * (W - m.l - m.r); };
    var Y = function (y) { return m.t + (yr[1] - y) / (yr[1] - yr[0]) * (H - m.t - m.b); };
    var truth = function (x) { return 1.6 + 0.42 * x + 0.075 * (x - 5) * (x - 5); }, SD = 0.75;
    var xs = [0.8, 1.9, 3.1, 4.2, 5.4, 6.6, 7.9, 9.1], n = xs.length, mx = 0, sxx = 0, i, r = rng(2024), st;
    for (i = 0; i < n; i++) mx += xs[i] / n;
    for (i = 0; i < n; i++) sxx += (xs[i] - mx) * (xs[i] - mx);
    function fit(ys) { var my = 0, sxy = 0, j; for (j = 0; j < n; j++) my += ys[j] / n; for (j = 0; j < n; j++) sxy += (xs[j] - mx) * (ys[j] - my); return { a: my - sxy / sxx * mx, b: sxy / sxx }; }

    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "class": "wt-plot", "aria-label": "Eight inputs that never move, marked on the horizontal axis. Each press of the button gives them fresh noisy outputs around a gently curved perfect function, and fits a new straight line. The lines pile up as a faint orange fan around a blue dashed average line." }, root);
    svg("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "#fcfbf8", rx: 6 }, s);
    xs.forEach(function (x) {
      svg("line", { x1: X(x), x2: X(x), y1: m.t, y2: H - m.b, stroke: C.grid, "stroke-width": 1 }, s);
      svg("line", { x1: X(x), x2: X(x), y1: H - m.b, y2: H - m.b + 6, stroke: C.dim, "stroke-width": 1.5 }, s);
    });
    svg("text", { x: (m.l + W - m.r) / 2, y: H - 6, "text-anchor": "middle", "class": "wt-axis" }, s).textContent = "the training inputs x₁, …, xₙ (frozen)";
    var gFits = svg("g", { stroke: C.vari, "stroke-width": 1.25, opacity: .28 }, s), d = "";
    for (i = 0; i <= 60; i++) d += (i ? "L" : "M") + f1(X(i / 6)) + " " + f1(Y(truth(i / 6)));
    svg("path", { d: d, fill: "none", stroke: C.ink, "stroke-width": 2.5 }, s);
    var gNoise = svg("g", { stroke: C.noise, "stroke-width": 1.25 }, s);
    var avg = svg("line", { stroke: C.bias, "stroke-width": 2.5, "stroke-dasharray": "7 5", "stroke-linecap": "round" }, s);
    var cur = svg("line", { stroke: C.vari, "stroke-width": 2.5, "stroke-linecap": "round" }, s);
    var gDots = svg("g", {}, s), dots = [], stems = [];
    xs.forEach(function (x) { stems.push(svg("line", { x1: X(x), x2: X(x), y1: Y(truth(x)) }, gNoise)); dots.push(svg("circle", { cx: X(x), r: 4.5, fill: C.noise, stroke: C.paper, "stroke-width": 1.5 }, gDots)); });

    var keys = el("div", { "class": "wt-legend" }, root);
    swatch(keys, "line", C.ink, "f, the “perfect” function (fixed)");
    swatch(keys, "dot", C.noise, "y = f + e (new every time)");
    swatch(keys, "line", C.vari, "this fit");
    swatch(keys, "faint", C.vari, "earlier fits");
    swatch(keys, "dash", C.bias, "the average fit");
    var controls = el("div", { "class": "wt-controls" }, root);
    button(controls, "New noise", true, function () { one(); draw(); });
    button(controls, "20 more", false, function () { for (var k = 0; k < 20; k++) one(); draw(); });
    button(controls, "Start over", false, function () { reset(); });
    var count = el("span", { "class": "wt-count", "aria-live": "polite" }, controls);
    function setLine(node, a, b) { node.setAttribute("x1", X(0)); node.setAttribute("y1", f1(Y(a))); node.setAttribute("x2", X(10)); node.setAttribute("y2", f1(Y(a + 10 * b))); }
    function one() {
      st.ys = xs.map(function (x) { return truth(x) + SD * gauss(r); });
      if (st.last) { var old = svg("line", {}, gFits); setLine(old, st.last.a, st.last.b); if (gFits.childNodes.length > 150) gFits.removeChild(gFits.firstChild); }
      st.last = fit(st.ys); st.n++; st.sa += st.last.a; st.sb += st.last.b;
    }
    function draw() {
      xs.forEach(function (x, j) { dots[j].setAttribute("cy", f1(Y(st.ys[j]))); stems[j].setAttribute("y2", f1(Y(st.ys[j]))); });
      setLine(cur, st.last.a, st.last.b); setLine(avg, st.sa / st.n, st.sb / st.n);
      count.textContent = st.n + (st.n === 1 ? " training set so far" : " training sets so far");
    }
    function reset() { r = rng(2024); st = { n: 0, sa: 0, sb: 0, last: null }; while (gFits.firstChild) gFits.removeChild(gFits.firstChild); for (var k = 0; k < 6; k++) one(); draw(); }
    reset();
  }

  // ================================================================== 7, 8, 9. f above the plane
  var NEST_AZ = 0.2, NEST_EL = 0.85;
  var NEST_LABELS = { one: { dx: 0, dy: -10, anchor: "middle", color: C.bias }, ni: { dx: 4, dy: -14, color: C.bias }, f: { dx: 9, dy: -6 },
                      hp: { dx: -8, dy: 21, anchor: "end", color: C.planeInk }, hq: { dx: 9, dy: -11, color: C.planeInk },
                      line: { dx: 9, dy: 15, color: C.planeInk }, corner: 3, plane: { dx: 12, dy: 20, color: C.plane } };
  var F = [1.2, 4.6, 3.2], HF = proj(F), HPF = mul(ONE, dot(F, ONE) / 3);            // HF = (2, 3, 4); HPF = (3, 3, 3), f projected onto the line through (1, 1, 1)
  function drawBias(g, quiet) {
    g.plane(PATCH, C.plane);
    origin(g);
    g.arrow(O3, HF, { color: C.planeInk });
    g.arrow(O3, F, { color: C.ink });
    g.seg(F, HF, { color: C.bias, w: 2.5 });
    g.corner(HF, unit(mul(HF, -1)), PN, 0.26);
    g.dot(HF, { color: C.planeInk }); g.dot(F, { color: C.ink });
    g.label(F, "f", { dx: -9, dy: -7, anchor: "end" });
    g.label(HF, "Hf = μ", quiet ? { dx: -10, dy: 17, anchor: "end", color: C.planeInk } : { dx: 10, dy: 16, color: C.planeInk });
  }
  function initBias(root) {
    figure(root, "The bias is the part of f sticking out of the plane");
    var controls = el("div", { "class": "wt-controls" }, root);
    var sc = flat(root, "The flat green plane with the vector f above it. Its projection Hf, which is also the average prediction mu, lies in the plane directly below. A blue segment joins them at a right angle to the plane: the bias.", {}, function (g) {
      drawBias(g);
      g.label(mul(add(F, HF), .5), "(I − H) f", { dx: 10, dy: 4, color: C.bias });
    });
    sc.views(controls, FLAT_VIEWS);
    el("p", { "class": "wt-readout" }, root, "Total squared bias = ‖(I − H) f‖² = " + f2(len2(sub(F, HF))));
  }

  function initNoise(root) {
    figure(root, "The variance is how much noise the plane can see");
    var SD = 0.7, SEED = 209, r = rng(SEED), st = { draws: [], last: null, se: 0, sh: 0, n: 0 };
    var controlsTop = el("div", { "class": "wt-controls" }, root);
    var sc = flat(root, "The flat plane again, with f above it and Hf below. Each press of the button adds a random noise vector e at f, giving a gray point y, and drops it onto the plane as an orange point y-hat. The gray points form a round cloud around f. The orange points form a flat cloud around Hf.", st, function (g, st) {
      drawBias(g, true);
      st.draws.forEach(function (e) {
        g.dot(add(F, e), { r: 2.2, color: C.noise, sw: 0, opacity: .55 });
        g.dot(add(HF, proj(e)), { r: 2.2, color: C.vari, sw: 0, opacity: .55 });
      });
      if (st.last) {
        var y = add(F, st.last), yh = add(HF, proj(st.last));
        g.seg(y, yh, { color: C.ink, w: 1, dash: "2 4", top: true });
        g.arrow(F, y, { color: C.noise, top: true }); g.arrow(HF, yh, { color: C.vari, top: true });
        g.dot(y, { color: C.noise, top: true }); g.dot(yh, { color: C.vari, top: true });
        g.label(y, "y = f + e", { dx: 9, dy: -6, color: C.dim });
        g.label(yh, "ŷ = Hf + He", { dx: 9, dy: 15, color: C.vari });
      }
    }, 350);
    sc.views(controlsTop, FLAT_VIEWS);
    var keys = el("div", { "class": "wt-legend" }, root);
    swatch(keys, "line", C.noise, "e: the noise, pointing anywhere");
    swatch(keys, "line", C.vari, "He: the part of it that lands in the plane");
    swatch(keys, "line", C.bias, "the bias (never moves)");
    var controls = el("div", { "class": "wt-controls" }, root);
    button(controls, "New noise", true, function () { one(); update(); });
    button(controls, "100 more", false, function () { for (var k = 0; k < 100; k++) one(); update(); });
    button(controls, "Start over", false, function () { r = rng(SEED); st.draws = []; st.last = null; st.se = st.sh = st.n = 0; one(); update(); });
    var read = el("p", { "class": "wt-readout", "aria-live": "polite" }, root);
    var read2 = el("p", { "class": "wt-readout wt-readout-dim" }, root);
    function one() {
      var e = [SD * gauss(r), SD * gauss(r), SD * gauss(r)];
      if (st.last) { st.draws.push(st.last); if (st.draws.length > 400) st.draws.shift(); }
      st.last = e; st.n++; st.se += len2(e); st.sh += len2(proj(e));
    }
    function update() {
      read.textContent = "After " + st.n + (st.n === 1 ? " draw" : " draws") + ": average ‖He‖² = " + f2(st.sh / st.n) + "   (2 × Var(e) = " + f2(2 * SD * SD) + ")";
      read2.textContent = "Average ‖e‖² = " + f2(st.se / st.n) + "   (3 × Var(e) = " + f2(3 * SD * SD) + ")";
      sc.render();
    }
    one(); update();
  }

  function initNested(root) {
    figure(root, "A bigger plane can only get closer to f");
    var st = { big: true };
    var controlsTop = el("div", { "class": "wt-controls" }, root);
    var seg = el("div", { "class": "wt-seg", role: "group", "aria-label": "How many vectors the model has" }, controlsTop);
    var bSmall = el("button", { type: "button", "class": "wt-seg-btn" }, seg, "1 vector: just (1, 1, 1)");
    var bBig = el("button", { type: "button", "class": "wt-seg-btn" }, seg, "2 vectors: add net income");
    var sc = scene3d(root, {
      W: 640, H: 450, scale: 62, center: [1.3, 2.6, 2.15], up: [0, 0, 1], front: [1, 0, 0], az: NEST_AZ, el: NEST_EL, plane: { n: PN }, state: st,
      aria: "The same three company axes as before. With one vector, the constant vector (1, 1, 1), the model can only reach a line, drawn thick and dark green. The vector f is off that line, and the closest point on the line is marked. Adding the net income vector grows the line into a green plane. The closest point in the plane is nearer to f. The old closest point, the new one and f make a right triangle.",
      draw: function (g, st) {
        if (st.big) g.plane(PATCH_SMALL, C.plane);
        axes(g);
        g.seg(mul(ONE, -0.5), mul(ONE, 4.6), { color: C.planeInk, w: st.big ? 3.5 : 5, opacity: st.big ? .6 : .85 });      // the 1D span
        if (st.big) g.tri(F, HF, HPF, C.bias);
        g.seg(F, HPF, { color: C.bias, w: st.big ? 2 : 2.5, dash: st.big ? "5 4" : null });
        g.corner(HPF, mul(U1, -1), unit(sub(F, HPF)), 0.24, C.bias);
        if (st.big) {
          g.seg(F, HF, { color: C.bias, w: 2.5 });
          g.seg(HF, HPF, { color: C.vari, w: 3 });
          g.corner(HF, unit(sub(HPF, HF)), PN, 0.24, C.bias);
        }
        g.arrow(O3, ONE, { color: C.bias });
        if (st.big) g.arrow(O3, NI, { color: C.bias });
        g.arrow(O3, F, { color: C.ink });
        g.dot(F, { color: C.ink }); g.dot(HPF, { r: 5, color: C.planeInk });
        if (st.big) g.dot(HF, { r: 5, color: C.planeInk });
        g.label(ONE, "(1, 1, 1)", NEST_LABELS.one);
        if (st.big) g.label(NI, "net income (1, 2, 3)", NEST_LABELS.ni);
        g.label(F, "f", NEST_LABELS.f);
        g.label(HPF, st.big ? "old: H_p f" : "closest point: H_p f", NEST_LABELS.hp);
        if (st.big) g.label(HF, "new: H_q f", NEST_LABELS.hq);
        g.label(mul(ONE, 4.6), "the 1D span", NEST_LABELS.line);
        if (st.big) g.label(PATCH_SMALL[NEST_LABELS.corner], "the 2D span", NEST_LABELS.plane);
      }
    });
    sc.views(controlsTop, [["Starting view", NEST_AZ, NEST_EL], ["Side-on to the plane", Math.PI, Math.PI / 4], ["Straight down onto the plane", Math.atan2(2, -1), -Math.asin(1 / Math.sqrt(6))]]);
    var keys = el("div", { "class": "wt-legend" }, root);
    swatch(keys, "line", C.planeInk, "1D: what (1, 1, 1) alone can reach");
    swatch(keys, "block", C.plane, "2D: what both vectors can reach");
    swatch(keys, "dash", C.bias, "old bias: f to the line");
    swatch(keys, "line", C.bias, "new bias: f to the plane");
    swatch(keys, "line", C.vari, "the drop in bias");
    var read = el("p", { "class": "wt-readout", "aria-live": "polite" }, root);
    function set(big) {
      st.big = big;
      bSmall.setAttribute("aria-pressed", big ? "false" : "true"); bBig.setAttribute("aria-pressed", big ? "true" : "false");
      read.innerHTML = big                   // fixed wording, so plain HTML is fine here (it lets the p and q sit as subscripts)
        ? "With net income added, the closest point moves from H<sub>p</sub> f = (3, 3, 3) to H<sub>q</sub> f = (2, 3, 4).<br>old bias = new bias + drop:   " + f2(len2(sub(F, HPF))) + " = " + f2(len2(sub(F, HF))) + " + " + f2(len2(sub(HF, HPF)))
        : "With only (1, 1, 1), the model predicts the same number for every company. The closest it gets to f is H<sub>p</sub> f = (3, 3, 3): squared bias " + f2(len2(sub(F, HPF)));
      sc.render();
    }
    bSmall.addEventListener("click", function () { set(false); });
    bBig.addEventListener("click", function () { set(true); });
    set(true);
  }

  // ================================================================== the "show every step" buttons
  function initSteps(root) {
    var boxes = [].slice.call(document.querySelectorAll(".lr-step .callout-collapse"));
    if (!boxes.length) return;
    root.classList.add("wt-fig");
    var row = el("div", { "class": "wt-controls" }, root);
    row.style.margin = "0";
    var msg = el("span", { "aria-live": "polite" }, row);
    var seg = el("div", { "class": "wt-seg", role: "group", "aria-label": "Derivation steps" }, row);
    var bShow = el("button", { type: "button", "class": "wt-seg-btn" }, seg, "Show every step");
    var bHide = el("button", { type: "button", "class": "wt-seg-btn" }, seg, "Hide the steps");
    function mark(open) {                    // the pressed button and the sentence say which state we are in
      bShow.setAttribute("aria-pressed", open ? "true" : "false"); bHide.setAttribute("aria-pressed", open ? "false" : "true");
      msg.textContent = open ? "The step-by-step derivations below are open." : "The step-by-step derivations below are folded away.";
    }
    function set(open) {
      boxes.forEach(function (b) {
        if (window.bootstrap && window.bootstrap.Collapse) window.bootstrap.Collapse.getOrCreateInstance(b, { toggle: false })[open ? "show" : "hide"]();
        else b.classList.toggle("show", open);
      });
      mark(open);
    }
    bShow.addEventListener("click", function () { set(true); });
    bHide.addEventListener("click", function () { set(false); });
    mark(false);
  }

  function boot() {
    [["lr-line", initLine], ["lr-rss", initRss], ["lr-space", initSpace], ["lr-drop", initDrop], ["lr-rival", initRival], ["lr-refit", initRefit],
     ["lr-bias", initBias], ["lr-noise", initNoise], ["lr-nested", initNested], ["lr-steps", initSteps]].forEach(function (f) {
      var node = document.getElementById(f[0]);
      if (node) f[1](node);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

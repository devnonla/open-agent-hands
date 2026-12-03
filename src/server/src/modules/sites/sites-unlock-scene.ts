export const UNLOCK_SCENE_SCRIPT = String.raw`
(function () {
  var canvas = document.getElementById("bg");
  var ctx = canvas && canvas.getContext && canvas.getContext("2d");
  if (!ctx) return;
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TAU = Math.PI * 2, CLOUD_W = 2200, CLOUD_H = 420, RIDGE = 900, FIELD = 2560, STILL_AT = 9000;
  var w = 0, h = 0, dpr = 1, narrow = false, horizon = 0, sea = 0, sx = 0, sy = 0, sr = 0;
  var back = null, land = null, landTop = 0, landH = 0, landBelow = 0, cloudW = 0, cloudsFar = null, cloudsNear = null;
  var grain = null, vignette = null, rows = [], reeds = [], lifts = [];

  var SKY = [[0, "#5f79b0"], [0.28, "#8f93c2"], [0.52, "#c9a3bf"], [0.72, "#efb7a4"], [0.9, "#f9d2a0"], [1, "#fde6bb"]];
  var SEA = [[0, "#f6d3a4"], [0.06, "#e9bda7"], [0.22, "#bfa1b8"], [0.5, "#8088b4"], [0.8, "#56689f"], [1, "#3f4f86"]];
  var LANDS = [
    { seed: 3, span: 0.42, height: 0.085, top: "#c097ab", base: "#eebfa4", env: function (u) { return (0.55 + 0.45 * Math.sin(u * 5 + 1)) * (1 - 0.94 * Math.exp(-Math.pow((u - sx / w) / 0.14, 2))); } },
    { seed: 11, span: 0.24, height: 0.06, top: "#9c7b9b", base: "#d3a39f", env: function (u) { return Math.max(smooth(1 - u / 0.56), 0.7 * smooth((u - 0.94) / 0.06)); } },
    { seed: 23, span: 0.13, height: 0.05, top: "#5d4a70", base: "#93728f", trees: true, env: function (u) { return smooth(1 - u / 0.3); } }
  ];

  function rand(a, b) { var v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }
  function smooth(v) { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); }
  function mix(a, b, k) { return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * k) + "," + Math.round(a[1] + (b[1] - a[1]) * k) + "," + Math.round(a[2] + (b[2] - a[2]) * k) + ")"; }
  function layer(lw, lh, scale) {
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(lw * scale)); c.height = Math.max(1, Math.round(lh * scale));
    var g = c.getContext("2d"); g.scale(scale, scale);
    return { c: c, g: g };
  }
  function stops(gradient, list) { list.forEach(function (s) { gradient.addColorStop(s[0], s[1]); }); return gradient; }
  function ramp(g, y0, y1, list) { return stops(g.createLinearGradient(0, y0, 0, y1), list); }
  function glow(g, x, y, r, list) { return stops(g.createRadialGradient(x, y, 0, x, y, r), list); }
  function ridge(x, seed) {
    var v = 0, amp = 0.5, total = 0;
    for (var o = 0; o < 4; o++) {
      var i = Math.floor(x), f = x - i; f = f * f * (3 - 2 * f);
      v += amp * (rand(i, seed + o * 17) * (1 - f) + rand(i + 1, seed + o * 17) * f);
      total += amp; amp *= 0.5; x *= 2.13;
    }
    return v / total;
  }

  function landLift(spec) {
    var list = [];
    for (var x = -4; x <= w + 4; x += 2) {
      var e = spec.env(x / w);
      var lift = spec.height * h * e * (0.3 + 0.7 * ridge(x / (RIDGE * spec.span) + spec.seed, spec.seed));
      if (spec.trees) lift += Math.min(1, e * 6) * h * 0.007 * ridge(x / (RIDGE * 0.011), 91);
      list.push(lift);
    }
    return list;
  }

  function landPath(g, index, dir) {
    var list = lifts[index];
    g.beginPath(); g.moveTo(-4, horizon);
    for (var i = 0; i < list.length; i++) g.lineTo(i * 2 - 4, horizon - dir * list[i]);
    g.lineTo(w + 4, horizon); g.closePath();
  }

  function paintBack(g) {
    g.fillStyle = ramp(g, 0, horizon, SKY); g.fillRect(0, 0, w, horizon);
    g.fillStyle = ramp(g, horizon, h, SEA); g.fillRect(0, horizon, w, sea);
    g.save(); g.beginPath(); g.rect(0, 0, w, horizon); g.clip();
    g.globalCompositeOperation = "screen";
    g.fillStyle = glow(g, sx, sy, Math.max(w, h) * 0.8, [[0, "rgba(255,196,120,0.8)"], [0.08, "rgba(255,176,104,0.5)"], [0.3, "rgba(255,150,110,0.18)"], [1, "rgba(255,150,110,0)"]]);
    g.fillRect(0, 0, w, horizon);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = ramp(g, sy - sr, sy + sr, [[0, "#fff0c2"], [0.5, "#ffcc78"], [1, "#f9953a"]]);
    g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
    g.restore();
    g.save(); g.beginPath(); g.rect(0, horizon, w, sea); g.clip();
    LANDS.forEach(function (spec, index) { g.globalAlpha = 0.3; g.fillStyle = spec.top; landPath(g, index, -0.6); g.fill(); });
    g.globalAlpha = 1;
    g.globalCompositeOperation = "screen";
    g.translate(sx, horizon); g.scale(1, sea / (sr * 5));
    g.fillStyle = glow(g, 0, 0, sr * 5, [[0, "rgba(255,206,130,0.75)"], [0.35, "rgba(255,170,112,0.3)"], [1, "rgba(255,170,112,0)"]]);
    g.fillRect(-sr * 5, 0, sr * 10, sr * 5);
    g.restore();
  }

  function paintLand(g) {
    LANDS.forEach(function (spec, index) {
      g.fillStyle = ramp(g, horizon - spec.height * h, horizon, [[0, spec.top], [1, spec.base]]);
      landPath(g, index, 1); g.fill();
    });
    g.fillStyle = ramp(g, horizon - h * 0.035, horizon + landBelow, [[0, "rgba(255,230,188,0)"], [0.4, "rgba(255,230,188,0.6)"], [1, "rgba(255,230,188,0)"]]);
    g.fillRect(0, horizon - h * 0.035, w, h * 0.035 + landBelow);
    g.fillStyle = glow(g, sx, sy, sr * 2.6, [[0, "rgba(255,226,168,0.3)"], [0.4, "rgba(255,206,140,0.18)"], [1, "rgba(255,206,140,0)"]]);
    g.fillRect(sx - sr * 2.6, landTop, sr * 5.2, landH + landBelow);
  }

  function cache() {
    back = layer(w, h, dpr); paintBack(back.g);
    land = layer(w, landH + landBelow, dpr); land.g.translate(0, -landTop); paintLand(land.g);
  }

  function puff(g, x, y, rx, ry, a) {
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    g.fillStyle = glow(g, 0, 0, rx, [[0, "rgba(255,255,255," + a + ")"], [0.55, "rgba(255,255,255," + a * 0.5 + ")"], [1, "rgba(255,255,255,0)"]]);
    g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill();
    g.restore();
  }

  function buildClouds(seed, count, yMin, yMax, lenMin, lenMax, thick) {
    var k = 0.3, shape = layer(CLOUD_W, CLOUD_H, k), g = shape.g, lift = 0;
    for (var c = 0; c < count; c++) {
      var cx = rand(seed, c) * CLOUD_W, cy = CLOUD_H * (yMin + (yMax - yMin) * rand(seed + 1, c));
      var len = lenMin + (lenMax - lenMin) * rand(seed + 2, c);
      var puffs = 9 + Math.floor(rand(seed + 3, c) * 8);
      for (var p = 0; p < puffs; p++) {
        var u = p / (puffs - 1) - 0.5, r1 = rand(seed + 4 + c, p), r2 = rand(p, seed + 5 + c), r3 = rand(seed + 6 + c, p + 3);
        var rx = len * (0.12 + 0.2 * r1) * (1 - 1.3 * u * u), ry = rx * thick * (0.6 + 0.8 * r2);
        var px = cx + u * len + (r3 - 0.5) * len * 0.08, py = cy + (r2 - 0.5) * ry * 1.2;
        lift = Math.max(lift, ry);
        for (var rep = -1; rep <= 1; rep++) puff(g, px + rep * CLOUD_W, py, rx, ry, 0.35 + 0.45 * r3);
      }
    }
    var shade = layer(CLOUD_W, CLOUD_H, k);
    shade.g.drawImage(shape.c, 0, -lift * 0.3, CLOUD_W, CLOUD_H);
    shade.g.globalCompositeOperation = "source-in";
    shade.g.fillStyle = ramp(shade.g, 0, CLOUD_H, [[0, "#7479ad"], [0.6, "#a98aa8"], [1, "#cf9a9c"]]);
    shade.g.fillRect(0, 0, CLOUD_W, CLOUD_H);
    var tile = layer(CLOUD_W, CLOUD_H, k), t = tile.g;
    t.drawImage(shape.c, 0, 0, CLOUD_W, CLOUD_H);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = ramp(t, 0, CLOUD_H, [[0, "#f3bcc0"], [0.6, "#ffc39c"], [1, "#ffe2ac"]]);
    t.fillRect(0, 0, CLOUD_W, CLOUD_H);
    t.globalCompositeOperation = "source-atop";
    t.globalAlpha = 0.78;
    t.drawImage(shade.c, 0, 0, CLOUD_W, CLOUD_H);
    return tile.c;
  }

  function buildRows() {
    rows = [];
    var count = narrow ? 54 : 70, depth = sea * 1.02, field = Math.max(w, FIELD);
    for (var i = 0; i < count; i++) {
      var s = i / (count - 1);
      var y = horizon + 1.5 + Math.pow(s, 1.9) * depth;
      var gap = (Math.pow((i + 1) / (count - 1), 1.9) - Math.pow(s, 1.9)) * depth;
      var p = 0.045 + 0.955 * Math.pow(s, 1.45);
      var len = (narrow ? 100 : 150) * p, sp = len * 2.3 + 5;
      rows.push({ i: i, s: s, y: y, gap: gap, p: p, len: len, sp: sp, n: Math.ceil((field + len * 2) / sp) + 1, th: Math.max(0.7, 4.2 * p) });
    }
  }

  function buildReeds() {
    reeds = [];
    var n = narrow ? 16 : 30;
    for (var k = 0; k < n; k++) {
      var left = k < n * 0.62, r = rand(k, 5), r2 = rand(k, 9), r3 = rand(k, 14);
      var span = left ? w * (narrow ? 0.36 : 0.2) : w * (narrow ? 0.24 : 0.12);
      var u = Math.pow(r, 1.4);
      var ht = h * (0.07 + 0.13 * r2) * (1 - 0.65 * u);
      reeds.push({ x: left ? u * span - 8 : w + 8 - u * span, ht: ht, lean: (left ? 1 : -1) * ht * (0.08 + 0.3 * r3), wd: 1.2 + 2.2 * r2, ph: r * 9, head: r3 > 0.62, dark: r2 > 0.5 });
    }
  }

  function buildGrain() {
    var size = 128, tile = layer(size, size, 1), img = tile.g.createImageData(size, size);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = Math.random() < 0.5 ? 0 : 255;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = Math.random() * 16;
    }
    tile.g.putImageData(img, 0, 0);
    grain = ctx.createPattern(tile.c, "repeat");
  }

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !h) return false;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    narrow = w < 640;
    horizon = Math.round(h * (narrow ? 0.23 : 0.47));
    sea = h - horizon;
    sr = Math.max(26, Math.min(w, h) * 0.075);
    sx = narrow ? w * 0.72 : Math.min(w - sr * 1.4, Math.max(w * 0.78, w / 2 + 192 + sr * 1.6));
    sy = horizon - sr * 0.3;
    cloudW = Math.max(narrow ? CLOUD_W / 2 : CLOUD_W, w);
    landH = Math.ceil(Math.max(h * 0.12, sr * 3)); landBelow = Math.ceil(h * 0.06); landTop = horizon - landH;
    lifts = LANDS.map(landLift);
    buildRows(); buildReeds();
    vignette = stops(ctx.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.38, w / 2, h * 0.48, Math.max(w, h) * 0.82), [[0, "rgba(28,24,62,0)"], [1, "rgba(28,24,62,0.3)"]]);
    return true;
  }

  function drawClouds(tile, offset, alpha) {
    var ox = -Math.floor(offset % cloudW);
    ctx.globalAlpha = alpha;
    ctx.drawImage(tile, 1, 0, tile.width - 2, tile.height, ox, 0, cloudW, horizon);
    ctx.drawImage(tile, 1, 0, tile.width - 2, tile.height, ox + cloudW, 0, cloudW, horizon);
    ctx.save();
    ctx.translate(0, horizon); ctx.scale(1, -sea / horizon);
    ctx.globalAlpha = alpha * 0.2;
    ctx.drawImage(tile, 1, 0, tile.width - 2, tile.height, ox, -horizon, cloudW, horizon);
    ctx.drawImage(tile, 1, 0, tile.width - 2, tile.height, ox + cloudW, -horizon, cloudW, horizon);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawWater(t) {
    rows.forEach(function (R) {
      var light = new Path2D(), dark = new Path2D();
      var span = R.n * R.sp, drift = t * 0.016 * R.p, wave = R.s * 30 - t * 0.0011, lift = Math.sin(wave);
      ctx.globalAlpha = Math.abs(lift) * (0.03 + 0.04 * R.s);
      ctx.fillStyle = lift > 0 ? "#ffe9d2" : "#27326a";
      ctx.fillRect(0, R.y, w, R.gap + 0.5);
      var ry = Math.max(0.45, R.th * 0.42);
      for (var j = 0; j < R.n; j++) {
        var a = rand(R.i, j);
        var x = (j * R.sp + a * R.sp * 0.8 + drift) % span - R.len;
        if (x - R.len > w) continue;
        var b = rand(j + 40, R.i), c = rand(R.i + 7, j + 13);
        var swell = 0.5 + 0.5 * Math.sin(wave + x * 0.0022 + b * 1.2);
        var rx = R.len * (0.3 + 0.7 * b) * (0.35 + 0.65 * swell) / 2;
        var y = R.y + (c - 0.5) * R.gap * 0.9 + Math.sin(wave + x * 0.004) * R.gap * 0.18;
        var path = a > 0.48 ? light : dark;
        path.moveTo(x + rx, y); path.ellipse(x, y, rx, ry * (0.6 + 0.8 * c), 0, 0, TAU);
      }
      ctx.globalAlpha = 0.16 + 0.12 * R.s; ctx.fillStyle = mix([255, 236, 205], [196, 208, 246], R.s); ctx.fill(light);
      ctx.globalAlpha = 0.12 + 0.14 * R.s; ctx.fillStyle = mix([176, 138, 150], [38, 50, 104], R.s); ctx.fill(dark);
    });
    rows.forEach(function (R) {
      var glints = new Path2D();
      var hw = sr * (0.4 + 2.1 * R.s), size = Math.max(1.4, Math.min(13, R.len * 0.16)), ry = Math.max(0.55, Math.min(1.5, R.th * 0.4));
      var n = Math.min(120, Math.ceil(hw * 4.4 / (size * 2.4))), fade = 1 - 0.5 * R.s, wave = R.s * 30 - t * 0.0011;
      for (var k = 0; k < n; k++) {
        var u = rand(R.i + 300, k) * 2 - 1, v = rand(k + 500, R.i);
        var power = Math.exp(-u * u * 3.8) * (0.2 + 0.8 * (0.5 + 0.5 * Math.sin(t * (0.0022 + v * 0.003) + v * 40))) * fade;
        if (power < 0.13) continue;
        var x = sx + u * hw * 1.7 + Math.sin(wave + k) * R.gap * 0.5, rx = size * (0.45 + 1.2 * power) * (0.45 + v);
        var y = R.y + (rand(k, R.i + 900) - 0.5) * R.gap;
        glints.moveTo(x + rx, y); glints.ellipse(x, y, rx, ry, 0, 0, TAU);
      }
      ctx.globalAlpha = 0.95 - 0.25 * R.s; ctx.fillStyle = mix([255, 247, 220], [255, 200, 132], R.s); ctx.fill(glints);
    });
    ctx.globalAlpha = 1;
  }

  function boatShape(L) {
    ctx.beginPath();
    ctx.moveTo(-0.52 * L, -0.12 * L); ctx.quadraticCurveTo(0, 0.02 * L, 0.5 * L, -0.14 * L); ctx.quadraticCurveTo(0.05 * L, 0.2 * L, -0.52 * L, -0.12 * L);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0.2 * L, -0.05 * L); ctx.lineTo(0.212 * L, -0.3 * L); ctx.lineTo(0.278 * L, -0.3 * L); ctx.lineTo(0.29 * L, -0.05 * L);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(0.245 * L, -0.332 * L, 0.03 * L, 0, TAU); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0.245 * L, -0.425 * L); ctx.lineTo(0.155 * L, -0.345 * L); ctx.lineTo(0.335 * L, -0.345 * L);
    ctx.closePath(); ctx.fill();
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, 0.022 * L);
    ctx.beginPath(); ctx.moveTo(0.25 * L, -0.27 * L); ctx.lineTo(0.3 * L, -0.19 * L); ctx.stroke();
    ctx.lineWidth = Math.max(1, 0.013 * L);
    ctx.beginPath(); ctx.moveTo(0.1 * L, -0.5 * L); ctx.lineTo(0.47 * L, 0.1 * L); ctx.stroke();
  }

  function drawBoat(t) {
    var L = narrow ? 62 : Math.max(48, Math.min(84, w * 0.05));
    var x = w * (narrow ? 0.3 : 0.21), y = horizon + Math.pow(narrow ? 0.86 : 0.3, 1.9) * sea;
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 0.0013) * L * 0.012 - L * 0.03);
    ctx.rotate(Math.sin(t * 0.0009 + 1) * 0.022);
    ctx.fillStyle = "rgba(40,36,84,0.28)";
    ctx.beginPath(); ctx.ellipse(0, L * 0.04, L * 0.58, L * 0.035, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "#463a5e"; ctx.strokeStyle = "#463a5e";
    ctx.save(); ctx.translate(0, L * 0.06); ctx.scale(1, -0.8); ctx.globalAlpha = 0.26; boatShape(L); ctx.restore();
    boatShape(L);
    ctx.restore();
  }

  function drawReeds(t) {
    reeds.forEach(function (R) {
      var tipX = R.x + R.lean + Math.sin(t * 0.0011 + R.ph) * R.ht * 0.035 + Math.sin(t * 0.0004) * R.ht * 0.02, tipY = h - R.ht;
      var midX = R.x + R.lean * 0.25, midY = h - R.ht * 0.55;
      ctx.fillStyle = R.dark ? "#232850" : "#343a66";
      ctx.beginPath();
      ctx.moveTo(R.x - R.wd, h + 4); ctx.quadraticCurveTo(midX - R.wd * 0.5, midY, tipX, tipY); ctx.quadraticCurveTo(midX + R.wd * 0.9, midY, R.x + R.wd, h + 4);
      ctx.fill();
      if (R.head) { ctx.beginPath(); ctx.ellipse(tipX, tipY, R.wd * 1.3, R.ht * 0.075, Math.atan2(tipX - midX, midY - tipY), 0, TAU); ctx.fill(); }
    });
  }

  function draw(t) {
    if (back) ctx.drawImage(back.c, 0, 0, w, h); else paintBack(ctx);
    drawClouds(cloudsFar, t * 0.0016, 0.9);
    drawClouds(cloudsNear, t * 0.004, 0.92);
    if (land) ctx.drawImage(land.c, 0, landTop, w, landH + landBelow); else paintLand(ctx);
    drawWater(t);
    drawBoat(t);
    drawReeds(t);
    ctx.fillStyle = vignette; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = grain; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore();
  }

  buildGrain();
  cloudsFar = buildClouds(41, 7, 0.56, 0.9, 230, 560, 0.09);
  cloudsNear = buildClouds(73, 5, 0.1, 0.5, 480, 980, 0.16);
  var ready = layout(), last = 0, pending = 0, settle = 0;
  if (ready) cache();
  function frame(t) {
    if (ready && t - last >= 30) { last = t; draw(t); }
    requestAnimationFrame(frame);
  }
  window.addEventListener("resize", function () {
    if (pending) return;
    pending = requestAnimationFrame(function (t) {
      pending = 0; back = null; land = null;
      ready = layout();
      clearTimeout(settle);
      if (!ready) return;
      settle = setTimeout(function () { cache(); if (still) draw(STILL_AT); }, 240);
      last = t; draw(still ? STILL_AT : t);
    });
  });
  if (still) { if (ready) draw(STILL_AT); } else requestAnimationFrame(frame);
})();
`;

import { type Bird, type Blade, type Layer, RIDGE, type RidgeSpec, type Row, type Scene, type Size, type Stop, TAU, TILE_W, depthRows, drawBirds, drawBlades, drawFlecks, drawTile, finish, glow, grainPattern, layer, makeBirds, noise, puffs, ramp, rand, ridgeLifts, shaded, stops, tint } from "./sceneKit";

type Range = RidgeSpec & { pine: number; spacing: number };

const CLOUD_H = 420;
const MIST_H = 220;

const SKY: Stop[] = [
  [0, "#3d6d8c"],
  [0.3, "#7da2a8"],
  [0.56, "#d8c8a6"],
  [0.8, "#f5c88a"],
  [1, "#fbdaa2"],
];

const RANGES: Range[] = [
  { seed: 5, span: 0.6, peak: 0.24, sharp: 0.85, top: "#a9b9b8", base: "#eedbb8", pine: 0, spacing: 0 },
  { seed: 12, span: 0.46, peak: 0.2, sharp: 0.7, top: "#8aa7a6", base: "#e2d4b0", pine: 0, spacing: 0 },
  { seed: 21, span: 0.36, peak: 0.17, sharp: 0.5, top: "#6b9390", base: "#cbc9a2", pine: 0, spacing: 0 },
  { seed: 33, span: 0.28, peak: 0.14, sharp: 0.35, top: "#4a7e77", base: "#a6b78c", pine: 0.008, spacing: 6 },
  { seed: 48, span: 0.22, peak: 0.12, sharp: 0.25, top: "#2e645c", base: "#7a9a75", pine: 0.016, spacing: 10 },
  { seed: 57, span: 0.17, peak: 0.1, sharp: 0.15, top: "#1c4b45", base: "#3f6a55", pine: 0.03, spacing: 17 },
];

function pines(x: number, seed: number, spacing: number, height: number) {
  const a = x / spacing;
  const ia = Math.floor(a);
  const b = x / (spacing * 1.7) + 0.37;
  const ib = Math.floor(b);
  const ta = (0.35 + 0.65 * rand(ia, seed)) * (1 - Math.abs(2 * (a - ia) - 1)) ** 1.4;
  const tb = (0.3 + 0.7 * rand(ib, seed + 9)) * (1 - Math.abs(2 * (b - ib) - 1)) ** 1.4 * 1.25;
  return height * Math.max(ta, tb);
}

export function forestScene(ctx: CanvasRenderingContext2D): Scene {
  const cloudsFar = shaded(
    { height: CLOUD_H, seed: 41, count: 7, yMin: 0.56, yMax: 0.9, lenMin: 230, lenMax: 560, thick: 0.09 },
    [
      [0, "#fde6c8"],
      [0.6, "#ffd3a0"],
      [1, "#ffe6b4"],
    ],
    [
      [0, "#7f9aa6"],
      [0.6, "#b3a79c"],
      [1, "#d9b08c"],
    ],
    -0.3,
    0.72,
  );
  const cloudsNear = shaded(
    { height: CLOUD_H, seed: 73, count: 5, yMin: 0.1, yMax: 0.5, lenMin: 480, lenMax: 980, thick: 0.16 },
    [
      [0, "#f6e2cf"],
      [0.6, "#ffd2a6"],
      [1, "#ffe2b0"],
    ],
    [
      [0, "#6c8fa2"],
      [0.6, "#a3a3a0"],
      [1, "#cfa98c"],
    ],
    -0.3,
    0.75,
  );
  const mist = tint(puffs({ height: MIST_H, seed: 83, count: 11, yMin: 0.3, yMax: 0.7, lenMin: 500, lenMax: 1100, thick: 0.09 }).shape, MIST_H, [
    [0, "#fff0d0"],
    [1, "#f6ecd2"],
  ]).c;
  const grain = grainPattern(ctx);

  let size: Size = { w: 0, h: 0, dpr: 1 };
  let w = 0;
  let h = 0;
  let narrow = false;
  let horizon = 0;
  let drop = 0;
  let sx = 0;
  let sy = 0;
  let sr = 0;
  let tileW = TILE_W;
  let scale = 1;
  let lifts: number[][] = [];
  let hill: number[] = [];
  let hillTop = 0;
  let vale: number[] = [];
  let valeTop = 0;
  let valeRows: Row[] = [];
  let rows: Row[] = [];
  let blades: Blade[] = [];
  let birds: Bird[] = [];
  let sky: Layer | null = null;
  let vignette: CanvasGradient | null = null;

  function layout(next: Size) {
    size = next;
    w = next.w;
    h = next.h;
    narrow = w < 640;
    scale = narrow ? 0.55 : 1;
    horizon = Math.round(h * (narrow ? 0.19 : 0.47));
    drop = h * (narrow ? 0.017 : 0.032);
    sr = Math.max(22, Math.min(w, h) * 0.06);
    sx = narrow ? w * 0.7 : Math.min(w - sr * 1.6, Math.max(w * 0.74, w / 2 + 200 + sr * 1.8));
    sy = horizon - h * (narrow ? 0.07 : 0.13);
    tileW = Math.max(narrow ? TILE_W / 2 : TILE_W, w);

    lifts = ridgeLifts(RANGES, w, h, scale, sx).map((list, index) => {
      const range = RANGES[index];
      if (!range.pine) return list;
      return list.map((lift, i) => lift + pines(i * 2 - 4, range.seed, range.spacing * (narrow ? 0.7 : 1), range.pine * h * (narrow ? 0.7 : 1)));
    });

    hill = [];
    hillTop = h;
    for (let x = -4; x <= w + 4; x += 2) {
      const u = x / w;
      const v = Math.max(0, Math.min(1, u));
      const y = h * (0.93 - 0.16 * (1 - v) ** 2.2 - 0.06 * v ** 3) + (noise(x / (RIDGE * 0.5), 91) - 0.5) * h * 0.022 - pines(x, 97, 3.2, h * 0.007);
      hill.push(y);
      hillTop = Math.min(hillTop, y);
    }
    vale = [];
    valeTop = h;
    const valeBase = horizon + (RANGES.length - 1) * drop + h * (narrow ? 0.03 : 0.05);
    for (let x = -4; x <= w + 4; x += 2) {
      const y = valeBase + h * 0.012 * Math.sin((x / w) * 2.6 + 1.2) + (noise(x / (RIDGE * 0.7), 63) - 0.5) * h * 0.014;
      vale.push(y);
      valeTop = Math.min(valeTop, y);
    }
    valeRows = depthRows(w, valeTop, Math.max(40, h * 0.9 - valeTop), narrow ? 22 : 26, narrow ? 70 : 100, 3.2);
    rows = depthRows(w, hillTop, (h - hillTop) * 1.02, narrow ? 16 : 20, narrow ? 70 : 110, 3.4);

    blades = [];
    const total = narrow ? 12 : 22;
    for (let k = 0; k < total; k++) {
      const left = k < total * 0.6;
      const r = rand(k, 5);
      const r2 = rand(k, 9);
      const r3 = rand(k, 14);
      const span = left ? w * (narrow ? 0.36 : 0.19) : w * (narrow ? 0.24 : 0.11);
      const u = r ** 1.4;
      const height = h * (0.06 + 0.12 * r2) * (1 - 0.65 * u);
      blades.push({ x: left ? u * span - 8 : w + 8 - u * span, height, lean: (left ? 1 : -1) * height * (0.08 + 0.3 * r3), width: 1.2 + 2 * r2, phase: r * 9, head: r3 > 0.6, tone: r2 });
    }

    birds = makeBirds(h, horizon - h * (narrow ? 0.09 : 0.2), narrow);
    vignette = stops(ctx.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.4, w / 2, h * 0.48, Math.max(w, h) * 0.84), [
      [0, "rgba(8,34,30,0)"],
      [1, "rgba(8,34,30,0.34)"],
    ]);
  }

  function paintSky(g: CanvasRenderingContext2D) {
    const bottom = horizon + drop * 2;
    g.fillStyle = ramp(g, 0, horizon, SKY);
    g.fillRect(0, 0, w, bottom);
    g.globalCompositeOperation = "screen";
    g.fillStyle = glow(g, sx, sy, Math.max(w, h) * 0.8, [
      [0, "rgba(255,214,140,0.85)"],
      [0.09, "rgba(255,190,112,0.5)"],
      [0.32, "rgba(255,170,104,0.17)"],
      [1, "rgba(255,170,104,0)"],
    ]);
    g.fillRect(0, 0, w, bottom);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = ramp(g, sy - sr, sy + sr, [
      [0, "#fff6d6"],
      [0.55, "#ffdc94"],
      [1, "#fbb45a"],
    ]);
    g.beginPath();
    g.arc(sx, sy, sr, 0, TAU);
    g.fill();
  }

  function outline(list: number[], base: number, dir: number) {
    ctx.beginPath();
    ctx.moveTo(-4, h + 4);
    for (let i = 0; i < list.length; i++) ctx.lineTo(i * 2 - 4, base - dir * list[i]);
    ctx.lineTo(w + 4, h + 4);
    ctx.closePath();
  }

  function drawRanges(t: number) {
    RANGES.forEach((range, index) => {
      const base = horizon + index * drop;
      ctx.fillStyle = ramp(ctx, base - range.peak * scale * h, base + h * 0.05, [
        [0, range.top],
        [1, range.base],
      ]);
      outline(lifts[index], base, 1);
      ctx.fill();
      if (index === 2) {
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = glow(ctx, sx, sy, sr * 7, [
          [0, "rgba(255,226,160,0.6)"],
          [0.35, "rgba(255,200,130,0.24)"],
          [1, "rgba(255,200,130,0)"],
        ]);
        ctx.fillRect(sx - sr * 7, sy - sr * 7, sr * 14, sr * 14);
        ctx.globalCompositeOperation = "source-over";
      }
      const height = h * (0.1 + index * 0.012) * scale;
      drawTile(ctx, mist, tileW, (index % 2 ? -1 : 1) * t * (0.0018 + index * 0.0011) + index * 640, base - height * 0.38, height, 0.3 + index * 0.06);
    });
  }

  function drawVale(t: number) {
    ctx.save();
    outline(vale, 0, -1);
    ctx.fillStyle = ramp(ctx, valeTop, h * 0.86, [
      [0, "#b9bd7a"],
      [0.22, "#8fa868"],
      [0.6, "#4f7f55"],
      [1, "#234f3c"],
    ]);
    ctx.fill();
    ctx.clip();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = glow(ctx, sx, valeTop, w * 0.5, [
      [0, "rgba(255,222,140,0.42)"],
      [0.5, "rgba(255,206,120,0.12)"],
      [1, "rgba(255,206,120,0)"],
    ]);
    ctx.fillRect(0, valeTop - 4, w, h * 0.2);
    ctx.globalCompositeOperation = "source-over";
    drawFlecks(ctx, valeRows, w, t, { lightFar: [250, 238, 170], lightNear: [196, 214, 140], darkFar: [96, 138, 86], darkNear: [22, 70, 52], sheenLight: "#f6e6a0", sheenDark: "#1c4a3a", alpha: 1.2, plump: 1.1 });
    ctx.restore();
    drawTile(ctx, mist, tileW, t * 0.0052 + 1500, valeTop - h * 0.03, h * 0.075, 0.5);
  }

  function drawHill(t: number) {
    ctx.save();
    outline(hill, 0, -1);
    ctx.fillStyle = ramp(ctx, hillTop, h, [
      [0, "#3d6a45"],
      [0.3, "#27523d"],
      [1, "#12342c"],
    ]);
    ctx.fill();
    ctx.clip();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = glow(ctx, sx, h * 0.88, w * 0.5, [
      [0, "rgba(255,214,120,0.3)"],
      [0.5, "rgba(255,200,110,0.1)"],
      [1, "rgba(255,200,110,0)"],
    ]);
    ctx.fillRect(0, hillTop - 10, w, h - hillTop + 10);
    ctx.globalCompositeOperation = "source-over";
    drawFlecks(ctx, rows, w, t, { lightFar: [226, 214, 132], lightNear: [150, 186, 120], darkFar: [24, 66, 50], darkNear: [8, 36, 30], sheenLight: "#e6d48a", sheenDark: "#0c2e28", alpha: 1.1, plump: 1.1 });
    ctx.restore();
  }

  function draw(t: number) {
    const bottom = horizon + drop * 2;
    if (sky) ctx.drawImage(sky.c, 0, 0, w, bottom);
    else paintSky(ctx);
    drawTile(ctx, cloudsFar, tileW, t * 0.0016, 0, horizon, 0.9);
    drawTile(ctx, cloudsNear, tileW, t * 0.004, 0, horizon, 0.92);
    drawBirds(ctx, birds, w, t);
    drawRanges(t);
    drawVale(t);
    drawHill(t);
    drawBlades(ctx, blades, h, t, ["#1c463b", "#0f2f29"]);
    finish(ctx, size, vignette, grain);
  }

  return {
    layout,
    draw,
    cache() {
      sky = layer(w, horizon + drop * 2, size.dpr);
      paintSky(sky.g);
    },
    release() {
      sky = null;
    },
  };
}

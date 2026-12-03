import { type Bird, type Blade, type Layer, RIDGE, type Row, type Scene, type Size, type Stop, TAU, TILE_W, depthRows, drawBirds, drawBlades, drawFlecks, drawTile, finish, glow, grainPattern, layer, makeBirds, noise, puffs, ramp, rand, rgb, ridgePath, shaded, stops, tint } from "./sceneKit";

type Range = { seed: number; foot: number; top: string; base: string; mist: number; peaks: [number, number, number][] };

const CLOUD_H = 420;
const MIST_H = 220;

const SKY: Stop[] = [
  [0, "#39558a"],
  [0.28, "#6f6fa3"],
  [0.52, "#c98a96"],
  [0.74, "#f2a070"],
  [0.9, "#fbbd6c"],
  [1, "#fdd08a"],
];

const LAKE: Stop[] = [
  [0, "#f8c27c"],
  [0.06, "#eea97a"],
  [0.2, "#c48a92"],
  [0.48, "#7f7aa6"],
  [0.78, "#4d5f94"],
  [1, "#364f82"],
];

const RANGES: Range[] = [
  {
    seed: 5,
    foot: 0.03,
    top: "#b08fa6",
    base: "#f0b58c",
    mist: 0.075,
    peaks: [
      [0.08, 0.13, 0.22],
      [0.3, 0.2, 0.26],
      [0.55, 0.15, 0.24],
      [0.8, 0.23, 0.28],
      [1.02, 0.16, 0.2],
    ],
  },
  {
    seed: 12,
    foot: 0.025,
    top: "#8e7ba0",
    base: "#dca48c",
    mist: 0.05,
    peaks: [
      [-0.02, 0.16, 0.24],
      [0.2, 0.12, 0.2],
      [0.42, 0.17, 0.22],
      [0.68, 0.13, 0.2],
      [0.93, 0.19, 0.25],
    ],
  },
  {
    seed: 21,
    foot: 0.02,
    top: "#6a6694",
    base: "#b98f93",
    mist: 0.028,
    peaks: [
      [0.1, 0.11, 0.2],
      [0.36, 0.08, 0.18],
      [0.6, 0.1, 0.2],
      [0.86, 0.12, 0.2],
    ],
  },
  {
    seed: 33,
    foot: 0.014,
    top: "#454c7c",
    base: "#6e688c",
    mist: 0,
    peaks: [
      [-0.05, 0.09, 0.22],
      [0.24, 0.05, 0.16],
      [0.52, 0.035, 0.2],
      [0.78, 0.07, 0.18],
      [1.04, 0.09, 0.2],
    ],
  },
];

function rangeLift(range: Range, x: number, w: number) {
  const unit = Math.max(w, 900);
  const warped = x + (noise(x / 170 + range.seed, range.seed + 11) - 0.5) * 90;
  let sum = range.foot ** 4;
  range.peaks.forEach(([center, height, width], index) => {
    const offset = warped - center * w;
    const side = offset < 0 ? 0.75 + 0.6 * rand(range.seed, index) : 0.75 + 0.6 * rand(index, range.seed + 4);
    const d = Math.sqrt((offset / (width * unit * side)) ** 2 + 0.004);
    if (d < 1) sum += (height * (1 - d) ** (1.05 + 0.5 * rand(index + 2, range.seed))) ** 4;
  });
  const rough = 1 + 0.26 * (noise(x / (RIDGE * 0.07) + range.seed, range.seed) - 0.5);
  return sum ** 0.25 * rough + 0.008 * noise(x / 22, range.seed + 3);
}

export function lakeScene(ctx: CanvasRenderingContext2D): Scene {
  const clouds = shaded(
    { height: CLOUD_H, seed: 61, count: 8, yMin: 0.12, yMax: 0.8, lenMin: 300, lenMax: 820, thick: 0.12 },
    [
      [0, "#f3c4b8"],
      [0.55, "#ffb98a"],
      [1, "#ffd294"],
    ],
    [
      [0, "#5f6a9c"],
      [0.6, "#8f7a9c"],
      [1, "#c08a8c"],
    ],
    -0.3,
    0.7,
  );
  const mist = tint(puffs({ height: MIST_H, seed: 83, count: 11, yMin: 0.3, yMax: 0.7, lenMin: 500, lenMax: 1100, thick: 0.09 }).shape, MIST_H, [
    [0, "#ffdcb6"],
    [1, "#f7d2b4"],
  ]).c;
  const grain = grainPattern(ctx);

  let size: Size = { w: 0, h: 0, dpr: 1 };
  let w = 0;
  let h = 0;
  let narrow = false;
  let horizon = 0;
  let lake = 0;
  let sx = 0;
  let sy = 0;
  let sr = 0;
  let tileW = TILE_W;
  let scale = 1;
  let lifts: number[][] = [];
  let rows: Row[] = [];
  let reeds: Blade[] = [];
  let birds: Bird[] = [];
  let back: Layer | null = null;
  let vignette: CanvasGradient | null = null;

  function layout(next: Size) {
    size = next;
    w = next.w;
    h = next.h;
    narrow = w < 640;
    scale = narrow ? 0.6 : 1;
    horizon = Math.round(h * (narrow ? 0.22 : 0.5));
    lake = h - horizon;
    sr = Math.max(26, Math.min(w, h) * 0.07);
    sx = narrow ? w * 0.3 : Math.max(sr * 1.6, Math.min(w * 0.25, w / 2 - 200 - sr * 1.8));
    tileW = Math.max(narrow ? TILE_W / 2 : TILE_W, w);

    lifts = RANGES.map((range) => {
      const list: number[] = [];
      for (let x = -4; x <= w + 4; x += 2) list.push(rangeLift(range, x, w) * h * scale);
      return list;
    });
    const at = Math.max(0, Math.min(lifts[0].length - 1, Math.round((sx + 4) / 2)));
    sy = horizon - Math.max(...lifts.map((list) => list[at])) - sr * 0.12;

    rows = depthRows(w, horizon, lake * 1.02, narrow ? 50 : 64, narrow ? 100 : 150, 3);

    reeds = [];
    const total = narrow ? 10 : 18;
    for (let k = 0; k < total; k++) {
      const left = k < total * 0.4;
      const r = rand(k, 5);
      const r2 = rand(k, 9);
      const r3 = rand(k, 14);
      const span = left ? w * (narrow ? 0.24 : 0.1) : w * (narrow ? 0.34 : 0.17);
      const u = r ** 1.4;
      const height = h * (0.06 + 0.12 * r2) * (1 - 0.65 * u);
      reeds.push({ x: left ? u * span - 8 : w + 8 - u * span, height, lean: (left ? 1 : -1) * height * (0.08 + 0.3 * r3), width: 1.2 + 2 * r2, phase: r * 9, head: r3 > 0.62, tone: r2 });
    }

    birds = makeBirds(h, horizon - h * (narrow ? 0.14 : 0.3), narrow);
    vignette = stops(ctx.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.4, w / 2, h * 0.48, Math.max(w, h) * 0.84), [
      [0, "rgba(20,22,58,0)"],
      [1, "rgba(20,22,58,0.34)"],
    ]);
  }

  function paintBack(g: CanvasRenderingContext2D) {
    g.fillStyle = ramp(g, 0, horizon, SKY);
    g.fillRect(0, 0, w, horizon);
    g.fillStyle = ramp(g, horizon, h, LAKE);
    g.fillRect(0, horizon, w, lake);
    g.save();
    g.beginPath();
    g.rect(0, 0, w, horizon);
    g.clip();
    g.globalCompositeOperation = "screen";
    g.fillStyle = glow(g, sx, sy, Math.max(w, h) * 0.75, [
      [0, "rgba(255,176,96,0.85)"],
      [0.1, "rgba(255,146,84,0.5)"],
      [0.34, "rgba(255,120,90,0.17)"],
      [1, "rgba(255,120,90,0)"],
    ]);
    g.fillRect(0, 0, w, horizon);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = ramp(g, sy - sr, sy + sr, [
      [0, "#ffe9a8"],
      [0.5, "#ffb650"],
      [1, "#f47a30"],
    ]);
    g.beginPath();
    g.arc(sx, sy, sr, 0, TAU);
    g.fill();
    g.restore();
    g.save();
    g.beginPath();
    g.rect(0, horizon, w, lake);
    g.clip();
    g.globalCompositeOperation = "screen";
    g.translate(sx, horizon);
    g.scale(1, lake / (sr * 5));
    g.fillStyle = glow(g, 0, 0, sr * 5, [
      [0, "rgba(255,196,120,0.6)"],
      [0.35, "rgba(255,160,100,0.22)"],
      [1, "rgba(255,160,100,0)"],
    ]);
    g.fillRect(-sr * 5, 0, sr * 10, sr * 5);
    g.restore();
  }

  function drawRanges(t: number) {
    RANGES.forEach((range, index) => {
      const tallest = Math.max(...range.peaks.map((peak) => peak[1])) * h * scale;
      ctx.fillStyle = ramp(ctx, horizon - tallest, horizon, [
        [0, range.top],
        [1, range.base],
      ]);
      ridgePath(ctx, lifts[index], w, horizon, 1);
      ctx.fill();
      if (index === 0) {
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = glow(ctx, sx, sy, sr * 3.6, [
          [0, "rgba(255,190,110,0.34)"],
          [0.4, "rgba(255,160,100,0.14)"],
          [1, "rgba(255,160,100,0)"],
        ]);
        ctx.fillRect(sx - sr * 3.6, sy - sr * 3.6, sr * 7.2, sr * 7.2);
        ctx.globalCompositeOperation = "source-over";
      }
      if (!range.mist) return;
      const height = h * 0.085 * scale;
      drawTile(ctx, mist, tileW, (index % 2 ? -1 : 1) * t * (0.002 + index * 0.0012) + index * 700, horizon - range.mist * h * scale - height / 2, height, 0.22);
    });
    drawTile(ctx, mist, tileW, t * 0.0046 + 300, horizon - h * 0.035, h * 0.075, 0.42);
    drawTile(ctx, mist, tileW, -t * 0.0062 + 1300, horizon + h * 0.004, h * 0.09, 0.26);
  }

  function drawGlints(t: number) {
    for (const row of rows) {
      const glints = new Path2D();
      const hw = sr * (0.4 + 2 * row.s);
      const dot = Math.max(1.4, Math.min(12, row.len * 0.15));
      const ry = Math.max(0.55, Math.min(1.4, row.th * 0.4));
      const n = Math.min(110, Math.ceil((hw * 4) / (dot * 2.4)));
      const fade = 1 - 0.55 * row.s;
      for (let k = 0; k < n; k++) {
        const u = rand(row.i + 300, k) * 2 - 1;
        const v = rand(k + 500, row.i);
        const power = Math.exp(-u * u * 3.8) * (0.2 + 0.8 * (0.5 + 0.5 * Math.sin(t * (0.002 + v * 0.003) + v * 40))) * fade;
        if (power < 0.16) continue;
        const x = sx + u * hw * 1.7;
        const rx = dot * (0.45 + 1.2 * power) * (0.45 + v);
        const y = row.y + (rand(k, row.i + 900) - 0.5) * row.gap;
        glints.moveTo(x + rx, y);
        glints.ellipse(x, y, rx, ry, 0, 0, TAU);
      }
      ctx.globalAlpha = 0.9 - 0.25 * row.s;
      ctx.fillStyle = rgb([255, 236, 190], [255, 178, 104], row.s);
      ctx.fill(glints);
    }
    ctx.globalAlpha = 1;
  }

  function draw(t: number) {
    if (back) ctx.drawImage(back.c, 0, 0, w, h);
    else paintBack(ctx);
    const cloudH = horizon * 0.92;
    drawTile(ctx, clouds, tileW, t * 0.003, 0, cloudH, 0.9);
    ctx.save();
    ctx.translate(0, horizon);
    ctx.scale(1, -lake / horizon);
    drawTile(ctx, clouds, tileW, t * 0.003, -horizon, cloudH, 0.16);
    ctx.restore();
    drawBirds(ctx, birds, w, t);
    drawRanges(t);
    drawFlecks(ctx, rows, w, t, { lightFar: [255, 226, 190], lightNear: [196, 204, 240], darkFar: [150, 120, 140], darkNear: [34, 52, 104], sheenLight: "#ffe0c0", sheenDark: "#26386e", alpha: 1, plump: 1 });
    drawGlints(t);
    drawBlades(ctx, reeds, h, t, ["#2a3564", "#172044"]);
    finish(ctx, size, vignette, grain);
  }

  return {
    layout,
    draw,
    cache() {
      back = layer(w, h, size.dpr);
      paintBack(back.g);
    },
    release() {
      back = null;
    },
  };
}

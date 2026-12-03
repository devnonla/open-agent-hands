export type Stop = [number, string];
export type Rgb = [number, number, number];
export type Layer = { c: HTMLCanvasElement; g: CanvasRenderingContext2D };
export type Size = { w: number; h: number; dpr: number };
export type Scene = { layout: (size: Size) => void; cache: () => void; release: () => void; draw: (t: number) => void };
export type RidgeSpec = { seed: number; span: number; peak: number; sharp: number; top: string; base: string };
export type Bird = { offset: number; y: number; size: number; speed: number; phase: number };
export type Blade = { x: number; height: number; lean: number; width: number; phase: number; head: boolean; tone: number };
export type Row = { i: number; s: number; y: number; gap: number; p: number; len: number; sp: number; n: number; th: number };

export const TAU = Math.PI * 2;
export const TILE_W = 2200;
export const RIDGE = 900;
const FIELD = 2560;
const STILL_AT = 9000;

export function rand(a: number, b: number) {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

export function rgb(a: Rgb, b: Rgb, k: number) {
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)})`;
}

export function layer(width: number, height: number, scale: number): Layer {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(width * scale));
  c.height = Math.max(1, Math.round(height * scale));
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  g.scale(scale, scale);
  return { c, g };
}

export function stops<T extends CanvasGradient>(gradient: T, list: Stop[]) {
  for (const [at, color] of list) gradient.addColorStop(at, color);
  return gradient;
}

export function ramp(g: CanvasRenderingContext2D, y0: number, y1: number, list: Stop[]) {
  return stops(g.createLinearGradient(0, y0, 0, y1), list);
}

export function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, list: Stop[]) {
  return stops(g.createRadialGradient(x, y, 0, x, y, r), list);
}

export function noise(x: number, seed: number) {
  let v = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < 4; o++) {
    const i = Math.floor(x);
    let f = x - i;
    f = f * f * (3 - 2 * f);
    v += amp * (rand(i, seed + o * 17) * (1 - f) + rand(i + 1, seed + o * 17) * f);
    total += amp;
    amp *= 0.5;
    x *= 2.13;
  }
  return v / total;
}

function puff(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a: number) {
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  g.fillStyle = glow(g, 0, 0, rx, [
    [0, `rgba(255,255,255,${a})`],
    [0.55, `rgba(255,255,255,${a * 0.5})`],
    [1, "rgba(255,255,255,0)"],
  ]);
  g.beginPath();
  g.arc(0, 0, rx, 0, TAU);
  g.fill();
  g.restore();
}

export type PuffSpec = { height: number; seed: number; count: number; yMin: number; yMax: number; lenMin: number; lenMax: number; thick: number };

export function puffs(spec: PuffSpec) {
  const shape = layer(TILE_W, spec.height, 0.3);
  let lift = 0;
  for (let c = 0; c < spec.count; c++) {
    const cx = rand(spec.seed, c) * TILE_W;
    const cy = spec.height * (spec.yMin + (spec.yMax - spec.yMin) * rand(spec.seed + 1, c));
    const len = spec.lenMin + (spec.lenMax - spec.lenMin) * rand(spec.seed + 2, c);
    const n = 9 + Math.floor(rand(spec.seed + 3, c) * 8);
    for (let p = 0; p < n; p++) {
      const u = p / (n - 1) - 0.5;
      const r1 = rand(spec.seed + 4 + c, p);
      const r2 = rand(p, spec.seed + 5 + c);
      const r3 = rand(spec.seed + 6 + c, p + 3);
      const rx = len * (0.12 + 0.2 * r1) * (1 - 1.3 * u * u);
      const ry = rx * spec.thick * (0.6 + 0.8 * r2);
      const px = cx + u * len + (r3 - 0.5) * len * 0.08;
      const py = cy + (r2 - 0.5) * ry * 1.2;
      lift = Math.max(lift, ry);
      for (let rep = -1; rep <= 1; rep++) puff(shape.g, px + rep * TILE_W, py, rx, ry, 0.35 + 0.45 * r3);
    }
  }
  return { shape, lift };
}

export function tint(source: Layer, height: number, list: Stop[], dy = 0, dx = 0) {
  const out = layer(TILE_W, height, 0.3);
  out.g.drawImage(source.c, dx, dy, TILE_W, height);
  out.g.globalCompositeOperation = "source-in";
  out.g.fillStyle = ramp(out.g, 0, height, list);
  out.g.fillRect(0, 0, TILE_W, height);
  return out;
}

export function shaded(spec: PuffSpec, lit: Stop[], shade: Stop[], shift: number, strength: number) {
  const { shape, lift } = puffs(spec);
  const tile = tint(shape, spec.height, lit);
  const dark = tint(shape, spec.height, shade, lift * shift);
  tile.g.globalCompositeOperation = "source-atop";
  tile.g.globalAlpha = strength;
  tile.g.drawImage(dark.c, 0, 0, TILE_W, spec.height);
  return tile.c;
}

export function drawTile(ctx: CanvasRenderingContext2D, tile: HTMLCanvasElement, tileW: number, offset: number, y: number, height: number, alpha: number) {
  const ox = -Math.floor(((offset % tileW) + tileW) % tileW);
  ctx.globalAlpha = alpha;
  ctx.drawImage(tile, 1, 0, tile.width - 2, tile.height, ox, y, tileW, height);
  ctx.drawImage(tile, 1, 0, tile.width - 2, tile.height, ox + tileW, y, tileW, height);
  ctx.globalAlpha = 1;
}

export function grainPattern(ctx: CanvasRenderingContext2D) {
  const tile = layer(128, 128, 1);
  const data = tile.g.createImageData(128, 128);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255;
    data.data[i] = v;
    data.data[i + 1] = v;
    data.data[i + 2] = v;
    data.data[i + 3] = Math.random() * 14;
  }
  tile.g.putImageData(data, 0, 0);
  return ctx.createPattern(tile.c, "repeat");
}

export function finish(ctx: CanvasRenderingContext2D, size: Size, vignette: CanvasGradient | null, grain: CanvasPattern | null) {
  if (vignette) {
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, size.w, size.h);
  }
  if (!grain) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = grain;
  ctx.fillRect(0, 0, size.w * size.dpr + 2, size.h * size.dpr + 2);
  ctx.restore();
}

export function ridgeLifts(specs: RidgeSpec[], w: number, h: number, scale: number, sunX: number) {
  return specs.map((spec) => {
    const list: number[] = [];
    for (let x = -4; x <= w + 4; x += 2) {
      const n = noise(x / (RIDGE * spec.span) + spec.seed, spec.seed);
      const peaky = (1 - Math.abs(2 * n - 1)) ** 1.3;
      const gap = 1 - 0.55 * Math.exp(-(((x - sunX) / (w * 0.13)) ** 2));
      const swell = 0.55 + 0.45 * noise(x / (RIDGE * 1.6) + spec.seed * 3, spec.seed + 5);
      list.push(spec.peak * scale * h * (0.3 + 0.7 * (spec.sharp * peaky + (1 - spec.sharp) * n)) * gap * swell);
    }
    return list;
  });
}

export function ridgePath(g: CanvasRenderingContext2D, lifts: number[], w: number, base: number, dir: number) {
  g.beginPath();
  g.moveTo(-4, base);
  for (let i = 0; i < lifts.length; i++) g.lineTo(i * 2 - 4, base - dir * lifts[i]);
  g.lineTo(w + 4, base);
  g.closePath();
}

export function depthRows(w: number, top: number, depth: number, count: number, length: number, spacing: number) {
  const rows: Row[] = [];
  const field = Math.max(w, FIELD);
  for (let i = 0; i < count; i++) {
    const s = i / (count - 1);
    const y = top + 1.5 + s ** 1.9 * depth;
    const gap = (((i + 1) / (count - 1)) ** 1.9 - s ** 1.9) * depth;
    const p = 0.045 + 0.955 * s ** 1.45;
    const len = length * p;
    const sp = len * spacing + 6;
    rows.push({ i, s, y, gap, p, len, sp, n: Math.ceil((field + len * 2) / sp) + 1, th: Math.max(0.7, 4 * p) });
  }
  return rows;
}

export type FleckStyle = { lightFar: Rgb; lightNear: Rgb; darkFar: Rgb; darkNear: Rgb; sheenLight: string; sheenDark: string; alpha: number; plump: number };

export function drawFlecks(ctx: CanvasRenderingContext2D, rows: Row[], w: number, t: number, style: FleckStyle) {
  for (const row of rows) {
    const light = new Path2D();
    const dark = new Path2D();
    const span = row.n * row.sp;
    const drift = t * 0.012 * row.p;
    const wave = row.s * 26 - t * 0.0009;
    const lift = Math.sin(wave);
    ctx.globalAlpha = Math.abs(lift) * (0.025 + 0.035 * row.s) * style.alpha;
    ctx.fillStyle = lift > 0 ? style.sheenLight : style.sheenDark;
    ctx.fillRect(0, row.y, w, row.gap + 0.5);
    const ry = Math.max(0.45, row.th * 0.4 * style.plump);
    for (let j = 0; j < row.n; j++) {
      const a = rand(row.i, j);
      const x = ((j * row.sp + a * row.sp * 0.8 + drift) % span) - row.len;
      if (x - row.len > w) continue;
      const b = rand(j + 40, row.i);
      const c = rand(row.i + 7, j + 13);
      const swell = 0.5 + 0.5 * Math.sin(wave + x * 0.0022 + b * 1.2);
      const rx = (row.len * (0.3 + 0.7 * b) * (0.35 + 0.65 * swell)) / 2;
      const y = row.y + (c - 0.5) * row.gap * 0.9;
      const path = a > 0.5 ? light : dark;
      path.moveTo(x + rx, y);
      path.ellipse(x, y, rx, ry * (0.6 + 0.8 * c), 0, 0, TAU);
    }
    ctx.globalAlpha = (0.13 + 0.1 * row.s) * style.alpha;
    ctx.fillStyle = rgb(style.lightFar, style.lightNear, row.s);
    ctx.fill(light);
    ctx.globalAlpha = (0.08 + 0.1 * row.s) * style.alpha;
    ctx.fillStyle = rgb(style.darkFar, style.darkNear, row.s);
    ctx.fill(dark);
  }
  ctx.globalAlpha = 1;
}

export function makeBirds(h: number, baseY: number, narrow: boolean) {
  const birds: Bird[] = [];
  for (let k = 0; k < 5; k++) birds.push({ offset: rand(k, 3) * 220 + k * 40, y: baseY + h * 0.07 * rand(k, 8), size: (narrow ? 5 : 7) + 4 * rand(k, 21), speed: 0.02 + 0.007 * rand(k, 4), phase: rand(k, 17) * TAU });
  return birds;
}

export function drawBirds(ctx: CanvasRenderingContext2D, birds: Bird[], w: number, t: number) {
  const span = w + 320;
  ctx.strokeStyle = "#fffdf4";
  ctx.fillStyle = "#fffdf4";
  ctx.lineCap = "round";
  for (const bird of birds) {
    const x = span - ((t * bird.speed + bird.offset) % span) - 160;
    const y = bird.y + Math.sin(t * 0.0007 + bird.phase) * 6;
    const s = bird.size;
    const flap = Math.sin(t * 0.0062 + bird.phase);
    ctx.lineWidth = s * 0.17;
    ctx.beginPath();
    ctx.moveTo(x - s, y - s * 0.45 * flap);
    ctx.quadraticCurveTo(x - s * 0.5, y - s * (0.3 + 0.35 * flap), x, y);
    ctx.quadraticCurveTo(x + s * 0.5, y - s * (0.3 + 0.35 * flap), x + s, y - s * 0.45 * flap);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x - s * 0.12, y + s * 0.03, s * 0.34, s * 0.11, 0, 0, TAU);
    ctx.fill();
  }
}

export function drawBlades(ctx: CanvasRenderingContext2D, blades: Blade[], h: number, t: number, tones: string[]) {
  for (const blade of blades) {
    const tipX = blade.x + blade.lean + Math.sin(t * 0.0011 + blade.phase) * blade.height * 0.04 + Math.sin(t * 0.0004 + blade.x * 0.003) * blade.height * 0.03;
    const tipY = h - blade.height;
    const midX = blade.x + blade.lean * 0.25;
    const midY = h - blade.height * 0.55;
    ctx.fillStyle = tones[Math.min(tones.length - 1, Math.floor(blade.tone * tones.length))];
    ctx.beginPath();
    ctx.moveTo(blade.x - blade.width, h + 4);
    ctx.quadraticCurveTo(midX - blade.width * 0.5, midY, tipX, tipY);
    ctx.quadraticCurveTo(midX + blade.width * 0.9, midY, blade.x + blade.width, h + 4);
    ctx.fill();
    if (!blade.head) continue;
    ctx.beginPath();
    ctx.ellipse(tipX, tipY, blade.width * 1.3, blade.height * 0.075, Math.atan2(tipX - midX, midY - tipY), 0, TAU);
    ctx.fill();
  }
}

export function runScene(canvas: HTMLCanvasElement, create: (ctx: CanvasRenderingContext2D) => Scene): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const ctx: CanvasRenderingContext2D = context;
  const scene = create(ctx);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ready = false;
  let last = 0;
  let frameId = 0;
  let pending = 0;
  let settle = 0;

  const measure = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return false;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scene.layout({ w, h, dpr });
    return true;
  };

  const frame = (t: number) => {
    if (ready && t - last >= 30) {
      last = t;
      scene.draw(t);
    }
    frameId = requestAnimationFrame(frame);
  };

  const onResize = () => {
    if (pending) return;
    pending = requestAnimationFrame((t) => {
      pending = 0;
      scene.release();
      ready = measure();
      window.clearTimeout(settle);
      if (!ready) return;
      settle = window.setTimeout(() => {
        scene.cache();
        if (still) scene.draw(STILL_AT);
      }, 240);
      last = t;
      scene.draw(still ? STILL_AT : t);
    });
  };

  ready = measure();
  if (ready) scene.cache();
  window.addEventListener("resize", onResize);
  if (still) {
    if (ready) scene.draw(STILL_AT);
  } else {
    frameId = requestAnimationFrame(frame);
  }

  return () => {
    window.removeEventListener("resize", onResize);
    cancelAnimationFrame(frameId);
    cancelAnimationFrame(pending);
    window.clearTimeout(settle);
    scene.release();
  };
}

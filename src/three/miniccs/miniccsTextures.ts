import * as THREE from 'three';
import { PCB_SPEC } from './miniccsSpec';

export interface PcbTextureBundle {
  topMap: THREE.CanvasTexture;
  topBumpMap: THREE.CanvasTexture;
  topRoughnessMap: THREE.CanvasTexture;
  bottomMap: THREE.CanvasTexture;
  bottomBumpMap: THREE.CanvasTexture;
  bottomRoughnessMap: THREE.CanvasTexture;
  brushedMetalRoughness: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

const TEX_W = 2048;
const TEX_H = 844; // Matches 51.0 x 21.0 mm ratio

/** Convert PCB physical mm (x ∈ [-25.5, 25.5], z ∈ [-10.5, 10.5]) to Top Canvas pixels */
function toTopPx(xMm: number, zMm: number): [number, number] {
  const u = (xMm + PCB_SPEC.lengthMm * 0.5) / PCB_SPEC.lengthMm;
  const v = (zMm + PCB_SPEC.widthMm * 0.5) / PCB_SPEC.widthMm;
  return [u * TEX_W, v * TEX_H];
}

/**
 * Bottom face geometry (`rotateX(+PI/2)`) maps shape `sy` directly to world `+Z`,
 * and `applyPlanarPcbUVs(..., true)` sets `v = (halfW - sy) / W`. With Three.js
 * `CanvasTexture` default `flipY = true`, `v = 1` samples `canvasY = 0` (top)
 * and `v = 0` samples `canvasY = TEX_H` (bottom). Mapping `zMm = -W/2 -> 0`
 * and `zMm = +W/2 -> TEX_H` aligns every bottom pad, via, and silkscreen 1:1
 * with the 3D components and through-holes.
 */
function toBottomPx(xMm: number, zMm: number): [number, number] {
  const u = (xMm + PCB_SPEC.lengthMm * 0.5) / PCB_SPEC.lengthMm;
  const v = (zMm + PCB_SPEC.widthMm * 0.5) / PCB_SPEC.widthMm;
  return [u * TEX_W, v * TEX_H];
}

function mmToPx(mm: number): number {
  return (mm / PCB_SPEC.lengthMm) * TEX_W;
}

function drawTrace(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  widthMm: number,
  mapper: (x: number, z: number) => [number, number],
  color = '#639e3a'
) {
  if (pts.length < 2) return;
  const wPx = mmToPx(widthMm);

  for (const [target, stroke, lw] of [
    [ctx, color, wPx],
    [bumpCtx, '#c6c6c6', wPx],
  ] as const) {
    target.save();
    target.strokeStyle = stroke;
    target.lineWidth = lw;
    target.lineCap = 'round';
    target.lineJoin = 'round';
    target.beginPath();
    const [x0, y0] = mapper(pts[0][0], pts[0][1]);
    target.moveTo(x0, y0);
    for (let i = 1; i < pts.length; i++) {
      const [xi, yi] = mapper(pts[i][0], pts[i][1]);
      target.lineTo(xi, yi);
    }
    target.stroke();
    target.restore();
  }
}

function drawVia(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  xMm: number,
  zMm: number,
  outerMm: number,
  drillMm: number,
  mapper: (x: number, z: number) => [number, number],
  isGoldPad = false
) {
  const [px, py] = mapper(xMm, zMm);
  const rOut = mmToPx(outerMm * 0.5);
  const rDrill = mmToPx(drillMm * 0.5);

  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, rOut, 0, Math.PI * 2);
  ctx.fillStyle = isGoldPad ? '#d9b54a' : '#65a23e';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px, py, rDrill, 0, Math.PI * 2);
  ctx.fillStyle = '#1d2b1a';
  ctx.fill();
  ctx.restore();

  if (isGoldPad) {
    bumpCtx.save();
    bumpCtx.beginPath();
    bumpCtx.arc(px, py, rOut, 0, Math.PI * 2);
    bumpCtx.fillStyle = '#e8e8e8';
    bumpCtx.fill();
    bumpCtx.beginPath();
    bumpCtx.arc(px, py, rDrill, 0, Math.PI * 2);
    bumpCtx.fillStyle = '#151515';
    bumpCtx.fill();
    bumpCtx.restore();

    roughCtx.save();
    roughCtx.beginPath();
    roughCtx.arc(px, py, rOut, 0, Math.PI * 2);
    roughCtx.fillStyle = '#2d2d2d';
    roughCtx.fill();
    roughCtx.restore();
  }
}

function drawGoldPadRect(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  xMm: number,
  zMm: number,
  wMm: number,
  hMm: number,
  rotDeg: number,
  mapper: (x: number, z: number) => [number, number],
  isBottom = false
) {
  const [px, py] = mapper(xMm, zMm);
  const wPx = mmToPx(wMm);
  const hPx = mmToPx(hMm);
  const rad = ((isBottom ? -rotDeg : rotDeg) * Math.PI) / 180;

  for (const [target, fill] of [
    [ctx, '#deb94d'],
    [bumpCtx, '#e6e6e6'],
    [roughCtx, '#2a2a2a'],
  ] as const) {
    target.save();
    target.translate(px, py);
    target.rotate(rad);
    target.fillStyle = fill;
    target.fillRect(-wPx * 0.5, -hPx * 0.5, wPx, hPx);
    target.restore();
  }
}

function drawGoldOvalPad(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  xMm: number,
  zMm: number,
  wMm: number,
  hMm: number,
  mapper: (x: number, z: number) => [number, number]
) {
  const [px, py] = mapper(xMm, zMm);
  const rx = mmToPx(wMm * 0.5);
  const ry = mmToPx(hMm * 0.5);
  const r = Math.min(rx, ry);

  const traceRoundRect = (target: CanvasRenderingContext2D) => {
    target.beginPath();
    target.moveTo(px - rx + r, py - ry);
    target.lineTo(px + rx - r, py - ry);
    target.arcTo(px + rx, py - ry, px + rx, py, r);
    target.arcTo(px + rx, py + ry, px + rx - r, py + ry, r);
    target.lineTo(px - rx + r, py + ry);
    target.arcTo(px - rx, py + ry, px - rx, py, r);
    target.arcTo(px - rx, py - ry, px - rx + r, py - ry, r);
    target.closePath();
  };

  for (const [target, fill] of [
    [ctx, '#deb94d'],
    [bumpCtx, '#e6e6e6'],
    [roughCtx, '#2a2a2a'],
  ] as const) {
    target.save();
    traceRoundRect(target);
    target.fillStyle = fill;
    target.fill();
    target.restore();
  }
}

function drawSoicPads(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  xMm: number,
  zMm: number,
  pinsPerSide: number,
  pitchMm: number,
  spanMm: number,
  rotDeg: number,
  mapper: (x: number, z: number) => [number, number],
  isBottom = false
) {
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfSpan = spanMm * 0.5;
  const start = -((pinsPerSide - 1) * pitchMm) * 0.5;

  for (const side of [-1, 1]) {
    for (let i = 0; i < pinsPerSide; i++) {
      const lx = side * halfSpan;
      const lz = start + i * pitchMm;
      const wx = xMm + lx * cos - lz * sin;
      const wz = zMm + lx * sin + lz * cos;
      drawGoldPadRect(ctx, bumpCtx, roughCtx, wx, wz, 1.45, 0.62, rotDeg, mapper, isBottom);
    }
  }
}

function drawLqfp48Pads(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  xMm: number,
  zMm: number,
  rotDeg: number
) {
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const pitch = 0.5;
  const offset = 4.35;
  const start = -5.5 * pitch;

  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 12; i++) {
      let lx = 0;
      let lz = 0;
      let padRot = rotDeg;
      const p = start + i * pitch;
      if (side === 0) {
        lx = -offset;
        lz = p;
        padRot = rotDeg;
      } else if (side === 1) {
        lx = offset;
        lz = p;
        padRot = rotDeg;
      } else if (side === 2) {
        lx = p;
        lz = -offset;
        padRot = rotDeg + 90;
      } else {
        lx = p;
        lz = offset;
        padRot = rotDeg + 90;
      }
      const wx = xMm + lx * cos - lz * sin;
      const wz = zMm + lx * sin + lz * cos;
      drawGoldPadRect(ctx, bumpCtx, roughCtx, wx, wz, 1.35, 0.3, padRot, toTopPx);
    }
  }
}

function drawCrouseWingedLogo(ctx: CanvasRenderingContext2D, xMm: number, zMm: number) {
  const [cx, cy] = toTopPx(xMm, zMm);
  const scale = mmToPx(1.0);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#f4f7f2';
  ctx.strokeStyle = '#f4f7f2';

  const barCount = 6;
  for (let i = 0; i < barCount; i++) {
    const t = i / (barCount - 1);
    const y = (t - 0.5) * 3.1 * scale;
    const width = (4.5 - Math.abs(t - 0.5) * 2.1) * scale;
    ctx.fillRect(-3.5 * scale, y - 0.15 * scale, width, 0.3 * scale);
  }
  ctx.beginPath();
  ctx.arc(0.9 * scale, 0, 1.6 * scale, Math.PI * 0.25, Math.PI * 1.75, false);
  ctx.lineWidth = 0.82 * scale;
  ctx.stroke();

  ctx.font = `700 ${Math.round(1.12 * scale)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('CROUSE  کروز', -0.2 * scale, 1.95 * scale);
  ctx.restore();
}

function drawSilkText(
  ctx: CanvasRenderingContext2D,
  text: string,
  xMm: number,
  zMm: number,
  sizeMm: number,
  mapper: (x: number, z: number) => [number, number],
  rotDeg = 0,
  align: CanvasTextAlign = 'center',
  bold = false
) {
  const [px, py] = mapper(xMm, zMm);
  ctx.save();
  ctx.translate(px, py);
  if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
  ctx.fillStyle = '#f3f6f0';
  ctx.font = `${bold ? '700' : '600'} ${Math.round(mmToPx(sizeMm))}px "Outfit", "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function createCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function buildTopPcbCanvases(): {
  albedo: HTMLCanvasElement;
  bump: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const [albedo, ctx] = createCanvas();
  const [bump, bumpCtx] = createCanvas();
  const [rough, roughCtx] = createCanvas();

  // Rich authentic Altium FR-4 olive-green soldermask + copper ground pour
  ctx.fillStyle = '#2f611c';
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  ctx.fillStyle = '#407c26';
  ctx.fillRect(mmToPx(0.75), mmToPx(0.75), TEX_W - mmToPx(1.5), TEX_H - mmToPx(1.5));

  // Subtle fiberglass micro-weave
  ctx.strokeStyle = 'rgba(20, 48, 12, 0.15)';
  ctx.lineWidth = 2;
  for (let i = 0; i < TEX_W; i += 14) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, TEX_H);
    ctx.stroke();
  }
  for (let j = 0; j < TEX_H; j += 14) {
    ctx.beginPath();
    ctx.moveTo(0, j);
    ctx.lineTo(TEX_W, j);
    ctx.stroke();
  }

  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, TEX_W, TEX_H);
  roughCtx.fillStyle = '#626262';
  roughCtx.fillRect(0, 0, TEX_W, TEX_H);

  const drawClearance = (pts: Array<[number, number]>, wMm: number) => {
    ctx.save();
    ctx.strokeStyle = '#275317';
    ctx.lineWidth = mmToPx(wMm);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const [x0, y0] = toTopPx(pts[0][0], pts[0][1]);
    ctx.moveTo(x0, y0);
    for (let i = 1; i < pts.length; i++) {
      const [xi, yi] = toTopPx(pts[i][0], pts[i][1]);
      ctx.lineTo(xi, yi);
    }
    ctx.stroke();
    ctx.restore();
  };

  const traceBundles: Array<Array<[number, number]>> = [
    [[-10.2, -5.0], [-7.5, -5.0], [-5.2, -2.7]],
    [[-10.2, -3.7], [-7.8, -3.7], [-5.6, -1.5]],
    [[-10.2, -2.4], [-8.0, -2.4], [-5.8, -0.2]],
    [[-10.2, -1.1], [-8.6, -1.1], [-6.4, 1.1]],
    [[-10.4, 3.6], [-8.4, 3.6], [-5.4, 1.8]],
    [[-10.4, 4.9], [-8.8, 4.9], [-6.8, 6.2]],
    [[-10.4, 6.2], [-9.2, 6.2], [-11.3, 7.4]],
    [[2.5, -3.0], [4.5, -3.0], [6.0, -3.0]],
    [[2.8, -1.8], [4.8, -1.8], [6.0, -1.8]],
    [[2.4, -0.5], [4.4, -0.5], [6.0, -0.5]],
    [[11.2, -4.5], [13.2, -4.5], [15.0, -3.5], [17.5, -3.5]],
    [[11.2, -3.2], [13.6, -3.2], [15.4, -1.0], [17.5, -1.0]],
    [[11.2, -1.9], [14.0, -1.9], [15.8, 1.0], [17.5, 1.0]],
    [[11.2, 2.2], [13.5, 2.2], [16.0, 3.5], [17.5, 3.5]],
    [[0.4, -4.6], [0.4, -8.1]],
    [[-2.0, -4.6], [-2.0, -8.1]],
    [[3.0, -4.2], [3.0, -8.1]],
    [[5.5, -4.4], [5.5, -8.1]],
    [[1.4, 4.0], [3.5, 6.2], [5.5, 7.2]],
    [[2.2, 3.2], [4.0, 3.4], [5.5, 3.4]],
    [[-15.8, -5.0], [-19.5, -7.62]],
    [[-15.8, -2.5], [-19.5, -2.54]],
    [[-15.8, 3.8], [-19.5, 2.54]],
    [[-15.8, 6.2], [-19.5, 7.62]],
  ];

  for (const pts of traceBundles) {
    drawClearance(pts, 0.72);
    drawTrace(ctx, bumpCtx, pts, 0.34, toTopPx, '#569732');
  }

  // ENIG Gold Footprints
  drawLqfp48Pads(ctx, bumpCtx, roughCtx, -1.6, 0.1, 45);
  drawSoicPads(ctx, bumpCtx, roughCtx, -12.9, -2.9, 7, 1.27, 5.4, 0, toTopPx);
  drawSoicPads(ctx, bumpCtx, roughCtx, -13.1, 4.9, 4, 1.27, 5.4, 0, toTopPx);
  drawSoicPads(ctx, bumpCtx, roughCtx, 8.6, -3.5, 8, 1.27, 5.4, 0, toTopPx);

  // USB-A 4 large gold SMD signal pads + 2 oval shield mounting pads
  for (const z of [-3.5, -1.0, 1.0, 3.5]) {
    drawGoldPadRect(ctx, bumpCtx, roughCtx, 17.4, z, 3.8, 1.25, 0, toTopPx);
  }
  for (const z of [-6.4, 6.4]) {
    drawGoldOvalPad(ctx, bumpCtx, roughCtx, 20.6, z, 4.2, 2.55, toTopPx);
    drawVia(ctx, bumpCtx, roughCtx, 20.6, z, 2.2, 1.3, toTopPx, true);
  }

  // Phoenix 4-pin through-hole oval gold pads
  for (const z of [-7.62, -2.54, 2.54, 7.62]) {
    drawGoldOvalPad(ctx, bumpCtx, roughCtx, -19.5, z, 3.6, 2.5, toTopPx);
    drawVia(ctx, bumpCtx, roughCtx, -19.5, z, 2.2, 1.4, toTopPx, true);
  }

  // SWD 5-pin Header H3
  const swdXs = [-4.6, -2.06, 0.48, 3.02, 5.56];
  drawGoldPadRect(ctx, bumpCtx, roughCtx, swdXs[0], -8.1, 1.88, 1.88, 0, toTopPx);
  drawVia(ctx, bumpCtx, roughCtx, swdXs[0], -8.1, 1.6, 0.95, toTopPx, true);
  for (let i = 1; i < swdXs.length; i++) {
    drawVia(ctx, bumpCtx, roughCtx, swdXs[i], -8.1, 1.98, 0.98, toTopPx, true);
  }
  ctx.save();
  ctx.strokeStyle = '#f2f5ef';
  ctx.lineWidth = mmToPx(0.16);
  const [hx1, hy1] = toTopPx(-5.9, -9.45);
  const [hx2, hy2] = toTopPx(6.85, -6.75);
  ctx.strokeRect(hx1, hy1, hx2 - hx1, hy2 - hy1);
  ctx.restore();

  // BOOT0 2-pin diagonal pads
  drawVia(ctx, bumpCtx, roughCtx, -7.8, -1.2, 1.75, 0.85, toTopPx, true);
  drawVia(ctx, bumpCtx, roughCtx, -6.1, -2.9, 1.75, 0.85, toTopPx, true);

  // CANRES 2-pin bottom-left pads
  drawVia(ctx, bumpCtx, roughCtx, -15.5, 9.0, 1.8, 0.88, toTopPx, true);
  drawVia(ctx, bumpCtx, roughCtx, -13.0, 9.0, 1.8, 0.88, toTopPx, true);

  // PLCC LED2 / LED3 & Diode pads
  for (const lz of [3.4, 7.2]) {
    drawGoldPadRect(ctx, bumpCtx, roughCtx, 4.0, lz - 0.82, 1.15, 0.95, 0, toTopPx);
    drawGoldPadRect(ctx, bumpCtx, roughCtx, 4.0, lz + 0.82, 1.15, 0.95, 0, toTopPx);
    drawGoldPadRect(ctx, bumpCtx, roughCtx, 7.0, lz - 0.82, 1.15, 0.95, 0, toTopPx);
    drawGoldPadRect(ctx, bumpCtx, roughCtx, 7.0, lz + 0.82, 1.15, 0.95, 0, toTopPx);
  }
  drawGoldPadRect(ctx, bumpCtx, roughCtx, 10.9, 3.45, 2.25, 1.45, 0, toTopPx);
  drawGoldPadRect(ctx, bumpCtx, roughCtx, 10.9, 7.95, 2.25, 1.45, 0, toTopPx);

  // Stitching vias
  const topVias: Array<[number, number]> = [
    [-10.1, -6.8], [-9.2, -5.8], [-6.8, -5.2], [-3.8, -5.4],
    [3.5, -4.8], [6.2, -6.0], [12.0, -6.8], [15.4, -4.2],
    [-10.4, 1.2], [-9.5, 2.8], [-10.0, 6.9], [-5.2, 7.6],
    [1.8, 8.8], [9.6, 1.1], [13.2, 3.6], [14.5, 4.2],
  ];
  for (const [vx, vz] of topVias) {
    drawVia(ctx, bumpCtx, roughCtx, vx, vz, 0.65, 0.32, toTopPx, false);
  }

  // Crisp White Top Silkscreen (board identity + generic reference markers)
  drawCrouseWingedLogo(ctx, -9.2, -7.8);
  drawSilkText(ctx, 'MINICCS V.1', -6.8, 8.8, 1.75, toTopPx, 0, 'center', true);
  drawSilkText(ctx, 'GND', -4.6, -9.8, 0.88, toTopPx, 0, 'center');
  drawSilkText(ctx, 'SWLCK', 0.45, -9.8, 0.88, toTopPx, 0, 'center');
  drawSilkText(ctx, '3V3', 5.5, -9.8, 0.88, toTopPx, 0, 'center');
  drawSilkText(ctx, 'NRST', -2.0, -6.0, 0.86, toTopPx, 0, 'center');
  drawSilkText(ctx, 'SWDIO', 3.2, -6.0, 0.86, toTopPx, 0, 'center');
  drawSilkText(ctx, 'BOOT0', -8.8, 0.3, 1.18, toTopPx, -45, 'center');
  drawSilkText(ctx, 'CANRES', -14.3, 7.5, 0.88, toTopPx, 0, 'center');
  drawSilkText(ctx, 'MCU', 2.4, -3.9, 1.0, toTopPx, 45, 'center');
  drawSilkText(ctx, 'U1', -13.1, 2.1, 0.92, toTopPx, 0, 'center');
  drawSilkText(ctx, 'U7', 8.6, -9.2, 0.95, toTopPx, 0, 'center');
  drawSilkText(ctx, 'Y2', 11.4, -9.2, 0.95, toTopPx, 0, 'center');
  drawSilkText(ctx, 'Y1', -4.7, 1.6, 0.82, toTopPx, -45, 'center');
  drawSilkText(ctx, 'LED2', 3.7, 2.2, 0.85, toTopPx, -90, 'center');
  drawSilkText(ctx, 'LED1', 1.6, 8.2, 0.85, toTopPx, -90, 'center');
  drawSilkText(ctx, 'LED3', 8.5, 9.5, 0.92, toTopPx, 0, 'center');
  drawSilkText(ctx, 'DTX', 10.6, 1.9, 0.86, toTopPx, 0, 'center');
  drawSilkText(ctx, 'DRX', 10.6, 3.0, 0.86, toTopPx, 0, 'center');
  drawSilkText(ctx, 'DS1', 12.6, 9.6, 0.92, toTopPx, 0, 'center');

  return { albedo, bump, rough };
}

function buildBottomPcbCanvases(): {
  albedo: HTMLCanvasElement;
  bump: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const [albedo, ctx] = createCanvas();
  const [bump, bumpCtx] = createCanvas();
  const [rough, roughCtx] = createCanvas();

  // Rich authentic Altium FR-4 olive-green bottom soldermask
  ctx.fillStyle = '#2e601b';
  ctx.fillRect(0, 0, TEX_W, TEX_H);
  ctx.fillStyle = '#3f7924';
  ctx.fillRect(mmToPx(0.75), mmToPx(0.75), TEX_W - mmToPx(1.5), TEX_H - mmToPx(1.5));

  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, TEX_W, TEX_H);
  roughCtx.fillStyle = '#626262';
  roughCtx.fillRect(0, 0, TEX_W, TEX_H);

  const drawBottomClearance = (pts: Array<[number, number]>, wMm: number) => {
    ctx.save();
    ctx.strokeStyle = '#265216';
    ctx.lineWidth = mmToPx(wMm);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const [x0, y0] = toBottomPx(pts[0][0], pts[0][1]);
    ctx.moveTo(x0, y0);
    for (let i = 1; i < pts.length; i++) {
      const [xi, yi] = toBottomPx(pts[i][0], pts[i][1]);
      ctx.lineTo(xi, yi);
    }
    ctx.stroke();
    ctx.restore();
  };

  // Authentic dense multi-lane bottom copper bus routing matching real bottom PCB
  const bottomTraces: Array<Array<[number, number]>> = [
    [[18.2, -1.1], [15.0, -1.1], [12.5, 4.0], [10.9, 6.4]],
    [[18.2, 2.5], [14.5, 2.5], [11.0, 0.2], [5.5, 0.2]],
    [[10.9, 6.4], [6.5, 8.8], [-5.5, 8.8], [-11.5, 6.8]],
    [[10.9, 7.6], [6.0, 9.6], [-7.5, 9.6]],
    [[-9.5, 4.3], [-4.0, -1.2], [3.5, -1.2], [8.6, -1.2]],
    [[-8.2, 2.8], [-3.0, -2.4], [4.5, -2.4], [8.6, -2.4]],
    [[-7.0, 1.5], [-2.0, -3.5], [5.5, -3.5], [8.6, -3.5]],
    [[-6.0, 0.4], [-1.0, -4.6], [4.0, -4.6]],
    [[-11.5, 1.8], [-15.0, -1.8], [-19.5, -2.54]],
    [[-11.8, 5.2], [-15.2, 7.3], [-19.5, 7.62]],
    [[-19.5, -7.62], [-22.9, -4.9]],
    [[-19.5, 2.54], [-22.9, 4.9]],
    [[3.0, -8.1], [1.2, -5.2], [-3.5, -5.2]],
    [[5.5, -8.1], [4.2, -6.0], [-1.8, -6.0]],
    [[13.5, -5.0], [10.5, -5.0], [8.6, -2.4]],
  ];

  for (const pts of bottomTraces) {
    drawBottomClearance(pts, 0.72);
    drawTrace(ctx, bumpCtx, pts, 0.34, toBottomPx, '#549630');
  }

  // Bottom stitching vias matching center routing cluster
  const bottomVias: Array<[number, number]> = [
    [1.8, -3.0], [0.4, -2.0], [-1.2, -1.4], [-3.8, -2.5],
    [3.6, -4.8], [5.2, -5.4], [-4.5, 2.2], [-2.5, 3.0],
    [7.2, 3.8], [13.2, 4.2], [-16.2, -4.4], [-17.4, 2.5],
  ];
  for (const [vx, vz] of bottomVias) {
    drawVia(ctx, bumpCtx, roughCtx, vx, vz, 0.72, 0.34, toBottomPx, false);
  }

  // Exact +45° bottom SOIC-14 pads aligned 1:1 with the rotated U2 multiplexer at (-9.5, 4.3)
  drawSoicPads(ctx, bumpCtx, roughCtx, -9.5, 4.3, 7, 1.27, 5.4, 45, toBottomPx, false);

  // Large gold oval pads for Phoenix 4-pin header & USB shield tabs
  for (const z of [-7.62, -2.54, 2.54, 7.62]) {
    drawGoldOvalPad(ctx, bumpCtx, roughCtx, -19.5, z, 3.7, 2.6, toBottomPx);
    drawVia(ctx, bumpCtx, roughCtx, -19.5, z, 2.2, 1.35, toBottomPx, true);
  }
  for (const z of [-6.4, 6.4]) {
    drawGoldOvalPad(ctx, bumpCtx, roughCtx, 20.6, z, 4.2, 2.6, toBottomPx);
    drawVia(ctx, bumpCtx, roughCtx, 20.6, z, 2.15, 1.3, toBottomPx, true);
  }

  const swdXs = [-4.6, -2.06, 0.48, 3.02, 5.56];
  drawGoldPadRect(ctx, bumpCtx, roughCtx, swdXs[0], -8.1, 1.88, 1.88, 0, toBottomPx, false);
  drawVia(ctx, bumpCtx, roughCtx, swdXs[0], -8.1, 1.6, 0.95, toBottomPx, true);
  for (let i = 1; i < swdXs.length; i++) {
    drawVia(ctx, bumpCtx, roughCtx, swdXs[i], -8.1, 1.98, 0.98, toBottomPx, true);
  }
  drawVia(ctx, bumpCtx, roughCtx, -7.8, -1.2, 1.75, 0.85, toBottomPx, true);
  drawVia(ctx, bumpCtx, roughCtx, -6.1, -2.9, 1.75, 0.85, toBottomPx, true);
  drawVia(ctx, bumpCtx, roughCtx, -15.5, 9.0, 1.8, 0.88, toBottomPx, true);
  drawVia(ctx, bumpCtx, roughCtx, -13.0, 9.0, 1.8, 0.88, toBottomPx, true);

  // Inductor & RCAN pads
  drawGoldPadRect(ctx, bumpCtx, roughCtx, 9.0, 6.4, 1.4, 3.4, 0, toBottomPx, false);
  drawGoldPadRect(ctx, bumpCtx, roughCtx, 12.8, 6.4, 1.4, 3.4, 0, toBottomPx, false);
  drawGoldPadRect(ctx, bumpCtx, roughCtx, -16.8, 7.3, 1.1, 1.7, 0, toBottomPx, false);
  drawGoldPadRect(ctx, bumpCtx, roughCtx, -13.6, 7.3, 1.1, 1.7, 0, toBottomPx, false);

  // SOT-23-5 gold pads under U6 (z=-1.1) and U5 (z=+2.5)
  for (const uz of [-1.1, 2.5]) {
    for (const pz of [-0.95, 0, 0.95]) {
      drawGoldPadRect(ctx, bumpCtx, roughCtx, 19.65, uz + pz, 1.0, 0.52, 0, toBottomPx, false);
    }
    for (const pz of [-0.95, 0.95]) {
      drawGoldPadRect(ctx, bumpCtx, roughCtx, 16.75, uz + pz, 1.0, 0.52, 0, toBottomPx, false);
    }
  }

  // SOT-23-3 gold pads under Di3 (z=-4.9) and Di4 (z=+4.9)
  for (const dz of [-4.9, 4.9]) {
    drawGoldPadRect(ctx, bumpCtx, roughCtx, -21.6, dz - 0.95, 0.95, 0.55, 0, toBottomPx, false);
    drawGoldPadRect(ctx, bumpCtx, roughCtx, -21.6, dz + 0.95, 0.95, 0.55, 0, toBottomPx, false);
    drawGoldPadRect(ctx, bumpCtx, roughCtx, -24.1, dz, 0.95, 0.55, 0, toBottomPx, false);
  }

  // Gold pads under bottom capacitors & resistors
  const bottomSmallPads: Array<[number, number, number, number]> = [
    [14.9, -4.35, 1.0, 0.75], [14.9, -2.45, 1.0, 0.75], // C7
    [14.0, -0.55, 1.0, 0.75], [14.0, 1.35, 1.0, 0.75], // C1
    [-16.25, -2.0, 0.75, 1.0], [-14.35, -2.0, 0.75, 1.0], // C20
    [-16.25, -0.5, 0.75, 1.0], [-14.35, -0.5, 0.75, 1.0], // C19
    [-13.0, -4.85, 1.25, 0.8], [-13.0, -2.95, 1.25, 0.8], // R16
    [-14.75, -7.1, 0.8, 1.25], [-12.85, -7.1, 0.8, 1.25], // R17
    [7.85, -2.4, 0.7, 0.75], [9.35, -2.4, 0.7, 0.75], // R15
    [7.85, -1.1, 0.7, 0.75], [9.35, -1.1, 0.7, 0.75], // R21
    [7.85, 0.2, 0.7, 0.75], [9.35, 0.2, 0.7, 0.75], // R22
  ];
  for (const [px, pz, pw, ph] of bottomSmallPads) {
    drawGoldPadRect(ctx, bumpCtx, roughCtx, px, pz, pw, ph, 0, toBottomPx, false);
  }

  // White silkscreen outlines around CAN ESD protection guards
  ctx.save();
  ctx.strokeStyle = '#f2f5ef';
  ctx.lineWidth = mmToPx(0.18);
  for (const dz of [-4.9, 4.9]) {
    const [x1, y1] = toBottomPx(-24.4, dz - 1.75);
    const [x2, y2] = toBottomPx(-21.4, dz + 1.75);
    ctx.strokeRect(
      Math.min(x1, x2),
      Math.min(y1, y2),
      Math.abs(x2 - x1),
      Math.abs(y2 - y1)
    );
  }
  ctx.restore();

  // Mirror-corrected bottom silkscreen labels
  const drawBottomSilk = (text: string, xMm: number, zMm: number, sizeMm: number, rotDeg = 0) => {
    const [px, py] = toBottomPx(xMm, zMm);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(-1, 1);
    if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.fillStyle = '#f3f6f0';
    ctx.font = `600 ${Math.round(mmToPx(sizeMm))}px "Outfit", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };

  drawBottomSilk('L_CANHS_H', -24.7, -4.9, 0.88, -90);
  drawBottomSilk('L_CANLS_H', -24.7, 4.9, 0.88, -90);
  drawBottomSilk('Di3', -22.9, -7.4, 0.9, 0);
  drawBottomSilk('U2', -5.4, 0.1, 1.0, 0);
  drawBottomSilk('RCAN', -15.2, 5.5, 0.92, 0);
  drawBottomSilk('L1', 8.0, 5.0, 0.95, 0);
  drawBottomSilk('U6', 16.0, -1.1, 0.92, 90);
  drawBottomSilk('U5', 16.0, 2.5, 0.92, 90);

  return { albedo, bump, rough };
}

function buildBrushedMetalRoughnessCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#484848';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const v = 52 + Math.round(((Math.sin(y * 1.7) + Math.cos(y * 0.43)) * 0.5 + 0.5) * 30);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 512, 1);
  }
  return canvas;
}

function buildContactShadowCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 128, 28, 256, 128, 240);
  grad.addColorStop(0, 'rgba(2, 6, 16, 0.56)');
  grad.addColorStop(0.55, 'rgba(2, 6, 16, 0.22)');
  grad.addColorStop(1, 'rgba(2, 6, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  return canvas;
}

/**
 * Generates an authentic clean matte-charcoal molded IC epoxy top texture
 * featuring ONLY the subtle Pin-1 orientation marker dot (no confidential part
 * numbers, vendor logos, or serial markings exposed).
 */
export function createCleanIcTopTexture(
  pin1Corner: 'left' | 'bottom-left' | 'bottom-right' | 'top-left' = 'top-left',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#20242a';
  ctx.fillRect(0, 0, 256, 256);

  // Fine industrial epoxy molding micro-texture
  for (let i = 0; i < 900; i++) {
    const x = (i * 53) % 256;
    const y = (i * 131) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle beveled outer edge frame
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 246);

  // Clean white Pin-1 index dot matching real Altium 3D renders
  let dotX = 44;
  let dotY = 44;
  if (pin1Corner === 'bottom-right') {
    dotX = 212;
    dotY = 212;
  } else if (pin1Corner === 'bottom-left') {
    dotX = 44;
    dotY = 212;
  } else if (pin1Corner === 'left') {
    dotX = 36;
    dotY = 128;
  }
  ctx.beginPath();
  ctx.arc(dotX, dotY, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#e7ecef';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

let cachedPcbCanvases: {
  top: ReturnType<typeof buildTopPcbCanvases>;
  bottom: ReturnType<typeof buildBottomPcbCanvases>;
  brushedCanvas: HTMLCanvasElement;
  shadowCanvas: HTMLCanvasElement;
} | null = null;

function getSharedPcbCanvases() {
  if (!cachedPcbCanvases) {
    cachedPcbCanvases = {
      top: buildTopPcbCanvases(),
      bottom: buildBottomPcbCanvases(),
      brushedCanvas: buildBrushedMetalRoughnessCanvas(),
      shadowCanvas: buildContactShadowCanvas(),
    };
  }
  return cachedPcbCanvases;
}

export function createMiniCcsPcbTextures(maxAnisotropy: number): PcbTextureBundle {
  const { top, bottom, brushedCanvas, shadowCanvas } = getSharedPcbCanvases();

  const makeTex = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const topMap = makeTex(top.albedo, true);
  const topBumpMap = makeTex(top.bump, false);
  const topRoughnessMap = makeTex(top.rough, false);
  const bottomMap = makeTex(bottom.albedo, true);
  const bottomBumpMap = makeTex(bottom.bump, false);
  const bottomRoughnessMap = makeTex(bottom.rough, false);
  const brushedMetalRoughness = makeTex(brushedCanvas, false);
  brushedMetalRoughness.wrapS = THREE.RepeatWrapping;
  brushedMetalRoughness.wrapT = THREE.RepeatWrapping;

  const contactShadowMap = makeTex(shadowCanvas, true);

  return {
    topMap,
    topBumpMap,
    topRoughnessMap,
    bottomMap,
    bottomBumpMap,
    bottomRoughnessMap,
    brushedMetalRoughness,
    contactShadowMap,
    dispose: () => {
      topMap.dispose();
      topBumpMap.dispose();
      topRoughnessMap.dispose();
      bottomMap.dispose();
      bottomBumpMap.dispose();
      bottomRoughnessMap.dispose();
      brushedMetalRoughness.dispose();
      contactShadowMap.dispose();
    },
  };
}

// Procedural B-mode ultrasound rendering — pure canvas, no libraries.
// Fakes a transvaginal left-ovary view: sector scan, speckle noise, depth
// gradient, tissue layers, an anechoic cyst with posterior acoustic
// enhancement, and measurement calipers. Freeze-frame when scanning=false.
import { useEffect, useRef } from 'react';

const W = 380;
const H = 260;
const AX = W / 2; // fan apex
const AY = 4;
const HALF = (75 * Math.PI) / 360; // 37.5° half-angle
const R_MIN = 16;
const R_MAX = 246;
const PX_PER_CM = 23.6; // 3.6 cm cyst → ~85 px
const CALIPER = '#E8D44D';
const LABEL = '#8d8d8d';
const MONO = '9px ui-monospace, "SF Mono", Menlo, monospace';

// Deterministic RNG so the frozen frame is stable across re-renders.
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface UltrasoundViewProps {
  sizeCm: number;
  scanning: boolean;
}

export default function UltrasoundView({ sizeCm, scanning }: UltrasoundViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Cyst geometry: ~55% depth, slightly left of center.
    const ccx = AX - 26;
    const ccy = AY + R_MIN + (R_MAX - R_MIN) * 0.55;
    const rx = Math.max((sizeCm * PX_PER_CM) / 2, 8);
    const ry = rx * 0.78;

    const rng = mulberry32(7);
    const n = W * H;
    const base = new Float32Array(n);
    const mask = new Uint8Array(n);
    const noise = new Float32Array(n);

    // Curved echogenic streaks: constant-radius arcs read as tissue layers.
    const layers = [
      { r: 74, w: 6, g: 22 },
      { r: 120, w: 8, g: 16 },
      { r: 172, w: 7, g: 13 },
    ];

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        noise[i] = 0.5 + rng();
        const dx = x - AX;
        const dy = y - AY;
        const r = Math.sqrt(dx * dx + dy * dy);
        const a = Math.atan2(dx, dy); // angle off vertical
        if (r < R_MIN || r > R_MAX || Math.abs(a) > HALF) continue;
        mask[i] = 1;

        const depth = (r - R_MIN) / (R_MAX - R_MIN);
        let v = 108 * (1 - 0.55 * depth); // brighter near apex, darker deep
        v += 9 * Math.sin(r * 0.085); // soft banding
        if (r < 46) v += 26 * (1 - r / 46); // near-field glow
        for (const L of layers) {
          v += L.g * Math.exp(-((r - L.r) ** 2) / (2 * L.w * L.w)) * (0.7 + 0.3 * Math.sin(a * 5 + L.r));
        }
        const edge = (HALF - Math.abs(a)) / 0.07;
        if (edge < 1) v *= Math.max(edge, 0);

        // Posterior acoustic enhancement: brighter column below the cyst.
        if (y > ccy + ry * 0.5) {
          const lateral = Math.exp(-((x - ccx) ** 2) / (2 * (rx * 0.7) ** 2));
          const below =
            Math.min((y - (ccy + ry * 0.5)) / 26, 1) * Math.max(1 - (y - (ccy + ry)) / 130, 0);
          v *= 1 + 0.6 * lateral * Math.max(below, 0);
        }

        // Anechoic cyst with a slightly brighter rim.
        const ex = (x - ccx) / rx;
        const ey = (y - ccy) / ry;
        const d2 = ex * ex + ey * ey;
        if (d2 < 1) v = v * 0.05 + 3;
        else if (d2 < 1.5) v *= 1 + (0.35 * (1.5 - d2)) / 0.5;

        base[i] = v;
      }
    }

    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const offCtx = off.getContext('2d');
    if (!offCtx) return;
    const img = offCtx.createImageData(W, H);
    const px = img.data;

    const shimmer = () => {
      // Regenerate ~8% of speckle each tick for the live shimmer.
      const count = (n * 0.08) | 0;
      for (let k = 0; k < count; k++) {
        noise[(rng() * n) | 0] = 0.5 + rng();
      }
    };

    const compose = () => {
      for (let i = 0; i < n; i++) {
        const c = mask[i] ? Math.min(base[i] * noise[i], 255) : 0;
        const j = i * 4;
        px[j] = c;
        px[j + 1] = c;
        px[j + 2] = c;
        px[j + 3] = 255;
      }
      offCtx.putImageData(img, 0, 0);
    };

    const drawSweep = (t: number) => {
      const ang = -HALF + ((t % 2400) / 2400) * 2 * HALF;
      for (let k = 0; k < 4; k++) {
        const a = ang - k * 0.02;
        ctx.strokeStyle = `rgba(255,255,255,${0.16 / (k + 1)})`;
        ctx.lineWidth = k === 0 ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(AX + R_MIN * Math.sin(a), AY + R_MIN * Math.cos(a));
        ctx.lineTo(AX + R_MAX * Math.sin(a), AY + R_MAX * Math.cos(a));
        ctx.stroke();
      }
    };

    const drawLabels = () => {
      ctx.font = MONO;
      ctx.fillStyle = LABEL;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillText('LT OVARY · TV', 10, 15);
      ctx.fillText('68 bpm', 10, H - 9);
      ctx.textAlign = 'right';
      ctx.fillText('SELENE HOME US', W - 10, 15);
      // Depth scale down the right edge: 0—2—4—6 cm.
      const perCm = (R_MAX - R_MIN) / 6;
      for (let cm = 0; cm <= 6; cm += 2) {
        const y = AY + R_MIN + cm * perCm;
        ctx.strokeStyle = LABEL;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(W - 20, y);
        ctx.lineTo(W - 14, y);
        ctx.stroke();
        ctx.fillText(String(cm), W - 24, y + 3);
      }
      ctx.fillText('cm', W - 14, AY + R_MIN + 6 * perCm + 13);
    };

    const drawCalipers = () => {
      const p1x = ccx - rx;
      const p2x = ccx + rx;
      ctx.strokeStyle = CALIPER;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(p1x, ccy);
      ctx.lineTo(p2x, ccy);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const cx of [p1x, p2x]) {
        ctx.beginPath();
        ctx.moveTo(cx - 5, ccy);
        ctx.lineTo(cx + 5, ccy);
        ctx.moveTo(cx, ccy - 5);
        ctx.lineTo(cx, ccy + 5);
        ctx.stroke();
      }
      ctx.font = MONO;
      ctx.fillStyle = CALIPER;
      ctx.textAlign = 'left';
      ctx.fillText(`D ${sizeCm.toFixed(2)} cm`, p2x + 10, ccy + 3);
    };

    const render = (t: number) => {
      compose();
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(off, 0, 0);
      if (scanning) drawSweep(t);
      drawLabels();
      if (!scanning) drawCalipers();
    };

    if (!scanning) {
      render(0); // frozen frame with calipers
      return;
    }

    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      if (t - last > 66) {
        // ~15 fps speckle shimmer
        shimmer();
        last = t;
      }
      render(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sizeCm, scanning]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: W, height: H, maxWidth: '100%', display: 'block', margin: '0 auto' }}
    />
  );
}

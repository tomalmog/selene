// "Live" ultrasound view: a real transvaginal still (CC BY-SA, see Scan page
// attribution) animated with probe-hand jitter, shimmering speckle grain, and a
// step-choreographed drift so the agent's spoken directions visibly steer the
// cyst into frame. Reads as a live cine loop without fabricating imagery.
import { useEffect, useRef, type CSSProperties } from 'react';

const mono: CSSProperties = {
  position: 'absolute',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  fontSize: 10,
  letterSpacing: '0.08em',
  color: 'rgba(255,255,255,0.75)',
  zIndex: 3,
};

// One transform per guidance step: far off-target → centered and sharp.
const STEP_TRANSFORMS = [
  'translate(30%, -10%) scale(1.45)',
  'translate(16%, -2%) scale(1.34)',
  'translate(6%, 4%) scale(1.24)',
  'translate(0%, 0%) scale(1.14)',
  'translate(0%, 0%) scale(1.12)',
];

export default function LiveScanView({ step, caption }: { step: number; caption: string }) {
  const grainRef = useRef<HTMLCanvasElement>(null);

  // Shimmering speckle: refresh a small noise canvas ~11fps.
  useEffect(() => {
    const canvas = grainRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height } = canvas;
    let raf = 0;
    let last = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 90) return;
      last = t;
      const img = ctx.createImageData(width, height);
      const px = img.data;
      for (let i = 0; i < px.length; i += 4) {
        const v = Math.random() * 255;
        px[i] = px[i + 1] = px[i + 2] = v;
        px[i + 3] = 46;
      }
      ctx.putImageData(img, 0, 0);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const t = STEP_TRANSFORMS[Math.min(step, STEP_TRANSFORMS.length - 1)];
  const settling = step >= 3;

  return (
    <div style={{ position: 'relative', overflow: 'hidden', background: '#000', aspectRatio: '854/622' }}>
      {/* probe drift (steered by the agent) + constant hand jitter */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: t,
          transition: 'transform 1.7s cubic-bezier(0.45, 0, 0.25, 1), filter 1.7s ease',
          filter: settling ? 'blur(0px)' : 'blur(1.1px)',
        }}
      >
        <div className="probe-jitter" style={{ position: 'absolute', inset: 0 }}>
          <img
            src="/scans/cyst-large.png"
            alt="Live ultrasound"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
      </div>

      {/* shimmering acoustic grain */}
      <canvas
        ref={grainRef}
        width={160}
        height={116}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          mixBlendMode: 'overlay',
          opacity: 0.85,
          zIndex: 2,
          pointerEvents: 'none',
        }}
      />

      <div style={{ ...mono, top: 10, left: 12 }}>LT OVARY · TV</div>
      <div style={{ ...mono, top: 10, right: 12, display: 'flex', alignItems: 'center', gap: 5 }}>
        <span className="live-blink" style={{ width: 6, height: 6, borderRadius: '50%', background: '#c94f4f', display: 'inline-block' }} />
        LIVE
      </div>
      <div style={{ ...mono, bottom: 34, left: 12 }}>68 BPM</div>
      <div style={{ ...mono, bottom: 34, right: 12 }}>SELENE HOME US</div>

      {/* the agent speaking, on the image itself */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: '26px 16px 9px',
          textAlign: 'center',
          background: 'linear-gradient(transparent, rgba(0,0,0,0.75))',
          zIndex: 3,
        }}
      >
        <em style={{ fontFamily: 'var(--font-display)', fontSize: 14.5, color: 'rgba(255,255,255,0.92)' }}>
          {caption}
        </em>
      </div>
    </div>
  );
}

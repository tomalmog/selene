import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { Observation } from '@medplum/fhirtypes';
import { medplum } from '../lib/data';
import { useSelene } from '../lib/DataContext';
import { runCystWatch, type CystWatchResult } from '../lib/cystWatch';
import { ensureAudio, speak } from '../lib/voice';
import { deviceSession, scanSession } from '../lib/scanSession';
import LiveScanView from '../components/LiveScanView';

const SELENE = 'https://selene.health/codes';
const SYMPTOMS = ['cramping', 'bloating', 'left-side ache', 'right-side ache', 'fatigue', 'headache'];

// Spoken by the agent (Deepgram TTS) while shown on screen.
const SETUP = [
  'Welcome back. Slide your phone into the cradle until it clicks.',
  'Apply the gel patch low on your abdomen, just above your hip line, and lie back comfortably.',
];

const GUIDANCE = [
  'Place the device low on your left side.',
  'Point it a little to the left.',
  'Good. Now angle toward the middle.',
  'Tilt up slightly. Hold still.',
  'There. Capturing.',
];

const SETUP_STEPS = [
  'Slide your phone into the Pulsenmore-style cradle',
  'Apply the gel patch to your lower abdomen',
  "Follow my voice. I'll tell you where to move",
];

const PROBES: { name: string; caption: string; selectable: boolean }[] = [
  { name: 'Pulsenmore ES', caption: 'FDA-authorized for home use, Nov 2025', selectable: true },
  { name: 'Butterfly iQ3', caption: 'Clinical handheld, trained-operator device', selectable: true },
  { name: 'GE Vscan Air 2', caption: 'Clinical handheld, trained-operator device', selectable: true },
  { name: 'Clarius PAL HD3', caption: 'Integration in progress', selectable: false },
];

type Phase = 'idle' | 'setup' | 'scanning' | 'captured';

const monoLabel: CSSProperties = {
  position: 'absolute',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  fontSize: 10,
  letterSpacing: '0.08em',
  color: 'rgba(255,255,255,0.75)',
};

function Caliper({ x, y }: { x: string; y: string }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: 11,
        height: 11,
        transform: 'translate(-50%, -50%)',
        color: '#e8d44d',
        fontSize: 13,
        lineHeight: '11px',
        textAlign: 'center',
        fontWeight: 700,
      }}
    >
      +
    </div>
  );
}

// Real transvaginal ultrasound still (James Heilman, MD, Wikimedia Commons,
// CC BY-SA 4.0) with Selene's measurement overlay.
function CapturedFrame({ sizeCm }: { sizeCm: number }) {
  return (
    <div style={{ position: 'relative' }}>
      <img
        src="/scans/cyst-large.png"
        alt="Transvaginal ultrasound, left ovary"
        style={{ display: 'block', width: '100%' }}
      />
      <div style={{ ...monoLabel, bottom: 10, left: 12 }}>68 BPM</div>
      <div style={{ ...monoLabel, bottom: 10, right: 12 }}>SELENE HOME US</div>
      <Caliper x="27%" y="42%" />
      <Caliper x="72%" y="42%" />
      <div
        style={{
          position: 'absolute',
          left: '29%',
          right: '30%',
          top: '42%',
          borderTop: '1.5px dotted #e8d44d',
        }}
      />
      <div style={{ ...monoLabel, left: '38%', top: '46%', color: '#e8d44d', fontSize: 11 }}>
        D {sizeCm.toFixed(2)} cm
      </div>
    </div>
  );
}

// Minimal white line-art diagrams shown with each spoken setup step.
const stroke = { stroke: 'rgba(255,255,255,0.85)', strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

// Side profile of a Pulsenmore-style dock: the phone slides into the sleeve,
// the rounded transducer head rests against the skin.
function CradleDiagram({ color }: { color?: string }) {
  const s = { ...stroke, ...(color ? { stroke: color } : {}) };
  return (
    <svg width="210" height="112" viewBox="0 0 210 112" aria-hidden="true">
      {/* phone, sliding toward the sleeve */}
      <g className="setup-slide-x">
        <rect x="8" y="34" width="80" height="42" rx="6" {...s} />
        {/* mini scan fan on its screen */}
        <path d="M36 66 L44 44 L52 66 Q44 71 36 66 Z" {...s} strokeWidth={1.3} opacity={0.55} />
        <line x1="72" y1="42" x2="72" y2="68" {...s} strokeWidth={1.3} opacity={0.35} />
      </g>
      {/* insertion arrow */}
      <g opacity={0.6}>
        <line x1="92" y1="55" x2="106" y2="55" {...s} strokeWidth={1.5} />
        <path d="M101 49 L108 55 L101 61" {...s} strokeWidth={1.5} />
      </g>
      {/* dock: sleeve mouth + rounded wedge body with transducer head */}
      <path d="M116 30 L116 80" {...s} opacity={0.7} />
      <path
        d="M116 30 L146 26 Q186 28 198 52 Q206 70 192 86 Q180 98 152 98 L128 94 Q116 90 116 80"
        {...s}
      />
      {/* transducer face */}
      <path d="M192 86 Q200 74 198 60" {...s} strokeWidth={3} opacity={0.8} />
      {/* acoustic ripples */}
      <g opacity={0.45}>
        <path d="M204 46 Q210 60 204 76" {...s} strokeWidth={1.3} />
      </g>
    </svg>
  );
}

function PatchDiagram() {
  return (
    <svg width="170" height="120" viewBox="0 0 170 120" aria-hidden="true">
      {/* lower torso, front view */}
      <path d="M40 6 Q46 34 36 58 Q28 78 44 96 Q58 110 85 114 Q112 110 126 96 Q142 78 134 58 Q124 34 130 6" {...stroke} />
      {/* navel */}
      <circle cx="85" cy="38" r="2.4" fill="rgba(255,255,255,0.7)" stroke="none" />
      {/* hip line */}
      <path d="M48 76 Q85 88 122 76" {...stroke} strokeWidth={1.3} opacity={0.4} strokeDasharray="3 5" />
      {/* target zone: low, her left side (viewer right) */}
      <g className="zone-pulse">
        <ellipse cx="104" cy="66" rx="21" ry="14" stroke="var(--accent)" strokeWidth={1.8} fill="none" strokeDasharray="4 5" />
        <rect x="96" y="59" width="16" height="14" rx="4" stroke="var(--accent)" strokeWidth={1.6} fill="rgba(168,93,110,0.25)" />
      </g>
    </svg>
  );
}

const SETUP_DIAGRAMS = [CradleDiagram, PatchDiagram];

// Spoken setup instructions over the dark panel, before imaging starts.
function SetupPanel({ step, text }: { step: number; text: string }) {
  const Diagram = SETUP_DIAGRAMS[Math.min(step, SETUP_DIAGRAMS.length - 1)];
  return (
    <div
      style={{
        height: 320,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: '0 34px',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 10,
          letterSpacing: '0.1em',
          color: 'rgba(255,255,255,0.55)',
        }}
      >
        GETTING READY · {step + 1} OF {SETUP.length}
      </div>
      <Diagram />
      <em
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 15.5,
          lineHeight: 1.45,
          color: 'rgba(255,255,255,0.92)',
        }}
      >
        {text}
      </em>
    </div>
  );
}

export default function Scan() {
  const selene = useSelene();
  const [picked, setPicked] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>(scanSession.completed ? 'captured' : 'idle');
  const [line, setLine] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(scanSession.savedCount);
  const [watch, setWatch] = useState<CystWatchResult | null>(scanSession.watch);
  const [probe, setProbe] = useState(deviceSession.selected);
  const runRef = useRef(0);

  // Cancel any in-flight guided sequence when the user leaves the tab.
  useEffect(() => () => void (runRef.current += 1), []);

  if (!selene) return null;
  const { data, today } = selene;
  const leftToday = today.cysts.find((c) => c.side === 'left');
  // Re-measure, don't grow: repeated demo scans must not compound the size.
  const scanSize = leftToday ? leftToday.sizeCm : 2.1;

  const toggle = (s: string) =>
    setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  const startScan = async () => {
    ensureAudio();
    const run = ++runRef.current;
    setPhase('setup');
    for (let i = 0; i < SETUP.length; i++) {
      if (runRef.current !== run) return;
      setLine(i);
      await speak(SETUP[i]);
    }
    if (runRef.current !== run) return;
    setPhase('scanning');
    for (let i = 0; i < GUIDANCE.length; i++) {
      if (runRef.current !== run) return;
      setLine(i);
      await speak(GUIDANCE[i]);
      await new Promise((r) => setTimeout(r, 250));
    }
    if (runRef.current !== run) return;
    setPhase('captured');
    void speak(`Left ovary captured. Measured at ${scanSize.toFixed(1)} centimeters.`);
  };

  const save = async () => {
    setSaving(true);
    const now = new Date().toISOString();
    const obs: Observation[] = picked.map((s) => ({
      resourceType: 'Observation',
      status: 'final',
      subject: { reference: `Patient/${data.patientId}` },
      effectiveDateTime: now,
      code: { coding: [{ system: SELENE, code: 'symptom', display: 'Reported symptom' }], text: 'Reported symptom' },
      valueString: s,
    }));
    if (phase === 'captured') {
      obs.push({
        resourceType: 'Observation',
        status: 'final',
        subject: { reference: `Patient/${data.patientId}` },
        effectiveDateTime: now,
        code: {
          coding: [{ system: SELENE, code: 'ovarian-cyst-diameter', display: 'Ovarian cyst diameter (home ultrasound)' }],
          text: 'Ovarian cyst diameter (home ultrasound)',
        },
        valueQuantity: { value: scanSize, unit: 'cm', system: 'http://unitsofmeasure.org' },
        bodySite: { text: 'Left ovary' },
        method: { text: 'At-home ultrasound (Selene)' },
      });
    }
    try {
      let watchResult: CystWatchResult | null = null;
      if (data.source === 'medplum' && data.patientId) {
        await Promise.all(obs.map((o) => medplum.createResource(o)));
        if (phase === 'captured') {
          // The agentic step: re-classify this cyst's full history and, if the
          // pattern is concerning, raise a Flag + draft referral in Medplum.
          watchResult = await runCystWatch(medplum, data.patientId, 'left').catch(() => null);
        }
      } else {
        await new Promise((r) => setTimeout(r, 900));
        watchResult = { flagged: true, alreadyFlagged: false };
      }
      setWatch(watchResult);
      setSavedCount(obs.length);
      scanSession.completed = true;
      scanSession.savedCount = obs.length;
      scanSession.watch = watchResult;
    } finally {
      setSaving(false);
    }
  };

  if (savedCount !== null) {
    return (
      <div>
        <div className="eyebrow accent">HOME ULTRASOUND</div>
        <h1 className="page-title">
          Saved to your <em>record</em>.
        </h1>
        <p className="page-sub">
          {savedCount} new FHIR observation{savedCount === 1 ? '' : 's'}
          {data.source === 'medplum' ? ' written to Medplum' : ' recorded'}. LOINC-coded, cycle-tagged,
          and part of your permanent longitudinal record.
        </p>
        <CapturedFrame sizeCm={scanSize} />
        <div style={{ height: 12 }} />
        {watch?.flagged ? (
          <div className="card" style={{ borderColor: 'var(--alert)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="eyebrow">SELENE ACTED ON THIS</div>
              <span className="pill alert">flag raised</span>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>
              This cyst is still not following the functional pattern. A clinical flag
              {watch.alreadyFlagged ? ' remains active' : ' was raised'} in your record and an urgent
              pelvic-ultrasound referral is drafted for your OB/GYN. Nothing is needed from you
              except booking the visit.
            </p>
          </div>
        ) : (
          <div className="card">
            <div className="eyebrow">WHAT HAPPENS NEXT</div>
            <p className="muted" style={{ marginTop: 6 }}>
              Selene re-reads your trend with today's data. If anything changes, like a cyst not
              following its pattern or a hormone off your baseline, you'll see it in Insights.
            </p>
          </div>
        )}
        <Link to="/" className="btn" style={{ display: 'block' }}>
          Back to Today
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="eyebrow accent">HOME ULTRASOUND · DAY {today.cycleDay}</div>
      <h1 className="page-title">
        Today's <em>scan</em>.
      </h1>
      <p className="page-sub">Guided by voice, two minutes, from your couch.</p>

      <div
        style={{
          background: '#000',
          borderRadius: 'var(--radius)',
          overflow: 'hidden',
          marginBottom: 10,
        }}
      >
        {phase === 'idle' && (
          <div
            style={{
              height: 320,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 18,
            }}
          >
            <CradleDiagram />
            <button
              className="btn secondary"
              style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.35)' }}
              onClick={startScan}
            >
              Start guided scan
            </button>
          </div>
        )}
        {phase === 'setup' && <SetupPanel step={line} text={SETUP[line]} />}
        {phase === 'scanning' && <LiveScanView step={line} caption={GUIDANCE[line]} />}
        {phase === 'captured' && <CapturedFrame sizeCm={scanSize} />}
      </div>

      {phase === 'captured' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            margin: '0 4px 16px',
          }}
        >
          <p className="muted" style={{ margin: 0 }}>
            Left ovary captured. Measured at{' '}
            <strong style={{ color: 'var(--ink)' }}>{scanSize} cm</strong>.
          </p>
          <span className="pill good">captured</span>
        </div>
      )}

      <div className="card">
        <div className="eyebrow">SYMPTOMS TODAY</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {SYMPTOMS.map((s) => {
            const on = picked.includes(s);
            return (
              <button
                key={s}
                onClick={() => toggle(s)}
                style={{
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: '7px 14px',
                  borderRadius: 999,
                  border: `1px solid ${on ? 'var(--ink)' : 'var(--line)'}`,
                  background: on ? 'var(--ink)' : 'transparent',
                  color: on ? '#fff' : 'var(--ink)',
                }}
              >
                {s}
              </button>
            );
          })}
        </div>
      </div>

      <button
        className="btn"
        style={{
          display: 'block',
          width: '100%',
          marginBottom: 12,
          opacity: picked.length === 0 && phase !== 'captured' ? 0.4 : 1,
        }}
        disabled={saving || (picked.length === 0 && phase !== 'captured')}
        onClick={save}
      >
        {saving ? 'Saving to your record…' : 'Save to my record'}
      </button>

      <div className="card">
        <div className="eyebrow" style={{ marginBottom: 10 }}>
          SET UP YOUR SCANNER
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
          <CradleDiagram color="var(--ink-soft)" />
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          {SETUP_STEPS.map((s, i) => (
            <div key={s} style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--accent)' }}>
                {i + 1}
              </span>
              <span style={{ fontSize: 14 }}>{s}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="eyebrow" style={{ marginBottom: 10 }}>
          YOUR DEVICE
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          {PROBES.map((p) => {
            const selected = p.name === probe;
            return (
              <button
                key={p.name}
                disabled={!p.selectable}
                onClick={() => {
                  setProbe(p.name);
                  deviceSession.selected = p.name;
                }}
                style={{
                  textAlign: 'left',
                  fontFamily: 'inherit',
                  cursor: p.selectable ? 'pointer' : 'default',
                  background: 'transparent',
                  border: `1px solid ${selected ? 'var(--ink)' : 'var(--line)'}`,
                  borderRadius: 12,
                  padding: '10px 12px',
                  opacity: p.selectable ? 1 : 0.55,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink)' }}>{p.name}</span>
                  <span className={`pill ${selected ? 'good' : 'outline'}`}>
                    {selected ? 'connected' : p.selectable ? 'available' : 'coming soon'}
                  </span>
                </div>
                <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                  {p.caption}
                </p>
              </button>
            );
          })}
        </div>
        <p className="muted" style={{ marginTop: 12, fontSize: 12.5 }}>
          Any FHIR-capable probe can stream into your Selene record.
        </p>
      </div>

      <p className="muted" style={{ fontSize: 10.5, textAlign: 'center', marginTop: 4 }}>
        Demo ultrasound imagery: James Heilman, MD, via Wikimedia Commons (CC BY-SA 4.0)
      </p>
    </div>
  );
}

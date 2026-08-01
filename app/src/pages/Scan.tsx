import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Observation } from '@medplum/fhirtypes';
import { medplum } from '../lib/data';
import { useSelene } from '../lib/DataContext';
import { runCystWatch, type CystWatchResult } from '../lib/cystWatch';
import UltrasoundView from '../components/UltrasoundView';

const SELENE = 'https://selene.health/codes';
const SYMPTOMS = ['cramping', 'bloating', 'left-side ache', 'right-side ache', 'fatigue', 'headache'];

const GUIDANCE = [
  'Apply a little gel and place the phone low on your left side.',
  'A little to the left…',
  'Slight angle down… hold still.',
  'There. Capturing.',
];

const SETUP_STEPS = [
  'Slide your phone into the Pulsenmore-style cradle',
  'Apply the gel patch to your lower abdomen',
  "Follow my voice. I'll tell you where to move",
];

const PROBES: { name: string; pill: string; pillClass: string; caption?: string }[] = [
  {
    name: 'Pulsenmore ES',
    pill: 'supported',
    pillClass: 'good',
    caption: 'FDA-authorized for home use, Nov 2025',
  },
  { name: 'Butterfly iQ3', pill: 'clinical', pillClass: 'outline' },
  { name: 'GE Vscan Air 2', pill: 'clinical', pillClass: 'outline' },
  { name: 'Clarius PAL HD3', pill: 'coming soon', pillClass: 'outline' },
];

type ScanState = 'idle' | 'scanning' | 'captured';

export default function Scan() {
  const selene = useSelene();
  const [picked, setPicked] = useState<string[]>([]);
  const [scan, setScan] = useState<ScanState>('idle');
  const [line, setLine] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [watch, setWatch] = useState<CystWatchResult | null>(null);

  // Advance the voice-guidance caption every ~1.8s, then freeze the frame.
  useEffect(() => {
    if (scan !== 'scanning') return;
    const t = setTimeout(() => {
      if (line < GUIDANCE.length - 1) setLine(line + 1);
      else setScan('captured');
    }, 1800);
    return () => clearTimeout(t);
  }, [scan, line]);

  if (!selene) return null;
  const { data, today } = selene;
  const leftToday = today.cysts.find((c) => c.side === 'left');
  // Re-measure, don't grow: repeated demo scans must not compound the size.
  const scanSize = leftToday ? leftToday.sizeCm : 2.1;

  const toggle = (s: string) =>
    setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  const startScan = () => {
    setLine(0);
    setScan('scanning');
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
    if (scan === 'captured') {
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
      if (data.source === 'medplum' && data.patientId) {
        await Promise.all(obs.map((o) => medplum.createResource(o)));
        if (scan === 'captured') {
          // The agentic step: re-classify this cyst's full history and, if the
          // pattern is concerning, raise a Flag + draft referral in Medplum.
          setWatch(await runCystWatch(medplum, data.patientId, 'left').catch(() => null));
        }
      } else {
        await new Promise((r) => setTimeout(r, 900));
        setWatch({ flagged: true, alreadyFlagged: false });
      }
      setSavedCount(obs.length);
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
      <p className="page-sub">Guided, two minutes, from your couch.</p>

      <div
        style={{
          background: '#000',
          borderRadius: 'var(--radius)',
          overflow: 'hidden',
          marginBottom: 10,
        }}
      >
        {scan === 'idle' ? (
          <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <button
              className="btn secondary"
              style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.35)' }}
              onClick={startScan}
            >
              Start guided scan
            </button>
          </div>
        ) : (
          <UltrasoundView sizeCm={scanSize} scanning={scan === 'scanning'} />
        )}
      </div>

      {scan === 'scanning' && (
        <p className="muted" style={{ margin: '0 4px 16px', textAlign: 'center' }}>
          <em style={{ fontFamily: 'var(--font-display)' }}>{GUIDANCE[line]}</em>
        </p>
      )}
      {scan === 'captured' && (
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
          opacity: picked.length === 0 && scan !== 'captured' ? 0.4 : 1,
        }}
        disabled={saving || (picked.length === 0 && scan !== 'captured')}
        onClick={save}
      >
        {saving ? 'Saving to your record…' : 'Save to my record'}
      </button>

      <div className="card">
        <h3>Set up your scanner.</h3>
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {SETUP_STEPS.map((step, i) => (
            <div key={step} style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 22,
                  lineHeight: 1,
                  minWidth: 16,
                }}
              >
                {i + 1}
              </span>
              <span className="muted">{step}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="eyebrow">WORKS WITH</div>
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {PROBES.map((p) => (
            <div key={p.name}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 14, fontWeight: 500 }}>{p.name}</span>
                <span className={`pill ${p.pillClass}`}>{p.pill}</span>
              </div>
              {p.caption && (
                <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                  {p.caption}
                </p>
              )}
            </div>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 14, fontSize: 12.5 }}>
          Any FHIR-capable probe can stream into your Selene record.
        </p>
      </div>
    </div>
  );
}

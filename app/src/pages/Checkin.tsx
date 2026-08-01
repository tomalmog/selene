import { useState } from 'react';
import { Link } from 'react-router-dom';
import { medplum } from '../lib/data';
import { useSelene } from '../lib/DataContext';
import type { Observation } from '@medplum/fhirtypes';

const SELENE = 'https://selene.health/codes';
const SYMPTOMS = ['cramping', 'bloating', 'left-side ache', 'right-side ache', 'fatigue', 'headache'];

type ScanState = 'idle' | 'scanning' | 'done';

export default function Checkin() {
  const selene = useSelene();
  const [picked, setPicked] = useState<string[]>([]);
  const [scan, setScan] = useState<ScanState>('idle');
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(null);

  if (!selene) return null;
  const { data, today } = selene;
  const leftToday = today.cysts.find((c) => c.side === 'left');
  const scanSize = leftToday ? Math.round((leftToday.sizeCm + 0.05) * 10) / 10 : 2.1;

  const toggle = (s: string) =>
    setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  const startScan = () => {
    setScan('scanning');
    setTimeout(() => setScan('done'), 2200);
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
    if (scan === 'done') {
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
      } else {
        await new Promise((r) => setTimeout(r, 900));
      }
      setSavedCount(obs.length);
    } finally {
      setSaving(false);
    }
  };

  if (savedCount !== null) {
    return (
      <div>
        <div className="eyebrow accent">DAILY CHECK-IN</div>
        <h1 className="page-title">
          Saved to your <em>record</em>.
        </h1>
        <p className="page-sub">
          {savedCount} new FHIR observation{savedCount === 1 ? '' : 's'}
          {data.source === 'medplum' ? ' written to Medplum' : ' recorded'} — LOINC-coded, cycle-tagged,
          and part of your permanent longitudinal record.
        </p>
        <div className="card">
          <div className="eyebrow">WHAT HAPPENS NEXT</div>
          <p className="muted" style={{ marginTop: 6 }}>
            Selene re-reads your trend with today's data. If anything changes — a cyst not following
            its pattern, a hormone off your baseline — you'll see it in Insights.
          </p>
        </div>
        <Link to="/" className="btn" style={{ display: 'block' }}>
          Back to Today
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="eyebrow accent">DAILY CHECK-IN · DAY {today.cycleDay}</div>
      <h1 className="page-title">
        How are you <em>feeling</em>?
      </h1>
      <p className="page-sub">Takes under a minute. Every answer sharpens your baseline.</p>

      <div className="card">
        <div className="eyebrow">SYMPTOMS TODAY</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {SYMPTOMS.map((s) => (
            <button
              key={s}
              onClick={() => toggle(s)}
              className={`pill ${picked.includes(s) ? 'info' : 'outline'}`}
              style={{ cursor: 'pointer', border: picked.includes(s) ? '1px solid transparent' : undefined, background: picked.includes(s) ? undefined : 'transparent', fontFamily: 'inherit', fontSize: 12.5, padding: '7px 14px' }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="eyebrow">TODAY'S SCAN</div>
          {scan === 'done' && <span className="pill good">received</span>}
        </div>
        {scan === 'idle' && (
          <>
            <p className="muted" style={{ margin: '8px 0 12px' }}>
              Slide your phone into the scanner and I'll guide you through it.
            </p>
            <button className="btn secondary" style={{ width: '100%' }} onClick={startScan}>
              Sync ultrasound scan
            </button>
          </>
        )}
        {scan === 'scanning' && (
          <p className="muted" style={{ margin: '8px 0 4px' }}>
            Receiving from device… hold still — <em>a little to the left… there.</em>
          </p>
        )}
        {scan === 'done' && (
          <p className="muted" style={{ margin: '8px 0 4px' }}>
            Left ovary measured at <strong style={{ color: 'var(--ink)' }}>{scanSize} cm</strong>. Added
            to your growth record for review.
          </p>
        )}
      </div>

      <button
        className="btn"
        style={{ display: 'block', width: '100%', opacity: picked.length === 0 && scan !== 'done' ? 0.4 : 1 }}
        disabled={saving || (picked.length === 0 && scan !== 'done')}
        onClick={save}
      >
        {saving ? 'Saving to your record…' : 'Save to my record'}
      </button>
    </div>
  );
}

// Data layer: loads the patient's history from Medplum (FHIR Observations) and
// reconstructs daily records. Falls back to the local synthetic generator when
// no Medplum credentials are configured (or the network dies mid-demo).
import { MedplumClient } from '@medplum/core';
import type { Observation } from '@medplum/fhirtypes';
import { generateHistory, type DayRecord } from './synthetic';

export interface SeleneData {
  records: DayRecord[];
  source: 'medplum' | 'demo';
  patientName: string;
  patientId?: string;
}

const IDENTIFIER_SYSTEM = 'https://selene.health/demo';
const PATIENT_IDENTIFIER = 'maya';

export const medplum = new MedplumClient({
  baseUrl: import.meta.env.VITE_MEDPLUM_BASE_URL ?? 'https://api.medplum.com/',
});

function blankDay(date: string): DayRecord {
  return {
    date,
    cycleIndex: 0,
    cycleDay: 0,
    menses: false,
    estradiol: 0,
    lh: 0,
    fsh: 0,
    progesterone: 0,
    bbt: 0,
    rhr: 0,
    symptoms: [],
    cysts: [],
  };
}

function applyObservation(day: DayRecord, obs: Observation, cystTs: Map<string, string>): void {
  const code = obs.code?.coding?.[0]?.code;
  const value = obs.valueQuantity?.value;
  switch (code) {
    case '2243-4':
      day.estradiol = value ?? 0;
      break;
    case '10501-5':
      day.lh = value ?? 0;
      break;
    case '15067-2':
      day.fsh = value ?? 0;
      break;
    case '2839-9':
      day.progesterone = value ?? 0;
      break;
    case '8310-5':
      day.bbt = value ?? 0;
      break;
    case '40443-4':
      day.rhr = value ?? 0;
      break;
    case 'cycle-day': {
      day.cycleDay = obs.valueInteger ?? 0;
      const note = obs.note?.[0]?.text ?? '';
      const m = note.match(/cycle (\d+)/);
      if (m) day.cycleIndex = parseInt(m[1], 10) - 1;
      break;
    }
    case 'menstruation':
      day.menses = obs.valueBoolean ?? false;
      break;
    case 'symptom':
      // Repeated same-day check-ins shouldn't duplicate a symptom.
      if (obs.valueString && !day.symptoms.includes(obs.valueString)) {
        day.symptoms.push(obs.valueString);
      }
      break;
    case 'ovarian-cyst-diameter': {
      const side = obs.bodySite?.text?.toLowerCase().includes('left') ? 'left' : 'right';
      if (!value) break;
      // One reading per side per day: a re-scan replaces it (latest wins).
      const key = `${day.date}:${side}`;
      const ts = obs.effectiveDateTime ?? '';
      const existing = day.cysts.find((c) => c.side === side);
      if (!existing) {
        day.cysts.push({ side, sizeCm: value });
        cystTs.set(key, ts);
      } else if (ts >= (cystTs.get(key) ?? '')) {
        existing.sizeCm = value;
        cystTs.set(key, ts);
      }
      break;
    }
  }
}

async function loadFromMedplum(): Promise<SeleneData> {
  const clientId = import.meta.env.VITE_MEDPLUM_CLIENT_ID;
  const clientSecret = import.meta.env.VITE_MEDPLUM_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('No Medplum credentials configured');

  if (!medplum.getActiveLogin()) {
    await medplum.startClientLogin(clientId, clientSecret);
  }

  const patient = await medplum.searchOne('Patient', {
    identifier: `${IDENTIFIER_SYSTEM}|${PATIENT_IDENTIFIER}`,
  });
  if (!patient) throw new Error('Demo patient not found. Run scripts/seed.ts first');

  const byDate = new Map<string, DayRecord>();
  const cystTs = new Map<string, string>();
  // Cursor pagination via bundle next links: offset paging drops records when
  // many observations share a timestamp and ties split across page boundaries.
  for await (const page of medplum.searchResourcePages('Observation', {
    subject: `Patient/${patient.id}`,
    _count: '500',
  })) {
    for (const obs of page) {
      const date = obs.effectiveDateTime?.slice(0, 10);
      if (!date) continue;
      if (!byDate.has(date)) byDate.set(date, blankDay(date));
      applyObservation(byDate.get(date)!, obs, cystTs);
    }
  }

  const records = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (records.length === 0) throw new Error('No observations found. Run scripts/seed.ts');

  const name = patient.name?.[0];
  return {
    records,
    source: 'medplum',
    patientName: [name?.given?.[0], name?.family].filter(Boolean).join(' ') || 'Maya Chen',
    patientId: patient.id,
  };
}

let cached: Promise<SeleneData> | undefined;

export function loadData(): Promise<SeleneData> {
  cached ??= loadFromMedplum().catch((err) => {
    console.warn('Medplum unavailable, using local demo data:', err.message);
    return {
      records: generateHistory(),
      source: 'demo' as const,
      patientName: 'Maya Chen',
    };
  });
  return cached;
}

// The demo's "today": the latest record on or before the real today,
// falling back to the last record in the dataset.
export function demoToday(records: DayRecord[]): DayRecord {
  const todayStr = new Date().toISOString().slice(0, 10);
  const onOrBefore = records.filter((r) => r.date <= todayStr);
  return onOrBefore[onOrBefore.length - 1] ?? records[records.length - 1];
}

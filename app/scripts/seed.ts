// Seeds the Medplum project with the demo patient and her 6-month history.
// Usage: MEDPLUM_CLIENT_ID=... MEDPLUM_CLIENT_SECRET=... npx tsx scripts/seed.ts
import { MedplumClient } from '@medplum/core';
import type { Bundle, BundleEntry, Observation, Patient } from '@medplum/fhirtypes';
import { generateHistory, type DayRecord } from '../src/lib/synthetic';

const IDENTIFIER_SYSTEM = 'https://selene.health/demo';
const PATIENT_IDENTIFIER = 'maya';

const LOINC = 'http://loinc.org';
const SELENE = 'https://selene.health/codes';

function obs(
  patientRef: string,
  date: string,
  coding: { system: string; code: string; display: string },
  extra: Partial<Observation>,
): Observation {
  return {
    resourceType: 'Observation',
    status: 'final',
    subject: { reference: patientRef },
    effectiveDateTime: `${date}T08:00:00Z`,
    code: { coding: [coding], text: coding.display },
    ...extra,
  };
}

function dayToObservations(patientRef: string, r: DayRecord): Observation[] {
  const out: Observation[] = [];
  const qty = (value: number, unit: string) => ({
    valueQuantity: { value, unit, system: 'http://unitsofmeasure.org' },
  });

  out.push(
    obs(
      patientRef,
      r.date,
      { system: LOINC, code: '8310-5', display: 'Basal body temperature' },
      { ...qty(r.bbt, '°F'), method: { text: 'Smart ring, nightly basal (Selene)' } },
    ),
    obs(
      patientRef,
      r.date,
      { system: LOINC, code: '40443-4', display: 'Heart rate, resting' },
      { ...qty(r.rhr, 'bpm'), method: { text: 'Smart ring, nightly (Selene)' } },
    ),
    obs(patientRef, r.date, { system: LOINC, code: '2243-4', display: 'Estradiol' }, qty(r.estradiol, 'pg/mL')),
    obs(patientRef, r.date, { system: LOINC, code: '10501-5', display: 'Luteinizing hormone' }, qty(r.lh, 'IU/L')),
    obs(patientRef, r.date, { system: LOINC, code: '15067-2', display: 'Follitropin (FSH)' }, qty(r.fsh, 'IU/L')),
    obs(patientRef, r.date, { system: LOINC, code: '2839-9', display: 'Progesterone' }, qty(r.progesterone, 'ng/mL')),
    obs(
      patientRef,
      r.date,
      { system: SELENE, code: 'cycle-day', display: 'Cycle day' },
      { valueInteger: r.cycleDay, note: [{ text: `cycle ${r.cycleIndex + 1}` }] },
    ),
  );

  if (r.menses) {
    out.push(
      obs(patientRef, r.date, { system: SELENE, code: 'menstruation', display: 'Menstrual flow' }, { valueBoolean: true }),
    );
  }

  for (const s of r.symptoms) {
    out.push(
      obs(
        patientRef,
        r.date,
        { system: SELENE, code: 'symptom', display: 'Reported symptom' },
        { valueString: s, category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'survey' }] }] },
      ),
    );
  }

  for (const c of r.cysts) {
    out.push(
      obs(
        patientRef,
        r.date,
        { system: SELENE, code: 'ovarian-cyst-diameter', display: 'Ovarian cyst diameter (home ultrasound)' },
        {
          ...qty(c.sizeCm, 'cm'),
          bodySite: { text: c.side === 'left' ? 'Left ovary' : 'Right ovary' },
          method: { text: 'At-home ultrasound (Selene)' },
        },
      ),
    );
  }
  return out;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Medplum's rate limiter fails individual batch entries with 429 — a batch can
// "succeed" while most of its entries didn't. Check every entry and retry.
async function executeBatchWithRetry(
  medplum: MedplumClient,
  entries: BundleEntry[],
): Promise<void> {
  let pending = entries;
  for (;;) {
    let result: Bundle | undefined;
    try {
      result = await medplum.executeBatch({ resourceType: 'Bundle', type: 'batch', entry: pending });
    } catch {
      console.log('  whole batch rejected (rate limit) — waiting 65s…');
      await wait(65_000);
      continue;
    }
    const failed: BundleEntry[] = [];
    result.entry?.forEach((e, i) => {
      const status = e.response?.status ?? '';
      if (!status.startsWith('2')) failed.push(pending[i]);
    });
    if (failed.length === 0) return;
    console.log(`  ${failed.length}/${pending.length} entries failed (rate limit) — waiting 65s…`);
    await wait(65_000);
    pending = failed;
  }
}

async function main() {
  const clientId = process.env.MEDPLUM_CLIENT_ID;
  const clientSecret = process.env.MEDPLUM_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Set MEDPLUM_CLIENT_ID and MEDPLUM_CLIENT_SECRET');
  }
  const medplum = new MedplumClient({
    baseUrl: process.env.MEDPLUM_BASE_URL ?? 'https://api.medplum.com/',
  });
  await medplum.startClientLogin(clientId, clientSecret);

  let patient = await medplum.searchOne('Patient', {
    identifier: `${IDENTIFIER_SYSTEM}|${PATIENT_IDENTIFIER}`,
  });

  const onlyCode = process.argv.includes('--bbt-only')
    ? '8310-5'
    : process.argv.includes('--rhr-only')
      ? '40443-4'
      : null;
  if (patient && onlyCode) {
    // Additive: backfill a single ring series, no wipe.
    const patientRef = `Patient/${patient.id}`;
    const bbtObs = generateHistory()
      .flatMap((r) => dayToObservations(patientRef, r))
      .filter((o) => o.code?.coding?.[0]?.code === onlyCode);
    console.log(`Uploading ${bbtObs.length} ring observations (${onlyCode})…`);
    for (let i = 0; i < bbtObs.length; i += 100) {
      await executeBatchWithRetry(
        medplum,
        bbtObs.slice(i, i + 100).map((resource) => ({
          resource,
          request: { method: 'POST' as const, url: 'Observation' },
        })),
      );
      console.log(`  ${Math.min(i + 100, bbtObs.length)}/${bbtObs.length}`);
    }
    const count = await medplum.search('Observation', {
      subject: patientRef,
      _summary: 'count',
    });
    console.log(`Done. Server now has ${count.total} observations.`);
    return;
  }

  if (patient && process.argv.includes('--force')) {
    console.log('Deleting existing demo observations…');
    const ids: string[] = [];
    for await (const page of medplum.searchResourcePages('Observation', {
      subject: `Patient/${patient.id}`,
      _count: '500',
      _elements: 'id',
    })) {
      ids.push(...page.map((o) => o.id as string));
    }
    console.log(`  ${ids.length} to delete`);
    for (let i = 0; i < ids.length; i += 100) {
      await executeBatchWithRetry(
        medplum,
        ids.slice(i, i + 100).map((id) => ({ request: { method: 'DELETE', url: `Observation/${id}` } })),
      );
      console.log(`  deleted ${Math.min(i + 100, ids.length)}/${ids.length}`);
    }
  } else if (patient) {
    const count = await medplum.search('Observation', {
      subject: `Patient/${patient.id}`,
      _summary: 'count',
    });
    if ((count.total ?? 0) > 0) {
      console.log(`Patient already seeded with ${count.total} observations. Use --force to reseed.`);
      return;
    }
  }

  if (!patient) {
    patient = await medplum.createResource<Patient>({
      resourceType: 'Patient',
      identifier: [{ system: IDENTIFIER_SYSTEM, value: PATIENT_IDENTIFIER }],
      name: [{ given: ['Maya'], family: 'Chen' }],
      gender: 'female',
      birthDate: '1997-03-14',
    });
    console.log(`Created patient ${patient.id}`);
  }

  const patientRef = `Patient/${patient.id}`;
  const all = generateHistory().flatMap((r) => dayToObservations(patientRef, r));
  console.log(`Uploading ${all.length} observations…`);

  const CHUNK = 100;
  for (let i = 0; i < all.length; i += CHUNK) {
    const entries: BundleEntry[] = all.slice(i, i + CHUNK).map((resource) => ({
      resource,
      request: { method: 'POST', url: 'Observation' },
    }));
    await executeBatchWithRetry(medplum, entries);
    console.log(`  ${Math.min(i + CHUNK, all.length)}/${all.length}`);
  }
  const finalCount = await medplum.search('Observation', {
    subject: `Patient/${patient.id}`,
    _summary: 'count',
  });
  console.log(`Done. Patient: ${patientRef} — server now has ${finalCount.total} observations (expected ${all.length}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

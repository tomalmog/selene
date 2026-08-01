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

  if (patient && process.argv.includes('--force')) {
    console.log('Deleting existing demo observations…');
    let existing = await medplum.searchResources('Observation', {
      subject: `Patient/${patient.id}`,
      _count: '500',
    });
    while (existing.length > 0) {
      await Promise.all(existing.map((o) => medplum.deleteResource('Observation', o.id as string)));
      existing = await medplum.searchResources('Observation', {
        subject: `Patient/${patient.id}`,
        _count: '500',
      });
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
    const bundle: Bundle = { resourceType: 'Bundle', type: 'batch', entry: entries };
    await medplum.executeBatch(bundle);
    console.log(`  ${Math.min(i + CHUNK, all.length)}/${all.length}`);
  }
  console.log('Done. Patient:', patientRef);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

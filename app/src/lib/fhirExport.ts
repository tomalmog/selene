// Referral export: builds a portable FHIR R4 Bundle any EHR could import.
import { MedplumClient } from '@medplum/core';
import type { Bundle, BundleEntry, Observation } from '@medplum/fhirtypes';
import type { SeleneData } from './data';

const SELENE = 'https://selene.health/codes';

export async function buildReferralBundle(medplum: MedplumClient, data: SeleneData): Promise<Bundle> {
  const entries: BundleEntry[] = [];

  if (data.source === 'medplum' && data.patientId) {
    const patientRef = `Patient/${data.patientId}`;
    const [patient, cysts, temps, flags, referrals] = await Promise.all([
      medplum.readResource('Patient', data.patientId),
      medplum.searchResources('Observation', {
        subject: patientRef,
        code: `${SELENE}|ovarian-cyst-diameter`,
        _count: '500',
      }),
      medplum.searchResources('Observation', {
        subject: patientRef,
        code: 'http://loinc.org|8310-5',
        _count: '500',
      }),
      medplum.searchResources('Flag', { subject: patientRef, _count: '10' }),
      medplum.searchResources('ServiceRequest', { subject: patientRef, _count: '10' }),
    ]);
    for (const r of [patient, ...cysts, ...temps, ...flags, ...referrals]) {
      entries.push({ resource: r });
    }
  } else {
    // Demo fallback: synthesize the cyst series from the local records.
    for (const r of data.records) {
      for (const c of r.cysts) {
        const obs: Observation = {
          resourceType: 'Observation',
          status: 'final',
          effectiveDateTime: `${r.date}T08:00:00Z`,
          code: {
            coding: [{ system: SELENE, code: 'ovarian-cyst-diameter', display: 'Ovarian cyst diameter (home ultrasound)' }],
          },
          valueQuantity: { value: c.sizeCm, unit: 'cm', system: 'http://unitsofmeasure.org' },
          bodySite: { text: c.side === 'left' ? 'Left ovary' : 'Right ovary' },
        };
        entries.push({ resource: obs });
      }
    }
  }

  return {
    resourceType: 'Bundle',
    type: 'collection',
    timestamp: new Date().toISOString(),
    entry: entries,
  };
}

export function downloadJson(obj: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/fhir+json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}


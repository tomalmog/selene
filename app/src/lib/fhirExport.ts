// Referral sharing and export, on Medplum rails: the share action routes the
// ServiceRequest to a real Practitioner and sends a FHIR Communication; the
// download builds a portable FHIR R4 Bundle any EHR could import.
import { MedplumClient } from '@medplum/core';
import type { Bundle, BundleEntry, Communication, Observation } from '@medplum/fhirtypes';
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

function practitionerDisplay(name?: { given?: string[]; family?: string }): string {
  return 'Dr. ' + [name?.given?.[0], name?.family].filter(Boolean).join(' ');
}

// The connected provider: any Practitioner linked to this Medplum project.
export async function getCareProvider(medplum: MedplumClient, data: SeleneData): Promise<string | null> {
  if (data.source !== 'medplum') return 'Dr. Emily Rivera';
  const p = await medplum.searchOne('Practitioner').catch(() => undefined);
  return p ? practitionerDisplay(p.name?.[0]) : null;
}

// "Connecting your doctor" = creating their Practitioner in the shared FHIR
// project. In production this would look them up in the clinic's directory.
export async function connectProvider(medplum: MedplumClient, data: SeleneData, typed: string): Promise<string> {
  const parts = typed.trim().replace(/^dr\.?\s*/i, '').split(/\s+/);
  const given = parts[0] ?? 'Provider';
  const family = parts.slice(1).join(' ');
  if (data.source === 'medplum') {
    const p = await medplum.createResource({
      resourceType: 'Practitioner',
      name: [{ given: [given], ...(family ? { family } : {}) }],
    });
    return practitionerDisplay(p.name?.[0]);
  }
  return practitionerDisplay({ given: [given], family });
}

// Routes the referral to the project's Practitioner and notifies them via a
// FHIR Communication. Returns the provider's display name.
export async function shareWithProvider(medplum: MedplumClient, data: SeleneData): Promise<string> {
  if (data.source !== 'medplum' || !data.patientId) {
    await new Promise((r) => setTimeout(r, 900));
    return 'Dr. Emily Rivera';
  }
  const patientRef = `Patient/${data.patientId}`;

  const practitioner = await medplum.searchOne('Practitioner');
  if (!practitioner) throw new Error('No practitioner in project');
  const name = practitioner.name?.[0];
  const display =
    'Dr. ' + [name?.given?.[0], name?.family].filter(Boolean).join(' ') || 'your OB/GYN';
  const practitionerRef = { reference: `Practitioner/${practitioner.id}`, display };

  const referral = await medplum.searchOne('ServiceRequest', {
    subject: patientRef,
    _sort: '-_lastUpdated',
  });
  if (referral) {
    await medplum.updateResource({
      ...referral,
      status: 'active',
      performer: [practitionerRef],
    });
  }

  const communication: Communication = {
    resourceType: 'Communication',
    status: 'completed',
    sent: new Date().toISOString(),
    subject: { reference: patientRef },
    recipient: [practitionerRef],
    topic: { text: 'Selene referral: persistent growing left ovarian cyst' },
    payload: [
      ...(referral ? [{ contentReference: { reference: `ServiceRequest/${referral.id}` } }] : []),
      {
        contentString:
          'Longitudinal Selene record shared: serial home-ultrasound cyst measurements, hormone panels, and nightly basal temperature. Cyst persisted through menses with steady growth; urgent formal pelvic ultrasound recommended.',
      },
    ],
  };
  await medplum.createResource(communication);
  return display;
}

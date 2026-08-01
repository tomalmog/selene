// Replicates the app's loadFromMedplum to inspect what actually comes back.
import { MedplumClient } from '@medplum/core';

async function main() {
  const medplum = new MedplumClient({ baseUrl: 'https://api.medplum.com/' });
  await medplum.startClientLogin(process.env.MEDPLUM_CLIENT_ID!, process.env.MEDPLUM_CLIENT_SECRET!);
  const patient = await medplum.searchOne('Patient', {
    identifier: 'https://selene.health/demo|maya',
  });
  console.log('patient:', patient?.id);

  const expected = await medplum.search('Observation', {
    subject: `Patient/${patient!.id}`,
    _summary: 'count',
  });
  console.log('server count:', expected.total);

  const counts = new Map<string, Map<string, number>>();
  let total = 0;
  for await (const page of medplum.searchResourcePages('Observation', {
    subject: `Patient/${patient!.id}`,
    _count: '500',
  })) {
    total += page.length;
    for (const obs of page) {
      const date = obs.effectiveDateTime?.slice(0, 10) ?? 'nodate';
      const code = obs.code?.coding?.[0]?.code ?? 'nocode';
      if (!counts.has(date)) counts.set(date, new Map());
      const m = counts.get(date)!;
      m.set(code, (m.get(code) ?? 0) + 1);
    }
  }
  console.log('total obs fetched:', total);
  const dates = [...counts.keys()].sort();
  console.log('date range:', dates[0], '→', dates[dates.length - 1], `(${dates.length} days)`);
  const missing = dates.filter((d) => !counts.get(d)!.has('cycle-day'));
  console.log('days missing cycle-day:', missing.length, missing.slice(0, 5));
  const dupes = dates.filter((d) => [...counts.get(d)!.values()].some((v) => v > 1));
  console.log('days with duplicate codes:', dupes.length, dupes.slice(0, 5));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

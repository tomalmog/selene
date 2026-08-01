import { MedplumClient } from '@medplum/core';
async function main() {
  const m = new MedplumClient({ baseUrl: 'https://api.medplum.com/' });
  await m.startClientLogin(process.env.MEDPLUM_CLIENT_ID!, process.env.MEDPLUM_CLIENT_SECRET!);
  const c = await m.search('Observation', { _summary: 'count' });
  const latest = await m.searchResources('Observation', { _sort: '-_lastUpdated', _count: '2' });
  console.log('total observations:', c.total);
  latest.forEach((o) => console.log('latest:', o.code?.coding?.[0]?.code, o.valueString ?? o.valueQuantity?.value, o.effectiveDateTime));
}
main().catch((e) => { console.error(e); process.exit(1); });

import { MedplumClient } from '@medplum/core';
async function main() {
  const m = new MedplumClient({ baseUrl: 'https://api.medplum.com/' });
  await m.startClientLogin(process.env.MEDPLUM_CLIENT_ID!, process.env.MEDPLUM_CLIENT_SECRET!);
  const ps = await m.searchResources('Practitioner', { _count: '10' });
  console.log('practitioner count:', ps.length);
  ps.forEach((p) => console.log('-', p.id, JSON.stringify(p.name)));
}
main().catch((e) => { console.error(JSON.stringify(e.outcome ?? e)); process.exit(1); });

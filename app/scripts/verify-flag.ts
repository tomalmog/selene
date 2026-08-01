import { MedplumClient } from '@medplum/core';
async function main() {
  const m = new MedplumClient({ baseUrl: 'https://api.medplum.com/' });
  await m.startClientLogin(process.env.MEDPLUM_CLIENT_ID!, process.env.MEDPLUM_CLIENT_SECRET!);
  const flags = await m.searchResources('Flag', { _count: '5' });
  flags.forEach((f) => console.log('FLAG:', f.id, '|', f.status, '|', f.code?.text));
  const srs = await m.searchResources('ServiceRequest', { _count: '5' });
  srs.forEach((s) => console.log('REFERRAL:', s.id, '|', s.status, '|', s.priority, '|', s.code?.text));
}
main().catch((e) => { console.error(JSON.stringify(e.outcome ?? e)); process.exit(1); });

import { MedplumClient } from '@medplum/core';
async function main() {
  const m = new MedplumClient({ baseUrl: 'https://api.medplum.com/' });
  await m.startClientLogin(process.env.MEDPLUM_CLIENT_ID!, process.env.MEDPLUM_CLIENT_SECRET!);
  const comms = await m.searchResources('Communication', { _count: '3', _sort: '-_lastUpdated' });
  comms.forEach((c) => console.log('COMM:', c.status, '| to:', c.recipient?.[0]?.display, '|', c.topic?.text));
  const srs = await m.searchResources('ServiceRequest', { _count: '3', _sort: '-_lastUpdated' });
  srs.forEach((s) => console.log('SR:', s.status, '|', s.priority, '| performer:', s.performer?.[0]?.display));
}
main().catch((e) => { console.error(JSON.stringify(e.outcome ?? e)); process.exit(1); });

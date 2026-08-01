import { MedplumClient } from '@medplum/core';

const BOT_ID = 'dfafd8d1-52ba-4dc5-9559-45205a9689ca';
const SELENE = 'https://selene.health/codes';

async function main() {
  const m = new MedplumClient({ baseUrl: 'https://api.medplum.com/' });
  await m.startClientLogin(process.env.MEDPLUM_CLIENT_ID!, process.env.MEDPLUM_CLIENT_SECRET!);

  const existing = await m.searchOne('Subscription', { url: `Bot/${BOT_ID}` });
  if (existing) {
    console.log('subscription exists:', existing.id);
  } else {
    const sub = await m.createResource({
      resourceType: 'Subscription',
      status: 'active',
      reason: 'Selene cyst-watch: classify every new home-ultrasound cyst measurement',
      criteria: `Observation?code=${SELENE}|ovarian-cyst-diameter`,
      channel: {
        type: 'rest-hook',
        endpoint: `Bot/${BOT_ID}`,
        payload: 'application/fhir+json',
      },
    });
    console.log('subscription created:', sub.id);
  }

  const latestCyst = await m.searchOne('Observation', {
    code: `${SELENE}|ovarian-cyst-diameter`,
    _sort: '-_lastUpdated',
  });
  console.log('test input: cyst obs', latestCyst?.id, latestCyst?.valueQuantity?.value, 'cm');
  const result = await m.post(m.fhirUrl('Bot', BOT_ID, '$execute'), latestCyst);
  console.log('bot result:', JSON.stringify(result));

  const flags = await m.searchResources('Flag', { _count: '5' });
  flags.forEach((f) => console.log('flag:', f.id, f.status, f.code?.text));
  const srs = await m.searchResources('ServiceRequest', { _count: '5' });
  srs.forEach((s) => console.log('referral:', s.id, s.status, s.priority, s.code?.text));
}
main().catch((e) => { console.error(e.outcome ?? e); process.exit(1); });

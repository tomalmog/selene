import { MedplumClient } from '@medplum/core';
const BOT_ID = 'dfafd8d1-52ba-4dc5-9559-45205a9689ca';
const SELENE = 'https://selene.health/codes';
async function main() {
  const m = new MedplumClient({ baseUrl: 'https://api.medplum.com/' });
  await m.startClientLogin(process.env.MEDPLUM_CLIENT_ID!, process.env.MEDPLUM_CLIENT_SECRET!);
  const latestCyst = await m.searchOne('Observation', {
    code: `${SELENE}|ovarian-cyst-diameter`,
    _sort: '-_lastUpdated',
  });
  try {
    const result = await m.post(m.fhirUrl('Bot', BOT_ID, '$execute'), latestCyst);
    console.log('bot result:', JSON.stringify(result, null, 2));
  } catch (e: any) {
    console.log('ERROR DETAIL:', JSON.stringify(e.outcome ?? e, null, 2));
  }
}
main().catch(console.error);

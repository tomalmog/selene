import { MedplumClient } from '@medplum/core';
async function main() {
  const m = new MedplumClient({ baseUrl: 'https://api.medplum.com/' });
  await m.startClientLogin(process.env.MEDPLUM_CLIENT_ID!, process.env.MEDPLUM_CLIENT_SECRET!);
  const project = await m.readResource('Project', '4544cf74-df08-4973-b8d1-4e438731c023');
  console.log('current features:', project.features);
  const features = Array.from(new Set([...(project.features ?? []), 'bots']));
  const updated = await m.updateResource({ ...project, features });
  console.log('updated features:', updated.features);
}
main().catch((e) => { console.error(JSON.stringify(e.outcome ?? e)); process.exit(1); });

// Builds the screens once, and one loaded stockroom that each file copies.
import { execSync } from 'node:child_process';
import { ROOT, TEMPLATE, WHO, backup, direct, startApp } from './lib.js';
export default async function () {
  if (process.env.DATABASE_URL) throw new Error('DATABASE_URL is set. These tests never run against a real database.');
  execSync('npx vite build', { cwd: ROOT, stdio: 'pipe' });
  const app = await startApp({ empty: true, port: 3099, dir: TEMPLATE }), c = direct(app.url), ok = r => { if (r.status !== 200) throw new Error(r.error); return r; };
  ok(await c('setup', WHO.cecilia));
  for (const w of [WHO.elliot, WHO.packers, WHO.priya]) ok(await c('users/save', w));
  const { pictures, ...details } = backup; ok(await c('load/begin', details));
  for (const [id, data] of Object.entries(pictures)) ok(await c('load/photo', { id, data }));
  await app.stop();
}

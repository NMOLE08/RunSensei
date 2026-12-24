import { Buffer } from 'node:buffer';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'dist-privacy');
const preview = process.argv.includes('--preview');
const envFile = resolve(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

function publicSupabaseKey(key) {
  if (/^sb_publishable_[\w-]+$/.test(key ?? '')) return true;
  try {
    const parts = key?.split('.') ?? [];
    return parts.length === 3 && JSON.parse(Buffer.from(parts[1], 'base64url').toString()).role === 'anon';
  } catch {
    return false;
  }
}

const contact = process.env.TORTO_PRIVACY_CONTACT_EMAIL?.trim();
const validContact = /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(contact ?? '');
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
let origin;
if (!preview) {
  if (!validContact) throw new Error('Set TORTO_PRIVACY_CONTACT_EMAIL to the public privacy contact.');
  try {
    const url = new URL(supabaseUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error();
    origin = url.origin;
  } catch {
    throw new Error('Set EXPO_PUBLIC_SUPABASE_URL to an HTTPS Supabase project origin.');
  }
  if (!publicSupabaseKey(supabaseKey)) {
    throw new Error('Set EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to a public Supabase publishable or anon key.');
  }
}

await cp(resolve(root, 'site'), output, { recursive: true });
const assets = resolve(output, 'assets');
await mkdir(assets, { recursive: true });
for (const [source, target] of [
  ['assets/images/torto-icon.png', 'torto-icon.png'],
  ['assets/coaches/moss-onboarding-notes-still.webp', 'moss-onboarding-notes-still.webp'],
  ['assets/coaches/jett-hi-still.webp', 'jett-hi-still.webp'],
  ['assets/fonts/Inter-Variable.ttf', 'Inter-Variable.ttf'],
  ['node_modules/@supabase/supabase-js/dist/umd/supabase.js', 'supabase.js'],
  ['node_modules/@supabase/supabase-js/LICENSE', 'supabase-license.txt'],
]) await cp(resolve(root, source), resolve(assets, target));

const connect = origin ? `'self' ${origin}` : "'self'";
const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; img-src 'self'; font-src 'self'; style-src 'self'; script-src 'self'; connect-src ${connect}">`;
const contactMarkup = !preview
  ? `<p><a href="mailto:${contact}">${contact}</a></p>`
  : '<p>The public privacy contact will be listed on the published page.</p>';
for (const page of ['privacy/index.html', 'delete-account/index.html', 'terms/index.html', 'auth/callback/index.html']) {
  const path = resolve(output, page);
  const html = await readFile(path, 'utf8');
  await writeFile(path, html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  ${csp}`)
    .replace('<!-- PRIVACY_CONTACT -->', contactMarkup));
}
await writeFile(resolve(output, 'site-config.json'), JSON.stringify(preview ? {} : {
  supabaseUrl: origin,
  supabasePublishableKey: supabaseKey,
}) + '\n');
console.log(`Created ${preview ? 'preview' : 'publishable'} pages in dist-privacy/`);

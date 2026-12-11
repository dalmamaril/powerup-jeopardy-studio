#!/usr/bin/env node
/**
 * Seed the shared Firestore library from the built-in content in src/data.
 *
 *   npm run seed                  add built-in items that are missing from Firestore (existing docs untouched)
 *   npm run seed -- --overwrite   also replace existing docs that share an id with a built-in item
 *   npm run seed -- --dry-run     show what would be written, write nothing
 *
 * Credentials (admin access, bypasses security rules), either:
 *   - a service account key: Firebase console → Project settings → Service accounts → Generate new private key,
 *     saved as ./service-account.json (gitignored) or pointed to by GOOGLE_APPLICATION_CREDENTIALS; or
 *   - Application Default Credentials: `gcloud auth application-default login`.
 * The project id is read from VITE_FIREBASE_PROJECT_ID in .env.local (or the environment).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applicationDefault, cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const DATA_DIR = join(ROOT, 'src/data');
const args = new Set(process.argv.slice(2));
const OVERWRITE = args.has('--overwrite');
const DRY_RUN = args.has('--dry-run');

function readEnvFile(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split('\n')
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map(([, k, v]) => [k, v.replace(/^['"]|['"]$/g, '')])
  );
}

const env = { ...readEnvFile(join(ROOT, '.env')), ...readEnvFile(join(ROOT, '.env.local')), ...process.env };
const projectId = env.VITE_FIREBASE_PROJECT_ID;
if (!projectId) {
  console.error('VITE_FIREBASE_PROJECT_ID is not set (.env.local).');
  process.exit(1);
}

const keyPath = env.GOOGLE_APPLICATION_CREDENTIALS || join(ROOT, 'service-account.json');
const adcPath = join(homedir(), '.config/gcloud/application_default_credentials.json');
if (!existsSync(keyPath) && !existsSync(adcPath)) {
  console.error(
    'No admin credentials found. Either:\n' +
      '  - Firebase console → Project settings → Service accounts → Generate new private key,\n' +
      `    save it as ${join(ROOT, 'service-account.json')} (gitignored); or\n` +
      '  - run `gcloud auth application-default login`.'
  );
  process.exit(1);
}
const credential = existsSync(keyPath)
  ? cert(JSON.parse(readFileSync(keyPath, 'utf8')))
  : applicationDefault();

initializeApp({ credential, projectId });
const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

// Same rules as src/data/loadLibrary.ts.
function loadBuiltIns() {
  const decks = readdirSync(DATA_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => readJson(join(DATA_DIR, f)))
    .filter((d) => d && !Array.isArray(d) && Array.isArray(d.stages));

  const catDir = join(DATA_DIR, 'categories');
  const categories = readdirSync(catDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const data = readJson(join(catDir, f));
      const fallback = basename(f, '.json');
      return {
        id: data.id || `folder_${fallback}`,
        name: data.name || fallback,
        questions: Array.isArray(data.questions) ? data.questions : []
      };
    });

  const savedRounds = readJson(join(DATA_DIR, 'savedRounds.json'));
  return { decks, categories, savedRounds };
}

async function seedCollection(name, items) {
  const col = db.collection(name);
  const existing = await col.get();
  const existingIds = new Set(existing.docs.map((d) => d.id));
  const existingNames = new Set(existing.docs.map((d) => String(d.get('name') || '').trim().toLowerCase()));
  let nextOrder = existing.docs.reduce((max, d) => Math.max(max, Number(d.get('_order')) || 0), -1) + 1;

  const batch = db.batch();
  const report = { added: [], replaced: [], skipped: [] };

  items.forEach((item, idx) => {
    const ref = col.doc(item.id);
    if (existingIds.has(item.id)) {
      if (!OVERWRITE) return report.skipped.push(item.name);
      const order = existing.docs.find((d) => d.id === item.id)?.get('_order');
      batch.set(ref, { ...item, _order: typeof order === 'number' ? order : nextOrder++ });
      return report.replaced.push(item.name);
    }
    // Categories also dedupe by name, like the app does.
    if (name === 'categories' && existingNames.has(String(item.name).trim().toLowerCase())) {
      return report.skipped.push(`${item.name} (same name exists)`);
    }
    batch.set(ref, { ...item, _order: existing.empty ? idx : nextOrder++ });
    report.added.push(item.name);
  });

  if (!DRY_RUN && (report.added.length || report.replaced.length)) await batch.commit();
  console.log(`\n${name}:`);
  for (const [k, list] of Object.entries(report)) {
    if (list.length) console.log(`  ${k.padEnd(8)} ${list.join(', ')}`);
  }
  if (!items.length) console.log('  (no built-in items)');
}

const builtIns = loadBuiltIns();
console.log(`Project: ${projectId}${DRY_RUN ? '  [dry run]' : ''}${OVERWRITE ? '  [overwrite]' : ''}`);

try {
  await seedCollection('decks', builtIns.decks);
  await seedCollection('categories', builtIns.categories);
  await seedCollection('savedRounds', builtIns.savedRounds);

  if (!DRY_RUN) {
    // Tell the app these built-ins were offered, so it doesn't re-add ones the team later deletes.
    await db.doc('meta/library').set(
      {
        seeded: true,
        builtIns: {
          decks: FieldValue.arrayUnion(...builtIns.decks.map((d) => d.id)),
          categories: FieldValue.arrayUnion(...builtIns.categories.map((c) => c.id)),
          savedRounds: FieldValue.arrayUnion(...builtIns.savedRounds.map((r) => r.id))
        }
      },
      { merge: true }
    );
  }
  console.log(DRY_RUN ? '\nDry run: nothing written.' : '\nDone.');
  process.exit(0);
} catch (err) {
  console.error('\nSeeding failed:', err.message || err);
  if (String(err.message || err).includes('credential')) {
    console.error('Add service-account.json in the project root, or run `gcloud auth application-default login`.');
  }
  process.exit(1);
}

import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const projectId = 'demo-agora-local';
const configPath = path.resolve('.firebase.local.json');
const generatedDirectory = path.resolve('.next', 'firebase-local');
const generatedRulesPath = path.join(generatedDirectory, 'firestore.rules');
const generatedDatabaseRulesPath = path.join(generatedDirectory, 'database.rules.json');
let configCreated = false;

async function main() {
  if (process.env.NODE_ENV === 'production'
    || process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== 'true') {
    throw new Error('Set NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true in .env.local before starting local emulators.');
  }

  const productionRules = await readFile('firestore.rules', 'utf8');
  const databaseRules = await readFile('database.rules.json', 'utf8');
  const totpRequirement = /(\s*&& request\.auth\.token\.email_verified == true)\s*&& request\.auth\.token\.keys\(\)\.hasAny\(\['firebase'\]\)\s*&& request\.auth\.token\.firebase\.sign_in_second_factor == 'totp';/g;
  const matches = [...productionRules.matchAll(totpRequirement)];
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one Super Admin TOTP rule, found ${matches.length}. Refusing to generate emulator rules.`);
  }

  const emulatorRules = productionRules.replace(totpRequirement, '$1;');
  await mkdir(generatedDirectory, { recursive: true });
  await writeFile(generatedRulesPath, emulatorRules, 'utf8');
  await writeFile(generatedDatabaseRulesPath, databaseRules, 'utf8');

  const emulatorConfig = {
    firestore: { rules: path.relative(process.cwd(), generatedRulesPath).split(path.sep).join('/') },
    database: { rules: path.relative(process.cwd(), generatedDatabaseRulesPath).split(path.sep).join('/') },
    storage: { rules: 'storage.rules' },
    emulators: {
      auth: { port: 9099 },
      firestore: { port: 8082 },
      database: { port: 9000 },
      storage: { port: 9199 },
      ui: { enabled: true, port: 4000 },
    },
  };
  await writeFile(configPath, JSON.stringify(emulatorConfig, null, 2), { flag: 'wx' });
  configCreated = true;

  console.log(`Starting isolated Firebase emulators for ${projectId}.`);
  console.log('Only the generated emulator rules omit TOTP; firestore.rules remains unchanged.');

  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const child = spawn(command, [
    'firebase',
    'emulators:start',
    '--only',
    'auth,firestore,database,storage',
    '--project',
    projectId,
    '--config',
    '.firebase.local.json',
  ], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  const exitCode = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 1));
  });

  await rm(configPath, { force: true });
  configCreated = false;
  process.exitCode = exitCode;
}

main().catch(async (error) => {
  if (configCreated) await rm(configPath, { force: true });
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

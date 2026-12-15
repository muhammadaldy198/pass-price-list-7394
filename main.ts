// main.ts: hands the entry in: copies game/ and screenshots/ to the output directory and writes dossier.json with the kit library.
// Node 22, standard library only. Run locally with: MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// Name every screenshot the gate would refuse (buildDossier stops at the first one it meets).
const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
for (const name of shots) {
  const bytes = statSync(join(out, 'screenshots', name)).size;
  if (bytes > caps.screenshots!.max_bytes!) console.error(`main.ts: screenshots/${name} is ${bytes} bytes (max ${caps.screenshots!.max_bytes})`);
}
if (shots.length < 3 || shots.length > 4) console.error(`main.ts: screenshots/ holds ${shots.length} images (3 to 4 needed)`);

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

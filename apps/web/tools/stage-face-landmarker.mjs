// Offline staging only (architecture/monitoring.md §3): copies the pinned
// @mediapipe/tasks-vision wasm runtime and the FaceLandmarker model into
// public/models/face-v1/ and writes a manifest with sha256 digests. Never
// downloads anything; the model file must already be present locally (the
// model artifact is not redistributed through git — see .gitignore).
//
// Usage:
//   node tools/stage-face-landmarker.mjs <path-to-face_landmarker.task>
//   node tools/stage-face-landmarker.mjs --check
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../', import.meta.url));
const dest = join(web, 'public/models/face-v1');
const MODEL_NAME = 'face_landmarker.task';
const WASM_FILES = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_module_internal.js',
  'vision_wasm_module_internal.wasm',
];
const ENGINE_VERSION = 'mon3-engine-1';

async function digest(path) {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
}

if (process.argv[2] === '--check') {
  // Presence check for CI: staged assets are local-only, so absence is normal
  // in a clean checkout; the page degrades to a model-loading error. When the
  // model is present, verify the manifest digests so a partial copy is caught.
  if (!existsSync(join(dest, MODEL_NAME))) process.exit(0);
  const manifestPath = join(dest, 'manifest.json');
  if (!existsSync(manifestPath)) {
    console.error('FaceLandmarker manifest is missing; re-run stage:face.');
    process.exit(1);
  }
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const files = Object.entries(manifest.files ?? {});
  if (files.length === 0) {
    console.error('FaceLandmarker manifest lists no files; re-run stage:face.');
    process.exit(1);
  }
  for (const [name, expected] of files) {
    const path = name === MODEL_NAME ? join(dest, name) : join(dest, 'wasm', name);
    if (!existsSync(path) || (await digest(path)) !== expected) {
      console.error(`FaceLandmarker asset missing or corrupt: ${name}; re-run stage:face.`);
      process.exit(1);
    }
  }
  process.stdout.write('FaceLandmarker assets verified.\n');
  process.exit(0);
}

const modelArg = process.argv[2];
if (!modelArg || modelArg === '--check') {
  console.error('Supply the local face_landmarker.task path.');
  process.exit(1);
}
if (!existsSync(modelArg)) throw new Error('Model file not found: ' + modelArg);

const require = createRequire(import.meta.url);
// tasks-vision exports the wasm files directly; resolve one and walk up.
const pkg = join(dirname(require.resolve('@mediapipe/tasks-vision/vision_wasm_internal.js')));
const wasmDest = join(dest, 'wasm');
await mkdir(wasmDest, { recursive: true });
await mkdir(dest, { recursive: true });
await copyFile(modelArg, join(dest, MODEL_NAME));

const manifest = { name: 'face-landmarker', version: ENGINE_VERSION, files: {} };
for (const name of [MODEL_NAME, ...WASM_FILES]) {
  // The model lands in face-v1/; wasm runtime files in face-v1/wasm/ (the
  // path FilesetResolver expects).
  const to = name === MODEL_NAME ? join(dest, name) : join(wasmDest, name);
  const from = name === MODEL_NAME ? to : join(pkg, name);
  await copyFile(from, to);
  manifest.files[name] = await digest(from);
}
await writeFile(join(dest, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
process.stdout.write(
  `Staged FaceLandmarker model and wasm runtime into public/models/face-v1/ with digest manifest.\n`,
);

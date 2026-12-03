// Offline staging only. Never download model artifacts, and never stage into a release build.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const web = fileURLToPath(new URL('../', import.meta.url));
const dest = join(web, 'public/models/screen-siglip-v1');
if (process.argv[2] === '--check') {
  if (existsSync(dest) && process.env.SIGLIP_LOCAL_EVALUATION !== '1')
    throw new Error('Local SigLIP evaluation assets present; use a clean release checkout.');
} else {
  if (!process.argv[2] || process.env.SIGLIP_LOCAL_EVALUATION !== '1')
    throw new Error('Supply the local model directory and set SIGLIP_LOCAL_EVALUATION=1.');
  const model = resolve(process.argv[2]),
    require = createRequire(import.meta.url);
  const lib = require.resolve('@huggingface/transformers');
  const ort = dirname(createRequire(lib).resolve('onnxruntime-web'));
  const rt = join(ort, 'ort-wasm-simd-threaded.asyncify');
  const files = [
    [
      join(dirname(lib), 'transformers.min.js'),
      'transformers.mjs',
      '8b5a3171f8876bab2b1820a7d65eb87628e3d30bb5ea85b9dd398e76eb34decb',
    ],
    [rt + '.mjs', 'ort.mjs', '0966b6105cd936744498aa60df7a22cbd47af3374dbc64a9ab561c08a71e3611'],
    [rt + '.wasm', 'ort.wasm', '49871f5a4409519797e127440868a6d1923339d9185907f301a5b2a1d90af082'],
    ...[
      ['config.json', 'e6de71291f181b0b81adc93098787bb4597a79dc18f59737feda8f41671fb6a2'],
      [
        'preprocessor_config.json',
        '21ee046a8a52a65e5f9c177bf840bfb39ea66c9c54cf2760630efd58e0a3ec80',
      ],
      [
        'onnx/vision_model_quantized.onnx',
        'ef14a954f3d57e1806666432bd9785004c1dc27100aa260eee0cb0f10a5de058',
      ],
    ].map(([name, sha]) => [join(model, name), 'models/siglip/' + name, sha]),
  ];
  for (const [path, name, sha] of files) {
    const bytes = await readFile(path);
    if (createHash('sha256').update(bytes).digest('hex') !== sha)
      throw new Error('Unexpected digest: ' + name);
    await mkdir(dirname(join(dest, name)), { recursive: true });
    await writeFile(join(dest, name), bytes);
  }
  await build({
    entryPoints: [join(web, 'features/screen-monitoring/capture/siglip.worker.ts')],
    bundle: true,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    outfile: join(dest, 'worker.js'),
  });
  process.stdout.write(
    'Staged verified vision-only assets and local worker for loopback evaluation.\n',
  );
}

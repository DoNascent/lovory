import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { objectExists, putAssetBuffer } from '../oss.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODELS_DIR = path.resolve(__dirname, '../../../frontend/public/models');

const IMGLY_VERSION = '1.7.0';
const CDN_BASES = [
  `https://cdn.jsdelivr.net/npm/@imgly/background-removal-data@${IMGLY_VERSION}/dist/`,
  `https://staticimgly.com/@imgly/background-removal-data/${IMGLY_VERSION}/dist/`,
  `https://unpkg.com/@imgly/background-removal-data@${IMGLY_VERSION}/dist/`,
];

async function fetchWithFallback(filename: string): Promise<Buffer> {
  let lastErr: unknown;
  for (const base of CDN_BASES) {
    const url = `${base}${filename}`;
    try {
      const res = await fetch(url);
      if (res.ok) {
        const ab = await res.arrayBuffer();
        return Buffer.from(ab);
      }
      lastErr = new Error(`${res.status} ${res.statusText} (${url})`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Failed to fetch ${filename}: ${String(lastErr)}`);
}

async function syncModels() {
  console.log('=== [1/2] Syncing 3D GLB models to Aliyun OSS (assets/models/) ===');
  const files = fs.readdirSync(MODELS_DIR).filter((f) => f.endsWith('.glb'));
  for (const file of files) {
    const key = `assets/models/${file}`;
    const buf = fs.readFileSync(path.join(MODELS_DIR, file));
    await putAssetBuffer(key, buf, 'model/gltf-binary');
    console.log(`  ✓ Uploaded ${key} (${(buf.length / 1024).toFixed(1)} KB)`);
  }
}

async function syncBgRemovalWeights() {
  console.log('=== [2/2] Mirroring @imgly/background-removal (isnet_quint8 + WASM) to Aliyun OSS ===');
  const resourcesBuf = await fetchWithFallback('resources.json');
  await putAssetBuffer('assets/bg-removal/resources.json', resourcesBuf, 'application/json');
  console.log('  ✓ Uploaded assets/bg-removal/resources.json');

  const manifest = JSON.parse(resourcesBuf.toString('utf8')) as Record<
    string,
    { mime: string; chunks: { hash?: string; name?: string; offsets: number[] }[] }
  >;

  // Mirror quantized isnet_quint8 (fast, ~44MB) + all onnxruntime-web wasm/mjs chunks
  const targetKeys = Object.keys(manifest).filter(
    (k) => k.includes('isnet_quint8') || k.includes('onnxruntime-web'),
  );

  const uniqueChunks = new Map<string, string>();
  for (const rk of targetKeys) {
    const entry = manifest[rk];
    for (const chunk of entry.chunks || []) {
      const fname = chunk.hash || chunk.name;
      if (fname) {
        uniqueChunks.set(fname, 'application/octet-stream');
      }
    }
  }

  const entries = [...uniqueChunks.entries()];
  console.log(`  Found ${entries.length} chunks for ${targetKeys.join(', ')}`);
  const CONCURRENCY = 4;
  let completed = 0;

  async function worker(queue: [string, string][]) {
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next) break;
      const [chunkName, mime] = next;
      const key = `assets/bg-removal/${chunkName}`;
      if (await objectExists(key)) {
        completed++;
        console.log(`  [${completed}/${entries.length}] Skip existing ${chunkName}`);
        continue;
      }
      const buf = await fetchWithFallback(chunkName);
      await putAssetBuffer(key, buf, mime);
      completed++;
      console.log(
        `  [${completed}/${entries.length}] ✓ Mirrored ${chunkName} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`,
      );
    }
  }

  const queue = [...entries];
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker(queue)));
}

async function main() {
  await syncModels();
  await syncBgRemovalWeights();
  console.log('ALL ASSETS SYNCED TO ALIYUN OSS (rcc-lovory) SUCCESSFULLY!');
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});

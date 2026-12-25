import { deleteObjectBestEffort, signGetUrl, signPutUrl } from '../oss.js';

async function main() {
  const key = 'healthcheck/test.txt';
  console.log('[1/3] Signing presigned PUT URL (V4) for', key);
  const putUrl = await signPutUrl(key, 'text/plain', 300);

  const putRes = await fetch(putUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain' },
    body: 'ok',
  });
  if (!putRes.ok) {
    const errText = await putRes.text();
    throw new Error(`PUT failed: ${putRes.status} ${errText}`);
  }
  console.log('[1/3] PUT 200 OK');

  console.log('[2/3] Signing presigned GET URL and verifying content...');
  const getUrl = await signGetUrl(key, 300);
  const getRes = await fetch(getUrl);
  const text = await getRes.text();
  if (!getRes.ok || text !== 'ok') {
    throw new Error(`GET verification failed: ${getRes.status} body="${text}"`);
  }
  console.log('[2/3] GET 200 OK (content matched "ok")');

  console.log('[3/3] Cleaning up test object via DeleteObject...');
  await deleteObjectBestEffort(key);
  console.log('[3/3] Cleanup OK — Aliyun OSS rcc-lovory 3-step verification PASSED!');
}

main().catch((err) => {
  console.error('OSS healthcheck FAILED:', err);
  process.exit(1);
});

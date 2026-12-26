/// <reference lib="webworker" />
import { removeBackground } from '@imgly/background-removal';

interface CutoutRequest {
  id: number;
  blob: Blob;
  publicPath: string;
  sourceLabel: string;
  preferGpu: boolean;
}

async function supportsWebGpu(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<unknown | null> };
    };
    if (!nav?.gpu?.requestAdapter) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

self.onmessage = async (event: MessageEvent<CutoutRequest>) => {
  const { id, blob, publicPath, sourceLabel, preferGpu } = event.data;

  try {
    const useGpu = preferGpu && (await supportsWebGpu());
    const device: 'gpu' | 'cpu' = useGpu ? 'gpu' : 'cpu';

    const resultBlob = await removeBackground(blob, {
      model: 'isnet_quint8',
      device,
      publicPath,
      progress: (key: string, current: number, total: number) => {
        if (total > 0) {
          const p = Math.min(1, current / total);
          const pct = Math.round(p * 100);
          const stage = key.includes('fetch')
            ? `首次需下载 AI 模型（约 10～20 秒，之后缓存免等）· ${pct}%`
            : useGpu
              ? `正在显卡加速智能抠图（预计 1～4 秒，可先填写物件信息）...`
              : `正在后台智能抠图（预计 3～8 秒，可先填写物件信息）...`;
          self.postMessage({ id, type: 'progress', stage, ratio: 0.14 + p * 0.68 });
        }
      },
      output: {
        format: 'image/png',
        quality: 0.92,
      },
    });

    self.postMessage({ id, type: 'done', blob: resultBlob, device });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ id, type: 'error', message });
  }
};

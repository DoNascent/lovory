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
            ? `正在从${sourceLabel}加载抠图模型 (${pct}%)...`
            : useGpu
              ? `正在用显卡加速智能抠图 (${pct}%)...`
              : `正在后台智能抠图，可先填写右侧信息 (${pct}%)...`;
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

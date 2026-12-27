import {
  AuthUser,
  FurnitureInstance,
  OnlineMusicTrack,
  RoomCapsule,
  RoomCompletionRecord,
  RoomData,
  RoomItem,
  RoomMessage,
  RoomMusicMeta,
  RoomSummary,
  UserAsset,
} from '../types/room';
import {
  DEMO_STICKER_BEAR,
  DEMO_STICKER_LIGHTSTICK,
  DEMO_STICKER_MUG,
  DEMO_STICKER_PAW,
  DEMO_STICKER_POLAROID,
  DEMO_STICKER_TICKET,
} from './demoStickers';

/**
 * Production (aw.rcc320.com) allows CORS on Aliyun OSS, so setting crossOrigin="anonymous"
 * prevents Canvas tainting & CORS cache collisions. On localhost dev (where OSS CORS only
 * whitelists aw.rcc320.com), omitting crossOrigin lets <img> load OSS URLs cleanly.
 */
export const OSS_IMG_CORS: 'anonymous' | undefined =
  typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? 'anonymous'
    : undefined;

const TOKEN_KEY = 'lovory_auth_token_v1';

const DEMO_ASSET_MAP: Record<string, string> = {
  'demo:polaroid': DEMO_STICKER_POLAROID,
  'demo:ticket': DEMO_STICKER_TICKET,
  'demo:bear': DEMO_STICKER_BEAR,
  'demo:mug': DEMO_STICKER_MUG,
  'demo:lightstick': DEMO_STICKER_LIGHTSTICK,
  'demo:paw': DEMO_STICKER_PAW,
};

export function resolveMediaUrl(url: string): string {
  return DEMO_ASSET_MAP[url] || url;
}

export function hydrateRoomUrls(room: RoomData): RoomData {
  return {
    ...room,
    items: (room.items || []).map((item) => ({
      ...item,
      imageUrl: resolveMediaUrl(item.imageUrl),
    })),
  };
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return await res.blob();
}

export async function uploadBlobToOss(
  blob: Blob,
  purpose: 'sticker' | 'audio' | 'avatar' | 'cover' | 'song' = 'sticker',
): Promise<{ objectKey: string }> {
  const contentType = (blob.type || 'image/webp').split(';')[0].trim().toLowerCase();
  const presign = await apiFetch<{
    objectKey: string;
    uploadUrl: string;
    contentType: string;
  }>('/api/uploads/presign', {
    method: 'POST',
    body: JSON.stringify({
      purpose,
      contentType,
      sizeBytes: blob.size,
    }),
  });

  try {
    const putRes = await fetch(presign.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': presign.contentType,
      },
      body: blob,
    });
    if (!putRes.ok) {
      throw new Error(`云端存储返回状态 ${putRes.status}`);
    }
  } catch (err) {
    // Local dev convenience: localhost origin is not in production OSS CORS, so use dev-only proxy
    if (import.meta.env.DEV) {
      const token = getAuthToken();
      const proxyRes = await fetch(
        `/api/uploads/dev-proxy?objectKey=${encodeURIComponent(presign.objectKey)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': presign.contentType,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: blob,
        },
      );
      if (proxyRes.ok) {
        return { objectKey: presign.objectKey };
      }
    }
    console.error('[Lovory OSS Direct Upload Error]:', err);
    throw new Error('图片上传失败，请检查网络连接后重试');
  }

  return { objectKey: presign.objectKey };
}

// === AUTH ===
export async function fetchMe(): Promise<AuthUser | null> {
  const res = await apiFetch<{ user: AuthUser | null }>('/api/auth/me');
  return res.user;
}

export async function updateMyNickname(nickname: string): Promise<AuthUser> {
  const res = await apiFetch<{ user: AuthUser }>('/api/auth/me', {
    method: 'PATCH',
    body: JSON.stringify({ nickname }),
  });
  return res.user;
}

export async function sendSmsCode(phone: string): Promise<{ ok: boolean; cooldownSeconds: number }> {
  return apiFetch('/api/auth/sms/send', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });
}

export async function verifySmsCode(
  phone: string,
  code: string,
  nickname?: string,
): Promise<{ token: string; user: AuthUser; isNewUser?: boolean }> {
  const res = await apiFetch<{ token: string; user: AuthUser; isNewUser?: boolean }>('/api/auth/sms/verify', {
    method: 'POST',
    body: JSON.stringify({ phone, code, nickname }),
  });
  setAuthToken(res.token);
  return res;
}

export async function loginAsGuest(): Promise<{ token: string; user: AuthUser; isNewUser?: boolean }> {
  const res = await apiFetch<{ token: string; user: AuthUser; isNewUser?: boolean }>('/api/auth/guest', {
    method: 'POST',
  });
  setAuthToken(res.token);
  return res;
}

// === PERSONAL ASSET LIBRARY ===
export async function fetchMyAssets(): Promise<UserAsset[]> {
  const res = await apiFetch<{ assets: UserAsset[] }>('/api/assets/mine');
  return res.assets.map((a) => ({ ...a, imageUrl: resolveMediaUrl(a.imageUrl) }));
}

export async function deleteMyAsset(assetId: string): Promise<void> {
  await apiFetch(`/api/assets/mine/${encodeURIComponent(assetId)}`, { method: 'DELETE' });
}

// === ROOMS ===
export async function fetchPublicRooms(): Promise<RoomSummary[]> {
  const res = await apiFetch<{ rooms: RoomSummary[] }>('/api/rooms/public');
  return res.rooms;
}

export async function fetchMyRooms(): Promise<RoomSummary[]> {
  const res = await apiFetch<{ rooms: RoomSummary[] }>('/api/rooms/mine');
  return res.rooms;
}

export async function fetchRoomById(id: string, shareToken?: string | null): Promise<RoomData> {
  const qs = shareToken ? `?share=${encodeURIComponent(shareToken)}` : '';
  const res = await apiFetch<{ room: RoomData }>(`/api/rooms/${encodeURIComponent(id)}${qs}`);
  return hydrateRoomUrls(res.room);
}

export async function likeRoom(
  id: string,
  shareToken?: string | null,
): Promise<{ likesCount: number }> {
  const qs = shareToken ? `?share=${encodeURIComponent(shareToken)}` : '';
  return apiFetch(`/api/rooms/${encodeURIComponent(id)}/like${qs}`, { method: 'POST' });
}

// === GUESTBOOK / BLESSING WALL ===
export async function fetchRoomMessages(
  roomId: string,
  shareToken?: string | null,
): Promise<{ count: number; messages: RoomMessage[] }> {
  const qs = shareToken ? `?share=${encodeURIComponent(shareToken)}` : '';
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/messages${qs}`);
}

export async function postRoomMessage(
  roomId: string,
  payload: { content: string; authorName?: string; shareToken?: string | null },
): Promise<{ message: RoomMessage; count?: number; duplicate?: boolean }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteRoomMessage(roomId: string, messageId: string): Promise<void> {
  await apiFetch(
    `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}`,
    { method: 'DELETE' },
  );
}

export async function recordRoomCompletion(
  roomId: string,
  payload: {
    visitorName?: string;
    note?: string;
    topItemTitle?: string;
    topItemSeconds?: number;
    shareToken?: string | null;
  },
): Promise<{ completionsCount: number; completion: RoomCompletionRecord }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/completions`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchRoomCompletions(
  roomId: string,
): Promise<{ completionsCount: number; completions: RoomCompletionRecord[] }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/completions`);
}

export async function createRoom(payload: {
  name: string;
  subtitle: string;
  loveTarget: string;
  themeId: string;
  isPublic: boolean;
  layoutTemplate?: string;
  doorplateStyle?: string;
  closingNote?: string;
  rewardText?: string;
  shareEnabled?: boolean;
  furniture?: FurnitureInstance[];
}): Promise<RoomData> {
  const res = await apiFetch<{ room: RoomData }>('/api/rooms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return hydrateRoomUrls(res.room);
}

export async function updateRoom(
  id: string,
  patch: Partial<
    Pick<
      RoomData,
      | 'name'
      | 'subtitle'
      | 'loveTarget'
      | 'themeId'
      | 'isPublic'
      | 'doorplateStyle'
      | 'closingNote'
      | 'rewardText'
      | 'shareEnabled'
      | 'coverKey'
      | 'musicKey'
      | 'furniture'
    >
  > & { musicMeta?: RoomMusicMeta | null },
): Promise<RoomData> {
  const res = await apiFetch<{ room: RoomData }>(`/api/rooms/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return hydrateRoomUrls(res.room);
}

export async function searchOnlineMusic(query: string): Promise<OnlineMusicTrack[]> {
  const q = query.trim();
  if (!q) return [];
  const res = await apiFetch<{ tracks: OnlineMusicTrack[] }>(
    `/api/music/search?q=${encodeURIComponent(q)}`,
  );
  return res.tracks || [];
}

export async function deleteRoom(id: string): Promise<void> {
  await apiFetch(`/api/rooms/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// === ITEMS ===
export async function createRoomItem(
  roomId: string,
  payload: {
    title: string;
    loveTarget: string;
    date: string;
    story: string;
    imageKey: string;
    audioKey?: string;
    aspectRatio: number;
    stickerStyle: string;
    zone: string;
    position: [number, number, number];
    scale: number;
    rotation: number;
    tapeColor?: string;
  },
): Promise<RoomItem> {
  const res = await apiFetch<{ item: RoomItem }>(
    `/api/rooms/${encodeURIComponent(roomId)}/items`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return { ...res.item, imageUrl: resolveMediaUrl(res.item.imageUrl) };
}

export async function updateRoomItem(
  roomId: string,
  itemId: string,
  patch: Partial<Omit<RoomItem, 'tilt'>> & { tilt?: number | null },
): Promise<RoomItem> {
  const res = await apiFetch<{ item: RoomItem }>(
    `/api/rooms/${encodeURIComponent(roomId)}/items/${encodeURIComponent(itemId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return { ...res.item, imageUrl: resolveMediaUrl(res.item.imageUrl) };
}

export async function deleteRoomItem(roomId: string, itemId: string): Promise<void> {
  await apiFetch(
    `/api/rooms/${encodeURIComponent(roomId)}/items/${encodeURIComponent(itemId)}`,
    { method: 'DELETE' },
  );
}

// === TIME CAPSULES ===

export async function fetchRoomCapsules(
  roomId: string,
  shareToken?: string | null,
): Promise<{ capsules: RoomCapsule[]; total: number }> {
  const qs = shareToken ? `?share=${encodeURIComponent(shareToken)}` : '';
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/capsules${qs}`);
}

export async function createRoomCapsule(
  roomId: string,
  payload: { title: string; content: string; unlockAt: number },
): Promise<{ capsule: RoomCapsule }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/capsules`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteRoomCapsule(roomId: string, capsuleId: string): Promise<void> {
  await apiFetch(
    `/api/rooms/${encodeURIComponent(roomId)}/capsules/${encodeURIComponent(capsuleId)}`,
    { method: 'DELETE' },
  );
}

import { RoomData } from '../types/room';
import { INITIAL_DEMO_ROOMS } from '../data/demoRooms';

const DB_NAME = 'lovory_db_v1';
const STORE_NAME = 'rooms_store';
const KEY = 'rooms';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadRooms(): Promise<RoomData[]> {
  try {
    const db = await openDb();
    const rooms = await new Promise<RoomData[] | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(KEY);
      req.onsuccess = () => resolve(req.result as RoomData[] | undefined);
      req.onerror = () => reject(req.error);
    });
    if (rooms && Array.isArray(rooms) && rooms.length > 0) {
      return rooms;
    }
  } catch (err) {
    console.warn('[Lovory] IndexedDB read failed, using demo rooms:', err);
  }
  return INITIAL_DEMO_ROOMS;
}

export async function saveRooms(rooms: RoomData[]): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(rooms, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('[Lovory] IndexedDB save failed:', err);
  }
}

export async function resetDemoRooms(): Promise<RoomData[]> {
  await saveRooms(INITIAL_DEMO_ROOMS);
  return INITIAL_DEMO_ROOMS;
}

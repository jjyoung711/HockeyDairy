import { parseAppData } from '../domain/appDataSchema';
import type { AppData } from '../domain/types';

/**
 * 브라우저 영구 저장소(localStorage) 읽기·쓰기.
 * 저장소를 쓸 수 없는 환경에서는 메모리에만 보관하고 isPersistent()로 알린다.
 */

export type LoadOutcome =
  | { status: 'empty' }
  | { status: 'ok'; data: AppData }
  | { status: 'corrupt'; errors: string[] };

export type SaveOutcome = { ok: true } | { ok: false; reason: 'quota' | 'unknown' };

export interface StorageService {
  isPersistent(): boolean;
  load(): Promise<LoadOutcome>;
  save(data: AppData): Promise<SaveOutcome>;
  clear(): Promise<SaveOutcome>;
  /** 다른 탭에서 데이터가 바뀌면 알린다. */
  subscribe(listener: () => void): () => void;
}

export const STORAGE_KEY = 'hockey-journal:data:v1';
/** 예전 버전의 예시 데이터(데모) 저장 키. 더 이상 쓰지 않아 읽을 때 지운다. */
const LEGACY_DEMO_KEYS = ['hockey-journal:demo:v1', 'hockey-journal:mode'] as const;

function probeLocalStorage(): Storage | null {
  try {
    const storage = window.localStorage;
    const probeKey = 'hockey-journal:probe';
    storage.setItem(probeKey, '1');
    storage.removeItem(probeKey);
    return storage;
  } catch {
    return null;
  }
}

function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'QuotaExceededError' || error.code === 22);
}

export function createStorageService(): StorageService {
  const storage = typeof window === 'undefined' ? null : probeLocalStorage();
  const memory = new Map<string, string>();
  let persistRequested = false;

  const read = (key: string): string | null => {
    if (!storage) return memory.get(key) ?? null;
    try {
      return storage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  };

  const write = (key: string, value: string): void => {
    if (!storage) {
      memory.set(key, value);
      return;
    }
    storage.setItem(key, value);
  };

  const remove = (key: string): void => {
    memory.delete(key);
    try {
      storage?.removeItem(key);
    } catch {
      /* 무시 */
    }
  };

  const keepCorruptCopy = (key: string, raw: string): void => {
    try {
      write(`${key}:corrupt:${Date.now()}`, raw);
    } catch {
      /* 보관 실패는 무시 */
    }
  };

  /** 저장 공간이 임의로 정리되지 않도록 브라우저에 요청 (지원하는 경우만) */
  const requestPersistence = (): void => {
    if (persistRequested || !storage) return;
    persistRequested = true;
    try {
      void navigator.storage?.persist?.();
    } catch {
      /* 무시 */
    }
  };

  return {
    isPersistent: () => storage !== null,
    load: async () => {
      LEGACY_DEMO_KEYS.forEach(remove);
      const raw = read(STORAGE_KEY);
      if (raw === null) return { status: 'empty' };
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        keepCorruptCopy(STORAGE_KEY, raw);
        return { status: 'corrupt', errors: ['저장된 데이터를 읽을 수 없어요.'] };
      }
      const parsed = parseAppData(json);
      if (!parsed.ok) {
        keepCorruptCopy(STORAGE_KEY, raw);
        return { status: 'corrupt', errors: parsed.errors };
      }
      // 예전 형식(대회 기록·옛 훈련 항목·아이콘 없는 팀 등)을 읽으며 바꿨다면 바뀐 형식으로 다시 저장해 둔다.
      const normalized = JSON.stringify(parsed.value);
      if (normalized !== raw) {
        try {
          write(STORAGE_KEY, normalized);
        } catch {
          /* 다음 저장 때 반영된다 */
        }
      }
      return { status: 'ok', data: parsed.value };
    },
    save: async (data) => {
      try {
        write(STORAGE_KEY, JSON.stringify(data));
        requestPersistence();
        return { ok: true };
      } catch (error) {
        return { ok: false, reason: isQuotaError(error) ? 'quota' : 'unknown' };
      }
    },
    clear: async () => {
      try {
        remove(STORAGE_KEY);
        return { ok: true };
      } catch {
        return { ok: false, reason: 'unknown' };
      }
    },
    subscribe: (listener) => {
      if (typeof window === 'undefined') return () => undefined;
      const handler = (event: StorageEvent) => {
        if (event.key === STORAGE_KEY) listener();
      };
      window.addEventListener('storage', handler);
      return () => window.removeEventListener('storage', handler);
    },
  };
}

export const storageService: StorageService = createStorageService();

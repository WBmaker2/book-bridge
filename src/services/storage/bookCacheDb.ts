import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  BookReviewResult,
  SemesterArchiveRecord,
  WorkspaceSessionSnapshot,
} from '../../types/bookBridge';

interface BookBridgeDbSchema extends DBSchema {
  bookReviews: {
    key: string;
    value: {
      cacheKey: string;
      review: BookReviewResult;
      updatedAt: string;
    };
  };
  sessions: {
    key: string;
    value: WorkspaceSessionSnapshot;
  };
  semesterArchives: {
    key: string;
    value: SemesterArchiveRecord;
  };
}

const DB_NAME = 'book-bridge-db';
const DB_VERSION = 2;
const ACTIVE_SESSION_ID = 'active-workspace';

export interface BookCacheAdapter {
  getCachedReview(cacheKey: string): Promise<BookReviewResult | null>;
  setCachedReview(cacheKey: string, review: BookReviewResult): Promise<void>;
  deleteCachedReview?(cacheKey: string): Promise<void>;
  clearReviewCache(): Promise<void>;
  getCacheCount(): Promise<number>;
  saveSession(snapshot: Omit<WorkspaceSessionSnapshot, 'id' | 'updatedAt'>): Promise<void>;
  loadSession(): Promise<WorkspaceSessionSnapshot | null>;
  clearSession(): Promise<void>;
  saveSemesterArchive?(record: SemesterArchiveRecord): Promise<void>;
  listSemesterArchives?(): Promise<SemesterArchiveRecord[]>;
  deleteSemesterArchive?(id: string): Promise<void>;
}

/**
 * Node 환경 등 IndexedDB가 없는 테스트 환경을 위한 인메모리 어댑터
 */
export function createMemoryBookCacheAdapter(): BookCacheAdapter {
  const reviews = new Map<string, BookReviewResult>();
  const archives = new Map<string, SemesterArchiveRecord>();
  let session: WorkspaceSessionSnapshot | null = null;

  return {
    async getCachedReview(cacheKey) {
      return reviews.get(cacheKey) ?? null;
    },
    async setCachedReview(cacheKey, review) {
      reviews.set(cacheKey, { ...review, cachedAt: new Date().toISOString() });
    },
    async deleteCachedReview(cacheKey) {
      reviews.delete(cacheKey);
    },
    async clearReviewCache() {
      reviews.clear();
    },
    async getCacheCount() {
      return reviews.size;
    },
    async saveSession(snapshot) {
      session = {
        ...snapshot,
        id: ACTIVE_SESSION_ID,
        updatedAt: new Date().toISOString(),
      };
    },
    async loadSession() {
      return session;
    },
    async clearSession() {
      session = null;
    },
    async saveSemesterArchive(record) {
      archives.set(record.id, record);
    },
    async listSemesterArchives() {
      return Array.from(archives.values()).sort((a, b) =>
        b.semesterLabel.localeCompare(a.semesterLabel, 'ko'),
      );
    },
    async deleteSemesterArchive(id) {
      archives.delete(id);
    },
  };
}

let dbPromise: Promise<IDBPDatabase<BookBridgeDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<BookBridgeDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<BookBridgeDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('bookReviews')) {
          db.createObjectStore('bookReviews', { keyPath: 'cacheKey' });
        }
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('semesterArchives')) {
          db.createObjectStore('semesterArchives', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

const memoryFallback = createMemoryBookCacheAdapter();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

export const bookCacheDb: BookCacheAdapter = {
  async getCachedReview(cacheKey: string): Promise<BookReviewResult | null> {
    if (!hasIndexedDb()) return memoryFallback.getCachedReview(cacheKey);
    try {
      const db = await getDb();
      const record = await db.get('bookReviews', cacheKey);
      return record?.review ?? null;
    } catch {
      return memoryFallback.getCachedReview(cacheKey);
    }
  },

  async setCachedReview(cacheKey: string, review: BookReviewResult): Promise<void> {
    if (!hasIndexedDb()) return memoryFallback.setCachedReview(cacheKey, review);
    try {
      const db = await getDb();
      const updatedAt = new Date().toISOString();
      await db.put('bookReviews', {
        cacheKey,
        review: { ...review, cachedAt: updatedAt },
        updatedAt,
      });
    } catch {
      await memoryFallback.setCachedReview(cacheKey, review);
    }
  },

  async deleteCachedReview(cacheKey: string): Promise<void> {
    if (!hasIndexedDb()) return memoryFallback.deleteCachedReview?.(cacheKey);
    try {
      const db = await getDb();
      await db.delete('bookReviews', cacheKey);
    } catch {
      await memoryFallback.deleteCachedReview?.(cacheKey);
    }
  },

  async clearReviewCache(): Promise<void> {
    if (!hasIndexedDb()) return memoryFallback.clearReviewCache();
    try {
      const db = await getDb();
      await db.clear('bookReviews');
    } catch {
      await memoryFallback.clearReviewCache();
    }
  },

  async getCacheCount(): Promise<number> {
    if (!hasIndexedDb()) return memoryFallback.getCacheCount();
    try {
      const db = await getDb();
      return await db.count('bookReviews');
    } catch {
      return memoryFallback.getCacheCount();
    }
  },

  async saveSession(snapshot: Omit<WorkspaceSessionSnapshot, 'id' | 'updatedAt'>): Promise<void> {
    if (!hasIndexedDb()) return memoryFallback.saveSession(snapshot);
    try {
      const db = await getDb();
      await db.put('sessions', {
        ...snapshot,
        id: ACTIVE_SESSION_ID,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      await memoryFallback.saveSession(snapshot);
    }
  },

  async loadSession(): Promise<WorkspaceSessionSnapshot | null> {
    if (!hasIndexedDb()) return memoryFallback.loadSession();
    try {
      const db = await getDb();
      return (await db.get('sessions', ACTIVE_SESSION_ID)) ?? null;
    } catch {
      return memoryFallback.loadSession();
    }
  },

  async clearSession(): Promise<void> {
    if (!hasIndexedDb()) return memoryFallback.clearSession();
    try {
      const db = await getDb();
      await db.delete('sessions', ACTIVE_SESSION_ID);
    } catch {
      await memoryFallback.clearSession();
    }
  },

  async saveSemesterArchive(record: SemesterArchiveRecord): Promise<void> {
    if (!hasIndexedDb()) return memoryFallback.saveSemesterArchive?.(record);
    try {
      const db = await getDb();
      await db.put('semesterArchives', record);
    } catch {
      await memoryFallback.saveSemesterArchive?.(record);
    }
  },

  async listSemesterArchives(): Promise<SemesterArchiveRecord[]> {
    if (!hasIndexedDb()) return (await memoryFallback.listSemesterArchives?.()) ?? [];
    try {
      const db = await getDb();
      const all = await db.getAll('semesterArchives');
      return all.sort((a, b) => b.semesterLabel.localeCompare(a.semesterLabel, 'ko'));
    } catch {
      return (await memoryFallback.listSemesterArchives?.()) ?? [];
    }
  },

  async deleteSemesterArchive(id: string): Promise<void> {
    if (!hasIndexedDb()) return memoryFallback.deleteSemesterArchive?.(id);
    try {
      const db = await getDb();
      await db.delete('semesterArchives', id);
    } catch {
      await memoryFallback.deleteSemesterArchive?.(id);
    }
  },
};

import type { SavedEventProject, UserPreferences } from '../types/event.ts';
import { DEFAULT_USER_PREFERENCES } from './constants.ts';

const PROJECTS_STORAGE_KEY = 'eventpulse_local_projects_v1';
const PREFS_STORAGE_KEY = 'eventpulse_user_preferences_v1';
const SYNC_QUEUE_STORAGE_KEY = 'eventpulse_offline_sync_queue_v1';

export interface OfflineSyncOperation {
  id: string;
  entityType: 'project' | 'preferences';
  action: 'upsert' | 'delete';
  targetId: string;
  payload?: unknown;
  queuedAt: string;
}

/**
 * LocalRepository (browser localStorage persistence + offline sync queue).
 * Provides zero-latency CRUD even when offline or in Guest Mode.
 */
export const LocalRepository = {
  listProjects(): SavedEventProject[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(PROJECTS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveProject(project: SavedEventProject): SavedEventProject[] {
    const existing = LocalRepository.listProjects();
    const idx = existing.findIndex((p) => p.id === project.id);
    const updated =
      idx >= 0
        ? existing.map((p) => (p.id === project.id ? project : p))
        : [project, ...existing];
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota issues
      }
    }
    return updated;
  },

  deleteProject(projectId: string): SavedEventProject[] {
    const filtered = LocalRepository.listProjects().filter((p) => p.id !== projectId);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(filtered));
      } catch {
        // Ignore
      }
    }
    return filtered;
  },

  getPreferences(): UserPreferences {
    if (typeof window === 'undefined') return DEFAULT_USER_PREFERENCES;
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return DEFAULT_USER_PREFERENCES;
      return { ...DEFAULT_USER_PREFERENCES, ...JSON.parse(raw) };
    } catch {
      return DEFAULT_USER_PREFERENCES;
    }
  },

  savePreferences(prefs: UserPreferences): UserPreferences {
    const next = { ...prefs, updatedAt: new Date().toISOString() };
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
    }
    return next;
  },

  getSyncQueue(): OfflineSyncOperation[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(SYNC_QUEUE_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  enqueueSync(op: Omit<OfflineSyncOperation, 'id' | 'queuedAt'>): OfflineSyncOperation[] {
    const queue = LocalRepository.getSyncQueue().filter(
      (item) => !(item.entityType === op.entityType && item.targetId === op.targetId)
    );
    const entry: OfflineSyncOperation = {
      ...op,
      id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      queuedAt: new Date().toISOString(),
    };
    const next = [...queue, entry];
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SYNC_QUEUE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
    }
    return next;
  },

  clearSyncQueue(): void {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SYNC_QUEUE_STORAGE_KEY, JSON.stringify([]));
      } catch {
        // Ignore
      }
    }
  },
};

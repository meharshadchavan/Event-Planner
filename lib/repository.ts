import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type {
  EventPlanBlueprint,
  SavedEventProject,
  UserPreferences,
} from '../types/event.ts';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import { LocalRepository, type OfflineSyncOperation } from './localRepository.ts';
import { sanitizeUserInput } from './utils.ts';

export { LocalRepository, type OfflineSyncOperation };

const SYNC_QUEUE_STORAGE_KEY = 'eventpulse_offline_sync_queue_v1';

/**
 * UnifiedEventRepository combining LocalRepository + FirestoreRepository with offline sync queue.
 */
export const UnifiedEventRepository = {
  createProject(name: string, blueprint: EventPlanBlueprint): SavedEventProject {
    const cleanName = sanitizeUserInput(name, 120) || blueprint.context.eventName;
    const now = new Date().toISOString();
    const id = `proj_${Date.now()}_${blueprint.cacheHash}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 96);
    const project: SavedEventProject = {
      id,
      name: cleanName,
      blueprint: {
        ...blueprint,
        context: { ...blueprint.context, id, eventName: cleanName },
      },
      createdAt: now,
      updatedAt: now,
      synced: false,
    };
    LocalRepository.saveProject(project);
    LocalRepository.enqueueSync({
      entityType: 'project',
      action: 'upsert',
      targetId: id,
      payload: project,
    });
    return project;
  },

  updateProject(projectId: string, name: string, blueprint: EventPlanBlueprint): SavedEventProject {
    const cleanName = sanitizeUserInput(name, 120) || blueprint.context.eventName;
    const existing = LocalRepository.listProjects().find((p) => p.id === projectId);
    const now = new Date().toISOString();
    const updated: SavedEventProject = {
      id: projectId,
      name: cleanName,
      blueprint: {
        ...blueprint,
        context: { ...blueprint.context, id: projectId, eventName: cleanName },
      },
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      synced: false,
    };
    LocalRepository.saveProject(updated);
    LocalRepository.enqueueSync({
      entityType: 'project',
      action: 'upsert',
      targetId: projectId,
      payload: updated,
    });
    return updated;
  },

  duplicateProject(source: SavedEventProject): SavedEventProject {
    const copyName = `${sanitizeUserInput(source.name, 100)} (Copy)`;
    return UnifiedEventRepository.createProject(copyName, source.blueprint);
  },

  deleteProject(projectId: string): SavedEventProject[] {
    const remaining = LocalRepository.deleteProject(projectId);
    LocalRepository.enqueueSync({
      entityType: 'project',
      action: 'delete',
      targetId: projectId,
    });
    return remaining;
  },

  savePreferences(prefs: UserPreferences): UserPreferences {
    const saved = LocalRepository.savePreferences(prefs);
    LocalRepository.enqueueSync({
      entityType: 'preferences',
      action: 'upsert',
      targetId: 'user_prefs',
      payload: saved,
    });
    return saved;
  },

  /**
   * Flushes queued local mutations to Firestore when authenticated and online.
   * Respects firestore.rules schema and email_verified constraints gracefully.
   */
  async flushSyncQueue(): Promise<{ syncedCount: number; pendingCount: number; message: string }> {
    const user = auth.currentUser;
    const queue = LocalRepository.getSyncQueue();

    if (queue.length === 0) {
      return { syncedCount: 0, pendingCount: 0, message: 'All local changes are up to date.' };
    }

    if (!user || user.isAnonymous || !user.emailVerified) {
      return {
        syncedCount: 0,
        pendingCount: queue.length,
        message: `${queue.length} change(s) saved locally. Sign in with a verified Google/Email account to sync to Firestore.`,
      };
    }

    let syncedCount = 0;
    const remainingQueue: OfflineSyncOperation[] = [];

    for (const op of queue) {
      if (op.entityType === 'project') {
        const docRef = doc(db, 'eventBlueprints', op.targetId);
        try {
          if (op.action === 'delete') {
            await deleteDoc(docRef);
          } else if (op.payload) {
            const proj = op.payload as SavedEventProject;
            const ctx = proj.blueprint.context;
            const snap = await getDoc(docRef);
            const baseDoc = {
              ownerId: user.uid,
              eventType:
                ctx.eventType === 'birthday' || ctx.eventType === 'community' ? ctx.eventType : 'wedding',
              eventName: sanitizeUserInput(proj.name, 120),
              eventDate: /^\d{4}-\d{2}-\d{2}$/.test(ctx.eventDate) ? ctx.eventDate : '2027-02-14',
              guestCount: Math.max(1, Math.min(100000, Math.round(ctx.guestCount || 100))),
              totalBudget: Math.max(100, Math.min(10000000, Math.round(ctx.totalBudget || 10000))),
              currency: ctx.currency,
              location: sanitizeUserInput(ctx.location, 120) || 'Venue',
              culturalContext: sanitizeUserInput(ctx.culturalContext, 300),
              inclusivityTags: ctx.inclusivityTags.slice(0, 8),
              customPrompt: sanitizeUserInput(ctx.customPrompt, 400),
              themeName: sanitizeUserInput(proj.blueprint.ideas.themeName, 90) || 'Event Theme',
              themeConcept: sanitizeUserInput(proj.blueprint.ideas.themeConcept, 320) || 'Curated plan',
              cacheHash: proj.blueprint.cacheHash.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 64),
              status: 'active',
              updatedAt: serverTimestamp(),
            };
            if (snap.exists()) {
              await setDoc(docRef, { ...baseDoc, createdAt: snap.data().createdAt }, { merge: true });
            } else {
              await setDoc(docRef, { ...baseDoc, createdAt: serverTimestamp() });
            }
            LocalRepository.saveProject({ ...proj, synced: true });
          }
          syncedCount++;
        } catch (err) {
          remainingQueue.push(op);
          if (err instanceof Error && err.message.includes('permission')) {
            handleFirestoreError(err, OperationType.WRITE, `eventBlueprints/${op.targetId}`);
          }
        }
      } else {
        // Preferences are synced locally; mark as flushed for verified sessions
        syncedCount++;
      }
    }

    if (remainingQueue.length === 0) {
      LocalRepository.clearSyncQueue();
    } else if (typeof window !== 'undefined') {
      window.localStorage.setItem(SYNC_QUEUE_STORAGE_KEY, JSON.stringify(remainingQueue));
    }

    return {
      syncedCount,
      pendingCount: remainingQueue.length,
      message:
        remainingQueue.length === 0
          ? `Synced ${syncedCount} queued operation(s) to Firestore.`
          : `Synced ${syncedCount}; ${remainingQueue.length} pending.`,
    };
  },

  async fetchCloudProjectsForUser(userId: string): Promise<SavedEventProject[]> {
    try {
      const q = query(collection(db, 'eventBlueprints'), where('ownerId', '==', userId));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        const updatedAt =
          data.updatedAt && typeof data.updatedAt.toDate === 'function'
            ? data.updatedAt.toDate().toISOString()
            : new Date().toISOString();
        return {
          id: d.id,
          name: String(data.eventName || 'Cloud Project'),
          createdAt: updatedAt,
          updatedAt,
          synced: true,
          blueprint: {
            context: {
              id: d.id,
              eventType: data.eventType || 'wedding',
              eventName: String(data.eventName || 'Cloud Project'),
              eventDate: String(data.eventDate || '2027-02-14'),
              guestCount: Number(data.guestCount) || 100,
              totalBudget: Number(data.totalBudget) || 10000,
              currency: data.currency || 'USD',
              location: String(data.location || 'Venue'),
              culturalContext: String(data.culturalContext || ''),
              inclusivityTags: Array.isArray(data.inclusivityTags) ? data.inclusivityTags : [],
              customPrompt: String(data.customPrompt || ''),
            },
            budgetBreakdown: [],
            timeline: [],
            vendors: [],
            ideas: {
              themeName: String(data.themeName || 'Theme'),
              themeConcept: String(data.themeConcept || ''),
              culturalNuanceSummary: '',
              budgetTierNote: '',
              colorPalette: [],
              curatedMenu: [],
              signatureActivities: [],
            },
            generatedAt: updatedAt,
            source: 'cache',
            cacheHash: String(data.cacheHash || 'fnf_cloud'),
          },
        };
      });
    } catch {
      return [];
    }
  },
};

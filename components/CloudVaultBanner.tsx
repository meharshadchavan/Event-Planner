'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Cloud, LogIn, LogOut, Save, FolderOpen, Archive, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CurrencyCode, EventPlanBlueprint } from '@/types/event';
import {
  type CloudSavedBlueprintRecord,
  onFirebaseAuthChange,
  signInWithGooglePopup,
  signOutFirebaseUser,
  saveEventBlueprintToCloud,
  archiveEventBlueprintInCloud,
  deleteEventBlueprintFromCloud,
  subscribeToUserBlueprints,
  testFirestoreConnection,
} from '@/lib/firebase';
import { formatCurrencyAmount, generateDeterministicFallbackBlueprint } from '@/lib/utils';

interface CloudVaultBannerProps {
  activeBlueprint: EventPlanBlueprint;
  currency: CurrencyCode;
  highContrast: boolean;
  onLoadCloudBlueprint: (blueprint: EventPlanBlueprint, statusNote: string) => void;
}

export default function CloudVaultBanner({
  activeBlueprint,
  currency,
  highContrast,
  onLoadCloudBlueprint,
}: CloudVaultBannerProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [savedRecords, setSavedRecords] = useState<CloudSavedBlueprintRecord[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string>(
    'Firebase Firestore ready. Sign in with Google to sync blueprints across devices.'
  );

  // Test Firestore connection on boot and subscribe to Firebase Auth state
  useEffect(() => {
    testFirestoreConnection();
    const unsubAuth = onFirebaseAuthChange((currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setSavedRecords([]);
      }
    });
    return () => unsubAuth();
  }, []);

  // Only attach onSnapshot listener when auth is ready and user is authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const unsubDocs = subscribeToUserBlueprints(
      user.uid,
      (records) => {
        setSavedRecords(records);
      },
      (err) => {
        if (err.message.includes('Quota exceeded')) {
          setCloudNotice(
            'Firestore daily free-tier quota exceeded. Quota resets tomorrow; local workspace remains 100% operational.'
          );
        } else {
          setCloudNotice('Unable to sync cloud blueprints. Verify verified-email status.');
        }
      }
    );
    return () => unsubDocs();
  }, [authReady, user]);

  const handleSignIn = useCallback(async () => {
    try {
      const signedInUser = await signInWithGooglePopup();
      setCloudNotice(
        `Signed in as ${signedInUser.displayName || signedInUser.email || 'Verified Planner'}. Cloud vault active.`
      );
    } catch {
      setCloudNotice(
        'Google Sign-In popup closed or blocked. Local deterministic caching remains active.'
      );
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutFirebaseUser();
    setCloudNotice('Signed out of Firebase Cloud Vault.');
  }, []);

  const handleSaveCurrentToCloud = useCallback(async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      const existingIds = new Set(savedRecords.map((r) => r.id));
      const docId = await saveEventBlueprintToCloud(activeBlueprint, existingIds);
      setCloudNotice(`Saved "${activeBlueprint.context.eventName}" to Firestore (${docId}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      if (msg.includes('Quota exceeded')) {
        setCloudNotice('Firestore quota exceeded. Quota resets tomorrow.');
      } else {
        setCloudNotice('Could not save blueprint to Firestore. Ensure email is verified.');
      }
    } finally {
      setIsSaving(false);
    }
  }, [user, savedRecords, activeBlueprint]);

  const handleLoadRecord = useCallback(
    (rec: CloudSavedBlueprintRecord) => {
      const hydrated = generateDeterministicFallbackBlueprint({
        id: rec.id,
        eventType: rec.eventType,
        eventName: rec.eventName,
        eventDate: rec.eventDate,
        guestCount: rec.guestCount,
        totalBudget: rec.totalBudget,
        currency: rec.currency,
        location: rec.location,
        culturalContext: rec.culturalContext,
        inclusivityTags: rec.inclusivityTags,
        customPrompt: rec.customPrompt,
      });
      hydrated.ideas.themeName = rec.themeName;
      hydrated.ideas.themeConcept = rec.themeConcept;
      hydrated.cacheHash = rec.cacheHash;
      onLoadCloudBlueprint(
        hydrated,
        `Restored "${rec.eventName}" from Firebase Firestore (${rec.id}).`
      );
      setCloudNotice(`Loaded "${rec.eventName}" from Firebase Cloud Vault.`);
    },
    [onLoadCloudBlueprint]
  );

  const handleArchiveRecord = useCallback(async (id: string, name: string) => {
    try {
      await archiveEventBlueprintInCloud(id);
      setCloudNotice(`Archived "${name}" (terminal state locked in Firestore).`);
    } catch {
      setCloudNotice(`Could not archive "${name}".`);
    }
  }, []);

  const handleDeleteRecord = useCallback(async (id: string, name: string) => {
    try {
      await deleteEventBlueprintFromCloud(id);
      setCloudNotice(`Removed "${name}" from Firebase Cloud Vault.`);
    } catch {
      setCloudNotice(`Could not delete "${name}".`);
    }
  }, []);

  return (
    <section
      aria-labelledby="cloud-vault-heading"
      className={`rounded-xl border p-5 ${
        highContrast
          ? 'bg-slate-900 border-slate-700 text-white'
          : 'bg-white border-slate-200/90 text-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Cloud className="w-5 h-5 mt-0.5 shrink-0 opacity-80" aria-hidden="true" />
          <div>
            <h2
              id="cloud-vault-heading"
              className="text-sm font-bold tracking-tight"
              style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
            >
              Firebase Cloud Folio Vault &amp; Cross-Device Persistence
            </h2>
            <p aria-live="polite" className="text-xs opacity-75 mt-0.5">
              {cloudNotice}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {user ? (
            <>
              <button
                type="button"
                onClick={handleSaveCurrentToCloud}
                disabled={isSaving}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  highContrast
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSaving ? 'Syncing to Firestore...' : 'Save Blueprint to Cloud'}</span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  highContrast
                    ? 'border-slate-600 text-white hover:bg-slate-800'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                highContrast
                  ? 'border-amber-400 bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign In with Google to Save Plans</span>
            </button>
          )}
        </div>
      </div>

      {/* Saved Cloud Blueprints List when Authenticated */}
      {user && savedRecords.length > 0 && (
        <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800">
          <p className="text-xs font-semibold mb-2">
            Saved Cloud Blueprints ({savedRecords.length}):
          </p>
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
            {savedRecords.map((rec) => (
              <div
                key={rec.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-semibold">{rec.eventName}</span>
                  <span className="opacity-70 font-mono tabular-nums">
                    {' '}
                    · {rec.eventType.toUpperCase()} · {rec.eventDate} ·{' '}
                    {formatCurrencyAmount(rec.totalBudget, currency)} · Status: {rec.status}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadRecord(rec)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FolderOpen className="w-3 h-3" aria-hidden="true" />
                    <span>Load</span>
                  </button>
                  {rec.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => handleArchiveRecord(rec.id, rec.eventName)}
                      aria-label={`Archive ${rec.eventName}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Archive className="w-3 h-3" aria-hidden="true" />
                      <span>Archive</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteRecord(rec.id, rec.eventName)}
                    aria-label={`Delete ${rec.eventName}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-300 text-red-700 dark:text-red-400 font-medium hover:bg-red-50 dark:hover:bg-red-950"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

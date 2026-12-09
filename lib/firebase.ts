'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  getDocFromServer,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CurrencyCode,
  DietaryTag,
  EventCategoryType,
  EventPlanBlueprint,
} from '@/types/event';
import { INCLUSIVITY_TAGS } from './constants';
import { sanitizeUserInput } from './utils';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || '',
};

const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
const app = isFirebaseConfigured
  ? getApps().length > 0
    ? getApp()
    : initializeApp(firebaseConfig)
  : null;
const dbId = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID;
export const db = app
  ? dbId && dbId !== '(default)'
    ? getFirestore(app, dbId)
    : getFirestore(app)
  : (null as unknown as ReturnType<typeof getFirestore>);
export const auth = app ? getAuth(app) : (null as unknown as ReturnType<typeof getAuth>);
const googleProvider = new GoogleAuthProvider();

// Initialize Firebase Analytics only in supported browser environments
if (app && typeof window !== 'undefined') {
  import('firebase/analytics')
    .then(({ getAnalytics, isSupported }) =>
      isSupported().then((supported) => {
        if (supported) getAnalytics(app);
      })
    )
    .catch(() => {
      // Ignore analytics failures in restricted/ad-blocked browsers
    });
}

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationType = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/**
 * Standardized Firestore error handler required for diagnosing security rule and permission issues.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

/**
 * Validates connection to Firestore on initial client boot.
 */
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested || typeof window === 'undefined' || !db) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export interface CloudSavedBlueprintRecord {
  id: string;
  ownerId: string;
  eventType: EventCategoryType;
  eventName: string;
  eventDate: string;
  guestCount: number;
  totalBudget: number;
  currency: CurrencyCode;
  location: string;
  culturalContext: string;
  inclusivityTags: DietaryTag[];
  customPrompt: string;
  themeName: string;
  themeConcept: string;
  cacheHash: string;
  status: 'active' | 'archived';
  updatedAtIso: string;
}

/**
 * Enforce strict blueprint schema boundaries matching firebase-blueprint.json and firestore.rules.
 */
function buildValidatedCloudPayload(
  blueprint: EventPlanBlueprint,
  ownerId: string,
  isNew: boolean
) {
  const safeIdRegex = /^[a-zA-Z0-9_\-]+$/;
  const cleanHash = safeIdRegex.test(blueprint.cacheHash)
    ? blueprint.cacheHash.slice(0, 64)
    : 'fnf_valid_hash';

  const cleanEventDate = /^\d{4}-\d{2}-\d{2}$/.test(blueprint.context.eventDate)
    ? blueprint.context.eventDate
    : '2027-02-14';

  const allowedTags = (blueprint.context.inclusivityTags || [])
    .filter((t): t is DietaryTag => INCLUSIVITY_TAGS.includes(t))
    .slice(0, 8);

  const basePayload = {
    ownerId,
    eventType:
      blueprint.context.eventType === 'wedding' ||
      blueprint.context.eventType === 'birthday' ||
      blueprint.context.eventType === 'community'
        ? blueprint.context.eventType
        : 'wedding',
    eventName:
      sanitizeUserInput(blueprint.context.eventName, 120) || 'Celebration Blueprint',
    eventDate: cleanEventDate,
    guestCount: Math.max(
      1,
      Math.min(100000, Math.round(blueprint.context.guestCount || 100))
    ),
    totalBudget: Math.max(
      100,
      Math.min(10000000, Math.round(blueprint.context.totalBudget || 25000))
    ),
    currency:
      blueprint.context.currency === 'USD' ||
      blueprint.context.currency === 'INR' ||
      blueprint.context.currency === 'EUR' ||
      blueprint.context.currency === 'GBP'
        ? blueprint.context.currency
        : 'USD',
    location:
      sanitizeUserInput(blueprint.context.location, 120) || 'Botanical Conservatory',
    culturalContext: sanitizeUserInput(blueprint.context.culturalContext, 300),
    inclusivityTags: allowedTags,
    customPrompt: sanitizeUserInput(blueprint.context.customPrompt, 400),
    themeName:
      sanitizeUserInput(blueprint.ideas.themeName, 90) || 'Bespoke Celebration Theme',
    themeConcept:
      sanitizeUserInput(blueprint.ideas.themeConcept, 320) ||
      'Curated celebration concept.',
    cacheHash: cleanHash,
    status: 'active' as const,
    updatedAt: serverTimestamp(),
  };

  if (isNew) {
    return {
      ...basePayload,
      createdAt: serverTimestamp(),
    };
  }
  return basePayload;
}

/**
 * Signs in the user with Google Popup Authentication.
 */
export async function signInWithGooglePopup(): Promise<User> {
  if (!auth) throw new Error('Firebase Auth is not configured in environment variables.');
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

/**
 * Signs in an existing user using Email & Password.
 */
export async function signInWithEmail(email: string, password: string): Promise<User> {
  if (!auth) throw new Error('Firebase Auth is not configured in environment variables.');
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

/**
 * Creates a new user account using Email & Password and sends a verification email.
 */
export async function signUpWithEmail(email: string, password: string): Promise<User> {
  if (!auth) throw new Error('Firebase Auth is not configured in environment variables.');
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  try {
    await sendEmailVerification(result.user);
  } catch {
    // Non-blocking if email delivery fails
  }
  return result.user;
}

/**
 * Sends a password reset email to the given address.
 */
export async function resetUserPassword(email: string): Promise<void> {
  if (!auth) throw new Error('Firebase Auth is not configured in environment variables.');
  await sendPasswordResetEmail(auth, email.trim());
}

/**
 * Signs in anonymously as a Guest User (supports full local + guest experience).
 */
export async function signInAsGuest(): Promise<User> {
  if (!auth) throw new Error('Firebase Auth is not configured in environment variables.');
  const result = await signInAnonymously(auth);
  return result.user;
}

/**
 * Signs out the current Firebase user.
 */
export async function signOutFirebaseUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

/**
 * Subscribes to authentication state changes.
 */
export function onFirebaseAuthChange(callback: (user: User | null) => void): Unsubscribe {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

/**
 * Saves or updates an EventPlanBlueprint in Firestore under /eventBlueprints/{blueprintId}.
 */
export async function saveEventBlueprintToCloud(
  blueprint: EventPlanBlueprint,
  existingIds: Set<string>
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with Google to save blueprints to Firebase.');
  }

  const rawId = `${currentUser.uid.slice(0, 12)}_${blueprint.cacheHash}`.replace(
    /[^a-zA-Z0-9_\-]/g,
    '_'
  );
  const blueprintId = rawId.slice(0, 96);
  const path = `eventBlueprints/${blueprintId}`;
  const isUpdate = existingIds.has(blueprintId);

  try {
    if (isUpdate) {
      const payload = buildValidatedCloudPayload(blueprint, currentUser.uid, false);
      const { ownerId: _o, status: _s, ...updateFields } = payload;
      await updateDoc(doc(db, 'eventBlueprints', blueprintId), updateFields);
    } else {
      const payload = buildValidatedCloudPayload(blueprint, currentUser.uid, true);
      await setDoc(doc(db, 'eventBlueprints', blueprintId), payload);
    }
    return blueprintId;
  } catch (error) {
    handleFirestoreError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

/**
 * Archives a saved blueprint (transitions status to terminal 'archived' state).
 */
export async function archiveEventBlueprintInCloud(blueprintId: string): Promise<void> {
  const path = `eventBlueprints/${blueprintId}`;
  try {
    await updateDoc(doc(db, 'eventBlueprints', blueprintId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Deletes a saved blueprint from Firestore.
 */
export async function deleteEventBlueprintFromCloud(blueprintId: string): Promise<void> {
  const path = `eventBlueprints/${blueprintId}`;
  try {
    await deleteDoc(doc(db, 'eventBlueprints', blueprintId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Subscribes to the signed-in user's saved blueprints in Firestore.
 * Enforces ownerId == currentUser.uid in query to satisfy the Query Enforcer security rule.
 */
export function subscribeToUserBlueprints(
  userId: string,
  onData: (records: CloudSavedBlueprintRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colPath = 'eventBlueprints';
  const q = query(collection(db, colPath), where('ownerId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const records: CloudSavedBlueprintRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const updatedDate =
          d.updatedAt && typeof d.updatedAt.toDate === 'function'
            ? d.updatedAt.toDate().toISOString()
            : new Date().toISOString();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId || userId),
          eventType:
            d.eventType === 'birthday' || d.eventType === 'community'
              ? d.eventType
              : 'wedding',
          eventName: String(d.eventName || 'Saved Celebration'),
          eventDate: String(d.eventDate || '2027-02-14'),
          guestCount: Number(d.guestCount) || 100,
          totalBudget: Number(d.totalBudget) || 25000,
          currency:
            d.currency === 'INR' || d.currency === 'EUR' || d.currency === 'GBP'
              ? d.currency
              : 'USD',
          location: String(d.location || 'Conservatory'),
          culturalContext: String(d.culturalContext || ''),
          inclusivityTags: Array.isArray(d.inclusivityTags) ? d.inclusivityTags : [],
          customPrompt: String(d.customPrompt || ''),
          themeName: String(d.themeName || 'Curated Folio'),
          themeConcept: String(d.themeConcept || ''),
          cacheHash: String(d.cacheHash || 'fnf_cloud'),
          status: d.status === 'archived' ? 'archived' : 'active',
          updatedAtIso: updatedDate,
        };
      });
      onData(records);
    },
    (error) => {
      if (onError && error instanceof Error) {
        onError(error);
      }
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

import { signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase/config';
import type { LanguageCode, MonumentCategory, VisitorProfileMode } from '../types/heritage';

export interface SavedUserProfile {
  uid: string;
  visitorProfile: VisitorProfileMode;
  language: LanguageCode;
  bookmarkedSlugs: string[];
}

export interface MonumentContributionInput {
  name: string;
  stateOrUT: string;
  category: MonumentCategory;
  builtYear?: string;
  description: string;
  glbModelUrl?: string;
}

export interface MonumentContributionRecord extends MonumentContributionInput {
  id: string;
  authorId: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface FeedbackSurveyInput {
  rating: number;
  fps: number;
  loadTimeMs: number;
  visitorProfile: VisitorProfileMode;
  comment?: string;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutAccount() {
  return signOut(auth);
}

export async function loadUserProfileFromCloud(uid: string): Promise<SavedUserProfile | null> {
  const path = `userProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userProfiles', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as SavedUserProfile;
    return {
      uid: data.uid,
      visitorProfile: data.visitorProfile,
      language: data.language,
      bookmarkedSlugs: Array.isArray(data.bookmarkedSlugs)
        ? data.bookmarkedSlugs.slice(0, 50)
        : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfileToCloud(profile: SavedUserProfile): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== profile.uid) return;
  const path = `userProfiles/${uid}`;
  try {
    await setDoc(doc(db, 'userProfiles', uid), {
      uid,
      visitorProfile: profile.visitorProfile,
      language: profile.language,
      bookmarkedSlugs: profile.bookmarkedSlugs.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserProfileFromCloud(uid: string): Promise<void> {
  const path = `userProfiles/${uid}`;
  try {
    await deleteDoc(doc(db, 'userProfiles', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitContributionToCloud(
  input: MonumentContributionInput,
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to submit a community monument contribution.');
  const docId = makeDocId('contrib');
  const path = `contributions/${docId}`;
  const cleanPayload: Record<string, unknown> = {
    authorId: uid,
    name: input.name.trim().slice(0, 120),
    stateOrUT: input.stateOrUT.trim().slice(0, 64),
    category: input.category,
    description: input.description.trim().slice(0, 1200),
    status: 'pending',
    createdAt: serverTimestamp(),
  };
  if (input.builtYear?.trim()) {
    cleanPayload.builtYear = input.builtYear.trim().slice(0, 60);
  }
  if (input.glbModelUrl?.trim()) {
    cleanPayload.glbModelUrl = input.glbModelUrl.trim().slice(0, 400);
  }
  try {
    await setDoc(doc(db, 'contributions', docId), cleanPayload);
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMyContributions(): Promise<MonumentContributionRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'contributions';
  try {
    const q = query(
      collection(db, 'contributions'),
      where('authorId', '==', uid),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MonumentContributionRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitFeedbackToCloud(input: FeedbackSurveyInput): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to submit evaluation feedback.');
  const docId = makeDocId('fb');
  const path = `feedback/${docId}`;
  const cleanPayload: Record<string, unknown> = {
    authorId: uid,
    rating: Math.min(5, Math.max(1, Math.round(input.rating))),
    fps: Math.min(240, Math.max(0, Math.round(input.fps))),
    loadTimeMs: Math.min(120000, Math.max(0, Math.round(input.loadTimeMs))),
    visitorProfile: input.visitorProfile,
    createdAt: serverTimestamp(),
  };
  if (input.comment?.trim()) {
    cleanPayload.comment = input.comment.trim().slice(0, 800);
  }
  try {
    await setDoc(doc(db, 'feedback', docId), cleanPayload);
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

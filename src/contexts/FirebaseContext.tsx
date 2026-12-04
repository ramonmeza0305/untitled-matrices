import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  CalculatedTestResult,
  ExamineeRecord,
  SessionConfig,
} from '../types/raven';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  authLoading: boolean;
  authError: string | null;
  examinees: ExamineeRecord[];
  examineesLoading: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  saveTestSession: (
    config: SessionConfig,
    result: CalculatedTestResult
  ) => Promise<string>;
  deleteTestSession: (sessionId: string) => Promise<void>;
  updateSessionDetails: (
    sessionId: string,
    updates: { evaluatorNotes?: string; narrativeReport?: string }
  ) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

function truncateUtf8(input: string, maxBytes: number): string {
  const encoder = new TextEncoder();
  if (encoder.encode(input).length <= maxBytes) {
    return input;
  }
  let out = '';
  let byteCount = 0;
  for (const ch of input) {
    const chBytes = encoder.encode(ch).length;
    if (byteCount + chBytes > maxBytes) break;
    out += ch;
    byteCount += chBytes;
  }
  return out;
}

function safeInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function normalizeExamineeKey(name: string): string {
  const stripped = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 75);
  return stripped || 'evaluado';
}

async function syncUserProfile(currentUser: User): Promise<void> {
  const userPath = `users/${currentUser.uid}`;
  const userRef = doc(db, 'users', currentUser.uid);
  const displayName =
    truncateUtf8(
      (currentUser.displayName || currentUser.email || 'Evaluador').trim(),
      120
    ) || 'Evaluador';
  const email = truncateUtf8((currentUser.email || '').trim(), 200);

  if (!email || !currentUser.emailVerified) {
    return;
  }

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: currentUser.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [examinees, setExaminees] = useState<ExamineeRecord[]>([]);
  const [examineesLoading, setExamineesLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void syncUserProfile(firebaseUser).catch((err) => {
          console.error('Error sincronizando perfil:', err);
        });
      } else {
        setExaminees([]);
      }
    });
    return () => unsubscribe();
  }, []);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );

  useEffect(() => {
    if (!authReady || !user) {
      setExaminees([]);
      setExamineesLoading(false);
      return;
    }

    setExamineesLoading(true);
    const colRef = collection(db, 'examinees');
    const q = isAdmin
      ? query(colRef)
      : query(colRef, where('userId', '==', user.uid));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: ExamineeRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const created = data.createdAt;
          const updated = data.updatedAt;
          const createdAtMs =
            created instanceof Timestamp ? created.toMillis() : Date.now();
          const updatedAtMs =
            updated instanceof Timestamp ? updated.toMillis() : createdAtMs;

          return {
            id: docSnap.id,
            userId: String(data.userId ?? ''),
            normalizedKey: String(data.normalizedKey ?? ''),
            candidateName: String(data.candidateName ?? 'Sin nombre'),
            candidateAge: Number(data.candidateAge ?? 18),
            sessionsCount: Number(data.sessionsCount ?? 1),
            lastEstimatedIQ: Number(data.lastEstimatedIQ ?? 100),
            lastPercentile: Number(data.lastPercentile ?? 50),
            lastClassification: String(data.lastClassification ?? ''),
            lastSessionId: String(data.lastSessionId ?? ''),
            createdAtMs,
            updatedAtMs,
          };
        });
        list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setExaminees(list);
        setExamineesLoading(false);
      },
      (error) => {
        setExamineesLoading(false);
        console.error('Error leyendo evaluados:', error);
      }
    );

    return () => unsubscribe();
  }, [authReady, isAdmin, user]);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await syncUserProfile(cred.user);
      return cred.user;
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'No se pudo iniciar sesión con Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(
          'No fue posible completar el inicio de sesión con Google. Inténtalo nuevamente.'
        );
      }
      return null;
    } finally {
      setAuthLoading(false);
    }
  };

  const signOutUser = async (): Promise<void> => {
    setAuthError(null);
    await signOut(auth);
  };

  const saveTestSession = async (
    config: SessionConfig,
    result: CalculatedTestResult
  ): Promise<string> => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      throw new Error(
        'Debes iniciar sesión con Google para guardar al evaluado y su captura en Firestore.'
      );
    }
    if (!activeUser.emailVerified) {
      throw new Error(
        'Tu cuenta de Google debe tener correo verificado para guardar en Firestore.'
      );
    }

    const sanitizedName =
      truncateUtf8(config.candidateName.trim(), 120) || 'Evaluado sin nombre';
    const sanitizedAge = safeInt(config.candidateAge || 18, 6, 99);
    const sanitizedEducation = truncateUtf8(
      (config.educationLevel ?? '').trim(),
      80
    );
    const sanitizedPurpose =
      config.evaluationPurpose === 'educativo' ||
      config.evaluationPurpose === 'laboral'
        ? config.evaluationPurpose
        : 'clinico';
    const sanitizedNotes = truncateUtf8(config.evaluatorNotes.trim(), 500);
    const sanitizedReport = truncateUtf8(
      result.narrativeReport.trim().slice(0, 7500),
      11500
    );
    const sanitizedClassification =
      truncateUtf8(result.classification.trim(), 80) || 'Evaluado';

    const normalizedKey = normalizeExamineeKey(sanitizedName);
    const examineeId = `${activeUser.uid}_${normalizedKey}`.slice(0, 128);
    const examineePath = `examinees/${examineeId}`;
    const examineeRef = doc(db, 'examinees', examineeId);
    const sessionRef = doc(collection(db, 'testSessions'));
    const sessionPath = `testSessions/${sessionRef.id}`;

    const clampedIQ = safeInt(result.estimatedIQ, 55, 155);
    const clampedPercentile = safeInt(result.percentile, 1, 99);
    const clampedTotalItems = result.totalItems === 20 ? 20 : 60;
    const clampedRawScore = safeInt(result.rawScore, 0, clampedTotalItems);

    const sessionPayload = {
      userId: activeUser.uid,
      examineeId,
      candidateName: sanitizedName,
      candidateAge: sanitizedAge,
      educationLevel: sanitizedEducation,
      evaluationPurpose: sanitizedPurpose,
      evaluatorNotes: sanitizedNotes,
      narrativeReport: sanitizedReport,
      mode: config.mode,
      normId: config.normId,
      status: 'completed' as const,
      rawScore: clampedRawScore,
      totalItems: clampedTotalItems,
      estimatedIQ: clampedIQ,
      percentile: clampedPercentile,
      classification: sanitizedClassification,
      consistencyValid: Boolean(result.consistencyValid),
      seriesScores: {
        A: safeInt(result.seriesScores.A, 0, 12),
        B: safeInt(result.seriesScores.B, 0, 12),
        C: safeInt(result.seriesScores.C, 0, 12),
        D: safeInt(result.seriesScores.D, 0, 12),
        E: safeInt(result.seriesScores.E, 0, 12),
      },
      totalDurationMs: safeInt(result.totalDurationMs, 0, 86400000),
      selections: result.selections.slice(0, clampedTotalItems).map((sel) => ({
        itemId: truncateUtf8(sel.itemId, 32),
        series: sel.series,
        itemNumber: safeInt(sel.itemNumber, 1, 60),
        selectedOption: safeInt(sel.selectedOption, 0, 8),
        correctOption: safeInt(sel.correctOption, 1, 8),
        isCorrect: Boolean(sel.isCorrect),
        responseTimeMs: safeInt(sel.responseTimeMs, 0, 3600000),
      })),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    // 1. Read existing examinee profile (rules allow get when doc doesn't exist yet for owner-prefixed ID)
    let examineeExists = false;
    let prevCount = 0;
    try {
      const existingExaminee = await getDoc(examineeRef);
      const existingData = existingExaminee.data();
      examineeExists = existingExaminee.exists();
      if (examineeExists && existingData) {
        prevCount = Number(existingData.sessionsCount ?? 0);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, examineePath);
    }

    // 2. Persist parent examinee record FIRST so testSessions create rule exists()/get() verifies it cleanly
    try {
      if (examineeExists) {
        await updateDoc(examineeRef, {
          candidateName: sanitizedName,
          candidateAge: sanitizedAge,
          sessionsCount: safeInt(prevCount + 1, 1, 10000),
          lastEstimatedIQ: clampedIQ,
          lastPercentile: clampedPercentile,
          lastClassification: sanitizedClassification,
          lastSessionId: sessionRef.id,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(examineeRef, {
          id: examineeId,
          userId: activeUser.uid,
          normalizedKey,
          candidateName: sanitizedName,
          candidateAge: sanitizedAge,
          sessionsCount: 1,
          lastEstimatedIQ: clampedIQ,
          lastPercentile: clampedPercentile,
          lastClassification: sanitizedClassification,
          lastSessionId: sessionRef.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, examineePath);
    }

    // 3. Create the testSession document referencing the persisted examineeId
    try {
      await setDoc(sessionRef, sessionPayload);
      return sessionRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, sessionPath);
    }
  };

  const deleteTestSession = async (sessionId: string): Promise<void> => {
    const path = `testSessions/${sessionId}`;
    try {
      await deleteDoc(doc(db, 'testSessions', sessionId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const updateSessionDetails = async (
    sessionId: string,
    updates: { evaluatorNotes?: string; narrativeReport?: string }
  ): Promise<void> => {
    const path = `testSessions/${sessionId}`;
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.evaluatorNotes !== undefined) {
      payload.evaluatorNotes = truncateUtf8(updates.evaluatorNotes.trim(), 500);
    }
    if (updates.narrativeReport !== undefined) {
      payload.narrativeReport = truncateUtf8(
        updates.narrativeReport.trim().slice(0, 7500),
        11500
      );
    }
    try {
      await updateDoc(doc(db, 'testSessions', sessionId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        authLoading,
        authError,
        examinees,
        examineesLoading,
        signInWithGoogle,
        signOutUser,
        saveTestSession,
        deleteTestSession,
        updateSessionDetails,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase debe utilizarse dentro de FirebaseProvider.');
  }
  return ctx;
}

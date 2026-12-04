import { SessionConfig } from '../types/raven';

export interface ActiveSessionDraft {
  userId: string;
  config: SessionConfig;
  currentIdx: number;
  answers: Record<string, number>;
  latenciesMs: Record<string, number>;
  elapsedMs: number;
  updatedAtMs: number;
}

const DRAFT_PREFIX = 'raven_active_draft_';
const MAX_DRAFT_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function getDraftKey(userId: string): string {
  return `${DRAFT_PREFIX}${userId}`;
}

export function loadSessionDraft(userId: string): ActiveSessionDraft | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getDraftKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSessionDraft>;
    if (
      !parsed ||
      parsed.userId !== userId ||
      !parsed.config ||
      typeof parsed.config.candidateName !== 'string' ||
      (parsed.config.mode !== 'full_60' && parsed.config.mode !== 'quick_20') ||
      typeof parsed.currentIdx !== 'number' ||
      !parsed.answers ||
      typeof parsed.answers !== 'object' ||
      !parsed.latenciesMs ||
      typeof parsed.latenciesMs !== 'object'
    ) {
      return null;
    }

    const updatedAtMs = Number(parsed.updatedAtMs ?? 0);
    if (!updatedAtMs || Date.now() - updatedAtMs > MAX_DRAFT_AGE_MS) {
      clearSessionDraft(userId);
      return null;
    }

    const maxIdx = parsed.config.mode === 'full_60' ? 59 : 19;
    return {
      userId,
      config: {
        candidateName: parsed.config.candidateName.slice(0, 120),
        candidateAge: Math.max(
          6,
          Math.min(99, Math.round(Number(parsed.config.candidateAge ?? 22)))
        ),
        educationLevel: String(parsed.config.educationLevel ?? '').slice(0, 80),
        evaluationPurpose:
          parsed.config.evaluationPurpose === 'educativo' ||
          parsed.config.evaluationPurpose === 'laboral'
            ? parsed.config.evaluationPurpose
            : 'clinico',
        mode: parsed.config.mode,
        normId:
          parsed.config.normId === 'montevideo_v7'
            ? 'montevideo_v7'
            : 'adultos_uba',
        evaluatorNotes: String(parsed.config.evaluatorNotes ?? '').slice(0, 500),
      },
      currentIdx: Math.max(0, Math.min(maxIdx, Math.round(parsed.currentIdx))),
      answers: parsed.answers,
      latenciesMs: parsed.latenciesMs,
      elapsedMs: Math.max(0, Math.round(Number(parsed.elapsedMs ?? 0))),
      updatedAtMs,
    };
  } catch {
    return null;
  }
}

export function saveSessionDraft(draft: ActiveSessionDraft): void {
  if (!draft.userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getDraftKey(draft.userId), JSON.stringify(draft));
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

export function clearSessionDraft(userId: string): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getDraftKey(userId));
  } catch {
    // Ignore storage errors gracefully
  }
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { PlateViewer } from './PlateViewer';
import { usePlatePreloader } from '../engine/plateCache';
import { ActiveSessionDraft, saveSessionDraft } from '../engine/sessionDraft';
import { MatrixItem, SessionConfig } from '../types/raven';

interface TestRunnerViewProps {
  userId?: string;
  config: SessionConfig;
  items: MatrixItem[];
  initialDraft?: ActiveSessionDraft | null;
  onComplete: (
    answers: Record<string, number>,
    latenciesMs: Record<string, number>,
    totalDurationMs: number
  ) => void;
  onAbort: () => void;
}

export function TestRunnerView({
  userId,
  config,
  items,
  initialDraft,
  onComplete,
  onAbort,
}: TestRunnerViewProps) {
  const initialIdx = Math.max(
    0,
    Math.min(items.length - 1, initialDraft?.currentIdx ?? 0)
  );
  const initialAnswers = initialDraft?.answers ?? {};

  const [currentIdx, setCurrentIdx] = useState(initialIdx);
  const [answers, setAnswers] = useState<Record<string, number>>(initialAnswers);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  // Silent internal stopwatch refs (never rendered to the examinee)
  const answersRef = useRef<Record<string, number>>({ ...initialAnswers });
  const currentIdxRef = useRef(initialIdx);
  const accumulatedBaseMsRef = useRef<number>(initialDraft?.elapsedMs ?? 0);
  const segmentStartRef = useRef<number>(Date.now());
  const itemEnterRef = useRef<number>(Date.now());
  const latenciesRef = useRef<Record<string, number>>({
    ...(initialDraft?.latenciesMs ?? {}),
  });
  const completedRef = useRef(false);

  const currentItem = items[currentIdx];

  // Background preloading of all 60 plates into memory with prioritized active plate & auto-retry
  const { getPlateSrc, getPlateStatus, retryPlate } = usePlatePreloader(
    items,
    currentItem.id
  );

  const flushActiveItemLatency = useCallback(() => {
    const now = Date.now();
    const activeItem = items[currentIdxRef.current];
    if (activeItem) {
      const elapsedOnItem = Math.max(0, now - itemEnterRef.current);
      latenciesRef.current[activeItem.id] =
        (latenciesRef.current[activeItem.id] ?? 0) + elapsedOnItem;
    }
    itemEnterRef.current = now;
  }, [items]);

  const getTotalElapsedMs = useCallback(() => {
    return (
      accumulatedBaseMsRef.current +
      Math.max(0, Date.now() - segmentStartRef.current)
    );
  }, []);

  const persistLocalDraft = useCallback(() => {
    if (!userId || completedRef.current) return;
    const now = Date.now();
    const activeItem = items[currentIdxRef.current];
    const snapshotLatencies = { ...latenciesRef.current };
    if (activeItem) {
      snapshotLatencies[activeItem.id] =
        (snapshotLatencies[activeItem.id] ?? 0) +
        Math.max(0, now - itemEnterRef.current);
    }

    saveSessionDraft({
      userId,
      config,
      currentIdx: currentIdxRef.current,
      answers: { ...answersRef.current },
      latenciesMs: snapshotLatencies,
      elapsedMs:
        accumulatedBaseMsRef.current + Math.max(0, now - segmentStartRef.current),
      updatedAtMs: now,
    });
  }, [config, items, userId]);

  // Persist local draft immediately, periodically, and when tab hides/unloads
  useEffect(() => {
    persistLocalDraft();
    const interval = window.setInterval(persistLocalDraft, 5000);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        persistLocalDraft();
      }
    };
    const handleUnload = () => {
      persistLocalDraft();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [persistLocalDraft]);

  const finalizeTest = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    flushActiveItemLatency();
    const totalElapsed = getTotalElapsedMs();
    onComplete(answersRef.current, { ...latenciesRef.current }, totalElapsed);
  }, [flushActiveItemLatency, getTotalElapsedMs, onComplete]);

  const switchToIndex = useCallback(
    (nextIdx: number) => {
      if (
        nextIdx < 0 ||
        nextIdx >= items.length ||
        nextIdx === currentIdxRef.current
      ) {
        return;
      }
      flushActiveItemLatency();
      currentIdxRef.current = nextIdx;
      setCurrentIdx(nextIdx);
      setConfirmFinish(false);
      persistLocalDraft();
    },
    [flushActiveItemLatency, items.length, persistLocalDraft]
  );

  const selectOption = useCallback(
    (optionNum: number) => {
      answersRef.current = {
        ...answersRef.current,
        [currentItem.id]: optionNum,
      };
      setAnswers(answersRef.current);
      setConfirmFinish(false);
      persistLocalDraft();
    },
    [currentItem.id, persistLocalDraft]
  );

  const answeredCount = useMemo(
    () => items.filter((it) => (answers[it.id] ?? 0) > 0).length,
    [answers, items]
  );
  const unansweredCount = items.length - answeredCount;

  const handleFinishClick = useCallback(() => {
    if (unansweredCount > 0 && !confirmFinish) {
      setConfirmFinish(true);
      return;
    }
    finalizeTest();
  }, [confirmFinish, finalizeTest, unansweredCount]);

  // Keyboard shortcuts: 1-8 to select option, Left/Right arrows to navigate
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const keyNum = Number(e.key);
      if (keyNum >= 1 && keyNum <= currentItem.optionCount) {
        e.preventDefault();
        selectOption(keyNum);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (currentIdx < items.length - 1) switchToIndex(currentIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (currentIdx > 0) switchToIndex(currentIdx - 1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (currentIdx < items.length - 1) {
          switchToIndex(currentIdx + 1);
        } else {
          handleFinishClick();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentIdx,
    currentItem.optionCount,
    handleFinishClick,
    items.length,
    selectOption,
    switchToIndex,
  ]);

  const selectedOptionNum = answers[currentItem.id] ?? 0;
  const seriesTotal = config.mode === 'full_60' ? 12 : 4;
  const seriesItemPos =
    config.mode === 'full_60'
      ? currentItem.seriesIndex
      : [3, 6, 9, 12].indexOf(currentItem.seriesIndex) + 1;

  const progressPct = Math.round((answeredCount / items.length) * 100);

  const optionNumbers = Array.from(
    { length: currentItem.optionCount },
    (_, i) => i + 1
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-5">
      {/* Top Evaluation Context Strip (no visible timers) */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-semibold text-slate-900">
            {config.candidateName}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-mono text-xs sm:text-sm text-sky-700 font-semibold">
            Serie {currentItem.series} ({seriesItemPos}/{seriesTotal})
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-mono tabular-nums text-xs sm:text-sm text-slate-600">
            Lámina {currentIdx + 1} de {items.length}
          </span>
        </div>

        <div className="flex items-center gap-4">
          {confirmExit ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rose-700 font-medium">
                ¿Cancelar?
              </span>
              <button
                type="button"
                onClick={onAbort}
                className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 rounded-md hover:bg-rose-700 cursor-pointer"
              >
                Sí, salir
              </button>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
              >
                Seguir
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmExit(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Cancelar</span>
            </button>
          )}
        </div>
      </div>

      {/* Subtle Progress Hairline */}
      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-sky-600 transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Two-Zone Evaluation Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left/Center: Isolated Original Raven Plate with Preloaded Cache */}
        <section className="lg:col-span-7">
          <PlateViewer
            key={currentItem.id}
            item={currentItem}
            resolvedSrc={getPlateSrc(currentItem)}
            loadStatus={getPlateStatus(currentItem.id)}
            onRetry={retryPlate}
          />
        </section>

        {/* Right: Tactile Answer Sheet Pad */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Hoja de respuesta · {currentItem.id}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Selecciona el número de la pieza que completa la figura
              </p>
            </div>
            <span className="text-xs text-slate-500 font-mono">
              Teclas 1–{currentItem.optionCount}
            </span>
          </div>

          <div
            className={`grid gap-3 ${
              currentItem.optionCount === 6 ? 'grid-cols-3' : 'grid-cols-4'
            }`}
          >
            {optionNumbers.map((optionNum) => {
              const isSelected = selectedOptionNum === optionNum;
              return (
                <button
                  key={optionNum}
                  type="button"
                  onClick={() => selectOption(optionNum)}
                  aria-label={`Opción ${optionNum}`}
                  aria-pressed={isSelected}
                  className={`h-16 flex flex-col items-center justify-center rounded-lg border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                    isSelected
                      ? 'border-sky-600 bg-sky-700 text-white shadow-xs'
                      : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-400 hover:bg-slate-100'
                  }`}
                >
                  <span className="font-mono tabular-nums text-xl font-semibold">
                    {optionNum}
                  </span>
                  <span
                    className={`text-[10px] mt-0.5 ${
                      isSelected ? 'text-sky-100' : 'text-slate-500'
                    }`}
                  >
                    {isSelected ? 'Marcada' : 'Opción'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Action Navigation */}
          <div className="pt-2 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => switchToIndex(currentIdx - 1)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Anterior</span>
              </button>

              {currentIdx < items.length - 1 ? (
                <button
                  type="button"
                  onClick={() => switchToIndex(currentIdx + 1)}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishClick}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-4 h-4" />
                  <span>Finalizar y Guardar</span>
                </button>
              )}
            </div>

            {confirmFinish && unansweredCount > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <p>
                    Hay{' '}
                    <span className="font-mono font-semibold">
                      {unansweredCount}
                    </span>{' '}
                    láminas sin responder. Las omitidas contarán como 0 puntos.
                  </p>
                </div>
                <div className="flex items-center gap-2 pl-6">
                  <button
                    type="button"
                    onClick={() => finalizeTest()}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-md hover:bg-amber-800 cursor-pointer"
                  >
                    Finalizar de todos modos
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const firstMissing = items.findIndex(
                        (it) => !(answers[it.id] > 0)
                      );
                      if (firstMissing >= 0) switchToIndex(firstMissing);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 cursor-pointer"
                  >
                    Ir a primera pendiente
                  </button>
                </div>
              </div>
            )}

            {currentIdx < items.length - 1 && answeredCount === items.length && (
              <button
                type="button"
                onClick={handleFinishClick}
                className="w-full py-2.5 px-4 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors cursor-pointer"
              >
                Todas respondidas ({answeredCount}/{items.length}) · Finalizar evaluación
              </button>
            )}
          </div>

          {/* Item Index Navigator Grid */}
          <div className="pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span>Mapa de protocolo</span>
              <span className="font-mono tabular-nums">
                {answeredCount}/{items.length} respondidas
              </span>
            </div>
            <div className="grid grid-cols-10 gap-1">
              {items.map((it, idx) => {
                const isAnswered = (answers[it.id] ?? 0) > 0;
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => switchToIndex(idx)}
                    title={`${it.id}${
                      isAnswered ? ` (Opción ${answers[it.id]})` : ' (Pendiente)'
                    }`}
                    className={`h-6 text-[10px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                      isCurrent
                        ? 'border-sky-600 bg-sky-600 text-white font-semibold'
                        : isAnswered
                        ? 'border-slate-300 bg-slate-100 text-slate-900 font-medium hover:border-slate-400'
                        : 'border-slate-200 bg-white text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

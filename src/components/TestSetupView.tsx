import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Lock,
  LogIn,
  Play,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { NORM_OPTIONS, formatDurationMs } from '../engine/scoring';
import { ActiveSessionDraft } from '../engine/sessionDraft';
import {
  EvaluationPurpose,
  NormStandardId,
  SessionConfig,
  TestMode,
} from '../types/raven';

interface TestSetupViewProps {
  pendingDraft?: ActiveSessionDraft | null;
  onStartTest: (config: SessionConfig) => void;
  onResumeDraft?: (draft: ActiveSessionDraft) => void;
  onDiscardDraft?: () => void;
  onOpenDatabase: () => void;
}

const SERIES_SUMMARY = [
  {
    code: 'Serie A (1–12)',
    title: 'Completitud de patrones continuos',
    desc: 'Láminas A1–A12 con 6 opciones: entramados, puntos, franjas, tramas convergentes y simetría.',
  },
  {
    code: 'Serie B (1–12)',
    title: 'Analogías y relaciones espaciales',
    desc: 'Láminas B1–B12 con 6 opciones: identidad, simetría axial, rotación e inversión figurativa.',
  },
  {
    code: 'Serie C (1–12)',
    title: 'Progresiones sistemáticas en 3×3',
    desc: 'Láminas C1–C12 con 8 opciones: cambios progresivos en tamaño, número, posición y superposición.',
  },
  {
    code: 'Serie D (1–12)',
    title: 'Permutación y distribución lógica',
    desc: 'Láminas D1–D12 con 8 opciones: distribución de formas, marcos y símbolos por fila y columna.',
  },
  {
    code: 'Serie E (1–12)',
    title: 'Operaciones lógicas abstractas',
    desc: 'Láminas E1–E12 con 8 opciones: descomposición, adición, sustracción y cancelación de trazos.',
  },
];

export function TestSetupView({
  pendingDraft,
  onStartTest,
  onResumeDraft,
  onDiscardDraft,
  onOpenDatabase,
}: TestSetupViewProps) {
  const {
    user,
    authReady,
    authLoading,
    authError,
    examinees,
    signInWithGoogle,
  } = useFirebase();

  const [candidateName, setCandidateName] = useState('');
  const [candidateAge, setCandidateAge] = useState('22');
  const [educationLevel, setEducationLevel] = useState('');
  const [evaluationPurpose, setEvaluationPurpose] =
    useState<EvaluationPurpose>('clinico');
  const [mode, setMode] = useState<TestMode>('full_60');
  const [normId, setNormId] = useState<NormStandardId>('adultos_uba');
  const [evaluatorNotes, setEvaluatorNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSelectExistingExaminee = (examineeId: string) => {
    const match = examinees.find((ex) => ex.id === examineeId);
    if (match) {
      setCandidateName(match.candidateName);
      setCandidateAge(String(match.candidateAge));
      setFormError(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setFormError(
        'Debes iniciar sesión con Google antes de comenzar para guardar automáticamente a cada evaluado en Firestore.'
      );
      return;
    }

    const trimmedName = candidateName.trim();
    const parsedAge = Number(candidateAge);

    if (!trimmedName) {
      setFormError('Ingresa el nombre o folio del evaluado para registrar la captura.');
      return;
    }
    if (trimmedName.length > 120) {
      setFormError('El nombre o folio no puede exceder los 120 caracteres.');
      return;
    }
    if (!Number.isInteger(parsedAge) || parsedAge < 6 || parsedAge > 99) {
      setFormError('La edad debe ser un número entero entre 6 y 99 años.');
      return;
    }
    if (evaluatorNotes.trim().length > 500) {
      setFormError('Las notas no pueden superar los 500 caracteres.');
      return;
    }

    setFormError(null);
    onStartTest({
      candidateName: trimmedName,
      candidateAge: parsedAge,
      educationLevel: educationLevel.trim().slice(0, 80),
      evaluationPurpose,
      mode,
      normId,
      evaluatorNotes: evaluatorNotes.trim(),
    });
  };

  const selectedNorm = NORM_OPTIONS.find((opt) => opt.id === normId) ?? NORM_OPTIONS[0];
  const parsedAgePreview = Number(candidateAge);
  const showAdultFallbackHint =
    normId === 'adultos_uba' &&
    Number.isFinite(parsedAgePreview) &&
    parsedAgePreview >= 6 &&
    parsedAgePreview < 15;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-10 sm:py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left: Scientific Scope & Series Structure */}
        <section className="lg:col-span-6 space-y-8">
          <div className="space-y-4">
            <p className="text-xs font-medium text-sky-700 tracking-wide">
              Escala General · Baremos Adultos (20–65+) y Tabla VII de Montevideo
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 text-balance leading-tight">
              Test de Matrices Progresivas de Raven
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Aplicación digital con las 60 láminas originales, cronómetro interno
              silencioso, auditoría de fiabilidad e IC 95 %, Campana de Gauss e
              informe psicotécnico completo editable guardado en Firestore.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600 border-y border-slate-200 py-4">
            <span className="font-mono tabular-nums font-medium text-slate-900">
              60 láminas originales
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>Baremos adultos por edad</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>IC 95 % y auditoría de validez</span>
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Cuadernillo original por series (A–E)
            </h2>
            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {SERIES_SUMMARY.map((series) => (
                <div
                  key={series.code}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4"
                >
                  <span className="font-mono text-xs font-semibold text-sky-700 w-28 shrink-0">
                    {series.code}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {series.title}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                      {series.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onOpenDatabase}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-sky-700 transition-colors cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>Consultar evaluados y base de datos de capturas</span>
            </button>
          </div>
        </section>

        {/* Right: Clinical Intake Form with Mandatory Auth Guard & Dual Timer */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-slate-900">
              Protocolo de nueva evaluación
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Cada evaluado y sus resultados quedan guardados automáticamente en
              Firestore al concluir.
            </p>
          </div>

          {/* Mandatory Auth Gate */}
          <div
            className={`mb-6 p-4 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              user
                ? 'bg-slate-50 border-slate-200'
                : 'bg-sky-50/70 border-sky-200'
            }`}
          >
            {!authReady ? (
              <p className="text-xs sm:text-sm text-slate-600">
                Verificando sesión de Firebase...
              </p>
            ) : user ? (
              <div className="flex items-start gap-2.5 text-sm text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium text-slate-900">
                    Guardado automático activo en Firestore
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Sesión verificada: {user.email} · {examinees.length} evaluado(s) en expediente.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800">
                  <Lock className="w-4 h-4 text-sky-700 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-900">
                      Inicio de sesión requerido para evaluar
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      Inicia sesión con Google al entrar para garantizar el guardado automático de cada evaluado.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-sky-700 text-white rounded-lg hover:bg-sky-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{authLoading ? 'Conectando...' : 'Iniciar con Google'}</span>
                </button>
              </>
            )}
          </div>

          {authError && (
            <div className="mb-5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {authError}
            </div>
          )}

          {user && pendingDraft && onResumeDraft && onDiscardDraft && (
            <div className="mb-6 p-4 rounded-lg bg-sky-50/70 border border-sky-200 space-y-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Evaluación en curso detectada
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {pendingDraft.config.candidateName}
                  <span aria-hidden="true" className="mx-1.5 text-slate-400">
                    ·
                  </span>
                  <span className="font-mono tabular-nums">
                    {
                      Object.values(pendingDraft.answers).filter((v) => v > 0)
                        .length
                    }
                    /{pendingDraft.config.mode === 'full_60' ? 60 : 20}
                  </span>{' '}
                  respondidas
                  <span aria-hidden="true" className="mx-1.5 text-slate-400">
                    ·
                  </span>
                  Tiempo guardado{' '}
                  <span className="font-mono tabular-nums">
                    {formatDurationMs(pendingDraft.elapsedMs)}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onResumeDraft(pendingDraft)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Reanudar evaluación</span>
                </button>
                <button
                  type="button"
                  onClick={onDiscardDraft}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Descartar borrador</span>
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Existing Examinee Quick Reuse */}
            {user && examinees.length > 0 && (
              <div>
                <label
                  htmlFor="existingExaminee"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Reutilizar expediente de evaluado guardado (opcional)
                </label>
                <select
                  id="existingExaminee"
                  defaultValue=""
                  onChange={(e) => handleSelectExistingExaminee(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600"
                >
                  <option value="">— Registrar nuevo evaluado —</option>
                  {examinees.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.candidateName} ({ex.candidateAge} años · {ex.sessionsCount} evaluación/es)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="candidateName"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Nombre o folio del evaluado
                </label>
                <input
                  id="candidateName"
                  type="text"
                  maxLength={120}
                  required
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  placeholder="Ej. Carlos Mendoza / EXP-108"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="candidateAge"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Edad (años)
                </label>
                <input
                  id="candidateAge"
                  type="number"
                  min={6}
                  max={99}
                  required
                  value={candidateAge}
                  onChange={(e) => setCandidateAge(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="educationLevel"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Escolaridad (opcional)
                </label>
                <input
                  id="educationLevel"
                  type="text"
                  maxLength={80}
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value)}
                  placeholder="Ej. Licenciatura, Preparatoria"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
                />
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-800 mb-1.5">
                  Objetivo de evaluación
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                  {(
                    [
                      { id: 'clinico', label: 'Clínico' },
                      { id: 'educativo', label: 'Educativo' },
                      { id: 'laboral', label: 'Laboral' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEvaluationPurpose(opt.id)}
                      className={`px-2 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        evaluationPurpose === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-800 mb-1.5">
                Baremo normativo de calificación
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                {NORM_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNormId(opt.id)}
                    className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer ${
                      normId === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                {selectedNorm.description}
                {showAdultFallbackHint && (
                  <span className="block text-sky-700 mt-1">
                    Para menores de 15 años, el motor aplica automáticamente la columna correspondiente de Montevideo.
                  </span>
                )}
              </p>
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-800 mb-1.5">
                Modalidad de aplicación
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setMode('full_60')}
                  className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'full_60'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Completa · 60 láminas
                </button>
                <button
                  type="button"
                  onClick={() => setMode('quick_20')}
                  className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'quick_20'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Rápida · 20 láminas
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                {mode === 'full_60'
                  ? 'Emite dictamen formal de CI con intervalo de confianza al 95 %. El tiempo se registra internamente sin relojes visibles.'
                  : 'Cribado preliminar: permite tamizaje rápido, pero NO emite dictamen formal de CI definitivo (requiere 60 láminas).'}
              </p>
            </div>

            <div>
              <label
                htmlFor="evaluatorNotes"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Observaciones iniciales del examinador (opcional)
              </label>
              <textarea
                id="evaluatorNotes"
                rows={2}
                maxLength={500}
                value={evaluatorNotes}
                onChange={(e) => setEvaluatorNotes(e.target.value)}
                placeholder="Actitud ante la prueba, comprensión de instrucciones o referencia..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600 resize-none"
              />
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {formError}
              </div>
            )}

            {user ? (
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors cursor-pointer"
              >
                <span>Comenzar Evaluación</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signInWithGoogle()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {authLoading
                    ? 'Conectando con Google...'
                    : 'Iniciar sesión con Google para comenzar'}
                </span>
              </button>
            )}
          </form>
        </section>
      </div>
    </main>
  );
}

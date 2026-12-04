import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  LogIn,
  Plus,
  Printer,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { GaussianBellCurve } from './GaussianBellCurve';
import { useFirebase } from '../contexts/FirebaseContext';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { generateRavenNarrativeReport } from '../engine/narrativeReport';
import {
  formatDurationMs,
  getRavenDiagnosis,
  reconstructSessionAudit,
} from '../engine/scoring';
import {
  CalculatedTestResult,
  TestMode,
  TestSessionRecord,
} from '../types/raven';

interface CapturesDatabaseViewProps {
  onStartNewTest: () => void;
}

function buildFallbackReport(session: TestSessionRecord): string {
  const audit = reconstructSessionAudit(session);
  const { ravenRank, diagnosticLabel } = getRavenDiagnosis(session.percentile);

  const partial: Omit<CalculatedTestResult, 'narrativeReport'> = {
    rawScore: session.rawScore,
    totalItems: session.totalItems,
    equivalent60Score: audit.equivalent60Score,
    normId: audit.normId,
    normLabel: audit.normLabel,
    isFormalIQDiagnosis: audit.isFormalIQDiagnosis,
    estimatedIQ: session.estimatedIQ,
    iqSemMargin: audit.iqSemMargin,
    iqConfidenceLow: audit.iqConfidenceLow,
    iqConfidenceHigh: audit.iqConfidenceHigh,
    percentile: session.percentile,
    ravenRank,
    diagnosticLabel,
    classification: session.classification,
    ageGroupLabel: audit.ageGroupLabel,
    consistencyValid: session.consistencyValid,
    seriesScores: session.seriesScores,
    expectedSeriesScores: audit.expectedSeriesScores,
    discrepancies: audit.discrepancies,
    protocolValidity: audit.protocolValidity,
    alternativeNormComparison: audit.alternativeNormComparison,
    totalDurationMs: session.totalDurationMs,
    selections: session.selections,
  };

  return generateRavenNarrativeReport(
    {
      candidateName: session.candidateName,
      candidateAge: session.candidateAge,
      educationLevel: session.educationLevel,
      evaluationPurpose: session.evaluationPurpose,
      mode: session.mode,
      normId: audit.normId,
      evaluatorNotes: session.evaluatorNotes,
    },
    partial
  );
}

export function CapturesDatabaseView({
  onStartNewTest,
}: CapturesDatabaseViewProps) {
  const {
    user,
    authReady,
    isAdmin,
    authLoading,
    examinees,
    signInWithGoogle,
    deleteTestSession,
    updateSessionDetails,
  } = useFirebase();

  const [sessions, setSessions] = useState<TestSessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | TestMode>('all');
  const [selectedExamineeId, setSelectedExamineeId] = useState<string>('all');
  const [selectedSession, setSelectedSession] =
    useState<TestSessionRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [notesDraft, setNotesDraft] = useState('');
  const [reportDraft, setReportDraft] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setSessions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setDbError(null);

    const colRef = collection(db, 'testSessions');
    const q = isAdmin
      ? query(colRef)
      : query(colRef, where('userId', '==', user.uid));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const records: TestSessionRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const created = data.createdAt;
          let createdAtMs = Date.now();
          if (created instanceof Timestamp) {
            createdAtMs = created.toMillis();
          } else if (created && typeof created.toMillis === 'function') {
            createdAtMs = created.toMillis();
          }
          return {
            id: docSnap.id,
            userId: String(data.userId ?? ''),
            examineeId: data.examineeId ? String(data.examineeId) : undefined,
            candidateName: String(data.candidateName ?? 'Sin nombre'),
            candidateAge: Number(data.candidateAge ?? 0),
            educationLevel:
              typeof data.educationLevel === 'string' ? data.educationLevel : undefined,
            evaluationPurpose:
              data.evaluationPurpose === 'educativo' ||
              data.evaluationPurpose === 'laboral'
                ? data.evaluationPurpose
                : data.evaluationPurpose === 'clinico'
                ? 'clinico'
                : undefined,
            evaluatorNotes: String(data.evaluatorNotes ?? ''),
            narrativeReport:
              typeof data.narrativeReport === 'string'
                ? data.narrativeReport
                : undefined,
            mode: data.mode === 'quick_20' ? 'quick_20' : 'full_60',
            normId:
              data.normId === 'adultos_uba' ? 'adultos_uba' : 'montevideo_v7',
            status: 'completed',
            rawScore: Number(data.rawScore ?? 0),
            totalItems: Number(data.totalItems ?? 60),
            estimatedIQ: Number(data.estimatedIQ ?? 100),
            percentile: Number(data.percentile ?? 50),
            classification: String(data.classification ?? ''),
            consistencyValid: Boolean(data.consistencyValid),
            seriesScores: data.seriesScores ?? { A: 0, B: 0, C: 0, D: 0, E: 0 },
            totalDurationMs: Number(data.totalDurationMs ?? 0),
            selections: Array.isArray(data.selections) ? data.selections : [],
            createdAtMs,
          };
        });

        records.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setSessions(records);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, 'testSessions');
        } catch (structuredErr) {
          setDbError(
            structuredErr instanceof Error
              ? structuredErr.message
              : 'Error de permisos o conexión con Firestore.'
          );
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, isAdmin, user]);

  const filteredSessions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sessions.filter((s) => {
      if (modeFilter !== 'all' && s.mode !== modeFilter) return false;
      if (
        selectedExamineeId !== 'all' &&
        s.examineeId !== selectedExamineeId
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.candidateName.toLowerCase().includes(q) ||
        s.classification.toLowerCase().includes(q) ||
        s.evaluatorNotes.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      );
    });
  }, [modeFilter, searchTerm, selectedExamineeId, sessions]);

  const stats = useMemo(() => {
    if (filteredSessions.length === 0) {
      return { total: 0, avgIQ: 0, avgPercentile: 0, avgRawPct: 0 };
    }
    const sumIQ = filteredSessions.reduce((acc, s) => acc + s.estimatedIQ, 0);
    const sumP = filteredSessions.reduce((acc, s) => acc + s.percentile, 0);
    const sumPct = filteredSessions.reduce(
      (acc, s) =>
        acc + (s.totalItems > 0 ? (s.rawScore / s.totalItems) * 100 : 0),
      0
    );
    return {
      total: filteredSessions.length,
      avgIQ: Math.round(sumIQ / filteredSessions.length),
      avgPercentile: Math.round(sumP / filteredSessions.length),
      avgRawPct: Math.round(sumPct / filteredSessions.length),
    };
  }, [filteredSessions]);

  const handleOpenInspector = (session: TestSessionRecord) => {
    setSelectedSession(session);
    setNotesDraft(session.evaluatorNotes);
    setReportDraft(
      session.narrativeReport && session.narrativeReport.trim().length > 0
        ? session.narrativeReport
        : buildFallbackReport(session)
    );
    setSavedNotice(false);
  };

  const handleSaveInspectorDetails = async () => {
    if (!selectedSession) return;
    setSavingDetails(true);
    setSavedNotice(false);
    try {
      await updateSessionDetails(selectedSession.id, {
        evaluatorNotes: notesDraft,
        narrativeReport: reportDraft,
      });
      setSelectedSession((prev) =>
        prev
          ? {
              ...prev,
              evaluatorNotes: notesDraft.trim().slice(0, 500),
              narrativeReport: reportDraft.trim().slice(0, 8000),
            }
          : null
      );
      setSavedNotice(true);
    } finally {
      setSavingDetails(false);
    }
  };

  const handleDownloadInspectorReport = () => {
    if (!selectedSession) return;
    const blob = new Blob(['\ufeff' + reportDraft], {
      type: 'text/plain;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `informe_raven_${selectedSession.candidateName.replace(
      /[^a-zA-Z0-9_-]/g,
      '_'
    )}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (id: string) => {
    await deleteTestSession(id);
    if (selectedSession?.id === id) {
      setSelectedSession(null);
    }
    setConfirmDeleteId(null);
  };

  const exportTableCsv = () => {
    const headers = [
      'ID_Firestore',
      'Fecha',
      'Evaluado',
      'Edad',
      'Baremo',
      'Modalidad',
      'Dictamen_Formal_CI',
      'Puntaje_Bruto',
      'Total_Items',
      'Serie_A',
      'Serie_B',
      'Serie_C',
      'Serie_D',
      'Serie_E',
      'CI_Estimado',
      'Percentil',
      'Clasificacion',
      'Consistencia',
      'Duracion_seg',
      'Notas',
    ];
    const rows = filteredSessions.map((s) => [
      s.id,
      new Date(s.createdAtMs).toISOString(),
      `"${s.candidateName.replace(/"/g, '""')}"`,
      s.candidateAge,
      s.normId ?? 'montevideo_v7',
      s.mode,
      s.mode === 'full_60' ? 'Si' : 'No_Tamizaje',
      s.rawScore,
      s.totalItems,
      s.seriesScores.A,
      s.seriesScores.B,
      s.seriesScores.C,
      s.seriesScores.D,
      s.seriesScores.E,
      s.estimatedIQ,
      s.percentile,
      `"${s.classification}"`,
      s.consistencyValid ? 'Consistente' : 'Discrepancia',
      Math.round(s.totalDurationMs / 1000),
      `"${s.evaluatorNotes.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raven_capturas_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authReady) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-600">
          Verificando sesión de Firebase...
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-8 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center space-y-5">
          <h1 className="text-2xl font-semibold text-slate-900">
            Base de Datos de Evaluados y Capturas
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-lg mx-auto leading-relaxed">
            Inicia sesión con tu cuenta de Google para consultar los expedientes de
            evaluados, gráficas de Campana de Gauss e informes completos guardados en Firestore.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{authLoading ? 'Conectando...' : 'Iniciar sesión con Google'}</span>
            </button>
            <button
              type="button"
              onClick={onStartNewTest}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Ir a Nueva Evaluación</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <p className="text-xs font-medium text-sky-700">
            Firebase Firestore ·{' '}
            {isAdmin
              ? 'Vista Administrador (Todas las capturas)'
              : `Expedientes de ${user.email}`}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1">
            Base de Datos de Capturas y Evaluados
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={filteredSessions.length === 0}
            onClick={exportTableCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={onStartNewTest}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Evaluación</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 no-print">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Evaluados guardados</p>
          <p className="mt-1 text-2xl font-mono tabular-nums font-semibold text-slate-900">
            {examinees.length}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Capturas registradas</p>
          <p className="mt-1 text-2xl font-mono tabular-nums font-semibold text-slate-900">
            {stats.total}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">CI promedio</p>
          <p className="mt-1 text-2xl font-mono tabular-nums font-semibold text-sky-700">
            {stats.total > 0 ? stats.avgIQ : '—'}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Percentil medio</p>
          <p className="mt-1 text-2xl font-mono tabular-nums font-semibold text-slate-900">
            {stats.total > 0 ? `P${stats.avgPercentile}` : '—'}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Precisión promedio</p>
          <p className="mt-1 text-2xl font-mono tabular-nums font-semibold text-slate-900">
            {stats.total > 0 ? `${stats.avgRawPct}%` : '—'}
          </p>
        </div>
      </div>

      {/* Search, Examinee Directory Filter & Mode Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nombre, folio, clasificación o ID..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-sky-600"
            />
          </div>

          {examinees.length > 0 && (
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-500 shrink-0" />
              <select
                aria-label="Filtrar por evaluado guardado"
                value={selectedExamineeId}
                onChange={(e) => setSelectedExamineeId(e.target.value)}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600"
              >
                <option value="all">
                  Todos los evaluados ({examinees.length})
                </option>
                {examinees.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.candidateName} · {ex.sessionsCount} sesión(es)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start lg:self-auto">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'full_60', label: 'Completa (60)' },
              { id: 'quick_20', label: 'Rápida (20)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModeFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                modeFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {dbError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-mono text-rose-800 break-all no-print">
          {dbError}
        </div>
      )}

      {/* Sessions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="px-6 py-4 flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="h-4 bg-slate-200 rounded w-44" />
                <div className="h-4 bg-slate-100 rounded w-24" />
                <div className="h-4 bg-slate-100 rounded w-20" />
                <div className="h-4 bg-slate-200 rounded w-16" />
              </div>
            ))}
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">
              {sessions.length === 0
                ? 'Aún no hay capturas registradas'
                : 'Ninguna captura coincide con los filtros actuales'}
            </p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              {sessions.length === 0
                ? 'Realiza una evaluación de Matrices Progresivas para almacenar automáticamente al evaluado, sus selecciones y el informe en Firestore.'
                : 'Prueba limpiando la búsqueda o seleccionando todos los evaluados.'}
            </p>
            {sessions.length === 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onStartNewTest}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Realizar Primera Evaluación</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Evaluado</th>
                  <th className="py-3 px-4 font-medium">Fecha</th>
                  <th className="py-3 px-4 font-medium">Modalidad</th>
                  <th className="py-3 px-4 font-medium text-right">Edad</th>
                  <th className="py-3 px-4 font-medium text-right">Puntaje</th>
                  <th className="py-3 px-4 font-medium text-right">CI Est.</th>
                  <th className="py-3 px-4 font-medium text-right">Percentil</th>
                  <th className="py-3 px-4 font-medium">Clasificación</th>
                  <th className="py-3 px-4 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredSessions.map((session) => (
                  <tr
                    key={session.id}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => handleOpenInspector(session)}
                        className="font-medium text-slate-900 hover:text-sky-700 text-left cursor-pointer"
                      >
                        {session.candidateName}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {new Date(session.createdAtMs).toLocaleDateString('es-MX', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {session.mode === 'full_60'
                        ? 'Completa · 60'
                        : 'Rápida · 20'}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-right text-slate-700">
                      {session.candidateAge}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-right text-slate-800">
                      {session.rawScore}/{session.totalItems}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-sm font-semibold text-right text-sky-700">
                      {session.estimatedIQ}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-right text-slate-800">
                      P{session.percentile}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {session.classification}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {confirmDeleteId === session.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDelete(session.id)}
                            className="px-2 py-1 text-xs font-medium text-white bg-rose-600 rounded hover:bg-rose-700 cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenInspector(session)}
                            aria-label={`Inspeccionar captura de ${session.candidateName}`}
                            className="p-1.5 text-slate-500 hover:text-sky-700 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(session.id)}
                            aria-label={`Eliminar captura de ${session.candidateName}`}
                            className="p-1.5 text-slate-400 hover:text-rose-700 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Session Inspector Slide-over (Printable when open) */}
      {selectedSession && (() => {
        const audit = reconstructSessionAudit(selectedSession);
        const diagnosis = getRavenDiagnosis(selectedSession.percentile);
        return (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end print:static print:bg-white print:block"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl bg-white h-full overflow-y-auto border-l border-slate-200 p-6 sm:p-8 space-y-6 print:max-w-none print:border-0 print:p-0 print:h-auto print:overflow-visible">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  Expediente Firestore · {selectedSession.id}
                </p>
                <h2 className="text-xl font-semibold text-slate-900 mt-1">
                  {selectedSession.candidateName}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {selectedSession.candidateAge} años ·{' '}
                  {selectedSession.mode === 'full_60'
                    ? 'Escala 60 (Dictamen formal)'
                    : 'Cribado 20 (Solo tamizaje)'}{' '}
                  · {audit.normLabel} ({audit.ageGroupLabel}) · Tiempo{' '}
                  {formatDurationMs(selectedSession.totalDurationMs)}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadInspectorReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>TXT</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSession(null)}
                  aria-label="Cerrar inspección"
                  className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {!audit.isFormalIQDiagnosis && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Sesión de cribado preliminar (20 láminas): este puntaje no constituye un dictamen formal de CI.
                </span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 border border-slate-200 rounded-xl divide-x divide-slate-200 print-break-avoid">
              <div className="p-4">
                <p className="text-xs text-slate-500">
                  {audit.isFormalIQDiagnosis ? 'CI Formal' : 'CI Referencial'}
                </p>
                <p className="text-2xl font-mono tabular-nums font-semibold text-sky-700 mt-1">
                  {selectedSession.estimatedIQ}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                  {audit.isFormalIQDiagnosis
                    ? `IC 95%: ${audit.iqConfidenceLow}–${audit.iqConfidenceHigh}`
                    : 'Solo tamizaje'}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-slate-500">Percentil</p>
                <p className="text-2xl font-mono tabular-nums font-semibold text-slate-900 mt-1">
                  P{selectedSession.percentile}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Comp. {audit.alternativeNormComparison.normId === 'adultos_uba' ? 'Adultos' : 'Montevideo'}: P{audit.alternativeNormComparison.percentile}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-slate-500">Bruto / Validez</p>
                <p className="text-2xl font-mono tabular-nums font-semibold text-slate-900 mt-1">
                  {selectedSession.rawScore}/{selectedSession.totalItems}
                </p>
                <p className="text-[11px] flex items-center gap-1 mt-0.5 text-slate-600">
                  {audit.protocolValidity.level === 'valid' ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Válido</span>
                    </>
                  ) : audit.protocolValidity.level === 'caution' ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Precaución</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Cuestionable</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Gaussian Bell Curve in Inspector */}
            <GaussianBellCurve
              iq={selectedSession.estimatedIQ}
              percentile={selectedSession.percentile}
              ravenRank={diagnosis.ravenRank}
              diagnosticLabel={diagnosis.diagnosticLabel}
              confidenceLow={audit.iqConfidenceLow}
              confidenceHigh={audit.iqConfidenceHigh}
              isFormalDiagnosis={audit.isFormalIQDiagnosis}
              compact
            />

            {audit.protocolValidity.flags.length > 0 && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <p className="font-semibold">Alertas de auditoría del protocolo:</p>
                {audit.protocolValidity.flags.map((flag, i) => (
                  <p key={i}>• {flag}</p>
                ))}
              </div>
            )}

            {/* Series Scores */}
            <div className="print-break-avoid">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Puntuación por serie
              </h3>
              <div className="grid grid-cols-5 gap-2 text-center border border-slate-200 rounded-lg p-3">
                {(['A', 'B', 'C', 'D', 'E'] as const).map((s) => (
                  <div key={s}>
                    <p className="text-xs text-slate-500">Serie {s}</p>
                    <p className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
                      {selectedSession.seriesScores[s]}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Full Narrative Report & Notes (Editable by Owner or Admin) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Informe psicotécnico completo y notas
                </h3>
                {savedNotice && (
                  <span className="text-xs font-medium text-emerald-700 no-print">
                    ✓ Cambios guardados
                  </span>
                )}
              </div>

              {/* Print version shows quantitative table + formatted narrative cleanly; screen allows editing */}
              <div className="hidden print:block space-y-4 text-sm leading-relaxed text-slate-800">
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Indicador</th>
                        <th className="py-2 px-3 font-semibold">Resultado</th>
                        <th className="py-2 px-3 font-semibold">Criterio / Referencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2 px-3 font-medium">Puntaje Directo (PD)</td>
                        <td className="py-2 px-3 font-mono tabular-nums font-semibold">
                          {selectedSession.rawScore} / {selectedSession.totalItems}
                        </td>
                        <td className="py-2 px-3 font-mono">
                          A({selectedSession.seriesScores.A}), B({selectedSession.seriesScores.B}), C({selectedSession.seriesScores.C}), D({selectedSession.seriesScores.D}), E({selectedSession.seriesScores.E})
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-medium">Discrepancia (PS − PE)</td>
                        <td className="py-2 px-3 font-mono tabular-nums">
                          {(['A', 'B', 'C', 'D', 'E'] as const)
                            .map((k) =>
                              audit.discrepancies[k] > 0
                                ? `+${audit.discrepancies[k]}`
                                : audit.discrepancies[k]
                            )
                            .join(', ')}
                        </td>
                        <td className="py-2 px-3">
                          {selectedSession.consistencyValid ? 'Consistente' : 'Inconsistente'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-medium">Percentil / Grado</td>
                        <td className="py-2 px-3 font-mono tabular-nums font-semibold">
                          P{selectedSession.percentile} · Grado {diagnosis.ravenRank}
                        </td>
                        <td className="py-2 px-3">
                          {diagnosis.diagnosticLabel} · {audit.normLabel}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {reportDraft.split(/\n{2,}/).map((block, idx) => (
                  <p key={idx} className="whitespace-pre-line">
                    {block}
                  </p>
                ))}
              </div>

              <div className="space-y-3 no-print">
                <textarea
                  rows={12}
                  maxLength={8000}
                  value={reportDraft}
                  onChange={(e) => {
                    setReportDraft(e.target.value);
                    setSavedNotice(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm leading-relaxed border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
                />

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Notas breves del evaluador
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={notesDraft}
                    onChange={(e) => {
                      setNotesDraft(e.target.value);
                      setSavedNotice(false);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingDetails}
                    onClick={() => void handleSaveInspectorDetails()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {savingDetails
                        ? 'Guardando...'
                        : 'Guardar informe y notas en Firestore'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setReportDraft(buildFallbackReport(selectedSession))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Regenerar redacción automática</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Captured Selections Table */}
            <div className="no-print">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Selecciones capturadas ({selectedSession.selections.length})
              </h3>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-medium">Lámina</th>
                      <th className="py-2 px-3 font-medium text-right">
                        Elegida
                      </th>
                      <th className="py-2 px-3 font-medium text-right">
                        Clave
                      </th>
                      <th className="py-2 px-3 font-medium">Estado</th>
                      <th className="py-2 px-3 font-medium text-right">
                        Tiempo
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {selectedSession.selections.map((sel) => (
                      <tr key={sel.itemId} className="hover:bg-slate-50">
                        <td className="py-1.5 px-3 font-mono font-medium text-slate-900">
                          <a
                            href={`/assets/plates/${sel.itemId}.jpg`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sky-700 hover:underline"
                          >
                            {sel.itemId}
                          </a>
                        </td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-right text-slate-800">
                          {sel.selectedOption === 0 ? '—' : sel.selectedOption}
                        </td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-right text-slate-500">
                          {sel.correctOption}
                        </td>
                        <td className="py-1.5 px-3">
                          {sel.isCorrect ? (
                            <span className="text-emerald-700 font-medium">
                              ✓ Correcta
                            </span>
                          ) : (
                            <span className="text-rose-700 font-medium">
                              ✕ Incorrecta
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-right text-slate-600">
                          {(sel.responseTimeMs / 1000).toFixed(1)} s
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </main>
  );
}

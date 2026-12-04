import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  Edit3,
  Eye,
  FileText,
  Printer,
  RotateCcw,
  Save,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { GaussianBellCurve } from './GaussianBellCurve';
import { useFirebase } from '../contexts/FirebaseContext';
import { formatDurationMs } from '../engine/scoring';
import { CalculatedTestResult, SessionConfig } from '../types/raven';

interface TestResultsViewProps {
  config: SessionConfig;
  result: CalculatedTestResult;
  onNewTest: () => void;
  onOpenDatabase: () => void;
}

export function TestResultsView({
  config,
  result,
  onNewTest,
  onOpenDatabase,
}: TestResultsViewProps) {
  const { user, authReady, saveTestSession, updateSessionDetails } =
    useFirebase();
  const [saveState, setSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [savedDocId, setSavedDocId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [reportText, setReportText] = useState(result.narrativeReport);
  const [notesText, setNotesText] = useState(config.evaluatorNotes);
  const [isEditingReport, setIsEditingReport] = useState(false);
  const [reportSyncState, setReportSyncState] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [reportError, setReportError] = useState<string | null>(null);

  const attemptedSaveRef = useRef(false);

  const performSave = useCallback(async () => {
    setSaveState('saving');
    setSaveError(null);
    try {
      const docId = await saveTestSession(
        { ...config, evaluatorNotes: notesText },
        { ...result, narrativeReport: reportText }
      );
      setSavedDocId(docId);
      setSaveState('saved');
    } catch (err) {
      setSaveState('error');
      setSaveError(
        err instanceof Error
          ? err.message
          : 'No fue posible guardar la captura en Firestore.'
      );
    }
  }, [config, notesText, reportText, result, saveTestSession]);

  useEffect(() => {
    if (authReady && user && !attemptedSaveRef.current) {
      attemptedSaveRef.current = true;
      void performSave();
    }
  }, [authReady, performSave, user]);

  const handleSaveReportEdits = async () => {
    if (!savedDocId) return;
    setReportSyncState('saving');
    setReportError(null);
    try {
      await updateSessionDetails(savedDocId, {
        narrativeReport: reportText,
        evaluatorNotes: notesText,
      });
      setReportSyncState('saved');
      setIsEditingReport(false);
    } catch (err) {
      setReportSyncState('error');
      setReportError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar la redacción en Firestore.'
      );
    }
  };

  const handleResetReport = () => {
    setReportText(result.narrativeReport);
    setReportSyncState('idle');
  };

  const handleDownloadTxt = () => {
    const header = `INFORME PSICOTÉCNICO — TEST DE MATRICES PROGRESIVAS DE RAVEN\n====================================================================\n\n`;
    const body = `${reportText}\n\nResumen cuantitativo:\n- Baremo aplicado: ${result.normLabel} (${result.ageGroupLabel})\n- Validez del dictamen: ${
      result.isFormalIQDiagnosis
        ? 'Dictamen formal de CI (60 láminas)'
        : 'Tamizaje preliminar (20 láminas — sin dictamen formal de CI)'
    }\n- Puntaje bruto: ${result.rawScore}/${result.totalItems}\n- Percentil: P${result.percentile}\n- Rango Diagnóstico: Rango ${result.ravenRank} (${result.diagnosticLabel})\n- CI de Desviación: ${result.estimatedIQ} (IC 95%: ${result.iqConfidenceLow}–${result.iqConfidenceHigh})\n- Validez del protocolo: ${result.protocolValidity.level.toUpperCase()} (${
      result.consistencyValid ? 'Discrepancia válida' : 'Con discrepancia'
    })\n`;
    const blob = new Blob(['\ufeff' + header + body], {
      type: 'text/plain;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `informe_raven_${config.candidateName.replace(/[^a-zA-Z0-9_-]/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const headers = [
      'Evaluado',
      'Edad',
      'Baremo',
      'Columna_Baremo',
      'Modalidad',
      'Dictamen_Formal_CI',
      'Rango_Raven',
      'Diagnostico',
      'CI_Estimado',
      'CI_IC95_Min',
      'CI_IC95_Max',
      'Percentil',
      'Puntaje_Bruto',
      'Total_Items',
      'Validez_Protocolo',
      'Consistencia_Discrepancia',
      'Duracion_Total_seg',
      'Item_Numero',
      'Lamina_ID',
      'Serie',
      'Seleccion_Usuario',
      'Clave_Oficial',
      'Es_Correcta',
      'Tiempo_ms',
    ];
    const rows = result.selections.map((sel) => [
      `"${config.candidateName.replace(/"/g, '""')}"`,
      config.candidateAge,
      result.normId,
      `"${result.ageGroupLabel}"`,
      config.mode,
      result.isFormalIQDiagnosis ? 'Si' : 'No_Tamizaje',
      `"${result.ravenRank}"`,
      `"${result.diagnosticLabel}"`,
      result.estimatedIQ,
      result.iqConfidenceLow,
      result.iqConfidenceHigh,
      result.percentile,
      result.rawScore,
      result.totalItems,
      result.protocolValidity.level,
      result.consistencyValid ? 'Valida' : 'Discrepante',
      Math.round(result.totalDurationMs / 1000),
      sel.itemNumber,
      sel.itemId,
      sel.series,
      sel.selectedOption,
      sel.correctOption,
      sel.isCorrect ? '1' : '0',
      sel.responseTimeMs,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raven_${config.candidateName.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxPerSeries = config.mode === 'full_60' ? 12 : 4;
  const tolerance = config.mode === 'full_60' ? 2 : 1;
  const seriesKeys = ['A', 'B', 'C', 'D', 'E'] as const;
  const reportParagraphs = reportText.split(/\n{2,}/).filter(Boolean);
  const alt = result.alternativeNormComparison;
  const iqDelta = result.estimatedIQ - alt.estimatedIQ;
  const pctDelta = result.percentile - alt.percentile;
  const medianSec =
    result.protocolValidity.medianResponseMs > 0
      ? `${(result.protocolValidity.medianResponseMs / 1000).toFixed(1)} s`
      : '—';

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 sm:py-10 space-y-8">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sky-700">
            {result.normLabel} ({result.ageGroupLabel}) ·{' '}
            {config.mode === 'full_60'
              ? 'Escala Original Completa (60 láminas)'
              : 'Cribado Rápido (20 láminas · Solo tamizaje)'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1">
            {config.candidateName}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Edad: <span className="font-mono tabular-nums">{config.candidateAge}</span> años
            <span aria-hidden="true" className="mx-2 text-slate-300">
              ·
            </span>
            {result.isFormalIQDiagnosis ? 'Diagnóstico formal:' : 'Nivel orientativo:'}{' '}
            <span className="font-semibold text-slate-900">
              Rango {result.ravenRank} — {result.diagnosticLabel}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir / Guardar PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenDatabase}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Database className="w-4 h-4" />
            <span>Base de Datos</span>
          </button>
          <button
            type="button"
            onClick={onNewTest}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Nueva Evaluación</span>
          </button>
        </div>
      </div>

      {/* Preliminary Screener Notice when quick_20 */}
      {!result.isFormalIQDiagnosis && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5 flex items-start gap-3 print-break-avoid">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-950 leading-relaxed">
            <p className="font-semibold">
              Cribado preliminar (20 láminas) — Sin dictamen formal de CI
            </p>
            <p className="text-amber-900 mt-0.5">
              Los valores de CI y percentil mostrados son únicamente referenciales para tamizaje rápido.
              Para emitir un dictamen formal de Cociente Intelectual con Intervalo de Confianza al 95 %,
              aplique la Escala General completa de 60 láminas (A1–E12).
            </p>
          </div>
        </div>
      )}

      {/* Automatic Firestore Persistence Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        {saveState === 'saving' ? (
          <div className="flex items-center gap-3 text-sm text-slate-700">
            <CloudUpload className="w-5 h-5 text-sky-700 animate-pulse shrink-0" />
            <span>
              Guardando expediente de evaluado, tiempos e informe en Firebase Firestore...
            </span>
          </div>
        ) : saveState === 'saved' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex items-center gap-2.5 text-sm text-slate-800">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>
                Evaluado y sesión guardados automáticamente en Firestore
                {savedDocId && (
                  <span className="ml-2 font-mono text-xs text-slate-500">
                    ID: {savedDocId}
                  </span>
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenDatabase}
              className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              Ver expediente en Base de Datos →
            </button>
          </div>
        ) : saveState === 'error' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex items-start gap-2.5 text-sm text-rose-800">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">No se pudo guardar la captura en Firestore</p>
                {saveError && (
                  <p className="text-xs text-rose-700 mt-0.5 font-mono break-all">
                    {saveError}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void performSave()}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-700 rounded-lg hover:bg-rose-800 cursor-pointer shrink-0"
            >
              Reintentar guardado
            </button>
          </div>
        ) : null}
      </div>

      {/* Primary KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 print-break-avoid">
        <div className="p-5">
          <p className="text-xs text-slate-500">Rango Diagnóstico</p>
          <p className="mt-1.5 text-2xl font-mono tabular-nums font-semibold text-slate-900">
            Rango {result.ravenRank}
          </p>
          <p className="text-xs text-slate-600 mt-0.5">{result.diagnosticLabel}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">
            Percentil ({result.normId === 'adultos_uba' ? 'Adultos' : 'Montevideo'})
          </p>
          <p className="mt-1.5 text-3xl font-mono tabular-nums font-semibold text-sky-700">
            P{result.percentile}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{result.ageGroupLabel}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">
            {result.isFormalIQDiagnosis ? 'CI Formal (μ=100, σ=15)' : 'CI Referencial (Tamizaje)'}
          </p>
          <p className="mt-1.5 text-3xl font-mono tabular-nums font-semibold text-slate-900">
            {result.estimatedIQ}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            {result.isFormalIQDiagnosis
              ? `IC 95%: ${result.iqConfidenceLow}–${result.iqConfidenceHigh}`
              : 'Sin dictamen formal'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Puntaje bruto</p>
          <p className="mt-1.5 text-3xl font-mono tabular-nums font-semibold text-slate-900">
            {result.rawScore}
            <span className="text-base text-slate-400 font-normal">
              /{result.totalItems}
            </span>
          </p>
          {config.mode === 'quick_20' && (
            <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
              Proy. {result.equivalent60Score}/60
            </p>
          )}
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Validez del protocolo</p>
          <div className="mt-2 flex items-center gap-2">
            {result.protocolValidity.level === 'valid' ? (
              <>
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                <span className="text-sm font-semibold text-emerald-800">
                  Protocolo válido
                </span>
              </>
            ) : result.protocolValidity.level === 'caution' ? (
              <>
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                <span className="text-sm font-semibold text-amber-800">
                  Con precaución
                </span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
                <span className="text-sm font-semibold text-rose-800">
                  Cuestionable
                </span>
              </>
            )}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Discrepancia {result.consistencyValid ? `válida (±${tolerance})` : 'fuera de rango'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Tiempo total</p>
          <p className="mt-1.5 text-2xl font-mono tabular-nums font-semibold text-slate-900">
            {formatDurationMs(result.totalDurationMs)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Cronómetro interno
          </p>
        </div>
      </div>

      {/* Gaussian Bell Curve Graphical Result */}
      <GaussianBellCurve
        iq={result.estimatedIQ}
        percentile={result.percentile}
        ravenRank={result.ravenRank}
        diagnosticLabel={result.diagnosticLabel}
        confidenceLow={result.iqConfidenceLow}
        confidenceHigh={result.iqConfidenceHigh}
        isFormalDiagnosis={result.isFormalIQDiagnosis}
      />

      {/* Protocol Reliability Audit + Cross-Norm Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print-break-avoid">
        {/* Card 1: Reliability & Validity Audit */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {result.protocolValidity.level === 'valid' ? (
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : result.protocolValidity.level === 'caution' ? (
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Auditoría de Fiabilidad y Validez del Protocolo
                </h2>
                <p className="text-xs text-slate-500">
                  Control de consistencia, comprensión basal, azar y sesgos de respuesta.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 border-y border-slate-100 text-xs sm:text-sm">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-600">Consistencia inter-series (PS − PE = D)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {result.consistencyValid ? `✓ Válida (±${tolerance})` : '▲ Fuera de tolerancia'}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-600">Comprensión basal (láminas A1–A6)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {result.protocolValidity.baselineA1ToA6Correct}/
                {result.protocolValidity.baselineA1ToA6Total} aciertos
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-600">Sesgo posicional (opción repetida)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {Math.round(result.protocolValidity.repetitionBiasRatio * 100)}%
                {result.protocolValidity.repetitionBiasOption
                  ? ` (opción ${result.protocolValidity.repetitionBiasOption})`
                  : ''}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-600">Latencia mediana / rápidas (&lt;1.5 s)</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {medianSec} · {result.protocolValidity.impulsiveFastCount} rápida(s)
              </span>
            </div>
          </div>

          {result.protocolValidity.flags.length > 0 ? (
            <ul className="space-y-1.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3.5">
              {result.protocolValidity.flags.map((flag, idx) => (
                <li key={idx}>• {flag}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              ✓ Todos los indicadores de validez se mantienen dentro de parámetros clínicos confiables.
            </p>
          )}
        </section>

        {/* Card 2: Cross-Norm Comparison */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Scale className="w-5 h-5 text-sky-700 shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Comparativa Normativa de Baremos
                </h2>
                <p className="text-xs text-slate-500">
                  Contraste directo para {result.equivalent60Score}/60 a los {config.candidateAge} años.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-lg border border-sky-200 bg-sky-50/60 space-y-1.5">
              <p className="text-[11px] font-semibold text-sky-800 uppercase tracking-wide">
                Baremo aplicado
              </p>
              <p className="text-xs font-medium text-slate-900 leading-snug">
                {result.normLabel}
              </p>
              <p className="text-[11px] text-slate-600">Tramo: {result.ageGroupLabel}</p>
              <div className="pt-1 flex items-baseline gap-3 font-mono tabular-nums">
                <span className="text-xl font-semibold text-sky-800">P{result.percentile}</span>
                <span className="text-sm font-semibold text-slate-900">CI {result.estimatedIQ}</span>
              </div>
              <p className="text-xs text-slate-700">
                Rango {result.ravenRank} · {result.diagnosticLabel}
              </p>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-600 uppercase tracking-wide">
                Baremo complementario
              </p>
              <p className="text-xs font-medium text-slate-900 leading-snug">
                {alt.normLabel}
              </p>
              <p className="text-[11px] text-slate-600">Tramo: {alt.ageGroupLabel}</p>
              <div className="pt-1 flex items-baseline gap-3 font-mono tabular-nums">
                <span className="text-xl font-semibold text-slate-800">P{alt.percentile}</span>
                <span className="text-sm font-semibold text-slate-700">CI {alt.estimatedIQ}</span>
              </div>
              <p className="text-xs text-slate-600">
                Rango {alt.ravenRank} · {alt.diagnosticLabel}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Diferencia entre normas:{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {pctDelta >= 0 ? `+${pctDelta}` : pctDelta} pts percentil
            </span>{' '}
            /{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {iqDelta >= 0 ? `+${iqDelta}` : iqDelta} pts CI
            </span>
            . En adultos de 45–65+ años, el baremo estratificado por edad ajusta el descenso
            normativo esperado sin subestimar la capacidad eductiva.
          </p>
        </section>
      </div>

      {/* Full Editable Clinical Narrative Report */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-break-avoid">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-sky-700 shrink-0 no-print" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Informe Psicotécnico Completo
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Redacción clínica integral editable, sincronizada con Firestore y lista para PDF.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => setIsEditingReport((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
            >
              {isEditingReport ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Vista lectura</span>
                </>
              ) : (
                <>
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar redacción</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar TXT</span>
            </button>
            {savedDocId && (
              <button
                type="button"
                disabled={reportSyncState === 'saving'}
                onClick={() => void handleSaveReportEdits()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {reportSyncState === 'saving'
                    ? 'Guardando...'
                    : 'Guardar redacción'}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          {reportSyncState === 'saved' && (
            <p className="text-xs text-emerald-700 font-medium no-print">
              ✓ Redacción e informe actualizados correctamente en Firestore.
            </p>
          )}
          {reportSyncState === 'error' && reportError && (
            <p className="text-xs text-rose-700 font-mono break-all no-print">
              {reportError}
            </p>
          )}

          {isEditingReport && (
            <div className="space-y-4 no-print">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="narrativeReportEditor"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Cuerpo del informe clínico (máximo 8,000 caracteres)
                  </label>
                  <button
                    type="button"
                    onClick={handleResetReport}
                    className="text-xs text-sky-700 hover:underline cursor-pointer"
                  >
                    Restablecer redacción automática
                  </button>
                </div>
                <textarea
                  id="narrativeReportEditor"
                  rows={16}
                  maxLength={8000}
                  value={reportText}
                  onChange={(e) => {
                    setReportText(e.target.value);
                    setReportSyncState('idle');
                  }}
                  className="w-full px-4 py-3 text-sm leading-relaxed text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="notesEditor"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Observaciones breves del examinador (máximo 500 caracteres)
                </label>
                <textarea
                  id="notesEditor"
                  rows={2}
                  maxLength={500}
                  value={notesText}
                  onChange={(e) => {
                    setNotesText(e.target.value);
                    setReportSyncState('idle');
                  }}
                  className="w-full px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
                />
              </div>
            </div>
          )}

          <div className={`space-y-6 ${isEditingReport ? 'hidden print:block' : ''}`}>
            <div className="max-w-4xl border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Indicador</th>
                    <th className="py-2.5 px-4 font-semibold">Resultado Obtenido</th>
                    <th className="py-2.5 px-4 font-semibold">Criterio / Referencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      Puntaje Directo (PD)
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-slate-900">
                      {result.rawScore} / {result.totalItems}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 font-mono text-xs">
                      Desglose por series:{' '}
                      {seriesKeys
                        .map((k) => `${k}(${result.seriesScores[k]})`)
                        .join(', ')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      Discrepancia (PS − PE)
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900">
                      {seriesKeys
                        .map((k) =>
                          result.discrepancies[k] > 0
                            ? `+${result.discrepancies[k]}`
                            : result.discrepancies[k]
                        )
                        .join(', ')}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      Rango esperado: -{tolerance} a +{tolerance} (
                      {result.consistencyValid ? 'Consistente' : 'Inconsistente'})
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">Percentil</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-sky-700">
                      P{result.percentile}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {result.normLabel} · tramo {result.ageGroupLabel}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">Rango / Grado</td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      Grado {result.ravenRank}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {result.diagnosticLabel} ·{' '}
                      {result.isFormalIQDiagnosis
                        ? `CI ${result.estimatedIQ} (IC 95 %: ${result.iqConfidenceLow}–${result.iqConfidenceHigh})`
                        : `Tamizaje orientativo (CI ref. ${result.estimatedIQ})`}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <article className="max-w-4xl space-y-4 text-sm sm:text-[15px] leading-relaxed text-slate-800">
              {reportParagraphs.map((block, index) => {
                const lines = block.split('\n');
                const heading = lines[0];
                const rest = lines.slice(1);
                return (
                  <div key={index} className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-slate-900 tracking-tight">
                      {heading}
                    </h3>
                    {rest.map((line, lineIdx) => (
                      <p key={lineIdx} className="text-slate-700">
                        {line}
                      </p>
                    ))}
                  </div>
                );
              })}
            </article>
          </div>
        </div>
      </section>

      {/* Official Discrepancy Verification Table (PS - PE = D) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-break-avoid">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Análisis de consistencia por Tabla de Discrepancia (PS − PE = D)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tolerancia clínica oficial: cada serie debe mantenerse dentro de −{tolerance} a +{tolerance}.
            </p>
          </div>
          {config.mode === 'quick_20' && (
            <span className="text-xs font-mono text-slate-600">
              Equivalente escala 60: {result.equivalent60Score}/60
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-2.5 px-6 font-medium">Serie</th>
                <th className="py-2.5 px-4 font-medium text-right">
                  PS (Obtenido)
                </th>
                <th className="py-2.5 px-4 font-medium text-right">
                  PE (Esperado)
                </th>
                <th className="py-2.5 px-4 font-medium text-right">
                  Discrepancia (D)
                </th>
                <th className="py-2.5 px-6 font-medium">Rendimiento visual</th>
                <th className="py-2.5 px-6 font-medium">Validación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {seriesKeys.map((key) => {
                const ps = result.seriesScores[key];
                const pe = result.expectedSeriesScores[key];
                const d = result.discrepancies[key];
                const inRange = Math.abs(d) <= tolerance;
                const pct = Math.round((ps / maxPerSeries) * 100);
                return (
                  <tr key={key}>
                    <td className="py-3 px-6 font-semibold text-slate-900">
                      Serie {key}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-900">
                      {ps}/{maxPerSeries}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-600">
                      {pe}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right font-semibold text-slate-900">
                      {d > 0 ? `+${d}` : d}
                    </td>
                    <td className="py-3 px-6 w-48">
                      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
                        <div
                          className="h-full bg-sky-600 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-6 text-xs">
                      {inRange ? (
                        <span className="font-medium text-emerald-700">
                          ✓ En rango
                        </span>
                      ) : (
                        <span className="font-medium text-amber-700">
                          ▲ Fuera de tolerancia
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Captured Selections Audit Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Registro detallado de selecciones capturadas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparación contra la Clave Oficial de Calificación y tiempo por lámina.
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-slate-500">
            {result.selections.length} láminas
          </span>
        </div>

        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 sticky top-0">
              <tr>
                <th className="py-2.5 px-4 font-medium">#</th>
                <th className="py-2.5 px-4 font-medium">Lámina</th>
                <th className="py-2.5 px-4 font-medium">Serie</th>
                <th className="py-2.5 px-4 font-medium text-right">Elegida</th>
                <th className="py-2.5 px-4 font-medium text-right">Clave</th>
                <th className="py-2.5 px-4 font-medium">Resultado</th>
                <th className="py-2.5 px-4 font-medium text-right">Latencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {result.selections.map((sel) => (
                <tr key={sel.itemId} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-mono tabular-nums text-xs text-slate-500">
                    {sel.itemNumber}
                  </td>
                  <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900">
                    {sel.itemId}
                  </td>
                  <td className="py-2 px-4 text-xs text-slate-700">
                    Serie {sel.series}
                  </td>
                  <td className="py-2 px-4 font-mono tabular-nums text-xs text-right text-slate-900">
                    {sel.selectedOption === 0 ? 'Omitida' : sel.selectedOption}
                  </td>
                  <td className="py-2 px-4 font-mono tabular-nums text-xs text-right text-slate-600">
                    {sel.correctOption}
                  </td>
                  <td className="py-2 px-4 text-xs">
                    {sel.isCorrect ? (
                      <span className="font-medium text-emerald-700">✓ Acierto</span>
                    ) : (
                      <span className="font-medium text-rose-700">✕ Error</span>
                    )}
                  </td>
                  <td className="py-2 px-4 font-mono tabular-nums text-xs text-right text-slate-600">
                    {(sel.responseTimeMs / 1000).toFixed(1)} s
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

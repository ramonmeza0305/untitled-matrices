import { generateRavenNarrativeReport } from './narrativeReport';
import {
  CalculatedTestResult,
  ItemSelection,
  MatrixItem,
  NormComparisonSummary,
  NormStandardId,
  ProtocolValidityAudit,
  ProtocolValidityLevel,
  RavenRank,
  SeriesKey,
  SeriesScores,
  SessionConfig,
  TestMode,
  TestSessionRecord,
} from '../types/raven';

/**
 * TABLA DE DISCREPANCIA (Raven_Calificacion_4be11c67.pdf - Página 2)
 * Puntajes Equivalentes (PE) por serie para cada puntaje total de referencia.
 * Tolerancia aceptable: PS - PE = D en el rango [-2, +2].
 */
export interface DiscrepancyRow {
  total: number;
  expected: SeriesScores;
}

export const DISCREPANCY_TABLE: DiscrepancyRow[] = [
  { total: 10, expected: { A: 6, B: 2, C: 1, D: 1, E: 0 } },
  { total: 15, expected: { A: 8, B: 4, C: 2, D: 1, E: 0 } },
  { total: 20, expected: { A: 9, B: 6, C: 3, D: 2, E: 0 } },
  { total: 25, expected: { A: 10, B: 7, C: 4, D: 3, E: 1 } },
  { total: 30, expected: { A: 10, B: 8, C: 7, D: 4, E: 2 } },
  { total: 35, expected: { A: 10, B: 8, C: 8, D: 7, E: 3 } },
  { total: 40, expected: { A: 10, B: 9, C: 8, D: 9, E: 4 } },
  { total: 45, expected: { A: 11, B: 10, C: 10, D: 9, E: 5 } },
  { total: 50, expected: { A: 12, B: 11, C: 10, D: 10, E: 7 } },
  { total: 55, expected: { A: 12, B: 11, C: 11, D: 11, E: 10 } },
];

export interface NormColumn {
  label: string;
  minAge: number;
  maxAge: number;
  // Array of [percentile, rawScore] sorted ascending by percentile
  points: [number, number][];
}

export type MontevideoNormColumn = NormColumn;

export const NORM_OPTIONS: {
  id: NormStandardId;
  shortLabel: string;
  label: string;
  description: string;
}[] = [
  {
    id: 'adultos_uba',
    shortLabel: 'Adultos por Edad (20–65+)',
    label: 'Baremo Adulto Estratificado por Edad (15–65+ años · UBA/UAI)',
    description:
      'Baremos empíricos por tramos etarios (15–19, 20–24, 25–34, 35–44, 45–54 y 55–65+ años; Pérez, UBA/UAI). Evita sesgo contra adultos de 45–65+ años.',
  },
  {
    id: 'montevideo_v7',
    shortLabel: 'Montevideo · Tabla VII',
    label: 'Tabla VII — Baremo de Montevideo',
    description:
      'Baremo clásico del cuadernillo (12 a 22–65+ años con corte único desde los 22 años).',
  },
];

export function getNormLabel(normId: NormStandardId): string {
  return (
    NORM_OPTIONS.find((opt) => opt.id === normId)?.label ??
    NORM_OPTIONS[0].label
  );
}

/**
 * BAREMO ADULTO ESTRATIFICADO POR EDAD (15–65+ AÑOS)
 * Fuente empírica: Marcelo Antonio Pérez (UBA / UAI, Acta Académica) —
 * Baremos P5, P10, P25, P50, P75, P90, P95 para Escala General (60 láminas).
 * Nodos [1, p5-6] y [99, min(60, p95+3)] sirven únicamente como anclaje suave de colas
 * para interpolación continua en el rango [1, 99]; los percentiles mostrados en tabla
 * metodológica corresponden estrictamente a los valores empíricos P5–P95.
 */
export const ADULT_UBA_NORMS: NormColumn[] = [
  {
    label: '15–19 años',
    minAge: 15,
    maxAge: 19,
    points: [
      [1, 25],
      [5, 31],
      [10, 35],
      [25, 41],
      [50, 45],
      [75, 49],
      [90, 53],
      [95, 56],
      [99, 59],
    ],
  },
  {
    label: '20–24 años',
    minAge: 20,
    maxAge: 24,
    points: [
      [1, 27],
      [5, 33],
      [10, 36],
      [25, 43],
      [50, 47],
      [75, 52],
      [90, 54],
      [95, 56],
      [99, 59],
    ],
  },
  {
    label: '25–34 años',
    minAge: 25,
    maxAge: 34,
    points: [
      [1, 29],
      [5, 35],
      [10, 40],
      [25, 45],
      [50, 49],
      [75, 52],
      [90, 55],
      [95, 57],
      [99, 60],
    ],
  },
  {
    label: '35–44 años',
    minAge: 35,
    maxAge: 44,
    points: [
      [1, 26],
      [5, 32],
      [10, 37],
      [25, 44],
      [50, 48],
      [75, 52],
      [90, 53],
      [95, 56],
      [99, 59],
    ],
  },
  {
    label: '45–54 años',
    minAge: 45,
    maxAge: 54,
    points: [
      [1, 24],
      [5, 30],
      [10, 35],
      [25, 41],
      [50, 47],
      [75, 50],
      [90, 53],
      [95, 56],
      [99, 59],
    ],
  },
  {
    label: '55–65+ años',
    minAge: 55,
    maxAge: 99,
    points: [
      [1, 19],
      [5, 25],
      [10, 27],
      [25, 35],
      [50, 44],
      [75, 50],
      [90, 53],
      [95, 55],
      [99, 58],
    ],
  },
];

/**
 * TABLA VII - BAREMO DE MONTEVIDEO – ADOLESCENTES Y ADULTOS
 * Fuente: Raven_Calificacion_4be11c67.pdf (Página 3)
 */
export const MONTEVIDEO_NORMS: NormColumn[] = [
  {
    label: '12 años',
    minAge: 6,
    maxAge: 12,
    points: [
      [1, 14],
      [10, 24],
      [25, 33],
      [50, 39],
      [75, 43],
      [90, 47],
      [99, 53],
    ],
  },
  {
    label: '13–14 años',
    minAge: 13,
    maxAge: 14,
    points: [
      [1, 17],
      [10, 27],
      [25, 34],
      [50, 40],
      [75, 45],
      [90, 49],
      [99, 54],
    ],
  },
  {
    label: '15–16 años',
    minAge: 15,
    maxAge: 16,
    points: [
      [1, 19],
      [10, 29],
      [25, 35],
      [50, 41],
      [75, 46],
      [90, 50],
      [99, 55],
    ],
  },
  {
    label: '17 años',
    minAge: 17,
    maxAge: 17,
    points: [
      [1, 28],
      [10, 35],
      [25, 39],
      [50, 45],
      [75, 49],
      [90, 52],
      [99, 56],
    ],
  },
  {
    label: '18 años',
    minAge: 18,
    maxAge: 18,
    points: [
      [1, 29],
      [10, 36],
      [25, 42],
      [50, 46],
      [75, 50],
      [90, 53],
      [99, 57],
    ],
  },
  {
    label: '19 años',
    minAge: 19,
    maxAge: 19,
    points: [
      [1, 30],
      [10, 37],
      [25, 42],
      [50, 47],
      [75, 51],
      [90, 54],
      [99, 57],
    ],
  },
  {
    label: '20–21 años',
    minAge: 20,
    maxAge: 21,
    points: [
      [1, 30],
      [10, 37],
      [25, 43],
      [50, 47],
      [75, 51],
      [90, 54],
      [99, 58],
    ],
  },
  {
    label: '22–65+ años',
    minAge: 22,
    maxAge: 99,
    points: [
      [1, 31],
      [10, 38],
      [25, 44],
      [50, 48],
      [75, 52],
      [90, 55],
      [95, 58],
      [99, 59],
    ],
  },
];

export function getMontevideoColumn(age: number): NormColumn {
  const clamped = Math.max(6, Math.min(99, Math.round(age)));
  return (
    MONTEVIDEO_NORMS.find(
      (col) => clamped >= col.minAge && clamped <= col.maxAge
    ) ?? MONTEVIDEO_NORMS[MONTEVIDEO_NORMS.length - 1]
  );
}

export function getNormColumn(
  age: number,
  normId: NormStandardId
): { column: NormColumn; ageGroupLabel: string } {
  const clamped = Math.max(6, Math.min(99, Math.round(age)));
  if (normId === 'adultos_uba') {
    if (clamped < 15) {
      const mCol = getMontevideoColumn(clamped);
      return {
        column: mCol,
        ageGroupLabel: `${mCol.label} (ref. Montevideo)`,
      };
    }
    const aCol =
      ADULT_UBA_NORMS.find(
        (col) => clamped >= col.minAge && clamped <= col.maxAge
      ) ?? ADULT_UBA_NORMS[ADULT_UBA_NORMS.length - 1];
    return { column: aCol, ageGroupLabel: aCol.label };
  }

  const mCol = getMontevideoColumn(clamped);
  return { column: mCol, ageGroupLabel: mCol.label };
}

function interpolatePercentileFromColumn(
  equivalent60Score: number,
  col: NormColumn
): number {
  const pts = col.points;

  if (equivalent60Score <= pts[0][1]) {
    return 1;
  }
  if (equivalent60Score >= pts[pts.length - 1][1]) {
    return 99;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const [pLow, sLow] = pts[i];
    const [pHigh, sHigh] = pts[i + 1];
    if (equivalent60Score >= sLow && equivalent60Score <= sHigh) {
      if (sHigh === sLow) {
        return pHigh;
      }
      const ratio = (equivalent60Score - sLow) / (sHigh - sLow);
      const interpolated = Math.round(pLow + ratio * (pHigh - pLow));
      return Math.max(1, Math.min(99, interpolated));
    }
  }

  return 50;
}

export function lookupNormPercentile(
  equivalent60Score: number,
  age: number,
  normId: NormStandardId
): { percentile: number; ageGroupLabel: string } {
  const { column, ageGroupLabel } = getNormColumn(age, normId);
  return {
    percentile: interpolatePercentileFromColumn(equivalent60Score, column),
    ageGroupLabel,
  };
}

/**
 * Alias retrocompatible para la Tabla VII (Baremo de Montevideo).
 */
export function lookupMontevideoPercentile(
  equivalent60Score: number,
  age: number
): { percentile: number; ageGroupLabel: string } {
  return lookupNormPercentile(equivalent60Score, age, 'montevideo_v7');
}

/**
 * Inversa de la distribución normal estándar (Acklam approximation)
 * para convertir el Percentil a CI de desviación (μ=100, σ=15).
 */
function inverseNormalCdf(p: number): number {
  const clamped = Math.max(0.005, Math.min(0.995, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (clamped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= pHigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) *
        q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return (
    -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

export function computeIQFromPercentile(percentile: number): number {
  const z = inverseNormalCdf(percentile / 100);
  return Math.max(55, Math.min(155, Math.round(100 + z * 15)));
}

/**
 * Intervalo de Confianza al 95% basado en Error Estándar de Medida (SEM = σ * √(1 − r_xx)).
 * Para Escala General (60 láminas, r ≈ 0.90): SEM ≈ 4.74 → 1.96 × SEM ≈ ±9 pts de CI.
 * Para cribado de 20 láminas: margen ampliado ±15 pts únicamente orientativo.
 */
export function computeConfidenceBand(
  estimatedIQ: number,
  mode: TestMode
): { iqSemMargin: number; iqConfidenceLow: number; iqConfidenceHigh: number } {
  const iqSemMargin = mode === 'full_60' ? 9 : 15;
  return {
    iqSemMargin,
    iqConfidenceLow: Math.max(55, estimatedIQ - iqSemMargin),
    iqConfidenceHigh: Math.min(155, estimatedIQ + iqSemMargin),
  };
}

/**
 * TABLA DE DIAGNÓSTICO DE CAPACIDAD INTELECTUAL (Página 3)
 */
export function getRavenDiagnosis(percentile: number): {
  ravenRank: RavenRank;
  diagnosticLabel: string;
  classification: string;
} {
  let ravenRank: RavenRank;
  let diagnosticLabel: string;

  if (percentile >= 95) {
    ravenRank = 'I';
    diagnosticLabel = 'Superior';
  } else if (percentile >= 90) {
    ravenRank = 'II +';
    diagnosticLabel = 'Superior al Término Medio';
  } else if (percentile >= 75) {
    ravenRank = 'II';
    diagnosticLabel = 'Superior al Término Medio';
  } else if (percentile > 50) {
    ravenRank = 'III +';
    diagnosticLabel = 'Término Medio';
  } else if (percentile === 50) {
    ravenRank = 'III';
    diagnosticLabel = 'Término Medio';
  } else if (percentile >= 26) {
    ravenRank = 'III -';
    diagnosticLabel = 'Término Medio';
  } else if (percentile >= 11) {
    ravenRank = 'IV +';
    diagnosticLabel = 'Inferior al Término Medio';
  } else if (percentile >= 6) {
    ravenRank = 'IV';
    diagnosticLabel = 'Inferior al Término Medio';
  } else {
    ravenRank = 'V';
    diagnosticLabel = 'Deficiente';
  }

  return {
    ravenRank,
    diagnosticLabel,
    classification: `Rango ${ravenRank} · ${diagnosticLabel}`,
  };
}

/**
 * Calcula el Puntaje Equivalente (PE) por serie usando la Tabla de Discrepancia oficial.
 */
export function computeExpectedSeriesFromTable(
  equivalent60Score: number,
  mode: TestMode
): SeriesScores {
  const fullNodes: DiscrepancyRow[] = [
    { total: 0, expected: { A: 0, B: 0, C: 0, D: 0, E: 0 } },
    ...DISCREPANCY_TABLE,
    { total: 60, expected: { A: 12, B: 12, C: 12, D: 12, E: 12 } },
  ];

  const clamped = Math.max(0, Math.min(60, equivalent60Score));
  let pe60: SeriesScores = { A: 12, B: 12, C: 12, D: 12, E: 12 };

  for (let i = 0; i < fullNodes.length - 1; i++) {
    const low = fullNodes[i];
    const high = fullNodes[i + 1];
    if (clamped >= low.total && clamped <= high.total) {
      const ratio =
        high.total === low.total
          ? 0
          : (clamped - low.total) / (high.total - low.total);
      pe60 = {
        A: Math.round(low.expected.A + ratio * (high.expected.A - low.expected.A)),
        B: Math.round(low.expected.B + ratio * (high.expected.B - low.expected.B)),
        C: Math.round(low.expected.C + ratio * (high.expected.C - low.expected.C)),
        D: Math.round(low.expected.D + ratio * (high.expected.D - low.expected.D)),
        E: Math.round(low.expected.E + ratio * (high.expected.E - low.expected.E)),
      };
      break;
    }
  }

  if (mode === 'full_60') {
    return pe60;
  }

  return {
    A: Math.round(pe60.A / 3),
    B: Math.round(pe60.B / 3),
    C: Math.round(pe60.C / 3),
    D: Math.round(pe60.D / 3),
    E: Math.round(pe60.E / 3),
  };
}

export function computeProtocolValidity(
  selections: ItemSelection[],
  discrepancies: SeriesScores,
  mode: TestMode,
  totalDurationMs: number
): ProtocolValidityAudit {
  const keys: SeriesKey[] = ['A', 'B', 'C', 'D', 'E'];
  const tolerance = mode === 'full_60' ? 2 : 1;
  const discrepantSeries = keys.filter(
    (k) => Math.abs(discrepancies[k]) > tolerance
  );
  const discrepancyValid = discrepantSeries.length === 0;

  const answered = selections.filter((s) => s.selectedOption > 0);
  const omittedCount = Math.max(0, selections.length - answered.length);

  const baselineItems = selections.filter((s) => {
    if (s.series !== 'A') return false;
    const idxNum = parseInt(s.itemId.slice(1), 10);
    return Number.isFinite(idxNum) && idxNum >= 1 && idxNum <= 6;
  });
  const baselineA1ToA6Total = baselineItems.length;
  const baselineA1ToA6Correct = baselineItems.filter((s) => s.isCorrect).length;

  const optionCounts = new Map<number, number>();
  for (const s of answered) {
    optionCounts.set(
      s.selectedOption,
      (optionCounts.get(s.selectedOption) ?? 0) + 1
    );
  }
  let repetitionBiasOption: number | null = null;
  let maxOptionFreq = 0;
  optionCounts.forEach((count, option) => {
    if (count > maxOptionFreq) {
      maxOptionFreq = count;
      repetitionBiasOption = option;
    }
  });
  const repetitionBiasRatio =
    answered.length > 0 ? maxOptionFreq / answered.length : 0;

  const timings = answered
    .map((s) => s.responseTimeMs)
    .filter((ms) => ms > 0)
    .sort((a, b) => a - b);
  const medianResponseMs =
    timings.length === 0
      ? 0
      : timings.length % 2 === 1
      ? timings[Math.floor(timings.length / 2)]
      : Math.round(
          (timings[timings.length / 2 - 1] + timings[timings.length / 2]) / 2
        );
  const impulsiveFastCount = answered.filter(
    (s) => s.responseTimeMs > 0 && s.responseTimeMs < 1500
  ).length;

  const flags: string[] = [];

  if (!discrepancyValid) {
    flags.push(
      `Discrepancia PS − PE fuera de tolerancia (±${tolerance}) en ${discrepantSeries
        .map((s) => `Serie ${s}`)
        .join(', ')}.`
    );
  }

  if (
    mode === 'full_60' &&
    baselineA1ToA6Total === 6 &&
    baselineA1ToA6Correct <= 3
  ) {
    flags.push(
      `Bajo acierto en láminas basales A1–A6 (${baselineA1ToA6Correct}/6); verificar comprensión inicial de la consigna.`
    );
  } else if (
    mode === 'quick_20' &&
    baselineA1ToA6Total > 0 &&
    baselineA1ToA6Correct === 0
  ) {
    flags.push(
      `Sin aciertos en reactivos introductorios de Serie A (${baselineA1ToA6Correct}/${baselineA1ToA6Total}); verificar comprensión de la consigna.`
    );
  }

  if (
    answered.length >= 10 &&
    repetitionBiasRatio >= 0.55 &&
    repetitionBiasOption !== null
  ) {
    flags.push(
      `Sesgo posicional severo: ${Math.round(
        repetitionBiasRatio * 100
      )}% de las respuestas eligieron la opción ${repetitionBiasOption}.`
    );
  }

  if (totalDurationMs > 0 && answered.length >= 10) {
    if (medianResponseMs > 0 && medianResponseMs < 2500) {
      flags.push(
        `Ejecución extremadamente rápida (mediana ${(
          medianResponseMs / 1000
        ).toFixed(1)} s/lámina); posible respuesta impulsiva o al azar.`
      );
    } else if (impulsiveFastCount >= Math.ceil(answered.length * 0.3)) {
      flags.push(
        `${impulsiveFastCount} láminas respondidas en menos de 1.5 s; revisar atención sostenida.`
      );
    }
  }

  if (selections.length > 0 && omittedCount > Math.ceil(selections.length * 0.15)) {
    flags.push(
      `${omittedCount} reactivo(s) omitido(s) sin selección marcada.`
    );
  }

  let level: ProtocolValidityLevel = 'valid';
  if (
    flags.length >= 2 ||
    (answered.length >= 10 && repetitionBiasRatio >= 0.65) ||
    (totalDurationMs > 0 &&
      answered.length >= 10 &&
      medianResponseMs > 0 &&
      medianResponseMs < 2000 &&
      !discrepancyValid)
  ) {
    level = 'questionable';
  } else if (flags.length === 1) {
    level = 'caution';
  }

  return {
    level,
    discrepancyValid,
    baselineA1ToA6Correct,
    baselineA1ToA6Total,
    repetitionBiasOption,
    repetitionBiasRatio,
    impulsiveFastCount,
    medianResponseMs,
    omittedCount,
    flags,
  };
}

export function buildAlternativeNormComparison(
  equivalent60Score: number,
  age: number,
  primaryNormId: NormStandardId
): NormComparisonSummary {
  const altNormId: NormStandardId =
    primaryNormId === 'adultos_uba' ? 'montevideo_v7' : 'adultos_uba';
  const { percentile, ageGroupLabel } = lookupNormPercentile(
    equivalent60Score,
    age,
    altNormId
  );
  const estimatedIQ = computeIQFromPercentile(percentile);
  const { ravenRank, diagnosticLabel } = getRavenDiagnosis(percentile);
  return {
    normId: altNormId,
    normLabel: getNormLabel(altNormId),
    ageGroupLabel,
    percentile,
    estimatedIQ,
    ravenRank,
    diagnosticLabel,
  };
}

export function reconstructSessionAudit(session: TestSessionRecord): {
  normId: NormStandardId;
  normLabel: string;
  ageGroupLabel: string;
  isFormalIQDiagnosis: boolean;
  iqSemMargin: number;
  iqConfidenceLow: number;
  iqConfidenceHigh: number;
  equivalent60Score: number;
  expectedSeriesScores: SeriesScores;
  discrepancies: SeriesScores;
  protocolValidity: ProtocolValidityAudit;
  alternativeNormComparison: NormComparisonSummary;
} {
  const normId: NormStandardId = session.normId ?? 'montevideo_v7';
  const normLabel = getNormLabel(normId);
  const { ageGroupLabel } = getNormColumn(session.candidateAge, normId);
  const equivalent60Score =
    session.mode === 'full_60'
      ? session.rawScore
      : Math.round((session.rawScore / Math.max(1, session.totalItems)) * 60);
  const expectedSeriesScores = computeExpectedSeriesFromTable(
    equivalent60Score,
    session.mode
  );
  const discrepancies: SeriesScores = {
    A: session.seriesScores.A - expectedSeriesScores.A,
    B: session.seriesScores.B - expectedSeriesScores.B,
    C: session.seriesScores.C - expectedSeriesScores.C,
    D: session.seriesScores.D - expectedSeriesScores.D,
    E: session.seriesScores.E - expectedSeriesScores.E,
  };
  const { iqSemMargin, iqConfidenceLow, iqConfidenceHigh } =
    computeConfidenceBand(session.estimatedIQ, session.mode);
  const protocolValidity = computeProtocolValidity(
    session.selections,
    discrepancies,
    session.mode,
    session.totalDurationMs
  );
  const alternativeNormComparison = buildAlternativeNormComparison(
    equivalent60Score,
    session.candidateAge,
    normId
  );

  return {
    normId,
    normLabel,
    ageGroupLabel,
    isFormalIQDiagnosis: session.mode === 'full_60',
    iqSemMargin,
    iqConfidenceLow,
    iqConfidenceHigh,
    equivalent60Score,
    expectedSeriesScores,
    discrepancies,
    protocolValidity,
    alternativeNormComparison,
  };
}

export function calculateRavenResult(
  items: MatrixItem[],
  answers: Record<string, number>,
  latenciesMs: Record<string, number>,
  config: SessionConfig,
  totalDurationMs: number
): CalculatedTestResult {
  const { candidateAge: age, mode, normId } = config;
  const seriesScores: SeriesScores = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  const selections: ItemSelection[] = [];
  let rawScore = 0;

  items.forEach((item, index) => {
    const selectedOption = answers[item.id] ?? 0;
    const isCorrect = selectedOption === item.correctOption;
    if (isCorrect) {
      rawScore++;
      seriesScores[item.series]++;
    }
    selections.push({
      itemId: item.id,
      series: item.series,
      itemNumber: index + 1,
      selectedOption,
      correctOption: item.correctOption,
      isCorrect,
      responseTimeMs: Math.max(
        0,
        Math.min(3600000, Math.round(latenciesMs[item.id] ?? 0))
      ),
    });
  });

  const totalItems = items.length;
  const equivalent60Score =
    mode === 'full_60' ? rawScore : Math.round((rawScore / totalItems) * 60);

  const { percentile, ageGroupLabel } = lookupNormPercentile(
    equivalent60Score,
    age,
    normId
  );
  const estimatedIQ = computeIQFromPercentile(percentile);
  const { iqSemMargin, iqConfidenceLow, iqConfidenceHigh } =
    computeConfidenceBand(estimatedIQ, mode);
  const { ravenRank, diagnosticLabel, classification } =
    getRavenDiagnosis(percentile);

  const expectedSeriesScores = computeExpectedSeriesFromTable(
    equivalent60Score,
    mode
  );

  const discrepancies: SeriesScores = {
    A: seriesScores.A - expectedSeriesScores.A,
    B: seriesScores.B - expectedSeriesScores.B,
    C: seriesScores.C - expectedSeriesScores.C,
    D: seriesScores.D - expectedSeriesScores.D,
    E: seriesScores.E - expectedSeriesScores.E,
  };

  const sanitizedDuration = Math.max(
    0,
    Math.min(86400000, Math.round(totalDurationMs))
  );
  const protocolValidity = computeProtocolValidity(
    selections,
    discrepancies,
    mode,
    sanitizedDuration
  );
  const alternativeNormComparison = buildAlternativeNormComparison(
    equivalent60Score,
    age,
    normId
  );

  const partialResult: Omit<CalculatedTestResult, 'narrativeReport'> = {
    rawScore,
    totalItems,
    equivalent60Score,
    normId,
    normLabel: getNormLabel(normId),
    isFormalIQDiagnosis: mode === 'full_60',
    estimatedIQ,
    iqSemMargin,
    iqConfidenceLow,
    iqConfidenceHigh,
    percentile,
    ravenRank,
    diagnosticLabel,
    classification,
    ageGroupLabel,
    consistencyValid: protocolValidity.discrepancyValid,
    seriesScores,
    expectedSeriesScores,
    discrepancies,
    protocolValidity,
    alternativeNormComparison,
    totalDurationMs: sanitizedDuration,
    selections,
  };

  const narrativeReport = generateRavenNarrativeReport(config, partialResult);

  return {
    ...partialResult,
    narrativeReport,
  };
}

export function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export type SeriesKey = 'A' | 'B' | 'C' | 'D' | 'E';

export type TestMode = 'full_60' | 'quick_20';

export type NormStandardId = 'adultos_uba' | 'montevideo_v7';

export type EvaluationPurpose = 'clinico' | 'educativo' | 'laboral';

export type AppView = 'setup' | 'testing' | 'results' | 'database' | 'methodology';

export type RavenRank =
  | 'I'
  | 'II +'
  | 'II'
  | 'III +'
  | 'III'
  | 'III -'
  | 'IV +'
  | 'IV'
  | 'V';

export type ProtocolValidityLevel = 'valid' | 'caution' | 'questionable';

export interface MatrixItem {
  id: string; // e.g., "A01" .. "E12"
  series: SeriesKey;
  seriesIndex: number; // 1..12
  globalIndex: number; // 1..60
  imageUrl: string; // /assets/plates/A01.jpg .. E12.jpg
  optionCount: 6 | 8; // 6 for Series A-B, 8 for Series C-E
  correctOption: number; // Official Clave de Calificación (1..6 or 1..8)
}

export interface ItemSelection {
  itemId: string;
  series: SeriesKey;
  itemNumber: number; // 1..60 or 1..20 sequential index in session
  selectedOption: number; // 0 if omitted, 1..8 otherwise
  correctOption: number;
  isCorrect: boolean;
  responseTimeMs: number;
  timedOut?: boolean;
}

export interface SeriesScores {
  A: number;
  B: number;
  C: number;
  D: number;
  E: number;
}

export interface SessionConfig {
  candidateName: string;
  candidateAge: number;
  educationLevel?: string;
  evaluationPurpose?: EvaluationPurpose;
  mode: TestMode;
  normId: NormStandardId;
  evaluatorNotes: string;
}

export interface ProtocolValidityAudit {
  level: ProtocolValidityLevel;
  discrepancyValid: boolean;
  baselineA1ToA6Correct: number;
  baselineA1ToA6Total: number;
  repetitionBiasOption: number | null;
  repetitionBiasRatio: number;
  impulsiveFastCount: number;
  medianResponseMs: number;
  omittedCount: number;
  flags: string[];
}

export interface NormComparisonSummary {
  normId: NormStandardId;
  normLabel: string;
  ageGroupLabel: string;
  percentile: number;
  estimatedIQ: number;
  ravenRank: RavenRank;
  diagnosticLabel: string;
}

export interface CalculatedTestResult {
  rawScore: number;
  totalItems: number;
  equivalent60Score: number;
  normId: NormStandardId;
  normLabel: string;
  isFormalIQDiagnosis: boolean;
  estimatedIQ: number;
  iqSemMargin: number;
  iqConfidenceLow: number;
  iqConfidenceHigh: number;
  percentile: number;
  ravenRank: RavenRank;
  diagnosticLabel: string;
  classification: string;
  ageGroupLabel: string;
  consistencyValid: boolean;
  seriesScores: SeriesScores;
  expectedSeriesScores: SeriesScores;
  discrepancies: SeriesScores;
  protocolValidity: ProtocolValidityAudit;
  alternativeNormComparison: NormComparisonSummary;
  totalDurationMs: number;
  narrativeReport: string;
  selections: ItemSelection[];
}

export interface ExamineeRecord {
  id: string;
  userId: string;
  normalizedKey: string;
  candidateName: string;
  candidateAge: number;
  sessionsCount: number;
  lastEstimatedIQ: number;
  lastPercentile: number;
  lastClassification: string;
  lastSessionId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TestSessionRecord {
  id: string;
  userId: string;
  examineeId?: string;
  candidateName: string;
  candidateAge: number;
  educationLevel?: string;
  evaluationPurpose?: EvaluationPurpose;
  evaluatorNotes: string;
  narrativeReport?: string;
  mode: TestMode;
  normId?: NormStandardId;
  status: 'completed';
  rawScore: number;
  totalItems: number;
  estimatedIQ: number;
  percentile: number;
  classification: string;
  consistencyValid: boolean;
  seriesScores: SeriesScores;
  totalDurationMs: number;
  selections: ItemSelection[];
  createdAtMs: number;
  updatedAtMs?: number;
}

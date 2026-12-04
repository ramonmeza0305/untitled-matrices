import { useMemo } from 'react';
import { RavenRank } from '../types/raven';

interface GaussianBellCurveProps {
  iq: number;
  percentile: number;
  ravenRank?: RavenRank | string;
  diagnosticLabel?: string;
  confidenceLow?: number;
  confidenceHigh?: number;
  isFormalDiagnosis?: boolean;
  compact?: boolean;
}

const MEAN = 100;
const SD = 15;
const MIN_IQ = 55;
const MAX_IQ = 145;

function normalPdf(x: number): number {
  const z = (x - MEAN) / SD;
  return Math.exp(-0.5 * z * z) / (SD * Math.sqrt(2 * Math.PI));
}

const RANK_ZONES: {
  id: string;
  label: string;
  shortLabel: string;
  fromIQ: number;
  toIQ: number;
  fill: string;
  textColor: string;
  rangeText: string;
}[] = [
  {
    id: 'V',
    label: 'Rango V · Deficiente',
    shortLabel: 'V',
    fromIQ: 55,
    toIQ: 75,
    fill: 'rgba(225, 29, 72, 0.08)',
    textColor: '#9f1239',
    rangeText: '≤ P5',
  },
  {
    id: 'IV',
    label: 'Rango IV · Inferior al Término Medio',
    shortLabel: 'IV',
    fromIQ: 75,
    toIQ: 90,
    fill: 'rgba(217, 119, 6, 0.08)',
    textColor: '#92400e',
    rangeText: 'P6–P24',
  },
  {
    id: 'III',
    label: 'Rango III · Término Medio',
    shortLabel: 'III',
    fromIQ: 90,
    toIQ: 110,
    fill: 'rgba(100, 116, 139, 0.07)',
    textColor: '#334155',
    rangeText: 'P25–P74',
  },
  {
    id: 'II',
    label: 'Rango II · Superior al Término Medio',
    shortLabel: 'II',
    fromIQ: 110,
    toIQ: 125,
    fill: 'rgba(2, 132, 199, 0.09)',
    textColor: '#075985',
    rangeText: 'P75–P94',
  },
  {
    id: 'I',
    label: 'Rango I · Superior',
    shortLabel: 'I',
    fromIQ: 125,
    toIQ: 145,
    fill: 'rgba(5, 150, 105, 0.11)',
    textColor: '#065f46',
    rangeText: '≥ P95',
  },
];

export function GaussianBellCurve({
  iq,
  percentile,
  ravenRank,
  diagnosticLabel,
  confidenceLow,
  confidenceHigh,
  isFormalDiagnosis = true,
  compact = false,
}: GaussianBellCurveProps) {
  const width = 880;
  const height = compact ? 300 : 340;
  const padLeft = 42;
  const padRight = 42;
  const padTop = compact ? 52 : 60;
  const padBottom = 64;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const clampedIQ = Math.max(MIN_IQ, Math.min(MAX_IQ, iq));
  const peakPdf = normalPdf(MEAN);

  const mapX = (x: number) =>
    padLeft + ((x - MIN_IQ) / (MAX_IQ - MIN_IQ)) * plotW;
  const mapY = (pdfVal: number) =>
    padTop + plotH - (pdfVal / peakPdf) * (plotH - 8);

  const baselineY = padTop + plotH;

  const { fullCurvePath, fullAreaPath, candidateAreaPath, candidateX, candidateY } =
    useMemo(() => {
      const steps = 180;
      const pts: [number, number][] = [];
      for (let i = 0; i <= steps; i++) {
        const val = MIN_IQ + (i / steps) * (MAX_IQ - MIN_IQ);
        pts.push([mapX(val), mapY(normalPdf(val))]);
      }

      const curveD = pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0].toFixed(2)} ${p[1].toFixed(2)}`)
        .join(' ');

      const fullAreaD = `${curveD} L ${mapX(MAX_IQ).toFixed(2)} ${baselineY.toFixed(
        2
      )} L ${mapX(MIN_IQ).toFixed(2)} ${baselineY.toFixed(2)} Z`;

      const candPts: [number, number][] = [];
      const candSteps = 120;
      for (let i = 0; i <= candSteps; i++) {
        const val = MIN_IQ + (i / candSteps) * (clampedIQ - MIN_IQ);
        candPts.push([mapX(val), mapY(normalPdf(val))]);
      }
      const candCurveD = candPts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0].toFixed(2)} ${p[1].toFixed(2)}`)
        .join(' ');
      const candX = mapX(clampedIQ);
      const candY = mapY(normalPdf(clampedIQ));
      const candAreaD =
        clampedIQ <= MIN_IQ
          ? ''
          : `${candCurveD} L ${candX.toFixed(2)} ${baselineY.toFixed(
              2
            )} L ${mapX(MIN_IQ).toFixed(2)} ${baselineY.toFixed(2)} Z`;

      return {
        fullCurvePath: curveD,
        fullAreaPath: fullAreaD,
        candidateAreaPath: candAreaD,
        candidateX: candX,
        candidateY: candY,
      };
    }, [baselineY, clampedIQ]);

  const sdTicks = [
    { iq: 55, sd: '-3σ' },
    { iq: 70, sd: '-2σ' },
    { iq: 85, sd: '-1σ' },
    { iq: 100, sd: 'μ (0σ)' },
    { iq: 115, sd: '+1σ' },
    { iq: 130, sd: '+2σ' },
    { iq: 145, sd: '+3σ' },
  ];

  const hasConfidenceBand =
    typeof confidenceLow === 'number' &&
    typeof confidenceHigh === 'number' &&
    confidenceHigh > confidenceLow;
  const bandStartX = hasConfidenceBand
    ? mapX(Math.max(MIN_IQ, Math.min(MAX_IQ, confidenceLow)))
    : candidateX;
  const bandEndX = hasConfidenceBand
    ? mapX(Math.max(MIN_IQ, Math.min(MAX_IQ, confidenceHigh)))
    : candidateX;

  // Keep callout pill safely inside viewBox horizontally
  const calloutWidth = isFormalDiagnosis ? 196 : 224;
  const calloutX = Math.max(
    padLeft,
    Math.min(width - padRight - calloutWidth, candidateX - calloutWidth / 2)
  );
  const zScore = ((iq - MEAN) / SD).toFixed(2);
  const formattedZ = Number(zScore) >= 0 ? `+${zScore}` : zScore;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 print-break-avoid">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Distribución Normal en Campana de Gauss (CI μ=100, σ=15)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isFormalDiagnosis
              ? 'Posición psicométrica del evaluado, banda de confianza IC 95 % y zonas de Rangos I–V de Raven.'
              : 'Posición referencial de tamizaje (20 láminas) sobre la curva normal. Sin dictamen formal de CI.'}
          </p>
        </div>
        <div className="font-mono tabular-nums text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 self-start sm:self-auto">
          {isFormalDiagnosis
            ? `CI ${iq}${
                hasConfidenceBand
                  ? ` (IC 95%: ${confidenceLow}–${confidenceHigh})`
                  : ''
              } · P${percentile} · z = ${formattedZ}σ`
            : `Tamizaje · CI ref. ${iq} · P${percentile} · z = ${formattedZ}σ`}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[600px]"
          role="img"
          aria-label={`Campana de Gauss mostrando CI ${iq}, Percentil ${percentile}`}
        >
          <defs>
            <clipPath id={`bellClip-${compact ? 'c' : 'f'}`}>
              <path d={fullAreaPath} />
            </clipPath>
          </defs>

          {/* Raven Rank Zones clipped under the Gaussian curve */}
          <g clipPath={`url(#bellClip-${compact ? 'c' : 'f'})`}>
            {RANK_ZONES.map((zone) => {
              const x1 = mapX(zone.fromIQ);
              const x2 = mapX(zone.toIQ);
              return (
                <rect
                  key={zone.id}
                  x={x1}
                  y={padTop}
                  width={x2 - x1}
                  height={plotH}
                  fill={zone.fill}
                />
              );
            })}
            {candidateAreaPath && (
              <path d={candidateAreaPath} fill="rgba(3, 105, 161, 0.16)" />
            )}
            {hasConfidenceBand && bandEndX > bandStartX && (
              <rect
                x={bandStartX}
                y={padTop}
                width={bandEndX - bandStartX}
                height={plotH}
                fill={
                  isFormalDiagnosis
                    ? 'rgba(2, 132, 199, 0.18)'
                    : 'rgba(217, 119, 6, 0.14)'
                }
              />
            )}
          </g>

          {/* Confidence Interval Boundary Lines */}
          {hasConfidenceBand && bandEndX > bandStartX && (
            <g>
              <line
                x1={bandStartX}
                y1={padTop + 12}
                x2={bandStartX}
                y2={baselineY}
                stroke={isFormalDiagnosis ? '#0284c7' : '#d97706'}
                strokeWidth="1.25"
                strokeDasharray="4 3"
              />
              <line
                x1={bandEndX}
                y1={padTop + 12}
                x2={bandEndX}
                y2={baselineY}
                stroke={isFormalDiagnosis ? '#0284c7' : '#d97706'}
                strokeWidth="1.25"
                strokeDasharray="4 3"
              />
            </g>
          )}

          {/* Zone vertical separators & Rank labels */}
          {RANK_ZONES.map((zone, idx) => {
            const x1 = mapX(zone.fromIQ);
            const x2 = mapX(zone.toIQ);
            const midX = (x1 + x2) / 2;
            return (
              <g key={`label-${zone.id}`}>
                {idx > 0 && (
                  <line
                    x1={x1}
                    y1={padTop + 14}
                    x2={x1}
                    y2={baselineY}
                    stroke="#cbd5e1"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                )}
                <text
                  x={midX}
                  y={baselineY - 12}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill={zone.textColor}
                >
                  Rango {zone.shortLabel}
                </text>
              </g>
            );
          })}

          {/* Standard Deviation Vertical Guide Lines */}
          {sdTicks.map((t) => {
            const x = mapX(t.iq);
            const isMean = t.iq === MEAN;
            return (
              <g key={t.iq}>
                <line
                  x1={x}
                  y1={padTop + 8}
                  x2={x}
                  y2={baselineY + 5}
                  stroke={isMean ? '#64748b' : '#e2e8f0'}
                  strokeWidth={isMean ? '1.25' : '1'}
                  strokeDasharray={isMean ? '4 3' : undefined}
                />
                <text
                  x={x}
                  y={baselineY + 20}
                  textAnchor="middle"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight={isMean ? '700' : '500'}
                  fill={isMean ? '#0f172a' : '#475569'}
                >
                  {t.iq}
                </text>
                <text
                  x={x}
                  y={baselineY + 35}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#64748b"
                >
                  {t.sd}
                </text>
              </g>
            );
          })}

          {/* X-axis baseline */}
          <line
            x1={padLeft}
            y1={baselineY}
            x2={width - padRight}
            y2={baselineY}
            stroke="#94a3b8"
            strokeWidth="1.25"
          />

          {/* Main Gaussian Curve Stroke */}
          <path
            d={fullCurvePath}
            fill="none"
            stroke="#0f172a"
            strokeWidth="2.25"
            strokeLinecap="round"
          />

          {/* Candidate Drop Line & Marker */}
          <line
            x1={candidateX}
            y1={38}
            x2={candidateX}
            y2={baselineY}
            stroke={isFormalDiagnosis ? '#0369a1' : '#b45309'}
            strokeWidth="2"
          />
          <circle
            cx={candidateX}
            cy={candidateY}
            r="6"
            fill={isFormalDiagnosis ? '#0369a1' : '#b45309'}
            stroke="#ffffff"
            strokeWidth="2.5"
          />

          {/* Candidate Callout Box */}
          <g transform={`translate(${calloutX}, 6)`}>
            <rect
              x="0"
              y="0"
              width={calloutWidth}
              height="34"
              rx="6"
              fill={isFormalDiagnosis ? '#0f172a' : '#78350f'}
            />
            <text
              x={calloutWidth / 2}
              y="14"
              textAnchor="middle"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
              fill="#ffffff"
            >
              {isFormalDiagnosis
                ? `CI ${iq} · Percentil ${percentile}`
                : `Ref. CI ${iq} (Tamizaje) · P${percentile}`}
            </text>
            <text
              x={calloutWidth / 2}
              y="27"
              textAnchor="middle"
              fontSize="10"
              fill={isFormalDiagnosis ? '#bae6fd' : '#fde68a'}
            >
              {hasConfidenceBand && isFormalDiagnosis
                ? `IC 95%: ${confidenceLow}–${confidenceHigh} · Rango ${ravenRank ?? ''}`
                : ravenRank
                ? `Rango ${ravenRank}${diagnosticLabel ? ` (${diagnosticLabel.slice(0, 18)})` : ''}`
                : `Desviación ${formattedZ}σ`}
            </text>
          </g>

          {/* Axis Footer Caption */}
          <text
            x={width / 2}
            y={height - 8}
            textAnchor="middle"
            fontSize="10.5"
            fill="#64748b"
          >
            {isFormalDiagnosis
              ? `Escala de CI de Desviación (μ=100, σ=15) · Área azul = ${percentile}% acumulado · Banda punteada = IC 95% (${confidenceLow ?? iq}–${confidenceHigh ?? iq})`
              : `Estimación referencial de cribado (20 láminas) · Área acumulada = ${percentile}% · Aplique 60 láminas para dictamen formal de CI`}
          </text>
        </svg>
      </div>

      {/* Compact Rank Reference Legend */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-100 text-xs">
        {RANK_ZONES.map((zone) => (
          <div
            key={zone.id}
            className="px-2.5 py-1.5 rounded-md border border-slate-200/80 flex items-center justify-between gap-2"
            style={{ backgroundColor: zone.fill }}
          >
            <span className="font-semibold text-slate-900">Rango {zone.shortLabel}</span>
            <span className="font-mono text-[11px] text-slate-600">
              {zone.rangeText}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

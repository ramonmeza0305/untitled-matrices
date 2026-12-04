import {
  CalculatedTestResult,
  EvaluationPurpose,
  RavenRank,
  SeriesKey,
  SessionConfig,
} from '../types/raven';

const PURPOSE_LABELS: Record<EvaluationPurpose, string> = {
  clinico: 'Evaluación clínica (valoración diagnóstica de capacidad intelectual)',
  educativo: 'Evaluación educativa (orientación académica y potencial de aprendizaje)',
  laboral: 'Selección de personal (idoneidad cognitiva y resolución de problemas)',
};

function formatReadableDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs} segundos`;
  return `${mins} min ${String(secs).padStart(2, '0')} s`;
}

function describeBehavioralAttitude(
  config: SessionConfig,
  result: Omit<CalculatedTestResult, 'narrativeReport'>
): string {
  const { protocolValidity, selections, totalDurationMs } = result;
  const medianSec = protocolValidity.medianResponseMs / 1000;

  // 1. Nivel de atención, concentración y comprensión de instrucciones
  let attentionSentence: string;
  if (
    protocolValidity.baselineA1ToA6Total > 0 &&
    protocolValidity.baselineA1ToA6Correct >=
      Math.ceil(protocolValidity.baselineA1ToA6Total * 0.67) &&
    protocolValidity.omittedCount === 0 &&
    result.consistencyValid
  ) {
    attentionSentence =
      'Durante la administración, el evaluado evidenció una adecuada comprensión de las instrucciones iniciales y un nivel sostenido de atención y concentración a lo largo de los reactivos.';
  } else if (
    protocolValidity.baselineA1ToA6Total > 0 &&
    protocolValidity.baselineA1ToA6Correct <=
      Math.floor(protocolValidity.baselineA1ToA6Total * 0.5)
  ) {
    attentionSentence = `Se observaron dificultades en las láminas introductorias de la Serie A (${protocolValidity.baselineA1ToA6Correct}/${protocolValidity.baselineA1ToA6Total} aciertos), lo que sugiere verificar la comprensión inicial de la consigna o la presencia de distractibilidad al comienzo de la prueba.`;
  } else {
    attentionSentence =
      'El evaluado comprendió la consigna operativa de la prueba, aunque mostró fluctuaciones atencionales intermitentes reflejadas en la variabilidad de aciertos entre series.';
  }

  // 2. Ritmo de trabajo (reflexivo, impulsivo, lento, metódico)
  let paceSentence: string;
  const durationText = formatReadableDuration(totalDurationMs);
  if (protocolValidity.medianResponseMs <= 0) {
    paceSentence = `El tiempo total de ejecución registrado internamente fue de ${durationText}.`;
  } else if (medianSec < 2.5 || protocolValidity.impulsiveFastCount >= 10) {
    paceSentence = `Su ritmo de trabajo resultó acelerado e impulsivo (mediana de ${medianSec.toFixed(
      1
    )} s por lámina; ${
      protocolValidity.impulsiveFastCount
    } reactivos respondidos en menos de 1.5 s; duración total de ${durationText}), lo cual puede asociarse con análisis superficial de las matrices o respuestas precipitadas.`;
  } else if (medianSec <= 7) {
    paceSentence = `Mantuvo un ritmo de trabajo ágil y fluido (mediana de ${medianSec.toFixed(
      1
    )} s por lámina; duración total de ${durationText}).`;
  } else if (medianSec <= 22) {
    paceSentence = `Presentó un ritmo de trabajo reflexivo y metódico (mediana de ${medianSec.toFixed(
      1
    )} s por lámina; duración total de ${durationText}), dedicando tiempo proporcional al análisis visual antes de emitir cada respuesta.`;
  } else {
    paceSentence = `Mostró un ritmo de trabajo pausado y lento (mediana de ${medianSec.toFixed(
      1
    )} s por lámina; duración total de ${durationText}), caracterizado por una inspección prolongada de las alternativas.`;
  }

  // 3. Reacción ante el aumento de dificultad en las series finales (D y E)
  const earlyItems = selections.filter(
    (s) => (s.series === 'A' || s.series === 'B') && s.responseTimeMs > 0
  );
  const lateItems = selections.filter(
    (s) => (s.series === 'D' || s.series === 'E') && s.responseTimeMs > 0
  );
  const avgEarlyMs =
    earlyItems.length > 0
      ? earlyItems.reduce((acc, s) => acc + s.responseTimeMs, 0) /
        earlyItems.length
      : 0;
  const avgLateMs =
    lateItems.length > 0
      ? lateItems.reduce((acc, s) => acc + s.responseTimeMs, 0) /
        lateItems.length
      : 0;

  const lateScore = result.seriesScores.D + result.seriesScores.E;
  const maxLate = config.mode === 'full_60' ? 24 : 8;

  let reactionSentence: string;
  if (avgEarlyMs > 0 && avgLateMs > 0 && avgLateMs < avgEarlyMs * 0.7 && lateScore < maxLate * 0.45) {
    reactionSentence =
      'Frente al incremento de complejidad en las series finales (D y E), tendió a abreviar el tiempo de análisis, sugiriendo posible fatiga cognitiva o menor tolerancia ante reactivos de alta abstracción.';
  } else if (avgLateMs >= avgEarlyMs * 1.15 && lateScore >= maxLate * 0.5) {
    reactionSentence =
      'Ante el aumento de dificultad en las series finales (D y E), sostuvo la persistencia y ajustó el tiempo de inspección de manera adaptativa, conservando estabilidad en la ejecución.';
  } else {
    reactionSentence =
      'Ante los reactivos de mayor complejidad en las series finales, mantuvo la disposición para completar la tarea sin omisiones relevantes.';
  }

  const biasNote =
    protocolValidity.repetitionBiasOption !== null &&
    protocolValidity.repetitionBiasRatio >= 0.55
      ? ` Adicionalmente, se observó tendencia reiterada hacia la opción ${
          protocolValidity.repetitionBiasOption
        } (${Math.round(protocolValidity.repetitionBiasRatio * 100)}% de las elecciones).`
      : '';

  const notesLine = config.evaluatorNotes.trim()
    ? `\nObservación clínica registrada por el examinador: ${config.evaluatorNotes.trim()}`
    : '';

  return `${attentionSentence} ${paceSentence} ${reactionSentence}${biasNote}${notesLine}`;
}

function describeGeneralFactorLevel(
  rank: RavenRank,
  isFormal: boolean
): string {
  const prefix = isFormal
    ? 'A nivel cualitativo, el evaluado demuestra'
    : 'A nivel cualitativo preliminar (sujeto a confirmación con la escala completa de 60 láminas), el desempeño observado sugiere';

  switch (rank) {
    case 'I':
      return `${prefix} una capacidad intelectual general superior (Grado I) para la educción de relaciones y correlatos mediante el razonamiento lógico y abstracto (factor g), sobresaliendo frente a su grupo normativo en la resolución de problemas novedosos no verbales.`;
    case 'II +':
    case 'II':
      return `${prefix} una capacidad intelectual general superior al término medio (Grado ${rank}) para la resolución de problemas nuevos mediante el razonamiento lógico y abstracto (factor g), con sólida aptitud para integrar relaciones múltiples frente a su grupo normativo.`;
    case 'III +':
    case 'III':
    case 'III -':
      return `${prefix} una capacidad intelectual general dentro del término medio normativo (Grado ${rank}) esperado para su edad, reflejando recursos equilibrados para la educción de relaciones lógicas y el razonamiento no verbal en situaciones de complejidad moderada.`;
    case 'IV +':
    case 'IV':
      return `${prefix} una capacidad intelectual general ubicada por debajo del término medio normativo (Grado ${rank}), observándose menor eficiencia en el razonamiento abstracto y en la deducción de reglas lógicas no verbales frente a su grupo de referencia.`;
    case 'V':
      return `${prefix} un rendimiento significativamente descendido respecto a la norma poblacional (Grado V), con dificultades marcadas en la educción de relaciones abstractas y en la inferencia lógica no verbal.`;
  }
}

function describeSeriesCognitiveAnalysis(
  config: SessionConfig,
  result: Omit<CalculatedTestResult, 'narrativeReport'>
): string {
  const maxPerSeries = config.mode === 'full_60' ? 12 : 4;
  const abScore = result.seriesScores.A + result.seriesScores.B;
  const maxAB = maxPerSeries * 2;
  const cdeScore =
    result.seriesScores.C + result.seriesScores.D + result.seriesScores.E;
  const maxCDE = maxPerSeries * 3;

  // Series A y B: percepción visual, discriminación de figuras, identidad y cierre gestáltico
  let abText: string;
  if (abScore >= Math.round(maxAB * 0.8)) {
    abText = `En las series iniciales (A y B: ${result.seriesScores.A}/${maxPerSeries} y ${result.seriesScores.B}/${maxPerSeries}), presentó un desempeño óptimo, evidenciando adecuada percepción visual, discriminación de figuras, establecimiento de identidad y cierre gestáltico.`;
  } else if (abScore >= Math.round(maxAB * 0.55)) {
    abText = `En las series iniciales (A y B: ${result.seriesScores.A}/${maxPerSeries} y ${result.seriesScores.B}/${maxPerSeries}), mostró un desempeño funcional en percepción visual y cierre gestáltico, con errores aislados en analogías figurativas o simetría espacial.`;
  } else {
    abText = `En las series iniciales (A y B: ${result.seriesScores.A}/${maxPerSeries} y ${result.seriesScores.B}/${maxPerSeries}), se registraron fallas en discriminación visual, identidad figurativa y cierre gestáltico, aspectos básicos que conviene considerar en la interpretación global.`;
  }

  // Series C, D y E: razonamiento analógico, abstracción, manejo de variables múltiples y análisis lógico-matemático
  let cdeText: string;
  if (cdeScore >= Math.round(maxCDE * 0.7)) {
    cdeText = `En las series de mayor complejidad (C, D y E: ${result.seriesScores.C}/${maxPerSeries}, ${result.seriesScores.D}/${maxPerSeries} y ${result.seriesScores.E}/${maxPerSeries}), sostuvo una estrategia de análisis sistemática que le permitió realizar razonamiento analógico, manejar variables múltiples simultáneas y aplicar análisis lógico-matemático de forma efectiva${
      result.seriesScores.E < result.seriesScores.D
        ? ', mostrando únicamente una leve disminución en los reactivos finales de máxima abstracción.'
        : '.'
    }`;
  } else if (cdeScore >= Math.round(maxCDE * 0.42)) {
    cdeText = `En las series de mayor complejidad (C, D y E: ${result.seriesScores.C}/${maxPerSeries}, ${result.seriesScores.D}/${maxPerSeries} y ${result.seriesScores.E}/${maxPerSeries}), logró resolver progresiones sistemáticas y permutaciones de dificultad intermedia, observándose mayor exigencia al integrar múltiples variables y operaciones lógicas abstractas en la Serie E.`;
  } else {
    cdeText = `En las series avanzadas (C, D y E: ${result.seriesScores.C}/${maxPerSeries}, ${result.seriesScores.D}/${maxPerSeries} y ${result.seriesScores.E}/${maxPerSeries}), presentó una disminución acentuada conforme aumentó la demanda de abstracción, manejo simultáneo de variables y análisis lógico-matemático.`;
  }

  return `${abText} ${cdeText}`;
}

function describeConclusion(
  config: SessionConfig,
  result: Omit<CalculatedTestResult, 'narrativeReport'>
): string {
  const purpose: EvaluationPurpose = config.evaluationPurpose ?? 'clinico';
  const rank = result.ravenRank;
  const highTier = rank === 'I' || rank === 'II +' || rank === 'II';
  const midTier = rank === 'III +' || rank === 'III' || rank === 'III -';

  if (!result.consistencyValid || result.protocolValidity.level === 'questionable') {
    return 'En conclusión, debido a las discrepancias fuera del rango esperado o a los indicadores de validez observados, el puntaje obtenido debe interpretarse con reserva y no permite establecer una conclusión definitiva aislada. Se recomienda complementar la valoración con una prueba de inteligencia de aplicación individual en condiciones controladas que permita contrastar el potencial cognitivo real del evaluado.';
  }

  let purposeSynthesis: string;
  if (purpose === 'laboral') {
    if (highTier) {
      purposeSynthesis =
        'En conclusión, el evaluado cuenta con recursos cognitivos sólidos y alta idoneidad para puestos que exigen análisis lógico, resolución autónoma de problemas complejos, aprendizaje rápido y toma de decisiones ante situaciones novedosas.';
    } else if (midTier) {
      purposeSynthesis =
        'En conclusión, el evaluado dispone de una capacidad intelectual acorde con el promedio esperado para su edad, resultando idóneo para funciones operativas, técnicas o administrativas estructuradas que requieran comprensión lógica estándar y seguimiento sistemático de procedimientos.';
    } else {
      purposeSynthesis =
        'En conclusión, el perfil obtenido sugiere priorizar roles con instrucciones explícitas, rutinas bien definidas y supervisión estructurada, recomendándose contrastar estos hallazgos con evaluaciones de habilidades específicas del puesto.';
    }
  } else if (purpose === 'educativo') {
    if (highTier) {
      purposeSynthesis =
        'En conclusión, el evaluado presenta un elevado potencial de aprendizaje conceptual y sólida capacidad de adaptación académica para afrontar contenidos abstractos, resolución de problemas complejos y entornos formativos exigentes.';
    } else if (midTier) {
      purposeSynthesis =
        'En conclusión, el evaluado cuenta con una base cognitiva equilibrada para su adaptación académica ordinaria, beneficiándose de estrategias de estudio estructuradas y enseñanza secuencial al abordar contenidos de alta abstracción.';
    } else {
      purposeSynthesis =
        'En conclusión, para favorecer su adaptación académica y aprendizaje efectivo, se recomienda brindar apoyos visuales concretos, instrucciones dosificadas paso a paso y una valoración psicopedagógica complementaria (áreas verbales y memoria de trabajo).';
    }
  } else {
    if (highTier) {
      purposeSynthesis =
        'En conclusión, el evaluado muestra un funcionamiento intelectual eductivo sólido y consistente por encima del promedio normativo, constituyendo un recurso cognitivo favorable para el aprendizaje complejo, la planificación y el análisis lógico.';
    } else if (midTier) {
      purposeSynthesis =
        'En conclusión, el evaluado presenta un nivel de funcionamiento intelectual general dentro del término medio esperado para su edad cronológica, con adecuada preservación de las capacidades de razonamiento lógico no verbal.';
    } else {
      purposeSynthesis =
        'En conclusión, dada la ubicación por debajo del término medio en razonamiento eductivo no verbal, se sugiere integrar esta medición dentro de una evaluación neuropsicológica o clínica ampliada que explore funciones verbales, atención sostenida y factores emocionales asociados.';
    }
  }

  if (!result.isFormalIQDiagnosis) {
    return `${purposeSynthesis} Nota metodológica: al haberse aplicado el cribado abreviado de 20 láminas, estas conclusiones tienen carácter orientativo preliminar y requieren la Escala General completa de 60 láminas para emitir un dictamen formal de CI.`;
  }

  return purposeSynthesis;
}

export function generateRavenNarrativeReport(
  config: SessionConfig,
  result: Omit<CalculatedTestResult, 'narrativeReport'>
): string {
  const dateStr = new Date().toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const purpose: EvaluationPurpose = config.evaluationPurpose ?? 'clinico';
  const educationText = config.educationLevel?.trim() || 'No especificada';
  const versionLabel =
    config.mode === 'full_60'
      ? 'Test de Matrices Progresivas de Raven — Escala General (60 láminas A1–E12)'
      : 'Test de Matrices Progresivas de Raven — Escala General (Cribado abreviado de 20 láminas)';

  const keys: SeriesKey[] = ['A', 'B', 'C', 'D', 'E'];
  const tolerance = config.mode === 'full_60' ? 2 : 1;
  const discrepantSeries = keys.filter(
    (k) => Math.abs(result.discrepancies[k]) > tolerance
  );

  // 1. Datos de Identificación y Motivo de Evaluación
  const section1 = `1. DATOS DE IDENTIFICACIÓN Y MOTIVO DE EVALUACIÓN
Evaluado: ${config.candidateName} | Edad cronológica: ${config.candidateAge} años | Escolaridad: ${educationText}.
Fecha de aplicación: ${dateStr}.
Versión de la prueba: ${versionLabel}.
Objetivo de evaluación: ${PURPOSE_LABELS[purpose]}.
Baremo de referencia: ${result.normLabel} (grupo etario ${result.ageGroupLabel}).`;

  // 2. Actitud ante la Prueba (Observación Conductual)
  const section2 = `2. ACTITUD ANTE LA PRUEBA (OBSERVACIÓN CONDUCTUAL)
${describeBehavioralAttitude(config, result)}`;

  // 3. Resultados Cuantitativos
  const seriesBreakdown = keys
    .map((k) => `${k}(${result.seriesScores[k]})`)
    .join(', ');
  const discrepancyVector = keys
    .map((k) =>
      result.discrepancies[k] > 0
        ? `+${result.discrepancies[k]}`
        : `${result.discrepancies[k]}`
    )
    .join(', ');
  const consistencyStatus = result.consistencyValid
    ? `Consistente (rango esperado -${tolerance} a +${tolerance})`
    : `Inconsistente (fuera de -${tolerance} a +${tolerance})`;
  const iqDetail = result.isFormalIQDiagnosis
    ? `CI de desviación estimado: ${result.estimatedIQ} (IC 95 %: ${result.iqConfidenceLow}–${result.iqConfidenceHigh} puntos)`
    : `CI referencial de tamizaje: ${result.estimatedIQ} (sin dictamen formal de CI por aplicación abreviada)`;

  const section3 = `3. RESULTADOS CUANTITATIVOS
• Puntaje Directo (PD): ${result.rawScore} / ${result.totalItems}${
    config.mode === 'quick_20'
      ? ` (proyección proporcional ${result.equivalent60Score}/60)`
      : ''
  } | Desglose por series: ${seriesBreakdown}.
• Discrepancia (PS − PE): ${discrepancyVector} | Criterio: ${consistencyStatus}.
• Percentil: P${result.percentile} (${result.normLabel}, tramo ${result.ageGroupLabel}).
• Rango / Grado: Grado ${result.ravenRank} (${result.diagnosticLabel}) | ${iqDetail}.`;

  // 4. Interpretación Cualitativa
  const alt = result.alternativeNormComparison;
  const iqDiff = Math.abs(result.estimatedIQ - alt.estimatedIQ);
  const pctDiff = Math.abs(result.percentile - alt.percentile);
  const crossNormSentence =
    iqDiff >= 5 || pctDiff >= 10
      ? ` (Nota comparativa: bajo el ${alt.normLabel}, este puntaje correspondería a P${alt.percentile}, Grado ${alt.ravenRank}).`
      : '';

  let validityParagraph: string;
  if (result.consistencyValid && result.protocolValidity.level === 'valid') {
    validityParagraph = `En la evaluación mediante el ${versionLabel}, el evaluado obtuvo un puntaje directo de ${result.rawScore} puntos de un máximo de ${result.totalItems}, lo cual lo sitúa en el Percentil ${result.percentile}, correspondiente al Grado ${result.ravenRank} (${result.diagnosticLabel}) respecto a su grupo normativo.${crossNormSentence} El índice de discrepancia se mantuvo dentro de los límites esperados (-${tolerance} a +${tolerance}), lo que otorga consistencia y validez a los resultados obtenidos.`;
  } else {
    const discDetail =
      discrepantSeries.length > 0
        ? discrepantSeries
            .map(
              (s) =>
                `${
                  result.discrepancies[s] > 0
                    ? `+${result.discrepancies[s]}`
                    : result.discrepancies[s]
                } en la Serie ${s}`
            )
            .join(' y ')
        : 'alertas de consistencia o patrón de respuesta';
    validityParagraph = `El evaluado alcanzó un puntaje directo de ${result.rawScore} puntos sobre ${result.totalItems} (Percentil ${result.percentile}, Grado ${result.ravenRank} — ${result.diagnosticLabel}); sin embargo, el análisis del protocolo arroja ${discDetail} fuera del rango aceptable, por lo que el protocolo presenta consistencia limitada o inconsistente. Esta variabilidad sugiere que el puntaje global pudo verse interferido por fluctuaciones atencionales, ansiedad de ejecución, fatiga o respuestas emitidas con escaso análisis en reactivos de menor dificultad, por lo que se recomienda interpretar este dato con reserva.`;
  }

  const factorGParagraph = describeGeneralFactorLevel(
    result.ravenRank,
    result.isFormalIQDiagnosis
  );
  const seriesParagraph = describeSeriesCognitiveAnalysis(config, result);

  const section4 = `4. INTERPRETACIÓN CUALITATIVA
${validityParagraph}
${factorGParagraph} ${seriesParagraph}`;

  // 5. Conclusión o Síntesis Diagnóstica
  const section5 = `5. CONCLUSIÓN O SÍNTESIS DIAGNÓSTICA
${describeConclusion(config, result)}`;

  return [section1, section2, section3, section4, section5]
    .join('\n\n')
    .slice(0, 7500);
}

import { MatrixItem, SeriesKey, TestMode } from '../types/raven';

/**
 * Clave oficial de calificación (Test de Matrices Progresivas de Raven - Escala General)
 * Fuente: Raven_Calificacion_4be11c67.pdf (Página 2)
 */
export const OFFICIAL_ANSWER_KEY: Record<SeriesKey, readonly number[]> = {
  A: [4, 5, 1, 2, 6, 3, 6, 2, 1, 3, 5, 4],
  B: [2, 6, 1, 2, 1, 3, 5, 6, 4, 3, 4, 5],
  C: [8, 2, 3, 8, 7, 4, 5, 1, 7, 6, 1, 2],
  D: [3, 4, 3, 7, 8, 6, 5, 4, 1, 2, 5, 6],
  E: [7, 6, 8, 2, 1, 5, 2, 4, 1, 6, 3, 5],
};

const SERIES_ORDER: SeriesKey[] = ['A', 'B', 'C', 'D', 'E'];

export const ALL_RAVEN_ITEMS: MatrixItem[] = SERIES_ORDER.flatMap(
  (series, seriesIdx) => {
    const optionCount: 6 | 8 = series === 'A' || series === 'B' ? 6 : 8;
    return OFFICIAL_ANSWER_KEY[series].map((correctOption, idx) => {
      const seriesIndex = idx + 1;
      const id = `${series}${String(seriesIndex).padStart(2, '0')}`;
      return {
        id,
        series,
        seriesIndex,
        globalIndex: seriesIdx * 12 + seriesIndex,
        imageUrl: `/assets/plates/${id}.jpg`,
        optionCount,
        correctOption,
      };
    });
  }
);

export function getItemsForMode(mode: TestMode): MatrixItem[] {
  if (mode === 'full_60') {
    return ALL_RAVEN_ITEMS;
  }
  // Cribado rápido: 4 láminas representativas graduadas por serie (3, 6, 9, 12)
  const selectedIndices = new Set([3, 6, 9, 12]);
  return ALL_RAVEN_ITEMS.filter((item) => selectedIndices.has(item.seriesIndex));
}

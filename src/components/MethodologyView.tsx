import { FileText, ShieldCheck } from 'lucide-react';
import {
  ADULT_UBA_NORMS,
  DISCREPANCY_TABLE,
  MONTEVIDEO_NORMS,
} from '../engine/scoring';

export function MethodologyView({ onStartNew }: { onStartNew: () => void }) {
  const adultPercentilesOrder = [95, 90, 75, 50, 25, 10, 5];
  const montevideoPercentilesOrder = [99, 90, 75, 50, 25, 10, 1];

  const diagnosticTable = [
    { norma: 'Igual o superior a P95', percentil: '95 – 99', rank: 'I', label: 'Superior' },
    { norma: 'P90', percentil: '90 – 94', rank: 'II +', label: 'Superior al Término Medio' },
    { norma: 'P75', percentil: '75 – 89', rank: 'II', label: 'Superior al Término Medio' },
    { norma: 'Superior a P50', percentil: '51 – 74', rank: 'III +', label: 'Término Medio' },
    { norma: 'Igual a P50', percentil: '50', rank: 'III', label: 'Término Medio' },
    { norma: 'Inferior a P50', percentil: '26 – 49', rank: 'III -', label: 'Término Medio' },
    { norma: 'Igual o menor a P25', percentil: '11 – 25', rank: 'IV +', label: 'Inferior al Término Medio' },
    { norma: 'P10', percentil: '6 – 10', rank: 'IV', label: 'Inferior al Término Medio' },
    { norma: 'P5 o menor', percentil: '1 – 5', rank: 'V', label: 'Deficiente' },
  ];

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-8 py-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-sky-700">
            Cuadernillo original, baremos adultos por edad y control psicométrico
          </p>
          <h1 className="text-3xl font-semibold text-slate-900 text-balance">
            Metodología, Baremos y Validez del Test de Raven
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
            Referencia técnica utilizada por el motor de calificación digital: láminas
            originales A1–E12, Baremo Adulto Estratificado por Edad (15–65+ años), Tabla
            VII de Montevideo, Tabla de Discrepancia y auditoría de fiabilidad del protocolo.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <a
            href="/assets/aistudio/Raven_Laminas_092a62cd.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <FileText className="w-4 h-4 text-sky-700" />
            <span>PDF Láminas Originales</span>
          </a>
          <a
            href="/assets/aistudio/Raven_Calificacion_4be11c67.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <FileText className="w-4 h-4 text-sky-700" />
            <span>PDF Baremo y Clave</span>
          </a>
        </div>
      </div>

      {/* Baremo Adulto Estratificado por Edad (15-65+) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Baremo Adulto Estratificado por Edad (15–65+ años · UBA/UAI)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Puntajes brutos empíricos (sobre 60 láminas) estratificados en seis tramos adultos (Pérez, UBA/UAI).
            Ajusta el descenso fisiológico de la mediana en adultos mayores (45–65+ años) evitando falsos bajos porcentajes.
            Para edades de 6 a 14 años se utiliza automáticamente la referencia correspondiente de Montevideo.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-2.5 px-5 font-semibold">Percentil</th>
                {ADULT_UBA_NORMS.map((col) => (
                  <th
                    key={col.label}
                    className="py-2.5 px-4 font-semibold text-right whitespace-nowrap"
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {adultPercentilesOrder.map((p) => (
                <tr key={p} className="hover:bg-slate-50">
                  <td className="py-2.5 px-5 font-mono tabular-nums font-semibold text-sky-700">
                    P{p}
                  </td>
                  {ADULT_UBA_NORMS.map((col) => {
                    const match = col.points.find(([pt]) => pt === p);
                    return (
                      <td
                        key={col.label}
                        className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-800"
                      >
                        {match ? match[1] : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tabla VII - Baremo de Montevideo */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Tabla VII · Baremo de Montevideo – Adolescentes y Adultos
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Puntajes brutos equivalentes (sobre 60) según edad cronológica del cuadernillo clásico.
            En 22–65+ años utiliza un corte único (P50 = 48, P95 = 58).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-2.5 px-5 font-semibold">Percentil</th>
                {MONTEVIDEO_NORMS.map((col) => (
                  <th key={col.label} className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {montevideoPercentilesOrder.map((p) => (
                <tr key={p} className="hover:bg-slate-50">
                  <td className="py-2.5 px-5 font-mono tabular-nums font-semibold text-sky-700">
                    P{p}
                  </td>
                  {MONTEVIDEO_NORMS.map((col) => {
                    const match = col.points.find(([pt]) => pt === p);
                    return (
                      <td
                        key={col.label}
                        className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-800"
                      >
                        {match ? match[1] : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Criterios de Fiabilidad, Validez e IC 95% */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-sky-700 shrink-0" />
          <h2 className="text-base font-semibold text-slate-900">
            Criterios Psicométricos de Validez, Fiabilidad e Intervalo de Confianza
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs sm:text-sm text-slate-700 leading-relaxed">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5">
            <p className="font-semibold text-slate-900">
              1. Dictamen formal solo con 60 láminas
            </p>
            <p>
              La Escala General completa (A1–E12) alcanza fiabilidad elevada (r ≈ 0.90)
              y autoriza el dictamen formal de CI. La versión rápida de 20 reactivos se
              restringe estrictamente a tamizaje preliminar orientativo sin validez
              diagnóstica definitiva.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5">
            <p className="font-semibold text-slate-900">
              2. Intervalo de Confianza al 95 %
            </p>
            <p>
              A partir del Error Estándar de Medida (SEM = 15 × √(1 − 0.90) ≈ 4.74), el
              rango verdadero de CI al 95 % de confianza se calcula como{' '}
              <span className="font-mono font-medium text-slate-900">CI ± 9 pts</span>{' '}
              en la escala de 60 láminas y se grafica sobre la Campana de Gauss.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5">
            <p className="font-semibold text-slate-900">
              3. Auditoría de protocolo válido
            </p>
            <p>
              Cada sesión audita cuatro controles: discrepancia inter-series{' '}
              <span className="font-mono">PS − PE = D</span> (±2), comprensión basal en
              láminas A1–A6, sesgo posicional por repetición de opción (≥55 %) y ritmo
              impulsivo (mediana &lt; 2.5 s/lámina).
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Tabla de Discrepancia */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Tabla de Discrepancia (PS − PE = D)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Puntaje equivalente esperado por serie. Tolerancia aceptable: de +2 a −2.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-2 px-4 font-medium">Total</th>
                  {DISCREPANCY_TABLE.map((row) => (
                    <th
                      key={row.total}
                      className="py-2 px-2.5 font-mono tabular-nums text-right font-semibold"
                    >
                      {row.total}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                {(['A', 'B', 'C', 'D', 'E'] as const).map((series) => (
                  <tr key={series}>
                    <td className="py-2 px-4 font-sans font-semibold text-slate-900">
                      Serie {series}
                    </td>
                    {DISCREPANCY_TABLE.map((row) => (
                      <td
                        key={row.total}
                        className="py-2 px-2.5 text-right text-slate-700"
                      >
                        {row.expected[series]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Tabla de Diagnóstico */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Tabla de Diagnóstico de Capacidad Intelectual
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Equivalencia cualitativa oficial según el percentil obtenido.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-2 px-4 font-medium">Norma / Percentil</th>
                  <th className="py-2 px-4 font-medium">Rango</th>
                  <th className="py-2 px-4 font-medium">Diagnóstico de Capacidad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {diagnosticTable.map((row) => (
                  <tr key={row.rank}>
                    <td className="py-2 px-4 text-slate-700">
                      {row.norma} ({row.percentil})
                    </td>
                    <td className="py-2 px-4 font-mono font-semibold text-sky-700">
                      {row.rank}
                    </td>
                    <td className="py-2 px-4 font-medium text-slate-900">
                      {row.label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div>
        <button
          type="button"
          onClick={onStartNew}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors cursor-pointer"
        >
          Iniciar nueva evaluación con láminas originales
        </button>
      </div>
    </main>
  );
}

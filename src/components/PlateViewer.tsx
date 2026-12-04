import { useEffect, useState } from 'react';
import {
  ImageOff,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
} from 'lucide-react';
import { PlateLoadStatus } from '../engine/plateCache';
import { MatrixItem } from '../types/raven';

interface PlateViewerProps {
  item: MatrixItem;
  resolvedSrc: string | null;
  loadStatus: PlateLoadStatus;
  onRetry: (item: MatrixItem) => void;
}

export function PlateViewer({
  item,
  resolvedSrc,
  loadStatus,
  onRetry,
}: PlateViewerProps) {
  const [zoomed, setZoomed] = useState(false);
  const [domError, setDomError] = useState(false);

  // Strictly reset per-plate error state whenever item changes
  useEffect(() => {
    setDomError(false);
  }, [item.id, resolvedSrc]);

  const showError = loadStatus === 'error' || domError;
  const showLoading = !showError && !resolvedSrc;

  return (
    <div className="w-full space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          «Vea esto, es una figura a la cual le falta una parte...»
        </span>
        <div className="flex items-center gap-3">
          <span className="font-mono font-semibold text-slate-800">
            Lámina {item.id}
          </span>
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900 cursor-pointer"
          >
            {zoomed ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Ajustar</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Ampliar</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="w-full min-h-[340px] bg-white border border-slate-200 rounded-xl p-3 sm:p-5 flex items-center justify-center overflow-auto">
        {showError ? (
          <div className="py-12 px-6 text-center space-y-3 text-slate-600">
            <ImageOff className="w-8 h-8 mx-auto text-slate-400" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                No se pudo cargar la lámina {item.id}
              </p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Hubo una interrupción temporal de red al obtener la imagen. Tus
                respuestas siguen guardadas localmente.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDomError(false);
                onRetry(item);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reintentar lámina</span>
            </button>
          </div>
        ) : showLoading ? (
          <div className="py-16 px-6 text-center space-y-2.5 text-slate-500">
            <Loader2 className="w-7 h-7 mx-auto text-sky-700 animate-spin" />
            <p className="text-xs font-medium text-slate-600">
              Cargando lámina {item.id}...
            </p>
          </div>
        ) : (
          <img
            key={`${item.id}-${resolvedSrc}`}
            src={resolvedSrc ?? item.imageUrl}
            alt={`Lámina original Raven ${item.id} con matriz y ${item.optionCount} opciones numeradas`}
            referrerPolicy="no-referrer"
            onError={() => {
              setDomError(true);
              onRetry(item);
            }}
            className={`mx-auto object-contain select-none transition-transform duration-200 ${
              zoomed
                ? 'w-full max-w-[680px]'
                : 'w-full max-w-[480px] max-h-[60vh]'
            }`}
          />
        )}
      </div>
    </div>
  );
}

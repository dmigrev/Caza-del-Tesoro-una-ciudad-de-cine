import React, { useState } from 'react';
import { Download, Share2, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'inline' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'inline'
            ? 'min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#E4DDCB] bg-white px-4 py-2 text-sm font-medium text-[#7A5900] hover:bg-[#FFF3CC] transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDCB] bg-white px-3 py-1.5 text-xs font-medium text-[#7A5900] hover:bg-[#FFF3CC] transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        Instalar app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDCB] bg-white px-3 py-1.5 text-xs font-medium text-[#262626] hover:bg-[#F2ECE0] transition-colors whitespace-nowrap shrink-0"
        >
          <Share2 className="w-3.5 h-3.5 shrink-0" />
          Añadir a inicio
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E4DDCB] p-6 shadow-xl animate-sheet-up">
              <div className="flex items-start justify-between gap-3 mb-3">
                <h3 className="text-lg font-semibold text-[#262626]">Instalar en iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#57524A] hover:bg-[#F2ECE0]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="text-sm text-[#57524A] space-y-2 list-decimal list-inside leading-relaxed">
                <li>Pulsa el botón <strong>Compartir</strong> en Safari.</li>
                <li>Desplázate y pulsa <strong>Añadir a pantalla de inicio</strong>.</li>
                <li>Pulsa <strong>Añadir</strong> para abrir la app a pantalla completa.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#FED560] text-[#262626] text-sm font-medium hover:bg-[#F2C541]"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 inline-flex items-center gap-2 rounded-xl bg-[#9A5B13] px-3.5 py-2.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Modo sin conexión — las pistas en caché siguen disponibles hasta recuperar señal.</span>
    </div>
  );
};

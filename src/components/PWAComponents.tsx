import React, { useState } from 'react';
import { Download, ExternalLink, Laptop, Smartphone, WifiOff, X } from 'lucide-react';
import { t } from '../i18n/translations';
import { Language } from '../types/inventory';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ language: Language }> = ({ language }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const isEs = language === 'es';

  if (isInstalled) {
    return null;
  }

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const appDirectUrl = typeof window !== 'undefined' ? window.location.origin : '/';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`w-full flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
          isInstallable
            ? 'bg-blue-700 hover:bg-blue-800 text-white'
            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
        }`}
      >
        {isIOS ? (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>
          {isInstallable
            ? t(language, 'installApp')
            : isEs
              ? 'Instalar en celular o PC'
              : 'Install on mobile or PC'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {isEs
                  ? 'Instalar TodoStock como aplicación'
                  : 'Install TodoStock as an app'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 p-3.5 space-y-2.5">
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {isEs
                    ? 'Estás viendo TodoStock dentro de la vista previa. Ábrela en pantalla completa para que tu navegador muestre el botón directo de instalación:'
                    : 'You are viewing TodoStock inside a preview frame. Open it in a full tab so your browser enables one-click installation:'}
                </p>
                <a
                  href={appDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>
                    {isEs ? 'Abrir en pestaña completa' : 'Open in full browser tab'}
                  </span>
                </a>
              </div>
            )}

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 dark:text-white block">
                    {isEs ? 'En Android (Chrome):' : 'On Android (Chrome):'}
                  </strong>
                  {isEs
                    ? 'Toca el menú ⋮ arriba a la derecha y elige «Instalar aplicación» o «Agregar a la pantalla principal».'
                    : 'Tap the ⋮ menu in the top-right corner and select "Install app" or "Add to Home screen".'}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 dark:text-white block">
                    {isEs ? 'En iPhone / iPad (Safari):' : 'On iPhone / iPad (Safari):'}
                  </strong>
                  {isEs
                    ? 'Toca Compartir (cuadro con flecha hacia arriba) y selecciona «Agregar a inicio».'
                    : 'Tap Share in Safari and choose "Add to Home Screen".'}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Laptop className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 dark:text-white block">
                    {isEs ? 'En computadora (Chrome o Edge):' : 'On Desktop (Chrome or Edge):'}
                  </strong>
                  {isEs
                    ? 'Haz clic en el ícono de Instalar que aparece al final de la barra de direcciones arriba.'
                    : 'Click the Install icon at the right side of your browser address bar.'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-lg bg-slate-900 dark:bg-white py-2 text-xs font-semibold text-white dark:text-slate-900"
            >
              {isEs ? 'Entendido' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{ language: Language }> = ({ language }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{t(language, 'offlineBanner')}</span>
    </div>
  );
};

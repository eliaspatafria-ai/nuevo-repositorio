import React from 'react';
import { Globe, Lock, ShieldCheck } from 'lucide-react';
import { t } from '../i18n/translations';
import { Language } from '../types/inventory';
import { PWAInstallButton } from './PWAComponents';

interface AuthViewProps {
  language: Language;
  loading: boolean;
  error: string | null;
  onChangeLanguage: (lang: Language) => void;
  onSignInGoogle: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  language,
  loading,
  error,
  onChangeLanguage,
  onSignInGoogle,
}) => {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-6">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t(language, 'brand')}
        </span>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onChangeLanguage('es')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                language === 'es'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                language === 'en'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-md w-full mx-auto my-12">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t(language, 'signInTitle')}
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t(language, 'signInSubtitle')}
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onSignInGoogle}
            disabled={loading}
            className="mt-6 w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            <span>{loading ? t(language, 'signingIn') : t(language, 'signInGoogle')}</span>
          </button>

          <div className="mt-4">
            <PWAInstallButton language={language} />
          </div>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
              <span>{t(language, 'signInNote')}</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
              <span>
                {language === 'es'
                  ? 'Plan Gratis incluido: hasta 50 productos sincronizados en la nube.'
                  : 'Free Plan included: up to 50 cloud-synced products.'}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <Globe className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
              <span>
                {language === 'es'
                  ? 'Compatible con computadora, tableta y celular (PWA).'
                  : 'Works across desktop, tablet, and mobile (PWA).'}
              </span>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-xs text-slate-400 dark:text-slate-500">
        <div>TodoStock · {t(language, 'tagline')}</div>
        <a
          href="/recursos/"
          className="inline-block mt-2 text-blue-700 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 font-medium"
        >
          {language === 'es' ? 'Guías de inventario' : 'Inventory guides'}
        </a>
      </footer>
    </div>
  );
};

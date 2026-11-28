import React from 'react';
import { Download, FileSpreadsheet, Lock } from 'lucide-react';
import { t } from '../i18n/translations';
import { InventoryItem, Language, StockMovement, Workspace } from '../types/inventory';
import {
  buildInventoryCsv,
  buildMovementsCsv,
  downloadTextFile,
  getLocalTodayIsoDate,
} from '../utils/inventoryUtils';

interface BackupViewProps {
  activeWorkspace: Workspace;
  workspaceItems: InventoryItem[];
  workspaceMovements: StockMovement[];
  language: Language;
  hasConfirmedPro: boolean;
  onGoToPlans: () => void;
}

export const BackupView: React.FC<BackupViewProps> = ({
  activeWorkspace,
  workspaceItems,
  workspaceMovements,
  language,
  hasConfirmedPro,
  onGoToPlans,
}) => {
  const isEs = language === 'es';
  const todayTag = getLocalTodayIsoDate();
  const slug = activeWorkspace.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/(^-|-$)/g, '');

  const handleExportInventoryCsv = () => {
    if (!hasConfirmedPro) return;
    const csv = buildInventoryCsv(workspaceItems);
    downloadTextFile(`todostock-${slug || 'inventario'}-${todayTag}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportMovementsCsv = () => {
    if (!hasConfirmedPro) return;
    const csv = buildMovementsCsv(workspaceMovements);
    downloadTextFile(
      `todostock-movimientos-${slug || 'espacio'}-${todayTag}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handleExportJsonBackup = () => {
    if (!hasConfirmedPro) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      workspace: activeWorkspace,
      items: workspaceItems,
      movements: workspaceMovements,
    };
    downloadTextFile(
      `todostock-respaldo-${slug || 'espacio'}-${todayTag}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t(language, 'navBackup')}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {isEs
            ? 'Todos tus productos se sincronizan en la nube en tiempo real. Descarga copias de seguridad y reportes en Excel.'
            : 'All your products sync in real time to the cloud. Download full backups and Excel reports.'}
        </p>
      </div>

      {!hasConfirmedPro ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {t(language, 'proFeatureLockedTitle')}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            {t(language, 'proFeatureLockedDesc')}
          </p>
          <button
            type="button"
            onClick={onGoToPlans}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
          >
            <span>{t(language, 'viewPlansBtn')}</span>
          </button>
        </section>
      ) : (
        <>
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isEs ? 'Exportar para Excel (.csv)' : 'Export for Excel (.csv)'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isEs
                ? `Descarga las tablas de «${activeWorkspace.name}» listas para abrir en Excel.`
                : `Download tables for "${activeWorkspace.name}" formatted for Excel.`}
            </p>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleExportInventoryCsv}
                disabled={workspaceItems.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-xs font-semibold transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{isEs ? 'Descargar inventario (.csv)' : 'Download inventory (.csv)'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportMovementsCsv}
                disabled={workspaceMovements.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{isEs ? 'Descargar movimientos (.csv)' : 'Download movements (.csv)'}</span>
              </button>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isEs ? 'Copia de seguridad completa (.json)' : 'Full JSON backup'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isEs
                ? 'Guarda una copia completa de los productos y movimientos de este espacio.'
                : 'Save a complete snapshot of items and movements for this space.'}
            </p>
            <div className="mt-4">
              <button
                type="button"
                onClick={handleExportJsonBackup}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{isEs ? 'Descargar respaldo (.json)' : 'Download backup (.json)'}</span>
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

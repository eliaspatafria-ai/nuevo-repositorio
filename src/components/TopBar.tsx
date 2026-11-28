import React from 'react';
import { ArrowLeftRight, Menu, Plus } from 'lucide-react';
import { t } from '../i18n/translations';
import { AppView, Language, Workspace } from '../types/inventory';

interface TopBarProps {
  workspace: Workspace;
  activeView: AppView;
  language: Language;
  onOpenMobileMenu: () => void;
  onOpenNewProduct: () => void;
  onOpenNewMovement: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  workspace,
  activeView,
  language,
  onOpenMobileMenu,
  onOpenNewProduct,
  onOpenNewMovement,
}) => {
  const viewTitles: Record<AppView, string> = {
    dashboard: t(language, 'navDashboard'),
    inventory: t(language, 'navInventory'),
    alerts: t(language, 'navAlerts'),
    restock: t(language, 'navRestock'),
    movements: t(language, 'navMovements'),
    reports: t(language, 'navReports'),
    team: t(language, 'navTeam'),
    catalog: t(language, 'navCatalog'),
    plans: t(language, 'navPlans'),
    backup: t(language, 'navBackup'),
    admin: t(language, 'navAdmin'),
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-slate-500 dark:text-slate-400 truncate max-w-[140px] sm:max-w-[200px]">
            {workspace.name}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            /
          </span>
          <span className="font-semibold text-slate-900 dark:text-white truncate">
            {viewTitles[activeView]}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenNewMovement}
          className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>{t(language, 'registerMovement')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenNewProduct}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t(language, 'newProduct')}</span>
        </button>
      </div>
    </header>
  );
};

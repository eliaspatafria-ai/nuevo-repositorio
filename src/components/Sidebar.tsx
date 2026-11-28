import React from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  CreditCard,
  DatabaseBackup,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Plus,
  Settings2,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { t } from '../i18n/translations';
import { AppView, Language, PlanId, SCHEMA_LIMITS, Workspace } from '../types/inventory';
import { PWAInstallButton } from './PWAComponents';

interface SidebarProps {
  workspaces: Workspace[];
  activeWorkspace: Workspace;
  activeView: AppView;
  restockCount: number;
  alertsCount: number;
  productCount: number;
  totalProductCount: number;
  plan: PlanId;
  hasConfirmedPro: boolean;
  isAdmin: boolean;
  userEmail: string;
  userName: string;
  theme: 'light' | 'dark';
  language: Language;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectWorkspace: (id: string) => void;
  onSelectView: (view: AppView) => void;
  onOpenNewWorkspace: () => void;
  onOpenEditWorkspace: () => void;
  onToggleTheme: () => void;
  onChangeLanguage: (lang: Language) => void;
  onSignOut: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  workspaces,
  activeWorkspace,
  activeView,
  restockCount,
  alertsCount,
  productCount,
  totalProductCount,
  plan,
  hasConfirmedPro,
  isAdmin,
  userEmail,
  userName,
  theme,
  language,
  mobileOpen,
  onCloseMobile,
  onSelectWorkspace,
  onSelectView,
  onOpenNewWorkspace,
  onOpenEditWorkspace,
  onToggleTheme,
  onChangeLanguage,
  onSignOut,
}) => {
  const navItems: {
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    highlight?: boolean;
  }[] = [
    { id: 'dashboard', label: t(language, 'navDashboard'), icon: LayoutDashboard },
    { id: 'inventory', label: t(language, 'navInventory'), icon: Package, count: productCount },
    {
      id: 'alerts',
      label: t(language, 'navAlerts'),
      icon: Bell,
      count: alertsCount,
      highlight: alertsCount > 0,
    },
    {
      id: 'restock',
      label: t(language, 'navRestock'),
      icon: ClipboardList,
      count: restockCount,
      highlight: restockCount > 0,
    },
    { id: 'movements', label: t(language, 'navMovements'), icon: ArrowLeftRight },
    { id: 'reports', label: t(language, 'navReports'), icon: BarChart3 },
    { id: 'team', label: t(language, 'navTeam'), icon: Users },
    { id: 'catalog', label: t(language, 'navCatalog'), icon: FolderKanban },
    { id: 'plans', label: t(language, 'navPlans'), icon: CreditCard },
    { id: 'backup', label: t(language, 'navBackup'), icon: DatabaseBackup },
    ...(isAdmin
      ? [{ id: 'admin' as AppView, label: t(language, 'navAdmin'), icon: ShieldCheck }]
      : []),
  ];

  const planTitle =
    hasConfirmedPro && plan === 'business'
      ? t(language, 'planLabelBusiness')
      : hasConfirmedPro && plan === 'pro'
        ? t(language, 'planLabelPro')
        : t(language, 'planLabelFree');

  const freePct = Math.min(
    100,
    Math.round((totalProductCount / SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS) * 100)
  );

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand mark */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          {t(language, 'brand')}
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menú"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Workspaces selector */}
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'workspacesTitle')}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenEditWorkspace}
              title="Configurar espacio actual"
              aria-label="Configurar espacio actual"
              className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenNewWorkspace}
              title="Crear nuevo espacio"
              aria-label="Crear nuevo espacio"
              className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-1 max-h-36 overflow-y-auto">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspace.id;
            const ModeIcon = ws.mode === 'hogar' ? Home : Building2;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => {
                  onSelectWorkspace(ws.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-sm transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 font-semibold dark:bg-blue-950/60 dark:text-blue-300'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <ModeIcon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{ws.name}</span>
                </span>
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400 shrink-0">
                  {ws.mode === 'hogar' ? t(language, 'modeHome') : t(language, 'modeBusiness')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary navigation */}
      <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-slate-900 text-white font-medium dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.count !== undefined && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    isActive
                      ? 'text-slate-200 dark:text-slate-700'
                      : item.highlight
                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                        : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Plan quota summary */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-900 dark:text-white">{planTitle}</span>
          {!hasConfirmedPro && (
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {totalProductCount}/{SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS}
            </span>
          )}
        </div>
        {!hasConfirmedPro && (
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                freePct >= 90 ? 'bg-red-600' : 'bg-blue-700 dark:bg-blue-500'
              }`}
              style={{ width: `${freePct}%` }}
            />
          </div>
        )}
        <PWAInstallButton language={language} />
      </div>

      {/* Bottom controls: language, theme, account */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors"
          >
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{theme === 'light' ? t(language, 'darkMode') : t(language, 'lightMode')}</span>
          </button>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onChangeLanguage('es')}
              className={`px-2 py-1 rounded text-xs font-medium ${
                language === 'es'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              className={`px-2 py-1 rounded text-xs font-medium ${
                language === 'en'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
              {userName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {userEmail}
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title={t(language, 'signOut')}
            aria-label={t(language, 'signOut')}
            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-[276px] max-w-[85vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};

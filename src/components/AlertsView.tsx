import React, { useMemo } from 'react';
import { AlertCircle, CheckCircle2, Clock, Lock, ShieldAlert } from 'lucide-react';
import { t } from '../i18n/translations';
import { InventoryItem, Language, Workspace } from '../types/inventory';
import {
  formatNumber,
  formatShortDate,
  getDateDiffDays,
  getExpirationStatus,
  getStockStatus,
  getWarrantyStatus,
} from '../utils/inventoryUtils';

interface AlertsViewProps {
  workspace: Workspace;
  items: InventoryItem[];
  language: Language;
  hasConfirmedPro: boolean;
  onGoToPlans: () => void;
  onOpenItem: (item: InventoryItem) => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  workspace,
  items,
  language,
  hasConfirmedPro,
  onGoToPlans,
  onOpenItem,
}) => {
  const { stockAlerts, expiryAlerts, warrantyAlerts } = useMemo(() => {
    const stock = items.filter((it) => {
      const s = getStockStatus(it);
      return s === 'out' || s === 'low';
    });

    const expiry = items.filter((it) => {
      const e = getExpirationStatus(it.expiryDate, 15);
      return e === 'expired' || e === 'soon';
    });

    const warranty = items.filter((it) => {
      const w = getWarrantyStatus(it.warrantyDate, 30);
      return w === 'expired' || w === 'soon';
    });

    return { stockAlerts: stock, expiryAlerts: expiry, warrantyAlerts: warranty };
  }, [items]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {language === 'en' ? 'Alerts & Warranties' : 'Alertas de vencimientos y garantías'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {workspace.name} ·{' '}
          {language === 'en'
            ? 'Automatic monitoring of low stock, product expirations (15 days), and warranties (30 days)'
            : 'Monitoreo automático de stock bajo, vencimientos (15 días) y garantías (30 días)'}
        </p>
      </div>

      {/* Expirations & Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {language === 'en' ? 'Expiring or expired items' : 'Productos vencidos o por vencer'}
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">{expiryAlerts.length}</span>
          </div>

          {expiryAlerts.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {language === 'en'
                  ? 'No items expired or expiring within 15 days.'
                  : 'No hay productos vencidos ni por vencer en los próximos 15 días.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {expiryAlerts.map((item) => {
                const days = getDateDiffDays(item.expiryDate) ?? 0;
                const expired = days < 0;
                return (
                  <li key={item.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenItem(item)}
                        className="text-sm font-medium text-slate-900 dark:text-white hover:underline text-left truncate block"
                      >
                        {item.name}
                      </button>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.location} · {formatShortDate(item.expiryDate, language)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                        expired
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {expired
                        ? language === 'en'
                          ? 'Expired'
                          : 'Vencido'
                        : `${days} d`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Low & Out of Stock */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {language === 'en' ? 'Low or out of stock' : 'Stock bajo o agotado'}
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">{stockAlerts.length}</span>
          </div>

          {stockAlerts.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {language === 'en'
                  ? 'All products are above minimum stock.'
                  : 'Todos tus productos están por encima del mínimo.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {stockAlerts.map((item) => {
                const isOut = item.quantity <= 0;
                return (
                  <li key={item.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenItem(item)}
                        className="text-sm font-medium text-slate-900 dark:text-white hover:underline text-left truncate block"
                      >
                        {item.name}
                      </button>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {formatNumber(item.quantity)} / {formatNumber(item.minStock)} {item.unit}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                        isOut
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      {isOut ? t(language, 'statusOut') : t(language, 'statusLow')}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Warranty Alerts (Pro feature) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {language === 'en' ? 'Warranty expiration alerts' : 'Alertas de garantías'}
            </h2>
          </div>
          {!hasConfirmedPro && (
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400">Plan Pro</span>
          )}
        </div>

        {!hasConfirmedPro ? (
          <div className="p-8 text-center space-y-3">
            <Lock className="w-7 h-7 text-slate-400 mx-auto" />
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
          </div>
        ) : warrantyAlerts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {language === 'en'
              ? 'No warranties expiring in the next 30 days.'
              : 'No hay garantías vencidas ni por vencer en los próximos 30 días.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {warrantyAlerts.map((item) => {
              const days = getDateDiffDays(item.warrantyDate) ?? 0;
              const expired = days < 0;
              return (
                <li key={item.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenItem(item)}
                      className="text-sm font-medium text-slate-900 dark:text-white hover:underline text-left truncate block"
                    >
                      {item.name}
                    </button>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {item.brand} {item.model} · {formatShortDate(item.warrantyDate, language)}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      expired
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {expired
                      ? language === 'en'
                        ? 'Warranty expired'
                        : 'Garantía vencida'
                      : `${days} d`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

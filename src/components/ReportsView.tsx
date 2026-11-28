import React, { useMemo } from 'react';
import { BarChart3, Download, Lock, TrendingUp } from 'lucide-react';
import { t } from '../i18n/translations';
import { InventoryItem, Language, StockMovement, Workspace } from '../types/inventory';
import {
  formatCurrency,
  getExpirationStatus,
  getStockStatus,
  getWarrantyStatus,
} from '../utils/inventoryUtils';

interface ReportsViewProps {
  workspace: Workspace;
  items: InventoryItem[];
  movements: StockMovement[];
  language: Language;
  hasConfirmedPro: boolean;
  hasConfirmedBusiness: boolean;
  onGoToPlans: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  workspace,
  items,
  movements,
  language,
  hasConfirmedPro,
  hasConfirmedBusiness,
  onGoToPlans,
}) => {
  const isEs = language === 'es';

  const analytics = useMemo(() => {
    let totalCostValue = 0;
    let totalRetailValue = 0;
    let totalUnits = 0;
    let outCount = 0;
    let lowCount = 0;
    let expiringOrWarrantyRisk = 0;

    const categoryMap = new Map<string, { items: number; units: number; value: number }>();
    const locationMap = new Map<string, { items: number; units: number; value: number }>();

    for (const item of items) {
      const costVal = item.quantity * item.unitCost;
      const retailUnit =
        item.salePrice !== undefined && item.salePrice > 0 ? item.salePrice : item.unitCost;
      const retailVal = item.quantity * retailUnit;

      totalCostValue += costVal;
      totalRetailValue += retailVal;
      totalUnits += item.quantity;

      const s = getStockStatus(item);
      if (s === 'out') outCount += 1;
      else if (s === 'low') lowCount += 1;

      const exp = getExpirationStatus(item.expiryDate, 15);
      const war = getWarrantyStatus(item.warrantyDate, 30);
      if (exp === 'soon' || exp === 'expired' || war === 'soon' || war === 'expired') {
        expiringOrWarrantyRisk += 1;
      }

      const catEntry = categoryMap.get(item.category) ?? { items: 0, units: 0, value: 0 };
      catEntry.items += 1;
      catEntry.units += item.quantity;
      catEntry.value += costVal;
      categoryMap.set(item.category, catEntry);

      const locEntry = locationMap.get(item.location) ?? { items: 0, units: 0, value: 0 };
      locEntry.items += 1;
      locEntry.units += item.quantity;
      locEntry.value += costVal;
      locationMap.set(item.location, locEntry);
    }

    let totalIn = 0;
    let totalOut = 0;
    let totalAdjust = 0;
    for (const mov of movements) {
      if (mov.type === 'entrada') totalIn += Math.abs(mov.quantityDelta);
      else if (mov.type === 'salida') totalOut += Math.abs(mov.quantityDelta);
      else totalAdjust += 1;
    }

    const categories = Array.from(categoryMap.entries())
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.value - a.value);

    const locations = Array.from(locationMap.entries())
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.value - a.value);

    const estimatedProfit = Math.max(0, totalRetailValue - totalCostValue);
    const marginPct =
      totalRetailValue > 0 ? Math.round((estimatedProfit / totalRetailValue) * 100) : 0;

    return {
      totalCostValue,
      totalRetailValue,
      estimatedProfit,
      marginPct,
      totalUnits,
      outCount,
      lowCount,
      expiringOrWarrantyRisk,
      totalIn,
      totalOut,
      totalAdjust,
      categories,
      locations,
    };
  }, [items, movements]);

  const handleDownloadValuationReport = () => {
    const headers = [
      isEs ? 'Categoría' : 'Category',
      isEs ? 'Productos' : 'Products',
      isEs ? 'Unidades' : 'Units',
      isEs ? `Valor Costo (${workspace.currency})` : `Cost Value (${workspace.currency})`,
    ];
    const rows = analytics.categories.map((c) => [
      `"${c.name.replace(/"/g, '""')}"`,
      c.items,
      c.units,
      c.value.toFixed(2),
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `todostock-report-${workspace.name.toLowerCase().replace(/\s+/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!hasConfirmedPro) {
    return (
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isEs ? 'Informes y estadísticas' : 'Reports & analytics'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isEs
              ? 'Valorización por categoría, rotación de entradas/salidas y márgenes estimados.'
              : 'Category valuation, stock movement turnover, and margin breakdown.'}
          </p>
        </div>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {t(language, 'proFeatureLockedTitle')}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            {isEs
              ? 'Los informes avanzados de valorización y estadísticas de márgenes se desbloquean al confirmar un Plan Pro ($3,99/mes) o Plan Negocio ($7,99/mes).'
              : 'Advanced valuation reports and business margin statistics unlock with a confirmed Pro ($3.99/mo) or Business ($7.99/mo) subscription.'}
          </p>
          <button
            type="button"
            onClick={onGoToPlans}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
          >
            <span>{t(language, 'viewPlansBtn')}</span>
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isEs ? 'Informes y estadísticas' : 'Reports & analytics'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {workspace.name} ·{' '}
            {isEs
              ? 'Análisis en tiempo real de valorización, rotación y distribución.'
              : 'Real-time valuation, stock rotation, and breakdown.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadValuationReport}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>{isEs ? 'Exportar resumen CSV' : 'Export CSV summary'}</span>
        </button>
      </div>

      {/* Primary KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isEs ? 'Valor total en costo' : 'Total cost value'}
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatCurrency(analytics.totalCostValue, workspace.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {items.length} {isEs ? 'productos' : 'products'} · {analytics.totalUnits}{' '}
            {isEs ? 'unidades' : 'units'}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isEs ? 'Flujo de entradas / salidas' : 'Inbound / Outbound flow'}
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            +{analytics.totalIn} / -{analytics.totalOut}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {movements.length} {isEs ? 'movimientos registrados' : 'logged movements'}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isEs ? 'Riesgo de stock / fechas' : 'Stock & date risks'}
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {analytics.outCount + analytics.lowCount} / {analytics.expiringOrWarrantyRisk}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isEs ? 'Faltantes · Vencimientos/garantías' : 'Low/out · Expiry/warranty'}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{isEs ? 'Margen potencial (Negocio)' : 'Potential margin (Business)'}</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          {hasConfirmedBusiness ? (
            <>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatCurrency(analytics.estimatedProfit, workspace.currency)}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {analytics.marginPct}% {isEs ? 'sobre precio de venta' : 'gross margin'}
              </div>
            </>
          ) : (
            <div className="mt-2 space-y-1.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {isEs
                  ? 'Estadística de márgenes exclusiva del Plan Negocio ($7,99/mes).'
                  : 'Retail margin statistics require Business Plan ($7.99/mo).'}
              </div>
              <button
                type="button"
                onClick={onGoToPlans}
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                {t(language, 'upgradePlan')}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Category & Location Value Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span>{isEs ? 'Valorización por categoría' : 'Valuation by category'}</span>
            </h2>
          </div>

          {analytics.categories.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              {t(language, 'noProductsYet')}
            </p>
          ) : (
            <div className="space-y-3.5">
              {analytics.categories.map((cat) => {
                const pct =
                  analytics.totalCostValue > 0
                    ? Math.round((cat.value / analytics.totalCostValue) * 100)
                    : 0;
                return (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {cat.name}{' '}
                        <span className="text-slate-400 font-normal">
                          · {cat.items} {isEs ? 'prod.' : 'items'}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                        {formatCurrency(cat.value, workspace.currency)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-700 dark:bg-blue-500"
                        style={{ width: `${Math.max(pct, 2)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
            {isEs ? 'Distribución por ubicación' : 'Distribution by location'}
          </h2>

          {analytics.locations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              {t(language, 'noProductsYet')}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.locations.map((loc) => (
                <div key={loc.name} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">{loc.name}</div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {loc.items} {isEs ? 'productos' : 'items'} · {loc.units}{' '}
                      {isEs ? 'unidades' : 'units'}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatCurrency(loc.value, workspace.currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

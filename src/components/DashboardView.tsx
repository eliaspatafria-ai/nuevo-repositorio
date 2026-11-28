import React, { useMemo } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Cloud,
  Minus,
  Package,
  Plus,
  Tags,
  TrendingUp,
} from 'lucide-react';
import { t } from '../i18n/translations';
import { AppView, InventoryItem, Language, StockMovement, Workspace } from '../types/inventory';
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatShortDate,
  getDateDiffDays,
  getExpirationStatus,
  getStockStatus,
} from '../utils/inventoryUtils';

interface DashboardViewProps {
  workspace: Workspace;
  items: InventoryItem[];
  movements: StockMovement[];
  language: Language;
  onQuickAdjust: (itemId: string, delta: number, reason?: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenNewProduct: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  workspace,
  items,
  movements,
  language,
  onQuickAdjust,
  onNavigate,
  onOpenNewProduct,
}) => {
  const isEs = language === 'es';

  const stats = useMemo(() => {
    let totalUnits = 0;
    let totalCostValue = 0;
    let totalRetailValue = 0;
    let lowCount = 0;
    let outCount = 0;
    let expiringCount = 0;

    const categoryMap = new Map<string, { count: number; value: number }>();

    for (const item of items) {
      totalUnits += item.quantity;
      const itemValue = item.quantity * item.unitCost;
      totalCostValue += itemValue;
      if (item.salePrice !== undefined) {
        totalRetailValue += item.quantity * item.salePrice;
      }

      const status = getStockStatus(item);
      if (status === 'out') outCount += 1;
      else if (status === 'low') lowCount += 1;

      const expStatus = getExpirationStatus(item.expiryDate);
      if (expStatus === 'soon' || expStatus === 'expired') {
        expiringCount += 1;
      }

      const currentCat = categoryMap.get(item.category) ?? { count: 0, value: 0 };
      categoryMap.set(item.category, {
        count: currentCat.count + 1,
        value: currentCat.value + itemValue,
      });
    }

    const categories = Array.from(categoryMap.entries())
      .map(([name, info]) => ({ name, ...info }))
      .sort((a, b) => b.value - a.value);

    const priorityItems = items
      .filter((item) => {
        const s = getStockStatus(item);
        const e = getExpirationStatus(item.expiryDate);
        return s === 'out' || s === 'low' || e === 'expired' || e === 'soon';
      })
      .sort((a, b) => {
        const score = (it: InventoryItem) => {
          const s = getStockStatus(it);
          const e = getExpirationStatus(it.expiryDate);
          if (s === 'out' || e === 'expired') return 0;
          if (s === 'low') return 1;
          return 2;
        };
        return score(a) - score(b);
      })
      .slice(0, 8);

    return {
      totalProducts: items.length,
      totalUnits,
      totalCostValue,
      totalRetailValue,
      lowCount,
      outCount,
      expiringCount,
      categories,
      priorityItems,
    };
  }, [items]);

  const recentMovements = movements.slice(0, 6);
  const setupSteps = [
    { icon: Package, label: t(language, 'addFirstProduct') },
    { icon: Tags, label: isEs ? 'Organiza por categorías' : 'Organize by category' },
    { icon: Bell, label: isEs ? 'Revisa alertas y movimientos' : 'Review alerts and activity' },
  ];

  if (items.length === 0) {
    return (
      <div className="relative isolate max-w-5xl mx-auto mt-5 overflow-hidden rounded-2xl border border-blue-100 dark:border-blue-900/60 bg-gradient-to-br from-sky-50 via-white to-blue-50 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/50 shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-blue-200/35 blur-3xl dark:bg-blue-500/10"
        />
        <div className="relative grid gap-8 p-6 sm:p-9 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-900/70 dark:bg-slate-900/70 dark:text-emerald-300">
              <Cloud className="h-3.5 w-3.5" />
              {isEs ? 'Tu espacio está sincronizado' : 'Your space is synced'}
            </span>
            <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              {isEs
                ? `¡Bienvenido! ${workspace.name} está listo.`
                : `Welcome! ${workspace.name} is ready.`}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {isEs
                ? 'Agrega tu primer producto para empezar a controlar existencias, fechas y movimientos desde cualquier dispositivo.'
                : 'Add your first product to track stock, dates, and activity from any device.'}
            </p>
            <button
              type="button"
              onClick={onOpenNewProduct}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-blue-800 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
            >
              <Plus className="h-4 w-4" />
              <span>{t(language, 'addFirstProduct')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="hidden md:flex md:flex-col md:items-center md:gap-3" aria-hidden="true">
            <div className="group relative flex h-28 w-28 items-center justify-center">
              <div className="absolute inset-1 rounded-3xl bg-blue-300/25 motion-safe:animate-pulse motion-reduce:animate-none dark:bg-blue-500/10" />
              <div className="relative flex h-28 w-28 items-center justify-center rounded-3xl border border-white/80 bg-white/80 text-blue-700 shadow-lg shadow-blue-900/5 transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300">
                <Package className="h-14 w-14" strokeWidth={1.4} />
              </div>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isEs ? 'Tu inventario comienza aquí' : 'Your inventory starts here'}
            </span>
          </div>
        </div>

        <div className="relative grid gap-3 border-t border-blue-100/80 bg-white/50 px-6 py-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/20 dark:text-slate-300 sm:grid-cols-3 sm:px-9">
          {setupSteps.map(({ icon: StepIcon, label }, index) => (
            <div key={label} className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 font-semibold text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                {index + 1}
              </span>
              <StepIcon className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-300" />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isEs ? `Resumen de ${workspace.name}` : `${workspace.name} overview`}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isEs
              ? 'Estado actual del inventario, alertas prioritarias y movimientos recientes'
              : 'Live inventory status, priority alerts, and recent stock movements'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
        >
          <span>{isEs ? 'Ver inventario completo' : 'View full inventory'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* 4-column KPI strip */}
      <section
        aria-label={isEs ? 'Indicadores principales' : 'Key metrics'}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isEs ? 'Productos registrados' : 'Registered products'}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {formatNumber(stats.totalProducts)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {formatNumber(stats.totalUnits)} {isEs ? 'unidades en total' : 'total units'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isEs ? 'Valor en inventario' : 'Inventory value'}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {formatCurrency(stats.totalCostValue, workspace.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {workspace.mode === 'negocio' && stats.totalRetailValue > 0
              ? `${isEs ? 'Venta est.' : 'Est. retail'}: ${formatCurrency(stats.totalRetailValue, workspace.currency)}`
              : `${stats.categories.length} ${isEs ? 'categorías activas' : 'active categories'}`}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isEs ? 'Alertas de reposición' : 'Restock alerts'}
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              stats.outCount + stats.lowCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatNumber(stats.outCount + stats.lowCount)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {stats.outCount} {isEs ? 'agotados' : 'out'} · {stats.lowCount} {isEs ? 'bajo mín.' : 'low'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isEs ? 'Próximos a vencer' : 'Expiring soon'}
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              stats.expiringCount > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {formatNumber(stats.expiringCount)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isEs ? 'Ventana de alerta: 15 días' : '15-day alert window'}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {isEs ? 'Requieren atención inmediata' : 'Needs immediate attention'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isEs
                  ? 'Productos agotados, debajo del mínimo o cercanos a vencer'
                  : 'Out of stock, below minimum, or expiring soon'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('restock')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              {t(language, 'navRestock')}
            </button>
          </div>

          {stats.priorityItems.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <p className="mt-2 text-sm font-medium text-slate-900 dark:text-white">
                {isEs ? 'Todo el inventario está en niveles óptimos' : 'Inventory is healthy'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5">{isEs ? 'Producto' : 'Product'}</th>
                    <th className="py-2.5 px-3">{isEs ? 'Estado' : 'Status'}</th>
                    <th className="py-2.5 px-3 text-right">{isEs ? 'Actual / Mín.' : 'Stock / Min'}</th>
                    <th className="py-2.5 px-5 text-right">{isEs ? 'Ajuste' : 'Quick adjust'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {stats.priorityItems.map((item) => {
                    const status = getStockStatus(item);
                    const exp = getExpirationStatus(item.expiryDate);
                    const days = getDateDiffDays(item.expiryDate);

                    return (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-5">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {item.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {item.category} · {item.location}
                          </div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          {status === 'out' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                              <AlertCircle className="w-3.5 h-3.5" />
                              {t(language, 'statusOut')}
                            </span>
                          ) : status === 'low' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                              <AlertCircle className="w-3.5 h-3.5" />
                              {t(language, 'statusLow')}
                            </span>
                          ) : exp === 'expired' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                              <Clock className="w-3.5 h-3.5" />
                              {formatShortDate(item.expiryDate, language)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                              <Clock className="w-3.5 h-3.5" />
                              {days} d
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatNumber(item.quantity)}
                          </span>
                          <span className="text-slate-400 dark:text-slate-500">
                            {' '}
                            / {formatNumber(item.minStock)} {item.unit}
                          </span>
                        </td>

                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onQuickAdjust(item.id, -1)}
                              disabled={item.quantity <= 0}
                              aria-label={`-1 ${item.name}`}
                              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onQuickAdjust(item.id, 1)}
                              aria-label={`+1 ${item.name}`}
                              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {isEs ? 'Valor por categoría' : 'Value by category'}
              </h2>
              <TrendingUp className="w-4 h-4 text-slate-400" />
            </div>

            <div className="mt-4 space-y-4">
              {stats.categories.slice(0, 6).map((cat) => {
                const pct =
                  stats.totalCostValue > 0
                    ? Math.round((cat.value / stats.totalCostValue) * 100)
                    : 0;
                return (
                  <div key={cat.name}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {cat.name} · {cat.count}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0 ml-2">
                        {formatCurrency(cat.value, workspace.currency)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-blue-700 dark:bg-blue-500 rounded-full"
                        style={{ width: `${Math.max(pct, cat.value > 0 ? 3 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="mt-6 w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {t(language, 'navCatalog')}
          </button>
        </section>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {isEs ? 'Movimientos recientes' : 'Recent movements'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('movements')}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            {isEs ? 'Ver historial completo' : 'Full history'}
          </button>
        </div>

        {recentMovements.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
            {isEs ? 'Aún no hay movimientos registrados.' : 'No movements logged yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {recentMovements.map((mov) => {
              const isPositive = mov.quantityDelta > 0;
              return (
                <div
                  key={mov.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900 dark:text-white">
                      {mov.itemName}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block sm:inline sm:ml-2">
                      · {mov.reason}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 font-mono text-xs tabular-nums">
                    <span
                      className={`font-semibold ${
                        isPositive
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {isPositive
                        ? `+${formatNumber(mov.quantityDelta)}`
                        : formatNumber(mov.quantityDelta)}{' '}
                      {mov.unit}
                    </span>
                    <span className="text-slate-400 dark:text-slate-500">
                      {formatDateTime(mov.createdAt, language)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};


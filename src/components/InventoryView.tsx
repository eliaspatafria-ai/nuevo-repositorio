import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  Edit3,
  FileText,
  Minus,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { t } from '../i18n/translations';
import { InventoryItem, Language, Workspace } from '../types/inventory';
import {
  formatCurrency,
  formatNumber,
  formatShortDate,
  getExpirationStatus,
  getStockStatus,
} from '../utils/inventoryUtils';

interface InventoryViewProps {
  workspace: Workspace;
  items: InventoryItem[];
  language: Language;
  onQuickAdjust: (itemId: string, delta: number, reason?: string) => void;
  onEditItem: (item: InventoryItem) => void;
  onOpenDocuments: (item: InventoryItem) => void;
  onDeleteItem: (item: InventoryItem) => void;
  onOpenMovementForItem: (itemId: string) => void;
  onOpenNewProduct: () => void;
}

type StatusFilter = 'all' | 'ok' | 'low' | 'out' | 'expiring';
type SortField = 'name' | 'quantity' | 'value';

export const InventoryView: React.FC<InventoryViewProps> = ({
  workspace,
  items,
  language,
  onQuickAdjust,
  onEditItem,
  onOpenDocuments,
  onDeleteItem,
  onOpenMovementForItem,
  onOpenNewProduct,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortAsc, setSortAsc] = useState(true);

  const isBusiness = workspace.mode === 'negocio';

  const categories = useMemo(() => {
    const set = new Set([...workspace.categories, ...items.map((i) => i.category)]);
    return Array.from(set).sort();
  }, [workspace.categories, items]);

  const locations = useMemo(() => {
    const set = new Set([...workspace.locations, ...items.map((i) => i.location)]);
    return Array.from(set).sort();
  }, [workspace.locations, items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (q) {
          const hay =
            `${item.name} ${item.brand} ${item.model} ${item.description} ${item.sku} ${item.category} ${item.location} ${item.supplier}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (locationFilter !== 'all' && item.location !== locationFilter) return false;

        if (statusFilter === 'ok' && getStockStatus(item) !== 'ok') return false;
        if (statusFilter === 'low' && getStockStatus(item) !== 'low') return false;
        if (statusFilter === 'out' && getStockStatus(item) !== 'out') return false;
        if (statusFilter === 'expiring') {
          const exp = getExpirationStatus(item.expiryDate);
          if (exp !== 'soon' && exp !== 'expired') return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortField === 'name') cmp = a.name.localeCompare(b.name, language);
        else if (sortField === 'quantity') cmp = a.quantity - b.quantity;
        else cmp = a.quantity * a.unitCost - b.quantity * b.unitCost;
        return sortAsc ? cmp : -cmp;
      });
  }, [items, search, categoryFilter, locationFilter, statusFilter, sortField, sortAsc, language]);

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortAsc((prev) => !prev);
    else {
      setSortField(field);
      setSortAsc(field === 'name');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t(language, 'navInventory')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {filteredItems.length} / {items.length}{' '}
            {language === 'en' ? `items in ${workspace.name}` : `productos en ${workspace.name}`}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isBusiness
                  ? t(language, 'searchPlaceholderBiz')
                  : t(language, 'searchPlaceholderHome')
              }
              className="w-full pl-9 pr-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            aria-label={t(language, 'allCategories')}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-700 dark:text-slate-200"
          >
            <option value="all">{t(language, 'allCategories')}</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label={t(language, 'allLocations')}
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-700 dark:text-slate-200"
          >
            <option value="all">{t(language, 'allLocations')}</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: t(language, 'filterAll') },
                { id: 'ok', label: t(language, 'filterOk') },
                { id: 'low', label: t(language, 'filterLow') },
                { id: 'out', label: t(language, 'filterOut') },
                { id: 'expiring', label: t(language, 'filterExpiring') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(search || categoryFilter !== 'all' || locationFilter !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setLocationFilter('all');
                setStatusFilter('all');
              }}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              {t(language, 'clearFilters')}
            </button>
          )}
        </div>
      </section>

      {/* Inventory Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {items.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              {t(language, 'noProductsYet')}
            </p>
            <button
              type="button"
              onClick={onOpenNewProduct}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t(language, 'addFirstProduct')}</span>
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {language === 'en'
              ? 'No items match your active filters.'
              : 'No se encontraron productos con estos filtros.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>{language === 'en' ? 'Product' : 'Producto'}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    {language === 'en' ? 'Category & zone' : 'Categoría y zona'}
                  </th>
                  <th className="py-3 px-3">{language === 'en' ? 'Status' : 'Estado'}</th>
                  <th className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('quantity')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                    >
                      <span>Stock</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('value')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                    >
                      <span>{language === 'en' ? 'Value' : 'Valor'}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3">{language === 'en' ? 'Dates' : 'Fechas'}</th>
                  <th className="py-3 px-4 text-right">{language === 'en' ? 'Actions' : 'Acciones'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredItems.map((item) => {
                  const status = getStockStatus(item);
                  const expStatus = getExpirationStatus(item.expiryDate);
                  const totalCost = item.quantity * item.unitCost;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 max-w-[290px]">
                        <div className="flex items-center gap-3">
                          {item.photoDataUrl ? (
                            <img
                              src={item.photoDataUrl}
                              alt={item.name}
                              className="w-9 h-9 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                              <Package className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              {[item.brand, item.model, item.sku].filter(Boolean).join(' · ') ||
                                item.description ||
                                '—'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {item.category}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">{item.location}</div>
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
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {t(language, 'statusOk')}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onQuickAdjust(item.id, -1)}
                            disabled={item.quantity <= 0}
                            aria-label={`-1 ${item.name}`}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                          >
                            <Minus className="w-3 h-3" />
                          </button>

                          <div className="font-mono tabular-nums text-xs min-w-[78px] text-center">
                            <span className="font-semibold text-sm text-slate-900 dark:text-white">
                              {formatNumber(item.quantity)}
                            </span>{' '}
                            <span className="text-slate-500 dark:text-slate-400">{item.unit}</span>
                            <div className="text-[11px] text-slate-400 dark:text-slate-500">
                              mín. {formatNumber(item.minStock)}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onQuickAdjust(item.id, 1)}
                            aria-label={`+1 ${item.name}`}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {formatCurrency(totalCost, workspace.currency)}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {isBusiness && item.salePrice !== undefined
                            ? `PVP ${formatCurrency(item.salePrice, workspace.currency)}`
                            : `c/u ${formatCurrency(item.unitCost, workspace.currency)}`}
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono tabular-nums text-xs whitespace-nowrap">
                        {item.expiryDate ? (
                          <div
                            className={
                              expStatus === 'expired'
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : expStatus === 'soon'
                                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                  : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            Venc: {formatShortDate(item.expiryDate, language)}
                          </div>
                        ) : null}
                        {item.purchaseDate ? (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500">
                            Comp: {formatShortDate(item.purchaseDate, language)}
                          </div>
                        ) : (
                          !item.expiryDate && <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenDocuments(item)}
                            title={t(language, 'documents')}
                            aria-label={`${t(language, 'documents')} - ${item.name}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-slate-800 transition-colors"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenMovementForItem(item.id)}
                            title={t(language, 'registerMovement')}
                            aria-label={`${t(language, 'registerMovement')} - ${item.name}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-blue-400 dark:hover:bg-slate-800 transition-colors"
                          >
                            <SlidersHorizontal className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            title={t(language, 'edit')}
                            aria-label={`${t(language, 'edit')} ${item.name}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item)}
                            title={t(language, 'delete')}
                            aria-label={`${t(language, 'delete')} ${item.name}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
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
    </div>
  );
};

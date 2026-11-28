import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, RefreshCw, Search } from 'lucide-react';
import { MovementType, StockMovement, Workspace } from '../types/inventory';
import { formatDateTime, formatNumber } from '../utils/inventoryUtils';

interface MovementsViewProps {
  workspace: Workspace;
  movements: StockMovement[];
  onOpenNewMovement: () => void;
}

export const MovementsView: React.FC<MovementsViewProps> = ({
  workspace,
  movements,
  onOpenNewMovement,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MovementType>('all');

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (q) {
        const hay = `${m.itemName} ${m.reason}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movements, search, typeFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Historial de movimientos
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Registro automático de todas las entradas, salidas y ajustes en {workspace.name}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewMovement}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar movimiento</span>
        </button>
      </div>

      {/* Filters */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por producto o motivo..."
            className="w-full pl-9 pr-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'entrada', label: 'Entradas' },
              { id: 'salida', label: 'Salidas' },
              { id: 'ajuste', label: 'Ajustes' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                typeFilter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filteredMovements.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              No hay movimientos que coincidan con tu búsqueda
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Cada vez que sumes o restes existencias, el movimiento quedará guardado aquí.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-3 px-5">Fecha y hora</th>
                  <th className="py-3 px-3">Producto</th>
                  <th className="py-3 px-3">Tipo</th>
                  <th className="py-3 px-3 text-right">Variación</th>
                  <th className="py-3 px-3 text-right">Stock anterior → nuevo</th>
                  <th className="py-3 px-5">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredMovements.map((mov) => {
                  const isPositive = mov.quantityDelta > 0;
                  return (
                    <tr key={mov.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTime(mov.createdAt)}
                      </td>

                      <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">
                        {mov.itemName}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {mov.type === 'entrada' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                            Entrada
                          </span>
                        ) : mov.type === 'salida' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            Salida
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                            <RefreshCw className="w-3.5 h-3.5" />
                            Ajuste
                          </span>
                        )}
                      </td>

                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
                          isPositive
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {isPositive ? `+${formatNumber(mov.quantityDelta)}` : formatNumber(mov.quantityDelta)}{' '}
                        {mov.unit}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatNumber(mov.previousQuantity)} → {formatNumber(mov.newQuantity)}
                      </td>

                      <td className="py-3 px-5 text-xs text-slate-600 dark:text-slate-300">
                        {mov.reason}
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

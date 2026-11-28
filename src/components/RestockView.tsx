import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, ClipboardCopy, PackageCheck, Printer } from 'lucide-react';
import { InventoryItem, MovementType, Workspace } from '../types/inventory';
import {
  formatCurrency,
  formatNumber,
  getStockStatus,
  getSuggestedRestockQty,
} from '../utils/inventoryUtils';

interface RestockViewProps {
  workspace: Workspace;
  items: InventoryItem[];
  onRegisterMovement: (itemId: string, type: MovementType, amount: number, reason: string) => void;
}

export const RestockView: React.FC<RestockViewProps> = ({
  workspace,
  items,
  onRegisterMovement,
}) => {
  const [copied, setCopied] = useState(false);
  const [customAmounts, setCustomAmounts] = useState<Record<string, number>>({});

  const itemsToRestock = useMemo(() => {
    return items
      .filter((item) => {
        const status = getStockStatus(item);
        return status === 'out' || status === 'low';
      })
      .sort((a, b) => a.quantity - b.quantity);
  }, [items]);

  const getAmount = (item: InventoryItem) => {
    return customAmounts[item.id] ?? getSuggestedRestockQty(item);
  };

  const estimatedTotalCost = useMemo(() => {
    return itemsToRestock.reduce((acc, item) => {
      return acc + getAmount(item) * item.unitCost;
    }, 0);
  }, [itemsToRestock, customAmounts]);

  const handleCopyList = async () => {
    const lines = [
      `Lista de compras / reposición — ${workspace.name}`,
      ...itemsToRestock.map((item) => {
        const qty = getAmount(item);
        const supplierText = item.supplier ? ` (${item.supplier})` : '';
        return `- ${item.name}: ${qty} ${item.unit}${supplierText}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRestockAll = () => {
    itemsToRestock.forEach((item) => {
      const qty = getAmount(item);
      if (qty > 0) {
        onRegisterMovement(item.id, 'entrada', qty, 'Reposición desde lista de compras');
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Lista de reposición
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Artículos con stock agotado o debajo de su mínimo configurado
          </p>
        </div>

        {itemsToRestock.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleCopyList}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Lista copiada' : 'Copiar para WhatsApp'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>

            <button
              type="button"
              onClick={handleRestockAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <PackageCheck className="w-4 h-4" />
              <span>Recibir todo al inventario</span>
            </button>
          </div>
        )}
      </div>

      {itemsToRestock.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center">
          <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400 mx-auto" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            No necesitas comprar nada por ahora
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Todos los productos en «{workspace.name}» están por encima de su stock mínimo.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {itemsToRestock.length} artículo(s) por reponer
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              Inversión estimada: {formatCurrency(estimatedTotalCost, workspace.currency)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Producto</th>
                  <th className="py-3 px-3 text-right">Actual / Mínimo</th>
                  <th className="py-3 px-3 text-right">Cantidad a comprar</th>
                  <th className="py-3 px-3 text-right">Costo est.</th>
                  <th className="py-3 px-5 text-right no-print">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {itemsToRestock.map((item) => {
                  const buyQty = getAmount(item);
                  const lineCost = buyQty * item.unitCost;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.category} · {item.location}
                          {item.supplier ? ` · Prov: ${item.supplier}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <span
                          className={
                            item.quantity <= 0
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : 'text-amber-600 dark:text-amber-400 font-semibold'
                          }
                        >
                          {formatNumber(item.quantity)}
                        </span>
                        <span className="text-slate-400">
                          {' '}
                          / {formatNumber(item.minStock)} {item.unit}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            step="any"
                            aria-label={`Cantidad a comprar de ${item.name}`}
                            value={buyQty}
                            onChange={(e) =>
                              setCustomAmounts((prev) => ({
                                ...prev,
                                [item.id]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-20 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-white"
                          />
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {item.unit}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(lineCost, workspace.currency)}
                      </td>

                      <td className="py-3 px-5 text-right whitespace-nowrap no-print">
                        <button
                          type="button"
                          onClick={() =>
                            onRegisterMovement(
                              item.id,
                              'entrada',
                              buyQty,
                              'Compra recibida y sumada al stock'
                            )
                          }
                          disabled={buyQty <= 0}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-medium transition-colors"
                        >
                          Marcar recibido
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

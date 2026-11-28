import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { InventoryItem, MovementType } from '../types/inventory';

interface MovementModalProps {
  open: boolean;
  items: InventoryItem[];
  preselectedItemId?: string | null;
  onClose: () => void;
  onSave: (itemId: string, type: MovementType, amount: number, reason: string) => void;
}

export const MovementModal: React.FC<MovementModalProps> = ({
  open,
  items,
  preselectedItemId,
  onClose,
  onSave,
}) => {
  const [itemId, setItemId] = useState('');
  const [type, setType] = useState<MovementType>('entrada');
  const [amount, setAmount] = useState<number>(1);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) return;
    const defaultId =
      preselectedItemId && items.some((i) => i.id === preselectedItemId)
        ? preselectedItemId
        : items[0]?.id ?? '';
    setItemId(defaultId);
    setType('entrada');
    setAmount(1);
    setReason('');
  }, [open, preselectedItemId, items]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === itemId) ?? null,
    [items, itemId]
  );

  const previewNewQty = useMemo(() => {
    if (!selectedItem) return 0;
    const clean = Math.max(0, Number(amount) || 0);
    if (type === 'entrada') return selectedItem.quantity + clean;
    if (type === 'salida') return Math.max(0, selectedItem.quantity - clean);
    return clean;
  }, [selectedItem, type, amount]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    onSave(selectedItem.id, type, amount, reason);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mov-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="mov-modal-title" className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Registrar movimiento
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Primero agrega al menos un producto en este espacio para poder registrar entradas o salidas.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium"
            >
              Entendido
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="mov-item" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Producto
              </label>
              <select
                id="mov-item"
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.quantity} {item.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tipo de movimiento
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    { id: 'entrada', label: 'Entrada (+)' },
                    { id: 'salida', label: 'Salida (-)' },
                    { id: 'ajuste', label: 'Fijar total' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setType(opt.id)}
                    className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      type === opt.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="mov-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {type === 'ajuste'
                  ? `Nueva cantidad exacta (${selectedItem?.unit ?? 'unidades'})`
                  : `Cantidad (${selectedItem?.unit ?? 'unidades'})`}
              </label>
              <input
                id="mov-amount"
                type="number"
                min={type === 'ajuste' ? 0 : 0.01}
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {selectedItem && (
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Stock resultante</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                  {selectedItem.quantity} → {previewNewQty} {selectedItem.unit}
                </span>
              </div>
            )}

            <div>
              <label htmlFor="mov-reason" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Motivo o referencia
              </label>
              <input
                id="mov-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  type === 'entrada'
                    ? 'Ej. Compra semanal o factura #201'
                    : type === 'salida'
                      ? 'Ej. Consumo de cocina o venta en caja'
                      : 'Ej. Conteo físico mensual'
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                Aplicar movimiento
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

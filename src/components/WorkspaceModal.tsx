import React, { useEffect, useState } from 'react';
import { Building2, Home, Trash2, X } from 'lucide-react';
import { Workspace, WorkspaceMode } from '../types/inventory';

interface WorkspaceModalProps {
  open: boolean;
  editingWorkspace: Workspace | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (values: { name: string; mode: WorkspaceMode; currency: string }) => void;
  onDelete?: () => void;
}

const CURRENCIES = [
  { code: 'USD', label: 'USD — Dólar ($)' },
  { code: 'EUR', label: 'EUR — Euro (€)' },
  { code: 'MXN', label: 'MXN — Peso mexicano ($)' },
  { code: 'COP', label: 'COP — Peso colombiano ($)' },
  { code: 'ARS', label: 'ARS — Peso argentino ($)' },
  { code: 'CLP', label: 'CLP — Peso chileno ($)' },
  { code: 'PEN', label: 'PEN — Sol peruano (S/)' },
];

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({
  open,
  editingWorkspace,
  canDelete,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [mode, setMode] = useState<WorkspaceMode>('hogar');
  const [currency, setCurrency] = useState('USD');

  useEffect(() => {
    if (!open) return;
    if (editingWorkspace) {
      setName(editingWorkspace.name);
      setMode(editingWorkspace.mode);
      setCurrency(editingWorkspace.currency);
    } else {
      setName('');
      setMode('hogar');
      setCurrency('USD');
    }
  }, [open, editingWorkspace]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({ name: name.trim(), mode, currency });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ws-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="ws-modal-title" className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {editingWorkspace ? 'Configurar espacio' : 'Crear nuevo espacio'}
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label htmlFor="ws-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Nombre del espacio
            </label>
            <input
              id="ws-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Casa Familiar, Bodega Sur, Cafetería..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
              Tipo de inventario
            </span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('hogar')}
                className={`flex items-start gap-3 p-3.5 rounded-lg border text-left transition-colors ${
                  mode === 'hogar'
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Home className={`w-5 h-5 shrink-0 mt-0.5 ${mode === 'hogar' ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500'}`} />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">Hogar</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Alacena, limpieza, vencimientos y compras
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('negocio')}
                className={`flex items-start gap-3 p-3.5 rounded-lg border text-left transition-colors ${
                  mode === 'negocio'
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Building2 className={`w-5 h-5 shrink-0 mt-0.5 ${mode === 'negocio' ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500'}`} />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">Negocio</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    SKU, proveedores, costos y precios de venta
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="ws-currency" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Moneda principal
            </label>
            <select
              id="ws-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            {editingWorkspace && canDelete && onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Eliminar espacio</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                {editingWorkspace ? 'Guardar cambios' : 'Crear espacio'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

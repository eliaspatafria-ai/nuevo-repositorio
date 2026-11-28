import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { InventoryItem, Workspace } from '../types/inventory';

interface CategoriesLocationsViewProps {
  workspace: Workspace;
  items: InventoryItem[];
  onAddEntry: (kind: 'categories' | 'locations', value: string) => void;
  onRemoveEntry: (kind: 'categories' | 'locations', value: string) => void;
}

export const CategoriesLocationsView: React.FC<CategoriesLocationsViewProps> = ({
  workspace,
  items,
  onAddEntry,
  onRemoveEntry,
}) => {
  const [newCategory, setNewCategory] = useState('');
  const [newLocation, setNewLocation] = useState('');

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item) => {
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    });
    return map;
  }, [items]);

  const locationCounts = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item) => {
      map.set(item.location, (map.get(item.location) ?? 0) + 1);
    });
    return map;
  }, [items]);

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    onAddEntry('categories', newCategory);
    setNewCategory('');
  };

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocation.trim()) return;
    onAddEntry('locations', newLocation);
    setNewLocation('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Categorías y ubicaciones
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Organiza cómo clasificas y guardas tus productos en {workspace.name}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Categories */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Categorías
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Ejemplos: Alacena, Limpieza, Bebidas, Electrónica
          </p>

          <form onSubmit={handleAddCategory} className="mt-4 flex gap-2">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Nueva categoría..."
              className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar</span>
            </button>
          </form>

          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {workspace.categories.map((cat) => {
              const count = categoryCounts.get(cat) ?? 0;
              return (
                <li key={cat} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{cat}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                      {count} prod.
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveEntry('categories', cat)}
                      disabled={count > 0}
                      title={
                        count > 0
                          ? 'No puedes quitar una categoría que tiene productos asignados'
                          : 'Quitar categoría'
                      }
                      aria-label={`Quitar categoría ${cat}`}
                      className="p-1 rounded text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Locations */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Ubicaciones / Zonas
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Ejemplos: Refrigerador, Alacena, Bodega Central, Estante A1
          </p>

          <form onSubmit={handleAddLocation} className="mt-4 flex gap-2">
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="Nueva ubicación..."
              className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar</span>
            </button>
          </form>

          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {workspace.locations.map((loc) => {
              const count = locationCounts.get(loc) ?? 0;
              return (
                <li key={loc} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{loc}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                      {count} prod.
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveEntry('locations', loc)}
                      disabled={count > 0}
                      title={
                        count > 0
                          ? 'No puedes quitar una ubicación que tiene productos asignados'
                          : 'Quitar ubicación'
                      }
                      aria-label={`Quitar ubicación ${loc}`}
                      className="p-1 rounded text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
};

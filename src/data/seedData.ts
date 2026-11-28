import { WorkspaceMode } from '../types/inventory';

export const DEFAULT_CATEGORIES_BY_MODE: Record<WorkspaceMode, string[]> = {
  hogar: ['Alacena', 'Refrigerados', 'Limpieza', 'Botiquín', 'Higiene Personal', 'Herramientas'],
  negocio: ['Bebidas', 'Abarrotes', 'Electrónica', 'Papelería', 'Empaques', 'Insumos'],
};

export const DEFAULT_LOCATIONS_BY_MODE: Record<WorkspaceMode, string[]> = {
  hogar: ['Cocina · Alacena', 'Refrigerador', 'Cuarto de Lavado', 'Baño Principal', 'Cochera'],
  negocio: ['Estante A1', 'Estante B2', 'Bodega Central', 'Vitrina Mostrador', 'Cámara Fría'],
};

export const COMMON_UNITS: string[] = [
  'unidades',
  'paquetes',
  'cajas',
  'kg',
  'g',
  'litros',
  'ml',
  'frascos',
  'bolsas',
  'rollos',
];

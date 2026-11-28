import { ExpirationStatus, InventoryItem, Language, StockMovement, StockStatus } from '../types/inventory';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function getStockStatus(item: InventoryItem): StockStatus {
  if (item.quantity <= 0) return 'out';
  if (item.quantity <= item.minStock) return 'low';
  return 'ok';
}

export const MIN_VALID_DATE_YEAR = 1900;
export const MAX_VALID_DATE_YEAR = 2100;

export function getLocalTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface ParsedIsoDate {
  year: number;
  month: number;
  day: number;
  iso: string;
  localDate: Date;
}

export function parseStrictIsoDate(dateStr?: string): ParsedIsoDate | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < MIN_VALID_DATE_YEAR ||
    year > MAX_VALID_DATE_YEAR ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const localDate = new Date(year, month - 1, day);
  if (
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day, iso: trimmed, localDate };
}

export function validateDateInput(
  rawValue: string | undefined,
  options: {
    allowEmpty?: boolean;
    allowFuture?: boolean;
    fieldLabelEs: string;
    fieldLabelEn: string;
    language?: Language;
  }
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = (rawValue ?? '').trim();
  const isEs = (options.language ?? 'es') === 'es';
  const allowEmpty = options.allowEmpty !== false;
  const allowFuture = options.allowFuture !== false;

  if (!trimmed) {
    if (allowEmpty) return { ok: true, value: '' };
    return {
      ok: false,
      error: isEs
        ? `Debes ingresar una ${options.fieldLabelEs} válida.`
        : `Please enter a valid ${options.fieldLabelEn}.`,
    };
  }

  const parsed = parseStrictIsoDate(trimmed);
  if (!parsed) {
    return {
      ok: false,
      error: isEs
        ? `La ${options.fieldLabelEs} debe ser una fecha real entre ${MIN_VALID_DATE_YEAR} y ${MAX_VALID_DATE_YEAR} (o quedar vacía).`
        : `${options.fieldLabelEn} must be a valid date between ${MIN_VALID_DATE_YEAR} and ${MAX_VALID_DATE_YEAR} (or left empty).`,
    };
  }

  if (!allowFuture) {
    const todayIso = getLocalTodayIsoDate();
    if (parsed.iso > todayIso) {
      return {
        ok: false,
        error: isEs
          ? `La ${options.fieldLabelEs} no puede ser una fecha futura (máximo hoy: ${formatShortDate(todayIso, 'es')}).`
          : `${options.fieldLabelEn} cannot be in the future (latest allowed: ${formatShortDate(todayIso, 'en')}).`,
      };
    }
  }

  return { ok: true, value: parsed.iso };
}

export function normalizeOptionalAiDate(rawDate?: string, allowFuture = true): string {
  const parsed = parseStrictIsoDate(rawDate);
  if (!parsed) return '';
  if (!allowFuture && parsed.iso > getLocalTodayIsoDate()) return '';
  return parsed.iso;
}

export function getDateDiffDays(dateStr?: string): number | null {
  const parsed = parseStrictIsoDate(dateStr);
  if (!parsed) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((parsed.localDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getExpirationStatus(expiryDate?: string, soonDays = 15): ExpirationStatus {
  const diffDays = getDateDiffDays(expiryDate);
  if (diffDays === null) return 'none';
  if (diffDays < 0) return 'expired';
  if (diffDays <= soonDays) return 'soon';
  return 'ok';
}

export function getWarrantyStatus(warrantyDate?: string, soonDays = 30): ExpirationStatus {
  return getExpirationStatus(warrantyDate, soonDays);
}

export function formatCurrency(amount: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat('es-EC', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('es-EC', {
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDateTime(iso: string, language: Language = 'es'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(dateStr?: string, language: Language = 'es'): string {
  if (!dateStr || !dateStr.trim()) return '—';
  const trimmed = dateStr.trim();

  // Strictly handle YYYY-MM-DD in local time (no UTC day-shift) and guard unrealistic years
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = parseStrictIsoDate(trimmed);
    if (!parsed) {
      return language === 'en' ? 'Invalid date' : 'Fecha inválida';
    }
    return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'es-EC', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(parsed.localDate);
  }

  // Handle full ISO timestamps (e.g. subscription.currentPeriodEnd / audit createdAt)
  const timestamp = new Date(trimmed);
  if (Number.isNaN(timestamp.getTime())) {
    return language === 'en' ? 'Invalid date' : 'Fecha inválida';
  }
  const tsYear = timestamp.getFullYear();
  if (tsYear < MIN_VALID_DATE_YEAR || tsYear > MAX_VALID_DATE_YEAR) {
    return language === 'en' ? 'Invalid date' : 'Fecha inválida';
  }
  return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(timestamp);
}

export function getSuggestedRestockQty(item: InventoryItem): number {
  const target = Math.max(item.minStock * 2, item.minStock + 1, 1);
  return Math.max(1, target - item.quantity);
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildInventoryCsv(items: InventoryItem[]): string {
  const headers = [
    'Producto',
    'Marca',
    'Modelo',
    'SKU',
    'Descripción',
    'Categoría',
    'Ubicación',
    'Cantidad Actual',
    'Stock Mínimo',
    'Unidad',
    'Costo Unitario',
    'Valor Total',
    'Precio Venta',
    'Proveedor',
    'Fecha Compra',
    'Fecha Garantía',
    'Fecha Vencimiento',
  ];

  const rows = items.map((item) => [
    escapeCsvCell(item.name),
    escapeCsvCell(item.brand),
    escapeCsvCell(item.model),
    escapeCsvCell(item.sku),
    escapeCsvCell(item.description),
    escapeCsvCell(item.category),
    escapeCsvCell(item.location),
    escapeCsvCell(item.quantity),
    escapeCsvCell(item.minStock),
    escapeCsvCell(item.unit),
    escapeCsvCell(item.unitCost.toFixed(2)),
    escapeCsvCell((item.quantity * item.unitCost).toFixed(2)),
    escapeCsvCell(item.salePrice !== undefined ? item.salePrice.toFixed(2) : ''),
    escapeCsvCell(item.supplier),
    escapeCsvCell(item.purchaseDate),
    escapeCsvCell(item.warrantyDate),
    escapeCsvCell(item.expiryDate),
  ]);

  return '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function buildMovementsCsv(movements: StockMovement[]): string {
  const headers = [
    'Fecha',
    'Producto',
    'Tipo',
    'Variación',
    'Stock Anterior',
    'Stock Nuevo',
    'Unidad',
    'Motivo',
  ];

  const rows = movements.map((m) => [
    escapeCsvCell(formatDateTime(m.createdAt)),
    escapeCsvCell(m.itemName),
    escapeCsvCell(m.type),
    escapeCsvCell(m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta),
    escapeCsvCell(m.previousQuantity),
    escapeCsvCell(m.newQuantity),
    escapeCsvCell(m.unit),
    escapeCsvCell(m.reason),
  ]);

  return '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

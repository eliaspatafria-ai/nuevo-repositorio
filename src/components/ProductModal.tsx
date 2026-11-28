import React, { useEffect, useState } from 'react';
import { Camera, Check, FileSearch, Lock, Sparkles, Trash2, X } from 'lucide-react';
import { COMMON_UNITS } from '../data/seedData';
import { t } from '../i18n/translations';
import {
  AiDocumentExtraction,
  AiDocumentLineItem,
  AiProductSuggestion,
  InventoryItem,
  Language,
  ProductFormValues,
  SCHEMA_LIMITS,
  Workspace,
} from '../types/inventory';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import {
  getLocalTodayIsoDate,
  MAX_VALID_DATE_YEAR,
  MIN_VALID_DATE_YEAR,
  normalizeOptionalAiDate,
  validateDateInput,
} from '../utils/inventoryUtils';

interface ProductModalProps {
  open: boolean;
  workspace: Workspace;
  editingItem: InventoryItem | null;
  language: Language;
  hasConfirmedPro: boolean;
  isAtFreeLimit: boolean;
  getIdToken: () => Promise<string | null>;
  onClose: () => void;
  onSave: (values: ProductFormValues) => Promise<{ ok: boolean; error?: string } | void>;
  onGoToPlans: () => void;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  open,
  workspace,
  editingItem,
  language,
  hasConfirmedPro,
  isAtFreeLimit,
  getIdToken,
  onClose,
  onSave,
  onGoToPlans,
}) => {
  const isBusiness = workspace.mode === 'negocio';
  const isEs = language === 'es';
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Temporary preview image used for AI scanning even if user is on Free plan
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AiProductSuggestion | null>(null);
  const [aiDocExtraction, setAiDocExtraction] = useState<AiDocumentExtraction | null>(null);
  const [aiConfirmedApplied, setAiConfirmedApplied] = useState(false);

  const [values, setValues] = useState<ProductFormValues>({
    name: '',
    description: '',
    brand: '',
    model: '',
    sku: '',
    category: workspace.categories[0] ?? 'General',
    location: workspace.locations[0] ?? 'Principal',
    quantity: 1,
    minStock: 1,
    unit: 'unidades',
    unitCost: 0,
    salePrice: '',
    supplier: '',
    purchaseDate: '',
    warrantyDate: '',
    expiryDate: '',
    photoDataUrl: '',
    aiSuggested: false,
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAiLoading(false);
    setAiSuggestion(null);
    setAiDocExtraction(null);
    setAiConfirmedApplied(false);

    if (editingItem) {
      setScanPreviewUrl(editingItem.photoDataUrl ?? '');
      setValues({
        name: editingItem.name,
        description: editingItem.description ?? '',
        brand: editingItem.brand ?? '',
        model: editingItem.model ?? '',
        sku: editingItem.sku ?? '',
        category: editingItem.category,
        location: editingItem.location,
        quantity: editingItem.quantity,
        minStock: editingItem.minStock,
        unit: editingItem.unit,
        unitCost: editingItem.unitCost,
        salePrice: editingItem.salePrice !== undefined ? String(editingItem.salePrice) : '',
        supplier: editingItem.supplier ?? '',
        purchaseDate: editingItem.purchaseDate ?? '',
        warrantyDate: editingItem.warrantyDate ?? '',
        expiryDate: editingItem.expiryDate ?? '',
        photoDataUrl: editingItem.photoDataUrl ?? '',
        aiSuggested: editingItem.aiSuggested ?? false,
      });
    } else {
      setScanPreviewUrl('');
      setValues({
        name: '',
        description: '',
        brand: '',
        model: '',
        sku: '',
        category: workspace.categories[0] ?? 'General',
        location: workspace.locations[0] ?? 'Principal',
        quantity: 1,
        minStock: 1,
        unit: 'unidades',
        unitCost: 0,
        salePrice: '',
        supplier: '',
        purchaseDate: getLocalTodayIsoDate(),
        warrantyDate: '',
        expiryDate: '',
        photoDataUrl: '',
        aiSuggested: false,
      });
    }
  }, [open, editingItem, workspace]);

  if (!open) return null;

  const blockedByFreeLimit = !editingItem && isAtFreeLimit;
  const activePreview = hasConfirmedPro ? values.photoDataUrl : scanPreviewUrl;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setAiSuggestion(null);
    setAiDocExtraction(null);
    setAiConfirmedApplied(false);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setScanPreviewUrl(compressed);
      if (hasConfirmedPro) {
        setValues((prev) => ({ ...prev, photoDataUrl: compressed }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    }
    e.target.value = '';
  };

  const handleAnalyzeProductPhoto = async () => {
    const imageToAnalyze = activePreview;
    if (!imageToAnalyze) return;
    setAiLoading(true);
    setError(null);
    setAiDocExtraction(null);
    setAiConfirmedApplied(false);
    try {
      const token = await getIdToken();
      if (!token) {
        throw new Error(
          isEs ? 'Debes iniciar sesión para usar la IA.' : 'Sign in required for AI analysis.'
        );
      }
      const res = await fetch('/api/ai/analyze-product', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          imageDataUrl: imageToAnalyze,
          mode: workspace.mode,
          language,
          categories: workspace.categories,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        suggestion?: AiProductSuggestion;
      };
      if (!res.ok || !data.ok || !data.suggestion) {
        throw new Error(
          data.error ??
            (isEs ? 'No se pudo analizar la fotografía.' : 'Could not analyze product photo.')
        );
      }
      setAiSuggestion(data.suggestion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleScanLabelOrReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setAiLoading(true);
    setError(null);
    setAiSuggestion(null);
    setAiConfirmedApplied(false);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      const token = await getIdToken();
      if (!token) {
        throw new Error(
          isEs ? 'Debes iniciar sesión para usar la IA.' : 'Sign in required for AI OCR.'
        );
      }
      const res = await fetch('/api/ai/analyze-document', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          imageDataUrl: compressed,
          language,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        extraction?: AiDocumentExtraction;
      };
      if (!res.ok || !data.ok || !data.extraction) {
        throw new Error(
          data.error ??
            (isEs ? 'No se pudo leer la etiqueta o factura.' : 'Could not read label or receipt.')
        );
      }
      setAiDocExtraction(data.extraction);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error leyendo documento.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyProductSuggestion = () => {
    if (!aiSuggestion) return;
    setValues((prev) => ({
      ...prev,
      name: aiSuggestion.name || prev.name,
      brand: aiSuggestion.brand || prev.brand,
      model: aiSuggestion.model || prev.model,
      category: aiSuggestion.category || prev.category,
      description: aiSuggestion.description || prev.description,
      unit: aiSuggestion.estimatedUnit || prev.unit,
      aiSuggested: true,
    }));
    setAiConfirmedApplied(true);
    setAiSuggestion(null);
  };

  const applyReceiptLineItem = (item: AiDocumentLineItem) => {
    if (!aiDocExtraction) return;
    const cleanIssueDate = normalizeOptionalAiDate(aiDocExtraction.issueDate, false);
    const cleanExpiryDate = normalizeOptionalAiDate(
      item.expiryDate || aiDocExtraction.expiryDate,
      true
    );
    setValues((prev) => ({
      ...prev,
      name: item.name || prev.name,
      brand: item.brand || prev.brand,
      model: item.model || prev.model,
      quantity: item.quantity > 0 ? item.quantity : prev.quantity,
      unitCost: item.unitCost > 0 ? item.unitCost : prev.unitCost,
      supplier: aiDocExtraction.issuer || prev.supplier,
      purchaseDate: cleanIssueDate || prev.purchaseDate,
      expiryDate: cleanExpiryDate || prev.expiryDate,
      aiSuggested: true,
    }));
    setAiConfirmedApplied(true);
    setAiDocExtraction(null);
  };

  const todayIso = getLocalTodayIsoDate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!values.name.trim() || blockedByFreeLimit) return;

    const purchaseCheck = validateDateInput(values.purchaseDate, {
      allowEmpty: true,
      allowFuture: false,
      fieldLabelEs: 'fecha de compra',
      fieldLabelEn: 'Purchase date',
      language,
    });
    if (purchaseCheck.ok === false) {
      setError(purchaseCheck.error);
      return;
    }

    const expiryCheck = validateDateInput(values.expiryDate, {
      allowEmpty: true,
      allowFuture: true,
      fieldLabelEs: 'fecha de vencimiento',
      fieldLabelEn: 'Expiration date',
      language,
    });
    if (expiryCheck.ok === false) {
      setError(expiryCheck.error);
      return;
    }

    const warrantyCheck = hasConfirmedPro
      ? validateDateInput(values.warrantyDate, {
          allowEmpty: true,
          allowFuture: true,
          fieldLabelEs: 'fecha de garantía',
          fieldLabelEn: 'Warranty date',
          language,
        })
      : { ok: true as const, value: values.warrantyDate };
    if (warrantyCheck.ok === false) {
      setError(warrantyCheck.error);
      return;
    }

    setSaving(true);
    setError(null);
    const res = await onSave({
      ...values,
      purchaseDate: purchaseCheck.value,
      expiryDate: expiryCheck.value,
      warrantyDate: warrantyCheck.value,
    });
    setSaving(false);
    if (res && !res.ok) {
      setError(res.error ?? 'Error al guardar el producto.');
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl my-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="product-modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-white"
            >
              {editingItem
                ? isEs
                  ? 'Editar producto'
                  : 'Edit product'
                : isEs
                  ? 'Agregar nuevo producto'
                  : 'Add new product'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {workspace.name} · {isBusiness ? t(language, 'modeBusiness') : t(language, 'modeHome')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {blockedByFreeLimit ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isEs
                ? 'Límite del Plan Gratis alcanzado (50 productos)'
                : 'Free Plan Limit Reached (50 products)'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
              {isEs
                ? 'Tu cuenta en Plan Gratis incluye hasta 50 productos en la nube. Mejora a Plan Pro ($3,99/mes) para productos ilimitados.'
                : 'Your Free account allows up to 50 cloud products. Upgrade to Plan Pro ($3.99/mo) for unlimited items.'}
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToPlans();
              }}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
            >
              <span>{t(language, 'viewPlansBtn')}</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {/* Photo & AI Assistant row */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                {activePreview ? (
                  <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                    <img
                      src={activePreview}
                      alt={values.name || 'Producto'}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setScanPreviewUrl('');
                        setValues((prev) => ({ ...prev, photoDataUrl: '' }));
                      }}
                      aria-label="Quitar foto"
                      className="absolute top-0.5 right-0.5 p-1 rounded bg-slate-900/75 text-white hover:bg-red-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-slate-400 shrink-0">
                    <Camera className="w-5 h-5" />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {isEs ? 'Fotografía e Inteligencia Artificial' : 'Product photo & AI recognition'}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {hasConfirmedPro
                      ? isEs
                        ? 'La foto se guarda en la nube y puedes identificar el producto con IA.'
                        : 'Saved to cloud; use AI to detect name, brand, model, and category.'
                      : isEs
                        ? 'Puedes analizar fotos con IA gratis; guardar la foto en la nube requiere Plan Pro.'
                        : 'AI scanning works anytime; storing photos in cloud requires Pro Plan.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isEs ? 'Subir / tomar foto' : 'Upload / take photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                </label>

                {activePreview && (
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleAnalyzeProductPhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {aiLoading
                        ? isEs
                          ? 'Analizando...'
                          : 'Analyzing...'
                        : isEs
                          ? 'Reconocer con IA'
                          : 'Identify with AI'}
                    </span>
                  </button>
                )}

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
                  <FileSearch className="w-3.5 h-3.5" />
                  <span>{isEs ? 'Leer etiqueta / factura' : 'Scan label / receipt'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleScanLabelOrReceipt}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Mandatory User Confirmation Panel for AI Product Recognition */}
            {aiSuggestion && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {isEs
                          ? 'Sugerencia de IA — Confirma los datos antes de guardar'
                          : 'AI Suggestion — Confirm details before saving'}
                      </span>
                    </div>
                    {aiSuggestion.confidenceNote && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                        {aiSuggestion.confidenceNote}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiSuggestion(null)}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    aria-label="Descartar sugerencia"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">
                      {isEs ? 'Nombre' : 'Name'}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {aiSuggestion.name || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">
                      {isEs ? 'Marca / Modelo' : 'Brand / Model'}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {[aiSuggestion.brand, aiSuggestion.model].filter(Boolean).join(' ') || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">
                      {isEs ? 'Categoría y Unidad' : 'Category & Unit'}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {aiSuggestion.category || '—'} · {aiSuggestion.estimatedUnit || 'unidades'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAiSuggestion(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    {isEs ? 'Ignorar' : 'Dismiss'}
                  </button>
                  <button
                    type="button"
                    onClick={applyProductSuggestion}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {isEs ? 'Aplicar al formulario y revisar' : 'Apply to form & review'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Mandatory User Confirmation Panel for AI Label / Receipt OCR */}
            {aiDocExtraction && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                      <FileSearch className="w-3.5 h-3.5" />
                      <span>
                        {isEs
                          ? 'Lectura de etiqueta o factura — Elige un producto para confirmar'
                          : 'Label / receipt scan — Select an item to confirm'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                      {aiDocExtraction.issuer ? `${aiDocExtraction.issuer} · ` : ''}
                      {aiDocExtraction.issueDate ? `${aiDocExtraction.issueDate} · ` : ''}
                      {aiDocExtraction.detectedItems.length}{' '}
                      {isEs ? 'producto(s) detectado(s)' : 'item(s) detected'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiDocExtraction(null)}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {aiDocExtraction.detectedItems.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {isEs
                      ? 'No se detectaron líneas de productos claras en esa imagen. Puedes ingresar los datos manualmente.'
                      : 'No clear line items detected in this image. You can fill in the fields manually.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-blue-200/70 dark:divide-blue-900 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900">
                    {aiDocExtraction.detectedItems.map((det, idx) => (
                      <li
                        key={`${det.name}-${idx}`}
                        className="p-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-white truncate">
                            {det.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {[det.brand, det.model].filter(Boolean).join(' · ') || '—'} ·{' '}
                            {isEs ? 'Cant.' : 'Qty'} {det.quantity || 1}
                            {det.unitCost > 0 ? ` · $${det.unitCost.toFixed(2)}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => applyReceiptLineItem(det)}
                          className="px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          {isEs ? 'Usar datos' : 'Use item'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {aiConfirmedApplied && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  {isEs
                    ? 'Datos cargados por IA. Verifica cada campo abajo antes de presionar Guardar.'
                    : 'AI fields applied. Review each field below before clicking Save.'}
                </span>
              </div>
            )}

            {/* Name & SKU */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className={isBusiness ? 'sm:col-span-2' : 'sm:col-span-3'}>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Nombre del producto' : 'Product name'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.ITEM_NAME_MAX}
                  value={values.name}
                  onChange={(e) => setValues({ ...values, name: e.target.value })}
                  placeholder={
                    isBusiness ? 'Ej. Cafetera Espresso Pro' : 'Ej. Refrigeradora Inverter 420L'
                  }
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {isBusiness && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    SKU / Código
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.ITEM_SKU_MAX}
                    value={values.sku}
                    onChange={(e) => setValues({ ...values, sku: e.target.value })}
                    placeholder="Ej. ELE-204"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}
            </div>

            {/* Brand, Model, Description */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Marca' : 'Brand'}
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.ITEM_BRAND_MAX}
                  value={values.brand}
                  onChange={(e) => setValues({ ...values, brand: e.target.value })}
                  placeholder="Ej. Samsung, Bosch, Sony..."
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Modelo' : 'Model'}
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.ITEM_MODEL_MAX}
                  value={values.model}
                  onChange={(e) => setValues({ ...values, model: e.target.value })}
                  placeholder="Ej. RT38K5930S8"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {isEs ? 'Descripción' : 'Description'}
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.ITEM_DESC_MAX}
                value={values.description}
                onChange={(e) => setValues({ ...values, description: e.target.value })}
                placeholder={
                  isEs
                    ? 'Color, capacidad, número de serie o detalles útiles'
                    : 'Color, capacity, serial details, or notes'
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {/* Category & Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Categoría' : 'Category'}
                </label>
                <input
                  list="ws-cats-list"
                  maxLength={SCHEMA_LIMITS.CATEGORY_MAX}
                  value={values.category}
                  onChange={(e) => setValues({ ...values, category: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <datalist id="ws-cats-list">
                  {workspace.categories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Ubicación' : 'Location'}
                </label>
                <input
                  list="ws-locs-list"
                  maxLength={SCHEMA_LIMITS.LOCATION_MAX}
                  value={values.location}
                  onChange={(e) => setValues({ ...values, location: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <datalist id="ws-locs-list">
                  {workspace.locations.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Quantity, Min Stock, Unit, Cost */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Cantidad' : 'Quantity'}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={values.quantity}
                  onChange={(e) => setValues({ ...values, quantity: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Stock mínimo' : 'Min stock'}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={values.minStock}
                  onChange={(e) => setValues({ ...values, minStock: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Unidad' : 'Unit'}
                </label>
                <input
                  list="units-list"
                  maxLength={SCHEMA_LIMITS.UNIT_MAX}
                  value={values.unit}
                  onChange={(e) => setValues({ ...values, unit: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
                <datalist id="units-list">
                  {COMMON_UNITS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs
                    ? `Precio / Costo (${workspace.currency})`
                    : `Price / Cost (${workspace.currency})`}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={values.unitCost}
                  onChange={(e) => setValues({ ...values, unitCost: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            {isBusiness && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {isEs
                      ? `Precio de venta (${workspace.currency})`
                      : `Sale price (${workspace.currency})`}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={values.salePrice}
                    onChange={(e) => setValues({ ...values, salePrice: e.target.value })}
                    placeholder={isEs ? 'Opcional' : 'Optional'}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {isEs ? 'Proveedor' : 'Supplier'}
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.SUPPLIER_MAX}
                    value={values.supplier}
                    onChange={(e) => setValues({ ...values, supplier: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>
            )}

            {/* Purchase date, Expiry date, Warranty date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {isEs ? 'Fecha de compra' : 'Purchase date'}
                  </label>
                  {values.purchaseDate && (
                    <button
                      type="button"
                      onClick={() => setValues({ ...values, purchaseDate: '' })}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      {isEs ? 'Limpiar' : 'Clear'}
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  min={`${MIN_VALID_DATE_YEAR}-01-01`}
                  max={todayIso}
                  value={values.purchaseDate}
                  onChange={(e) => setValues({ ...values, purchaseDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {isEs ? 'Opcional · Hoy o anterior' : 'Optional · Today or earlier'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {isEs ? 'Fecha de vencimiento' : 'Expiration date'}
                  </label>
                  {values.expiryDate && (
                    <button
                      type="button"
                      onClick={() => setValues({ ...values, expiryDate: '' })}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      {isEs ? 'Limpiar' : 'Clear'}
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  min={`${MIN_VALID_DATE_YEAR}-01-01`}
                  max={`${MAX_VALID_DATE_YEAR}-12-31`}
                  value={values.expiryDate}
                  onChange={(e) => setValues({ ...values, expiryDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {isEs ? 'Opcional (puedes dejarlo vacío)' : 'Optional (can be left empty)'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>{isEs ? 'Fin de garantía' : 'Warranty end'}</span>
                    {!hasConfirmedPro && (
                      <span className="text-[11px] text-amber-600 dark:text-amber-400">Pro</span>
                    )}
                  </label>
                  {hasConfirmedPro && values.warrantyDate && (
                    <button
                      type="button"
                      onClick={() => setValues({ ...values, warrantyDate: '' })}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      {isEs ? 'Limpiar' : 'Clear'}
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  min={`${MIN_VALID_DATE_YEAR}-01-01`}
                  max={`${MAX_VALID_DATE_YEAR}-12-31`}
                  disabled={!hasConfirmedPro}
                  value={values.warrantyDate}
                  onChange={(e) => setValues({ ...values, warrantyDate: e.target.value })}
                  title={
                    hasConfirmedPro
                      ? ''
                      : isEs
                        ? 'Disponible con Plan Pro confirmado'
                        : 'Available with confirmed Pro Plan'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono disabled:opacity-50"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {t(language, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {saving ? '...' : t(language, 'save')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

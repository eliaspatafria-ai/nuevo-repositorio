import React, { useEffect, useState } from 'react';
import { Check, Download, FileText, Lock, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { t } from '../i18n/translations';
import {
  AiDocumentExtraction,
  DocumentFormValues,
  DocumentType,
  InventoryItem,
  Language,
  ProductDocument,
} from '../types/inventory';
import { readAttachmentToDataUrl } from '../utils/imageUtils';
import {
  formatShortDate,
  getLocalTodayIsoDate,
  MAX_VALID_DATE_YEAR,
  MIN_VALID_DATE_YEAR,
  normalizeOptionalAiDate,
  validateDateInput,
} from '../utils/inventoryUtils';

interface DocumentsModalProps {
  open: boolean;
  item: InventoryItem | null;
  language: Language;
  hasConfirmedPro: boolean;
  getIdToken: () => Promise<string | null>;
  subscribeToDocs: (itemId: string, cb: (docs: ProductDocument[]) => void) => () => void;
  onAddDocument: (itemId: string, values: DocumentFormValues) => Promise<{ ok: boolean; error?: string }>;
  onDeleteDocument: (itemId: string, docId: string) => Promise<void>;
  onGoToPlans: () => void;
  onClose: () => void;
}

export const DocumentsModal: React.FC<DocumentsModalProps> = ({
  open,
  item,
  language,
  hasConfirmedPro,
  getIdToken,
  subscribeToDocs,
  onAddDocument,
  onDeleteDocument,
  onGoToPlans,
  onClose,
}) => {
  const isEs = language === 'es';
  const [docs, setDocs] = useState<ProductDocument[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [aiReading, setAiReading] = useState(false);
  const [aiReviewNotice, setAiReviewNotice] = useState(false);

  const [values, setValues] = useState<DocumentFormValues>({
    title: '',
    docType: 'invoice',
    issuer: '',
    docNumber: '',
    issueDate: '',
    expiryDate: '',
    notes: '',
    fileDataUrl: '',
    fileName: '',
  });

  useEffect(() => {
    if (!open || !item || !hasConfirmedPro) {
      setDocs([]);
      return;
    }
    const unsub = subscribeToDocs(item.id, setDocs);
    return () => unsub();
  }, [open, item, hasConfirmedPro, subscribeToDocs]);

  if (!open || !item) return null;

  const docTypeLabels: Record<DocumentType, string> = {
    invoice: isEs ? 'Factura / Boleta' : 'Invoice / Receipt',
    warranty: isEs ? 'Garantía' : 'Warranty',
    manual: 'Manual',
    other: isEs ? 'Otro' : 'Other',
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setAiReviewNotice(false);
    try {
      const { dataUrl, fileName } = await readAttachmentToDataUrl(file);
      setValues((prev) => ({
        ...prev,
        fileDataUrl: dataUrl,
        fileName,
        title: prev.title || fileName,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el archivo.');
    }
    e.target.value = '';
  };

  const handleAnalyzeWithAi = async () => {
    if (!values.fileDataUrl) return;
    setAiReading(true);
    setError(null);
    setAiReviewNotice(false);
    try {
      const token = await getIdToken();
      if (!token) {
        throw new Error(isEs ? 'Sesión no válida.' : 'Invalid session.');
      }
      const res = await fetch('/api/ai/analyze-document', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          imageDataUrl: values.fileDataUrl,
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
            (isEs ? 'No se pudo leer el documento con IA.' : 'Could not read document with AI.')
        );
      }
      const ext = data.extraction;
      const validDocType: DocumentType =
        ext.docType === 'warranty' || ext.docType === 'manual' || ext.docType === 'other'
          ? ext.docType
          : 'invoice';

      const cleanIssueDate = normalizeOptionalAiDate(ext.issueDate, false);
      const cleanExpiryDate = normalizeOptionalAiDate(ext.expiryDate, true);

      setValues((prev) => ({
        ...prev,
        title: ext.title || prev.title,
        docType: validDocType,
        issuer: ext.issuer || prev.issuer,
        docNumber: ext.docNumber || prev.docNumber,
        issueDate: cleanIssueDate || prev.issueDate,
        expiryDate: cleanExpiryDate || prev.expiryDate,
      }));
      setAiReviewNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de lectura IA.');
    } finally {
      setAiReading(false);
    }
  };

  const todayIso = getLocalTodayIsoDate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!values.title.trim()) return;

    const issueCheck = validateDateInput(values.issueDate, {
      allowEmpty: true,
      allowFuture: false,
      fieldLabelEs: 'fecha de emisión',
      fieldLabelEn: 'Issue date',
      language,
    });
    if (issueCheck.ok === false) {
      setError(issueCheck.error);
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

    setSaving(true);
    setError(null);
    const res = await onAddDocument(item.id, {
      ...values,
      issueDate: issueCheck.value,
      expiryDate: expiryCheck.value,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? 'Error al guardar documento.');
      return;
    }
    setValues({
      title: '',
      docType: 'invoice',
      issuer: '',
      docNumber: '',
      issueDate: '',
      expiryDate: '',
      notes: '',
      fileDataUrl: '',
      fileName: '',
    });
    setAiReviewNotice(false);
    setShowForm(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl my-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t(language, 'documents')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.name}</p>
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

        {!hasConfirmedPro ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t(language, 'proFeatureLockedTitle')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
              {t(language, 'proFeatureLockedDesc')}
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
          <div className="mt-5 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {docs.length} {isEs ? 'documento(s) adjunto(s)' : 'attached document(s)'}
              </span>
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEs ? 'Adjuntar documento' : 'Add document'}</span>
              </button>
            </div>

            {showForm && (
              <form
                onSubmit={handleSubmit}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      {values.fileName
                        ? values.fileName
                        : isEs
                          ? 'Adjuntar foto o PDF liviano'
                          : 'Attach photo or lightweight PDF'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleFilePick}
                      className="hidden"
                    />
                  </label>

                  {values.fileDataUrl && (
                    <button
                      type="button"
                      disabled={aiReading}
                      onClick={handleAnalyzeWithAi}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {aiReading
                          ? isEs
                            ? 'Leyendo...'
                            : 'Reading...'
                          : isEs
                            ? 'Leer datos con IA'
                            : 'Extract fields with AI'}
                      </span>
                    </button>
                  )}
                </div>

                {aiReviewNotice && (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>
                      {isEs
                        ? 'Campos rellenados por IA. Confirma que la fecha, número y comercio sean correctos antes de guardar.'
                        : 'Fields extracted by AI. Verify issuer, number, and dates before saving.'}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {isEs ? 'Título del documento' : 'Document title'}
                    </label>
                    <input
                      type="text"
                      required
                      value={values.title}
                      onChange={(e) => setValues({ ...values, title: e.target.value })}
                      placeholder="Ej. Factura compra Laptop"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {isEs ? 'Tipo' : 'Type'}
                    </label>
                    <select
                      value={values.docType}
                      onChange={(e) =>
                        setValues({ ...values, docType: e.target.value as DocumentType })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="invoice">{docTypeLabels.invoice}</option>
                      <option value="warranty">{docTypeLabels.warranty}</option>
                      <option value="manual">{docTypeLabels.manual}</option>
                      <option value="other">{docTypeLabels.other}</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {isEs ? 'Comercio / Emisor' : 'Store / Issuer'}
                    </label>
                    <input
                      type="text"
                      value={values.issuer}
                      onChange={(e) => setValues({ ...values, issuer: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {isEs ? 'Número de factura / póliza' : 'Document number'}
                    </label>
                    <input
                      type="text"
                      value={values.docNumber}
                      onChange={(e) => setValues({ ...values, docNumber: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        {isEs ? 'Fecha de emisión' : 'Issue date'}
                      </label>
                      {values.issueDate && (
                        <button
                          type="button"
                          onClick={() => setValues({ ...values, issueDate: '' })}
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
                      value={values.issueDate}
                      onChange={(e) => setValues({ ...values, issueDate: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        {isEs ? 'Vigencia / Vencimiento' : 'Expiration / Warranty end'}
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
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    {t(language, 'cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                  >
                    {saving ? '...' : t(language, 'save')}
                  </button>
                </div>
              </form>
            )}

            {docs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {isEs
                  ? 'Aún no hay facturas ni garantías adjuntas a este producto.'
                  : 'No invoices or warranty documents attached yet.'}
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {docs.map((docItem) => (
                  <li key={docItem.id} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {docItem.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {docTypeLabels[docItem.docType]}
                          {docItem.issuer ? ` · ${docItem.issuer}` : ''}
                          {docItem.docNumber ? ` · #${docItem.docNumber}` : ''}
                          {docItem.expiryDate
                            ? ` · ${isEs ? 'Vigencia' : 'Valid until'}: ${formatShortDate(docItem.expiryDate, language)}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {docItem.fileDataUrl && (
                        <a
                          href={docItem.fileDataUrl}
                          download={docItem.fileName || `${docItem.title}.jpg`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title={isEs ? 'Descargar archivo' : 'Download attachment'}
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(item.id, docItem.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        title={t(language, 'delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

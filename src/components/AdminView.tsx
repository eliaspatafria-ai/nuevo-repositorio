import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { AdminDashboardResponse, Language, PlanId } from '../types/inventory';
import { formatShortDate } from '../utils/inventoryUtils';

interface AdminViewProps {
  language: Language;
  isAdmin: boolean;
  getIdToken: () => Promise<string | null>;
  onSubscriptionChanged: () => Promise<void>;
}

export const AdminView: React.FC<AdminViewProps> = ({
  language,
  isAdmin,
  getIdToken,
  onSubscriptionChanged,
}) => {
  const isEs = language === 'es';
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [paymentsActive, setPaymentsActive] = useState(true);
  const [announcement, setAnnouncement] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error(isEs ? 'Sesión no válida.' : 'Invalid session.');
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as AdminDashboardResponse & { error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? (isEs ? 'Acceso denegado.' : 'Access denied.'));
      }
      setDashboard(data);
      setPaymentsActive(data.settings.paymentsActive);
      setAnnouncement(data.settings.announcement);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Error cargando panel.',
      });
    } finally {
      setLoading(false);
    }
  }, [isAdmin, getIdToken, isEs]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Sesión no válida.');
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ paymentsActive, announcement }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? 'Error al guardar configuración.');
      }
      setFeedback({
        tone: 'ok',
        text: isEs ? 'Configuración guardada en el servidor.' : 'Settings saved on server.',
      });
      await Promise.all([loadDashboard(), onSubscriptionChanged()]);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Error.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSetUserPlan = async (uid: string, email: string, plan: PlanId) => {
    setUpdatingUid(uid);
    setFeedback(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Sesión no válida.');
      const res = await fetch('/api/admin/subscriptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId: uid, email, plan }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? 'No se pudo actualizar el plan.');
      }
      setFeedback({
        tone: 'ok',
        text: isEs
          ? `Plan actualizado a ${plan.toUpperCase()} para ${email || uid}.`
          : `Updated plan to ${plan.toUpperCase()} for ${email || uid}.`,
      });
      await Promise.all([loadDashboard(), onSubscriptionChanged()]);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Error.',
      });
    } finally {
      setUpdatingUid(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {isEs ? 'Acceso exclusivo de administrador' : 'Administrator access only'}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isEs
              ? 'Este panel solo está disponible para el correo verificado configurado como ADMIN_EMAIL en el servidor.'
              : 'This panel is restricted to the verified email configured as ADMIN_EMAIL on the server.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isEs ? 'Panel de Administración' : 'Admin Panel'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isEs
              ? 'Control de servicios del servidor, Paddle Sandbox y suscripciones de usuarios.'
              : 'Manage server integrations, Paddle Sandbox status, and user plans.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{isEs ? 'Actualizar datos' : 'Refresh'}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-xs ${
            feedback.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading || !dashboard ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
          {isEs ? 'Cargando estado del servidor...' : 'Loading server state...'}
        </div>
      ) : (
        <>
          {/* Server Configuration Status Grid */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>ADMIN_EMAIL</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {dashboard.adminEmailMasked || '—'}
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {isEs ? 'Verificado en servidor' : 'Server verified'}
              </div>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{isEs ? 'Paddle Billing (Sandbox)' : 'Paddle Billing (Sandbox)'}</span>
                <CreditCard className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {dashboard.config.sandboxGuardError
                  ? isEs
                    ? 'Bloqueado (clave live)'
                    : 'Blocked (live key)'
                  : dashboard.config.paddleConfigured
                    ? `${isEs ? 'Configurado' : 'Configured'} · ${dashboard.config.paddleEnv}`
                    : isEs
                      ? 'Desactivado'
                      : 'Disabled'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {dashboard.config.paymentsEnabled
                  ? isEs
                    ? 'Solo Sandbox activo'
                    : 'Sandbox active'
                  : isEs
                    ? 'En espera de credenciales Sandbox'
                    : 'Awaiting Sandbox credentials'}
              </div>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{isEs ? 'Inteligencia Artificial' : 'Gemini AI'}</span>
                <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {dashboard.config.geminiConfigured
                  ? isEs
                    ? 'Conectada'
                    : 'Connected'
                  : isEs
                    ? 'Pendiente'
                    : 'Pending'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                GEMINI_API_KEY
              </div>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Google Play TWA</span>
                {dashboard.config.androidConfigured ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <XCircle className="w-4 h-4 text-slate-400" />
                )}
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {dashboard.config.androidConfigured
                  ? isEs
                    ? 'Huella SHA-256 lista'
                    : 'SHA-256 linked'
                  : isEs
                    ? 'Proyecto Android listo'
                    : 'Android project ready'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                /.well-known/assetlinks.json
              </div>
            </div>
          </section>

          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {isEs
                  ? 'Cuentas con Pro o Negocio en los últimos 60 días'
                  : 'Accounts using Pro or Business in the last 60 days'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {isEs
                  ? 'Conteo global de cuentas activas, en prueba o con cambios recientes de plan.'
                  : 'Global count of active, trialing, or recently changed paid plans.'}
              </p>
            </div>
            <div className="font-display text-3xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
              {dashboard.paidPlanUsersLast60Days}
            </div>
          </section>

          {/* Controls: Payments switch & Global Announcement */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
              {isEs ? 'Ajustes generales y pagos' : 'Global controls & payments'}
            </h2>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <label className="flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">
                    {isEs
                      ? 'Permitir pagos con Paddle Sandbox cuando haya credenciales'
                      : 'Allow Paddle Sandbox Checkout when credentials are present'}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    {dashboard.config.sandboxGuardError
                      ? dashboard.config.sandboxGuardError
                      : dashboard.config.paddleConfigured
                        ? isEs
                          ? 'Puedes pausar o reanudar los cobros de prueba en cualquier momento.'
                          : 'Pause or resume Sandbox checkout at any time.'
                        : isEs
                          ? 'Actualmente desactivado porque faltan variables de Paddle Sandbox (PADDLE_API_KEY, PADDLE_WEBHOOK_SECRET, PADDLE_PRICE_ID_PRO, PADDLE_PRICE_ID_BUSINESS).'
                          : 'Currently disabled until Paddle Sandbox variables are configured.'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={paymentsActive}
                  onChange={(e) => setPaymentsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Aviso global visible en la app (opcional)' : 'Global notice banner (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={announcement}
                  onChange={(e) => setAnnouncement(e.target.value)}
                  placeholder={
                    isEs
                      ? 'Ej. Bienvenidos a la versión de lanzamiento de TodoStock'
                      : 'Optional notice shown to signed-in users'
                  }
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold"
                >
                  {savingSettings ? '...' : isEs ? 'Guardar ajustes' : 'Save settings'}
                </button>
              </div>
            </form>
          </section>

          {/* Registered Users & Plan Management */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-500" />
                <span>
                  {isEs ? 'Cuentas registradas en el servidor' : 'Registered accounts'} (
                  {dashboard.users.length})
                </span>
              </h2>
            </div>

            {dashboard.users.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {isEs
                  ? 'Aún no hay actividad registrada desde la última inicialización.'
                  : 'No user activity recorded yet.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-5 py-3 font-medium">{isEs ? 'Correo' : 'Email'}</th>
                      <th className="px-5 py-3 font-medium">{isEs ? 'Plan actual' : 'Current plan'}</th>
                      <th className="px-5 py-3 font-medium">{isEs ? 'Origen' : 'Source'}</th>
                      <th className="px-5 py-3 font-medium">{isEs ? 'Último acceso' : 'Last seen'}</th>
                      <th className="px-5 py-3 font-medium text-right">
                        {isEs ? 'Cambiar plan' : 'Assign plan'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {dashboard.users.map((u) => (
                      <tr key={u.uid}>
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                          {u.email || u.uid}
                        </td>
                        <td className="px-5 py-3 font-mono uppercase">
                          {u.subscription.plan}
                          {u.subscription.status === 'trialing' ? ' (trial)' : ''}
                        </td>
                        <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                          {u.subscription.provider}
                        </td>
                        <td className="px-5 py-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatShortDate(u.lastSeenAt, language)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <select
                            disabled={updatingUid === u.uid}
                            value={u.subscription.plan}
                            onChange={(e) =>
                              void handleSetUserPlan(u.uid, u.email, e.target.value as PlanId)
                            }
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          >
                            <option value="free">Gratis ($0)</option>
                            <option value="pro">Pro ($3.99)</option>
                            <option value="business">Negocio ($7.99)</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Paddle Sandbox Transactions & Audit Log */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {isEs ? 'Transacciones Paddle Sandbox recientes' : 'Recent Paddle Sandbox transactions'}
              </h2>
              {dashboard.transactions.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  {isEs
                    ? 'Sin transacciones Paddle Sandbox registradas todavía.'
                    : 'No Paddle Sandbox transactions recorded yet.'}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {dashboard.transactions.slice(0, 10).map((tx) => (
                    <li
                      key={tx.transactionId}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {tx.email} · {tx.plan.toUpperCase()}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {tx.transactionId} · {tx.env}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          ${tx.amountUsd}
                        </div>
                        <div className="text-[11px] text-slate-500">{tx.status}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {isEs ? 'Registro de acciones de administrador' : 'Admin audit log'}
              </h2>
              {dashboard.audit.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  {isEs ? 'Sin acciones registradas aún.' : 'No admin actions logged yet.'}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {dashboard.audit.slice(0, 10).map((a) => (
                    <li key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {a.action}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{a.target}</div>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {formatShortDate(a.createdAt, language)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
};

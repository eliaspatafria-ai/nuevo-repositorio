import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CreditCard,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  BillingConfigResponse,
  Language,
  PlanId,
  SCHEMA_LIMITS,
  SubscriptionInfo,
} from '../types/inventory';
import { formatShortDate } from '../utils/inventoryUtils';

declare global {
  interface Window {
    paypal?: {
      Buttons: (options: {
        createSubscription: (data: unknown, actions: { subscription: { create: (options: { plan_id: string; custom_id: string }) => Promise<string> } }) => Promise<string>;
        onApprove: (data: { subscriptionID?: string }) => void | Promise<void>;
        onError?: (error: unknown) => void;
      }) => { render: (selector: HTMLElement) => Promise<void> };
    };
    Paddle?: {
      Environment?: {
        set: (env: 'sandbox' | 'production') => void;
      };
      Initialize?: (opts: {
        token: string;
        eventCallback?: (event: { name?: string; data?: { transaction_id?: string } }) => void;
      }) => void;
      Checkout?: {
        open: (opts: {
          transactionId: string;
          settings?: {
            displayMode?: 'overlay' | 'inline';
            locale?: string;
            successUrl?: string;
          };
        }) => void;
      };
    };
  }
}

interface PlansViewProps {
  userId: string;
  language: Language;
  subscription: SubscriptionInfo;
  totalProductCount: number;
  hasConfirmedPro: boolean;
  getIdToken: () => Promise<string | null>;
  onRefreshBilling: (force?: boolean) => Promise<void>;
}

function loadPayPalScript(clientId: string, currency = 'USD'): Promise<boolean> {
  if (typeof window === 'undefined' || !clientId) return Promise.resolve(false);
  if (window.paypal?.Buttons) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    const params = new URLSearchParams({
      'client-id': clientId,
      vault: 'true',
      intent: 'subscription',
      currency,
    });
    script.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
    script.async = true;
    script.onload = () => resolve(Boolean(window.paypal?.Buttons));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

function loadPaddleScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Paddle?.Initialize && window.Paddle?.Checkout) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://cdn.paddle.com/paddle/v2/paddle.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

function getFallbackFirstChargeDateIso(): string {
  const now = new Date();
  const target = new Date(now.getTime());
  const startDay = target.getDate();
  target.setMonth(target.getMonth() + 1);
  if (target.getDate() < startDay) {
    target.setDate(0);
  }
  return target.toISOString();
}

export const PlansView: React.FC<PlansViewProps> = ({
  userId,
  language,
  subscription,
  totalProductCount,
  hasConfirmedPro,
  getIdToken,
  onRefreshBilling,
}) => {
  const isEs = language === 'es';
  const [billingConfig, setBillingConfig] = useState<BillingConfigResponse | null>(null);
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [disclosurePlan, setDisclosurePlan] = useState<'pro' | 'business' | null>(null);
  const [syncingStatus, setSyncingStatus] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [paypalButtonReady, setPaypalButtonReady] = useState(false);
  const paypalButtonHostRef = useRef<HTMLDivElement>(null);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'info' | 'warning' | 'success';
    text: string;
  } | null>(null);

  const initializedTokenRef = useRef<string | null>(null);
  const pendingTxIdRef = useRef<string | null>(null);
  const verifyTxRef = useRef<(txId: string) => Promise<void>>(async () => {});

  const verifyPaddleTransaction = useCallback(
    async (transactionId: string) => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const res = await fetch('/api/billing/paddle/verify-transaction', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ transactionId }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          verified?: boolean;
          subscription?: SubscriptionInfo;
          error?: string;
        };
        if (res.ok && data.verified) {
          const isTrial = data.subscription?.status === 'trialing';
          setStatusMessage({
            tone: 'success',
            text: isEs
              ? isTrial
                ? 'Prueba gratis de 1 mes confirmada en Paddle Sandbox ($0,00 hoy). Tu plan ya está activo.'
                : 'Suscripción confirmada en Paddle Sandbox. Tu plan ya está activo.'
              : isTrial
                ? '1-month free trial verified with Paddle Sandbox ($0.00 today). Your plan is active.'
                : 'Subscription confirmed in Paddle Sandbox. Your plan is now active.',
          });
          await onRefreshBilling(true);
        } else {
          setStatusMessage({
            tone: 'warning',
            text:
              data.error ??
              (isEs
                ? 'Paddle Sandbox aún no confirma la suscripción en el servidor.'
                : 'Paddle Sandbox has not confirmed this subscription yet.'),
          });
        }
      } catch {
        setStatusMessage({
          tone: 'warning',
          text: isEs
            ? 'Error verificando la suscripción con Paddle Sandbox.'
            : 'Error verifying Paddle Sandbox subscription.',
        });
      }
    },
    [getIdToken, onRefreshBilling, isEs]
  );

  verifyTxRef.current = verifyPaddleTransaction;

  useEffect(() => {
    let active = true;
    fetch('/api/billing/config')
      .then((r) => r.json())
      .then((data: BillingConfigResponse) => {
        if (active && data.ok) setBillingConfig(data);
      })
      .catch(() => {
        // App continues working cleanly even if billing endpoint is offline
      });
    return () => {
      active = false;
    };
  }, []);

  // Verify Paddle Sandbox transaction cleanly on return redirect
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paddleState = params.get('paddle');
    const txId = params.get('_ptxn') ?? params.get('transaction_id') ?? '';
    if (!paddleState && !txId) return;

    if (paddleState === 'cancelled') {
      setStatusMessage({
        tone: 'info',
        text: isEs
          ? 'Registro cancelado en Paddle Sandbox. No se realizó ningún cargo.'
          : 'Paddle Sandbox checkout cancelled.',
      });
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    if (txId && /^txn_[A-Za-z0-9_-]{8,80}$/.test(txId)) {
      void verifyPaddleTransaction(txId).finally(() => {
        window.history.replaceState({}, '', window.location.pathname);
      });
    }
  }, [verifyPaddleTransaction, isEs]);

  const plans: {
    id: PlanId;
    name: string;
    audience: string;
    price: string;
    features: string[];
  }[] = [
    {
      id: 'free',
      name: isEs ? 'Plan Gratis' : 'Free Plan',
      audience: isEs ? 'Para comenzar en casa o inventario personal' : 'For getting started at home',
      price: '$0',
      features: isEs
        ? [
            `Hasta ${SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS} productos en la nube`,
            'Inventario básico y movimientos de entrada/salida',
            'Búsqueda instantánea y filtros',
            'Reconocimiento IA de productos (revisión manual)',
          ]
        : [
            `Up to ${SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS} cloud items`,
            'Basic inventory & stock movement logs',
            'Instant search and filters',
            'AI product identification (manual confirm)',
          ],
    },
    {
      id: 'pro',
      name: isEs ? 'Plan Pro' : 'Pro Plan',
      audience: isEs ? 'Para hogares completos y emprendedores' : 'For power users & solo businesses',
      price: '$3,99',
      features: isEs
        ? [
            '1 mes gratis de prueba ($0 hoy · método de pago requerido)',
            'Productos ilimitados',
            'Fotos de productos en la nube',
            'Facturas, garantías y lectura IA de documentos',
            'Alertas automáticas de garantías y copias de seguridad',
          ]
        : [
            '1-month free trial ($0 today · payment method required)',
            'Unlimited products',
            'Cloud product photos',
            'Invoices, warranties & AI document reader',
            'Automatic warranty alerts & full backups',
          ],
    },
    {
      id: 'business',
      name: isEs ? 'Plan Negocio' : 'Business Plan',
      audience: isEs ? 'Para tiendas y equipos de trabajo' : 'For retail shops & multi-user teams',
      price: '$7,99',
      features: isEs
        ? [
            '1 mes gratis de prueba ($0 hoy · método de pago requerido)',
            'Todo lo incluido en Plan Pro',
            'Varios usuarios con roles en el equipo',
            'Control avanzado multi-bodega',
            'Estadísticas de márgenes y reportes',
          ]
        : [
            '1-month free trial ($0 today · payment method required)',
            'Everything in Pro Plan',
            'Multi-user team collaboration',
            'Advanced multi-warehouse control',
            'Margin statistics & executive reports',
          ],
    },
  ];

  const paymentsEnabled = Boolean(billingConfig?.paymentsEnabled && billingConfig?.paypalConfigured);

  const handleManualSync = async () => {
    setSyncingStatus(true);
    setStatusMessage(null);
    try {
      await onRefreshBilling(true);
      setStatusMessage({
        tone: 'info',
        text: isEs
          ? 'Estado de suscripción verificado en el servidor.'
          : 'Subscription status verified on the server.',
      });
    } finally {
      setSyncingStatus(false);
    }
  };

  const handlePayPalCheckout = async (planId: 'pro' | 'business') => {
    setLoadingPlan(planId);
    setStatusMessage(null);
    try {
      if (!billingConfig?.paypalClientId || !userId) {
        setStatusMessage({
          tone: 'warning',
          text: isEs ? 'PayPal no está listo. Actualiza la página e inténtalo de nuevo.' : 'PayPal is not ready. Refresh and try again.',
        });
        return;
      }
      const plan = billingConfig.plans.find((item) => item.id === planId);
      const planIdFromConfig = planId === 'pro' ? billingConfig.paypalPlanIdPro : billingConfig.paypalPlanIdBusiness;
      if (!plan?.configured || !planIdFromConfig) {
        setStatusMessage({ tone: 'warning', text: isEs ? 'Este plan todavía no está configurado en PayPal.' : 'This plan is not configured in PayPal yet.' });
        return;
      }
      const loaded = await loadPayPalScript(billingConfig.paypalClientId);
      if (!loaded || !window.paypal?.Buttons || !paypalButtonHostRef.current) throw new Error('No se pudo cargar PayPal.');
      setPaypalButtonReady(true);
      paypalButtonHostRef.current.replaceChildren();
      await window.paypal.Buttons({
        createSubscription: (_data, actions) => actions.subscription.create({ plan_id: planIdFromConfig, custom_id: userId }),
        onApprove: async (data) => {
          if (!data.subscriptionID) throw new Error('PayPal no devolvió el identificador de suscripción.');
          const token = await getIdToken();
          if (!token) throw new Error(isEs ? 'Vuelve a iniciar sesión.' : 'Please sign in again.');
          const response = await fetch('/api/billing/paypal/verify-subscription', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ subscriptionId: data.subscriptionID }),
          });
          const result = (await response.json()) as { ok?: boolean; verified?: boolean; error?: string };
          if (!response.ok || !result.verified) throw new Error(result.error ?? 'PayPal no pudo verificar la suscripción.');
          setDisclosurePlan(null);
          setPaypalButtonReady(false);
          setStatusMessage({ tone: 'success', text: isEs ? 'Suscripción confirmada con PayPal. Tu plan está activo.' : 'PayPal subscription confirmed. Your plan is active.' });
          await onRefreshBilling(true);
        },
        onError: (error) => setStatusMessage({ tone: 'warning', text: error instanceof Error ? error.message : (isEs ? 'PayPal no pudo completar la suscripción.' : 'PayPal could not complete the subscription.') }),
      }).render(paypalButtonHostRef.current);
    } catch (error) {
      setStatusMessage({
        tone: 'warning',
        text: error instanceof Error ? error.message : (isEs ? 'No se pudo conectar con PayPal.' : 'Could not connect to PayPal.'),
      });
    } finally {
      setLoadingPlan(null);
    }
  };

  const handleCancelSubscription = async () => {
    setCancelling(true);
    setStatusMessage(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch(subscription.provider === 'paypal' ? '/api/billing/paypal/cancel' : '/api/billing/paddle/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      setConfirmCancelOpen(false);
      setStatusMessage({
        tone: res.ok && data.ok ? 'success' : 'warning',
        text:
          data.message ??
          data.error ??
          (isEs ? 'No se pudo cancelar la suscripción.' : 'Could not cancel subscription.'),
      });
      if (res.ok && data.ok) {
        await onRefreshBilling(true);
      }
    } catch {
      setStatusMessage({
        tone: 'warning',
        text: isEs ? 'Error al procesar cancelación.' : 'Cancellation request failed.',
      });
    } finally {
      setCancelling(false);
    }
  };

  const isTrialing = subscription.status === 'trialing';
  const isAdminAccess = subscription.provider === 'admin';
  const currentPlanLabel =
    hasConfirmedPro && subscription.plan === 'business'
      ? isEs
        ? 'Plan Negocio'
        : 'Business Plan'
      : hasConfirmedPro && subscription.plan === 'pro'
        ? isEs
          ? 'Plan Pro'
          : 'Pro Plan'
        : isEs
          ? 'Plan Gratis'
          : 'Free Plan';

  const statusBadgeText = subscription.cancelAtPeriodEnd
    ? isEs
      ? isTrialing
        ? 'Prueba cancelada (sin cobros futuros)'
        : 'Cancelación programada'
      : isTrialing
        ? 'Trial cancelled (no charge)'
        : 'Cancels at period end'
    : isTrialing
      ? isEs
        ? 'Prueba gratis activa (1 mes)'
        : 'Free trial active (1 month)'
      : subscription.status === 'active'
        ? isEs
          ? 'Activo'
          : 'Active'
        : subscription.status === 'past_due'
          ? isEs
            ? 'Pago pendiente'
            : 'Past due'
          : subscription.status === 'cancelled'
            ? isEs
              ? 'Cancelado'
              : 'Cancelled'
            : subscription.status;

  const disclosureConfigPlan = disclosurePlan
    ? billingConfig?.plans.find((p) => p.id === disclosurePlan)
    : null;
  const disclosureFirstChargeIso =
    disclosureConfigPlan?.firstChargeDateIso ?? getFallbackFirstChargeDateIso();
  const disclosureMonthlyPrice =
    disclosurePlan === 'business' ? '$7,99 USD/mes' : '$3,99 USD/mes';
  const disclosurePlanName =
    disclosurePlan === 'business'
      ? isEs
        ? 'Plan Negocio'
        : 'Business Plan'
      : isEs
        ? 'Plan Pro'
        : 'Pro Plan';

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {isEs ? 'Planes y suscripción' : 'Plans & subscription'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {isAdminAccess
            ? isEs
              ? 'Tu cuenta administradora tiene acceso gratuito al Plan Negocio. No se te cobrará.'
              : 'Your administrator account has free access to the Business Plan. You will not be charged.'
            : isEs
              ? 'Prueba Pro o Negocio durante 1 mes gratis con PayPal. Antes de confirmar verás el precio mensual y la fecha del primer cobro.'
              : 'Try Pro or Business free for 1 month with PayPal. Before confirming, you will see the monthly price and first charge date.'}
        </p>
      </div>

      {statusMessage && (
        <div
          className={`rounded-xl border p-4 text-xs flex items-start gap-2.5 ${
            statusMessage.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
              : statusMessage.tone === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{statusMessage.text}</span>
        </div>
      )}

      {/* Current Subscription Status Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isEs ? 'Estado actual de tu cuenta' : 'Current account status'}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {currentPlanLabel}
              </span>
              <span
                className={`text-xs font-medium ${
                  subscription.cancelAtPeriodEnd || subscription.status === 'cancelled'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {statusBadgeText}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {hasConfirmedPro
                ? `${isEs ? 'Productos registrados:' : 'Registered items:'} ${totalProductCount}`
                : `${isEs ? 'Uso actual:' : 'Current usage:'} ${totalProductCount} / ${SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS} ${isEs ? 'productos' : 'items'}`}
              {isTrialing && !subscription.cancelAtPeriodEnd && (subscription.nextBilledAt || subscription.trialEndsAt || subscription.currentPeriodEnd)
                ? ` · ${isEs ? 'Fin mes gratis / 1.er cobro:' : 'Trial ends / 1st charge:'} ${formatShortDate(
                    subscription.nextBilledAt ?? subscription.trialEndsAt ?? subscription.currentPeriodEnd ?? '',
                    language
                  )}`
                : (subscription.trialEndsAt || subscription.currentPeriodEnd)
                  ? ` · ${
                      subscription.cancelAtPeriodEnd
                        ? isEs
                          ? 'Acceso hasta (sin cobro):'
                          : 'Access until (no charge):'
                        : isEs
                          ? 'Próxima renovación:'
                          : 'Next renewal:'
                    } ${formatShortDate(subscription.trialEndsAt ?? subscription.currentPeriodEnd ?? '', language)}`
                  : ''}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>
                {isAdminAccess
                  ? isEs
                    ? 'Acceso gratuito de administrador verificado en el servidor'
                    : 'Free administrator access verified by the server'
          : isEs
            ? 'Estado verificado directamente con el proveedor de pago'
            : 'Status verified directly with the payment provider'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {(subscription.provider === 'paddle' || subscription.provider === 'paypal') && (
                <button
                  type="button"
                  disabled={syncingStatus}
                  onClick={() => void handleManualSync()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingStatus ? 'animate-spin' : ''}`} />
                  <span>{isEs ? 'Verificar suscripción' : 'Verify subscription'}</span>
                </button>
              )}

              {(subscription.provider === 'paddle' || subscription.provider === 'paypal') && hasConfirmedPro && !subscription.cancelAtPeriodEnd && (
                <button
                  type="button"
                  onClick={() => setConfirmCancelOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{isEs ? 'Cancelar suscripción' : 'Cancel subscription'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {confirmCancelOpen && (subscription.provider === 'paddle' || subscription.provider === 'paypal') && hasConfirmedPro && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {isTrialing
                ? isEs
                  ? 'Estás dentro de tu mes gratis. Si confirmas ahora, seguirás con acceso hasta el final de la prueba y no se realizará ningún cobro ($0,00).'
                  : 'You are within your free month. Cancelling now keeps access until trial end with $0.00 charged.'
                : isEs
                  ? 'Tu acceso continuará hasta el final del período actual y no se realizarán nuevos cobros.'
                  : 'Your plan remains active until the end of the current period with no further charges.'}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                {isEs ? 'Mantener plan' : 'Keep plan'}
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancelSubscription}
                className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                {cancelling ? '...' : isEs ? 'Confirmar cancelación' : 'Confirm cancellation'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Plan Comparison Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const isCurrent =
            (plan.id === 'free' && !hasConfirmedPro) ||
            (hasConfirmedPro && subscription.plan === plan.id);
          const isPaid = plan.id === 'pro' || plan.id === 'business';
          const serverPlan = billingConfig?.plans.find((p) => p.id === plan.id);
          const hasPriceIssue = Boolean(serverPlan?.priceIssue);
          const planPaymentsEnabled = Boolean(paymentsEnabled && serverPlan?.configured);

          return (
            <div
              key={plan.id}
              className={`rounded-xl bg-white dark:bg-slate-900 border p-6 flex flex-col justify-between ${
                plan.id === 'pro'
                  ? 'border-blue-600 dark:border-blue-500'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {plan.name}
                  </h2>
                  {plan.id === 'pro' && (
                    <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                      {isEs ? 'Recomendado' : 'Popular'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{plan.audience}</p>

                <div className="mt-4 flex items-baseline">
                  <span className="font-display text-3xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                    {plan.price}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">
                    {isEs ? '/ mes' : '/ month'}
                  </span>
                </div>

                {isPaid && (
                  <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {isEs
                      ? `1 mes gratis · $0 hoy, luego ${plan.price}/mes`
                      : `1 month free · $0 today, then ${plan.price}/mo`}
                  </p>
                )}

                <ul className="mt-5 space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 px-4 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-default"
                  >
                    {isTrialing
                      ? isEs
                        ? 'En prueba gratis'
                        : 'Free trial active'
                      : isEs
                        ? 'Activo en tu cuenta'
                        : 'Active on your account'}
                  </button>
                ) : isPaid ? (
                  <>
                    <button
                      type="button"
                      disabled={!planPaymentsEnabled || loadingPlan === plan.id}
                      onClick={() => {
                        setPaypalButtonReady(false);
                        setStatusMessage(null);
                        setDisclosurePlan(plan.id as 'pro' | 'business');
                      }}
                      className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors ${
                        planPaymentsEnabled
                          ? 'bg-blue-700 hover:bg-blue-800 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                      }`}
                    >
                        {!planPaymentsEnabled && <Lock className="w-3.5 h-3.5" />}
                      <span>
                        {loadingPlan === plan.id
                          ? '...'
                          : planPaymentsEnabled
                            ? isEs
                              ? 'Probar 1 mes gratis'
                              : 'Start 1-month free trial'
                            : isEs
                              ? 'Plan no disponible en PayPal'
                              : 'Plan unavailable in PayPal'}
                      </span>
                    </button>
                    {paymentsEnabled && hasPriceIssue && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-snug">
                        {serverPlan?.priceIssue}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="text-center text-xs text-slate-500">
                    {isEs ? 'Incluido por defecto' : 'Included by default'}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Pre-Checkout Trial & Renewal Disclosure Modal */}
      {disclosurePlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {isEs
                    ? `Resumen antes de confirmar · ${disclosurePlanName}`
                    : `Review before confirming · ${disclosurePlanName}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDisclosurePlan(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700 dark:text-slate-300">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isEs ? 'Cobro hoy (1 mes gratis)' : 'Due today (1-month trial)'}
                  </span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    $0,00 USD
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isEs ? 'Fecha del primer cobro' : 'First billing date'}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {formatShortDate(disclosureFirstChargeIso, language)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isEs ? 'Precio tras la prueba' : 'Recurring price after trial'}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {disclosureMonthlyPrice}
                  </span>
                </div>
              </div>

              <ul className="space-y-2 leading-relaxed">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>
                    {isEs
                      ? 'PayPal solicitará el método de pago y mostrará el importe de hoy y la fecha de renovación antes de confirmar. No se cobrará durante el mes gratis.'
                      : 'PayPal will show the payment method, today’s amount, and renewal date before confirmation. Nothing is charged during the free month.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>
                    {isEs
                      ? `Renovación automática: a partir del ${formatShortDate(disclosureFirstChargeIso, language)}, se cobrará automáticamente ${disclosureMonthlyPrice} cada mes hasta que canceles.`
                      : `Auto-renewal: starting ${formatShortDate(disclosureFirstChargeIso, language)}, ${disclosureMonthlyPrice} will be billed monthly until cancelled.`}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                  <span>
                    {isEs
                      ? 'Cómo cancelar: entra en Planes → «Cancelar suscripción» antes de la fecha de renovación para detener los próximos cobros.'
                      : 'To cancel, go to Plans → “Cancel subscription” before the renewal date to stop future charges.'}
                  </span>
                </li>
              </ul>

              {disclosureConfigPlan?.priceIssue && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40 p-3 text-amber-800 dark:text-amber-300 leading-relaxed">
                  {disclosureConfigPlan.priceIssue}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setDisclosurePlan(null); setPaypalButtonReady(false); }}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  {isEs ? 'Volver' : 'Back'}
                </button>
                {!paypalButtonReady && (
                  <button
                    type="button"
                    disabled={loadingPlan === disclosurePlan || Boolean(disclosureConfigPlan?.priceIssue)}
                    onClick={() => void handlePayPalCheckout(disclosurePlan)}
                    className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    {loadingPlan === disclosurePlan ? '...' : isEs ? 'Continuar con PayPal ($0 hoy)' : 'Continue with PayPal ($0 today)'}
                  </button>
                )}
              </div>
              <div
                ref={paypalButtonHostRef}
                className={`px-5 pb-5 ${paypalButtonReady ? '' : 'hidden'}`}
              />
            </div>
          </div>
        </div>
      )}

      {/* PayPal subscription status */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex items-start gap-3">
          <CreditCard className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {isEs
                ? 'Estado de suscripciones PayPal'
                : 'PayPal subscription status'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {paymentsEnabled
                ? isEs
                  ? `PayPal está conectado en modo ${billingConfig?.paypalEnv === 'live' ? 'producción' : 'prueba'}. El servidor verifica cada suscripción antes de activar el plan.`
                  : `PayPal is connected in ${billingConfig?.paypalEnv === 'live' ? 'live' : 'sandbox'} mode. The server verifies each subscription before activating a plan.`
                : isEs
                  ? billingConfig?.paymentSetupMessage ?? 'Los pagos de PayPal aún no están configurados. TodoStock sigue funcionando con el Plan Gratis.'
                  : billingConfig?.paymentSetupMessage ?? 'PayPal payments are not configured yet. TodoStock remains available on the Free Plan.'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

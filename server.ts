import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';

dotenv.config();

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
}

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthenticatedRequest extends Request {
  verifiedUser?: VerifiedUser;
}

type PlanTier = 'free' | 'pro' | 'business';

interface ServerSubscriptionRecord {
  userId: string;
  email: string;
  plan: PlanTier;
  status: 'active' | 'trialing' | 'cancelled' | 'past_due';
  provider: 'none' | 'paddle' | 'admin';
  providerSubscriptionId?: string;
  trialEndsAt?: string;
  nextBilledAt?: string;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd: boolean;
  updatedAt: string;
}

interface PaddleTransactionRecord {
  transactionId: string;
  userId: string;
  email: string;
  plan: 'pro' | 'business';
  amountUsd: string;
  status: 'created' | 'completed' | 'failed';
  env: 'sandbox';
  createdAt: string;
  updatedAt: string;
}

interface AdminAuditRecord {
  id: string;
  adminEmail: string;
  action: string;
  target: string;
  createdAt: string;
}

interface ServerState {
  settings: {
    paymentsActive: boolean;
    announcement: string;
  };
  usersSeen: Record<string, { uid: string; email: string; lastSeenAt: string; emailVerified?: boolean }>;
  subscriptions: Record<string, ServerSubscriptionRecord>;
  transactions: PaddleTransactionRecord[];
  audit: AdminAuditRecord[];
  paddleWebhookEventIds: string[];
  paddleSubscriptionEventTimes: Record<string, string>;
}

const rootDir = path.resolve(import.meta.dirname);
const firebaseConfigPath = path.join(rootDir, 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = fs.existsSync(firebaseConfigPath)
  ? (JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as FirebaseAppletConfig)
  : { projectId: '', apiKey: '' };

const stateDir = path.join(rootDir, 'server-data');
const stateFilePath = path.join(stateDir, 'state.json');

function createDefaultState(): ServerState {
  return {
    settings: {
      paymentsActive: true,
      announcement: '',
    },
    usersSeen: {},
    subscriptions: {},
    transactions: [],
    audit: [],
    paddleWebhookEventIds: [],
    paddleSubscriptionEventTimes: {},
  };
}

function loadServerState(): ServerState {
  try {
    if (!fs.existsSync(stateFilePath)) {
      return createDefaultState();
    }
    const raw = fs.readFileSync(stateFilePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ServerState>;
    return {
      settings: {
        paymentsActive: parsed.settings?.paymentsActive ?? true,
        announcement: typeof parsed.settings?.announcement === 'string' ? parsed.settings.announcement : '',
      },
      usersSeen: parsed.usersSeen && typeof parsed.usersSeen === 'object' ? parsed.usersSeen : {},
      subscriptions:
        parsed.subscriptions && typeof parsed.subscriptions === 'object' ? parsed.subscriptions : {},
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      audit: Array.isArray(parsed.audit) ? parsed.audit : [],
      paddleWebhookEventIds: Array.isArray(parsed.paddleWebhookEventIds)
        ? parsed.paddleWebhookEventIds.filter((id): id is string => typeof id === 'string')
        : [],
      paddleSubscriptionEventTimes:
        parsed.paddleSubscriptionEventTimes && typeof parsed.paddleSubscriptionEventTimes === 'object'
          ? parsed.paddleSubscriptionEventTimes
          : {},
    };
  } catch {
    return createDefaultState();
  }
}

let serverState: ServerState = loadServerState();

function persistServerState(): void {
  try {
    if (!fs.existsSync(stateDir)) {
      fs.mkdirSync(stateDir, { recursive: true });
    }
    fs.writeFileSync(stateFilePath, JSON.stringify(serverState, null, 2), 'utf-8');
  } catch {
    // Ignore disk write failure on read-only containers; in-memory state stays active
  }
}

function appendAudit(adminEmail: string, action: string, target: string): void {
  serverState.audit.unshift({
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    adminEmail,
    action,
    target,
    createdAt: new Date().toISOString(),
  });
  if (serverState.audit.length > 60) {
    serverState.audit = serverState.audit.slice(0, 60);
  }
}

function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
}

function isVerifiedAdminEmail(email: string): boolean {
  const configured = getAdminEmail();
  if (!configured) return false;
  return email.trim().toLowerCase() === configured;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getPaddleConfig() {
  const rawEnv = (process.env.PADDLE_ENV ?? 'sandbox').trim().toLowerCase();
  const apiKey = (process.env.PADDLE_API_KEY ?? '').trim();
  const webhookSecret = (process.env.PADDLE_WEBHOOK_SECRET ?? '').trim();
  const priceIdPro = (process.env.PADDLE_PRICE_ID_PRO ?? '').trim();
  const priceIdBusiness = (process.env.PADDLE_PRICE_ID_BUSINESS ?? '').trim();
  const clientToken = (process.env.PADDLE_CLIENT_TOKEN ?? '').trim();

  // Strictly enforce Sandbox-only mode so production keys/environments are never used
  const hasInvalidEnv = rawEnv !== 'sandbox';
  const hasLiveApiKey = apiKey.startsWith('pdl_live_');
  const hasLiveClientToken = clientToken.startsWith('live_');
  const sandboxGuardError =
    hasInvalidEnv || hasLiveApiKey || hasLiveClientToken
      ? 'Modo solo Sandbox activo: usa PADDLE_ENV=sandbox y exclusivamente credenciales de Paddle Sandbox (API key pdl_sdbx_... y client-side token test_...).'
      : null;

  const apiKeyLooksSandbox = apiKey.startsWith('pdl_sdbx_');
  const proConfigured = priceIdPro.startsWith('pri_') && priceIdPro.length >= 10;
  const businessConfigured =
    priceIdBusiness.startsWith('pri_') &&
    priceIdBusiness.length >= 10 &&
    priceIdBusiness !== priceIdPro;
  const clientTokenSandbox = clientToken.startsWith('test_') ? clientToken : '';

  const paddleConfigured =
    !sandboxGuardError &&
    apiKeyLooksSandbox &&
    webhookSecret.length > 0 &&
    proConfigured &&
    businessConfigured;

  const paymentsEnabled = paddleConfigured && serverState.settings.paymentsActive;
  const apiBase = 'https://sandbox-api.paddle.com';

  return {
    env: 'sandbox' as const,
    apiBase,
    apiKey,
    webhookSecret,
    priceIdPro,
    priceIdBusiness,
    proConfigured,
    businessConfigured,
    clientToken: clientTokenSandbox,
    sandboxGuardError,
    paddleConfigured,
    paymentsEnabled,
  };
}

interface PaddlePriceCheckResult {
  ok: boolean;
  trialConfigured: boolean;
  trialDays: number | null;
  trialMonths: number | null;
  firstChargeDateIso: string | null;
  issue: string | null;
}

const paddlePriceCache = new Map<string, { checkedAt: number; result: PaddlePriceCheckResult }>();
const paddleSubSyncTimestamp = new Map<string, number>();

function computeFirstChargeDateIso(interval: 'day' | 'week' | 'month' | 'year', frequency: number): string {
  const now = new Date();
  if (interval === 'month') {
    const target = new Date(now.getTime());
    const startDay = target.getUTCDate();
    target.setUTCMonth(target.getUTCMonth() + frequency);
    if (target.getUTCDate() < startDay) {
      target.setUTCDate(0);
    }
    return target.toISOString();
  }
  if (interval === 'year') {
    const target = new Date(now.getTime());
    target.setUTCFullYear(target.getUTCFullYear() + frequency);
    return target.toISOString();
  }
  const days = interval === 'week' ? frequency * 7 : frequency;
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

async function fetchPaddlePriceSummary(
  paddle: ReturnType<typeof getPaddleConfig>,
  priceId: string,
  plan: 'pro' | 'business',
  force = false
): Promise<PaddlePriceCheckResult> {
  const expectedCents = plan === 'pro' ? '399' : '799';
  const expectedLabel = plan === 'pro' ? '$3.99' : '$7.99';
  const cacheKey = `${priceId}:${plan}`;
  const cached = paddlePriceCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.checkedAt < 30_000) {
    return cached.result;
  }

  try {
    const res = await fetch(`${paddle.apiBase}/prices/${encodeURIComponent(priceId)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${paddle.apiKey}` },
    });
    const body = (await res.json()) as {
      data?: {
        id?: string;
        status?: string;
        billing_cycle?: { interval?: string; frequency?: number } | null;
        trial_period?: { interval?: string; frequency?: number } | null;
        unit_price?: { amount?: string; currency_code?: string } | null;
      };
      error?: { detail?: string; message?: string };
    };

    const price = body.data;
    if (!res.ok || !price) {
      const result: PaddlePriceCheckResult = {
        ok: false,
        trialConfigured: false,
        trialDays: null,
        trialMonths: null,
        firstChargeDateIso: null,
        issue:
          body.error?.detail ??
          body.error?.message ??
          `No se pudo verificar el precio Sandbox (${priceId}) en Paddle.`,
      };
      return result;
    }

    if (price.status !== 'active') {
      const result: PaddlePriceCheckResult = {
        ok: false,
        trialConfigured: false,
        trialDays: null,
        trialMonths: null,
        firstChargeDateIso: null,
        issue: `El precio ${priceId} no está activo en Paddle Sandbox.`,
      };
      paddlePriceCache.set(cacheKey, { checkedAt: Date.now(), result });
      return result;
    }

    const cycleOk =
      price.billing_cycle?.interval === 'month' && Number(price.billing_cycle?.frequency) === 1;
    const amountOk =
      price.unit_price?.currency_code === 'USD' && price.unit_price?.amount === expectedCents;
    const tp = price.trial_period;
    const tpFreq = Number(tp?.frequency ?? 0);
    const isOneMonthTrial =
      (tp?.interval === 'month' && tpFreq === 1) ||
      (tp?.interval === 'day' && tpFreq >= 28 && tpFreq <= 31);

    if (!cycleOk || !amountOk) {
      const result: PaddlePriceCheckResult = {
        ok: false,
        trialConfigured: isOneMonthTrial,
        trialDays: tp?.interval === 'day' ? tpFreq : null,
        trialMonths: tp?.interval === 'month' ? tpFreq : null,
        firstChargeDateIso: isOneMonthTrial
          ? computeFirstChargeDateIso(tp!.interval as 'day' | 'month', tpFreq)
          : null,
        issue: `El precio en Paddle Sandbox (${priceId}) debe ser recurrente mensual de ${expectedLabel} USD.`,
      };
      paddlePriceCache.set(cacheKey, { checkedAt: Date.now(), result });
      return result;
    }

    if (!isOneMonthTrial) {
      const result: PaddlePriceCheckResult = {
        ok: false,
        trialConfigured: false,
        trialDays: tp?.interval === 'day' ? tpFreq : null,
        trialMonths: tp?.interval === 'month' ? tpFreq : null,
        firstChargeDateIso: null,
        issue: `El precio Sandbox de ${plan === 'pro' ? 'Pro' : 'Negocio'} (${priceId}) debe tener configurado 1 mes de prueba gratis (Trial period: 1 month) para no cobrar al registrarse.`,
      };
      paddlePriceCache.set(cacheKey, { checkedAt: Date.now(), result });
      return result;
    }

    const result: PaddlePriceCheckResult = {
      ok: true,
      trialConfigured: true,
      trialDays: tp?.interval === 'day' ? tpFreq : null,
      trialMonths: tp?.interval === 'month' ? tpFreq : 1,
      firstChargeDateIso: computeFirstChargeDateIso(tp!.interval as 'day' | 'month', tpFreq),
      issue: null,
    };
    paddlePriceCache.set(cacheKey, { checkedAt: Date.now(), result });
    return result;
  } catch {
    return {
      ok: false,
      trialConfigured: false,
      trialDays: null,
      trialMonths: null,
      firstChargeDateIso: null,
      issue: 'No se pudo consultar el precio en Paddle Sandbox.',
    };
  }
}

interface PaddleApiSubscription {
  id?: string;
  status?: string;
  next_billed_at?: string | null;
  current_billing_period?: { starts_at?: string; ends_at?: string } | null;
  scheduled_change?: { action?: string; effective_at?: string } | null;
  custom_data?: { userId?: string; plan?: string; email?: string } | null;
  items?: Array<{
    price?: { id?: string };
    trial_dates?: { starts_at?: string; ends_at?: string } | null;
  }>;
}

function mapPaddleSubscriptionToRecord(
  paddle: ReturnType<typeof getPaddleConfig>,
  sub: PaddleApiSubscription,
  userId: string,
  fallbackEmail: string,
  fallbackPlan: PlanTier
): ServerSubscriptionRecord {
  const firstItem = sub.items?.[0];
  const itemPriceId = firstItem?.price?.id ?? '';
  let resolvedPlan: PlanTier = fallbackPlan;
  if (itemPriceId && itemPriceId === paddle.priceIdBusiness) {
    resolvedPlan = 'business';
  } else if (itemPriceId && itemPriceId === paddle.priceIdPro) {
    resolvedPlan = 'pro';
  } else if (sub.custom_data?.plan === 'business' || sub.custom_data?.plan === 'pro') {
    resolvedPlan = sub.custom_data.plan;
  }

  let mappedStatus: ServerSubscriptionRecord['status'] = 'active';
  if (sub.status === 'trialing') mappedStatus = 'trialing';
  else if (sub.status === 'active') mappedStatus = 'active';
  else if (sub.status === 'past_due') mappedStatus = 'past_due';
  else if (sub.status === 'canceled' || sub.status === 'paused') mappedStatus = 'cancelled';

  const trialEndsAt = firstItem?.trial_dates?.ends_at ?? undefined;
  const nextBilledAt = sub.next_billed_at ?? undefined;
  const currentPeriodEnd =
    sub.current_billing_period?.ends_at ?? trialEndsAt ?? nextBilledAt ?? undefined;
  const cancelAtPeriodEnd =
    sub.scheduled_change?.action === 'cancel' || mappedStatus === 'cancelled';

  return {
    userId,
    email:
      (typeof sub.custom_data?.email === 'string' && sub.custom_data.email.trim().toLowerCase()) ||
      fallbackEmail ||
      serverState.usersSeen[userId]?.email ||
      '',
    plan: resolvedPlan,
    status: mappedStatus,
    provider: 'paddle',
    providerSubscriptionId: sub.id ?? undefined,
    trialEndsAt,
    nextBilledAt,
    currentPeriodEnd,
    cancelAtPeriodEnd,
    updatedAt: new Date().toISOString(),
  };
}

async function syncPaddleSubscriptionFromApi(
  paddle: ReturnType<typeof getPaddleConfig>,
  subscriptionId: string,
  expectedUserId: string,
  fallbackEmail: string,
  fallbackPlan: PlanTier
): Promise<{ ok: boolean; record?: ServerSubscriptionRecord; error?: string }> {
  try {
    const res = await fetch(
      `${paddle.apiBase}/subscriptions/${encodeURIComponent(subscriptionId)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${paddle.apiKey}` },
      }
    );
    const body = (await res.json()) as {
      data?: PaddleApiSubscription;
      error?: { detail?: string; message?: string };
    };
    const sub = body.data;
    if (!res.ok || !sub?.id) {
      return {
        ok: false,
        error:
          body.error?.detail ??
          body.error?.message ??
          'Paddle Sandbox no devolvió la suscripción.',
      };
    }

    if (sub.custom_data?.userId && sub.custom_data.userId !== expectedUserId) {
      return { ok: false, error: 'La suscripción no corresponde a tu cuenta autenticada.' };
    }

    const record = mapPaddleSubscriptionToRecord(
      paddle,
      sub,
      expectedUserId,
      fallbackEmail,
      fallbackPlan
    );
    serverState.subscriptions[expectedUserId] = record;
    paddleSubSyncTimestamp.set(expectedUserId, Date.now());
    persistServerState();
    return { ok: true, record };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error consultando suscripción en Paddle.',
    };
  }
}

function verifyPaddleWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const parts = signatureHeader.split(';').map((p) => p.trim());
  let ts = '';
  const signatures: string[] = [];
  for (const part of parts) {
    if (part.startsWith('ts=')) ts = part.slice(3);
    else if (part.startsWith('h1=')) signatures.push(part.slice(3));
  }
  if (!ts || signatures.length === 0) return false;

  const timestampSeconds = Number(ts);
  if (
    !/^\d+$/.test(ts) ||
    !Number.isSafeInteger(timestampSeconds) ||
    Math.abs(Date.now() - timestampSeconds * 1000) > 5_000
  ) {
    return false;
  }

  const signedPayload = `${ts}:${rawBody.toString('utf8')}`;
  const expectedHex = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  return signatures.some((sig) => {
    try {
      const sigBuf = Buffer.from(sig, 'hex');
      return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
    } catch {
      return false;
    }
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1];
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
  if (!allowedMimes.includes(mimeType)) return null;
  return { mimeType, data: match[2] };
}

async function verifyFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Se requiere iniciar sesión para continuar.' });
    return;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken || !firebaseConfig.apiKey) {
    res.status(401).json({ ok: false, error: 'Token de sesión inválido o configuración faltante.' });
    return;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ ok: false, error: 'Sesión expirada o no autorizada.' });
      return;
    }

    const payload = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId || !user.emailVerified) {
      res.status(403).json({ ok: false, error: 'Cuenta de usuario no verificada.' });
      return;
    }

    req.verifiedUser = {
      uid: user.localId,
      email: (user.email ?? '').trim().toLowerCase(),
      emailVerified: Boolean(user.emailVerified),
    };
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'No se pudo verificar la sesión.' });
  }
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const verified = req.verifiedUser;
  if (!verified || !verified.emailVerified || !isVerifiedAdminEmail(verified.email)) {
    res.status(403).json({
      ok: false,
      error: 'Acceso restringido únicamente al administrador autorizado en ADMIN_EMAIL.',
    });
    return;
  }
  next();
}

function resolveAppUrl(req: Request): string {
  const configured = (process.env.APP_URL ?? '').trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
const PORT = Number(process.env.PORT || 3000);

  // Paddle Webhook MUST receive raw body BEFORE express.json() for HMAC verification
  app.post(
    '/api/billing/webhook/paddle',
    express.raw({ type: 'application/json', limit: '2mb' }),
    async (req, res) => {
      const paddle = getPaddleConfig();
      if (!paddle.webhookSecret || paddle.sandboxGuardError) {
        res.status(503).json({ ok: false, error: 'Paddle Sandbox webhook no configurado.' });
        return;
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      const sigHeader = String(req.headers['paddle-signature'] ?? '');
      if (!verifyPaddleWebhookSignature(rawBody, sigHeader, paddle.webhookSecret)) {
        res.status(401).json({ ok: false, error: 'Firma de webhook Paddle inválida.' });
        return;
      }

      try {
        const event = JSON.parse(rawBody.toString('utf8')) as {
          event_id?: string;
          event_type?: string;
          occurred_at?: string;
          data?: PaddleApiSubscription & {
            subscription_id?: string;
          };
        };

        const eventId = typeof event.event_id === 'string' ? event.event_id.trim() : '';
        if (eventId && serverState.paddleWebhookEventIds.includes(eventId)) {
          res.json({ ok: true, duplicate: true });
          return;
        }

        const evtType = event.event_type ?? '';
        const data = event.data ?? {};
        const subIdFromEvent = evtType.startsWith('subscription.')
          ? data.id
          : data.subscription_id;
        const occurredAt =
          typeof event.occurred_at === 'string' && Number.isFinite(Date.parse(event.occurred_at))
            ? new Date(event.occurred_at).toISOString()
            : '';
        const previousSubscriptionEventTime = subIdFromEvent
          ? serverState.paddleSubscriptionEventTimes[subIdFromEvent]
          : undefined;
        const isStaleSubscriptionEvent =
          evtType.startsWith('subscription.') &&
          Boolean(occurredAt && previousSubscriptionEventTime) &&
          Date.parse(occurredAt) <= Date.parse(previousSubscriptionEventTime!);
        const matchedEntry = subIdFromEvent
          ? Object.values(serverState.subscriptions).find(
              (s) => s.providerSubscriptionId === subIdFromEvent
            )
          : undefined;
        const customUserId =
          (typeof data.custom_data?.userId === 'string' && data.custom_data.userId.trim()) ||
          matchedEntry?.userId ||
          '';
        const customPlan: PlanTier =
          data.custom_data?.plan === 'business'
            ? 'business'
            : data.custom_data?.plan === 'pro'
              ? 'pro'
              : matchedEntry?.plan ?? 'pro';
        const customEmail =
          typeof data.custom_data?.email === 'string'
            ? data.custom_data.email.trim().toLowerCase()
            : matchedEntry?.email ?? '';

        if (customUserId && (evtType === 'transaction.completed' || evtType === 'transaction.paid')) {
          const nowIso = new Date().toISOString();
          if (data.id) {
            const existingTx = serverState.transactions.find((t) => t.transactionId === data.id);
            if (existingTx) {
              existingTx.status = 'completed';
              existingTx.updatedAt = nowIso;
            }
          }
          if (subIdFromEvent?.startsWith('sub_') && paddle.paddleConfigured) {
            await syncPaddleSubscriptionFromApi(
              paddle,
              subIdFromEvent,
              customUserId,
              customEmail,
              customPlan
            );
          } else {
            persistServerState();
          }
        } else if (
          customUserId &&
          (evtType === 'subscription.created' ||
            evtType === 'subscription.trialing' ||
            evtType === 'subscription.activated' ||
            evtType === 'subscription.updated' ||
            evtType === 'subscription.resumed' ||
            evtType === 'subscription.canceled' ||
            evtType === 'subscription.paused' ||
            evtType === 'subscription.past_due') &&
          !isStaleSubscriptionEvent
        ) {
          serverState.subscriptions[customUserId] = mapPaddleSubscriptionToRecord(
            paddle,
            data,
            customUserId,
            customEmail,
            customPlan
          );
          if (subIdFromEvent && occurredAt) {
            serverState.paddleSubscriptionEventTimes[subIdFromEvent] = occurredAt;
          }
          paddleSubSyncTimestamp.set(customUserId, Date.now());
          persistServerState();
        }

        if (eventId) {
          serverState.paddleWebhookEventIds.push(eventId);
          if (serverState.paddleWebhookEventIds.length > 500) {
            serverState.paddleWebhookEventIds = serverState.paddleWebhookEventIds.slice(-500);
          }
        }
        persistServerState();
        res.json({ ok: true });
      } catch {
        res.status(400).json({ ok: false, error: 'Payload de webhook inválido.' });
      }
    }
  );

  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'todostock-api' });
  });

  // Google Play Trusted Web Activity Digital Asset Links verification
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const pkg = (process.env.ANDROID_PACKAGE_NAME ?? 'com.todostock.app').trim();
    const fp = (process.env.ANDROID_SHA256_FINGERPRINT ?? '').trim();
    if (!fp) {
      res.json([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: pkg,
            sha256_cert_fingerprints: [],
          },
        },
      ]);
      return;
    }
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints: fp.split(',').map((s) => s.trim()).filter(Boolean),
        },
      },
    ]);
  });

  // --- STAGE 2: AI PRODUCT PHOTO RECOGNITION ---
  app.post('/api/ai/analyze-product', verifyFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'El servicio de Inteligencia Artificial requiere GEMINI_API_KEY en el servidor.',
      });
      return;
    }

    const body = req.body as {
      imageDataUrl?: unknown;
      mode?: unknown;
      language?: unknown;
      categories?: unknown;
    };

    if (typeof body.imageDataUrl !== 'string') {
      res.status(400).json({ ok: false, error: 'Debes enviar una fotografía válida.' });
      return;
    }

    const parsed = parseDataUrl(body.imageDataUrl);
    if (!parsed) {
      res.status(400).json({ ok: false, error: 'Formato de imagen no soportado.' });
      return;
    }

    const language = body.language === 'en' ? 'en' : 'es';
    const mode = body.mode === 'negocio' ? 'negocio' : 'hogar';
    const categories = Array.isArray(body.categories)
      ? body.categories.filter((c): c is string => typeof c === 'string').slice(0, 30)
      : [];

    const promptText =
      language === 'en'
        ? `Analyze this photo for a ${mode === 'negocio' ? 'business' : 'home'} inventory app. Identify the main product or object, suggest a concise product name, extract brand and model if visible, pick the best matching category from [${categories.join(', ')}] (or suggest a clear new one), provide a brief 1-sentence description, and suggest the counting unit (e.g. unidades, kg, litros, cajas).`
        : `Analiza esta fotografía para una aplicación de inventario de ${mode === 'negocio' ? 'negocio' : 'hogar'}. Identifica el producto u objeto principal, sugiere un nombre claro en español, extrae marca y modelo si son visibles, elige la mejor categoría de la lista [${categories.join(', ')}] (o sugiere una nueva clara), redacta una descripción breve de 1 oración y sugiere la unidad de conteo (ej. unidades, kg, litros, cajas).`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { mimeType: parsed.mimeType, data: parsed.data } },
            { text: promptText },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Suggested product name' },
              brand: { type: Type.STRING, description: 'Detected brand or empty string' },
              model: { type: Type.STRING, description: 'Detected model or empty string' },
              category: { type: Type.STRING, description: 'Suggested category' },
              description: { type: Type.STRING, description: 'Brief 1-sentence product summary' },
              estimatedUnit: { type: Type.STRING, description: 'Suggested counting unit' },
              confidenceNote: { type: Type.STRING, description: 'Short note about what was detected' },
            },
            required: ['name', 'brand', 'model', 'category', 'description', 'estimatedUnit', 'confidenceNote'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const suggestion = JSON.parse(rawText);
      res.json({ ok: true, suggestion });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al analizar la imagen con IA.';
      res.status(502).json({ ok: false, error: msg });
    }
  });

  // --- STAGE 2: AI LABEL / INVOICE / RECEIPT OCR ---
  app.post('/api/ai/analyze-document', verifyFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'El servicio de Inteligencia Artificial requiere GEMINI_API_KEY en el servidor.',
      });
      return;
    }

    const body = req.body as {
      imageDataUrl?: unknown;
      language?: unknown;
    };

    if (typeof body.imageDataUrl !== 'string') {
      res.status(400).json({ ok: false, error: 'Debes adjuntar una imagen de la etiqueta o factura.' });
      return;
    }

    const parsed = parseDataUrl(body.imageDataUrl);
    if (!parsed) {
      res.status(400).json({ ok: false, error: 'Formato de archivo no soportado para lectura IA.' });
      return;
    }

    const language = body.language === 'en' ? 'en' : 'es';
    const promptText =
      language === 'en'
        ? 'Read this label, receipt, invoice, or warranty document. Extract the document title, type (invoice, warranty, manual, or other), issuer/store name, document number, issue date (valid YYYY-MM-DD with 4-digit year 1900-2100 if clearly printed, else empty string ""), expiration/warranty end date (valid YYYY-MM-DD with 4-digit year 1900-2100 if clearly printed, else empty string ""), total numeric amount (0 if absent), and up to 10 detected line items with name, brand, model, quantity, unitCost, and expiryDate (valid YYYY-MM-DD or ""). Never invent placeholder dates.'
        : 'Lee esta etiqueta, recibo, factura o certificado de garantía. Extrae el título del documento, tipo (invoice, warranty, manual u other), comercio/emisor, número de documento, fecha de emisión (YYYY-MM-DD real con año de 4 dígitos entre 1900 y 2100 si es legible, o cadena vacía ""), fecha de vencimiento o fin de garantía (YYYY-MM-DD real entre 1900 y 2100 si es legible, o cadena vacía ""), total numérico (0 si no aparece), y hasta 10 productos detectados con nombre, marca, modelo, cantidad, costo unitario y fecha de vencimiento (YYYY-MM-DD real o ""). Nunca inventes fechas falsas ni de relleno.';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { mimeType: parsed.mimeType, data: parsed.data } },
            { text: promptText },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              docType: { type: Type.STRING, description: 'invoice | warranty | manual | other' },
              issuer: { type: Type.STRING },
              docNumber: { type: Type.STRING },
              issueDate: { type: Type.STRING },
              expiryDate: { type: Type.STRING },
              detectedTotal: { type: Type.NUMBER },
              detectedItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    brand: { type: Type.STRING },
                    model: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    unitCost: { type: Type.NUMBER },
                    expiryDate: { type: Type.STRING },
                  },
                  required: ['name', 'brand', 'model', 'quantity', 'unitCost', 'expiryDate'],
                },
              },
            },
            required: [
              'title',
              'docType',
              'issuer',
              'docNumber',
              'issueDate',
              'expiryDate',
              'detectedTotal',
              'detectedItems',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const extraction = JSON.parse(rawText);
      res.json({ ok: true, extraction });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al leer el documento con IA.';
      res.status(502).json({ ok: false, error: msg });
    }
  });

  // --- STAGE 3: PADDLE BILLING (SANDBOX ONLY — CARDS & PAYPAL · 1-MONTH FREE TRIAL) ---
  app.get('/api/billing/config', async (_req, res) => {
    const paddle = getPaddleConfig();
    const defaultFirstCharge = computeFirstChargeDateIso('month', 1);

    const [proPrice, bizPrice] = await Promise.all([
      paddle.paddleConfigured && paddle.proConfigured
        ? fetchPaddlePriceSummary(paddle, paddle.priceIdPro, 'pro')
        : Promise.resolve<PaddlePriceCheckResult | null>(null),
      paddle.paddleConfigured && paddle.businessConfigured
        ? fetchPaddlePriceSummary(paddle, paddle.priceIdBusiness, 'business')
        : Promise.resolve<PaddlePriceCheckResult | null>(null),
    ]);

    res.json({
      ok: true,
      paymentsEnabled: paddle.paymentsEnabled,
      paddleConfigured: paddle.paddleConfigured,
      paddleEnv: paddle.env,
      sandboxGuardError: paddle.sandboxGuardError,
      clientToken: paddle.clientToken,
      announcement: serverState.settings.announcement,
      plans: [
        {
          id: 'free',
          monthlyUsd: 0,
          maxProducts: 50,
          configured: true,
          trialDays: null,
          trialMonths: null,
          trialConfigured: true,
          priceIssue: null,
          firstChargeDateIso: null,
        },
        {
          id: 'pro',
          monthlyUsd: 3.99,
          maxProducts: null,
          configured: paddle.proConfigured,
          trialDays: proPrice?.trialDays ?? null,
          trialMonths: proPrice?.trialMonths ?? 1,
          trialConfigured: proPrice ? proPrice.trialConfigured : null,
          priceIssue: proPrice?.issue ?? null,
          firstChargeDateIso: proPrice?.firstChargeDateIso ?? defaultFirstCharge,
        },
        {
          id: 'business',
          monthlyUsd: 7.99,
          maxProducts: null,
          configured: paddle.businessConfigured,
          trialDays: bizPrice?.trialDays ?? null,
          trialMonths: bizPrice?.trialMonths ?? 1,
          trialConfigured: bizPrice ? bizPrice.trialConfigured : null,
          priceIssue: bizPrice?.issue ?? null,
          firstChargeDateIso: bizPrice?.firstChargeDateIso ?? defaultFirstCharge,
        },
      ],
    });
  });

  app.get('/api/billing/status', verifyFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.verifiedUser!;
    serverState.usersSeen[user.uid] = {
      uid: user.uid,
      email: user.email,
      lastSeenAt: new Date().toISOString(),
      emailVerified: user.emailVerified,
    };
    persistServerState();

    const paddle = getPaddleConfig();
    let record = serverState.subscriptions[user.uid] ?? null;
    const forceSync = req.query.force === '1';
    const lastSync = paddleSubSyncTimestamp.get(user.uid) ?? 0;

    if (
      paddle.paddleConfigured &&
      !paddle.sandboxGuardError &&
      record?.provider === 'paddle' &&
      record.providerSubscriptionId?.startsWith('sub_') &&
      (forceSync || Date.now() - lastSync > 15_000)
    ) {
      const synced = await syncPaddleSubscriptionFromApi(
        paddle,
        record.providerSubscriptionId,
        user.uid,
        user.email,
        record.plan
      );
      if (synced.ok && synced.record) {
        record = synced.record;
      }
    }

    if (user.emailVerified && isVerifiedAdminEmail(user.email)) {
      record = {
        userId: user.uid,
        email: user.email,
        plan: 'business',
        status: 'active',
        provider: 'admin',
        cancelAtPeriodEnd: false,
        updatedAt: new Date().toISOString(),
      };
    }

    res.json({
      ok: true,
      subscription: record,
      paymentsEnabled: paddle.paymentsEnabled,
      paddleConfigured: paddle.paddleConfigured,
      paddleEnv: paddle.env,
      sandboxGuardError: paddle.sandboxGuardError,
      announcement: serverState.settings.announcement,
    });
  });

  app.post(
    '/api/billing/paddle/create-transaction',
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const paddle = getPaddleConfig();
      if (paddle.sandboxGuardError) {
        res.status(403).json({ ok: false, error: paddle.sandboxGuardError });
        return;
      }
      if (!paddle.paddleConfigured || !paddle.paymentsEnabled) {
        res.status(503).json({
          ok: false,
          configured: paddle.paddleConfigured,
          error:
            'Los pagos están desactivados hasta que configures las variables de Paddle Sandbox en el servidor.',
        });
        return;
      }

      const body = req.body as { plan?: unknown };
      const plan = body.plan === 'pro' || body.plan === 'business' ? body.plan : null;
      if (!plan) {
        res.status(400).json({ ok: false, error: 'Plan de suscripción inválido.' });
        return;
      }

      const priceId = plan === 'pro' ? paddle.priceIdPro : paddle.priceIdBusiness;
      const priceCheck = await fetchPaddlePriceSummary(paddle, priceId, plan, true);
      if (!priceCheck.ok) {
        res.status(400).json({
          ok: false,
          error:
            priceCheck.issue ??
            'El precio en Paddle Sandbox debe incluir 1 mes de prueba gratis y el monto mensual configurado.',
        });
        return;
      }

      const amountUsd = plan === 'pro' ? '3.99' : '7.99';
      const user = req.verifiedUser!;
      const appUrl = resolveAppUrl(req);

      try {
        const txRes = await fetch(`${paddle.apiBase}/transactions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${paddle.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            items: [{ price_id: priceId, quantity: 1 }],
            collection_mode: 'automatic',
            custom_data: {
              userId: user.uid,
              email: user.email,
              plan,
            },
            checkout: {
              url: `${appUrl}/?paddle=return&plan=${plan}`,
            },
          }),
        });

        const txData = (await txRes.json()) as {
          data?: {
            id?: string;
            checkout?: { url?: string | null };
          };
          error?: { detail?: string; message?: string };
        };

        const txId = txData.data?.id;
        if (!txRes.ok || !txId) {
          res.status(502).json({
            ok: false,
            error:
              txData.error?.detail ??
              txData.error?.message ??
              'Paddle Sandbox no pudo crear la transacción de prueba.',
          });
          return;
        }

        const nowIso = new Date().toISOString();
        serverState.transactions.unshift({
          transactionId: txId,
          userId: user.uid,
          email: user.email,
          plan,
          amountUsd,
          status: 'created',
          env: 'sandbox',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        if (serverState.transactions.length > 200) {
          serverState.transactions = serverState.transactions.slice(0, 200);
        }
        persistServerState();

        res.json({
          ok: true,
          transactionId: txId,
          checkoutUrl: txData.data?.checkout?.url ?? '',
          clientToken: paddle.clientToken,
          firstChargeDateIso: priceCheck.firstChargeDateIso,
          env: 'sandbox',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error conectando con Paddle Sandbox.';
        res.status(502).json({ ok: false, error: msg });
      }
    }
  );

  app.post(
    '/api/billing/paddle/verify-transaction',
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const paddle = getPaddleConfig();
      if (paddle.sandboxGuardError) {
        res.status(403).json({ ok: false, error: paddle.sandboxGuardError });
        return;
      }
      if (!paddle.paddleConfigured || !paddle.paymentsEnabled) {
        res.status(503).json({
          ok: false,
          error: 'Paddle Sandbox no está configurado en el servidor.',
        });
        return;
      }

      const body = req.body as { transactionId?: unknown };
      const transactionId =
        typeof body.transactionId === 'string' ? body.transactionId.trim() : '';
      if (!/^txn_[A-Za-z0-9_-]{8,80}$/.test(transactionId)) {
        res.status(400).json({ ok: false, error: 'Identificador de transacción Paddle inválido.' });
        return;
      }

      const user = req.verifiedUser!;
      const existingTx = serverState.transactions.find((t) => t.transactionId === transactionId);
      if (existingTx && existingTx.userId !== user.uid) {
        res.status(403).json({
          ok: false,
          error: 'Esta transacción no corresponde a tu cuenta autenticada.',
        });
        return;
      }

      try {
        let tx: {
          id?: string;
          status?: string;
          subscription_id?: string | null;
          custom_data?: { userId?: string; plan?: string };
        } | undefined;
        let lastErrorDetail: string | undefined;

        // Paddle Sandbox may take ~500ms after checkout completion to attach subscription_id
        for (let attempt = 0; attempt < 3; attempt++) {
          const verifyRes = await fetch(
            `${paddle.apiBase}/transactions/${encodeURIComponent(transactionId)}`,
            {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${paddle.apiKey}`,
              },
            }
          );

          const verifyData = (await verifyRes.json()) as {
            data?: {
              id?: string;
              status?: string;
              subscription_id?: string | null;
              custom_data?: { userId?: string; plan?: string };
            };
            error?: { detail?: string };
          };
          lastErrorDetail = verifyData.error?.detail;
          if (!verifyRes.ok || !verifyData.data) {
            tx = undefined;
            break;
          }
          tx = verifyData.data;
          const statusOkNow = tx.status === 'completed' || tx.status === 'paid';
          if (statusOkNow && tx.subscription_id?.startsWith('sub_')) {
            break;
          }
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 700));
          }
        }

        const statusOk = tx?.status === 'completed' || tx?.status === 'paid';
        const ownerOk = tx?.custom_data?.userId === user.uid;

        if (!tx || !statusOk || !ownerOk) {
          if (existingTx) {
            existingTx.status = 'failed';
            existingTx.updatedAt = new Date().toISOString();
            persistServerState();
          }
          res.status(402).json({
            ok: false,
            verified: false,
            error:
              lastErrorDetail ??
              'Paddle Sandbox aún no confirma la transacción en el servidor.',
          });
          return;
        }

        if (!tx.subscription_id || !tx.subscription_id.startsWith('sub_')) {
          res.status(202).json({
            ok: false,
            verified: false,
            error:
              'Paddle confirmó el checkout, pero la suscripción aún se está creando en Sandbox. Pulsa «Verificar con Paddle» en unos segundos.',
          });
          return;
        }

        const fallbackPlan: 'pro' | 'business' =
          tx.custom_data?.plan === 'business' || existingTx?.plan === 'business'
            ? 'business'
            : 'pro';

        const synced = await syncPaddleSubscriptionFromApi(
          paddle,
          tx.subscription_id,
          user.uid,
          user.email,
          fallbackPlan
        );

        if (!synced.ok || !synced.record) {
          res.status(502).json({
            ok: false,
            verified: false,
            error:
              synced.error ??
              'No se pudo verificar el estado de la suscripción directamente con Paddle Sandbox.',
          });
          return;
        }

        if (synced.record.status !== 'trialing' && synced.record.status !== 'active') {
          res.status(402).json({
            ok: false,
            verified: false,
            subscription: synced.record,
            error: `La suscripción en Paddle Sandbox figura como "${synced.record.status}", por lo que no se activó el plan.`,
          });
          return;
        }

        if (existingTx) {
          existingTx.status = 'completed';
          existingTx.updatedAt = new Date().toISOString();
          persistServerState();
        }

        res.json({ ok: true, verified: true, subscription: synced.record });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error verificando suscripción en Paddle Sandbox.';
        res.status(502).json({ ok: false, error: msg });
      }
    }
  );

  app.post(
    '/api/billing/paddle/cancel',
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.verifiedUser!;
      const current = serverState.subscriptions[user.uid];
      if (!current || current.plan === 'free' || (current.status !== 'active' && current.status !== 'trialing')) {
        res.status(400).json({
          ok: false,
          error: 'No tienes una prueba o suscripción activa para cancelar.',
        });
        return;
      }

      if (current.provider === 'admin') {
        current.cancelAtPeriodEnd = true;
        current.updatedAt = new Date().toISOString();
        persistServerState();
        res.json({
          ok: true,
          subscription: current,
          message: 'Suscripción asignada marcada para no renovarse al finalizar el período.',
        });
        return;
      }

      const paddle = getPaddleConfig();
      if (paddle.sandboxGuardError) {
        res.status(403).json({ ok: false, error: paddle.sandboxGuardError });
        return;
      }
      if (!paddle.paddleConfigured || !current.providerSubscriptionId?.startsWith('sub_')) {
        res.status(400).json({
          ok: false,
          error: 'No se encontró un ID de suscripción válido de Paddle Sandbox para cancelar en el servidor.',
        });
        return;
      }

      try {
        const cancelRes = await fetch(
          `${paddle.apiBase}/subscriptions/${encodeURIComponent(current.providerSubscriptionId)}/cancel`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${paddle.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ effective_from: 'next_billing_period' }),
          }
        );

        const cancelBody = (await cancelRes.json()) as {
          data?: PaddleApiSubscription;
          error?: { detail?: string; message?: string };
        };

        if (!cancelRes.ok) {
          // Check live subscription in case cancellation was already scheduled
          const check = await syncPaddleSubscriptionFromApi(
            paddle,
            current.providerSubscriptionId,
            user.uid,
            user.email,
            current.plan
          );
          if (check.ok && check.record?.cancelAtPeriodEnd) {
            res.json({
              ok: true,
              subscription: check.record,
              message:
                check.record.status === 'trialing'
                  ? 'Cancelación ya confirmada en Paddle Sandbox. Tu acceso sigue durante el mes gratis y no se te cobrará nada.'
                  : 'Cancelación ya confirmada en Paddle Sandbox para el fin del período actual.',
            });
            return;
          }
          res.status(502).json({
            ok: false,
            error:
              cancelBody.error?.detail ??
              cancelBody.error?.message ??
              'Paddle Sandbox no confirmó la cancelación.',
          });
          return;
        }

        const updatedRecord = cancelBody.data
          ? mapPaddleSubscriptionToRecord(
              paddle,
              cancelBody.data,
              user.uid,
              user.email,
              current.plan
            )
          : (
              await syncPaddleSubscriptionFromApi(
                paddle,
                current.providerSubscriptionId,
                user.uid,
                user.email,
                current.plan
              )
            ).record ?? {
              ...current,
              cancelAtPeriodEnd: true,
              nextBilledAt: undefined,
              updatedAt: new Date().toISOString(),
            };

        serverState.subscriptions[user.uid] = updatedRecord;
        paddleSubSyncTimestamp.set(user.uid, Date.now());
        persistServerState();

        res.json({
          ok: true,
          subscription: updatedRecord,
          message:
            updatedRecord.status === 'trialing'
              ? 'Suscripción cancelada en Paddle Sandbox durante tu mes gratis. Conservas acceso hasta el fin de la prueba y no se te cobrará nada ($0,00).'
              : 'Suscripción cancelada en Paddle Sandbox. Tu acceso continúa hasta el fin del período actual y no habrá más cobros.',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error conectando con Paddle Sandbox para cancelar.';
        res.status(502).json({ ok: false, error: msg });
      }
    }
  );

  // --- ADMIN PANEL ROUTES (PROTECTED BY ADMIN_EMAIL ON SERVER) ---
  app.get('/api/admin/status', verifyFirebaseAuth, (req: AuthenticatedRequest, res) => {
    const user = req.verifiedUser!;
    const adminConfigured = getAdminEmail().length > 0;
    const isAdmin = isVerifiedAdminEmail(user.email);
    res.json({ ok: true, isAdmin, adminConfigured });
  });

  app.get(
    '/api/admin/dashboard',
    verifyFirebaseAuth,
    requireAdmin,
    (_req: AuthenticatedRequest, res) => {
      const paddle = getPaddleConfig();
      const adminEmail = getAdminEmail();
      const maskedAdmin = adminEmail
        ? adminEmail.replace(
            /^(.{2})(.*)(@.*)$/,
            (_, a: string, b: string, c: string) => `${a}${'*'.repeat(Math.min(6, b.length))}${c}`
          )
        : '';

      const users = Object.values(serverState.usersSeen)
        .map((u) => ({
          uid: u.uid,
          email: u.email,
          lastSeenAt: u.lastSeenAt,
          subscription:
            u.emailVerified === true && isVerifiedAdminEmail(u.email)
              ? {
                  userId: u.uid,
                  email: u.email,
                  plan: 'business' as PlanTier,
                  status: 'active' as const,
                  provider: 'admin' as const,
                  cancelAtPeriodEnd: false,
                  updatedAt: u.lastSeenAt,
                }
              : serverState.subscriptions[u.uid] ?? {
                  userId: u.uid,
                  email: u.email,
                  plan: 'free' as PlanTier,
                  status: 'active' as const,
                  provider: 'none' as const,
                  cancelAtPeriodEnd: false,
                  updatedAt: u.lastSeenAt,
                },
        }))
        .sort((a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime());

      const sixtyDaysAgo = Date.now() - 60 * 24 * 60 * 60 * 1000;
      const paidPlanUsersLast60Days = new Set(
        Object.values(serverState.subscriptions)
          .filter(
            (subscription) =>
              (subscription.plan === 'pro' || subscription.plan === 'business') &&
              (subscription.status === 'active' ||
                subscription.status === 'trialing' ||
                Date.parse(subscription.updatedAt) >= sixtyDaysAgo)
          )
          .map((subscription) => subscription.userId)
      ).size;

      res.json({
        ok: true,
        adminEmailMasked: maskedAdmin,
        config: {
          adminConfigured: Boolean(adminEmail),
          geminiConfigured: Boolean(getGeminiClient()),
          paddleConfigured: paddle.paddleConfigured,
          paddleEnv: paddle.env,
          sandboxGuardError: paddle.sandboxGuardError,
          paymentsEnabled: paddle.paymentsEnabled,
          androidConfigured: Boolean((process.env.ANDROID_SHA256_FINGERPRINT ?? '').trim()),
        },
        settings: serverState.settings,
        paidPlanUsersLast60Days,
        users,
        transactions: serverState.transactions.slice(0, 50),
        audit: serverState.audit.slice(0, 30),
      });
    }
  );

  app.post(
    '/api/admin/settings',
    verifyFirebaseAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const body = req.body as { paymentsActive?: unknown; announcement?: unknown };
      if (typeof body.paymentsActive === 'boolean') {
        serverState.settings.paymentsActive = body.paymentsActive;
      }
      if (typeof body.announcement === 'string') {
        serverState.settings.announcement = body.announcement.trim().slice(0, 240);
      }
      appendAudit(
        req.verifiedUser!.email,
        'update_settings',
        `paymentsActive=${String(serverState.settings.paymentsActive)}`
      );
      persistServerState();
      res.json({ ok: true, settings: serverState.settings });
    }
  );

  app.post(
    '/api/admin/subscriptions',
    verifyFirebaseAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const body = req.body as { userId?: unknown; email?: unknown; plan?: unknown };
      const plan: PlanTier | null =
        body.plan === 'free' || body.plan === 'pro' || body.plan === 'business'
          ? body.plan
          : null;
      const targetUid = typeof body.userId === 'string' ? body.userId.trim() : '';
      const targetEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

      if (!plan || !targetUid || !/^[a-zA-Z0-9_-]{3,128}$/.test(targetUid)) {
        res.status(400).json({ ok: false, error: 'Usuario o plan inválido.' });
        return;
      }

      const now = new Date();
      const periodEnd =
        plan === 'free'
          ? undefined
          : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

      const updated: ServerSubscriptionRecord = {
        userId: targetUid,
        email: targetEmail || serverState.usersSeen[targetUid]?.email || '',
        plan,
        status: 'active',
        provider: plan === 'free' ? 'none' : 'admin',
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
        updatedAt: now.toISOString(),
      };
      serverState.subscriptions[targetUid] = updated;
      appendAudit(req.verifiedUser!.email, `set_plan_${plan}`, updated.email || targetUid);
      persistServerState();

      res.json({ ok: true, subscription: updated });
    }
  );

  // Vite middleware in development, static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(rootDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TodoStock server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

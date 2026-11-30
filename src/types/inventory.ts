export type WorkspaceMode = 'hogar' | 'negocio';
export type Language = 'es' | 'en';
export type PlanId = 'free' | 'pro' | 'business';
export type SubscriptionStatus = 'active' | 'trialing' | 'pending' | 'cancelled' | 'past_due';
export type PaymentProvider = 'none' | 'paddle' | 'paypal' | 'admin';

export type AppView =
  | 'dashboard'
  | 'inventory'
  | 'alerts'
  | 'restock'
  | 'movements'
  | 'reports'
  | 'team'
  | 'catalog'
  | 'plans'
  | 'backup'
  | 'admin';

export type StockStatus = 'ok' | 'low' | 'out';
export type ExpirationStatus = 'none' | 'ok' | 'soon' | 'expired';
export type MovementType = 'entrada' | 'salida' | 'ajuste';
export type DocumentType = 'invoice' | 'warranty' | 'manual' | 'other';
export type WorkspaceMemberRole = 'admin' | 'editor' | 'viewer';
export type WorkspaceMemberStatus = 'invited' | 'active';

export const SCHEMA_LIMITS = {
  WORKSPACE_NAME_MAX: 80,
  ITEM_NAME_MAX: 140,
  ITEM_DESC_MAX: 600,
  ITEM_BRAND_MAX: 80,
  ITEM_MODEL_MAX: 80,
  ITEM_SKU_MAX: 64,
  CATEGORY_MAX: 64,
  LOCATION_MAX: 80,
  UNIT_MAX: 32,
  SUPPLIER_MAX: 100,
  DATE_MAX: 20,
  PHOTO_DATA_URL_MAX: 180000,
  DOC_TITLE_MAX: 140,
  DOC_ISSUER_MAX: 120,
  DOC_NUMBER_MAX: 80,
  DOC_NOTES_MAX: 400,
  DOC_FILE_DATA_URL_MAX: 220000,
  DOC_FILE_NAME_MAX: 140,
  MOVEMENT_REASON_MAX: 240,
  MEMBER_EMAIL_MAX: 254,
  MEMBER_NAME_MAX: 120,
  FREE_PLAN_MAX_PRODUCTS: 50,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  preferredLanguage: Language;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionInfo {
  userId: string;
  plan: PlanId;
  status: SubscriptionStatus;
  provider: PaymentProvider;
  providerSubscriptionId?: string;
  trialEndsAt?: string;
  nextBilledAt?: string;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd: boolean;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  mode: WorkspaceMode;
  currency: string;
  categories: string[];
  locations: string[];
  createdAt: string;
  updatedAt: string;
}

export interface InventoryItem {
  id: string;
  ownerId: string;
  workspaceId: string;
  name: string;
  description: string;
  brand: string;
  model: string;
  sku: string;
  category: string;
  location: string;
  quantity: number;
  minStock: number;
  unit: string;
  unitCost: number;
  salePrice?: number;
  supplier: string;
  purchaseDate: string;
  warrantyDate: string;
  expiryDate: string;
  photoDataUrl: string;
  aiSuggested: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductDocument {
  id: string;
  ownerId: string;
  workspaceId: string;
  itemId: string;
  title: string;
  docType: DocumentType;
  issuer: string;
  docNumber: string;
  issueDate: string;
  expiryDate: string;
  notes: string;
  fileDataUrl: string;
  fileName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  ownerId: string;
  workspaceId: string;
  itemId: string;
  itemName: string;
  type: MovementType;
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  unit: string;
  reason: string;
  createdAt: string;
}

export interface ProductFormValues {
  name: string;
  description: string;
  brand: string;
  model: string;
  sku: string;
  category: string;
  location: string;
  quantity: number;
  minStock: number;
  unit: string;
  unitCost: number;
  salePrice: string;
  supplier: string;
  purchaseDate: string;
  warrantyDate: string;
  expiryDate: string;
  photoDataUrl: string;
  aiSuggested: boolean;
}

export interface DocumentFormValues {
  title: string;
  docType: DocumentType;
  issuer: string;
  docNumber: string;
  issueDate: string;
  expiryDate: string;
  notes: string;
  fileDataUrl: string;
  fileName: string;
}

export interface WorkspaceMember {
  id: string;
  ownerId: string;
  workspaceId: string;
  memberEmail: string;
  memberName: string;
  role: WorkspaceMemberRole;
  status: WorkspaceMemberStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AiProductSuggestion {
  name: string;
  brand: string;
  model: string;
  category: string;
  description: string;
  estimatedUnit: string;
  confidenceNote: string;
}

export interface AiDocumentLineItem {
  name: string;
  brand: string;
  model: string;
  quantity: number;
  unitCost: number;
  expiryDate: string;
}

export interface AiDocumentExtraction {
  title: string;
  docType: DocumentType;
  issuer: string;
  docNumber: string;
  issueDate: string;
  expiryDate: string;
  detectedTotal: number;
  detectedItems: AiDocumentLineItem[];
}

export interface BillingConfigResponse {
  ok: boolean;
  paymentsEnabled: boolean;
  paypalConfigured?: boolean;
  durableSubscriptionStoreConfigured?: boolean;
  paypalEnv?: 'sandbox' | 'live' | null;
  paypalClientId?: string;
  paypalPlanIdPro?: string;
  paypalPlanIdBusiness?: string;
  paymentSetupMessage?: string | null;
  paddleConfigured: boolean;
  paddleEnv: 'sandbox';
  sandboxGuardError?: string | null;
  clientToken?: string;
  announcement?: string;
  plans: Array<{
    id: PlanId;
    monthlyUsd: number;
    maxProducts: number | null;
    configured?: boolean;
    trialDays?: number | null;
    trialMonths?: number | null;
    trialConfigured?: boolean | null;
    priceIssue?: string | null;
    firstChargeDateIso?: string | null;
  }>;
}

export interface AdminDashboardResponse {
  ok: boolean;
  adminEmailMasked: string;
  config: {
    adminConfigured: boolean;
    geminiConfigured: boolean;
    paddleConfigured: boolean;
    paddleEnv: 'sandbox';
    sandboxGuardError?: string | null;
    paymentsEnabled: boolean;
    androidConfigured: boolean;
  };
  settings: {
    paymentsActive: boolean;
    announcement: string;
  };
  paidPlanUsersLast60Days: number;
  users: Array<{
    uid: string;
    email: string;
    lastSeenAt: string;
    subscription: SubscriptionInfo & { email?: string };
  }>;
  transactions: Array<{
    transactionId: string;
    userId: string;
    email: string;
    plan: 'pro' | 'business';
    amountUsd: string;
    status: 'created' | 'completed' | 'failed';
    env: 'sandbox';
    createdAt: string;
    updatedAt: string;
  }>;
  audit: Array<{
    id: string;
    adminEmail: string;
    action: string;
    target: string;
    createdAt: string;
  }>;
}

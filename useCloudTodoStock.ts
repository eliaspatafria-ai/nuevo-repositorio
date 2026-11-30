import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_CATEGORIES_BY_MODE, DEFAULT_LOCATIONS_BY_MODE } from '../data/seedData';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DocumentFormValues,
  InventoryItem,
  Language,
  MovementType,
  ProductDocument,
  ProductFormValues,
  SCHEMA_LIMITS,
  StockMovement,
  SubscriptionInfo,
  Workspace,
  WorkspaceMember,
  WorkspaceMemberRole,
  WorkspaceMemberStatus,
  WorkspaceMode,
} from '../types/inventory';
import { generateId, validateDateInput } from '../utils/inventoryUtils';

const THEME_KEY = 'todostock_v2_theme';
const LANG_KEY = 'todostock_v2_lang';
const ACTIVE_WS_KEY = 'todostock_v2_active_ws';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

export function useCloudTodoStock() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspacesLoaded, setWorkspacesLoaded] = useState(false);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_WS_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const [itemsByWorkspace, setItemsByWorkspace] = useState<Record<string, InventoryItem[]>>({});
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [teamMembers, setTeamMembers] = useState<WorkspaceMember[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [firestoreSub, setFirestoreSub] = useState<SubscriptionInfo | null>(null);
  const [serverSub, setServerSub] = useState<SubscriptionInfo | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo>({
    userId: '',
    plan: 'free',
    status: 'active',
    provider: 'none',
    cancelAtPeriodEnd: false,
    updatedAt: new Date().toISOString(),
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [language, setLanguageState] = useState<Language>(() => {
    try {
      return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'es';
    } catch {
      return 'es';
    }
  });

  const starterCreatedRef = useRef(false);
  const languageRef = useRef<Language>(language);
  languageRef.current = language;

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setLanguage = useCallback(
    async (lang: Language) => {
      setLanguageState(lang);
      try {
        localStorage.setItem(LANG_KEY, lang);
      } catch {
        // ignore
      }
      if (user) {
        const userRef = doc(db, 'users', user.uid);
        try {
          await updateDoc(userRef, {
            preferredLanguage: lang,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // ignore if profile not yet created
        }
      }
    },
    [user]
  );

  // 1. Listen to Firebase Auth state (with failsafe timeout so UI never hangs)
  useEffect(() => {
    const failsafe = window.setTimeout(() => {
      setAuthReady(true);
    }, 4000);

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      window.clearTimeout(failsafe);
      setUser(firebaseUser);
      setAuthReady(true);
      setCloudError(null);

      if (!firebaseUser) {
        starterCreatedRef.current = false;
        setIsAdmin(false);
        setFirestoreSub(null);
        setServerSub(null);
        setWorkspaces([]);
        setWorkspacesLoaded(false);
        setItemsByWorkspace({});
        setMovements([]);
        return;
      }

      // Create or sync /users/{uid}
      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid: firebaseUser.uid,
            email: clampStr(firebaseUser.email ?? 'user@todostock.app', 254),
            displayName: clampStr(firebaseUser.displayName ?? 'Usuario TodoStock', 120),
            photoUrl: clampStr(firebaseUser.photoURL ?? '', 500),
            preferredLanguage: languageRef.current,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = snap.data();
          if (data?.preferredLanguage === 'en' || data?.preferredLanguage === 'es') {
            setLanguageState(data.preferredLanguage);
          }
        }
      } catch (err) {
        console.error('User profile sync error:', err);
      }
    });

    return () => {
      window.clearTimeout(failsafe);
      unsub();
    };
  }, []);

  // 2. Listen to /subscriptions/{uid} (read-only on client) & sync server billing/admin status
  const refreshBillingStatus = useCallback(async (force = false) => {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const statusUrl = force ? '/api/billing/status?force=1' : '/api/billing/status';
      const [billingRes, adminRes] = await Promise.all([
        fetch(statusUrl, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/status', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (billingRes.ok) {
        const bData = (await billingRes.json()) as {
          ok?: boolean;
          subscription?: SubscriptionInfo | null;
          announcement?: string;
        };
        if (typeof bData.announcement === 'string') {
          setAnnouncement(bData.announcement);
        }
        if (bData.subscription) {
          setServerSub(bData.subscription);
        }
      }

      if (adminRes.ok) {
        const aData = (await adminRes.json()) as { ok?: boolean; isAdmin?: boolean };
        setIsAdmin(Boolean(aData.isAdmin));
      } else {
        setIsAdmin(false);
      }
    } catch {
      // Keep app working even if backend billing check is temporarily unreachable
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    void refreshBillingStatus();

    const subPath = `subscriptions/${user.uid}`;
    const unsub = onSnapshot(
      doc(db, 'subscriptions', user.uid),
      (snap) => {
        if (!snap.exists()) {
          setFirestoreSub(null);
          return;
        }
        const d = snap.data();
        setFirestoreSub({
          userId: d.userId ?? user.uid,
          plan: d.plan === 'pro' || d.plan === 'business' ? d.plan : 'free',
          status:
            d.status === 'trialing' ||
            d.status === 'pending' ||
            d.status === 'cancelled' ||
            d.status === 'past_due'
              ? d.status
              : 'active',
          provider:
            d.provider === 'paddle' || d.provider === 'paypal' || d.provider === 'admin'
              ? d.provider
              : 'none',
          providerSubscriptionId: d.providerSubscriptionId,
          trialEndsAt: d.trialEndsAt,
          nextBilledAt: d.nextBilledAt,
          currentPeriodEnd: d.currentPeriodEnd,
          cancelAtPeriodEnd: Boolean(d.cancelAtPeriodEnd),
          updatedAt: tsToIso(d.updatedAt),
        });
      },
      (error) => {
        console.error('Subscription listener error:', subPath, error);
      }
    );
    return () => unsub();
  }, [authReady, user, refreshBillingStatus]);

  useEffect(() => {
    if (!user) {
      setSubscription({
        userId: '',
        plan: 'free',
        status: 'active',
        provider: 'none',
        cancelAtPeriodEnd: false,
        updatedAt: new Date().toISOString(),
      });
      return;
    }
    if (serverSub) {
      setSubscription(serverSub);
      return;
    }
    if (firestoreSub) {
      setSubscription(firestoreSub);
      return;
    }
    setSubscription({
      userId: user.uid,
      plan: 'free',
      status: 'active',
      provider: 'none',
      cancelAtPeriodEnd: false,
      updatedAt: new Date().toISOString(),
    });
  }, [user, serverSub, firestoreSub]);

  // 3. Listen to /workspaces owned by user & bootstrap default workspace if empty
  useEffect(() => {
    if (!authReady || !user) return;
    const q = query(collection(db, 'workspaces'), where('ownerId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      async (snapshot) => {
        if (snapshot.empty && !starterCreatedRef.current) {
          starterCreatedRef.current = true;
          const wsId = generateId('ws');
          const wsPath = `workspaces/${wsId}`;
          try {
            await setDoc(doc(db, 'workspaces', wsId), {
              ownerId: user.uid,
              name: languageRef.current === 'en' ? 'My Inventory' : 'Mi inventario',
              mode: 'hogar',
              currency: 'USD',
              categories: [...DEFAULT_CATEGORIES_BY_MODE.hogar],
              locations: [...DEFAULT_LOCATIONS_BY_MODE.hogar],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            console.error('Starter workspace creation error:', wsPath, err);
            setCloudError(err instanceof Error ? err.message : 'Error creando espacio inicial.');
          }
          return;
        }

        const list: Workspace[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: data.ownerId,
              name:
                data.name === 'Mi Hogar' || data.name === 'My Home'
                  ? languageRef.current === 'en'
                    ? 'My Inventory'
                    : 'Mi inventario'
                  : data.name,
              mode: (data.mode === 'negocio' ? 'negocio' : 'hogar') as WorkspaceMode,
              currency: data.currency ?? 'USD',
              categories: Array.isArray(data.categories) ? data.categories : [],
              locations: Array.isArray(data.locations) ? data.locations : [],
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          })
          .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

        setWorkspaces(list);
        setWorkspacesLoaded(true);
        setCloudError(null);

        if (list.length > 0) {
          setActiveWorkspaceIdState((prev) => {
            const exists = list.some((w) => w.id === prev);
            const next = exists ? prev : list[0].id;
            try {
              localStorage.setItem(ACTIVE_WS_KEY, next);
            } catch {
              // ignore
            }
            return next;
          });
        }
      },
      (error) => {
        console.error('Workspaces listener error:', error);
        setCloudError(error.message || 'No se pudo conectar con la base de datos.');
      }
    );

    return () => unsub();
  }, [authReady, user]);

  // 4. Listen to items across all user workspaces (gives accurate plan product count + alerts)
  useEffect(() => {
    if (!authReady || !user || workspaces.length === 0) {
      setItemsByWorkspace({});
      return;
    }

    const unsubs = workspaces.map((ws) => {
      const itemsPath = `workspaces/${ws.id}/items`;
      const q = query(collection(db, itemsPath), where('ownerId', '==', user.uid));
      return onSnapshot(
        q,
        (snapshot) => {
          const parsed: InventoryItem[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: data.ownerId,
              workspaceId: data.workspaceId,
              name: data.name ?? '',
              description: data.description ?? '',
              brand: data.brand ?? '',
              model: data.model ?? '',
              sku: data.sku ?? '',
              category: data.category ?? 'General',
              location: data.location ?? 'Principal',
              quantity: Number(data.quantity ?? 0),
              minStock: Number(data.minStock ?? 0),
              unit: data.unit ?? 'unidades',
              unitCost: Number(data.unitCost ?? 0),
              salePrice: data.salePrice !== undefined ? Number(data.salePrice) : undefined,
              supplier: data.supplier ?? '',
              purchaseDate: data.purchaseDate ?? '',
              warrantyDate: data.warrantyDate ?? '',
              expiryDate: data.expiryDate ?? '',
              photoDataUrl: data.photoDataUrl ?? '',
              aiSuggested: Boolean(data.aiSuggested),
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          setItemsByWorkspace((prev) => ({
            ...prev,
            [ws.id]: parsed,
          }));
        },
        (error) => {
          console.error('Items listener error:', itemsPath, error);
        }
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, workspaces]);

  const activeWorkspace = useMemo<Workspace | null>(() => {
    if (workspaces.length === 0) return null;
    return workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  }, [workspaces, activeWorkspaceId]);

  // 5. Listen to movements of active workspace
  useEffect(() => {
    if (!authReady || !user || !activeWorkspace) {
      setMovements([]);
      return;
    }

    const movPath = `workspaces/${activeWorkspace.id}/movements`;
    const q = query(collection(db, movPath), where('ownerId', '==', user.uid));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: StockMovement[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: data.ownerId,
              workspaceId: data.workspaceId,
              itemId: data.itemId,
              itemName: data.itemName,
              type: data.type,
              quantityDelta: Number(data.quantityDelta ?? 0),
              previousQuantity: Number(data.previousQuantity ?? 0),
              newQuantity: Number(data.newQuantity ?? 0),
              unit: data.unit ?? 'unidades',
              reason: data.reason ?? '',
              createdAt: tsToIso(data.createdAt),
            };
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setMovements(list);
      },
      (error) => {
        console.error('Movements listener error:', movPath, error);
      }
    );

    return () => unsub();
  }, [authReady, user, activeWorkspace]);

  // 5b. Listen to team members of active workspace
  useEffect(() => {
    if (!authReady || !user || !activeWorkspace) {
      setTeamMembers([]);
      return;
    }

    const membersPath = `workspaces/${activeWorkspace.id}/members`;
    const q = query(collection(db, membersPath), where('ownerId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: WorkspaceMember[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: data.ownerId,
              workspaceId: data.workspaceId,
              memberEmail: data.memberEmail ?? '',
              memberName: data.memberName ?? '',
              role: (data.role === 'admin' || data.role === 'editor' ? data.role : 'viewer') as WorkspaceMemberRole,
              status: (data.status === 'active' ? 'active' : 'invited') as WorkspaceMemberStatus,
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setTeamMembers(list);
      },
      (error) => {
        console.error('Team members listener error:', membersPath, error);
      }
    );

    return () => unsub();
  }, [authReady, user, activeWorkspace]);

  const workspaceItems = useMemo(() => {
    if (!activeWorkspace) return [];
    return itemsByWorkspace[activeWorkspace.id] ?? [];
  }, [itemsByWorkspace, activeWorkspace]);

  const allUserItems = useMemo(() => {
    return Object.values(itemsByWorkspace).flat();
  }, [itemsByWorkspace]);

  const totalProductCount = allUserItems.length;

  // Plan capability checks (strictly tied to server-confirmed subscription status)
  const hasConfirmedAccess =
    subscription.status === 'active' || subscription.status === 'trialing';
  const hasConfirmedPro =
    hasConfirmedAccess &&
    (subscription.plan === 'pro' || subscription.plan === 'business');
  const hasConfirmedBusiness =
    hasConfirmedAccess && subscription.plan === 'business';
  const maxProductsAllowed = hasConfirmedPro ? Infinity : SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS;
  const isAtFreeLimit = !hasConfirmedPro && totalProductCount >= SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS;

  const setActiveWorkspace = useCallback((workspaceId: string) => {
    setActiveWorkspaceIdState(workspaceId);
    try {
      localStorage.setItem(ACTIVE_WS_KEY, workspaceId);
    } catch {
      // ignore
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const createWorkspace = useCallback(
    async (name: string, mode: WorkspaceMode, currency: string) => {
      if (!user) return;
      const wsId = generateId('ws');
      const path = `workspaces/${wsId}`;
      try {
        await setDoc(doc(db, 'workspaces', wsId), {
          ownerId: user.uid,
          name: clampStr(name, SCHEMA_LIMITS.WORKSPACE_NAME_MAX) || 'Nuevo Espacio',
          mode,
          currency,
          categories: [...DEFAULT_CATEGORIES_BY_MODE[mode]],
          locations: [...DEFAULT_LOCATIONS_BY_MODE[mode]],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setActiveWorkspace(wsId);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, setActiveWorkspace]
  );

  const updateWorkspace = useCallback(
    async (workspaceId: string, updates: { name: string; mode: WorkspaceMode; currency: string }) => {
      const path = `workspaces/${workspaceId}`;
      try {
        await updateDoc(doc(db, 'workspaces', workspaceId), {
          name: clampStr(updates.name, SCHEMA_LIMITS.WORKSPACE_NAME_MAX) || 'Espacio',
          mode: updates.mode,
          currency: updates.currency,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    []
  );

  const deleteWorkspace = useCallback(
    async (workspaceId: string) => {
      if (workspaces.length <= 1) return;
      const path = `workspaces/${workspaceId}`;
      try {
        const itemsToDelete = itemsByWorkspace[workspaceId] ?? [];
        const batch = writeBatch(db);
        itemsToDelete.forEach((it) => {
          batch.delete(doc(db, 'workspaces', workspaceId, 'items', it.id));
        });
        batch.delete(doc(db, 'workspaces', workspaceId));
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [workspaces.length, itemsByWorkspace]
  );

  const addProduct = useCallback(
    async (values: ProductFormValues): Promise<{ ok: boolean; error?: string }> => {
      if (!user || !activeWorkspace) return { ok: false, error: 'Sin sesión activa.' };
      if (!hasConfirmedPro && totalProductCount >= SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS) {
        return {
          ok: false,
          error:
            language === 'en'
              ? `Free plan limit reached (${SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS} products). Upgrade to Pro for unlimited products.`
              : `Alcanzaste el límite de ${SCHEMA_LIMITS.FREE_PLAN_MAX_PRODUCTS} productos del Plan Gratis. Mejora al Plan Pro para productos ilimitados.`,
        };
      }

      const purchaseCheck = validateDateInput(values.purchaseDate, {
        allowEmpty: true,
        allowFuture: false,
        fieldLabelEs: 'fecha de compra',
        fieldLabelEn: 'Purchase date',
        language,
      });
      if (purchaseCheck.ok === false) return { ok: false, error: purchaseCheck.error };

      const expiryCheck = validateDateInput(values.expiryDate, {
        allowEmpty: true,
        allowFuture: true,
        fieldLabelEs: 'fecha de vencimiento',
        fieldLabelEn: 'Expiration date',
        language,
      });
      if (expiryCheck.ok === false) return { ok: false, error: expiryCheck.error };

      const warrantyCheck = hasConfirmedPro
        ? validateDateInput(values.warrantyDate, {
            allowEmpty: true,
            allowFuture: true,
            fieldLabelEs: 'fecha de garantía',
            fieldLabelEn: 'Warranty date',
            language,
          })
        : { ok: true as const, value: '' };
      if (warrantyCheck.ok === false) return { ok: false, error: warrantyCheck.error };

      const itemId = generateId('item');
      const itemPath = `workspaces/${activeWorkspace.id}/items/${itemId}`;
      const qty = Math.max(0, Number(values.quantity) || 0);
      const minStock = Math.max(0, Number(values.minStock) || 0);
      const unitCost = Math.max(0, Number(values.unitCost) || 0);
      const parsedSale =
        values.salePrice.trim() !== '' ? Math.max(0, Number(values.salePrice)) : undefined;

      const safeCategory =
        clampStr(values.category, SCHEMA_LIMITS.CATEGORY_MAX) ||
        activeWorkspace.categories[0] ||
        'General';
      const safeLocation =
        clampStr(values.location, SCHEMA_LIMITS.LOCATION_MAX) ||
        activeWorkspace.locations[0] ||
        'Principal';
      const safeName = clampStr(values.name, SCHEMA_LIMITS.ITEM_NAME_MAX);
      const safeUnit = clampStr(values.unit, SCHEMA_LIMITS.UNIT_MAX) || 'unidades';

      const payload: Record<string, unknown> = {
        ownerId: user.uid,
        workspaceId: activeWorkspace.id,
        name: safeName,
        description: clampStr(values.description, SCHEMA_LIMITS.ITEM_DESC_MAX),
        brand: clampStr(values.brand, SCHEMA_LIMITS.ITEM_BRAND_MAX),
        model: clampStr(values.model, SCHEMA_LIMITS.ITEM_MODEL_MAX),
        sku: clampStr(values.sku, SCHEMA_LIMITS.ITEM_SKU_MAX),
        category: safeCategory,
        location: safeLocation,
        quantity: qty,
        minStock,
        unit: safeUnit,
        unitCost,
        supplier: clampStr(values.supplier, SCHEMA_LIMITS.SUPPLIER_MAX),
        purchaseDate: purchaseCheck.value,
        warrantyDate: hasConfirmedPro ? warrantyCheck.value : '',
        expiryDate: expiryCheck.value,
        photoDataUrl: hasConfirmedPro
          ? (values.photoDataUrl ?? '').slice(0, SCHEMA_LIMITS.PHOTO_DATA_URL_MAX)
          : '',
        aiSuggested: Boolean(values.aiSuggested),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (parsedSale !== undefined && !Number.isNaN(parsedSale)) {
        payload.salePrice = parsedSale;
      }

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'workspaces', activeWorkspace.id, 'items', itemId), payload);

        if (qty > 0) {
          const movId = generateId('mov');
          batch.set(doc(db, 'workspaces', activeWorkspace.id, 'movements', movId), {
            ownerId: user.uid,
            workspaceId: activeWorkspace.id,
            itemId,
            itemName: safeName,
            type: 'entrada',
            quantityDelta: qty,
            previousQuantity: 0,
            newQuantity: qty,
            unit: safeUnit,
            reason:
              language === 'en'
                ? 'Initial inventory registration'
                : 'Registro inicial de inventario',
            createdAt: serverTimestamp(),
          });
        }

        const nextCategories = activeWorkspace.categories.includes(safeCategory)
          ? activeWorkspace.categories
          : [...activeWorkspace.categories, safeCategory].slice(0, 30);
        const nextLocations = activeWorkspace.locations.includes(safeLocation)
          ? activeWorkspace.locations
          : [...activeWorkspace.locations, safeLocation].slice(0, 30);

        if (
          nextCategories.length !== activeWorkspace.categories.length ||
          nextLocations.length !== activeWorkspace.locations.length
        ) {
          batch.update(doc(db, 'workspaces', activeWorkspace.id), {
            categories: nextCategories,
            locations: nextLocations,
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, itemPath);
      }
    },
    [user, activeWorkspace, hasConfirmedPro, totalProductCount, language]
  );

  const updateProduct = useCallback(
    async (itemId: string, values: ProductFormValues): Promise<{ ok: boolean; error?: string }> => {
      if (!user || !activeWorkspace) return { ok: false, error: 'Sin sesión activa.' };
      const existing = workspaceItems.find((i) => i.id === itemId);
      if (!existing) return { ok: false, error: 'Producto no encontrado.' };

      const purchaseCheck = validateDateInput(values.purchaseDate, {
        allowEmpty: true,
        allowFuture: false,
        fieldLabelEs: 'fecha de compra',
        fieldLabelEn: 'Purchase date',
        language,
      });
      if (purchaseCheck.ok === false) return { ok: false, error: purchaseCheck.error };

      const expiryCheck = validateDateInput(values.expiryDate, {
        allowEmpty: true,
        allowFuture: true,
        fieldLabelEs: 'fecha de vencimiento',
        fieldLabelEn: 'Expiration date',
        language,
      });
      if (expiryCheck.ok === false) return { ok: false, error: expiryCheck.error };

      const warrantyCheck = hasConfirmedPro
        ? validateDateInput(values.warrantyDate, {
            allowEmpty: true,
            allowFuture: true,
            fieldLabelEs: 'fecha de garantía',
            fieldLabelEn: 'Warranty date',
            language,
          })
        : { ok: true as const, value: existing.warrantyDate };
      if (warrantyCheck.ok === false) return { ok: false, error: warrantyCheck.error };

      const itemPath = `workspaces/${activeWorkspace.id}/items/${itemId}`;
      const qty = Math.max(0, Number(values.quantity) || 0);
      const minStock = Math.max(0, Number(values.minStock) || 0);
      const unitCost = Math.max(0, Number(values.unitCost) || 0);
      const parsedSale =
        values.salePrice.trim() !== '' ? Math.max(0, Number(values.salePrice)) : undefined;

      const safeCategory =
        clampStr(values.category, SCHEMA_LIMITS.CATEGORY_MAX) || existing.category;
      const safeLocation =
        clampStr(values.location, SCHEMA_LIMITS.LOCATION_MAX) || existing.location;
      const safeName = clampStr(values.name, SCHEMA_LIMITS.ITEM_NAME_MAX) || existing.name;
      const safeUnit = clampStr(values.unit, SCHEMA_LIMITS.UNIT_MAX) || existing.unit;

      const updates: Record<string, unknown> = {
        name: safeName,
        description: clampStr(values.description, SCHEMA_LIMITS.ITEM_DESC_MAX),
        brand: clampStr(values.brand, SCHEMA_LIMITS.ITEM_BRAND_MAX),
        model: clampStr(values.model, SCHEMA_LIMITS.ITEM_MODEL_MAX),
        sku: clampStr(values.sku, SCHEMA_LIMITS.ITEM_SKU_MAX),
        category: safeCategory,
        location: safeLocation,
        quantity: qty,
        minStock,
        unit: safeUnit,
        unitCost,
        supplier: clampStr(values.supplier, SCHEMA_LIMITS.SUPPLIER_MAX),
        purchaseDate: purchaseCheck.value,
        warrantyDate: hasConfirmedPro ? warrantyCheck.value : existing.warrantyDate,
        expiryDate: expiryCheck.value,
        photoDataUrl: hasConfirmedPro
          ? (values.photoDataUrl ?? '').slice(0, SCHEMA_LIMITS.PHOTO_DATA_URL_MAX)
          : existing.photoDataUrl,
        aiSuggested: Boolean(values.aiSuggested),
        updatedAt: serverTimestamp(),
      };

      if (parsedSale !== undefined && !Number.isNaN(parsedSale)) {
        updates.salePrice = parsedSale;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'workspaces', activeWorkspace.id, 'items', itemId), updates);

        const diff = qty - existing.quantity;
        if (diff !== 0) {
          const movId = generateId('mov');
          batch.set(doc(db, 'workspaces', activeWorkspace.id, 'movements', movId), {
            ownerId: user.uid,
            workspaceId: activeWorkspace.id,
            itemId,
            itemName: safeName,
            type: 'ajuste',
            quantityDelta: diff,
            previousQuantity: existing.quantity,
            newQuantity: qty,
            unit: safeUnit,
            reason:
              language === 'en'
                ? 'Manual edit adjustment'
                : 'Ajuste manual al editar producto',
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();
        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, itemPath);
      }
    },
    [user, activeWorkspace, workspaceItems, hasConfirmedPro, language]
  );

  const deleteProduct = useCallback(
    async (itemId: string) => {
      if (!activeWorkspace) return;
      const itemPath = `workspaces/${activeWorkspace.id}/items/${itemId}`;
      try {
        await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'items', itemId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, itemPath);
      }
    },
    [activeWorkspace]
  );

  const registerMovement = useCallback(
    async (itemId: string, type: MovementType, amount: number, reason: string) => {
      if (!user || !activeWorkspace) return;
      const target = workspaceItems.find((i) => i.id === itemId);
      if (!target) return;

      const cleanAmount = Math.max(0, Number(amount) || 0);
      let newQuantity = target.quantity;
      if (type === 'entrada') newQuantity = target.quantity + cleanAmount;
      else if (type === 'salida') newQuantity = Math.max(0, target.quantity - cleanAmount);
      else newQuantity = cleanAmount;

      const delta = newQuantity - target.quantity;
      if (delta === 0) return;

      const itemPath = `workspaces/${activeWorkspace.id}/items/${itemId}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'workspaces', activeWorkspace.id, 'items', itemId), {
          quantity: newQuantity,
          updatedAt: serverTimestamp(),
        });

        const movId = generateId('mov');
        batch.set(doc(db, 'workspaces', activeWorkspace.id, 'movements', movId), {
          ownerId: user.uid,
          workspaceId: activeWorkspace.id,
          itemId: target.id,
          itemName: target.name,
          type,
          quantityDelta: delta,
          previousQuantity: target.quantity,
          newQuantity,
          unit: target.unit,
          reason: clampStr(
            reason ||
              (type === 'entrada'
                ? language === 'en'
                  ? 'Stock restock'
                  : 'Entrada de inventario'
                : type === 'salida'
                  ? language === 'en'
                    ? 'Consumption or sale'
                    : 'Salida o venta'
                  : language === 'en'
                    ? 'Physical count adjustment'
                    : 'Ajuste de conteo físico'),
            SCHEMA_LIMITS.MOVEMENT_REASON_MAX
          ),
          createdAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, itemPath);
      }
    },
    [user, activeWorkspace, workspaceItems, language]
  );

  const quickAdjustStock = useCallback(
    async (itemId: string, delta: number, reason?: string) => {
      const type: MovementType = delta >= 0 ? 'entrada' : 'salida';
      await registerMovement(
        itemId,
        type,
        Math.abs(delta),
        reason ??
          (delta >= 0
            ? language === 'en'
              ? 'Quick restock (+1)'
              : 'Entrada rápida (+1)'
            : language === 'en'
              ? 'Quick consumption (-1)'
              : 'Salida rápida (-1)')
      );
    },
    [registerMovement, language]
  );

  const addCategoryOrLocation = useCallback(
    async (kind: 'categories' | 'locations', value: string) => {
      if (!activeWorkspace) return;
      const trimmed = clampStr(
        value,
        kind === 'categories' ? SCHEMA_LIMITS.CATEGORY_MAX : SCHEMA_LIMITS.LOCATION_MAX
      );
      if (!trimmed || activeWorkspace[kind].includes(trimmed)) return;
      const next = [...activeWorkspace[kind], trimmed].slice(0, 30);
      try {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
          [kind]: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workspaces/${activeWorkspace.id}`);
      }
    },
    [activeWorkspace]
  );

  const removeCategoryOrLocation = useCallback(
    async (kind: 'categories' | 'locations', value: string) => {
      if (!activeWorkspace) return;
      const next = activeWorkspace[kind].filter((entry) => entry !== value);
      try {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
          [kind]: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workspaces/${activeWorkspace.id}`);
      }
    },
    [activeWorkspace]
  );

  // Documents & Invoices subcollection per item (Pro feature)
  const subscribeToItemDocuments = useCallback(
    (itemId: string, callback: (docs: ProductDocument[]) => void) => {
      if (!user || !activeWorkspace) return () => {};
      const docsPath = `workspaces/${activeWorkspace.id}/items/${itemId}/documents`;
      const q = query(collection(db, docsPath), where('ownerId', '==', user.uid));
      return onSnapshot(
        q,
        (snapshot) => {
          const list: ProductDocument[] = snapshot.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: data.ownerId,
                workspaceId: data.workspaceId,
                itemId: data.itemId,
                title: data.title ?? '',
                docType: data.docType ?? 'invoice',
                issuer: data.issuer ?? '',
                docNumber: data.docNumber ?? '',
                issueDate: data.issueDate ?? '',
                expiryDate: data.expiryDate ?? '',
                notes: data.notes ?? '',
                fileDataUrl: data.fileDataUrl ?? '',
                fileName: data.fileName ?? '',
                createdAt: tsToIso(data.createdAt),
                updatedAt: tsToIso(data.updatedAt),
              };
            })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          callback(list);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, docsPath);
        }
      );
    },
    [user, activeWorkspace]
  );

  const addItemDocument = useCallback(
    async (itemId: string, values: DocumentFormValues): Promise<{ ok: boolean; error?: string }> => {
      if (!user || !activeWorkspace) return { ok: false, error: 'Sin sesión activa.' };
      if (!hasConfirmedPro) {
        return {
          ok: false,
          error:
            language === 'en'
              ? 'Documents and invoices require a confirmed Pro or Business plan.'
              : 'Guardar facturas y documentos requiere un Plan Pro o Negocio confirmado.',
        };
      }

      const issueCheck = validateDateInput(values.issueDate, {
        allowEmpty: true,
        allowFuture: false,
        fieldLabelEs: 'fecha de emisión',
        fieldLabelEn: 'Issue date',
        language,
      });
      if (issueCheck.ok === false) return { ok: false, error: issueCheck.error };

      const expiryCheck = validateDateInput(values.expiryDate, {
        allowEmpty: true,
        allowFuture: true,
        fieldLabelEs: 'fecha de vencimiento',
        fieldLabelEn: 'Expiration date',
        language,
      });
      if (expiryCheck.ok === false) return { ok: false, error: expiryCheck.error };

      const docId = generateId('doc');
      const docPath = `workspaces/${activeWorkspace.id}/items/${itemId}/documents/${docId}`;
      try {
        await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'items', itemId, 'documents', docId), {
          ownerId: user.uid,
          workspaceId: activeWorkspace.id,
          itemId,
          title: clampStr(values.title, SCHEMA_LIMITS.DOC_TITLE_MAX),
          docType: values.docType,
          issuer: clampStr(values.issuer, SCHEMA_LIMITS.DOC_ISSUER_MAX),
          docNumber: clampStr(values.docNumber, SCHEMA_LIMITS.DOC_NUMBER_MAX),
          issueDate: issueCheck.value,
          expiryDate: expiryCheck.value,
          notes: clampStr(values.notes, SCHEMA_LIMITS.DOC_NOTES_MAX),
          fileDataUrl: (values.fileDataUrl ?? '').slice(0, SCHEMA_LIMITS.DOC_FILE_DATA_URL_MAX),
          fileName: clampStr(values.fileName, SCHEMA_LIMITS.DOC_FILE_NAME_MAX),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }
    },
    [user, activeWorkspace, hasConfirmedPro, language]
  );

  const deleteItemDocument = useCallback(
    async (itemId: string, docId: string) => {
      if (!activeWorkspace) return;
      const docPath = `workspaces/${activeWorkspace.id}/items/${itemId}/documents/${docId}`;
      try {
        await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'items', itemId, 'documents', docId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    },
    [activeWorkspace]
  );

  const addTeamMember = useCallback(
    async (
      email: string,
      name: string,
      role: WorkspaceMemberRole
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!user || !activeWorkspace) return { ok: false, error: 'Sin sesión activa.' };
      if (!hasConfirmedBusiness) {
        return {
          ok: false,
          error:
            language === 'en'
              ? 'Multi-user team access requires a confirmed Business Plan.'
              : 'Agregar usuarios al equipo requiere un Plan Negocio confirmado.',
        };
      }

      const cleanEmail = clampStr(email.toLowerCase(), SCHEMA_LIMITS.MEMBER_EMAIL_MAX);
      const cleanName = clampStr(name, SCHEMA_LIMITS.MEMBER_NAME_MAX);
      if (!cleanEmail || !cleanEmail.includes('@') || !cleanName) {
        return {
          ok: false,
          error:
            language === 'en'
              ? 'Enter a valid name and email address.'
              : 'Ingresa un nombre y correo electrónico válidos.',
        };
      }

      if (teamMembers.some((m) => m.memberEmail.toLowerCase() === cleanEmail)) {
        return {
          ok: false,
          error:
            language === 'en'
              ? 'That email is already in this workspace team.'
              : 'Ese correo ya forma parte de este espacio.',
        };
      }

      const memberId = generateId('mem');
      const memberPath = `workspaces/${activeWorkspace.id}/members/${memberId}`;
      try {
        await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'members', memberId), {
          ownerId: user.uid,
          workspaceId: activeWorkspace.id,
          memberEmail: cleanEmail,
          memberName: cleanName,
          role,
          status: 'invited',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, memberPath);
      }
    },
    [user, activeWorkspace, hasConfirmedBusiness, teamMembers, language]
  );

  const updateTeamMemberRole = useCallback(
    async (memberId: string, role: WorkspaceMemberRole) => {
      if (!activeWorkspace || !hasConfirmedBusiness) return;
      const memberPath = `workspaces/${activeWorkspace.id}/members/${memberId}`;
      try {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'members', memberId), {
          role,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, memberPath);
      }
    },
    [activeWorkspace, hasConfirmedBusiness]
  );

  const removeTeamMember = useCallback(
    async (memberId: string) => {
      if (!activeWorkspace) return;
      const memberPath = `workspaces/${activeWorkspace.id}/members/${memberId}`;
      try {
        await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'members', memberId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, memberPath);
      }
    },
    [activeWorkspace]
  );

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  return {
    user,
    authReady,
    authLoading,
    authError,
    cloudError,
    signInWithGoogle,
    logout,
    getIdToken,
    theme,
    toggleTheme,
    language,
    setLanguage,
    workspaces,
    workspacesLoaded,
    activeWorkspace,
    workspaceItems,
    allUserItems,
    totalProductCount,
    movements,
    teamMembers,
    subscription,
    isAdmin,
    announcement,
    refreshBillingStatus,
    hasConfirmedPro,
    hasConfirmedBusiness,
    maxProductsAllowed,
    isAtFreeLimit,
    setActiveWorkspace,
    createWorkspace,
    updateWorkspace,
    deleteWorkspace,
    addProduct,
    updateProduct,
    deleteProduct,
    registerMovement,
    quickAdjustStock,
    addCategoryOrLocation,
    removeCategoryOrLocation,
    subscribeToItemDocuments,
    addItemDocument,
    deleteItemDocument,
    addTeamMember,
    updateTeamMemberRole,
    removeTeamMember,
  };
}

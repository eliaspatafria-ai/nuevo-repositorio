/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { AdminView } from './components/AdminView';
import { AdSenseSlot } from './components/AdSenseSlot';
import { AlertsView } from './components/AlertsView';
import { AuthView } from './components/AuthView';
import { BackupView } from './components/BackupView';
import { CategoriesLocationsView } from './components/CategoriesLocationsView';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardView } from './components/DashboardView';
import { DocumentsModal } from './components/DocumentsModal';
import { InventoryView } from './components/InventoryView';
import { MovementModal } from './components/MovementModal';
import { MovementsView } from './components/MovementsView';
import { ProductModal } from './components/ProductModal';
import { OfflineIndicator } from './components/PWAComponents';
import { PlansView } from './components/PlansView';
import { ReportsView } from './components/ReportsView';
import { RestockView } from './components/RestockView';
import { Sidebar } from './components/Sidebar';
import { TeamView } from './components/TeamView';
import { TopBar } from './components/TopBar';
import { WorkspaceModal } from './components/WorkspaceModal';
import { useCloudTodoStock } from './hooks/useCloudTodoStock';
import { AppView, InventoryItem, ProductFormValues } from './types/inventory';
import { getExpirationStatus, getStockStatus, getWarrantyStatus } from './utils/inventoryUtils';

type ConfirmState =
  | { type: 'delete-item'; item: InventoryItem }
  | { type: 'delete-workspace' }
  | null;

export default function App() {
  const {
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
    totalProductCount,
    movements,
    teamMembers,
    subscription,
    isAdmin,
    announcement,
    refreshBillingStatus,
    hasConfirmedPro,
    hasConfirmedBusiness,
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
  } = useCloudTodoStock();

  const [activeView, setActiveView] = useState<AppView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('paddle') || params.has('_ptxn')) {
        return 'plans';
      }
    }
    return 'dashboard';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const adsenseClientId = import.meta.env.VITE_ADSENSE_PUBLISHER_ID as string | undefined;
  const dashboardAdSlot = import.meta.env.VITE_ADSENSE_SLOT_DASHBOARD as string | undefined;
  const inventoryAdSlot = import.meta.env.VITE_ADSENSE_SLOT_INVENTORY as string | undefined;

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const [documentsItem, setDocumentsItem] = useState<InventoryItem | null>(null);

  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movementItemId, setMovementItemId] = useState<string | null>(null);

  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [editingWorkspace, setEditingWorkspace] = useState<boolean>(false);

  const [confirmState, setConfirmState] = useState<ConfirmState>(null);

  const restockCount = useMemo(() => {
    return workspaceItems.filter((item) => {
      const status = getStockStatus(item);
      return status === 'out' || status === 'low';
    }).length;
  }, [workspaceItems]);

  const alertsCount = useMemo(() => {
    return workspaceItems.filter((item) => {
      const s = getStockStatus(item);
      const e = getExpirationStatus(item.expiryDate, 15);
      const w = hasConfirmedPro ? getWarrantyStatus(item.warrantyDate, 30) : 'none';
      return (
        s === 'out' ||
        s === 'low' ||
        e === 'expired' ||
        e === 'soon' ||
        w === 'expired' ||
        w === 'soon'
      );
    }).length;
  }, [workspaceItems, hasConfirmedPro]);

  const handleOpenNewProduct = () => {
    setEditingItem(null);
    setProductModalOpen(true);
  };

  const handleOpenEditProduct = (item: InventoryItem) => {
    setEditingItem(item);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (values: ProductFormValues) => {
    if (editingItem) {
      return updateProduct(editingItem.id, values);
    }
    return addProduct(values);
  };

  const handleOpenNewMovement = (itemId?: string) => {
    setMovementItemId(itemId ?? null);
    setMovementModalOpen(true);
  };

  const confirmDialogConfig = useMemo(() => {
    if (!confirmState) return null;
    if (confirmState.type === 'delete-item') {
      return {
        title:
          language === 'en'
            ? `Delete "${confirmState.item.name}"?`
            : `¿Eliminar «${confirmState.item.name}»?`,
        description:
          language === 'en'
            ? 'This item will be removed from your cloud inventory. Previous movement history will remain for reference.'
            : 'Este producto se quitará de tu inventario en la nube. El historial de movimientos previo se conservará como referencia.',
        confirmLabel: language === 'en' ? 'Delete' : 'Sí, eliminar',
        destructive: true,
        onConfirm: async () => {
          await deleteProduct(confirmState.item.id);
          setConfirmState(null);
        },
      };
    }
    if (activeWorkspace) {
      return {
        title:
          language === 'en'
            ? `Delete space "${activeWorkspace.name}"?`
            : `¿Eliminar el espacio «${activeWorkspace.name}»?`,
        description:
          language === 'en'
            ? 'All products inside this space will be deleted permanently.'
            : 'Se borrarán permanentemente todos los productos dentro de este espacio.',
        confirmLabel: language === 'en' ? 'Delete space' : 'Eliminar espacio',
        destructive: true,
        onConfirm: async () => {
          await deleteWorkspace(activeWorkspace.id);
          setWorkspaceModalOpen(false);
          setConfirmState(null);
        },
      };
    }
    return null;
  }, [confirmState, activeWorkspace, deleteProduct, deleteWorkspace, language]);

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        TodoStock...
      </div>
    );
  }

  // Unauthenticated view
  if (!user) {
    return (
      <>
        <AuthView
          language={language}
          loading={authLoading}
          error={authError}
          onChangeLanguage={setLanguage}
          onSignInGoogle={signInWithGoogle}
        />
        <OfflineIndicator language={language} />
      </>
    );
  }

  // Waiting for initial cloud workspace bootstrap
  if (!workspacesLoaded || !activeWorkspace) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200">
        <div className="max-w-sm w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-3">
          <div className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {cloudError
              ? language === 'en'
                ? 'Could not load cloud inventory'
                : 'No se pudo cargar tu inventario'
              : language === 'en'
                ? 'Loading your cloud inventory...'
                : 'Cargando tu inventario en la nube...'}
          </div>
          {cloudError && (
            <p className="text-xs text-red-600 dark:text-red-400 break-words">{cloudError}</p>
          )}
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
            >
              {language === 'en' ? 'Retry' : 'Reintentar'}
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {language === 'en' ? 'Sign out' : 'Cerrar sesión'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        workspaces={workspaces}
        activeWorkspace={activeWorkspace}
        activeView={activeView}
        restockCount={restockCount}
        alertsCount={alertsCount}
        productCount={workspaceItems.length}
        totalProductCount={totalProductCount}
        plan={subscription.plan}
        hasConfirmedPro={hasConfirmedPro}
        isAdmin={isAdmin}
        userEmail={user.email ?? ''}
        userName={user.displayName ?? 'Usuario'}
        theme={theme}
        language={language}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectWorkspace={(id) => {
          setActiveWorkspace(id);
          setActiveView('dashboard');
        }}
        onSelectView={setActiveView}
        onOpenNewWorkspace={() => {
          setEditingWorkspace(false);
          setWorkspaceModalOpen(true);
        }}
        onOpenEditWorkspace={() => {
          setEditingWorkspace(true);
          setWorkspaceModalOpen(true);
        }}
        onToggleTheme={toggleTheme}
        onChangeLanguage={setLanguage}
        onSignOut={logout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          workspace={activeWorkspace}
          activeView={activeView}
          language={language}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenNewProduct={handleOpenNewProduct}
          onOpenNewMovement={() => handleOpenNewMovement()}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {announcement.trim() && (
            <div className="mb-5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 px-4 py-3 text-xs font-medium text-blue-900 dark:text-blue-100">
              {announcement}
            </div>
          )}

          {activeView === 'dashboard' && (
            <DashboardView
              workspace={activeWorkspace}
              items={workspaceItems}
              movements={movements}
              language={language}
              onQuickAdjust={quickAdjustStock}
              onNavigate={setActiveView}
              onOpenNewProduct={handleOpenNewProduct}
            />
          )}

          {activeView === 'inventory' && (
            <InventoryView
              workspace={activeWorkspace}
              items={workspaceItems}
              language={language}
              onQuickAdjust={quickAdjustStock}
              onEditItem={handleOpenEditProduct}
              onOpenDocuments={(item) => setDocumentsItem(item)}
              onDeleteItem={(item) => setConfirmState({ type: 'delete-item', item })}
              onOpenMovementForItem={(id) => handleOpenNewMovement(id)}
              onOpenNewProduct={handleOpenNewProduct}
            />
          )}

          {activeView === 'alerts' && (
            <AlertsView
              workspace={activeWorkspace}
              items={workspaceItems}
              language={language}
              hasConfirmedPro={hasConfirmedPro}
              onGoToPlans={() => setActiveView('plans')}
              onOpenItem={handleOpenEditProduct}
            />
          )}

          {activeView === 'restock' && (
            <RestockView
              workspace={activeWorkspace}
              items={workspaceItems}
              onRegisterMovement={registerMovement}
            />
          )}

          {activeView === 'movements' && (
            <MovementsView
              workspace={activeWorkspace}
              movements={movements}
              onOpenNewMovement={() => handleOpenNewMovement()}
            />
          )}

          {activeView === 'reports' && (
            <ReportsView
              workspace={activeWorkspace}
              items={workspaceItems}
              movements={movements}
              language={language}
              hasConfirmedPro={hasConfirmedPro}
              hasConfirmedBusiness={hasConfirmedBusiness}
              onGoToPlans={() => setActiveView('plans')}
            />
          )}

          {activeView === 'team' && (
            <TeamView
              workspace={activeWorkspace}
              ownerName={user.displayName ?? 'Propietario'}
              ownerEmail={user.email ?? ''}
              members={teamMembers}
              language={language}
              hasConfirmedBusiness={hasConfirmedBusiness}
              onAddMember={addTeamMember}
              onUpdateRole={updateTeamMemberRole}
              onRemoveMember={removeTeamMember}
              onGoToPlans={() => setActiveView('plans')}
            />
          )}

          {activeView === 'catalog' && (
            <CategoriesLocationsView
              workspace={activeWorkspace}
              items={workspaceItems}
              onAddEntry={addCategoryOrLocation}
              onRemoveEntry={removeCategoryOrLocation}
            />
          )}

          {activeView === 'plans' && (
            <PlansView
              language={language}
              subscription={subscription}
              totalProductCount={totalProductCount}
              hasConfirmedPro={hasConfirmedPro}
              getIdToken={getIdToken}
              onRefreshBilling={refreshBillingStatus}
            />
          )}

          {activeView === 'backup' && (
            <BackupView
              activeWorkspace={activeWorkspace}
              workspaceItems={workspaceItems}
              workspaceMovements={movements}
              language={language}
              hasConfirmedPro={hasConfirmedPro}
              onGoToPlans={() => setActiveView('plans')}
            />
          )}

          {activeView === 'admin' && isAdmin && (
            <AdminView
              language={language}
              isAdmin={isAdmin}
              getIdToken={getIdToken}
              onSubscriptionChanged={refreshBillingStatus}
            />
          )}

          {subscription.plan === 'free' && activeView === 'dashboard' && (
            <AdSenseSlot clientId={adsenseClientId} slotId={dashboardAdSlot} />
          )}
          {subscription.plan === 'free' && activeView === 'inventory' && (
            <AdSenseSlot clientId={adsenseClientId} slotId={inventoryAdSlot} />
          )}
        </main>
      </div>

      {/* Modals */}
      <ProductModal
        open={productModalOpen}
        workspace={activeWorkspace}
        editingItem={editingItem}
        language={language}
        hasConfirmedPro={hasConfirmedPro}
        isAtFreeLimit={isAtFreeLimit}
        getIdToken={getIdToken}
        onClose={() => setProductModalOpen(false)}
        onSave={handleSaveProduct}
        onGoToPlans={() => setActiveView('plans')}
      />

      <DocumentsModal
        open={Boolean(documentsItem)}
        item={documentsItem}
        language={language}
        hasConfirmedPro={hasConfirmedPro}
        getIdToken={getIdToken}
        subscribeToDocs={subscribeToItemDocuments}
        onAddDocument={addItemDocument}
        onDeleteDocument={deleteItemDocument}
        onGoToPlans={() => setActiveView('plans')}
        onClose={() => setDocumentsItem(null)}
      />

      <MovementModal
        open={movementModalOpen}
        items={workspaceItems}
        preselectedItemId={movementItemId}
        onClose={() => setMovementModalOpen(false)}
        onSave={registerMovement}
      />

      <WorkspaceModal
        open={workspaceModalOpen}
        editingWorkspace={editingWorkspace ? activeWorkspace : null}
        canDelete={workspaces.length > 1}
        onClose={() => setWorkspaceModalOpen(false)}
        onSave={async (values) => {
          if (editingWorkspace) {
            await updateWorkspace(activeWorkspace.id, values);
          } else {
            await createWorkspace(values.name, values.mode, values.currency);
            setActiveView('dashboard');
          }
        }}
        onDelete={() => setConfirmState({ type: 'delete-workspace' })}
      />

      <ConfirmModal
        open={Boolean(confirmDialogConfig)}
        title={confirmDialogConfig?.title ?? ''}
        description={confirmDialogConfig?.description ?? ''}
        confirmLabel={confirmDialogConfig?.confirmLabel}
        destructive={confirmDialogConfig?.destructive}
        onConfirm={() => confirmDialogConfig?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      <OfflineIndicator language={language} />
    </div>
  );
}

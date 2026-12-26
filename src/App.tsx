import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ClipboardList,
  Cloud,
  Database,
  ExternalLink,
  FileBarChart2,
  HardDriveDownload,
  LayoutDashboard,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AccessControlView } from './components/AccessControlView';
import { AuthModal, AuthModalTab } from './components/AuthModal';
import { BackupPublishView } from './components/BackupPublishView';
import { CapaWorkspaceView } from './components/CapaWorkspaceView';
import { DashboardView } from './components/DashboardView';
import { CatalogTab } from './components/DataCatalogView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MonitoringEntryView } from './components/MonitoringEntryView';
import { ReportsView } from './components/ReportsView';
import { SopFlowchartView } from './components/SopFlowchartView';
import { AppTab, MonitoringCategory } from './domain/types';
import { formatSavedTimeVi } from './domain/dataPersistence';
import {
  filterAreasForPermissions,
  filterCategoriesForPermissions,
} from './domain/governanceData';
import { loadMonitoringPreferences } from './domain/monitoringPreferences';
import { FIRESTORE_PRICING_URL, FIRESTORE_UPGRADE_URL } from './lib/firebase';
import { LabStoreProvider, useLabStore } from './lib/labStore';

const VALID_TABS: AppTab[] = [
  'dashboard',
  'monitoring',
  'capa',
  'reports',
  'catalog',
  'sop',
  'backup',
  'sheets',
  'access',
];

const TAB_TITLES: Record<AppTab, string> = {
  dashboard: 'Dashboard',
  monitoring: 'Ghi nhận kiểm soát & Danh mục dữ liệu',
  capa: 'Cảnh báo & Khắc phục Vượt ngưỡng (CAPA)',
  reports: 'Báo cáo Tuân thủ Tự động ISO 17025/GLP',
  catalog: 'Ghi nhận kiểm soát & Danh mục dữ liệu',
  sop: 'Lưu đồ Hướng dẫn Kiểm soát điều kiện và tiện nghi',
  backup: 'Sao lưu, Google Sheets & Xuất bản',
  sheets: 'Sao lưu, Google Sheets & Xuất bản',
  access: 'Phân quyền Đăng nhập & Vai trò (RBAC)',
};

function readInitialTabFromUrl(): AppTab {
  try {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab') as AppTab | null;
    if (tab && VALID_TABS.includes(tab)) {
      if (tab === 'catalog') return 'monitoring';
      if (tab === 'sheets') return 'backup';
      return tab;
    }
  } catch {
    // Ignore URL parsing issues in restricted frames
  }
  return 'dashboard';
}

function readInitialBackupSubTabFromUrl(): 'backup' | 'sheets' {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') === 'sheets' ? 'sheets' : 'backup';
  } catch {
    return 'backup';
  }
}

function LabComfortShell() {
  const {
    user,
    isCloudMode,
    needsEmailVerification,
    quotaExceeded,
    loadingData,
    syncNotice,
    sheetsAccessToken,
    logs,
    capas,
    reports,
    areas,
    equipment,
    personnel,
    standards,
    accessPolicies,
    rolePermissionsMatrix,
    publishRecords,
    sheetsConfig,
    activeRoleOverride,
    previewPolicyId,
    previewPolicy,
    effectivePermissions,
    isAccountLocked,
    setActiveRoleOverride,
    setPreviewPolicyId,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshEmailVerification,
    reauthorizeGoogleSheets,
    invalidateSheetsToken,
    signOutUser,
    recordMonitoringLog,
    updateMonitoringLog,
    updateCapaTicket,
    saveComplianceReport,
    deleteLog,
    deleteLogsByCategory,
    upsertArea,
    deleteArea,
    upsertEquipment,
    deleteEquipment,
    upsertPersonnel,
    deletePersonnel,
    upsertStandard,
    deleteStandard,
    resetStandardsToDefault,
    upsertAccessPolicy,
    deleteAccessPolicy,
    updateRolePermissionsMatrix,
    resetRolePermissionsMatrix,
    addPublishRecord,
    deletePublishRecord,
    updateSheetsConfig,
    applySheetsImport,
    restoreFromBackupBundle,
    retryCloudSync,
    resetLocalDemoData,
    clearSyncNotice,
    showNotice,
    saveStatus,
    lastSavedAtIso,
    lastSavedTarget,
    lastChangeSummary,
    hasPendingCloudChanges,
    saveCheckpoints,
    saveAllChangesNow,
    restoreFromCheckpoint,
    deleteCheckpoint,
    cloudAutoBackupConfig,
    updateCloudAutoBackupConfig,
    cloudBackupStatus,
    lastCloudBackupAtIso,
    cloudBackupError,
    cloudBackupHistory,
    pendingLocalSnapshotMeta,
    dismissPendingLocalSnapshot,
    getCloudOverwritePreview,
    overwriteCloudNow,
  } = useLabStore();

  const [activeTab, setActiveTab] = useState<AppTab>(() => readInitialTabFromUrl());
  const [backupSubTab, setBackupSubTab] = useState<'backup' | 'sheets'>(() =>
    readInitialBackupSubTabFromUrl()
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [monCategory, setMonCategory] = useState<MonitoringCategory>(() => {
    const prefs = loadMonitoringPreferences();
    return prefs.lastCategory || 'temp_rh';
  });
  const [monAreaId, setMonAreaId] = useState<string | undefined>(undefined);
  const [selectedCapaId, setSelectedCapaId] = useState<string | undefined>(undefined);
  const [catalogFocusTarget, setCatalogFocusTarget] = useState<{
    areaId?: string;
    focusField?: 'surface_sampling_method';
    token: number;
  } | null>(null);
  const [justSavedPulse, setJustSavedPulse] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('login');
  const [verifyBusy, setVerifyBusy] = useState<boolean>(false);
  const [resendBusy, setResendBusy] = useState<boolean>(false);

  const openAuthModal = (tab: AuthModalTab = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
    setMobileMenuOpen(false);
  };

  const handleResendVerification = async () => {
    setResendBusy(true);
    try {
      const res = await resendVerificationEmail();
      if (!res.ok && res.error) {
        showNotice(res.error);
      }
    } finally {
      setResendBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    setVerifyBusy(true);
    try {
      const res = await refreshEmailVerification();
      if (!res.ok && res.error) {
        showNotice(res.error);
      } else if (!res.verified && res.error) {
        showNotice(res.error);
      }
    } finally {
      setVerifyBusy(false);
    }
  };

  const savedTimeShort = useMemo(() => formatSavedTimeVi(lastSavedAtIso), [lastSavedAtIso]);

  // Brief confirmation indicator whenever a save completes
  useEffect(() => {
    if (!lastSavedAtIso || saveStatus !== 'saved') return;
    setJustSavedPulse(true);
    const timer = window.setTimeout(() => setJustSavedPulse(false), 2400);
    return () => window.clearTimeout(timer);
  }, [lastSavedAtIso, saveStatus]);

  // Keyboard shortcut Ctrl+S / Cmd+S to trigger immediate save
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (saveStatus !== 'saving') {
          void saveAllChangesNow('Lưu nhanh (Ctrl+S)');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [saveStatus, saveAllChangesNow]);

  const scopedAreas = useMemo(
    () => filterAreasForPermissions(areas, effectivePermissions),
    [areas, effectivePermissions]
  );

  const allowedCategories = useMemo(
    () => filterCategoriesForPermissions(effectivePermissions, scopedAreas),
    [effectivePermissions, scopedAreas]
  );

  const openCapaCount = useMemo(
    () => capas.filter((c) => c.status !== 'closed').length,
    [capas]
  );

  const isPreviewActive = Boolean(activeRoleOverride || previewPolicyId);

  const handleNavigate = (
    tab: AppTab,
    options?: {
      category?: MonitoringCategory;
      areaId?: string;
      capaId?: string;
      catalogTab?: CatalogTab;
      catalogFocus?: {
        areaId?: string;
        focusField?: 'surface_sampling_method';
      };
    }
  ) => {
    const resolvedTab: AppTab =
      tab === 'catalog' ? 'monitoring' : tab === 'sheets' ? 'backup' : tab;
    if (tab === 'sheets') {
      setBackupSubTab('sheets');
    } else if (tab === 'backup') {
      setBackupSubTab('backup');
    }
    if (options?.category) setMonCategory(options.category);
    if (resolvedTab === 'monitoring' || options?.areaId !== undefined) {
      setMonAreaId(options?.areaId);
    }
    if (options?.capaId) setSelectedCapaId(options.capaId);
    if (options?.catalogFocus) {
      setCatalogFocusTarget({
        ...options.catalogFocus,
        token: Date.now(),
      });
    } else if (tab === 'catalog') {
      setCatalogFocusTarget({
        token: Date.now(),
      });
    } else if (resolvedTab !== 'monitoring') {
      setCatalogFocusTarget(null);
    }
    setActiveTab(resolvedTab);
    setMobileMenuOpen(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab === 'sheets' ? 'sheets' : resolvedTab);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API restrictions
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const navItems: {
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    counter?: number;
    section?: 'ops' | 'system';
    visible?: boolean;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'ops', visible: true },
    { id: 'monitoring', label: 'Ghi nhận kiểm soát', icon: ClipboardList, section: 'ops', visible: true },
    { id: 'capa', label: 'Cảnh báo & CAPA', icon: ShieldAlert, counter: openCapaCount, section: 'ops', visible: true },
    { id: 'reports', label: 'Báo cáo tự động', icon: FileBarChart2, section: 'ops', visible: effectivePermissions.canExportReports },
    { id: 'sop', label: 'Quy trình', icon: BookOpen, section: 'ops', visible: true },
    { id: 'backup', label: 'Sao lưu & Xuất bản', icon: HardDriveDownload, section: 'system', visible: effectivePermissions.canBackupPublish || effectivePermissions.canSyncSheets },
    { id: 'access', label: 'Phân quyền đăng nhập', icon: ShieldCheck, section: 'system', visible: effectivePermissions.canManageAccess || isPreviewActive },
  ];

  const opsNavItems = navItems.filter((i) => i.section === 'ops' && i.visible !== false);
  const systemNavItems = navItems.filter((i) => i.section === 'system' && i.visible !== false);

  const defaultAnalyst =
    previewPolicy?.displayName ||
    effectivePermissions.assignedDisplayName ||
    user?.displayName ||
    personnel.find((p) => p.active)?.fullName ||
    '';

  const renderNavButton = (item: (typeof navItems)[number], compactMobile = false) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNavigate(item.id)}
        className={`w-full flex items-center justify-between gap-2.5 px-3 ${
          compactMobile ? 'py-2.5' : 'py-2'
        } rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
          isActive
            ? 'bg-teal-50 text-teal-800'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <span className="flex items-center gap-2.5 truncate">
          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`} />
          <span className="truncate">{item.label}</span>
        </span>
        {typeof item.counter === 'number' && item.counter > 0 && (
          <span
            data-testid="nav-capa-count"
            className="font-mono text-xs font-semibold text-rose-700 tabular-nums"
          >
            {item.counter}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="print-app-shell min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="h-14 px-5 flex items-center border-b border-slate-200 shrink-0">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('dashboard');
            }}
            className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            FEC_OAD
          </a>
        </div>

        <nav aria-label="Điều hướng chính" className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          <div className="space-y-0.5">{opsNavItems.map((item) => renderNavButton(item))}</div>

          <div className="pt-3 border-t border-slate-200 space-y-0.5">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Hệ thống & Liên kết
            </div>
            {systemNavItems.map((item) => renderNavButton(item))}
          </div>
        </nav>

        {/* Cloud / Local Persistence Footer */}
        <div className="p-3.5 border-t border-slate-200 space-y-2.5 text-xs shrink-0">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-medium text-slate-800">
              {isCloudMode ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span className="truncate">{user?.displayName || user?.email || 'Tài khoản Cloud'}</span>
                </>
              ) : user && needsEmailVerification ? (
                <>
                  <Mail className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">{user.displayName || user.email || 'Chờ xác minh email'}</span>
                </>
              ) : user && quotaExceeded ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">Lưu cục bộ (Hết hạn mức Cloud)</span>
                </>
              ) : (
                <>
                  <Database className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Lưu cục bộ (Trải nghiệm)</span>
                </>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {effectivePermissions.roleLabel}
            </p>
            <p
              data-testid="sidebar-save-time"
              className="text-[11px] text-teal-700 font-medium truncate"
              title={lastChangeSummary}
            >
              {isCloudMode && cloudBackupStatus === 'backing_up'
                ? 'Đang sao lưu Google Cloud...'
                : isCloudMode && cloudBackupStatus === 'scheduled'
                  ? 'Chờ tự động sao lưu Cloud...'
                  : saveStatus === 'saving'
                    ? 'Đang lưu thay đổi...'
                    : saveStatus === 'error'
                      ? 'Lỗi lưu trữ cục bộ'
                      : savedTimeShort
                        ? `${lastSavedTarget === 'cloud' ? 'Đã lưu Cloud' : 'Tự động lưu'} · ${savedTimeShort}`
                        : 'Tự động lưu đang bật'}
            </p>
          </div>

          {user ? (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={signOutUser}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:border-slate-300 rounded-md transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Đăng xuất
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                data-testid="sidebar-login-btn"
                onClick={() => openAuthModal('login')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:border-teal-700 rounded-md transition-colors"
              >
                <LogIn className="w-3.5 h-3.5 text-teal-700" />
                Đăng nhập / Đăng ký
              </button>
              <button
                type="button"
                onClick={resetLocalDemoData}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Khôi phục cấu hình gốc
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col justify-between shadow-xl z-50">
            <div className="flex-1 flex flex-col min-h-0">
              <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 shrink-0">
                <span className="font-display text-base font-bold text-slate-900">FEC_OAD</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Đóng trình đơn"
                  className="p-2 text-slate-500 hover:text-slate-900"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav aria-label="Điều hướng di động" className="flex-1 overflow-y-auto p-3 space-y-4">
                <div className="space-y-0.5">
                  {opsNavItems.map((item) => renderNavButton(item, true))}
                </div>
                <div className="pt-3 border-t border-slate-200 space-y-0.5">
                  <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Hệ thống & Liên kết
                  </div>
                  {systemNavItems.map((item) => renderNavButton(item, true))}
                </div>
              </nav>
            </div>

            <div className="p-4 border-t border-slate-200 space-y-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  void saveAllChangesNow();
                  setMobileMenuOpen(false);
                }}
                disabled={saveStatus === 'saving'}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saveStatus === 'saving'
                  ? 'Đang lưu...'
                  : savedTimeShort
                    ? `Lưu dữ liệu (${savedTimeShort})`
                    : 'Lưu dữ liệu ngay'}
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={signOutUser}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất ({user.displayName || user.email || 'Tài khoản'})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-700 rounded-md"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Đăng nhập / Đăng ký
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Stage */}
      <div className="print-stage flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar (<= 56px mobile sticky cap) */}
        <header className="no-print sticky top-0 z-10 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở trình đơn điều hướng"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isPreviewActive && (
              <button
                type="button"
                onClick={() => handleNavigate('access')}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md whitespace-nowrap"
              >
                <Lock className="w-3 h-3" />
                {previewPolicy ? previewPolicy.displayName : effectivePermissions.roleLabel}
              </button>
            )}
            <button
              type="button"
              data-testid="save-data-btn"
              onClick={() => void saveAllChangesNow()}
              disabled={saveStatus === 'saving'}
              title={
                savedTimeShort
                  ? `Lưu dữ liệu ngay (Ctrl+S) · Lần lưu gần nhất: ${savedTimeShort} (${lastChangeSummary})`
                  : 'Lưu toàn bộ dữ liệu ngay (Ctrl+S)'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                saveStatus === 'error'
                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                  : hasPendingCloudChanges && isCloudMode
                    ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                    : justSavedPulse
                      ? 'bg-teal-50 border-teal-300 text-teal-800 hover:bg-teal-100'
                      : 'bg-white border-slate-300 text-slate-700 hover:border-teal-700 hover:text-teal-800'
              }`}
            >
              {saveStatus === 'saving' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : justSavedPulse && !hasPendingCloudChanges ? (
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              ) : (
                <Save className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {saveStatus === 'saving'
                  ? 'Đang lưu...'
                  : hasPendingCloudChanges && isCloudMode
                    ? 'Lưu lên Cloud'
                    : justSavedPulse && savedTimeShort
                      ? `Đã lưu ${savedTimeShort}`
                      : 'Lưu dữ liệu'}
              </span>
              <span className="sm:hidden">
                {saveStatus === 'saving' ? 'Lưu...' : 'Lưu'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('monitoring', { category: 'temp_rh' })}
              disabled={!effectivePermissions.canRecordLogs}
              title={
                effectivePermissions.canRecordLogs
                  ? 'Mở biểu mẫu ghi nhận đo mới'
                  : 'Vai trò hiện tại ở chế độ chỉ xem'
              }
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ghi nhận đo mới</span>
              <span className="sm:hidden">Ghi nhận</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {(isAccountLocked || !effectivePermissions.canRecordLogs || isPreviewActive) && (
            <div
              data-testid="role-preview-banner"
              className="no-print mb-5 px-4 py-2.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-md flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="truncate">
                  {isAccountLocked
                    ? 'Tài khoản này đang bị tạm khóa trong Phân quyền đăng nhập — ứng dụng chuyển sang chế độ chỉ xem.'
                    : previewPolicy
                      ? `Đang xem thử tài khoản ${previewPolicy.displayName} (${effectivePermissions.roleLabel}) — thực hiện/điều chỉnh ${scopedAreas.length} khu vực, ${allowedCategories.length} hạng mục được phân quyền; còn lại chỉ xem.`
                      : `Đang áp dụng vai trò ${effectivePermissions.roleLabel}${!effectivePermissions.canRecordLogs ? ' (chế độ chỉ xem cho đánh giá ISO 17025).' : ` · Phạm vi Labo: ${effectivePermissions.allowedLabos.join(', ')}.`}`}
                </span>
              </span>
              {isPreviewActive && (
                <button
                  type="button"
                  data-testid="exit-preview-btn"
                  onClick={() => {
                    setActiveRoleOverride(null);
                    setPreviewPolicyId(null);
                  }}
                  className="font-semibold text-amber-900 underline whitespace-nowrap shrink-0"
                >
                  Trở về quyền gốc
                </button>
              )}
            </div>
          )}

          {user && needsEmailVerification && (
            <div
              data-testid="email-verify-banner"
              className="no-print mb-5 px-4 py-3.5 bg-teal-50 border border-teal-200 text-teal-950 text-xs rounded-md flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-teal-950">
                    Vui lòng xác minh địa chỉ email {user.email}
                  </p>
                  <p className="text-teal-900 leading-relaxed">
                    Hệ thống đã gửi liên kết xác minh vào hộp thư của bạn (kiểm tra cả mục Spam/Junk).
                    Tài khoản tạm ở chế độ chỉ xem cho đến khi email được xác minh để bảo vệ dữ liệu
                    phòng thử nghiệm.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleRefreshVerification()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-60"
                >
                  {verifyBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                  Tôi đã xác minh
                </button>
                <button
                  type="button"
                  disabled={resendBusy}
                  onClick={() => void handleResendVerification()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-900 bg-white border border-teal-300 hover:bg-teal-100 rounded-md disabled:opacity-60"
                >
                  {resendBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                  Gửi lại email
                </button>
              </div>
            </div>
          )}

          {quotaExceeded && (
            <div
              data-testid="firestore-quota-banner"
              className="no-print mb-5 px-4 py-3.5 bg-amber-50 border border-amber-300 text-amber-950 text-xs rounded-md space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-amber-950">
                    Cơ sở dữ liệu Firestore đã đạt hạn mức đọc miễn phí hàng ngày
                  </p>
                  <p className="text-amber-900 leading-relaxed">
                    Ứng dụng đã tự động chuyển sang chế độ lưu cục bộ để bạn tiếp tục ghi nhận số
                    liệu mà không bị gián đoạn. Hạn mức miễn phí (gói Spark / Enterprise) sẽ tự động
                    đặt lại vào 00:00 giờ Thái Bình Dương (Pacific) ngày hôm sau, hoặc bạn có thể
                    nâng cấp cơ sở dữ liệu ngay trên Firebase Console.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <a
                  href={FIRESTORE_UPGRADE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors"
                >
                  Nâng cấp gói Firestore
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={FIRESTORE_PRICING_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-md transition-colors"
                >
                  Xem bảng giá Spark / Enterprise
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={retryCloudSync}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-amber-900 hover:text-amber-950 underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  Thử kết nối lại Cloud
                </button>
              </div>
            </div>
          )}

          {syncNotice && (
            <div className="no-print mb-5 px-4 py-3 bg-slate-900 text-white text-xs rounded-md flex items-center justify-between gap-4">
              <span>{syncNotice}</span>
              <button
                type="button"
                onClick={clearSyncNotice}
                aria-label="Đóng thông báo"
                className="text-slate-300 hover:text-white whitespace-nowrap shrink-0"
              >
                Đóng
              </button>
            </div>
          )}

          {loadingData ? (
            <div className="space-y-4">
              <div className="h-24 bg-slate-200/70 rounded-lg animate-pulse" />
              <div className="h-64 bg-slate-200/70 rounded-lg animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  logs={logs}
                  capas={capas}
                  areas={areas}
                  onNavigate={handleNavigate}
                />
              )}
              {activeTab === 'monitoring' && (
                <MonitoringEntryView
                  logs={logs}
                  capas={capas}
                  areas={areas}
                  equipment={equipment}
                  personnel={personnel}
                  standards={standards}
                  allowedCategories={allowedCategories}
                  effectivePermissions={effectivePermissions}
                  initialCategory={monCategory}
                  initialAreaId={monAreaId}
                  onCategoryChange={setMonCategory}
                  defaultAnalystName={defaultAnalyst}
                  onRecordLog={recordMonitoringLog}
                  onUpdateLog={updateMonitoringLog}
                  onDeleteLog={deleteLog}
                  onDeleteLogsByCategory={deleteLogsByCategory}
                  canRecordLogs={effectivePermissions.canRecordLogs}
                  canDeleteLogs={effectivePermissions.canDeleteLogs}
                  onOpenCapa={(capaId) => handleNavigate('capa', { capaId })}
                  onUpsertArea={upsertArea}
                  onDeleteArea={deleteArea}
                  onUpsertEquipment={upsertEquipment}
                  onDeleteEquipment={deleteEquipment}
                  onUpsertPersonnel={upsertPersonnel}
                  onDeletePersonnel={deletePersonnel}
                  onUpsertStandard={upsertStandard}
                  onDeleteStandard={deleteStandard}
                  onResetStandards={resetStandardsToDefault}
                  canManageCatalog={effectivePermissions.canManageCatalog}
                  catalogFocusTarget={catalogFocusTarget}
                  onConsumeCatalogFocusTarget={() => setCatalogFocusTarget(null)}
                />
              )}
              {activeTab === 'capa' && (
                <CapaWorkspaceView
                  capas={capas}
                  areas={areas}
                  effectivePermissions={effectivePermissions}
                  initialCapaId={selectedCapaId}
                  canUpdateCapa={effectivePermissions.canUpdateCapa}
                  canCloseCapa={effectivePermissions.canCloseCapa}
                  onUpdateCapa={updateCapaTicket}
                />
              )}
              {activeTab === 'reports' && (
                <ReportsView
                  logs={logs}
                  capas={capas}
                  savedReports={reports}
                  defaultPreparedBy={defaultAnalyst}
                  onSaveReport={saveComplianceReport}
                />
              )}
              {activeTab === 'sop' && (
                <SopFlowchartView
                  onQuickLog={(cat) => handleNavigate('monitoring', { category: cat })}
                />
              )}
              {activeTab === 'backup' && (
                <BackupPublishView
                  logs={logs}
                  capas={capas}
                  reports={reports}
                  areas={areas}
                  equipment={equipment}
                  personnel={personnel}
                  standards={standards}
                  accessPolicies={accessPolicies}
                  publishRecords={publishRecords}
                  defaultPublisher={defaultAnalyst}
                  permissions={effectivePermissions}
                  onAddPublishRecord={addPublishRecord}
                  onDeletePublishRecord={deletePublishRecord}
                  onRestoreBackup={restoreFromBackupBundle}
                  onResetDemoData={resetLocalDemoData}
                  saveStatus={saveStatus}
                  lastSavedAtIso={lastSavedAtIso}
                  lastSavedTarget={lastSavedTarget}
                  lastChangeSummary={lastChangeSummary}
                  saveCheckpoints={saveCheckpoints}
                  onSaveNow={saveAllChangesNow}
                  onRestoreCheckpoint={restoreFromCheckpoint}
                  onDeleteCheckpoint={deleteCheckpoint}
                  isCloudMode={isCloudMode}
                  quotaExceeded={quotaExceeded}
                  cloudUserEmail={user?.email || null}
                  cloudAutoBackupConfig={cloudAutoBackupConfig}
                  cloudBackupStatus={cloudBackupStatus}
                  lastCloudBackupAtIso={lastCloudBackupAtIso}
                  cloudBackupError={cloudBackupError}
                  cloudBackupHistory={cloudBackupHistory}
                  pendingLocalSnapshotMeta={pendingLocalSnapshotMeta}
                  onUpdateCloudAutoBackupConfig={updateCloudAutoBackupConfig}
                  onGetCloudOverwritePreview={getCloudOverwritePreview}
                  onOverwriteCloudNow={overwriteCloudNow}
                  onDismissPendingLocalSnapshot={dismissPendingLocalSnapshot}
                  onSignInGoogle={signInWithGoogle}
                  onOpenAuthModal={openAuthModal}
                  onRetryCloudSync={retryCloudSync}
                  initialSubTab={backupSubTab}
                  onSubTabChange={(next) => {
                    setBackupSubTab(next);
                    try {
                      const url = new URL(window.location.href);
                      url.searchParams.set('tab', next === 'sheets' ? 'sheets' : 'backup');
                      window.history.replaceState({}, '', url.toString());
                    } catch {
                      // Ignore history API restrictions
                    }
                  }}
                  sheetsAccessToken={sheetsAccessToken}
                  sheetsConfig={sheetsConfig}
                  onReauthorizeGoogleSheets={reauthorizeGoogleSheets}
                  onInvalidateSheetsToken={invalidateSheetsToken}
                  onUpdateSheetsConfig={updateSheetsConfig}
                  onApplySheetsImport={applySheetsImport}
                  onNavigate={handleNavigate}
                  onNotify={showNotice}
                />
              )}
              {activeTab === 'access' && (
                <AccessControlView
                  currentUserEmail={user?.email || null}
                  currentUserName={user?.displayName || null}
                  isCloudMode={isCloudMode}
                  accessPolicies={accessPolicies}
                  rolePermissionsMatrix={rolePermissionsMatrix}
                  areas={areas}
                  personnel={personnel}
                  activeRoleOverride={activeRoleOverride}
                  previewPolicyId={previewPolicyId}
                  effectivePermissions={effectivePermissions}
                  onSetRoleOverride={setActiveRoleOverride}
                  onPreviewPolicy={(policyId) => {
                    setPreviewPolicyId(policyId);
                    if (policyId) {
                      handleNavigate('monitoring');
                    }
                  }}
                  onUpsertPolicy={upsertAccessPolicy}
                  onDeletePolicy={deleteAccessPolicy}
                  onUpdateRoleMatrix={updateRolePermissionsMatrix}
                  onResetRoleMatrix={resetRolePermissionsMatrix}
                  onSignInGoogle={signInWithGoogle}
                  onOpenAuthModal={openAuthModal}
                  onNavigate={handleNavigate}
                  onNotify={showNotice}
                />
              )}
            </>
          )}
        </main>
      </div>

      <AuthModal
        open={authModalOpen}
        initialTab={authModalTab}
        onClose={() => setAuthModalOpen(false)}
        onSignInGoogle={signInWithGoogle}
        onSignInEmail={signInWithEmail}
        onRegisterEmail={registerWithEmail}
        onSendPasswordReset={sendPasswordReset}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LabStoreProvider>
        <LabComfortShell />
      </LabStoreProvider>
    </ErrorBoundary>
  );
}

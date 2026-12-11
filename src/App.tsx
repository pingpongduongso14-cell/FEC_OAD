import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  Cloud,
  Database,
  FileBarChart2,
  FolderKanban,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { CapaWorkspaceView } from './components/CapaWorkspaceView';
import { DashboardView } from './components/DashboardView';
import { DataCatalogView } from './components/DataCatalogView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MonitoringEntryView } from './components/MonitoringEntryView';
import { ReportsView } from './components/ReportsView';
import { SopFlowchartView } from './components/SopFlowchartView';
import { MonitoringCategory } from './domain/types';
import { LabStoreProvider, useLabStore } from './lib/labStore';

type ActiveTab = 'dashboard' | 'monitoring' | 'capa' | 'reports' | 'catalog' | 'sop';

const TAB_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Dashboard',
  monitoring: 'Ghi nhận Kiểm soát & Sổ theo dõi',
  capa: 'Cảnh báo & Khắc phục Vượt ngưỡng (CAPA)',
  reports: 'Báo cáo Tuân thủ Tự động ISO 17025/GLP',
  catalog: 'Danh mục Dữ liệu chuẩn (Master Data)',
  sop: 'Lưu đồ Quy trình HDVS 001 & Chuẩn GLP',
};

function LabComfortShell() {
  const {
    user,
    isCloudMode,
    loadingData,
    syncNotice,
    logs,
    capas,
    reports,
    areas,
    equipment,
    personnel,
    signInWithGoogle,
    signOutUser,
    recordMonitoringLog,
    updateCapaTicket,
    saveComplianceReport,
    deleteLog,
    upsertArea,
    deleteArea,
    upsertEquipment,
    deleteEquipment,
    upsertPersonnel,
    deletePersonnel,
    seedCloudDemoData,
    resetLocalDemoData,
    clearSyncNotice,
  } = useLabStore();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [monCategory, setMonCategory] = useState<MonitoringCategory>('temp_rh');
  const [monAreaId, setMonAreaId] = useState<string | undefined>(undefined);
  const [selectedCapaId, setSelectedCapaId] = useState<string | undefined>(undefined);

  const openCapaCount = useMemo(
    () => capas.filter((c) => c.status !== 'closed').length,
    [capas]
  );

  const handleNavigate = (
    tab: ActiveTab,
    options?: { category?: MonitoringCategory; areaId?: string; capaId?: string }
  ) => {
    if (options?.category) setMonCategory(options.category);
    setMonAreaId(options?.areaId);
    if (options?.capaId) setSelectedCapaId(options.capaId);
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    counter?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'monitoring', label: 'Ghi nhận kiểm soát', icon: ClipboardList },
    { id: 'capa', label: 'Cảnh báo & CAPA', icon: ShieldAlert, counter: openCapaCount },
    { id: 'reports', label: 'Báo cáo tự động', icon: FileBarChart2 },
    { id: 'catalog', label: 'Danh mục dữ liệu', icon: FolderKanban },
    { id: 'sop', label: 'Quy trình', icon: BookOpen },
  ];

  const defaultAnalyst = user?.displayName || 'KTV. Nguyễn Minh Anh';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('dashboard');
            }}
            className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            FEC
          </a>
        </div>

        <nav aria-label="Điều hướng chính" className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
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
          })}
        </nav>

        {/* Cloud / Local Persistence Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-slate-800">
              {isCloudMode ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span className="truncate">{user?.displayName || 'Tài khoản Google'}</span>
                </>
              ) : (
                <>
                  <Database className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Lưu cục bộ (Trải nghiệm)</span>
                </>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              {isCloudMode
                ? 'Đang đồng bộ thời gian thực với Firebase Firestore.'
                : 'Đăng nhập Google để đồng bộ hồ sơ ISO 17025 lên Cloud.'}
            </p>
          </div>

          {isCloudMode ? (
            <div className="flex flex-col gap-1.5">
              {logs.length === 0 && (
                <button
                  type="button"
                  onClick={seedCloudDemoData}
                  className="w-full px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-md transition-colors"
                >
                  Nạp dữ liệu mẫu lên Cloud
                </button>
              )}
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
                onClick={signInWithGoogle}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:border-teal-700 rounded-md transition-colors"
              >
                <LogIn className="w-3.5 h-3.5 text-teal-700" />
                Đăng nhập Google Cloud
              </button>
              <button
                type="button"
                onClick={resetLocalDemoData}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Khôi phục dữ liệu mẫu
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
            <div>
              <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
                <span className="font-display text-base font-bold text-slate-900">
                  FEC
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Đóng trình đơn"
                  className="p-2 text-slate-500 hover:text-slate-900"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav aria-label="Điều hướng di động" className="p-3 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-3 rounded-md text-sm font-medium ${
                        isActive
                          ? 'bg-teal-50 text-teal-800'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </span>
                      {typeof item.counter === 'number' && item.counter > 0 && (
                        <span className="font-mono text-xs font-semibold text-rose-700">
                          {item.counter}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="p-4 border-t border-slate-200">
              {isCloudMode ? (
                <button
                  type="button"
                  onClick={signOutUser}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất ({user?.displayName || 'Google'})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-700 rounded-md"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Đăng nhập Google Cloud
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Stage */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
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

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('monitoring', { category: 'temp_rh' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Ghi nhận đo mới
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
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
                  areas={areas}
                  equipment={equipment}
                  personnel={personnel}
                  initialCategory={monCategory}
                  initialAreaId={monAreaId}
                  defaultAnalystName={defaultAnalyst}
                  onRecordLog={recordMonitoringLog}
                  onDeleteLog={deleteLog}
                  onOpenCapa={(capaId) => handleNavigate('capa', { capaId })}
                />
              )}
              {activeTab === 'capa' && (
                <CapaWorkspaceView
                  capas={capas}
                  initialCapaId={selectedCapaId}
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
              {activeTab === 'catalog' && (
                <DataCatalogView
                  areas={areas}
                  equipment={equipment}
                  personnel={personnel}
                  onUpsertArea={upsertArea}
                  onDeleteArea={deleteArea}
                  onUpsertEquipment={upsertEquipment}
                  onDeleteEquipment={deleteEquipment}
                  onUpsertPersonnel={upsertPersonnel}
                  onDeletePersonnel={deletePersonnel}
                  onQuickMonitorArea={(cat, areaId) =>
                    handleNavigate('monitoring', { category: cat, areaId })
                  }
                />
              )}
              {activeTab === 'sop' && (
                <SopFlowchartView
                  onQuickLog={(cat) => handleNavigate('monitoring', { category: cat })}
                />
              )}
            </>
          )}
        </main>
      </div>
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

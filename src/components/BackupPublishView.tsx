import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Clock,
  Cloud,
  CloudOff,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  GitBranch,
  Globe,
  HardDriveDownload,
  History,
  LogIn,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CloudAutoBackupConfig,
  CloudAutoBackupDebounceSeconds,
  CloudBackupHistoryEntry,
  formatSavedDateTimeVi,
  SaveCheckpointMetadata,
  SaveStatus,
  SaveStorageTarget,
} from '../domain/dataPersistence';
import { FirestoreSyncPlanSummary } from '../domain/firestoreSyncPayloads';
import { CloudBackupStatus, PendingLocalSnapshotMeta } from '../lib/labStore';
import {
  generateAreasCsv,
  generateEquipmentCsv,
  generatePersonnelCsv,
} from '../domain/catalogData';
import {
  buildAppDeepLink,
  buildBackupBundle,
  buildGitHubSharedBundle,
  PUBLISH_CHANNEL_LABELS,
  resolveGitHubRawJsonUrl,
  validateAndParseBackupJson,
} from '../domain/governanceData';
import { generateCsvExport } from '../domain/isoRules';
import {
  AccessPolicy,
  AppTab,
  CapaTicket,
  CatalogStandardItem,
  EffectivePermissions,
  FecBackupBundle,
  LabAreaConfig,
  LabEquipmentItem,
  LabPersonnelItem,
  LabType,
  MonitoringLog,
  PublishRecord,
  SavedReport,
  SheetsLinkConfig,
} from '../domain/types';
import { SheetsImportParseResult, SheetsSyncMergeMode } from '../domain/sheetsImporter';
import { GoogleSheetsView } from './GoogleSheetsView';

interface BackupPublishViewProps {
  logs: MonitoringLog[];
  capas: CapaTicket[];
  reports: SavedReport[];
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  standards?: CatalogStandardItem[];
  accessPolicies: AccessPolicy[];
  publishRecords: PublishRecord[];
  defaultPublisher: string;
  permissions: EffectivePermissions;
  onAddPublishRecord: (
    draft: Omit<PublishRecord, 'id' | 'publishedAtIso'>
  ) => Promise<PublishRecord>;
  onDeletePublishRecord: (id: string) => Promise<void>;
  onRestoreBackup: (bundle: FecBackupBundle) => Promise<void> | void;
  onResetDemoData: () => void;
  saveStatus?: SaveStatus;
  lastSavedAtIso?: string | null;
  lastSavedTarget?: SaveStorageTarget;
  lastChangeSummary?: string;
  saveCheckpoints?: SaveCheckpointMetadata[];
  onSaveNow?: (customLabel?: string) => Promise<unknown>;
  onRestoreCheckpoint?: (checkpointId: string) => Promise<void>;
  onDeleteCheckpoint?: (checkpointId: string) => void;
  // Google Cloud auto-backup & overwrite props
  isCloudMode?: boolean;
  quotaExceeded?: boolean;
  cloudUserEmail?: string | null;
  cloudAutoBackupConfig?: CloudAutoBackupConfig;
  cloudBackupStatus?: CloudBackupStatus;
  lastCloudBackupAtIso?: string | null;
  cloudBackupError?: string | null;
  cloudBackupHistory?: CloudBackupHistoryEntry[];
  pendingLocalSnapshotMeta?: PendingLocalSnapshotMeta | null;
  onUpdateCloudAutoBackupConfig?: (patch: Partial<CloudAutoBackupConfig>) => void;
  onGetCloudOverwritePreview?: (options?: {
    overwrite?: boolean;
    usePreSignInLocal?: boolean;
  }) => FirestoreSyncPlanSummary | null;
  onOverwriteCloudNow?: (options?: {
    overwrite?: boolean;
    usePreSignInLocal?: boolean;
    customLabel?: string;
  }) => Promise<{ ok: boolean; summary: string; stats: FirestoreSyncPlanSummary }>;
  onDismissPendingLocalSnapshot?: () => void;
  onSignInGoogle?: () => Promise<{ accessToken: string | null } | null>;
  onOpenAuthModal?: (tab?: 'login' | 'register') => void;
  onRetryCloudSync?: () => void;
  // Integrated Google Sheets props
  initialSubTab?: 'backup' | 'sheets';
  onSubTabChange?: (subTab: 'backup' | 'sheets') => void;
  sheetsAccessToken?: string | null;
  sheetsConfig?: SheetsLinkConfig | null;
  onReauthorizeGoogleSheets?: () => Promise<{ accessToken: string | null } | null>;
  onInvalidateSheetsToken?: () => void;
  onUpdateSheetsConfig?: (config: SheetsLinkConfig | null) => Promise<void>;
  onApplySheetsImport?: (
    parsed: SheetsImportParseResult,
    mode: SheetsSyncMergeMode
  ) => Promise<void>;
  onNavigate: (tab: AppTab) => void;
  onNotify: (msg: string) => void;
}

function triggerBlobDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const APP_MODULE_LINKS: { tab: AppTab; name: string; desc: string }[] = [
  {
    tab: 'dashboard',
    name: 'Dashboard Tổng quan',
    desc: 'Chỉ số tuân thủ ISO 17025/GLP và trạng thái 4 Labo',
  },
  {
    tab: 'monitoring',
    name: 'Ghi nhận Kiểm soát & Danh mục',
    desc: 'Biểu mẫu Nhiệt ẩm, Vi sinh bề mặt, Không khí, UV kèm cấu hình Khu vực, Thiết bị & Nhân sự',
  },
  {
    tab: 'capa',
    name: 'Cảnh báo & CAPA',
    desc: 'Theo dõi vượt ngưỡng, hành động khắc phục & tái kiểm',
  },
  {
    tab: 'reports',
    name: 'Báo cáo Tự động',
    desc: 'Biên bản tổng hợp định kỳ & xuất CSV tiếng Việt',
  },
  {
    tab: 'sheets',
    name: 'Liên kết Google Sheets',
    desc: 'Đồng bộ trực tiếp 5 trang tính với Google Workspace',
  },
  {
    tab: 'access',
    name: 'Phân quyền Đăng nhập',
    desc: 'Quản trị email truy cập, vai trò và phạm vi Labo',
  },
];

export function BackupPublishView({
  logs,
  capas,
  reports,
  areas,
  equipment,
  personnel,
  standards,
  accessPolicies,
  publishRecords,
  defaultPublisher,
  permissions,
  onAddPublishRecord,
  onDeletePublishRecord,
  onRestoreBackup,
  onResetDemoData,
  saveStatus = 'saved',
  lastSavedAtIso = null,
  lastSavedTarget = 'local',
  lastChangeSummary = '',
  saveCheckpoints = [],
  onSaveNow,
  onRestoreCheckpoint,
  onDeleteCheckpoint,
  isCloudMode = false,
  quotaExceeded = false,
  cloudUserEmail = null,
  cloudAutoBackupConfig,
  cloudBackupStatus = 'offline',
  lastCloudBackupAtIso = null,
  cloudBackupError = null,
  cloudBackupHistory = [],
  pendingLocalSnapshotMeta = null,
  onUpdateCloudAutoBackupConfig,
  onGetCloudOverwritePreview,
  onOverwriteCloudNow,
  onDismissPendingLocalSnapshot,
  onSignInGoogle,
  onOpenAuthModal,
  onRetryCloudSync,
  initialSubTab = 'backup',
  onSubTabChange,
  sheetsAccessToken = null,
  sheetsConfig = null,
  onReauthorizeGoogleSheets,
  onInvalidateSheetsToken,
  onUpdateSheetsConfig,
  onApplySheetsImport,
  onNavigate,
  onNotify,
}: BackupPublishViewProps) {
  const hasSheetsIntegration = Boolean(
    onSignInGoogle &&
      onReauthorizeGoogleSheets &&
      onInvalidateSheetsToken &&
      onUpdateSheetsConfig &&
      onApplySheetsImport
  );
  const canViewBackupTab = permissions.canBackupPublish || !permissions.canSyncSheets;
  const canViewSheetsTab = hasSheetsIntegration && (permissions.canSyncSheets || permissions.canBackupPublish);

  const [activeSubTab, setActiveSubTab] = useState<'backup' | 'sheets'>(() => {
    if (initialSubTab === 'sheets' && canViewSheetsTab) return 'sheets';
    if (!canViewBackupTab && canViewSheetsTab) return 'sheets';
    return 'backup';
  });

  useEffect(() => {
    if (initialSubTab === 'sheets' && canViewSheetsTab) {
      setActiveSubTab('sheets');
    } else if (initialSubTab === 'backup' && canViewBackupTab) {
      setActiveSubTab('backup');
    }
  }, [initialSubTab, canViewBackupTab, canViewSheetsTab]);

  const switchSubTab = (next: 'backup' | 'sheets') => {
    setActiveSubTab(next);
    onSubTabChange?.(next);
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<FecBackupBundle | null>(null);
  const [pendingRestoreSource, setPendingRestoreSource] = useState<'file' | 'github'>('file');
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [githubUrlInput, setGithubUrlInput] = useState('./data/fec-shared-data.json');
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);

  const [pubVersion, setPubVersion] = useState('v1.1.0');
  const [pubTitle, setPubTitle] = useState('');
  const [pubChannel, setPubChannel] =
    useState<PublishRecord['targetChannel']>('internal_web');
  const [pubScope, setPubScope] = useState<'all' | LabType>('all');
  const [pubNotes, setPubNotes] = useState('');
  const [pubError, setPubError] = useState<string | null>(null);
  const [savingPublish, setSavingPublish] = useState(false);
  const [checkpointLabel, setCheckpointLabel] = useState('');
  const [restoringCheckpointId, setRestoringCheckpointId] = useState<string | null>(null);
  const [confirmOverwriteMode, setConfirmOverwriteMode] = useState<
    null | 'current' | 'pre_signin_local'
  >(null);
  const [cloudActionBusy, setCloudActionBusy] = useState(false);

  const overwritePreview = useMemo(() => {
    if (!confirmOverwriteMode || !onGetCloudOverwritePreview) return null;
    return onGetCloudOverwritePreview({
      overwrite: true,
      usePreSignInLocal: confirmOverwriteMode === 'pre_signin_local',
    });
  }, [confirmOverwriteMode, onGetCloudOverwritePreview]);

  const handleConfirmCloudOverwrite = async () => {
    if (!onOverwriteCloudNow || !confirmOverwriteMode) return;
    setCloudActionBusy(true);
    try {
      await onOverwriteCloudNow({
        overwrite: true,
        usePreSignInLocal: confirmOverwriteMode === 'pre_signin_local',
      });
      setConfirmOverwriteMode(null);
    } finally {
      setCloudActionBusy(false);
    }
  };

  const handleMergeCloudBackup = async () => {
    if (!onOverwriteCloudNow) return;
    setCloudActionBusy(true);
    try {
      await onOverwriteCloudNow({ overwrite: false, customLabel: 'Sao lưu bổ sung Google Cloud' });
    } finally {
      setCloudActionBusy(false);
    }
  };

  const originUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      const cleanPath = (window.location.pathname || '').replace(/\/index\.html$/i, '').replace(/\/+$/, '');
      return `${window.location.origin}${cleanPath}`;
    }
    return 'https://fec.lab.local';
  }, []);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify(`Liên kết ứng dụng: ${text}`);
    }
  };

  const handleExportFullJson = () => {
    const bundle = buildBackupBundle({
      exportedBy: defaultPublisher,
      logs,
      capas,
      reports,
      areas,
      equipment,
      personnel,
      standards,
      accessPolicies,
      publishRecords,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerBlobDownload(
      JSON.stringify(bundle, null, 2),
      `fec-backup-${stamp}.json`,
      'application/json;charset=utf-8'
    );
    onNotify(`Đã xuất tệp sao lưu toàn phần fec-backup-${stamp}.json.`);
  };

  const handleExportCsvSet = (kind: 'logs' | 'areas' | 'equipment' | 'personnel') => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'logs') {
      triggerBlobDownload(
        generateCsvExport(logs),
        `fec-quan-trac-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
    } else if (kind === 'areas') {
      triggerBlobDownload(
        generateAreasCsv(areas),
        `fec-khu-vuc-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
    } else if (kind === 'equipment') {
      triggerBlobDownload(
        generateEquipmentCsv(equipment),
        `fec-thiet-bi-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
    } else {
      triggerBlobDownload(
        generatePersonnelCsv(personnel),
        `fec-nhan-su-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
    }
    onNotify('Đã tải xuống tệp CSV chuẩn UTF-8 BOM tương thích Excel.');
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateAndParseBackupJson(text);
      if (!result.ok) {
        setRestoreError(result.error);
        setPendingRestore(null);
      } else {
        setPendingRestoreSource('file');
        setPendingRestore(result.bundle);
      }
    } catch {
      setRestoreError('Không thể đọc tệp được chọn.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportGitHubSharedJson = () => {
    const bundle = buildGitHubSharedBundle({
      exportedBy: defaultPublisher,
      logs,
      capas,
      reports,
      areas,
      equipment,
      personnel,
      standards,
      accessPolicies,
      publishRecords,
    });
    triggerBlobDownload(
      JSON.stringify(bundle, null, 2),
      'fec-shared-data.json',
      'application/json;charset=utf-8'
    );
    onNotify(
      'Đã xuất tệp fec-shared-data.json (đã ẩn email cá nhân) — đặt vào public/data/ rồi đẩy lên GitHub để nhóm dùng chung.'
    );
  };

  const handleLoadFromGitHub = async (targetInput: string) => {
    setGithubError(null);
    setRestoreError(null);
    const resolved = resolveGitHubRawJsonUrl(targetInput);
    if (!resolved.ok) {
      setGithubError(resolved.error);
      return;
    }

    setGithubLoading(true);
    try {
      const response = await fetch(resolved.url, { cache: 'no-store' });
      if (!response.ok) {
        setGithubError(
          `Không thể tải dữ liệu từ đường dẫn GitHub (HTTP ${response.status}). Hãy kiểm tra kho công khai và đường dẫn tệp.`
        );
        return;
      }
      const rawText = await response.text();
      const parsed = validateAndParseBackupJson(rawText);
      if (!parsed.ok) {
        setGithubError(parsed.error);
        return;
      }
      setPendingRestoreSource('github');
      setPendingRestore(parsed.bundle);
      onNotify(
        `Đã tải gói dữ liệu chia sẻ từ GitHub (${parsed.bundle.counts.logs} quan trắc, ${parsed.bundle.counts.areas} khu vực). Vui lòng xác nhận khôi phục.`
      );
    } catch {
      setGithubError('Không thể kết nối tải tệp JSON từ GitHub. Vui lòng kiểm tra kết nối mạng.');
    } finally {
      setGithubLoading(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setRestoring(true);
    try {
      await onRestoreBackup(pendingRestore);
      setPendingRestore(null);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Không thể áp dụng gói dữ liệu khôi phục.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleCreatePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPubError(null);
    if (!permissions.canBackupPublish) {
      setPubError('Vai trò hiện tại không có quyền tạo bản xuất bản mới.');
      return;
    }
    const cleanVer = pubVersion.trim();
    const cleanTitle = pubTitle.trim();
    if (!cleanVer || !cleanTitle) {
      setPubError('Vui lòng nhập đầy đủ số phiên bản và tiêu đề bản xuất bản.');
      return;
    }

    setSavingPublish(true);
    try {
      await onAddPublishRecord({
        version: cleanVer,
        title: cleanTitle,
        targetChannel: pubChannel,
        scope: pubScope,
        publishedBy: defaultPublisher,
        shareUrl: buildAppDeepLink(originUrl, pubChannel === 'iso_audit_pack' ? 'reports' : 'dashboard'),
        notes: pubNotes.trim(),
        snapshotCounts: {
          logs: logs.length,
          capas: capas.length,
          areas: areas.length,
          equipment: equipment.length,
          personnel: personnel.length,
        },
      });
      setPubTitle('');
      setPubNotes('');
      onNotify(`Đã lưu bản xuất bản ${cleanVer} và tạo liên kết chia sẻ.`);
    } finally {
      setSavingPublish(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Snapshot Strip Linked to FEC App Modules */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('monitoring')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-lg p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Bản ghi quan trắc</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {logs.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Liên kết Sổ theo dõi ISO 17025</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('capa')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-lg p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Phiếu CAPA</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {capas.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {capas.filter((c) => c.status !== 'closed').length} phiếu đang mở
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('monitoring')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-lg p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Danh mục chuẩn</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {areas.length + equipment.length + personnel.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {areas.length} khu vực · {equipment.length} thiết bị · {personnel.length} nhân sự
          </div>
        </button>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Bản xuất bản đã lưu</span>
            <Globe className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {publishRecords.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {accessPolicies.filter((p) => p.active).length} tài khoản được phân quyền
          </div>
        </div>
      </section>

      {/* Unified Sub-Tabs: Sao lưu & Xuất bản | Google Sheets */}
      {canViewSheetsTab && (
        <div
          role="tablist"
          aria-label="Phân mục Sao lưu, Google Sheets và Xuất bản"
          className="flex flex-wrap items-center justify-between gap-2 p-1.5 bg-slate-100 rounded-lg border border-slate-200/80"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {canViewBackupTab && (
              <button
                type="button"
                role="tab"
                aria-selected={activeSubTab === 'backup'}
                data-testid="backup-subtab-backup"
                onClick={() => switchSubTab('backup')}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
                  activeSubTab === 'backup'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <HardDriveDownload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sao lưu &amp; Xuất bản</span>
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'sheets'}
              data-testid="backup-subtab-sheets"
              onClick={() => switchSubTab('sheets')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
                activeSubTab === 'sheets'
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Google Sheets</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                  sheetsAccessToken
                    ? 'bg-teal-50 text-teal-800 border-teal-200'
                    : sheetsConfig
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                {sheetsAccessToken ? 'Đã kết nối' : sheetsConfig ? 'Đã lưu link' : 'Chưa kết nối'}
              </span>
            </button>
          </div>
          {sheetsConfig && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 text-[11px] text-slate-600 truncate max-w-[320px]">
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
              <span className="truncate" title={sheetsConfig.spreadsheetTitle}>
                {sheetsConfig.spreadsheetTitle}
              </span>
            </span>
          )}
        </div>
      )}

      {activeSubTab === 'sheets' && canViewSheetsTab ? (
        <GoogleSheetsView
          userEmail={cloudUserEmail}
          sheetsAccessToken={sheetsAccessToken}
          sheetsConfig={sheetsConfig}
          logs={logs}
          capas={capas}
          areas={areas}
          equipment={equipment}
          personnel={personnel}
          accessPolicies={accessPolicies}
          permissions={permissions}
          onSignInGoogle={onSignInGoogle!}
          onReauthorizeGoogleSheets={onReauthorizeGoogleSheets!}
          onInvalidateSheetsToken={onInvalidateSheetsToken!}
          onUpdateSheetsConfig={onUpdateSheetsConfig!}
          onApplySheetsImport={onApplySheetsImport!}
          onNavigate={onNavigate}
          onBackToBackup={canViewBackupTab ? () => switchSubTab('backup') : undefined}
          onNotify={onNotify}
        />
      ) : (
        <>
          {/* Compact Google Sheets Sync Card inside Backup & Publish */}
          {canViewSheetsTab && (
            <section
              data-testid="backup-sheets-summary-card"
              className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-md bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4 text-teal-700" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Đồng bộ trực tiếp Google Sheets (5 trang tính FEC)
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {sheetsConfig
                      ? `${sheetsConfig.spreadsheetTitle}${sheetsConfig.lastSyncSummary ? ` · ${sheetsConfig.lastSyncSummary}` : ''}`
                      : 'Chưa liên kết bảng tính Google Sheets — tạo mới hoặc dán link bảng tính để đồng bộ hai chiều.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {sheetsConfig?.spreadsheetUrl && (
                  <a
                    href={sheetsConfig.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-teal-600 rounded-md"
                  >
                    Mở Sheets
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
                <button
                  type="button"
                  data-testid="open-sheets-subtab-btn"
                  onClick={() => switchSubTab('sheets')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-md transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                  Quản lý Google Sheets
                </button>
              </div>
            </section>
          )}

      {/* Google Cloud Automatic Backup & Overwrite Control Panel */}
      {cloudAutoBackupConfig && onUpdateCloudAutoBackupConfig && (
        <section
          data-testid="google-cloud-autobackup-section"
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <CloudUpload className="w-4 h-4 text-teal-700" />
                Tự động sao lưu & Ghi đè dữ liệu lên Google Cloud
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Tự động đẩy toàn bộ sổ quan trắc, phiếu CAPA, danh mục khu vực, thiết bị, nhân sự,
                ngưỡng kiểm soát, báo cáo và phân quyền lên cơ sở dữ liệu Google Cloud (Firestore).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isCloudMode && cloudUserEmail ? (
                <div
                  data-testid="cloud-connection-status"
                  className="flex items-center gap-2 px-3 py-1.5 bg-teal-50 border border-teal-200 rounded-md text-xs text-teal-900"
                >
                  <Cloud className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span className="font-medium truncate max-w-[220px]">{cloudUserEmail}</span>
                </div>
              ) : quotaExceeded ? (
                <button
                  type="button"
                  onClick={onRetryCloudSync}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-md transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Thử kết nối lại Cloud
                </button>
              ) : (
                (onOpenAuthModal || onSignInGoogle) && (
                  <button
                    type="button"
                    data-testid="cloud-signin-btn"
                    onClick={() => {
                      if (onOpenAuthModal) {
                        onOpenAuthModal('login');
                      } else if (onSignInGoogle) {
                        void onSignInGoogle();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Đăng nhập / Đăng ký
                  </button>
                )
              )}
            </div>
          </div>

          {/* Pre-sign-in local edits prompt */}
          {isCloudMode && pendingLocalSnapshotMeta && (
            <div
              data-testid="pending-local-snapshot-banner"
              className="p-3.5 bg-amber-50 border border-amber-200 rounded-md flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="space-y-0.5 text-xs text-amber-950">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  Phát hiện bản chỉnh sửa cục bộ trước khi đăng nhập Google Cloud
                </p>
                <p className="text-amber-900 font-mono text-[11px]">
                  Lưu lúc {formatSavedDateTimeVi(pendingLocalSnapshotMeta.savedAtIso)} ·{' '}
                  {pendingLocalSnapshotMeta.counts.logs} quan trắc ·{' '}
                  {pendingLocalSnapshotMeta.counts.areas} khu vực ·{' '}
                  {pendingLocalSnapshotMeta.counts.standards} ngưỡng chuẩn
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmOverwriteMode('pre_signin_local')}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors"
                >
                  Ghi đè Cloud bằng bản cục bộ
                </button>
                {onDismissPendingLocalSnapshot && (
                  <button
                    type="button"
                    onClick={onDismissPendingLocalSnapshot}
                    className="px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:text-amber-950"
                  >
                    Bỏ qua
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Settings Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <label className="flex items-start justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-md cursor-pointer hover:border-slate-300 transition-colors">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-900">
                  Tự động sao lưu Google Cloud
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Tự động đẩy thay đổi mới lên Firestore sau khoảng trễ ngắn và bỏ qua khi không có
                  thay đổi.
                </p>
              </div>
              <input
                type="checkbox"
                data-testid="toggle-cloud-autobackup"
                checked={cloudAutoBackupConfig.enabled}
                onChange={(e) => onUpdateCloudAutoBackupConfig({ enabled: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-teal-700 rounded cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-md cursor-pointer hover:border-slate-300 transition-colors">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-900">
                  Ghi đè toàn phần (xóa bản thừa)
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Ghi đè dữ liệu Cloud trùng khớp 100% với bản hiện tại và tự động dọn các bản ghi
                  đã xóa.
                </p>
              </div>
              <input
                type="checkbox"
                data-testid="toggle-cloud-overwrite"
                checked={cloudAutoBackupConfig.overwriteOnSync}
                onChange={(e) =>
                  onUpdateCloudAutoBackupConfig({ overwriteOnSync: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-teal-700 rounded cursor-pointer shrink-0"
              />
            </label>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
              <label
                htmlFor="cloud-debounce-select"
                className="block text-xs font-semibold text-slate-900"
              >
                Độ trễ tự động sao lưu
              </label>
              <select
                id="cloud-debounce-select"
                data-testid="select-cloud-debounce"
                value={cloudAutoBackupConfig.debounceSeconds}
                onChange={(e) =>
                  onUpdateCloudAutoBackupConfig({
                    debounceSeconds: Number(e.target.value) as CloudAutoBackupDebounceSeconds,
                  })
                }
                disabled={!cloudAutoBackupConfig.enabled}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 disabled:opacity-50"
              >
                <option value={5}>Sau 5 giây ngừng chỉnh sửa</option>
                <option value={15}>Sau 15 giây (khuyên dùng)</option>
                <option value={30}>Sau 30 giây</option>
                <option value={60}>Sau 60 giây</option>
              </select>
              <p className="text-[11px] text-slate-500">
                Gộp nhiều chỉnh sửa liên tiếp thành 1 đợt ghi để tối ưu hạn mức Cloud.
              </p>
            </div>
          </div>

          {/* Live Status & Manual Overwrite Actions */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-600 space-y-0.5">
              <div className="flex items-center gap-2">
                {isCloudMode ? (
                  <Cloud className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                ) : (
                  <CloudOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span data-testid="cloud-backup-status-text" className="font-medium text-slate-800">
                  {!isCloudMode
                    ? quotaExceeded
                      ? 'Tạm ngưng đồng bộ do hết hạn mức Firestore trong ngày'
                      : 'Chưa đăng nhập Google Cloud — cấu hình sẽ tự động kích hoạt ngay sau khi đăng nhập'
                    : cloudBackupStatus === 'backing_up'
                      ? 'Đang sao lưu & ghi đè dữ liệu lên Google Cloud...'
                      : cloudBackupStatus === 'scheduled'
                        ? `Đã lên lịch tự động sao lưu sau ${cloudAutoBackupConfig.debounceSeconds} giây...`
                        : cloudBackupStatus === 'error'
                          ? 'Sao lưu Google Cloud gặp lỗi'
                          : lastCloudBackupAtIso
                            ? `Đã sao lưu Google Cloud gần nhất lúc ${formatSavedDateTimeVi(lastCloudBackupAtIso)}`
                            : 'Đã kết nối Google Cloud — sẵn sàng sao lưu'}
                </span>
              </div>
              {cloudBackupError && (
                <p className="text-[11px] text-rose-700 pl-5">{cloudBackupError}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="cloud-merge-now-btn"
                disabled={!isCloudMode || cloudActionBusy || cloudBackupStatus === 'backing_up'}
                onClick={() => void handleMergeCloudBackup()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-md transition-colors"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                Sao lưu bổ sung (gộp)
              </button>
              <button
                type="button"
                data-testid="cloud-overwrite-now-btn"
                disabled={!isCloudMode || cloudActionBusy || cloudBackupStatus === 'backing_up'}
                onClick={() => setConfirmOverwriteMode('current')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${cloudActionBusy || cloudBackupStatus === 'backing_up' ? 'animate-spin' : ''}`}
                />
                Sao lưu & Ghi đè lên Google Cloud
              </button>
            </div>
          </div>

          {/* Inline Overwrite Confirmation Preview */}
          {confirmOverwriteMode && (
            <div
              data-testid="cloud-overwrite-confirm-box"
              className="p-4 bg-amber-50 border border-amber-300 rounded-md space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs text-amber-950">
                  <p className="font-semibold">
                    {confirmOverwriteMode === 'pre_signin_local'
                      ? 'Xác nhận ghi đè Google Cloud bằng dữ liệu cục bộ trước khi đăng nhập?'
                      : 'Xác nhận sao lưu & ghi đè toàn bộ dữ liệu hiện tại lên Google Cloud?'}
                  </p>
                  <p className="text-amber-900 leading-relaxed">
                    Thao tác này sẽ cập nhật toàn bộ dữ liệu hiện có lên Firestore và xóa vĩnh viễn
                    các bản ghi thừa trên Google Cloud không còn trong bộ dữ liệu đích.
                  </p>
                  {overwritePreview && (
                    <div className="pt-1 font-mono text-[11px] text-amber-950 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Tạo mới: +{overwritePreview.creates}</span>
                      <span>Ghi đè / Cập nhật: {overwritePreview.updates}</span>
                      <span className="font-semibold text-rose-800">
                        Xóa bản thừa trên Cloud: {overwritePreview.deletes}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <button
                  type="button"
                  data-testid="cloud-overwrite-confirm-btn"
                  disabled={cloudActionBusy}
                  onClick={() => void handleConfirmCloudOverwrite()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-50 rounded-md transition-colors"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  {cloudActionBusy ? 'Đang ghi đè lên Cloud...' : 'Xác nhận ghi đè ngay'}
                </button>
                <button
                  type="button"
                  disabled={cloudActionBusy}
                  onClick={() => setConfirmOverwriteMode(null)}
                  className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-md transition-colors"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {/* Recent Cloud Backup History */}
          {cloudBackupHistory.length > 0 && (
            <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
              <div className="px-3.5 py-2 bg-slate-50 text-[11px] font-semibold text-slate-600 flex items-center justify-between">
                <span>Lịch sử sao lưu Google Cloud gần đây</span>
                <span className="font-mono text-slate-500">{cloudBackupHistory.length} lượt</span>
              </div>
              {cloudBackupHistory.slice(0, 5).map((entry) => (
                <div
                  key={entry.id}
                  data-testid="cloud-backup-history-row"
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="font-mono text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                      {formatSavedDateTimeVi(entry.executedAtIso)}
                    </span>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        entry.status === 'success' ? 'text-teal-700' : 'text-rose-700'
                      }`}
                    >
                      {entry.trigger === 'auto'
                        ? 'Tự động'
                        : entry.trigger === 'signin_push'
                          ? 'Đẩy cục bộ'
                          : 'Thủ công'}{' '}
                      · {entry.mode === 'overwrite' ? 'Ghi đè' : 'Bổ sung'}
                    </span>
                    <span className="text-slate-600 truncate">{entry.summary}</span>
                  </div>
                  {entry.status === 'success' && (
                    <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                      +{entry.creates} / ~{entry.updates} / -{entry.deletes}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Auto-Save Status & Quick Restore Checkpoints */}
      {onSaveNow && (
        <section
          data-testid="autosave-checkpoints-section"
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <History className="w-4 h-4 text-teal-700" />
                Tự động lưu & Mốc khôi phục nhanh
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Mọi điều chỉnh dữ liệu trong ứng dụng đều được tự động lưu ngay lập tức. Bạn có thể
                tạo mốc lưu thủ công (hoặc nhấn <span className="font-mono text-slate-700">Ctrl+S</span>)
                và quay lại các mốc gần nhất khi cần.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                type="text"
                value={checkpointLabel}
                onChange={(e) => setCheckpointLabel(e.target.value)}
                placeholder="Nhãn mốc lưu (tùy chọn)..."
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 w-48"
              />
              <button
                type="button"
                data-testid="backup-save-now-btn"
                disabled={saveStatus === 'saving'}
                onClick={async () => {
                  await onSaveNow(checkpointLabel.trim() || undefined);
                  setCheckpointLabel('');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {saveStatus === 'saving' ? 'Đang lưu...' : 'Lưu mốc hiện tại'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span>
                Lần lưu gần nhất:{' '}
                <strong className="font-mono text-slate-900">
                  {lastSavedAtIso ? formatSavedDateTimeVi(lastSavedAtIso) : 'Chưa có'}
                </strong>
              </span>
            </span>
            <span className="text-[11px] text-slate-500">
              Nơi lưu:{' '}
              <strong className="text-slate-800">
                {lastSavedTarget === 'cloud' ? 'Cloud Firestore & Cục bộ' : 'Bộ nhớ cục bộ trình duyệt'}
              </strong>
              {lastChangeSummary ? ` · ${lastChangeSummary}` : ''}
            </span>
          </div>

          {saveCheckpoints.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {saveCheckpoints.map((cp, idx) => (
                <div
                  key={cp.id}
                  data-testid="save-checkpoint-row"
                  className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded">
                        {formatSavedDateTimeVi(cp.savedAtIso)}
                      </span>
                      <span className="text-xs font-medium text-slate-900 truncate">
                        {cp.label}
                      </span>
                      {idx === 0 && (
                        <span className="text-[10px] font-semibold text-teal-700">Mới nhất</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {cp.counts.logs} quan trắc · {cp.counts.capas} CAPA · {cp.counts.areas} khu vực ·{' '}
                      {cp.counts.standards} ngưỡng chuẩn · {cp.counts.equipment} thiết bị
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onRestoreCheckpoint && permissions.canBackupPublish && (
                      <button
                        type="button"
                        disabled={restoringCheckpointId === cp.id || idx === 0}
                        onClick={async () => {
                          setRestoringCheckpointId(cp.id);
                          try {
                            await onRestoreCheckpoint(cp.id);
                          } finally {
                            setRestoringCheckpointId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded disabled:opacity-40"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {restoringCheckpointId === cp.id ? 'Đang khôi phục...' : 'Khôi phục'}
                      </button>
                    )}
                    {onDeleteCheckpoint && permissions.canBackupPublish && saveCheckpoints.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteCheckpoint(cp.id)}
                        aria-label={`Xóa mốc lưu ${cp.label}`}
                        className="p-1.5 text-slate-400 hover:text-rose-700 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Column: Backup & Restore */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <HardDriveDownload className="w-4 h-4 text-teal-700" />
              Sao lưu & Khôi phục dữ liệu FEC
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Xuất toàn bộ hồ sơ quan trắc, CAPA, danh mục chuẩn và phân quyền ra tệp JSON chuẩn{' '}
              <span className="font-mono text-slate-700">fec.v2</span> hoặc tải nhanh các bảng CSV.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleExportFullJson}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors"
            >
              <FileJson className="w-4 h-4" />
              Tải bản sao lưu toàn phần (.JSON)
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleExportCsvSet('logs')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                Quan trắc (.CSV)
              </button>
              <button
                type="button"
                onClick={() => handleExportCsvSet('areas')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                Khu vực (.CSV)
              </button>
              <button
                type="button"
                onClick={() => handleExportCsvSet('equipment')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                Thiết bị (.CSV)
              </button>
              <button
                type="button"
                onClick={() => handleExportCsvSet('personnel')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                Nhân sự (.CSV)
              </button>
            </div>
          </div>

          {/* Restore JSON Upload */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-800">Khôi phục từ tệp sao lưu</h3>
              <button
                type="button"
                onClick={() => (canViewSheetsTab ? switchSubTab('sheets') : onNavigate('sheets'))}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Hoặc đồng bộ Google Sheets
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleBackupFileSelected}
              className="hidden"
              id="fec-restore-file"
            />
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="fec-restore-file"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors ${
                  permissions.canBackupPublish
                    ? 'cursor-pointer bg-white border-slate-300 text-slate-800 hover:border-teal-700'
                    : 'cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Chọn tệp JSON sao lưu
              </label>

              <button
                type="button"
                onClick={onResetDemoData}
                disabled={!permissions.canBackupPublish}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Khôi phục dữ liệu gốc
              </button>
            </div>

            {restoreError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                {restoreError}
              </p>
            )}

            {pendingRestore && pendingRestoreSource === 'file' && (
              <div className="bg-amber-50 border border-amber-200 rounded-md p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-amber-900">
                  Xác nhận khôi phục bản sao lưu ({pendingRestore.exportedAtIso.slice(0, 10)})
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Thao tác này sẽ thay thế dữ liệu làm việc hiện tại bằng{' '}
                  <strong>{pendingRestore.counts.logs}</strong> bản ghi quan trắc,{' '}
                  <strong>{pendingRestore.counts.capas}</strong> phiếu CAPA,{' '}
                  <strong>{pendingRestore.counts.areas}</strong> khu vực,{' '}
                  <strong>{pendingRestore.counts.equipment}</strong> thiết bị và{' '}
                  <strong>{pendingRestore.counts.accessPolicies}</strong> tài khoản phân quyền.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => void handleConfirmRestore()}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-50 rounded-md"
                  >
                    {restoring ? 'Đang khôi phục...' : 'Xác nhận khôi phục'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Publish & Live Deep-Links into FEC */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Send className="w-4 h-4 text-teal-700" />
              Xuất bản phiên bản & Liên kết trực tiếp đến ứng dụng
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Tạo mốc phát hành để chia sẻ nội bộ hoặc đánh giá ISO 17025; sao chép nhanh đường dẫn
              trực tiếp tới từng phân hệ của FEC.
            </p>
          </div>

          {/* Create Publish Release Form */}
          <form onSubmit={handleCreatePublish} className="space-y-3 bg-slate-50 border border-slate-200 rounded-md p-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="pub-version" className="block text-xs font-medium text-slate-700 mb-1">
                  Phiên bản
                </label>
                <input
                  id="pub-version"
                  type="text"
                  value={pubVersion}
                  onChange={(e) => setPubVersion(e.target.value)}
                  placeholder="v1.1.0"
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="sm:col-span-5">
                <label htmlFor="pub-channel" className="block text-xs font-medium text-slate-700 mb-1">
                  Kênh xuất bản
                </label>
                <select
                  id="pub-channel"
                  value={pubChannel}
                  onChange={(e) =>
                    setPubChannel(e.target.value as PublishRecord['targetChannel'])
                  }
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                >
                  <option value="internal_web">Cổng nội bộ phòng thử nghiệm</option>
                  <option value="iso_audit_pack">Hồ sơ đánh giá ISO 17025 / GLP</option>
                  <option value="github_release">Phát hành chia sẻ GitHub</option>
                </select>
              </div>
              <div className="sm:col-span-5">
                <label htmlFor="pub-scope" className="block text-xs font-medium text-slate-700 mb-1">
                  Phạm vi dữ liệu
                </label>
                <select
                  id="pub-scope"
                  value={pubScope}
                  onChange={(e) => setPubScope(e.target.value as 'all' | LabType)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                >
                  <option value="all">Toàn phòng (Sinh học & Hóa)</option>
                  <option value="micro">Khối Sinh học (VSCĐ & SHPT)</option>
                  <option value="chem">Khối Hóa học (HCCĐ & PTTP)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="pub-title" className="block text-xs font-medium text-slate-700 mb-1">
                Tiêu đề bản xuất bản
              </label>
              <input
                id="pub-title"
                type="text"
                value={pubTitle}
                onChange={(e) => setPubTitle(e.target.value)}
                placeholder="Ví dụ: Phát hành hồ sơ điều kiện tiện nghi Quý 4/2026"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pub-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Ghi chú phát hành
              </label>
              <input
                id="pub-notes"
                type="text"
                value={pubNotes}
                onChange={(e) => setPubNotes(e.target.value)}
                placeholder="Tóm tắt nội dung chuẩn hóa hoặc kỳ đánh giá áp dụng..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>

            {pubError && <p className="text-xs text-rose-700">{pubError}</p>}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-500">
                Người xuất bản: <strong className="text-slate-700">{defaultPublisher}</strong>
              </span>
              <button
                type="submit"
                disabled={savingPublish || !permissions.canBackupPublish}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                {savingPublish ? 'Đang lưu...' : 'Tạo bản xuất bản mới'}
              </button>
            </div>
          </form>

          {/* Release History */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-800">Lịch sử mốc xuất bản</h3>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {publishRecords.map((rec) => {
                const fullUrl = rec.shareUrl.startsWith('http')
                  ? rec.shareUrl
                  : `${originUrl}/${rec.shareUrl.replace(/^\/+/, '')}`;
                return (
                  <div
                    key={rec.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded">
                          {rec.version}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {rec.title}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {PUBLISH_CHANNEL_LABELS[rec.targetChannel]} · {rec.publishedBy} ·{' '}
                        <span className="font-mono">{rec.publishedAtIso.slice(0, 10)}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono">
                        {rec.snapshotCounts.logs} quan trắc · {rec.snapshotCounts.capas} CAPA ·{' '}
                        {rec.snapshotCounts.areas} khu vực · {rec.snapshotCounts.equipment} thiết bị
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyText(rec.id, fullUrl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:border-teal-600 rounded-md"
                      >
                        {copiedKey === rec.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-teal-700" />
                            Đã sao chép
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Sao chép link
                          </>
                        )}
                      </button>
                      {permissions.canBackupPublish && (
                        <button
                          type="button"
                          onClick={() => onDeletePublishRecord(rec.id)}
                          aria-label={`Xóa bản xuất bản ${rec.version}`}
                          className="p-1.5 text-slate-400 hover:text-rose-700 rounded-md"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* GitHub Shared Repository Data Sync */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-teal-700" />
              Đồng bộ dữ liệu lên GitHub để chia sẻ dùng chung
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Xuất gói dữ liệu chuẩn hóa <span className="font-mono text-slate-700">public/data/fec-shared-data.json</span>{' '}
              (đã ẩn email cá nhân) để đẩy lên GitHub, hoặc nạp trực tiếp dữ liệu chuẩn từ kho GitHub dùng chung của nhóm.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportGitHubSharedJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất fec-shared-data.json cho GitHub
            </button>
            <button
              type="button"
              disabled={githubLoading || !permissions.canBackupPublish}
              onClick={() => void handleLoadFromGitHub('./data/fec-shared-data.json')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${githubLoading ? 'animate-spin' : ''}`} />
              Tải bản chuẩn từ kho hiện tại
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 space-y-2">
            <label htmlFor="github-json-url" className="block text-xs font-medium text-slate-700">
              Nạp dữ liệu chuẩn từ liên kết tệp JSON trên GitHub
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="github-json-url"
                type="text"
                value={githubUrlInput}
                onChange={(e) => setGithubUrlInput(e.target.value)}
                placeholder="https://github.com/<user>/<repo>/blob/main/public/data/fec-shared-data.json"
                className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              />
              <button
                type="button"
                disabled={githubLoading || !permissions.canBackupPublish}
                onClick={() => void handleLoadFromGitHub(githubUrlInput)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-teal-700" />
                {githubLoading ? 'Đang tải...' : 'Tải từ GitHub'}
              </button>
            </div>
            {githubError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                {githubError}
              </p>
            )}
            {pendingRestore && pendingRestoreSource === 'github' && (
              <div className="bg-amber-50 border border-amber-200 rounded-md p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-amber-900">
                  Xác nhận đồng bộ dữ liệu từ GitHub ({pendingRestore.exportedAtIso.slice(0, 10)})
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Gói chuẩn hóa hợp lệ gồm <strong>{pendingRestore.counts.logs}</strong> bản ghi quan trắc,{' '}
                  <strong>{pendingRestore.counts.capas}</strong> phiếu CAPA,{' '}
                  <strong>{pendingRestore.counts.areas}</strong> khu vực,{' '}
                  <strong>{pendingRestore.counts.equipment}</strong> thiết bị và{' '}
                  <strong>{pendingRestore.counts.accessPolicies}</strong> tài khoản phân quyền.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => void handleConfirmRestore()}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-50 rounded-md"
                  >
                    {restoring ? 'Đang đồng bộ...' : 'Xác nhận khôi phục'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700">
                Lệnh Git đồng bộ lên GitHub (CLI)
              </span>
              <button
                type="button"
                onClick={() =>
                  void handleCopyText(
                    'git-cli',
                    'git init && git add . && git commit -m "chore: sync FEC ISO 17025 shared data" && git branch -M main && git push -u origin main'
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline"
              >
                {copiedKey === 'git-cli' ? (
                  <>
                    <Check className="w-3 h-3" />
                    Đã sao chép
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Sao chép lệnh
                  </>
                )}
              </button>
            </div>
            <pre className="text-[11px] font-mono text-slate-600 overflow-x-auto leading-relaxed">
{`git add public/data/fec-shared-data.json .
git commit -m "sync: FEC ISO 17025 data"
git push -u origin main`}
            </pre>
          </div>
        </div>
      </section>

      {/* Live Deep-Links Directory Connected to FEC App */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Liên kết trực tiếp các phân hệ trong ứng dụng FEC
            </h2>
            <p className="text-xs text-slate-500">
              Chia sẻ liên kết mở thẳng từng màn hình nghiệp vụ cho thành viên nhóm hoặc đánh giá viên.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Phân hệ FEC</th>
                <th className="py-2 px-3 font-medium">Mô tả nội dung liên kết</th>
                <th className="py-2 px-3 font-medium">Đường dẫn truy cập nhanh</th>
                <th className="py-2 pl-3 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {APP_MODULE_LINKS.map((item) => {
                const deepUrl = buildAppDeepLink(originUrl, item.tab);
                return (
                  <tr key={item.tab} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                      {item.name}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{item.desc}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 max-w-[260px] truncate">
                      {deepUrl}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => handleCopyText(`mod-${item.tab}`, deepUrl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:border-teal-600 rounded"
                      >
                        {copiedKey === `mod-${item.tab}` ? (
                          <Check className="w-3 h-3 text-teal-700" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        Sao chép
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.tab)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded"
                      >
                        Mở
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
        </>
      )}
    </div>
  );
}

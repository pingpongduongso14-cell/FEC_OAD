import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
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
  Settings2,
  ShieldCheck,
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
    name: 'Tổng quan',
    desc: 'Xem nhanh tình hình tuân thủ và trạng thái từng phòng.',
  },
  {
    tab: 'monitoring',
    name: 'Ghi nhận kiểm soát',
    desc: 'Nhập số đo nhiệt ẩm, vi sinh, đèn UV và quản lý danh mục.',
  },
  {
    tab: 'capa',
    name: 'Cảnh báo & Khắc phục',
    desc: 'Theo dõi các lượt vượt ngưỡng và tiến độ xử lý (CAPA).',
  },
  {
    tab: 'reports',
    name: 'Báo cáo tháng',
    desc: 'Tổng hợp kết quả định kỳ và xuất file Excel.',
  },
  {
    tab: 'sheets',
    name: 'Google Sheets',
    desc: 'Xem và đồng bộ dữ liệu trên bảng tính Google.',
  },
  {
    tab: 'access',
    name: 'Phân quyền',
    desc: 'Thêm hoặc điều chỉnh quyền truy cập của nhân viên.',
  },
];

const SIMPLE_CHANNEL_LABELS: Record<PublishRecord['targetChannel'], string> = {
  internal_web: 'Lưu hành nội bộ',
  iso_audit_pack: 'Hồ sơ đánh giá ISO',
  github_release: 'Chia sẻ trực tuyến',
};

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
  const canViewSheetsTab =
    hasSheetsIntegration && (permissions.canSyncSheets || permissions.canBackupPublish);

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
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [pubVersion, setPubVersion] = useState('v1.0');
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

  const publisherDisplay = defaultPublisher || 'Người quản lý hiện tại';
  const openCapaCount = capas.filter((c) => c.status !== 'closed').length;
  const masterDataTotal = areas.length + equipment.length + personnel.length;
  const activePoliciesCount = accessPolicies.filter((p) => p.active).length;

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
      await onOverwriteCloudNow({ overwrite: false, customLabel: 'Đồng bộ thêm lên đám mây' });
    } finally {
      setCloudActionBusy(false);
    }
  };

  const originUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      const cleanPath = (window.location.pathname || '')
        .replace(/\/index\.html$/i, '')
        .replace(/\/+$/, '');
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
      onNotify(`Đường dẫn chia sẻ: ${text}`);
    }
  };

  const handleExportFullJson = () => {
    const bundle = buildBackupBundle({
      exportedBy: publisherDisplay,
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
      `fec-sao-luu-${stamp}.json`,
      'application/json;charset=utf-8'
    );
    onNotify(`Đã tải bản sao lưu đầy đủ fec-sao-luu-${stamp}.json về máy của bạn.`);
  };

  const handleExportCsvSet = (kind: 'logs' | 'areas' | 'equipment' | 'personnel') => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'logs') {
      triggerBlobDownload(
        generateCsvExport(logs),
        `fec-du-lieu-kiem-soat-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
      onNotify('Đã tải sổ dữ liệu kiểm soát (mở trực tiếp được bằng Excel).');
    } else if (kind === 'areas') {
      triggerBlobDownload(
        generateAreasCsv(areas),
        `fec-khu-vuc-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
      onNotify('Đã tải danh sách khu vực (mở bằng Excel).');
    } else if (kind === 'equipment') {
      triggerBlobDownload(
        generateEquipmentCsv(equipment),
        `fec-thiet-bi-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
      onNotify('Đã tải danh sách thiết bị (mở bằng Excel).');
    } else {
      triggerBlobDownload(
        generatePersonnelCsv(personnel),
        `fec-nhan-su-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
      onNotify('Đã tải danh sách nhân sự (mở bằng Excel).');
    }
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateAndParseBackupJson(text);
      if (!result.ok) {
        setRestoreError(
          'Tệp bạn chọn không đúng định dạng sao lưu FEC. Vui lòng chọn đúng tệp .json đã tải từ ứng dụng này.'
        );
        setPendingRestore(null);
      } else {
        setPendingRestoreSource('file');
        setPendingRestore(result.bundle);
      }
    } catch {
      setRestoreError('Không đọc được tệp này. Vui lòng thử chọn lại.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportGitHubSharedJson = () => {
    const bundle = buildGitHubSharedBundle({
      exportedBy: publisherDisplay,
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
      'Đã tải tệp fec-shared-data.json (đã ẩn email cá nhân) để quản trị viên cập nhật lên kho dùng chung.'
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
          `Không tải được dữ liệu từ đường dẫn này (mã lỗi ${response.status}). Hãy kiểm tra lại đường dẫn.`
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
        `Đã tải dữ liệu chuẩn (${parsed.bundle.counts.logs} lượt đo, ${parsed.bundle.counts.areas} khu vực). Vui lòng xác nhận trước khi áp dụng.`
      );
    } catch {
      setGithubError('Không kết nối được để tải tệp dữ liệu. Vui lòng kiểm tra mạng.');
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
        err instanceof Error ? err.message : 'Chưa thể khôi phục tệp này. Vui lòng thử lại.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleCreatePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPubError(null);
    if (!permissions.canBackupPublish) {
      setPubError('Tài khoản hiện tại chưa có quyền lưu mốc xuất bản.');
      return;
    }
    const cleanVer = pubVersion.trim();
    const cleanTitle = pubTitle.trim();
    if (!cleanVer || !cleanTitle) {
      setPubError('Vui lòng nhập đầy đủ Tên mốc và Số phiên bản.');
      return;
    }

    setSavingPublish(true);
    try {
      await onAddPublishRecord({
        version: cleanVer,
        title: cleanTitle,
        targetChannel: pubChannel,
        scope: pubScope,
        publishedBy: publisherDisplay,
        shareUrl: buildAppDeepLink(
          originUrl,
          pubChannel === 'iso_audit_pack' ? 'reports' : 'dashboard'
        ),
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
      onNotify(`Đã lưu mốc "${cleanTitle}" (${cleanVer}) và tạo liên kết chia sẻ.`);
    } finally {
      setSavingPublish(false);
    }
  };

  const cloudStatusLabel = !isCloudMode
    ? quotaExceeded
      ? 'Đang tạm dừng đồng bộ do đạt giới hạn hôm nay — dữ liệu vẫn lưu an toàn trên máy này'
      : 'Chưa đăng nhập — dữ liệu hiện chỉ lưu trên máy tính này'
    : cloudBackupStatus === 'backing_up'
      ? 'Đang sao lưu dữ liệu lên đám mây...'
      : cloudBackupStatus === 'scheduled'
        ? `Sẽ tự động sao lưu sau ${cloudAutoBackupConfig?.debounceSeconds ?? 15} giây`
        : cloudBackupStatus === 'error'
          ? 'Chưa sao lưu được — hãy bấm thử lại hoặc tải tệp về máy'
          : lastCloudBackupAtIso
            ? `Đã sao lưu đám mây lúc ${formatSavedDateTimeVi(lastCloudBackupAtIso)}`
            : 'Đã kết nối — sẵn sàng sao lưu lên đám mây';

  return (
    <div className="space-y-5">
      {/* 1. Overview of Control Data Ready to Backup */}
      <section
        aria-label="Tóm tắt dữ liệu đang lưu"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3.5"
      >
        <button
          type="button"
          onClick={() => onNavigate('monitoring')}
          className="text-left bg-white border border-teal-200/90 hover:border-teal-600 rounded-lg p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-teal-800">
            <span>Dữ liệu kiểm soát</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {logs.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Lượt đo nhiệt ẩm, vi sinh, đèn UV
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('capa')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-lg p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Phiếu khắc phục (CAPA)</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {capas.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {openCapaCount === 0 ? 'Không có phiếu đang chờ' : `${openCapaCount} phiếu chưa đóng`}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('monitoring')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-lg p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Danh mục đã cấu hình</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {masterDataTotal}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {areas.length} khu vực · {equipment.length} thiết bị · {personnel.length} nhân sự
          </div>
        </button>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Mốc đã xuất bản</span>
            <Globe className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {publishRecords.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {activePoliciesCount} tài khoản được phép truy cập
          </div>
        </div>
      </section>

      {/* Sub-tabs: Sao lưu & Xuất bản | Google Sheets */}
      {canViewSheetsTab && (
        <div
          role="tablist"
          aria-label="Chọn mục Sao lưu hoặc Google Sheets"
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
              <span className="text-[11px] text-slate-500">
                ({sheetsAccessToken ? 'Đã kết nối' : sheetsConfig ? 'Đã gắn link' : 'Chưa kết nối'})
              </span>
            </button>
          </div>
          {sheetsConfig && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 text-[11px] text-slate-600 truncate max-w-[300px]">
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
          {/* 2. PRIMARY FOCUS: Sao lưu dữ liệu kiểm soát */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-1 max-w-2xl">
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
                  Sao lưu dữ liệu kiểm soát
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tải bản sao lưu về máy tính để bảo toàn số liệu đo kiểm, phiếu xử lý (CAPA),
                  báo cáo và toàn bộ danh mục đã cài đặt. Nên tải lưu <strong>mỗi tuần một lần</strong>{' '}
                  hoặc ngay trước khi chốt báo cáo tháng.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportFullJson}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors shrink-0"
              >
                <FileJson className="w-4 h-4" />
                Tải bản sao lưu đầy đủ (.json)
              </button>
            </div>

            {/* Control Data CSV / Excel Downloads */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-800">
                Tải file xem nhanh bằng Excel
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleExportCsvSet('logs')}
                  className="flex items-start gap-2.5 text-left p-3 bg-teal-50/70 hover:bg-teal-50 border border-teal-200 rounded-md transition-colors"
                >
                  <Download className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-teal-950">Sổ dữ liệu kiểm soát</div>
                    <div className="text-[11px] text-teal-800/80">
                      {logs.length} lượt đo (mở bằng Excel)
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportCsvSet('areas')}
                  className="flex items-start gap-2.5 text-left p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
                >
                  <Download className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Danh sách khu vực</div>
                    <div className="text-[11px] text-slate-500">{areas.length} khu vực / phòng</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportCsvSet('equipment')}
                  className="flex items-start gap-2.5 text-left p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
                >
                  <Download className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Danh sách thiết bị</div>
                    <div className="text-[11px] text-slate-500">{equipment.length} thiết bị đo</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportCsvSet('personnel')}
                  className="flex items-start gap-2.5 text-left p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
                >
                  <Download className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Danh sách nhân sự</div>
                    <div className="text-[11px] text-slate-500">{personnel.length} nhân viên</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Restore from downloaded backup file */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold text-slate-800">
                    Khôi phục dữ liệu từ file đã lưu trên máy
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Chọn đúng tệp <span className="font-mono">.json</span> đã tải trước đó. Ứng dụng sẽ
                    hỏi xác nhận trước khi thay thế dữ liệu hiện tại.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleBackupFileSelected}
                    className="hidden"
                    id="fec-restore-file"
                  />
                  <label
                    htmlFor="fec-restore-file"
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors ${
                      permissions.canBackupPublish
                        ? 'cursor-pointer bg-white border-slate-300 text-slate-800 hover:border-teal-700'
                        : 'cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Chọn file sao lưu (.json)
                  </label>
                </div>
              </div>

              {restoreError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                  {restoreError}
                </p>
              )}

              {pendingRestore && pendingRestoreSource === 'file' && (
                <div className="bg-amber-50 border border-amber-200 rounded-md p-3.5 space-y-2.5">
                  <div className="text-xs font-semibold text-amber-900">
                    Bạn có chắc muốn khôi phục bản sao lưu ngày {pendingRestore.exportedAtIso.slice(0, 10)}?
                  </div>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Dữ liệu đang hiển thị sẽ được thay bằng:{' '}
                    <strong>{pendingRestore.counts.logs}</strong> lượt đo kiểm soát,{' '}
                    <strong>{pendingRestore.counts.capas}</strong> phiếu CAPA,{' '}
                    <strong>{pendingRestore.counts.areas}</strong> khu vực,{' '}
                    <strong>{pendingRestore.counts.equipment}</strong> thiết bị và{' '}
                    <strong>{pendingRestore.counts.personnel}</strong> nhân sự.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={() => void handleConfirmRestore()}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-50 rounded-md"
                    >
                      {restoring ? 'Đang khôi phục...' : 'Xác nhận khôi phục'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingRestore(null)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                    >
                      Hủy bỏ
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 3. Auto-save & Quick Restore Checkpoints */}
          {onSaveNow && (
            <section
              data-testid="autosave-checkpoints-section"
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <History className="w-4 h-4 text-teal-700" />
                    Lưu nhanh & Quay lại mốc trước đó
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Mọi thay đổi đều được tự động lưu. Bạn có thể ghi chú một mốc trước khi chỉnh sửa lớn
                    để dễ quay lại nếu nhập nhầm.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    type="text"
                    value={checkpointLabel}
                    onChange={(e) => setCheckpointLabel(e.target.value)}
                    placeholder="Ví dụ: Trước khi chốt tháng 12"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 w-52"
                  />
                  <button
                    type="button"
                    data-testid="backup-save-now-btn"
                    disabled={saveStatus === 'saving'}
                    onClick={async () => {
                      await onSaveNow(checkpointLabel.trim() || undefined);
                      setCheckpointLabel('');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saveStatus === 'saving' ? 'Đang lưu...' : 'Lưu mốc này'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>
                    Lần lưu gần nhất:{' '}
                    <strong className="font-mono text-slate-900">
                      {lastSavedAtIso ? formatSavedDateTimeVi(lastSavedAtIso) : 'Vừa khởi tạo'}
                    </strong>
                  </span>
                </span>
                <span className="text-[11px] text-slate-600">
                  Đang lưu tại:{' '}
                  <strong className="text-slate-900">
                    {lastSavedTarget === 'cloud'
                      ? 'Đám mây & máy tính này'
                      : 'Chỉ trên trình duyệt máy này'}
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
                            <span className="text-[10px] font-semibold text-teal-700">
                              Đang dùng
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {cp.counts.logs} lượt đo · {cp.counts.capas} phiếu CAPA · {cp.counts.areas}{' '}
                          khu vực · {cp.counts.equipment} thiết bị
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
                            {restoringCheckpointId === cp.id ? 'Đang quay lại...' : 'Quay lại mốc này'}
                          </button>
                        )}
                        {onDeleteCheckpoint &&
                          permissions.canBackupPublish &&
                          saveCheckpoints.length > 1 && (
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

          {/* 4. Cloud Backup (Simplified for Non-Technical Users) */}
          {cloudAutoBackupConfig && onUpdateCloudAutoBackupConfig && (
            <section
              data-testid="google-cloud-autobackup-section"
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <CloudUpload className="w-4 h-4 text-teal-700" />
                    Sao lưu tự động lên đám mây (Google Cloud)
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Giúp giữ an toàn dữ liệu kiểm soát khi bạn đổi máy tính, xóa trình duyệt hoặc làm việc
                    cùng đồng nghiệp ở nhiều nơi.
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
                      Thử kết nối lại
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
                        Đăng nhập để bật đồng bộ
                      </button>
                    )
                  )}
                </div>
              </div>

              {isCloudMode && pendingLocalSnapshotMeta && (
                <div
                  data-testid="pending-local-snapshot-banner"
                  className="p-3.5 bg-amber-50 border border-amber-200 rounded-md flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 text-xs text-amber-950">
                    <p className="font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      Có dữ liệu bạn vừa sửa trên máy này trước khi đăng nhập
                    </p>
                    <p className="text-amber-900 text-[11px]">
                      Lưu lúc {formatSavedDateTimeVi(pendingLocalSnapshotMeta.savedAtIso)} ·{' '}
                      {pendingLocalSnapshotMeta.counts.logs} lượt đo ·{' '}
                      {pendingLocalSnapshotMeta.counts.areas} khu vực
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmOverwriteMode('pre_signin_local')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors"
                    >
                      Đưa dữ liệu này lên đám mây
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="flex items-start justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-md cursor-pointer hover:border-slate-300 transition-colors">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900">
                      Tự động sao lưu mỗi khi có thay đổi
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Khuyên bật: sau khi bạn ngừng nhập vài giây, dữ liệu sẽ tự được gửi lên đám mây.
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
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900">
                      Giữ đám mây giống hệt màn hình này
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Khi bạn xóa một bản ghi ở đây, bản cũ trên đám mây cũng sẽ được dọn sạch theo.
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
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                <div className="text-xs text-slate-600 space-y-0.5">
                  <div className="flex items-center gap-2">
                    {isCloudMode ? (
                      <Cloud className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    ) : (
                      <CloudOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span data-testid="cloud-backup-status-text" className="font-medium text-slate-800">
                      {cloudStatusLabel}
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
                    Cập nhật thêm dữ liệu mới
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
                    Đồng bộ toàn bộ lên đám mây
                  </button>
                </div>
              </div>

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
                          ? 'Xác nhận đưa dữ liệu trên máy này lên đám mây?'
                          : 'Xác nhận cập nhật toàn bộ dữ liệu hiện tại lên đám mây?'}
                      </p>
                      <p className="text-amber-900 leading-relaxed">
                        Các bản ghi không còn hiển thị trên màn hình sẽ bị xóa khỏi đám mây. Nên tải một
                        bản sao lưu <span className="font-mono">.json</span> về máy trước khi thực hiện nếu
                        bạn chưa chắc chắn.
                      </p>
                      {overwritePreview && (
                        <div className="pt-1 text-[11px] text-amber-950 flex flex-wrap gap-x-4 gap-y-1">
                          <span>
                            Thêm mới: <strong>{overwritePreview.creates}</strong>
                          </span>
                          <span>
                            Cập nhật: <strong>{overwritePreview.updates}</strong>
                          </span>
                          <span className="text-rose-800">
                            Xóa bản cũ: <strong>{overwritePreview.deletes}</strong>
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
                      {cloudActionBusy ? 'Đang cập nhật...' : 'Đồng ý cập nhật'}
                    </button>
                    <button
                      type="button"
                      disabled={cloudActionBusy}
                      onClick={() => setConfirmOverwriteMode(null)}
                      className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-md transition-colors"
                    >
                      Hủy bỏ
                    </button>
                  </div>
                </div>
              )}

              {cloudBackupHistory.length > 0 && (
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                  <div className="px-3.5 py-2 bg-slate-50 text-[11px] font-semibold text-slate-600 flex items-center justify-between">
                    <span>Lịch sử sao lưu đám mây gần nhất</span>
                    <span>{Math.min(cloudBackupHistory.length, 5)} lượt gần đây</span>
                  </div>
                  {cloudBackupHistory.slice(0, 5).map((entry) => (
                    <div
                      key={entry.id}
                      data-testid="cloud-backup-history-row"
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="font-mono text-[11px] text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                          {formatSavedDateTimeVi(entry.executedAtIso)}
                        </span>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            entry.status === 'success' ? 'text-teal-700' : 'text-rose-700'
                          }`}
                        >
                          {entry.status === 'success' ? 'Thành công' : 'Chưa xong'}
                        </span>
                        <span className="text-slate-600 truncate">
                          {entry.trigger === 'auto'
                            ? 'Tự động sao lưu'
                            : entry.trigger === 'signin_push'
                              ? 'Đưa dữ liệu từ máy lên'
                              : 'Sao lưu thủ công'}
                          {entry.mode === 'overwrite' ? ' (đồng bộ toàn bộ)' : ' (cập nhật thêm)'}
                        </span>
                      </div>
                      {entry.status === 'success' && (
                        <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                          +{entry.creates} mới · {entry.updates} sửa · {entry.deletes} xóa
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 5. Compact Google Sheets Row */}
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
                    Lưu trữ song song trên Google Sheets
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {sheetsConfig
                      ? `Đang liên kết: ${sheetsConfig.spreadsheetTitle}`
                      : 'Kết nối bảng tính Google để xem và chia sẻ dữ liệu kiểm soát dạng bảng.'}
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
                    Mở bảng tính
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
                  Kết nối Google Sheets
                </button>
              </div>
            </section>
          )}

          {/* 6. Publish Milestones & Share Links */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Send className="w-4 h-4 text-teal-700" />
                  Đánh dấu mốc phát hành & Chia sẻ
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Ghi lại mốc khi bạn chốt sổ kiểm soát tháng/quý để gửi lãnh đạo hoặc đánh giá ISO.
                </p>
              </div>

              <form
                onSubmit={handleCreatePublish}
                className="space-y-3 bg-slate-50 border border-slate-200 rounded-md p-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="pub-version"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Số phiên bản
                    </label>
                    <input
                      id="pub-version"
                      type="text"
                      value={pubVersion}
                      onChange={(e) => setPubVersion(e.target.value)}
                      placeholder="v1.0"
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="pub-channel"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Mục đích sử dụng
                    </label>
                    <select
                      id="pub-channel"
                      value={pubChannel}
                      onChange={(e) =>
                        setPubChannel(e.target.value as PublishRecord['targetChannel'])
                      }
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                    >
                      <option value="internal_web">Lưu hành nội bộ</option>
                      <option value="iso_audit_pack">Hồ sơ đánh giá ISO 17025</option>
                      <option value="github_release">Chia sẻ đường dẫn trực tuyến</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="pub-scope"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Phạm vi
                    </label>
                    <select
                      id="pub-scope"
                      value={pubScope}
                      onChange={(e) => setPubScope(e.target.value as 'all' | LabType)}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                    >
                      <option value="all">Toàn phòng</option>
                      <option value="micro">Khối Sinh học</option>
                      <option value="chem">Khối Hóa học</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="pub-title" className="block text-xs font-medium text-slate-700 mb-1">
                    Tên mốc phát hành
                  </label>
                  <input
                    id="pub-title"
                    type="text"
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    placeholder="Ví dụ: Chốt dữ liệu kiểm soát tháng 12/2026"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label htmlFor="pub-notes" className="block text-xs font-medium text-slate-700 mb-1">
                    Ghi chú thêm (không bắt buộc)
                  </label>
                  <input
                    id="pub-notes"
                    type="text"
                    value={pubNotes}
                    onChange={(e) => setPubNotes(e.target.value)}
                    placeholder="Ví dụ: Đã đối chiếu số liệu với thiết bị gốc..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>

                {pubError && <p className="text-xs text-rose-700">{pubError}</p>}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-slate-500">
                    Người tạo: <strong className="text-slate-700">{publisherDisplay}</strong>
                  </span>
                  <button
                    type="submit"
                    disabled={savingPublish || !permissions.canBackupPublish}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {savingPublish ? 'Đang lưu...' : 'Lưu mốc xuất bản'}
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800">Các mốc đã lưu</h3>
                {publishRecords.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-md px-3.5 py-4 text-center">
                    Chưa có mốc xuất bản nào. Khi chốt báo cáo kỳ này, hãy tạo mốc đầu tiên ở trên.
                  </p>
                ) : (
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
                              {SIMPLE_CHANNEL_LABELS[rec.targetChannel] ||
                                PUBLISH_CHANNEL_LABELS[rec.targetChannel]}{' '}
                              · {rec.publishedBy || 'Quản lý'} · {rec.publishedAtIso.slice(0, 10)}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {rec.snapshotCounts.logs} lượt đo · {rec.snapshotCounts.capas} phiếu CAPA ·{' '}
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
                                  Đã chép
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  Chép link
                                </>
                              )}
                            </button>
                            {permissions.canBackupPublish && (
                              <button
                                type="button"
                                onClick={() => onDeletePublishRecord(rec.id)}
                                aria-label={`Xóa mốc ${rec.version}`}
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
                )}
              </div>
            </section>

            {/* Quick Share Links */}
            <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Chia sẻ nhanh từng màn hình
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Chép đường dẫn gửi qua Zalo, email để đồng nghiệp mở đúng mục cần xem.
                </p>
              </div>
              <div className="space-y-2">
                {APP_MODULE_LINKS.map((item) => {
                  const deepUrl = buildAppDeepLink(originUrl, item.tab);
                  return (
                    <div
                      key={item.tab}
                      className="flex items-center justify-between gap-3 p-2.5 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyText(`mod-${item.tab}`, deepUrl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:border-teal-600 rounded"
                        >
                          {copiedKey === `mod-${item.tab}` ? (
                            <>
                              <Check className="w-3 h-3 text-teal-700" />
                              Đã chép
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Chép
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate(item.tab)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded"
                        >
                          Mở
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* 7. Collapsible Advanced Admin Tools (keeps jargon out of daily users' way) */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Settings2 className="w-4 h-4 text-slate-500 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-slate-800">
                    Cài đặt nâng cao dành cho quản trị viên (GitHub, thời gian chờ đồng bộ, khôi phục gốc)
                  </span>
                  <p className="text-[11px] text-slate-500 truncate">
                    Người dùng thông thường không cần chỉnh mục này.
                  </p>
                </div>
              </div>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              )}
            </button>

            {showAdvanced && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-5">
                {/* GitHub Shared Data */}
                <div className="space-y-3">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <GitBranch className="w-3.5 h-3.5 text-teal-700" />
                        Cập nhật gói dữ liệu dùng chung trên GitHub / Vercel
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Tệp <span className="font-mono text-slate-700">public/data/fec-shared-data.json</span>{' '}
                        sẽ tự động ẩn địa chỉ Gmail cá nhân trước khi xuất.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleExportGitHubSharedJson}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Xuất fec-shared-data.json
                      </button>
                      <button
                        type="button"
                        disabled={githubLoading || !permissions.canBackupPublish}
                        onClick={() => void handleLoadFromGitHub('./data/fec-shared-data.json')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${githubLoading ? 'animate-spin' : ''}`}
                        />
                        Nạp bản chuẩn từ kho hiện tại
                      </button>
                    </div>
                  </div>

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
                      {githubLoading ? 'Đang tải...' : 'Tải từ đường dẫn'}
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
                        Xác nhận áp dụng dữ liệu chuẩn ({pendingRestore.exportedAtIso.slice(0, 10)})
                      </div>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Gói gồm <strong>{pendingRestore.counts.logs}</strong> lượt đo,{' '}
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
                          {restoring ? 'Đang đồng bộ...' : 'Xác nhận áp dụng'}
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

                {/* Sync delay & Reset baseline */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                  {cloudAutoBackupConfig && onUpdateCloudAutoBackupConfig && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="cloud-debounce-select"
                        className="block text-xs font-semibold text-slate-800"
                      >
                        Thời gian chờ trước khi tự động sao lưu đám mây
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
                        className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 disabled:opacity-50"
                      >
                        <option value={5}>Sau 5 giây ngừng nhập</option>
                        <option value={15}>Sau 15 giây (khuyên dùng)</option>
                        <option value={30}>Sau 30 giây</option>
                        <option value={60}>Sau 60 giây</option>
                      </select>
                      <p className="text-[11px] text-slate-500">
                        Gộp nhiều thao tác liên tiếp thành một lần lưu để tiết kiệm lượt ghi.
                      </p>
                    </div>
                  )}

                  <div className="flex flex-col justify-between gap-2 p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        Đưa về cấu hình gốc
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Xóa các lượt đo phát sinh trên máy này và giữ lại danh mục cấu hình ban đầu.
                      </p>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={onResetDemoData}
                        disabled={!permissions.canBackupPublish}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-rose-50 hover:text-rose-800 hover:border-rose-300 border border-slate-300 rounded-md disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Khôi phục cấu hình gốc
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

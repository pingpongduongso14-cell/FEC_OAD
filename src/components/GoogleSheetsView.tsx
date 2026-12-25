import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  Table2,
  Unlink,
} from 'lucide-react';
import {
  buildSheetsExportPayloads,
  extractSpreadsheetGid,
  extractSpreadsheetId,
} from '../domain/governanceData';
import {
  matchSheetToFecModule,
  parseSpreadsheetToFecData,
  SheetsImportParseResult,
  SheetsSyncMergeMode,
} from '../domain/sheetsImporter';
import {
  AccessPolicy,
  AppTab,
  CapaTicket,
  EffectivePermissions,
  LabAreaConfig,
  LabEquipmentItem,
  LabPersonnelItem,
  MonitoringLog,
  SheetsLinkConfig,
} from '../domain/types';
import {
  createFecSpreadsheet,
  fetchSpreadsheetMetadata,
  GoogleSheetsApiError,
  readAllSheetsFromSpreadsheet,
  readSheetPreview,
  readSheetWithAutoRecovery,
  SheetReadResult,
  syncPayloadsToSpreadsheet,
} from '../lib/googleSheetsApi';

interface GoogleSheetsViewProps {
  userEmail: string | null;
  sheetsAccessToken: string | null;
  sheetsConfig: SheetsLinkConfig | null;
  logs: MonitoringLog[];
  capas: CapaTicket[];
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  accessPolicies: AccessPolicy[];
  permissions: EffectivePermissions;
  onSignInGoogle: () => Promise<{ accessToken: string | null } | null>;
  onReauthorizeGoogleSheets: () => Promise<{ accessToken: string | null } | null>;
  onInvalidateSheetsToken: () => void;
  onUpdateSheetsConfig: (config: SheetsLinkConfig | null) => Promise<void>;
  onApplySheetsImport: (
    parsed: SheetsImportParseResult,
    mode: SheetsSyncMergeMode
  ) => Promise<void>;
  onNavigate: (tab: AppTab) => void;
  onBackToBackup?: () => void;
  onNotify: (msg: string) => void;
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function downloadPreviewCsv(grid: SheetReadResult) {
  const allRows = [grid.headers, ...grid.rows];
  const csv = '\uFEFF' + allRows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sheets-${grid.sheetName.replace(/[^a-zA-Z0-9_-]+/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function GoogleSheetsView({
  userEmail,
  sheetsAccessToken,
  sheetsConfig,
  logs,
  capas,
  areas,
  equipment,
  personnel,
  accessPolicies,
  permissions,
  onSignInGoogle,
  onReauthorizeGoogleSheets,
  onInvalidateSheetsToken,
  onUpdateSheetsConfig,
  onApplySheetsImport,
  onNavigate,
  onBackToBackup,
  onNotify,
}: GoogleSheetsViewProps) {
  const [urlInput, setUrlInput] = useState(sheetsConfig?.spreadsheetUrl || '');
  const [newWorkbookTitle, setNewWorkbookTitle] = useState(
    `FEC — Kiểm soát Điều kiện Tiện nghi ISO 17025 (${new Date().toISOString().slice(0, 7)})`
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [previewGrid, setPreviewGrid] = useState<SheetReadResult | null>(null);
  const [previewTab, setPreviewTab] = useState<string>(sheetsConfig?.selectedSheetName || '');
  const [previewLimit, setPreviewLimit] = useState<number>(50);
  const [showSyncConfirm, setShowSyncConfirm] = useState(false);
  const [pendingImport, setPendingImport] = useState<SheetsImportParseResult | null>(null);
  const [importMergeMode, setImportMergeMode] = useState<SheetsSyncMergeMode>('merge');

  useEffect(() => {
    if (sheetsConfig?.spreadsheetUrl) {
      setUrlInput(sheetsConfig.spreadsheetUrl);
    }
    if (sheetsConfig?.selectedSheetName) {
      setPreviewTab(sheetsConfig.selectedSheetName);
    } else if (sheetsConfig?.availableSheets?.[0]) {
      setPreviewTab(sheetsConfig.availableSheets[0]);
    }
  }, [
    sheetsConfig?.spreadsheetId,
    sheetsConfig?.spreadsheetUrl,
    sheetsConfig?.selectedSheetName,
    sheetsConfig?.availableSheets,
  ]);

  useEffect(() => {
    setPreviewGrid(null);
  }, [sheetsConfig?.spreadsheetId]);

  const exportPayloads = useMemo(
    () =>
      buildSheetsExportPayloads({
        logs,
        capas,
        areas,
        equipment,
        personnel,
      }),
    [logs, capas, areas, equipment, personnel]
  );

  const extractedId = useMemo(() => extractSpreadsheetId(urlInput), [urlInput]);
  const extractedGid = useMemo(() => extractSpreadsheetGid(urlInput), [urlInput]);

  const linkedModuleRows: {
    moduleKey: 'logs' | 'capas' | 'areas' | 'equipment' | 'personnel';
    sheetName: string;
    label: string;
    count: number;
    targetTab: AppTab;
    formRef: string;
  }[] = [
    {
      moduleKey: 'logs',
      sheetName: 'Quan trắc',
      label: 'Sổ quan trắc điều kiện tiện nghi',
      count: logs.length,
      targetTab: 'monitoring',
      formRef: 'BM-VS/HH-001/0 · BHVS 001/1-3',
    },
    {
      moduleKey: 'capas',
      sheetName: 'CAPA',
      label: 'Phiếu cảnh báo & khắc phục vượt ngưỡng',
      count: capas.length,
      targetTab: 'capa',
      formRef: 'ISO/IEC 17025 §7.10 & §8.7',
    },
    {
      moduleKey: 'areas',
      sheetName: 'Khu vực',
      label: 'Danh mục Khu vực & 4 Labo (VSCĐ · SHPT · HCCĐ · PTTP)',
      count: areas.length,
      targetTab: 'monitoring',
      formRef: 'Master Data Khu vực',
    },
    {
      moduleKey: 'equipment',
      sheetName: 'Thiết bị',
      label: 'Danh mục Thiết bị đo & Hạn hiệu chuẩn',
      count: equipment.length,
      targetTab: 'monitoring',
      formRef: 'ISO/IEC 17025 §6.4',
    },
    {
      moduleKey: 'personnel',
      sheetName: 'Nhân sự',
      label: 'Danh mục Nhân sự phòng thử nghiệm',
      count: personnel.length,
      targetTab: 'monitoring',
      formRef: 'ISO/IEC 17025 §6.2',
    },
  ];

  const handleApiError = (err: unknown, fallbackMessage: string) => {
    if (err instanceof GoogleSheetsApiError) {
      setErrorMsg(err.message);
      if (err.requiresReauth) {
        setNeedsReauth(true);
        onInvalidateSheetsToken();
      }
      return;
    }
    setErrorMsg(err instanceof Error ? err.message : fallbackMessage);
  };

  const inspectAndReadWithToken = async (
    spreadsheetId: string,
    token: string,
    preferredGid: number | null,
    fallbackSheet?: string
  ) => {
    const meta = await fetchSpreadsheetMetadata(spreadsheetId, token);
    const gidMatch =
      preferredGid !== null ? meta.sheets.find((s) => s.sheetId === preferredGid)?.title : undefined;
    const chosenSheet =
      gidMatch ||
      (fallbackSheet && meta.sheetNames.includes(fallbackSheet) ? fallbackSheet : undefined) ||
      meta.sheetNames[0] ||
      '';

    const nextConfig: SheetsLinkConfig = {
      spreadsheetId: meta.spreadsheetId,
      spreadsheetTitle: meta.title,
      spreadsheetUrl: meta.spreadsheetUrl,
      selectedSheetName: chosenSheet,
      availableSheets: meta.sheetNames,
      lastSyncedAtIso: sheetsConfig?.lastSyncedAtIso || '',
      lastSyncSummary: `Đã kết nối thành công (${meta.sheetNames.length} trang tính).`,
    };
    await onUpdateSheetsConfig(nextConfig);
    setPreviewTab(chosenSheet);
    setUrlInput(meta.spreadsheetUrl);

    if (chosenSheet) {
      const grid = await readSheetPreview(meta.spreadsheetId, chosenSheet, token, previewLimit);
      setPreviewGrid(grid);
      onNotify(
        `Đã liên kết "${meta.title}" và đọc ${grid.totalRows} dòng dữ liệu từ trang tính "${chosenSheet}".`
      );
    } else {
      onNotify(`Đã liên kết bảng tính "${meta.title}" với FEC.`);
    }
  };

  const handleSignInAndAutoInspect = async (forceConsent = false) => {
    setErrorMsg(null);
    setNeedsReauth(false);
    setBusyAction('auth');
    try {
      const result = forceConsent
        ? await onReauthorizeGoogleSheets()
        : await onSignInGoogle();
      const token = result?.accessToken || null;
      if (!token) {
        setNeedsReauth(true);
        setErrorMsg(
          'Chưa nhận được quyền truy cập Google Sheets từ tài khoản Google. Hãy nhấn "Cấp lại quyền Google Sheets" và tích chọn cho phép Google Sheets.'
        );
        return;
      }

      const activeId = sheetsConfig?.spreadsheetId || extractSpreadsheetId(urlInput);
      if (activeId) {
        await inspectAndReadWithToken(
          activeId,
          token,
          extractSpreadsheetGid(urlInput),
          previewTab || sheetsConfig?.selectedSheetName
        );
      }
    } catch (err) {
      handleApiError(err, 'Không thể kết nối Google Sheets sau khi đăng nhập.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeedsReauth(false);
    const id = extractSpreadsheetId(urlInput);
    const gid = extractSpreadsheetGid(urlInput);
    if (!id) {
      setErrorMsg(
        'Đường dẫn hoặc ID Google Sheets chưa hợp lệ. Hãy dán link dạng https://docs.google.com/spreadsheets/d/...'
      );
      return;
    }

    if (!sheetsAccessToken) {
      const config: SheetsLinkConfig = {
        spreadsheetId: id,
        spreadsheetTitle: `Bảng tính liên kết (${id.slice(0, 8)}…)`,
        spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${id}/edit${
          gid !== null ? `#gid=${gid}` : ''
        }`,
        selectedSheetName: '',
        availableSheets: [],
        lastSyncedAtIso: '',
        lastSyncSummary:
          'Đã lưu đường dẫn bảng tính — đăng nhập Google để tải danh sách trang tính thật và đọc dữ liệu.',
      };
      await onUpdateSheetsConfig(config);
      setPreviewTab('');
      setPreviewGrid(null);
      onNotify(
        'Đã lưu liên kết Google Sheets. Nhấn "Sign in with Google" bên trên để tự động đọc trang tính và dữ liệu.'
      );
      return;
    }

    setBusyAction('inspect');
    try {
      await inspectAndReadWithToken(id, sheetsAccessToken, gid);
    } catch (err) {
      handleApiError(err, 'Không thể kết nối Google Sheets.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshSheetTabs = async () => {
    setErrorMsg(null);
    setNeedsReauth(false);
    if (!sheetsConfig || !sheetsAccessToken) {
      setNeedsReauth(true);
      setErrorMsg('Vui lòng đăng nhập Google để làm mới danh sách trang tính.');
      return;
    }

    setBusyAction('refresh-tabs');
    try {
      const meta = await fetchSpreadsheetMetadata(sheetsConfig.spreadsheetId, sheetsAccessToken);
      const nextSheet =
        previewTab && meta.sheetNames.includes(previewTab)
          ? previewTab
          : meta.sheetNames[0] || '';
      await onUpdateSheetsConfig({
        ...sheetsConfig,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        availableSheets: meta.sheetNames,
        selectedSheetName: nextSheet,
        lastSyncSummary: `Đã cập nhật danh sách ${meta.sheetNames.length} trang tính từ "${meta.title}".`,
      });
      setPreviewTab(nextSheet);
      onNotify(`Đã tải ${meta.sheetNames.length} trang tính thực tế từ "${meta.title}".`);
    } catch (err) {
      handleApiError(err, 'Không thể tải danh sách trang tính từ Google Sheets.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateNewWorkbook = async () => {
    setErrorMsg(null);
    setNeedsReauth(false);
    if (!permissions.canSyncSheets) {
      setErrorMsg('Vai trò hiện tại không có quyền tạo hoặc đồng bộ Google Sheets.');
      return;
    }
    if (!sheetsAccessToken) {
      setNeedsReauth(true);
      setErrorMsg(
        'Vui lòng đăng nhập Google bên trên để cấp quyền tạo bảng tính trên Google Sheets.'
      );
      return;
    }

    setBusyAction('create');
    try {
      const meta = await createFecSpreadsheet(
        newWorkbookTitle.trim() || 'FEC ISO 17025/GLP',
        exportPayloads,
        sheetsAccessToken
      );
      const nowIso = new Date().toISOString();
      const firstSheet = meta.sheetNames[0] || 'Quan trắc';
      const nextConfig: SheetsLinkConfig = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        selectedSheetName: firstSheet,
        availableSheets: meta.sheetNames,
        lastSyncedAtIso: nowIso,
        lastSyncSummary: `Đã khởi tạo và ghi ${logs.length} quan trắc, ${capas.length} CAPA, ${areas.length} khu vực, ${equipment.length} thiết bị, ${personnel.length} nhân sự.`,
      };
      await onUpdateSheetsConfig(nextConfig);
      setUrlInput(meta.spreadsheetUrl);
      setPreviewTab(firstSheet);
      const grid = await readSheetPreview(meta.spreadsheetId, firstSheet, sheetsAccessToken, previewLimit);
      setPreviewGrid(grid);
      onNotify(
        `Đã tạo mới bảng tính "${meta.title}" trên Google Sheets và đồng bộ 5 trang dữ liệu.`
      );
    } catch (err) {
      handleApiError(err, 'Không thể tạo bảng tính mới.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExecuteSyncOverwrite = async () => {
    setShowSyncConfirm(false);
    setErrorMsg(null);
    setNeedsReauth(false);
    if (!sheetsConfig || !sheetsAccessToken) {
      setNeedsReauth(true);
      setErrorMsg('Cần đăng nhập Google và liên kết một bảng tính trước khi đồng bộ.');
      return;
    }
    setBusyAction('sync');
    try {
      const meta = await fetchSpreadsheetMetadata(sheetsConfig.spreadsheetId, sheetsAccessToken);
      const updatedSheets = await syncPayloadsToSpreadsheet(
        meta.spreadsheetId,
        meta.sheetNames,
        exportPayloads,
        sheetsAccessToken
      );
      const nowIso = new Date().toISOString();
      const activeSheet =
        previewTab && updatedSheets.includes(previewTab)
          ? previewTab
          : updatedSheets[0] || 'Quan trắc';
      await onUpdateSheetsConfig({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        selectedSheetName: activeSheet,
        availableSheets: updatedSheets,
        lastSyncedAtIso: nowIso,
        lastSyncSummary: `Đồng bộ lúc ${nowIso.slice(11, 19)} UTC · ${logs.length} quan trắc, ${capas.length} CAPA, ${areas.length} khu vực.`,
      });
      setPreviewTab(activeSheet);
      onNotify(`Đã đồng bộ toàn bộ 5 trang tính FEC lên "${meta.title}".`);
    } catch (err) {
      handleApiError(err, 'Đồng bộ Google Sheets thất bại.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadPreview = async (sheetOverride?: string, limitOverride?: number) => {
    setErrorMsg(null);
    setNeedsReauth(false);
    if (!sheetsConfig) {
      setErrorMsg('Vui lòng liên kết một bảng tính Google Sheets trước khi đọc dữ liệu.');
      return;
    }
    if (!sheetsAccessToken) {
      setNeedsReauth(true);
      setErrorMsg('Vui lòng đăng nhập Google để cấp quyền đọc dữ liệu trực tiếp từ bảng tính.');
      return;
    }

    const requestedSheet = sheetOverride ?? previewTab ?? sheetsConfig.availableSheets[0] ?? '';
    const maxDataRows = limitOverride ?? previewLimit;

    setBusyAction('read');
    try {
      const result = await readSheetWithAutoRecovery(
        sheetsConfig.spreadsheetId,
        requestedSheet,
        sheetsAccessToken,
        {
          maxDataRows: maxDataRows > 0 ? maxDataRows : undefined,
          preferredGid: extractedGid,
        }
      );

      setPreviewGrid(result);
      setPreviewTab(result.sheetName);

      if (result.refreshedMetadata) {
        const meta = result.refreshedMetadata;
        await onUpdateSheetsConfig({
          ...sheetsConfig,
          spreadsheetTitle: meta.title,
          spreadsheetUrl: meta.spreadsheetUrl,
          availableSheets: meta.sheetNames,
          selectedSheetName: result.sheetName,
          lastSyncSummary: `Đã tự động cập nhật ${meta.sheetNames.length} trang tính và đọc "${result.sheetName}".`,
        });
      } else if (result.sheetName !== sheetsConfig.selectedSheetName) {
        await onUpdateSheetsConfig({
          ...sheetsConfig,
          selectedSheetName: result.sheetName,
        });
      }

      onNotify(
        result.headers.length === 0
          ? `Trang tính "${result.sheetName}" hiện chưa có dữ liệu.`
          : `Đã đọc ${result.totalRows} dòng dữ liệu (${result.columnCount} cột) từ trang tính "${result.sheetName}".`
      );
    } catch (err) {
      handleApiError(err, 'Không thể đọc dữ liệu từ Google Sheets.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrepareImportFromSheets = async () => {
    setErrorMsg(null);
    setNeedsReauth(false);
    if (!permissions.canSyncSheets) {
      setErrorMsg('Vai trò hiện tại không có quyền đồng bộ dữ liệu từ Google Sheets về FEC.');
      return;
    }
    if (!sheetsConfig) {
      setErrorMsg('Vui lòng liên kết một bảng tính Google Sheets trước khi đồng bộ về ứng dụng.');
      return;
    }
    if (!sheetsAccessToken) {
      setNeedsReauth(true);
      setErrorMsg(
        'Vui lòng đăng nhập Google để cấp quyền đọc toàn bộ trang tính từ bảng tính đang liên kết.'
      );
      return;
    }

    setBusyAction('import-scan');
    try {
      const { metadata, tabs } = await readAllSheetsFromSpreadsheet(
        sheetsConfig.spreadsheetId,
        sheetsAccessToken
      );
      const parsed = parseSpreadsheetToFecData(metadata.title, tabs, {
        areas,
        equipment,
        personnel,
        logs,
        capas,
        accessPolicies,
      });

      // Keep availableSheets synchronized with the live spreadsheet metadata
      await onUpdateSheetsConfig({
        ...sheetsConfig,
        spreadsheetTitle: metadata.title,
        spreadsheetUrl: metadata.spreadsheetUrl,
        availableSheets: metadata.sheetNames,
        selectedSheetName:
          previewTab && metadata.sheetNames.includes(previewTab)
            ? previewTab
            : metadata.sheetNames[0] || '',
      });

      if (parsed.matchedTabs.length === 0) {
        setErrorMsg(
          parsed.warnings[0] ||
            'Không tìm thấy trang tính nào khớp cấu trúc FEC trong bảng tính đang liên kết.'
        );
        return;
      }

      setPendingImport(parsed);
    } catch (err) {
      handleApiError(err, 'Không thể đọc toàn bộ trang tính từ Google Sheets.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmImportFromSheets = async () => {
    if (!pendingImport || !sheetsConfig) return;
    setErrorMsg(null);
    setBusyAction('import-apply');
    try {
      await onApplySheetsImport(pendingImport, importMergeMode);
      const nowIso = new Date().toISOString();
      const summary = pendingImport.matchedTabs
        .map((t) => `${t.sheetName}: ${t.parsedCount}`)
        .join(' · ');
      await onUpdateSheetsConfig({
        ...sheetsConfig,
        lastSyncedAtIso: nowIso,
        lastSyncSummary: `Đã đồng bộ từ Sheets về FEC (${nowIso.slice(11, 19)} UTC) · ${summary}`,
      });
      setPendingImport(null);
    } catch (err) {
      setPendingImport(null);
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg.includes('Missing or insufficient permissions')) {
        setErrorMsg(
          'Không thể ghi dữ liệu đồng bộ lên Cloud Firestore do quyền truy cập hoặc ràng buộc dữ liệu. Hãy thử đăng xuất/đăng nhập lại hoặc kiểm tra dữ liệu bảng tính.'
        );
      } else {
        setErrorMsg(
          rawMsg || 'Không thể áp dụng dữ liệu đồng bộ từ Google Sheets.'
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const sheetOptions = sheetsConfig?.availableSheets ?? [];
  const matchedModuleSheets = useMemo(() => {
    const map = new Map<string, string>();
    sheetOptions.forEach((name) => {
      const mod = matchSheetToFecModule(name, []);
      if (mod && !map.has(mod)) {
        map.set(mod, name);
      }
    });
    return map;
  }, [sheetOptions]);

  return (
    <div className="space-y-6">
      {/* Connection Header & Official Google Sign-In Card */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Kết nối & Đồng bộ trực tiếp Google Sheets
            </h2>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl">
            Tạo mới hoặc liên kết bảng tính Google Sheets để đọc trực tiếp mọi trang tính và đồng bộ
            5 bảng dữ liệu chuẩn hóa của FEC (Quan trắc, CAPA, Khu vực, Thiết bị, Nhân sự) với xác
            nhận trước khi ghi đè.
          </p>
        </div>

        <div className="shrink-0">
          {sheetsAccessToken ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2.5 px-3.5 py-2 bg-teal-50 border border-teal-200 rounded-md">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                <div className="text-xs">
                  <div className="font-semibold text-teal-900">Đã cấp quyền Google Sheets</div>
                  <div className="text-[11px] text-teal-700">{userEmail || 'Tài khoản Google'}</div>
                </div>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSignInAndAutoInspect(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md disabled:opacity-50"
                title="Làm mới phiên cấp quyền nếu token Google Sheets hết hạn"
              >
                <KeyRound className="w-3.5 h-3.5 text-teal-700" />
                Cấp lại quyền
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSignInAndAutoInspect(needsReauth)}
              className="inline-flex items-center gap-2.5 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-md shadow-xs text-xs font-medium text-slate-800 transition-colors disabled:opacity-50"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-4 h-4 block shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>
                {busyAction === 'auth'
                  ? 'Đang xác thực Google...'
                  : 'Sign in with Google để bật Google Sheets'}
              </span>
            </button>
          )}
        </div>
      </section>

      {errorMsg && (
        <div className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-700 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          {needsReauth && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSignInAndAutoInspect(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-md shrink-0 disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Cấp lại quyền Google Sheets
            </button>
          )}
        </div>
      )}

      {/* Two Ways to Connect: Link Existing URL or Create Standardized FEC Workbook */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-teal-700" />
              Liên kết Google Sheet có sẵn
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Dán đường dẫn Google Sheets (hỗ trợ cả dạng <span className="font-mono">/u/0/d/...</span>{' '}
              và <span className="font-mono">#gid=...</span>) hoặc Spreadsheet ID để đọc và đồng bộ.
            </p>
          </div>

          <form onSubmit={handleConnectExisting} className="space-y-3">
            <div>
              <label htmlFor="gsheet-url" className="block text-xs font-medium text-slate-700 mb-1">
                Đường dẫn Google Sheets hoặc Spreadsheet ID
              </label>
              <input
                id="gsheet-url"
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono focus:outline-none focus:border-teal-700"
              />
              {urlInput.trim().length > 0 && (
                <p className="mt-1 text-[11px] text-slate-500">
                  {extractedId ? (
                    <>
                      Mã bảng tính nhận diện:{' '}
                      <span className="font-mono font-semibold text-teal-800">{extractedId}</span>
                      {extractedGid !== null && (
                        <>
                          {' '}
                          · Tab GID:{' '}
                          <span className="font-mono font-semibold text-slate-700">
                            {extractedGid}
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    <span className="text-rose-700">Chưa nhận diện được Spreadsheet ID hợp lệ.</span>
                  )}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
              >
                <Link2 className="w-3.5 h-3.5" />
                {busyAction === 'inspect' ? 'Đang kiểm tra...' : 'Lưu & Kiểm tra liên kết'}
              </button>

              {sheetsConfig && (
                <button
                  type="button"
                  onClick={() => {
                    void onUpdateSheetsConfig(null);
                    setUrlInput('');
                    setPreviewTab('');
                    setPreviewGrid(null);
                    setErrorMsg(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-rose-700 border border-slate-200 rounded-md"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Ngắt liên kết
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-teal-700" />
              Khởi tạo mới bảng tính FEC chuẩn ISO 17025
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Tự động tạo tệp Google Sheets mới gồm 5 trang tính chuẩn hóa và nạp ngay toàn bộ dữ
              liệu hiện có từ ứng dụng FEC.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="gsheet-new-title"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Tên bảng tính Google Sheets mới
              </label>
              <input
                id="gsheet-new-title"
                type="text"
                value={newWorkbookTitle}
                onChange={(e) => setNewWorkbookTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleCreateNewWorkbook()}
              disabled={busyAction !== null || !permissions.canSyncSheets}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-md disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
              {busyAction === 'create'
                ? 'Đang tạo bảng tính...'
                : 'Tạo Google Sheet mới & Đồng bộ 5 bảng'}
            </button>
          </div>
        </section>
      </div>

      {/* Connected Spreadsheet Operations Bar */}
      {sheetsConfig && (
        <section className="bg-white border border-teal-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1 min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-700">
                Bảng tính đang liên kết
              </div>
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                {sheetsConfig.spreadsheetTitle}
              </h3>
              <p className="text-xs text-slate-500">
                {sheetsConfig.lastSyncSummary || 'Sẵn sàng đọc và đồng bộ dữ liệu FEC.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={sheetsConfig.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-teal-700 rounded-md"
              >
                Mở trên Google Sheets
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <button
                type="button"
                onClick={() => void handlePrepareImportFromSheets()}
                disabled={busyAction !== null || !permissions.canSyncSheets}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-md disabled:opacity-50"
              >
                <ArrowDownToLine
                  className={`w-3.5 h-3.5 text-teal-700 ${
                    busyAction === 'import-scan' ? 'animate-bounce' : ''
                  }`}
                />
                {busyAction === 'import-scan'
                  ? 'Đang quét tất cả trang tính...'
                  : 'Đồng bộ từ Sheets về FEC'}
              </button>

              <button
                type="button"
                onClick={() => setShowSyncConfirm(true)}
                disabled={busyAction !== null || !permissions.canSyncSheets}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'sync' ? 'animate-spin' : ''}`} />
                {busyAction === 'sync' ? 'Đang đồng bộ...' : 'Đồng bộ FEC lên Sheets'}
              </button>
            </div>
          </div>

          {/* Read Preview Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="gsheet-preview-tab" className="text-xs font-medium text-slate-700">
                Trang tính cần đọc:
              </label>
              <select
                id="gsheet-preview-tab"
                value={previewTab}
                onChange={(e) => {
                  const nextSheet = e.target.value;
                  setPreviewTab(nextSheet);
                  if (sheetsAccessToken && nextSheet) {
                    void handleLoadPreview(nextSheet);
                  }
                }}
                disabled={sheetOptions.length === 0}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 disabled:bg-slate-50 disabled:text-slate-400"
              >
                {sheetOptions.length === 0 ? (
                  <option value="">Tự động phát hiện trang tính đầu tiên</option>
                ) : (
                  sheetOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))
                )}
              </select>

              <label htmlFor="gsheet-preview-limit" className="text-xs font-medium text-slate-600">
                Số dòng:
              </label>
              <select
                id="gsheet-preview-limit"
                value={previewLimit}
                onChange={(e) => {
                  const nextLimit = Number(e.target.value);
                  setPreviewLimit(nextLimit);
                  if (previewGrid && sheetsAccessToken) {
                    void handleLoadPreview(previewGrid.sheetName, nextLimit);
                  }
                }}
                className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              >
                <option value={20}>20 dòng</option>
                <option value={50}>50 dòng</option>
                <option value={100}>100 dòng</option>
                <option value={0}>Tất cả</option>
              </select>

              <button
                type="button"
                onClick={() => void handleRefreshSheetTabs()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md disabled:opacity-50"
                title="Tải lại danh sách tên trang tính mới nhất từ Google Sheets"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-teal-700 ${
                    busyAction === 'refresh-tabs' ? 'animate-spin' : ''
                  }`}
                />
                Làm mới trang tính
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {previewGrid && previewGrid.headers.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadPreviewCsv(previewGrid)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md"
                >
                  <Download className="w-3.5 h-3.5 text-teal-700" />
                  Tải CSV trang này
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleLoadPreview()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-md disabled:opacity-50"
              >
                <Table2 className="w-3.5 h-3.5 text-teal-700" />
                {busyAction === 'read' ? 'Đang đọc dữ liệu...' : 'Đọc dữ liệu từ Sheets'}
              </button>
            </div>
          </div>

          {/* Read Preview Result (Normalized Grid or Explicit Empty State) */}
          {previewGrid && previewGrid.headers.length === 0 && (
            <div className="px-4 py-5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600 text-center">
              Trang tính <strong className="font-mono text-slate-800">{previewGrid.sheetName}</strong>{' '}
              hiện chưa có dữ liệu (0 dòng). Hãy chọn trang tính khác hoặc nhấn{' '}
              <strong>Đồng bộ FEC lên Sheets</strong> để nạp dữ liệu.
            </div>
          )}

          {previewGrid && previewGrid.headers.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  Trang tính:{' '}
                  <strong className="font-mono text-teal-800">{previewGrid.sheetName}</strong> ·
                  Hiển thị <strong className="font-mono text-slate-800">{previewGrid.rows.length}</strong>{' '}
                  / <strong className="font-mono text-slate-800">{previewGrid.totalRows}</strong> dòng
                  dữ liệu · <strong className="font-mono text-slate-800">{previewGrid.columnCount}</strong>{' '}
                  cột
                </span>
              </div>
              <div className="overflow-x-auto max-h-[420px] border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                    <tr>
                      <th className="px-2.5 py-2 font-mono text-[11px] font-semibold text-slate-400 border-r border-slate-200 w-10 text-right">
                        #
                      </th>
                      {previewGrid.headers.map((cell, idx) => (
                        <th
                          key={idx}
                          className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap"
                        >
                          {cell}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewGrid.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={previewGrid.columnCount + 1}
                          className="px-3 py-4 text-center text-slate-500"
                        >
                          Trang tính chỉ có dòng tiêu đề, chưa có dòng dữ liệu bên dưới.
                        </td>
                      </tr>
                    ) : (
                      previewGrid.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          <td className="px-2.5 py-2 font-mono text-[11px] text-slate-400 border-r border-slate-100 text-right tabular-nums">
                            {rIdx + 2}
                          </td>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-2 text-slate-700 whitespace-nowrap">
                              {cell !== '' ? cell : '—'}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Mapping Table Linking Google Sheets Tabs Back to Live FEC Modules */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Cấu trúc 5 trang tính liên kết trực tiếp với ứng dụng FEC
            </h3>
            <p className="text-xs text-slate-500">
              Mỗi trang tính tương ứng 1-1 với một phân hệ dữ liệu chuẩn hóa trong ứng dụng.
            </p>
          </div>
          <button
            type="button"
            onClick={() => (onBackToBackup ? onBackToBackup() : onNavigate('backup'))}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
          >
            {onBackToBackup ? 'Quay lại Sao lưu & Xuất bản' : 'Đi tới Sao lưu & Xuất bản'}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Tên Sheet</th>
                <th className="py-2 px-3 font-medium">Dữ liệu ứng dụng liên kết</th>
                <th className="py-2 px-3 font-medium">Biểu mẫu / Tham chiếu</th>
                <th className="py-2 px-3 font-medium text-right">Số dòng hiện có</th>
                <th className="py-2 pl-3 font-medium text-right">Đi tới ứng dụng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {linkedModuleRows.map((row) => {
                const matchedTabName = matchedModuleSheets.get(row.moduleKey);
                return (
                  <tr key={row.moduleKey} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-semibold text-teal-800 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span>{row.sheetName}</span>
                        {sheetsConfig && sheetOptions.length > 0 && (
                          <span
                            className={`text-[10px] font-sans font-medium px-1.5 py-0.5 rounded border ${
                              matchedTabName
                                ? 'bg-teal-50 text-teal-800 border-teal-200'
                                : 'bg-slate-50 text-slate-500 border-slate-200'
                            }`}
                          >
                            {matchedTabName ? `Khớp: ${matchedTabName}` : 'Chưa có trên Sheets'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-800 font-medium">{row.label}</td>
                    <td className="py-2.5 px-3 text-slate-500">{row.formRef}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {row.count}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigate(row.targetTab)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded"
                      >
                        Mở phân hệ
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mandatory Explicit Confirmation Modal Before Overwriting User Google Sheet */}
      {showSyncConfirm && sheetsConfig && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gsheet-sync-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3
                  id="gsheet-sync-confirm-title"
                  className="text-sm font-semibold text-slate-900"
                >
                  Xác nhận ghi đè dữ liệu lên Google Sheets?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Hệ thống sẽ làm mới và ghi đè nội dung 5 trang tính (
                  <span className="font-semibold text-slate-800">Quan trắc, CAPA, Khu vực, Thiết bị, Nhân sự</span>)
                  trong bảng tính <strong>{sheetsConfig.spreadsheetTitle}</strong> bằng dữ liệu hiện
                  tại của FEC:
                </p>
              </div>
            </div>

            <ul className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1">
              <li>• <strong className="text-teal-800">Quan trắc</strong>: {logs.length} bản ghi</li>
              <li>• <strong className="text-teal-800">CAPA</strong>: {capas.length} phiếu</li>
              <li>• <strong className="text-teal-800">Khu vực</strong>: {areas.length} khu vực</li>
              <li>• <strong className="text-teal-800">Thiết bị</strong>: {equipment.length} thiết bị</li>
              <li>• <strong className="text-teal-800">Nhân sự</strong>: {personnel.length} nhân sự</li>
            </ul>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSyncConfirm(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleExecuteSyncOverwrite()}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
              >
                Xác nhận ghi đè & đồng bộ
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Confirmation Modal Before Importing All Matched Fields From Linked Google Sheet Into FEC */}
      {pendingImport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gsheet-import-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <ArrowDownToLine className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3
                  id="gsheet-import-confirm-title"
                  className="text-sm font-semibold text-slate-900"
                >
                  Xác nhận đồng bộ tất cả các trường từ Google Sheets về FEC
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Đã quét bảng tính <strong>{pendingImport.spreadsheetTitle}</strong> và phát hiện{' '}
                  <strong>{pendingImport.matchedTabs.length}</strong> trang tính khớp cấu trúc FEC:
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-md divide-y divide-slate-200 text-xs">
              {pendingImport.matchedTabs.map((tab) => (
                <div
                  key={tab.moduleKey}
                  className="px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{tab.moduleLabel}</div>
                    <div className="text-[11px] text-slate-500">
                      Nguồn trang tính: <span className="font-mono">{tab.sheetName}</span>
                      {tab.skippedRows > 0 && ` · Bỏ qua ${tab.skippedRows} dòng trống`}
                    </div>
                  </div>
                  <span className="font-mono font-semibold text-teal-800 shrink-0 tabular-nums">
                    {tab.parsedCount} bản ghi
                  </span>
                </div>
              ))}
            </div>

            {pendingImport.unmatchedSheets.length > 0 && (
              <p className="text-[11px] text-slate-500">
                Trang tính không liên kết (sẽ giữ nguyên, bỏ qua):{' '}
                <span className="font-mono">{pendingImport.unmatchedSheets.join(', ')}</span>
              </p>
            )}

            <fieldset className="space-y-2 border border-slate-200 rounded-md p-3">
              <legend className="text-[11px] font-semibold text-slate-700 px-1">
                Chế độ đồng bộ dữ liệu về ứng dụng FEC
              </legend>
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="sheets-import-mode"
                  value="merge"
                  checked={importMergeMode === 'merge'}
                  onChange={() => setImportMergeMode('merge')}
                  className="mt-0.5 accent-teal-700"
                />
                <span>
                  <strong>Gộp & cập nhật theo mã (Khuyên dùng)</strong> — cập nhật bản ghi trùng mã
                  và thêm mới bản ghi từ Google Sheets, không xóa dữ liệu cũ chưa có trên Sheets.
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="sheets-import-mode"
                  value="replace"
                  checked={importMergeMode === 'replace'}
                  onChange={() => setImportMergeMode('replace')}
                  className="mt-0.5 accent-teal-700"
                />
                <span>
                  <strong>Thay thế toàn bộ bảng trùng khớp</strong> — ghi đè hoàn toàn các phân hệ
                  tìm thấy bằng đúng nội dung trên Google Sheets.
                </span>
              </label>
            </fieldset>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busyAction === 'import-apply'}
                onClick={() => setPendingImport(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busyAction === 'import-apply'}
                onClick={() => void handleConfirmImportFromSheets()}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
              >
                {busyAction === 'import-apply'
                  ? 'Đang đồng bộ về FEC...'
                  : 'Xác nhận đồng bộ về FEC'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

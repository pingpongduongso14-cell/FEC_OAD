import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Plus,
  RefreshCw,
  Table2,
  Unlink,
} from 'lucide-react';
import {
  buildSheetsExportPayloads,
  extractSpreadsheetId,
} from '../domain/governanceData';
import {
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
  readSheetPreview,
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
  permissions: EffectivePermissions;
  onSignInGoogle: () => Promise<unknown>;
  onUpdateSheetsConfig: (config: SheetsLinkConfig | null) => Promise<void>;
  onNavigate: (tab: AppTab) => void;
  onNotify: (msg: string) => void;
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
  permissions,
  onSignInGoogle,
  onUpdateSheetsConfig,
  onNavigate,
  onNotify,
}: GoogleSheetsViewProps) {
  const [urlInput, setUrlInput] = useState(sheetsConfig?.spreadsheetUrl || '');
  const [newWorkbookTitle, setNewWorkbookTitle] = useState(
    `FEC — Kiểm soát Điều kiện Tiện nghi ISO 17025 (${new Date().toISOString().slice(0, 7)})`
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [previewTab, setPreviewTab] = useState<string>(
    sheetsConfig?.selectedSheetName || ''
  );
  const [showSyncConfirm, setShowSyncConfirm] = useState(false);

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

  const linkedModuleRows: {
    sheetName: string;
    label: string;
    count: number;
    targetTab: AppTab;
    formRef: string;
  }[] = [
    {
      sheetName: 'Quan_Trac',
      label: 'Sổ quan trắc điều kiện tiện nghi',
      count: logs.length,
      targetTab: 'monitoring',
      formRef: 'BM-VS-001/0 · BHVS 001/1-3 · BHHH 001/1',
    },
    {
      sheetName: 'CAPA',
      label: 'Phiếu cảnh báo & khắc phục vượt ngưỡng',
      count: capas.length,
      targetTab: 'capa',
      formRef: 'ISO/IEC 17025 §7.10 & §8.7',
    },
    {
      sheetName: 'Khu_Vuc',
      label: 'Danh mục Khu vực & 4 Labo (VSCĐ · SHPT · HCCĐ · PTTP)',
      count: areas.length,
      targetTab: 'catalog',
      formRef: 'Master Data Khu vực',
    },
    {
      sheetName: 'Thiet_Bi',
      label: 'Danh mục Thiết bị đo & Hạn hiệu chuẩn',
      count: equipment.length,
      targetTab: 'catalog',
      formRef: 'ISO/IEC 17025 §6.4',
    },
    {
      sheetName: 'Nhan_Su',
      label: 'Danh mục Nhân sự phòng thử nghiệm',
      count: personnel.length,
      targetTab: 'catalog',
      formRef: 'ISO/IEC 17025 §6.2',
    },
  ];

  const handleConnectExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const id = extractSpreadsheetId(urlInput);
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
        spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${id}/edit`,
        selectedSheetName: 'Quan_Trac',
        availableSheets: exportPayloads.map((p) => p.sheetName),
        lastSyncedAtIso: '',
        lastSyncSummary:
          'Đã lưu đường dẫn bảng tính — đăng nhập Google để kiểm tra trang tính và đồng bộ.',
      };
      await onUpdateSheetsConfig(config);
      setPreviewTab('Quan_Trac');
      onNotify(
        'Đã lưu liên kết bảng tính Google Sheets. Đăng nhập Google để đọc/đồng bộ dữ liệu trực tiếp.'
      );
      return;
    }

    setBusyAction('inspect');
    try {
      const meta = await fetchSpreadsheetMetadata(id, sheetsAccessToken);
      const firstSheet = meta.sheetNames[0] || 'Quan_Trac';
      const nextConfig: SheetsLinkConfig = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        selectedSheetName: firstSheet,
        availableSheets: meta.sheetNames,
        lastSyncedAtIso: sheetsConfig?.lastSyncedAtIso || '',
        lastSyncSummary: `Đã kết nối thành công (${meta.sheetNames.length} trang tính).`,
      };
      await onUpdateSheetsConfig(nextConfig);
      setPreviewTab(firstSheet);
      setUrlInput(meta.spreadsheetUrl);
      onNotify(`Đã liên kết bảng tính "${meta.title}" với FEC.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể kết nối Google Sheets.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateNewWorkbook = async () => {
    setErrorMsg(null);
    if (!permissions.canSyncSheets) {
      setErrorMsg('Vai trò hiện tại không có quyền tạo hoặc đồng bộ Google Sheets.');
      return;
    }
    if (!sheetsAccessToken) {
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
      const nextConfig: SheetsLinkConfig = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        selectedSheetName: meta.sheetNames[0] || 'Quan_Trac',
        availableSheets: meta.sheetNames,
        lastSyncedAtIso: nowIso,
        lastSyncSummary: `Đã khởi tạo và ghi ${logs.length} quan trắc, ${capas.length} CAPA, ${areas.length} khu vực, ${equipment.length} thiết bị, ${personnel.length} nhân sự.`,
      };
      await onUpdateSheetsConfig(nextConfig);
      setUrlInput(meta.spreadsheetUrl);
      setPreviewTab(nextConfig.selectedSheetName);
      onNotify(
        `Đã tạo mới bảng tính "${meta.title}" trên Google Sheets và đồng bộ 5 trang dữ liệu.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo bảng tính mới.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExecuteSyncOverwrite = async () => {
    setShowSyncConfirm(false);
    setErrorMsg(null);
    if (!sheetsConfig || !sheetsAccessToken) {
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
      await onUpdateSheetsConfig({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        selectedSheetName: previewTab || updatedSheets[0] || 'Quan_Trac',
        availableSheets: updatedSheets,
        lastSyncedAtIso: nowIso,
        lastSyncSummary: `Đồng bộ lúc ${nowIso.slice(11, 19)} UTC · ${logs.length} quan trắc, ${capas.length} CAPA, ${areas.length} khu vực.`,
      });
      onNotify(`Đã đồng bộ toàn bộ 5 trang tính FEC lên "${meta.title}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đồng bộ Google Sheets thất bại.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadPreview = async () => {
    setErrorMsg(null);
    if (!sheetsConfig || !sheetsAccessToken) {
      setErrorMsg('Vui lòng đăng nhập Google để đọc dữ liệu trực tiếp từ bảng tính.');
      return;
    }
    const targetSheet = previewTab || sheetsConfig.availableSheets[0];
    if (!targetSheet) {
      setErrorMsg('Vui lòng chọn một trang tính để xem trước.');
      return;
    }
    setBusyAction('read');
    try {
      const rows = await readSheetPreview(
        sheetsConfig.spreadsheetId,
        targetSheet,
        sheetsAccessToken,
        20
      );
      setPreviewRows(rows);
      onNotify(`Đã tải ${rows.length} dòng từ trang tính "${targetSheet}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đọc dữ liệu từ Google Sheets.');
    } finally {
      setBusyAction(null);
    }
  };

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
            Tạo mới hoặc liên kết bảng tính Google Sheets để đồng bộ tự động 5 bảng dữ liệu chuẩn hóa
            của FEC (Quan trắc, CAPA, Khu vực, Thiết bị, Nhân sự) với xác nhận trước khi ghi đè.
          </p>
        </div>

        <div className="shrink-0">
          {sheetsAccessToken ? (
            <div className="flex items-center gap-2.5 px-3.5 py-2 bg-teal-50 border border-teal-200 rounded-md">
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
              <div className="text-xs">
                <div className="font-semibold text-teal-900">Đã cấp quyền Google Sheets</div>
                <div className="text-[11px] text-teal-700">{userEmail || 'Tài khoản Google'}</div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="inline-flex items-center gap-2.5 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-md shadow-xs text-xs font-medium text-slate-800 transition-colors"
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
              <span>Sign in with Google để bật Google Sheets</span>
            </button>
          )}
        </div>
      </section>

      {errorMsg && (
        <div className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-700" />
          <span>{errorMsg}</span>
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
              Dán đường dẫn Google Sheets hoặc mã Spreadsheet ID của phòng thử nghiệm để liên kết và
              đồng bộ hai chiều.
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
                    setPreviewRows([]);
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
                {sheetsConfig.lastSyncSummary || 'Sẵn sàng đồng bộ dữ liệu FEC.'}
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="gsheet-preview-tab" className="text-xs font-medium text-slate-700">
                Xem trước trang tính:
              </label>
              <select
                id="gsheet-preview-tab"
                value={previewTab}
                onChange={(e) => setPreviewTab(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              >
                {(sheetsConfig.availableSheets.length > 0
                  ? sheetsConfig.availableSheets
                  : exportPayloads.map((p) => p.sheetName)
                ).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => void handleLoadPreview()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md"
            >
              <Table2 className="w-3.5 h-3.5" />
              {busyAction === 'read' ? 'Đang đọc dữ liệu...' : 'Đọc dữ liệu từ Sheets'}
            </button>
          </div>

          {previewRows.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {previewRows[0].map((cell, idx) => (
                      <th
                        key={idx}
                        className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap"
                      >
                        {cell || `Cột ${idx + 1}`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewRows.slice(1).map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50">
                      {previewRows[0].map((_, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-slate-700 whitespace-nowrap">
                          {row[cIdx] || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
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
            onClick={() => onNavigate('backup')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
          >
            Đi tới Sao lưu & Xuất bản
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
              {linkedModuleRows.map((row) => (
                <tr key={row.sheetName} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-mono font-semibold text-teal-800 whitespace-nowrap">
                    {row.sheetName}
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
              ))}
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
                  <span className="font-mono">Quan_Trac, CAPA, Khu_Vuc, Thiet_Bi, Nhan_Su</span>)
                  trong bảng tính <strong>{sheetsConfig.spreadsheetTitle}</strong> bằng dữ liệu hiện
                  tại của FEC:
                </p>
              </div>
            </div>

            <ul className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1 font-mono">
              <li>• Quan_Trac: {logs.length} bản ghi</li>
              <li>• CAPA: {capas.length} phiếu</li>
              <li>• Khu_Vuc: {areas.length} khu vực</li>
              <li>• Thiet_Bi: {equipment.length} thiết bị</li>
              <li>• Nhan_Su: {personnel.length} nhân sự</li>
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
    </div>
  );
}

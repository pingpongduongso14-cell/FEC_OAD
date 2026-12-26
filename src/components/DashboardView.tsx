import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardPlus,
  FlaskConical,
  Microscope,
  ShieldAlert,
} from 'lucide-react';
import { resolveAreaLaboCode, sortAreasByCodeAsc } from '../domain/catalogData';
import {
  ACTIVE_MONITORING_CATEGORIES,
  CATEGORY_LABELS,
  computeComplianceSummary,
  LAB_AREAS,
} from '../domain/isoRules';
import { CapaTicket, LabAreaConfig, MonitoringCategory, MonitoringLog } from '../domain/types';
import { TempRhTrendChart } from './TempRhTrendChart';

interface DashboardViewProps {
  logs: MonitoringLog[];
  capas: CapaTicket[];
  areas?: LabAreaConfig[];
  onNavigate: (
    tab: 'dashboard' | 'monitoring' | 'capa' | 'reports' | 'catalog' | 'sop',
    options?: { category?: MonitoringCategory; areaId?: string; capaId?: string }
  ) => void;
}

export function DashboardView({ logs, capas, areas = LAB_AREAS, onNavigate }: DashboardViewProps) {
  const summary = useMemo(() => computeComplianceSummary(logs, capas), [logs, capas]);

  const openCapasList = useMemo(
    () => capas.filter((c) => c.status !== 'closed'),
    [capas]
  );

  const areaById = useMemo(() => {
    const map = new Map<string, LabAreaConfig>();
    for (const area of areas) {
      map.set(area.id, area);
    }
    return map;
  }, [areas]);

  const latestByArea = useMemo(() => {
    const map = new Map<string, MonitoringLog>();
    for (const log of logs) {
      if (!map.has(log.areaId)) {
        map.set(log.areaId, log);
      }
    }
    return map;
  }, [logs]);

  const microAreas = useMemo(
    () => sortAreasByCodeAsc(areas.filter((a) => a.labType === 'micro')),
    [areas]
  );
  const chemAreas = useMemo(
    () => sortAreasByCodeAsc(areas.filter((a) => a.labType === 'chem')),
    [areas]
  );

  return (
    <div className="space-y-8">
      {/* Active Exceedance Alert Strip */}
      {openCapasList.length > 0 && (
        <section
          aria-label="Cảnh báo vượt ngưỡng đang mở"
          className="bg-rose-50 border border-rose-200 rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-rose-900">
                Phát hiện {openCapasList.length} sự cố vượt ngưỡng cần khắc phục (CAPA ISO 17025 §7.10)
              </h2>
              <p className="text-sm text-rose-800 mt-1">
                Ưu tiên gần nhất: <span className="font-medium">{openCapasList[0].areaName}</span> —{' '}
                {openCapasList[0].deviationSummary}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('capa', { capaId: openCapasList[0].id })}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            Xử lý khắc phục ngay
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* 4-Column Precision KPI Strip */}
      <section aria-label="Chỉ số tuân thủ điều kiện tiện nghi" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Tổng số lượt kiểm soát</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-slate-900 tabular-nums" data-testid="kpi-total-logs">
              {summary.totalRecords}
            </span>
            <span className="text-xs font-mono text-slate-400">LƯỢT ĐO</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Sinh học: <span className="font-mono tabular-nums text-slate-700">{summary.microTotal}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Hóa học: <span className="font-mono tabular-nums text-slate-700">{summary.chemTotal}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Tỷ lệ tuân thủ</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-emerald-700 tabular-nums">
              {summary.complianceRate.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-slate-400">% ĐẠT</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Sinh học: <span className="font-mono tabular-nums text-slate-700">{summary.microPassRate}%</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Hóa học: <span className="font-mono tabular-nums text-slate-700">{summary.chemPassRate}%</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Lượt đo vượt ngưỡng</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-rose-700 tabular-nums" data-testid="kpi-fail-logs">
              {summary.failRecords}
            </span>
            <span className="text-xs font-mono text-slate-400">KHÔNG ĐẠT</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Đạt chuẩn: <span className="font-mono tabular-nums text-emerald-700">{summary.passRecords}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Tự động mở CAPA: <span className="font-mono tabular-nums text-slate-700">100%</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Phiếu khắc phục (CAPA)</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-amber-700 tabular-nums" data-testid="kpi-open-capas">
              {summary.openCapas}
            </span>
            <span className="text-xs font-mono text-slate-400">ĐANG MỞ</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Khẩn cấp: <span className="font-mono tabular-nums text-rose-700">{summary.criticalOpenCapas}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Đã đóng: <span className="font-mono tabular-nums text-emerald-700">{summary.closedCapas}</span>
          </div>
        </div>
      </section>

      {/* Environmental Trend Chart + Category Compliance Breakdown */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <TempRhTrendChart
          logs={logs}
          areas={areas}
          onRecordTempRh={(opts) => onNavigate('monitoring', opts)}
        />

        {/* Compliance by SOP Category */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Tuân thủ theo hạng mục kiểm soát</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tổng hợp theo HDVS 001 (LBH: 08) &amp; ISO/IEC 17025
            </p>
            <div className="mt-5 space-y-4">
              {ACTIVE_MONITORING_CATEGORIES.map((cat) => {
                const stats = summary.byCategory[cat];
                return (
                  <div key={cat} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => onNavigate('monitoring', { category: cat })}
                        className="font-medium text-slate-800 hover:text-teal-700 text-left transition-colors"
                      >
                        {CATEGORY_LABELS[cat]}
                      </button>
                      <span className="font-mono tabular-nums text-slate-700">
                        {stats.pass}/{stats.total} ({stats.rate.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-sm overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          stats.fail > 0 ? 'bg-amber-600' : 'bg-teal-700'
                        }`}
                        style={{ width: `${stats.total === 0 ? 0 : stats.rate}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-500">Tra cứu nhanh mức chấp nhận</span>
            <button
              type="button"
              onClick={() => onNavigate('sop')}
              className="text-xs font-medium text-teal-700 hover:text-teal-900 inline-flex items-center gap-1"
            >
              Xem lưu đồ HDVS 001
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Dual-Field Laboratory Area Status Matrix */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Microbiology Lab Matrix */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Microscope className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Lab Sinh</h2>
                <p className="text-xs text-slate-500">Mã TL: HDVS 001 - LBH: 08 · BHVS 001/1-3</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('monitoring', { category: 'temp_rh' })}
              className="text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
            >
              Ghi nhận
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {microAreas.map((area) => {
              const latest = latestByArea.get(area.id);
              return (
                <div
                  key={area.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{area.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono text-slate-600">{area.code}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums truncate">
                        {latest ? latest.summaryText : 'Chưa có lượt đo trong kỳ'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {latest ? (
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${
                          latest.status === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {latest.status === 'pass' ? '● Đạt' : '✖ Vượt ngưỡng'}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 whitespace-nowrap">— Chưa đo</span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate('monitoring', {
                          category: area.categories[0],
                          areaId: area.id,
                        })
                      }
                      aria-label={`Ghi nhận đo cho ${area.name}`}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:border-teal-600 hover:text-teal-800 transition-colors whitespace-nowrap"
                    >
                      Đo mới
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chemistry Lab Matrix */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <FlaskConical className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Lab Hóa</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate('monitoring', {
                  category: 'temp_rh',
                  areaId: chemAreas[0]?.id,
                })
              }
              className="text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
            >
              Ghi nhận
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {chemAreas.map((area) => {
              const latest = latestByArea.get(area.id);
              return (
                <div
                  key={area.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{area.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono text-slate-600">{area.code}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums truncate">
                        {latest ? latest.summaryText : 'Chưa có lượt đo trong kỳ'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {latest ? (
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${
                          latest.status === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {latest.status === 'pass' ? '● Đạt' : '✖ Vượt ngưỡng'}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 whitespace-nowrap">— Chưa đo</span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate('monitoring', {
                          category: area.categories.find((c) => c !== 'chem_comfort') || 'temp_rh',
                          areaId: area.id,
                        })
                      }
                      aria-label={`Ghi nhận đo cho ${area.name}`}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:border-teal-600 hover:text-teal-800 transition-colors whitespace-nowrap"
                    >
                      Đo mới
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recent Monitoring Records Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Nhật ký kiểm soát gần đây</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              6 bản ghi mới nhất từ cả hai lĩnh vực Sinh học và Hóa học
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('monitoring')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
          >
            <ClipboardPlus className="w-3.5 h-3.5" />
            Mở sổ theo dõi đầy đủ
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 whitespace-nowrap">Thời điểm</th>
                <th className="py-3 px-4 whitespace-nowrap">Labo</th>
                <th className="py-3 px-4">Khu vực kiểm soát</th>
                <th className="py-3 px-4">Kết quả thực đo</th>
                <th className="py-3 px-4 whitespace-nowrap">Đánh giá</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Khắc phục</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {logs.slice(0, 6).map((log) => {
                const matchedArea = areaById.get(log.areaId);
                const laboName = matchedArea
                  ? resolveAreaLaboCode(matchedArea)
                  : log.labType === 'chem'
                    ? 'HCCĐ'
                    : 'VSCĐ';
                return (
                <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {log.recordedAt.replace('T', ' ').slice(0, 16)}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-slate-800 whitespace-nowrap">
                    {laboName}
                  </td>
                  <td className="py-3 px-4 text-slate-900 font-medium">{log.areaName}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                    {log.summaryText}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                    {log.status === 'pass' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Đạt
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-700">
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        Không đạt
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {log.capaId ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('capa', { capaId: log.capaId })}
                        className="text-xs font-mono font-medium text-rose-700 hover:underline"
                      >
                        {log.capaId}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

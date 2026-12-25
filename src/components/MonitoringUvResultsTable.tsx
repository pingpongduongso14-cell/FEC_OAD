import React from 'react';
import { CustomUvLimits, SamplingLocationKind } from '../domain/types';
import {
  evaluateUvPointEntry,
  formatShortLocationLabel,
  UvPointEntry,
} from '../domain/monitoringSync';
import { parseSurfaceLocationEntry } from '../domain/catalogData';

export interface MonitoringUvRowItem {
  label: string;
  kind: SamplingLocationKind;
}

interface MonitoringUvResultsTableProps {
  title: string;
  accent: 'teal' | 'slate';
  testIdKey: 'control' | 'bsc';
  items: MonitoringUvRowItem[];
  entries: Record<string, UvPointEntry>;
  limits: CustomUvLimits;
  emptyMessage: string;
  onChangeEntry: (label: string, patch: Partial<UvPointEntry>) => void;
  onJumpToConfig?: () => void;
  readOnly?: boolean;
}

export const MonitoringUvResultsTable: React.FC<MonitoringUvResultsTableProps> = ({
  title,
  accent,
  testIdKey,
  items,
  entries,
  limits,
  emptyMessage,
  onChangeEntry,
  onJumpToConfig,
  readOnly = false,
}) => {
  const isTeal = accent === 'teal';
  const cardBorderClass = isTeal ? 'border-teal-200/90' : 'border-slate-200';
  const headerBgClass = isTeal
    ? 'bg-teal-50/60 border-teal-200/80'
    : 'bg-slate-50 border-slate-200';
  const titleTextClass = isTeal ? 'text-teal-950' : 'text-slate-800';
  const barBgClass = isTeal ? 'bg-teal-600' : 'bg-slate-500';
  const minReductionPct = limits.minReductionPct ?? 80;
  const maxLampHours =
    limits.maxLampHours !== undefined && limits.maxLampHours !== null ? limits.maxLampHours : null;

  const evaluatedRows = items.map((item) =>
    evaluateUvPointEntry(item.label, item.kind, entries[item.label], limits)
  );
  const passCount = evaluatedRows.filter((r) => r.status === 'pass').length;
  const failCount = evaluatedRows.filter((r) => r.status === 'fail').length;
  const emptyCount = evaluatedRows.filter((r) => r.status === 'empty').length;

  const renderHeader = () => (
    <div
      className={`px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${headerBgClass}`}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className={`w-1.5 h-4 rounded-full shrink-0 ${barBgClass}`} aria-hidden="true" />
          <span className={`text-xs font-semibold ${titleTextClass}`}>{title}</span>
        </div>
        {onJumpToConfig && !readOnly && (
          <button
            type="button"
            data-testid={`uv-config-link-${testIdKey}`}
            onClick={onJumpToConfig}
            className="text-[11px] font-medium text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
          >
            Chỉnh ở mục 1
          </button>
        )}
      </div>
      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 tabular-nums whitespace-nowrap">
        <span>
          YC ≥ {minReductionPct}%
          {maxLampHours !== null && maxLampHours > 0 ? ` · ≤ ${maxLampHours}h` : ''}
        </span>
        {items.length > 0 && (
          <span>
            · {items.length} {testIdKey === 'bsc' ? 'tủ' : 'khu vực'}
            {failCount > 0 ? ` (${failCount} lỗi)` : emptyCount === 0 && passCount > 0 ? ' (đạt)' : ''}
          </span>
        )}
      </div>
    </div>
  );

  if (items.length === 0) {
    return (
      <div
        data-testid={`uv-results-table-${testIdKey}`}
        className={`rounded-md border overflow-hidden bg-white ${cardBorderClass}`}
      >
        {renderHeader()}
        <div className="px-3.5 py-3 text-xs text-slate-400 italic">{emptyMessage}</div>
      </div>
    );
  }

  return (
    <div
      data-testid={`uv-results-table-${testIdKey}`}
      className={`rounded-md border overflow-hidden bg-white ${cardBorderClass}`}
    >
      {renderHeader()}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-medium text-slate-500">
              <th className="py-2 px-2.5 whitespace-nowrap min-w-[150px]">
                {testIdKey === 'bsc' ? 'Mã Tủ ATSH' : 'Khu vực kiểm tra'}
              </th>
              <th className="py-2 px-1.5 whitespace-nowrap text-center">Giờ đèn (h)</th>
              <th className="py-2 px-1.5 whitespace-nowrap text-center">Đ/C A1</th>
              <th className="py-2 px-1.5 whitespace-nowrap text-center">Đ/C A2</th>
              <th className="py-2 px-1.5 whitespace-nowrap text-center">TB (A)</th>
              <th className="py-2 px-1.5 whitespace-nowrap text-center">UV B1</th>
              <th className="py-2 px-1.5 whitespace-nowrap text-center">UV B2</th>
              <th className="py-2 px-1.5 whitespace-nowrap text-center">TB (B)</th>
              <th className="py-2 px-2 whitespace-nowrap text-center">Hiệu suất</th>
              <th className="py-2 px-2.5 whitespace-nowrap text-right sticky right-0 bg-slate-50 border-l border-slate-200/70">
                Đánh giá
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, idx) => {
              const entry = entries[item.label] || { a1: '', a2: '', b1: '', b2: '', hours: '' };
              const evalRow = evaluatedRows[idx];
              const parsedLoc =
                item.kind === 'bsc'
                  ? { code: formatShortLocationLabel(item.label), note: '' }
                  : parseSurfaceLocationEntry(item.label, idx);
              const code = parsedLoc.code;
              const note = parsedLoc.note;
              const hoursExceeded =
                maxLampHours !== null &&
                maxLampHours > 0 &&
                entry.hours.trim() !== '' &&
                Number(entry.hours) > maxLampHours;
              const reductionFailed =
                evalRow.status !== 'empty' &&
                (evalRow.meanA <= 0 || evalRow.reductionPct < minReductionPct);

              const numInputCls = (err = false, widthCls = 'w-[62px]') =>
                `${widthCls} px-1.5 py-1 text-xs text-center font-mono tabular-nums bg-white border rounded-md focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                  err
                    ? 'border-rose-400 text-rose-800 bg-rose-50/40 focus:ring-rose-500/30 focus:border-rose-600'
                    : 'border-slate-300 focus:ring-teal-600/30 focus:border-teal-700'
                }`;

              return (
                <tr
                  key={item.label}
                  data-testid={`uv-result-row-${testIdKey}-${idx}`}
                  className="group hover:bg-slate-50/40"
                >
                  <td className="py-2 px-2.5 align-middle">
                    <div className="font-mono font-semibold text-slate-900 text-xs whitespace-nowrap">
                      {code}
                    </div>
                    {note && (
                      <div
                        className="text-[11px] font-normal text-slate-600 whitespace-pre-line break-words leading-snug max-w-[230px] mt-0.5"
                        title={note}
                      >
                        {note}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-1.5 align-middle text-center">
                    <input
                      id={`in-uv-${testIdKey}-hours-${idx}`}
                      data-testid={`uv-input-${testIdKey}-hours-${idx}`}
                      aria-label={`Số giờ đèn tại ${item.label}`}
                      type="number"
                      min="0"
                      value={entry.hours}
                      disabled={readOnly}
                      onChange={(e) => onChangeEntry(item.label, { hours: e.target.value })}
                      placeholder="Giờ"
                      className={numInputCls(hoursExceeded, 'w-[74px]')}
                    />
                  </td>
                  <td className="py-2 px-1.5 align-middle text-center">
                    <input
                      id={`in-uv-${testIdKey}-a1-${idx}`}
                      data-testid={`uv-input-${testIdKey}-a1-${idx}`}
                      aria-label={`Đĩa đối chứng A1 tại ${item.label}`}
                      type="number"
                      min="0"
                      value={entry.a1}
                      disabled={readOnly}
                      onChange={(e) => onChangeEntry(item.label, { a1: e.target.value })}
                      placeholder="A1"
                      className={numInputCls(false)}
                    />
                  </td>
                  <td className="py-2 px-1.5 align-middle text-center">
                    <input
                      id={`in-uv-${testIdKey}-a2-${idx}`}
                      data-testid={`uv-input-${testIdKey}-a2-${idx}`}
                      aria-label={`Đĩa đối chứng A2 tại ${item.label}`}
                      type="number"
                      min="0"
                      value={entry.a2}
                      disabled={readOnly}
                      onChange={(e) => onChangeEntry(item.label, { a2: e.target.value })}
                      placeholder="A2"
                      className={numInputCls(false)}
                    />
                  </td>
                  <td className="py-2 px-1.5 align-middle text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {evalRow.status === 'empty' ? (
                      <span className="text-slate-300">—</span>
                    ) : (
                      <span
                        title={
                          evalRow.inoculumWarning
                            ? 'Khuyến cáo mật độ chủng đối chứng A: 200–250 CFU'
                            : undefined
                        }
                        className={evalRow.inoculumWarning ? 'text-amber-700 font-medium' : ''}
                      >
                        {evalRow.meanA.toFixed(1)}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-1.5 align-middle text-center">
                    <input
                      id={`in-uv-${testIdKey}-b1-${idx}`}
                      data-testid={`uv-input-${testIdKey}-b1-${idx}`}
                      aria-label={`Đĩa chiếu UV B1 tại ${item.label}`}
                      type="number"
                      min="0"
                      value={entry.b1}
                      disabled={readOnly}
                      onChange={(e) => onChangeEntry(item.label, { b1: e.target.value })}
                      placeholder="B1"
                      className={numInputCls(false)}
                    />
                  </td>
                  <td className="py-2 px-1.5 align-middle text-center">
                    <input
                      id={`in-uv-${testIdKey}-b2-${idx}`}
                      data-testid={`uv-input-${testIdKey}-b2-${idx}`}
                      aria-label={`Đĩa chiếu UV B2 tại ${item.label}`}
                      type="number"
                      min="0"
                      value={entry.b2}
                      disabled={readOnly}
                      onChange={(e) => onChangeEntry(item.label, { b2: e.target.value })}
                      placeholder="B2"
                      className={numInputCls(false)}
                    />
                  </td>
                  <td className="py-2 px-1.5 align-middle text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {evalRow.status === 'empty' ? (
                      <span className="text-slate-300">—</span>
                    ) : (
                      evalRow.meanB.toFixed(1)
                    )}
                  </td>
                  <td className="py-2 px-2 align-middle text-center font-mono font-semibold tabular-nums whitespace-nowrap">
                    {evalRow.status === 'empty' ? (
                      <span className="text-slate-300 font-normal">—</span>
                    ) : (
                      <span className={reductionFailed ? 'text-rose-700' : 'text-emerald-700'}>
                        {evalRow.reductionPct.toFixed(1)}%
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-2.5 align-middle text-right whitespace-nowrap font-semibold sticky right-0 bg-white border-l border-slate-100 group-hover:bg-slate-50/80">
                    {evalRow.status === 'empty' ? (
                      <span className="text-slate-400 font-normal">Chưa nhập</span>
                    ) : evalRow.status === 'pass' ? (
                      <span className="text-emerald-700">● Đạt</span>
                    ) : (
                      <span
                        className="text-rose-700"
                        title={evalRow.violations.join('; ')}
                      >
                        ✖ Không đạt
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

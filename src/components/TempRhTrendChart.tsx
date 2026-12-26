import React, { useMemo, useState } from 'react';
import { ClipboardPlus, RotateCcw, TrendingDown, TrendingUp } from 'lucide-react';
import {
  buildSmartXTickIndices,
  computeAxisDomains,
  computeTrendStats,
  extractTempRhTrendPoints,
  isRoomTempRhLog,
  resolveTempRhAreaOptions,
  resolveTrendLimits,
  TrendLabFilter,
  TrendTimeRange,
} from '../domain/tempRhTrend';
import { LabAreaConfig, MonitoringCategory, MonitoringLog } from '../domain/types';

interface TempRhTrendChartProps {
  logs: MonitoringLog[];
  areas: LabAreaConfig[];
  onRecordTempRh: (options?: { category?: MonitoringCategory; areaId?: string }) => void;
}

const TIME_RANGE_OPTIONS: ReadonlyArray<[TrendTimeRange, string]> = [
  ['7d', '7 ngày'],
  ['30d', '30 ngày'],
  ['90d', '90 ngày'],
  ['all', 'Tất cả'],
];

const LAB_FILTER_OPTIONS: ReadonlyArray<[TrendLabFilter, string]> = [
  ['all', 'Tất cả'],
  ['micro', 'Lab Sinh'],
  ['chem', 'Lab Hóa'],
];

export function TempRhTrendChart({
  logs,
  areas,
  onRecordTempRh,
}: TempRhTrendChartProps) {
  const [labFilter, setLabFilter] = useState<TrendLabFilter>('all');
  const [areaId, setAreaId] = useState<string>('all');
  const [timeRange, setTimeRange] = useState<TrendTimeRange>('30d');
  const [showTemp, setShowTemp] = useState<boolean>(true);
  const [showRh, setShowRh] = useState<boolean>(true);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const totalRoomLogs = useMemo(() => logs.filter(isRoomTempRhLog).length, [logs]);

  const areaOptions = useMemo(
    () => resolveTempRhAreaOptions(areas, logs, labFilter),
    [areas, logs, labFilter]
  );

  const effectiveAreaId = useMemo(() => {
    if (areaId === 'all') return 'all';
    return areaOptions.some((a) => a.id === areaId) ? areaId : 'all';
  }, [areaId, areaOptions]);

  const points = useMemo(
    () =>
      extractTempRhTrendPoints(logs, {
        labFilter,
        areaId: effectiveAreaId,
        timeRange,
      }),
    [logs, labFilter, effectiveAreaId, timeRange]
  );

  const limitsConfig = useMemo(
    () => resolveTrendLimits(areas, labFilter, effectiveAreaId),
    [areas, labFilter, effectiveAreaId]
  );

  const stats = useMemo(() => computeTrendStats(points), [points]);

  const { tempDomain, rhDomain } = useMemo(
    () => computeAxisDomains(points, limitsConfig),
    [points, limitsConfig]
  );

  const xTickIndices = useMemo(
    () => buildSmartXTickIndices(points.length, 8),
    [points.length]
  );

  // SVG coordinate system
  const svgW = 720;
  const svgH = 236;
  const padL = 46;
  const padR = 46;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const tempToY = (t: number) => {
    const span = tempDomain.max - tempDomain.min || 1;
    return padT + plotH - ((t - tempDomain.min) / span) * plotH;
  };

  const rhToY = (r: number) => {
    const span = rhDomain.max - rhDomain.min || 1;
    return padT + plotH - ((r - rhDomain.min) / span) * plotH;
  };

  const idxToX = (idx: number) => {
    if (points.length <= 1) return padL + plotW / 2;
    return padL + (idx / (points.length - 1)) * plotW;
  };

  const buildSegmentedPaths = (
    getter: (pt: (typeof points)[number]) => number | null,
    toY: (val: number) => number
  ): { linePath: string; areaPaths: string[] } => {
    const lineCmds: string[] = [];
    const areaPaths: string[] = [];
    let currentSegment: Array<{ x: number; y: number }> = [];
    const baselineY = padT + plotH;

    const flushSegment = () => {
      if (currentSegment.length >= 2) {
        const startX = currentSegment[0].x.toFixed(1);
        const endX = currentSegment[currentSegment.length - 1].x.toFixed(1);
        const topLine = currentSegment
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
          .join(' ');
        areaPaths.push(
          `${topLine} L ${endX} ${baselineY.toFixed(1)} L ${startX} ${baselineY.toFixed(1)} Z`
        );
      }
      currentSegment = [];
    };

    points.forEach((pt, i) => {
      const val = getter(pt);
      if (val === null) {
        flushSegment();
        return;
      }
      const x = idxToX(i);
      const y = toY(val);
      lineCmds.push(`${currentSegment.length === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
      currentSegment.push({ x, y });
    });
    flushSegment();

    return { linePath: lineCmds.join(' '), areaPaths };
  };

  const tempPaths = buildSegmentedPaths((p) => p.temp, tempToY);
  const rhPaths = buildSegmentedPaths((p) => p.rh, rhToY);

  const activeIdx =
    selectedIdx !== null && selectedIdx < points.length
      ? selectedIdx
      : points.length > 0
        ? points.length - 1
        : null;
  const activePoint = activeIdx !== null ? points[activeIdx] : null;

  const hasFiltersActive =
    labFilter !== 'all' || effectiveAreaId !== 'all' || timeRange !== 'all';

  const resetFilters = () => {
    setLabFilter('all');
    setAreaId('all');
    setTimeRange('all');
    setSelectedIdx(null);
  };

  const safeTempTop = tempToY(limitsConfig.limits.maxTempC);
  const safeTempBottom =
    typeof limitsConfig.limits.minTempC === 'number'
      ? tempToY(limitsConfig.limits.minTempC)
      : padT + plotH;

  const formatDelta = (delta: number | null, unit: string) => {
    if (delta === null) return null;
    const sign = delta > 0 ? '+' : '';
    return `${sign}${delta.toFixed(1)}${unit}`;
  };

  return (
    <div
      data-testid="temp-rh-trend-card"
      className="xl:col-span-8 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-3"
    >
      {/* Header & Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">
              Biểu đồ xu hướng Nhiệt độ (°C) &amp; Độ ẩm (%RH)
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => {
                  if (showTemp && !showRh) return;
                  setShowTemp((v) => !v);
                }}
                aria-pressed={showTemp}
                data-testid="trend-toggle-temp"
                className={`inline-flex items-center gap-1.5 font-medium transition-opacity ${
                  showTemp ? 'text-teal-800 opacity-100' : 'text-slate-400 opacity-60 line-through'
                }`}
              >
                <span className="w-3 h-0.5 bg-teal-700 inline-block" aria-hidden="true" />
                Nhiệt độ (°C)
              </button>
              <button
                type="button"
                onClick={() => {
                  if (showRh && !showTemp) return;
                  setShowRh((v) => !v);
                }}
                aria-pressed={showRh}
                data-testid="trend-toggle-rh"
                className={`inline-flex items-center gap-1.5 font-medium transition-opacity ${
                  showRh ? 'text-sky-800 opacity-100' : 'text-slate-400 opacity-60 line-through'
                }`}
              >
                <span className="w-3 h-0.5 bg-sky-600 inline-block" aria-hidden="true" />
                Độ ẩm (%RH)
              </button>
            </div>
            <div data-testid="trend-limits-label" className="mt-0.5 text-xs text-slate-500">
              {limitsConfig.label}
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start shrink-0">
            {LAB_FILTER_OPTIONS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-testid={`trend-lab-${key}`}
                onClick={() => {
                  setLabFilter(key);
                  setAreaId('all');
                  setSelectedIdx(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  labFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Area & Time Range Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <label htmlFor="trend-area-select" className="sr-only">
              Chọn khu vực phòng thử nghiệm
            </label>
            <select
              id="trend-area-select"
              data-testid="trend-area-select"
              value={effectiveAreaId}
              onChange={(e) => {
                setAreaId(e.target.value);
                setSelectedIdx(null);
              }}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 max-w-[260px] truncate"
            >
              <option value="all">Tất cả khu vực ({areaOptions.length})</option>
              {areaOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.code} — {opt.name}
                </option>
              ))}
            </select>
          </div>

          <div
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md shrink-0"
            role="group"
            aria-label="Khoảng thời gian biểu đồ"
          >
            {TIME_RANGE_OPTIONS.map(([val, label]) => (
              <button
                key={val}
                type="button"
                data-testid={`trend-range-${val}`}
                onClick={() => {
                  setTimeRange(val);
                  setSelectedIdx(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  timeRange === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Summary Strip */}
      {points.length > 0 && (
        <div
          data-testid="trend-stats-strip"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
        >
          <div className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Nhiệt độ TB</div>
              <div className="font-mono text-sm font-semibold text-teal-800 tabular-nums">
                {stats.tempAvg !== null ? `${stats.tempAvg.toFixed(1)} °C` : '—'}
              </div>
            </div>
            <div className="text-right font-mono text-[10px] text-slate-500 tabular-nums space-y-0.5">
              <div>
                {stats.tempMin !== null && stats.tempMax !== null
                  ? `${stats.tempMin.toFixed(1)}–${stats.tempMax.toFixed(1)} °C`
                  : '—'}
              </div>
              {stats.tempDelta !== null && (
                <div className="inline-flex items-center gap-0.5 justify-end text-slate-600">
                  {stats.tempDelta >= 0 ? (
                    <TrendingUp className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="w-3 h-3" aria-hidden="true" />
                  )}
                  Δ {formatDelta(stats.tempDelta, '°C')}
                </div>
              )}
            </div>
          </div>

          <div className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Độ ẩm TB</div>
              <div className="font-mono text-sm font-semibold text-sky-800 tabular-nums">
                {stats.rhAvg !== null ? `${stats.rhAvg.toFixed(1)} %RH` : '—'}
              </div>
            </div>
            <div className="text-right font-mono text-[10px] text-slate-500 tabular-nums space-y-0.5">
              <div>
                {stats.rhMin !== null && stats.rhMax !== null
                  ? `${stats.rhMin.toFixed(1)}–${stats.rhMax.toFixed(1)}%`
                  : '—'}
              </div>
              {stats.rhDelta !== null && (
                <div className="inline-flex items-center gap-0.5 justify-end text-slate-600">
                  {stats.rhDelta >= 0 ? (
                    <TrendingUp className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="w-3 h-3" aria-hidden="true" />
                  )}
                  Δ {formatDelta(stats.rhDelta, '%')}
                </div>
              )}
            </div>
          </div>

          <div className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Điểm đo trong kỳ</div>
              <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {stats.count} lượt
              </div>
            </div>
            <div className="text-right text-[10px] tabular-nums space-y-0.5">
              <div className="text-emerald-700 font-medium">Đạt: {stats.passCount}</div>
              <div
                className={
                  stats.failCount > 0 ? 'text-rose-700 font-semibold' : 'text-slate-400'
                }
              >
                Vượt ngưỡng: {stats.failCount}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Plot Area or Actionable Empty State */}
      {points.length === 0 ? (
        <div
          data-testid="trend-empty-state"
          className="h-56 px-6 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-md bg-slate-50/50 gap-2.5"
        >
          <p className="text-sm font-medium text-slate-700">
            {totalRoomLogs === 0
              ? 'Chưa có dữ liệu Nhiệt độ & Độ ẩm để vẽ biểu đồ xu hướng.'
              : 'Không có lượt đo Nhiệt độ & Độ ẩm nào khớp bộ lọc đang chọn.'}
          </p>
          <p className="text-xs text-slate-500 max-w-md">
            {totalRoomLogs === 0
              ? 'Khi bạn ghi nhận số đo tại phòng thử nghiệm, biểu đồ sẽ tự động hiển thị xu hướng theo thời gian kèm ngưỡng chấp nhận.'
              : 'Thử mở rộng khoảng thời gian hoặc chọn khu vực khác để xem dữ liệu.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {totalRoomLogs > 0 && hasFiltersActive && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Đặt lại bộ lọc
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onRecordTempRh({
                  category: 'temp_rh',
                  areaId: effectiveAreaId !== 'all' ? effectiveAreaId : undefined,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors"
            >
              <ClipboardPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Ghi nhận nhiệt độ &amp; độ ẩm
            </button>
          </div>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full min-w-[520px] h-56 select-none"
            role="img"
            aria-label="Biểu đồ xu hướng nhiệt độ và độ ẩm phòng thử nghiệm theo thời gian"
            onMouseLeave={() => setSelectedIdx(null)}
          >
            <defs>
              <linearGradient id="fecTempAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0f766e" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#0f766e" stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id="fecRhAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0284c7" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Safe Temperature Band */}
            {showTemp && (
              <rect
                x={padL}
                width={plotW}
                y={Math.min(safeTempTop, safeTempBottom)}
                height={Math.max(0, Math.abs(safeTempBottom - safeTempTop))}
                fill="#0f766e"
                fillOpacity="0.045"
              />
            )}

            {/* Left Y-Axis (Temperature) Grid & Labels */}
            {showTemp
              ? tempDomain.ticks.map((t) => {
                  const y = tempToY(t);
                  return (
                    <g key={`t-tick-${t}`}>
                      <line
                        x1={padL}
                        x2={svgW - padR}
                        y1={y}
                        y2={y}
                        stroke="#f1f5f9"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-teal-700/80 text-[10px] font-mono"
                      >
                        {t}°C
                      </text>
                    </g>
                  );
                })
              : rhDomain.ticks.map((r) => (
                  <line
                    key={`r-grid-${r}`}
                    x1={padL}
                    x2={svgW - padR}
                    y1={rhToY(r)}
                    y2={rhToY(r)}
                    stroke="#f1f5f9"
                    strokeWidth="1"
                  />
                ))}

            {/* Right Y-Axis (Humidity) Labels */}
            {showRh &&
              rhDomain.ticks.map((r) => (
                <text
                  key={`r-tick-${r}`}
                  x={svgW - padR + 8}
                  y={rhToY(r) + 4}
                  textAnchor="start"
                  className="fill-sky-700/80 text-[10px] font-mono"
                >
                  {r}%
                </text>
              ))}

            {/* Configured Temperature Threshold Lines */}
            {showTemp && (
              <>
                <line
                  x1={padL}
                  x2={svgW - padR}
                  y1={tempToY(limitsConfig.limits.maxTempC)}
                  y2={tempToY(limitsConfig.limits.maxTempC)}
                  stroke="#0f766e"
                  strokeOpacity="0.5"
                  strokeDasharray="4 4"
                  strokeWidth="1.2"
                />
                {typeof limitsConfig.limits.minTempC === 'number' && (
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={tempToY(limitsConfig.limits.minTempC)}
                    y2={tempToY(limitsConfig.limits.minTempC)}
                    stroke="#0f766e"
                    strokeOpacity="0.35"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                )}
              </>
            )}

            {/* Configured Humidity Threshold Lines */}
            {showRh && (
              <>
                <line
                  x1={padL}
                  x2={svgW - padR}
                  y1={rhToY(limitsConfig.limits.maxRhPct)}
                  y2={rhToY(limitsConfig.limits.maxRhPct)}
                  stroke="#e11d48"
                  strokeOpacity="0.55"
                  strokeDasharray="5 4"
                  strokeWidth="1.2"
                />
                <text
                  x={svgW - padR - 4}
                  y={rhToY(limitsConfig.limits.maxRhPct) - 4}
                  textAnchor="end"
                  className="fill-rose-700 text-[9px] font-mono font-semibold"
                >
                  Giới hạn {limitsConfig.limits.maxRhPct}% RH
                </text>
                {typeof limitsConfig.limits.minRhPct === 'number' && (
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={rhToY(limitsConfig.limits.minRhPct)}
                    y2={rhToY(limitsConfig.limits.minRhPct)}
                    stroke="#0284c7"
                    strokeOpacity="0.4"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                )}
                {limitsConfig.secondaryRhGuide !== null && (
                  <>
                    <line
                      x1={padL}
                      x2={svgW - padR}
                      y1={rhToY(limitsConfig.secondaryRhGuide)}
                      y2={rhToY(limitsConfig.secondaryRhGuide)}
                      stroke="#d97706"
                      strokeOpacity="0.45"
                      strokeDasharray="3 4"
                      strokeWidth="1"
                    />
                    <text
                      x={padL + 4}
                      y={rhToY(limitsConfig.secondaryRhGuide) - 4}
                      textAnchor="start"
                      className="fill-amber-700 text-[9px] font-mono"
                    >
                      Kho &lt;{limitsConfig.secondaryRhGuide}%
                    </text>
                  </>
                )}
              </>
            )}

            {/* Area Fills */}
            {showRh &&
              rhPaths.areaPaths.map((d, i) => (
                <path key={`rh-area-${i}`} d={d} fill="url(#fecRhAreaGrad)" />
              ))}
            {showTemp &&
              tempPaths.areaPaths.map((d, i) => (
                <path key={`t-area-${i}`} d={d} fill="url(#fecTempAreaGrad)" />
              ))}

            {/* Curves */}
            {showRh && rhPaths.linePath && (
              <path
                d={rhPaths.linePath}
                fill="none"
                stroke="#0284c7"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
            {showTemp && tempPaths.linePath && (
              <path
                d={tempPaths.linePath}
                fill="none"
                stroke="#0f766e"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Active Crosshair */}
            {activeIdx !== null && (
              <line
                x1={idxToX(activeIdx)}
                x2={idxToX(activeIdx)}
                y1={padT}
                y2={padT + plotH}
                stroke="#94a3b8"
                strokeDasharray="2 3"
                strokeWidth="1"
              />
            )}

            {/* Data Vertices */}
            {points.map((pt, i) => {
              const cx = idxToX(i);
              const isActive = activeIdx === i;
              const isFail = pt.status === 'fail';
              const cyT = pt.temp !== null ? tempToY(pt.temp) : null;
              const cyR = pt.rh !== null ? rhToY(pt.rh) : null;
              const halfBand =
                points.length <= 1 ? plotW / 2 : plotW / (2 * (points.length - 1));
              return (
                <g
                  key={pt.id}
                  onMouseEnter={() => setSelectedIdx(i)}
                  onClick={() => setSelectedIdx(i)}
                  className="cursor-pointer"
                >
                  {/* Generous invisible hit strip for effortless hover/tap */}
                  <rect
                    x={Math.max(padL, cx - halfBand)}
                    y={padT}
                    width={Math.min(plotW, halfBand * 2)}
                    height={plotH + padB}
                    fill="transparent"
                  />
                  {showRh && cyR !== null && (
                    <>
                      {isFail && (
                        <circle
                          cx={cx}
                          cy={cyR}
                          r={isActive ? 7.5 : 6}
                          fill="#be123c"
                          fillOpacity="0.16"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cyR}
                        r={isActive ? 4.8 : isFail ? 4 : 3.2}
                        fill={isFail ? '#be123c' : '#0284c7'}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                    </>
                  )}
                  {showTemp && cyT !== null && (
                    <>
                      {isFail && (
                        <circle
                          cx={cx}
                          cy={cyT}
                          r={isActive ? 7.5 : 6}
                          fill="#be123c"
                          fillOpacity="0.16"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cyT}
                        r={isActive ? 4.8 : isFail ? 4 : 3.2}
                        fill={isFail ? '#be123c' : '#0f766e'}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                    </>
                  )}
                </g>
              );
            })}

            {/* Thinned X-Axis Date Labels */}
            {xTickIndices.map((idx) => (
              <text
                key={`x-tick-${idx}`}
                x={idxToX(idx)}
                y={svgH - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {points[idx].dateLabel}
              </text>
            ))}
          </svg>
        </div>
      )}

      {/* Active Point Readout Bar */}
      {activePoint && (
        <div
          data-testid="trend-readout-bar"
          className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-medium text-slate-900 truncate">{activePoint.areaName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{activePoint.timeLabel}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            <span className="text-teal-700 font-medium">
              Nhiệt độ: {activePoint.temp !== null ? `${activePoint.temp.toFixed(1)} °C` : '—'}
            </span>
            <span className="text-sky-700 font-medium">
              Độ ẩm: {activePoint.rh !== null ? `${activePoint.rh.toFixed(1)} %RH` : '—'}
            </span>
            <span
              className={
                activePoint.status === 'pass'
                  ? 'text-emerald-700 font-semibold'
                  : 'text-rose-700 font-semibold'
              }
            >
              {activePoint.status === 'pass' ? '● Đạt' : '✖ Vượt ngưỡng'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

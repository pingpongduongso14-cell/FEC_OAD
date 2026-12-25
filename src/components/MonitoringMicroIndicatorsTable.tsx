import React, { useMemo } from 'react';
import {
  buildReadingDateSuggestions,
  formatShortLocationLabel,
  groupLocationThresholds,
  resolvePointCriteria,
  SyncedControlItemConfig,
} from '../domain/monitoringSync';
import { AirMethod } from '../domain/types';

interface MonitoringMicroIndicatorsTableProps {
  section: 'surface_micro' | 'air_micro';
  syncConfig: SyncedControlItemConfig;
  airMethod?: AirMethod;
  recordedAt?: string;
  samplingLocations?: string[];
  tpcStr: string;
  moldStr: string;
  qualitativeResults: Record<string, boolean>;
  tpcByLocation?: Record<string, string>;
  moldByLocation?: Record<string, string>;
  qualitativeByLocation?: Record<string, Record<string, boolean>>;
  mediaLots: Record<string, string>;
  readingTimes?: Record<string, string>;
  onChangeTpc: (val: string) => void;
  onChangeMold: (val: string) => void;
  onChangeQualitative: (paramName: string, detected: boolean) => void;
  onChangeTpcByLocation?: (location: string, val: string) => void;
  onChangeMoldByLocation?: (location: string, val: string) => void;
  onChangeQualitativeByLocation?: (paramName: string, location: string, detected: boolean) => void;
  onChangeMediaLot: (paramName: string, lot: string) => void;
  onChangeReadingTime?: (paramName: string, value: string) => void;
  onRemoveSamplingLocation?: (location: string) => void;
  onJumpToConfig?: () => void;
  title?: string;
  accent?: 'teal' | 'slate';
  samplingMethodLabel?: string;
  hideGroupTagInHeader?: boolean;
  testIdSuffix?: string;
  idSuffix?: string;
  emptyMessage?: string;
  readOnly?: boolean;
}

export const MonitoringMicroIndicatorsTable: React.FC<MonitoringMicroIndicatorsTableProps> = ({
  section,
  syncConfig,
  airMethod = 'settle_plate',
  recordedAt,
  samplingLocations = [],
  tpcStr,
  moldStr,
  qualitativeResults,
  tpcByLocation,
  moldByLocation,
  qualitativeByLocation,
  mediaLots,
  readingTimes = {},
  onChangeTpc,
  onChangeMold,
  onChangeQualitative,
  onChangeTpcByLocation,
  onChangeMoldByLocation,
  onChangeQualitativeByLocation,
  onChangeMediaLot,
  onChangeReadingTime,
  onJumpToConfig,
  title = 'Kết quả',
  accent,
  samplingMethodLabel,
  hideGroupTagInHeader = false,
  testIdSuffix,
  idSuffix,
  emptyMessage,
  readOnly = false,
}) => {
  const isAir = section === 'air_micro';
  const unitLabel = isAir
    ? airMethod === 'air_sampler'
      ? 'CFU/m³'
      : syncConfig.activeAirZone === 'bsc'
        ? 'CFU/30p'
        : 'CFU/15p'
    : 'CFU/cm²';

  const getPointCriteria = (loc: string) => resolvePointCriteria(loc, syncConfig, airMethod);

  const getLocationTooltip = (loc: string): string => {
    const crit = getPointCriteria(loc);
    const parts = [
      `${loc} (${crit.kind === 'bsc' ? 'Tủ ATSH' : 'Vị trí khác'})`,
      crit.samplingMethod ? `KT: ${crit.samplingMethod}` : '',
      `Số điểm: ${crit.pointsPerLocation}`,
      crit.acceptanceLabel ? `Mức: ${crit.acceptanceLabel}` : '',
      `Ngưỡng TPC: ${crit.tpcThresholdLabel}`,
    ].filter(Boolean);
    return parts.join(' — ');
  };

  const evaluateNumeric = (raw: string, limit: number, strictLess: boolean): 'empty' | 'pass' | 'fail' => {
    if (raw.trim() === '') return 'empty';
    const num = Number(raw);
    if (Number.isNaN(num) || num < 0) return 'empty';
    const failed = strictLess ? num >= limit : num > limit;
    return failed ? 'fail' : 'pass';
  };

  const tpcLimit = isAir
    ? airMethod === 'air_sampler'
      ? syncConfig.airLimits.samplerMaxTpc
      : syncConfig.airLimits.settleMaxTpc
    : syncConfig.surfaceLimits.maxTpcCfu;
  const moldLimit = isAir ? syncConfig.airLimits.maxMold : syncConfig.surfaceLimits.maxMoldCfu;
  const strictLess = isAir
    ? Boolean(syncConfig.airLimits.strictLess)
    : Boolean(syncConfig.surfaceLimits.strictLess);

  const visibleParams =
    isAir && airMethod === 'dna_check'
      ? syncConfig.parameters.filter((p) => p.kind === 'qualitative')
      : syncConfig.parameters;

  const readingDateSuggestions = useMemo(
    () => buildReadingDateSuggestions(recordedAt),
    [recordedAt]
  );

  if (visibleParams.length === 0) {
    return null;
  }

  const hasLocations = samplingLocations.length > 0;
  const testIdKey = testIdSuffix ? `${section}-${testIdSuffix}` : section;
  const readingDatalistId = `micro-reading-date-list-${testIdKey}`;
  const headerThresholdMetric: 'tpc' | 'mold' | null = visibleParams.some((p) => p.kind === 'tpc')
    ? 'tpc'
    : visibleParams.some((p) => p.kind === 'mold')
      ? 'mold'
      : null;

  const isTealAccent = accent === 'teal';
  const cardBorderClass = isTealAccent ? 'border-teal-200/90' : 'border-slate-200';
  const headerBgClass = isTealAccent
    ? 'bg-teal-50/60 border-teal-200/80'
    : 'bg-slate-50 border-slate-200';
  const titleTextClass = isTealAccent ? 'text-teal-950' : 'text-slate-800';
  const barBgClass = isTealAccent ? 'bg-teal-600' : 'bg-slate-500';

  const renderEvaluationCell = (autoBadge: React.ReactNode) => (
    <td className="py-2 px-2.5 align-middle text-right whitespace-nowrap font-semibold sticky right-0 bg-white border-l border-slate-100 group-hover:bg-slate-50/80">
      {autoBadge}
    </td>
  );

  const renderCardHeader = () => (
    <div className={`px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${headerBgClass}`}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
        <div className="flex items-center gap-2">
          {accent && (
            <span className={`w-1.5 h-4 rounded-full shrink-0 ${barBgClass}`} aria-hidden="true" />
          )}
          <span className={`text-xs font-semibold ${titleTextClass}`}>
            {title}
          </span>
        </div>
        {samplingMethodLabel && (
          <span
            data-testid={`group-method-${testIdKey}`}
            className="text-[11px] text-slate-600 truncate max-w-[380px]"
            title={samplingMethodLabel}
          >
            KT: <span className="font-medium text-slate-800">{samplingMethodLabel}</span>
          </span>
        )}
        {onJumpToConfig && !readOnly && (
          <button
            type="button"
            data-testid={`indicators-config-link-${testIdKey}`}
            onClick={onJumpToConfig}
            className="text-[11px] font-medium text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
          >
            Chỉnh ở mục 1
          </button>
        )}
      </div>
      <span className="text-[11px] font-mono text-slate-500 tabular-nums whitespace-nowrap">
        {visibleParams.length} chỉ tiêu áp dụng
        {hasLocations ? ` · ${samplingLocations.length} điểm đo` : ''}
      </span>
    </div>
  );

  if (!hasLocations && emptyMessage) {
    return (
      <div
        data-testid={`synced-indicators-table-${testIdKey}`}
        className={`rounded-md border overflow-hidden bg-white ${cardBorderClass}`}
      >
        {renderCardHeader()}
        <div className="px-3.5 py-3 text-xs text-slate-400 italic">
          {emptyMessage}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={`synced-indicators-table-${testIdKey}`}
      className={`rounded-md border overflow-hidden bg-white ${cardBorderClass}`}
    >
      <datalist id={readingDatalistId}>
        {readingDateSuggestions.map((opt) => (
          <option key={opt.value} value={opt.value} label={opt.label} />
        ))}
      </datalist>
      {renderCardHeader()}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-medium text-slate-500">
              <th className="py-2 px-2 whitespace-nowrap">Chỉ tiêu</th>
              <th className="py-2 px-2 whitespace-nowrap">Ngày đọc kết quả</th>
              <th className="py-2 px-2 whitespace-nowrap">Môi trường nuôi cấy</th>
              <th className="py-2 px-2 whitespace-nowrap">Số lô</th>
              <th className="py-2 px-2 whitespace-nowrap">Ngưỡng cho phép</th>
              {hasLocations ? (
                samplingLocations.map((loc, idx) => {
                  const crit = getPointCriteria(loc);
                  const colOp = crit.strictLess ? '<' : '≤';
                  const colThreshold =
                    headerThresholdMetric === 'tpc'
                      ? `${colOp} ${crit.tpcLimit}`
                      : headerThresholdMetric === 'mold'
                        ? `${colOp} ${crit.moldLimit}`
                        : crit.unitLabel;
                  return (
                    <th
                      key={loc}
                      data-testid={`loc-col-header-${testIdKey}-${idx}`}
                      title={getLocationTooltip(loc)}
                      className="py-1.5 px-1.5 text-center whitespace-nowrap"
                    >
                      <div className="font-semibold text-slate-700">
                        {formatShortLocationLabel(loc)}
                      </div>
                      <div className="text-[10px] font-normal text-slate-400 leading-tight">
                        {!hideGroupTagInHeader && (
                          <>
                            {crit.kind === 'bsc' ? (
                              <span className="text-teal-700 font-medium">ATSH</span>
                            ) : (
                              <span>VT khác</span>
                            )}
                            {' · '}
                          </>
                        )}
                        <span className="font-mono text-slate-600 font-medium">{colThreshold}</span>
                      </div>
                    </th>
                  );
                })
              ) : (
                <th className="py-2 px-2 whitespace-nowrap">
                  Kết quả thực đo ({unitLabel})
                </th>
              )}
              <th className="py-2 px-2 whitespace-nowrap text-right sticky right-0 bg-slate-50 border-l border-slate-200/70">Đánh giá</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleParams.map((param) => {
              const readingTimeCell = (
                <td className="py-2 px-1.5 align-middle">
                  <input
                    type="date"
                    list={readingDatalistId}
                    aria-label={`Ngày đọc kết quả ${param.name}`}
                    data-testid={`reading-time-${testIdKey}-${param.name}`}
                    value={readingTimes[param.name] || ''}
                    disabled={readOnly}
                    onChange={(e) => onChangeReadingTime?.(param.name, e.target.value)}
                    className="w-[116px] px-1.5 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                  />
                </td>
              );

              const lotInput = (
                <td className="py-2 px-1.5 align-middle">
                  <input
                    type="text"
                    aria-label={`Lô môi trường ${param.name}`}
                    data-testid={`media-lot-${testIdKey}-${param.name}`}
                    value={mediaLots[param.name] || ''}
                    disabled={readOnly}
                    onChange={(e) => onChangeMediaLot(param.name, e.target.value)}
                    placeholder="Số lô..."
                    className="w-[68px] px-1.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                  />
                </td>
              );

              if (param.kind === 'tpc' || param.kind === 'mold') {
                const isTpc = param.kind === 'tpc';
                const limit = isTpc ? tpcLimit : moldLimit;
                const baseInputId = isAir
                  ? isTpc
                    ? 'in-air-tpc'
                    : 'in-air-mold'
                  : isTpc
                    ? 'in-surf-tpc'
                    : 'in-surf-mold';
                const inputId = idSuffix ? `${baseInputId}-${idSuffix}` : baseInputId;
                const fallbackVal = isTpc ? tpcStr : moldStr;
                const mapByLoc = isTpc ? tpcByLocation : moldByLocation;
                const onChangeByLoc = isTpc ? onChangeTpcByLocation : onChangeMoldByLocation;
                const onChangeSingle = isTpc ? onChangeTpc : onChangeMold;

                if (hasLocations && onChangeByLoc) {
                  const pointCrits = samplingLocations.map((loc) => getPointCriteria(loc));
                  const locStates = samplingLocations.map((loc, idx) => {
                    const crit = pointCrits[idx];
                    const pLimit = isTpc ? crit.tpcLimit : crit.moldLimit;
                    return evaluateNumeric(mapByLoc?.[loc] ?? fallbackVal, pLimit, crit.strictLess);
                  });
                  const thresholdGroups = groupLocationThresholds(
                    pointCrits,
                    isTpc ? 'tpc' : 'mold'
                  );
                  const emptyCount = locStates.filter((s) => s === 'empty').length;
                  const failCount = locStates.filter((s) => s === 'fail').length;
                  return (
                    <tr key={param.name} className="group hover:bg-slate-50/40">
                      <td className="py-2 px-2 align-middle font-medium text-slate-900 whitespace-nowrap">
                        <label htmlFor={inputId}>{param.name}</label>
                      </td>
                      {readingTimeCell}
                      <td className="py-2 px-1.5 align-middle font-mono text-[11px] text-slate-600 max-w-[118px] leading-snug">
                        {param.cultureMedium}
                      </td>
                      {lotInput}
                      <td
                        data-testid={`threshold-cell-${testIdKey}-${param.kind}`}
                        className="py-2 px-1.5 align-middle text-[11px] text-slate-700 tabular-nums whitespace-nowrap"
                        title={thresholdGroups
                          .map((g) => `${g.locations.join(', ')}: ${g.thresholdLabel}`)
                          .join(' · ')}
                      >
                        {thresholdGroups.length === 1 ? (
                          <div>
                            <div className="font-mono">{thresholdGroups[0].thresholdLabel}</div>
                            {thresholdGroups[0].acceptanceLabels.length === 1 && (
                              <div className="text-[10px] font-sans text-slate-400 font-normal truncate max-w-[170px]">
                                {thresholdGroups[0].acceptanceLabels[0]}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-0.5 leading-tight">
                            {thresholdGroups.map((g) => (
                              <div key={g.thresholdLabel} className="whitespace-nowrap">
                                <span className="font-sans text-[10px] text-slate-500 font-medium">
                                  {g.locations.join(', ')}:
                                </span>{' '}
                                <span className="font-mono text-[10.5px] text-slate-800 font-medium">
                                  {g.thresholdLabel}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      {samplingLocations.map((loc, idx) => {
                        const val = mapByLoc?.[loc] ?? fallbackVal;
                        const locState = locStates[idx];
                        const locInputId = idx === 0 ? inputId : `${inputId}-loc-${idx}`;
                        return (
                          <td key={loc} className="py-2 px-1 align-middle text-center">
                            <input
                              id={locInputId}
                              aria-label={`${param.name} tại ${loc}`}
                              title={getLocationTooltip(loc)}
                              data-testid={`loc-input-${testIdKey}-${param.kind}-${idx}`}
                              type="number"
                              step={isAir ? '1' : '0.1'}
                              min="0"
                              value={val}
                              disabled={readOnly}
                              onChange={(e) => onChangeByLoc(loc, e.target.value)}
                              className={`w-14 px-1 py-1 text-xs text-center font-mono tabular-nums bg-white border rounded-md focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                locState === 'fail'
                                  ? 'border-rose-400 text-rose-800 bg-rose-50/40 focus:ring-rose-500/30 focus:border-rose-600'
                                  : 'border-slate-300 focus:ring-teal-600/30 focus:border-teal-700'
                              }`}
                            />
                          </td>
                        );
                      })}
                      {renderEvaluationCell(
                        emptyCount > 0 ? (
                          <span className="text-slate-400 font-normal">
                            Chưa nhập ({samplingLocations.length - emptyCount}/{samplingLocations.length})
                          </span>
                        ) : failCount > 0 ? (
                          <span className="text-rose-700">
                            ✖ Vượt ({failCount}/{samplingLocations.length})
                          </span>
                        ) : (
                          <span className="text-emerald-700">
                            ● Đạt ({samplingLocations.length}/{samplingLocations.length})
                          </span>
                        )
                      )}
                    </tr>
                  );
                }

                const state = evaluateNumeric(fallbackVal, limit, strictLess);
                return (
                  <tr key={param.name} className="hover:bg-slate-50/40">
                    <td className="py-2 px-2 align-middle font-medium text-slate-900 whitespace-nowrap">
                      <label htmlFor={inputId}>{param.name}</label>
                    </td>
                    {readingTimeCell}
                    <td className="py-2 px-2 align-middle font-mono text-[11px] text-slate-600 max-w-[125px]">
                      {param.cultureMedium}
                    </td>
                    {lotInput}
                    <td className="py-2 px-2 align-middle font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                      {param.thresholdLabel}
                    </td>
                    <td className="py-2 px-2 align-middle">
                      <input
                        id={inputId}
                        type="number"
                        step={isAir ? '1' : '0.1'}
                        min="0"
                        value={fallbackVal}
                        disabled={readOnly}
                        onChange={(e) => onChangeSingle(e.target.value)}
                        className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                    </td>
                    {renderEvaluationCell(
                      state === 'empty' ? (
                        <span className="text-slate-400 font-normal">Chưa nhập</span>
                      ) : state === 'pass' ? (
                        <span className="text-emerald-700">● Đạt</span>
                      ) : (
                        <span className="text-rose-700">✖ Vượt ngưỡng</span>
                      )
                    )}
                  </tr>
                );
              }

              if (hasLocations && onChangeQualitativeByLocation) {
                const perLocMap = qualitativeByLocation?.[param.name] || {};
                const failCount = samplingLocations.filter((loc) =>
                  Boolean(perLocMap[loc])
                ).length;
                return (
                  <tr key={param.name} className="group hover:bg-slate-50/40">
                    <td className="py-2 px-2 align-middle font-medium text-slate-900 whitespace-nowrap">
                      {param.name}
                    </td>
                    {readingTimeCell}
                    <td className="py-2 px-1.5 align-middle font-mono text-[11px] text-slate-600 max-w-[118px] leading-snug">
                      {param.cultureMedium}
                    </td>
                    {lotInput}
                    <td className="py-2 px-1.5 align-middle font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {param.thresholdLabel}
                    </td>
                    {samplingLocations.map((loc, idx) => {
                      const locDetected = Boolean(perLocMap[loc]);
                      return (
                        <td key={loc} className="py-2 px-1 align-middle text-center">
                          <div
                            role="group"
                            aria-label={`Kết quả ${param.name} tại ${loc}`}
                            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md border border-slate-200/80"
                          >
                            <button
                              type="button"
                              disabled={readOnly}
                              title={`Không phát hiện (KPH) — ${loc}`}
                              data-testid={`qual-${testIdKey}-${param.name}-loc-${idx}-pass`}
                              onClick={() => onChangeQualitativeByLocation(param.name, loc, false)}
                              className={`px-1.5 py-0.5 text-[10px] font-medium rounded transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                                !locDetected
                                  ? 'bg-white text-emerald-800 shadow-xs'
                                  : 'text-slate-500 hover:text-slate-900'
                              }`}
                            >
                              KPH
                            </button>
                            <button
                              type="button"
                              disabled={readOnly}
                              title={`Phát hiện — ${loc}`}
                              data-testid={`qual-${testIdKey}-${param.name}-loc-${idx}-fail`}
                              onClick={() => onChangeQualitativeByLocation(param.name, loc, true)}
                              className={`px-1.5 py-0.5 text-[10px] font-medium rounded transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                                locDetected
                                  ? 'bg-rose-700 text-white shadow-xs'
                                  : 'text-slate-500 hover:text-rose-800'
                              }`}
                            >
                              PH
                            </button>
                          </div>
                        </td>
                      );
                    })}
                    {renderEvaluationCell(
                      failCount === 0 ? (
                        <span className="text-emerald-700">
                          ● Đạt ({samplingLocations.length}/{samplingLocations.length})
                        </span>
                      ) : (
                        <span className="text-rose-700">
                          ✖ Không đạt ({failCount}/{samplingLocations.length})
                        </span>
                      )
                    )}
                  </tr>
                );
              }

              const detected = Boolean(qualitativeResults[param.name]);
              return (
                <tr key={param.name} className="hover:bg-slate-50/40">
                  <td className="py-2 px-2 align-middle font-medium text-slate-900 whitespace-nowrap">
                    {param.name}
                  </td>
                  {readingTimeCell}
                  <td className="py-2 px-2 align-middle font-mono text-[11px] text-slate-600 max-w-[125px]">
                    {param.cultureMedium}
                  </td>
                  {lotInput}
                  <td className="py-2 px-2 align-middle font-mono text-[11px] text-slate-700 whitespace-nowrap">
                    {param.thresholdLabel}
                  </td>
                  <td className="py-2 px-2 align-middle">
                    <div
                      role="group"
                      aria-label={`Kết quả ${param.name}`}
                      className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-md border border-slate-200/80"
                    >
                      <button
                        type="button"
                        disabled={readOnly}
                        data-testid={`qual-${testIdKey}-${param.name}-pass`}
                        onClick={() => onChangeQualitative(param.name, false)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                          !detected
                            ? 'bg-white text-emerald-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Không phát hiện (KPH)
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        data-testid={`qual-${testIdKey}-${param.name}-fail`}
                        onClick={() => onChangeQualitative(param.name, true)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                          detected
                            ? 'bg-rose-700 text-white shadow-xs'
                            : 'text-slate-600 hover:text-rose-800'
                        }`}
                      >
                        Phát hiện
                      </button>
                    </div>
                  </td>
                  {renderEvaluationCell(
                    !detected ? (
                      <span className="text-emerald-700">● Đạt</span>
                    ) : (
                      <span className="text-rose-700">✖ Không đạt</span>
                    )
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

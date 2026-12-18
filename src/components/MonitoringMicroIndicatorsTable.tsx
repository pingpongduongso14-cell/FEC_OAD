import React, { useMemo } from 'react';
import {
  buildReadingDateSuggestions,
  MicroIndicatorEvaluationOverride,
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
  evaluationOverrides?: Record<string, MicroIndicatorEvaluationOverride>;
  onChangeTpc: (val: string) => void;
  onChangeMold: (val: string) => void;
  onChangeQualitative: (paramName: string, detected: boolean) => void;
  onChangeTpcByLocation?: (location: string, val: string) => void;
  onChangeMoldByLocation?: (location: string, val: string) => void;
  onChangeQualitativeByLocation?: (paramName: string, location: string, detected: boolean) => void;
  onChangeMediaLot: (paramName: string, lot: string) => void;
  onChangeReadingTime?: (paramName: string, value: string) => void;
  onChangeEvaluationOverride?: (
    paramName: string,
    value: MicroIndicatorEvaluationOverride
  ) => void;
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
  evaluationOverrides = {},
  onChangeTpc,
  onChangeMold,
  onChangeQualitative,
  onChangeTpcByLocation,
  onChangeMoldByLocation,
  onChangeQualitativeByLocation,
  onChangeMediaLot,
  onChangeReadingTime,
  onChangeEvaluationOverride,
}) => {
  const isAir = section === 'air_micro';
  const unitLabel = isAir
    ? airMethod === 'air_sampler'
      ? 'CFU/m³'
      : 'CFU/đĩa'
    : 'CFU/cm²';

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
  const readingDatalistId = `micro-reading-date-list-${section}`;

  const renderEvaluationCell = (
    paramName: string,
    autoBadge: React.ReactNode
  ) => {
    const override = evaluationOverrides[paramName] || 'auto';
    const badge =
      override === 'pass' ? (
        <span className="text-emerald-700">● Đạt</span>
      ) : override === 'fail' ? (
        <span className="text-rose-700">✖ Không đạt</span>
      ) : override === 'pending' ? (
        <span className="text-amber-700">◷ Chờ đọc KQ</span>
      ) : (
        autoBadge
      );

    return (
      <td className="py-2.5 px-2 align-top text-right whitespace-nowrap">
        <div className="inline-flex flex-col items-end gap-1">
          <div className="font-semibold leading-tight">{badge}</div>
          <select
            aria-label={`Đánh giá ${paramName}`}
            data-testid={`eval-override-${section}-${paramName}`}
            value={override}
            onChange={(e) =>
              onChangeEvaluationOverride?.(
                paramName,
                e.target.value as MicroIndicatorEvaluationOverride
              )
            }
            className={`w-[104px] px-1.5 py-0.5 text-[11px] font-medium bg-white border rounded focus:outline-none focus:ring-2 ${
              override === 'fail'
                ? 'border-rose-300 text-rose-800 focus:ring-rose-500/30 focus:border-rose-600'
                : override === 'pass'
                  ? 'border-emerald-300 text-emerald-800 focus:ring-emerald-500/30 focus:border-emerald-600'
                  : override === 'pending'
                    ? 'border-amber-300 text-amber-800 focus:ring-amber-500/30 focus:border-amber-600'
                    : 'border-slate-300 text-slate-700 focus:ring-teal-600/30 focus:border-teal-700'
            }`}
          >
            <option value="auto">Tự động</option>
            <option value="pass">Đạt</option>
            <option value="fail">Không đạt</option>
            <option value="pending">Chờ đọc KQ</option>
          </select>
        </div>
      </td>
    );
  };

  return (
    <div
      data-testid={`synced-indicators-table-${section}`}
      className="rounded-md border border-slate-200 overflow-hidden bg-white"
    >
      <datalist id={readingDatalistId}>
        {readingDateSuggestions.map((opt) => (
          <option key={opt.value} value={opt.value} label={opt.label} />
        ))}
      </datalist>
      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">
          Kết quả
        </span>
        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
          {visibleParams.length} chỉ tiêu áp dụng
          {hasLocations ? ` · ${samplingLocations.length} vị trí ghi nhận` : ''}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-medium text-slate-500">
              <th className="py-2 px-2 whitespace-nowrap">Chỉ tiêu</th>
              <th className="py-2 px-2 whitespace-nowrap">Ngày đọc kết quả</th>
              <th className="py-2 px-2 whitespace-nowrap">Môi trường nuôi cấy</th>
              <th className="py-2 px-2 whitespace-nowrap">Số lô</th>
              <th className="py-2 px-2 whitespace-nowrap">Ngưỡng cho phép</th>
              <th className="py-2 px-2 whitespace-nowrap">
                {hasLocations ? 'Kết quả thực đo (theo vị trí)' : 'Kết quả thực đo'}
              </th>
              <th className="py-2 px-2 whitespace-nowrap text-right">Đánh giá</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleParams.map((param) => {
              const readingTimeCell = (
                <td className="py-2.5 px-2 align-top">
                  <input
                    type="date"
                    list={readingDatalistId}
                    aria-label={`Ngày đọc kết quả ${param.name}`}
                    data-testid={`reading-time-${section}-${param.name}`}
                    value={readingTimes[param.name] || ''}
                    onChange={(e) => onChangeReadingTime?.(param.name, e.target.value)}
                    className="w-[132px] px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                  />
                </td>
              );

              const lotInput = (
                <td className="py-2.5 px-2 align-top">
                  <input
                    type="text"
                    aria-label={`Lô môi trường ${param.name}`}
                    data-testid={`media-lot-${section}-${param.name}`}
                    value={mediaLots[param.name] || ''}
                    onChange={(e) => onChangeMediaLot(param.name, e.target.value)}
                    placeholder="Số lô..."
                    className="w-20 px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                  />
                </td>
              );

              if (param.kind === 'tpc' || param.kind === 'mold') {
                const isTpc = param.kind === 'tpc';
                const limit = isTpc ? tpcLimit : moldLimit;
                const inputId = isAir
                  ? isTpc
                    ? 'in-air-tpc'
                    : 'in-air-mold'
                  : isTpc
                    ? 'in-surf-tpc'
                    : 'in-surf-mold';
                const fallbackVal = isTpc ? tpcStr : moldStr;
                const mapByLoc = isTpc ? tpcByLocation : moldByLocation;
                const onChangeByLoc = isTpc ? onChangeTpcByLocation : onChangeMoldByLocation;
                const onChangeSingle = isTpc ? onChangeTpc : onChangeMold;

                if (hasLocations && onChangeByLoc) {
                  const locStates = samplingLocations.map((loc) =>
                    evaluateNumeric(mapByLoc?.[loc] ?? fallbackVal, limit, strictLess)
                  );
                  const emptyCount = locStates.filter((s) => s === 'empty').length;
                  const failCount = locStates.filter((s) => s === 'fail').length;
                  return (
                    <tr key={param.name} className="hover:bg-slate-50/40">
                      <td className="py-2.5 px-2 align-top font-medium text-slate-900 whitespace-nowrap">
                        <label htmlFor={inputId}>{param.name}</label>
                      </td>
                      {readingTimeCell}
                      <td className="py-2.5 px-2 align-top font-mono text-[11px] text-slate-600 max-w-[125px]">
                        {param.cultureMedium}
                      </td>
                      {lotInput}
                      <td className="py-2.5 px-2 align-top font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                        {param.thresholdLabel}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="space-y-1.5" data-testid={`loc-inputs-${section}-${param.kind}`}>
                          {samplingLocations.map((loc, idx) => {
                            const val = mapByLoc?.[loc] ?? fallbackVal;
                            const locState = locStates[idx];
                            const locInputId = idx === 0 ? inputId : `${inputId}-loc-${idx}`;
                            return (
                              <div key={loc} className="flex items-center gap-1.5">
                                <label
                                  htmlFor={locInputId}
                                  title={loc}
                                  className="w-28 shrink-0 truncate text-[11px] font-medium text-slate-700"
                                >
                                  {loc}
                                </label>
                                <input
                                  id={locInputId}
                                  data-testid={`loc-input-${section}-${param.kind}-${idx}`}
                                  type="number"
                                  step={isAir ? '1' : '0.1'}
                                  min="0"
                                  value={val}
                                  onChange={(e) => onChangeByLoc(loc, e.target.value)}
                                  className={`w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white border rounded-md focus:outline-none focus:ring-2 ${
                                    locState === 'fail'
                                      ? 'border-rose-400 text-rose-800 focus:ring-rose-500/30 focus:border-rose-600'
                                      : 'border-slate-300 focus:ring-teal-600/30 focus:border-teal-700'
                                  }`}
                                />
                                <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                                  {unitLabel}
                                </span>
                                <span className="text-[11px] whitespace-nowrap font-medium">
                                  {locState === 'empty' ? (
                                    <span className="text-slate-400">—</span>
                                  ) : locState === 'pass' ? (
                                    <span className="text-emerald-700">● Đạt</span>
                                  ) : (
                                    <span className="text-rose-700">✖ Vượt</span>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      {renderEvaluationCell(
                        param.name,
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
                    <td className="py-2.5 px-2 font-medium text-slate-900 whitespace-nowrap">
                      <label htmlFor={inputId}>{param.name}</label>
                    </td>
                    {readingTimeCell}
                    <td className="py-2.5 px-2 font-mono text-[11px] text-slate-600 max-w-[125px]">
                      {param.cultureMedium}
                    </td>
                    {lotInput}
                    <td className="py-2.5 px-2 font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                      {param.thresholdLabel}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-2 max-w-[180px]">
                        <input
                          id={inputId}
                          type="number"
                          step={isAir ? '1' : '0.1'}
                          min="0"
                          value={fallbackVal}
                          onChange={(e) => onChangeSingle(e.target.value)}
                          className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                        />
                        <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                          {unitLabel}
                        </span>
                      </div>
                    </td>
                    {renderEvaluationCell(
                      param.name,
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
                  <tr key={param.name} className="hover:bg-slate-50/40">
                    <td className="py-2.5 px-2 align-top font-medium text-slate-900 whitespace-nowrap">
                      {param.name}
                    </td>
                    {readingTimeCell}
                    <td className="py-2.5 px-2 align-top font-mono text-[11px] text-slate-600 max-w-[125px]">
                      {param.cultureMedium}
                    </td>
                    {lotInput}
                    <td className="py-2.5 px-2 align-top font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {param.thresholdLabel}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="space-y-1.5" data-testid={`loc-inputs-${section}-qual-${param.name}`}>
                        {samplingLocations.map((loc, idx) => {
                          const locDetected = Boolean(perLocMap[loc]);
                          return (
                            <div key={loc} className="flex items-center gap-1.5">
                              <span
                                title={loc}
                                className="w-28 shrink-0 truncate text-[11px] font-medium text-slate-700"
                              >
                                {loc}
                              </span>
                              <div
                                role="group"
                                aria-label={`Kết quả ${param.name} tại ${loc}`}
                                className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md border border-slate-200/80"
                              >
                                <button
                                  type="button"
                                  title="Không phát hiện (KPH)"
                                  data-testid={`qual-${section}-${param.name}-loc-${idx}-pass`}
                                  onClick={() => onChangeQualitativeByLocation(param.name, loc, false)}
                                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                                    !locDetected
                                      ? 'bg-white text-emerald-800 shadow-xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  Không PH
                                </button>
                                <button
                                  type="button"
                                  data-testid={`qual-${section}-${param.name}-loc-${idx}-fail`}
                                  onClick={() => onChangeQualitativeByLocation(param.name, loc, true)}
                                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                                    locDetected
                                      ? 'bg-rose-700 text-white shadow-xs'
                                      : 'text-slate-600 hover:text-rose-800'
                                  }`}
                                >
                                  Phát hiện
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                    {renderEvaluationCell(
                      param.name,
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
                  <td className="py-2.5 px-2 font-medium text-slate-900 whitespace-nowrap">
                    {param.name}
                  </td>
                  {readingTimeCell}
                  <td className="py-2.5 px-2 font-mono text-[11px] text-slate-600 max-w-[125px]">
                    {param.cultureMedium}
                  </td>
                  {lotInput}
                  <td className="py-2.5 px-2 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                    {param.thresholdLabel}
                  </td>
                  <td className="py-2.5 px-2">
                    <div
                      role="group"
                      aria-label={`Kết quả ${param.name}`}
                      className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-md border border-slate-200/80"
                    >
                      <button
                        type="button"
                        data-testid={`qual-${section}-${param.name}-pass`}
                        onClick={() => onChangeQualitative(param.name, false)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                          !detected
                            ? 'bg-white text-emerald-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Không phát hiện (KPH)
                      </button>
                      <button
                        type="button"
                        data-testid={`qual-${section}-${param.name}-fail`}
                        onClick={() => onChangeQualitative(param.name, true)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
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
                    param.name,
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

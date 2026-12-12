import {
  formatSheetA1Range,
  NormalizedSheetGrid,
  normalizeSheetGrid,
  SheetsSyncPayload,
} from '../domain/governanceData';

export interface SheetTabMeta {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetNames: string[];
  sheets: SheetTabMeta[];
}

export interface SheetReadResult extends NormalizedSheetGrid {
  sheetName: string;
  refreshedMetadata?: SpreadsheetMetadata;
}

export class GoogleSheetsApiError extends Error {
  readonly status: number;
  readonly apiStatus?: string;
  readonly requiresReauth: boolean;

  constructor(message: string, status: number, apiStatus?: string, requiresReauth = false) {
    super(message);
    this.name = 'GoogleSheetsApiError';
    this.status = status;
    this.apiStatus = apiStatus;
    this.requiresReauth = requiresReauth;
  }
}

async function parseGoogleApiError(res: Response): Promise<GoogleSheetsApiError> {
  let rawMessage = '';
  let apiStatus = '';
  let reason = '';

  try {
    const body = (await res.json()) as {
      error?: {
        message?: string;
        status?: string;
        details?: { reason?: string }[];
      };
    };
    rawMessage = body.error?.message || '';
    apiStatus = body.error?.status || '';
    reason = body.error?.details?.find((d) => d.reason)?.reason || '';
  } catch {
    // Non-JSON response body
  }

  if (res.status === 401 || apiStatus === 'UNAUTHENTICATED') {
    return new GoogleSheetsApiError(
      'Phiên truy cập Google Sheets đã hết hạn. Vui lòng nhấn "Cấp lại quyền Google Sheets" để tiếp tục đọc dữ liệu.',
      401,
      apiStatus || 'UNAUTHENTICATED',
      true
    );
  }

  if (res.status === 403 || apiStatus === 'PERMISSION_DENIED') {
    const scopeInsufficient =
      reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' ||
      rawMessage.toLowerCase().includes('insufficient authentication scopes');
    if (scopeInsufficient) {
      return new GoogleSheetsApiError(
        'Tài khoản Google chưa cấp quyền đọc/ghi Google Sheets. Vui lòng nhấn "Cấp lại quyền Google Sheets" và tích chọn cho phép Google Sheets.',
        403,
        'ACCESS_TOKEN_SCOPE_INSUFFICIENT',
        true
      );
    }
    return new GoogleSheetsApiError(
      'Không có quyền truy cập tệp Google Sheets này. Hãy kiểm tra tài khoản Google hiện tại đã được chia sẻ quyền xem/chỉnh sửa bảng tính chưa.',
      403,
      apiStatus || 'PERMISSION_DENIED',
      false
    );
  }

  if (res.status === 404 || apiStatus === 'NOT_FOUND') {
    return new GoogleSheetsApiError(
      'Không tìm thấy Google Sheet theo đường dẫn / ID đã nhập (hoặc tệp đã bị xóa).',
      404,
      apiStatus || 'NOT_FOUND',
      false
    );
  }

  if (res.status === 400 || apiStatus === 'INVALID_ARGUMENT') {
    const rangeHint = rawMessage.toLowerCase().includes('unable to parse range')
      ? 'Tên trang tính (sheet tab) không tồn tại trong bảng tính này. Hãy làm mới danh sách trang tính và thử lại.'
      : rawMessage || 'Yêu cầu đọc Google Sheets không hợp lệ (HTTP 400).';
    return new GoogleSheetsApiError(rangeHint, 400, apiStatus || 'INVALID_ARGUMENT', false);
  }

  if (res.status === 429) {
    return new GoogleSheetsApiError(
      'Google Sheets API tạm thời giới hạn tần suất yêu cầu. Vui lòng chờ vài giây rồi thử lại.',
      429,
      'RESOURCE_EXHAUSTED',
      false
    );
  }

  return new GoogleSheetsApiError(
    rawMessage || `Lỗi Google Sheets API (HTTP ${res.status}).`,
    res.status,
    apiStatus || undefined,
    false
  );
}

async function safeGoogleFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new GoogleSheetsApiError(
      'Không thể kết nối tới Google Sheets API. Vui lòng kiểm tra kết nối mạng hoặc trình chặn yêu cầu của trình duyệt.',
      0,
      'NETWORK_ERROR',
      false
    );
  }
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`;

  const res = await safeGoogleFetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw await parseGoogleApiError(res);
  }

  const data = (await res.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { sheetId?: number; title?: string } }[];
  };

  const sheets: SheetTabMeta[] = (data.sheets || [])
    .map((s) => ({
      sheetId: typeof s.properties?.sheetId === 'number' ? s.properties.sheetId : 0,
      title: s.properties?.title || '',
    }))
    .filter((s) => s.title.length > 0);

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'FEC ISO 17025/GLP',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetNames: sheets.map((s) => s.title),
    sheets,
  };
}

export async function createFecSpreadsheet(
  title: string,
  payloads: SheetsSyncPayload[],
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const createRes = await safeGoogleFetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: payloads.map((p) => ({
        properties: { title: p.sheetName },
      })),
    }),
  });

  if (!createRes.ok) {
    throw await parseGoogleApiError(createRes);
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { sheetId?: number; title?: string } }[];
  };

  const spreadsheetId = created.spreadsheetId;
  const sheets: SheetTabMeta[] = (created.sheets || [])
    .map((s) => ({
      sheetId: typeof s.properties?.sheetId === 'number' ? s.properties.sheetId : 0,
      title: s.properties?.title || '',
    }))
    .filter((s) => s.title.length > 0);

  await writeBatchPayloads(spreadsheetId, payloads, accessToken);

  return {
    spreadsheetId,
    title: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetNames: sheets.map((s) => s.title),
    sheets,
  };
}

export async function syncPayloadsToSpreadsheet(
  spreadsheetId: string,
  existingSheetNames: string[],
  payloads: SheetsSyncPayload[],
  accessToken: string
): Promise<string[]> {
  const existingSet = new Set(existingSheetNames);
  const missingSheets = payloads
    .map((p) => p.sheetName)
    .filter((name) => !existingSet.has(name));

  if (missingSheets.length > 0) {
    const addRes = await safeGoogleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingSheets.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );

    if (!addRes.ok) {
      throw await parseGoogleApiError(addRes);
    }
  }

  // Clear target tabs before writing standardized FEC rows
  const clearRes = await safeGoogleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ranges: payloads.map((p) => formatSheetA1Range(p.sheetName, 'A:Z')),
      }),
    }
  );

  if (!clearRes.ok) {
    throw await parseGoogleApiError(clearRes);
  }

  await writeBatchPayloads(spreadsheetId, payloads, accessToken);

  return Array.from(new Set([...existingSheetNames, ...missingSheets]));
}

async function writeBatchPayloads(
  spreadsheetId: string,
  payloads: SheetsSyncPayload[],
  accessToken: string
): Promise<void> {
  const updateRes = await safeGoogleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: payloads.map((p) => ({
          range: formatSheetA1Range(p.sheetName, 'A1'),
          majorDimension: 'ROWS',
          values: p.values,
        })),
      }),
    }
  );

  if (!updateRes.ok) {
    throw await parseGoogleApiError(updateRes);
  }
}

export async function readSheetPreview(
  spreadsheetId: string,
  sheetName: string,
  accessToken: string,
  maxDataRows: number = 50
): Promise<SheetReadResult> {
  // Using just the quoted sheet title reads all populated cells without failing on narrow/short grids
  const safeRange = formatSheetA1Range(sheetName);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(
    safeRange
  )}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`;

  const res = await safeGoogleFetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw await parseGoogleApiError(res);
  }

  const data = (await res.json()) as { values?: unknown[][] };
  const normalized = normalizeSheetGrid(data.values, maxDataRows);

  return {
    sheetName,
    ...normalized,
  };
}

/**
 * Reads a sheet tab and automatically recovers when the cached tab name does not exist
 * in the real Google Sheet (e.g. saved before Google login or renamed externally).
 */
export async function readSheetWithAutoRecovery(
  spreadsheetId: string,
  requestedSheetName: string,
  accessToken: string,
  options?: { maxDataRows?: number; preferredGid?: number | null }
): Promise<SheetReadResult> {
  const maxDataRows = options?.maxDataRows ?? 50;

  if (requestedSheetName) {
    try {
      return await readSheetPreview(spreadsheetId, requestedSheetName, accessToken, maxDataRows);
    } catch (err) {
      // Only auto-recover when the sheet/range itself is invalid (HTTP 400).
      // Propagate auth (401/403), not-found (404), rate-limit, or network errors directly.
      if (!(err instanceof GoogleSheetsApiError) || err.status !== 400) {
        throw err;
      }
    }
  }

  const meta = await fetchSpreadsheetMetadata(spreadsheetId, accessToken);
  if (meta.sheetNames.length === 0) {
    throw new GoogleSheetsApiError(
      'Bảng tính Google Sheets không có trang tính (sheet) nào để đọc.',
      400,
      'EMPTY_SPREADSHEET',
      false
    );
  }

  const matchedByGid =
    options?.preferredGid !== null && options?.preferredGid !== undefined
      ? meta.sheets.find((s) => s.sheetId === options.preferredGid)?.title
      : undefined;

  const fallbackSheet =
    (requestedSheetName && meta.sheetNames.includes(requestedSheetName)
      ? requestedSheetName
      : undefined) ||
    matchedByGid ||
    meta.sheetNames[0];

  const result = await readSheetPreview(spreadsheetId, fallbackSheet, accessToken, maxDataRows);
  return {
    ...result,
    refreshedMetadata: meta,
  };
}

export interface AllSheetsReadResult {
  metadata: SpreadsheetMetadata;
  tabs: {
    sheetName: string;
    grid: NormalizedSheetGrid;
  }[];
}

/**
 * Fetches spreadsheet metadata and reads ALL populated tabs in a single batchGet call
 * so every linked FEC field (Quan_Trac, CAPA, Khu_Vuc, Thiet_Bi, Nhan_Su, etc.) can be synced at once.
 */
export async function readAllSheetsFromSpreadsheet(
  spreadsheetId: string,
  accessToken: string
): Promise<AllSheetsReadResult> {
  const metadata = await fetchSpreadsheetMetadata(spreadsheetId, accessToken);
  if (metadata.sheetNames.length === 0) {
    return { metadata, tabs: [] };
  }

  const params = new URLSearchParams();
  metadata.sheetNames.forEach((name) => {
    params.append('ranges', formatSheetA1Range(name));
  });
  params.set('majorDimension', 'ROWS');
  params.set('valueRenderOption', 'FORMATTED_VALUE');
  params.set('dateTimeRenderOption', 'FORMATTED_STRING');

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values:batchGet?${params.toString()}`;

  const res = await safeGoogleFetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw await parseGoogleApiError(res);
  }

  const data = (await res.json()) as {
    valueRanges?: { range?: string; values?: unknown[][] }[];
  };

  const valueRanges = data.valueRanges || [];
  const tabs = metadata.sheetNames.map((sheetName, idx) => ({
    sheetName,
    grid: normalizeSheetGrid(valueRanges[idx]?.values),
  }));

  return { metadata, tabs };
}

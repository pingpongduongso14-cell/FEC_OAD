import { SheetsSyncPayload } from '../domain/governanceData';

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetNames: string[];
}

async function parseGoogleApiError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { message?: string; status?: string } };
    if (res.status === 401) {
      return 'Phiên kết nối Google Sheets đã hết hạn. Vui lòng nhấn "Đăng nhập Google" để cấp lại quyền.';
    }
    if (res.status === 403) {
      return 'Tài khoản chưa cấp quyền chỉnh sửa Google Sheets hoặc không có quyền truy cập tệp này.';
    }
    if (res.status === 404) {
      return 'Không tìm thấy Google Sheet theo đường dẫn / ID đã nhập.';
    }
    return body.error?.message || `Lỗi Google Sheets API (HTTP ${res.status}).`;
  } catch {
    return `Lỗi Google Sheets API (HTTP ${res.status}).`;
  }
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error(await parseGoogleApiError(res));
  }

  const data = (await res.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  };

  const sheetNames = (data.sheets || [])
    .map((s) => s.properties?.title || '')
    .filter((name) => name.length > 0);

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'FEC ISO 17025/GLP',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetNames,
  };
}

export async function createFecSpreadsheet(
  title: string,
  payloads: SheetsSyncPayload[],
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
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
    throw new Error(await parseGoogleApiError(createRes));
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  };

  const spreadsheetId = created.spreadsheetId;
  const sheetNames = (created.sheets || [])
    .map((s) => s.properties?.title || '')
    .filter(Boolean);

  await writeBatchPayloads(spreadsheetId, payloads, accessToken);

  return {
    spreadsheetId,
    title: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetNames,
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
    const addRes = await fetch(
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
      throw new Error(await parseGoogleApiError(addRes));
    }
  }

  // Clear target tabs before writing standardized FEC rows
  const clearRes = await fetch(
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
        ranges: payloads.map((p) => `'${p.sheetName}'!A:Z`),
      }),
    }
  );

  if (!clearRes.ok) {
    throw new Error(await parseGoogleApiError(clearRes));
  }

  await writeBatchPayloads(spreadsheetId, payloads, accessToken);

  return Array.from(new Set([...existingSheetNames, ...missingSheets]));
}

async function writeBatchPayloads(
  spreadsheetId: string,
  payloads: SheetsSyncPayload[],
  accessToken: string
): Promise<void> {
  const updateRes = await fetch(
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
          range: `'${p.sheetName}'!A1`,
          majorDimension: 'ROWS',
          values: p.values,
        })),
      }),
    }
  );

  if (!updateRes.ok) {
    throw new Error(await parseGoogleApiError(updateRes));
  }
}

export async function readSheetPreview(
  spreadsheetId: string,
  sheetName: string,
  accessToken: string,
  maxRows: number = 25
): Promise<string[][]> {
  const safeRange = `'${sheetName.replace(/'/g, "''")}'!A1:N${maxRows}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(safeRange)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error(await parseGoogleApiError(res));
  }

  const data = (await res.json()) as { values?: unknown[][] };
  return (data.values || []).map((row) => row.map((cell) => String(cell ?? '')));
}

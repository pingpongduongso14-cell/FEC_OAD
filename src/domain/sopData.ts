import { MonitoringCategory } from './types';

export interface SopBranch {
  id: MonitoringCategory;
  code: string;
  domain: string;
  title: string;
  step1: string[];
  step2: string[];
  step3: string[];
  passAction: string;
  failAction: string[];
  formRef: string;
}

export const SOP_BRANCHES: SopBranch[] = [
  {
    id: 'temp_rh',
    code: '4.1',
    domain: 'Lab Sinh & Hóa',
    title: 'Nhiệt độ & Độ ẩm',
    step1: [
      'Theo dõi hàng ngày (Sáng / Chiều).',
      'Áp dụng: Khu vực thử nghiệm Sinh & Hóa của Phòng HCNSTP.',
    ],
    step2: [
      'Ghi nhận nhiệt độ (°C) và độ ẩm (%RH) bằng nhiệt ẩm kế đã hiệu chuẩn tại từng khu vực.',
    ],
    step3: [
      'Khu vực thử nghiệm: 18–27 °C; Độ ẩm ≤ 70%.',
      'Khu vực lưu hóa chất/Môi trường nuôi cấy chưa pha: ≤ 25 °C; Độ ẩm < 60%.',
      'Phòng cân (Lab Hóa): 20–25 °C; Độ ẩm: 35–60%.',
    ],
    passAction: 'Duy trì theo dõi hàng ngày và ghi nhận vào Sổ theo dõi kiểm soát môi trường.',
    failAction: [
      'RH > 70%: Tăng cường kiểm tra TPC và Nấm mốc/men.',
      'RH ≥ 60%: Kiểm tra độ đông vón và hiệu năng môi trường nuôi cấy.',
      'RH vượt ngưỡng (35–60%): Tạm ngưng cân, kiểm tra lại độ ổn định.',
    ],
    formRef: 'Biểu mẫu: BMCL 05/23 - LBH:01',
  },
  {
    id: 'surface_micro',
    code: '4.2',
    domain: 'Lab Sinh',
    title: 'Vi sinh bề mặt',
    step1: [
      'Thực hiện sau khử trùng, lau chùi (HDVS 002).',
      'TPC / Nấm men-mốc: 1 tuần/lần.',
      'VSV gây bệnh / DNA: 1 tháng/lần (hoặc khi có yêu cầu).',
    ],
    step2: [
      'Lấy mẫu 2–5 điểm/bàn, tủ:',
      'Đĩa tiếp xúc (25 cm², ấn 10–15 giây).',
      'Tăm bông (100 cm², 10 mL dịch).',
      'Gạc vải 2x2 cm (200 cm², 25 mL canh thang).',
    ],
    step3: [
      'Tủ an toàn sinh học (BSC): < 1 CFU/cm².',
      'Xử lý / cân / cấy / ly trích: ≤ 5 CFU/cm².',
      'Khu vực khác: ≤ 10 CFU/cm².',
      'VSV gây bệnh / DNA: Không được có.',
    ],
    passAction: 'Lưu hồ sơ: Phiếu kiểm tra vi sinh bề mặt BHVS 001/1.',
    failAction: [
      'Thực hiện lại quá trình lau chùi, khử trùng (HDVS 002) để tìm nguyên nhân và kiểm tra lại.',
    ],
    formRef: 'Biểu mẫu: BHVS 001/1 - LBH: 08',
  },
  {
    id: 'air_micro',
    code: '4.3',
    domain: 'Lab Sinh',
    title: 'Vi sinh không khí',
    step1: [
      'Thực hiện sau vận hành đèn UV (HDVS 002).',
      'TPC / Nấm men-mốc: 1 tuần/lần.',
      'VSV gây bệnh / DNA: 1 tháng/lần (hoặc khi có yêu cầu).',
    ],
    step2: [
      'Lắng bụi: đặt đĩa mở nắp (PCA, YGC/DG18/DRBC) + mẫu trắng.',
      'Hút bụi: máy hút không khí (CFU/m³).',
      'DNA ngoại nhiễm: ống 0,5 mL BPW mở 30 phút.',
    ],
    step3: [
      'Mẫu trắng (Blank): 0 | 0.',
      'Tủ ATSH: < 1 CFU/30p | < 1 CFU/m³.',
      'Xử lý / cấy / ly trích: ≤ 5 CFU/15p | ≤ 10 CFU/m³.',
      'Khu vực khác: ≤ 15 CFU/15p | ≤ 30 CFU/m³ (Nấm ≤ 5).',
    ],
    passAction: 'Lưu hồ sơ: Phiếu kiểm tra vi sinh không khí BHVS 001/2.',
    failAction: [
      'Khử trùng lại bằng 1 trong 3 cách:',
      '1. Chiếu UV 30 phút – 1 giờ.',
      '2. Xông Formol 40% (40 mL) + KMnO4 (20 g)/m³ (15–20 phút).',
      '3. Xịt phòng + lau sàn (HDVS 002) & kiểm tra lại.',
    ],
    formRef: 'Biểu mẫu: BHVS 001/2 - LBH: 08',
  },
  {
    id: 'uv_efficacy',
    code: '5',
    domain: 'Lab Sinh',
    title: 'Hiệu năng đèn UV',
    step1: [
      'Định kỳ: 1 tháng/lần.',
      'Chủng chuẩn Klebsiella aerogenes ATCC 13048 (0,5 mL chứa 200–250 CFU).',
      '4 đĩa thạch PCA (~20 mL/đĩa).',
    ],
    step2: [
      'Trải 0,5 mL dịch chủng lên 4 đĩa PCA, mở nắp.',
      '02 đĩa đặt dưới đèn UV (B); 02 đĩa ở ánh sáng thường (A) trong 2 phút.',
      'Đậy nắp, ủ ở 35 °C trong 24–48 giờ.',
    ],
    step3: [
      'Đếm số khuẩn lạc trung bình trên 2 nhóm đĩa A và B.',
      'Tỷ lệ diệt khuẩn (%) = [(A) - (B)] / A × 100%.',
      'Tiêu chí đạt: Tỷ lệ giảm ≥ 80%.',
    ],
    passAction: 'Lưu hồ sơ: Phiếu kiểm soát hiệu năng đèn cực tím BHVS 001/3.',
    failAction: [
      'Tỷ lệ diệt khuẩn < 80%: Tiến hành thay thế bóng đèn UV mới và kiểm tra lại.',
    ],
    formRef: 'Biểu mẫu: BHVS 001/3 - LBH: 00',
  },
];

export interface SopActionSuggestion {
  id: string;
  category: MonitoringCategory;
  categoryLabel: string;
  formRef: string;
  label: string;
  value: string;
}

function extractBranchActionValues(branch: SopBranch): string[] {
  const raw = branch.failAction.map((item) => item.trim()).filter(Boolean);
  if (raw.length <= 1) return raw;

  const first = raw[0];
  if (first.endsWith(':')) {
    const prefix = first.replace(/:$/, '').trim();
    const numberedItems = raw
      .slice(1)
      .map((line) => line.replace(/^\d+\.\s*/, '').trim())
      .filter(Boolean);
    if (numberedItems.length > 0) {
      const individual = numberedItems.map((item) => `Khử trùng lại: ${item}`);
      const combined = `${prefix}: ${numberedItems.join(' ')}`;
      return [...individual, combined];
    }
  }
  return raw;
}

export function getSopExceedanceSuggestionsForCategories(
  categories: MonitoringCategory[]
): SopActionSuggestion[] {
  const uniqueCategories = Array.from(new Set(categories));
  const targetCategories: MonitoringCategory[] =
    uniqueCategories.length > 0 ? uniqueCategories : ['temp_rh'];

  const results: SopActionSuggestion[] = [];
  for (const cat of targetCategories) {
    const branch = SOP_BRANCHES.find((b) => b.id === cat);
    if (!branch) continue;
    const actions = extractBranchActionValues(branch);
    actions.forEach((actionText, idx) => {
      results.push({
        id: `sop-act-${branch.id}-${idx}`,
        category: branch.id,
        categoryLabel: branch.title,
        formRef: branch.formRef,
        label: actionText,
        value: actionText,
      });
    });
  }
  return results;
}

export function hasExceedanceSuggestion(
  currentValue: string,
  suggestionValue: string
): boolean {
  const target = suggestionValue.trim();
  const trimmed = currentValue.trim();
  if (!target || !trimmed) return false;
  return trimmed === target || trimmed.includes(target);
}

export function toggleExceedanceSuggestion(
  currentValue: string,
  suggestionValue: string,
  maxLength = 400
): string {
  const target = suggestionValue.trim();
  if (!target) return currentValue;
  const trimmed = currentValue.trim();
  if (!trimmed) return target.slice(0, maxLength);
  if (trimmed === target) return '';

  const idx = trimmed.indexOf(target);
  if (idx !== -1) {
    const before = trimmed.slice(0, idx).replace(/\s*[·;]\s*$/, '').trim();
    const after = trimmed.slice(idx + target.length).replace(/^\s*[·;]\s*/, '').trim();
    return [before, after].filter(Boolean).join(' · ');
  }

  const candidate = `${trimmed} · ${target}`;
  if (candidate.length <= maxLength) return candidate;
  return trimmed;
}

export function applyAllExceedanceSuggestions(
  currentValue: string,
  suggestions: SopActionSuggestion[],
  maxLength = 400
): string {
  let next = currentValue.trim();
  for (const s of suggestions) {
    if (!hasExceedanceSuggestion(next, s.value)) {
      const candidate = next ? `${next} · ${s.value}` : s.value;
      if (candidate.length <= maxLength) {
        next = candidate;
      }
    }
  }
  return next;
}

export const ACCEPTANCE_CRITERIA_MAX_LENGTH = 4000;

export interface AcceptanceCriteriaSuggestion {
  id: string;
  label: string;
  value: string;
}

export function buildAcceptanceCriteriaSuggestions(
  category: 'surface_micro' | 'air_micro' | 'uv_efficacy',
  presetLabels: Array<{ id: string; label: string }>
): AcceptanceCriteriaSuggestion[] {
  const seen = new Set<string>();
  const out: AcceptanceCriteriaSuggestion[] = [];
  const pushUnique = (id: string, raw: string) => {
    const clean = raw.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ id, label: clean, value: clean });
  };

  if (category === 'air_micro') {
    pushUnique('acc-air-blank', 'Mẫu trắng (Blank): 0 CFU');
  }

  for (const item of presetLabels) {
    pushUnique(`acc-${category}-${item.id}`, item.label);
  }

  if (category === 'surface_micro') {
    pushUnique('acc-surface-pathogen', 'VSV gây bệnh / DNA: Không phát hiện (KPH)');
  } else if (category === 'air_micro') {
    pushUnique('acc-air-pathogen', 'VSV gây bệnh / DNA: Không phát hiện (KPH)');
  }

  return out;
}

export function hasAcceptanceSuggestion(
  currentValue: string,
  suggestionValue: string
): boolean {
  return hasExceedanceSuggestion(currentValue, suggestionValue);
}

export function toggleAcceptanceSuggestion(
  currentValue: string,
  suggestionValue: string,
  maxLength = ACCEPTANCE_CRITERIA_MAX_LENGTH
): string {
  return toggleExceedanceSuggestion(currentValue, suggestionValue, maxLength);
}

export function applyAllAcceptanceSuggestions(
  currentValue: string,
  suggestions: AcceptanceCriteriaSuggestion[],
  maxLength = ACCEPTANCE_CRITERIA_MAX_LENGTH
): string {
  let next = currentValue.trim();
  for (const s of suggestions) {
    if (!hasAcceptanceSuggestion(next, s.value)) {
      const candidate = next ? `${next} · ${s.value}` : s.value;
      if (candidate.length <= maxLength) {
        next = candidate;
      }
    }
  }
  return next;
}

/**
 * Splits a delimiter-joined (` · `) multi-select string into unique trimmed tokens.
 */
export function parseMultiSelectTokens(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/\s*·\s*/)) {
    const clean = part.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

/**
 * Toggles an exact token inside a delimiter-joined (` · `) multi-select string.
 */
export function toggleMultiSelectToken(
  currentValue: string,
  token: string,
  maxLength = 400
): string {
  const clean = token.trim();
  if (!clean) return currentValue;
  const list = parseMultiSelectTokens(currentValue);
  const idx = list.indexOf(clean);
  if (idx !== -1) {
    list.splice(idx, 1);
  } else {
    list.push(clean);
  }
  return list.join(' · ').slice(0, maxLength);
}



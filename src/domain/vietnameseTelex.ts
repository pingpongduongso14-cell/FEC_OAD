/**
 * Pure Vietnamese Telex input engine & diacritic utilities.
 * Designed for direct in-field Vietnamese typing without interfering with OS IMEs or paste.
 */

type ToneKey = 's' | 'f' | 'r' | 'x' | 'j';

const VOWEL_TABLE: Record<string, [string, string, string, string, string, string]> = {
  // [plain, sắc(s), huyền(f), hỏi(r), ngã(x), nặng(j)]
  a: ['a', 'á', 'à', 'ả', 'ã', 'ạ'],
  ă: ['ă', 'ắ', 'ằ', 'ẳ', 'ẵ', 'ặ'],
  â: ['â', 'ấ', 'ầ', 'ẩ', 'ẫ', 'ậ'],
  e: ['e', 'é', 'è', 'ẻ', 'ẽ', 'ẹ'],
  ê: ['ê', 'ế', 'ề', 'ể', 'ễ', 'ệ'],
  i: ['i', 'í', 'ì', 'ỉ', 'ĩ', 'ị'],
  o: ['o', 'ó', 'ò', 'ỏ', 'õ', 'ọ'],
  ô: ['ô', 'ố', 'ồ', 'ổ', 'ỗ', 'ộ'],
  ơ: ['ơ', 'ớ', 'ờ', 'ở', 'ỡ', 'ợ'],
  u: ['u', 'ú', 'ù', 'ủ', 'ũ', 'ụ'],
  ư: ['ư', 'ứ', 'ừ', 'ử', 'ữ', 'ự'],
  y: ['y', 'ý', 'ỳ', 'ỷ', 'ỹ', 'ỵ'],
  A: ['A', 'Á', 'À', 'Ả', 'Ã', 'Ạ'],
  Ă: ['Ă', 'Ắ', 'Ằ', 'Ẳ', 'Ẵ', 'Ặ'],
  Â: ['Â', 'Ấ', 'Ầ', 'Ẩ', 'Ẫ', 'Ậ'],
  E: ['E', 'É', 'È', 'Ẻ', 'Ẽ', 'Ẹ'],
  Ê: ['Ê', 'Ế', 'Ề', 'Ể', 'Ễ', 'Ệ'],
  I: ['I', 'Í', 'Ì', 'Ỉ', 'Ĩ', 'Ị'],
  O: ['O', 'Ó', 'Ò', 'Ỏ', 'Õ', 'Ọ'],
  Ô: ['Ô', 'Ố', 'Ồ', 'Ổ', 'Ỗ', 'Ộ'],
  Ơ: ['Ơ', 'Ớ', 'Ờ', 'Ở', 'Ỡ', 'Ợ'],
  U: ['U', 'Ú', 'Ù', 'Ủ', 'Ũ', 'Ụ'],
  Ư: ['Ư', 'Ứ', 'Ừ', 'Ử', 'Ữ', 'Ự'],
  Y: ['Y', 'Ý', 'Ỳ', 'Ỷ', 'Ỹ', 'Ỵ'],
};

const TONE_INDEX: Record<ToneKey, number> = {
  s: 1,
  f: 2,
  r: 3,
  x: 4,
  j: 5,
};

const CHAR_TO_BASE_TONE = new Map<string, { base: string; tone: number }>();
for (const [base, forms] of Object.entries(VOWEL_TABLE)) {
  forms.forEach((ch, idx) => {
    CHAR_TO_BASE_TONE.set(ch, { base, tone: idx });
  });
}

const MODIFIED_BASES = new Set(['ă', 'â', 'ê', 'ô', 'ơ', 'ư', 'Ă', 'Â', 'Ê', 'Ô', 'Ơ', 'Ư']);

/**
 * Removes Vietnamese diacritics and converts đ/Đ -> d/D for accent-insensitive search & ASCII slugs.
 */
export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function isVowelChar(ch: string): boolean {
  return CHAR_TO_BASE_TONE.has(ch);
}

function setVowelTone(ch: string, toneIdx: number): string {
  const info = CHAR_TO_BASE_TONE.get(ch);
  if (!info) return ch;
  return VOWEL_TABLE[info.base][toneIdx] ?? ch;
}

function setVowelBase(ch: string, newBase: string): string {
  const info = CHAR_TO_BASE_TONE.get(ch);
  if (!info) return ch;
  const targetBase = ch === ch.toUpperCase() && ch !== ch.toLowerCase()
    ? newBase.toLocaleUpperCase('vi-VN')
    : newBase.toLocaleLowerCase('vi-VN');
  const forms = VOWEL_TABLE[targetBase];
  if (!forms) return ch;
  return forms[info.tone] ?? ch;
}

function findPrimaryVowelIndex(word: string): number {
  const chars = Array.from(word);
  const vowelIndices: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    if (isVowelChar(chars[i])) {
      vowelIndices.push(i);
    }
  }
  if (vowelIndices.length === 0) return -1;
  if (vowelIndices.length === 1) return vowelIndices[0];

  // Prioritize vowels with circumflex/horn/breve (â, ă, ê, ô, ơ, ư)
  for (let i = vowelIndices.length - 1; i >= 0; i--) {
    const idx = vowelIndices[i];
    const info = CHAR_TO_BASE_TONE.get(chars[idx]);
    if (info && MODIFIED_BASES.has(info.base)) {
      return idx;
    }
  }

  // Handle "qu" and "gi" clusters where u/i acts as consonant glide
  const firstIdx = vowelIndices[0];
  if (firstIdx > 0) {
    const prev = chars[firstIdx - 1].toLowerCase();
    const cur = CHAR_TO_BASE_TONE.get(chars[firstIdx])?.base.toLowerCase();
    if ((prev === 'q' && cur === 'u') || (prev === 'g' && cur === 'i')) {
      if (vowelIndices.length === 2) return vowelIndices[1];
      return vowelIndices[1];
    }
  }

  // If 3 vowels (e.g., oai, uye, yeu), middle vowel takes tone
  if (vowelIndices.length >= 3) {
    return vowelIndices[1];
  }

  // Two vowels: if followed by final consonant, second vowel takes tone; otherwise first vowel
  const lastVowelIdx = vowelIndices[vowelIndices.length - 1];
  const hasFinalConsonant = lastVowelIdx < chars.length - 1;
  return hasFinalConsonant ? vowelIndices[1] : vowelIndices[0];
}

function applyShapeToWord(word: string, key: string): string | null {
  const lowerKey = key.toLowerCase();
  const chars = Array.from(word);

  // dd -> đ / DD -> Đ (and đ + d -> dd undo)
  if (lowerKey === 'd') {
    for (let i = chars.length - 1; i >= 0; i--) {
      if (chars[i] === 'd') {
        chars[i] = 'đ';
        return chars.join('');
      }
      if (chars[i] === 'D') {
        chars[i] = 'Đ';
        return chars.join('');
      }
      if (chars[i] === 'đ' || chars[i] === 'Đ') {
        chars[i] = chars[i] === 'Đ' ? 'D' : 'd';
        return chars.join('') + key;
      }
    }
    return null;
  }

  // aa -> â, ee -> ê, oo -> ô (and undo on repeat)
  if (lowerKey === 'a' || lowerKey === 'e' || lowerKey === 'o') {
    const targetMap: Record<string, string> = { a: 'â', e: 'ê', o: 'ô' };
    const targetLower = targetMap[lowerKey];
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = CHAR_TO_BASE_TONE.get(chars[i]);
      if (!info) continue;
      const baseLower = info.base.toLowerCase();
      if (baseLower === lowerKey) {
        chars[i] = setVowelBase(chars[i], targetLower);
        return chars.join('');
      }
      if (baseLower === targetLower) {
        chars[i] = setVowelBase(chars[i], lowerKey);
        return chars.join('') + key;
      }
    }
    return null;
  }

  // w -> ă (from a), ơ (from o), ư (from u), or uo -> ươ
  if (lowerKey === 'w') {
    // Check "uo" -> "ươ" cluster first
    for (let i = chars.length - 2; i >= 0; i--) {
      const info1 = CHAR_TO_BASE_TONE.get(chars[i]);
      const info2 = CHAR_TO_BASE_TONE.get(chars[i + 1]);
      if (
        info1 &&
        info2 &&
        info1.base.toLowerCase() === 'u' &&
        info2.base.toLowerCase() === 'o'
      ) {
        chars[i] = setVowelBase(chars[i], 'ư');
        chars[i + 1] = setVowelBase(chars[i + 1], 'ơ');
        return chars.join('');
      }
    }

    for (let i = chars.length - 1; i >= 0; i--) {
      const info = CHAR_TO_BASE_TONE.get(chars[i]);
      if (!info) continue;
      const b = info.base.toLowerCase();
      if (b === 'a') {
        chars[i] = setVowelBase(chars[i], 'ă');
        return chars.join('');
      }
      if (b === 'o') {
        chars[i] = setVowelBase(chars[i], 'ơ');
        return chars.join('');
      }
      if (b === 'u') {
        chars[i] = setVowelBase(chars[i], 'ư');
        return chars.join('');
      }
      if (b === 'ă' || b === 'ơ' || b === 'ư') {
        const revert = b === 'ă' ? 'a' : b === 'ơ' ? 'o' : 'u';
        chars[i] = setVowelBase(chars[i], revert);
        return chars.join('') + key;
      }
    }
    return null;
  }

  return null;
}

function applyToneToWord(word: string, key: string): string | null {
  const lowerKey = key.toLowerCase();
  const chars = Array.from(word);

  if (lowerKey === 'z') {
    let changed = false;
    for (let i = 0; i < chars.length; i++) {
      const info = CHAR_TO_BASE_TONE.get(chars[i]);
      if (info && info.tone !== 0) {
        chars[i] = setVowelTone(chars[i], 0);
        changed = true;
      }
    }
    return changed ? chars.join('') : null;
  }

  if (!(lowerKey in TONE_INDEX)) return null;
  const targetTone = TONE_INDEX[lowerKey as ToneKey];
  const vowelIdx = findPrimaryVowelIndex(word);
  if (vowelIdx === -1) return null;

  // Check if any vowel in the word already has this exact tone -> undo and append raw key
  let existingToneIdx = -1;
  let existingTone = 0;
  for (let i = 0; i < chars.length; i++) {
    const info = CHAR_TO_BASE_TONE.get(chars[i]);
    if (info && info.tone !== 0) {
      existingToneIdx = i;
      existingTone = info.tone;
      break;
    }
  }

  if (existingTone === targetTone && existingToneIdx !== -1) {
    chars[existingToneIdx] = setVowelTone(chars[existingToneIdx], 0);
    return chars.join('') + key;
  }

  // Clear old tone if moving to primary vowel
  if (existingToneIdx !== -1) {
    chars[existingToneIdx] = setVowelTone(chars[existingToneIdx], 0);
  }
  chars[vowelIdx] = setVowelTone(chars[vowelIdx], targetTone);
  return chars.join('');
}

/**
 * Applies Vietnamese Telex rules when a single ASCII letter is typed at the end of a word.
 * Leaves deletion, paste, multi-char inserts, and non-letter characters untouched.
 */
export function applyVietnameseTelexStep(
  prevValue: string,
  nextValue: string,
  caretPos?: number
): { value: string; caret: number } {
  // Only transform single-character insertions
  if (nextValue.length !== prevValue.length + 1) {
    return { value: nextValue, caret: caretPos ?? nextValue.length };
  }

  const insertPos =
    typeof caretPos === 'number' && caretPos > 0 && caretPos <= nextValue.length
      ? caretPos - 1
      : nextValue.length - 1;

  // Verify the change was indeed a 1-char insert at insertPos
  if (
    nextValue.slice(0, insertPos) !== prevValue.slice(0, insertPos) ||
    nextValue.slice(insertPos + 1) !== prevValue.slice(insertPos)
  ) {
    return { value: nextValue, caret: caretPos ?? nextValue.length };
  }

  const typedChar = nextValue[insertPos];
  if (!/^[a-zA-Z]$/.test(typedChar)) {
    return { value: nextValue, caret: insertPos + 1 };
  }

  const beforeInsert = nextValue.slice(0, insertPos);
  const afterInsert = nextValue.slice(insertPos + 1);

  // Extract the current word token (letters only, stops at space, hyphen, underscore, digit, etc.)
  const match = beforeInsert.match(/([\p{L}]+)$/u);
  if (!match) {
    return { value: nextValue, caret: insertPos + 1 };
  }

  const word = match[1];
  const prefix = beforeInsert.slice(0, beforeInsert.length - word.length);

  // Try shape keys first (d, a, e, o, w), then tone keys (s, f, r, x, j, z)
  const shaped = applyShapeToWord(word, typedChar);
  if (shaped !== null) {
    const newBefore = prefix + shaped;
    return { value: newBefore + afterInsert, caret: newBefore.length };
  }

  const toned = applyToneToWord(word, typedChar);
  if (toned !== null) {
    const newBefore = prefix + toned;
    return { value: newBefore + afterInsert, caret: newBefore.length };
  }

  return { value: nextValue, caret: insertPos + 1 };
}

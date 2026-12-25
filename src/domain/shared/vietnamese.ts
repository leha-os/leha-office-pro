// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0

const VN_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const VN_SCALES = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function readVietnameseTriple(num: number, full: boolean): string {
  const hundreds = Math.floor(num / 100);
  const tens = Math.floor((num % 100) / 10);
  const units = num % 10;
  const parts: string[] = [];

  if (hundreds > 0 || full) {
    parts.push(`${VN_DIGITS[hundreds]} trăm`);
  }

  if (tens === 0) {
    if (units > 0 && (hundreds > 0 || full)) {
      parts.push('lẻ');
    }
  } else if (tens === 1) {
    parts.push('mười');
  } else {
    parts.push(`${VN_DIGITS[tens]} mươi`);
  }

  if (units > 0) {
    if (units === 1 && tens >= 2) {
      parts.push('mốt');
    } else if (units === 4 && tens >= 2) {
      parts.push('tư');
    } else if (units === 5 && tens >= 1) {
      parts.push('lăm');
    } else {
      parts.push(VN_DIGITS[units]);
    }
  }

  return parts.join(' ');
}

export function numberToVietnameseWords(amount: number, currency: 'VND' | 'USD' | 'EUR' | 'NONE' = 'VND'): string {
  if (!Number.isFinite(amount)) return '';
  const negative = amount < 0;
  const abs = Math.abs(Math.round(amount * 100) / 100);
  const intPart = Math.floor(abs);
  const decPart = Math.round((abs - intPart) * 100);

  const unitLabel = currency === 'VND' ? 'đồng' : currency === 'USD' ? 'đô la Mỹ' : currency === 'EUR' ? 'euro' : '';
  const subLabel = currency === 'VND' ? 'xu' : 'cent';

  if (intPart === 0 && decPart === 0) {
    const zero = `Không${unitLabel ? ` ${unitLabel}` : ''}${currency === 'VND' ? ' chẵn' : ''}`;
    return `${zero}.`;
  }

  const groups: number[] = [];
  let rem = intPart;
  while (rem > 0) {
    groups.push(rem % 1000);
    rem = Math.floor(rem / 1000);
  }

  const words: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    const isFull = i < groups.length - 1;
    const tripleText = readVietnameseTriple(g, isFull);
    const scale = VN_SCALES[i] ?? '';
    words.push(scale ? `${tripleText} ${scale}` : tripleText);
  }

  let result = words.join(' ').trim() || 'không';
  if (negative) result = `âm ${result}`;
  result = result.charAt(0).toUpperCase() + result.slice(1);

  if (unitLabel) result += ` ${unitLabel}`;
  if (decPart > 0 && currency !== 'NONE') {
    result += ` và ${readVietnameseTriple(decPart, false)} ${subLabel}`;
  } else if (currency === 'VND') {
    result += ' chẵn';
  }
  return `${result.replace(/\s+/g, ' ').trim()}.`;
}

const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const EN_SCALES = ['', 'thousand', 'million', 'billion', 'trillion'];

function readEnglishTriple(num: number): string {
  const hundreds = Math.floor(num / 100);
  const rem = num % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${EN_ONES[hundreds]} hundred`);
  if (rem > 0) {
    if (rem < 20) {
      parts.push(EN_ONES[rem]);
    } else {
      const t = Math.floor(rem / 10);
      const u = rem % 10;
      parts.push(u > 0 ? `${EN_TENS[t]}-${EN_ONES[u]}` : EN_TENS[t]);
    }
  }
  return parts.join(' ');
}

export function numberToEnglishWords(amount: number, currency: 'VND' | 'USD' | 'EUR' | 'NONE' = 'VND'): string {
  if (!Number.isFinite(amount)) return '';
  const negative = amount < 0;
  const abs = Math.abs(Math.round(amount * 100) / 100);
  const intPart = Math.floor(abs);
  const decPart = Math.round((abs - intPart) * 100);

  const labelMap: Record<string, string> = {
    VND: 'Vietnamese Dong',
    USD: intPart === 1 ? 'US Dollar' : 'US Dollars',
    EUR: intPart === 1 ? 'Euro' : 'Euros',
    NONE: '',
  };

  let text = 'zero';
  if (intPart > 0) {
    const groups: number[] = [];
    let rem = intPart;
    while (rem > 0) {
      groups.push(rem % 1000);
      rem = Math.floor(rem / 1000);
    }
    const parts: string[] = [];
    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i] === 0) continue;
      const scale = EN_SCALES[i] ?? '';
      parts.push(scale ? `${readEnglishTriple(groups[i])} ${scale}` : readEnglishTriple(groups[i]));
    }
    text = parts.join(' ');
  }

  if (negative) text = `minus ${text}`;
  text = text.charAt(0).toUpperCase() + text.slice(1);
  const label = labelMap[currency];
  if (label) text += ` ${label}`;
  if (decPart > 0 && currency !== 'NONE') {
    const sub = currency === 'VND' ? 'xu' : decPart === 1 ? 'cent' : 'cents';
    text += ` and ${readEnglishTriple(decPart)} ${sub}`;
  } else if (currency !== 'NONE') {
    text += ' only';
  }
  return `${text}.`;
}

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function normalizeVietnameseName(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .split(' ')
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

export function toFileSlug(input: string): string {
  return stripVietnameseDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeTaxCode(mst: string): string {
  return mst.trim().replace(/\s+/g, '').replace(/[–—]/g, '-');
}

/**
 * Validates Vietnamese Enterprise Tax Code (MST) using official modulo-11 check digit
 * on the first 10 digits, plus optional 3-digit branch suffix.
 */
export function validateVietnameseTaxCode(mst: string): { valid: boolean; normalized: string; reason?: string } {
  const normalized = normalizeTaxCode(mst);
  if (!/^\d{10}(-\d{3})?$/.test(normalized)) {
    return { valid: false, normalized, reason: 'Invalid format (expected 10 digits or 10 digits + -XXX branch).' };
  }
  const weights = [31, 29, 23, 19, 17, 13, 7, 5, 3];
  const digits = normalized.slice(0, 10).split('').map(Number);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += digits[i] * weights[i];
  }
  const expected = 10 - (sum % 11);
  if (expected === 10) {
    return { valid: false, normalized, reason: 'Check digit modulo-11 yielded 10 (invalid base tax code).' };
  }
  if (digits[9] !== expected) {
    return {
      valid: false,
      normalized,
      reason: `Check digit mismatch (found ${digits[9]}, expected ${expected}).`,
    };
  }
  return { valid: true, normalized };
}

export function validateVietnameseCccd(cccd: string): boolean {
  return /^\d{12}$/.test(cccd.trim());
}

// Mapping tables for legacy Vietnamese encodings (TCVN3/ABC and VNI-Windows) to Unicode.
const UNICODE_CHARS =
  'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ' +
  'ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ';

const TCVN3_CHARS = [
  'µ', '¸', '¶', '·', '¹', '¨', '»', '¾', '¼', '½', 'Æ', '©', 'Ç', 'Ê', 'È', 'É', 'Ë',
  'Ì', 'Ð', 'Î', 'Ï', 'Ñ', 'ª', 'Ò', 'Õ', 'Ó', 'Ô', 'Ö', '×', 'Ý', 'Ø', 'Ü', 'Þ',
  'ß', 'ã', 'á', 'â', 'ä', '«', 'å', 'è', 'æ', 'ç', 'é', '¬', 'ê', 'í', 'ë', 'ì', 'î',
  'ï', 'ó', 'ñ', 'ò', 'ô', '­', 'õ', 'ø', 'ö', '÷', 'ù', 'ú', 'ý', 'û', 'ü', 'þ', '®',
  'µ', '¸', '¶', '·', '¹', '¡', '»', '¾', '¼', '½', 'Æ', '¢', 'Ç', 'Ê', 'È', 'É', 'Ë',
  'Ì', 'Ð', 'Î', 'Ï', 'Ñ', '£', 'Ò', 'Õ', 'Ó', 'Ô', 'Ö', '×', 'Ý', 'Ø', 'Ü', 'Þ',
  'ß', 'ã', 'á', 'â', 'ä', '¤', 'å', 'è', 'æ', 'ç', 'é', '¥', 'ê', 'í', 'ë', 'ì', 'î',
  'ï', 'ó', 'ñ', 'ò', 'ô', '¦', 'õ', 'ø', 'ö', '÷', 'ù', 'ú', 'ý', 'û', 'ü', 'þ', '§',
];

const VNI_TOKENS = [
  'aø', 'aù', 'aû', 'aõ', 'aï', 'aê', 'aè', 'aé', 'aú', 'aü', 'aë', 'aâ', 'aà', 'aá', 'aå', 'aã', 'aä',
  'eø', 'eù', 'eû', 'eõ', 'eï', 'eâ', 'eà', 'eá', 'eå', 'eã', 'eä', 'ì', 'í', 'æ', 'ó', 'ò',
  'oø', 'où', 'oû', 'oõ', 'oï', 'oâ', 'oà', 'oá', 'oå', 'oã', 'oä', 'ô', 'ôø', 'ôù', 'ôû', 'ôõ', 'ôï',
  'uø', 'uù', 'uû', 'uõ', 'uï', 'ö', 'öø', 'öù', 'öû', 'öõ', 'öï', 'yø', 'yù', 'yû', 'yõ', 'î', 'ñ',
  'AØ', 'AÙ', 'AÛ', 'AÕ', 'AÏ', 'AÊ', 'AÈ', 'AÉ', 'AÚ', 'AÜ', 'AË', 'AÂ', 'AÀ', 'AÁ', 'AÅ', 'AÃ', 'AÄ',
  'EØ', 'EÙ', 'EÛ', 'EÕ', 'EÏ', 'EÂ', 'EÀ', 'EÁ', 'EÅ', 'EÃ', 'EÄ', 'Ì', 'Í', 'Æ', 'Ó', 'Ò',
  'OØ', 'OÙ', 'OÛ', 'OÕ', 'OÏ', 'OÂ', 'OÀ', 'OÁ', 'OÅ', 'OÃ', 'OÄ', 'Ô', 'ÔØ', 'ÔÙ', 'ÔÛ', 'ÔÕ', 'ÔÏ',
  'UØ', 'UÙ', 'UÛ', 'UÕ', 'UÏ', 'Ö', 'ÖØ', 'ÖÙ', 'ÖÛ', 'ÖÕ', 'ÖÏ', 'YØ', 'YÙ', 'YÛ', 'YÕ', 'Î', 'Ñ',
];

export type VietnameseEncoding = 'UNICODE' | 'TCVN3' | 'VNI';

const UNICODE_TO_TCVN3 = new Map<string, string>();
const TCVN3_LOWER_TO_UNICODE = new Map<string, string>();
const UNICODE_TO_VNI = new Map<string, string>();
const VNI_TO_UNICODE = new Map<string, string>();

Array.from(UNICODE_CHARS).forEach((ch, idx) => {
  UNICODE_TO_TCVN3.set(ch, TCVN3_CHARS[idx]);
  if (idx < 67) {
    TCVN3_LOWER_TO_UNICODE.set(TCVN3_CHARS[idx], ch);
  } else if (['¡', '¢', '£', '¤', '¥', '¦', '§'].includes(TCVN3_CHARS[idx])) {
    TCVN3_LOWER_TO_UNICODE.set(TCVN3_CHARS[idx], ch);
  }
  UNICODE_TO_VNI.set(ch, VNI_TOKENS[idx]);
  VNI_TO_UNICODE.set(VNI_TOKENS[idx], ch);
});

const VNI_SORTED_TOKENS = [...VNI_TOKENS].sort((a, b) => b.length - a.length);

export function convertVietnameseEncoding(text: string, from: VietnameseEncoding, to: VietnameseEncoding): string {
  if (from === to || !text) return text;

  let unicode = text;
  if (from === 'TCVN3') {
    unicode = Array.from(text)
      .map((ch) => TCVN3_LOWER_TO_UNICODE.get(ch) ?? ch)
      .join('');
  } else if (from === 'VNI') {
    let out = '';
    let i = 0;
    while (i < text.length) {
      let matched = false;
      for (const token of VNI_SORTED_TOKENS) {
        if (text.startsWith(token, i)) {
          out += VNI_TO_UNICODE.get(token) ?? token;
          i += token.length;
          matched = true;
          break;
        }
      }
      if (!matched) {
        out += text[i];
        i += 1;
      }
    }
    unicode = out;
  }

  if (to === 'UNICODE') return unicode;
  if (to === 'TCVN3') {
    return Array.from(unicode)
      .map((ch) => UNICODE_TO_TCVN3.get(ch) ?? ch)
      .join('');
  }
  return Array.from(unicode)
    .map((ch) => UNICODE_TO_VNI.get(ch) ?? ch)
    .join('');
}

export function normalizeVietnameseDate(input: string): string {
  const s = input.trim();
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
}

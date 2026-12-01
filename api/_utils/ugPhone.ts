/**
 * Phone numbers for PLCC (Uganda, +256), while still accepting US numbers
 * for members abroad.
 *
 *   0772 557842       → +256772557842   (local Ugandan format)
 *   772 557842        → +256772557842
 *   256 772 557842    → +256772557842
 *   +256 772 557842   → +256772557842
 *   (508) 555-1234    → +15085551234    (US, 10 digits not starting with 0)
 *   +44 7911 123456   → +447911123456   (any number typed with +)
 */

import { parsePhoneNumberFromString } from './phoneLib.js';

export const HOME_COUNTRY_CODE = '256';

/** Placeholder for phone inputs. */
export const PHONE_PLACEHOLDER = '0772 123456';

/**
 * A Ugandan number typed while "United States / Canada" was picked, e.g. +1 0772 557842
 * or +1 772 557842. US/Canada numbers never start with 0 and always have 10 digits, so
 * these can only be Ugandan. `national` = the digits after the 1. Null if not that case.
 */
export function ugandaFromUsMisdial(national: string): string | null {
  let n = String(national || '').replace(/\D/g, '');
  if (n.length === 10 && n.startsWith('0')) n = n.slice(1);
  else if (n.length !== 9) return null;
  if (!/^[237]/.test(n)) return null;
  const e164 = `+${HOME_COUNTRY_CODE}${n}`;
  try {
    const p = parsePhoneNumberFromString(e164);
    if (p && !p.isValid()) return null;
  } catch {
    /* keep the simple rule */
  }
  return e164;
}

/**
 * Any country's number → E.164. A number without a + code is read as Ugandan
 * (or as `defaultCountry` when the person picked their country). Older US-style
 * numbers saved before country codes still resolve the way they always did.
 */
export function toE164Intl(raw: unknown, defaultCountry: string = 'UG'): string | null {
  const s = String(raw ?? '').trim();
  let d = s.replace(/\D/g, '');
  if (!d) return null;
  try {
    const parsed = parsePhoneNumberFromString(s.replace(/^00/, '+'), (defaultCountry || 'UG') as any);
    if (parsed && parsed.isValid()) return parsed.number;
    if (s.length === 10 && /^[2-9]\d+$/.test(s)) {
      const northAmerican = parsePhoneNumberFromString(`+1${s}`);
      if (northAmerican?.isValid()) return northAmerican.number;
    }
    if (/^[1-9]\d+$/.test(s)) {
      const international = parsePhoneNumberFromString(`+${s}`);
      if (international?.isValid()) return international.number;
    }
  } catch {
    /* fall through to the older rules */
  }
  const ok = (x: string) => (x.length >= 8 && x.length <= 15 ? `+${x}` : null);

  // "+1 0772 557842": a Ugandan number with United States picked (no real US number looks like this).
  const plain = d.startsWith('00') ? d.slice(2) : d;
  if ((s.startsWith('+') || d.startsWith('00') || plain.length === 11) && plain.startsWith('1')) {
    const ug = ugandaFromUsMisdial(plain.slice(1));
    if (ug) return ug;
  }

  if (s.startsWith('+')) return ok(d);
  if (d.startsWith('00')) return ok(d.slice(2));
  if (d.startsWith(HOME_COUNTRY_CODE) && d.length === 12) return `+${d}`;
  if (d.length === 10 && d.startsWith('0')) return `+${HOME_COUNTRY_CODE}${d.slice(1)}`;
  if (d.length === 9 && /^[2-7]/.test(d)) return `+${HOME_COUNTRY_CODE}${d}`;
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith('1')) return `+${d}`;
  return d.length >= 11 ? ok(d) : null;
}

/** New registrations must supply a valid number. Existing sign-ins retain legacy formats. */
export function isValidSignupPhone(raw: unknown): boolean {
  const text = String(raw ?? '').trim();
  if (!/^\+?[\d(). -]+$/.test(text)) return false;
  const number = toE164Intl(text);
  return Boolean(number && parsePhoneNumberFromString(number)?.isValid());
}

/** True for a full Ugandan number (+256 and 9 more digits). */
export function isUgandanE164(e164: string | null | undefined): boolean {
  return /^\+256\d{9}$/.test(String(e164 || ''));
}

/** "+256 772 557 842", "+1 (508) 555-1234", "+44 7911 123456", or the input as typed. */
export function formatPhoneForDisplay(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const e164 = toE164Intl(s);
  if (e164 && !isUgandanE164(e164) && !(e164.startsWith('+1') && e164.length === 12)) {
    try {
      const parsed = parsePhoneNumberFromString(e164);
      if (parsed && parsed.isValid()) return parsed.formatInternational();
    } catch {
      /* show as stored */
    }
  }
  const d = (e164 || '').replace(/\D/g, '');
  if (e164 && isUgandanE164(e164)) {
    return `+256 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;
  }
  if (e164 && d.length === 11 && d.startsWith('1')) {
    return `+1 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  }
  return e164 || s;
}

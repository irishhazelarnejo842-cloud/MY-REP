import type {AttendanceRecord, TimeFormat} from '../types/attendance';

export const MANILA_TIMEZONE = 'Asia/Manila';

export interface ManilaClockParts {
  hours12: string;
  hours24: string;
  minutes: string;
  seconds: string;
  ampm: 'AM' | 'PM';
  time12h: string;
  time24h: string;
  dayName: string;
  fullDate: string;
  shortDate: string;
  dateKey: string;
  timestampMs: number;
}

function getPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((p) => p.type === type)?.value ?? '';
}

export function getManilaClockParts(dateInput: Date | number = new Date()): ManilaClockParts {
  const date = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  const timestampMs = date.getTime();

  const timeParts12 = new Intl.DateTimeFormat('en-PH', {
    timeZone: MANILA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).formatToParts(date);

  const timeParts24 = new Intl.DateTimeFormat('en-GB', {
    timeZone: MANILA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const dateParts = new Intl.DateTimeFormat('en-PH', {
    timeZone: MANILA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
  }).formatToParts(date);

  const hours12 = getPart(timeParts12, 'hour').padStart(2, '0');
  const minutes = getPart(timeParts12, 'minute').padStart(2, '0');
  const seconds = getPart(timeParts12, 'second').padStart(2, '0');
  const dayPeriodRaw = getPart(timeParts12, 'dayPeriod').toUpperCase();
  const ampm: 'AM' | 'PM' = dayPeriodRaw.includes('PM') ? 'PM' : 'AM';

  const hours24 = getPart(timeParts24, 'hour').padStart(2, '0');

  const year = getPart(dateParts, 'year');
  const month = getPart(dateParts, 'month').padStart(2, '0');
  const day = getPart(dateParts, 'day').padStart(2, '0');
  const dayName = getPart(dateParts, 'weekday');

  const fullDate = new Intl.DateTimeFormat('en-PH', {
    timeZone: MANILA_TIMEZONE,
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);

  const shortDate = new Intl.DateTimeFormat('en-PH', {
    timeZone: MANILA_TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);

  return {
    hours12,
    hours24,
    minutes,
    seconds,
    ampm,
    time12h: `${hours12}:${minutes}:${seconds} ${ampm}`,
    time24h: `${hours24}:${minutes}:${seconds}`,
    dayName,
    fullDate,
    shortDate,
    dateKey: `${year}-${month}-${day}`,
    timestampMs,
  };
}

export function formatRecordDisplayTime(record: Pick<AttendanceRecord, 'formattedTime12h' | 'formattedTime24h'>, format: TimeFormat): string {
  return format === '24h' ? record.formattedTime24h : record.formattedTime12h;
}

export function getManilaWeekDateKeys(referenceMs: number = Date.now()): Set<string> {
  const keys = new Set<string>();
  const refParts = getManilaClockParts(referenceMs);
  const [y, m, d] = refParts.dateKey.split('-').map(Number);
  const utcMidday = Date.UTC(y, m - 1, d, 12, 0, 0);
  const dayOfWeek = new Date(utcMidday).getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(utcMidday + (diffToMonday + i) * 86_400_000);
    const yy = dayDate.getUTCFullYear();
    const mm = String(dayDate.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dayDate.getUTCDate()).padStart(2, '0');
    keys.add(`${yy}-${mm}-${dd}`);
  }
  return keys;
}

export function getManilaMonthPrefix(referenceMs: number = Date.now()): string {
  return getManilaClockParts(referenceMs).dateKey.slice(0, 7);
}

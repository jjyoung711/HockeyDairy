/**
 * 현지 날짜 키 유틸리티.
 * 날짜는 항상 기기의 현지 연·월·일로 다루며 toISOString()을 쓰지 않는다.
 * (UTC 변환으로 하루 전·다음 날로 밀리는 문제를 막기 위해)
 */

/** 'YYYY-MM-DD' */
export type LocalDateKey = string;
/** 'YYYY-MM' */
export type YearMonthKey = string;

export interface LocalDateParts {
  year: number;
  /** 1~12 */
  month: number;
  day: number;
}

export interface YearMonthParts {
  year: number;
  month: number;
}

export const MIN_SUPPORTED_YEAR = 2000;
export const MAX_SUPPORTED_YEAR = 2100;
export const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'] as const;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function isSupportedYear(year: number): boolean {
  return Number.isInteger(year) && year >= MIN_SUPPORTED_YEAR && year <= MAX_SUPPORTED_YEAR;
}

/** month: 1~12 */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function toDateKey(parts: LocalDateParts): LocalDateKey {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function toMonthKey(year: number, month: number): YearMonthKey {
  return `${year}-${pad2(month)}`;
}

/** 형식과 실제 존재하는 날짜인지 모두 검사한다. */
export function parseDateKey(value: unknown): LocalDateParts | null {
  if (typeof value !== 'string') return null;
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isSupportedYear(year) || month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function isDateKey(value: unknown): value is LocalDateKey {
  return parseDateKey(value) !== null;
}

export function parseMonthKey(value: unknown): YearMonthParts | null {
  if (typeof value !== 'string') return null;
  const match = MONTH_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!isSupportedYear(year) || month < 1 || month > 12) return null;
  return { year, month };
}

export function isMonthKey(value: unknown): value is YearMonthKey {
  return parseMonthKey(value) !== null;
}

export function dateKeyFromDate(date: Date): LocalDateKey {
  return toDateKey({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() });
}

export function todayDateKey(now: Date = new Date()): LocalDateKey {
  return dateKeyFromDate(now);
}

export function currentMonthKey(now: Date = new Date()): YearMonthKey {
  return toMonthKey(now.getFullYear(), now.getMonth() + 1);
}

export function currentYear(now: Date = new Date()): number {
  return now.getFullYear();
}

export function monthKeyOfDate(key: LocalDateKey): YearMonthKey {
  return key.slice(0, 7);
}

export function yearOfDateKey(key: LocalDateKey): number {
  return Number(key.slice(0, 4));
}

/** 0 = 일요일 */
export function weekdayOf(parts: LocalDateParts): number {
  return new Date(parts.year, parts.month - 1, parts.day).getDay();
}

export function shiftMonth(key: YearMonthKey, delta: number): YearMonthKey {
  const parts = parseMonthKey(key);
  if (!parts) return key;
  const index = parts.year * 12 + (parts.month - 1) + delta;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  if (!isSupportedYear(year)) return key;
  return toMonthKey(year, month);
}

export function compareDateKeys(a: LocalDateKey, b: LocalDateKey): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function formatMonthLabel(key: YearMonthKey): string {
  const parts = parseMonthKey(key);
  return parts ? `${parts.year}년 ${parts.month}월` : key;
}

export function weekdayLabel(key: LocalDateKey): string {
  const parts = parseDateKey(key);
  return parts ? `${WEEKDAY_LABELS[weekdayOf(parts)]}요일` : '';
}

/** 2026년 11월 27일 금요일 */
export function formatDateLong(key: LocalDateKey): string {
  const parts = parseDateKey(key);
  if (!parts) return key;
  return `${parts.year}년 ${parts.month}월 ${parts.day}일 ${WEEKDAY_LABELS[weekdayOf(parts)]}요일`;
}

/** 11월 27일 금요일 */
export function formatDateWithWeekday(key: LocalDateKey): string {
  const parts = parseDateKey(key);
  if (!parts) return key;
  return `${parts.month}월 ${parts.day}일 ${WEEKDAY_LABELS[weekdayOf(parts)]}요일`;
}

/** 11.27 (금) */
export function formatDateShort(key: LocalDateKey): string {
  const parts = parseDateKey(key);
  if (!parts) return key;
  return `${parts.month}.${parts.day} (${WEEKDAY_LABELS[weekdayOf(parts)]})`;
}

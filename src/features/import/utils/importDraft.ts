/** 기록 입력 칸에 쓰다 만 글 (다른 화면에 다녀와도 남도록, 이 탭에서만) */
const DRAFT_KEY = 'hockey-journal:import-draft';
/** 그중 캘린더에서 가져온 줄 (경기 일정이라 점수가 있어도 새 경기로 넣는다) */
const SCHEDULE_KEY = 'hockey-journal:import-schedule';

export function readImportDraft(): string {
  try {
    return window.sessionStorage.getItem(DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
}

export function writeImportDraft(value: string): void {
  try {
    if (value) window.sessionStorage.setItem(DRAFT_KEY, value);
    else {
      window.sessionStorage.removeItem(DRAFT_KEY);
      window.sessionStorage.removeItem(SCHEDULE_KEY);
    }
  } catch {
    /* 저장 못 해도 괜찮다 */
  }
}

export function readScheduleLines(): string[] {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(SCHEDULE_KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((line): line is string => typeof line === 'string') : [];
  } catch {
    return [];
  }
}

/** 캘린더에서 가져온 줄을 더해 둔다 */
export function addScheduleLines(lines: readonly string[]): string[] {
  const next = [...new Set([...readScheduleLines(), ...lines.map((line) => line.trim()).filter(Boolean)])].slice(-5000);
  try {
    window.sessionStorage.setItem(SCHEDULE_KEY, JSON.stringify(next));
  } catch {
    /* 저장 못 해도 괜찮다 */
  }
  return next;
}

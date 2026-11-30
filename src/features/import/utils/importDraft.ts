/** 이전 기록 복원 칸에 쓰다 만 글 (다른 화면에 다녀와도 남도록, 이 탭에서만) */
const DRAFT_KEY = 'hockey-journal:import-draft';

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
    else window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* 저장 못 해도 괜찮다 */
  }
}

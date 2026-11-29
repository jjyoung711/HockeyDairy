/**
 * 이 기기에서만 쓰는 화면 설정 (기록 데이터·백업과 별도).
 * 저장소를 쓸 수 없으면 이 화면을 쓰는 동안만 기억한다.
 */
const SKILL_TIMES_KEY = 'hockey-journal:pref:skill-times';
const INSTALL_HINT_KEY = 'hockey-journal:pref:install-hint';
const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string): void {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* 메모리에만 기억 */
  }
}

export const preferences = {
  /** 훈련 항목마다 시간도 적을지 (기본: 체크만) */
  getSkillTimes(): boolean {
    return read(SKILL_TIMES_KEY) === 'on';
  },
  setSkillTimes(on: boolean): void {
    write(SKILL_TIMES_KEY, on ? 'on' : 'off');
  },
  /** 달력 위 '홈 화면에 추가' 알림을 닫았는지 */
  isInstallHintDismissed(): boolean {
    return read(INSTALL_HINT_KEY) === 'off';
  },
  dismissInstallHint(): void {
    write(INSTALL_HINT_KEY, 'off');
  },
};

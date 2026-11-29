/** 이름 앞뒤 공백 제거, 연속 공백을 하나로, 한글 조합 형태(NFC) 통일 */
export function normalizeName(value: string): string {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** 같은 이름인지 비교하는 키 (영문 대소문자 무시) */
export function nameKey(value: string): string {
  return normalizeName(value).toLocaleLowerCase('ko-KR');
}

export function normalizeMemo(value: string): string {
  return value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
}

/** 이미 있는 이름 중 같은 이름을 찾는다. 있으면 기존 표기를 돌려준다. */
export function findSameName(names: readonly string[], value: string): string | undefined {
  const key = nameKey(value);
  if (!key) return undefined;
  return names.find((name) => nameKey(name) === key);
}

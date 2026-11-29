export interface TeamColorOption {
  value: string;
  label: string;
}

/**
 * 팀 구분 색. 앞의 8색은 색각 이상에서도 이웃한 색끼리 구분되도록 검증된 순서이며,
 * 새 팀에는 이 순서대로 배정한다. 검정은 팀 상징색으로 고를 수 있게 마지막에 둔다.
 * 색만으로 구분하지 않도록 팀 모양 아이콘(하트·세모 등)과 팀 이름을 함께 쓴다.
 */
export const TEAM_COLORS: readonly TeamColorOption[] = [
  { value: '#257de0', label: '파랑' },
  { value: '#f47230', label: '주황' },
  { value: '#00b894', label: '청록' },
  { value: '#f2a600', label: '노랑' },
  { value: '#ee7fac', label: '분홍' },
  { value: '#008a17', label: '초록' },
  { value: '#6a4ce2', label: '보라' },
  { value: '#ec4647', label: '빨강' },
  { value: '#1f2329', label: '검정' },
];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function isTeamColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value);
}

export function nextTeamColor(usedColors: readonly string[]): string {
  const used = new Set(usedColors.map((color) => color.toLowerCase()));
  const unused = TEAM_COLORS.find((option) => !used.has(option.value));
  if (unused) return unused.value;
  return TEAM_COLORS[usedColors.length % TEAM_COLORS.length]?.value ?? '#257de0';
}

export function teamColorLabel(value: string): string {
  return TEAM_COLORS.find((option) => option.value.toLowerCase() === value.toLowerCase())?.label ?? '사용자 색';
}

/** 팀 색을 옅게 깐 배경 (달력 칩 등) */
export function tintColor(hex: string, alpha: number): string {
  if (!HEX_COLOR.test(hex)) return `rgba(19, 41, 75, ${alpha})`;
  const value = Number.parseInt(hex.slice(1), 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

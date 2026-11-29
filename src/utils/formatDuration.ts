/** 내부 값은 항상 정수 분. 화면에서만 시간·분으로 바꾼다. */

export function toWholeMinutes(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

export function splitMinutes(total: number): { hours: number; minutes: number } {
  const whole = toWholeMinutes(total);
  return { hours: Math.floor(whole / 60), minutes: whole % 60 };
}

/** 90 → "1시간 30분", 120 → "2시간", 45 → "45분", 0 → "0분" */
export function formatHoursMinutes(total: number): string {
  const { hours, minutes } = splitMinutes(total);
  if (hours > 0 && minutes > 0) return `${hours}시간 ${minutes}분`;
  if (hours > 0) return `${hours}시간`;
  return `${minutes}분`;
}

/** 90 → "90분" */
export function formatMinutes(total: number): string {
  return `${toWholeMinutes(total)}분`;
}

/** 125 → "125분 · 2시간 5분", 45 → "45분" */
export function formatMinutesWithHours(total: number): string {
  const whole = toWholeMinutes(total);
  return whole >= 60 ? `${whole}분 · ${formatHoursMinutes(whole)}` : `${whole}분`;
}

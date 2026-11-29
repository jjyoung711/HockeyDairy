import type { CSSProperties } from 'react';
import { cx } from './cx';

/** 하나의 전체를 나눈 조각 (값은 상위에서 계산해 전달) */
export interface SegmentPart {
  id: string;
  label: string;
  value: number;
  color: string;
  /** 접근성 이름에 붙일 값 표기 (예: '35시간 40분') */
  valueLabel?: string;
}

interface SegmentedBarProps {
  parts: readonly SegmentPart[];
  /** tall: 28px, 조각 안에 비율(%) 표시 / thin: 8px, 글자 없음 */
  variant?: 'tall' | 'thin';
  ariaLabel: string;
  className?: string;
}

/** 이 색 위에서는 흰 글자 대신 거의 검은 글자를 쓴다 (밝은 노랑) */
const DARK_TEXT_FILLS = new Set(['#f2a600']);
/** 조각 폭이 이 비율보다 좁으면 글자를 넣지 않는다 (잘리지 않게) */
const MIN_LABEL_SHARE = 0.12;

export function percentText(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/**
 * 전체 하나를 조각으로 나눈 막대. 조각 사이는 2px 여백으로 구분한다.
 * 이름은 옆의 범례·목록이 보여주고, 막대의 접근성 이름에 모든 조각의 이름·값·비율을 담는다.
 */
export function SegmentedBar({ parts, variant = 'tall', ariaLabel, className }: SegmentedBarProps) {
  const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
  const visible = parts.filter((part) => part.value > 0);
  const description = visible
    .map((part) => `${part.label} ${part.valueLabel ? `${part.valueLabel} ` : ''}${percentText(part.value / total)}`)
    .join(', ');
  return (
    <div className={cx('seg-bar', `seg-bar--${variant}`, className)} role="img" aria-label={total > 0 ? `${ariaLabel}: ${description}` : `${ariaLabel}: 기록 없음`}>
      {total > 0
        ? visible.map((part) => {
            const share = part.value / total;
            const style = { flexGrow: part.value, '--seg': part.color, color: DARK_TEXT_FILLS.has(part.color.toLowerCase()) ? '#0b0b0b' : '#fff' } as CSSProperties;
            return (
              <span key={part.id} className="seg" style={style} aria-hidden="true">
                {variant === 'tall' && share >= MIN_LABEL_SHARE ? percentText(share) : null}
              </span>
            );
          })
        : null}
    </div>
  );
}

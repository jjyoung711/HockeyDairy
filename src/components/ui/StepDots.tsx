import { cx } from './cx';

/** 몇 단계 중 몇 번째인지 점으로 (글자 대신) */
export function StepDots({ current, total }: { current: number; total: number }) {
  return (
    <span className="step-dots" role="img" aria-label={`${total}단계 중 ${current}단계`}>
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={cx('step-dot', index + 1 === current && 'is-current', index + 1 < current && 'is-done')} />
      ))}
    </span>
  );
}

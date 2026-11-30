import { useEffect, useMemo, useRef, useState } from 'react';
import { cx } from '../../components/ui/cx';
import { hockeyLevel, LEVEL_NAMES, levelFromXp, levelStart, type HockeyLevel } from '../../domain/hockeyLevel';
import type { HockeyRecord } from '../../domain/types';
import { prefersReducedMotion } from '../../hooks/useMediaQuery';
import level1 from '../../assets/levels/level-01.png';
import level2 from '../../assets/levels/level-02.png';
import level3 from '../../assets/levels/level-03.png';
import level4 from '../../assets/levels/level-04.png';
import level5 from '../../assets/levels/level-05.png';
import level6 from '../../assets/levels/level-06.png';
import level7 from '../../assets/levels/level-07.png';
import level8 from '../../assets/levels/level-08.png';
import './growth.css';

const IMAGES = [level1, level2, level3, level4, level5, level6, level7, level8];

/** 마지막으로 화면에 보여 준 XP (새로고침해도 축하가 반복되지 않게) */
const SEEN_KEY = 'hockey-journal:growth-seen-xp';
function readSeen(): number | null {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
function writeSeen(xp: number): void {
  try {
    window.localStorage.setItem(SEEN_KEY, String(xp));
  } catch {
    /* 저장 못 해도 동작은 같다 */
  }
}

interface Display {
  level: number;
  percent: number;
  /** 바 길이 바뀜에 애니메이션을 줄지 (0%로 되돌릴 때는 끈다) */
  animate: boolean;
  burst: boolean;
}

const FILL_MS = 900;
const BURST_MS = 700;

/**
 * 달력 맨 아래 '나의 하키 성장' 카드.
 * 누적 XP는 언제나 원본 기록에서 다시 계산한다 (수정·삭제·달 이동·다시 열기에도 같은 값).
 * XP가 늘면 예전 값에서 차오르고, 단계가 오르면 100%까지 찬 뒤 캐릭터가 바뀌며 반짝이고 새 바가 0%부터 찬다.
 */
export function GrowthCard({ records }: { records: readonly HockeyRecord[] }) {
  const target = useMemo(() => hockeyLevel(records), [records]);
  const [display, setDisplay] = useState<Display>(() => {
    const seen = readSeen();
    const start = seen !== null && seen < target.xp && !prefersReducedMotion() ? levelFromXp(seen) : target;
    return { level: start.level, percent: start.percent, animate: false, burst: false };
  });
  const shownXp = useRef<number>(readSeen() ?? target.xp);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    const from = shownXp.current;
    shownXp.current = target.xp;
    writeSeen(target.xp);
    const later = (ms: number, run: () => void) => timers.current.push(window.setTimeout(run, ms));

    // 줄었거나(기록 삭제) 같거나, 모션 줄이기면 바로 맞춘다 (축하 없음)
    if (target.xp <= from || prefersReducedMotion()) {
      later(0, () => setDisplay({ level: target.level, percent: target.percent, animate: false, burst: false }));
      return;
    }
    const start: HockeyLevel = levelFromXp(from);
    if (start.level === target.level) {
      // 같은 단계 안에서 차오르기 (첫 그림 뒤에)
      later(60, () => setDisplay({ level: target.level, percent: target.percent, animate: true, burst: false }));
      return;
    }
    // 단계가 올랐다: 지금 바를 100%까지 → 캐릭터 바뀌며 반짝 → 새 바 0%에서 목표까지
    later(60, () => setDisplay({ level: start.level, percent: 100, animate: true, burst: false }));
    later(60 + FILL_MS, () => setDisplay({ level: target.level, percent: 0, animate: false, burst: true }));
    later(60 + FILL_MS + 80, () => setDisplay({ level: target.level, percent: target.percent, animate: true, burst: true }));
    later(60 + FILL_MS + BURST_MS, () => setDisplay((current) => ({ ...current, burst: false })));
  }, [target.xp, target.level, target.percent]);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const name = LEVEL_NAMES[display.level - 1] as string;
  const isMax = display.level === 8;
  // 바 아래 글: 화면에 보이는 단계 기준 (단계를 넘어 차오르는 중에는 앞 단계를 꽉 채운 값)
  const levelSize = isMax ? 0 : levelStart(display.level + 1) - levelStart(display.level);
  const inLevel = display.level === target.level ? target.inLevel : levelSize;
  const toNext = levelSize - inLevel;

  return (
    <section className="growth-card" aria-labelledby="growth-title" data-testid="growth-card">
      <h2 className="growth-title" id="growth-title">
        나의 하키 성장
      </h2>
      <div className="growth-main">
        <div className={cx('growth-avatar', display.burst && 'is-burst')}>
          <img key={display.level} src={IMAGES[display.level - 1]} alt={name} width={104} height={104} data-testid="growth-image" />
          {display.burst ? <span className="growth-sparkle" aria-hidden="true" /> : null}
        </div>
        <div className="growth-info">
          <p className="growth-name" data-testid="growth-name">
            <b>Lv.{display.level}</b> {name}
          </p>
          <p className="growth-xp" data-testid="growth-xp">
            누적 {target.xp.toLocaleString('ko-KR')} XP
          </p>
        </div>
      </div>
      <div
        className="xp-bar"
        role="progressbar"
        aria-label="다음 단계까지 경험치"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(display.percent)}
        aria-valuetext={isMax ? '100% 최고 단계' : `${Math.round(display.percent)}%`}
      >
        <span className={cx('xp-fill', display.animate && 'is-animated')} style={{ width: `${display.percent}%` }} />
        <span className="xp-label" data-testid="xp-percent">
          {isMax ? '100% · MAX' : `${Math.round(display.percent)}%`}
        </span>
      </div>
      {isMax ? null : (
        <div className="xp-foot">
          <span data-testid="xp-in-level">
            {inLevel.toLocaleString('ko-KR')} / {levelSize.toLocaleString('ko-KR')} XP
          </span>
          <span data-testid="xp-to-next">
            {LEVEL_NAMES[display.level]}까지 {toNext.toLocaleString('ko-KR')} XP
          </span>
        </div>
      )}
    </section>
  );
}

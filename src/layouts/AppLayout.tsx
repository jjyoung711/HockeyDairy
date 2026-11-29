import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { cx } from '../components/ui/cx';
import { APP_PATHS } from '../routing/appPaths';

/**
 * 공통 화면 틀: 화면에 고정된 셸 + 내부 스크롤, 최대 폭, 안전 영역(노치·홈 막대) 여백.
 * 페이지가 바뀌면 맨 위로 스크롤한다. (월·필터처럼 query만 바뀌면 위치 유지)
 * 시작 화면은 자체 움직임이 있으므로 페이지 전환 효과를 쓰지 않는다. (흰 화면에서 회색이 비치지 않게)
 */
export function AppLayout({ banner, children }: { banner?: ReactNode; children: ReactNode }) {
  const scrollRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className={cx('app-shell', Boolean(banner) && 'has-banner')}>
      {banner}
      <main ref={scrollRef} className="app-scroll" id="app-main">
        <div className={cx('app-column', pathname !== APP_PATHS.splash && 'page-enter')} key={pathname}>
          {children}
        </div>
      </main>
    </div>
  );
}

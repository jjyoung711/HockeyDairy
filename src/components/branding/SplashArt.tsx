import { useEffect, useRef, useState } from 'react';
import playerUrl from '../../assets/splash/player.webp';
import titleUrl from '../../assets/splash/title.webp';

/** 원본 그림(선수 + 세로 글씨)에서 잘라낸 크기와 글씨의 위치 (px) */
const ART = { width: 1068, height: 1032 } as const;
const TITLE = { left: 854, top: 0, width: 114, height: 772 } as const;

const percent = (value: number, total: number) => `${((value / total) * 100).toFixed(3)}%`;

interface SplashArtProps {
  /** 두 그림을 모두 불러온 뒤(또는 실패한 뒤) 한 번 호출된다. 이때부터 들어오는 움직임이 시작된다. */
  onReady?: () => void;
}

/**
 * 시작 화면 그림: 왼쪽에서 선수, 오른쪽에서 '나의 하키일지' 글씨가 빠르게 들어와 느려지며 가운데에서 만난다.
 * 그림을 다 불러오기 전에는 움직이지 않아, 중간에 그림이 툭 나타나지 않는다.
 */
export function SplashArt({ onReady }: SplashArtProps) {
  const [loaded, setLoaded] = useState(0);
  const playerRef = useRef<HTMLImageElement>(null);
  const titleRef = useRef<HTMLImageElement>(null);
  const readyRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  // 캐시에서 바로 뜬 그림은 load 이벤트를 놓칠 수 있어 마운트 때 한 번 확인한다.
  useEffect(() => {
    const already = [playerRef.current, titleRef.current].filter((image) => image?.complete).length;
    if (already > 0) setLoaded((count) => Math.max(count, already));
  }, []);

  const ready = loaded >= 2;
  useEffect(() => {
    if (!ready || readyRef.current) return;
    readyRef.current = true;
    onReadyRef.current?.();
  }, [ready]);

  const markLoaded = () => setLoaded((count) => Math.min(2, count + 1));

  return (
    <div className={ready ? 'splash-art is-ready' : 'splash-art'} role="img" aria-label="나의 하키일지">
      <img
        ref={playerRef}
        className="splash-art-player"
        src={playerUrl}
        alt=""
        width={ART.width}
        height={ART.height}
        draggable={false}
        onLoad={markLoaded}
        onError={markLoaded}
      />
      <img
        ref={titleRef}
        className="splash-art-title"
        src={titleUrl}
        alt=""
        width={TITLE.width}
        height={TITLE.height}
        draggable={false}
        style={{
          left: percent(TITLE.left, ART.width),
          top: percent(TITLE.top, ART.height),
          width: percent(TITLE.width, ART.width),
          height: percent(TITLE.height, ART.height),
        }}
        onLoad={markLoaded}
        onError={markLoaded}
      />
    </div>
  );
}

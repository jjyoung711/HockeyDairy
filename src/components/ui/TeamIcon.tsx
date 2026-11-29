import { teamIconOption, type TeamIconId, type TeamShapeIconId } from '../../domain/teamIcons';

/** 16×16 칸에 맞춘 채운 모양 */
const SHAPES: Record<TeamShapeIconId, string> = {
  heart: 'M8 14.4C4.6 12.1 1.3 9.6 1.3 5.9A3.55 3.55 0 0 1 8 4.2a3.55 3.55 0 0 1 6.7 1.7c0 3.7-3.3 6.2-6.7 8.5Z',
  triangle: 'M8 1.6c.4 0 .8.2 1 .6l6 10.6c.5.8-.1 1.8-1 1.8H2c-.9 0-1.5-1-1-1.8l6-10.6c.2-.4.6-.6 1-.6Z',
  diamond: 'M8 .9c.3 0 .6.1.8.3l5.9 5.9c.5.5.5 1.2 0 1.7l-5.9 5.9a1.15 1.15 0 0 1-1.6 0L1.3 8.8a1.15 1.15 0 0 1 0-1.7l5.9-5.9c.2-.2.5-.3.8-.3Z',
  circle: 'M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Z',
  square: 'M4 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z',
  star: 'M8 1.2l2 4.2 4.6.6-3.4 3.2.9 4.6L8 11.5l-4.1 2.3.9-4.6L1.4 6l4.6-.6L8 1.2Z',
  bolt: 'M9.6.9 2.7 9.2h4.4l-1 5.9 7.2-8.6H8.8L9.6.9Z',
  crown: 'M1.6 4.6 5 7.3 8 2.4l3 4.9 3.4-2.7-1.2 7.7H2.8L1.6 4.6ZM2.9 13.1h10.2v1.5H2.9z',
};

interface TeamIconProps {
  icon: TeamIconId;
  color: string;
  size?: number;
  /** 빨간 경기 칩처럼 색 배경 위에 놓일 때 흰 원 받침을 깐다 */
  badge?: boolean;
  className?: string;
  /** 기본은 장식(이름이 옆에 있음). 홀로 쓰일 때만 이름을 준다. */
  title?: string;
}

/**
 * 팀 아이콘. 도형은 팀 색으로 채우고, 자연·동물은 그림 문자를 그대로 그린다.
 * 달력처럼 좁은 곳에서 팀 이름 대신 팀을 알아보게 한다.
 */
export function TeamIcon({ icon, color, size = 14, badge = false, className, title }: TeamIconProps) {
  const option = teamIconOption(icon);
  const inner = badge ? size - 4 : size;
  const glyph = option.emoji ? (
    <span
      className={badge ? 'team-emoji' : className ? `team-emoji ${className}` : 'team-emoji'}
      style={{ width: inner, height: inner, fontSize: Math.round(inner * 0.86) }}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {option.emoji}
    </span>
  ) : (
    <svg
      width={inner}
      height={inner}
      viewBox="0 0 16 16"
      fill={color}
      className={badge ? undefined : className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      style={{ flex: 'none', display: 'block' }}
    >
      <path d={SHAPES[icon as TeamShapeIconId]} />
    </svg>
  );
  if (!badge) return glyph;
  return (
    <span className={className ? `team-icon-badge ${className}` : 'team-icon-badge'} style={{ width: size, height: size }} aria-hidden={title ? undefined : true}>
      {glyph}
    </span>
  );
}

export type MatchResult = 'win' | 'loss' | 'draw';

export const MATCH_RESULT_LABELS: Record<MatchResult, string> = {
  win: '승',
  loss: '패',
  draw: '무',
};

/** 내 팀 점수 > 상대: 승, < 상대: 패, 같으면 무 */
export function getMatchResult(myScore: number, opponentScore: number): MatchResult {
  if (myScore > opponentScore) return 'win';
  if (myScore < opponentScore) return 'loss';
  return 'draw';
}

/** 한쪽이라도 미입력이면 결과를 정하지 않는다. (미입력을 0:0 무승부로 보지 않음) */
export function getMatchResultOrNull(myScore: number | null, opponentScore: number | null): MatchResult | null {
  if (myScore === null || opponentScore === null) return null;
  return getMatchResult(myScore, opponentScore);
}

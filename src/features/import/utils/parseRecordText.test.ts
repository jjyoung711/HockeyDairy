import { describe, expect, it } from 'vitest';
import type { HockeyRecord, Team } from '../../../domain/types';
import { parseRecordText } from './parseRecordText';

const stamp = '2026-01-01T00:00:00.000Z';
const teams: Team[] = [
  { id: 'bp', name: '블랙핑크', color: '#ee7fac', icon: 'heart', defaultMinutes: 90, active: true, createdAt: stamp },
  { id: 'qu', name: '퀸즈', color: '#6a4ce2', icon: 'crown', defaultMinutes: 60, active: true, createdAt: stamp },
  { id: 'wb', name: '화이트 베어스', color: '#257de0', icon: 'bear', defaultMinutes: 120, active: false, createdAt: stamp },
];
const existing: HockeyRecord[] = [
  { id: 'r1', kind: 'training', date: '2026-10-01', teamId: 'bp', totalMinutes: 90, memo: '', skillMinutes: {}, createdAt: stamp, updatedAt: stamp },
  { id: 'r2', kind: 'match', date: '2026-10-02', teamId: 'bp', totalMinutes: 60, memo: '', opponentName: '레드윙즈', myScore: 1, opponentScore: 0, createdAt: stamp, updatedAt: stamp },
];
const parse = (text: string, extra: Partial<Parameters<typeof parseRecordText>[1]> = {}) => parseRecordText(text, { teams, existing, today: '2026-11-27', ...extra });

describe('이전 기록 붙여 넣기', () => {
  it('날짜 + 팀만 있으면 팀 기본 시간의 훈련으로', () => {
    const result = parse('2026/11/1 블랙핑크\n2026/11/3 퀸즈');
    expect(result.readyCount).toBe(2);
    expect(result.inputs).toEqual([
      { kind: 'training', date: '2026-11-01', teamId: 'bp', totalMinutes: 90, memo: '', skillMinutes: {} },
      { kind: 'training', date: '2026-11-03', teamId: 'qu', totalMinutes: 60, memo: '', skillMinutes: {} },
    ]);
  });

  it('여러 날짜 모양, 요일, 글머리표, 띄어쓰기·대소문자·팀 접미사를 너그럽게 읽는다', () => {
    const result = parse(
      [
        '2025.3.1. (토) 블랙핑크',
        '- 2025-03-02 퀸즈팀',
        '2025년 3월 4일 화이트베어스',
        '25/3/5\t블랙 핑크',
        '20250306 퀸즈',
        '3월 7일 블랙핑크',
        '블랙핑크 2025/3/8',
      ].join('\n'),
    );
    expect(result.errorCount).toBe(0);
    expect(result.inputs.map((input) => [input.date, input.teamId])).toEqual([
      ['2025-03-01', 'bp'],
      ['2025-03-02', 'qu'],
      ['2025-03-04', 'wb'],
      ['2025-03-05', 'bp'],
      ['2025-03-06', 'qu'],
      ['2025-03-07', 'bp'], // 연도가 없으면 위 줄 연도
      ['2025-03-08', 'bp'],
    ]);
  });

  it('연도가 없고 위에도 연도가 없으면 올해, 아직 안 온 날이면 작년', () => {
    const result = parse('11/2 블랙핑크\n12/20 퀸즈');
    expect(result.inputs.map((input) => input.date)).toEqual(['2026-11-02', '2025-12-20']);
    const rows = result.rows.filter((row) => row.status === 'ready');
    expect(rows[1]?.status === 'ready' ? rows[1].note : null).toBe('2025년으로 읽었어요');
  });

  it('시간·훈련 항목·메모', () => {
    const [input] = parse('2026/11/5 블랙핑크 1시간 30분 슈팅, 퍽핸들링 / 백 스케이팅 첫 날 힘들었음').inputs;
    expect(input).toEqual({
      kind: 'training',
      date: '2026-11-05',
      teamId: 'bp',
      totalMinutes: 90,
      memo: '첫 날 힘들었음',
      skillMinutes: { shooting: 0, puckHandling: 0, backSkating: 0 },
    });
    expect(parse('2026/11/6 퀸즈 45분 스케이팅').inputs[0]).toMatchObject({ totalMinutes: 45, skillMinutes: { skating: 0 } });
    expect(parse('2026/11/6 퀸즈 1.5시간').inputs[0]).toMatchObject({ totalMinutes: 90 });
    expect(parse('2026/11/7 퀸즈 스타트 피벗 보드플레이 페이스오프 오프아이스 체력훈련 모학').inputs[0]).toMatchObject({
      memo: '',
      skillMinutes: { start: 0, pivot: 0, boardPlay: 0, faceoff: 0, offIce: 0, conditioning: 0, mohak: 0 },
    });
  });

  it('경기: 점수와 상대 팀, 예전 상대 이름에 맞춘다', () => {
    const result = parse('2026/11/8 블랙핑크 경기 레드윙즈 3:2 역전승\n2026/11/9 퀸즈 vs 블루샤크 1대4\n2026/11/10 블랙핑크 2:2 레드 윙즈');
    expect(result.inputs).toEqual([
      { kind: 'match', date: '2026-11-08', teamId: 'bp', totalMinutes: 60, memo: '역전승', opponentName: '레드윙즈', myScore: 3, opponentScore: 2 },
      { kind: 'match', date: '2026-11-09', teamId: 'qu', totalMinutes: 60, memo: '', opponentName: '블루샤크', myScore: 1, opponentScore: 4 },
      { kind: 'match', date: '2026-11-10', teamId: 'bp', totalMinutes: 60, memo: '', opponentName: '레드윙즈', myScore: 2, opponentScore: 2 },
    ]);
  });

  it('처음 보는 팀은 이름에 맞는 아이콘으로 새 팀을 만들고, 고르면 팀 미정으로 넣는다', () => {
    const text = ['2024-10-25 베어스 경기 1시간 vs 피셔맨', '2024-10-26 베어스팀 훈련', '2024-07-21 로켓츠', '2025-01-12 팀미정 훈련 1시간 30분', '2025-01-13 하키 훈련'].join('\n');
    const result = parse(text);
    expect(result.readyCount).toBe(5);
    expect(result.unknownNames).toEqual(['베어스', '로켓츠']);
    expect(result.newTeams.map((team) => [team.name, team.icon])).toEqual([
      ['베어스', 'bear'],
      ['로켓츠', 'fire'],
      ['팀 미정', 'circle'],
    ]);
    const bears = result.newTeams[0]?.id;
    expect(result.inputs.filter((input) => input.teamId === bears)).toHaveLength(2);
    expect(result.inputs[0]).toMatchObject({ kind: 'match', opponentName: '피셔맨' });
    // 팀 이름 없는 '하키 훈련'도 팀 미정
    expect(result.inputs[3]?.teamId).toBe(result.inputs[4]?.teamId);

    const undecided = parse(text, { unknownTeams: 'undecided' });
    expect(undecided.newTeams.map((team) => team.name)).toEqual(['팀 미정']);
    expect(undecided.inputs[0]).toMatchObject({ opponentName: '피셔맨', memo: '베어스' });
    expect(undecided.inputs[2]).toMatchObject({ memo: '로켓츠' });
  });

  it('틀린 줄은 이유와 함께 건너뛰고, 있는 기록과 겹친 줄은 넣지 않는다 (같은 날 두 번 운동은 둘 다)', () => {
    const result = parse(
      ['날짜 팀', '2026/13/1 블랙핑크', '2026/12/25 블랙핑크', '2026/11/1 친구랑 놀기', '2026/11/1', '2026/11/2 블랙핑크 경기 레드윙즈', '2026/10/1 블랙핑크', '2026/11/4 퀸즈', '2026/11/4 퀸즈', '2026/10/2 블랙핑크 경기 레드윙즈 2:0'].join('\n'),
    );
    const reasons = result.rows.map((row) => (row.status === 'ready' ? 'ready' : row.reason));
    expect(reasons).toEqual([
      '날짜를 찾지 못했어요',
      '없는 날짜예요',
      '아직 오지 않은 날짜예요',
      '등록된 팀이 아니에요 · 친구랑',
      '팀 이름이 없어요',
      'ready',
      '이미 달력에 있어요',
      'ready',
      'ready',
      // 그날 경기가 있으면 새로 넣지 않고 그 경기 점수를 바꾼다 (1:0 → 2:0)
      'ready',
    ]);
    expect(result).toMatchObject({ readyCount: 4, skippedCount: 1, errorCount: 5 });
    expect(result.rows[9]).toMatchObject({ status: 'ready', update: { recordId: 'r2' }, input: { myScore: 2, opponentScore: 0, opponentName: '레드윙즈' }, note: '점수 바꾸기' });
    expect(result.inputs).toHaveLength(3);
    // 점수 없는 경기도 상대 팀만으로 들어간다
    expect(result.inputs[0]).toMatchObject({ kind: 'match', date: '2026-11-02', opponentName: '레드윙즈', myScore: null, opponentScore: null });
    expect(result.rows[1]?.line).toBe(2);
  });

  it('예전 캘린더 줄처럼 뒤쪽에 시간만 있으면 첫 낱말을 팀으로 만들지 않는다', () => {
    const result = parse(['2022/8/8 어린이 예배 1시간', '2022/11/24 경비실 택배 맡기기 1시간', '2023/5/20 가족사랑 걷기대회 1시간', '2023/7/21 조수남 선배 발표 1시간'].join('\n'));
    expect(result.readyCount).toBe(0);
    expect(result.newTeams).toEqual([]);
    // 팀 이름 바로 뒤에 시간·종류를 적으면 새 팀
    expect(parse('2022/8/9 로켓츠 1시간 30분').newTeams.map((team) => team.name)).toEqual(['로켓츠']);
  });

  it('예배·선배·택배처럼 ○배로 끝나도 대회가 아닌 말은 경기로 보지 않는다', () => {
    expect(parse('2026/11/1 주일 예배').rows[0]).toMatchObject({ status: 'error' });
    expect(parse('2026/11/2 블랙핑크 선배랑 훈련').inputs[0]).toMatchObject({ kind: 'training' });
    expect(parse('2026/11/3 블랙핑크 회장배').inputs[0]).toMatchObject({ kind: 'match', memo: '회장배' });
  });

  it('경기·게임이라는 말이 없으면 숫자:숫자가 있어도 훈련 (상대 팀 이름과 점수가 같이 있을 때만 경기)', () => {
    expect(parse('2026/11/10 블랙핑크 훈련 10:15').inputs[0]).toMatchObject({ kind: 'training', memo: '10:15' });
    expect(parse('2026/11/10 블랙핑크 3:0').inputs[0]).toMatchObject({ kind: 'training', memo: '3:0' });
    expect(parse('2026/11/10 블랙핑크 게임 3:0').inputs[0]).toMatchObject({ kind: 'match', myScore: 3, opponentScore: 0 });
    // 대회는 하키 말이 아니다
    expect(parse('2026/11/10 블랙핑크 대회 2:1').inputs[0]).toMatchObject({ kind: 'training' });
    expect(parse('2026/11/10 한인체육대회').rows[0]).toMatchObject({ status: 'error', reason: '하키 일정이 아니에요' });
    expect(parse('2026/11/10 가족사랑 걷기대회 1시간').rows[0]).toMatchObject({ status: 'error', reason: '하키 일정이 아니에요' });
    expect(parse('2026/11/10 영어 말하기 대회').rows[0]).toMatchObject({ status: 'error' });
    expect(parse('2026/11/10 블랙핑크 트리걸스 3:0').inputs[0]).toMatchObject({ kind: 'match', opponentName: '트리걸스', myScore: 3 });
  });

  it('15보다 큰 숫자는 시각이라 점수가 아니다 (점수는 0~15)', () => {
    expect(parse('2026/11/10 블랙핑크 훈련 19:30').inputs[0]).toMatchObject({ kind: 'training', memo: '19:30' });
    expect(parse('2026/11/10 블랙핑크 훈련 7:30').inputs[0]).toMatchObject({ kind: 'training', memo: '7:30' });
    expect(parse('2026/11/10 블랙핑크 21:00').inputs[0]).toMatchObject({ kind: 'training' });
    expect(parse('2026/11/10 블랙핑크 경기 21:00 트리걸스').inputs[0]).toMatchObject({ kind: 'match', opponentName: '트리걸스', myScore: null });
    expect(parse('2026/11/10 블랙핑크 트리걸스 16:2').inputs[0]).toMatchObject({ kind: 'training' });
    expect(parse('2026/11/10 블랙핑크 트리걸스 15:0').inputs[0]).toMatchObject({ kind: 'match', myScore: 15, opponentScore: 0 });
    expect(parse('2026/11/10 블랙핑크 트리걸스 2:10').inputs[0]).toMatchObject({ kind: 'match', myScore: 2, opponentScore: 10 });
  });

  it('0으로 시작하는 두 자리(00·08·09)와 1:1 레슨은 점수가 아니다', () => {
    expect(parse('2026/11/10 블랙핑크 훈련 9:00').inputs[0]).toMatchObject({ kind: 'training', memo: '9:00' });
    expect(parse('2026/11/10 블랙핑크 09:30').inputs[0]).toMatchObject({ kind: 'training' });
    expect(parse('2026/11/10 블랙핑크 1:1 레슨').inputs[0]).toMatchObject({ kind: 'training' });
    expect(parse('2026/11/10 블랙핑크 1대1 강습').inputs[0]).toMatchObject({ kind: 'training' });
    expect(parse('2026/11/10 블랙핑크 트리걸스 3:0').inputs[0]).toMatchObject({ kind: 'match', myScore: 3, opponentScore: 0 });
  });

  it('상대 팀 이름·경기라는 말과 같이 있는 숫자:숫자는 뒤가 두 자리여도 점수', () => {
    expect(parse('2026/11/11 블랙핑크 트리걸스 2:10').inputs[0]).toMatchObject({ kind: 'match', opponentName: '트리걸스', myScore: 2, opponentScore: 10, totalMinutes: 60 });
    expect(parse('2026/11/12 블랙핑크 트리걸스 10:12').inputs[0]).toMatchObject({ kind: 'match', myScore: 10, opponentScore: 12 });
    expect(parse('2026/11/12 블랙핑크 경기 3:2 아이스킹즈 첫 승').inputs[0]).toMatchObject({ kind: 'match', opponentName: '아이스킹즈', memo: '첫 승' });
    // 경기라는 말이 없어도 이름 + 점수(+ 승·패)면 경기
    expect(parse('2026/11/12 블랙핑크 3:2 아이스킹즈 첫 승').inputs[0]).toMatchObject({ kind: 'match', opponentName: '아이스킹즈', myScore: 3, memo: '첫 승' });
    // 대회 이름(○○배)은 경기로, 이름과 단계는 메모로
    expect(parse('2026/11/15 블랙핑크 한돈배 예선 3:2 레드윙즈').inputs[0]).toMatchObject({ kind: 'match', opponentName: '레드윙즈', memo: '한돈배 예선', myScore: 3 });
    expect(parse('2026/11/16 블랙핑크 회장배 결승').inputs[0]).toMatchObject({ kind: 'match', opponentName: '상대 미정', memo: '회장배 결승', totalMinutes: 60 });
    expect(parse('2026/11/17 블랙핑크 대회').inputs[0]).toMatchObject({ kind: 'training' });
    // 점수도 상대 팀도 없는 경기: 1시간, 상대 미정
    expect(parse('2026/11/13 블랙핑크 경기').inputs[0]).toMatchObject({ kind: 'match', totalMinutes: 60, opponentName: '상대 미정', myScore: null, opponentScore: null });
    expect(parse('2026/11/14 블랙핑크 경기 레드윙즈 1시간 30분').inputs[0]).toMatchObject({ totalMinutes: 90 });
  });
});

describe("줄여 부르는 팀 이름 ('블핑' = 블랙핑크)", () => {
  it('블핑 줄은 블랙핑크 기록이 되고 새 팀을 만들지 않는다', () => {
    const result = parse(['2026/11/5 블핑', '2026/11/6 블핑 훈련 1시간 30분', '2026/11/7 블핑훈련', '2026/11/8 블핑 경기 vs 트리걸스 3:1'].join('\n'));
    expect(result.errorCount).toBe(0);
    expect(result.newTeams).toEqual([]);
    expect(result.inputs.map((input) => [input.date, input.teamId, input.kind])).toEqual([
      ['2026-11-05', 'bp', 'training'],
      ['2026-11-06', 'bp', 'training'],
      ['2026-11-07', 'bp', 'training'],
      ['2026-11-08', 'bp', 'match'],
    ]);
  });
});

describe('이미 있는 기록과 하나씩 짝짓기', () => {
  it('같은 날·팀·종류 기록이 하나 있으면 줄 하나만 겹친 것으로 보고, 나머지는 넣는다', () => {
    const result = parse(['2026/10/1 블랙핑크 훈련', '2026/10/1 블랙핑크 훈련 슈팅', '2026/10/1 블랙핑크 경기 레드윙즈'].join('\n'));
    expect(result.rows.map((row) => row.status)).toEqual(['skipped', 'ready', 'ready']);
  });

  it('대회 이름만 있어도 그 팀 경기 (레이디스컵·동천리그 = 블랙핑크, 비어리그·한돈배 = 퀸즈, 목동하키 = 퀸즈 훈련)', () => {
    const result = parse(['2026/11/10 레이디스컵', '2026/11/11 동천 리그 3:1 트리걸스', '2026/11/12 비어리그', '2026/11/13 한돈배 예선', '2026/11/14 목동하키', '2026/11/15 아이스박스 대회'].join('\n'));
    expect(result.rows.map((row) => (row.status === 'ready' ? [row.team.name, row.input.kind, row.input.totalMinutes] : row.status))).toEqual([
      ['블랙핑크', 'match', 60],
      ['블랙핑크', 'match', 60],
      ['퀸즈', 'match', 60],
      ['퀸즈', 'match', 60],
      ['퀸즈', 'training', 60],
      ['팀 미정', 'match', 60],
    ]);
    expect(result.inputs[0]).toMatchObject({ memo: '레이디스컵', opponentName: '상대 미정' });
    expect(result.inputs[1]).toMatchObject({ opponentName: '트리걸스', myScore: 3, opponentScore: 1 });
  });
});

describe('괄호 메모', () => {
  it("'퀸즈 3(팬츠!!!!!!!)'은 퀸즈 훈련, 메모는 괄호까지 그대로", () => {
    const result = parse('2026/11/14 퀸즈 3(팬츠!!!!!!!)');
    expect(result.inputs[0]).toMatchObject({ kind: 'training', teamId: 'qu', memo: '3(팬츠!!!!!!!)' });
  });
});

describe('보는 일정·붙여 쓴 팀 이름·강릉 하키', () => {
  it('관람·직관·중계·올림픽 하키는 팀 이름이 있어도 넣지 않는다', () => {
    const result = parse(['2026/2/1 팀미정 올림픽 하키 관람', '2026/2/2 블랙핑크 하키 중계', '2026/2/3 하키 라이브', '2026/2/4 퀸즈 직관'].join('\n'));
    expect(result.rows.map((row) => (row.status === 'error' ? row.reason : row.status))).toEqual(['하키 일정이 아니에요', '하키 일정이 아니에요', '하키 일정이 아니에요', '하키 일정이 아니에요']);
  });

  it("'퀸즈하키'·'블핑하키'는 팀 미정이 아니라 그 팀, '강릉 하키'는 블랙핑크 2시간 훈련", () => {
    const result = parse(['2026/3/10 퀸즈하키', '2026/3/11 블핑하키', '2026/3/12 강릉 하키', '2026/3/13 강릉하키 1시간'].join('\n'));
    expect(result.rows.map((row) => (row.status === 'ready' ? [row.team.name, row.input.kind, row.input.totalMinutes] : row.status))).toEqual([
      ['퀸즈', 'training', 60],
      ['블랙핑크', 'training', 90],
      ['블랙핑크', 'training', 120],
      ['블랙핑크', 'training', 60],
    ]);
  });
});

describe('경기 기록 표 붙여 넣기 · 그날 경기에 점수 넣기', () => {
  const all: Team[] = [
    ...teams,
    { id: 'vo', name: '볼트', color: '#257de0', icon: 'triangle', defaultMinutes: 90, active: true, createdAt: stamp },
    { id: 'un', name: '팀 미정', color: '#8a94a6', icon: 'circle', defaultMinutes: 90, active: true, createdAt: stamp },
  ];
  const match = (id: string, date: string, teamId: string, extra: Partial<HockeyRecord> = {}) =>
    ({ id, kind: 'match', date, teamId, totalMinutes: 60, memo: '', opponentName: '상대 미정', myScore: null, opponentScore: null, createdAt: stamp, updatedAt: stamp, ...extra }) as HockeyRecord;
  const table = [
    '2025 한돈배 여자 아이스하키리그 | 퀸즈',
    '날짜 | 상대 팀 | 퀸즈-상대 | 결과',
    '',
    '2025.06.18 | 헤라 B | 1-4 | 패',
    '2025.06.20 | 워리어케인스 | 2-3 | 패',
    '2025.07.05 | 큐피스 | 3-3 | 승부치기 패',
    '',
    '2025 하남 아이스박스 레이디스컵 3대3 | 블랙핑크',
    '날짜 | 상대 팀 | 블랙핑크-상대 | 결과',
    '',
    '2025.09.11 | 로켓걸스 | 1-4 | 패',
    '2025.10.30 | 볼트 | 1-4 | 패',
    '2025.11.11 | 웨스트켈베로스 | 4-14 | 패',
    '',
    '블랙핑크 최종 순위는 6위(5전 5패).',
  ].join('\n');

  it('제목줄(대회 | 팀)의 팀으로, 머리줄은 건너뛰고, 줄마다 날짜·상대·점수·결과를 읽는다', () => {
    const result = parseRecordText(table, { teams: all, existing: [], today: '2026-12-01', fallbackTeam: 'undecided' });
    expect(result.inputs.map((input) => (input.kind === 'match' ? [input.date, input.teamId, input.opponentName, input.myScore, input.opponentScore, input.memo] : input.kind))).toEqual([
      ['2025-06-18', 'qu', '헤라 B', 1, 4, '한돈배 여자 아이스하키리그'],
      ['2025-06-20', 'qu', '워리어케인스', 2, 3, '한돈배 여자 아이스하키리그'],
      ['2025-07-05', 'qu', '큐피스', 3, 3, '한돈배 여자 아이스하키리그 승부치기 패'],
      ['2025-09-11', 'bp', '로켓걸스', 1, 4, '하남 아이스박스 레이디스컵 3대3'],
      // 볼트가 내 팀으로 등록돼 있어도 블랙핑크 표에서는 상대 팀
      ['2025-10-30', 'bp', '볼트', 1, 4, '하남 아이스박스 레이디스컵 3대3'],
      ['2025-11-11', 'bp', '웨스트켈베로스', 4, 14, '하남 아이스박스 레이디스컵 3대3'],
    ]);
    expect(result.inputs.every((input) => input.totalMinutes === 60)).toBe(true);
    // 날짜 없는 설명 줄은 못 읽은 줄로만 남는다
    expect(result.rows.filter((row) => row.status === 'error').map((row) => row.text)).toEqual(['블랙핑크 최종 순위는 6위(5전 5패).']);
  });

  it('그날 이미 경기가 있으면 새로 넣지 않고 그 경기에 점수·상대를 넣는다 (시간·메모는 그대로, 팀 미정이면 그 팀으로)', () => {
    const existing = [
      match('m1', '2025-06-18', 'qu', { memo: '한돈배', totalMinutes: 90 }),
      match('m2', '2025-09-11', 'un'),
      { id: 't1', kind: 'training', date: '2025-10-30', teamId: 'un', totalMinutes: 120, memo: '하키', skillMinutes: {}, createdAt: stamp, updatedAt: stamp } as HockeyRecord,
      match('m3', '2025-06-20', 'qu', { opponentName: '워리어케인스', myScore: 2, opponentScore: 3, memo: '한돈배 여자 아이스하키리그' }),
    ];
    const result = parseRecordText(table, { teams: all, existing, today: '2026-12-01', fallbackTeam: 'undecided', scoreNeedsMatch: true });
    const updates = result.rows.flatMap((row) => (row.status === 'ready' && row.update ? [[row.update.recordId, row.input]] : []));
    expect(updates).toEqual([
      ['m1', { kind: 'match', date: '2025-06-18', teamId: 'qu', totalMinutes: 90, memo: '한돈배 여자 아이스하키리그', opponentName: '헤라 B', myScore: 1, opponentScore: 4 }],
      ['m2', { kind: 'match', date: '2025-09-11', teamId: 'bp', totalMinutes: 60, memo: '하남 아이스박스 레이디스컵 3대3', opponentName: '로켓걸스', myScore: 1, opponentScore: 4 }],
    ]);
    // 이미 같은 점수가 있으면 건너뛴다
    expect(result.rows.find((row) => row.text.startsWith('2025.06.20'))).toMatchObject({ status: 'skipped', reason: '이미 달력에 있어요' });
    // 그날 경기 일정이 없으면(훈련만 있는 날도) 나가지 않은 경기라 넣지 않는다
    expect(result.inputs).toEqual([]);
    expect(result.rows.filter((row) => row.status === 'skipped' && row.reason === '그날 경기 일정이 없어요').map((row) => row.text.slice(0, 10))).toEqual(['2025.07.05', '2025.10.30', '2025.11.11']);
    expect(result.readyCount).toBe(2);
  });

  it('캘린더에서 가져온 줄은 경기 일정이라 점수가 있어도 새 경기로 넣는다', () => {
    const line = '2025/9/25 블랙핑크 경기 vs 와이번즈걸즈 1:4 1시간';
    const typed = parseRecordText(line, { teams: all, existing: [], today: '2026-12-01', scoreNeedsMatch: true });
    expect(typed.rows[0]).toMatchObject({ status: 'skipped', reason: '그날 경기 일정이 없어요' });
    const fromCalendar = parseRecordText(line, { teams: all, existing: [], today: '2026-12-01', scoreNeedsMatch: true, scheduleLines: new Set([line]) });
    expect(fromCalendar.inputs).toHaveLength(1);
  });

  it('여러 모양으로 적어도 경기·점수로 읽는다 (띄어쓰기·콜론·하이픈·대·vs·결과 말·줄임말)', () => {
    const lines = [
      '2025.06.18 퀸즈 헤라B 1-4 패',
      '2025/6/20 퀸즈 워리어케인스 2:3',
      '2025.6.22 퀸즈 vs ZETS 1 대 2',
      '25.06.23 퀸즈 화이트샤크스B 0 - 6 패',
      '2025-07-05 퀸즈 큐피스 3:3 승부치기 패',
      '2025.9.11 블핑 로켓걸스 1-4',
      '2025.09.25 블랙핑크 와이번즈걸스1:4',
      '2025.10.30 불핑 경기 볼트 1-4',
      '2025/11/11 블랙핑크 4:14 웨스트켈베로스',
      '2025.11.18 블랙핑크 걸크러쉬 2-12 패배',
      '2025.11.20 블랙핑크 훈련 7-9시',
      '2025.11.21 블랙핑크 10:15',
      '2025.11.22 블랙핑크 스탑 3:2',
    ];
    const result = parseRecordText(lines.join('\n'), { teams: all, existing: [], today: '2026-12-01', fallbackTeam: 'undecided' });
    expect(result.inputs.map((input) => (input.kind === 'match' ? [input.teamId, input.opponentName, input.myScore, input.opponentScore, input.memo] : [input.teamId, 'training']))).toEqual([
      ['qu', '헤라B', 1, 4, ''],
      ['qu', '워리어케인스', 2, 3, ''],
      ['qu', 'ZETS', 1, 2, ''],
      ['qu', '화이트샤크스B', 0, 6, ''],
      ['qu', '큐피스', 3, 3, '승부치기 패'],
      ['bp', '로켓걸스', 1, 4, ''],
      ['bp', '와이번즈걸즈', 1, 4, ''],
      ['bp', '볼트', 1, 4, ''],
      ['bp', '웨스트켈베로스', 4, 14, ''],
      ['bp', '걸크러쉬', 2, 12, ''],
      // 시간 범위·시각·훈련 항목은 경기가 아니다
      ['bp', 'training'],
      ['bp', 'training'],
      ['bp', 'training'],
    ]);
  });
});

describe("한 칸에 '팀 점수 상대'를 적은 표", () => {
  it("'2026.10.08 | 블랙핑크 11-5 블루베어스 | 승'은 그 칸의 팀으로 (앞 표 제목줄의 팀·대회 이름을 따르지 않는다)", () => {
    const text = [
      '2025 하남 아이스박스 레이디스컵 3대3 | 블랙핑크',
      '2025.09.11 | 로켓걸스 | 1-4 | 패',
      '2026.10.08 | 블랙핑크 11-5 블루베어스 | 승',
      '2026.11.19 | 블랙핑크 2-3 와이번즈걸즈 | 승부치기 패',
      '2026.10.20 | 퀸즈 4-1 위키드 | 승',
      '2026.10.23 | 퀸즈 2-1 핑크베놈 | 승부치기 승',
    ].join('\n');
    const result = parseRecordText(text, { teams, existing: [], today: '2026-12-02', fallbackTeam: 'undecided' });
    expect(result.inputs.map((input) => (input.kind === 'match' ? [input.date, input.teamId, input.opponentName, input.myScore, input.opponentScore, input.memo] : input.kind))).toEqual([
      ['2025-09-11', 'bp', '로켓걸스', 1, 4, '하남 아이스박스 레이디스컵 3대3'],
      ['2026-10-08', 'bp', '블루베어스', 11, 5, ''],
      ['2026-11-19', 'bp', '와이번즈걸즈', 2, 3, '승부치기 패'],
      ['2026-10-20', 'qu', '위키드', 4, 1, ''],
      ['2026-10-23', 'qu', '핑크베놈', 2, 1, '승부치기 승'],
    ]);
  });
});

describe('나의 골·페널티', () => {
  it("'1골'·'골 2'·'페널티 1'·'2PIM'을 경기 기록의 골·페널티로 읽고 메모에서 뺀다", () => {
    const result = parse(['2026/11/3 블랙핑크 vs 레드윙즈 3:2 1골 페널티 2', '2026/11/4 블랙핑크 트리걸스 2:1 골 2', '2026/11/5 블랙핑크 경기 볼트 2PIM', '2026/11/6 블랙핑크 훈련 슈팅 1골'].join('\n'));
    expect(result.inputs.map((input) => (input.kind === 'match' ? [input.opponentName, input.myGoals ?? 0, input.myPenalties ?? 0, input.memo] : [input.kind, input.memo]))).toEqual([
      ['레드윙즈', 1, 2, ''],
      ['트리걸스', 2, 0, ''],
      ['볼트', 0, 2, ''],
      // 훈련이면 메모로
      ['training', '1골'],
    ]);
  });

  it('표의 골·페널티 칸도 읽고, 그날 경기에 점수와 같이 넣는다 (이미 적어 둔 골은 지우지 않는다)', () => {
    const existing = [
      { id: 'g1', kind: 'match', date: '2026-10-08', teamId: 'bp', totalMinutes: 60, memo: '', opponentName: '상대 미정', myScore: null, opponentScore: null, createdAt: stamp, updatedAt: stamp },
      { id: 'g2', kind: 'match', date: '2026-11-05', teamId: 'bp', totalMinutes: 60, memo: '', opponentName: '뱅가드', myScore: 4, opponentScore: 2, myGoals: 1, createdAt: stamp, updatedAt: stamp },
    ] as HockeyRecord[];
    const text = ['2026.10.08 | 블랙핑크 11-5 블루베어스 | 승 | 2골', '2026.11.05 | 블랙핑크 4-2 뱅가드 | 승 | 페널티 1', '2026.11.19 | 블랙핑크 2-3 와이번즈걸즈 | 1골'].join('\n');
    const result = parseRecordText(text, { teams, existing, today: '2026-12-02', scoreNeedsMatch: true });
    const updates = result.rows.flatMap((row) => (row.status === 'ready' && row.update && row.input.kind === 'match' ? [[row.update.recordId, row.input.myScore, row.input.myGoals ?? 0, row.input.myPenalties ?? 0]] : []));
    expect(updates).toEqual([
      ['g1', 11, 2, 0],
      ['g2', 4, 1, 1],
    ]);
    // 그날 경기 일정이 없으면 골만 적어도 넣지 않는다
    expect(result.rows[2]).toMatchObject({ status: 'skipped', reason: '그날 경기 일정이 없어요' });
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Team } from '../../../domain/types';
import { calendarToLines, convertPastedCalendar, readCalendarFiles } from './calendarImport';
import { parseRecordText } from './parseRecordText';

const stamp = '2026-01-01T00:00:00.000Z';
const team = (id: string, name: string): Team => ({ id, name, color: '#ee7fac', icon: 'heart', defaultMinutes: 90, active: true, createdAt: stamp });
const teams = [team('bp', '블랙핑크'), team('qu', '퀸즈'), team('wb', '화이트 베어스')];
const today = '2026-11-28';

describe('구글 캘린더 내보내기 파일', () => {
  it('ZIP을 풀어 하키 일정만 날짜순 줄로 바꾼다 (반복·빠진 날·바뀐 날·취소·미래·종일·UTC·줄 이어짐·캘린더 이름 팀)', async () => {
    const bytes = new Uint8Array(readFileSync('tests/fixtures/google-calendar.zip'));
    const files = await readCalendarFiles('google-calendar.zip', bytes);
    expect(files).toHaveLength(2);
    const result = calendarToLines(files, { teams, today });
    expect(result.text.split('\n')).toEqual([
      '2025/3/2 블랙핑크 훈련 1시간 30분',
      '2025/3/9 블랙핑크 훈련 1시간 30분',
      '2025/3/22 블랙핑크 훈련 토요일로 1시간 30분',
      '2025/4/5 퀸즈 경기 vs 레드윙즈 3:2 1시간',
      '2025/4/10 하키 레슨 1시간 30분',
      '2025/5/1 화이트 베어스 정기 운동 1시간 30분',
      '2025/5/6 화이트 베어스 첫째 화요일 게임 1시간',
      '2025/6/1 퀸즈 스케이팅 퍽 핸들링 1시간 30분',
      '2025/6/3 화이트 베어스 첫째 화요일 게임 1시간',
      '2025/7/1 화이트 베어스 첫째 화요일 게임 1시간',
      '2025/8/5 화이트 베어스 첫째 화요일 게임 1시간',
    ]);
    expect(result).toMatchObject({ picked: 11, ignored: 2, future: 1, calendars: 2 });

    // 바꾼 줄은 붙여 넣기와 똑같이 읽힌다
    const parsed = parseRecordText(result.text, { teams, existing: [], today, fallbackTeam: null });
    expect(parsed.readyCount).toBe(10);
    expect(parsed.inputs[0]).toEqual({ kind: 'training', date: '2025-03-02', teamId: 'bp', totalMinutes: 90, memo: '', skillMinutes: {} });
    expect(parsed.inputs[2]).toMatchObject({ memo: '토요일로' });
    expect(parsed.inputs[3]).toMatchObject({ kind: 'match', teamId: 'qu', opponentName: '레드윙즈', myScore: 3, opponentScore: 2, totalMinutes: 60 });
    expect(parsed.inputs.find((input) => input.date === '2025-06-01')).toMatchObject({ teamId: 'qu', totalMinutes: 90, skillMinutes: { skating: 0, puckHandling: 0 }, memo: '' });
    expect(parsed.inputs.find((input) => input.date === '2025-05-01')).toMatchObject({ teamId: 'wb', totalMinutes: 90, memo: '' });
    const lesson = parsed.rows.find((row) => row.text.startsWith('2025/4/10'));
    expect(lesson?.status === 'error' ? lesson.reason : null).toBe('팀 이름이 없어요');

    // 팀 이름 없이 '하키'만 있는 일정은 고른 팀으로 자동 등록
    const withFallback = parseRecordText(result.text, { teams, existing: [], today, fallbackTeam: teams[1] ?? null });
    expect(withFallback.readyCount).toBe(11);
    expect(withFallback.fallbackCount).toBe(1);
    expect(withFallback.inputs.find((input) => input.date === '2025-04-10')).toMatchObject({ teamId: 'qu', totalMinutes: 90, memo: '레슨' });
  });

  it('팀 이름이 없으면 하키·아이스하키·한돈배·훈련·경기만 고르고, 대회·교회·예비군·다른 운동은 뺀다', () => {
    const titles = ['어린이 예배', '경비실 택배 맡기기', '재희 성탄예배', '당근 택배', '가족사랑 걷기대회', '조수남 선배 발표', '체육대회', '노래 경기', '가족 대회', '주일 예배', '수요 예배', '청년부 수련회', '예비군 훈련', 'PT 훈련', '경기도 여행', '찬양 대회', '회장배', '블랙핑크 예배 후 모임', '하키 게임', '하키 훈련', '훈련', '대회', '경기 vs 볼트 2:10', '퀸즈 연습'];
    const ics = ['BEGIN:VCALENDAR', ...titles.flatMap((title, index) => ['BEGIN:VEVENT', `UID:e${index}`, `DTSTART;VALUE=DATE:2025${String(Math.floor(index / 20) + 1).padStart(2, '0')}${String((index % 20) + 10)}`, `SUMMARY:${title}`, 'END:VEVENT']), 'END:VCALENDAR'].join('\n');
    const result = calendarToLines([{ name: 'a.ics', text: ics }], { teams, today });
    expect(result.rows.filter((row) => !row.doubtful).map((row) => row.line.replace(/^\S+ /u, ''))).toEqual([
      '하키 게임 1시간',
      '하키 훈련 1시간 30분',
      '훈련 1시간 30분',
      '경기 vs 볼트 2:10 1시간',
      '퀸즈 연습 1시간 30분',
    ]);
    // 대회·훈련·경기 같은 말이 있어 애매한 일정은 '[확인]'을 붙여 사람이 고르게 한다 (예배·택배처럼 힌트가 없으면 아예 빼고)
    const doubtful = result.rows.filter((row) => row.doubtful).map((row) => row.line.replace(/^\S+ /u, ''));
    expect(doubtful).toContain('가족사랑 걷기대회 1시간 30분 [확인]');
    expect(doubtful).toContain('노래 경기 1시간 [확인]');
    expect(doubtful.some((line) => /예배 1|택배|선배/u.test(line))).toBe(false);
    expect(result.doubtful).toBe(doubtful.length);
  });

  it('하키팀 목록에 있는 다른 팀 이름이 있으면 하키 경기로 읽는다 (띄어쓰기 상관없이)', () => {
    const titles = ['트리걸스', '블랙핑크 부산블루윙스 2:1', '블랙핑크경기 vs 서울대캐피탈스', '그리핀스 친선', '트리걸스 훈련', '블랙핑크훈련', '하키게임', '크러쉬 콘서트', '버팔로 윙스 경기 3:3', '버팔로 윙스 3:3'];
    const ics = ['BEGIN:VCALENDAR', ...titles.flatMap((title, index) => ['BEGIN:VEVENT', `UID:d${index}`, `DTSTART;VALUE=DATE:202502${String(index + 10)}`, `SUMMARY:${title}`, 'END:VEVENT']), 'END:VCALENDAR'].join('\n');
    const result = calendarToLines([{ name: 'a.ics', text: ics }], { teams, today });
    const lines = result.rows.filter((row) => !row.doubtful).map((row) => row.line.replace(/^\S+ /u, ''));
    expect(lines).toEqual([
      '경기 vs 트리걸스 1시간',
      '블랙핑크 경기 vs 부산 블루윙스 2:1 1시간',
      '블랙핑크경기 vs 서울대캐피탈스 1시간',
      '경기 vs 그리핀스 친선 1시간',
      '트리걸스 훈련 1시간 30분',
      '블랙핑크훈련 1시간 30분',
      '하키 게임 1시간',
      '경기 vs 버팔로윙스 3:3 1시간',
    ]);
    const parsed = parseRecordText(result.rows.filter((row) => !row.doubtful).map((row) => row.line).join('\n'), { teams, existing: [], today, fallbackTeam: 'undecided' });
    expect(parsed.rows.map((row) => (row.status === 'ready' ? [row.team.name, row.input.kind, row.input.kind === 'match' ? row.input.opponentName : row.input.memo] : row.status))).toEqual([
      ['팀 미정', 'match', '트리걸스'],
      ['블랙핑크', 'match', '부산 블루윙스'],
      ['블랙핑크', 'match', '서울대 캐피탈스'],
      ['팀 미정', 'match', '그리핀스'],
      ['트리걸스', 'training', ''],
      ['블랙핑크', 'training', ''],
      ['팀 미정', 'match', '상대 미정'],
      ['팀 미정', 'match', '버팔로윙스'],
    ]);
    expect(parsed.inputs[1]).toMatchObject({ myScore: 2, opponentScore: 1 });
  });

  it('등록된 팀 이름이나 하키·아이스하키가 있는 일정만 고른다 (경기·한돈배는 넣고, 축구 경기·야구 대회·PT 훈련·장보기·팀 저녁 모임은 뺀다)', async () => {
    const ics = [
      'BEGIN:VCALENDAR',
      ...[
        ['20250110', '아이스하키'],
        ['20250111', '장보기'],
        ['20250112', '축구 경기'],
        ['20250113', 'PT 훈련'],
        ['20250114', '블랙핑크 저녁 모임'],
        ['20250115', 'Hockey night'],
        ['20250116', '한돈배'],
        ['20250117', '경기'],
        ['20250118', '야구 대회'],
      ].flatMap(([date, summary]) => ['BEGIN:VEVENT', `DTSTART;VALUE=DATE:${date}`, `SUMMARY:${summary}`, 'END:VEVENT']),
      'END:VCALENDAR',
    ].join('\r\n');
    const result = calendarToLines(await readCalendarFiles('basic.ics', new TextEncoder().encode(ics)), { teams, today });
    const hockey = result.rows.filter((row) => !row.doubtful).map((row) => row.line);
    expect(hockey).toEqual(['2025/1/10 아이스하키 1시간 30분', '2025/1/15 Hockey night 1시간 30분', '2025/1/16 한돈배 1시간', '2025/1/17 경기 1시간']);
    // 장보기·축구 경기·야구 대회는 빼고, PT 훈련·블랙핑크 저녁 모임은 사람이 고르게
    expect(result.ignored).toBe(3);
    expect(result.rows.filter((row) => row.doubtful).map((row) => row.line)).toEqual(['2025/1/13 PT 훈련 1시간 30분 [확인]', '2025/1/14 블랙핑크 저녁 모임 1시간 30분 [확인]']);
    const parsed = parseRecordText(hockey.join('\n'), { teams, existing: [], today, fallbackTeam: teams[0] ?? null });
    expect(parsed.inputs.map((input) => [input.date, input.teamId, input.memo])).toEqual([
      ['2025-01-10', 'bp', ''],
      ['2025-01-15', 'bp', 'night'],
      ['2025-01-16', 'bp', '한돈배'],
      ['2025-01-17', 'bp', ''],
    ]);
    expect(parsed.inputs.slice(-2).map((input) => [input.kind, input.totalMinutes, input.kind === 'match' ? input.opponentName : ''])).toEqual([
      ['match', 60, '상대 미정'],
      ['match', 60, '상대 미정'],
    ]);
  });

  it('칸에 캘린더 내용을 그대로 붙여 넣으면 줄로 바꾸고, 원래 적어 둔 줄은 남긴다 (아이폰 iCloud 모양)', () => {
    const icloud = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Apple Inc.//macOS 15.1//EN',
      'X-WR-CALNAME:하키',
      'BEGIN:VTIMEZONE',
      'TZID:Asia/Seoul',
      'BEGIN:STANDARD',
      'DTSTART:19880508T030000',
      'TZOFFSETFROM:+1000',
      'TZOFFSETTO:+0900',
      'END:STANDARD',
      'END:VTIMEZONE',
      'BEGIN:VEVENT',
      'UID:apple-1',
      'DTSTART;TZID=Asia/Seoul:20250907T210000',
      'DTEND;TZID=Asia/Seoul:20250907T223000',
      'SUMMARY:아이스하키',
      'X-APPLE-TRAVEL-ADVISORY-BEHAVIOR:AUTOMATIC',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');
    const converted = convertPastedCalendar(`2025/9/1 퀸즈\n${icloud}`, { teams, today });
    expect(converted?.text).toBe('2025/9/1 퀸즈\n2025/9/7 아이스하키 1시간 30분');
    expect(convertPastedCalendar('2025/9/1 퀸즈', { teams, today })).toBeNull();
  });

  it('매일·간격·끝 날짜, 매년 반복도 펼친다', async () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:a',
      'DTSTART:20250101T100000',
      'DTEND:20250101T113000',
      'RRULE:FREQ=DAILY;INTERVAL=3;UNTIL=20250110',
      'SUMMARY:블랙핑크',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:b',
      'DTSTART;VALUE=DATE:20230301',
      'RRULE:FREQ=YEARLY',
      'SUMMARY:퀸즈 창단 기념 경기 5:5',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');
    const result = calendarToLines(await readCalendarFiles('x.ics', new TextEncoder().encode(ics)), { teams, today });
    expect(result.text.split('\n')).toEqual([
      '2023/3/1 퀸즈 창단 기념 경기 5:5 1시간',
      '2024/3/1 퀸즈 창단 기념 경기 5:5 1시간',
      '2025/1/1 블랙핑크 1시간 30분',
      '2025/1/4 블랙핑크 1시간 30분',
      '2025/1/7 블랙핑크 1시간 30분',
      '2025/1/10 블랙핑크 1시간 30분',
      '2025/3/1 퀸즈 창단 기념 경기 5:5 1시간',
      '2026/3/1 퀸즈 창단 기념 경기 5:5 1시간',
    ]);
  });

  it('캘린더 파일이 아니면 알려준다', async () => {
    await expect(readCalendarFiles('memo.txt', new TextEncoder().encode('hello'))).rejects.toThrow('캘린더 파일이 아니에요');
  });
});

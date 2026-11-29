import { describe, expect, it } from 'vitest';
import { createSampleData } from '../../../testing/sampleData';
import { parseAppData } from '../../../domain/appDataSchema';
import { createBackupFile, parseBackupText } from './backupService';

describe('backupService', () => {
  it('백업한 파일로 같은 데이터를 복원할 수 있다', () => {
    const data = createSampleData();
    const file = createBackupFile(data, new Date(2026, 10, 27, 9));
    expect(file.filename).toBe('hockey-journal-backup-2026-11-27.json');
    const parsed = parseBackupText(file.text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.backup.data).toEqual(data);
      expect(parsed.backup.summary.recordCount).toBe(data.records.length);
    }
  });

  it('잘못된 파일은 거부한다', () => {
    expect(parseBackupText('not json').ok).toBe(false);
    expect(parseBackupText(JSON.stringify({ app: 'other', formatVersion: 1, data: {} })).ok).toBe(false);
    const data = createSampleData();
    const broken = JSON.parse(createBackupFile(data).text);
    broken.data.records[0].date = '2026-02-30';
    const result = parseBackupText(JSON.stringify(broken));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toContain('날짜');
  });

  it('훈련 기록에 경기 필드가 섞이면 거부한다', () => {
    const data = createSampleData();
    const training = data.records.find((record) => record.kind === 'training');
    const mixed = { ...data, records: [{ ...training, opponentName: '레드윙즈', myScore: 1, opponentScore: 0 }] };
    const result = parseAppData(mixed);
    expect(result.ok).toBe(false);
  });

  it('없는 팀을 가리키는 기록과 0 이하의 운동 시간을 거부한다', () => {
    const data = createSampleData();
    const first = data.records[0];
    expect(parseAppData({ ...data, records: [{ ...first, teamId: 'ghost-team' }] }).ok).toBe(false);
    expect(parseAppData({ ...data, records: [{ ...first, totalMinutes: 0 }] }).ok).toBe(false);
  });

  it('저장된 계산값(승패·미분류)은 복원 데이터에 남기지 않는다', () => {
    const data = createSampleData();
    const withDerived = { ...data, records: data.records.map((record) => ({ ...record, result: 'win', unclassifiedMinutes: 5 })) };
    const result = parseAppData(withDerived);
    expect(result.ok).toBe(true);
    if (result.ok) expect(Object.keys(result.value.records[0] ?? {})).not.toContain('result');
  });

  it('예전 버전의 대회 기록은 경기로 바꿔 읽고, 대회명은 메모 앞에 남긴다', () => {
    const data = createSampleData();
    const game = data.records.find((record) => record.kind === 'match');
    const legacy = { ...data, records: [{ ...game, kind: 'tournament', tournamentName: ' 서울시장배 ', memo: '결승' }] };
    const result = parseAppData(legacy);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const record = result.value.records[0];
      expect(record).toMatchObject({ kind: 'match', memo: '서울시장배\n결승' });
      expect(Object.keys(record ?? {})).not.toContain('tournamentName');
    }
  });

  it('경기 기록에 대회명이 섞이면 거부한다', () => {
    const data = createSampleData();
    const game = data.records.find((record) => record.kind === 'match');
    expect(parseAppData({ ...data, records: [{ ...game, tournamentName: '서울시장배' }] }).ok).toBe(false);
  });

  it('예전 훈련 항목(턴 3종·스틱 핸들링·연습 게임)은 새 항목으로 옮겨 더한다', () => {
    const data = createSampleData();
    const training = data.records.find((record) => record.kind === 'training');
    const legacy = { ...data, records: [{ ...training, totalMinutes: 90, skillMinutes: { outsideTurn: 10, insideTurn: 5, punchTurn: 5, stickHandling: 20, practiceGame: 30, shooting: 10 } }] };
    const result = parseAppData(legacy);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const record = result.value.records[0];
      expect(record?.kind === 'training' ? record.skillMinutes : null).toEqual({ turn: 20, puckHandling: 20, miniGame: 30, shooting: 10 });
    }
  });

  it('아이콘이 없던 예전 팀은 기본 선택지 이름이면 그 아이콘·색으로, 아니면 겹치지 않는 모양으로 채운다', () => {
    const data = createSampleData();
    const legacyTeams = [
      { ...data.teams[0], name: '블랙핑크', color: '#257de0', icon: undefined },
      { ...data.teams[1], name: '화이트베어스', icon: undefined },
      { ...data.teams[2], name: '새벽반', icon: 'heart' },
    ].map(({ icon, ...team }) => (icon ? { ...team, icon } : team));
    const result = parseAppData({ ...data, teams: legacyTeams });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const [blackpink, whitebears, dawn] = result.value.teams;
      expect(blackpink).toMatchObject({ icon: 'heart', color: '#ee7fac' });
      expect(dawn).toMatchObject({ icon: 'heart' });
      expect(whitebears?.icon).not.toBe('heart');
      expect(whitebears?.color).toBe(data.teams[1]?.color);
    }
    expect(parseAppData({ ...data, teams: [{ ...data.teams[0], icon: 'rocket' }, ...data.teams.slice(1)] }).ok).toBe(false);
  });
});

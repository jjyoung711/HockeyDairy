import { describe, expect, it } from 'vitest';
import { emptyAppData, type Team } from '../domain/types';
import { withPresetMinutes } from './HockeyDataProvider';

const team = (id: string, name: string, defaultMinutes: number): Team => ({ id, name, color: '#ee7fac', icon: 'heart', defaultMinutes, active: true, createdAt: '' });

describe('팀 기본 시간', () => {
  it('블랙핑크·퀸즈·캐피탈스가 예전 기본값(90분)이면 80·80·120분으로, 사용자가 바꾼 시간과 다른 팀은 그대로', () => {
    const data = { ...emptyAppData(), teams: [team('a', '블랙핑크', 90), team('b', '퀸즈', 90), team('c', '캐피탈스', 90), team('d', '볼트', 90), team('e', '블랙핑크 2', 90)] };
    expect(withPresetMinutes(data)?.teams.map((item) => item.defaultMinutes)).toEqual([80, 80, 120, 90, 90]);
    const custom = { ...emptyAppData(), teams: [team('a', '블랙핑크', 100), team('b', '퀸즈', 80)] };
    expect(withPresetMinutes(custom)).toBeNull();
  });
});

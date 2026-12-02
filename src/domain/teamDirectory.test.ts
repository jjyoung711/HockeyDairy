import { describe, expect, it } from 'vitest';
import { opponentDirectoryNames, searchTeamDirectory, TEAM_DIRECTORY } from './teamDirectory';

const names = (query: string) => searchTeamDirectory(query).map((team) => team.name);

describe('하키팀 목록', () => {
  it('149개 팀을 담고, 괄호 속 영어 이름은 다른 이름으로 둔다', () => {
    expect(TEAM_DIRECTORY).toHaveLength(149);
    expect(TEAM_DIRECTORY.find((team) => team.name === '그리핀스 서울')?.aliases).toEqual(['Griffins Seoul', '그리핀스']);
    expect(TEAM_DIRECTORY.find((team) => team.name === '전주 맥파이스 성인부')?.aliases).toEqual(['Magpies', '전주 맥파이스', '맥파이스']);
  });

  it("'블'만 쳐도 '블'로 시작하는 팀이 모두 뜨고, 치는 중인 글자('ㅂ'·'브')와 띄어쓰기는 상관없다", () => {
    expect(names('블').slice(0, 6)).toEqual(['블랙나이츠', '블랙머신', '블랙베어스', '블랙폭스', '블랙핑크', '블루베어스']);
    // 그다음 중간 낱말이 '블'로 시작하는 팀
    expect(names('블').slice(6)).toEqual(['대구 블랙나이츠 성인부', '부산 블루윙스']);
    expect(names('브').slice(0, 6)).toEqual(names('블').slice(0, 6));
    expect(names('ㅂ')).toContain('버팔로윙스');
    expect(names('부산블')).toEqual(['부산 블루윙스']);
    expect(names('캐')).toEqual(['캐피닉스', '캐피볼트', '캐피탈스', '서울대 캐피탈스', '전북대 치과대학 캐나인']);
    expect(names('엘')).toEqual(['엘랑']);
    expect(names('wor')).toEqual(['World Blades Seoul']);
  });

  it('내가 등록한 팀은 상대 팀 이름에서 뺀다 (띄어쓰기가 달라도)', () => {
    const list = opponentDirectoryNames(['블랙 핑크', '캐피탈스']);
    expect(list).not.toContain('블랙핑크');
    expect(list).not.toContain('서울대 캐피탈스');
    expect(list).toContain('트리걸스');
  });
});

describe('줄여 부르는 이름', () => {
  it("'블핑'으로 찾아도 블랙핑크가 나온다", () => {
    expect(searchTeamDirectory('블핑').map((team) => team.name)).toContain('블랙핑크');
  });
});

describe('다르게 적은 이름', () => {
  it("'로켓걸즈'로 찾아도 로켓걸스가 나오고, 새 상대 팀(세이렌·와이번즈·인천 썬더스)도 찾는다", () => {
    expect(searchTeamDirectory('로켓걸즈').map((team) => team.name)).toContain('로켓걸스');
    expect(searchTeamDirectory('세이').map((team) => team.name)).toContain('세이렌');
    expect(searchTeamDirectory('와이번').map((team) => team.name)).toEqual(expect.arrayContaining(['와이번즈', '와이번즈걸즈']));
    expect(searchTeamDirectory('인천').map((team) => team.name)).toContain('인천 썬더스');
  });
});

describe('블랙핑크 줄임말', () => {
  it("'블핑'·'불핑'으로 찾아도 블랙핑크", () => {
    expect(searchTeamDirectory('불핑').map((team) => team.name)).toContain('블랙핑크');
    expect(searchTeamDirectory('블핑').map((team) => team.name)).toContain('블랙핑크');
  });
});

/**
 * 테스트용 가짜 캘린더 (Claude 링크에서 파일 없이 '복원 전에 고르기'를 해 볼 수 있게).
 * 하키 45개 · 애매한 일정 25개 · 하키 아닌 일정 30개를 섞어 2025년 6월부터 5일마다 하나씩.
 */
const HOCKEY = [
  "블랙핑크 훈련",
  "블랙핑크훈련",
  "하키 레슨",
  "하키 개인레슨",
  "아이스하키",
  "하키게임",
  "훈련",
  "경기",
  "경기 3:2",
  "블랙핑크 트리걸스 3:0",
  "블랙핑크 경기 vs 볼트 2:10",
  "친선 경기",
  "한돈배 경기",
  "블랙핑크 목동",
  "블랙핑크 태릉 21:00",
  "블랙핑크 자체전",
  "블랙핑크 청백전",
  "블랙핑크 미니게임",
  "블랙핑크 퍽 핸들링",
  "블랙핑크 슈팅 연습",
  "와이번즈걸즈 연습경기",
  "블랙핑크 부산블루윙스 1:1",
  "하키 훈련 목동",
  "블랙핑크 새벽",
  "블랙핑크 정기훈련",
  "하키",
  "블랙핑크 경기 퀸즈",
  "경기 vs 트리걸스",
  "블랙핑크 1:3 캐피닉스",
  "하키 경기",
  "블랙핑크 훈련 10:15",
  "블랙핑크 스케이팅",
  "하키 강습",
  "블랙핑크 게임",
  "블랙핑크 vs 핑크베놈 4:2",
  "훈련 목동",
  "블랙핑크 오전",
  "하키 훈련",
  "블랙핑크 경기",
  "블랙핑크 트리걸스 0:2",
  "블랙핑크 엣지 훈련",
  "블랙핑크 골리 연습",
  "한돈배 예선 경기",
  "블랙핑크 롯데",
  "하키 미니게임",
];
const DOUBTFUL = [
  "노래대회",
  "영어말하기 대회",
  "한인체육대회",
  "가족사랑 걷기대회",
  "블랙핑크 회식",
  "목동 링크",
  "하키 회비",
  "노래 경기",
  "아들 하키 훈련",
  "소울 3:0",
  "피아노 연습",
  "운전 연습",
  "발표 연습",
  "코딩 대회",
  "블랙핑크 송년회",
  "하키 장비 구매",
  "게임 대회",
  "회사 체육대회",
  "하키 회비 입금",
  "블랙핑크 단체사진",
  "합창 연습",
  "퀸즈 갬빗 보기",
  "강아지 훈련",
  "웅변대회",
  "예비군 훈련",
];
const OTHERS = [
  "주일 예배",
  "치과",
  "택배 찾기",
  "병원",
  "팀 회의",
  "생일 파티",
  "마트 장보기",
  "축구 경기",
  "요가",
  "출장",
  "결혼식",
  "동창회",
  "이사",
  "미용실",
  "카드값",
  "엄마 생신",
  "수요예배",
  "건강검진",
  "은행",
  "친구 만남",
  "영화 보기",
  "도서관",
  "세차",
  "김장",
  "어린이집 상담",
  "야구 직관",
  "수영 강습",
  "등산",
  "점심 약속",
  "월급날",
];

export const SAMPLE_COUNTS = {
  hockey: HOCKEY.length,
  doubtful: DOUBTFUL.length,
  others: OTHERS.length,
};

export function sampleCalendarText(): string {
  const all = [...HOCKEY, ...DOUBTFUL, ...OTHERS];
  // 늘 같은 순서로 섞기
  let seed = 7;
  const rand = () =>
    (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = all.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [all[i], all[j]] = [all[j] as string, all[i] as string];
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  const start = Date.UTC(2025, 5, 1);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "X-WR-CALNAME:테스트 캘린더",
  ];
  all.forEach((title, index) => {
    const day = new Date(start + index * 5 * 86_400_000);
    const date = `${day.getUTCFullYear()}${pad(day.getUTCMonth() + 1)}${pad(day.getUTCDate())}`;
    const hour = 18 + (index % 4);
    lines.push(
      "BEGIN:VEVENT",
      `UID:sample-${index}`,
      `DTSTART;TZID=Asia/Seoul:${date}T${pad(hour)}0000`,
      `DTEND;TZID=Asia/Seoul:${date}T${pad(hour + 2)}0000`,
      `SUMMARY:${title}`,
      "END:VEVENT",
    );
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

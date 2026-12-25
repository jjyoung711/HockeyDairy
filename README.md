# 하키 일지

아이스하키 동호회 회원이 휴대폰에서 훈련과 경기를 기록하는 웹 앱입니다. 개인별 달력과, 그 아래로 스크롤하면 이어지는 한 해 리포트(총 시간, 훈련·경기 비중, 월별·팀별·훈련 항목별 시간, 경기 성적)를 한 페이지에서 제공합니다.
React 19, TypeScript, React Router 7, Vite로 만들었습니다. 회원가입 없이 쓰며, 데이터는 이 기기의 브라우저(localStorage)에 저장됩니다.

## 실행

```bash
npm install
npm run dev          # 개발 서버
npm run build        # 타입 검사 + 배포용 빌드(dist/)
npm run preview      # 빌드 결과 미리보기 (http://localhost:4173)
npm test             # 단위 테스트 (Vitest)
npm run test:e2e     # 브라우저 E2E (Playwright, 모바일 크롬 375×760, 서울 시간대)
```

E2E는 `npx playwright install chromium`을 한 번 실행한 뒤 돌립니다. 이미 설치된 크롬을 쓰려면 `PLAYWRIGHT_CHROME_PATH=/path/to/chrome npm run test:e2e`로 실행하세요.

## 웹앱으로 배포 (홈 화면 설치·오프라인)

```bash
npm run build:web    # dist-web/ : 해시 주소 + manifest + 아이콘 + sw.js
```

- `dist-web` 폴더를 그대로 아무 정적 호스팅에 올리면 됩니다 (넷리파이 드롭에 끌어다 놓기, 깃허브 페이지, 클라우드플레어 페이지 등). 주소가 `/#/calendar` 형태라 서버 설정이 필요 없고, 하위 경로(`/hockey-journal/`)에 올려도 동작합니다.
- 홈 화면에 추가하면 앱처럼 전체 화면으로 열리고, 인터넷이 없어도 열립니다 (`sw.js`가 파일을 저장해 둠). 새로 올리면 다음에 앱을 열 때 새 버전으로 바뀝니다.
- 설치되지 않은 브라우저에서는 달력 위 작은 알림과 설정 맨 위에 '홈 화면에 추가'가 보입니다. 안드로이드 크롬은 바로 설치 창이 뜨고, 아이폰 사파리는 '공유 → 홈 화면에 추가' 안내가 뜹니다.
- 시작할 때 `navigator.storage.persist()`로 저장소 보호를 요청합니다. 아이폰 사파리는 오래 안 쓴 사이트의 저장소를 지울 수 있으니 홈 화면에 추가해 쓰도록 안내합니다.
- 기록은 기기·브라우저마다 따로 저장됩니다. 다른 주소나 기기로 옮길 때는 설정 → 백업·복원을 씁니다.
- 앱 아이콘: 분홍 바탕의 아이스링크와 연필 (`public/icons/*.png`, 탭 아이콘 `public/favicon.png`, 첫 화면 로고 `src/assets/app-icon.png`). 홈 화면에는 아이콘 아래 이름이 따로 보이므로 그림 속 글씨는 넣지 않았고, 안드로이드 원형 아이콘용(maskable)은 가장자리 여백을 더 둡니다.

## 배포

- **웹앱: GitHub Pages** (https://jjyoung711.github.io/HockeyDairy/). `main`에 푸시하면 `.github/workflows/deploy.yml`이 `npm run build:web` 결과(`dist-web`)를 `gh-pages` 브랜치에 올린다.
- **캘린더 서버: Supabase Edge Function** `hockey-calendar` (`supabase/functions/hockey-calendar`). 드라마 기록 앱이 쓰는 Supabase 프로젝트(`thotxcuzckkxcriknqqp`)에 함수만 따로 얹었다. 그 프로젝트가 멈추거나 지워지면 캘린더 연결도 멈춘다. 고치면 함수를 다시 올려야 한다(자동 배포 아님).
- 넷리파이는 쓰지 않는다 (`netlify.toml`의 `ignore`로 빌드를 건너뛴다. 예전 주소는 마지막 버전 그대로).

## SPA fallback (기본 빌드 `dist`)

`/calendar?month=2026-11&panel=day&date=2026-11-27`처럼 중첩 경로를 직접 열거나 새로고침해도 앱이 뜨려면, 서버가 모르는 경로에도 `index.html`을 돌려줘야 합니다.

| 호스팅 | 설정 |
|---|---|
| Netlify | `public/_redirects`가 포함되어 있습니다 (`/* /index.html 200`). |
| Vercel | `vercel.json`이 포함되어 있습니다. |
| nginx | `location / { try_files $uri /index.html; }` |
| GitHub Pages | 빌드 후 `cp dist/index.html dist/404.html` |
| vite preview | 별도 설정이 필요 없습니다. |

정적 파일만 올릴 수 있고 fallback을 설정할 수 없는 곳에는 해시 라우팅 빌드를 씁니다.

```bash
npm run build:artifact                          # VITE_ROUTER_MODE=hash, 상대 경로 → dist-artifact/
node scripts/inline-artifact.mjs dist-artifact  # 스크립트·스타일을 합친 파일 하나 → dist-artifact/index.single.html
```

## 화면 원칙

- 제목이 곧 설명입니다. 부제·안내문은 결과가 되돌릴 수 없거나 헷갈릴 때만 씁니다.
- 글 대신 보이는 것으로 알립니다: 이름 옆 연필(누르면 수정), 진행 점, 팀 아이콘 묶음, 달력에 보일 칩 미리보기, 흐리게 표시한 숨긴 팀, 승·무·패 배지.
- 같은 정보는 한 번만 씁니다: 점수판 하나에 팀 이름·점수·결과, 날짜 목록 카드에는 팀 이름 한 번, 추가 단추 하나.
- 보면 아는 입력칸(날짜·팀·종류·메모)은 이름표를 숨기고, 읽기 프로그램에는 남깁니다. 뒤로 단추는 화살표만 보이고 읽기 프로그램에는 'OO으로 돌아가기'로 읽힙니다.
- 빈 달력 칸은 비워 두고 오늘 칸에만 연필을 둡니다. '오늘' 단추는 다른 달을 볼 때만 나타납니다.
- 미리보기가 있는 작업(이전 기록 복원)은 따로 묻지 않고 바로 실행한 뒤 잠깐 '되돌리기'를 줍니다.

## 경로

| 경로 | 화면 | URL로 관리하는 상태 |
|---|---|---|
| `/` | 시작 화면 | 없음 |
| `/onboarding/name` | 최초 이름 등록 | `returnTo` |
| `/onboarding/teams` | 최초 팀 등록 | `returnTo` |
| `/calendar` | 달력 + 아래로 이어지는 그해 리포트 (리포트의 연도 전환·내 팀 선택은 화면 안 상태) | `month`, `panel=day\|record`, `date`, `recordId` |
| `/settings` | 설정 | `panel=profile` |
| `/settings/teams` | 팀 | `panel=team`, `teamId` |
| `/statistics` | 예전 주소 → 달력으로 넘김 (`year`는 그해 달력, `panel=record&recordId`는 그 기록의 편집 화면) | 없음 |
| `/settings/data` | 백업·복원 | 없음 |
| `/settings/import` | 이전 기록 복원 (붙여 넣기) | 없음 |
| `/settings/calendar` | 캘린더 연결 (구글·아이폰 iCal 주소 → 앱을 열 때 새 하키 일정 자동 기록) | 없음 |
| 그 외 | NotFoundPage | 없음 |

- 모달을 여는 것과 페이지 사이 이동은 push, 월·연도·필터 변경과 기본값 보충·잘못된 값 정리는 replace로 처리합니다.
- 모달을 닫을 때는 `resolveModalClose`가 이력 원장(sessionStorage)으로 직전 항목이 앱 내부의 것인지 확인합니다. 확인되면 한 단계 뒤로 가고, 확인되지 않으면 소유 페이지의 기본 목적지로 replace합니다. 그래서 직접 링크로 열었더라도 닫을 때 앱 밖으로 나가지 않습니다.
- 저장하지 않은 편집이 있으면 뒤로가기·닫기·페이지 이동 때 "변경사항을 버릴까요?"를 묻습니다.

## 화면별 파일

| 화면 | 주요 파일 | 하위 파일 |
|---|---|---|
| 01 시작 | `pages/SplashPage.tsx` | `components/branding/SplashArt.tsx`(선수·글씨가 양쪽에서 모이는 그림, `assets/splash/*.webp`), 판정은 `app/OnboardingGuard.tsx` |
| 02 이름 등록 | `pages/onboarding/NameOnboardingPage.tsx` | `features/profile/components/NameForm.tsx`, `features/onboarding/hooks/useOnboarding.ts` |
| 03 팀 등록 | `pages/onboarding/TeamOnboardingPage.tsx` | `features/teams/components/TeamForm.tsx`, `TeamList.tsx`, `TeamColorPicker.tsx` |
| 04 달력 | `pages/CalendarPage.tsx` | `features/calendar/components/CalendarHeader·MonthNavigation·CalendarGrid·CalendarDayCell·MonthSummary·CalendarModalController.tsx`, `hooks/useCalendarMonth.ts`, `utils/calendarDates.ts`, `utils/calendarChips.ts`, 아래 리포트는 `features/statistics/components/StatisticsReport.tsx` |
| 05 날짜별 목록 | `features/records/components/DayRecordsSheet.tsx` | `RecordSummaryCard.tsx`, `MatchResultBadge.tsx` |
| 06 기록 작성·수정 | `features/records/components/RecordEditorSheet.tsx` | `RecordCommonFields`, `TrainingFields`, `TrainingSkillRow`, `TrainingTimeSummary`, `MatchFields`, `OpponentPicker`, `NameSuggestionInput`, `hooks/useRecordForm.ts`, `utils/recordValidation.ts`, `utils/recordDraft.ts` |
| 07 설정 | `pages/SettingsPage.tsx` | `components/ui/SettingsMenuItem.tsx`, `features/profile/components/ProfileNameDialog.tsx` (NameForm 재사용) |
| 08 팀 | `pages/TeamManagementPage.tsx` | `features/teams/components/TeamEditorSheet.tsx` (TeamForm 재사용), `TeamListItem.tsx` |
| 09 통계 (달력 아래) | `features/statistics/components/StatisticsReport.tsx` | `OverviewStats`(총 시간·훈련/경기 비중), `MonthlyTimeChart`(월별 막대), `TeamTimeStats`(팀별 비중), `SkillTimeStats`(훈련 항목 순위), `MatchStatsSection`(성적·상대 팀별·경기 기록), `components/ui/SegmentedBar.tsx`, `hooks/useStatistics.ts`, `utils/aggregateStatistics.ts`. 예전 주소는 `pages/StatisticsRedirectPage.tsx` |
| 10 백업·복원 | `pages/DataManagementPage.tsx` | `features/backup/components/BackupExportPanel.tsx`, `BackupImportPanel.tsx`, `services/backupService.ts` |
| 11 이전 기록 복원 | `pages/RecordImportPage.tsx` | `features/import/utils/parseRecordText.ts`(줄마다 날짜·팀·시간·경기 점수·훈련 항목·메모 읽기, 처음 보는 팀은 `domain/teamGuess.ts`로 아이콘·색을 골라 새 팀으로 또는 팀 미정으로), `components/ImportPreview.tsx`, 추가는 `state/dataMutations.ts`의 `importRecords` |

공통 기반은 다음과 같습니다.

- `app/App.tsx`: Provider와 라우터 조합만 담당합니다.
- `app/router.tsx`, `app/RootRoute.tsx`, `layouts/AppLayout.tsx`
- `routing/`: `navigationTypes`(받은 타입 정의), `routeState`, `routeBuilders`, `useRouteModal`, `useUnsavedChangesGuard`, `navigationLedger`, `resolveModalClose`, `useNavigationLedger`, `usePageRoute`, `useNavigateUp`
- `state/`: `HockeyDataProvider`, `useHockeyData`, `selectors`, `dataMutations`
- `services/`: `storageService`, `fileSaveService`, `preferences`(기기에만 두는 화면 설정: '시간도 적기')
- `components/ui`, `components/inputs`: 기록 데이터·저장소를 모르는 공통 UI. `WheelPicker`, `DurationPicker`(정수 분), `ScorePicker`(미입력과 0점 구분), `BottomSheet`, `ConfirmDialog`, `SegmentedBar`(전체를 나눈 막대) 등

의존 방향은 페이지 → 기능 컴포넌트·훅 → 공통 UI, 기능 훅 → 데이터 상태 → 저장 서비스 → 도메인 순서입니다. 역방향 import는 없습니다.

## 데이터

- 앱 데이터는 `{ schemaVersion: 1, onboarded, user: { name }, teams: Team[], records: HockeyRecord[] }` 구조입니다.
- 기록은 `kind: 'training' | 'match'` 판별 유니온입니다. 훈련 기록에는 `skillMinutes`만, 경기 기록에는 `opponentName`·`myScore`·`opponentScore`만 담습니다.
- 예전 버전에서 대회(`kind: 'tournament'`)로 저장한 기록이나 백업 파일은 읽을 때 경기로 바뀌고, 대회명은 메모 첫 줄로 옮겨집니다.
- 시간은 모두 정수 분으로 저장합니다. 승·패·무와 미분류 시간은 저장하지 않고 매번 계산합니다.
- 날짜는 현지 날짜 키(`YYYY-MM-DD`)로 저장하며 `toISOString()`을 쓰지 않습니다.

## 확인한 항목

`npm test`는 100개 단위 테스트로 날짜, 시간, 검증, 통계, 백업, URL, 이력 원장, 데이터 변경, 붙여 넣기 읽기를 확인합니다.
`npm run test:e2e`는 46개 흐름을 실제 크롬에서 확인합니다. (휴대폰 한글 입력 중 바로 버튼을 누르는 경우 포함)

- 시작 화면 → 이름 → 팀 → 달력으로 이어지고, 다시 열면 등록 화면 없이 달력이 뜹니다.
- 2026년 11월 1일이 일요일 칸에 오고, 일요일은 빨강·토요일은 파랑으로 표시되며, 오늘이 강조됩니다. 경기는 빨간 박스로, 훈련은 팀 색으로 보입니다. 월을 옮겨도 이력이 늘지 않습니다.
- 한 날짜에 훈련·경기를 여러 개 저장할 수 있고, 저장 버튼을 두 번 눌러도 기록은 1건입니다.
- 팀 기본 시간이 새 기록에 들어갑니다. 훈련 항목 21개(인사이드 엣지·아웃사이드 엣지·턴·스탑·스타트·피벗·스케이팅·백스케이팅·퍽 핸들링·포지셔닝·보드 플레이·페이스오프·슈팅·골리·미니게임·오프아이스·체력훈련·모학·스트레칭·웜업·기타)는 기본으로 눌러서 체크만 합니다(0분으로 저장). '시간도 적기'를 켜면 항목마다 분을 정하고, 합계가 총 시간을 넘으면 안내하고 저장을 막습니다. 이 설정은 기기에 기억하고, 시간이 적힌 기존 기록은 켜진 채로 열립니다. 끈 채로 저장하면 적어 둔 항목 시간은 빠지고 체크만 남습니다. 선택을 해제하면 그 시간도 빠집니다. 예전 항목(턴 3종·스틱 핸들링·연습 게임)으로 저장된 기록은 턴·퍽 핸들링·미니게임으로 옮겨 읽습니다.
- 팀 이름 입력에는 블랙핑크·볼트·엘랑·캐피탈스·퀸즈가 늘 선택지로 있고, 이미 등록한 이름은 고를 수 없게 표시됩니다. 선택지를 누르면 그 팀의 아이콘·색이 함께 정해집니다(블랙핑크 분홍 하트, 볼트 파란 세모, 엘랑 초록 다이아몬드, 캐피탈스 검은 동그라미, 퀸즈 보라 왕관).
- 팀마다 아이콘을 정합니다: 도형 8개(팀 색으로 칠함), 자연 8개(불·물·나무·꽃·클로버·해·달·눈송이), 동물 12개(호랑이·곰·토끼·강아지·고양이·사자·늑대·벌·새·독수리·펭귄·상어). 달력 칸에는 팀 이름 없이 아이콘 + 시간(경기는 빨간 박스 + 승·무·패)만 보이고, 칸 어디를 눌러도(아이콘 위 포함) 그날 기록 목록이 열립니다. 팀 이름은 달력 머리의 '팀 정보' 아이콘을 누르면 '아이콘 + 팀 이름'으로 펼쳐집니다(활동 중인 팀 + 그 달에 기록이 있는 숨긴 팀, 다시 누르면 접힘). 아이콘이 없던 예전 팀은 읽을 때 채워 저장합니다.
- 점수를 모두 입력해야 저장되고, 0:0은 무승부로 저장됩니다. 상대 팀 이름은 공백을 정리하고 같은 이름이면 기존 이름으로 맞춥니다.
- 훈련 항목별 통계는 '횟수'(그 항목을 체크한 훈련 수, 훈련 N회 중)와 '시간'을 바꿔 볼 수 있고, 시간을 적은 기록이 없으면 횟수로 시작합니다.
- 이전 기록 복원: `2026/11/1 블랙핑크`처럼 한 줄에 하나씩 붙여 넣으면 미리 보여주고 한 번에 달력에 넣습니다. 날짜는 `2026.11.1`, `2026-11-01`, `2026년 11월 1일`, `26/11/1`, `20261101`, 연도 없는 `11/1`(위 줄 연도, 없으면 올해·아직 안 온 날이면 작년)을 읽습니다. 등록된 팀 이름만 받고(띄어쓰기·'팀' 붙임 무시), `1시간 30분`·`90분`은 시간, `경기 레드윙즈 3:2`·`vs 블루샤크 1대4`는 경기, 훈련 항목 이름은 체크, 나머지는 메모가 됩니다. 등록 안 된 팀·없는 날짜·아직 안 온 날짜·점수 없는 경기는 이유를 보여주고 건너뛰며, 이미 달력에 있는 날·팀·종류도 넣지 않습니다.
- 캘린더에서 옮기기: 이전 기록 복원 화면의 '캘린더 파일'로 구글 캘린더 내보내기 ZIP(컴퓨터에서 설정 → 가져오기/내보내기 → 내보내기)이나 아이폰·iCloud .ics(캘린더 앱에서 공개 캘린더 링크 → 컴퓨터 브라우저에서 webcal을 http로)를 고르거나, 파일을 붙여 넣기 칸에 붙여 넣거나 끌어다 놓거나, 파일 내용(BEGIN:VCALENDAR …)을 그대로 붙여 넣습니다. 등록된 팀 이름이 있거나 '하키'·'아이스하키'(hockey)가 있거나 팀 이름과 같은 캘린더의 일정만 골라 붙여 넣기 줄로 바꿉니다(등록 안 된 팀·다른 일정은 빼고 수만 알림). 팀 이름 없이 '하키'만 있는 일정은 고른 팀(기본: 기록이 가장 많은 팀, 팀이 둘 이상이면 칩으로 바꿈)으로 자동 등록합니다. 시간은 일정의 시작~끝, 종일 일정은 팀 기본 시간. 반복 일정은 오늘까지 날짜별로 펼치고 빠진 날·옮긴 날·취소한 일정을 반영합니다. ZIP은 브라우저 내장 압축 해제로 풉니다(`features/import/utils/unzip.ts`, `calendarImport.ts`).
- 경기 점수는 선택입니다: 둘 다 비우면 점수 없이 저장하고(한쪽만 넣으면 안내), 달력에는 빨간 박스에 시간, 날짜 목록에는 '경기', 통계에서는 경기 수에는 넣고 승·무·패·비율에서는 빼며 '점수 없음 N'으로 따로 보여 줍니다. 붙여 넣기의 '경기 레드윙즈'처럼 점수 없는 줄도 받고, 상대 팀까지 없으면 '상대 미정'으로 넣습니다(직접 기록할 때도 상대 팀 칸은 선택, 상대 미정은 상대 팀별 성적에서 뺌). '경기·시합·대회·친선전'과 '한돈배·회장배·○○리그·○○컵' 같은 대회 이름은 팀 이름이 없어도 경기로 가져오고, 대회 이름·예선·결승 같은 말은 메모로 남깁니다(축구·야구 등 다른 운동은 제외). 경기는 새 기록·시간 없는 복원 줄 모두 1시간이 기본입니다(시간을 직접 바꾸면 그대로).
- 지금까지(통계 맨 위): 첫 기록부터 '하키 N년 M개월', 총 횟수·총 시간, 훈련·경기 각각 횟수와 시간 (모든 연도·팀). 연도별 통계에서도 훈련·경기 시간 옆, 월별·팀별에 횟수를 함께 보여 줍니다.
- 나의 하키 성장(달력 맨 아래): 모든 날짜·팀의 운동 시간을 분으로 먼저 더해 60분마다 1 XP(남은 분은 이월), 단계마다 필요한 누적 XP가 커짐(`domain/hockeyLevel.ts`). 이 앱의 기록은 모두 참석해 끝낸 훈련·경기라(예정·취소·불참 상태 없음, 시간 1분 이상 필수) 모든 기록을 셉니다. 늘 원본 기록에서 다시 계산하므로 수정·삭제·달 이동·다시 열기에도 같은 값입니다. Lv.1 하키 아기(0) · 어린이(100) · 청소년(500) · 어른(1000) · 중년(1500) · 장년(2000) · 어르신(2500) · Lv.8 하키 선인(3000, 바는 100% · MAX, 그 뒤에도 XP는 계속 쌓임). 진행률은 그 단계 안에서 (예: 236 XP = Lv.2, 136 / 400 XP, 34%). 캐릭터는 `src/assets/levels/level-01~08.png`(투명 배경, object-fit: contain). 경험치 바는 차콜 바탕에 골드→살구 게이지, 숫자는 늘 바 한가운데. 마지막으로 보여 준 XP를 기기에 기억해 두었다가 늘었을 때만 차오르고, 단계가 오르면 100%까지 찬 뒤 캐릭터가 바뀌며 반짝이고 새 바가 0%부터 찹니다(새로고침에 반복 없음, 모션 줄이기면 바로 표시).
- 전체 시간은 기록의 총 시간만 더하고, 운동한 날은 날짜 기준으로 셉니다. 연도·내 팀 필터가 통계에 함께 적용됩니다. 달력 아래로 스크롤하면 보고 있는 달이 속한 해의 통계 전체가 이어집니다.
- 수정·삭제 후 달력과 통계가 바로 바뀌고, 새로고침해도 기록이 남습니다.
- 달력 → 목록 → 편집 → 뒤로 → 목록 → 뒤로 → 달력 순서로 돌아갑니다. 직접 링크로 연 모달도 앱 안에서 닫힙니다. 모달 URL을 새로고침하면 같은 모달이 열리고, 없는 ID는 안내 후 안전한 화면으로 갑니다. 등록 후에는 원래 요청한 경로로 돌아가고, 외부 `returnTo`는 거부합니다.
- 팀 이름·기본 시간을 바꾸거나 팀을 숨겨도 기록과 통계는 유지되고, 숨긴 팀은 새 기록 목록에서만 빠집니다.
- 백업 파일을 저장한 뒤 다시 복원할 수 있고, 잘못된 파일을 골라도 기존 데이터가 그대로입니다. 새 기기에서도 백업으로 복원할 수 있습니다.
- 휠은 터치 스크롤(CDP 터치 이벤트)·마우스 휠·키보드로 움직이며 가운데에 맞춰 멈춥니다. 320px 화면에서도 가로 스크롤이 생기지 않습니다.

## 남은 제약

- 데이터는 기기의 브라우저에만 저장됩니다. 다른 기기와 자동으로 동기화되지 않으므로 기기를 바꾸기 전에 백업이 필요합니다.
- iOS Safari에서 7일 넘게 열지 않으면 브라우저가 저장소를 지울 수 있습니다. 홈 화면에 추가해 쓰거나 정기적으로 백업하는 것이 좋습니다.
- 손가락 조작은 크롬 모바일 에뮬레이션(터치 이벤트)으로만 확인했습니다. 실제 iPhone·Android 기기에서는 시험하지 않았습니다.
- 날짜 입력은 브라우저 기본 날짜 선택기를 씁니다. 표시 형식은 기기 언어 설정을 따릅니다.

## 캘린더 연결 (자동 기록)

- 설정 → 캘린더 연결에 구글 캘린더의 "iCal 형식의 비공개 주소"나 아이폰 공개 캘린더 링크(webcal://)를 넣으면, 앱을 열 때마다(10분 간격) 오늘까지의 하키 일정 중 아직 안 본 것만 기록으로 넣고 '되돌리기'를 띄운다. 한 번 본 일정은 지워도 다시 들어오지 않는다.
- 캘린더에서 오는 일정은 일정 길이와 상관없이 훈련 1시간 30분, 경기 1시간(제목에 시간을 적었으면 그 시간). `블랙핑크 트리걸스 3:0`처럼 점수가 있으면 경기·상대·점수로 읽는다.
- 일정은 UID@날짜로 알아본다. 제목이 바뀌면(점수를 나중에 적음) 앱이 넣은 기록을 사용자가 고치지 않았으면 새 제목대로 고치고, 고쳤거나 직접 적은 기록이면 비어 있는 점수만 채운다.
- 가져오는 일정: 등록된 팀 이름, 하키·아이스하키·hockey·한돈배, 훈련·경기·대회(뒤에 한글이 바로 붙지 않을 때. 다른 운동·교회·예비군·헬스 PT 말이 있으면 뺀다)만. 예전 규칙(○○배)으로 들어온 교회 예배 기록은 캘린더 연결 화면에서 찾아 지울 수 있다.
- 브라우저는 캘린더 파일을 바로 못 읽어서(CORS) Supabase Edge Function `supabase/functions/hockey-calendar`가 구글·iCloud·아웃룩 주소만 대신 받아 준다. 네이버 캘린더는 아이디 + 애플리케이션 비밀번호(CalDAV)로 받는다.
- 함수는 웹앱 주소(`https://jjyoung711.github.io`)에서 온 요청에만 답을 읽게 한다(CORS). 아무것도 저장하지 않는다.
- 웹 빌드(`.env.web`의 `VITE_CALENDAR_PROXY`·`VITE_CALENDAR_KEY`)에서만 켜진다. 연결 정보는 그 기기의 localStorage(`hockey-journal:calendar-feed`)에만 있다.

## 하키팀 목록

- `src/domain/teamDirectory.ts`: 국내 동호회·대학·여자부·연합팀 146개 이름. 괄호 속 영어 이름, '성인부·성인팀'과 앞의 지역·학교 이름을 뗀 이름도 같은 팀으로 본다.
- 팀 이름·상대 팀 칸에 '블'만 쳐도 그 글자로 시작하는 팀이 뜬다 (띄어쓰기 무시, 'ㅂ'·'브'처럼 치는 중인 글자도).
- 캘린더 일정 제목에 내 팀이 아닌 목록 팀 이름이 있으면 경기로 읽는다 (`내 팀 경기 vs 상대 점수`로 다시 적음). 훈련·연습·훈련 항목만 적혔거나 'A vs B'로 직접 적었으면 그대로.
- 붙여 쓴 말은 띄워서 읽는다 (`spaceOut`: 하키훈련, 블랙핑크경기, 블랙핑크vs트리걸스).

## 캘린더 하키 일정 고르기 (`isHockeyTitle`)

1. 빼는 말이 있으면 무조건 뺀다: 다른 운동·필드/롤러/에어하키, 교회, 직관·중계, 구매·회비·장비, 회식·모임·생일, 공연·영화, 병원·회의, 가족(아들·딸) 하키.
2. 하키·아이스하키·hockey·한돈배 → 하키.
3. 내 팀 이름 → 하키 말(훈련·경기·점수·vs·하키 전용 훈련 항목)이 있거나, 나머지가 모두 하키에서 쓰는 말(링크·시간·요일·훈련 항목)일 때만.
4. 다른 팀 이름 → 하키 말이 있거나 팀 이름이 둘일 때. 이름만 있으면 트리걸스처럼 분명한 이름만 (볼트·소울·백호·블랙핑크 같은 흔한 낱말은 안 됨).
5. 훈련·경기·대회 → 제목이 거의 그 말뿐일 때만.
- 대회는 하키 말이 아니다: 대회가 들어간 일정(체육대회·걷기대회·말하기대회·하키 대회)은 뺀다. 하키는 늘 '경기'·'게임'.
- 하키 말 모음은 `hockeyWords.ts` 하나: 캘린더 가져오기와 붙여 넣기(복원)가 같은 규칙을 쓴다. 팀 없는 줄은 빼는 말이 있으면 '하키 일정이 아니에요'.
- 경기·게임(시합·vs·○○배)이라는 말이 없으면 훈련. 숫자:숫자가 있어도 훈련이고 메모로 남긴다. 단, 상대 팀 이름(하키팀 목록·예전 상대)과 점수가 같이 있으면 경기 (`블랙핑크 트리걸스 3:0`).
- 숫자:숫자만으로는 하키가 아니다. 점수는 한 팀 0~15점: 15보다 큰 숫자(19:30·21:00·7:30)와 0으로 시작하는 두 자리(00·08·09)는 시각, '1:1 레슨'도 점수가 아니다. 흔한 낱말 팀 이름은 점수만 있어도 안 되고 경기·훈련·vs 같은 말이 있어야 한다.
- `calendarHockeyFilter.test.ts`에 하키 아닌 일정 200여 개·하키 일정 60여 개 점검 목록이 있다.

## 복원 전에 고르기 (훈련 · 경기 · 삭제)

- 이전 기록 복원 미리보기의 줄마다 훈련·경기·삭제 버튼. 하키로 읽은 줄은 읽은 대로, 애매한 줄(캘린더에서 `[확인]`이 붙은 줄, 하키가 아니라고 본 줄)과 이미 있는 줄은 삭제로 골라 둔다.
- 버튼을 누른 채 위아래로 끌면 지나간 줄이 모두 같은 것으로 골라진다 (빨리 끌어 건너뛴 줄도 채움, 화면 위·아래 끝에서는 저절로 넘어감). 그룹마다 '모두 훈련·경기·삭제'.
- 훈련↔경기로 바꾸면 시간은 기본값(1시간 30분·1시간)으로, 경기를 훈련으로 바꾸면 상대·점수는 메모로. 팀을 모르는 줄을 고르면 '팀 이름 없는 하키 일정' 팀(기본 팀 미정)으로.
- 캘린더 가져오기: 하키 일정은 그대로, 하키일 수도 있는 말(경기·대회·훈련·점수·팀 이름 등)이 있는데 하키로 보기 어려운 일정은 `[확인]`을 붙여 같이 보낸다 (다른 운동·힌트 없는 일정은 뺌). 자동 연결은 `[확인]` 일정을 넣지 않는다.
- 줄마다 맨 위에 원래 일정 제목, 그 아래에 들어갈 팀·훈련/경기·시간 ('팀 미정'으로 들어가는 줄도 원래 제목을 보고 고른다).
- Claude 링크(아티팩트) 빌드에만 '테스트용 가짜 일정 100개로 해 보기' 버튼 (`.env.artifact`의 `VITE_SAMPLE_DATA=on`, `sampleCalendar.ts`).
- `importDecisions.ts`, `components/ImportPreview.tsx`

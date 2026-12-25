/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'hash'면 HashRouter, 그 외에는 BrowserRouter */
  readonly VITE_ROUTER_MODE?: string;
  /** 'on'이면 홈 화면 설치·오프라인 웹앱 (web 빌드) */
  readonly VITE_PWA?: string;
  /** Claude 링크(아티팩트)에서 테스트용 가짜 일정 버튼을 보여 준다 */
  readonly VITE_SAMPLE_DATA?: string;
  /** 캘린더 자동 연결이 캘린더를 받아 오는 서버 함수 주소 (web 빌드) */
  readonly VITE_CALENDAR_PROXY?: string;
  /** 그 서버 함수가 요구하는 공개 키 (Supabase anon) */
  readonly VITE_CALENDAR_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

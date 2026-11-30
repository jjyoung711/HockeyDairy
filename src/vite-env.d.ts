/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'hash'면 HashRouter, 그 외에는 BrowserRouter */
  readonly VITE_ROUTER_MODE?: string;
  /** 'on'이면 홈 화면 설치·오프라인 웹앱 (web 빌드) */
  readonly VITE_PWA?: string;
  /** 캘린더 자동 연결이 캘린더를 받아 오는 주소 (web 빌드: /api/calendar) */
  readonly VITE_CALENDAR_PROXY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

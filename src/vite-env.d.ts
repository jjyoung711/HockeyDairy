/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'hash'면 HashRouter, 그 외에는 BrowserRouter */
  readonly VITE_ROUTER_MODE?: string;
  /** 'on'이면 홈 화면 설치·오프라인 웹앱 (web 빌드) */
  readonly VITE_PWA?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

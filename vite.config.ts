import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';

/** 웹앱 빌드에만: 홈 화면 설치용 manifest·아이콘 연결 (상대 경로라 어느 주소 아래에 올려도 동작) */
function webAppHead(): Plugin {
  return {
    name: 'hockey-web-app-head',
    transformIndexHtml(html) {
      return html
        .replace('href="/favicon.png"', 'href="./favicon.png"')
        .replace(
          '</head>',
          `    <link rel="manifest" href="./manifest.webmanifest" />
    <link rel="apple-touch-icon" href="./icons/apple-touch-icon-v2.png" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  </head>`,
        );
    },
  };
}

/**
 * 기본 빌드(dist): BrowserRouter + 경로 기반 URL. 정적 호스팅에서는 SPA fallback 필요
 *   (public/_redirects, vercel.json, README의 nginx 설정 참고)
 * artifact 빌드(dist-artifact): 상대 경로 자산 + HashRouter. 서버 fallback 없이 동작.
 * web 빌드(dist-web): artifact처럼 상대 경로 + HashRouter에, 홈 화면 설치(manifest)와 오프라인(sw.js)을 더한 웹앱.
 *   어떤 정적 호스팅(넷리파이·깃허브 페이지 등)에 폴더째 올려도 설정 없이 동작한다.
 */
export default defineConfig(({ mode }) => ({
  plugins: mode === 'web' ? [react(), webAppHead()] : [react()],
  base: mode === 'artifact' || mode === 'web' ? './' : '/',
  build: {
    outDir: mode === 'artifact' ? 'dist-artifact' : mode === 'web' ? 'dist-web' : 'dist',
    target: 'es2020',
    sourcemap: false,
    // artifact 빌드는 HTML 파일 하나로 합치므로 시작 화면 그림도 코드 안에 넣는다.
    assetsInlineLimit: mode === 'artifact' ? 512 * 1024 : 4096,
  },
  preview: {
    port: 4173,
  },
  test: {
    include: ['src/**/*.test.ts', 'tests/unit/**/*.test.mjs'],
    environment: 'node',
  },
}));

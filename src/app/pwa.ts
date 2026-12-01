import { useSyncExternalStore } from 'react';

/**
 * 홈 화면 설치·오프라인 (web 빌드에서만).
 * - 안드로이드 크롬 등: 브라우저가 주는 설치 창(beforeinstallprompt)을 받아 두었다가 설정에서 연다.
 * - 아이폰 사파리: 설치 창이 없으므로 '공유 → 홈 화면에 추가'를 안내한다.
 * 홈 화면에서 연 앱은 저장 공간이 덜 지워지므로(사파리는 오래 안 쓴 사이트의 저장소를 지운다) 설치를 권한다.
 */

export const PWA_ENABLED = import.meta.env.VITE_PWA === 'on';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function standalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return installed || nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** 앱 시작 전에 한 번: 설치 창 받기, service worker 등록, 저장 공간 보호 요청 */
export function installPwa(): void {
  if (!PWA_ENABLED || typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    notify();
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          // 앱을 다시 볼 때마다 새 버전이 있는지 확인한다
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') void registration.update().catch(() => undefined);
          });
        })
        .catch(() => undefined);
    });
    // 새 버전이 켜지면 한 번 새로 고쳐 바로 새 버전으로 (처음 설치할 때는 빼고)
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    const reload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return;
      // 무언가 입력하는 중이면 기다렸다가 다음에 앱을 다시 볼 때 새로 고친다
      const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
      if (!typing) {
        reload();
        return;
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reload();
      });
    });
  }
  // 기록이 브라우저 정리로 지워지지 않게 요청 (거절돼도 앱은 그대로 동작)
  navigator.storage?.persist?.().catch(() => undefined);
}

/** 설치 창을 띄운다. 띄울 수 없으면 false (안내 화면을 보여 줄 것) */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferred;
  if (!event) return 'unavailable';
  deferred = null;
  notify();
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') {
      installed = true;
      notify();
    }
    return choice.outcome;
  } catch {
    // 오래된 설치 창 등으로 실패하면 안내 화면으로
    return 'unavailable';
  }
}

/**
 * 지금 어떤 브라우저에서 열었는지. 카카오톡·네이버·인스타그램 같은 앱 안 브라우저는
 * 홈 화면에 추가 기능이 없어서, 사파리·크롬으로 다시 열어야 한다.
 */
export type BrowserKind = 'kakao' | 'inapp' | 'ios-safari' | 'ios-other' | 'samsung' | 'android';

export function browserKind(): BrowserKind {
  if (typeof navigator === 'undefined') return 'android';
  const ua = navigator.userAgent;
  if (/KAKAOTALK/i.test(ua)) return 'kakao';
  if (/NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|; wv\)/i.test(ua)) return 'inapp';
  if (isIOS()) return /CriOS|FxiOS|EdgiOS|Whale/i.test(ua) ? 'ios-other' : 'ios-safari';
  if (/SamsungBrowser/i.test(ua)) return 'samsung';
  return 'android';
}

/** 앱 안 브라우저에서 사파리·크롬으로 다시 열기. 열 수 없으면 false */
export function openInRealBrowser(): boolean {
  const url = window.location.href;
  const kind = browserKind();
  if (kind === 'kakao') {
    window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
    return true;
  }
  if (kind === 'inapp' && !isIOS()) {
    const rest = url.replace(/^https?:\/\//, '');
    window.location.href = `intent://${rest}#Intent;scheme=https;package=com.android.chrome;end`;
    return true;
  }
  return false;
}

/** 누르면: 설치 창을 띄우고, 안 되면 false (안내를 보여 줄 것) */
export async function tryInstall(): Promise<boolean> {
  const outcome = await promptInstall();
  return outcome !== 'unavailable';
}

interface InstallState {
  /** 설정에 '홈 화면에 추가'를 보여 줄지 (웹앱이고 아직 홈 화면에서 연 게 아닐 때) */
  offer: boolean;
  /** 브라우저 설치 창을 바로 띄울 수 있는지 */
  canPrompt: boolean;
}

let snapshot: InstallState = { offer: false, canPrompt: false };
function readState(): InstallState {
  const next = { offer: PWA_ENABLED && !standalone(), canPrompt: deferred !== null };
  if (next.offer !== snapshot.offer || next.canPrompt !== snapshot.canPrompt) snapshot = next;
  return snapshot;
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    readState,
    readState,
  );
}

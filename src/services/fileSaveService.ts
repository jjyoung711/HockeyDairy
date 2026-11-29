/**
 * 생성한 파일을 사용자 기기에 저장한다.
 * - Claude 아티팩트 화면처럼 페이지가 직접 다운로드할 수 없는 곳에서는
 *   런타임의 downloads 기능(window.claude.use('downloads'))을 쓴다.
 * - 일반 배포 환경에서는 <a download>로 저장한다.
 */

export type SaveFileOutcome =
  | { ok: true; method: 'host' | 'browser' }
  | { ok: false; reason: 'declined' | 'unavailable' | 'error'; message: string };

interface DownloadsNamespace {
  save(request: { filename: string; data: string | Blob }): Promise<{ status: 'saved' | 'delivered' }>;
}

interface ClaudeRuntime {
  use(name: string): Promise<unknown>;
}

function getRuntime(): ClaudeRuntime | null {
  const candidate = (globalThis as { claude?: unknown }).claude;
  if (candidate && typeof (candidate as ClaudeRuntime).use === 'function') return candidate as ClaudeRuntime;
  return null;
}

let downloadsPromise: Promise<DownloadsNamespace | null> | null = null;

/** 버튼을 누르기 전에 미리 준비해 두면 클릭 직후 바로 저장을 요청할 수 있다. */
export function prepareFileSaving(): Promise<DownloadsNamespace | null> {
  if (downloadsPromise) return downloadsPromise;
  const runtime = getRuntime();
  if (!runtime) {
    downloadsPromise = Promise.resolve(null);
    return downloadsPromise;
  }
  downloadsPromise = runtime
    .use('downloads')
    .then((namespace) => {
      if (namespace && typeof (namespace as DownloadsNamespace).save === 'function') return namespace as DownloadsNamespace;
      return null;
    })
    .catch(() => null);
  return downloadsPromise;
}

/** 이 화면이 파일 저장을 지원하는지 (아티팩트 화면에서 기능이 없으면 false) */
export async function canSaveFiles(): Promise<boolean> {
  if (!getRuntime()) return true;
  return (await prepareFileSaving()) !== null;
}

function saveWithAnchor(filename: string, text: string, mimeType: string): SaveFileOutcome {
  try {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return { ok: true, method: 'browser' };
  } catch {
    return { ok: false, reason: 'error', message: '파일을 저장하지 못했어요.' };
  }
}

export async function saveTextFile(file: { filename: string; text: string; mimeType: string }): Promise<SaveFileOutcome> {
  if (getRuntime()) {
    const downloads = await prepareFileSaving();
    if (!downloads) {
      return { ok: false, reason: 'unavailable', message: '이 화면에서는 파일 저장을 지원하지 않아요. 텍스트로 복사해 보관해주세요.' };
    }
    try {
      await downloads.save({ filename: file.filename, data: file.text });
      return { ok: true, method: 'host' };
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === 'declined') return { ok: false, reason: 'declined', message: '저장을 취소했어요.' };
      if (code === 'rate_limited') return { ok: false, reason: 'error', message: '잠시 후 다시 시도해주세요.' };
      return { ok: false, reason: 'unavailable', message: '이 화면에서는 파일을 저장할 수 없어요. 텍스트로 복사해 보관해주세요.' };
    }
  }
  return saveWithAnchor(file.filename, file.text, file.mimeType);
}

/** 클릭 처리 안에서 호출해야 한다. 클립보드 권한이 없으면 선택-복사로 한 번 더 시도한다. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 아래 방식으로 재시도 */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.fontSize = '16px';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

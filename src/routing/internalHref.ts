import type { InternalHref } from './navigationTypes';
import { isAppPath } from './appPaths';

const BASE = 'https://hockey-journal.invalid';

/**
 * 브랜드 타입 부여. 검증을 마친 값(routeBuilders 결과, parseInternalHref 통과 값)에만 쓴다.
 * routing 폴더 밖에서는 사용하지 않는다.
 */
export function brandInternalHref(value: string): InternalHref {
  return value as InternalHref;
}

/** 앱 내부의 허용된 경로인지 검사한다. 외부 주소, '//' 주소, 역슬래시, 제어 문자는 거부한다. */
export function parseInternalHref(value: unknown): InternalHref | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return null;
  }
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE || !isAppPath(url.pathname)) return null;
  return brandInternalHref(`${url.pathname}${url.search}`);
}

export function pathnameOf(href: InternalHref): string {
  const index = href.indexOf('?');
  return index === -1 ? href : href.slice(0, index);
}

export function hrefFromLocation(location: { pathname: string; search: string }): InternalHref {
  return brandInternalHref(`${location.pathname}${location.search}`);
}

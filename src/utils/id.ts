/** URL의 새 항목 예약어. 실제 ID로는 절대 쓰지 않는다. */
export const RESERVED_NEW_ID = 'new';

const ENTITY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function isEntityId(value: unknown): value is string {
  return typeof value === 'string' && value !== RESERVED_NEW_ID && ENTITY_ID_PATTERN.test(value);
}

/** 충돌하지 않는 UUID v4. 보안 컨텍스트가 아니면 getRandomValues로 만든다. */
export function createId(): string {
  const cryptoApi: Crypto | undefined = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

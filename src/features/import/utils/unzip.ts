/**
 * 아주 작은 ZIP 읽기: 구글 캘린더 내보내기 ZIP에서 원하는 파일만 꺼낸다.
 * 압축 해제는 브라우저 내장 DecompressionStream('deflate-raw')를 쓴다 (따로 라이브러리 없음).
 * ZIP64·암호 ZIP은 다루지 않는다.
 */

export interface ZipEntry {
  name: string;
  bytes: Uint8Array;
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

export function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('이 브라우저는 압축 파일을 풀 수 없어요. 압축을 풀어 .ics 파일을 골라주세요.');
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** 이름이 맞는 파일만 풀어서 돌려준다 */
export async function unzip(bytes: Uint8Array, wanted: (name: string) => boolean): Promise<ZipEntry[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let index = bytes.length - 22; index >= Math.max(0, bytes.length - 22 - 0xffff); index -= 1) {
    if (view.getUint32(index, true) === EOCD) {
      end = index;
      break;
    }
  }
  if (end < 0) throw new Error('압축 파일을 읽지 못했어요.');
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];

  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(offset, true) !== CENTRAL) throw new Error('압축 파일을 읽지 못했어요.');
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith('/') || !wanted(name)) continue;

    if (view.getUint32(localOffset, true) !== LOCAL) throw new Error('압축 파일을 읽지 못했어요.');
    const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
    const data = bytes.subarray(dataStart, dataStart + compressedSize);
    if (method === 0) entries.push({ name, bytes: data });
    else if (method === 8) entries.push({ name, bytes: await inflateRaw(data) });
    else throw new Error('지원하지 않는 압축 방식이에요. 압축을 풀어 .ics 파일을 골라주세요.');
  }
  return entries;
}

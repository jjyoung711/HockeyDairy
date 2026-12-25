import { describe, expect, it } from 'vitest';
import { fetchCalDav } from '../../netlify/functions/calendar.mjs';

const BASE = 'https://caldav.calendar.naver.com/';
const ms = (body) => `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">${body}</D:multistatus>`;
const vevent = (uid, summary) => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART;TZID=Asia/Seoul:20261201T200000\r\nSUMMARY:${summary}\r\nEND:VEVENT\r\nEND:VCALENDAR`;

/** 네이버처럼 대문자 접두어·CDATA·내용 없이 주소만 주는 서버 */
function fakeServer() {
  const asked = [];
  const fetcher = async (url, init) => {
    const path = new URL(url).pathname;
    asked.push(`${init.method} ${path}`);
    if (init.headers.authorization !== `Basic ${Buffer.from('hockeyfan:APP1').toString('base64')}`) return new Response('', { status: 401 });
    const xml =
      path === '/'
        ? ms('<D:response><D:href>/</D:href><D:propstat><D:prop><D:current-user-principal><D:href>/principals/users/hockeyfan/</D:href></D:current-user-principal></D:prop></D:propstat></D:response>')
        : path === '/principals/users/hockeyfan/'
          ? ms('<D:response><D:href>/principals/users/hockeyfan/</D:href><D:propstat><D:prop><C:calendar-home-set><D:href>https://caldav.calendar.naver.com/calendar/hockeyfan/</D:href></C:calendar-home-set></D:prop></D:propstat></D:response>')
          : path === '/calendar/hockeyfan/' && init.headers.depth === '1'
            ? ms(
                [
                  '<D:response><D:href>/calendar/hockeyfan/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat></D:response>',
                  '<D:response><D:href>/calendar/hockeyfan/1/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/><C:calendar/></D:resourcetype><C:supported-calendar-component-set><C:comp name="VEVENT"/></C:supported-calendar-component-set></D:prop></D:propstat></D:response>',
                  '<D:response><D:href>/calendar/hockeyfan/todo/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/><C:calendar/></D:resourcetype><C:supported-calendar-component-set><C:comp name="VTODO"/></C:supported-calendar-component-set></D:prop></D:propstat></D:response>',
                  '<D:response><D:href>https://evil.example/calendar/x/</D:href><D:propstat><D:prop><D:resourcetype><C:calendar/></D:resourcetype></D:prop></D:propstat></D:response>',
                ].join(''),
              )
            : path === '/calendar/hockeyfan/1/' && init.body.includes('calendar-query')
              ? ms(
                  `<D:response><D:href>/calendar/hockeyfan/1/a.ics</D:href><D:propstat><D:prop><C:calendar-data><![CDATA[${vevent('a', '블랙핑크 훈련 & 슈팅')}]]></C:calendar-data></D:prop></D:propstat></D:response>` +
                    '<D:response><D:href>/calendar/hockeyfan/1/b.ics</D:href><D:propstat><D:prop><D:getetag>"1"</D:getetag></D:prop></D:propstat></D:response>',
                )
              : path === '/calendar/hockeyfan/1/' && init.body.includes('calendar-multiget')
                ? ms(`<D:response><D:href>/calendar/hockeyfan/1/b.ics</D:href><D:propstat><D:prop><C:calendar-data>${vevent('b', '퀸즈 경기 &lt;결승&gt;').replace(/\r/g, '&#13;')}</C:calendar-data></D:prop></D:propstat></D:response>`)
                : null;
    return xml ? new Response(xml, { status: 207 }) : new Response('', { status: 404 });
  };
  return { asked, fetcher };
}

describe('네이버 캘린더 (CalDAV)', () => {
  it('사용자 → 캘린더 모음 → 일정 캘린더만 찾아가 일정을 iCal 한 파일로 묶고, 다른 서버·할 일 캘린더로는 가지 않는다', async () => {
    const { asked, fetcher } = fakeServer();
    const text = await fetchCalDav({ base: BASE, user: 'hockeyfan', password: 'APP1', fetcher });
    expect(text.match(/SUMMARY:.*/g)).toEqual(['SUMMARY:블랙핑크 훈련 & 슈팅', 'SUMMARY:퀸즈 경기 <결승>']);
    expect(text.startsWith('BEGIN:VCALENDAR') && text.endsWith('END:VCALENDAR')).toBe(true);
    expect(asked).toEqual(['PROPFIND /', 'PROPFIND /principals/users/hockeyfan/', 'PROPFIND /calendar/hockeyfan/', 'REPORT /calendar/hockeyfan/1/', 'REPORT /calendar/hockeyfan/1/']);
  });

  it('비밀번호가 틀리면 auth 오류', async () => {
    const { fetcher } = fakeServer();
    await expect(fetchCalDav({ base: BASE, user: 'hockeyfan', password: 'nope', fetcher })).rejects.toThrow('auth');
  });
});

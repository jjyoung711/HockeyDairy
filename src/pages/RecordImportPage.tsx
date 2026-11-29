import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { PageHeader } from '../components/ui/PageHeader';
import { TeamIcon } from '../components/ui/TeamIcon';
import { useToast } from '../components/ui/Toast';
import { ImportPreview } from '../features/import/components/ImportPreview';
import { calendarToLines, convertPastedCalendar, readCalendarFiles, type CalendarLinesResult } from '../features/import/utils/calendarImport';
import { parseRecordText } from '../features/import/utils/parseRecordText';
import '../features/import/import.css';
import { routeBuilders } from '../routing/routeBuilders';
import { useNavigateUp } from '../routing/useNavigateUp';
import { useParamlessRoute } from '../routing/usePageRoute';
import { useHockeyData } from '../state/useHockeyData';
import { currentYear, monthKeyOfDate, todayDateKey } from '../utils/localDate';

/**
 * 이전 기록 복원: 글을 붙여 넣으면 줄마다 읽어 바로 미리 보여주고, 한 번 눌러 달력에 넣는다.
 * 미리보기가 곧 확인 단계라 따로 묻지 않고, 넣은 뒤 잠깐 '되돌리기'를 준다.
 */
/** 팀을 추가하러 다녀와도 붙여 넣은 글이 남도록 (이 탭에서만) */
const DRAFT_KEY = 'hockey-journal:import-draft';
function readDraft(): string {
  try {
    return window.sessionStorage.getItem(DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
}
function writeDraft(value: string): void {
  try {
    if (value) window.sessionStorage.setItem(DRAFT_KEY, value);
    else window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* 저장 못 해도 괜찮다 */
  }
}

export function RecordImportPage() {
  useParamlessRoute(routeBuilders.importRecords());
  const { data, actions } = useHockeyData();
  const navigate = useNavigate();
  const goUp = useNavigateUp();
  const toast = useToast();
  const [text, setText] = useState(readDraft);
  useEffect(() => writeDraft(text), [text]);
  const [busy, setBusy] = useState(false);
  const [calendarNote, setCalendarNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const deferredText = useDeferredValue(text);

  const noteFor = (lines: CalendarLinesResult) =>
    lines.picked === 0
      ? ({ tone: 'error', text: '하키 일정을 찾지 못했어요. 일정 제목에 팀 이름이나 하키가 있는지 확인해 주세요.' } as const)
      : ({ tone: 'ok', text: `하키 일정 ${lines.picked}개를 가져왔어요${lines.ignored > 0 ? ` · 다른 일정 ${lines.ignored}개는 뺐어요` : ''}` } as const);

  /** 캘린더 파일(구글 .zip, 아이폰·구글 .ics) → 하키 일정만 줄로 바꿔 붙여 넣기 칸에 넣는다 (넣기 전에 미리보기로 확인·수정) */
  const loadCalendar = async (file: File) => {
    try {
      const files = await readCalendarFiles(file.name, new Uint8Array(await file.arrayBuffer()));
      const lines = calendarToLines(files, { teams: data.teams, today: todayDateKey() });
      setCalendarNote(noteFor(lines));
      if (lines.picked === 0) return;
      setText((current) => (current.trim() ? `${current.trimEnd()}\n${lines.text}` : lines.text));
    } catch (error) {
      setCalendarNote({ tone: 'error', text: error instanceof Error ? error.message : '파일을 읽지 못했어요.' });
    }
  };

  /** 칸에 캘린더 내용(BEGIN:VCALENDAR …)을 그대로 붙여 넣으면 바로 하키 일정 줄로 바꾼다 */
  const changeText = (value: string) => {
    const converted = /BEGIN:VCALENDAR/i.test(value) ? convertPastedCalendar(value, { teams: data.teams, today: todayDateKey() }) : null;
    if (!converted) {
      setText(value);
      return;
    }
    setCalendarNote(noteFor(converted.result));
    setText(converted.text);
  };

  // 팀 이름 없이 '하키'만 적힌 일정을 넣을 팀: 고르기 전에는 기록이 가장 많은 팀
  const activeTeams = useMemo(() => data.teams.filter((team) => team.active), [data.teams]);
  const [fallbackId, setFallbackId] = useState<string | null>(null);
  const fallbackTeam = useMemo(() => {
    const chosen = activeTeams.find((team) => team.id === fallbackId);
    if (chosen) return chosen;
    const counts = new Map<string, number>();
    for (const record of data.records) counts.set(record.teamId, (counts.get(record.teamId) ?? 0) + 1);
    return [...activeTeams].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))[0] ?? null;
  }, [activeTeams, fallbackId, data.records]);

  const result = useMemo(
    () => parseRecordText(deferredText, { teams: data.teams, existing: data.records, today: todayDateKey(), fallbackTeam }),
    [deferredText, data.teams, data.records, fallbackTeam],
  );
  const readyCount = text === deferredText ? result.readyCount : 0;

  const first = data.teams[0]?.name ?? '블랙핑크';
  const second = data.teams[1]?.name ?? first;
  const year = currentYear() - 1;
  const example = [`${year}/3/1 ${first}`, `${year}/3/4 ${second} 1시간 30분 슈팅 스탑`, `${year}/3/8 ${first} 경기 레드윙즈 3:2`].join('\n');

  const importNow = async () => {
    if (busy || readyCount === 0) return;
    setBusy(true);
    const saved = await actions.importRecords(result.inputs);
    setBusy(false);
    if (!saved.ok) {
      toast.show(saved.error, { tone: 'error' });
      return;
    }
    writeDraft('');
    const ids = saved.value.map((record) => record.id);
    const latest = saved.value.reduce((max, record) => (record.date > max ? record.date : max), saved.value[0]?.date ?? todayDateKey());
    toast.show(`기록 ${ids.length}개를 넣었어요`, {
      action: {
        label: '되돌리기',
        onPress: () => {
          void actions.deleteRecords(ids).then((undone) => toast.show(undone.ok ? '넣은 기록을 뺐어요' : undone.error, undone.ok ? undefined : { tone: 'error' }));
        },
      },
    });
    navigate(routeBuilders.calendarMonth(monthKeyOfDate(latest)));
  };

  return (
    <div className="page import-page" data-testid="import-page">
      <PageHeader title="이전 기록 복원" backLabel="설정" onBack={() => goUp(routeBuilders.settings())} />

      <section className="import-teams" aria-labelledby="import-teams-title">
        <h2 className="import-section-title" id="import-teams-title">
          등록된 팀만 읽어요
        </h2>
        <ul className="import-team-chips">
          {data.teams.map((team) => (
            <li key={team.id} className="import-team-chip">
              <TeamIcon icon={team.icon} color={team.color} size={16} />
              {team.name}
            </li>
          ))}
          <li>
            <button type="button" className="import-team-add" aria-label="팀 추가" onClick={() => navigate(routeBuilders.teams())}>
              <Icon name="plus" size={18} />
            </button>
          </li>
        </ul>
      </section>

      <section className="import-calendar" aria-labelledby="import-calendar-title">
        <h2 className="visually-hidden" id="import-calendar-title">
          구글 캘린더에서 가져오기
        </h2>
        <button type="button" className="import-calendar-btn" onClick={() => fileRef.current?.click()}>
          <span className="import-calendar-icon" aria-hidden="true">
            <Icon name="calendar" size={22} />
          </span>
          <span className="import-calendar-label">
            <b>캘린더 파일</b>
            <small>구글 · 아이폰 (.zip · .ics)</small>
          </span>
          <Icon name="chevron-right" size={18} className="import-calendar-chevron" />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".zip,.ics,application/zip,text/calendar"
          className="visually-hidden"
          tabIndex={-1}
          aria-label="캘린더 파일 고르기"
          data-testid="calendar-file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void loadCalendar(file);
          }}
        />
        {calendarNote ? (
          <p className={calendarNote.tone === 'error' ? 'field-error' : 'import-calendar-note'} role="status" data-testid="calendar-note">
            {calendarNote.text}
          </p>
        ) : null}
        <details className="import-guide">
          <summary>파일 받는 법</summary>
          <p className="import-guide-title">구글 캘린더</p>
          <ol>
            <li>컴퓨터에서 구글 캘린더 → 설정 → 가져오기/내보내기 → 내보내기</li>
          </ol>
          <p className="import-guide-title">아이폰 캘린더</p>
          <ol>
            <li>캘린더 앱 → 아래쪽 캘린더 → 캘린더 옆 ⓘ → 공개 캘린더 켜기 → 링크 공유</li>
            <li>컴퓨터 브라우저 주소창에 붙여 넣고 맨 앞 webcal을 http로 바꾸면 .ics가 받아져요</li>
          </ol>
          <p className="import-guide-end">받은 파일을 휴대폰으로 보내(메일·카톡 나에게) 여기서 고르거나, 파일 내용을 복사해 아래 칸에 그대로 붙여 넣어도 돼요.</p>
        </details>
      </section>

      <section className="import-format" aria-label="적는 법">
        <pre className="import-example" data-testid="import-example">
          {example}
        </pre>
        <p className="import-format-note">날짜와 팀만 있어도 돼요</p>
      </section>

      <div className="field import-field">
        <label className="visually-hidden" htmlFor="import-text">
          붙여 넣기
        </label>
        <textarea
          id="import-text"
          className="input import-textarea"
          rows={8}
          value={text}
          placeholder="여기에 붙여 넣으세요"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          onChange={(event) => changeText(event.target.value)}
          onPaste={(event) => {
            // 파일을 복사해 붙여 넣은 경우
            const file = event.clipboardData.files[0];
            if (file) {
              event.preventDefault();
              void loadCalendar(file);
            }
          }}
          onDrop={(event) => {
            const file = event.dataTransfer.files[0];
            if (file) {
              event.preventDefault();
              void loadCalendar(file);
            }
          }}
        />
        {text ? (
          <button type="button" className="import-clear" aria-label="모두 지우기" onClick={() => setText('')}>
            <Icon name="close" size={16} />
          </button>
        ) : null}
      </div>

      {/* 팀 이름 없이 '하키'만 적힌 일정은 고른 팀으로 (팀이 둘 이상일 때만 고르게 한다) */}
      {deferredText.trim() && result.fallbackCount > 0 && activeTeams.length > 1 && fallbackTeam ? (
        <section className="import-fallback" aria-labelledby="import-fallback-title" data-testid="import-fallback">
          <h2 className="import-fallback-title" id="import-fallback-title">
            팀 이름 없는 하키 일정 <b>{result.fallbackCount}</b>개
          </h2>
          <div className="import-fallback-teams" role="radiogroup" aria-labelledby="import-fallback-title">
            {activeTeams.map((team) => (
              <button
                key={team.id}
                type="button"
                role="radio"
                aria-checked={team.id === fallbackTeam.id}
                className="chip"
                onClick={() => setFallbackId(team.id)}
              >
                <TeamIcon icon={team.icon} color={team.color} size={16} className="chip-icon" />
                {team.name}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {deferredText.trim() ? <ImportPreview result={result} /> : null}

      <div className="sticky-actions">
        <Button block disabled={readyCount === 0} busy={busy} onClick={importNow}>
          {readyCount > 0 ? `기록 ${readyCount}개 넣기` : '넣기'}
        </Button>
      </div>
    </div>
  );
}

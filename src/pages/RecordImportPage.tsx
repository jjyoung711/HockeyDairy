import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { PageHeader } from '../components/ui/PageHeader';
import { TeamIcon } from '../components/ui/TeamIcon';
import { useToast } from '../components/ui/Toast';
import { ImportPreview } from '../features/import/components/ImportPreview';
import { calendarToLines, convertPastedCalendar, readCalendarFiles, type CalendarLinesResult } from '../features/import/utils/calendarImport';
import { parseRecordText } from '../features/import/utils/parseRecordText';
import { SAMPLE_COUNTS, sampleCalendarText } from '../features/import/utils/sampleCalendar';

/** Claude 링크에서만: 파일 없이 가짜 일정 100개로 해 보기 */
const SAMPLE_ENABLED = import.meta.env.VITE_SAMPLE_DATA === 'on';
import { decideImport, type ImportChoice } from '../features/import/utils/importDecisions';
import { addScheduleLines, readImportDraft, readScheduleLines, writeImportDraft } from '../features/import/utils/importDraft';
import { isUndecidedTeamName, UNDECIDED_TEAM_NAME } from '../domain/teamGuess';
import '../features/import/import.css';
import { routeBuilders } from '../routing/routeBuilders';
import { useNavigateUp } from '../routing/useNavigateUp';
import { useParamlessRoute } from '../routing/usePageRoute';
import { useHockeyData } from '../state/useHockeyData';
import type { HockeyRecord, Team } from '../domain/types';
import { currentYear, monthKeyOfDate, todayDateKey } from '../utils/localDate';

/**
 * 이전 기록 복원: 글을 붙여 넣으면 줄마다 읽어 바로 미리 보여주고, 한 번 눌러 달력에 넣는다.
 * 미리보기가 곧 확인 단계라 따로 묻지 않고, 넣은 뒤 잠깐 '되돌리기'를 준다.
 */
export function RecordImportPage() {
  useParamlessRoute(routeBuilders.importRecords());
  const { data, actions } = useHockeyData();
  const navigate = useNavigate();
  const goUp = useNavigateUp();
  const toast = useToast();
  const [text, setText] = useState(readImportDraft);
  useEffect(() => writeImportDraft(text), [text]);
  // 캘린더에서 가져온 줄: 경기 일정이라 점수가 있어도 새 경기로 (직접 적은 점수 줄은 그날 경기에만 넣는다)
  const [scheduleLines, setScheduleLines] = useState<ReadonlySet<string>>(() => new Set(readScheduleLines()));
  const markSchedule = (lines: string) => setScheduleLines(new Set(addScheduleLines(lines.split('\n'))));
  const [busy, setBusy] = useState(false);
  const [calendarNote, setCalendarNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const deferredText = useDeferredValue(text);

  const noteFor = (lines: CalendarLinesResult) =>
    lines.picked + lines.doubtful === 0
      ? ({ tone: 'error', text: '하키 일정을 찾지 못했어요. 일정 제목에 팀 이름이나 하키가 있는지 확인해 주세요.' } as const)
      : ({
          tone: 'ok',
          text: `하키 일정 ${lines.picked}개를 가져왔어요${lines.doubtful > 0 ? ` · 확인할 일정 ${lines.doubtful}개` : ''}${lines.ignored > 0 ? ` · 다른 일정 ${lines.ignored}개는 뺐어요` : ''}`,
        } as const);

  /** 캘린더 파일(구글 .zip, 아이폰·구글 .ics) → 하키 일정만 줄로 바꿔 붙여 넣기 칸에 넣는다 (넣기 전에 미리보기로 확인·수정) */
  const loadCalendar = async (file: File) => {
    try {
      const files = await readCalendarFiles(file.name, new Uint8Array(await file.arrayBuffer()));
      const lines = calendarToLines(files, { teams: data.teams, today: todayDateKey() });
      setCalendarNote(noteFor(lines));
      if (lines.picked + lines.doubtful === 0) return;
      markSchedule(lines.text);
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
    markSchedule(converted.result.text);
    setText(converted.text);
  };

  // 팀 이름 없이 '하키'만 적힌 일정을 넣을 팀: 고르기 전에는 '팀 미정'
  const activeTeams = useMemo(() => data.teams.filter((team) => team.active && !isUndecidedTeamName(team.name)), [data.teams]);
  const [fallbackId, setFallbackId] = useState<string>('undecided');
  const fallbackTeam = useMemo(() => activeTeams.find((team) => team.id === fallbackId) ?? ('undecided' as const), [activeTeams, fallbackId]);
  // 등록되지 않은 팀 이름: 새 팀으로 만들기(기본) 또는 팀 미정으로
  const [unknownTeams, setUnknownTeams] = useState<'create' | 'undecided'>('create');

  const result = useMemo(
    () => parseRecordText(deferredText, { teams: data.teams, existing: data.records, today: todayDateKey(), fallbackTeam, unknownTeams, scheduleLines, scoreNeedsMatch: true }),
    [deferredText, data.teams, data.records, fallbackTeam, unknownTeams, scheduleLines],
  );
  const newNamed = result.newTeams.filter((team) => !isUndecidedTeamName(team.name));
  // 줄마다 고른 것 (훈련·경기·삭제). 고르지 않은 줄은 앱이 읽은 대로
  const [chosen, setChosen] = useState<ReadonlyMap<string, ImportChoice>>(() => new Map());
  const choose = useCallback((keys: readonly string[], choice: ImportChoice) => {
    setChosen((current) => {
      if (keys.every((key) => current.get(key) === choice)) return current;
      const next = new Map(current);
      for (const key of keys) next.set(key, choice);
      return next;
    });
  }, []);
  const decided = useMemo(() => decideImport(result, chosen, data.teams, fallbackTeam), [result, chosen, data.teams, fallbackTeam]);
  const readyCount = text === deferredText ? decided.inputs.length + decided.updates.length : 0;
  // 팀을 모르는 줄을 훈련·경기로 고른 수 (팀 이름 없는 일정 팀으로 들어간다)
  const unknownChosen = decided.rows.filter((row) => row.status === 'error').length;

  const first = data.teams[0]?.name ?? '블랙핑크';
  const second = data.teams[1]?.name ?? first;
  const year = currentYear() - 1;
  const example = [`${year}/3/1 ${first}`, `${year}/3/4 ${second} 1시간 30분 슈팅 스탑`, `${year}/3/8 ${first} 경기 레드윙즈 3:2`].join('\n');

  const importNow = async () => {
    if (busy || readyCount === 0) return;
    setBusy(true);
    let records: HockeyRecord[] = [];
    let teams: Team[] = [];
    if (decided.inputs.length > 0) {
      const saved = await actions.importRecords(
        decided.inputs,
        decided.newTeams.map((team) => ({ id: team.id, name: team.name, color: team.color, icon: team.icon, defaultMinutes: team.defaultMinutes })),
      );
      if (!saved.ok) {
        setBusy(false);
        toast.show(saved.error, { tone: 'error' });
        return;
      }
      ({ records, teams } = saved.value);
    }
    // 그날 이미 있는 경기에 점수·상대 넣기
    const fixed: HockeyRecord[] = [];
    for (const update of decided.updates) {
      const saved = await actions.saveRecord(update.recordId, update.input);
      if (saved.ok) fixed.push(update.before);
    }
    setBusy(false);
    if (records.length === 0 && fixed.length === 0) {
      toast.show('넣지 못했어요. 다시 해 주세요.', { tone: 'error' });
      return;
    }
    writeImportDraft('');
    const ids = records.map((record) => record.id);
    const teamIds = teams.map((team) => team.id);
    const dates = [...records.map((record) => record.date), ...fixed.map((record) => record.date)];
    const latest = dates.reduce((max, date) => (date > max ? date : max), dates[0] ?? todayDateKey());
    const parts = [ids.length > 0 ? `기록 ${ids.length}개를 넣었어요` : null, fixed.length > 0 ? `경기 ${fixed.length}개에 점수를 넣었어요` : null, teams.length > 0 ? `새 팀 ${teams.length}개` : null].filter(Boolean);
    toast.show(parts.join(' · '), {
      action: {
        label: '되돌리기',
        onPress: () => {
          void (async () => {
            const undone = ids.length > 0 ? await actions.deleteRecords(ids, teamIds) : ({ ok: true } as const);
            // 점수를 넣은 경기는 넣기 전 모습으로
            for (const before of fixed) {
              const { id, createdAt: _created, updatedAt: _updated, ...input } = before;
              await actions.saveRecord(id, input);
            }
            toast.show(undone.ok ? (fixed.length > 0 ? '넣은 기록을 되돌렸어요' : '넣은 기록을 뺐어요') : undone.error, undone.ok ? undefined : { tone: 'error' });
          })();
        },
      },
    });
    navigate(routeBuilders.calendarMonth(monthKeyOfDate(latest)));
  };

  return (
    <div className="page import-page" data-testid="import-page">
      <PageHeader title="기록 입력" backLabel="설정" onBack={() => goUp(routeBuilders.settings())} />

      <section className="import-teams" aria-labelledby="import-teams-title">
        <h2 className="import-section-title" id="import-teams-title">
          내 팀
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
        {SAMPLE_ENABLED ? (
          <button
            type="button"
            className="import-sample-btn"
            data-testid="sample-calendar"
            onClick={() => {
              const lines = calendarToLines([{ name: '테스트 캘린더', text: sampleCalendarText() }], { teams: data.teams, today: todayDateKey() });
              setCalendarNote(noteFor(lines));
              markSchedule(lines.text);
              setText(lines.text);
            }}
          >
            테스트용 가짜 일정 {SAMPLE_COUNTS.hockey + SAMPLE_COUNTS.doubtful + SAMPLE_COUNTS.others}개로 해 보기
          </button>
        ) : null}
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

      {/* 처음 보는 팀 이름: 아이콘을 골라 새 팀으로 만들거나, 모두 팀 미정으로 */}
      {deferredText.trim() && result.unknownNames.length > 0 ? (
        <section className="import-fallback" aria-labelledby="import-new-title" data-testid="import-new-teams">
          <h2 className="import-fallback-title" id="import-new-title">
            처음 보는 팀 <b>{result.unknownNames.length}</b>개
          </h2>
          <div className="import-fallback-teams" role="radiogroup" aria-labelledby="import-new-title">
            <button type="button" role="radio" aria-checked={unknownTeams === 'create'} className="chip" onClick={() => setUnknownTeams('create')}>
              새 팀으로 등록
            </button>
            <button type="button" role="radio" aria-checked={unknownTeams === 'undecided'} className="chip" onClick={() => setUnknownTeams('undecided')}>
              {UNDECIDED_TEAM_NAME}으로
            </button>
          </div>
          {unknownTeams === 'create' && newNamed.length > 0 ? (
            <ul className="import-team-chips import-new-chips" aria-label="새로 만들 팀">
              {newNamed.map((team) => (
                <li key={team.id} className="import-team-chip">
                  <TeamIcon icon={team.icon} color={team.color} size={16} />
                  {team.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="import-format-note">팀 이름은 메모에 남겨요</p>
          )}
        </section>
      ) : null}

      {/* 팀 이름 없이 '하키'만 적힌 일정은 고른 팀으로 (처음엔 팀 미정) */}
      {deferredText.trim() && result.fallbackCount + unknownChosen > 0 ? (
        <section className="import-fallback" aria-labelledby="import-fallback-title" data-testid="import-fallback">
          <h2 className="import-fallback-title" id="import-fallback-title">
            팀 이름 없는 하키 일정 <b>{result.fallbackCount + unknownChosen}</b>개
          </h2>
          <div className="import-fallback-teams" role="radiogroup" aria-labelledby="import-fallback-title">
            <button type="button" role="radio" aria-checked={fallbackTeam === 'undecided'} className="chip" onClick={() => setFallbackId('undecided')}>
              <TeamIcon icon="circle" color="#8a94a6" size={16} className="chip-icon" />
              {UNDECIDED_TEAM_NAME}
            </button>
            {activeTeams.map((team) => (
              <button
                key={team.id}
                type="button"
                role="radio"
                aria-checked={fallbackTeam !== 'undecided' && team.id === fallbackTeam.id}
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

      {deferredText.trim() ? <ImportPreview result={result} fallbackName={fallbackTeam === 'undecided' ? '팀 미정' : fallbackTeam.name} chosen={chosen} onChoose={choose} count={decided.inputs.length + decided.updates.length} /> : null}

      <div className="sticky-actions">
        <Button block disabled={readyCount === 0} busy={busy} onClick={importNow}>
          {readyCount > 0 ? `기록 ${readyCount}개 넣기` : '넣기'}
        </Button>
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Icon } from '../../../components/ui/Icon';
import { formatDateShort } from '../../../utils/localDate';
import { MAX_BACKUP_BYTES, parseBackupText, type ParsedBackup } from '../services/backupService';

interface BackupImportPanelProps {
  /** 검증을 통과한 백업. 실제 교체는 상위에서 확인을 받은 뒤 한다. */
  onRestoreRequest: (backup: ParsedBackup) => void;
}

type ImportState = { kind: 'idle' } | { kind: 'reading' } | { kind: 'valid'; backup: ParsedBackup; source: string } | { kind: 'invalid'; errors: string[] };

/** 파일 선택·검증 결과·복원 요청. 파일을 읽어도 기존 데이터는 바꾸지 않는다. */
export function BackupImportPanel({ onRestoreRequest }: BackupImportPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<ImportState>({ kind: 'idle' });
  const [pasted, setPasted] = useState('');

  const validateText = (text: string, source: string) => {
    const result = parseBackupText(text);
    setState(result.ok ? { kind: 'valid', backup: result.backup, source } : { kind: 'invalid', errors: result.errors });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setState({ kind: 'invalid', errors: ['파일이 너무 커요. (최대 5MB)'] });
      return;
    }
    setState({ kind: 'reading' });
    try {
      validateText(await file.text(), file.name);
    } catch {
      setState({ kind: 'invalid', errors: ['파일을 읽지 못했어요.'] });
    }
  };

  return (
    <section className="card" aria-labelledby="backup-import-title">
      <h2 className="section-title" id="backup-import-title">
        복원
      </h2>
      <p className="field-hint" style={{ marginBottom: 14 }}>
        지금 데이터가 백업 내용으로 바뀌어요
      </p>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="backup-file-input"
        onChange={(event) => {
          void onFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <Button block variant="secondary" onClick={() => inputRef.current?.click()} icon={<Icon name="upload" size={20} />} busy={state.kind === 'reading'}>
        파일 선택
      </Button>

      <details className="paste-restore">
        <summary>텍스트로 복원</summary>
        <textarea
          className="input"
          rows={4}
          value={pasted}
          placeholder="백업 내용을 붙여넣으세요"
          aria-label="백업 텍스트"
          onChange={(event) => setPasted(event.target.value)}
        />
        <Button variant="secondary" size="sm" disabled={!pasted.trim()} onClick={() => validateText(pasted.trim(), '붙여넣은 텍스트')}>
          내용 확인
        </Button>
      </details>

      {state.kind === 'invalid' ? (
        <div className="notice notice--error status-line" role="alert" data-testid="restore-error">
          <Icon name="alert" size={20} />
          <div>
            <p>복원할 수 없는 파일이에요. 지금 데이터는 그대로예요.</p>
            <ul className="error-list">
              {state.errors.slice(0, 3).map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {state.kind === 'valid' ? (
        <div className="restore-preview status-line" data-testid="restore-preview">
          <p className="restore-preview-title">{state.source}</p>
          <dl className="restore-summary">
            <div>
              <dt>이름</dt>
              <dd>{state.backup.summary.userName || '없음'}</dd>
            </div>
            <div>
              <dt>팀</dt>
              <dd>{state.backup.summary.teamCount}개</dd>
            </div>
            <div>
              <dt>기록</dt>
              <dd>{state.backup.summary.recordCount}개</dd>
            </div>
            <div>
              <dt>기간</dt>
              <dd>
                {state.backup.summary.firstDate && state.backup.summary.lastDate
                  ? `${formatDateShort(state.backup.summary.firstDate)} ~ ${formatDateShort(state.backup.summary.lastDate)}`
                  : '기록 없음'}
              </dd>
            </div>
          </dl>
          <Button block onClick={() => onRestoreRequest(state.backup)}>
            이 백업으로 복원
          </Button>
        </div>
      ) : null}
    </section>
  );
}

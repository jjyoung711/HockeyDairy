import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Icon } from '../../../components/ui/Icon';
import type { AppData } from '../../../domain/types';
import { canSaveFiles, copyText, prepareFileSaving, saveTextFile } from '../../../services/fileSaveService';
import { createBackupFile } from '../services/backupService';

type ExportStatus = { tone: 'ok' | 'error'; message: string } | null;

/** 백업 파일 저장 버튼과 상태. 파일 저장이 막힌 화면에서는 텍스트 복사를 제공한다. */
export function BackupExportPanel({ data }: { data: AppData }) {
  const [status, setStatus] = useState<ExportStatus>(null);
  const [saving, setSaving] = useState(false);
  const [fileSaving, setFileSaving] = useState<boolean | null>(null);

  useEffect(() => {
    void prepareFileSaving();
    let active = true;
    void canSaveFiles().then((available) => {
      if (active) setFileSaving(available);
    });
    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    setSaving(true);
    const file = createBackupFile(data);
    const outcome = await saveTextFile(file);
    setSaving(false);
    setStatus(outcome.ok ? { tone: 'ok', message: `${file.filename} 파일로 저장했어요.` } : { tone: 'error', message: outcome.message });
  };

  const copy = async () => {
    const file = createBackupFile(data);
    const copied = await copyText(file.text);
    setStatus(
      copied
        ? { tone: 'ok', message: '복사했어요. 메모 앱에 붙여 넣어 두세요.' }
        : { tone: 'error', message: '복사하지 못했어요. 이 화면에서는 클립보드를 쓸 수 없어요.' },
    );
  };

  return (
    <section className="card" aria-labelledby="backup-export-title">
      <h2 className="section-title" id="backup-export-title">
        백업
      </h2>
      <p className="field-hint" style={{ marginBottom: 14 }}>
        이름·팀·기록 {data.records.length}개
      </p>
      <div className="stack-8">
        {fileSaving !== false ? (
          <Button block onClick={save} busy={saving} icon={<Icon name="download" size={20} />}>
            파일로 저장
          </Button>
        ) : null}
        <Button block variant="secondary" onClick={copy} icon={<Icon name="copy" size={20} />}>
          텍스트로 복사
        </Button>
      </div>
      {status ? (
        <p className={status.tone === 'ok' ? 'field-hint status-line' : 'field-error status-line'} role="status">
          {status.message}
        </p>
      ) : null}
    </section>
  );
}

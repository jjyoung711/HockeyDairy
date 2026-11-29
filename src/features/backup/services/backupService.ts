import type { AppData } from '../../../domain/types';
import { parseAppData } from '../../../domain/appDataSchema';
import { todayDateKey } from '../../../utils/localDate';

/** 백업 파일 생성·파싱·스키마 검증. 파일 내용을 "검증된 앱 데이터"로만 바꾸고 저장은 하지 않는다. */

export const BACKUP_APP_ID = 'hockey-journal';
export const BACKUP_FORMAT_VERSION = 1;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

export interface BackupSummary {
  userName: string;
  teamCount: number;
  activeTeamCount: number;
  recordCount: number;
  firstDate: string | null;
  lastDate: string | null;
  exportedAt: string | null;
}

export interface ParsedBackup {
  data: AppData;
  summary: BackupSummary;
}

export type BackupParseResult = { ok: true; backup: ParsedBackup } | { ok: false; errors: string[] };

export function summarizeData(data: AppData, exportedAt: string | null = null): BackupSummary {
  const dates = data.records.map((record) => record.date).sort();
  return {
    userName: data.user.name,
    teamCount: data.teams.length,
    activeTeamCount: data.teams.filter((team) => team.active).length,
    recordCount: data.records.length,
    firstDate: dates[0] ?? null,
    lastDate: dates[dates.length - 1] ?? null,
    exportedAt,
  };
}

export function createBackupFile(data: AppData, now: Date = new Date()): { filename: string; text: string; mimeType: string } {
  const payload = {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    data,
  };
  return {
    filename: `hockey-journal-backup-${todayDateKey(now)}.json`,
    text: `${JSON.stringify(payload, null, 2)}\n`,
    mimeType: 'application/json',
  };
}

export function parseBackupText(text: string): BackupParseResult {
  if (text.length === 0) return { ok: false, errors: ['파일이 비어 있어요.'] };
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, errors: ['파일이 너무 커요. (최대 5MB)'] };
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return { ok: false, errors: ['JSON 형식의 하키 일지 백업 파일이 아니에요.'] };
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return { ok: false, errors: ['하키 일지 백업 파일이 아니에요.'] };
  const file = json as Record<string, unknown>;
  if (file.app !== BACKUP_APP_ID) return { ok: false, errors: ['하키 일지에서 만든 백업 파일이 아니에요.'] };
  if (file.formatVersion !== BACKUP_FORMAT_VERSION) return { ok: false, errors: ['지원하지 않는 백업 버전이에요.'] };
  const parsed = parseAppData(file.data);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const exportedAt = typeof file.exportedAt === 'string' ? file.exportedAt : null;
  return { ok: true, backup: { data: parsed.value, summary: summarizeData(parsed.value, exportedAt) } };
}

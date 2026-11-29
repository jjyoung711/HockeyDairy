import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface PageHeaderProps {
  title: string;
  /** 돌아갈 화면 이름 (화면에는 화살표만, 읽기 프로그램에는 'OO(으)로 돌아가기') */
  backLabel?: string;
  backAriaLabel?: string;
  onBack?: () => void;
  action?: ReactNode;
}

/** 받침에 맞춰 '로/으로' */
export function withRo(word: string): string {
  const last = word.charCodeAt(word.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return `${word}(으)로`;
  const jong = (last - 0xac00) % 28;
  return jong === 0 || jong === 8 ? `${word}로` : `${word}으로`;
}

export function PageHeader({ title, backLabel = '이전 화면', backAriaLabel, onBack, action }: PageHeaderProps) {
  return (
    <header className="page-header">
      {onBack ? (
        <button type="button" className="page-header-back" onClick={onBack} aria-label={backAriaLabel ?? `${withRo(backLabel)} 돌아가기`}>
          <Icon name="chevron-left" />
        </button>
      ) : (
        <span />
      )}
      <h1 className="page-header-title">{title}</h1>
      <span className="page-header-action">{action}</span>
    </header>
  );
}

import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface SettingsMenuItemProps {
  icon: IconName;
  label: string;
  /** 오른쪽 값: 글자 대신 아이콘 묶음을 넣을 수도 있다 */
  value?: ReactNode;
  onSelect: () => void;
  /** danger: 빨간색으로 표시 (지우기 같은 메뉴) */
  tone?: 'danger';
}

/** 설정 메뉴 한 행 */
export function SettingsMenuItem({ icon, label, value, onSelect, tone }: SettingsMenuItemProps) {
  return (
    <li>
      <button type="button" className={tone ? `menu-item menu-item--${tone}` : 'menu-item'} onClick={onSelect}>
        <span className="menu-icon">
          <Icon name={icon} size={20} />
        </span>
        <span className="menu-label">{label}</span>
        {value ? <span className="menu-value">{value}</span> : null}
        <Icon name="chevron-right" size={20} className="menu-chevron" />
      </button>
    </li>
  );
}

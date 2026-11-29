import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface SettingsMenuItemProps {
  icon: IconName;
  label: string;
  /** 오른쪽 값: 글자 대신 아이콘 묶음을 넣을 수도 있다 */
  value?: ReactNode;
  onSelect: () => void;
}

/** 설정 메뉴 한 행 */
export function SettingsMenuItem({ icon, label, value, onSelect }: SettingsMenuItemProps) {
  return (
    <li>
      <button type="button" className="menu-item" onClick={onSelect}>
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

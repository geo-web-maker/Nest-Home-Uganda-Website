import { Link } from 'react-router-dom';
import { Icon } from './Icon';

type Props = { to: string; label: string; icon?: string; className?: string };

/** Round 44px icon-only link, for Back and Open. The label is the accessible name and the tooltip. */
export function IconLink({ to, label, icon = 'arrow-left', className = '' }: Props) {
  return <Link to={to} className={`mk-icon-button${className ? ` ${className}` : ''}`} aria-label={label} title={label}><Icon name={icon} /></Link>;
}

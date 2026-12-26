import type { ButtonHTMLAttributes } from 'react';
import { copy } from '../copy';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> & { loading?: boolean; label?: string };

/** The one Refresh control: an icon button at the top right of a header, as in the admin app (docs/UI_RULES.md). */
export function RefreshButton({ loading = false, label = copy.generic.refresh, disabled, className = '', ...props }: Props) {
  return <IconButton label={label} title={label} aria-busy={loading || undefined} disabled={disabled || loading} className={`mk-refresh${loading ? ' is-loading' : ''}${className ? ` ${className}` : ''}`} {...props}>
    <Icon name="sync" />
  </IconButton>;
}

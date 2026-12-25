import type { AccountStatus, MemberRole } from '../../shared/types';

export function formatRelativeTimestamp(iso: string | null): string {
  if (!iso) {
    return 'Never';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown';
  }
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMemberCount(count: number | null): string {
  if (count === null || count <= 0) {
    return 'Not available';
  }
  return count.toLocaleString();
}

export function formatRoleLabel(role: MemberRole): string {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'admin':
      return 'Admin';
    case 'member':
      return 'Member';
  }
}

export function formatAccountStatusLabel(status: AccountStatus): string {
  switch (status) {
    case 'ready':
      return 'Connected';
    case 'syncing':
      return 'Syncing';
    case 'connecting':
      return 'Connecting';
    case 'offline':
      return 'Offline';
    case 'login_required':
      return 'Login required';
    case 'logging_out':
      return 'Logging out';
    case 'error':
      return 'Error';
  }
}

export function initialsFromName(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) {
    return '?';
  }
  const parts = cleaned.split(/\s+/);
  const first = Array.from(parts[0] ?? '')[0] ?? '';
  const second = parts.length > 1 ? (Array.from(parts[1] ?? '')[0] ?? '') : '';
  return `${first}${second}`.toUpperCase() || '?';
}

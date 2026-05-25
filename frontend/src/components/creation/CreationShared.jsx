export const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
export const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

export const TAB_OPTIONS = [
  { key: 'image', label: '图片' },
  { key: 'video', label: '视频' },
  { key: 'audio', label: '配音' },
];

export function IconImage({ color = '#FFFFFFCC' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="1.25" y="2" width="11.5" height="9.5" rx="2" stroke={color} strokeWidth="1.2" />
      <circle cx="4.4" cy="5.1" r="1.2" stroke={color} strokeWidth="1.2" />
      <path d="M2.5 10.2L5.55 7.15L7.8 9.4L9.75 6.95L11.5 9.2" stroke={color} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconVideo({ color = '#FFFFFFCC' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="1.25" y="2.25" width="7.75" height="9.5" rx="2" stroke={color} strokeWidth="1.2" />
      <path d="M9 5.15L12.15 3.7V10.3L9 8.85V5.15Z" stroke={color} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function IconAudio({ color = '#FFFFFFCC' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M5.8 2.3V9.15A2.05 2.05 0 1 1 4.35 7.2H4.6C5.02 7.2 5.42 7.34 5.8 7.55V4L11.15 3V7.55A2.05 2.05 0 1 1 9.7 5.6H9.95C10.37 5.6 10.77 5.74 11.15 5.95V1.85L5.8 2.3Z" stroke={color} strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconRefresh({ color = '#FFFFFF99' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M11.35 6.3A4.7 4.7 0 1 0 12 8.6" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
      <path d="M11.25 2.25V5.55H7.95" stroke={color} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconBatch({ color = '#FFFFFF99' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="1.6" y="2" width="4.25" height="4.25" rx="1" stroke={color} strokeWidth="1.15" />
      <rect x="8.15" y="2" width="4.25" height="4.25" rx="1" stroke={color} strokeWidth="1.15" />
      <rect x="1.6" y="8.1" width="4.25" height="4.25" rx="1" stroke={color} strokeWidth="1.15" />
      <rect x="8.15" y="8.1" width="4.25" height="4.25" rx="1" stroke={color} strokeWidth="1.15" />
    </svg>
  );
}

export function IconArrowUp({ color = '#090909' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 11.2V2.8" stroke={color} strokeWidth="1.35" strokeLinecap="round" />
      <path d="M3.85 5.95L7 2.8L10.15 5.95" stroke={color} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconPlus({ color = '#FFFFFF99' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 2.2V11.8M2.2 7H11.8" stroke={color} strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

export function IconClose({ color = '#FFFFFF99' }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M2.4 2.4L9.6 9.6M9.6 2.4L2.4 9.6" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function IconPlay({ color = '#FFFFFFCC' }) {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="10" stroke="#FFFFFF26" />
      <path d="M9 7.85L14.5 11L9 14.15V7.85Z" fill={color} />
    </svg>
  );
}

export function IconSpark({ color = '#FFFFFF99' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 1.55L8.05 4.1L10.6 5.15L8.05 6.2L7 8.75L5.95 6.2L3.4 5.15L5.95 4.1L7 1.55Z" stroke={color} strokeWidth="1.15" strokeLinejoin="round" />
      <path d="M10.65 8.9L11.2 10.25L12.55 10.8L11.2 11.35L10.65 12.7L10.1 11.35L8.75 10.8L10.1 10.25L10.65 8.9Z" stroke={color} strokeWidth="1.15" strokeLinejoin="round" />
    </svg>
  );
}

export function formatDateTime(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

export function getMediaCountLabel(tab, list = []) {
  if (tab === 'image') return `${list.length} 张图片`;
  if (tab === 'video') return `${list.length} 条视频`;
  return `${list.length} 条配音`;
}

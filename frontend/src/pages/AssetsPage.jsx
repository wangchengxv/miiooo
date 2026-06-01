import { useEffect, useMemo, useRef, useState } from 'react';
import {
  apiBatchDeleteAssets,
  apiBatchDeleteCreativeAssets,
  apiBatchDownloadCreativeAssets,
  apiBatchRestoreAssets,
  apiDeleteAsset,
  apiDeleteCreativeAsset,
  apiDownloadAsset,
  apiDownloadCreativeAsset,
  apiDownloadProjectAssets,
  apiExtractAssetFrame,
  apiGetAssetDetail,
  apiGetCreativeAudioDetail,
  apiGetAssets,
  apiGetCreativeAssets,
  apiGetCreativeTrashAssets,
  getPreviewImageUrl,
  apiRestoreAsset,
  apiToggleAssetStar,
  apiToggleCreativeFavorite,
  apiUpdateAsset,
} from '../api/assets';
import FloatingToast from '../components/FloatingToast';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

const CATEGORY_TABS = [
  { id: 'image', label: '图片' },
  { id: 'audio', label: '音频' },
  { id: 'video', label: '视频' },
  { id: 'character', label: '人物形象' },
  { id: 'scene', label: '场景' },
  { id: 'bgm', label: '配乐' },
  { id: 'voiceover', label: '配音' },
  { id: 'other', label: '其它' },
];

const TYPE_TABS = [
  { id: 'image', label: '图片' },
  { id: 'video', label: '视频' },
  { id: 'audio', label: '音频' },
];

const ASSET_TYPE_TAB_IDS = new Set(['image', 'audio', 'video']);

function buildDownloadFileName(asset = {}, fallback = 'asset') {
  const baseName = asset.name || fallback;
  if (/\.[a-z0-9]+$/i.test(baseName)) return baseName;

  const url = asset.url || asset.thumbnailUrl || '';
  const extMatch = url.match(/\.([a-z0-9]+)(?:[?#]|$)/i);
  const ext = extMatch?.[1]
    ? `.${extMatch[1]}`
    : asset.type === 'image'
      ? '.png'
      : asset.type === 'video'
        ? '.mp4'
        : asset.type === 'audio'
          ? '.mp3'
          : '';

  return `${baseName}${ext}`;
}

function getCreativeTimeGroup(value) {
  if (!value) return '更早';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '更早';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday - startOfTarget) / 86400000);

  if (diffDays === 0) return '今天';
  if (diffDays === 1) return '昨天';
  if (diffDays < 7) return `${diffDays}天前`;

  return date.toLocaleDateString('zh-CN');
}

function getAssetStorageInfo(metadata) {
  const safeMetadata = metadata && typeof metadata === 'object' ? metadata : {};
  const readString = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  const readStringArray = (value) => {
    if (!Array.isArray(value)) return [];
    return value.filter((item) => typeof item === 'string' && item.trim());
  };

  const importSource = readString(safeMetadata.import_source);
  const fallbackImportSource = importSource || (
    safeMetadata.source === 'creation_upload' || safeMetadata.uploaded_via === 'creation'
      ? 'user_upload'
      : null
  );
  let importSourceLabel = fallbackImportSource;
  if (fallbackImportSource === 'manual_asset_import') importSourceLabel = '手动导入';
  if (fallbackImportSource === 'creation_shot_import') importSourceLabel = '镜头导入';
  if (fallbackImportSource === 'ai_generation') importSourceLabel = 'AI 生成';
  if (fallbackImportSource === 'migration') importSourceLabel = '历史回填';
  if (fallbackImportSource === 'user_upload') importSourceLabel = '用户上传';

  const storageMode = readString(safeMetadata.storage_mode);
  const isManaged = storageMode === 'managed_upload';

  return {
    storageLabel: isManaged ? '后端已托管' : '未标记托管',
    importSourceLabel,
    originUrl: readString(safeMetadata.origin_url),
    originThumbnailUrl: readString(safeMetadata.origin_thumbnail_url),
    originReferenceUrls: readStringArray(safeMetadata.origin_reference_urls),
  };
}

function SearchIcon({ color = 'currentColor' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="7" cy="7" r="4.667" stroke={color} strokeWidth="1.333" />
      <path d="M10.333 10.333L13.333 13.333" stroke={color} strokeWidth="1.333" strokeLinecap="round" />
    </svg>
  );
}

function DownloadIcon({ color = 'currentColor' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <path d="M2.667 11.333V13.333H13.333V11.333" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 2.667V10.667" stroke={color} strokeLinecap="round" />
      <path d="M5 7.667L8 10.667L11 7.667" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TrashIcon({ color = 'currentColor' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <path d="M3 3.333V14.667H13V3.333H3Z" stroke={color} strokeLinejoin="round" />
      <path d="M6.667 6.667V11" stroke={color} strokeLinecap="round" />
      <path d="M9.333 6.667V11" stroke={color} strokeLinecap="round" />
      <path d="M1.333 3.333H14.667" stroke={color} strokeLinecap="round" />
      <path d="M5.333 3.333L6.43 1.333H9.592L10.667 3.333H5.333Z" stroke={color} strokeLinejoin="round" />
    </svg>
  );
}

function RestoreIcon({ color = 'currentColor' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <path d="M5.333 5.333H2.667V2.667" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.667 5.333A5.333 5.333 0 1 1 4.229 9.104" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StarIcon({ filled = false }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
      <path
        d="M7 1.5l1.545 3.13 3.455.503-2.5 2.436.59 3.44L7 9.369l-3.09 1.64.59-3.44L2 5.133l3.455-.503L7 1.5z"
        fill={filled ? '#F0B429' : 'none'}
        stroke={filled ? '#F0B429' : 'rgba(255,255,255,0.6)'}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckSquareIcon({ color = 'currentColor' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <rect x="2.333" y="2.333" width="11.333" height="11.333" rx="2" stroke={color} strokeWidth="1.333" />
      <path d="M5.333 8L7 9.667L10.667 6" stroke={color} strokeWidth="1.333" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function XIcon({ color = 'currentColor' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <path d="M2.667 2.667L13.333 13.333" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.667 13.333L13.333 2.667" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MoreIcon({ color = 'currentColor' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="4" r="1" fill={color} />
      <circle cx="8" cy="8" r="1" fill={color} />
      <circle cx="8" cy="12" r="1" fill={color} />
    </svg>
  );
}

function PencilIcon({ color = 'currentColor' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
      <path d="M2.333 11.667L4.917 11.083L10.5 5.5L8.5 3.5L2.917 9.083L2.333 11.667Z" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7.917 4.083L9.917 6.083" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.5 5.5L11.667 4.333C12.311 3.689 12.311 2.644 11.667 2C11.023 1.356 9.978 1.356 9.333 2L8.167 3.167" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ImageIcon({ color = 'rgba(255,255,255,0.4)' }) {
  return (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none" style={{ display: 'block', flexShrink: 0 }}>
      <rect x="4" y="6" width="24" height="20" rx="3" stroke={color} strokeWidth="1.5" />
      <circle cx="11" cy="13" r="2.5" stroke={color} strokeWidth="1.5" />
      <path d="M5 22L11 15L16 20L21 14L27 22" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function VideoIcon({ color = 'rgba(255,255,255,0.4)' }) {
  return (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none" style={{ display: 'block', flexShrink: 0 }}>
      <rect x="4" y="7" width="24" height="18" rx="4" stroke={color} strokeWidth="1.5" />
      <path d="M14 12.5L20 16L14 19.5V12.5Z" fill={color} />
    </svg>
  );
}

function Waveform() {
  const bars = [10, 16, 12, 20, 11, 24, 14, 8, 18, 11, 22, 12];
  const barWidth = 1.5;
  const gap = 1.25;
  return (
    <svg width="100%" height="100%" viewBox="0 0 32 24" fill="none" style={{ display: 'block' }}>
      {bars.map((height, index) => {
        const x = index * (barWidth + gap) + 3;
        const y = (24 - height) / 2;
        return (
          <rect
            key={index}
            x={x}
            y={y}
            width={barWidth}
            height={height}
            rx={barWidth / 2}
            fill="rgba(255,255,255,0.3)"
          />
        );
      })}
    </svg>
  );
}

function ActionButton({ children, onClick, danger = false, disabled = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex h-9 items-center justify-center gap-[6px] rounded-medium px-[16px] text-font-size-14 [outline:1px_solid_var(--color-stroke-outline)] transition-colors ${
        danger
          ? 'bg-red-400 text-white-100 hover:bg-red-500 disabled:bg-red-alpha-20'
          : 'border border-white-8 bg-neutral-200 text-text-secondary hover:bg-neutral-100 disabled:cursor-not-allowed disabled:text-text-disabled'
      }`}
      style={{ fontFamily: danger ? FONT_MEDIUM : FONT }}
    >
      {children}
    </button>
  );
}

function MenuItem({ label, icon, onClick, danger = false, disabled = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex items-center gap-[8px] rounded-[6px] px-[10px] py-[8px] text-left text-font-size-14 transition-colors ${
        danger
          ? 'text-text-danger hover:bg-red-alpha-10'
          : 'text-text-secondary hover:bg-white-5 hover:text-white-100'
      } ${disabled ? 'cursor-not-allowed text-text-disabled hover:bg-transparent' : ''}`}
      style={{ fontFamily: FONT }}
    >
      {icon}
      {label}
    </button>
  );
}

function ConfirmDialog({ title, description, confirmLabel = '确认', danger = false, onClose, onConfirm }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-surface-overlay backdrop-blur-[20px] px-4" onClick={onClose}>
      <div className="flex w-[400px] flex-col rounded-large bg-surface-modal" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-[16px] px-6 py-[16px]">
          <div className="space-y-[8px]">
            <p className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
              {title}
            </p>
            <p className="text-font-size-14 leading-[18px] text-text-secondary" style={{ fontFamily: FONT }}>
              {description}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-medium p-[6px] text-text-secondary transition-colors hover:bg-white-5 hover:text-white-100">
            <XIcon color="currentColor" />
          </button>
        </div>
        <div className="flex items-center justify-end gap-[12px] px-6 py-[16px]">
          <ActionButton onClick={onClose}>取消</ActionButton>
          <ActionButton onClick={onConfirm} danger={danger}>{confirmLabel}</ActionButton>
        </div>
      </div>
    </div>
  );
}

function ProjectRenameDialog({ value, onChange, onClose, onConfirm }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-surface-overlay backdrop-blur-[20px] px-4" onClick={onClose}>
      <div className="flex w-[400px] flex-col rounded-large bg-surface-modal" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-[16px] px-6 py-[16px]">
          <div className="space-y-[8px]">
            <p className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
              重命名项目
            </p>
            <p className="text-font-size-14 leading-[18px] text-text-secondary" style={{ fontFamily: FONT }}>
              更新后，项目侧栏和资产筛选会同步显示新名称。
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-medium p-[6px] text-text-secondary transition-colors hover:bg-white-5 hover:text-white-100">
            <XIcon color="currentColor" />
          </button>
        </div>
        <div className="px-6 py-[8px]">
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="请输入新的项目名称"
            className="h-9 w-full rounded-medium border border-input-border-normal bg-input-bg-normal px-[12px] text-font-size-14 text-input-text-content [outline:1px_solid_var(--color-stroke-outline)] placeholder:text-input-text-hint focus:border-input-border-focus focus:outline-none"
            style={{ fontFamily: FONT }}
          />
        </div>
        <div className="flex items-center justify-end gap-[12px] px-6 py-[16px]">
          <ActionButton onClick={onClose}>取消</ActionButton>
          <ActionButton onClick={onConfirm}>确认重命名</ActionButton>
        </div>
      </div>
    </div>
  );
}

function MoreMenu({ onRename, onDownload, onDelete, downloading = false }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-medium border border-transparent text-text-secondary transition-colors hover:border-white-8 hover:bg-white-5 hover:text-white-100"
      >
        <MoreIcon color="currentColor" />
      </button>

      {open ? (
        <div className="absolute right-0 top-[calc(100%+4px)] z-30 flex min-w-[120px] flex-col gap-[2px] rounded-medium border border-white-8 bg-neutral-200 p-[4px] shadow-[0px_8px_24px_rgba(0,0,0,0.45)]">
          <MenuItem label="重命名" icon={<PencilIcon color="currentColor" />} onClick={() => { setOpen(false); onRename?.(); }} />
          <MenuItem label={downloading ? '下载中...' : '下载'} icon={<DownloadIcon color="currentColor" />} onClick={() => { setOpen(false); onDownload?.(); }} disabled={downloading} />
          <MenuItem label="删除" icon={<TrashIcon color="currentColor" />} onClick={() => { setOpen(false); setShowDeleteConfirm(true); }} danger />
        </div>
      ) : null}

      {showDeleteConfirm ? (
        <ConfirmDialog
          title="确认删除项目"
          description="删除后不可恢复，确认要删除这个项目吗？"
          confirmLabel="确认删除"
          danger
          onClose={() => setShowDeleteConfirm(false)}
          onConfirm={() => {
            setShowDeleteConfirm(false);
            onDelete?.();
          }}
        />
      ) : null}
    </div>
  );
}

function ProjectSidebar({
  projects,
  selectedProjectId,
  onSelect,
  onRename,
  onDelete,
  onDownload,
  isDownloadingProjectId,
}) {
  return (
    <aside className="w-full shrink-0 self-start lg:w-[176px]">
      <div className="space-y-[12px] lg:sticky lg:top-0">
        <div className="rounded-[16px] border border-white-8 bg-neutral-200/90 p-[12px]">
          <div className="mb-[10px]">
            <p className="text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
              项目列表
            </p>
          </div>
          <div className="space-y-[6px]">
            <button
              type="button"
              onClick={() => onSelect('all')}
              className={`flex w-full items-center rounded-[12px] px-[12px] py-[10px] text-left transition-colors ${
                selectedProjectId === 'all'
                  ? 'bg-brand-main text-text-inverse'
                  : 'text-text-secondary hover:bg-white-5 hover:text-white-100'
              }`}
              style={{ fontFamily: selectedProjectId === 'all' ? FONT_MEDIUM : FONT }}
            >
              全部项目
            </button>

            <button
              type="button"
              onClick={() => onSelect('unlinked')}
              className={`flex w-full items-center rounded-[12px] px-[12px] py-[10px] text-left transition-colors ${
                selectedProjectId === 'unlinked'
                  ? 'bg-brand-main text-text-inverse'
                  : 'text-text-secondary hover:bg-white-5 hover:text-white-100'
              }`}
              style={{ fontFamily: selectedProjectId === 'unlinked' ? FONT_MEDIUM : FONT }}
            >
              未关联
            </button>

            {projects.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-white-8 px-[12px] py-[16px] text-[12px] leading-[18px] text-text-secondary" style={{ fontFamily: FONT }}>
                暂无项目，可先前往项目中心创建项目
              </div>
            ) : null}

            {projects.map((project) => {
              const isActive = project.id === selectedProjectId;
              return (
                <div key={project.id} className="flex items-center gap-[6px]">
                  <button
                    type="button"
                    onClick={() => onSelect(project.id)}
                    className={`min-w-0 flex-1 rounded-[12px] px-[12px] py-[10px] text-left transition-colors ${
                      isActive
                        ? 'bg-brand-main text-text-inverse'
                        : 'text-text-secondary hover:bg-white-5 hover:text-white-100'
                    }`}
                    style={{ fontFamily: isActive ? FONT_MEDIUM : FONT }}
                  >
                    <span className="block truncate">{project.name}</span>
                  </button>
                  <MoreMenu
                    onRename={() => onRename(project)}
                    onDelete={() => onDelete(project)}
                    onDownload={() => onDownload(project)}
                    downloading={isDownloadingProjectId === project.id}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}

function ModuleSwitch({ viewMode, onChange }) {
  return (
    <div className="flex w-fit items-center gap-[4px] rounded-medium bg-neutral-100 p-[4px]">
      {[
        { id: 'project', label: '项目资产' },
        { id: 'creative', label: '创作资产' },
      ].map((item) => {
        const active = viewMode === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={`rounded-[6px] px-[16px] py-[6px] text-font-size-14 transition-colors ${
              active ? 'bg-white-100 text-text-inverse' : 'text-text-secondary'
            }`}
            style={{ fontFamily: active ? FONT_MEDIUM : FONT }}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function TabsRow({ tabs, activeTab, onChange }) {
  return (
    <div className="flex items-center gap-[4px]">
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`rounded-[8px] px-[10px] py-[4px] text-[12px] leading-[16px] transition-colors ${
              active ? 'bg-white-100 text-text-inverse' : 'text-text-secondary hover:bg-white-5'
            }`}
            style={{ fontFamily: active ? FONT_MEDIUM : FONT }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

function SearchField({ value, onChange, placeholder = '搜索资产...' }) {
  return (
    <div className="relative w-[192px]">
      <span className="pointer-events-none absolute left-[10px] top-1/2 -translate-y-1/2 text-text-secondary">
        <SearchIcon color="currentColor" />
      </span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-medium border border-input-border-normal bg-input-bg-normal pl-[34px] pr-[12px] text-font-size-14 text-input-text-content [outline:1px_solid_var(--color-stroke-outline)] placeholder:text-input-text-hint focus:border-input-border-focus focus:outline-none"
        style={{ fontFamily: FONT }}
      />
    </div>
  );
}

function BatchToolbar({
  batchMode,
  selectedCount,
  allSelected,
  onEnterBatch,
  onSelectAll,
  onDownload,
  onDelete,
  onCancel,
  actionLabel = '删除',
  actionDanger = true,
  downloading = false,
}) {
  if (!batchMode) {
    return <ActionButton onClick={onEnterBatch}>批量操作</ActionButton>;
  }

  return (
    <div className="flex items-center gap-[8px]">
      <span className="text-[12px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
        已选 {selectedCount}
      </span>
      <ActionButton onClick={onSelectAll}>{allSelected ? '已全选' : '全选'}</ActionButton>
      <ActionButton onClick={onDownload} disabled={selectedCount === 0 || downloading}>
        {downloading ? '下载中...' : '下载'}
      </ActionButton>
      <ActionButton onClick={onDelete} danger={actionDanger} disabled={selectedCount === 0}>{actionLabel}</ActionButton>
      <ActionButton onClick={onCancel}>取消</ActionButton>
    </div>
  );
}

function AssetCard({
  asset,
  batchMode,
  selected,
  hovered,
  projectMode,
  trashMode = false,
  onHover,
  onLeave,
  onSelect,
  onOpenDetail,
  onToggleStar,
  onTogglePrimary,
  onDelete,
  onRestore,
}) {
  const previewUrl = getPreviewImageUrl(asset, asset.type);
  const placeholderIconStyle = {
    width: 'clamp(20px, 24%, 32px)',
    height: 'clamp(20px, 24%, 32px)',
  };
  const placeholderWaveformStyle = {
    width: 'clamp(28px, 32%, 44px)',
    height: 'clamp(16px, 18%, 24px)',
  };
  const dateLabel = trashMode && asset.deletedAt
    ? `删除于 ${new Date(asset.deletedAt).toLocaleDateString('zh-CN')}`
    : `${asset.category || asset.type} · ${asset.createdAt ? new Date(asset.createdAt).toLocaleDateString('zh-CN') : '未记录'}`;

  return (
    <div
      className={`group relative overflow-hidden rounded-[14px] border bg-neutral-300 transition-colors ${
        selected ? 'border-brand-main' : hovered ? 'border-white-20' : 'border-white-8'
      }`}
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onClick={() => (batchMode ? onSelect() : onOpenDetail())}
      style={{ cursor: 'pointer' }}
    >
      <div className="relative aspect-square bg-neutral-200">
        {asset.type === 'image' && previewUrl ? (
          <img src={previewUrl} alt={asset.name} className="h-full w-full object-cover" />
        ) : asset.type === 'video' && previewUrl ? (
          <img src={previewUrl} alt={asset.name} className="h-full w-full object-cover" />
        ) : asset.type === 'video' ? (
          <div className="flex h-full w-full items-center justify-center">
            <div style={placeholderIconStyle}>
              <VideoIcon />
            </div>
          </div>
        ) : asset.type === 'audio' ? (
          <div className="flex h-full w-full items-center justify-center">
            <div style={placeholderWaveformStyle}>
              <Waveform />
            </div>
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <div style={placeholderIconStyle}>
              <ImageIcon />
            </div>
          </div>
        )}

        {asset.raw?.is_primary ? (
          <span className="absolute left-[8px] top-[8px] rounded-[6px] bg-brand-main px-[6px] py-[2px] text-[10px] leading-[14px] text-text-inverse" style={{ fontFamily: FONT_MEDIUM }}>
            定版
          </span>
        ) : null}

        {asset.starred ? (
          <div className="absolute right-[8px] top-[8px]">
            <StarIcon filled />
          </div>
        ) : null}

        {batchMode ? (
          <div className={`absolute inset-0 flex items-center justify-center ${selected ? 'bg-blue-alpha-20' : 'bg-transparent'}`}>
            <div className={`flex h-[28px] w-[28px] items-center justify-center rounded-[8px] border ${
              selected
                ? 'border-brand-main bg-brand-main text-text-inverse'
                : 'border-white-20 bg-black-50 text-white-100'
            }`}>
              <CheckSquareIcon color="currentColor" />
            </div>
          </div>
        ) : hovered ? (
          <div className="absolute inset-0 flex items-end justify-center gap-[6px] bg-black-30 px-[12px] pb-[12px]">
            {trashMode ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onRestore?.();
                }}
                className="inline-flex h-9 items-center justify-center gap-[6px] rounded-medium border border-white-10 bg-white-100 px-[14px] text-text-inverse"
              >
                <RestoreIcon color="currentColor" />
                <span className="text-[12px] leading-[16px]" style={{ fontFamily: FONT_MEDIUM }}>
                  恢复
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onToggleStar();
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-medium border border-white-10 bg-white-100"
                >
                  <StarIcon filled={asset.starred} />
                </button>
                {projectMode ? (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onTogglePrimary();
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-medium border border-white-10 bg-white-100 text-text-inverse"
                  >
                    <CheckSquareIcon color="currentColor" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete();
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-medium border border-white-10 bg-white-100 text-red-400"
                >
                  <TrashIcon color="currentColor" />
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>

      <div className="space-y-[4px] px-[12px] py-[12px]">
        <p className="truncate text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
          {asset.name}
        </p>
        <p className="text-[10px] leading-[14px] text-text-secondary" style={{ fontFamily: FONT }}>
          {dateLabel}
        </p>
      </div>
    </div>
  );
}

function DetailRow({ label, value }) {
  return (
    <div className="space-y-[4px]">
      <p className="text-[11px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
        {label}
      </p>
      <p className="text-font-size-14 text-text-primary" style={{ fontFamily: FONT }}>
        {value}
      </p>
    </div>
  );
}

function StorageBlock({ label, value }) {
  return (
    <div className="space-y-[4px]">
      <p className="text-[11px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
        {label}
      </p>
      <div className="rounded-[16px] border border-white-8 bg-neutral-300 px-[12px] py-[10px] text-[12px] leading-[18px] text-text-secondary break-all" style={{ fontFamily: FONT }}>
        {value}
      </div>
    </div>
  );
}

function ImageDetailModal({ asset, busy, trashMode = false, onClose, onCopyPrompt, onDownload, onToggleLike, onDelete, onRestore }) {
  const storageInfo = getAssetStorageInfo(asset.raw?.metadata_json);
  const referenceImages = Array.isArray(asset.raw?.reference_image_urls) ? asset.raw.reference_image_urls : [];

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-surface-overlay backdrop-blur-[20px] px-4" onClick={onClose}>
      <div className="relative flex max-h-[88vh] w-full max-w-[1180px] overflow-hidden rounded-[28px] border border-white-8 bg-neutral-200 shadow-[0px_24px_48px_rgba(0,0,0,0.5)]" onClick={(event) => event.stopPropagation()}>
        <div className="flex min-h-[520px] flex-1 items-center justify-center bg-neutral-300 p-[20px]">
          {asset.url ? (
            <img src={asset.url} alt={asset.name} className="max-h-[78vh] max-w-full rounded-[20px] object-contain" />
          ) : (
            <ImageIcon />
          )}
        </div>

        <div className="flex w-full max-w-[360px] flex-col border-l border-white-8 bg-neutral-200">
          <div className="flex items-center justify-between border-b border-white-8 px-[20px] py-[16px]">
            <div className="min-w-0">
              <p className="truncate text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
                {asset.name}
              </p>
              <p className="mt-[4px] text-[12px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
                {asset.createdAt ? new Date(asset.createdAt).toLocaleString('zh-CN') : '未记录时间'}
              </p>
            </div>
            <button type="button" onClick={onClose} className="rounded-full border border-white-8 p-[8px] text-text-secondary transition-colors hover:text-white-100">
              <XIcon color="currentColor" />
            </button>
          </div>

          <div className="flex-1 space-y-[18px] overflow-y-auto px-[20px] py-[20px]">
            <DetailRow label="分类" value={asset.category || '未记录'} />
            <DetailRow label="模型" value={asset.model || '未记录'} />
            <DetailRow label="分辨率" value={asset.resolution || '未记录'} />
            <DetailRow label="比例" value={asset.ratio || '未记录'} />
            <DetailRow label="来源" value={asset.sourceKind === 'project' ? '项目资产' : '创作资产'} />
            <DetailRow label="存储状态" value={storageInfo.storageLabel} />
            {storageInfo.importSourceLabel ? <DetailRow label="入库方式" value={storageInfo.importSourceLabel} /> : null}

            <div className="space-y-[8px]">
              <div className="flex items-center justify-between gap-[12px]">
                <p className="text-[11px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
                  提示词
                </p>
                <button type="button" onClick={onCopyPrompt} className="rounded-full border border-white-8 px-[10px] py-[4px] text-[11px] leading-[16px] text-text-secondary transition-colors hover:border-blue-alpha-40 hover:text-brand-main" style={{ fontFamily: FONT }}>
                  复制
                </button>
              </div>
              <div className="rounded-[16px] border border-white-8 bg-neutral-300 px-[12px] py-[12px] text-font-size-14 leading-[22px] text-text-primary" style={{ fontFamily: FONT }}>
                {asset.raw?.description || asset.prompt || '未记录提示词'}
              </div>
            </div>

            {referenceImages.length > 0 ? (
              <div className="space-y-[8px]">
                <p className="text-[11px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
                  参考图
                </p>
                <div className="grid grid-cols-2 gap-[8px]">
                  {referenceImages.map((url, index) => (
                    <img key={`${url}-${index}`} src={url} alt={`参考图 ${index + 1}`} className="aspect-square w-full rounded-[12px] border border-white-8 object-cover" />
                  ))}
                </div>
              </div>
            ) : null}

            {storageInfo.originUrl ? <StorageBlock label="原始地址" value={storageInfo.originUrl} /> : null}
            {storageInfo.originThumbnailUrl ? <StorageBlock label="原始缩略图" value={storageInfo.originThumbnailUrl} /> : null}
            {storageInfo.originReferenceUrls.length > 0 ? (
              <div className="space-y-[8px]">
                {storageInfo.originReferenceUrls.map((url, index) => (
                  <StorageBlock key={`${url}-${index}`} label={`原始参考图 ${index + 1}`} value={url} />
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid gap-[8px] border-t border-white-8 px-[20px] py-[16px]">
            <ActionButton onClick={onDownload}>
              <DownloadIcon color="currentColor" />
              下载原图
            </ActionButton>
            {trashMode ? (
              <ActionButton onClick={onRestore} disabled={busy}>
                <RestoreIcon color="currentColor" />
                恢复图片
              </ActionButton>
            ) : (
              <>
                <ActionButton onClick={onToggleLike} disabled={busy}>
                  <StarIcon filled={asset.starred} />
                  {asset.starred ? '取消收藏' : '收藏图片'}
                </ActionButton>
                <ActionButton onClick={onDelete} danger disabled={busy}>
                  <TrashIcon color="currentColor" />
                  删除图片
                </ActionButton>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AssetDetailModal({
  asset,
  busy,
  trashMode = false,
  onClose,
  onSaveName,
  onSaveDescription,
  onDownload,
  onExtractFirstFrame,
  onExtractLastFrame,
  onToggleLike,
  onDelete,
  onRestore,
}) {
  const [editingName, setEditingName] = useState(false);
  const [editingDescription, setEditingDescription] = useState(false);
  const [nameValue, setNameValue] = useState(asset.name);
  const [descriptionValue, setDescriptionValue] = useState(asset.raw?.description || asset.prompt || '');
  const metadata = asset.raw?.metadata_json || asset.raw?.metadataJson || {};
  const audioDurationNumber = Number(asset.duration);
  const audioDurationLabel = Number.isFinite(audioDurationNumber) && audioDurationNumber > 0
    ? `${audioDurationNumber % 1 === 0 ? audioDurationNumber : audioDurationNumber.toFixed(1)}s`
    : '未记录';
  const audioVoiceName = metadata.voice_name || asset.raw?.voice_name || asset.name || '未记录';
  const audioSpeed = metadata.speed;
  const audioEmotion = metadata.emotion;

  useEffect(() => {
    setNameValue(asset.name);
    setDescriptionValue(asset.raw?.description || asset.prompt || '');
    setEditingName(false);
    setEditingDescription(false);
  }, [asset]);

  const canEdit = asset.sourceKind === 'project' && !trashMode;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-surface-overlay backdrop-blur-[20px] px-4" onClick={onClose}>
      <div className="flex h-[85vh] w-full max-w-[1120px] overflow-hidden rounded-[24px] border border-white-8 bg-neutral-200 shadow-[0px_24px_48px_rgba(0,0,0,0.5)]" onClick={(event) => event.stopPropagation()}>
        <div className="flex min-w-0 flex-1 flex-col bg-neutral-300">
          <div className="flex flex-1 items-center justify-center p-[24px]">
            {asset.type === 'video' && asset.url ? (
              <video src={asset.url} controls autoPlay muted loop className="max-h-full max-w-full rounded-[18px]" />
            ) : asset.type === 'audio' ? (
              <div className="flex w-full max-w-[420px] flex-col items-center gap-[24px] rounded-[24px] border border-white-8 bg-neutral-200 px-[24px] py-[32px]">
                <div className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-blue-alpha-20">
                  <Waveform />
                </div>
                <div className="text-center">
                  <p className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
                    {asset.name}
                  </p>
                  <p className="mt-[6px] text-font-size-14 text-text-secondary" style={{ fontFamily: FONT }}>
                    {asset.duration || '音频素材'}
                  </p>
                </div>
                {asset.url ? <audio controls src={asset.url} className="w-full" /> : null}
              </div>
            ) : asset.url ? (
              <img src={asset.url} alt={asset.name} className="max-h-full max-w-full rounded-[18px] object-contain" />
            ) : (
              <ImageIcon />
            )}
          </div>
        </div>

        <div className="relative flex w-[340px] flex-col border-l border-white-8 bg-neutral-200">
          <button type="button" onClick={onClose} className="absolute right-[12px] top-[12px] rounded-medium p-[6px] text-text-secondary transition-colors hover:bg-white-5 hover:text-white-100">
            <XIcon color="currentColor" />
          </button>

          <div className="flex-1 space-y-[22px] overflow-y-auto px-[20px] py-[20px]">
            <div>
              {editingName ? (
                <input
                  value={nameValue}
                  onChange={(event) => setNameValue(event.target.value)}
                  onBlur={async () => {
                    setEditingName(false);
                    if (nameValue.trim() && nameValue.trim() !== asset.name) {
                      await onSaveName(nameValue.trim());
                    } else {
                      setNameValue(asset.name);
                    }
                  }}
                  onKeyDown={async (event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      setEditingName(false);
                      if (nameValue.trim() && nameValue.trim() !== asset.name) {
                        await onSaveName(nameValue.trim());
                      }
                    }
                    if (event.key === 'Escape') {
                      setEditingName(false);
                      setNameValue(asset.name);
                    }
                  }}
                  className="h-9 w-full rounded-medium border border-input-border-normal bg-input-bg-normal px-[12px] text-font-size-14 text-input-text-content [outline:1px_solid_var(--color-stroke-outline)] focus:border-input-border-focus focus:outline-none"
                  style={{ fontFamily: FONT }}
                  autoFocus
                />
              ) : (
                <div className="flex items-center gap-[8px] pr-[28px]">
                  <p className="truncate text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
                    {asset.name}
                  </p>
                  {canEdit ? (
                    <button type="button" onClick={() => setEditingName(true)} className="rounded-[6px] p-[2px] text-text-secondary transition-colors hover:bg-white-5 hover:text-white-100">
                      <PencilIcon color="currentColor" />
                    </button>
                  ) : null}
                </div>
              )}
            </div>

            <div className="space-y-[8px]">
              <div className="flex items-center gap-[8px]">
                <span className="text-[11px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
                  资产描述
                </span>
                {canEdit && !editingDescription ? (
                  <button type="button" onClick={() => setEditingDescription(true)} className="rounded-[6px] p-[2px] text-text-secondary transition-colors hover:bg-white-5 hover:text-white-100">
                    <PencilIcon color="currentColor" />
                  </button>
                ) : null}
              </div>
              {editingDescription ? (
                <textarea
                  rows={5}
                  value={descriptionValue}
                  onChange={(event) => setDescriptionValue(event.target.value)}
                  onBlur={async () => {
                    setEditingDescription(false);
                    if (descriptionValue.trim() !== (asset.raw?.description || asset.prompt || '').trim()) {
                      await onSaveDescription(descriptionValue.trim());
                    }
                  }}
                  className="min-h-[120px] w-full resize-none rounded-medium border border-input-border-normal bg-input-bg-normal px-[12px] py-[10px] text-font-size-14 leading-[22px] text-input-text-content [outline:1px_solid_var(--color-stroke-outline)] focus:border-input-border-focus focus:outline-none"
                  style={{ fontFamily: FONT }}
                  autoFocus
                />
              ) : (
                <div className="rounded-[16px] border border-white-8 bg-neutral-300 px-[12px] py-[12px] text-font-size-14 leading-[22px] text-text-primary" style={{ fontFamily: FONT }}>
                  {descriptionValue || '暂无描述'}
                </div>
              )}
            </div>

            <DetailRow label="资产类型" value={asset.type === 'audio' ? '音频' : asset.type === 'video' ? '视频' : '图片'} />
            <DetailRow label="分类" value={asset.category || '未记录'} />
            {asset.type === 'audio' ? <DetailRow label="音色" value={audioVoiceName} /> : null}
            {asset.type === 'audio' ? <DetailRow label="时长" value={audioDurationLabel} /> : null}
            {asset.type === 'audio' ? <DetailRow label="语速" value={audioSpeed !== undefined && audioSpeed !== null && audioSpeed !== '' ? `${audioSpeed}x` : '未记录'} /> : null}
            {asset.type === 'audio' ? <DetailRow label="情绪" value={audioEmotion || '未记录'} /> : null}
            <DetailRow label="模型" value={asset.model || '未记录'} />
            <DetailRow label="创建时间" value={asset.createdAt ? new Date(asset.createdAt).toLocaleString('zh-CN') : '未记录'} />
          </div>

          <div className="grid gap-[8px] border-t border-white-8 px-[20px] py-[16px]">
            <ActionButton onClick={onDownload}>
              <DownloadIcon color="currentColor" />
              下载资源
            </ActionButton>
            {trashMode ? (
              <ActionButton onClick={onRestore} disabled={busy}>
                <RestoreIcon color="currentColor" />
                恢复资源
              </ActionButton>
            ) : (
              <>
                {asset.type === 'video' && onExtractFirstFrame ? (
                  <ActionButton onClick={onExtractFirstFrame} disabled={busy}>
                    <ImageIcon color="currentColor" />
                    提取首帧
                  </ActionButton>
                ) : null}
                {asset.type === 'video' && onExtractLastFrame ? (
                  <ActionButton onClick={onExtractLastFrame} disabled={busy}>
                    <ImageIcon color="currentColor" />
                    提取尾帧
                  </ActionButton>
                ) : null}
                <ActionButton onClick={onToggleLike} disabled={busy}>
                  <StarIcon filled={asset.starred} />
                  {asset.starred ? '取消收藏' : '收藏资源'}
                </ActionButton>
                <ActionButton onClick={onDelete} danger disabled={busy}>
                  <TrashIcon color="currentColor" />
                  删除资源
                </ActionButton>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ title, description }) {
  return (
    <div className="flex flex-col items-center justify-center gap-[12px] rounded-[24px] border border-dashed border-white-8 py-[72px] text-center">
      <div className="flex h-[64px] w-[64px] items-center justify-center rounded-full bg-neutral-200">
        <ImageIcon />
      </div>
      <p className="text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
        {title}
      </p>
      <p className="text-[12px] leading-[18px] text-text-secondary" style={{ fontFamily: FONT }}>
        {description}
      </p>
    </div>
  );
}

export default function AssetsPage({ projects = [], onProjectRename, onProjectDelete }) {
  const [viewMode, setViewMode] = useState('project');
  const [trashMode, setTrashMode] = useState(false);
  const [activeTab, setActiveTab] = useState('image');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [batchMode, setBatchMode] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('all');
  const [projectAssets, setProjectAssets] = useState([]);
  const [creativeAssets, setCreativeAssets] = useState({ images: [], videos: [], dubbing: [] });
  const [detailAsset, setDetailAsset] = useState(null);
  const [hoveredAssetId, setHoveredAssetId] = useState(null);
  const [projectList, setProjectList] = useState(projects);
  const [isLoading, setIsLoading] = useState(false);
  const [floatingToasts, setFloatingToasts] = useState([]);
  const [renameProject, setRenameProject] = useState(null);
  const [renameProjectName, setRenameProjectName] = useState('');
  const [deleteProject, setDeleteProject] = useState(null);
  const [deleteDialog, setDeleteDialog] = useState(null);
  const [downloadingProjectId, setDownloadingProjectId] = useState(null);
  const [isBatchDownloading, setIsBatchDownloading] = useState(false);
  const [busyAssetId, setBusyAssetId] = useState(null);
  const toastTimersRef = useRef(new Map());

  useEffect(() => {
    setProjectList(projects);
  }, [projects]);

  useEffect(() => () => {
    toastTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    toastTimersRef.current.clear();
  }, []);

  const pushNotice = (message, tone = 'info') => {
    const type = tone === 'error' ? 'error' : tone === 'info' ? 'info' : 'success';
    pushFloatingToast(message, type);
  };

  const pushFloatingToast = (message, type = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setFloatingToasts((prev) => [...prev, { id, type, message }]);
    const timerId = window.setTimeout(() => {
      setFloatingToasts((prev) => prev.filter((toast) => toast.id !== id));
      toastTimersRef.current.delete(id);
    }, 2500);
    toastTimersRef.current.set(id, timerId);
  };

  const loadProjectAssets = async () => {
    setIsLoading(true);
    try {
      const filters = { scope: 'project' };
      if (trashMode) {
        filters.deleted_only = true;
      }
      if (selectedProjectId !== 'all' && selectedProjectId !== 'unlinked') {
        filters.project_id = selectedProjectId;
      }
      if (ASSET_TYPE_TAB_IDS.has(activeTab)) {
        filters.asset_type = activeTab;
      } else {
        filters.category = activeTab;
      }
      if (search.trim()) {
        filters.search = search.trim();
      }

      let nextAssets = await apiGetAssets(filters);
      if (selectedProjectId === 'unlinked') {
        nextAssets = nextAssets.filter((asset) => !asset.projectId);
      }
      setProjectAssets(nextAssets.map((asset) => ({ ...asset, sourceKind: 'project' })));
    } catch (error) {
      console.error('加载项目资产失败', error);
      setProjectAssets([]);
      pushNotice(error?.message || '加载项目资产失败', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const loadCreativeAssets = async () => {
    setIsLoading(true);
    try {
      const payload = trashMode ? await apiGetCreativeTrashAssets() : await apiGetCreativeAssets();
      setCreativeAssets({
        images: (payload.images || []).map((item) => ({ ...item, sourceKind: 'creative', creativeType: 'image' })),
        videos: (payload.videos || []).map((item) => ({ ...item, sourceKind: 'creative', creativeType: 'video' })),
        dubbing: (payload.dubbing || []).map((item) => ({ ...item, sourceKind: 'creative', creativeType: 'dubbing' })),
      });
    } catch (error) {
      console.error('加载创作资产失败', error);
      setCreativeAssets({ images: [], videos: [], dubbing: [] });
      pushNotice(error?.message || '加载创作资产失败', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (viewMode === 'project') {
      loadProjectAssets();
    }
  }, [viewMode, activeTab, search, selectedProjectId, trashMode]);

  useEffect(() => {
    if (viewMode === 'creative') {
      loadCreativeAssets();
    }
  }, [viewMode, trashMode]);

  const visibleAssets = useMemo(() => {
    if (viewMode === 'project') {
      return projectAssets;
    }

    const key = activeTab === 'audio' ? 'dubbing' : activeTab === 'video' ? 'videos' : 'images';
    let items = creativeAssets[key] || [];

    if (favoritesOnly) {
      items = items.filter((item) => item.starred);
    }
    if (search.trim()) {
      const keyword = search.trim().toLowerCase();
      items = items.filter((item) => {
        const target = `${item.name || ''} ${item.prompt || ''}`.toLowerCase();
        return target.includes(keyword);
      });
    }

    return items;
  }, [viewMode, projectAssets, creativeAssets, activeTab, favoritesOnly, search]);

  const groupedCreativeAssets = useMemo(() => {
    if (viewMode !== 'creative') return null;
    return visibleAssets.reduce((groups, asset) => {
      const key = getCreativeTimeGroup(trashMode ? asset.deletedAt : asset.createdAt);
      if (!groups[key]) groups[key] = [];
      groups[key].push(asset);
      return groups;
    }, {});
  }, [viewMode, visibleAssets, trashMode]);

  const selectedVisibleIds = useMemo(() => {
    const validIds = new Set(visibleAssets.map((asset) => asset.id));
    return new Set(Array.from(selectedIds).filter((id) => validIds.has(id)));
  }, [selectedIds, visibleAssets]);

  const selectedVisibleAssets = useMemo(
    () => visibleAssets.filter((asset) => selectedVisibleIds.has(asset.id)),
    [selectedVisibleIds, visibleAssets],
  );

  const selectedProject = useMemo(
    () => (selectedProjectId === 'unlinked'
      ? { id: 'unlinked', name: '未关联' }
      : projectList.find((item) => item.id === selectedProjectId) || null),
    [projectList, selectedProjectId],
  );

  const updateAssetCollection = (updater) => {
    if (viewMode === 'project') {
      setProjectAssets((prev) => updater(prev));
      return;
    }

    const key = activeTab === 'audio' ? 'dubbing' : activeTab === 'video' ? 'videos' : 'images';
    setCreativeAssets((prev) => ({
      ...prev,
      [key]: updater(prev[key] || []),
    }));
  };

  const syncDetailAsset = (nextAsset) => {
    setDetailAsset((prev) => (prev?.id === nextAsset.id ? nextAsset : prev));
  };

  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    setTrashMode(false);
    setActiveTab('image');
    setSearch('');
    setBatchMode(false);
    setSelectedIds(new Set());
    setFavoritesOnly(false);
    setSelectedProjectId('all');
    setDetailAsset(null);
    setHoveredAssetId(null);
  };

  const handleTrashModeToggle = () => {
    setTrashMode((prev) => !prev);
    setBatchMode(false);
    setSelectedIds(new Set());
    setDetailAsset(null);
    setHoveredAssetId(null);
  };

  const handleToggleStar = async (asset) => {
    try {
      setBusyAssetId(asset.id);
      if (asset.sourceKind === 'project') {
        await apiToggleAssetStar(asset.id, !asset.starred);
      } else {
        await apiToggleCreativeFavorite(asset.creativeType, asset.id, !asset.starred);
      }

      updateAssetCollection((items) => items.map((item) => (
        item.id === asset.id ? { ...item, starred: !item.starred } : item
      )));

      syncDetailAsset({ ...asset, starred: !asset.starred });
      pushFloatingToast(asset.starred ? '已取消收藏' : '已收藏', 'success');
    } catch (error) {
      console.error('收藏操作失败', error);
      pushFloatingToast(error?.message || '收藏操作失败', 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleTogglePrimary = async (asset) => {
    if (asset.sourceKind !== 'project') return;

    try {
      setBusyAssetId(asset.id);
      const nextPrimary = !asset.raw?.is_primary;
      await apiUpdateAsset(asset.id, { is_primary: nextPrimary });
      updateAssetCollection((items) => items.map((item) => (
        item.id === asset.id
          ? { ...item, raw: { ...(item.raw || {}), is_primary: nextPrimary } }
          : item
      )));
      syncDetailAsset({ ...asset, raw: { ...(asset.raw || {}), is_primary: nextPrimary } });
      pushNotice(nextPrimary ? '已设为定版' : '已取消定版', 'success');
    } catch (error) {
      console.error('定版更新失败', error);
      pushNotice(error?.message || '定版更新失败', 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleDeleteAsset = async (asset) => {
    try {
      setBusyAssetId(asset.id);
      if (asset.sourceKind === 'project') {
        await apiDeleteAsset(asset.id);
      } else {
        await apiDeleteCreativeAsset(asset.creativeType, asset.id);
      }

      updateAssetCollection((items) => items.filter((item) => item.id !== asset.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(asset.id);
        return next;
      });
      setDetailAsset((prev) => (prev?.id === asset.id ? null : prev));
      pushNotice('已移入回收站', 'success');
    } catch (error) {
      console.error('删除资产失败', error);
      pushNotice(error?.message || '删除资产失败', 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleBatchDelete = async () => {
    const ids = Array.from(selectedVisibleIds);
    if (!ids.length) return;

    try {
      if (viewMode === 'project') {
        await apiBatchDeleteAssets(ids);
      } else {
        const type = activeTab === 'audio' ? 'dubbing' : activeTab;
        await apiBatchDeleteCreativeAssets(type, ids);
      }
      updateAssetCollection((items) => items.filter((item) => !selectedVisibleIds.has(item.id)));
      setSelectedIds(new Set());
      setBatchMode(false);
      pushNotice('已移入回收站', 'success');
    } catch (error) {
      console.error('批量删除失败', error);
      pushNotice(error?.message || '批量删除失败', 'error');
    }
  };

  const handleRestoreAsset = async (asset) => {
    try {
      setBusyAssetId(asset.id);
      await apiRestoreAsset(asset.id);
      updateAssetCollection((items) => items.filter((item) => item.id !== asset.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(asset.id);
        return next;
      });
      setDetailAsset((prev) => (prev?.id === asset.id ? null : prev));
      pushNotice('资产已恢复', 'success');
    } catch (error) {
      console.error('恢复资产失败', error);
      pushNotice(error?.message || '恢复资产失败', 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleBatchRestore = async () => {
    const ids = Array.from(selectedVisibleIds);
    if (!ids.length) return;

    try {
      await apiBatchRestoreAssets(ids);
      updateAssetCollection((items) => items.filter((item) => !selectedVisibleIds.has(item.id)));
      setSelectedIds(new Set());
      setBatchMode(false);
      pushNotice('已恢复所选资产', 'success');
    } catch (error) {
      console.error('批量恢复失败', error);
      pushNotice(error?.message || '批量恢复失败', 'error');
    }
  };

  const handleBatchDownload = async () => {
    const ids = Array.from(selectedVisibleIds);
    if (!ids.length || isBatchDownloading) return;

    try {
      setIsBatchDownloading(true);
      if (trashMode || viewMode === 'project') {
        const downloadableAssets = selectedVisibleAssets.filter((asset) => asset.id);
        if (!downloadableAssets.length) {
          throw new Error('选中的资产暂无可下载文件');
        }

        for (const asset of downloadableAssets) {
          // Sequential downloads avoid triggering too many browser download requests at once.
          // eslint-disable-next-line no-await-in-loop
          await apiDownloadAsset(asset.id, buildDownloadFileName(asset, asset.name || 'asset'), {
            preferOriginal: asset.sourceKind === 'project',
          });
        }
      } else {
        const type = activeTab === 'audio' ? 'dubbing' : activeTab;
        await apiBatchDownloadCreativeAssets(type, ids, `${type}_assets`);
      }
      pushNotice('已开始批量下载', 'success');
    } catch (error) {
      console.error('批量下载失败', error);
      pushNotice(error?.message || '批量下载失败', 'error');
    } finally {
      setIsBatchDownloading(false);
    }
  };

  const handleDownloadAsset = async (asset) => {
    try {
      if (trashMode) {
        await apiDownloadAsset(asset.id, buildDownloadFileName(asset, asset.name || 'asset'), {
          preferOriginal: asset.sourceKind === 'project',
        });
        pushNotice('已开始下载', 'success');
        return;
      }
      if (asset.sourceKind === 'project') {
        await apiDownloadAsset(asset.id, buildDownloadFileName(asset, asset.name || 'asset'), {
          preferOriginal: true,
        });
      } else {
        await apiDownloadCreativeAsset(asset.creativeType, asset.id, asset.name || 'asset');
      }
      pushNotice('已开始下载', 'success');
    } catch (error) {
      console.error('下载资产失败', error);
      pushNotice(error?.message || '下载资产失败', 'error');
    }
  };

  const handleProjectDownload = async (project) => {
    try {
      setDownloadingProjectId(project.id);
      await apiDownloadProjectAssets(project.id);
      pushNotice('项目资产 ZIP 已开始下载', 'success');
    } catch (error) {
      console.error('下载项目资产失败', error);
      pushNotice(error?.message || '项目资产下载失败', 'error');
    } finally {
      setDownloadingProjectId(null);
    }
  };

  const handleExtractAssetFrame = async (asset, position) => {
    if (!asset?.id) {
      pushNotice('当前视频缺少可提帧的资产信息', 'error');
      return;
    }
    const label = position === 'last' ? '尾帧' : '首帧';
    try {
      setBusyAssetId(asset.id);
      const extracted = await apiExtractAssetFrame(asset.id, position);
      const extractedDetail = await apiGetAssetDetail(extracted?.id);
      const nextDetailAsset = {
        ...(extractedDetail || extracted),
        sourceKind: asset.sourceKind,
        creativeType: asset.sourceKind === 'creative' ? 'image' : undefined,
      };
      if (asset.sourceKind === 'creative') {
        setCreativeAssets(await apiGetCreativeAssets());
      }
      setDetailAsset(nextDetailAsset);
      pushNotice(`已提取${label}，已为你打开图片预览`, 'success');
    } catch (error) {
      console.error(`提取${label}失败`, error);
      pushNotice(error?.message || `提取${label}失败`, 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleProjectRenameConfirm = async () => {
    if (!renameProject || !renameProjectName.trim()) return;
    try {
      await onProjectRename?.(renameProject.id, renameProjectName.trim());
      setProjectList((prev) => prev.map((item) => (
        item.id === renameProject.id ? { ...item, name: renameProjectName.trim() } : item
      )));
      setRenameProject(null);
      setRenameProjectName('');
      pushNotice('项目已重命名', 'success');
    } catch (error) {
      console.error('项目重命名失败', error);
      pushNotice(error?.message || '项目重命名失败', 'error');
    }
  };

  const handleProjectDeleteConfirm = async () => {
    if (!deleteProject) return;
    try {
      await onProjectDelete?.(deleteProject.id);
      setProjectList((prev) => prev.filter((item) => item.id !== deleteProject.id));
      if (selectedProjectId === deleteProject.id) {
        setSelectedProjectId('all');
      }
      setDeleteProject(null);
      pushNotice('项目已删除', 'success');
    } catch (error) {
      console.error('项目删除失败', error);
      pushNotice(error?.message || '项目删除失败', 'error');
    }
  };

  const handleSaveAssetName = async (value) => {
    if (!detailAsset || detailAsset.sourceKind !== 'project') return;
    try {
      setBusyAssetId(detailAsset.id);
      await apiUpdateAsset(detailAsset.id, { name: value });
      updateAssetCollection((items) => items.map((item) => (
        item.id === detailAsset.id
          ? { ...item, name: value, raw: { ...(item.raw || {}), name: value } }
          : item
      )));
      setDetailAsset((prev) => (prev ? { ...prev, name: value, raw: { ...(prev.raw || {}), name: value } } : prev));
      pushNotice('名称已更新', 'success');
    } catch (error) {
      console.error('更新名称失败', error);
      pushNotice(error?.message || '更新名称失败', 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleSaveAssetDescription = async (value) => {
    if (!detailAsset || detailAsset.sourceKind !== 'project') return;
    try {
      setBusyAssetId(detailAsset.id);
      await apiUpdateAsset(detailAsset.id, { description: value });
      updateAssetCollection((items) => items.map((item) => (
        item.id === detailAsset.id
          ? { ...item, raw: { ...(item.raw || {}), description: value } }
          : item
      )));
      setDetailAsset((prev) => (prev ? { ...prev, raw: { ...(prev.raw || {}), description: value } } : prev));
      pushNotice('描述已更新', 'success');
    } catch (error) {
      console.error('更新描述失败', error);
      pushNotice(error?.message || '更新描述失败', 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleCopyPrompt = async () => {
    const content = (detailAsset?.raw?.description || detailAsset?.prompt || '').trim();
    if (!content) {
      pushNotice('当前资产未记录提示词', 'info');
      return;
    }

    try {
      await navigator.clipboard.writeText(content);
      pushNotice('提示词已复制', 'success');
    } catch (error) {
      console.error('复制提示词失败', error);
      pushNotice('复制失败，请手动复制', 'error');
    }
  };

  const handleOpenDetail = async (asset) => {
    setDetailAsset(asset);

    if (asset.sourceKind !== 'creative' || asset.creativeType !== 'dubbing' || !asset.id) {
      return;
    }

    try {
      setBusyAssetId(asset.id);
      const detail = await apiGetCreativeAudioDetail(asset.id, asset.assetId || asset.raw?.asset_id);
      if (!detail) return;
      setDetailAsset((prev) => (
        prev?.id === asset.id
          ? {
            ...prev,
            ...detail,
            sourceKind: asset.sourceKind,
            creativeType: asset.creativeType,
          }
          : prev
      ));
    } catch (error) {
      console.error('加载配音详情失败', error);
      pushNotice(error?.message || '加载配音详情失败', 'error');
    } finally {
      setBusyAssetId(null);
    }
  };

  const requestDeleteAsset = (asset) => {
    setDeleteDialog({
      mode: 'single',
      asset,
      title: '确认移入回收站',
      description: `删除“${asset.name}”后可在回收站中恢复，确认继续吗？`,
      confirmLabel: '移入回收站',
    });
  };

  const requestBatchDelete = () => {
    if (!selectedVisibleIds.size) return;
    setDeleteDialog({
      mode: 'batch',
      title: '确认批量移入回收站',
      description: `将选中的 ${selectedVisibleIds.size} 个资产移入回收站后，仍可在回收站中恢复。`,
      confirmLabel: '移入回收站',
    });
  };

  const confirmDeleteDialog = async () => {
    const dialog = deleteDialog;
    setDeleteDialog(null);
    if (!dialog) return;
    if (dialog.mode === 'single' && dialog.asset) {
      await handleDeleteAsset(dialog.asset);
      return;
    }
    await handleBatchDelete();
  };

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden pb-6 pr-6">
      <FloatingToast toasts={floatingToasts} />
      <div className="flex h-full flex-1 flex-col overflow-hidden rounded-large border border-white-10 bg-neutral-200 px-[24px] py-[20px]">
        <div className="mb-[20px] flex items-center justify-between gap-[16px]">
          <ModuleSwitch viewMode={viewMode} onChange={handleViewModeChange} />
        </div>
        {viewMode === 'project' ? (
          <div className="flex min-h-0 flex-1 flex-col gap-[20px] lg:flex-row lg:items-start">
            <ProjectSidebar
              projects={projectList}
              selectedProjectId={selectedProjectId}
              onSelect={setSelectedProjectId}
              onRename={(project) => {
                setRenameProject(project);
                setRenameProjectName(project.name || '');
              }}
              onDelete={(project) => setDeleteProject(project)}
              onDownload={handleProjectDownload}
              isDownloadingProjectId={downloadingProjectId}
            />

            <div className="min-h-0 min-w-0 flex-1 space-y-[20px]">
              <div className="space-y-[14px]">
                <div className="flex flex-wrap items-center gap-[8px]">
                  <span className="rounded-full border border-white-8 bg-neutral-300 px-[12px] py-[6px] text-[12px] leading-[16px] text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
                    {selectedProject ? selectedProject.name : '全部项目'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-[12px]">
                  <TabsRow tabs={CATEGORY_TABS} activeTab={activeTab} onChange={setActiveTab} />
                  <div className="flex-1" />
                  <ActionButton onClick={handleTrashModeToggle}>
                    <TrashIcon color="currentColor" />
                    {trashMode ? '返回资产库' : '回收站'}
                  </ActionButton>
                  <SearchField value={search} onChange={setSearch} />
                  <BatchToolbar
                    batchMode={batchMode}
                    selectedCount={selectedVisibleIds.size}
                    allSelected={visibleAssets.length > 0 && selectedVisibleIds.size === visibleAssets.length}
                    onEnterBatch={() => setBatchMode(true)}
                    onSelectAll={() => setSelectedIds(new Set(visibleAssets.map((asset) => asset.id)))}
                    onDownload={handleBatchDownload}
                    onDelete={trashMode ? handleBatchRestore : requestBatchDelete}
                    actionLabel={trashMode ? '恢复' : '删除'}
                    actionDanger={!trashMode}
                    downloading={isBatchDownloading}
                    onCancel={() => {
                      setBatchMode(false);
                      setSelectedIds(new Set());
                    }}
                  />
                </div>
              </div>

              {isLoading ? (
                <div className="flex items-center justify-center py-[80px]">
                  <div className="h-[32px] w-[32px] animate-spin rounded-full border-[2px] border-brand-main border-t-transparent" />
                </div>
              ) : visibleAssets.length === 0 ? (
                <EmptyState
                  title="暂无资产"
                  description={
                    search
                      ? '未找到匹配的资产'
                      : trashMode
                        ? '回收站里暂时还没有这类资产'
                      : selectedProjectId === 'unlinked'
                        ? '当前还没有未关联项目的资产'
                        : selectedProject
                          ? '该项目下暂时还没有沉淀资产'
                          : '项目流程、项目工作台生成的结果会自动沉淀到这里'
                  }
                />
              ) : (
                <div className="grid grid-cols-2 gap-[16px] sm:grid-cols-3 xl:grid-cols-4">
                  {visibleAssets.map((asset) => (
                    <AssetCard
                      key={asset.id}
                      asset={asset}
                      batchMode={batchMode}
                      selected={selectedVisibleIds.has(asset.id)}
                      hovered={hoveredAssetId === asset.id}
                      projectMode
                      trashMode={trashMode}
                      onHover={() => setHoveredAssetId(asset.id)}
                      onLeave={() => setHoveredAssetId(null)}
                      onSelect={() => {
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(asset.id)) next.delete(asset.id);
                          else next.add(asset.id);
                          return next;
                        });
                      }}
                      onOpenDetail={() => handleOpenDetail(asset)}
                      onToggleStar={() => handleToggleStar(asset)}
                      onTogglePrimary={() => handleTogglePrimary(asset)}
                      onDelete={() => requestDeleteAsset(asset)}
                      onRestore={() => handleRestoreAsset(asset)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="mb-[18px] flex flex-wrap items-center gap-[12px]">
              <TabsRow tabs={TYPE_TABS} activeTab={activeTab} onChange={setActiveTab} />

              <label className="flex items-center gap-[8px] text-[12px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
                <input
                  type="checkbox"
                  checked={favoritesOnly}
                  onChange={(event) => setFavoritesOnly(event.target.checked)}
                  className="h-[14px] w-[14px] rounded-[4px] border border-white-20 bg-neutral-500"
                />
                仅显示收藏
              </label>

              <div className="flex-1" />
              <ActionButton onClick={handleTrashModeToggle}>
                <TrashIcon color="currentColor" />
                {trashMode ? '返回资产库' : '回收站'}
              </ActionButton>
              <SearchField value={search} onChange={setSearch} />
              <BatchToolbar
                batchMode={batchMode}
                selectedCount={selectedVisibleIds.size}
                allSelected={visibleAssets.length > 0 && selectedVisibleIds.size === visibleAssets.length}
                onEnterBatch={() => setBatchMode(true)}
                onSelectAll={() => setSelectedIds(new Set(visibleAssets.map((asset) => asset.id)))}
                onDownload={handleBatchDownload}
                onDelete={trashMode ? handleBatchRestore : requestBatchDelete}
                actionLabel={trashMode ? '恢复' : '删除'}
                actionDanger={!trashMode}
                downloading={isBatchDownloading}
                onCancel={() => {
                  setBatchMode(false);
                  setSelectedIds(new Set());
                }}
              />
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-[80px]">
                <div className="h-[32px] w-[32px] animate-spin rounded-full border-[2px] border-brand-main border-t-transparent" />
              </div>
            ) : visibleAssets.length === 0 ? (
              <EmptyState
                title="暂无资产"
                description={search ? '未找到匹配的资产' : trashMode ? '回收站里暂时还没有这类创作资产' : favoritesOnly ? '当前分类下还没有收藏的资产' : '创作功能生成的结果会自动沉淀到这里'}
              />
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto pr-[2px]">
                <div className="space-y-[24px]">
                  {Object.entries(groupedCreativeAssets || {}).map(([groupLabel, groupAssets]) => (
                    <div key={groupLabel}>
                      <h3 className="mb-[12px] text-font-size-14 text-text-secondary" style={{ fontFamily: FONT_MEDIUM }}>
                        {groupLabel}
                      </h3>
                      <div className="grid grid-cols-2 gap-[16px] sm:grid-cols-3 lg:grid-cols-4">
                        {groupAssets.map((asset) => (
                          <AssetCard
                            key={asset.id}
                            asset={asset}
                            batchMode={batchMode}
                            selected={selectedVisibleIds.has(asset.id)}
                            hovered={hoveredAssetId === asset.id}
                            projectMode={false}
                            trashMode={trashMode}
                            onHover={() => setHoveredAssetId(asset.id)}
                            onLeave={() => setHoveredAssetId(null)}
                            onSelect={() => {
                              setSelectedIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(asset.id)) next.delete(asset.id);
                                else next.add(asset.id);
                                return next;
                              });
                            }}
                            onOpenDetail={() => handleOpenDetail(asset)}
                            onToggleStar={() => handleToggleStar(asset)}
                            onTogglePrimary={() => {}}
                            onDelete={() => requestDeleteAsset(asset)}
                            onRestore={() => handleRestoreAsset(asset)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {renameProject ? (
        <ProjectRenameDialog
          value={renameProjectName}
          onChange={setRenameProjectName}
          onClose={() => {
            setRenameProject(null);
            setRenameProjectName('');
          }}
          onConfirm={handleProjectRenameConfirm}
        />
      ) : null}

      {deleteProject ? (
        <ConfirmDialog
          title="确认删除项目"
          description="删除后不可恢复，确认要删除这个项目吗？"
          confirmLabel="确认删除"
          danger
          onClose={() => setDeleteProject(null)}
          onConfirm={handleProjectDeleteConfirm}
        />
      ) : null}

      {deleteDialog ? (
        <ConfirmDialog
          title={deleteDialog.title}
          description={deleteDialog.description}
          confirmLabel={deleteDialog.confirmLabel}
          danger
          onClose={() => setDeleteDialog(null)}
          onConfirm={confirmDeleteDialog}
        />
      ) : null}

      {detailAsset?.type === 'image' ? (
        <ImageDetailModal
          asset={detailAsset}
          busy={busyAssetId === detailAsset.id}
          trashMode={trashMode}
          onClose={() => setDetailAsset(null)}
          onCopyPrompt={handleCopyPrompt}
          onDownload={() => handleDownloadAsset(detailAsset)}
          onToggleLike={() => handleToggleStar(detailAsset)}
          onDelete={() => requestDeleteAsset(detailAsset)}
          onRestore={() => handleRestoreAsset(detailAsset)}
        />
      ) : null}

      {detailAsset && detailAsset.type !== 'image' ? (
        <AssetDetailModal
          asset={detailAsset}
          busy={busyAssetId === detailAsset.id}
          trashMode={trashMode}
          onClose={() => setDetailAsset(null)}
          onSaveName={handleSaveAssetName}
          onSaveDescription={handleSaveAssetDescription}
          onDownload={() => handleDownloadAsset(detailAsset)}
          onExtractFirstFrame={!trashMode && detailAsset.type === 'video' ? () => handleExtractAssetFrame(detailAsset, 'first') : undefined}
          onExtractLastFrame={!trashMode && detailAsset.type === 'video' ? () => handleExtractAssetFrame(detailAsset, 'last') : undefined}
          onToggleLike={() => handleToggleStar(detailAsset)}
          onDelete={() => requestDeleteAsset(detailAsset)}
          onRestore={() => handleRestoreAsset(detailAsset)}
        />
      ) : null}
    </div>
  );
}

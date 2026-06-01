import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import BatchDownloadModal from '../components/BatchDownloadModal';
import ShotViewerModal from '../components/ShotViewerModal';
import Toggle from '../components/Toggle';
import AssetPickerModal from '../components/AssetPickerModal';
import CapabilityInfoButton from '../components/CapabilityInfoButton';
import { apiUploadFile, apiUploadVideo, apiGenerateImage, apiGenerateVideo, apiCreateShot, apiUpdateShot, apiDeleteShot, apiReorderShots, apiGetShots } from '../api/storyboard';
import { apiGetModels } from '../api/subject';
import { apiGetProjectAssets, apiGetCreativeAssets } from '../api/assets';
import {
  buildVideoCapabilityCorrectionMessage,
  buildImageCapabilityCorrectionMessage,
  getImageCapabilitySummary,
  getImageModelCapabilities,
  getVideoAttachmentQuotaSummary,
  getVideoCapabilitySummary,
  getVideoModelCapabilities,
  resolveImageSelection,
  resolveVideoSelection,
  validateVideoInputsAgainstCapabilities,
} from '../api/modelCapabilities';

// ─────────────────────────────────────────────────────────────────────────────

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

function getEpisodeLabel(episode) {
  if (typeof episode === 'string') return episode;
  if (!episode) return '';
  return episode.title || episode.label || `第${episode.episodeNumber || 1}集`;
}

function getEpisodeValue(episode) {
  if (typeof episode === 'string') return episode;
  return episode?.id || '';
}

function getOptionLabel(option) {
  if (option && typeof option === 'object') {
    return option.label || option.name || option.value || '';
  }
  return option || '';
}

function getOptionValue(option) {
  if (option && typeof option === 'object') {
    return option.value || option.modelId || option.name || option.label || '';
  }
  return option || '';
}

function inferStoryboardVideoReferenceMode(mode, lastFrame) {
  if (mode === 'video-ref') {
    return 'video_ref';
  }
  if (mode === 'first-last') {
    return lastFrame ? 'video_ref' : 'first_frame';
  }
  return 'full';
}

function toStoryboardDurationOption(value) {
  const normalized = String(value || '').trim().replace(/s$/i, '');
  return normalized ? `${normalized}s` : '自动匹配';
}

function assetToMedia(asset) {
  if (!asset) return null;

  const raw = asset.raw || asset;
  const type = raw.asset_type || asset.assetType || asset.type || '';
  const url = asset.url || raw.file_url || raw.url || null;
  const thumbnailUrl = asset.thumbnailUrl || raw.thumbnail_url || null;

  return {
    id: raw.id || asset.id || url || '',
    assetId: raw.asset_id || asset.assetId || raw.id || asset.id || url || '',
    assetType: type,
    url,
    thumbnailUrl,
    name: raw.name || asset.name || '',
    type,
    category: raw.category || asset.category || '',
    source: raw.import_source || asset.source || '',
    starred: Boolean(raw.is_starred ?? asset.starred),
  };
}

function normalizeStoryboardMentionAsset(media, role = '') {
  if (!media?.url) return null;
  const assetType = media.assetType || media.type || '';
  if (!['image', 'video', 'audio'].includes(assetType)) return null;
  return {
    id: media.assetId || media.id || media.url,
    assetId: media.assetId || media.id || media.url,
    assetType,
    name: media.name || '',
    url: media.url,
    role: role || null,
    source: media.source || '',
  };
}

function dedupeStoryboardMentionAssets(items = []) {
  const map = new Map();
  items.filter(Boolean).forEach((item) => {
    const key = item.assetId || item.id || item.url;
    if (!key) return;
    if (!map.has(key)) {
      map.set(key, item);
      return;
    }
    const current = map.get(key);
    map.set(key, {
      ...current,
      ...item,
      role: current.role || item.role || null,
    });
  });
  return Array.from(map.values());
}

function VideoQuotaHintBadge({ item }) {
  if (!item) return null;
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 8px',
        borderRadius: '999px',
        backgroundColor: item.exceeded ? 'rgba(247,95,95,0.14)' : 'rgba(255,255,255,0.06)',
        border: `1px solid ${item.exceeded ? 'rgba(247,95,95,0.24)' : 'rgba(255,255,255,0.08)'}`,
      }}
    >
      <span style={{ fontSize: '11px', lineHeight: '16px', color: item.exceeded ? '#F75F5F' : 'rgba(255,255,255,0.68)', fontFamily: FONT }}>
        {item.label}
      </span>
      <span style={{ fontSize: '11px', lineHeight: '16px', color: item.exceeded ? '#F75F5F' : '#FFFFFFCC', fontFamily: FONT }}>
        {item.used}/{item.limit}
      </span>
      <span style={{ fontSize: '11px', lineHeight: '16px', color: item.exceeded ? '#F75F5F' : 'rgba(255,255,255,0.46)', fontFamily: FONT }}>
        剩余 {item.remaining}
      </span>
    </div>
  );
}

function getStoryboardVideoModeOptions(capabilities = {}) {
  const referenceModes = Array.isArray(capabilities.referenceModes) ? capabilities.referenceModes : [];
  const imageSlots = Number(capabilities.maxReferenceImages || 0);
  const videoSlots = Number(capabilities.maxReferenceVideos || 0);
  const audioSlots = Number(capabilities.maxReferenceAudios || 0);
  const labels = capabilities.referenceModeLabels || {};
  const labelFor = (mode, fallback) => labels[mode] || fallback;

  if (capabilities.isKlingUnifiedModel) {
    const options = [];
    if (capabilities.supportsKlingTextMode) {
      options.push({ key: 'all', label: labelFor('full', '文生视频') });
    }
    if (capabilities.supportsKlingImageMode) {
      options.push({ key: 'first-last', label: labelFor('first_frame', '首帧参考') });
    }
    if (capabilities.supportsKlingMultiImageMode) {
      options.push({ key: 'multi', label: '多图参考' });
    }
    return {
      options,
      supportsImageInputs: true,
      supportsVideoInputs: false,
      supportsAudioInputs: false,
      supportsLastFrame: false,
    };
  }

  if (capabilities.isKlingOmniModel) {
    return {
      options: [{ key: 'video-ref', label: labelFor('video_ref', '参考视频驱动') }],
      supportsImageInputs: false,
      supportsVideoInputs: true,
      supportsAudioInputs: false,
      supportsLastFrame: false,
    };
  }

  if (capabilities.isKlingImageModel) {
    return {
      options: [{ key: 'first-last', label: labelFor('first_frame', '首帧参考') }],
      supportsImageInputs: true,
      supportsVideoInputs: false,
      supportsAudioInputs: false,
      supportsLastFrame: false,
    };
  }

  if (capabilities.isKlingMultiImageModel) {
    return {
      options: [{ key: 'multi', label: labelFor('full', '多图参考') }],
      supportsImageInputs: true,
      supportsVideoInputs: false,
      supportsAudioInputs: false,
      supportsLastFrame: false,
    };
  }

  const supportsFull = referenceModes.includes('full');
  const supportsFirstLast = imageSlots > 0 && (referenceModes.includes('first_frame') || referenceModes.includes('video_ref') || referenceModes.includes('last_frame') || supportsFull);
  const supportsMulti = supportsFull && imageSlots > 0;
  const options = [];

  if (supportsFull || (!supportsFirstLast && !supportsMulti)) {
    options.push({ key: 'all', label: '全能参考' });
  }
  if (supportsFirstLast) {
    options.push({ key: 'first-last', label: '首尾帧' });
  }
  if (supportsMulti) {
    options.push({ key: 'multi', label: '多图参考' });
  }

  return {
    options,
    supportsImageInputs: imageSlots > 0,
    supportsVideoInputs: Boolean(capabilities.supportsReferenceVideo) && videoSlots > 0,
    supportsAudioInputs: Boolean(capabilities.supportsReferenceAudio) && audioSlots > 0,
    supportsLastFrame: supportsFirstLast,
  };
}

function emptyProjectAssetGroups() {
  return {
    chars: [],
    scenes: [],
    props: [],
    storyboard_img: [],
    storyboard_video: [],
    audio: [],
    final: [],
  };
}

function emptyCreativeAssetGroups() {
  return {
    images: [],
    videos: [],
    dubbing: [],
  };
}

// ─── 集数选择器（面包屑下拉）─────────────────────────────────────────────────

const EPISODE_ITEM_H = 36;
const EPISODE_MAX_VISIBLE = 10;

function EpisodeSelector({ episodes, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const rootRef = useRef(null);
  const measureRef = useRef(null);
  const [selectorWidth, setSelectorWidth] = useState(null);

  // measure the longest episode name to fix the selector width
  useEffect(() => {
    if (!measureRef.current) return;
    setSelectorWidth(measureRef.current.scrollWidth + 1);
  }, [episodes]);

  useEffect(() => {
    if (!open) return;
    function onDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const dropdownMaxH = EPISODE_ITEM_H * EPISODE_MAX_VISIBLE + 8;
  const longestEp = episodes.reduce((longest, episode) => {
    const label = getEpisodeLabel(episode);
    return label.length > longest.length ? label : longest;
  }, '');
  const currentLabel =
    getEpisodeLabel(episodes.find((episode) => getEpisodeValue(episode) === value)) ||
    getEpisodeLabel(episodes[0]) ||
    '';

  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      {/* hidden span to measure longest text width */}
      <span
        ref={measureRef}
        aria-hidden="true"
        style={{
          position: 'absolute', visibility: 'hidden', pointerEvents: 'none', whiteSpace: 'nowrap',
          fontFamily: FONT_MEDIUM, fontSize: '14px', fontWeight: 500, lineHeight: '20px',
          padding: '0 6px',
        }}
      >{longestEp}</span>
      {open ? (
        <div
          className="flex items-center gap-[6px] h-[28px] pl-[10px] pr-[6px] rounded-[6px] cursor-pointer border border-solid bg-input-bg-normal border-input-border-focus [outline:1px_solid_var(--color-stroke-outline)]"
          style={{ boxShadow: '0px 0px 10px var(--color-glow)', width: selectorWidth ? `${selectorWidth + 32}px` : undefined }}
          onClick={() => setOpen(false)}
        >
          <span className="flex-1 text-input-text-content text-font-size-14 truncate" style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, lineHeight: '20px' }}>
            {currentLabel}
          </span>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
            <path d="M10.5 5.833L7 9.333L3.5 5.833H10.5Z" fill="#FFFFFF99" stroke="#FFFFFF99" strokeWidth="1.167" strokeLinejoin="round" />
          </svg>
        </div>
      ) : (
        <div
          className="flex items-center rounded-[6px] cursor-pointer"
          style={{ height: '28px', padding: '0 6px', width: selectorWidth ? `${selectorWidth}px` : undefined, backgroundColor: hovered ? '#FFFFFF0F' : 'transparent', transition: 'background-color 0.12s' }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onClick={() => setOpen(true)}
        >
          <span style={{ fontFamily: FONT_MEDIUM, fontSize: '14px', lineHeight: '20px', color: '#FFFFFFD9', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {currentLabel}
          </span>
        </div>
      )}
      {open && (
        <div
          className="flex flex-col rounded-medium bg-select-bg border border-select-border absolute z-50"
          style={{ top: 'calc(100% + 4px)', left: 0, width: selectorWidth ? `${selectorWidth + 32}px` : undefined, minWidth: '100%', padding: '4px', boxShadow: '0px 4px 16px var(--color-select-shadow)', maxHeight: `${dropdownMaxH}px`, overflowY: episodes.length > EPISODE_MAX_VISIBLE ? 'auto' : 'visible' }}
        >
          {episodes.map((ep, i) => {
            const label = getEpisodeLabel(ep);
            const episodeValue = getEpisodeValue(ep);
            const isActive = episodeValue === value;
            const isHov = hoveredIdx === i;
            return (
              <div
                key={episodeValue || label || i}
                className="flex items-center px-[12px] rounded-[6px] shrink-0"
                style={{ height: `${EPISODE_ITEM_H}px`, cursor: 'pointer', backgroundColor: isActive ? 'var(--color-select-item-bg-active)' : isHov ? 'var(--color-select-item-bg-hover)' : 'transparent', color: isActive || isHov ? 'var(--color-select-item-text-hover)' : 'var(--color-select-item-text-normal)' }}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => { onChange(episodeValue); setOpen(false); setHovered(false); }}
              >
                <span className="text-font-size-14 font-font-weight-regular" style={{ fontFamily: FONT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block', width: '100%' }}>{label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── 工具栏按钮 ───────────────────────────────────────────────────────────────

function SpinnerIcon({ color = '#FFFFFF' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0, animation: 'spin 0.8s linear infinite' }}>
      <circle cx="7" cy="7" r="5.5" stroke={color} strokeOpacity="0.25" strokeWidth="1.5" />
      <path d="M7 1.5A5.5 5.5 0 0 1 12.5 7" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function GhostBtn({ icon, children, onClick, disabled, loading }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '36px',
        flexShrink: 0,
        borderRadius: '8px',
        padding: '1px',
        boxShadow: 'rgba(0,0,0,0.40) 3px 3px 8px',
        backgroundImage:
          'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 30%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF14, #FFFFFF14)',
        outline: '1px solid #00000080',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'opacity 0.12s',
      }}
      onClick={disabled ? undefined : onClick}
      onMouseEnter={() => !disabled && setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => !disabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flex: 1,
          borderRadius: '7px',
          paddingInline: '15px',
          gap: '4px',
          backgroundColor: pressed ? '#1a1a1a' : hov ? '#1e1e1e' : '#161616',
          transition: 'background-color 0.10s',
        }}
      >
        {loading ? <SpinnerIcon color="#FFFFFF" /> : (icon && <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}>{icon}</span>)}
        <span style={{ fontSize: '14px', lineHeight: '18px', color: '#FFFFFF', whiteSpace: 'nowrap', fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif' }}>
          {children}
        </span>
      </div>
    </div>
  );
}

function PrimaryBtn({ icon, children, onClick, disabled, loading }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        height: '36px',
        flexShrink: 0,
        borderRadius: '8px',
        paddingInline: '16px',
        gap: '4px',
        backgroundColor: pressed ? '#28b0cc' : hov ? '#32cde8' : '#2DC3E1',
        backgroundImage: 'linear-gradient(in oklab 107.5deg, oklab(84.6% -0.114 0.031 / 30%) 8.14%, oklab(84.6% -0.114 0.031 / 0%) 54.48%)',
        backgroundOrigin: 'border-box',
        border: '1px solid #FFFFFF33',
        outline: '1px solid #00000080',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'background-color 0.10s, opacity 0.12s',
      }}
      onClick={disabled ? undefined : onClick}
      onMouseEnter={() => !disabled && setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => !disabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
    >
      {loading ? <SpinnerIcon color="#090909" /> : (icon && <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}>{icon}</span>)}
      <span style={{ fontSize: '14px', lineHeight: '18px', color: '#090909', fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif' }}>
        {children}
      </span>
    </div>
  );
}

// ─── 弹窗通用背景 ─────────────────────────────────────────────────────────────

function ModalOverlay({ onClose, children }) {
  return createPortal(
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0.60)',
        backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
      }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {children}
    </div>,
    document.body
  );
}

// 弹窗内小按钮
function ModalGhostBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', height: '36px', flexShrink: 0,
        borderRadius: '8px', paddingInline: '16px', gap: '4px',
        boxShadow: 'rgba(0,0,0,0.40) 3px 3px 8px',
        backgroundColor: pressed ? '#1a1a1a' : hov ? '#1e1e1e' : '#161616',
        border: '1px solid rgba(255,255,255,0.05)',
        outline: '1px solid #00000080',
        cursor: 'pointer',
        transition: 'background-color 0.10s',
      }}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
    >
      <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', whiteSpace: 'nowrap', fontFamily: FONT }}>
        {children}
      </span>
    </div>
  );
}

function ModalPrimaryBtn({ children, onClick, disabled = false }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', height: '36px', flexShrink: 0,
        borderRadius: '8px', paddingInline: '16px', gap: '4px',
        backgroundColor: disabled ? '#FFFFFF14' : pressed ? '#28b0cc' : hov ? '#32cde8' : '#2DC3E1',
        backgroundImage: 'linear-gradient(in oklab 107.5deg, oklab(84.6% -0.114 0.031 / 30%) 8.14%, oklab(84.6% -0.114 0.031 / 0%) 54.48%)',
        backgroundOrigin: 'border-box',
        border: '1px solid #FFFFFF33',
        outline: '1px solid #00000080',
        cursor: disabled ? 'default' : 'pointer',
        transition: 'background-color 0.10s',
        opacity: disabled ? 0.5 : 1,
      }}
      onClick={disabled ? undefined : onClick}
      onMouseEnter={() => { if (!disabled) setHov(true); }}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => { if (!disabled) setPressed(false); }}
    >
      <span style={{ fontSize: '14px', lineHeight: '18px', color: '#090909', fontFamily: FONT_MEDIUM, fontWeight: 500, whiteSpace: 'nowrap' }}>
        {children}
      </span>
    </div>
  );
}

// 弹窗内 Select 行
function ModalSelect({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const [hov, setHov] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    function onDown(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
      <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>{label}</span>
      <div ref={ref} style={{ position: 'relative' }}>
        <div
          style={{
            display: 'flex', alignItems: 'center', height: '36px', width: '100%',
            borderRadius: '8px', paddingInline: '12px', gap: '8px', flexShrink: 0,
            backgroundColor: hov ? '#222323' : '#1D1E1E',
            border: open ? '1px solid rgba(255,255,255,0.20)' : '1px solid rgba(255,255,255,0.08)',
            outline: '1px solid #00000080',
            cursor: 'pointer',
            transition: 'background-color 0.10s, border-color 0.10s',
            boxSizing: 'border-box',
          }}
          onClick={() => setOpen((v) => !v)}
          onMouseEnter={() => setHov(true)}
          onMouseLeave={() => setHov(false)}
        >
          <span style={{ flex: 1, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF', fontFamily: FONT }}>{getOptionLabel(options.find((opt) => getOptionValue(opt) === value) ?? value)}</span>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>
            <path d="M12 6.333L8 10.333L4 6.333H12Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="1.333" strokeLinejoin="round" />
          </svg>
        </div>
        {open && (
          <div style={{
            position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
            backgroundColor: '#1D1E1E', border: '1px solid rgba(255,255,255,0.10)',
            borderRadius: '8px', padding: '4px', zIndex: 10,
            boxShadow: '0 4px 16px rgba(0,0,0,0.40)',
          }}>
            {options.map((opt, index) => (
              <ModalSelectItem key={getOptionValue(opt) || index} label={getOptionLabel(opt)} active={getOptionValue(opt) === value} onSelect={() => { onChange(getOptionValue(opt)); setOpen(false); }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ModalSelectItem({ label, active, onSelect }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', height: '36px', paddingInline: '12px',
        borderRadius: '6px', cursor: 'pointer',
        backgroundColor: active ? 'rgba(255,255,255,0.08)' : hov ? 'rgba(255,255,255,0.05)' : 'transparent',
        color: active || hov ? '#FFFFFF' : 'rgba(255,255,255,0.60)',
        fontSize: '14px', lineHeight: '18px', fontFamily: FONT,
        transition: 'background-color 0.08s',
      }}
      onClick={onSelect}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
    >
      {label}
    </div>
  );
}

// ModalToggle → 统一使用共享 Toggle 组件
const ModalToggle = Toggle;

// ─── 批量生成分镜图弹窗 ───────────────────────────────────────────────────────

function BatchImageModal({ shotCount, onClose, onConfirm }) {
  const [model, setModel] = useState('');
  const [modelOptions, setModelOptions] = useState([]);
  const [resolution, setResolution] = useState('');
  const [count, setCount] = useState('1');
  useEffect(() => {
    apiGetModels('image').then((list) => {
      setModelOptions(list);
      setModel((prev) => (list.some((item) => getOptionValue(item) === prev) ? prev : getOptionValue(list[0]) || ''));
    });
  }, []);
  const currentImageModel = useMemo(
    () => modelOptions.find((item) => getOptionValue(item) === model) || null,
    [modelOptions, model],
  );
  const imageSelection = useMemo(
    () => resolveImageSelection(currentImageModel, {
      ratio: '',
      resolution,
      count,
      referenceCount: 0,
    }),
    [count, currentImageModel, resolution],
  );

  useEffect(() => {
    const nextCount = imageSelection.nextCount || imageSelection.allowedCounts[0] || '1';
    if (nextCount !== count) {
      setCount(nextCount);
    }
  }, [count, imageSelection.allowedCounts, imageSelection.nextCount]);

  function handleModelChange(nextModel) {
    if (nextModel === model) return;
    const nextModelOption = modelOptions.find((item) => getOptionValue(item) === nextModel);
    if (!nextModelOption) {
      setModel(nextModel);
      return;
    }
    const resolved = resolveImageSelection(nextModelOption, {
      ratio: '',
      resolution,
      count,
      referenceCount: 0,
    });
    if (resolved.changed) {
      const confirmed = window.confirm(
        buildImageCapabilityCorrectionMessage(
          getOptionLabel(nextModelOption),
          { ratio: '', resolution, count },
          resolved,
          resolved.reasons,
        ),
      );
      if (!confirmed) return;
      setResolution(resolved.nextResolution || '');
      setCount(resolved.nextCount || count);
    }
    setModel(nextModel);
  }
  const canConfirm = Boolean(model && resolution && count && imageSelection.allowedCounts.length);
  return (
    <ModalOverlay onClose={onClose}>
      <div style={{
        display: 'flex', flexDirection: 'column', width: '400px',
        backgroundColor: '#161616', borderRadius: '16px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.60)',
      }}>
        {/* 头部 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', justifyContent: 'space-between', padding: '16px 24px' }}>
          <span style={{ flex: 1, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF', fontFamily: FONT_MEDIUM, fontWeight: 500 }}>批量生成分镜图</span>
          <ModalCloseBtn onClick={onClose} />
        </div>
        {/* 内容 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '8px 24px' }}>
          <div style={{ display: 'flex', gap: '8px', alignSelf: 'stretch', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT, flexShrink: 0 }}>待生成的分镜图数量</span>
            <span style={{ fontSize: '14px', lineHeight: '18px', color: '#FFFFFF', fontFamily: FONT, flexShrink: 0 }}>{shotCount}个</span>
          </div>
          <ModalSelect label="选择模型" value={model} options={modelOptions} onChange={handleModelChange} />
          <ModalSelect label="分辨率" value={resolution} options={imageSelection.allowedResolutions} onChange={setResolution} />
          <ModalSelect label="每个分镜生成数量" value={count} options={imageSelection.allowedCounts} onChange={setCount} />
        </div>
        {/* 底部 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '16px', padding: '16px 24px' }}>
          <ModalGhostBtn onClick={onClose}>取消</ModalGhostBtn>
          <ModalPrimaryBtn disabled={!canConfirm} onClick={() => { onConfirm({ model, resolution, count: Number(count) }); onClose(); }}>开始生成</ModalPrimaryBtn>
        </div>
      </div>
    </ModalOverlay>
  );
}

// ─── 批量生成分镜视频弹窗 ─────────────────────────────────────────────────────

function BatchVideoModal({ shotCount, onClose, onConfirm }) {
  const [model, setModel] = useState('');
  const [modelOptions, setModelOptions] = useState([]);
  const [quality, setQuality] = useState('');
  const [sound, setSound] = useState(true);
  useEffect(() => {
    apiGetModels('video').then((list) => {
      setModelOptions(list);
      setModel((prev) => (list.some((item) => getOptionValue(item) === prev) ? prev : getOptionValue(list[0]) || ''));
    });
  }, []);
  const canConfirm = Boolean(model && quality);
  return (
    <ModalOverlay onClose={onClose}>
      <div style={{
        display: 'flex', flexDirection: 'column', width: '400px',
        backgroundColor: '#161616', borderRadius: '16px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.60)',
      }}>
        {/* 头部 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', justifyContent: 'space-between', padding: '16px 24px' }}>
          <span style={{ flex: 1, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF', fontFamily: FONT_MEDIUM, fontWeight: 500 }}>批量生成分镜视频</span>
          <ModalCloseBtn onClick={onClose} />
        </div>
        {/* 内容 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '8px 24px' }}>
          <div style={{ display: 'flex', gap: '8px', alignSelf: 'stretch', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT, flexShrink: 0 }}>待生成的分镜视频数量</span>
            <span style={{ fontSize: '14px', lineHeight: '18px', color: '#FFFFFF', fontFamily: FONT, flexShrink: 0 }}>{shotCount}个</span>
          </div>
          <ModalSelect label="选择模型" value={model} options={modelOptions} onChange={setModel} />
          {/* 时长（只读） */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
            <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>时长</span>
            <div style={{
              display: 'flex', alignItems: 'center', height: '36px', width: '100%',
              borderRadius: '8px', paddingInline: '12px', gap: '8px',
              backgroundColor: '#131313', outline: '1px solid #00000080',
              boxSizing: 'border-box',
            }}>
              <span style={{ flex: 1, fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.40)', fontFamily: FONT }}>自动匹配</span>
            </div>
          </div>
          <ModalSelect label="清晰度" value={quality} options={['720P', '1080P', '4K']} onChange={setQuality} />
          {/* 音效 toggle */}
          <div style={{ display: 'flex', gap: '8px', alignSelf: 'stretch', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT, flexShrink: 0 }}>音效</span>
            <ModalToggle value={sound} onChange={setSound} />
          </div>
        </div>
        {/* 底部 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '16px', padding: '16px 24px' }}>
          <ModalGhostBtn onClick={onClose}>取消</ModalGhostBtn>
          <ModalPrimaryBtn disabled={!canConfirm} onClick={() => { onConfirm({ model, quality, sound }); onClose(); }}>开始生成</ModalPrimaryBtn>
        </div>
      </div>
    </ModalOverlay>
  );
}

function ModalCloseBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      style={{
        width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: '6px', cursor: 'pointer', flexShrink: 0,
        backgroundColor: hov ? 'rgba(255,255,255,0.08)' : 'transparent',
        transition: 'background-color 0.10s',
      }}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path d="M2.667 2.667L13.333 13.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M2.667 13.333L13.333 2.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

// ─── 图片列表辅助组件 ─────────────────────────────────────────────────────────

function ImgCheckbox({ checked, onChange }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      className={`flex items-center cursor-pointer border border-solid rounded-sm [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 relative shrink-0 ${checked ? 'bg-checkbox-bg-active border-checkbox-border-active' : hovered ? 'bg-checkbox-bg-hover border-checkbox-border-normal' : 'bg-checkbox-bg-normal border-checkbox-border-normal'}`}
      style={{ width: '14px', height: '14px', padding: '2px', boxSizing: 'border-box' }}
      onClick={onChange}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {checked && (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ position: 'absolute', left: '50%', top: '50%', translate: '-50% -50%' }}>
          <path d="M3.333 8L6.667 11.333L13.333 4.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}

function ImgIconBtn({ children, onClick }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setHovered(true)}
      style={{
        width: '28px', height: '28px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0,
        background: pressed ? 'rgba(255,255,255,0.18)' : hovered ? 'rgba(255,255,255,0.12)' : 'transparent',
        transition: 'background 100ms',
      }}
    >
      {children}
    </div>
  );
}

function ImgUploadBtn({ label, onClick }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setHovered(true)}
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px', padding: '0 6px', borderRadius: '6px', cursor: 'pointer',
        background: pressed ? '#222222' : hovered ? '#1A1A1A' : '#161616',
        border: `1px solid ${hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}`,
        outline: '1px solid #00000080',
        transition: 'background 100ms, border-color 100ms',
      }}
    >
      <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: hovered ? 'rgba(255,255,255,0.8)' : '#FFFFFF66' }}>{label}</span>
    </div>
  );
}

// 上传占位卡
function ImgUploadCard({ onUpload, assetPickerProps = {} }) {
  const [hovered, setHovered] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const fileInputRef = useRef(null);
  return (
    <>
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          height: '144px', borderRadius: '6px', flexShrink: 0,
          border: `1px dashed ${hovered ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.08)'}`,
          background: hovered ? '#222222' : '#1D1E1E',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
          transition: 'background 120ms, border-color 120ms',
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => { if (e.target.files?.[0]) onUpload?.(e.target.files[0]); e.target.value = ''; }}
        />
        <ImgUploadBtn label="本地上传" onClick={() => fileInputRef.current?.click()} />
        <ImgUploadBtn label="从资产库选择" onClick={() => setAssetPickerOpen(true)} />
      </div>
      <AssetPickerModal
        accept="image"
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        onConfirm={(assets) => {
          const picked = assetToMedia(assets?.[0]);
          if (picked) onUpload?.(picked);
        }}
        {...assetPickerProps}
      />
    </>
  );
}

// 已生成图片卡
function ImgItem({ settled, imageUrl, onView, onSettledChange }) {
  const [hovered, setHovered] = useState(false);
  const borderColor = settled ? '#2DC3E1' : hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)';
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onSettledChange?.(!settled)}
      style={{
        height: '144px', borderRadius: '6px', flexShrink: 0,
        border: `1px solid ${borderColor}`,
        background: '#FFFFFF14', overflow: 'clip', position: 'relative', cursor: 'pointer',
        transition: 'border-color 120ms',
      }}
    >
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {imageUrl
          ? <img src={imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <SpinnerIcon color="rgba(255,255,255,0.30)" />
        }
      </div>
      {/* 顶部定稿 checkbox */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, padding: '8px 10px', backgroundImage: 'linear-gradient(in oklab 180deg, oklab(0% 0 0 / 60%) 0%, oklab(0% 0 0 / 0%) 100%)', display: 'flex', alignItems: 'center', gap: '4px' }}>
        <ImgCheckbox checked={settled} onChange={(e) => { e.stopPropagation(); onSettledChange?.(!settled); }} />
        <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: settled ? '#2DC3E1' : '#FFFFFF66' }}>定稿</span>
      </div>
      {/* 底部悬停按钮 */}
      {hovered && (
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '6px 8px', backgroundImage: 'linear-gradient(in oklab 0deg, oklab(0% 0 0 / 60%) 0%, oklab(0% 0 0 / 0%) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
          <ImgIconBtn onClick={(e) => { e.stopPropagation(); onView?.(imageUrl); }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M5.333 2H2.667C2.298 2 2 2.298 2 2.667V5.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.333 14H2.667C2.298 14 2 13.701 2 13.333V10.667" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M10.667 14H13.333C13.701 14 14 13.701 14 13.333V10.667" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M10.667 2H13.333C13.701 2 14 2.298 14 2.667V5.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </ImgIconBtn>
          <ImgIconBtn onClick={(e) => e.stopPropagation()}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 2.667V10" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.333 7.333L8 10L10.667 7.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2.667 12H13.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </ImgIconBtn>
        </div>
      )}
    </div>
  );
}

// ─── 面板表单内 Select ────────────────────────────────────────────────────────

function PanelSelect({ label, value, options, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [hov, setHov] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    function onDown(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [open]);
  const borderColor = open ? 'rgba(45,195,225,0.60)' : hov ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.08)';
  const outlineColor = open ? 'rgba(45,195,225,0.12)' : '#00000080';
  const outlineWidth = open ? '3px' : '1px';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
      {label && <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>{label}</span>}
      <div ref={ref} style={{ position: 'relative' }}>
        <div
          style={{
            display: 'flex', alignItems: 'center', height: '36px', width: '100%',
            borderRadius: '8px', paddingInline: '12px', gap: '8px', flexShrink: 0,
            backgroundColor: disabled ? '#131313' : hov ? '#222323' : '#1D1E1E',
            border: `1px solid ${disabled ? 'rgba(255,255,255,0.06)' : borderColor}`,
            outline: `${outlineWidth} solid ${disabled ? '#00000080' : outlineColor}`,
            cursor: disabled ? 'not-allowed' : 'pointer',
            transition: 'background-color 0.10s, border-color 0.10s',
            boxSizing: 'border-box',
            opacity: disabled ? 0.5 : 1,
          }}
          onClick={() => { if (!disabled) setOpen((v) => !v); }}
          onMouseEnter={() => { if (!disabled) setHov(true); }}
          onMouseLeave={() => setHov(false)}
        >
          <span style={{ flex: 1, fontSize: '14px', lineHeight: '18px', color: disabled ? 'rgba(255,255,255,0.40)' : '#FFFFFF', fontFamily: FONT }}>{getOptionLabel(options.find((opt) => getOptionValue(opt) === value) ?? value)}</span>
          {!disabled && (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>
              <path d="M12 6.333L8 10.333L4 6.333H12Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="1.333" strokeLinejoin="round" />
            </svg>
          )}
        </div>
        {open && (
          <div style={{
            position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
            backgroundColor: '#1D1E1E', border: '1px solid rgba(255,255,255,0.10)',
            borderRadius: '8px', padding: '4px', zIndex: 10,
            boxShadow: '0 4px 16px rgba(0,0,0,0.40)',
          }}>
            {options.map((opt, index) => (
              <ModalSelectItem key={getOptionValue(opt) || index} label={getOptionLabel(opt)} active={getOptionValue(opt) === value} onSelect={() => { onChange(getOptionValue(opt)); setOpen(false); }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── 首尾帧专用上传区（含快捷按钮）────────────────────────────────────────────────

function FrameUploadSlot({
  label,
  media,
  onUpload,
  onRemove,
  shortcutLabel,
  shortcutImage,
  shortcutTooltip,
  assetPickerProps = {},
}) {
  const fileRef = useRef(null);
  const [hov, setHov] = useState(false);
  const [btn1Hov, setBtn1Hov] = useState(false);
  const [btn1Pressed, setBtn1Pressed] = useState(false);
  const [btn2Hov, setBtn2Hov] = useState(false);
  const [btn2Pressed, setBtn2Pressed] = useState(false);
  const [btn3Hov, setBtn3Hov] = useState(false);
  const [btn3Pressed, setBtn3Pressed] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);

  function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onUpload?.({ id: url, url, name: file.name, type: file.type });
    e.target.value = '';
  }

  function handleShortcut() {
    if (!shortcutImage) return;
    onUpload?.(shortcutImage);
  }

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
        {label && <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>{label}</span>}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />
          {media ? (
            <div style={{ position: 'relative', width: '120px', height: '120px', borderRadius: '6px', overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.12)' }}>
              <img src={media.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div
                onClick={onRemove}
                style={{ position: 'absolute', top: '4px', right: '4px', width: '18px', height: '18px', borderRadius: '4px', backgroundColor: 'rgba(0,0,0,0.70)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 2L8 8M8 2L2 8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round"/></svg>
              </div>
            </div>
          ) : (
            <div
              onMouseEnter={() => setHov(true)}
              onMouseLeave={() => setHov(false)}
              style={{
                width: '120px', height: '120px', borderRadius: '6px', flexShrink: 0,
                border: `1px dashed ${hov ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.08)'}`,
                backgroundColor: '#1D1E1E',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                transition: 'border-color 0.12s',
              }}
            >
              <div
                onClick={() => fileRef.current?.click()}
                onMouseEnter={() => setBtn1Hov(true)}
                onMouseLeave={() => { setBtn1Hov(false); setBtn1Pressed(false); }}
                onMouseDown={() => setBtn1Pressed(true)}
                onMouseUp={() => setBtn1Pressed(false)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px', paddingInline: '6px', borderRadius: '6px',
                  backgroundColor: btn1Pressed ? '#1a1a1a' : btn1Hov ? '#222323' : '#161616',
                  border: '1px solid rgba(255,255,255,0.08)', outline: '1px solid #00000080',
                  cursor: 'pointer', fontSize: '12px', color: btn1Hov ? 'rgba(255,255,255,0.70)' : 'rgba(255,255,255,0.40)',
                  fontFamily: FONT, whiteSpace: 'nowrap', transition: 'background-color 0.10s, color 0.10s',
                }}
              >
                本地上传
              </div>
              <div
                onClick={() => setAssetPickerOpen(true)}
                onMouseEnter={() => setBtn2Hov(true)}
                onMouseLeave={() => { setBtn2Hov(false); setBtn2Pressed(false); }}
                onMouseDown={() => setBtn2Pressed(true)}
                onMouseUp={() => setBtn2Pressed(false)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px', paddingInline: '6px', borderRadius: '6px',
                  backgroundColor: btn2Pressed ? '#1a1a1a' : btn2Hov ? '#222323' : '#161616',
                  border: '1px solid rgba(255,255,255,0.08)', outline: '1px solid #00000080',
                  cursor: 'pointer', fontSize: '12px', color: btn2Hov ? 'rgba(255,255,255,0.70)' : 'rgba(255,255,255,0.40)',
                  fontFamily: FONT, whiteSpace: 'nowrap', transition: 'background-color 0.10s, color 0.10s',
                }}
              >
                从资产库选择
              </div>
            </div>
          )}
          {/* 快捷按钮：使用当前/下一分镜图 */}
          {!media && (
            <div style={{ position: 'relative' }}>
              <div
                onClick={shortcutImage ? handleShortcut : undefined}
                onMouseEnter={() => setBtn3Hov(true)}
                onMouseLeave={() => { setBtn3Hov(false); setBtn3Pressed(false); }}
                onMouseDown={() => shortcutImage ? setBtn3Pressed(true) : undefined}
                onMouseUp={() => setBtn3Pressed(false)}
                style={{
                  width: '120px', height: '120px', borderRadius: '6px', flexShrink: 0,
                  border: `1px dashed ${btn3Hov && shortcutImage ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.08)'}`,
                  backgroundColor: '#1D1E1E',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  cursor: shortcutImage ? 'pointer' : 'default',
                  transition: 'border-color 0.12s',
                  padding: '8px',
                }}
              >
                {shortcutImage ? (
                  <>
                    <div style={{ width: '72px', height: '40px', borderRadius: '4px', overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.12)', opacity: btn3Hov ? 1 : 0.6, transition: 'opacity 0.12s' }}>
                      <img src={shortcutImage.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                    <span style={{ fontSize: '12px', lineHeight: '16px', color: 'rgba(255,255,255,0.40)', fontFamily: FONT, textAlign: 'center' }}>{shortcutLabel}</span>
                  </>
                ) : (
                  <>
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                      <rect x="2" y="4" width="16" height="12" rx="2" stroke="rgba(255,255,255,0.15)" strokeWidth="1.2"/>
                      <circle cx="7" cy="8.5" r="1.5" stroke="rgba(255,255,255,0.15)" strokeWidth="1.2"/>
                      <path d="M2 13l4-3 3 2.5 3-4 4 4.5" stroke="rgba(255,255,255,0.15)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    <span style={{ fontSize: '11px', lineHeight: '14px', color: 'rgba(255,255,255,0.20)', fontFamily: FONT, textAlign: 'center' }}>{shortcutLabel}</span>
                  </>
                )}
              </div>
              {/* tooltip：无分镜图时悬停提示 */}
              {!shortcutImage && shortcutTooltip && btn3Hov && (
                <div style={{
                  position: 'absolute', bottom: 'calc(100% + 6px)', left: '50%', transform: 'translateX(-50%)',
                  backgroundColor: '#2A2B2B', border: '1px solid rgba(255,255,255,0.10)', borderRadius: '6px',
                  padding: '6px 10px', whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 9999,
                  fontSize: '12px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.40)',
                }}>
                  {shortcutTooltip}
                  {/* 小三角 */}
                  <div style={{
                    position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)',
                    width: 0, height: 0,
                    borderLeft: '5px solid transparent', borderRight: '5px solid transparent',
                    borderTop: '5px solid #2A2B2B',
                  }} />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <AssetPickerModal
        accept="image"
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        onConfirm={(assets) => {
          const picked = assetToMedia(assets?.[0]);
          if (picked) onUpload?.(picked);
        }}
        {...assetPickerProps}
      />
    </>
  );
}

// ─── 面板上传区（虚线框）────────────────────────────────────────────────────────

function PanelUploadSlot({ label, onUpload, media, onRemove, accept = 'image/*', assetPickerProps = {} }) {
  const fileRef = useRef(null);
  const [hov, setHov] = useState(false);
  const [btn1Hov, setBtn1Hov] = useState(false);
  const [btn1Pressed, setBtn1Pressed] = useState(false);
  const [btn2Hov, setBtn2Hov] = useState(false);
  const [btn2Pressed, setBtn2Pressed] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onUpload?.({ id: url, url, name: file.name, type: file.type });
    e.target.value = '';
  }
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
        {label && <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>{label}</span>}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <input ref={fileRef} type="file" accept={accept} style={{ display: 'none' }} onChange={handleFile} />
          {media ? (
            <div style={{ position: 'relative', width: '120px', height: '120px', borderRadius: '6px', overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.12)' }}>
              {media.type?.startsWith('video') ? (
                <video src={media.url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline />
              ) : media.type?.startsWith('audio') ? (
                <div style={{ width: '100%', height: '100%', backgroundColor: '#1D1E1E', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M9 18V5l12-2v13" stroke="rgba(255,255,255,0.50)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><circle cx="6" cy="18" r="3" stroke="rgba(255,255,255,0.50)" strokeWidth="1.5"/><circle cx="18" cy="16" r="3" stroke="rgba(255,255,255,0.50)" strokeWidth="1.5"/></svg>
                  <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.40)', fontFamily: FONT, maxWidth: '100px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingInline: '4px' }}>{media.name}</span>
                </div>
              ) : (
                <img src={media.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              )}
              <div
                onClick={onRemove}
                style={{ position: 'absolute', top: '4px', right: '4px', width: '18px', height: '18px', borderRadius: '4px', backgroundColor: 'rgba(0,0,0,0.70)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 2L8 8M8 2L2 8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round"/></svg>
              </div>
            </div>
          ) : (
            <div
              onMouseEnter={() => setHov(true)}
              onMouseLeave={() => setHov(false)}
              style={{
                width: '120px', height: '120px', borderRadius: '6px', flexShrink: 0,
                border: `1px dashed ${hov ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.08)'}`,
                backgroundColor: '#1D1E1E',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                transition: 'border-color 0.12s',
              }}
            >
              <div
                onClick={() => fileRef.current?.click()}
                onMouseEnter={() => setBtn1Hov(true)}
                onMouseLeave={() => { setBtn1Hov(false); setBtn1Pressed(false); }}
                onMouseDown={() => setBtn1Pressed(true)}
                onMouseUp={() => setBtn1Pressed(false)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px', paddingInline: '6px', borderRadius: '6px',
                  backgroundColor: btn1Pressed ? '#1a1a1a' : btn1Hov ? '#222323' : '#161616',
                  border: '1px solid rgba(255,255,255,0.08)', outline: '1px solid #00000080',
                  cursor: 'pointer', fontSize: '12px', color: btn1Hov ? 'rgba(255,255,255,0.70)' : 'rgba(255,255,255,0.40)',
                  fontFamily: FONT, whiteSpace: 'nowrap', transition: 'background-color 0.10s, color 0.10s',
                }}
              >
                本地上传
              </div>
              <div
                onClick={() => setAssetPickerOpen(true)}
                onMouseEnter={() => setBtn2Hov(true)}
                onMouseLeave={() => { setBtn2Hov(false); setBtn2Pressed(false); }}
                onMouseDown={() => setBtn2Pressed(true)}
                onMouseUp={() => setBtn2Pressed(false)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', height: '24px', paddingInline: '6px', borderRadius: '6px',
                  backgroundColor: btn2Pressed ? '#1a1a1a' : btn2Hov ? '#222323' : '#161616',
                  border: '1px solid rgba(255,255,255,0.08)', outline: '1px solid #00000080',
                  cursor: 'pointer', fontSize: '12px', color: btn2Hov ? 'rgba(255,255,255,0.70)' : 'rgba(255,255,255,0.40)',
                  fontFamily: FONT, whiteSpace: 'nowrap', transition: 'background-color 0.10s, color 0.10s',
                }}
              >
                从资产库选择
              </div>
            </div>
          )}
        </div>
      </div>
      <AssetPickerModal
        accept={accept.startsWith('video') ? 'video' : accept.startsWith('image') ? 'image' : accept.startsWith('audio') ? 'audio' : 'all'}
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        onConfirm={(assets) => {
          const picked = assetToMedia(assets?.[0]);
          if (picked) onUpload?.(picked);
        }}
        {...assetPickerProps}
      />
    </>
  );
}

// ─── 面板内提示词输入框 ────────────────────────────────────────────────────────

const MAX_PROMPT_LEN = 300;

// ── DOM helpers for atomic mention editing ────────────────────────────────────

function buildMentionPattern(allItems) {
  const names = [...new Set(allItems.map((s) => s.name).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (names.length === 0) return null;
  return new RegExp(
    `@(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
    'g'
  );
}

function parseSegments(text, allItems, metaOverrides = {}) {
  const pattern = buildMentionPattern(allItems);
  if (!pattern) return [{ kind: 'text', text }];
  const segments = [];
  let last = 0;
  let m;
  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) segments.push({ kind: 'text', text: text.slice(last, m.index) });
    const item = allItems.find((s) => s.name === m[1]);
    const override = metaOverrides[m[1]] || {};
    segments.push({
      kind: 'mention',
      name: m[1],
      type: override.type ?? item?._type ?? 'char',
      meta: {
        assetId: override.assetId ?? item?.assetId ?? undefined,
        assetType: override.assetType ?? item?.assetType ?? item?._type ?? undefined,
        assetName: override.assetName ?? item?.assetName ?? item?.name ?? undefined,
      },
      start: m.index,
      end: m.index + m[0].length,
    });
    last = m.index + m[0].length;
  }
  if (last < text.length) segments.push({ kind: 'text', text: text.slice(last) });
  return segments;
}

function serializeEditor(el) {
  let out = '';
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.dataset?.mention) out += `@${node.dataset.mention}`;
      else if (node.tagName === 'BR') out += '\n';
      else out += node.textContent;
    }
  }
  return out;
}

function rebuildEditorDOM(el, text, allItems, metaOverrides = {}) {
  const segs = parseSegments(text, allItems, metaOverrides);
  el.innerHTML = '';
  for (const seg of segs) {
    if (seg.kind === 'text') {
      if (seg.text) el.appendChild(document.createTextNode(seg.text));
    } else {
      const override = metaOverrides[seg.name] || {};
      const type = override.type ?? seg.type;
      const color = SUBJECT_TYPE_COLOR[type] ?? '#E2E24B';
      const span = document.createElement('span');
      span.dataset.mention = seg.name;
      span.dataset.mentionType = type;
      if (override.assetId ?? seg.meta?.assetId) span.dataset.mentionAssetId = override.assetId ?? seg.meta?.assetId;
      if (override.assetType ?? seg.meta?.assetType) span.dataset.mentionAssetType = override.assetType ?? seg.meta?.assetType;
      if (override.assetName ?? seg.meta?.assetName) span.dataset.mentionAssetName = override.assetName ?? seg.meta?.assetName;
      span.contentEditable = 'false';
      span.textContent = `@${seg.name}`;
      span.style.cssText = [
        'display:inline-flex', 'align-items:center', 'padding:0 4px',
        'border-radius:4px', 'font-size:14px', 'line-height:21px',
        `background:${color}26`, `color:${color}`,
        `box-shadow:inset 0 0 0 1px ${color}33`,
        'vertical-align:middle', 'user-select:none', 'cursor:default',
      ].join(';');
      el.appendChild(span);
    }
  }
  if (!el.lastChild || el.lastChild.nodeType !== Node.TEXT_NODE) {
    el.appendChild(document.createTextNode(''));
  }
}

function getCaretOffset(el) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return 0;
  const range = sel.getRangeAt(0);
  let offset = 0;
  for (const node of el.childNodes) {
    if (node === range.startContainer || node.contains?.(range.startContainer)) {
      if (node.nodeType === Node.TEXT_NODE) offset += range.startOffset;
      else if (node.dataset?.mention) offset += node.dataset.mention.length + 1;
      break;
    }
    if (node.nodeType === Node.TEXT_NODE) offset += node.textContent.length;
    else if (node.dataset?.mention) offset += node.dataset.mention.length + 1;
    else offset += node.textContent.length;
  }
  return offset;
}

function setCaretOffset(el, targetOffset) {
  let remaining = targetOffset;
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const len = node.textContent.length;
      if (remaining <= len) {
        const range = document.createRange();
        range.setStart(node, remaining);
        range.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      remaining -= len;
    } else if (node.dataset?.mention) {
      const len = node.dataset.mention.length + 1;
      if (remaining < len) {
        const range = document.createRange();
        range.setStartAfter(node);
        range.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      remaining -= len;
    } else {
      const len = node.textContent.length;
      if (remaining <= len) {
        const range = document.createRange();
        range.setStart(node, 0);
        range.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      remaining -= len;
    }
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

function PanelPromptInput({ value, onChange, chars = [], scenes = [], props = [], assets = [], onAssetMentionsChange = undefined }) {
  const [focused, setFocused] = useState(false);
  const [hov, setHov] = useState(false);
  const [mentionQuery, setMentionQuery] = useState(null);
  const editorRef = useRef(null);
  const wrapRef = useRef(null);
  const composingRef = useRef(false);
  const suppressSyncRef = useRef(false);
  const allMentionsRef = useRef([]);
  const mentionMetaOverridesRef = useRef({});

  const borderColor = focused ? 'rgba(45,195,225,0.60)' : hov ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.08)';
  const outlineColor = focused ? 'rgba(45,195,225,0.12)' : '#00000080';
  const outlineWidth = focused ? '3px' : '1px';

  const assetMentions = assets
    .map((item) => normalizeStoryboardMentionAsset(item))
    .filter(Boolean)
    .map((item) => ({
      id: item.id,
      name: item.name || '',
      _type: item.assetType,
      assetId: item.assetId,
      assetType: item.assetType,
      assetName: item.name || '',
    }));
  const allMentions = [
    ...chars.map((c) => ({ ...c, _type: 'char' })),
    ...scenes.map((s) => ({ ...s, _type: 'scene' })),
    ...props.map((p) => ({ ...p, _type: 'prop' })),
    ...assetMentions,
  ];
  allMentionsRef.current = allMentions;

  function readDOMMentionMeta(el) {
    const map = {};
    for (const node of el.childNodes) {
      if (node.dataset?.mention && node.dataset?.mentionType) {
        map[node.dataset.mention] = {
          type: node.dataset.mentionType,
          assetId: node.dataset.mentionAssetId || undefined,
          assetType: node.dataset.mentionAssetType || undefined,
          assetName: node.dataset.mentionAssetName || undefined,
        };
      }
    }
    return map;
  }

  function syncToValue(el) {
    if (suppressSyncRef.current) { suppressSyncRef.current = false; return; }
    const caretOffset = getCaretOffset(el);
    const domMeta = readDOMMentionMeta(el);
    mentionMetaOverridesRef.current = { ...mentionMetaOverridesRef.current, ...domMeta };
    const raw = serializeEditor(el);
    const clamped = raw.slice(0, MAX_PROMPT_LEN);
    onChange(clamped);
    const segments = parseSegments(clamped, allMentions, mentionMetaOverridesRef.current);
    if (onAssetMentionsChange) {
      onAssetMentionsChange(
        segments
          .filter((segment) => segment.kind === 'mention' && ['image', 'video', 'audio'].includes(segment.type))
          .map((segment, index) => ({
            mentionId: `${segment.meta?.assetId || segment.name}-${index}`,
            assetId: segment.meta?.assetId || segment.name,
            assetType: segment.meta?.assetType || segment.type,
            assetName: segment.meta?.assetName || segment.name,
            displayText: `@${segment.name}`,
            start: segment.start,
            end: segment.end,
          }))
      );
    }
    rebuildEditorDOM(el, clamped, allMentions, mentionMetaOverridesRef.current);
    setCaretOffset(el, caretOffset);
    const textBefore = clamped.slice(0, caretOffset);
    const atIdx = textBefore.lastIndexOf('@');
    if (atIdx !== -1) {
      const fragment = textBefore.slice(atIdx + 1);
      if (!fragment.includes(' ') && !fragment.includes('\n')) {
        setMentionQuery(fragment);
        return;
      }
    }
    setMentionQuery(null);
  }

  useEffect(() => {
    if (!onAssetMentionsChange) return;
    const segments = parseSegments(value, allMentions, mentionMetaOverridesRef.current);
    onAssetMentionsChange(
      segments
        .filter((segment) => segment.kind === 'mention' && ['image', 'video', 'audio'].includes(segment.type))
        .map((segment, index) => ({
          mentionId: `${segment.meta?.assetId || segment.name}-${index}`,
          assetId: segment.meta?.assetId || segment.name,
          assetType: segment.meta?.assetType || segment.type,
          assetName: segment.meta?.assetName || segment.name,
          displayText: `@${segment.name}`,
          start: segment.start,
          end: segment.end,
        }))
    );
  }, [value, allMentions, onAssetMentionsChange]);

  useEffect(() => {
    if (focused && editorRef.current) {
      rebuildEditorDOM(editorRef.current, value, allMentions, mentionMetaOverridesRef.current);
      setCaretOffset(editorRef.current, value.length);
    }
  }, [focused]); // eslint-disable-line react-hooks/exhaustive-deps

  // 原生 beforeinput 监听：React 合成 onBeforeInput 无法 preventDefault，必须用原生事件
  useEffect(() => {
    if (!focused) return;
    const el = editorRef.current;
    if (!el) return;
    function nativeBeforeInput(e) {
      if (composingRef.current) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      for (const node of el.childNodes) {
        if (!node.dataset?.mention) continue;
        const nodeRange = document.createRange();
        nodeRange.selectNode(node);
        if (
          range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0 &&
          range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0
        ) {
          e.preventDefault();
          return;
        }
      }
    }
    el.addEventListener('beforeinput', nativeBeforeInput);
    return () => el.removeEventListener('beforeinput', nativeBeforeInput);
  }, [focused]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleKeyDown(e) {
    if (e.key === 'Escape') { setMentionQuery(null); return; }
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);

    if (e.key === 'Backspace' || e.key === 'Delete') {
      for (const node of el.childNodes) {
        if (!node.dataset?.mention) continue;
        const nodeRange = document.createRange();
        nodeRange.selectNode(node);
        const collapsed = range.collapsed;

        if (collapsed && e.key === 'Backspace') {
          const afterRange = document.createRange();
          afterRange.setStartAfter(node);
          afterRange.collapse(true);
          if (range.compareBoundaryPoints(Range.START_TO_START, afterRange) === 0) {
            e.preventDefault();
            const caretOffset = getCaretOffset(el) - (node.dataset.mention.length + 1);
            node.remove();
            const raw = serializeEditor(el);
            onChange(raw.slice(0, MAX_PROMPT_LEN));
            rebuildEditorDOM(el, raw.slice(0, MAX_PROMPT_LEN), allMentionsRef.current, mentionMetaOverridesRef.current);
            setCaretOffset(el, Math.max(0, caretOffset));
            setMentionQuery(null);
            return;
          }
        }
        if (collapsed && e.key === 'Delete') {
          const beforeRange = document.createRange();
          beforeRange.setStartBefore(node);
          beforeRange.collapse(true);
          if (range.compareBoundaryPoints(Range.START_TO_START, beforeRange) === 0) {
            e.preventDefault();
            const caretOffset = getCaretOffset(el);
            node.remove();
            const raw = serializeEditor(el);
            onChange(raw.slice(0, MAX_PROMPT_LEN));
            rebuildEditorDOM(el, raw.slice(0, MAX_PROMPT_LEN), allMentionsRef.current, mentionMetaOverridesRef.current);
            setCaretOffset(el, caretOffset);
            setMentionQuery(null);
            return;
          }
        }
        if (!collapsed) {
          const inside =
            range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0 &&
            range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0;
          if (inside) {
            e.preventDefault();
            const caretOffset = getCaretOffset(el);
            range.deleteContents();
            const raw = serializeEditor(el);
            onChange(raw.slice(0, MAX_PROMPT_LEN));
            rebuildEditorDOM(el, raw.slice(0, MAX_PROMPT_LEN), allMentionsRef.current, mentionMetaOverridesRef.current);
            setCaretOffset(el, Math.max(0, caretOffset));
            setMentionQuery(null);
            return;
          }
        }
      }
    }

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      for (const node of el.childNodes) {
        if (!node.dataset?.mention) continue;
        if (e.key === 'ArrowLeft') {
          const afterRange = document.createRange();
          afterRange.setStartAfter(node);
          afterRange.collapse(true);
          if (range.collapsed && range.compareBoundaryPoints(Range.START_TO_START, afterRange) === 0) {
            e.preventDefault();
            const r = document.createRange();
            r.setStartBefore(node);
            r.collapse(true);
            sel.removeAllRanges();
            sel.addRange(r);
            return;
          }
        } else {
          const beforeRange = document.createRange();
          beforeRange.setStartBefore(node);
          beforeRange.collapse(true);
          if (range.collapsed && range.compareBoundaryPoints(Range.START_TO_START, beforeRange) === 0) {
            e.preventDefault();
            const r = document.createRange();
            r.setStartAfter(node);
            r.collapse(true);
            sel.removeAllRanges();
            sel.addRange(r);
            return;
          }
        }
      }
    }
  }

  function handleInput() {
    if (composingRef.current) return;
    const el = editorRef.current;
    if (el) syncToValue(el);
  }

  function handleCompositionStart() { composingRef.current = true; }
  function handleCompositionEnd() {
    composingRef.current = false;
    const el = editorRef.current;
    if (el) syncToValue(el);
  }

  function handleSelectMention(item) {
    const el = editorRef.current;
    if (!el) return;
    const name = item.name;
    const caretOffset = getCaretOffset(el);
    const textBefore = value.slice(0, caretOffset);
    const atIdx = textBefore.lastIndexOf('@');
    const before = value.slice(0, atIdx);
    const after = value.slice(caretOffset);
    const newVal = `${before}@${name} ${after}`.slice(0, MAX_PROMPT_LEN);
    onChange(newVal);
    setMentionQuery(null);
    suppressSyncRef.current = true;
    const mentionMeta = {
      ...readDOMMentionMeta(el),
      [name]: {
        type: item._type,
        assetId: item.assetId || undefined,
        assetType: item.assetType || undefined,
        assetName: item.assetName || item.name || undefined,
      },
    };
    mentionMetaOverridesRef.current = mentionMeta;
    requestAnimationFrame(() => {
      if (!editorRef.current) return;
      suppressSyncRef.current = false;
      rebuildEditorDOM(editorRef.current, newVal, allMentionsRef.current, mentionMeta);
      setCaretOffset(editorRef.current, atIdx + name.length + 2);
    });
  }

  const segments = parseSegments(value, allMentions, mentionMetaOverridesRef.current);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
      <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>提示词</span>
      <div
        ref={wrapRef}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{
          display: 'flex', flexDirection: 'column',
          backgroundColor: '#1D1E1E', borderRadius: '8px',
          border: `1px solid ${borderColor}`, outline: `${outlineWidth} solid ${outlineColor}`,
          padding: '9px 12px', height: '120px', boxSizing: 'border-box',
          transition: 'border-color 0.10s',
          position: 'relative',
        }}
      >
        {focused ? (
          /* 编辑态：contenteditable，mention span 为 contentEditable=false 原子 */
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); setMentionQuery(null); }}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            onCompositionStart={handleCompositionStart}
            onCompositionEnd={handleCompositionEnd}
            data-placeholder="描述画面内容、风格、镜头… 输入 @ 引入角色、场景、道具或参考素材"
            style={{
              flex: 1, outline: 'none', background: 'transparent',
              fontSize: '14px', lineHeight: '21px', color: '#FFFFFF', caretColor: '#2DC3E1',
              fontFamily: FONT, wordBreak: 'break-all', whiteSpace: 'pre-wrap',
              overflowY: 'auto', boxSizing: 'border-box',
            }}
            className="[&:empty]:before:content-[attr(data-placeholder)] [&:empty]:before:text-[rgba(255,255,255,0.30)] [&:empty]:before:pointer-events-none"
          />
        ) : (
          /* 展示态：带高亮 tag 的 read-only 视图，点击进入编辑 */
          <div
            onClick={() => setFocused(true)}
            style={{
              flex: 1, overflow: 'hidden',
              fontSize: '14px', lineHeight: '21px', fontFamily: FONT,
              wordBreak: 'break-all', whiteSpace: 'pre-wrap',
              cursor: 'text',
              color: value ? '#FFFFFF' : 'rgba(255,255,255,0.30)',
            }}
          >
            {value === '' ? '描述画面内容、风格、镜头… 输入 @ 引入角色、场景、道具或参考素材' : segments.map((seg, i) =>
              seg.kind === 'mention'
                ? <SubjectTag key={i} name={seg.name} type={seg.type} />
                : <span key={i}>{seg.text}</span>
            )}
          </div>
        )}
        <div style={{ alignSelf: 'stretch', textAlign: 'right', fontSize: '12px', lineHeight: '18px', color: 'rgba(255,255,255,0.40)', fontFamily: FONT, flexShrink: 0 }}>
          {value.length}/{MAX_PROMPT_LEN}
        </div>
      </div>
      {mentionQuery !== null && (
        <SubjectMentionDropdown
          items={allMentions}
          query={mentionQuery}
          onSelect={handleSelectMention}
          onClose={() => setMentionQuery(null)}
          triggerRef={wrapRef}
        />
      )}
    </div>
  );
}

// ─── 生成分镜图面板 ────────────────────────────────────────────────────────────

function RefSlotBtn({ onClick, children }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '22px', paddingInline: '6px', borderRadius: '6px',
        backgroundColor: pressed ? '#1a1a1a' : hov ? '#222323' : '#161616',
        border: '1px solid rgba(255,255,255,0.08)', outline: '1px solid #00000080',
        cursor: 'pointer', fontSize: '11px', lineHeight: '14px',
        color: hov ? 'rgba(255,255,255,0.70)' : 'rgba(255,255,255,0.40)',
        fontFamily: FONT, whiteSpace: 'nowrap', transition: 'background-color 0.10s, color 0.10s',
      }}
    >
      {children}
    </div>
  );
}

function GenerateImagePanel({
  shot,
  chars = [],
  scenes = [],
  props = [],
  onClose,
  onGenerate,
  generatedImages = [],
  onSetGeneratedImages,
  modelOptions = [],
  assetPickerProps = {},
}) {
  const [model, setModel] = useState('');
  const [resolution, setResolution] = useState('');
  const [count, setCount] = useState('1');
  const [prompt, setPrompt] = useState(shot?.description || '');
  const [refImages, setRefImages] = useState([]);
  const [refImgPickerOpen, setRefImgPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [btnHov, setBtnHov] = useState(false);
  const [btnPressed, setBtnPressed] = useState(false);
  const [viewImageUrl, setViewImageUrl] = useState(null);
  const refFileRef = useRef(null);

  useEffect(() => {
    if (!modelOptions.length) {
      if (model) setModel('');
      return;
    }
    if (!modelOptions.some((item) => getOptionValue(item) === model)) {
      setModel(getOptionValue(modelOptions[0]) || '');
    }
  }, [model, modelOptions]);
  const currentImageModel = useMemo(
    () => modelOptions.find((item) => getOptionValue(item) === model) || null,
    [modelOptions, model],
  );
  const imageSelection = useMemo(
    () => resolveImageSelection(currentImageModel, {
      ratio: '',
      resolution,
      count,
      referenceCount: refImages.length,
    }),
    [count, currentImageModel, resolution, refImages.length],
  );
  const imageCapabilitySummary = useMemo(
    () => getImageCapabilitySummary(currentImageModel, refImages.length, count),
    [count, currentImageModel, refImages.length],
  );
  const maxAllowedReferenceImages = useMemo(() => {
    const capabilities = getImageModelCapabilities(currentImageModel);
    if (!capabilities.supportsReferenceImages) return 0;
    const maxByTotal = capabilities.maxTotalImages === null
      ? capabilities.maxReferenceImages
      : Math.max(0, capabilities.maxTotalImages - Number(count || 1));
    return Math.max(0, Math.min(capabilities.maxReferenceImages, maxByTotal));
  }, [count, currentImageModel]);

  useEffect(() => {
    const nextCount = imageSelection.nextCount || imageSelection.allowedCounts[0] || '1';
    if (nextCount !== count) {
      setCount(nextCount);
    }
  }, [count, imageSelection.allowedCounts, imageSelection.nextCount]);

  function handleRefFileChange(e) {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    const newItems = files.map((f) => ({ id: URL.createObjectURL(f), url: URL.createObjectURL(f), name: f.name }));
    appendReferenceImages(newItems);
    e.target.value = '';
  }

  function removeRefImage(id) {
    setRefImages((prev) => prev.filter((img) => img.id !== id));
  }

  function appendReferenceImages(nextItems = []) {
    if (!nextItems.length) return;
    if (currentImageModel) {
      const capabilities = getImageModelCapabilities(currentImageModel);
      if (!capabilities.supportsReferenceImages) {
        window.alert('当前模型不支持参考图，请先切换模型后再添加。');
        return;
      }
      const remaining = Math.max(0, maxAllowedReferenceImages - refImages.length);
      if (!remaining) {
        window.alert(imageCapabilitySummary.text || '当前模型的参考图数量已达到上限。');
        return;
      }
      const accepted = nextItems.slice(0, remaining);
      setRefImages((prev) => [...prev, ...accepted]);
      if (accepted.length < nextItems.length) {
        window.alert(`当前模型最多还能添加 ${remaining} 张参考图。`);
      }
      return;
    }

    setRefImages((prev) => [...prev, ...nextItems]);
  }

  function handleModelChange(nextModel) {
    if (nextModel === model) return;
    const nextModelOption = modelOptions.find((item) => getOptionValue(item) === nextModel);
    if (!nextModelOption) {
      setModel(nextModel);
      return;
    }
    const resolved = resolveImageSelection(nextModelOption, {
      ratio: '',
      resolution,
      count,
      referenceCount: refImages.length,
    });
    if (resolved.changed) {
      const confirmed = window.confirm(
        buildImageCapabilityCorrectionMessage(
          getOptionLabel(nextModelOption),
          { ratio: '', resolution, count },
          resolved,
          resolved.reasons,
        ),
      );
      if (!confirmed) return;
      setResolution(resolved.nextResolution || '');
      setCount(resolved.nextCount || count);
    }
    setModel(nextModel);
  }

  async function handleGenerate() {
    if (loading || !model || !imageSelection.allowedCounts.length) return;
    setLoading(true);
    const placeholder = `pending-${Date.now()}`;
    onSetGeneratedImages((prev) => [{ url: null, settled: false, id: placeholder }, ...prev]);
    try {
      const result = await onGenerate?.({
        model,
        resolution: imageSelection.nextResolution || resolution,
        count: Number(imageSelection.nextCount || count || 1),
        prompt,
        refImages,
      });
      const generatedUrls = Array.isArray(result?.urls) && result.urls.length
        ? result.urls
        : result?.url
          ? [result.url]
          : [];
      onSetGeneratedImages((prev) => [
        ...generatedUrls.map((url, index) => ({
          id: `${placeholder}-${index}`,
          url,
          settled: index === 0,
        })),
        ...prev.filter((item) => item.id !== placeholder && !generatedUrls.includes(item.url)),
      ]);
    } catch (_error) {
      onSetGeneratedImages((prev) => prev.filter((item) => item.id !== placeholder));
    } finally {
      setLoading(false);
    }
  }

  const canGenerateImage = Boolean(model) && !loading;
  const btnBg = !model ? '#FFFFFF14' : loading ? 'rgba(45,195,225,0.60)' : btnPressed ? '#28b0cc' : btnHov ? '#32cde8' : '#2DC3E1';

  return createPortal(
    <>
      {/* 点击空白关闭 */}
      <div
        style={{ position: 'fixed', inset: 0, zIndex: 900, pointerEvents: 'auto' }}
        onMouseDown={onClose}
      />
      <div
        style={{
          position: 'fixed', right: '24px', top: '60px', bottom: '24px',
          width: '600px', zIndex: 901,
          display: 'flex', flexDirection: 'column',
          backgroundColor: '#161616',
          borderRadius: '12px',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '-10px 24px 64px rgba(0,0,0,0.60)',
          animation: 'slideInRight 220ms cubic-bezier(0.22,1,0.36,1) forwards',
          overflow: 'hidden',
          pointerEvents: 'auto',
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* 标题栏 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', flexShrink: 0 }}>
          <span style={{ fontSize: '16px', lineHeight: '20px', color: '#FFFFFF', fontFamily: FONT_MEDIUM, fontWeight: 500 }}>生成分镜图</span>
          <ModalCloseBtn onClick={onClose} />
        </div>

        {/* 内容区：左表单 + 右预览 */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          {/* 左侧表单 */}
          <div style={{ display: 'flex', flexDirection: 'column', width: '419px', flexShrink: 0, padding: '8px 12px 8px 24px', gap: '20px', overflowY: 'auto' }}>
            {/* 分镜编号 */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px' }}>
              <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT, flexShrink: 0 }}>分镜编号</span>
              <span style={{ fontSize: '14px', lineHeight: '20px', color: '#FFFFFF', fontFamily: FONT, flexShrink: 0 }}>{String(shot?.number ?? 1).padStart(2, '0')}</span>
            </div>

            <PanelPromptInput value={prompt} onChange={setPrompt} chars={chars} scenes={scenes} props={props} />
            <PanelSelect label="选择模型" value={model} options={modelOptions} onChange={handleModelChange} />
            <PanelSelect label="生成数量" value={count} options={imageSelection.allowedCounts} onChange={setCount} />

            {/* 参考图 — 多张 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
              <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>参考图</span>
              <input ref={refFileRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handleRefFileChange} />
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {refImages.map((img) => (
                  <div key={img.id} style={{ position: 'relative', width: '120px', height: '120px', borderRadius: '6px', overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.12)' }}>
                    <img src={img.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <div
                      onClick={() => removeRefImage(img.id)}
                      style={{ position: 'absolute', top: '4px', right: '4px', width: '18px', height: '18px', borderRadius: '4px', backgroundColor: 'rgba(0,0,0,0.70)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                    >
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 2L8 8M8 2L2 8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round"/></svg>
                    </div>
                  </div>
                ))}
                {/* 添加槽 */}
                <div
                  style={{
                    width: '120px', height: '120px', borderRadius: '6px', flexShrink: 0,
                    border: '1px dashed rgba(255,255,255,0.08)',
                    backgroundColor: '#1D1E1E',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.28)'}
                  onMouseLeave={(e) => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'}
                >
                  <RefSlotBtn onClick={() => refFileRef.current?.click()}>本地上传</RefSlotBtn>
                  <RefSlotBtn onClick={() => setRefImgPickerOpen(true)}>从资产库选择</RefSlotBtn>
                </div>
              </div>
            </div>
            <AssetPickerModal
              accept="image"
              open={refImgPickerOpen}
              onClose={() => setRefImgPickerOpen(false)}
              onConfirm={(assets) => {
                const pickedItems = (assets || []).map(assetToMedia).filter(Boolean);
                if (pickedItems.length > 0) {
                  const existingIds = new Set(refImages.map((item) => item.id));
                  appendReferenceImages(pickedItems.filter((item) => !existingIds.has(item.id)));
                }
              }}
              {...assetPickerProps}
            />

            {imageCapabilitySummary.lines?.length ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ color: '#FFFFFF52', fontSize: '11px', lineHeight: '16px', fontFamily: FONT }}>
                  模型说明
                </span>
                <CapabilityInfoButton content={imageCapabilitySummary.lines} />
              </div>
            ) : null}


            <PanelSelect label="分辨率" value={resolution} options={imageSelection.allowedResolutions} onChange={setResolution} />

            {/* 生成按钮 */}
            <div style={{ flexShrink: 0 }}>
              <div
                onClick={canGenerateImage ? handleGenerate : undefined}
                onMouseEnter={() => canGenerateImage && setBtnHov(true)}
                onMouseLeave={() => { setBtnHov(false); setBtnPressed(false); }}
                onMouseDown={() => canGenerateImage && setBtnPressed(true)}
                onMouseUp={() => setBtnPressed(false)}
                style={{
                  display: 'inline-flex', alignItems: 'center', height: '36px', borderRadius: '8px', paddingInline: '16px', gap: '4px',
                  backgroundColor: btnBg,
                  backgroundImage: 'linear-gradient(in oklab 107.5deg, oklab(84.6% -0.114 0.031 / 30%) 8.14%, oklab(84.6% -0.114 0.031 / 0%) 54.48%)',
                  backgroundOrigin: 'border-box',
                  border: '1px solid #FFFFFF33', outline: '1px solid #00000080',
                  cursor: canGenerateImage ? 'pointer' : 'not-allowed',
                  opacity: canGenerateImage ? 1 : 0.55,
                  transition: 'background-color 0.10s',
                  flexShrink: 0,
                }}
              >
                {loading ? (
                  <SpinnerIcon color="#090909" />
                ) : (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
                    <path d="M3 5V3.188C3 2.891 3.029 2.783 3.083 2.674C3.138 2.566 3.218 2.481 3.32 2.422C3.422 2.364 3.523 2.333 3.801 2.333H12.199C12.477 2.333 12.578 2.364 12.68 2.422C12.782 2.481 12.862 2.566 12.916 2.674C12.971 2.783 13 2.891 13 3.188V5" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M1.667 5H14.333V13.667H1.667V5Z" stroke="#090909" strokeLinejoin="round" />
                    <path fillRule="evenodd" clipRule="evenodd" d="M4.333 8.667C4.886 8.667 5.333 8.219 5.333 7.667C5.333 7.114 4.886 6.667 4.333 6.667C3.781 6.667 3.333 7.114 3.333 7.667C3.333 8.219 3.781 8.667 4.333 8.667Z" fill="#090909" />
                    <path d="M1.856 13.463L5 10L6.667 11.333L8.667 9L14.131 13.463" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                <span style={{ fontSize: '14px', lineHeight: '18px', color: '#090909', fontFamily: FONT_MEDIUM, fontWeight: 500, whiteSpace: 'nowrap' }}>
                  {!model ? '暂无可用模型' : loading ? '生成中…' : '生成分镜图'}
                </span>
              </div>
            </div>
          </div>

          {/* 右侧图片列表 */}
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingLeft: '12px', paddingRight: '24px', paddingTop: '8px', paddingBottom: '8px', background: '#161616', height: '100%', boxSizing: 'border-box' }}>
            <ImgUploadCard
              assetPickerProps={assetPickerProps}
              onUpload={(file) => {
                const picked = file instanceof File
                  ? { id: URL.createObjectURL(file), url: URL.createObjectURL(file), settled: false }
                  : { id: file.id || file.url, url: file.url, settled: false };
                onSetGeneratedImages((prev) => [picked, ...prev]);
              }}
            />
            {generatedImages.map((img, i) => (
              <ImgItem
                key={img.id ?? img.url + i}
                imageUrl={img.url}
                settled={img.settled}
                onView={setViewImageUrl}
                onSettledChange={(newSettled) => {
                  onSetGeneratedImages((prev) =>
                    prev.map((item, idx) =>
                      idx === i ? { ...item, settled: newSettled } : { ...item, settled: newSettled ? false : item.settled }
                    )
                  );
                }}
              />
            ))}
          </div>
        </div>
      </div>
      {viewImageUrl && <MediaViewModal url={viewImageUrl} onClose={() => setViewImageUrl(null)} />}
    </>,
    document.body
  );
}

function GenerateVideoPanel({
  shot,
  nextShot = null,
  chars = [],
  scenes = [],
  props = [],
  onClose,
  onGenerate,
  modelOptions = [],
  assetPickerProps = {},
}) {
  const [mode, setMode] = useState('all'); // 'all' | 'first-last' | 'multi'
  const [model, setModel] = useState('');
  const [resolution, setResolution] = useState('');
  const [duration, setDuration] = useState('自动匹配');
  const [sound, setSound] = useState(true);
  const [prompt, setPrompt] = useState(shot?.description || '');
  const [refSubject, setRefSubject] = useState(shot?.mainRefs?.[0] ?? null);
  const [refImage, setRefImage] = useState(null);
  const [refVideo, setRefVideo] = useState(null);
  const [refAudio, setRefAudio] = useState(null);
  const [refFirstFrame, setRefFirstFrame] = useState(null);
  const [refLastFrame, setRefLastFrame] = useState(null);
  const [assetMentions, setAssetMentions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [btnHov, setBtnHov] = useState(false);
  const [btnPressed, setBtnPressed] = useState(false);
  const [generatedVideos, setGeneratedVideos] = useState([]);
  const [viewerShot, setViewerShot] = useState(null);
  const currentVideoModel = useMemo(
    () => modelOptions.find((item) => getOptionValue(item) === model) || modelOptions[0] || null,
    [model, modelOptions],
  );
  const currentVideoCapabilities = useMemo(
    () => getVideoModelCapabilities(currentVideoModel),
    [currentVideoModel],
  );
  const storyboardVideoModeConfig = useMemo(
    () => getStoryboardVideoModeOptions(currentVideoCapabilities),
    [currentVideoCapabilities],
  );
  const derivedReferenceMode = useMemo(
    () => inferStoryboardVideoReferenceMode(mode, refLastFrame),
    [mode, refLastFrame],
  );
  const videoSelection = useMemo(
    () => resolveVideoSelection(currentVideoModel, {
      resolution,
      duration,
      referenceMode: derivedReferenceMode,
    }),
    [currentVideoModel, resolution, duration, derivedReferenceMode],
  );
  const availableMentionAssets = useMemo(
    () => dedupeStoryboardMentionAssets([
      normalizeStoryboardMentionAsset(refSubject, 'reference_image'),
      normalizeStoryboardMentionAsset(refImage, 'reference_image'),
      normalizeStoryboardMentionAsset(refVideo, 'reference_video'),
      normalizeStoryboardMentionAsset(refAudio, 'reference_audio'),
      normalizeStoryboardMentionAsset(refFirstFrame, 'first_frame'),
      normalizeStoryboardMentionAsset(refLastFrame, 'last_frame'),
    ]),
    [refSubject, refImage, refVideo, refAudio, refFirstFrame, refLastFrame],
  );
  const videoQuotaSummary = useMemo(
    () => getVideoAttachmentQuotaSummary(currentVideoModel, {
      prompt,
      imageCount: availableMentionAssets.filter((item) => item.assetType === 'image').length,
      videoCount: availableMentionAssets.filter((item) => item.assetType === 'video').length,
      audioCount: availableMentionAssets.filter((item) => item.assetType === 'audio').length,
      totalCount: availableMentionAssets.length,
    }),
    [currentVideoModel, prompt, availableMentionAssets],
  );
  const videoCapabilitySummary = useMemo(
    () => getVideoCapabilitySummary(currentVideoModel),
    [currentVideoModel],
  );
  useEffect(() => {
    if (!storyboardVideoModeConfig.options.length) return;
    if (!storyboardVideoModeConfig.options.some((item) => item.key === mode)) {
      setMode(storyboardVideoModeConfig.options[0].key);
    }
  }, [storyboardVideoModeConfig, mode]);
  useEffect(() => {
    if (!storyboardVideoModeConfig.supportsImageInputs) {
      setRefSubject(null);
      setRefImage(null);
      setRefFirstFrame(null);
      setRefLastFrame(null);
    }
    if (!storyboardVideoModeConfig.supportsVideoInputs) {
      setRefVideo(null);
    }
    if (!storyboardVideoModeConfig.supportsAudioInputs) {
      setRefAudio(null);
    }
  }, [
    storyboardVideoModeConfig.supportsImageInputs,
    storyboardVideoModeConfig.supportsVideoInputs,
    storyboardVideoModeConfig.supportsAudioInputs,
  ]);
  useEffect(() => {
    if (!modelOptions.length) {
      if (model) setModel('');
      return;
    }
    if (!modelOptions.some((item) => getOptionValue(item) === model)) {
      setModel(getOptionValue(modelOptions[0]) || '');
    }
  }, [model, modelOptions]);

  useEffect(() => {
    if (!currentVideoModel || !videoSelection.changed) return;
    if (videoSelection.nextResolution && videoSelection.nextResolution !== resolution) {
      setResolution(videoSelection.nextResolution);
    }
    if (videoSelection.nextDuration) {
      const nextDuration = toStoryboardDurationOption(videoSelection.nextDuration);
      if (nextDuration !== duration) {
        setDuration(nextDuration);
      }
    }
  }, [currentVideoModel, videoSelection, resolution, duration]);

  function syncVideoSelection(selection) {
    if (selection.nextResolution) {
      setResolution(selection.nextResolution);
    }
    if (selection.nextDuration) {
      setDuration(toStoryboardDurationOption(selection.nextDuration));
    }
  }

  function handleModelChange(nextModel) {
    if (!nextModel || nextModel === model) return;
    const nextModelObject = modelOptions.find((item) => getOptionValue(item) === nextModel);
    if (!nextModelObject) {
      setModel(nextModel);
      return;
    }

    const resolved = resolveVideoSelection(nextModelObject, {
      resolution,
      duration,
      referenceMode: derivedReferenceMode,
    });

    if (resolved.changed) {
      const confirmed = window.confirm(
        buildVideoCapabilityCorrectionMessage(
          getOptionLabel(nextModelObject),
          {
            resolution,
            duration: String(duration || '').trim().replace(/s$/i, ''),
            referenceMode: derivedReferenceMode,
          },
          resolved,
          resolved.reasons,
        ),
      );
      if (!confirmed) return;
    }

    setModel(nextModel);
    syncVideoSelection(resolved);
  }

  async function handleGenerate() {
    if (loading || !model || !(videoSelection.nextResolution || resolution)) return;
    const attachments = availableMentionAssets.map((item) => ({
      assetId: item.assetId || item.id || item.url,
      assetType: item.assetType,
      assetName: item.name,
      url: item.url,
      role: item.role || undefined,
      source: item.source || undefined,
    }));
    const capabilityValidation = validateVideoInputsAgainstCapabilities(currentVideoModel, {
      prompt,
      imageCount: attachments.filter((item) => item.assetType === 'image').length,
      videoCount: attachments.filter((item) => item.assetType === 'video').length,
      audioCount: attachments.filter((item) => item.assetType === 'audio').length,
      totalCount: attachments.length,
    });
    if (!capabilityValidation.valid) {
      window.alert(capabilityValidation.reasons.join('；') || '当前模型不支持所选参考素材组合');
      return;
    }
    setLoading(true);
    const placeholder = `pending-${Date.now()}`;
    setGeneratedVideos((prev) => [{ url: null, settled: false, id: placeholder, assetId: undefined, name: '' }, ...prev]);
    const result = await onGenerate?.({
      mode,
      model,
      referenceMode: derivedReferenceMode,
      resolution: videoSelection.nextResolution || resolution,
      duration: toStoryboardDurationOption(videoSelection.nextDuration || duration),
      sound,
      prompt,
      firstFrame: refFirstFrame,
      lastFrame: refLastFrame,
      referenceVideo: refVideo,
      referenceAudio: refAudio,
      referenceImage: refImage,
      referenceSubject: refSubject,
      mentions: assetMentions,
      attachments,
      referenceImageAssetIds: attachments
        .filter((item) => item.assetType === 'image' && !['first_frame', 'last_frame'].includes(item.role || ''))
        .map((item) => item.assetId)
        .filter(Boolean),
      mentionedSubjects: [],
    });
    setGeneratedVideos((prev) =>
      prev.map((item) => item.id === placeholder ? {
        ...item,
        url: result?.url ?? null,
        assetId: result?.assetId || item.assetId,
        name: result?.name || item.name,
      } : item)
    );
    setLoading(false);
  }

  const canGenerate = Boolean(model && (videoSelection.nextResolution || resolution)) && !loading;
  const btnBg = !canGenerate ? '#FFFFFF14' : loading ? 'rgba(45,195,225,0.60)' : btnPressed ? '#28b0cc' : btnHov ? '#32cde8' : '#2DC3E1';

  return createPortal(
    <>
      <div
        style={{ position: 'fixed', inset: 0, zIndex: 900, pointerEvents: 'auto' }}
        onMouseDown={onClose}
      />
      <div
        style={{
          position: 'fixed', right: '24px', top: '60px', bottom: '24px',
          width: '600px', zIndex: 901,
          display: 'flex', flexDirection: 'column',
          backgroundColor: '#161616',
          borderRadius: '12px',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '-10px 24px 64px rgba(0,0,0,0.60)',
          animation: 'slideInRight 220ms cubic-bezier(0.22,1,0.36,1) forwards',
          overflow: 'hidden',
          pointerEvents: 'auto',
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* 标题栏 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', flexShrink: 0 }}>
          <span style={{ fontSize: '16px', lineHeight: '20px', color: '#FFFFFF', fontFamily: FONT_MEDIUM, fontWeight: 500 }}>生成分镜视频</span>
          <ModalCloseBtn onClick={onClose} />
        </div>

        {/* 内容区 */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          {/* 左侧表单 */}
          <div style={{ display: 'flex', flexDirection: 'column', width: '419px', flexShrink: 0, padding: '8px 12px 8px 24px', gap: '20px', overflowY: 'auto' }}>
            {/* 分镜编号 */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px' }}>
              <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT, flexShrink: 0 }}>分镜编号</span>
              <span style={{ fontSize: '14px', lineHeight: '20px', color: '#FFFFFF', fontFamily: FONT, flexShrink: 0 }}>{String(shot?.number ?? 1).padStart(2, '0')}</span>
            </div>

            <PanelPromptInput
              value={prompt}
              onChange={setPrompt}
              chars={chars}
              scenes={scenes}
              props={props}
              assets={availableMentionAssets}
              onAssetMentionsChange={setAssetMentions}
            />
            {availableMentionAssets.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '12px', lineHeight: '16px', color: 'rgba(255,255,255,0.40)', fontFamily: FONT }}>
                  当前可 @ 的参考素材
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {availableMentionAssets.map((item) => (
                    <div
                      key={item.assetId || item.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 8px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(255,255,255,0.06)',
                        border: '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <span style={{ fontSize: '11px', lineHeight: '16px', color: SUBJECT_TYPE_COLOR[item.assetType] || '#FFFFFF99', fontFamily: FONT }}>
                        {SUBJECT_TYPE_LABEL[item.assetType] || item.assetType}
                      </span>
                      <span style={{ fontSize: '12px', lineHeight: '16px', color: '#FFFFFFCC', fontFamily: FONT }}>
                        @{item.name || '未命名素材'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {videoQuotaSummary?.metrics?.length || videoQuotaSummary?.promptMetric ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '12px', lineHeight: '16px', color: 'rgba(255,255,255,0.40)', fontFamily: FONT }}>
                  当前模型实时额度
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {videoQuotaSummary.metrics?.map((item) => (
                    <VideoQuotaHintBadge key={item.label} item={item} />
                  ))}
                  {videoQuotaSummary.promptMetric ? (
                    <VideoQuotaHintBadge item={videoQuotaSummary.promptMetric} />
                  ) : null}
                </div>
                <span style={{ fontSize: '12px', lineHeight: '18px', color: videoQuotaSummary.valid ? 'rgba(255,255,255,0.46)' : '#F75F5F', fontFamily: FONT }}>
                  {videoQuotaSummary.valid
                    ? '当前模型额度正常，超限时会在提交前自动拦截。'
                    : videoQuotaSummary.reasons.join('；')}
                </span>
              </div>
            ) : null}

            {/* 模式 radio 单选器 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>生成方式</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              {storyboardVideoModeConfig.options.map(({ key, label }) => (
                <div key={key} onClick={() => setMode(key)} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <div style={{
                    width: '16px', height: '16px', borderRadius: '50%', flexShrink: 0,
                    border: `1.5px solid ${mode === key ? '#2DC3E1' : 'rgba(255,255,255,0.30)'}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    transition: 'border-color 0.12s',
                  }}>
                    {mode === key && <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#2DC3E1' }} />}
                  </div>
                  <span style={{ fontSize: '14px', lineHeight: '18px', color: mode === key ? '#FFFFFF' : 'rgba(255,255,255,0.60)', fontFamily: mode === key ? FONT_MEDIUM : FONT, fontWeight: mode === key ? 500 : 400, transition: 'color 0.12s' }}>
                    {label}
                  </span>
                </div>
              ))}
            </div>
            </div>

            <PanelSelect label="选择模型" value={model} options={modelOptions} onChange={handleModelChange} />
            {videoCapabilitySummary.lines?.length ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ color: '#FFFFFF52', fontSize: '11px', lineHeight: '16px', fontFamily: FONT }}>
                  模型说明
                </span>
                <CapabilityInfoButton content={videoCapabilitySummary.lines} />
              </div>
            ) : null}

            {/* 全能参考字段 */}
            {mode === 'all' && (
              <>
                {storyboardVideoModeConfig.supportsImageInputs ? (
                  <>
                    <PanelUploadSlot label="参考主体" accept="image/*" media={refSubject} onUpload={setRefSubject} onRemove={() => setRefSubject(null)} assetPickerProps={assetPickerProps} />
                    <PanelUploadSlot label="参考图" accept="image/*" media={refImage} onUpload={setRefImage} onRemove={() => setRefImage(null)} assetPickerProps={assetPickerProps} />
                  </>
                ) : null}
                {storyboardVideoModeConfig.supportsVideoInputs ? (
                  <PanelUploadSlot label="参考视频" accept="video/*" media={refVideo} onUpload={setRefVideo} onRemove={() => setRefVideo(null)} assetPickerProps={assetPickerProps} />
                ) : null}
                {storyboardVideoModeConfig.supportsAudioInputs ? (
                  <PanelUploadSlot label="参考音频" accept="audio/*" media={refAudio} onUpload={setRefAudio} onRemove={() => setRefAudio(null)} assetPickerProps={assetPickerProps} />
                ) : null}
                {!storyboardVideoModeConfig.supportsImageInputs && !storyboardVideoModeConfig.supportsVideoInputs && !storyboardVideoModeConfig.supportsAudioInputs ? (
                  <div style={{ fontSize: '12px', lineHeight: '18px', color: 'rgba(255,255,255,0.42)', fontFamily: FONT }}>
                    当前模型不支持额外参考素材，可直接使用提示词生成视频。
                  </div>
                ) : null}
              </>
            )}

            {/* 参考视频驱动字段 */}
            {mode === 'video-ref' && (
              <PanelUploadSlot
                label="参考视频"
                accept="video/*"
                media={refVideo}
                onUpload={setRefVideo}
                onRemove={() => setRefVideo(null)}
                assetPickerProps={assetPickerProps}
              />
            )}

            {/* 首尾帧字段 */}
            {mode === 'first-last' && (
              <>
                <FrameUploadSlot
                  label={storyboardVideoModeConfig.supportsLastFrame ? '首帧图' : '参考图'}
                  media={refFirstFrame}
                  onUpload={setRefFirstFrame}
                  onRemove={() => setRefFirstFrame(null)}
                  assetPickerProps={assetPickerProps}
                  shortcutLabel="使用当前分镜图"
                  shortcutImage={shot?.storyboardImage ?? null}
                  shortcutTooltip="当前分镜尚未生成分镜图"
                />
                {storyboardVideoModeConfig.supportsLastFrame ? (
                  <FrameUploadSlot
                    label="尾帧图（可选）"
                    media={refLastFrame}
                    onUpload={setRefLastFrame}
                    onRemove={() => setRefLastFrame(null)}
                    assetPickerProps={assetPickerProps}
                    shortcutLabel="使用下一分镜图"
                    shortcutImage={nextShot?.storyboardImage ?? null}
                    shortcutTooltip="下一分镜尚未生成分镜图"
                  />
                ) : null}
              </>
            )}

            {/* 多图参考字段 */}
            {mode === 'multi' && (
              <>
                <PanelUploadSlot label="参考主体" accept="image/*" media={refSubject} onUpload={setRefSubject} onRemove={() => setRefSubject(null)} assetPickerProps={assetPickerProps} />
                <PanelUploadSlot label="参考图" accept="image/*" media={refImage} onUpload={setRefImage} onRemove={() => setRefImage(null)} assetPickerProps={assetPickerProps} />
              </>
            )}

            <PanelSelect
              label="时长"
              value={videoSelection.nextDuration ? toStoryboardDurationOption(videoSelection.nextDuration) : duration}
              options={videoSelection.allowedDurations.map(toStoryboardDurationOption)}
              onChange={setDuration}
            />
            <PanelSelect
              label="分辨率"
              value={videoSelection.nextResolution || resolution}
              options={videoSelection.allowedResolutions}
              onChange={setResolution}
            />

            {/* 音效 toggle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT, flexShrink: 0 }}>音效</span>
              <ModalToggle value={sound} onChange={setSound} />
            </div>

            {/* 生成按钮 */}
            <div style={{ flexShrink: 0 }}>
              <div
                onClick={canGenerate ? handleGenerate : undefined}
                onMouseEnter={() => canGenerate && setBtnHov(true)}
                onMouseLeave={() => { setBtnHov(false); setBtnPressed(false); }}
                onMouseDown={() => canGenerate && setBtnPressed(true)}
                onMouseUp={() => setBtnPressed(false)}
                style={{
                  display: 'inline-flex', alignItems: 'center', height: '36px', borderRadius: '8px', paddingInline: '16px', gap: '4px',
                  backgroundColor: btnBg,
                  backgroundImage: 'linear-gradient(in oklab 107.5deg, oklab(84.6% -0.114 0.031 / 30%) 8.14%, oklab(84.6% -0.114 0.031 / 0%) 54.48%)',
                  backgroundOrigin: 'border-box',
                  border: '1px solid #FFFFFF33', outline: '1px solid #00000080',
                  cursor: canGenerate ? 'pointer' : 'not-allowed',
                  opacity: canGenerate ? 1 : 0.55,
                  transition: 'background-color 0.10s',
                  flexShrink: 0,
                }}
              >
                {loading ? (
                  <SpinnerIcon color="#090909" />
                ) : (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
                    <path d="M12.333 2.333H3.667V13.667H12.333V2.333Z" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M3.667 3.667H1.333V12.333H3.667V3.667Z" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M14.667 3.667H12.333V12.333H14.667V3.667Z" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M7.333 6.667L9.333 8L7.333 9.333V6.667Z" fill="#090909" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                <span style={{ fontSize: '14px', lineHeight: '18px', color: '#090909', fontFamily: FONT_MEDIUM, fontWeight: 500, whiteSpace: 'nowrap' }}>
                  {!model ? '暂无可用模型' : loading ? '生成中…' : '生成分镜视频'}
                </span>
              </div>
            </div>
          </div>

          {/* 右侧视频列表 */}
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingLeft: '12px', paddingRight: '24px', paddingTop: '8px', paddingBottom: '8px', background: '#161616', height: '100%', boxSizing: 'border-box' }}>
            <VideoUploadCard
              assetPickerProps={assetPickerProps}
              onUpload={(file) => {
                const picked = file instanceof File
                  ? { id: URL.createObjectURL(file), url: URL.createObjectURL(file), settled: false }
                  : { id: file.id || file.url, assetId: file.assetId || file.id || undefined, url: file.url, name: file.name, settled: false };
                setGeneratedVideos((prev) => [picked, ...prev]);
              }}
            />
            {generatedVideos.map((vid, i) => (
              <VideoItem
                key={vid.id ?? vid.url + i}
                videoUrl={vid.url}
                settled={vid.settled}
                onSettledChange={(newSettled) => {
                  setGeneratedVideos((prev) =>
                    prev.map((item, idx) =>
                      idx === i ? { ...item, settled: newSettled } : { ...item, settled: newSettled ? false : item.settled }
                    )
                  );
                }}
                onView={(url) => setViewerShot({
                  videoUrl: url,
                  assetId: vid.assetId || undefined,
                  filename: vid.name,
                  label: `镜头 ${String(shot?.number ?? 1).padStart(2, '0')}`,
                  prompt,
                  model,
                  resolution,
                  duration: undefined,
                  aspectRatio: '16:9',
                  finalized: vid.settled,
                })}
              />
            ))}
          </div>
        </div>
      </div>
      {viewerShot && <ShotViewerModal shot={viewerShot} onClose={() => setViewerShot(null)} />}
    </>,
    document.body
  );
}

// 视频上传占位卡
function VideoUploadCard({ onUpload, assetPickerProps = {} }) {
  const [hovered, setHovered] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const fileInputRef = useRef(null);
  return (
    <>
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          height: '144px', borderRadius: '6px', flexShrink: 0,
          border: `1px dashed ${hovered ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.08)'}`,
          background: hovered ? '#222222' : '#1D1E1E',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
          transition: 'background 120ms, border-color 120ms',
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          style={{ display: 'none' }}
          onChange={(e) => { if (e.target.files?.[0]) onUpload?.(e.target.files[0]); e.target.value = ''; }}
        />
        <ImgUploadBtn label="本地上传" onClick={() => fileInputRef.current?.click()} />
        <ImgUploadBtn label="从资产库选择" onClick={() => setAssetPickerOpen(true)} />
      </div>
      <AssetPickerModal
        accept="video"
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        onConfirm={(assets) => {
          const picked = assetToMedia(assets?.[0]);
          if (picked) onUpload?.(picked);
        }}
        {...assetPickerProps}
      />
    </>
  );
}

// 已生成视频卡
function VideoItem({ settled, videoUrl, onSettledChange, onView }) {
  const [hovered, setHovered] = useState(false);
  const borderColor = settled ? '#2DC3E1' : hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)';
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onSettledChange?.(!settled)}
      style={{
        height: '144px', borderRadius: '6px', flexShrink: 0,
        border: `1px solid ${borderColor}`,
        background: '#FFFFFF14', overflow: 'clip', position: 'relative', cursor: 'pointer',
        transition: 'border-color 120ms',
      }}
    >
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {videoUrl
          ? <video src={videoUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline />
          : <SpinnerIcon color="rgba(255,255,255,0.30)" />
        }
      </div>
      {/* 顶部定稿 checkbox */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, padding: '8px 10px', backgroundImage: 'linear-gradient(in oklab 180deg, oklab(0% 0 0 / 60%) 0%, oklab(0% 0 0 / 0%) 100%)', display: 'flex', alignItems: 'center', gap: '4px' }}>
        <ImgCheckbox checked={settled} onChange={(e) => { e.stopPropagation(); onSettledChange?.(!settled); }} />
        <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: settled ? '#2DC3E1' : '#FFFFFF66' }}>定稿</span>
      </div>
      {/* 底部悬停按钮 */}
      {hovered && (
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '6px 8px', backgroundImage: 'linear-gradient(in oklab 0deg, oklab(0% 0 0 / 60%) 0%, oklab(0% 0 0 / 0%) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
          {videoUrl && (
            <ImgIconBtn onClick={(e) => { e.stopPropagation(); onView?.(videoUrl); }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M5.333 2H2.667C2.298 2 2 2.298 2 2.667V5.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M5.333 14H2.667C2.298 14 2 13.701 2 13.333V10.667" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10.667 14H13.333C13.701 14 14 13.701 14 13.333V10.667" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10.667 2H13.333C13.701 2 14 2.298 14 2.667V5.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </ImgIconBtn>
          )}
          <ImgIconBtn onClick={(e) => e.stopPropagation()}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 2.667V10" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.333 7.333L8 10L10.667 7.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2.667 12H13.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </ImgIconBtn>
        </div>
      )}
    </div>
  );
}

// ─── SVG 图标 ─────────────────────────────────────────────────────────────────

const IconBatchImage = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{flexShrink: 0}}>
    <path d="M3 5V3.188C3 2.891 3.029 2.783 3.083 2.674C3.138 2.566 3.218 2.481 3.32 2.422C3.422 2.364 3.523 2.333 3.801 2.333H12.199C12.477 2.333 12.578 2.364 12.68 2.422C12.782 2.481 12.862 2.566 12.916 2.674C12.971 2.783 13 2.891 13 3.188V5" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M1.667 5H14.333V13.667H1.667V5Z" stroke="#FFFFFF" strokeLinejoin="round" />
    <path fillRule="evenodd" clipRule="evenodd" d="M4.333 8.667C4.886 8.667 5.333 8.219 5.333 7.667C5.333 7.114 4.886 6.667 4.333 6.667C3.781 6.667 3.333 7.114 3.333 7.667C3.333 8.219 3.781 8.667 4.333 8.667Z" fill="#FFFFFF" />
    <path d="M1.856 13.463L5 10L6.667 11.333L8.667 9L14.131 13.463" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconBatchVideo = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{flexShrink: 0}}>
    <path d="M12.333 2.333H3.667V13.667H12.333V2.333Z" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M3.667 3.667H1.333V12.333H3.667V3.667Z" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M14.667 3.667H12.333V12.333H14.667V3.667Z" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7.333 6.667L9.333 8L7.333 9.333V6.667Z" fill="#FFFFFF" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconDownload = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{flexShrink: 0}}>
    <path d="M8.003 11.3V2" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4 7.333L8 11.333L12 7.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4 14H12" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconEdit = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{flexShrink: 0}}>
    <path d="M14.333 5.667V3H11.333M14.333 5.667V10.333M14.333 5.667H11.333M11.333 3V5.667M11.333 3H10M14.333 10.333V13H11.333M14.333 10.333H11.333M11.333 5.667H10M1.667 5.667V3H4.667M1.667 5.667V10.333M1.667 5.667H4.667M4.667 3V5.667M4.667 3H6M1.667 10.333V13H4.667M1.667 10.333H4.667M4.667 5.667H6M4.667 13V10.333M4.667 13H6M4.667 10.333H6M11.333 13V10.333M11.333 13H10M11.333 10.333H10" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8 2.333V3.667" stroke="#090909" strokeLinecap="round" />
    <path d="M8 5.667V7" stroke="#090909" strokeLinecap="round" />
    <path d="M8 9V10.333" stroke="#090909" strokeLinecap="round" />
    <path d="M8 12.333V13.667" stroke="#090909" strokeLinecap="round" />
  </svg>
);

const IconDrag = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path fillRule="evenodd" clipRule="evenodd" d="M6.333 3.333C6.333 4.07 5.736 4.667 5 4.667C4.264 4.667 3.667 4.07 3.667 3.333C3.667 2.597 4.264 2 5 2C5.736 2 6.333 2.597 6.333 3.333ZM5 9.333C5.736 9.333 6.333 8.736 6.333 8C6.333 7.264 5.736 6.667 5 6.667C4.264 6.667 3.667 7.264 3.667 8C3.667 8.736 4.264 9.333 5 9.333ZM5 14C5.736 14 6.333 13.403 6.333 12.667C6.333 11.93 5.736 11.333 5 11.333C4.264 11.333 3.667 11.93 3.667 12.667C3.667 13.403 4.264 14 5 14Z" fill="#FFFFFF"/>
    <path fillRule="evenodd" clipRule="evenodd" d="M12.333 3.333C12.333 4.07 11.736 4.667 11 4.667C10.264 4.667 9.667 4.07 9.667 3.333C9.667 2.597 10.264 2 11 2C11.736 2 12.333 2.597 12.333 3.333ZM11 9.333C11.736 9.333 12.333 8.736 12.333 8C12.333 7.264 11.736 6.667 11 6.667C10.264 6.667 9.667 7.264 9.667 8C9.667 8.736 10.264 9.333 11 9.333ZM11 14C11.736 14 12.333 13.403 12.333 12.667C12.333 11.93 11.736 11.333 11 11.333C10.264 11.333 9.667 11.93 9.667 12.667C9.667 13.403 10.264 14 11 14Z" fill="#FFFFFF"/>
  </svg>
);

const IconAdd = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M8 10.667V5.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M14 9V7" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M2 9V7" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M4.667 2H2.667C2.298 2 2 2.298 2 2.667V4.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M11.333 2H13.333C13.702 2 14 2.298 14 2.667V4.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M11.333 14H13.333C13.702 14 14 13.702 14 13.333V11.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M4.667 14H2.667C2.298 14 2 13.702 2 13.333V11.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M9 2H7" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M10.667 8H5.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M9 14H7" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

const IconCopy = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M4.333 4.144V2.604C4.333 2.086 4.753 1.667 5.271 1.667H13.396C13.914 1.667 14.333 2.086 14.333 2.604V10.729C14.333 11.247 13.914 11.667 13.396 11.667H11.839" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M10.729 4.333H2.604C2.086 4.333 1.667 4.753 1.667 5.271V13.396C1.667 13.914 2.086 14.333 2.604 14.333H10.729C11.247 14.333 11.667 13.914 11.667 13.396V5.271C11.667 4.753 11.247 4.333 10.729 4.333Z" stroke="#FFFFFF" strokeLinejoin="round"/>
  </svg>
);

const IconDelete = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M3 3.333V14.667H13V3.333H3Z" stroke="#FFFFFF" strokeLinejoin="round"/>
    <path d="M6.667 6.667V11" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M9.333 6.667V11" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M1.333 3.333H14.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M5.333 3.333L6.43 1.333H9.592L10.667 3.333H5.333Z" stroke="#FFFFFF" strokeLinejoin="round"/>
  </svg>
);

const IconPlus = ({ color = '#FFFFFF40' }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <path d="M7 2V12M2 7H12" stroke={color} strokeWidth="1.5" strokeLinecap="round"/>
  </svg>
);

const IconClose = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M4 4L12 12M12 4L4 12" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round"/>
  </svg>
);

const IconImagePlaceholder = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <rect x="2" y="3" width="12" height="10" rx="2" stroke="#848484" strokeWidth="1.2"/>
    <circle cx="5.5" cy="6.5" r="1.5" stroke="#848484" strokeWidth="1.2"/>
    <path d="M2 11L5 8L7.5 10.5L10 8L14 11" stroke="#848484" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

const IconVideoPlaceholder = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <rect x="2" y="3" width="9" height="10" rx="2" stroke="#848484" strokeWidth="1.2"/>
    <path d="M11 6.5L14 5V11L11 9.5V6.5Z" stroke="#848484" strokeWidth="1.2" strokeLinejoin="round"/>
  </svg>
);

// ─── 删除确认弹窗 ─────────────────────────────────────────────────────────────

function DeleteConfirmModal({ shotNumber, onConfirm, onCancel }) {
  return createPortal(
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 9998, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
      onClick={onCancel}
    >
      <div
        style={{ width: '360px', borderRadius: '16px', backgroundColor: '#161616', boxShadow: '#00000099 0px 8px 32px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontSize: '16px', fontWeight: 500, color: '#FFFFFF', fontFamily: FONT_MEDIUM, lineHeight: '20px' }}>
              确定要删除吗？
            </span>
            <span style={{ fontSize: '14px', color: 'rgba(255,255,255,0.6)', fontFamily: FONT, lineHeight: '18px' }}>
              此操作不可撤销，镜头 {String(shotNumber).padStart(2, '0')} 将被永久删除。
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            style={{ width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', cursor: 'pointer', borderRadius: '8px', padding: 0, flexShrink: 0 }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
              <path d="M2.667 2.667L13.333 13.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2.667 13.333L13.333 2.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '12px' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '36px', flexShrink: 0, borderRadius: '8px', paddingLeft: '16px', paddingRight: '16px', boxShadow: '#00000066 3px 3px 8px', backgroundColor: '#161616', border: '1px solid #FFFFFF14', outline: '1px solid #00000080', cursor: 'pointer', fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.6)' }}
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '36px', flexShrink: 0, borderRadius: '8px', paddingLeft: '16px', paddingRight: '16px', backgroundColor: '#D13B3B', border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}
          >
            删除
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── 参数下拉选择器 ───────────────────────────────────────────────────────────

const PARAM_OPTIONS = {
  framing: ['远景', '全景', '中景', '近景', '特写', '大特写'],
  cameraMotion: ['固定', '缓慢拉近', '缓慢推远', '横移', '跟随', '俯拍', '仰拍'],
  angle: ['平视', '俯视', '仰视', '侧面', '背面'],
  composition: ['三分线构图', '中心构图', '对角线构图', '框架构图', '引导线构图'],
  duration: ['1s', '2s', '3s', '5s', '8s', '10s'],
};

const PARAM_LABELS = {
  framing: '景别',
  cameraMotion: '运镜',
  angle: '拍摄角度',
  composition: '构图',
  duration: '时长',
};

function ParamSelect({ field, value, onChange, onClose, triggerRef }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, visibility: 'hidden' });

  // Runs after every render so ref.current.offsetHeight is available
  useEffect(() => {
    if (!triggerRef?.current || !ref.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuH = ref.current.offsetHeight;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= menuH + 4 ? rect.bottom + 4 : rect.top - menuH - 4;
    setPos((prev) => {
      if (prev.top === top && prev.left === rect.left && prev.visibility === 'visible') return prev;
      return { top, left: rect.left, visibility: 'visible' };
    });
  });

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target) && triggerRef?.current && !triggerRef.current.contains(e.target)) onClose();
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose, triggerRef]);

  return createPortal(
    <div
      ref={ref}
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        visibility: pos.visibility,
        zIndex: 9999,
        backgroundColor: '#1D1E1E',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '8px',
        padding: '4px',
        boxShadow: '0px 4px 16px rgba(0,0,0,0.40)',
        minWidth: '100px',
      }}
    >
      {(PARAM_OPTIONS[field] || []).map((opt) => (
        <div
          key={opt}
          onMouseDown={(e) => { e.preventDefault(); onChange(opt); onClose(); }}
          style={{
            padding: '8px 12px',
            borderRadius: '6px',
            fontSize: '14px',
            lineHeight: '18px',
            color: opt === value ? '#FFFFFF' : 'rgba(255,255,255,0.60)',
            backgroundColor: opt === value ? '#161616' : 'transparent',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
          }}
          onMouseEnter={(e) => { if (opt !== value) e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
          onMouseLeave={(e) => { if (opt !== value) e.currentTarget.style.backgroundColor = 'transparent'; }}
        >
          {opt}
        </div>
      ))}
    </div>,
    document.body
  );
}

// ─── 可编辑文本 ───────────────────────────────────────────────────────────────

function EditableText({ value, onChange, placeholder = '点击编辑…', style = {} }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const taRef = useRef(null);

  useEffect(() => { setDraft(value); }, [value]);

  function activate() { setEditing(true); setDraft(value); }

  function commit() {
    setEditing(false);
    if (draft !== value) onChange(draft);
  }

  if (editing) {
    return (
      <textarea
        ref={taRef}
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Escape') { setEditing(false); setDraft(value); } }}
        style={{
          width: '100%',
          flex: 1,
          minHeight: 0,
          resize: 'none',
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(45,195,225,0.60)',
          borderRadius: '4px',
          padding: '4px 6px',
          fontSize: '14px',
          lineHeight: '20px',
          color: 'rgba(255,255,255,0.80)',
          outline: 'none',
          fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
          boxSizing: 'border-box',
          ...style,
        }}
      />
    );
  }

  return (
    <div
      onClick={activate}
      style={{
        flex: 1,
        minHeight: 0,
        fontSize: '14px',
        lineHeight: '20px',
        color: value ? 'rgba(255,255,255,0.80)' : 'rgba(255,255,255,0.30)',
        cursor: 'text',
        wordBreak: 'break-all',
        overflowY: 'auto',
        fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
        ...style,
      }}
    >
      {value || placeholder}
    </div>
  );
}

// ─── 角色 @ 下拉 ──────────────────────────────────────────────────────────────

function CharMentionDropdown({ chars, query, onSelect, onClose, triggerRef }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0, visibility: 'hidden' });
  const filtered = chars.filter((c) => c.name.includes(query));

  // Position above the textarea after every render
  useEffect(() => {
    if (!triggerRef?.current || !ref.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuH = ref.current.offsetHeight;
    setPos((prev) => {
      const next = { top: rect.top - menuH - 4, left: rect.left, width: rect.width, visibility: 'visible' };
      if (prev.top === next.top && prev.left === next.left && prev.visibility === 'visible') return prev;
      return next;
    });
  });

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  if (filtered.length === 0) return null;

  return createPortal(
    <div
      ref={ref}
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        minWidth: Math.max(pos.width, 120),
        visibility: pos.visibility,
        zIndex: 9999,
        backgroundColor: '#1D1E1E',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '8px',
        padding: '4px',
        boxShadow: '0px 4px 16px rgba(0,0,0,0.40)',
        maxHeight: '160px',
        overflowY: 'auto',
      }}
    >
      {filtered.map((c) => (
        <div
          key={c.id}
          onMouseDown={(e) => { e.preventDefault(); onSelect(c.name); }}
          style={{
            padding: '8px 12px',
            borderRadius: '6px',
            fontSize: '14px',
            lineHeight: '18px',
            color: 'rgba(255,255,255,0.80)',
            cursor: 'pointer',
            fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
        >
          {c.name}
        </div>
      ))}
    </div>,
    document.body
  );
}

// ─── 主体 @ 下拉（角色/场景/道具，用于提示词输入框）─────────────────────────────

const SUBJECT_TYPE_LABEL = { char: '角色', scene: '场景', prop: '道具', image: '图片', video: '视频', audio: '音频' };
const SUBJECT_TYPE_COLOR = { char: '#E2E24B', scene: '#4BE2C3', prop: '#4B9EE2', image: '#E28B4B', video: '#A64BE2', audio: '#4BE28E' };

function SubjectMentionDropdown({ items = [], query, onSelect, onClose, triggerRef }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0, visibility: 'hidden' });

  const allItems = items.filter((item) => item.name?.includes(query));

  useEffect(() => {
    if (!triggerRef?.current || !ref.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuH = ref.current.offsetHeight;
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceAbove >= menuH + 4 ? rect.top - menuH - 4 : rect.bottom + 4;
    setPos((prev) => {
      const next = { top, left: rect.left, width: rect.width, visibility: 'visible' };
      if (prev.top === next.top && prev.left === next.left && prev.visibility === 'visible') return prev;
      return next;
    });
  });

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  if (allItems.length === 0) return null;

  return createPortal(
    <div
      ref={ref}
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        minWidth: Math.max(pos.width, 160),
        visibility: pos.visibility,
        zIndex: 9999,
        backgroundColor: '#1D1E1E',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '8px',
        padding: '4px',
        boxShadow: '0px 4px 16px rgba(0,0,0,0.40)',
        maxHeight: '200px',
        overflowY: 'auto',
      }}
    >
      {allItems.map((item) => (
        <div
          key={`${item._type}-${item.id}`}
          onMouseDown={(e) => { e.preventDefault(); onSelect(item); }}
          style={{
            padding: '7px 12px',
            borderRadius: '6px',
            fontSize: '14px',
            lineHeight: '18px',
            color: 'rgba(255,255,255,0.80)',
            cursor: 'pointer',
            fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
        >
          <span style={{
            fontSize: '11px',
            lineHeight: '16px',
            padding: '0 5px',
            borderRadius: '3px',
            backgroundColor: `${SUBJECT_TYPE_COLOR[item._type]}22`,
            color: SUBJECT_TYPE_COLOR[item._type],
            flexShrink: 0,
            fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
          }}>
            {SUBJECT_TYPE_LABEL[item._type]}
          </span>
          {item.name}
        </div>
      ))}
    </div>,
    document.body
  );
}

// ─── 主体 Tag（提示词展示用）─────────────────────────────────────────────────────

function SubjectTag({ name, type }) {
  const color = SUBJECT_TYPE_COLOR[type] ?? '#E2E24B';
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        paddingInline: '4px',
        borderRadius: '4px',
        fontSize: '14px',
        lineHeight: '21px',
        backgroundColor: `${color}26`,
        color,
        boxShadow: `inset 0 0 0 1px ${color}33`,
        fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
        flexShrink: 0,
        verticalAlign: 'middle',
      }}
    >
      {name}
    </span>
  );
}

// ─── 角色替换下拉（点击 label 后弹出）────────────────────────────────────────

function CharReplaceDropdown({ chars, current, onSelect, onClose, triggerRef }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, visibility: 'hidden' });

  useEffect(() => {
    if (!triggerRef?.current || !ref.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuH = ref.current.offsetHeight;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= menuH + 4 ? rect.bottom + 4 : rect.top - menuH - 4;
    setPos((prev) => {
      const next = { top, left: rect.left, visibility: 'visible' };
      if (prev.top === next.top && prev.left === next.left && prev.visibility === 'visible') return prev;
      return next;
    });
  });

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target) && triggerRef?.current && !triggerRef.current.contains(e.target)) onClose();
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose, triggerRef]);

  if (chars.length === 0) return null;

  return createPortal(
    <div
      ref={ref}
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        visibility: pos.visibility,
        zIndex: 9999,
        backgroundColor: '#1D1E1E',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '8px',
        padding: '4px',
        boxShadow: '0px 4px 16px rgba(0,0,0,0.40)',
        minWidth: '100px',
        maxHeight: '160px',
        overflowY: 'auto',
      }}
    >
      {chars.map((c) => (
        <div
          key={c.id}
          onMouseDown={(e) => { e.preventDefault(); onSelect(c.name); }}
          style={{
            padding: '8px 12px',
            borderRadius: '6px',
            fontSize: '14px',
            lineHeight: '18px',
            color: c.name === current ? '#FFFFFF' : 'rgba(255,255,255,0.60)',
            backgroundColor: c.name === current ? 'rgba(255,255,255,0.08)' : 'transparent',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
          }}
          onMouseEnter={(e) => { if (c.name !== current) e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
          onMouseLeave={(e) => { if (c.name !== current) e.currentTarget.style.backgroundColor = 'transparent'; }}
        >
          {c.name}
        </div>
      ))}
    </div>,
    document.body
  );
}

// ─── 角色 Tag ─────────────────────────────────────────────────────────────────

function CharTag({ name, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <span
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        paddingInline: '4px',
        borderRadius: '4px',
        fontSize: '14px',
        lineHeight: '18px',
        backgroundColor: hov ? 'rgba(226,226,75,0.25)' : 'rgba(226,226,75,0.15)',
        color: '#E2E24B',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
        fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
        flexShrink: 0,
        cursor: onClick ? 'pointer' : 'default',
        transition: 'background-color 0.12s',
      }}
    >
      {name}
    </span>
  );
}

// ─── 通用虚线添加格 ───────────────────────────────────────────────────────────

function AddSlotBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        width: '44px',
        height: '44px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '4px',
        backgroundColor: pressed ? 'rgba(255,255,255,0.08)' : hov ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)',
        border: `1px dashed ${hov ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.12)'}`,
        cursor: 'pointer',
        flexShrink: 0,
        transition: 'background-color 0.12s, border-color 0.12s',
      }}
    >
      <IconPlus color={hov ? 'rgba(255,255,255,0.70)' : undefined} />
    </div>
  );
}

// ─── 旁白配音弹窗 ─────────────────────────────────────────────────────────────

const SPEED_OPTIONS = [0.5,0.6,0.7,0.8,0.9,1.0,1.1,1.2,1.3,1.4,1.5,1.6,1.7,1.8,1.9,2.0];

function VoiceDubModal({ open, onClose, chars = [], initialData = {}, onSaveGlobal, onSaveCurrent }) {
  const [role, setRole] = useState(initialData.role ?? '旁白');
  const [speed, setSpeed] = useState(initialData.speed ?? 1.0);
  const [volume, setVolume] = useState(initialData.volume ?? 70);
  const [lines, setLines] = useState(initialData.lines ?? '');
  const [roleOpen, setRoleOpen] = useState(false);
  const [roleHov, setRoleHov] = useState(null);
  const roleDropdownRef = useRef(null);
  const [closeBtnHov, setCloseBtnHov] = useState(false);
  const [globalBtnHov, setGlobalBtnHov] = useState(false);
  const [globalBtnPress, setGlobalBtnPress] = useState(false);
  const [saveBtnHov, setSaveBtnHov] = useState(false);
  const [saveBtnPress, setSaveBtnPress] = useState(false);
  const [textareaFocus, setTextareaFocus] = useState(false);
  const volTrackRef = useRef(null);
  const draggingVol = useRef(false);
  const speedTrackRef = useRef(null);
  const draggingSpeed = useRef(false);

  useEffect(() => {
    if (open) {
      setRole(initialData.role ?? '旁白');
      setSpeed(initialData.speed ?? 1.0);
      setVolume(initialData.volume ?? 70);
      setLines(initialData.lines ?? '');
      setRoleOpen(false);
      setGlobalBtnHov(false);
      setGlobalBtnPress(false);
      setSaveBtnHov(false);
      setSaveBtnPress(false);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function calcSpeedFromX(clientX) {
    const track = speedTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const idx = Math.round(pct * (SPEED_OPTIONS.length - 1));
    setSpeed(SPEED_OPTIONS[idx]);
  }

  function calcVolFromX(clientX) {
    const track = volTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const pct = Math.min(100, Math.max(0, Math.round(((clientX - rect.left) / rect.width) * 100)));
    setVolume(pct);
  }

  useEffect(() => {
    if (!open) return;
    function onMove(e) {
      const x = e.touches ? e.touches[0].clientX : e.clientX;
      if (draggingVol.current) calcVolFromX(x);
      if (draggingSpeed.current) calcSpeedFromX(x);
    }
    function onUp() { draggingVol.current = false; draggingSpeed.current = false; }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // 点击下拉框外部时收起
  useEffect(() => {
    if (!roleOpen) return;
    function onDown(e) {
      if (roleDropdownRef.current && !roleDropdownRef.current.contains(e.target)) {
        setRoleOpen(false);
      }
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [roleOpen]);

  if (!open) return null;

  // 语速 thumb 位置：基于 SPEED_OPTIONS 索引精确对齐
  const speedIdx = SPEED_OPTIONS.indexOf(speed);
  const speedPct = speedIdx >= 0 ? (speedIdx / (SPEED_OPTIONS.length - 1)) * 100 : ((speed - 0.5) / 1.5) * 100;

  // 坐标轴刻度：0.5 / 0.875 / 1.25 / 1.625 / 2.0 → 均匀 5 点
  const SPEED_TICKS = [
    { label: '0.5×', pct: 0 },
    { label: '1.0×', pct: ((1.0 - 0.5) / 1.5) * 100 },
    { label: '1.5×', pct: ((1.5 - 0.5) / 1.5) * 100 },
    { label: '2.0×', pct: 100 },
  ];

  const labelStyle = { fontSize: '13px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT };
  const fieldWrap = { display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' };
  const inputBoxBase = { display: 'flex', alignItems: 'center', height: '36px', width: '100%', borderRadius: '8px', padding: '0 12px', gap: '8px', boxSizing: 'border-box', backgroundColor: '#1D1E1E', outline: '1px solid rgba(0,0,0,0.5)', position: 'relative' };

  // 按钮外层（渐变边框壳）— hover 时边框加强，press 时整体降透明度
  const btnShell = (hov, press) => ({
    display: 'flex', flexDirection: 'column', height: '36px', flexShrink: 0,
    borderRadius: '8px', padding: '1px',
    boxShadow: '3px 3px 8px rgba(0,0,0,0.4)',
    backgroundImage: hov
      ? 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 45%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF1E, #FFFFFF1E)'
      : 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 30%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF14, #FFFFFF14)',
    outline: '1px solid rgba(0,0,0,0.5)',
    opacity: press ? 0.75 : 1,
    cursor: 'pointer',
    transition: 'opacity 0.08s',
  });
  // 按钮内层
  const btnInner = () => ({
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexGrow: 1, flexShrink: 1, flexBasis: '0%',
    borderRadius: '7px', paddingInline: '15px', gap: '4px',
    backgroundColor: '#161616',
  });

  return createPortal(
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
      onClick={onClose}
    >
      <div
        style={{ width: '400px', borderRadius: '16px', overflow: 'visible', display: 'flex', flexDirection: 'column', background: '#161616', border: '1px solid rgba(255,255,255,0.08)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 24px', borderTopLeftRadius: '16px', borderTopRightRadius: '16px', background: '#161616', flexShrink: 0 }}>
          <span style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF' }}>配音设置</span>
          <button type="button" onClick={onClose}
            onMouseEnter={() => setCloseBtnHov(true)} onMouseLeave={() => setCloseBtnHov(false)}
            style={{ background: closeBtnHov ? 'rgba(255,255,255,0.08)' : 'transparent', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', borderRadius: '6px', transition: 'background 0.1s' }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M12 4L4 12M4 4l8 8" stroke={closeBtnHov ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.4)'} strokeWidth="1.5" strokeLinecap="round" /></svg>
          </button>
        </div>

        {/* content */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '8px 24px', background: '#161616' }}>

          {/* 配音角色 */}
          <div style={fieldWrap}>
            <span style={labelStyle}>配音角色</span>
            <div ref={roleDropdownRef} style={{ ...inputBoxBase, border: `1px solid ${roleOpen ? 'rgba(45,195,225,0.6)' : 'rgba(255,255,255,0.08)'}`, cursor: 'pointer' }}
              onClick={() => setRoleOpen((v) => !v)}>
              <span style={{ flex: 1, fontSize: '14px', lineHeight: '18px', color: role ? 'rgba(255,255,255,0.80)' : 'rgba(255,255,255,0.25)', fontFamily: FONT }}>{role || '请选择角色'}</span>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ transform: roleOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s', flexShrink: 0 }}><path d="M4 6l4 4 4-4" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              {roleOpen && (
                <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, background: '#1D1E1E', border: '1px solid rgba(255,255,255,0.10)', borderRadius: '8px', zIndex: 20, overflow: 'hidden', boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}
                  onClick={(e) => e.stopPropagation()}>
                  {/* 置顶固定选项：旁白 */}
                  <div
                    onMouseEnter={() => setRoleHov('旁白')} onMouseLeave={() => setRoleHov(null)}
                    onClick={() => { setRole('旁白'); setRoleOpen(false); }}
                    style={{ padding: '9px 12px', fontSize: '14px', lineHeight: '18px', color: role === '旁白' ? '#2DC3E1' : 'rgba(255,255,255,0.80)', fontFamily: FONT, cursor: 'pointer', background: role === '旁白' ? 'rgba(45,195,225,0.08)' : roleHov === '旁白' ? 'rgba(255,255,255,0.05)' : 'transparent', transition: 'background 0.1s' }}>
                    旁白
                  </div>
                  {chars.length === 0 && (
                    <div style={{ padding: '10px 12px', fontSize: '13px', color: 'rgba(255,255,255,0.30)', fontFamily: FONT }}>暂无角色</div>
                  )}
                  {chars.map((c) => (
                    <div key={c.id ?? c.name}
                      onMouseEnter={() => setRoleHov(c.name)} onMouseLeave={() => setRoleHov(null)}
                      onClick={() => { setRole(c.name); setRoleOpen(false); }}
                      style={{ padding: '9px 12px', fontSize: '14px', lineHeight: '18px', color: c.name === role ? '#2DC3E1' : 'rgba(255,255,255,0.80)', fontFamily: FONT, cursor: 'pointer', background: c.name === role ? 'rgba(45,195,225,0.08)' : roleHov === c.name ? 'rgba(255,255,255,0.05)' : 'transparent', transition: 'background 0.1s' }}>
                      {c.name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 语速 */}
          <div style={fieldWrap}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={labelStyle}>语速</span>
              <span style={{ fontSize: '12px', lineHeight: '18px', color: '#2DC3E1', fontFamily: FONT }}>{speed.toFixed(1)}×</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', borderRadius: '8px', padding: '10px 12px', boxSizing: 'border-box', backgroundColor: '#1D1E1E', border: '1px solid rgba(255,255,255,0.08)', outline: '1px solid rgba(0,0,0,0.5)' }}>
              {/* track 区域，左右各留 7px 让 thumb 不超出 */}
              <div ref={speedTrackRef} style={{ position: 'relative', height: '14px', margin: '0 7px', cursor: 'pointer' }}
                onMouseDown={(e) => { e.preventDefault(); draggingSpeed.current = true; calcSpeedFromX(e.clientX); }}>
                {/* 底轨 */}
                <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', transform: 'translateY(-50%)', height: '3px', borderRadius: '2px', background: 'rgba(255,255,255,0.10)' }} />
                {/* 已填充 */}
                <div style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', height: '3px', borderRadius: '2px', background: '#2DC3E1', width: `${speedPct}%` }} />
                {/* thumb */}
                <div style={{ position: 'absolute', left: `${speedPct}%`, top: '50%', transform: 'translate(-50%,-50%)', width: '14px', height: '14px', borderRadius: '50%', background: '#FFFFFF', boxShadow: '0 0 0 2px #2DC3E1, 0 2px 6px rgba(0,0,0,0.4)', zIndex: 1, pointerEvents: 'none' }} />
              </div>
              {/* 刻度轴：相对于 track 区域（含 7px 边距）精确对齐 */}
              <div style={{ position: 'relative', height: '16px', margin: '0 7px' }}>
                {SPEED_TICKS.map(({ label, pct }) => (
                  <span key={label} style={{ position: 'absolute', left: `${pct}%`, transform: 'translateX(-50%)', fontSize: '11px', lineHeight: '16px', color: 'rgba(255,255,255,0.25)', fontFamily: FONT, whiteSpace: 'nowrap' }}>{label}</span>
                ))}
              </div>
            </div>
          </div>

          {/* 音量 */}
          <div style={fieldWrap}>
            <span style={labelStyle}>音量</span>
            <div style={{ ...inputBoxBase, border: '1px solid rgba(255,255,255,0.08)', cursor: 'default', userSelect: 'none' }}>
              <div
                ref={volTrackRef}
                style={{ flex: 1, height: '20px', display: 'flex', alignItems: 'center', position: 'relative', cursor: 'pointer' }}
                onMouseDown={(e) => { e.preventDefault(); draggingVol.current = true; calcVolFromX(e.clientX); }}>
                {/* 底轨 */}
                <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', transform: 'translateY(-50%)', height: '4px', borderRadius: '2px', background: 'rgba(255,255,255,0.10)', pointerEvents: 'none' }} />
                {/* 填充段 */}
                <div style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', height: '4px', borderRadius: '2px', background: '#2DC3E1', width: `${volume}%`, pointerEvents: 'none' }} />
                {/* thumb */}
                <div style={{ position: 'absolute', left: `${volume}%`, top: '50%', transform: 'translate(-50%,-50%)', width: '12px', height: '12px', borderRadius: '50%', background: '#FFFFFF', boxShadow: '0 0 0 2px #2DC3E1, 0 2px 6px rgba(0,0,0,0.4)', pointerEvents: 'none' }} />
              </div>
              <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.40)', fontFamily: FONT, flexShrink: 0, minWidth: '30px', textAlign: 'right' }}>{volume}%</span>
            </div>
          </div>

          {/* 台词 */}
          <div style={fieldWrap}>
            <span style={labelStyle}>台词</span>
            <textarea
              value={lines}
              onChange={(e) => setLines(e.target.value)}
              onFocus={() => setTextareaFocus(true)}
              onBlur={() => setTextareaFocus(false)}
              placeholder="输入台词内容…"
              style={{ width: '100%', minHeight: '100px', borderRadius: '8px', padding: '10px 12px', boxSizing: 'border-box', background: '#1D1E1E', border: `1px solid ${textareaFocus ? 'rgba(45,195,225,0.6)' : 'rgba(255,255,255,0.08)'}`, outline: '1px solid rgba(0,0,0,0.5)', resize: 'vertical', fontSize: '14px', lineHeight: '20px', color: 'rgba(255,255,255,0.80)', fontFamily: FONT, caretColor: 'rgba(255,255,255,0.80)', transition: 'border-color 0.1s' }}
              className="placeholder:text-[rgba(255,255,255,0.25)]"
            />
          </div>
        </div>

        {/* footer */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '12px', padding: '16px 24px', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px', background: '#161616' }}>
          {/* 全局应用 */}
          <div role="button" style={{ position: 'relative' }}
            onMouseEnter={() => setGlobalBtnHov(true)} onMouseLeave={() => { setGlobalBtnHov(false); setGlobalBtnPress(false); }}
            onMouseDown={() => setGlobalBtnPress(true)} onMouseUp={() => setGlobalBtnPress(false)}
            onClick={() => { onSaveGlobal?.({ role, speed, volume, lines }); onClose(); }}>
            <div style={btnShell(globalBtnHov, globalBtnPress)}>
              <div style={btnInner()}>
                <span style={{ fontSize: '13px', lineHeight: '18px', color: '#FFFFFF', fontFamily: FONT, whiteSpace: 'nowrap' }}>全局应用</span>
              </div>
            </div>
            {globalBtnHov && !globalBtnPress && (
              <div style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: '50%', transform: 'translateX(-50%)', background: '#2A2A2A', border: '1px solid rgba(255,255,255,0.10)', borderRadius: '6px', padding: '6px 10px', whiteSpace: 'nowrap', fontSize: '12px', lineHeight: '18px', color: 'rgba(255,255,255,0.70)', fontFamily: FONT, pointerEvents: 'none', zIndex: 10, boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}>
                把该角色的语速和音量应用到全局
              </div>
            )}
          </div>
          {/* 保存到当前分镜 */}
          <div role="button" style={{ position: 'relative' }}
            onMouseEnter={() => setSaveBtnHov(true)} onMouseLeave={() => { setSaveBtnHov(false); setSaveBtnPress(false); }}
            onMouseDown={() => setSaveBtnPress(true)} onMouseUp={() => setSaveBtnPress(false)}
            onClick={() => { onSaveCurrent?.({ role, speed, volume, lines }); onClose(); }}>
            <div style={btnShell(saveBtnHov, saveBtnPress)}>
              <div style={btnInner()}>
                <span style={{ fontSize: '13px', lineHeight: '18px', color: '#FFFFFF', fontFamily: FONT, whiteSpace: 'nowrap' }}>保存到当前分镜</span>
              </div>
            </div>
            {saveBtnHov && !saveBtnPress && (
              <div style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: '50%', transform: 'translateX(-50%)', background: '#2A2A2A', border: '1px solid rgba(255,255,255,0.10)', borderRadius: '6px', padding: '6px 10px', whiteSpace: 'nowrap', fontSize: '12px', lineHeight: '18px', color: 'rgba(255,255,255,0.70)', fontFamily: FONT, pointerEvents: 'none', zIndex: 10, boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}>
                仅在当前分镜使用该角色的语速和音量
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── 旁白配音列 ───────────────────────────────────────────────────────────────

function NarrationItem({ item, onEdit, onDelete }) {
  const [hovered, setHovered] = useState(false);
  const [closeBtnPos, setCloseBtnPos] = useState(null);
  const labelRef = useRef(null);

  function handleMouseEnter() {
    setHovered(true);
    if (labelRef.current) {
      const r = labelRef.current.getBoundingClientRect();
      setCloseBtnPos({ top: r.top - 4, left: r.right - 10 });
    }
  }

  function handleMouseLeave() {
    setHovered(false);
    setCloseBtnPos(null);
  }

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{ cursor: 'pointer', textAlign: 'left', width: '100%' }}
      onClick={onEdit}
    >
      {item.role && (
        <span ref={labelRef} style={{ display: 'inline-flex', alignItems: 'center' }}>
          {item.role === '旁白'
            ? <span style={{ display: 'inline-flex', alignItems: 'center', paddingInline: '4px', paddingBlock: '0px', borderRadius: '6px', boxShadow: 'inset 0 0 0 1px #FFFFFF14', background: '#8870FF1A', fontFamily: '"AlibabaPuHuiTi 2 55 Regular","Alibaba PuHuiTi 2.0",system-ui,sans-serif', color: '#E8A1FF', fontSize: '14px', lineHeight: '18px', flexShrink: 0 }}>旁白</span>
            : <CharTag name={item.role} />
          }
        </span>
      )}
      {item.lines && (
        <span style={{ fontSize: '14px', lineHeight: '20px', color: 'rgba(255,255,255,0.80)', fontFamily: FONT, wordBreak: 'break-all' }}>
          {item.role ? ' ' : ''}{item.lines}
        </span>
      )}
      {hovered && closeBtnPos && createPortal(
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          style={{ position: 'fixed', top: closeBtnPos.top, left: closeBtnPos.left, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '14px', height: '14px', borderRadius: '50%', background: 'rgba(60,60,60,0.95)', border: '1px solid rgba(255,255,255,0.20)', cursor: 'pointer', padding: 0, zIndex: 9999 }}
        >
          <svg width="7" height="7" viewBox="0 0 8 8" fill="none">
            <path d="M6 2L2 6M2 2l4 4" stroke="rgba(255,255,255,0.85)" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </button>,
        document.body
      )}
    </div>
  );
}

function AddNarrationBtn({ onClick }) {
  const [hovered, setHovered] = useState(false);
  const [tooltipPos, setTooltipPos] = useState(null);
  const btnRef = useRef(null);

  function handleMouseEnter() {
    setHovered(true);
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setTooltipPos({ x: r.left + r.width / 2, y: r.top });
    }
  }

  return (
    <div style={{ flexShrink: 0 }}>
      <button
        ref={btnRef}
        type="button"
        onClick={onClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => { setHovered(false); setTooltipPos(null); }}
        style={{ width: '20px', height: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: hovered ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)', borderRadius: '4px', cursor: 'pointer', padding: 0, transition: 'background 100ms' }}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M5 2v6M2 5h6" stroke="rgba(255,255,255,0.60)" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </button>
      {hovered && tooltipPos && createPortal(
        <div style={{ position: 'fixed', left: tooltipPos.x, top: tooltipPos.y, transform: 'translate(-50%, calc(-100% - 6px))', whiteSpace: 'nowrap', background: '#2A2A2A', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '6px', padding: '5px 8px', fontSize: '12px', lineHeight: '16px', color: 'rgba(255,255,255,0.80)', fontFamily: FONT, pointerEvents: 'none', zIndex: 9999, boxShadow: '0 4px 12px rgba(0,0,0,0.4)' }}>
          新增角色台词
        </div>,
        document.body
      )}
    </div>
  );
}

function NarrationCol({ segments, onChange, chars, globalVoiceParams = {}, onSaveGlobalVoice }) {
  // dubList: 多条角色+台词记录，每条 { role, speed, volume, lines }
  const [dubList, setDubList] = useState(null);
  // editingIdx: null=新增, number=编辑第几条
  const [editingIdx, setEditingIdx] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  // 初始化：从 segments 同步一条记录
  useEffect(() => {
    if (dubList === null && segments.length > 0 && segments.some((s) => s.value.trim())) {
      const role = segments.find((s) => s.type === 'char')?.value ?? '';
      const lines = segments.map((s) => s.value).join('');
      const globalForRole = role ? (globalVoiceParams[role] ?? {}) : {};
      setDubList([{ role, speed: globalForRole.speed ?? 1.0, volume: globalForRole.volume ?? 70, lines }]);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const list = dubList ?? [];
  const hasContent = list.length > 0;

  function mergeWithGlobal(data) {
    const globalForRole = data?.role ? (globalVoiceParams[data.role] ?? {}) : {};
    return {
      speed: data?.speed ?? globalForRole.speed ?? 1.0,
      volume: data?.volume ?? globalForRole.volume ?? 70,
      role: data?.role ?? '',
      lines: data?.lines ?? '',
    };
  }

  function openAdd() {
    setEditingIdx(null);
    setModalOpen(true);
  }

  function openEdit(idx) {
    setEditingIdx(idx);
    setModalOpen(true);
  }

  function buildNext(data, usesGlobal = false) {
    const next = list.length > 0 ? [...list] : [];
    const entry = usesGlobal ? { ...data, _usesGlobal: true } : data;
    if (editingIdx === null) {
      next.push(entry);
    } else {
      next[editingIdx] = entry;
    }
    return next;
  }

  function handleSaveCurrent(data) {
    const next = buildNext(data);
    setDubList(next);
    onChange(next.map((d) => ({ type: 'text', value: d.lines })));
    setModalOpen(false);
  }

  function handleSaveGlobal(data) {
    const next = buildNext(data, true);
    setDubList(next);
    onChange(next.map((d) => ({ type: 'text', value: d.lines })));
    if (data.role) {
      onSaveGlobalVoice?.(data.role, { speed: data.speed, volume: data.volume });
    }
    setModalOpen(false);
  }

  function handleDelete(idx) {
    const next = list.filter((_, i) => i !== idx);
    setDubList(next.length > 0 ? next : null);
    onChange(next.map((d) => ({ type: 'text', value: d.lines })));
  }

  const modalInitialData = editingIdx !== null && list[editingIdx]
    ? mergeWithGlobal(list[editingIdx])
    : { role: '', speed: 1.0, volume: 70, lines: '' };

  return (
    <div style={{
      width: 'calc(10% - 1px)',
      minWidth: '120px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      padding: '12px',
      borderRight: '1px solid rgba(255,255,255,0.08)',
      alignSelf: 'stretch',
    }}>
      {/* 标题行 */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>旁白配音</span>
        {hasContent && (
          <AddNarrationBtn onClick={openAdd} />
        )}
      </div>

      {/* 内容区 */}
      {!hasContent ? (
        <AddSlotBtn onClick={openAdd} />
      ) : (
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', minHeight: 0 }}>
          {list.map((item, idx) => (
            <NarrationItem
              key={idx}
              item={item}
              onEdit={() => openEdit(idx)}
              onDelete={() => handleDelete(idx)}
            />
          ))}
        </div>
      )}

      <VoiceDubModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        chars={chars}
        initialData={modalInitialData}
        onSaveCurrent={handleSaveCurrent}
        onSaveGlobal={handleSaveGlobal}
      />
    </div>
  );
}

// ─── (旧版内联编辑已废弃，保留以备参考) ─────────────────────────────────────

// ─── 主体参考列 ───────────────────────────────────────────────────────────────

function AddSlotDropdown({ anchorRef, onUpload, onAssetPicker, onClose }) {
  const menuRef = useRef(null);
  const [hovIdx, setHovIdx] = useState(null);

  useEffect(() => {
    function onDown(e) {
      if (menuRef.current && !menuRef.current.contains(e.target) &&
          anchorRef.current && !anchorRef.current.contains(e.target)) {
        onClose();
      }
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [onClose, anchorRef]);

  const items = [
    { label: '本地上传', action: onUpload },
    { label: '从资产库选择', action: onAssetPicker },
  ];

  const anchor = anchorRef.current?.getBoundingClientRect();
  if (!anchor) return null;

  return createPortal(
    <div
      ref={menuRef}
      style={{
        position: 'fixed',
        top: anchor.bottom + 4,
        left: anchor.left,
        zIndex: 9999,
        backgroundColor: '#1D1E1E',
        border: '1px solid rgba(255,255,255,0.10)',
        borderRadius: '8px',
        padding: '4px',
        boxShadow: '0px 4px 16px rgba(0,0,0,0.50)',
        minWidth: '120px',
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
      }}
    >
      {items.map((item, i) => (
        <div
          key={i}
          onMouseEnter={() => setHovIdx(i)}
          onMouseLeave={() => setHovIdx(null)}
          onMouseDown={(e) => { e.preventDefault(); item.action(); onClose(); }}
          style={{
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            paddingInline: '10px',
            borderRadius: '6px',
            cursor: 'pointer',
            backgroundColor: hovIdx === i ? 'rgba(255,255,255,0.08)' : 'transparent',
            fontSize: '13px',
            color: hovIdx === i ? '#FFFFFF' : 'rgba(255,255,255,0.70)',
            fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
            whiteSpace: 'nowrap',
            transition: 'background-color 0.10s, color 0.10s',
          }}
        >
          {item.label}
        </div>
      ))}
    </div>,
    document.body
  );
}

function MainRefCol({ refs, onChange, chars, assetPickerProps = {} }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const addBtnRef = useRef(null);
  const fileInputRef = useRef(null);

  function handleDelete(idx) {
    onChange(refs.filter((_, i) => i !== idx));
  }

  function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onChange([...refs, { id: url, url, name: file.name, type: file.type }]);
    e.target.value = '';
  }

  function handleAssetConfirm(assets) {
    const newRefs = assets.map(a => ({ id: a.id, url: a.url ?? null, name: a.name, type: a.type ?? 'image' }));
    onChange([...refs, ...newRefs]);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '92px', flexShrink: 0 }}>
      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFileSelect} />
      <AssetPickerModal
        accept="image"
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        onConfirm={handleAssetConfirm}
        {...assetPickerProps}
      />
      {dropdownOpen && (
        <AddSlotDropdown
          anchorRef={addBtnRef}
          onUpload={() => fileInputRef.current?.click()}
          onAssetPicker={() => setAssetPickerOpen(true)}
          onClose={() => setDropdownOpen(false)}
        />
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {[0, 1].map((row) => (
          <div key={row} style={{ display: 'flex', gap: '4px' }}>
            {[0, 1].map((col) => {
              const idx = row * 2 + col;
              const img = refs[idx];
              const isOverflow = refs.length >= 4 && idx === 3;

              if (isOverflow) {
                return (
                  <div
                    key={idx}
                    onClick={() => setModalOpen(true)}
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '4px',
                      position: 'relative',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      flexShrink: 0,
                      border: '1px solid rgba(255,255,255,0.06)',
                    }}
                  >
                    {refs[3].url
                      ? <img src={refs[3].url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <div style={{ width: '100%', height: '100%', backgroundColor: refs[3].bgColor ?? '#252525' }} />
                    }
                    <div style={{
                      position: 'absolute', inset: 0,
                      backgroundColor: 'rgba(0,0,0,0.50)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <span style={{ fontSize: '12px', color: '#FFFFFF', fontWeight: 700, fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif' }}>
                        {refs.length > 4 ? `${refs.length - 3}+` : `${refs.length}+`}
                      </span>
                    </div>
                  </div>
                );
              }

              if (img) {
                return (
                  <div
                    key={idx}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '4px',
                      position: 'relative',
                      overflow: 'hidden',
                      flexShrink: 0,
                      border: hoveredIdx === idx ? '1px solid #2DC3E1' : '1px solid rgba(255,255,255,0.06)',
                      transition: 'border-color 150ms',
                    }}
                  >
                    {img.url
                      ? <img src={img.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <div style={{ width: '100%', height: '100%', backgroundColor: img.bgColor ?? '#252525', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.50)', fontFamily: FONT }}>{(img.name ?? '?')[0]}</span>
                        </div>
                    }
                    {hoveredIdx === idx && (
                      <div
                        onClick={() => handleDelete(idx)}
                        style={{
                          position: 'absolute', top: '2px', right: '2px',
                          width: '16px', height: '16px',
                          backgroundColor: 'rgba(0,0,0,0.70)',
                          borderRadius: '3px',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                          <path d="M2 2L8 8M8 2L2 8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round"/>
                        </svg>
                      </div>
                    )}
                  </div>
                );
              }

              if (idx === refs.length && refs.length < 4) {
                return (
                  <div key={idx} ref={addBtnRef} style={{ display: 'inline-flex', flexShrink: 0 }}>
                    <AddSlotBtn
                      onClick={() => setDropdownOpen((v) => !v)}
                    />
                  </div>
                );
              }

              return null;
            })}
          </div>
        ))}
      </div>

      {modalOpen && (
        <MainRefModal
          refs={refs}
          onChange={onChange}
          assetPickerProps={assetPickerProps}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}

// ─── 主体参考弹窗 ─────────────────────────────────────────────────────────────

function MainRefModal({ refs, onChange, onClose, assetPickerProps = {} }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);

  function handleAssetConfirm(assets) {
    const newRefs = assets.map(a => ({ id: a.id, url: a.url ?? null, name: a.name, type: a.type ?? 'image' }));
    onChange([...refs, ...newRefs]);
  }

  function handleDelete(idx) {
    onChange(refs.filter((_, i) => i !== idx));
  }

  return (
    <>
      <AssetPickerModal
        accept="image"
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        onConfirm={handleAssetConfirm}
        {...assetPickerProps}
      />
      <div
        style={{
          position: 'fixed', inset: 0, zIndex: 200,
          backgroundColor: 'rgba(0,0,0,0.50)',
          backdropFilter: 'blur(20px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
        onClick={onClose}
      >
        <div
          style={{
            width: '800px',
            maxHeight: '600px',
            backgroundColor: '#161616',
            borderRadius: '16px',
            border: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px 16px' }}>
            <span style={{ fontSize: '16px', fontWeight: 500, color: '#FFFFFF', fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif' }}>
              主体参考
            </span>
            <div onClick={onClose} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '4px' }}>
              <IconClose />
            </div>
          </div>

          {/* content */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px 16px' }}>
            {refs.length === 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '200px', color: 'rgba(255,255,255,0.30)', fontSize: '14px', fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif' }}>
                暂无图片
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {refs.map((img, idx) => (
                  <div
                    key={img.id}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    style={{
                      width: '160px',
                      height: '120px',
                      borderRadius: '8px',
                      position: 'relative',
                      overflow: 'hidden',
                      border: hoveredIdx === idx ? '1px solid #2DC3E1' : '1px solid rgba(255,255,255,0.06)',
                      transition: 'border-color 150ms',
                    }}
                  >
                    <img src={img.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    {hoveredIdx === idx && (
                      <div
                        onClick={() => handleDelete(idx)}
                        style={{
                          position: 'absolute', top: '6px', right: '6px',
                          width: '24px', height: '24px',
                          backgroundColor: 'rgba(0,0,0,0.70)',
                          borderRadius: '4px',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <IconClose />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* footer */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 24px 20px' }}>
            <div
              onClick={() => setAssetPickerOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                height: '36px',
                paddingInline: '16px',
                gap: '4px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.12)',
                backgroundColor: 'rgba(255,255,255,0.04)',
                cursor: 'pointer',
                fontSize: '14px',
                color: 'rgba(255,255,255,0.80)',
                fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
              }}
            >
              从资产库添加
            </div>
            <div
              onClick={onClose}
              style={{
                display: 'flex',
                alignItems: 'center',
                height: '36px',
                paddingInline: '16px',
                borderRadius: '8px',
                backgroundColor: '#2DC3E1',
                border: '1px solid #FFFFFF33',
                cursor: 'pointer',
                fontSize: '14px',
                color: '#090909',
                fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
              }}
            >
              完成
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── 媒体列（分镜图 / 分镜视频）────────────────────────────────────────────────

function MediaViewModal({ url, onClose }) {
  const [closeHov, setCloseHov] = useState(false);
  const [doneHov, setDoneHov] = useState(false);
  const [donePressed, setDonePressed] = useState(false);
  return createPortal(
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
      onClick={onClose}
    >
      <div
        style={{ display: 'flex', flexDirection: 'column', width: '800px', height: '600px', borderRadius: '16px', overflow: 'hidden' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 24px', background: '#161616', borderRadius: '16px 16px 0 0', flexShrink: 0 }}>
          <span style={{ fontFamily: FONT_MEDIUM, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF' }}>查看</span>
          <div
            style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', borderRadius: '6px', background: closeHov ? '#FFFFFF14' : 'transparent', transition: 'background 120ms' }}
            onClick={onClose}
            onMouseEnter={() => setCloseHov(true)}
            onMouseLeave={() => setCloseHov(false)}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M12 4L4 12M4 4l8 8" stroke={closeHov ? '#FFFFFF' : '#FFFFFFCC'} strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>
        {/* image area */}
        <div style={{ flex: 1, display: 'flex', padding: '8px 24px', overflow: 'hidden', flexDirection: 'column', background: '#161616', minHeight: 0 }}>
          <img src={url} alt="" style={{ width: '100%', flex: 1, borderRadius: '8px', objectFit: 'contain', minHeight: 0 }} />
        </div>
        {/* footer */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', background: '#161616', borderRadius: '0 0 16px 16px', padding: '16px 24px', flexShrink: 0 }}>
          <div
            style={{ display: 'flex', flexDirection: 'column', height: '36px', flexShrink: 0, borderRadius: '8px', padding: '1px', backgroundImage: doneHov ? 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 45%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF1E, #FFFFFF1E)' : 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 30%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF14, #FFFFFF14)', boxShadow: '#00000066 3px 3px 8px', outline: '1px solid #00000080', cursor: 'pointer', transition: 'background-image 0.15s' }}
            onClick={onClose}
            onMouseEnter={() => setDoneHov(true)}
            onMouseLeave={() => { setDoneHov(false); setDonePressed(false); }}
            onMouseDown={() => setDonePressed(true)}
            onMouseUp={() => setDonePressed(false)}
          >
            <div style={{ display: 'flex', alignItems: 'center', flex: 1, alignSelf: 'stretch', borderRadius: '7px', gap: '4px', paddingInline: '15px', backgroundColor: donePressed ? '#222222' : doneHov ? '#1C1C1C' : '#161616', transition: 'background-color 0.1s' }}>
              <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}>完成</span>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function MediaIconBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        width: '24px', height: '24px',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: '4px',
        backgroundColor: hov ? 'rgba(255,255,255,0.20)' : 'rgba(0,0,0,0.50)',
        cursor: 'pointer',
        flexShrink: 0,
        transition: 'background-color 0.10s',
      }}
    >
      {children}
    </div>
  );
}

function MediaCol({ media, onUpload, accept, isVideo, label, onAIGenerate, shotMeta, onFinalizeChange }) {
  const [hovered, setHovered] = useState(false);
  const [viewUrl, setViewUrl] = useState(null);
  const [viewerShot, setViewerShot] = useState(null);
  const fileInputRef = useRef(null);

  function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    onUpload(file);
    e.target.value = '';
  }

  const isEmpty = !media;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch', flex: 1 }}>
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        style={{ display: 'none' }}
        onChange={handleFileSelect}
      />

      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={() => { if (!isEmpty) onAIGenerate?.(); }}
        style={{
          flex: 1,
          minHeight: 0,
          alignSelf: 'stretch',
          borderRadius: '6px',
          position: 'relative',
          overflow: 'hidden',
          cursor: isEmpty ? 'default' : 'pointer',
          ...(isEmpty ? {
            backgroundColor: '#1D1E1E',
            border: '1px dashed rgba(255,255,255,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          } : {
            border: `1px solid ${hovered ? 'rgba(45,195,225,0.50)' : 'rgba(255,255,255,0.06)'}`,
            transition: 'border-color 150ms',
          }),
        }}
      >
        {/* 有内容时展示 */}
        {!isEmpty && (
          isVideo ? (
            <video
              src={media.url}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
              muted
              playsInline
            />
          ) : (
            <img src={media.url} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          )
        )}

        {/* 有内容时 hover 右下角操作按钮 */}
        {!isEmpty && hovered && (
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            padding: '6px 6px',
            backgroundImage: 'linear-gradient(in oklab 0deg, oklab(0% 0 0 / 60%) 0%, oklab(0% 0 0 / 0%) 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px',
          }}>
            <MediaIconBtn onClick={(e) => { e.stopPropagation(); if (media?.url) {
              if (isVideo) {
                setViewerShot({
                  id: shotMeta?.id,
                  projectId: shotMeta?.projectId,
                  videoUrl: media.url,
                  assetId: media.assetId,
                  filename: media.name,
                  label: shotMeta?.label,
                  prompt: shotMeta?.prompt,
                  model: shotMeta?.model,
                  resolution: shotMeta?.resolution,
                  duration: shotMeta?.duration,
                  aspectRatio: shotMeta?.aspectRatio,
                  finalized: shotMeta?.finalized,
                  genParams: shotMeta?.genParams,
                });
              } else {
                setViewUrl(media.url);
              }
            }; }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M5.333 2H2.667C2.298 2 2 2.298 2 2.667V5.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M5.333 14H2.667C2.298 14 2 13.701 2 13.333V10.667" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10.667 14H13.333C13.701 14 14 13.701 14 13.333V10.667" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10.667 2H13.333C13.701 2 14 2.298 14 2.667V5.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </MediaIconBtn>
            <MediaIconBtn onClick={(e) => { e.stopPropagation(); if (media?.url) { const a = document.createElement('a'); a.href = media.url; a.download = media.name || 'download'; a.click(); } }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M8 2.667V10" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M5.333 7.333L8 10L10.667 7.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M2.667 12H13.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </MediaIconBtn>
          </div>
        )}

        {/* 空状态默认图标 */}
        {isEmpty && !hovered && (
          <div style={{
            width: '32px', height: '32px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            borderRadius: '8px',
            backgroundColor: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.06)',
          }}>
            {isVideo ? <IconVideoPlaceholder /> : <IconImagePlaceholder />}
          </div>
        )}

        {/* hover 时弹出按钮（仅空白虚线区域） */}
        {isEmpty && hovered && (
          <div
            onMouseDown={(e) => { e.stopPropagation(); onAIGenerate?.(); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '24px',
              paddingInline: '8px',
              borderRadius: '6px',
              backgroundColor: '#2DC3E1',
              border: '1px solid #FFFFFF33',
              outline: '1px solid rgba(0,0,0,0.50)',
              cursor: 'pointer',
              fontSize: '12px',
              color: '#090909',
              fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
              animation: 'slideUpBounce 300ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
              animationDelay: '0ms',
              opacity: 0,
              whiteSpace: 'nowrap',
            }}
          >
            {isVideo ? '创作视频' : '创作图片'}
          </div>
        )}
      </div>
      {viewUrl && <MediaViewModal url={viewUrl} onClose={() => setViewUrl(null)} />}
      {viewerShot && (
        <ShotViewerModal
          shot={viewerShot}
          onClose={() => setViewerShot(null)}
          onFinalizeChange={(_shotId, finalized, updatedShot) => {
            setViewerShot((prev) => {
              if (!prev) return prev;
              if (!updatedShot) {
                return { ...prev, finalized };
              }

              return {
                ...prev,
                finalized: updatedShot.storyboardVideo?.finalized ?? finalized,
                genParams: updatedShot.genParams,
                videoUrl: updatedShot.storyboardVideo?.url || prev.videoUrl,
                filename: updatedShot.storyboardVideo?.name || prev.filename,
                model: updatedShot.storyboardVideo?.model || prev.model,
                resolution: updatedShot.storyboardVideo?.resolution || prev.resolution,
                duration: updatedShot.storyboardVideo?.duration ?? prev.duration,
              };
            });

            if (updatedShot) {
              onFinalizeChange?.(updatedShot);
            }
          }}
        />
      )}
    </div>
  );
}

// ─── 镜头编号列 ───────────────────────────────────────────────────────────────

const NUMBER_BTNS = [
  { key: 'drag', icon: <IconDrag />, label: '拖拽移动卡片顺序' },
  { key: 'add', icon: <IconAdd />, label: '下方添加空分镜' },
  { key: 'copy', icon: <IconCopy />, label: '复制当前分镜' },
  { key: 'delete', icon: <IconDelete />, label: '删除分镜' },
];

function CardActionBtn({ btn, index, onAdd, onCopy, onDeleteRequest, onDragStart }) {
  const [hov, setHov] = useState(false);
  const [tooltipPos, setTooltipPos] = useState(null);
  const btnRef = useRef(null);

  function handleMouseEnter() {
    setHov(true);
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setTooltipPos({ top: rect.top + rect.height / 2, left: rect.right + 6 });
    }
  }

  function handleMouseLeave() {
    setHov(false);
    setTooltipPos(null);
  }

  return (
    <>
      <div
        ref={btnRef}
        draggable={btn.key === 'drag'}
        onDragStart={btn.key === 'drag' ? onDragStart : undefined}
        onClick={() => {
          if (btn.key === 'add') onAdd?.();
          if (btn.key === 'copy') onCopy?.();
          if (btn.key === 'delete') onDeleteRequest?.();
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{
          width: '24px',
          height: '24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '4px',
          cursor: btn.key === 'drag' ? 'grab' : 'pointer',
          backgroundColor: hov ? 'rgba(255,255,255,0.08)' : 'transparent',
          animation: 'slideDownBounce 300ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
          animationDelay: `${index * 50}ms`,
          opacity: 0,
          transition: 'background-color 0.10s',
        }}
      >
        {btn.icon}
      </div>
      {hov && tooltipPos && createPortal(
        <div
          style={{
            position: 'fixed',
            top: tooltipPos.top,
            left: tooltipPos.left,
            transform: 'translateY(-50%)',
            zIndex: 9999,
            pointerEvents: 'none',
            backgroundColor: '#090909',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '4px',
            padding: '5px 8px',
            fontSize: '12px',
            lineHeight: '16px',
            color: 'rgba(255,255,255,0.60)',
            fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 24px var(--color-shadow)',
          }}
        >
          {btn.label}
        </div>,
        document.body
      )}
    </>
  );
}

function NumberCol({ number, isHovered, onAdd, onCopy, onDeleteRequest, onDragStart }) {
  return (
    <div
      style={{
        width: '40px',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: isHovered ? 'flex-start' : 'center',
        paddingTop: isHovered ? '12px' : 0,
        paddingBottom: isHovered ? '12px' : 0,
        gap: '6px',
        borderRight: '1px solid rgba(255,255,255,0.08)',
        backgroundColor: isHovered ? '#111111' : 'transparent',
        borderTopLeftRadius: '12px',
        borderBottomLeftRadius: '12px',
        transition: 'background-color 150ms',
        overflow: 'hidden',
      }}
    >
      {!isHovered && (
        <span style={{
          fontSize: '14px',
          fontWeight: 700,
          color: '#FFFFFF',
          fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
        }}>
          {String(number).padStart(2, '0')}
        </span>
      )}
      {isHovered && NUMBER_BTNS.map((btn, i) => (
        <CardActionBtn
          key={btn.key}
          btn={btn}
          index={i}
          onAdd={onAdd}
          onCopy={onCopy}
          onDeleteRequest={onDeleteRequest}
          onDragStart={onDragStart}
        />
      ))}
    </div>
  );
}

// ─── 画面描述列 ───────────────────────────────────────────────────────────────

function DescriptionCol({ shot, onChange }) {
  const [activeParam, setActiveParam] = useState(null);
  const triggerRefs = useRef({});

  function updateParam(field, val) {
    onChange({ ...shot, params: { ...shot.params, [field]: val } });
  }

  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      padding: '12px',
      borderRight: '1px solid rgba(255,255,255,0.08)',
      overflow: 'hidden',
      alignSelf: 'stretch',
    }}>
      <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.60)', fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif', flexShrink: 0 }}>
        画面描述
      </span>
      <EditableText
        value={shot.description}
        onChange={(v) => onChange({ ...shot, description: v })}
        placeholder="描述画面内容…"
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', flexShrink: 0 }}>
        {Object.entries(PARAM_LABELS).map(([field, label]) => (
          <div key={field} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <span
              ref={(el) => { triggerRefs.current[field] = el; }}
              onClick={() => setActiveParam(activeParam === field ? null : field)}
              style={{
                fontSize: '12px',
                color: 'rgba(255,255,255,0.60)',
                cursor: 'pointer',
                fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
              }}
            >
              {label}：
            </span>
            <span
              onClick={() => setActiveParam(activeParam === field ? null : field)}
              style={{
                fontSize: '12px',
                color: '#FFFFFF',
                cursor: 'pointer',
                fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
              }}
            >
              {shot.params[field] || '—'}
            </span>
            {activeParam === field && (
              <ParamSelect
                field={field}
                value={shot.params[field]}
                onChange={(v) => updateParam(field, v)}
                onClose={() => setActiveParam(null)}
                triggerRef={{ current: triggerRefs.current[field] }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 文本编辑列（光影 / 环境音）──────────────────────────────────────────────

function TextEditCol({ label, value, onChange, isLast = false }) {
  return (
    <div style={{
      width: 'calc(5.695% - 1px)',
      minWidth: '80px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      padding: '12px',
      borderRight: isLast ? 'none' : '1px solid rgba(255,255,255,0.08)',
      overflow: 'hidden',
      alignSelf: 'stretch',
    }}>
      <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.60)', fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif', flexShrink: 0 }}>
        {label}
      </span>
      <EditableText value={value} onChange={onChange} placeholder="点击编辑…" />
    </div>
  );
}

// ─── 旁白配音列容器 ───────────────────────────────────────────────────────────

function NarrationColWrapper({ shot, onChange, chars, globalVoiceParams, onSaveGlobalVoice }) {
  return (
    <NarrationCol
      segments={shot.narration.segments}
      onChange={(segs) => onChange({ ...shot, narration: { segments: segs } })}
      chars={chars}
      globalVoiceParams={globalVoiceParams}
      onSaveGlobalVoice={onSaveGlobalVoice}
    />
  );
}

// ─── 主体参考列容器 ───────────────────────────────────────────────────────────

function MainRefColWrapper({ shot, onChange, chars, assetPickerProps = {} }) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      padding: '12px',
      borderRight: '1px solid rgba(255,255,255,0.08)',
      alignItems: 'flex-start',
      flexShrink: 0,
    }}>
      <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.60)', fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif' }}>
        主体参考
      </span>
      <MainRefCol
        refs={shot.mainRefs}
        onChange={(refs) => onChange({ ...shot, mainRefs: refs })}
        chars={chars}
        assetPickerProps={assetPickerProps}
      />
    </div>
  );
}

// ─── 媒体列容器 ───────────────────────────────────────────────────────────────

function MediaColWrapper({
  label,
  media,
  onUpload,
  accept,
  isVideo,
  isLast = false,
  onAIGenerate,
  shotMeta,
  onFinalizeChange,
}) {
  return (
    <div style={{
      width: 'calc(15% - 1px)',
      minWidth: '160px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      padding: '12px',
      borderRight: isLast ? 'none' : '1px solid rgba(255,255,255,0.08)',
      alignSelf: 'stretch',
    }}>
      <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.60)', fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif', flexShrink: 0 }}>
        {label}
      </span>
      <MediaCol
        media={media}
        onUpload={onUpload}
        accept={accept}
        isVideo={isVideo}
        label={label}
        onAIGenerate={onAIGenerate}
        shotMeta={shotMeta}
        onFinalizeChange={onFinalizeChange}
      />
    </div>
  );
}

// ─── 分镜行 ───────────────────────────────────────────────────────────────────

function ShotRow({
  shot,
  onChange,
  onAdd,
  onCopy,
  onDelete,
  chars,
  isDragging,
  onDragStart,
  onDragOver,
  onDrop,
  insertBefore,
  insertAfter,
  onGenerateImage,
  onGenerateVideo,
  globalVoiceParams,
  onSaveGlobalVoice,
  onFinalizeChange,
  assetPickerProps = {},
}) {
  const [hovered, setHovered] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <>
      {/* insertion line above */}
      {insertBefore && (
        <div style={{ height: '2px', borderRadius: '1px', backgroundColor: '#2DC3E1', flexShrink: 0, marginBlock: '-4px', zIndex: 10 }} />
      )}
      <div
        draggable
        onDragStart={onDragStart}
        onDragOver={(e) => { e.preventDefault(); onDragOver?.(); }}
        onDrop={(e) => { e.preventDefault(); onDrop?.(); }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: 'flex',
          minHeight: '140px',
          height: '140px',
          borderRadius: '12px',
          backgroundColor: '#1D1E1E',
          border: `1px solid ${hovered ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.08)'}`,
          boxShadow: hovered ? 'rgba(0,0,0,0.50) 0px 0px 30px' : 'none',
          flexShrink: 0,
          transition: 'border-color 150ms, box-shadow 150ms, opacity 150ms',
          overflow: 'hidden',
          opacity: isDragging ? 0.40 : 1,
        }}
      >
        <NumberCol
          number={shot.number}
          isHovered={hovered}
          onAdd={onAdd}
          onCopy={onCopy}
          onDeleteRequest={() => setConfirmDelete(true)}
          onDragStart={onDragStart}
        />
        <DescriptionCol shot={shot} onChange={onChange} />
        <TextEditCol
          label="光影"
          value={shot.lightShadow}
          onChange={(v) => onChange({ ...shot, lightShadow: v })}
        />
        <TextEditCol
          label="环境音"
          value={shot.ambientSound}
          onChange={(v) => onChange({ ...shot, ambientSound: v })}
        />
        <NarrationColWrapper shot={shot} onChange={onChange} chars={chars} globalVoiceParams={globalVoiceParams} onSaveGlobalVoice={onSaveGlobalVoice} />
        <MainRefColWrapper shot={shot} onChange={onChange} chars={chars} assetPickerProps={assetPickerProps} />
        <MediaColWrapper
          label="分镜图"
          media={shot.storyboardImage}
          onUpload={async (file) => {
            if (!(file instanceof File)) return;
            const updatedShot = await apiUploadFile(shot.projectId, shot.id, file);
            onChange({ ...updatedShot, __skipRemoteUpdate: true });
          }}
          accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,.svg"
          isVideo={false}
          onAIGenerate={onGenerateImage}
        />
        <MediaColWrapper
          label="分镜视频"
          media={shot.storyboardVideo}
          onUpload={async (file) => {
            if (!(file instanceof File)) return;
            const updatedShot = await apiUploadVideo(shot.projectId, shot.id, file);
            onChange({ ...updatedShot, __skipRemoteUpdate: true });
          }}
          accept=".mp4,.webm,.mov"
          isVideo={true}
          isLast={true}
          onAIGenerate={onGenerateVideo}
          onFinalizeChange={onFinalizeChange}
          shotMeta={{
            id: shot.id,
            projectId: shot.projectId,
            label: `镜头 ${String(shot.number).padStart(2, '0')}`,
            prompt: shot.description,
            model: shot.storyboardVideo?.model ?? '—',
            resolution: shot.storyboardVideo?.resolution ?? '—',
            duration: shot.params?.duration ? parseFloat(shot.params.duration) : undefined,
            aspectRatio: '16:9',
            finalized: shot.storyboardVideo?.finalized ?? false,
            genParams: shot.genParams,
          }}
        />
      </div>
      {confirmDelete && (
        <DeleteConfirmModal
          shotNumber={shot.number}
          onConfirm={() => { setConfirmDelete(false); onDelete?.(); }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
      {/* insertion line below */}
      {insertAfter && (
        <div style={{ height: '2px', borderRadius: '1px', backgroundColor: '#2DC3E1', flexShrink: 0, marginBlock: '-4px', zIndex: 10 }} />
      )}
    </>
  );
}

const EPISODES = [];
function replaceShotInList(list, nextShot) {
  return list.map((item) => (item.id === nextShot.id ? nextShot : item));
}

// ─── 主页面 ───────────────────────────────────────────────────────────────────

export default function StoryboardPage({
  projectId = '',
  projectName = '',
  chars = [],
  scenes = [],
  props = [],
  episodes = EPISODES,
  selectedEpisodeId = null,
  onUnlockStep,
  onEditingReadyChange,
  onVideoGenerated,
  onStartEdit,
}) {
  const availableEpisodes = episodes.length > 0 ? episodes : EPISODES;
  const [shots, setShots] = useState([]);
  const [globalVoiceParams, setGlobalVoiceParams] = useState({});
  const [activeEpisodeId, setActiveEpisodeId] = useState(
    () => selectedEpisodeId || getEpisodeValue(availableEpisodes[0]) || null,
  );
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null);
  const [generatingImages, setGeneratingImages] = useState(false);
  const [generatingVideos, setGeneratingVideos] = useState(false);
  const [toast, setToast] = useState(null);
  const [showImageModal, setShowImageModal] = useState(false);
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [batchExpanded, setBatchExpanded] = useState(false);
  const batchBtnRef = useRef(null);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [imagePanel, setImagePanel] = useState(null);
  const [videoPanel, setVideoPanel] = useState(null);
  const [genImageHistoryMap, setGenImageHistoryMap] = useState({});
  const [imageModelOptions, setImageModelOptions] = useState([]);
  const [videoModelOptions, setVideoModelOptions] = useState([]);
  const [projectAssets, setProjectAssets] = useState(() => emptyProjectAssetGroups());
  const [creativeAssets, setCreativeAssets] = useState(() => emptyCreativeAssetGroups());

  const activeEpisodeIndex = availableEpisodes.findIndex(
    (episode) => getEpisodeValue(episode) === activeEpisodeId,
  );
  const hasGeneratedVideoShots = useMemo(
    () => shots.some((shot) => Boolean(shot?.storyboardVideo?.url)),
    [shots],
  );

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2500);
  }

  const refreshShots = useCallback(async () => {
    if (!projectId) {
      setShots([]);
      return;
    }

    try {
      const list = await apiGetShots(projectId, activeEpisodeId || undefined);
      setShots(list);
    } catch (error) {
      setShots([]);
      showToast(error?.message || '分镜加载失败', 'warning');
    }
  }, [projectId, activeEpisodeId]);

  useEffect(() => {
    refreshShots();
  }, [refreshShots]);

  useEffect(() => {
    if (selectedEpisodeId) {
      setActiveEpisodeId(selectedEpisodeId);
      return;
    }

    if (
      availableEpisodes.length > 0 &&
      !availableEpisodes.some((episode) => getEpisodeValue(episode) === activeEpisodeId)
    ) {
      setActiveEpisodeId(getEpisodeValue(availableEpisodes[0]) || null);
    }
  }, [selectedEpisodeId, availableEpisodes, activeEpisodeId]);

  useEffect(() => {
    apiGetModels('image').then(setImageModelOptions).catch(() => setImageModelOptions([]));
    apiGetModels('video').then(setVideoModelOptions).catch(() => setVideoModelOptions([]));
  }, []);

  useEffect(() => {
    if (!projectId) {
      setProjectAssets(emptyProjectAssetGroups());
      setCreativeAssets(emptyCreativeAssetGroups());
      return;
    }

    let cancelled = false;

    async function loadAssetPickerData() {
      try {
        const [nextProjectAssets, nextCreativeAssets] = await Promise.all([
          apiGetProjectAssets(projectId),
          apiGetCreativeAssets(),
        ]);

        if (cancelled) return;
        setProjectAssets(nextProjectAssets);
        setCreativeAssets(nextCreativeAssets);
      } catch (error) {
        if (cancelled) return;
        setProjectAssets(emptyProjectAssetGroups());
        setCreativeAssets(emptyCreativeAssetGroups());
        showToast(error?.message || '资产加载失败', 'warning');
      }
    }

    loadAssetPickerData();

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const assetPickerProps = {
    projects: projectId ? [{ id: projectId, name: projectName || '当前项目' }] : [],
    projectAssetsMap: projectId ? { [projectId]: projectAssets } : {},
    creativeAssets,
  };

  useEffect(() => {
    if (!batchExpanded) return;
    function handleMouseDown(e) {
      if (batchBtnRef.current && !batchBtnRef.current.contains(e.target)) {
        setBatchExpanded(false);
      }
    }
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [batchExpanded]);

  async function startBatchGenImages(params = {}) {
    if (generatingImages || !projectId) return;
    setGeneratingImages(true);

    try {
      for (const shot of shots) {
        const updatedShot = await apiGenerateImage(projectId, shot.id, {
          count: params.count,
          model: params.model,
          resolution: params.resolution,
          prompt: shot.description,
        });
        setShots((prev) => replaceShotInList(prev, updatedShot));
        const generatedUrls = Array.isArray(updatedShot?.genParams?.generated_images)
          ? updatedShot.genParams.generated_images.map((item) => item?.url).filter(Boolean)
          : [updatedShot?.storyboardImage?.url].filter(Boolean);
        if (generatedUrls.length) {
          setGenImageHistoryMap((prev) => ({
            ...prev,
            [shot.id]: [
              ...generatedUrls.map((url, index) => ({
                id: `${shot.id}-${index}-${url}`,
                url,
                settled: index === 0,
              })),
              ...(prev[shot.id] ?? []).filter((item) => !generatedUrls.includes(item.url)),
            ],
          }));
        }
      }
      showToast('分镜图生成完成');
    } catch (error) {
      showToast(error?.message || '分镜图生成失败', 'warning');
    } finally {
      setGeneratingImages(false);
    }
  }

  async function startBatchGenVideos(params = {}) {
    if (generatingVideos || !projectId) return;
    setGeneratingVideos(true);

    try {
      for (const shot of shots) {
        const updatedShot = await apiGenerateVideo(projectId, shot.id, {
          model: params.model,
          quality: params.quality,
          sound: params.sound,
          prompt: shot.description,
        });
        setShots((prev) => replaceShotInList(prev, updatedShot));
      }
      onVideoGenerated?.(activeEpisodeIndex);
      showToast('分镜视频生成完成');
    } catch (error) {
      showToast(error?.message || '分镜视频生成失败', 'warning');
    } finally {
      setGeneratingVideos(false);
    }
  }

  function handleBatchDownload() {
    const assets = shots.flatMap((s) => {
      const items = [];
      if (s.storyboardImage?.url) items.push({ url: s.storyboardImage.url, name: `shot-${s.number}-image.jpg` });
      if (s.storyboardVideo?.url) items.push({ url: s.storyboardVideo.url, name: `shot-${s.number}-video.mp4` });
      return items;
    });
    if (assets.length === 0) { showToast('暂无可下载的素材', 'warning'); return; }
    assets.forEach(({ url, name }) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });
    showToast(`已下载 ${assets.length} 个素材`, 'success');
  }

  function handleStartEdit() {
    if (!hasGeneratedVideoShots) {
      showToast('请先生成至少一个分镜视频，再进入剪辑成片', 'warning');
      return;
    }

    onStartEdit?.();
  }

  useEffect(() => {
    if (shots.length > 0) onUnlockStep?.('storyboard');
  }, [shots.length]);

  useEffect(() => {
    onEditingReadyChange?.(hasGeneratedVideoShots);
    if (hasGeneratedVideoShots) {
      onUnlockStep?.('edit');
    }
  }, [hasGeneratedVideoShots, onEditingReadyChange, onUnlockStep]);

  async function updateShot(id, next) {
    const nextShot = next?.__skipRemoteUpdate
      ? { ...next, __skipRemoteUpdate: undefined }
      : next;
    setShots((prev) => prev.map((s) => (s.id === id ? nextShot : s)));

    if (next?.__skipRemoteUpdate || !projectId) return;

    try {
      const updatedShot = await apiUpdateShot(projectId, id, {
        ...nextShot,
        globalVoiceParams,
      });
      setShots((prev) => replaceShotInList(prev, updatedShot));
    } catch (error) {
      await refreshShots();
      showToast(error?.message || '分镜保存失败', 'warning');
    }
  }

  async function addShotAfter(id) {
    if (!projectId) return;

    try {
      await apiCreateShot(projectId, {
        episodeId: activeEpisodeId || null,
        anchorShotId: id,
        position: 'below',
      });
      await refreshShots();
    } catch (error) {
      showToast(error?.message || '新增镜头失败', 'warning');
    }
  }

  async function copyShot(id) {
    if (!projectId) return;

    try {
      await apiCreateShot(projectId, {
        episodeId: activeEpisodeId || null,
        anchorShotId: id,
        position: 'below',
        cloneFromShotId: id,
      });
      await refreshShots();
    } catch (error) {
      showToast(error?.message || '复制镜头失败', 'warning');
    }
  }

  async function deleteShot(id) {
    if (!projectId) return;

    try {
      await apiDeleteShot(projectId, id);
      await refreshShots();
    } catch (error) {
      showToast(error?.message || '删除镜头失败', 'warning');
    }
  }

  async function addNewShot() {
    if (!projectId) return;

    try {
      await apiCreateShot(projectId, {
        episodeId: activeEpisodeId || null,
      });
      await refreshShots();
    } catch (error) {
      showToast(error?.message || '新增镜头失败', 'warning');
    }
  }

  async function handleDrop(targetId) {
    if (!dragId || dragId === targetId) { setDragId(null); setOverId(null); return; }
    const reorderedShots = (() => {
      const dragIdx = shots.findIndex((s) => s.id === dragId);
      if (dragIdx === -1) return shots;
      const next = [...shots];
      const [dragged] = next.splice(dragIdx, 1);
      if (targetId === '__before_first') {
        next.unshift(dragged);
      } else if (targetId === '__after_last') {
        next.push(dragged);
      } else {
        const targetIdx = next.findIndex((s) => s.id === targetId);
        if (targetIdx === -1) return shots;
        next.splice(targetIdx, 0, dragged);
      }
      return next.map((s, i) => ({ ...s, number: i + 1 }));
    })();
    setShots(reorderedShots);

    if (projectId) {
      try {
        await apiReorderShots(projectId, reorderedShots.map((shot) => shot.id));
      } catch (error) {
        await refreshShots();
        showToast(error?.message || '分镜排序失败', 'warning');
      }
    }

    setDragId(null);
    setOverId(null);
  }

  return (
    <>
    <div style={{
      position: 'absolute',
      inset: 0,
      marginBottom: '24px',
      marginRight: '32px',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      backgroundColor: '#161616',
      borderRadius: '16px',
      border: '1px solid rgba(255,255,255,0.08)',
      padding: '24px',
      overflow: 'hidden',
      boxSizing: 'border-box',
    }}>
      {/* toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '14px', color: 'rgba(255,255,255,0.45)', fontFamily: FONT }}>
            {projectName}
          </span>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
            <path d="M5.5 3.5L9 7L5.5 10.5" stroke="#FFFFFF40" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <EpisodeSelector episodes={availableEpisodes} value={activeEpisodeId} onChange={setActiveEpisodeId} />
        </div>
        <div ref={batchBtnRef} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {batchExpanded ? (
            <>
              <GhostBtn icon={<IconBatchImage />} onClick={() => { setBatchExpanded(false); setShowImageModal(true); }} loading={generatingImages || generatingVideos} disabled={generatingImages || generatingVideos}>批量生成分镜图</GhostBtn>
              <GhostBtn icon={<IconBatchVideo />} onClick={() => { setBatchExpanded(false); setShowVideoModal(true); }} loading={generatingImages || generatingVideos} disabled={generatingImages || generatingVideos}>批量生成分镜视频</GhostBtn>
            </>
          ) : (
            <GhostBtn icon={<IconBatchImage />} onClick={() => setBatchExpanded(true)} loading={generatingImages || generatingVideos} disabled={generatingImages || generatingVideos}>批量生成</GhostBtn>
          )}
          <GhostBtn icon={<IconDownload />} onClick={() => setShowDownloadModal(true)} disabled={generatingImages || generatingVideos}>批量下载</GhostBtn>
          <PrimaryBtn icon={<IconEdit />} onClick={handleStartEdit}>开始剪辑</PrimaryBtn>
        </div>
      </div>

      {/* 分镜标题 + 镜头数 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
        <span style={{ fontFamily: FONT_MEDIUM, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF', fontWeight: 500 }}>
          分镜
        </span>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '18px', height: '16px', borderRadius: '999px', padding: '0 5px', backgroundColor: 'rgba(255,255,255,0.10)' }}>
          <span style={{ fontSize: '11px', lineHeight: '100%', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>{shots.length}</span>
        </div>
      </div>

      {/* 分镜列表 */}
      <div
        style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}
        onDragEnd={() => { setDragId(null); setOverId(null); }}
      >
        {/* top sentinel — drop zone for placing before the first card */}
        {dragId && (
          <div
            style={{ height: '8px', flexShrink: 0, marginBottom: '-8px' }}
            onDragOver={(e) => { e.preventDefault(); setOverId('__before_first'); }}
            onDrop={(e) => { e.preventDefault(); handleDrop('__before_first'); }}
          />
        )}
        {shots.map((shot, idx) => (
          <ShotRow
            key={shot.id}
            shot={shot}
            onChange={(next) => updateShot(shot.id, next)}
            onAdd={() => addShotAfter(shot.id)}
            onCopy={() => copyShot(shot.id)}
            onDelete={() => deleteShot(shot.id)}
            chars={chars}
            isDragging={dragId === shot.id}
            insertBefore={(overId === shot.id || (overId === '__before_first' && idx === 0)) && dragId !== shot.id}
            insertAfter={overId === '__after_last' && idx === shots.length - 1 && dragId !== shot.id}
            onDragStart={() => setDragId(shot.id)}
            onDragOver={() => { if (dragId && dragId !== shot.id) setOverId(shot.id); }}
            onDrop={() => handleDrop(shot.id)}
            onGenerateImage={() => setImagePanel({ shot })}
            onGenerateVideo={() => setVideoPanel({ shot, nextShot: shots[idx + 1] ?? null })}
            globalVoiceParams={globalVoiceParams}
            onSaveGlobalVoice={(role, params) => setGlobalVoiceParams((prev) => ({ ...prev, [role]: params }))}
            onFinalizeChange={(updatedShot) => updateShot(shot.id, { ...updatedShot, __skipRemoteUpdate: true })}
            assetPickerProps={assetPickerProps}
          />
        ))}
        {/* bottom sentinel — drop zone for placing after the last card */}
        {dragId && (
          <div
            style={{ height: '40px', flexShrink: 0 }}
            onDragOver={(e) => { e.preventDefault(); setOverId('__after_last'); }}
            onDrop={(e) => { e.preventDefault(); handleDrop('__after_last'); }}
          />
        )}

        {/* 新增行按钮 */}
        <div
          onClick={addNewShot}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '40px',
            borderRadius: '12px',
            border: '1px dashed rgba(255,255,255,0.12)',
            cursor: 'pointer',
            flexShrink: 0,
            gap: '6px',
            color: 'rgba(255,255,255,0.40)',
            fontSize: '14px',
            fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
            transition: 'border-color 150ms, color 150ms',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)';
            e.currentTarget.style.color = 'rgba(255,255,255,0.70)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)';
            e.currentTarget.style.color = 'rgba(255,255,255,0.40)';
          }}
        >
          <IconPlus color="currentColor" />
          添加镜头
        </div>
      </div>
    </div>
    {showImageModal && (
      <BatchImageModal
        shotCount={shots.length}
        onClose={() => setShowImageModal(false)}
        onConfirm={startBatchGenImages}
      />
    )}
    {showVideoModal && (
      <BatchVideoModal
        shotCount={shots.length}
        onClose={() => setShowVideoModal(false)}
        onConfirm={startBatchGenVideos}
      />
    )}
    {showDownloadModal && (
      <BatchDownloadModal
        shots={shots}
        onClose={() => setShowDownloadModal(false)}
        onConfirm={(items) => {
          items.forEach(({ url, name }) => {
            const a = document.createElement('a');
            a.href = url;
            a.download = name;
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          });
          if (items.length > 0) showToast(`已下载 ${items.length} 个素材`, 'success');
        }}
      />
    )}
    {imagePanel && (
      <GenerateImagePanel
        shot={imagePanel.shot}
        chars={chars}
        scenes={scenes}
        props={props}
        assetPickerProps={assetPickerProps}
        modelOptions={imageModelOptions}
        generatedImages={genImageHistoryMap[imagePanel.shot?.id] ?? []}
        onSetGeneratedImages={(updater) => {
          const shotId = imagePanel.shot?.id;
          setGenImageHistoryMap((prev) => ({
            ...prev,
            [shotId]: typeof updater === 'function' ? updater(prev[shotId] ?? []) : updater,
          }));
        }}
        onClose={() => setImagePanel(null)}
        onGenerate={async (params) => {
          const shot = imagePanel.shot;
          let latestShot = shot;

          if (Array.isArray(params.refImages) && params.refImages.length > 0) {
            latestShot = await apiUpdateShot(projectId, shot.id, {
              mainRefs: params.refImages,
            });
            setShots((prev) => replaceShotInList(prev, latestShot));
            setImagePanel((prev) => (prev?.shot?.id === shot.id ? { ...prev, shot: latestShot } : prev));
          }

          const updatedShot = await apiGenerateImage(projectId, latestShot.id, params);
          setShots((prev) => replaceShotInList(prev, updatedShot));
          setImagePanel((prev) => (prev?.shot?.id === shot.id ? { ...prev, shot: updatedShot } : prev));
          const generatedUrls = Array.isArray(updatedShot?.genParams?.generated_images)
            ? updatedShot.genParams.generated_images.map((item) => item?.url).filter(Boolean)
            : [updatedShot?.storyboardImage?.url].filter(Boolean);
          setGenImageHistoryMap((prev) => {
            const shotId = shot.id;
            const current = prev[shotId] ?? [];
            return {
              ...prev,
              [shotId]: [
                ...generatedUrls.map((url, index) => ({
                  id: `${shotId}-${index}-${url}`,
                  url,
                  settled: index === 0,
                })),
                ...current.filter((item) => !generatedUrls.includes(item.url)),
              ],
            };
          });
          showToast('分镜图生成完成');
          return {
            url: generatedUrls[0] || null,
            urls: generatedUrls,
          };
        }}
      />
    )}
    {videoPanel && (
      <GenerateVideoPanel
        shot={videoPanel.shot}
        nextShot={videoPanel.nextShot}
        chars={chars}
        scenes={scenes}
        props={props}
        assetPickerProps={assetPickerProps}
        modelOptions={videoModelOptions}
        onClose={() => setVideoPanel(null)}
        onGenerate={async (params) => {
          const shot = videoPanel.shot;
          const nextMainRefs = [params.referenceSubject, params.referenceImage].filter(Boolean);

          if (nextMainRefs.length > 0) {
            const shotWithRefs = await apiUpdateShot(projectId, shot.id, {
              mainRefs: nextMainRefs,
            });
            setShots((prev) => replaceShotInList(prev, shotWithRefs));
            setVideoPanel((prev) => (prev?.shot?.id === shot.id ? { ...prev, shot: shotWithRefs } : prev));
          }

          const updatedShot = await apiGenerateVideo(projectId, shot.id, params);
          setShots((prev) => replaceShotInList(prev, updatedShot));
          setVideoPanel((prev) => (prev?.shot?.id === shot.id ? { ...prev, shot: updatedShot } : prev));
          showToast('分镜视频生成完成');
          onVideoGenerated?.(activeEpisodeIndex);
          return {
            url: updatedShot.storyboardVideo?.url || null,
            assetId: updatedShot.storyboardVideo?.assetId || undefined,
            name: updatedShot.storyboardVideo?.name || '',
          };
        }}
      />
    )}
    {toast && createPortal(
      <div style={{
        position: 'fixed',
        top: '25vh',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        pointerEvents: 'none',
        animation: 'slideUpBounce 250ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
      }}>
        <div className="flex items-center gap-[8px] px-[16px] py-[8px] rounded-medium bg-toast-bg backdrop-blur-[20px]" style={{ whiteSpace: 'nowrap' }}>
          {toast.type === 'success' && (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
              <path d="M8 14.667C9.841 14.667 11.508 13.921 12.714 12.714C13.921 11.508 14.667 9.841 14.667 8C14.667 6.159 13.921 4.492 12.714 3.286C11.508 2.08 9.841 1.333 8 1.333C6.159 1.333 4.492 2.08 3.286 3.286C2.08 4.492 1.333 6.159 1.333 8C1.333 9.841 2.08 11.508 3.286 12.714C4.492 13.921 6.159 14.667 8 14.667Z" fill="#52BF92" stroke="#52BF92" strokeWidth="1.333" strokeLinejoin="round" />
              <path d="M5.333 8L7.333 10L11.333 6" stroke="#FFFFFF" strokeWidth="1.333" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {toast.type === 'warning' && (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
              <path d="M8 14.667C9.841 14.667 11.508 13.921 12.714 12.714C13.921 11.508 14.667 9.841 14.667 8C14.667 6.159 13.921 4.492 12.714 3.286C11.508 2.08 9.841 1.333 8 1.333C6.159 1.333 4.492 2.08 3.286 3.286C2.08 4.492 1.333 6.159 1.333 8C1.333 9.841 2.08 11.508 3.286 12.714C4.492 13.921 6.159 14.667 8 14.667Z" fill="#EB8B14" stroke="#EB8B14" strokeWidth="1.333" strokeLinejoin="round" />
              <path fillRule="evenodd" clipRule="evenodd" d="M8 12.333C8.46 12.333 8.833 11.96 8.833 11.5C8.833 11.04 8.46 10.667 8 10.667C7.54 10.667 7.167 11.04 7.167 11.5C7.167 11.96 7.54 12.333 8 12.333Z" fill="#FFFFFF" />
              <path d="M8 4V9.333" stroke="#FFFFFF" strokeWidth="1.333" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          <span className="text-text-primary text-font-size-16 font-font-weight-regular" style={{ fontFamily: FONT }}>
            {toast.msg}
          </span>
        </div>
      </div>,
      document.body
    )}
  </>
  );
}

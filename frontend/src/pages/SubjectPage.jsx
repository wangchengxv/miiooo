import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import BatchGenerateModal from '../components/BatchGenerateModal';
import AssetPickerModal from '../components/AssetPickerModal';
import {
  apiBatchGenerate,
  apiBindSubjectReferenceImages,
  apiCreateSubject,
  apiDownloadSubjectImage,
  apiDeleteSubject,
  apiGenerateSubjectImage,
  apiGetEpisodes,
  apiGetSubjectDetail,
  apiGetModels,
  apiGetSubjectImages,
  apiGetSubjects,
  apiGetVoices,
  apiSetPrimarySubjectImage,
  apiUploadSubjectReferenceImage,
  apiUpdateSubject,
} from '../api/subject';
import { apiGenerateStoryboardsFromEpisode } from '../api/storyboard';
import {
  buildImageCapabilityCorrectionMessage,
  resolveImageSelection,
} from '../api/modelCapabilities';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
const DEFAULT_SUBJECT_NAME = {
  char: '未命名角色',
  scene: '未命名场景',
  prop: '未命名道具',
};

function getDefaultSubjectName(type, subjects = []) {
  const baseName = DEFAULT_SUBJECT_NAME[type] || '未命名主体';
  const existingNames = new Set(
    subjects
      .map((subject) => subject?.name?.trim())
      .filter(Boolean),
  );

  if (!existingNames.has(baseName)) {
    return baseName;
  }

  let index = 2;
  while (existingNames.has(`${baseName}${index}`)) {
    index += 1;
  }

  return `${baseName}${index}`;
}

// ── Ghost button (添加角色 / 批量生成角色) ─────────────────────────────────

function GhostButton({ icon, label, fontSize = 14, onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      className="flex flex-col shrink-0 rounded-[8px] cursor-pointer"
      style={{
        height: '36px',
        padding: '1px',
        backgroundImage: hovered
          ? 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 45%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF1E, #FFFFFF1E)'
          : 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 30%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF14, #FFFFFF14)',
        boxShadow: '#00000066 3px 3px 8px',
        outline: '1px solid #00000080',
        transition: 'background-image 0.15s',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      <div
        className="flex items-center flex-1 self-stretch rounded-[7px] gap-[4px] px-[15px]"
        style={{ backgroundColor: hovered ? '#1C1C1C' : '#161616' }}
      >
        {icon}
        <span
          className="inline-block w-max shrink-0 text-white"
          style={{ fontFamily: FONT, fontSize: `${fontSize}px`, lineHeight: '18px' }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

// ── Primary button (开始智能分镜) ──────────────────────────────────────────

function PrimaryButton({ icon, label, onClick }) {
  const [pressed, setPressed] = useState(false);
  return (
    <div
      className="flex items-center shrink-0 rounded-[8px] gap-[4px] px-[16px] cursor-pointer border border-solid border-[#FFFFFF33] bg-origin-border [outline:1px_solid_#00000080]"
      style={{
        height: '36px',
        backgroundColor: pressed ? '#1E9BB5' : '#2DC3E1',
        backgroundImage: 'linear-gradient(in oklab 107.51deg, oklab(84.6% -0.114 0.031 / 30%) 8.14%, oklab(84.6% -0.114 0.031 / 0%) 54.48%)',
        transition: 'background-color 0.1s',
      }}
      onMouseEnter={(e) => { if (!pressed) e.currentTarget.style.backgroundColor = '#52D4ED'; }}
      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = pressed ? '#1E9BB5' : '#2DC3E1'; setPressed(false); }}
      onMouseDown={(e) => { setPressed(true); e.currentTarget.style.backgroundColor = '#1E9BB5'; }}
      onMouseUp={(e) => { setPressed(false); e.currentTarget.style.backgroundColor = '#52D4ED'; }}
      onClick={onClick}
    >
      {icon}
      <span
        className="inline-block w-max shrink-0 font-medium"
        style={{ fontFamily: FONT_MEDIUM, fontSize: '14px', lineHeight: '18px', color: '#090909' }}
      >
        {label}
      </span>
    </div>
  );
}

// ── Episode selector (breadcrumb dropdown) ────────────────────────────────

const ITEM_HEIGHT = 36; // px per option row (py-[8px] * 2 + 20px line-height)
const MAX_VISIBLE = 10;

function EpisodeSelector({ episodes, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const rootRef = useRef(null);
  const selectedEpisode = episodes.find((episode) => episode.id === value);
  const selectedLabel = selectedEpisode?.label || selectedEpisode?.title || '';

  useEffect(() => {
    if (!open) return;
    function onDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const dropdownMaxH = ITEM_HEIGHT * MAX_VISIBLE + 8; // 8px = 2 * p-[4px]

  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      {open ? (
        /* ── Input trigger (open state) ── */
        <div
          className="flex items-center gap-[6px] h-[28px] pl-[10px] pr-[6px] rounded-[6px] cursor-pointer border border-solid bg-input-bg-normal border-input-border-focus [outline:1px_solid_var(--color-stroke-outline)]"
          style={{ boxShadow: '0px 0px 10px var(--color-glow)', minWidth: '80px' }}
          onClick={() => setOpen(false)}
        >
          <span
            className="flex-1 text-input-text-content text-font-size-14 shrink-0"
            style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, lineHeight: '20px' }}
          >
            {selectedLabel}
          </span>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
            <path d="M10.5 5.833L7 9.333L3.5 5.833H10.5Z" fill="#FFFFFF99" stroke="#FFFFFF99" strokeWidth="1.167" strokeLinejoin="round" />
          </svg>
        </div>
      ) : (
        /* ── Breadcrumb label (closed state) ── */
        <div
          className="flex items-center rounded-[6px] cursor-pointer"
          style={{
            height: '28px',
            padding: '0 6px',
            backgroundColor: hovered ? '#FFFFFF0F' : 'transparent',
            transition: 'background-color 0.12s',
          }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onClick={() => setOpen(true)}
        >
          <span style={{ fontFamily: FONT_MEDIUM, fontSize: '14px', lineHeight: '20px', color: '#FFFFFFD9', fontWeight: 500 }}>
            {selectedLabel}
          </span>
        </div>
      )}

      {/* ── Dropdown panel ── */}
      {open && (
        <div
          className="flex flex-col rounded-medium bg-select-bg border border-select-border absolute z-50"
          style={{
            top: 'calc(100% + 4px)',
            left: 0,
            minWidth: '100%',
            padding: '4px',
            boxShadow: '0px 4px 16px var(--color-select-shadow)',
            maxHeight: `${dropdownMaxH}px`,
            overflowY: episodes.length > MAX_VISIBLE ? 'auto' : 'visible',
          }}
        >
          {episodes.map((ep, i) => {
            const isActive = ep.id === value;
            const isHov = hoveredIdx === i;
            return (
              <div
                key={ep.id}
                className="flex items-center px-[12px] rounded-md shrink-0"
                style={{
                  height: `${ITEM_HEIGHT}px`,
                  cursor: 'pointer',
                  backgroundColor: isActive
                    ? 'var(--color-select-item-bg-active)'
                    : isHov
                    ? 'var(--color-select-item-bg-hover)'
                    : 'transparent',
                  color: isActive || isHov
                    ? 'var(--color-select-item-text-hover)'
                    : 'var(--color-select-item-text-normal)',
                }}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => { onChange(ep.id); setOpen(false); }}
              >
                <span
                  className="w-fit shrink-0 text-font-size-14 font-font-weight-regular"
                  style={{ fontFamily: FONT }}
                >
                  {ep.label || ep.title}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Toolbar ────────────────────────────────────────────────────────────────

function Toolbar({
  projectName,
  episodes = [],
  activeEpisode,
  onEpisodeChange,
  onBack,
  onAddChar,
  onBatchGen,
  onStartStoryboard,
  addLabel = '添加角色',
  tabLabel = '角色',
}) {
  const [arrowHovered, setArrowHovered] = useState(false);
  return (
    <div className="flex items-center justify-between self-stretch shrink-0">
      {/* breadcrumb */}
      <div className="flex items-center gap-[6px]">
        <svg
          width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"
          style={{ flexShrink: 0, cursor: 'pointer', opacity: arrowHovered ? 1 : 0.7, transition: 'opacity 0.15s' }}
          onMouseEnter={() => setArrowHovered(true)}
          onMouseLeave={() => setArrowHovered(false)}
          onClick={onBack}
        >
          <path d="M15 5L9 12L15 19" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span style={{ fontFamily: FONT_MEDIUM, fontSize: '16px', lineHeight: '22px', color: '#FFFFFF', fontWeight: 500 }}>
          {projectName}
        </span>
        {episodes.length > 0 && (
          <>
            <span style={{ color: '#FFFFFF66', fontSize: '14px', lineHeight: '20px' }}>/</span>
            <EpisodeSelector episodes={episodes} value={activeEpisode} onChange={onEpisodeChange} />
          </>
        )}
      </div>

      {/* actions */}
      <div className="flex items-center gap-[8px]">
        <GhostButton
          label={addLabel}
          onClick={onAddChar}
          icon={
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
              <path d="M8 3v10M3 8h10" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          }
        />
        <GhostButton
          label={`批量生成${tabLabel}`}
          fontSize={13}
          onClick={onBatchGen}
          icon={
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
              <rect x="2" y="3" width="4" height="5" rx="1" stroke="#FFFFFF" strokeWidth="1.2" />
              <rect x="8" y="3" width="4" height="5" rx="1" stroke="#FFFFFF" strokeWidth="1.2" />
              <path d="M2 10.5H12" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          }
        />
        <PrimaryButton
          label="开始智能分镜"
          onClick={onStartStoryboard}
          icon={
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
              <path d="M5.333 2H2.667C2.298 2 2 2.298 2 2.667V5.333" stroke="#090909" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.333 14H2.667C2.298 14 2 13.701 2 13.333V10.667" stroke="#090909" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M10.667 14H13.333C13.701 14 14 13.701 14 13.333V10.667" stroke="#090909" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M10.667 2H13.333C13.701 2 14 2.298 14 2.667V5.333" stroke="#090909" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M11.333 8C11.333 6.159 9.841 4.667 8 4.667C6.159 4.667 4.667 6.159 4.667 8C4.667 9.841 6.159 11.333 8 11.333C9.841 11.333 11.333 9.841 11.333 8Z" stroke="#090909" strokeWidth="1.3" />
              <path d="M8 9C7.448 9 7 8.552 7 8C7 7.448 7.448 7 8 7C8.552 7 9 7.448 9 8C9 8.552 8.552 9 8 9Z" fill="#090909" />
            </svg>
          }
        />
      </div>
    </div>
  );
}

// ── Tab nav ────────────────────────────────────────────────────────────────

const TABS = [
  { key: 'char', label: '角色' },
  { key: 'scene', label: '场景' },
  { key: 'prop', label: '道具' },
];

function TabNav({ activeTab, counts, onChange }) {
  return (
    <div className="flex items-center self-stretch shrink-0" style={{ marginTop: '16px', marginBottom: '4px' }}>
      <div className="flex items-start gap-[24px]">
        {TABS.map(({ key, label }) => {
          const isActive = activeTab === key;
          return (
            <div
              key={key}
              className="flex flex-col items-center gap-[4px] cursor-pointer"
              onClick={() => onChange(key)}
            >
              <div className="flex items-center gap-[4px]">
                <span
                  style={{
                    fontFamily: isActive ? FONT_MEDIUM : FONT,
                    fontWeight: isActive ? 500 : 400,
                    fontSize: '14px',
                    lineHeight: '18px',
                    color: isActive ? '#FFFFFF' : '#FFFFFF99',
                    width: 'fit-content',
                    flexShrink: 0,
                  }}
                >
                  {label}
                </span>
                <div
                  className="flex items-center justify-center shrink-0"
                  style={{
                    minWidth: '18px',
                    width: '16px',
                    height: '16px',
                    borderRadius: 'calc(infinity * 1px)',
                    paddingInline: '5px',
                    backgroundColor: isActive ? '#2DC3E1' : '#FFFFFF1A',
                  }}
                >
                  <span
                    style={{
                      fontFamily: isActive ? FONT_MEDIUM : FONT,
                      fontWeight: isActive ? 500 : 400,
                      fontSize: '11px',
                      lineHeight: '100%',
                      color: isActive ? '#000000BF' : '#FFFFFF66',
                    }}
                  >
                    {counts[key] ?? 0}
                  </span>
                </div>
              </div>
              {isActive && (
                <div className="self-stretch shrink-0" style={{ height: '2px', backgroundColor: '#DDDDDD' }} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Voice select modal ─────────────────────────────────────────────────────

const ChevronDownIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
    <path d="M12 6.333L8 10.333L4 6.333H12Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="1.333" strokeLinejoin="round" />
  </svg>
);

const HeadphoneIcon = ({ color = '#2DC3E1' }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
    <path d="M3.333 12V8C3.333 5.423 5.423 3.333 8 3.333C10.577 3.333 12.667 5.423 12.667 8V12M3.333 8.667H2C1.632 8.667 1.333 8.965 1.333 9.333V12C1.333 12.368 1.632 12.667 2 12.667H3.333V8.667ZM12.667 8.667H14C14.368 8.667 14.667 8.965 14.667 9.333V12C14.667 12.368 14.368 12.667 14 12.667H12.667V8.667Z" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5.333 10.667H6.667L7.333 8.667L8.667 12.667L9.333 10.667H10.667" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const PlayingWaveIcon = ({ color = '#2DC3E1', size = 16 }) => (
  <div style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2px', flexShrink: 0 }}>
    {[
      { anim: 'voice-bar-1 0.8s ease-in-out infinite', h: 4 },
      { anim: 'voice-bar-2 0.8s ease-in-out infinite 0.15s', h: 8 },
      { anim: 'voice-bar-3 0.8s ease-in-out infinite 0.3s', h: 5 },
      { anim: 'voice-bar-4 0.8s ease-in-out infinite 0.45s', h: 10 },
    ].map((bar, i) => (
      <div
        key={i}
        style={{
          width: '2px', height: `${bar.h}px`, borderRadius: '1px',
          backgroundColor: color, animation: bar.anim,
        }}
      />
    ))}
  </div>
);

function formatVoiceMeta(voice) {
  return [voice?.language, voice?.gender, voice?.ageGroup].filter(Boolean).join(' / ');
}

function VoiceCard({ voice, active, onClick }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef(null);

  useEffect(() => () => {
    audioRef.current?.pause();
    audioRef.current = null;
  }, []);

  const handlePreview = (event) => {
    event.stopPropagation();

    if (!voice?.previewUrl) return;

    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlaying(false);
      return;
    }

    const audio = new Audio(voice.previewUrl);
    audioRef.current = audio;
    audio.addEventListener('ended', () => {
      audioRef.current = null;
      setPlaying(false);
    }, { once: true });
    audio.play().then(() => {
      setPlaying(true);
    }).catch(() => {
      audioRef.current = null;
      setPlaying(false);
    });
  };

  return (
    <div
      onClick={onClick}
      style={{
        flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: '6px', borderRadius: '8px', padding: '12px 8px', cursor: 'pointer',
        background: '#1D1E1E',
        border: `1px solid ${active ? '#2DC3E1' : '#FFFFFF14'}`,
        transition: 'border-color 0.12s',
      }}
    >
      <button
        type="button"
        onClick={handlePreview}
        disabled={!voice?.previewUrl}
        style={{ background: 'transparent', border: 'none', padding: 0, cursor: voice?.previewUrl ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        {playing
          ? <PlayingWaveIcon color="#2DC3E1" size={16} />
          : <HeadphoneIcon color={voice?.previewUrl ? '#2DC3E1' : '#FFFFFF33'} />
        }
      </button>
      <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '17px', color: active ? '#2DC3E1' : '#FFFFFF99', textAlign: 'center' }}>
        {voice?.name || ''}
      </span>
      {formatVoiceMeta(voice) ? (
        <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF4D', textAlign: 'center' }}>
          {formatVoiceMeta(voice)}
        </span>
      ) : null}
    </div>
  );
}

function VoiceSelectModal({ open, onClose, onConfirm, currentVoice, voices = [] }) {
  const [selected, setSelected] = useState(currentVoice || '');

  useEffect(() => {
    if (!open) return;
    setSelected(currentVoice || '');
  }, [open, currentVoice]);

  if (!open) return null;

  const rows = [];
  for (let i = 0; i < voices.length; i += 4) {
    rows.push(voices.slice(i, i + 4));
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 110,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '400px', background: '#161616',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px', overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 24px', background: '#161616' }}>
          <span style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF', flex: 1 }}>
            选择音色
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{ width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0 }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M2.667 2.667L13.333 13.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2.667 13.333L13.333 2.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '8px 24px', background: '#161616' }}>
          {rows.length > 0 ? rows.map((row, ri) => (
            <div key={ri} style={{ display: 'flex', gap: '14px' }}>
              {row.map((voice) => (
                <VoiceCard
                  key={voice.voiceId || voice.id}
                  voice={voice}
                  active={selected === voice.voiceId}
                  onClick={() => setSelected(voice.voiceId)}
                />
              ))}
            </div>
          )) : (
            <div style={{ padding: '20px 0', textAlign: 'center', fontFamily: FONT, fontSize: '14px', lineHeight: '20px', color: '#FFFFFF66' }}>
              暂无可用音色
            </div>
          )}
        </div>

        {/* footer */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '16px', padding: '16px 24px', background: '#161616' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              height: '36px', borderRadius: '8px', padding: '0 16px',
              background: '#161616', border: '1px solid #FFFFFF0D',
              boxShadow: '#00000066 3px 3px 8px', outline: '1px solid #00000080',
              cursor: 'pointer', fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99',
            }}
          >
            取消
          </button>
          <div
            style={{
              height: '36px', borderRadius: '8px', padding: '1px',
              backgroundImage: 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 30%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF14, #FFFFFF14)',
              boxShadow: '#00000066 3px 3px 8px', outline: '1px solid #00000080',
              cursor: selected ? 'pointer' : 'default', display: 'flex',
              opacity: selected ? 1 : 0.5,
            }}
            onClick={() => {
              if (!selected) return;
              onConfirm?.(selected);
              onClose();
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', flex: 1, borderRadius: '7px', padding: '0 15px', background: '#161616' }}>
              <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF', whiteSpace: 'nowrap' }}>确认</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Delete confirm modal ───────────────────────────────────────────────────

function DeleteConfirmModal({ onCancel, onConfirm }) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={onCancel}
    >
      <div
        style={{
          width: '360px',
          background: '#161616',
          borderRadius: '16px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px',
          boxShadow: '#00000099 0px 8px 32px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF' }}>
              确定要删除吗？
            </span>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.6)' }}>
              删除后，该主体相关数据将被清除且不可恢复。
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
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '36px',
              flexShrink: 0,
              borderRadius: '8px',
              paddingLeft: '16px',
              paddingRight: '16px',
              boxShadow: '#00000066 3px 3px 8px',
              backgroundColor: '#161616',
              border: '1px solid #FFFFFF14',
              outline: '1px solid #00000080',
              cursor: 'pointer',
              fontFamily: FONT,
              fontSize: '14px',
              lineHeight: '18px',
              color: 'rgba(255,255,255,0.6)',
            }}
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '36px',
              flexShrink: 0,
              borderRadius: '8px',
              paddingLeft: '16px',
              paddingRight: '16px',
              backgroundColor: '#D13B3B',
              border: '1px solid rgba(255,255,255,0.2)',
              cursor: 'pointer',
              fontFamily: FONT_MEDIUM,
              fontWeight: 500,
              fontSize: '14px',
              lineHeight: '18px',
              color: '#FFFFFF',
            }}
          >
            删除
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Character card ─────────────────────────────────────────────────────────

function MoreMenu({ onDownload, onDelete }) {
  const [open, setOpen] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [hovIdx, setHovIdx] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const items = [
    {
      label: '下载',
      icon: (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
          <path d="M2.667 11.333V13.333H13.333V11.333" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8 2.667V10.667" stroke="currentColor" strokeLinecap="round" />
          <path d="M5 7.667L8 10.667L11 7.667" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
      action: () => { onDownload?.(); setOpen(false); },
      danger: false,
    },
    {
      label: '删除',
      icon: (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
          <path d="M3 3.333V14.667H13V3.333H3Z" stroke="currentColor" strokeLinejoin="round" />
          <path d="M6.667 6.667V11" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9.333 6.667V11" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M1.333 3.333H14.667" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.333 3.333L6.43 1.333H9.592L10.667 3.333H5.333Z" stroke="currentColor" strokeLinejoin="round" />
        </svg>
      ),
      action: () => { setOpen(false); setShowConfirm(true); },
      danger: true,
    },
  ];

  return (
    <>
      <div ref={ref} style={{ position: 'relative' }}>
        <button
          type="button"
          className="flex items-center justify-center shrink-0 rounded-md cursor-pointer border-0"
          style={{
            width: '24px',
            height: '24px',
            backgroundColor: open ? '#FFFFFF26' : '#00000080',
            transition: 'background-color 0.12s',
          }}
          onMouseEnter={(e) => { if (!open) e.currentTarget.style.backgroundColor = '#FFFFFF1A'; }}
          onMouseLeave={(e) => { if (!open) e.currentTarget.style.backgroundColor = '#00000080'; }}
          onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
            <path d="M8 5C8.552 5 9 4.552 9 4C9 3.448 8.552 3 8 3C7.448 3 7 3.448 7 4C7 4.552 7.448 5 8 5Z" fill="#FFFFFF" />
            <path d="M8 9C8.552 9 9 8.552 9 8C9 7.448 8.552 7 8 7C7.448 7 7 7.448 7 8C7 8.552 7.448 9 8 9Z" fill="#FFFFFF" />
            <path d="M8 12.667C8.552 12.667 9 12.219 9 11.667C9 11.114 8.552 10.667 8 10.667C7.448 10.667 7 11.114 7 11.667C7 12.219 7.448 12.667 8 12.667Z" fill="#FFFFFF" />
          </svg>
        </button>

        {open && (
          <div
            className="absolute z-50 flex flex-col rounded-medium bg-select-bg border border-select-border"
            style={{
              top: 'calc(100% + 4px)',
              right: 0,
              minWidth: '100px',
              padding: '4px',
              boxShadow: '0px 4px 16px var(--color-select-shadow)',
            }}
          >
            {items.map((item, i) => (
              <div
                key={item.label}
                className="flex items-center gap-[4px] px-[12px] rounded-md shrink-0 cursor-pointer"
                style={{
                  height: '36px',
                  color: item.danger
                    ? (hovIdx === i ? '#F75F5F' : '#FF7A7A99')
                    : (hovIdx === i ? 'var(--color-select-item-text-hover)' : 'var(--color-select-item-text-normal)'),
                  backgroundColor: hovIdx === i ? 'var(--color-select-item-bg-hover)' : 'transparent',
                  transition: 'background-color 0.1s, color 0.1s',
                }}
                onMouseEnter={() => setHovIdx(i)}
                onMouseLeave={() => setHovIdx(null)}
                onClick={(e) => { e.stopPropagation(); item.action?.(); }}
              >
                {item.icon}
                <span
                  className="w-fit shrink-0 text-font-size-14 font-font-weight-regular"
                  style={{ fontFamily: FONT }}
                >
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {showConfirm && (
        <DeleteConfirmModal
          onCancel={() => setShowConfirm(false)}
          onConfirm={() => { setShowConfirm(false); onDelete?.(); }}
        />
      )}
    </>
  );
}

function CharCard({ name, desc, imageUrl, voice, onVoiceClick, onClick, onDelete }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="[font-synthesis:none] flex flex-col w-50 rounded-xl overflow-clip relative shrink-0 bg-[#1A1A1A] border border-solid border-[#FFFFFF14] antialiased cursor-pointer"
      style={{ height: '246px', outline: hovered ? '1px solid #FFFFFF26' : '1px solid transparent', transition: 'outline-color 0.15s' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      {/* image area */}
      <div
        className="flex items-center justify-center flex-1 self-stretch relative"
        style={{
          minHeight: '148px',
          backgroundImage: imageUrl
            ? `url(${imageUrl})`
            : 'linear-gradient(in oklab 145deg, oklab(27.6% -0.014 -0.012) 0%, oklab(23.8% -0.010 -0.019) 100%)',
          backgroundSize: 'cover',
          backgroundPosition: '50%',
        }}
      >
        {!imageUrl && (
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
            <circle cx="20" cy="20" r="20" fill="#FFFFFF0A" />
            <path d="M20 12C16.69 12 14 14.69 14 18C14 20.48 15.43 22.63 17.5 23.65V26C17.5 26.55 17.95 27 18.5 27H21.5C22.05 27 22.5 26.55 22.5 26V23.65C24.57 22.63 26 20.48 26 18C26 14.69 23.31 12 20 12Z" fill="#FFFFFF26" />
          </svg>
        )}
        {/* top-right actions */}
        <div
          className="absolute flex gap-[4px]"
          style={{ top: '8px', right: '8px', opacity: hovered ? 1 : 0, transition: 'opacity 0.15s' }}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreMenu onDownload={() => {}} onDelete={onDelete} />
        </div>
      </div>

      {/* info overlay */}
      <div
        className="flex flex-col gap-1.5 absolute left-0 -bottom-px bg-[#161616F2] p-3"
        style={{ width: '100%' }}
      >
        <div
          className="inline-block font-medium text-[#FFFFFFE6] text-sm/5"
          style={{ fontFamily: FONT_MEDIUM }}
        >
          {name}
        </div>
        <div
          className="text-[#FFFFFF66] line-clamp-2"
          style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '17px' }}
        >
          {desc}
        </div>
        {/* voice row — characters only */}
        {onVoiceClick !== undefined && <div
          className="flex items-center justify-between"
          style={{ gap: '6px' }}
          onClick={(e) => e.stopPropagation()}
        >
          <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '17px', color: '#FFFFFF66', flexShrink: 0 }}>
            选择音色：
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onVoiceClick?.(); }}
              style={{
                background: 'transparent', border: 'none', padding: 0, cursor: 'pointer',
                fontFamily: FONT, fontSize: '12px', lineHeight: '17px', color: '#FFFFFF',
              }}
            >
              {voice || '选择音色'}
            </button>
          </div>
        </div>}
      </div>
    </div>
  );
}

function AddCard({ onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      className="[font-synthesis:none] flex flex-col items-center justify-center w-50 rounded-xl shrink-0 cursor-pointer border border-dashed"
      style={{
        height: '246px',
        borderColor: hovered ? '#FFFFFF40' : '#FFFFFF26',
        backgroundColor: hovered ? '#FFFFFF05' : 'transparent',
        gap: '6px',
        transition: 'border-color 0.15s, background-color 0.15s',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
        <path d="M10 4V16M4 10H16" stroke={hovered ? '#FFFFFF66' : '#FFFFFF33'} strokeWidth="1.5" strokeLinecap="round" style={{ transition: 'stroke 0.15s' }} />
      </svg>
      <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: hovered ? '#FFFFFF66' : '#FFFFFF33', transition: 'color 0.15s' }}>
        新增
      </span>
    </div>
  );
}

// ── Edit subject panel ─────────────────────────────────────────────────────

// Checkbox component per design-system spec
function Checkbox({ checked, onChange }) {
  const [hovered, setHovered] = useState(false);
  const bgClass = checked ? 'bg-checkbox-bg-active' : hovered ? 'bg-checkbox-bg-hover' : 'bg-checkbox-bg-normal';
  const borderClass = checked ? 'border-checkbox-border-active' : 'border-checkbox-border-normal';
  return (
    <div
      className={`flex items-center cursor-pointer ${bgClass} border border-solid ${borderClass} rounded-sm [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 relative shrink-0`}
      style={{ width: '14px', height: '14px', padding: '2px', boxSizing: 'border-box' }}
      onClick={onChange}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {checked && (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ position: 'absolute', left: '50%', top: '50%', translate: '-50% -50%' }}>
          <path d="M3.333 8L6.667 11.333L13.333 4.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}

// Icon button with hover/press states for image overlays
function IconBtn({ children, onClick }) {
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

// Upload button with hover/press states
function UploadBtn({ label, onClick }) {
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

// Upload card — only item shown by default; hover state on card

function ImageItemUpload({ onUpload }) {
  const [hovered, setHovered] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const fileInputRef = useRef(null);
  return (
    <>
      <AssetPickerModal
        accept="image"
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        onConfirm={(assets) => {
          const picked = assets?.[0];
          if (!picked) return;
          onUpload?.(picked.url || picked);
        }}
      />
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
        <UploadBtn label="本地上传" onClick={() => fileInputRef.current?.click()} />
        <UploadBtn label="从资产库选择" onClick={() => setAssetPickerOpen(true)} />
      </div>
    </>
  );
}

// Modal for viewing an uploaded image full-size
function ImageViewModal({ open, imageUrl, onClose }) {
  const [closeHovered, setCloseHovered] = useState(false);
  const [doneHovered, setDoneHovered] = useState(false);
  const [donePressed, setDonePressed] = useState(false);
  if (!open) return null;
  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
      onClick={onClose}
    >
      <div
        style={{ display: 'flex', flexDirection: 'column', width: '800px', borderRadius: '16px', overflow: 'hidden', height: '600px' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 24px', background: '#161616', borderRadius: '16px 16px 0 0', flexShrink: 0 }}>
          <span style={{ fontFamily: FONT_MEDIUM, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF' }}>查看</span>
          <div
            style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', borderRadius: '6px', background: closeHovered ? '#FFFFFF14' : 'transparent', transition: 'background 120ms' }}
            onClick={onClose}
            onMouseEnter={() => setCloseHovered(true)}
            onMouseLeave={() => setCloseHovered(false)}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
              <path d="M12 4L4 12M4 4l8 8" stroke={closeHovered ? '#FFFFFF' : '#FFFFFFCC'} strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>
        {/* image area */}
        <div style={{ flex: 1, display: 'flex', padding: '8px 24px', overflow: 'hidden', gap: '12px', flexDirection: 'column', background: '#161616', minHeight: 0 }}>
          {imageUrl
            ? <img src={imageUrl} alt="" style={{ width: '100%', flex: 1, borderRadius: '8px', objectFit: 'contain', minHeight: 0 }} />
            : <div style={{ width: '100%', flex: 1, borderRadius: '8px', background: '#FFFFFF14' }} />
          }
        </div>
        {/* footer */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', justifyContent: 'flex-end', background: '#161616', borderRadius: '0 0 16px 16px', padding: '16px 24px', flexShrink: 0 }}>
          <div
            className="flex flex-col shrink-0 rounded-[8px] cursor-pointer"
            style={{ height: '36px', padding: '1px', backgroundImage: doneHovered ? 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 45%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF1E, #FFFFFF1E)' : 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 30%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF14, #FFFFFF14)', boxShadow: '#00000066 3px 3px 8px', outline: '1px solid #00000080', transition: 'background-image 0.15s' }}
            onClick={onClose}
            onMouseEnter={() => setDoneHovered(true)}
            onMouseLeave={() => { setDoneHovered(false); setDonePressed(false); }}
            onMouseDown={() => setDonePressed(true)}
            onMouseUp={() => setDonePressed(false)}
          >
            <div className="flex items-center flex-1 self-stretch rounded-[7px] gap-[4px] px-[15px]" style={{ backgroundColor: donePressed ? '#222222' : doneHovered ? '#1C1C1C' : '#161616', transition: 'background-color 0.1s' }}>
              <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}>完成</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Uploaded image card — interactive: hover highlights border, click toggles settled
function ImageItem({ settled, imageUrl, onView, onSettledChange, onDownload }) {
  const [hovered, setHovered] = useState(false);

  const borderColor = settled ? '#2DC3E1' : hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)';

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => {
        if (imageUrl) {
          onView?.(imageUrl);
        }
      }}
      style={{
        height: '144px', borderRadius: '6px', flexShrink: 0,
        border: `1px solid ${borderColor}`,
        background: '#FFFFFF14', overflow: 'clip', position: 'relative', cursor: 'pointer',
        transition: 'border-color 120ms',
      }}
    >
      {/* placeholder / real image */}
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {imageUrl
          ? <img src={imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <div style={{ width: '93px', height: '144px', background: '#FFFFFF14', borderRadius: '4px' }} />
        }
      </div>

      {/* top overlay: settled checkbox */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, padding: '8px 10px', backgroundImage: 'linear-gradient(in oklab 180deg, oklab(0% 0 0 / 60%) 0%, oklab(0% 0 0 / 0%) 100%)', display: 'flex', alignItems: 'center', gap: '4px' }}>
        <Checkbox checked={settled} onChange={(e) => { e.stopPropagation(); onSettledChange?.(!settled); }} />
        <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: settled ? '#2DC3E1' : '#FFFFFF66' }}>定稿</span>
      </div>

      {/* bottom overlay: fullscreen + download — only on hover */}
      {hovered && (
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '6px 8px', backgroundImage: 'linear-gradient(in oklab 0deg, oklab(0% 0 0 / 60%) 0%, oklab(0% 0 0 / 0%) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
          <IconBtn onClick={(e) => { e.stopPropagation(); onView?.(imageUrl); }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M5.333 2H2.667C2.298 2 2 2.298 2 2.667V5.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.333 14H2.667C2.298 14 2 13.701 2 13.333V10.667" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M10.667 14H13.333C13.701 14 14 13.701 14 13.333V10.667" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M10.667 2H13.333C13.701 2 14 2.298 14 2.667V5.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </IconBtn>
          <IconBtn onClick={(e) => { e.stopPropagation(); onDownload?.(); }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M8 2.667V10" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.333 7.333L8 10L10.667 7.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2.667 12H13.333" stroke="#FFFFFFCC" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </IconBtn>
        </div>
      )}
    </div>
  );
}

// Interactive radio option
function RadioOption({ label, checked, onChange }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
      onClick={onChange}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div style={{ position: 'relative', width: '16px', height: '16px', flexShrink: 0 }}>
        <div style={{
          borderRadius: '50%',
          background: checked ? '#2DC3E1' : hovered ? '#1A1A1A' : '#090909',
          border: `1px solid ${checked ? 'rgba(255,255,255,0.2)' : hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.2)'}`,
          outline: '1px solid #00000080',
          width: '16px', height: '16px',
          transition: 'background 100ms',
        }} />
        {checked && <div style={{ position: 'absolute', left: '50%', top: '50%', translate: '-50% -50%', borderRadius: '50%', background: '#0A0A0A', width: '6px', height: '6px' }} />}
      </div>
      <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: checked ? '#FFFFFF' : hovered ? '#FFFFFFCC' : '#FFFFFF99', transition: 'color 100ms' }}>{label}</span>
    </div>
  );
}

function RefImageItem({ url, onRemove, onView }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onView?.(url)}
      style={{
        width: '120px', height: '120px', borderRadius: '8px', overflow: 'hidden', position: 'relative', flexShrink: 0,
        border: `1px solid ${hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}`,
        transition: 'border-color 120ms', cursor: 'pointer',
      }}
    >
      <img src={url} alt="参考图" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      {hovered && (
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRemove(); }}
            style={{
              display: 'flex', alignItems: 'center', gap: '4px', height: '24px', borderRadius: '6px', padding: '0 8px',
              background: 'rgba(247,95,95,0.15)', border: '1px solid rgba(247,95,95,0.3)',
              outline: '1px solid #00000080', cursor: 'pointer',
              fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#F75F5F',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(247,95,95,0.25)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(247,95,95,0.15)'; }}
          >
            移除
          </button>
        </div>
      )}
    </div>
  );
}

function RefImageUploadCard({ onLocalUpload, onAssetPick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: '120px', height: '120px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', borderRadius: '8px',
        background: hovered ? '#222222' : '#1D1E1E',
        border: `1px dashed ${hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}`,
        gap: '8px', transition: 'background 120ms, border-color 120ms',
      }}
    >
      <UploadBtn label="本地上传" onClick={onLocalUpload} />
      <UploadBtn label="从资产库选择" onClick={onAssetPick} />
    </div>
  );
}

function RefImageField({ projectId, subjectId, maxImages }) {
  const fileInputRef = useRef(null);
  const [refImages, setRefImages] = useState([]);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [viewImageUrl, setViewImageUrl] = useState(null);

  const hasLimit = Number.isFinite(maxImages);
  const canAddMore = hasLimit ? refImages.length < maxImages : true;

  useEffect(() => {
    let cancelled = false;

    if (!projectId || !subjectId) {
      setRefImages([]);
      return undefined;
    }

    apiGetSubjectDetail(projectId, subjectId)
      .then((detail) => {
        if (cancelled) return;
        const next = (detail.referenceImages || [])
          .map((image) => image.fileUrl)
          .filter(Boolean);
        setRefImages(hasLimit ? next.slice(0, maxImages) : next);
      })
      .catch(() => {
        if (!cancelled) {
          setRefImages([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, subjectId, hasLimit, maxImages]);

  const handleFile = async (file) => {
    if (!file) return;

    if (!projectId || !subjectId) {
      const url = URL.createObjectURL(file);
      setRefImages((prev) => {
        const next = [...prev, url];
        return hasLimit ? next.slice(0, maxImages) : next;
      });
      return;
    }

    try {
      const uploaded = await apiUploadSubjectReferenceImage(projectId, subjectId, file);
      if (!uploaded.fileUrl) return;
      setRefImages((prev) => {
        const deduped = [...prev.filter((item) => item !== uploaded.fileUrl), uploaded.fileUrl];
        return hasLimit ? deduped.slice(0, maxImages) : deduped;
      });
    } catch (_error) {
      // Keep the current list unchanged when upload fails.
    }
  };

  const handleAssetConfirm = async (assets) => {
    const pickedAssetIds = (assets || []).map((asset) => asset?.id).filter(Boolean);

    if (projectId && subjectId && pickedAssetIds.length > 0) {
      try {
        const boundImages = await apiBindSubjectReferenceImages(
          projectId,
          subjectId,
          pickedAssetIds,
          pickedAssetIds[0],
        );
        const next = boundImages.map((image) => image.fileUrl).filter(Boolean);
        setRefImages(hasLimit ? next.slice(0, maxImages) : next);
        return;
      } catch (_error) {
        // Fall back to local URLs below if binding fails unexpectedly.
      }
    }

    const pickedUrls = (assets || []).map((asset) => asset?.url).filter(Boolean);
    if (!pickedUrls.length) return;
    setRefImages((prev) => {
      const next = [...prev, ...pickedUrls];
      return hasLimit ? next.slice(0, maxImages) : next;
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <ImageViewModal open={!!viewImageUrl} imageUrl={viewImageUrl} onClose={() => setViewImageUrl(null)} />
      <AssetPickerModal
        accept="image"
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        onConfirm={handleAssetConfirm}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); e.target.value = ''; }}
      />
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
        <span style={{ flex: 1, fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>参考图</span>
        {hasLimit ? (
          <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF66' }}>{refImages.length}/{maxImages}</span>
        ) : null}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-start' }}>
        {refImages.map((url, i) => (
          <RefImageItem
            key={url + i}
            url={url}
            onView={setViewImageUrl}
            onRemove={() => setRefImages((prev) => prev.filter((_, idx) => idx !== i))}
          />
        ))}
        {canAddMore && (
          <RefImageUploadCard
            onLocalUpload={() => fileInputRef.current?.click()}
            onAssetPick={() => setAssetPickerOpen(true)}
          />
        )}
      </div>
    </div>
  );
}

function EditSubjectPanel({
  projectId,
  char,
  tabLabel = '角色',
  modelOptions = [],
  onClose,
  onCommit,
  onCoverChange,
}) {
  const [closeHovered, setCloseHovered] = useState(false);
  const [genHovered, setGenHovered] = useState(false);
  const [genPressed, setGenPressed] = useState(false);
  const [promptFocused, setPromptFocused] = useState(false);
  const [promptHovered, setPromptHovered] = useState(false);
  const [promptText, setPromptText] = useState(char?.prompt || char?.desc || '');
  const [modelHovered, setModelHovered] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState('');
  const [ratioHovered, setRatioHovered] = useState(false);
  const [ratioOpen, setRatioOpen] = useState(false);
  const [selectedRatio, setSelectedRatio] = useState('');
  const [qualityHovered, setQualityHovered] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [selectedQuality, setSelectedQuality] = useState('');
  const [countHovered, setCountHovered] = useState(false);
  const [countOpen, setCountOpen] = useState(false);
  const [selectedCount, setSelectedCount] = useState('1');
  const [genMode, setGenMode] = useState('');
  const [generatedImages, setGeneratedImages] = useState([]);
  const [viewImageUrl, setViewImageUrl] = useState(null);
  const [charName, setCharName] = useState(char?.name ?? '');
  const [charDesc, setCharDesc] = useState(char?.desc ?? '');
  const [nameFocused, setNameFocused] = useState(false);
  const [nameHovered, setNameHovered] = useState(false);
  const [descFocused, setDescFocused] = useState(false);
  const [descHovered, setDescHovered] = useState(false);

  if (!char) return null;

  useEffect(() => {
    setCharName(char?.name ?? '');
    setCharDesc(char?.desc ?? '');
    setPromptText(char?.prompt || char?.desc || '');
  }, [char]);

  useEffect(() => {
    if (modelOptions.length === 0) {
      setSelectedModel('');
      return;
    }
    if (!modelOptions.some((option) => option.value === selectedModel)) {
      setSelectedModel(modelOptions[0]?.value || '');
    }
  }, [modelOptions, selectedModel]);

  const currentImageModel = useMemo(
    () => modelOptions.find((option) => option.value === selectedModel) || null,
    [modelOptions, selectedModel],
  );
  const imageSelection = useMemo(
    () => resolveImageSelection(currentImageModel, {
      ratio: selectedRatio,
      resolution: selectedQuality,
      count: selectedCount,
      referenceCount: 0,
    }),
    [currentImageModel, selectedCount, selectedRatio, selectedQuality],
  );

  useEffect(() => {
    const nextCount = imageSelection.nextCount || imageSelection.allowedCounts[0] || '1';
    if (nextCount !== selectedCount) {
      setSelectedCount(nextCount);
    }
  }, [imageSelection.allowedCounts, imageSelection.nextCount, selectedCount]);

  useEffect(() => {
    let cancelled = false;

    if (!projectId || !char?.id) {
      setGeneratedImages([]);
      return undefined;
    }

    apiGetSubjectImages(projectId, char.id)
      .then((images) => {
        if (cancelled) return;
        setGeneratedImages(
          images.map((image) => ({
            id: image.id,
            url: image.imageUrl,
            settled: image.isPrimary,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setGeneratedImages([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, char?.id]);

  const selectStyle = (hovered) => ({
    display: 'flex', alignItems: 'center', height: '36px', borderRadius: '8px', padding: '0 12px', gap: '8px',
    background: hovered ? '#222222' : '#1D1E1E',
    border: `1px solid ${hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}`,
    outline: '1px solid #00000080', cursor: 'pointer',
    transition: 'background 100ms, border-color 100ms',
  });
  const canGenerate = Boolean(
    selectedModel &&
    selectedRatio &&
    selectedQuality &&
    selectedCount &&
    imageSelection.allowedCounts.length &&
    genMode,
  );

  function syncSelection(resolved) {
    if (!resolved) return;
    if (resolved.nextRatio !== selectedRatio) {
      setSelectedRatio(resolved.nextRatio || '');
    }
    if (resolved.nextResolution !== selectedQuality) {
      setSelectedQuality(resolved.nextResolution || '');
    }
    if (resolved.nextCount && resolved.nextCount !== selectedCount) {
      setSelectedCount(resolved.nextCount);
    }
  }

  function handleModelSelect(nextModel) {
    if (nextModel === selectedModel) {
      setModelOpen(false);
      return;
    }
    const nextModelOption = modelOptions.find((option) => option.value === nextModel);
    if (!nextModelOption) {
      setSelectedModel(nextModel);
      setModelOpen(false);
      return;
    }

    const resolved = resolveImageSelection(nextModelOption, {
      ratio: selectedRatio,
      resolution: selectedQuality,
      count: selectedCount,
      referenceCount: 0,
    });
    if (resolved.changed) {
      const confirmed = window.confirm(
        buildImageCapabilityCorrectionMessage(
          nextModelOption.label || nextModelOption.name || nextModelOption.value,
          { ratio: selectedRatio, resolution: selectedQuality, count: selectedCount },
          resolved,
          resolved.reasons,
        ),
      );
      if (!confirmed) {
        setModelOpen(false);
        return;
      }
    }

    setSelectedModel(nextModel);
    setModelOpen(false);
    syncSelection(resolved);
  }

  function handleRatioSelect(nextRatio) {
    const resolved = resolveImageSelection(currentImageModel, {
      ratio: nextRatio,
      resolution: selectedQuality,
      count: selectedCount,
      referenceCount: 0,
    });
    syncSelection(resolved);
    setRatioOpen(false);
  }

  function handleQualitySelect(nextResolution) {
    const resolved = resolveImageSelection(currentImageModel, {
      ratio: selectedRatio,
      resolution: nextResolution,
      count: selectedCount,
      referenceCount: 0,
    });
    syncSelection(resolved);
    setQualityOpen(false);
  }

  function handleCountSelect(nextCount) {
    const resolved = resolveImageSelection(currentImageModel, {
      ratio: selectedRatio,
      resolution: selectedQuality,
      count: nextCount,
      referenceCount: 0,
    });
    syncSelection(resolved);
    setCountOpen(false);
  }

  return (
    <div
      style={{
        position: 'fixed', top: '60px', right: '24px', bottom: '24px',
        width: '600px', zIndex: 50,
        display: 'flex', flexDirection: 'column',
        background: '#161616', border: '1px solid #FFFFFF14',
        borderRadius: '16px', boxShadow: '#00000099 0px 24px 64px',
        overflow: 'hidden',
      }}
    >
      {/* header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBlock: '20px', paddingInline: '24px', background: '#161616', flexShrink: 0 }}>
        <span style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF' }}>编辑{tabLabel}</span>
        <button
          type="button"
          onClick={onClose}
          onMouseEnter={() => setCloseHovered(true)}
          onMouseLeave={() => setCloseHovered(false)}
          style={{
            width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: closeHovered ? 'rgba(255,255,255,0.08)' : 'transparent',
            border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0, borderRadius: '6px',
            transition: 'background 100ms',
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <line x1="2" y1="2" x2="14" y2="14" stroke={closeHovered ? 'rgba(255,255,255,0.8)' : '#FFFFFF66'} strokeWidth="1.5" strokeLinecap="round" />
            <line x1="14" y1="2" x2="2" y2="14" stroke={closeHovered ? 'rgba(255,255,255,0.8)' : '#FFFFFF66'} strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* two-column body */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'flex-start', overflow: 'hidden' }}>
        {/* left: form */}
        <div style={{ width: 'round(70%, 1px)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px', paddingLeft: '24px', paddingRight: '12px', paddingTop: '8px', paddingBottom: '8px', background: '#161616', height: '100%', boxSizing: 'border-box' }}>
          {/* name + desc — editable */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>角色名称</span>
            <div
              onMouseEnter={() => setNameHovered(true)}
              onMouseLeave={() => setNameHovered(false)}
              style={{
                display: 'flex', alignItems: 'center', height: '36px', borderRadius: '8px', padding: '0 12px',
                background: nameFocused ? 'rgba(45,195,225,0.04)' : nameHovered ? '#222222' : '#1D1E1E',
                border: `1px solid ${nameFocused ? 'rgba(45,195,225,0.6)' : nameHovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}`,
                outline: nameFocused ? '3px solid rgba(45,195,225,0.08)' : '1px solid #00000080',
                transition: 'border-color 120ms, background 120ms',
              }}
            >
              <input
                value={charName}
                onChange={(e) => setCharName(e.target.value)}
                onFocus={() => setNameFocused(true)}
                onBlur={() => { setNameFocused(false); onCommit?.(charName, charDesc); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.target.blur(); } }}
                style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}
              />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>描述</span>
            <div
              onMouseEnter={() => setDescHovered(true)}
              onMouseLeave={() => setDescHovered(false)}
              style={{
                display: 'flex', flexDirection: 'column', height: '120px', borderRadius: '8px', padding: '9px 12px',
                background: descFocused ? 'rgba(45,195,225,0.04)' : descHovered ? '#222222' : '#1D1E1E',
                border: `1px solid ${descFocused ? 'rgba(45,195,225,0.6)' : descHovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}`,
                outline: descFocused ? '3px solid rgba(45,195,225,0.08)' : '1px solid #00000080',
                transition: 'border-color 120ms, background 120ms',
              }}
            >
              <textarea
                value={charDesc}
                onChange={(e) => setCharDesc(e.target.value)}
                onFocus={() => setDescFocused(true)}
                onBlur={() => { setDescFocused(false); onCommit?.(charName, charDesc); }}
                style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', resize: 'none', fontFamily: FONT, fontSize: '14px', lineHeight: '150%', color: '#FFFFFF' }}
              />
              <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '18px', color: charDesc.length > 300 ? '#F75F5F' : '#FFFFFF66', textAlign: 'right' }}>{charDesc.length}/300</span>
            </div>
          </div>

          {/* prompt textarea */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>提示词</span>
            <div
              onMouseEnter={() => setPromptHovered(true)}
              onMouseLeave={() => setPromptHovered(false)}
              style={{
                display: 'flex', flexDirection: 'column', height: '120px', borderRadius: '8px', padding: '9px 12px',
                background: promptFocused ? 'rgba(45,195,225,0.04)' : promptHovered ? '#222222' : '#1D1E1E',
                border: `1px solid ${promptFocused ? 'rgba(45,195,225,0.6)' : promptHovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}`,
                outline: promptFocused ? '3px solid rgba(45,195,225,0.08)' : '1px solid #00000080',
                transition: 'border-color 120ms, background 120ms',
              }}
            >
              <textarea
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                onFocus={() => setPromptFocused(true)}
                onBlur={() => setPromptFocused(false)}
                style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', resize: 'none', fontFamily: FONT, fontSize: '14px', lineHeight: '150%', color: '#FFFFFF' }}
              />
              <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '18px', color: promptText.length > 300 ? '#F75F5F' : '#FFFFFF66', textAlign: 'right' }}>{promptText.length}/300</span>
            </div>
          </div>

          {/* model select */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', position: 'relative' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>选择模型</span>
            <div
              style={{ ...selectStyle(modelHovered || modelOpen), border: `1px solid ${modelOpen ? 'rgba(45,195,225,0.6)' : modelHovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}` }}
              onMouseEnter={() => setModelHovered(true)}
              onMouseLeave={() => setModelHovered(false)}
              onClick={() => setModelOpen((v) => !v)}
            >
              <span style={{ flex: 1, fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}>{selectedModel}</span>
              <ChevronDownIcon />
            </div>
            {modelOpen && (
              <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 60, background: '#1D1E1E', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '4px', boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
                {modelOptions.map((opt) => (
                  <div
                    key={opt.value}
                    onClick={() => handleModelSelect(opt.value)}
                    style={{
                      padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontFamily: FONT, fontSize: '14px', lineHeight: '18px',
                      color: selectedModel === opt.value ? '#2DC3E1' : '#FFFFFFCC',
                      background: selectedModel === opt.value ? 'rgba(45,195,225,0.08)' : 'transparent',
                      transition: 'background 80ms',
                    }}
                    onMouseEnter={(e) => { if (selectedModel !== opt.value) e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = selectedModel === opt.value ? 'rgba(45,195,225,0.08)' : 'transparent'; }}
                  >
                    {opt.label}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ratio */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', position: 'relative' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>选择画面比例</span>
            <div
              style={{ ...selectStyle(ratioHovered || ratioOpen), border: `1px solid ${ratioOpen ? 'rgba(45,195,225,0.6)' : ratioHovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}` }}
              onMouseEnter={() => setRatioHovered(true)}
              onMouseLeave={() => setRatioHovered(false)}
              onClick={() => setRatioOpen((v) => !v)}
            >
              <span style={{ flex: 1, fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}>{selectedRatio}</span>
              <ChevronDownIcon />
            </div>
            {ratioOpen && (
              <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 60, background: '#1D1E1E', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '4px', boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
                {imageSelection.allowedRatios.map((opt) => (
                  <div
                    key={opt}
                    onClick={() => handleRatioSelect(opt)}
                    style={{
                      padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontFamily: FONT, fontSize: '14px', lineHeight: '18px',
                      color: selectedRatio === opt ? '#2DC3E1' : '#FFFFFFCC',
                      background: selectedRatio === opt ? 'rgba(45,195,225,0.08)' : 'transparent',
                      transition: 'background 80ms',
                    }}
                    onMouseEnter={(e) => { if (selectedRatio !== opt) e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = selectedRatio === opt ? 'rgba(45,195,225,0.08)' : 'transparent'; }}
                  >
                    {opt}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* quality */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', position: 'relative' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>质量</span>
            <div
              style={{ ...selectStyle(qualityHovered || qualityOpen), border: `1px solid ${qualityOpen ? 'rgba(45,195,225,0.6)' : qualityHovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}` }}
              onMouseEnter={() => setQualityHovered(true)}
              onMouseLeave={() => setQualityHovered(false)}
              onClick={() => setQualityOpen((v) => !v)}
            >
              <span style={{ flex: 1, fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}>{selectedQuality}</span>
              <ChevronDownIcon />
            </div>
            {qualityOpen && (
              <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 60, background: '#1D1E1E', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '4px', boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
                {imageSelection.allowedResolutions.map((opt) => (
                  <div
                    key={opt}
                    onClick={() => handleQualitySelect(opt)}
                    style={{
                      padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontFamily: FONT, fontSize: '14px', lineHeight: '18px',
                      color: selectedQuality === opt ? '#2DC3E1' : '#FFFFFFCC',
                      background: selectedQuality === opt ? 'rgba(45,195,225,0.08)' : 'transparent',
                      transition: 'background 80ms',
                    }}
                    onMouseEnter={(e) => { if (selectedQuality !== opt) e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = selectedQuality === opt ? 'rgba(45,195,225,0.08)' : 'transparent'; }}
                  >
                    {opt}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* count */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', position: 'relative' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>生成数量</span>
            <div
              style={{ ...selectStyle(countHovered || countOpen), border: `1px solid ${countOpen ? 'rgba(45,195,225,0.6)' : countHovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'}` }}
              onMouseEnter={() => setCountHovered(true)}
              onMouseLeave={() => setCountHovered(false)}
              onClick={() => setCountOpen((v) => !v)}
            >
              <span style={{ flex: 1, fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}>{selectedCount}张</span>
              <ChevronDownIcon />
            </div>
            {countOpen && (
              <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 60, background: '#1D1E1E', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '4px', boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
                {imageSelection.allowedCounts.map((opt) => (
                  <div
                    key={opt}
                    onClick={() => handleCountSelect(opt)}
                    style={{
                      padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontFamily: FONT, fontSize: '14px', lineHeight: '18px',
                      color: selectedCount === opt ? '#2DC3E1' : '#FFFFFFCC',
                      background: selectedCount === opt ? 'rgba(45,195,225,0.08)' : 'transparent',
                      transition: 'background 80ms',
                    }}
                    onMouseEnter={(e) => { if (selectedCount !== opt) e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = selectedCount === opt ? 'rgba(45,195,225,0.08)' : 'transparent'; }}
                  >
                    {opt}张
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ref image */}
          <RefImageField projectId={projectId} subjectId={char.id} />

          {/* generation mode radio */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>生成方式</span>
            <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
              {[{ key: 'main', label: '主视图' }, { key: 'multi', label: '多视图' }].map(({ key, label }) => {
                const active = genMode === key;
                return (
                  <RadioOption key={key} label={label} checked={active} onChange={() => setGenMode(key)} />
                );
              })}
            </div>
          </div>

          {/* generate button — follows content, not fixed to bottom */}
          <div style={{ paddingBottom: '8px' }}>
            <button
              type="button"
              disabled={!canGenerate}
              onMouseEnter={() => setGenHovered(true)}
              onMouseLeave={() => { setGenHovered(false); setGenPressed(false); }}
              onMouseDown={() => setGenPressed(true)}
              onMouseUp={() => setGenHovered(true)}
              onClick={async () => {
                if (!projectId || !char?.id || !canGenerate) return;
                const placeholder = `generated-${Date.now()}`;
                setGeneratedImages((prev) => [{ url: null, settled: false, id: placeholder }, ...prev]);
                try {
                  const createdImage = await apiGenerateSubjectImage(projectId, char.id, {
                    prompt: promptText,
                    model: selectedModel,
                    ratio: imageSelection.nextRatio || selectedRatio,
                    resolution: imageSelection.nextResolution || selectedQuality,
                    count: Number(imageSelection.nextCount || selectedCount || 1),
                    generationMode: genMode,
                  });
                  const refreshedImages = await apiGetSubjectImages(projectId, char.id);
                  setGeneratedImages(
                    refreshedImages.map((image) => ({
                      id: image.id,
                      url: image.imageUrl,
                      settled: image.isPrimary,
                    })),
                  );

                  if (createdImage.isPrimary) {
                    onCoverChange?.(createdImage.imageUrl);
                  }
                } catch (_error) {
                  setGeneratedImages((prev) => prev.filter((img) => img.id !== placeholder));
                }
              }}
              style={{
                display: 'flex', alignItems: 'center', height: '36px', borderRadius: '8px', padding: '0 16px', gap: '4px', cursor: canGenerate ? 'pointer' : 'default', border: '1px solid rgba(255,255,255,0.2)',
                background: genPressed ? '#28AFCA' : genHovered ? '#35D4F5' : '#2DC3E1',
                outline: '1px solid #00000080',
                backgroundImage: 'linear-gradient(in oklab 107.51deg, oklab(84.6% -0.114 0.031 / 30%) 8.14%, oklab(84.6% -0.114 0.031 / 0%) 54.48%)',
                transition: 'background 100ms',
                opacity: canGenerate ? 1 : 0.5,
              }}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
                <path d="M3 5V3.188C3 2.891 3.029 2.783 3.083 2.674C3.138 2.566 3.218 2.481 3.32 2.422C3.422 2.364 3.523 2.333 3.801 2.333H12.199C12.477 2.333 12.578 2.364 12.68 2.422C12.782 2.481 12.862 2.566 12.916 2.674C12.971 2.783 13 2.891 13 3.188V5" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M1.667 5H14.333V13.667H1.667V5Z" stroke="#090909" strokeLinejoin="round" />
                <path fillRule="evenodd" clipRule="evenodd" d="M4.333 8.667C4.886 8.667 5.333 8.219 5.333 7.667C5.333 7.114 4.886 6.667 4.333 6.667C3.781 6.667 3.333 7.114 3.333 7.667C3.333 8.219 3.781 8.667 4.333 8.667Z" fill="#090909" />
                <path d="M1.856 13.463L5 10L6.667 11.333L8.667 9L14.131 13.463" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '14px', lineHeight: '18px', color: '#090909', whiteSpace: 'nowrap' }}>
                {canGenerate ? '生成图片' : '请选择生成参数'}
              </span>
            </button>
          </div>
        </div>

        {/* right: image list */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingLeft: '12px', paddingRight: '24px', paddingTop: '8px', paddingBottom: '8px', background: '#161616', height: '100%', boxSizing: 'border-box' }}>
          <ImageViewModal open={!!viewImageUrl} imageUrl={viewImageUrl} onClose={() => setViewImageUrl(null)} />
          {generatedImages.map((img, i) => (
            <ImageItem
              key={img.id ?? img.url + i}
              imageUrl={img.url}
              settled={img.settled}
              onView={setViewImageUrl}
              onDownload={async () => {
                if (!projectId || !char?.id || !img.id) return;
                await apiDownloadSubjectImage(
                  projectId,
                  char.id,
                  img.id,
                  `${char.name || 'subject'}-${img.id}.png`,
                );
              }}
              onSettledChange={async (newSettled) => {
                if (!newSettled || !projectId || !char?.id || !img.id) return;

                const primaryImage = await apiSetPrimarySubjectImage(projectId, char.id, img.id);
                setGeneratedImages((prev) => prev.map((item) => ({
                  ...item,
                  url: item.id === primaryImage.id ? primaryImage.imageUrl : item.url,
                  settled: item.id === primaryImage.id,
                })));
                onCoverChange?.(primaryImage.imageUrl);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Main export ────────────────────────────────────────────────────────────

function upsertSubject(list, nextSubject) {
  return [...list.filter((item) => item.id !== nextSubject.id), nextSubject];
}

function removeSubject(list, subjectId) {
  return list.filter((item) => item.id !== subjectId);
}

function normalizeEpisodeOption(episode) {
  return {
    id: episode?.id || '',
    title: episode?.title || '',
    label: episode?.label || episode?.title || '',
  };
}

export default function SubjectPage({
  projectId,
  projectName = '',
  onBack,
  onUnlockStep,
  onStartStoryboard,
  initialTab = 'char',
  episodes: externalEpisodes = [],
  selectedEpisodeId,
  chars: externalChars,
  onCharsChange,
  scenes: externalScenes,
  onScenesChange,
  props: externalProps,
  onPropsChange,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [episodes, setEpisodes] = useState([]);
  const [activeEpisode, setActiveEpisode] = useState('');
  const [batchGenOpen, setBatchGenOpen] = useState(false);
  const [selectedChar, setSelectedChar] = useState(null);
  const [selectedScene, setSelectedScene] = useState(null);
  const [selectedProp, setSelectedProp] = useState(null);
  const [voiceModalChar, setVoiceModalChar] = useState(null);
  const [internalChars, setInternalChars] = useState([]);
  const chars = (externalChars !== undefined && externalChars !== null) ? externalChars : internalChars;
  function setChars(updater) {
    const next = typeof updater === 'function' ? updater(chars) : updater;
    setInternalChars(next);
    onCharsChange?.(next);
  }
  const [internalScenes, setInternalScenes] = useState([]);
  const scenes = (externalScenes !== undefined && externalScenes !== null) ? externalScenes : internalScenes;
  function setScenes(updater) {
    const next = typeof updater === 'function' ? updater(scenes) : updater;
    setInternalScenes(next);
    onScenesChange?.(next);
  }
  const [internalProps, setInternalProps] = useState([]);
  const props = (externalProps !== undefined && externalProps !== null) ? externalProps : internalProps;
  function setProps(updater) {
    const next = typeof updater === 'function' ? updater(props) : updater;
    setInternalProps(next);
    onPropsChange?.(next);
  }
  const [charVoices, setCharVoices] = useState({});
  const [modelOptions, setModelOptions] = useState([]);
  const [voiceOptions, setVoiceOptions] = useState([]);
  const [toast, setToast] = useState(null);
  const [isStartingStoryboard, setIsStartingStoryboard] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!projectId) return undefined;

    apiGetModels()
      .then((list) => {
        if (!cancelled) {
          setModelOptions(list);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setModelOptions([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;

    apiGetVoices()
      .then((list) => {
        if (!cancelled) {
          setVoiceOptions(list.filter((voice) => voice.voiceId && voice.name));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVoiceOptions([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const nextEpisodes = Array.isArray(externalEpisodes)
      ? externalEpisodes.map(normalizeEpisodeOption).filter((episode) => episode.id)
      : [];

    if (nextEpisodes.length > 0) {
      setEpisodes(nextEpisodes);
      return;
    }

    let cancelled = false;

    if (!projectId) {
      setEpisodes([]);
      return undefined;
    }

    apiGetEpisodes(projectId)
      .then((list) => {
        if (!cancelled) {
          setEpisodes(list.map(normalizeEpisodeOption));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEpisodes([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, externalEpisodes]);

  useEffect(() => {
    if (selectedEpisodeId && episodes.some((episode) => episode.id === selectedEpisodeId)) {
      setActiveEpisode(selectedEpisodeId);
      return;
    }

    if (!activeEpisode && episodes.length > 0) {
      setActiveEpisode(episodes[0].id);
      return;
    }

    if (activeEpisode && episodes.length > 0 && !episodes.some((episode) => episode.id === activeEpisode)) {
      setActiveEpisode(episodes[0].id);
    }
  }, [selectedEpisodeId, episodes, activeEpisode]);

  useEffect(() => {
    let cancelled = false;

    if (!projectId) {
      setChars([]);
      setScenes([]);
      setProps([]);
      return undefined;
    }

    Promise.all([
      apiGetSubjects(projectId, { type: 'char', episodeId: activeEpisode || undefined }),
      apiGetSubjects(projectId, { type: 'scene', episodeId: activeEpisode || undefined }),
      apiGetSubjects(projectId, { type: 'prop', episodeId: activeEpisode || undefined }),
    ])
      .then(([charList, sceneList, propList]) => {
        if (cancelled) return;
        setChars(charList);
        setScenes(sceneList);
        setProps(propList);
      })
      .catch(() => {
        if (cancelled) return;
        setChars([]);
        setScenes([]);
        setProps([]);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, activeEpisode]);

  useEffect(() => {
    setSelectedChar(null);
    setSelectedScene(null);
    setSelectedProp(null);
  }, [activeEpisode]);

  useEffect(() => {
    setCharVoices(Object.fromEntries(chars.map((char) => [char.id, char.voiceId || null])));
  }, [chars]);

  const resolveVoiceLabel = (voiceId) => {
    if (!voiceId) return '';
    return voiceOptions.find((voice) => voice.voiceId === voiceId || voice.id === voiceId)?.name || '';
  };

  const counts = {
    char: chars.length,
    scene: scenes.length,
    prop: props.length,
  };

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    window.setTimeout(() => setToast(null), 2500);
  }

  const handleAdd = async () => {
    if (!projectId) return;

    const currentList = activeTab === 'char' ? chars : activeTab === 'scene' ? scenes : props;

    try {
      const createdSubject = await apiCreateSubject(projectId, activeTab, {
        name: getDefaultSubjectName(activeTab, currentList),
        episodeId: activeEpisode || null,
        isGlobal: !activeEpisode,
      });

      if (activeTab === 'char') {
        setChars((prev) => [...prev, createdSubject]);
        setSelectedChar(createdSubject);
      } else if (activeTab === 'scene') {
        setScenes((prev) => [...prev, createdSubject]);
        setSelectedScene(createdSubject);
      } else if (activeTab === 'prop') {
        setProps((prev) => [...prev, createdSubject]);
        setSelectedProp(createdSubject);
      }
    } catch (error) {
      showToast(error?.message || `新增${TABS.find((tab) => tab.key === activeTab)?.label ?? '主体'}失败`, 'warning');
    }
  };

  useEffect(() => {
    if (chars.length + scenes.length + props.length > 0) onUnlockStep?.('subject');
  }, [chars.length, scenes.length, props.length, onUnlockStep]);

  async function handleDeleteSubject(type, subject) {
    if (!projectId || !subject?.id) return;

    try {
      await apiDeleteSubject(projectId, subject.id);

      if (type === 'char') {
        setChars((prev) => removeSubject(prev, subject.id));
        if (selectedChar?.id === subject.id) setSelectedChar(null);
      } else if (type === 'scene') {
        setScenes((prev) => removeSubject(prev, subject.id));
        if (selectedScene?.id === subject.id) setSelectedScene(null);
      } else if (type === 'prop') {
        setProps((prev) => removeSubject(prev, subject.id));
        if (selectedProp?.id === subject.id) setSelectedProp(null);
      }
    } catch (error) {
      showToast(error?.message || '删除主体失败', 'warning');
    }
  }

  async function handleUpdateSubject(type, subjectId, data) {
    if (!projectId || !subjectId) return;

    try {
      const updatedSubject = await apiUpdateSubject(projectId, subjectId, data);

      if (type === 'char') {
        setChars((prev) => upsertSubject(prev, updatedSubject));
        if (selectedChar?.id === subjectId) setSelectedChar(updatedSubject);
      } else if (type === 'scene') {
        setScenes((prev) => upsertSubject(prev, updatedSubject));
        if (selectedScene?.id === subjectId) setSelectedScene(updatedSubject);
      } else if (type === 'prop') {
        setProps((prev) => upsertSubject(prev, updatedSubject));
        if (selectedProp?.id === subjectId) setSelectedProp(updatedSubject);
      }
    } catch (error) {
      showToast(error?.message || '保存主体失败', 'warning');
    }
  }

  async function handleStartStoryboard() {
    if (isStartingStoryboard) return;

    if (!projectId) {
      showToast('项目不存在，无法生成分镜', 'warning');
      return;
    }

    if (!activeEpisode) {
      showToast('请先选择分集', 'warning');
      return;
    }

    setIsStartingStoryboard(true);
    try {
      const createdStoryboards = await apiGenerateStoryboardsFromEpisode(projectId, activeEpisode);
      showToast(`已生成 ${createdStoryboards.length} 个分镜`);
      onStartStoryboard?.(activeEpisode);
    } catch (error) {
      showToast(error?.message || '自动生成分镜失败', 'warning');
    } finally {
      setIsStartingStoryboard(false);
    }
  }

  return (
    <div
      className="bg-neutral-200 rounded-[16px] border border-solid border-[#FFFFFF14] overflow-hidden"
      style={{
        position: 'absolute',
        inset: 0,
        marginBottom: '24px',
        marginRight: '32px',
        padding: '16px 24px',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Toolbar
        projectName={projectName}
        episodes={episodes}
        activeEpisode={activeEpisode}
        onEpisodeChange={setActiveEpisode}
        onBack={onBack}
        addLabel={`添加${TABS.find((t) => t.key === activeTab)?.label ?? '主体'}`}
        onAddChar={handleAdd}
        onBatchGen={() => setBatchGenOpen(true)}
        onStartStoryboard={handleStartStoryboard}
        tabLabel={TABS.find((t) => t.key === activeTab)?.label ?? '主体'}
      />

      <TabNav
        activeTab={activeTab}
        counts={counts}
        onChange={(tab) => {
          setActiveTab(tab);
          setSelectedChar(null);
          setSelectedScene(null);
          setSelectedProp(null);
        }}
      />

      {/* card grid */}
      <div
        className="flex flex-wrap content-start gap-[16px] flex-1 self-stretch overflow-auto min-h-0"
        style={{ paddingTop: '16px' }}
      >
        {activeTab === 'char' && chars.map((char) => (
          <CharCard
            key={char.id}
            name={char.name}
            desc={char.desc}
            imageUrl={char.imageUrl}
            voice={resolveVoiceLabel(charVoices[char.id])}
            onVoiceClick={voiceOptions.length > 0 ? () => setVoiceModalChar(char) : undefined}
            onClick={() => setSelectedChar(char)}
            onDelete={() => handleDeleteSubject('char', char)}
          />
        ))}
        {activeTab === 'char' && <AddCard onClick={handleAdd} />}
        {activeTab === 'scene' && scenes.map((scene) => (
          <CharCard
            key={scene.id}
            name={scene.name}
            desc={scene.desc}
            imageUrl={scene.imageUrl}
            onClick={() => setSelectedScene(scene)}
            onDelete={() => handleDeleteSubject('scene', scene)}
          />
        ))}
        {activeTab === 'scene' && <AddCard onClick={handleAdd} />}
        {activeTab === 'prop' && props.map((prop) => (
          <CharCard
            key={prop.id}
            name={prop.name}
            desc={prop.desc}
            imageUrl={prop.imageUrl}
            onClick={() => setSelectedProp(prop)}
            onDelete={() => handleDeleteSubject('prop', prop)}
          />
        ))}
        {activeTab === 'prop' && <AddCard onClick={handleAdd} />}
      </div>

      {/* edit panel */}
      {selectedChar && (
        <EditSubjectPanel
          key={selectedChar.id}
          projectId={projectId}
          char={selectedChar}
          tabLabel="角色"
          modelOptions={modelOptions}
          onClose={() => setSelectedChar(null)}
          onCommit={(name, desc) => handleUpdateSubject('char', selectedChar.id, { name, desc })}
          onCoverChange={(imageUrl) => handleUpdateSubject('char', selectedChar.id, { imageUrl })}
        />
      )}
      {selectedScene && (
        <EditSubjectPanel
          key={selectedScene.id}
          projectId={projectId}
          char={selectedScene}
          tabLabel="场景"
          modelOptions={modelOptions}
          onClose={() => setSelectedScene(null)}
          onCommit={(name, desc) => handleUpdateSubject('scene', selectedScene.id, { name, desc })}
          onCoverChange={(imageUrl) => handleUpdateSubject('scene', selectedScene.id, { imageUrl })}
        />
      )}
      {selectedProp && (
        <EditSubjectPanel
          key={selectedProp.id}
          projectId={projectId}
          char={selectedProp}
          tabLabel="道具"
          modelOptions={modelOptions}
          onClose={() => setSelectedProp(null)}
          onCommit={(name, desc) => handleUpdateSubject('prop', selectedProp.id, { name, desc })}
          onCoverChange={(imageUrl) => handleUpdateSubject('prop', selectedProp.id, { imageUrl })}
        />
      )}

      {/* voice select modal */}
      {voiceModalChar && voiceOptions.length > 0 && (
        <VoiceSelectModal
          open
          currentVoice={charVoices[voiceModalChar.id]}
          voices={voiceOptions}
          onClose={() => setVoiceModalChar(null)}
          onConfirm={async (v) => {
            if (!projectId) return;
            await handleUpdateSubject('char', voiceModalChar.id, { voiceId: v });
            setCharVoices((prev) => ({ ...prev, [voiceModalChar.id]: v }));
            setVoiceModalChar(null);
          }}
        />
      )}

      <BatchGenerateModal
        open={batchGenOpen}
        onClose={() => setBatchGenOpen(false)}
        models={modelOptions}
        onConfirm={(params) => apiBatchGenerate(projectId, {
          ...params,
          subjectIds: (activeTab === 'char' ? chars : activeTab === 'scene' ? scenes : props).map((item) => item.id),
        })}
      />
      {toast && createPortal(
        <div
          style={{
            position: 'fixed',
            top: '25vh',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
            pointerEvents: 'none',
            animation: 'slideUpBounce 250ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
          }}
        >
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
    </div>
  );
}

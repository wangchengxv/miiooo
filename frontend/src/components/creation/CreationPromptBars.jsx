import { useEffect, useRef, useState } from 'react';
import {
  FONT,
  IconArrowUp,
  IconAudio,
  IconClose,
  IconImage,
  IconPlus,
  IconVideo,
} from './CreationShared';

function PromptShell({ children }) {
  return (
    <div
      style={{
        marginTop: 'auto',
        position: 'sticky',
        bottom: 0,
        zIndex: 20,
        padding: '0 24px 24px 24px',
        background: 'linear-gradient(180deg, rgba(22,22,22,0), rgba(22,22,22,0.92) 18%, rgba(22,22,22,1) 54%)',
      }}
    >
      <div
        style={{
          maxWidth: '1000px',
          margin: '0 auto',
          borderRadius: '20px',
          border: '1px solid rgba(255,255,255,0.12)',
          backgroundColor: 'rgba(17,17,17,0.96)',
          boxShadow: '0 16px 48px rgba(0,0,0,0.32)',
          backdropFilter: 'blur(18px)',
          padding: '14px 16px 16px 16px',
        }}
      >
        {children}
      </div>
    </div>
  );
}

function PromptTextArea({
  value,
  onChange,
  placeholder,
  textareaRef,
  onKeyDown,
  disabled = false,
}) {
  return (
    <textarea
      ref={textareaRef}
      value={value}
      disabled={disabled}
      onChange={(event) => {
        onChange(event.target.value);
        const element = textareaRef.current;
        if (element) {
          element.style.height = 'auto';
          element.style.height = `${Math.min(element.scrollHeight, 132)}px`;
        }
      }}
      onKeyDown={onKeyDown}
      rows={3}
      placeholder={placeholder}
      style={{
        width: '100%',
        minHeight: '68px',
        resize: 'none',
        border: 'none',
        outline: 'none',
        background: 'transparent',
        color: '#FFFFFF',
        fontFamily: FONT,
        fontSize: '15px',
        lineHeight: '24px',
      }}
      className="placeholder:text-[rgba(255,255,255,0.28)]"
    />
  );
}

const IMAGE_RATIO_OPTIONS = ['16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '1:1', '21:9'];
const IMAGE_RESOLUTION_OPTIONS = ['0.5K', '1K', '2K', '3K', '4K', '1080p'];
const IMAGE_COUNT_OPTIONS = ['1', '2', '3', '4'];
const VIDEO_RATIO_OPTIONS = ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9'];
const VIDEO_RESOLUTION_OPTIONS = ['720p', '1080p', '2K', '4K'];
const VIDEO_DURATION_OPTIONS = ['auto', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '2', '3'];
const CREATION_TYPE_OPTIONS = [
  { value: 'image', label: '图片生成', icon: IconImage },
  { value: 'video', label: '视频生成', icon: IconVideo },
  { value: 'audio', label: '配音生成', icon: IconAudio },
];
const VIDEO_REFERENCE_MODE_OPTIONS = [
  { value: 'full', label: '全能参考' },
  { value: 'video_ref', label: '首尾帧' },
  { value: 'first_frame', label: '首帧参考' },
  { value: 'last_frame', label: '尾帧参考' },
];

function IconChevronDown({ color = '#FFFFFF80' }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M2.75 4.5L6 7.75L9.25 4.5" stroke={color} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ToolbarPill({ label, children, minWidth = 'auto' }) {
  return (
    <label
      style={{
        minWidth,
        height: '30px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '0 10px',
        borderRadius: '999px',
        border: '1px solid rgba(255,255,255,0.08)',
        backgroundColor: '#151515',
      }}
    >
      {label ? (
        <span
          style={{
            fontFamily: FONT,
            fontSize: '12px',
            lineHeight: '16px',
            color: '#FFFFFF66',
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </span>
      ) : null}
      {children}
    </label>
  );
}

function ToolbarSelect({
  label,
  value,
  onChange,
  options,
  placeholder = '请选择',
  minWidth,
  includePlaceholder = true,
}) {
  return (
    <ToolbarPill label={label} minWidth={minWidth}>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={{
          appearance: 'none',
          WebkitAppearance: 'none',
          border: 'none',
          outline: 'none',
          background: 'transparent',
          color: '#FFFFFFCC',
          fontFamily: FONT,
          fontSize: '12px',
          lineHeight: '16px',
          minWidth: '52px',
          paddingRight: '16px',
        }}
      >
        {includePlaceholder ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <IconChevronDown />
    </ToolbarPill>
  );
}

function ToolbarInput({ label, value, onChange, type = 'text', minWidth = '76px' }) {
  return (
    <ToolbarPill label={label}>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={{
          width: minWidth,
          border: 'none',
          outline: 'none',
          background: 'transparent',
          color: '#FFFFFFCC',
          fontFamily: FONT,
          fontSize: '12px',
          lineHeight: '16px',
        }}
      />
    </ToolbarPill>
  );
}

function TogglePill({ label, checked, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      style={{
        height: '30px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '0 10px',
        borderRadius: '999px',
        border: '1px solid rgba(255,255,255,0.08)',
        backgroundColor: '#151515',
        color: '#FFFFFFCC',
        fontFamily: FONT,
        fontSize: '12px',
        lineHeight: '16px',
        cursor: 'pointer',
      }}
    >
      <span>{label}</span>
      <span
        style={{
          width: '28px',
          height: '16px',
          borderRadius: '999px',
          backgroundColor: checked ? '#2DC3E1' : 'rgba(255,255,255,0.12)',
          position: 'relative',
        }}
      >
        <span
          style={{
            width: '12px',
            height: '12px',
            borderRadius: '50%',
            backgroundColor: checked ? '#090909' : '#FFFFFF',
            position: 'absolute',
            top: '2px',
            left: checked ? '14px' : '2px',
          }}
        />
      </span>
    </button>
  );
}

function ReferenceThumb({ item, label, onRemove, onClick }) {
  const previewUrl = item.previewUrl || item.thumbnailUrl || item.url;
  return (
    <div
      style={{
        position: 'relative',
        width: '52px',
        height: '52px',
        borderRadius: '6px',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.12)',
        backgroundColor: '#FFFFFF14',
        flexShrink: 0,
        cursor: onClick ? 'pointer' : 'default',
      }}
      onClick={onClick}
    >
      {previewUrl ? (
        <img src={previewUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <IconImage color="#FFFFFF4D" />
        </div>
      )}
      <div
        style={{
          position: 'absolute',
          insetInline: 0,
          bottom: 0,
          padding: '12px 4px 4px 4px',
          background: 'linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.78))',
          textAlign: 'center',
          color: '#FFFFFF',
          fontFamily: FONT,
          fontSize: '9px',
          lineHeight: '11px',
        }}
      >
        {label}
      </div>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        style={{
          position: 'absolute',
          top: '4px',
          right: '4px',
          width: '16px',
          height: '16px',
          border: 'none',
          borderRadius: '999px',
          backgroundColor: 'rgba(0,0,0,0.72)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          padding: 0,
        }}
      >
        <IconClose color="#FFFFFFCC" />
      </button>
    </div>
  );
}

function AddReferenceTile({ onClick, subLabel }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: '52px',
        height: '52px',
        borderRadius: '6px',
        border: '1px solid rgba(255,255,255,0.12)',
        backgroundColor: '#FFFFFF12',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '2px',
        cursor: 'pointer',
        flexShrink: 0,
      }}
    >
      <IconPlus />
      <span
        style={{
          fontFamily: FONT,
          fontSize: '9px',
          lineHeight: '11px',
          color: '#FFFFFF80',
        }}
      >
        {subLabel}
      </span>
    </button>
  );
}

function SubmitButton({ disabled, onClick, loading = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        width: '36px',
        height: '36px',
        borderRadius: '50%',
        border: '1px solid rgba(255,255,255,0.14)',
        backgroundColor: disabled ? '#2B2B2B' : '#2DC3E1',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        flexShrink: 0,
      }}
    >
      {loading ? (
        <div
          style={{
            width: '14px',
            height: '14px',
            borderRadius: '50%',
            border: '2px solid rgba(9,9,9,0.24)',
            borderTopColor: '#090909',
            animation: 'spin 0.8s linear infinite',
          }}
        />
      ) : (
        <IconArrowUp />
      )}
    </button>
  );
}

function SelectionOptionButton({ active, children, onClick, compact = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        height: compact ? '30px' : '34px',
        borderRadius: '10px',
        border: active ? '1px solid rgba(255,255,255,0.4)' : '1px solid transparent',
        backgroundColor: active ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.07)',
        color: '#FFFFFF',
        fontFamily: FONT,
        fontSize: '12px',
        lineHeight: '16px',
        padding: compact ? '0 12px' : '0 14px',
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}

function CreationTypeSelector({ activeTab, onChange }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const activeType = CREATION_TYPE_OPTIONS.find((item) => item.value === activeTab) || CREATION_TYPE_OPTIONS[0];
  const ActiveIcon = activeType.icon;

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          minWidth: '120px',
          height: '30px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 10px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.08)',
          backgroundColor: '#151515',
          color: '#FFFFFFCC',
          fontFamily: FONT,
          fontSize: '12px',
          lineHeight: '16px',
          cursor: 'pointer',
        }}
      >
        <ActiveIcon color="#FFFFFFCC" />
        <span style={{ whiteSpace: 'nowrap' }}>{activeType.label}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <IconChevronDown color={open ? '#FFFFFF' : '#FFFFFF80'} />
        </span>
      </button>

      {open ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 'calc(100% + 12px)',
            width: '168px',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#070707',
            boxShadow: '0 24px 90px rgba(0,0,0,0.48)',
            padding: '8px',
            zIndex: 40,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {CREATION_TYPE_OPTIONS.map((item) => {
              const ItemIcon = item.icon;
              const isActive = item.value === activeTab;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}
                  style={{
                    height: '34px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: isActive ? 'rgba(255,255,255,0.12)' : 'transparent',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '0 10px',
                    cursor: 'pointer',
                    fontFamily: FONT,
                    fontSize: '12px',
                    lineHeight: '16px',
                    textAlign: 'left',
                  }}
                >
                  <ItemIcon color="#FFFFFFCC" />
                  <span style={{ flex: 1 }}>{item.label}</span>
                  {isActive ? <span style={{ color: '#FFFFFFCC' }}>✓</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function VideoReferenceModeSelector({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const activeOption = VIDEO_REFERENCE_MODE_OPTIONS.find((item) => item.value === value) || VIDEO_REFERENCE_MODE_OPTIONS[0];

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          minWidth: '116px',
          height: '30px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 10px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.08)',
          backgroundColor: '#151515',
          color: '#FFFFFFCC',
          fontFamily: FONT,
          fontSize: '12px',
          lineHeight: '16px',
          cursor: 'pointer',
        }}
      >
        <span style={{ color: '#FFFFFF66' }}>参考</span>
        <span style={{ whiteSpace: 'nowrap' }}>{activeOption.label}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <IconChevronDown color={open ? '#FFFFFF' : '#FFFFFF80'} />
        </span>
      </button>

      {open ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 'calc(100% + 12px)',
            width: '168px',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#070707',
            boxShadow: '0 24px 90px rgba(0,0,0,0.48)',
            padding: '8px',
            zIndex: 40,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {VIDEO_REFERENCE_MODE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                style={{
                  height: '34px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: value === option.value ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: '#FFFFFF',
                  fontFamily: FONT,
                  fontSize: '12px',
                  lineHeight: '16px',
                  textAlign: 'left',
                  padding: '0 10px',
                  cursor: 'pointer',
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ImageSpecSelector({
  imageRatio,
  setImageRatio,
  imageResolution,
  setImageResolution,
  imageCount,
  setImageCount,
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          minWidth: '168px',
          height: '30px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 10px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.08)',
          backgroundColor: '#151515',
          color: '#FFFFFFCC',
          fontFamily: FONT,
          fontSize: '12px',
          lineHeight: '16px',
          cursor: 'pointer',
        }}
      >
        <span style={{ color: '#FFFFFF66' }}>参数</span>
        <span style={{ whiteSpace: 'nowrap' }}>{imageRatio} {imageResolution} {imageCount}张</span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <IconChevronDown color={open ? '#FFFFFF' : '#FFFFFF80'} />
        </span>
      </button>

      {open ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 'calc(100% + 12px)',
            width: '312px',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#070707',
            boxShadow: '0 24px 90px rgba(0,0,0,0.48)',
            padding: '12px',
            zIndex: 40,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <div style={{ marginBottom: '8px', fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF59' }}>比例</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
                {IMAGE_RATIO_OPTIONS.map((ratio) => (
                  <SelectionOptionButton
                    key={ratio}
                    active={imageRatio === ratio}
                    onClick={() => setImageRatio(ratio)}
                  >
                    {ratio}
                  </SelectionOptionButton>
                ))}
              </div>
            </div>

            <div>
              <div style={{ marginBottom: '8px', fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF59' }}>分辨率</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                {IMAGE_RESOLUTION_OPTIONS.map((resolution) => (
                  <SelectionOptionButton
                    key={resolution}
                    active={imageResolution === resolution}
                    onClick={() => setImageResolution(resolution)}
                  >
                    {resolution}
                  </SelectionOptionButton>
                ))}
              </div>
            </div>

            <div>
              <div style={{ marginBottom: '8px', fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF59' }}>数量</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
                {IMAGE_COUNT_OPTIONS.map((count) => (
                  <SelectionOptionButton
                    key={count}
                    active={imageCount === count}
                    onClick={() => setImageCount(count)}
                  >
                    {count}张
                  </SelectionOptionButton>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function VideoSpecSelector({
  videoRatio,
  setVideoRatio,
  videoResolution,
  setVideoResolution,
  videoDuration,
  setVideoDuration,
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          minWidth: '172px',
          height: '30px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 10px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.08)',
          backgroundColor: '#151515',
          color: '#FFFFFFCC',
          fontFamily: FONT,
          fontSize: '12px',
          lineHeight: '16px',
          cursor: 'pointer',
        }}
      >
        <span style={{ color: '#FFFFFF66' }}>参数</span>
        <span style={{ whiteSpace: 'nowrap' }}>
          {videoRatio} {videoResolution} {videoDuration === 'auto' ? 'auto' : `${videoDuration}s`}
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <IconChevronDown color={open ? '#FFFFFF' : '#FFFFFF80'} />
        </span>
      </button>

      {open ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 'calc(100% + 12px)',
            width: '360px',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#070707',
            boxShadow: '0 24px 90px rgba(0,0,0,0.48)',
            padding: '12px',
            zIndex: 40,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <div style={{ marginBottom: '8px', fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF59' }}>比例</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
                {VIDEO_RATIO_OPTIONS.map((ratio) => (
                  <SelectionOptionButton
                    key={ratio}
                    active={videoRatio === ratio}
                    onClick={() => setVideoRatio(ratio)}
                  >
                    {ratio}
                  </SelectionOptionButton>
                ))}
              </div>
            </div>

            <div>
              <div style={{ marginBottom: '8px', fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF59' }}>分辨率</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                {VIDEO_RESOLUTION_OPTIONS.map((resolution) => (
                  <SelectionOptionButton
                    key={resolution}
                    active={videoResolution === resolution}
                    onClick={() => setVideoResolution(resolution)}
                  >
                    {resolution}
                  </SelectionOptionButton>
                ))}
              </div>
            </div>

            <div>
              <div style={{ marginBottom: '8px', fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF59' }}>时长</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
                {VIDEO_DURATION_OPTIONS.map((duration) => (
                  <SelectionOptionButton
                    key={duration}
                    active={videoDuration === duration}
                    onClick={() => setVideoDuration(duration)}
                    compact
                  >
                    {duration === 'auto' ? 'auto' : `${duration}s`}
                  </SelectionOptionButton>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ProjectSelector({ projects, selectedProjectId, setSelectedProjectId, allowUnlinked = false }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const selectedProject = selectedProjectId === ''
    ? { id: '', name: '不关联' }
    : projects.find((project) => project.id === selectedProjectId) || null;

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          minWidth: '148px',
          height: '30px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 10px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.08)',
          backgroundColor: '#151515',
          color: '#FFFFFFCC',
          fontFamily: FONT,
          fontSize: '12px',
          lineHeight: '16px',
          cursor: 'pointer',
        }}
      >
        <span style={{ color: '#FFFFFF66' }}>项目</span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selectedProject?.name || ''}
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <IconChevronDown color={open ? '#FFFFFF' : '#FFFFFF80'} />
        </span>
      </button>

      {open ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 'calc(100% + 12px)',
            width: '220px',
            maxHeight: '260px',
            overflowY: 'auto',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#070707',
            boxShadow: '0 24px 90px rgba(0,0,0,0.48)',
            padding: '8px',
            zIndex: 40,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {allowUnlinked ? (
              <button
                key="unlinked"
                type="button"
                onClick={() => {
                  setSelectedProjectId('');
                  setOpen(false);
                }}
                style={{
                  height: '34px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: selectedProjectId === '' ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: '#FFFFFF',
                  fontFamily: FONT,
                  fontSize: '12px',
                  lineHeight: '16px',
                  textAlign: 'left',
                  padding: '0 10px',
                  cursor: 'pointer',
                }}
              >
                不关联
              </button>
            ) : null}
            {projects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => {
                  setSelectedProjectId(project.id);
                  setOpen(false);
                }}
                style={{
                  height: '34px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: selectedProjectId === project.id ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: '#FFFFFF',
                  fontFamily: FONT,
                  fontSize: '12px',
                  lineHeight: '16px',
                  textAlign: 'left',
                  padding: '0 10px',
                  cursor: 'pointer',
                }}
              >
                {project.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ModelSelector({
  label = '模型',
  options,
  selectedValue,
  onChange,
  minWidth = '148px',
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const selectedOption = options.find((option) => option.value === selectedValue) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          minWidth,
          maxWidth: '240px',
          height: '30px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 10px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.08)',
          backgroundColor: '#151515',
          color: '#FFFFFFCC',
          fontFamily: FONT,
          fontSize: '12px',
          lineHeight: '16px',
          cursor: 'pointer',
        }}
      >
        <span style={{ color: '#FFFFFF66', whiteSpace: 'nowrap' }}>{label}</span>
        <span
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {selectedOption?.label || '请选择模型'}
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <IconChevronDown color={open ? '#FFFFFF' : '#FFFFFF80'} />
        </span>
      </button>

      {open ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 'calc(100% + 12px)',
            width: '220px',
            maxHeight: '260px',
            overflowY: 'auto',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#070707',
            boxShadow: '0 24px 90px rgba(0,0,0,0.48)',
            padding: '8px',
            zIndex: 40,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                style={{
                  minHeight: '34px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: selectedValue === option.value ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: '#FFFFFF',
                  fontFamily: FONT,
                  fontSize: '12px',
                  lineHeight: '16px',
                  textAlign: 'left',
                  padding: '8px 10px',
                  cursor: 'pointer',
                }}
              >
                <span
                  style={{
                    display: 'block',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {option.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ImagePromptBar({
  activeTab,
  onActiveTabChange,
  projects,
  selectedProjectId,
  setSelectedProjectId,
  imagePrompt,
  setImagePrompt,
  imageModel,
  setImageModel,
  imageModels,
  imageRatio,
  setImageRatio,
  imageResolution,
  setImageResolution,
  imageCount,
  setImageCount,
  imageReferences,
  onRemoveReference,
  onLocalUpload,
  onOpenPicker,
  onSubmit,
  saving,
}) {
  const textareaRef = useRef(null);
  const inputRef = useRef(null);

  return (
    <PromptShell>
      <PromptTextArea
        value={imagePrompt}
        onChange={setImagePrompt}
        textareaRef={textareaRef}
        placeholder="请描述你想生成的画面内容"
        disabled={saving}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onSubmit();
          }
        }}
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', paddingTop: '4px' }}>
        {imageReferences.map((item) => (
          <ReferenceThumb
            key={item.id}
            item={item}
            label="参考图"
            onRemove={() => onRemoveReference(item.id)}
          />
        ))}
        <AddReferenceTile onClick={() => inputRef.current?.click()} subLabel="上传" />
        <AddReferenceTile onClick={() => onOpenPicker('image-reference', 'image')} subLabel="资产" />
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onLocalUpload(file);
            event.target.value = '';
          }}
        />
      </div>

      <div
        style={{
          paddingTop: '12px',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', flex: 1, flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <CreationTypeSelector activeTab={activeTab} onChange={onActiveTabChange} />
          <ProjectSelector projects={projects} selectedProjectId={selectedProjectId} setSelectedProjectId={setSelectedProjectId} allowUnlinked />
          <ModelSelector label="模型" options={imageModels} selectedValue={imageModel} onChange={setImageModel} minWidth="172px" />
          <ImageSpecSelector
            imageRatio={imageRatio}
            setImageRatio={setImageRatio}
            imageResolution={imageResolution}
            setImageResolution={setImageResolution}
            imageCount={imageCount}
            setImageCount={setImageCount}
          />
        </div>
        <SubmitButton disabled={!imagePrompt.trim() || saving} onClick={onSubmit} loading={saving} />
      </div>
    </PromptShell>
  );
}

export function VideoPromptBar({
  activeTab,
  onActiveTabChange,
  projects,
  selectedProjectId,
  setSelectedProjectId,
  videoPrompt,
  setVideoPrompt,
  videoModel,
  setVideoModel,
  videoModels,
  videoRatio,
  setVideoRatio,
  videoResolution,
  setVideoResolution,
  videoDuration,
  setVideoDuration,
  videoReferenceMode,
  setVideoReferenceMode,
  videoWithAudio,
  setVideoWithAudio,
  firstFrame,
  setFirstFrame,
  lastFrame,
  setLastFrame,
  referenceVideo,
  setReferenceVideo,
  referenceAudio,
  setReferenceAudio,
  onLocalFirstFrameUpload,
  onLocalLastFrameUpload,
  onOpenPicker,
  onSubmit,
  saving,
}) {
  const textareaRef = useRef(null);
  const firstInputRef = useRef(null);
  const lastInputRef = useRef(null);

  const showFullReferenceMode = videoReferenceMode === 'full';
  const showFirstFrame = showFullReferenceMode || videoReferenceMode === 'video_ref' || videoReferenceMode === 'first_frame';
  const showLastFrame = showFullReferenceMode || videoReferenceMode === 'video_ref' || videoReferenceMode === 'last_frame';
  const showReferenceVideo = showFullReferenceMode;
  const showReferenceAudio = showFullReferenceMode;

  return (
    <PromptShell>
      <PromptTextArea
        value={videoPrompt}
        onChange={setVideoPrompt}
        textareaRef={textareaRef}
        placeholder="请描述你想生成的视频内容、镜头动作和节奏"
        disabled={saving}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onSubmit();
          }
        }}
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', paddingTop: '4px' }}>
        {showFirstFrame && firstFrame ? (
          <ReferenceThumb item={firstFrame} label="首帧" onRemove={() => setFirstFrame(null)} />
        ) : null}
        {showFirstFrame && !firstFrame ? (
          <AddReferenceTile onClick={() => firstInputRef.current?.click()} subLabel="首帧" />
        ) : null}
        {showLastFrame && lastFrame ? (
          <ReferenceThumb item={lastFrame} label="尾帧" onRemove={() => setLastFrame(null)} />
        ) : null}
        {showLastFrame && !lastFrame ? (
          <AddReferenceTile onClick={() => lastInputRef.current?.click()} subLabel="尾帧" />
        ) : null}
        {showReferenceVideo && referenceVideo ? (
          <ReferenceThumb item={referenceVideo} label="视频" onRemove={() => setReferenceVideo(null)} />
        ) : null}
        {showReferenceVideo && !referenceVideo ? (
          <AddReferenceTile onClick={() => onOpenPicker('reference-video', 'video')} subLabel="视频" />
        ) : null}
        {showReferenceAudio && referenceAudio ? (
          <ReferenceThumb item={referenceAudio} label="音频" onRemove={() => setReferenceAudio(null)} />
        ) : null}
        {showReferenceAudio && !referenceAudio ? (
          <AddReferenceTile onClick={() => onOpenPicker('reference-audio', 'audio')} subLabel="音频" />
        ) : null}

        {showFirstFrame ? (
          <input
            ref={firstInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onLocalFirstFrameUpload(file);
              event.target.value = '';
            }}
          />
        ) : null}
        {showLastFrame ? (
          <input
            ref={lastInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onLocalLastFrameUpload(file);
              event.target.value = '';
            }}
          />
        ) : null}
      </div>

      <div
        style={{
          paddingTop: '12px',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', flex: 1, flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <CreationTypeSelector activeTab={activeTab} onChange={onActiveTabChange} />
          <ProjectSelector projects={projects} selectedProjectId={selectedProjectId} setSelectedProjectId={setSelectedProjectId} allowUnlinked />
          <ModelSelector label="模型" options={videoModels} selectedValue={videoModel} onChange={setVideoModel} minWidth="172px" />
          <VideoReferenceModeSelector value={videoReferenceMode} onChange={setVideoReferenceMode} />
          <VideoSpecSelector
            videoRatio={videoRatio}
            setVideoRatio={setVideoRatio}
            videoResolution={videoResolution}
            setVideoResolution={setVideoResolution}
            videoDuration={videoDuration}
            setVideoDuration={setVideoDuration}
          />
          <TogglePill label="声音" checked={videoWithAudio} onChange={setVideoWithAudio} />
        </div>
        <SubmitButton disabled={!videoPrompt.trim() || saving} onClick={onSubmit} loading={saving} />
      </div>
    </PromptShell>
  );
}

export function AudioPromptBar({
  activeTab,
  onActiveTabChange,
  audioText,
  setAudioText,
  audioVoiceId,
  setAudioVoiceId,
  voices,
  audioSpeed,
  setAudioSpeed,
  audioEmotion,
  setAudioEmotion,
  onSubmit,
  saving,
}) {
  const textareaRef = useRef(null);
  const voiceLabel = voices.find((voice) => (voice.voiceId || voice.id) === audioVoiceId)?.name || '选择音色';

  return (
    <PromptShell>
      <PromptTextArea
        value={audioText}
        onChange={setAudioText}
        textareaRef={textareaRef}
        placeholder="请输入你想生成的配音内容"
        disabled={saving}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onSubmit();
          }
        }}
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', paddingTop: '4px' }}>
        <div
          style={{
            width: '52px',
            height: '52px',
            borderRadius: '6px',
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#FFFFFF12',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '2px',
            flexShrink: 0,
          }}
        >
          <IconAudio color="#FFFFFFCC" />
          <span style={{ fontFamily: FONT, fontSize: '9px', lineHeight: '11px', color: '#FFFFFF80' }}>音色</span>
        </div>
        <div
          style={{
            minWidth: '120px',
            height: '30px',
            display: 'flex',
            alignItems: 'center',
            padding: '0 10px',
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.08)',
            backgroundColor: '#151515',
            color: '#FFFFFFCC',
            fontFamily: FONT,
            fontSize: '12px',
            lineHeight: '16px',
          }}
        >
          {voiceLabel}
        </div>
      </div>

      <div
        style={{
          paddingTop: '12px',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', flex: 1, flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <CreationTypeSelector activeTab={activeTab} onChange={onActiveTabChange} />
          <ToolbarSelect
            label="音色"
            value={audioVoiceId}
            onChange={setAudioVoiceId}
            options={voices.map((voice) => ({ value: voice.voiceId || voice.id, label: voice.name }))}
            minWidth="146px"
          />
          <ToolbarInput label="语速" value={audioSpeed} onChange={setAudioSpeed} type="number" minWidth="48px" />
          <ToolbarInput label="情绪" value={audioEmotion} onChange={setAudioEmotion} minWidth="82px" />
        </div>
        <SubmitButton disabled={!audioText.trim() || !audioVoiceId || saving} onClick={onSubmit} loading={saving} />
      </div>
    </PromptShell>
  );
}

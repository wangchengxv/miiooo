import { useEffect, useMemo, useRef, useState } from 'react';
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
        onChange(event.target.value, event.target.selectionStart ?? event.target.value.length);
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

const CREATION_TYPE_OPTIONS = [
  { value: 'image', label: '图片生成', icon: IconImage },
  { value: 'video', label: '视频生成', icon: IconVideo },
  { value: 'audio', label: '配音生成', icon: IconAudio },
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

function VideoQuotaBadge({ item }) {
  if (!item) return null;
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 8px',
        borderRadius: '999px',
        border: `1px solid ${item.exceeded ? 'rgba(247,95,95,0.28)' : 'rgba(255,255,255,0.08)'}`,
        backgroundColor: item.exceeded ? 'rgba(247,95,95,0.14)' : 'rgba(255,255,255,0.05)',
      }}
    >
      <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: item.exceeded ? '#F75F5F' : '#FFFFFFA3' }}>
        {item.label}
      </span>
      <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: item.exceeded ? '#F75F5F' : '#FFFFFFCC' }}>
        {item.used}/{item.limit}
      </span>
      <span style={{ fontFamily: FONT, fontSize: '11px', lineHeight: '16px', color: item.exceeded ? '#F75F5F' : '#FFFFFF66' }}>
        剩余 {item.remaining}
      </span>
    </div>
  );
}

function UnifiedAssetActionButton({ label, onClick, icon = null }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        height: '28px',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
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
      {icon}
      <span>{label}</span>
    </button>
  );
}

function buildVideoRoleOptions(assetType, capabilities = {}) {
  const referenceModes = Array.isArray(capabilities.referenceModes) ? capabilities.referenceModes : [];
  const imageSupported = Number(capabilities.maxReferenceImages || 0) > 0;
  const videoSupported = capabilities.supportsReferenceVideo && Number(capabilities.maxReferenceVideos || 0) > 0;
  const audioSupported = capabilities.supportsReferenceAudio && Number(capabilities.maxReferenceAudios || 0) > 0;

  if (assetType === 'image') {
    const options = [{ value: '', label: '未绑定' }];
    if (imageSupported && referenceModes.includes('full')) {
      options.push({ value: 'reference_image', label: '参考图' });
    }
    if (imageSupported && (referenceModes.includes('first_frame') || referenceModes.includes('video_ref') || referenceModes.includes('full'))) {
      options.push({ value: 'first_frame', label: '首帧' });
    }
    if (imageSupported && Number(capabilities.maxReferenceImages || 0) > 1 && (referenceModes.includes('last_frame') || referenceModes.includes('video_ref') || referenceModes.includes('full'))) {
      options.push({ value: 'last_frame', label: '尾帧' });
    }
    return options;
  }

  if (assetType === 'video') {
    return [
      { value: '', label: '未绑定' },
      ...(videoSupported ? [{ value: 'reference_video', label: '参考视频' }] : []),
    ];
  }

  return [
    { value: '', label: '未绑定' },
    ...(audioSupported ? [{ value: 'reference_audio', label: '参考音频' }] : []),
  ];
}

function VideoAssetChip({ item, videoCapabilities, onRoleChange, onInsertMention, onRemove }) {
  const previewUrl = item.previewUrl || item.thumbnailUrl || item.url;
  const roleOptions = buildVideoRoleOptions(item.assetType, videoCapabilities);
  const selectedRole = roleOptions.some((option) => option.value === (item.assignedRole || '')) ? (item.assignedRole || '') : '';

  return (
    <div
      style={{
        minWidth: '210px',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '8px',
        borderRadius: '12px',
        border: '1px solid rgba(255,255,255,0.08)',
        backgroundColor: '#101010',
      }}
    >
      <div
        style={{
          width: '44px',
          height: '44px',
          borderRadius: '8px',
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.08)',
          flexShrink: 0,
          backgroundColor: 'rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {item.assetType === 'image' && previewUrl ? <img src={previewUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : null}
        {item.assetType === 'video' ? <IconVideo color="#FFFFFFCC" /> : null}
        {item.assetType === 'audio' ? <IconAudio color="#FFFFFFCC" /> : null}
      </div>
      <div style={{ display: 'flex', flex: 1, minWidth: 0, flexDirection: 'column', gap: '6px' }}>
        <div
          style={{
            color: '#FFFFFF',
            fontFamily: FONT,
            fontSize: '12px',
            lineHeight: '16px',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {item.name}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <select
            value={selectedRole}
            onChange={(event) => onRoleChange(item, event.target.value)}
            style={{
              minWidth: '84px',
              height: '26px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.08)',
              backgroundColor: '#151515',
              color: '#FFFFFFCC',
              fontFamily: FONT,
              fontSize: '12px',
              lineHeight: '16px',
              padding: '0 10px',
            }}
          >
            {roleOptions.map((option) => (
              <option key={option.value || 'none'} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onInsertMention(item)}
            style={{
              height: '26px',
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
            @ 引用
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onRemove(item)}
        style={{
          width: '24px',
          height: '24px',
          borderRadius: '999px',
          border: 'none',
          backgroundColor: 'rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          padding: 0,
          flexShrink: 0,
        }}
      >
        <IconClose color="#FFFFFFCC" />
      </button>
    </div>
  );
}

function findMentionQuery(text, cursorPosition) {
  const cursor = Number.isFinite(cursorPosition) ? cursorPosition : text.length;
  const beforeCursor = text.slice(0, cursor);
  const match = beforeCursor.match(/(?:^|\s)@([^\s@]*)$/);
  if (!match) return null;
  const query = match[1] || '';
  return {
    query,
    replaceStart: cursor - query.length - 1,
    replaceEnd: cursor,
  };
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

function VideoReferenceModeSelector({ value, onChange, options = [] }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const activeOption = options.find((item) => item.value === value) || options[0] || { label: '请选择' };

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
            {options.map((option) => (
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
  imageRatioOptions = [],
  imageResolutionOptions = [],
  imageCountOptions = [],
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
        <span style={{ whiteSpace: 'nowrap' }}>
          {[imageRatio, imageResolution, imageCount ? `${imageCount}张` : ''].filter(Boolean).join(' ')}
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
                {imageRatioOptions.map((ratio) => (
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
                {imageResolutionOptions.map((resolution) => (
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
                {imageCountOptions.map((count) => (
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
  videoRatioOptions = [],
  videoResolutionOptions = [],
  videoDurationOptions = [],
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
                {videoRatioOptions.map((ratio) => (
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
                {videoResolutionOptions.map((resolution) => (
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
                {videoDurationOptions.map((duration) => (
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
  imageRatioOptions,
  imageResolutionOptions,
  imageCountOptions,
  imageCapabilitySummary,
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
      {imageCapabilitySummary?.text ? (
        <div
          style={{
            paddingTop: '8px',
            color: '#FFFFFF73',
            fontFamily: FONT,
            fontSize: '11px',
            lineHeight: '16px',
          }}
        >
          {imageCapabilitySummary.text}
        </div>
      ) : null}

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
            imageRatioOptions={imageRatioOptions}
            imageResolutionOptions={imageResolutionOptions}
            imageCountOptions={imageCountOptions}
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
  videoRatioOptions,
  videoResolutionOptions,
  videoDurationOptions,
  videoReferenceMode,
  setVideoReferenceMode,
  videoReferenceModeOptions,
  videoCapabilities,
  videoWithAudio,
  setVideoWithAudio,
  videoAssetPool,
  videoMentions,
  setVideoMentions,
  onBindVideoAssetRole,
  onRemoveVideoAsset,
  onLocalVideoAssetUpload,
  onOpenPicker,
  videoQuotaSummary,
  onSubmit,
  saving,
}) {
  const textareaRef = useRef(null);
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const audioInputRef = useRef(null);
  const assetEntryWrapRef = useRef(null);
  const [assetEntryOpen, setAssetEntryOpen] = useState(false);
  const [mentionState, setMentionState] = useState({ open: false, query: '', replaceStart: 0, replaceEnd: 0 });
  const supportsImageAssets = Number(videoCapabilities?.maxReferenceImages || 0) > 0;
  const supportsVideoAssets = Boolean(videoCapabilities?.supportsReferenceVideo) && Number(videoCapabilities?.maxReferenceVideos || 0) > 0;
  const supportsAudioAssets = Boolean(videoCapabilities?.supportsReferenceAudio) && Number(videoCapabilities?.maxReferenceAudios || 0) > 0;
  const hasAnyReferenceInputs = supportsImageAssets || supportsVideoAssets || supportsAudioAssets;

  useEffect(() => {
    if (!assetEntryOpen) return undefined;
    function handlePointerDown(event) {
      if (!assetEntryWrapRef.current?.contains(event.target)) {
        setAssetEntryOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [assetEntryOpen]);

  const mentionSuggestions = useMemo(() => {
    const keyword = mentionState.query.trim().toLowerCase();
    const source = Array.isArray(videoAssetPool) ? videoAssetPool : [];
    if (!keyword) return source;
    return source.filter((item) => String(item.name || '').toLowerCase().includes(keyword));
  }, [mentionState.query, videoAssetPool]);

  function handlePromptChange(nextValue, cursorPosition) {
    setVideoPrompt(nextValue);
    setVideoMentions((prev) => prev
      .map((item) => {
        const displayText = String(item.displayText || item.display_text || '').trim();
        if (!displayText) return null;
        const start = nextValue.indexOf(displayText);
        if (start < 0) return null;
        return {
          ...item,
          start,
          end: start + displayText.length,
        };
      })
      .filter(Boolean));
    const mentionQuery = findMentionQuery(nextValue, cursorPosition);
    if (mentionQuery) {
      setMentionState({ open: true, ...mentionQuery });
    } else {
      setMentionState({ open: false, query: '', replaceStart: 0, replaceEnd: 0 });
    }
  }

  function insertMention(asset) {
    if (!asset) return;
    const mentionText = `@${asset.name}`;
    const element = textareaRef.current;
    const fallbackEnd = Number.isFinite(element?.selectionStart) ? element.selectionStart : videoPrompt.length;
    const replaceStart = mentionState.open ? mentionState.replaceStart : fallbackEnd;
    const replaceEnd = mentionState.open ? mentionState.replaceEnd : fallbackEnd;
    const nextPrompt = `${videoPrompt.slice(0, replaceStart)}${mentionText} ${videoPrompt.slice(replaceEnd)}`;
    setVideoPrompt(nextPrompt);
    setVideoMentions((prev) => {
      const exists = prev.some((item) => (item.assetId || item.asset_id) === asset.assetId && item.displayText === mentionText);
      if (exists) return prev;
      return [
        ...prev,
        {
          assetId: asset.assetId,
          assetType: asset.assetType,
          assetName: asset.name,
          displayText: mentionText,
          start: replaceStart,
          end: replaceStart + mentionText.length,
        },
      ];
    });
    setMentionState({ open: false, query: '', replaceStart: 0, replaceEnd: 0 });
    window.requestAnimationFrame(() => {
      if (!element) return;
      element.focus();
      const nextCursor = replaceStart + mentionText.length + 1;
      element.setSelectionRange(nextCursor, nextCursor);
    });
  }

  return (
    <PromptShell>
      <PromptTextArea
        value={videoPrompt}
        onChange={handlePromptChange}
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
      {mentionState.open && mentionSuggestions.length ? (
        <div
          style={{
            marginTop: '8px',
            borderRadius: '14px',
            border: '1px solid rgba(255,255,255,0.08)',
            backgroundColor: '#0D0D0D',
            padding: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          {mentionSuggestions.slice(0, 6).map((asset) => (
            <button
              key={asset.assetId || asset.id}
              type="button"
              onClick={() => insertMention(asset)}
              style={{
                height: '34px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: 'rgba(255,255,255,0.06)',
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
              <span style={{ color: '#FFFFFF66' }}>@</span>
              <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{asset.name}</span>
              <span style={{ color: '#FFFFFF66' }}>{asset.assetType === 'image' ? '图片' : asset.assetType === 'video' ? '视频' : '音频'}</span>
            </button>
          ))}
        </div>
      ) : null}

      <div style={{ paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div ref={assetEntryWrapRef} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AddReferenceTile onClick={() => setAssetEntryOpen((prev) => !prev)} subLabel="素材" />
          <div
            style={{
              fontFamily: FONT,
              fontSize: '12px',
              lineHeight: '18px',
              color: '#FFFFFF80',
            }}
          >
            {hasAnyReferenceInputs
              ? '统一入口会按当前模型能力显示可用的图片、视频、音频入口，再在素材池里绑定首帧、尾帧、参考视频和参考音频。'
              : '当前模型不支持额外参考素材，仅保留纯提示词生成。'}
          </div>
          {assetEntryOpen ? (
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 'calc(100% + 10px)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
                padding: '10px',
                borderRadius: '14px',
                border: '1px solid rgba(255,255,255,0.12)',
                backgroundColor: '#070707',
                boxShadow: '0 24px 90px rgba(0,0,0,0.48)',
                zIndex: 40,
              }}
            >
              {supportsImageAssets ? (
                <>
                  <UnifiedAssetActionButton label="上传图片" icon={<IconImage color="#FFFFFFCC" />} onClick={() => imageInputRef.current?.click()} />
                  <UnifiedAssetActionButton label="选择图片" onClick={() => onOpenPicker('video-unified-image', 'image')} />
                </>
              ) : null}
              {supportsVideoAssets ? (
                <>
                  <UnifiedAssetActionButton label="上传视频" icon={<IconVideo color="#FFFFFFCC" />} onClick={() => videoInputRef.current?.click()} />
                  <UnifiedAssetActionButton label="选择视频" onClick={() => onOpenPicker('video-unified-video', 'video')} />
                </>
              ) : null}
              {supportsAudioAssets ? (
                <>
                  <UnifiedAssetActionButton label="上传音频" icon={<IconAudio color="#FFFFFFCC" />} onClick={() => audioInputRef.current?.click()} />
                  <UnifiedAssetActionButton label="选择音频" onClick={() => onOpenPicker('video-unified-audio', 'audio')} />
                </>
              ) : null}
              {!hasAnyReferenceInputs ? (
                <div
                  style={{
                    padding: '4px 2px',
                    color: '#FFFFFF66',
                    fontFamily: FONT,
                    fontSize: '12px',
                    lineHeight: '18px',
                  }}
                >
                  当前模型无可用参考素材入口
                </div>
              ) : null}
            </div>
          ) : null}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onLocalVideoAssetUpload('image', file);
              event.target.value = '';
            }}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/quicktime,.mp4,.mov"
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onLocalVideoAssetUpload('video', file);
              event.target.value = '';
            }}
          />
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/mpeg,audio/wav,audio/mp3,.mp3,.wav"
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onLocalVideoAssetUpload('audio', file);
              event.target.value = '';
            }}
          />
        </div>
        {videoQuotaSummary?.metrics?.length || videoQuotaSummary?.promptMetric ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {videoQuotaSummary.metrics?.map((item) => (
                <VideoQuotaBadge key={item.label} item={item} />
              ))}
              {videoQuotaSummary.promptMetric ? (
                <VideoQuotaBadge item={videoQuotaSummary.promptMetric} />
              ) : null}
            </div>
            <div
              style={{
                fontFamily: FONT,
                fontSize: '12px',
                lineHeight: '18px',
                color: videoQuotaSummary.valid ? '#FFFFFF66' : '#F75F5F',
              }}
            >
              {videoQuotaSummary.valid
                ? ''
                : videoQuotaSummary.reasons.join('；')}
            </div>
          </div>
        ) : null}
        {videoAssetPool?.length ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {videoAssetPool.map((asset) => (
              <VideoAssetChip
                key={asset.assetId || asset.id}
                item={asset}
                videoCapabilities={videoCapabilities}
                onRoleChange={onBindVideoAssetRole}
                onInsertMention={insertMention}
                onRemove={onRemoveVideoAsset}
              />
            ))}
          </div>
        ) : null}
        <div
          style={{
            fontFamily: FONT,
            fontSize: '12px',
            lineHeight: '18px',
            color: '#FFFFFF80',
          }}
        >
          {/* 当前已添加 {videoAssetPool?.length || 0} 个素材，已插入 {videoMentions?.length || 0} 个 `@` 引用。豆包最终会按素材进入模型的顺序重写为 `图片1 / 视频1 / 音频1`。 */}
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
          <ProjectSelector projects={projects} selectedProjectId={selectedProjectId} setSelectedProjectId={setSelectedProjectId} allowUnlinked />
          <ModelSelector label="模型" options={videoModels} selectedValue={videoModel} onChange={setVideoModel} minWidth="172px" />
          <VideoReferenceModeSelector
            value={videoReferenceMode}
            onChange={setVideoReferenceMode}
            options={videoReferenceModeOptions}
          />
          <VideoSpecSelector
            videoRatio={videoRatio}
            setVideoRatio={setVideoRatio}
            videoResolution={videoResolution}
            setVideoResolution={setVideoResolution}
            videoDuration={videoDuration}
            setVideoDuration={setVideoDuration}
            videoRatioOptions={videoRatioOptions}
            videoResolutionOptions={videoResolutionOptions}
            videoDurationOptions={videoDurationOptions}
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

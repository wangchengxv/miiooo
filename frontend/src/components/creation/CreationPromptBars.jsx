import { useEffect, useMemo, useRef, useState } from 'react';
import CapabilityInfoButton from '../CapabilityInfoButton';
import {
  getMiniMaxSpeech28HdChineseVoiceCapabilityLines,
  getMiniMaxSpeech28HdVoiceCapabilityGroups,
  isMiniMaxSpeech28HdModel,
} from '../../api/aipingVoiceCapabilities';
import {
  FONT,
  IconArrowUp,
  IconAudio,
  IconClose,
  IconImage,
  IconPlus,
  IconVideo,
} from './CreationShared';

function getOfficialVoiceProvider(modelId) {
  const normalizedModelId = String(modelId || '').trim().toLowerCase();
  if (isMiniMaxSpeech28HdModel(normalizedModelId)) {
    return 'aiping';
  }
  if (normalizedModelId.startsWith('doubao-seed-tts')) {
    return 'volcengine';
  }
  return '';
}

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

function CapabilityHintRow({ content }) {
  const hasContent = Array.isArray(content) ? content.length > 0 : Boolean(content);
  if (!hasContent) return null;
  return (
    <div
      style={{
        paddingTop: '8px',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
      }}
    >
      <span
        style={{
          color: '#FFFFFF52',
          fontFamily: FONT,
          fontSize: '11px',
          lineHeight: '16px',
        }}
      >
        模型说明
      </span>
      <CapabilityInfoButton content={content} />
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

function buildVideoRoleOptions(assetType, capabilities = {}, generationMode = '') {
  const mode = String(generationMode || '').trim();
  const referenceModes = Array.isArray(capabilities.referenceModes) ? capabilities.referenceModes : [];
  const imageSupported = Number(capabilities.maxReferenceImages || 0) > 0;
  const videoSupported = capabilities.supportsReferenceVideo && Number(capabilities.maxReferenceVideos || 0) > 0;
  const audioSupported = capabilities.supportsReferenceAudio && Number(capabilities.maxReferenceAudios || 0) > 0;

  if (mode === 'text_to_video') {
    return [{ value: '', label: '未绑定' }];
  }

  if (assetType === 'image') {
    const options = [{ value: '', label: '未绑定' }];
    if (mode === 'first_frame') {
      return options.concat(imageSupported ? [{ value: 'first_frame', label: '首帧' }] : []);
    }
    if (mode === 'start_end') {
      return options.concat(imageSupported ? [
        { value: 'first_frame', label: '首帧' },
        { value: 'last_frame', label: '尾帧' },
      ] : []);
    }
    if (mode === 'reference_subjects') {
      return options.concat(imageSupported ? [{ value: 'reference_image', label: '主体参考图' }] : []);
    }
    if (mode === 'multiframe') {
      return options.concat(imageSupported ? [
        { value: 'first_frame', label: '起始图' },
        { value: 'reference_image', label: '关键帧' },
      ] : []);
    }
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

function VideoAssetChip({ item, videoCapabilities, generationMode, onRoleChange, onInsertMention, onRemove }) {
  const previewUrl = item.previewUrl || item.thumbnailUrl || item.url;
  const roleOptions = buildVideoRoleOptions(item.assetType, videoCapabilities, generationMode);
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
          <CapabilityHintRow content={imageCapabilitySummary?.lines} />
        </div>
        <SubmitButton disabled={!imagePrompt.trim() || saving} onClick={onSubmit} loading={saving} />
      </div>
    </PromptShell>
  );
}

function VideoGenerationModeSelector({ value, onChange, options = [] }) {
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
        <span style={{ color: '#FFFFFF66' }}>方式</span>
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
            bottom: 'calc(100% + 10px)',
            minWidth: '160px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            padding: '10px',
            borderRadius: '14px',
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#070707',
            boxShadow: '0 24px 90px rgba(0,0,0,0.48)',
            zIndex: 40,
          }}
        >
          {options.map((item) => {
            const isActive = item.value === value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => {
                  onChange(item.value);
                  setOpen(false);
                }}
                style={{
                  height: '32px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: isActive ? 'rgba(255,255,255,0.10)' : 'transparent',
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
                <span style={{ flex: 1 }}>{item.label}</span>
                {isActive ? <span style={{ color: '#FFFFFFCC' }}>✓</span> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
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
  videoGenerationMode,
  setVideoGenerationMode,
  videoGenerationModeOptions,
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
  videoCapabilitySummary,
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
  const generationMode = String(videoGenerationMode || '').trim();
  const supportsImageAssets = Number(videoCapabilities?.maxReferenceImages || 0) > 0;
  const supportsVideoAssets = Boolean(videoCapabilities?.supportsReferenceVideo) && Number(videoCapabilities?.maxReferenceVideos || 0) > 0;
  const supportsAudioAssets = Boolean(videoCapabilities?.supportsReferenceAudio) && Number(videoCapabilities?.maxReferenceAudios || 0) > 0;
  const hasAnyReferenceInputs = generationMode !== 'text_to_video' && (supportsImageAssets || supportsVideoAssets || supportsAudioAssets);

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
            multiple
            style={{ display: 'none' }}
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              if (files.length) onLocalVideoAssetUpload('image', files);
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
                generationMode={generationMode}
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
          <VideoGenerationModeSelector
            value={videoGenerationMode}
            onChange={setVideoGenerationMode}
            options={videoGenerationModeOptions}
          />
          {(videoGenerationMode === 'full' || videoGenerationMode === 'video_ref') && videoReferenceModeOptions?.length > 1 ? (
            <VideoReferenceModeSelector
              value={videoReferenceMode}
              onChange={setVideoReferenceMode}
              options={videoReferenceModeOptions}
            />
          ) : null}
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
          <CapabilityHintRow content={videoCapabilitySummary?.lines} />
        </div>
        <SubmitButton disabled={!videoPrompt.trim() || saving} onClick={onSubmit} loading={saving} />
      </div>
    </PromptShell>
  );
}

const AUDIO_GENDER_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'male', label: '男' },
  { value: 'female', label: '女' },
];

const AUDIO_AGE_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'child', label: '儿童' },
  { value: 'youth', label: '青年' },
  { value: 'adult', label: '中年' },
];

const AUDIO_EMOTION_TYPE_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'multi', label: '多情感' },
  { value: 'single', label: '单情感' },
];

const AUDIO_LANGUAGE_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'zh', label: '中文' },
  { value: 'en', label: '英文' },
  { value: 'yue', label: '粤语' },
  { value: 'multi', label: '多语种' },
];

const AUDIO_DEFAULT_EMOTIONS = ['中性', '愤怒', '开心', '冷漠', '悲伤', '惊讶'];
const AUDIO_VOICE_TABS = [
  { value: 'all', label: '全部音色' },
  { value: 'custom', label: '自定义音色' },
  { value: 'favorite', label: '收藏' },
];
const AUDIO_VOICE_SELECTOR_SCALE = 0.75;

function IconSettingsSliders({ color = '#FFFFFFCC' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M8.9 10.9H2.1" stroke={color} strokeWidth="1.15" strokeLinecap="round" />
      <path d="M11.9 3.1H5.1" stroke={color} strokeWidth="1.15" strokeLinecap="round" />
      <circle cx="10.8" cy="10.9" r="1.8" stroke={color} strokeWidth="1.15" />
      <circle cx="3.2" cy="3.1" r="1.8" stroke={color} strokeWidth="1.15" />
    </svg>
  );
}

function IconHeart({ active = false }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M7 11.55L6.18 10.8C3.25 8.15 1.4 6.47 1.4 4.4C1.4 2.72 2.72 1.4 4.4 1.4C5.35 1.4 6.26 1.84 7 2.55C7.74 1.84 8.65 1.4 9.6 1.4C11.28 1.4 12.6 2.72 12.6 4.4C12.6 6.47 10.75 8.15 7.82 10.8L7 11.55Z"
        fill={active ? '#FF6B81' : 'none'}
        stroke={active ? '#FF6B81' : '#FFFFFF99'}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconPlayMini({ color = '#111111' }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M4.2 2.7L9 6L4.2 9.3V2.7Z" fill={color} />
    </svg>
  );
}

function IconPauseMini({ color = '#111111' }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <rect x="3" y="2.7" width="2" height="6.6" rx="1" fill={color} />
      <rect x="7" y="2.7" width="2" height="6.6" rx="1" fill={color} />
    </svg>
  );
}

function IconTrashMini({ color = '#FF6B6B' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M2.9 3.6H11.1" stroke={color} strokeWidth="1.15" strokeLinecap="round" />
      <path d="M5.15 3.6V2.65C5.15 2.32 5.42 2.05 5.75 2.05H8.25C8.58 2.05 8.85 2.32 8.85 2.65V3.6" stroke={color} strokeWidth="1.15" strokeLinecap="round" />
      <path d="M4.15 4.35V10.1C4.15 10.87 4.78 11.5 5.55 11.5H8.45C9.22 11.5 9.85 10.87 9.85 10.1V4.35" stroke={color} strokeWidth="1.15" strokeLinecap="round" />
    </svg>
  );
}

function AudioVoiceFilterSelect({ label, value, options, onChange }) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      style={{
        height: '30px',
        minWidth: '64px',
        borderRadius: '999px',
        border: '1px solid rgba(255,255,255,0.08)',
        backgroundColor: '#151515',
        color: '#FFFFFFCC',
        fontFamily: FONT,
        fontSize: '12px',
        lineHeight: '16px',
        padding: '0 12px',
        outline: 'none',
        appearance: 'none',
        WebkitAppearance: 'none',
        cursor: 'pointer',
      }}
    >
      {options.map((option) => (
        <option key={`${label}-${option.value || 'all'}`} value={option.value}>
          {option.value === '' ? label : option.label}
        </option>
      ))}
    </select>
  );
}

function AudioUploadNoticeCard({ title, subtitle }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '18px',
        transform: 'translateX(-50%)',
        minWidth: '320px',
        padding: '16px 18px',
        borderRadius: '24px',
        backgroundColor: '#FFFFFF',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        boxShadow: '0 18px 45px rgba(0,0,0,0.35)',
        zIndex: 3,
      }}
    >
      <div
        style={{
          width: '44px',
          height: '44px',
          borderRadius: '999px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg,#F6D7DF,#D8F2B2)',
          color: '#111111',
          fontFamily: FONT,
          fontSize: '18px',
          lineHeight: '18px',
          fontWeight: 600,
        }}
      >
        音
      </div>
      <div>
        <div style={{ color: '#111111', fontFamily: FONT, fontSize: '16px', lineHeight: '20px' }}>{title}</div>
        <div style={{ marginTop: '4px', color: '#111111B8', fontFamily: FONT, fontSize: '13px', lineHeight: '18px' }}>{subtitle}</div>
      </div>
    </div>
  );
}

function AudioVoiceCapabilityPanel({ audioModel, selectedVoiceId, onSelect, onClose }) {
  const capabilityGroups = useMemo(
    () => (isMiniMaxSpeech28HdModel(audioModel) ? getMiniMaxSpeech28HdVoiceCapabilityGroups() : []),
    [audioModel],
  );

  if (!capabilityGroups.length) return null;

  return (
    <div
      style={{
        marginBottom: '14px',
        borderRadius: '20px',
        border: '1px solid rgba(255,255,255,0.08)',
        background: 'linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.03))',
        padding: '14px',
      }}
    >
      <div style={{ color: '#FFFFFF', fontFamily: FONT, fontSize: '14px', lineHeight: '18px' }}>MiniMax 官方系统音色</div>
      <div style={{ marginTop: '4px', color: '#FFFFFF73', fontFamily: FONT, fontSize: '11px', lineHeight: '16px' }}>
        下方列表已切到 MiniMax 官方系统音色清单；这里保留兼容说明，便于识别历史默认 `voice_id`。
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
        {capabilityGroups[0]?.voices?.map((voice) => {
          const selected = selectedVoiceId === voice.voiceId;
          return (
            <button
              key={voice.voiceId}
              type="button"
              onClick={() => {
                onSelect(voice);
                onClose();
              }}
              style={{
                minWidth: '176px',
                borderRadius: '14px',
                border: selected ? '1px solid rgba(255,255,255,0.24)' : '1px solid rgba(255,255,255,0.08)',
                backgroundColor: selected ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)',
                color: '#FFFFFF',
                textAlign: 'left',
                padding: '10px 12px',
                cursor: 'pointer',
              }}
            >
              <div style={{ color: '#FFFFFF', fontFamily: FONT, fontSize: '12px', lineHeight: '16px' }}>{voice.name}</div>
              <div style={{ marginTop: '4px', color: '#FFFFFF73', fontFamily: FONT, fontSize: '10px', lineHeight: '14px', wordBreak: 'break-all' }}>
                {voice.voiceId}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AudioVoiceCard({ voice, selected, playing, onPlay, onSelect, onFavorite }) {
  const favoriteDisabled = voice.supportsFavorite === false || !voice.id;
  const previewDisabled = !voice.previewUrl;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
      style={{
        minHeight: '68px',
        borderRadius: '18px',
        border: selected ? '1px solid rgba(255,255,255,0.22)' : '1px solid rgba(255,255,255,0.08)',
        backgroundColor: selected ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '0 14px',
        cursor: 'pointer',
      }}
    >
      <button
        type="button"
        onClick={onPlay}
        disabled={previewDisabled}
        style={{
          width: '34px',
          height: '34px',
          borderRadius: '999px',
          border: 'none',
          backgroundColor: '#FFFFFFCC',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          cursor: previewDisabled ? 'default' : 'pointer',
          padding: 0,
          opacity: previewDisabled ? 0.45 : 1,
        }}
      >
        {playing ? <IconPauseMini /> : <IconPlayMini />}
      </button>
      <div style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
        <div style={{ color: '#FFFFFF', fontFamily: FONT, fontSize: '15px', lineHeight: '18px' }}>{voice.name || '未命名音色'}</div>
        <div style={{ marginTop: '5px', color: '#FFFFFF6B', fontFamily: FONT, fontSize: '11px', lineHeight: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {[voice.language, voice.style, voice.emotions].filter(Boolean).join(' · ') || '暂无描述'}
        </div>
      </div>
      <button
        type="button"
        onClick={onFavorite}
        disabled={favoriteDisabled}
        style={{
          width: '30px',
          height: '30px',
          borderRadius: '999px',
          border: 'none',
          backgroundColor: 'rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: favoriteDisabled ? 'default' : 'pointer',
          padding: 0,
          flexShrink: 0,
          opacity: favoriteDisabled ? 0.45 : 1,
        }}
      >
        <IconHeart active={Boolean(voice.isFavorite)} />
      </button>
    </div>
  );
}

function AudioCreateVoiceCard({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        height: '66px',
        minWidth: '220px',
        borderRadius: '18px',
        border: '1px solid rgba(255,255,255,0.08)',
        backgroundColor: 'rgba(255,255,255,0.08)',
        color: '#FFFFFF',
        fontFamily: FONT,
        fontSize: '18px',
        lineHeight: '22px',
        cursor: 'pointer',
        textAlign: 'left',
        padding: '0 20px',
      }}
    >
      创建音色
    </button>
  );
}

function AudioCustomVoiceCard({ voice, selected, playing, onPlay, onSelect, onFavorite, onEdit }) {
  const creating = voice.status === 'creating';

  return (
    <div
      role="button"
      tabIndex={creating ? -1 : 0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (creating) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
      style={{
        minHeight: '72px',
        borderRadius: '18px',
        border: selected ? '1px solid rgba(255,255,255,0.24)' : '1px solid rgba(255,255,255,0.08)',
        backgroundColor: selected ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.08)',
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        padding: '0 18px',
        cursor: creating ? 'default' : 'pointer',
      }}
    >
      <div
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.12)',
          backgroundColor: '#FFFFFFCC',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {creating ? (
          <div
            style={{
              width: '14px',
              height: '14px',
              borderRadius: '50%',
              border: '2px solid rgba(17,17,17,0.18)',
              borderTopColor: '#111111',
              animation: 'spin 0.8s linear infinite',
            }}
          />
        ) : playing ? <IconPauseMini /> : <IconPlayMini />}
      </div>
      <div style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
        <div style={{ color: '#FFFFFF', fontFamily: FONT, fontSize: '16px', lineHeight: '20px' }}>{creating ? '音色生成中...' : voice.name}</div>
        <div style={{ marginTop: '5px', color: '#FFFFFF70', fontFamily: FONT, fontSize: '12px', lineHeight: '16px' }}>
          {voice.sourceLabel || '已落库'}{voice.isFavorite ? ' · 已收藏' : ''}
        </div>
      </div>
      {!creating ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={onFavorite}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: 'rgba(255,255,255,0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <IconHeart active={Boolean(voice.isFavorite)} />
          </button>
          <button
            type="button"
            onClick={onEdit}
            style={{
              height: '32px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: 'rgba(255,255,255,0.08)',
              color: '#FFFFFFCC',
              fontFamily: FONT,
              fontSize: '12px',
              lineHeight: '16px',
              padding: '0 12px',
              cursor: 'pointer',
            }}
          >
            设置
          </button>
        </div>
      ) : null}
    </div>
  );
}

function AudioCustomVoiceEditor({ draftName, setDraftName, draftPitch, setDraftPitch, onDelete, onCancel, onSave }) {
  return (
    <div
      style={{
        maxWidth: '460px',
        borderRadius: '24px',
        border: '1px solid rgba(255,255,255,0.12)',
        backgroundColor: '#060607',
        padding: '20px',
        boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
      }}
    >
      <div style={{ color: '#FFFFFF73', fontFamily: FONT, fontSize: '12px', lineHeight: '16px' }}>名称</div>
      <input
        value={draftName}
        onChange={(event) => setDraftName(event.target.value)}
        placeholder="自定义音色"
        style={{
          width: '100%',
          height: '52px',
          marginTop: '10px',
          borderRadius: '16px',
          border: '1px solid rgba(255,255,255,0.08)',
          backgroundColor: 'rgba(255,255,255,0.08)',
          color: '#FFFFFF',
          fontFamily: FONT,
          fontSize: '16px',
          lineHeight: '20px',
          padding: '0 16px',
          outline: 'none',
        }}
      />
      <div style={{ marginTop: '20px', color: '#FFFFFF73', fontFamily: FONT, fontSize: '12px', lineHeight: '16px' }}>音调</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '10px' }}>
        <input
          type="range"
          min={0.5}
          max={2}
          step={0.1}
          value={draftPitch}
          onChange={(event) => setDraftPitch(Number(event.target.value))}
          style={{ flex: 1, accentColor: '#FFFFFF' }}
        />
        <span style={{ width: '40px', textAlign: 'right', color: '#FFFFFFCC', fontFamily: FONT, fontSize: '14px', lineHeight: '18px' }}>{draftPitch.toFixed(1)}x</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '28px' }}>
        <button
          type="button"
          onClick={onDelete}
          style={{
            border: 'none',
            background: 'transparent',
            color: '#FF7B7B',
            fontFamily: FONT,
            fontSize: '14px',
            lineHeight: '18px',
            cursor: 'pointer',
            padding: 0,
          }}
        >
          删除
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#FFFFFFA3',
              fontFamily: FONT,
              fontSize: '14px',
              lineHeight: '18px',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            取消
          </button>
          <button
            type="button"
            onClick={onSave}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#FFFFFF',
              fontFamily: FONT,
              fontSize: '14px',
              lineHeight: '18px',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}

function AudioVoiceSelectorPopover({
  open,
  anchorRef,
  onClose,
  audioModel,
  voices,
  customVoices,
  voicesLoading,
  selectedVoiceId,
  onFetchVoices,
  onSelectVoice,
  onToggleVoiceFavorite,
  onCreateCustomVoice,
  onUpdateCustomVoice,
  onRemoveCustomVoice,
}) {
  const popoverRef = useRef(null);
  const audioRef = useRef(null);
  const inputRef = useRef(null);
  const [tab, setTab] = useState('all');
  const [gender, setGender] = useState('');
  const [ageGroup, setAgeGroup] = useState('');
  const [emotionType, setEmotionType] = useState('');
  const [language, setLanguage] = useState('');
  const [uploadNotice, setUploadNotice] = useState(null);
  const [playingVoiceId, setPlayingVoiceId] = useState(null);
  const [editingVoiceId, setEditingVoiceId] = useState(null);
  const [draftName, setDraftName] = useState('');
  const [draftPitch, setDraftPitch] = useState(1);

  const editingVoice = useMemo(
    () => customVoices.find((voice) => voice.voiceId === editingVoiceId) || null,
    [customVoices, editingVoiceId],
  );

  const favoriteVoices = useMemo(() => {
    const customFavorites = customVoices.filter((voice) => voice.isFavorite);
    return [...customFavorites, ...voices.filter((voice) => voice.isFavorite)];
  }, [customVoices, voices]);
  const officialVoiceProvider = getOfficialVoiceProvider(audioModel);
  const officialMiniMaxMode = officialVoiceProvider === 'aiping';
  const officialVoiceMode = Boolean(officialVoiceProvider);
  const minimaxChineseCapabilityLines = useMemo(
    () => (officialMiniMaxMode ? getMiniMaxSpeech28HdChineseVoiceCapabilityLines() : []),
    [officialMiniMaxMode],
  );

  useEffect(() => {
    if (!officialVoiceMode) return;
    setLanguage((prev) => prev || 'zh');
  }, [officialVoiceMode]);

  useEffect(() => {
    if (!open) {
      setPlayingVoiceId(null);
      setEditingVoiceId(null);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      return;
    }

    if (tab !== 'custom') {
      onFetchVoices({
        tab,
        gender: tab === 'all' ? gender : '',
        ageGroup: tab === 'all' ? ageGroup : '',
        emotionType: tab === 'all' ? emotionType : '',
        language: tab === 'all' ? language : '',
      });
    }
  }, [open, tab, gender, ageGroup, emotionType, language, onFetchVoices]);

  useEffect(() => {
    if (!editingVoice) return;
    setDraftName(editingVoice.name || '自定义音色');
    setDraftPitch(Number(editingVoice.pitch || 1));
  }, [editingVoice]);

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (popoverRef.current?.contains(event.target) || anchorRef.current?.contains(event.target)) {
        return;
      }
      onClose();
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open, anchorRef, onClose]);

  if (!open) return null;

  async function handleFavorite(event, voice) {
    event.stopPropagation();
    await onToggleVoiceFavorite(voice);
    if (tab !== 'custom') {
      onFetchVoices({
        tab,
        gender: tab === 'all' ? gender : '',
        ageGroup: tab === 'all' ? ageGroup : '',
        emotionType: tab === 'all' ? emotionType : '',
        language: tab === 'all' ? language : '',
      });
    }
  }

  function handlePlayPreview(event, voice) {
    event.stopPropagation();
    if (!voice.previewUrl) return;

    if (playingVoiceId === voice.voiceId && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlayingVoiceId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    const audio = new Audio(voice.previewUrl);
    audioRef.current = audio;
    setPlayingVoiceId(voice.voiceId);
    audio.addEventListener('ended', () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      setPlayingVoiceId(null);
    }, { once: true });
    audio.play().catch(() => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      setPlayingVoiceId(null);
    });
  }

  async function handleUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const draft = await onCreateCustomVoice(file);
      setTab('custom');
      if (draft) {
        setUploadNotice({ title: draft.name, subtitle: draft.sourceLabel || '已落库' });
      }
      window.setTimeout(() => setUploadNotice(null), 2400);
    } catch (error) {
      setUploadNotice({ title: '创建失败', subtitle: error?.message || '请稍后重试' });
      window.setTimeout(() => setUploadNotice(null), 2800);
    } finally {
      event.target.value = '';
    }
  }

  const displayVoices = tab === 'favorite' ? favoriteVoices : voices;

  return (
    <div
      ref={popoverRef}
      style={{
        position: 'absolute',
        left: 0,
        bottom: 'calc(100% + 12px)',
        width: 'min(980px, calc(100vw - 80px))',
        maxWidth: '980px',
        borderRadius: '28px',
        border: '1px solid rgba(255,255,255,0.12)',
        backgroundColor: 'rgba(4,4,5,0.98)',
        boxShadow: '0 32px 120px rgba(0,0,0,0.56)',
        padding: '16px',
        zIndex: 60,
        backdropFilter: 'blur(24px)',
        transform: `scale(${AUDIO_VOICE_SELECTOR_SCALE})`,
        transformOrigin: 'left bottom',
      }}
    >
      <input ref={inputRef} type="file" accept="audio/*" style={{ display: 'none' }} onChange={handleUpload} />
      {uploadNotice ? <AudioUploadNoticeCard title={uploadNotice.title} subtitle={uploadNotice.subtitle} /> : null}
      <button
        type="button"
        onClick={onClose}
        style={{
          position: 'absolute',
          right: '16px',
          top: '16px',
          width: '28px',
          height: '28px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.1)',
          backgroundColor: 'rgba(255,255,255,0.05)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          padding: 0,
        }}
      >
        <IconClose color="#FFFFFF99" />
      </button>
      <div style={{ display: 'flex', gap: '28px', padding: '6px 0 12px 4px' }}>
        {AUDIO_VOICE_TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setTab(item.value)}
            style={{
              border: 'none',
              background: 'transparent',
              color: tab === item.value ? '#FFFFFF' : 'rgba(255,255,255,0.4)',
              fontFamily: FONT,
              fontSize: '18px',
              lineHeight: '22px',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'custom' ? (
        <div
          style={{
            minHeight: '420px',
            borderRadius: '24px',
            border: '1px solid rgba(255,255,255,0.1)',
            background: 'linear-gradient(180deg, rgba(6,6,7,0.94), rgba(4,4,5,0.98))',
            padding: '12px',
          }}
        >
          {!customVoices.length ? (
            <div style={{ display: 'flex', minHeight: '394px', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
              <div style={{ color: 'rgba(255,255,255,0.2)', fontFamily: FONT, fontSize: '24px', lineHeight: '28px' }}>还没有创建过音色</div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                style={{
                  position: 'relative',
                  marginTop: '28px',
                  height: '64px',
                  minWidth: '220px',
                  borderRadius: '18px',
                  border: 'none',
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  color: '#FFFFFF',
                  fontFamily: FONT,
                  fontSize: '22px',
                  lineHeight: '24px',
                  cursor: 'pointer',
                }}
              >
                创建音色
                <span
                  style={{
                    position: 'absolute',
                    right: '-24px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: '64px',
                    height: '64px',
                    borderRadius: '999px',
                    border: '6px solid rgba(255,255,255,0.9)',
                    background: 'linear-gradient(135deg,#F6D7DF,#D8F2B2)',
                    color: '#111111B8',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: FONT,
                    fontSize: '24px',
                    lineHeight: '24px',
                    fontWeight: 600,
                  }}
                >
                  音
                </span>
              </button>
              <div style={{ marginTop: '54px', color: 'rgba(255,255,255,0.38)', fontFamily: FONT, fontSize: '18px', lineHeight: '22px' }}>上传清晰人声音频后会真实保存到你的音色列表，当前仍仅支持试听与收藏</div>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                <AudioCreateVoiceCard onClick={() => inputRef.current?.click()} />
                {customVoices.map((voice) => (
                  <AudioCustomVoiceCard
                    key={voice.voiceId}
                    voice={voice}
                    selected={selectedVoiceId === voice.voiceId}
                    playing={playingVoiceId === voice.voiceId}
                    onPlay={(event) => handlePlayPreview(event, voice)}
                    onSelect={() => {
                      if (voice.status === 'creating') return;
                      onSelectVoice(voice);
                      onClose();
                    }}
                    onFavorite={(event) => handleFavorite(event, voice)}
                    onEdit={(event) => {
                      event.stopPropagation();
                      setEditingVoiceId(voice.voiceId);
                    }}
                  />
                ))}
              </div>
              {editingVoice ? (
                <div style={{ marginTop: '18px' }}>
                  <AudioCustomVoiceEditor
                    draftName={draftName}
                    setDraftName={setDraftName}
                    draftPitch={draftPitch}
                    setDraftPitch={setDraftPitch}
                    onDelete={() => {
                      onRemoveCustomVoice(editingVoice.voiceId);
                      setEditingVoiceId(null);
                    }}
                    onCancel={() => setEditingVoiceId(null)}
                    onSave={() => {
                      onUpdateCustomVoice(editingVoice.voiceId, {
                        name: draftName.trim() || '自定义音色',
                        pitch: Number(draftPitch.toFixed(1)),
                      });
                      setEditingVoiceId(null);
                    }}
                  />
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : (
        <>
          {minimaxChineseCapabilityLines.length ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '12px',
                color: '#FFFFFFA3',
                fontFamily: FONT,
                fontSize: '12px',
                lineHeight: '16px',
              }}
            >
              <span>当前已配置 MiniMax 中文 voice_id 能力说明</span>
              <CapabilityInfoButton content={minimaxChineseCapabilityLines} label="查看 MiniMax 中文 voice_id 能力" />
            </div>
          ) : null}
          <AudioVoiceCapabilityPanel
            audioModel={audioModel}
            selectedVoiceId={selectedVoiceId}
            onSelect={onSelectVoice}
            onClose={onClose}
          />
          {tab === 'all' ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
              {!officialVoiceMode ? <AudioVoiceFilterSelect label="性别" value={gender} options={AUDIO_GENDER_OPTIONS} onChange={setGender} /> : null}
              {!officialVoiceMode ? <AudioVoiceFilterSelect label="年龄" value={ageGroup} options={AUDIO_AGE_OPTIONS} onChange={setAgeGroup} /> : null}
              {!officialVoiceMode ? <AudioVoiceFilterSelect label="情感" value={emotionType} options={AUDIO_EMOTION_TYPE_OPTIONS} onChange={setEmotionType} /> : null}
              <AudioVoiceFilterSelect label="语种" value={language} options={AUDIO_LANGUAGE_OPTIONS} onChange={setLanguage} />
            </div>
          ) : null}
          <div style={{ maxHeight: '420px', overflowY: 'auto', paddingRight: '4px' }}>
            {voicesLoading ? (
              <div style={{ display: 'flex', height: '260px', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.45)', fontFamily: FONT, fontSize: '14px', lineHeight: '18px' }}>加载中...</div>
            ) : !displayVoices.length ? (
              <div style={{ display: 'flex', height: '260px', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.35)', fontFamily: FONT, fontSize: '14px', lineHeight: '18px' }}>
                {tab === 'favorite' ? '还没有收藏任何音色' : '没有找到符合条件的音色'}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px' }}>
                {displayVoices.map((voice) => (
                  <AudioVoiceCard
                    key={voice.voiceId || voice.id}
                    voice={voice}
                    selected={selectedVoiceId === (voice.voiceId || voice.id)}
                    playing={playingVoiceId === (voice.voiceId || voice.id)}
                    onPlay={(event) => handlePlayPreview(event, voice)}
                    onSelect={() => {
                      onSelectVoice(voice);
                      onClose();
                    }}
                    onFavorite={(event) => handleFavorite(event, voice)}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function AudioSpeedEmotionPopover({ open, anchorRef, onClose, speed, onSpeedChange, emotion, onEmotionChange, selectedVoice }) {
  const popoverRef = useRef(null);
  const voiceEmotions = String(selectedVoice?.emotions || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const availableEmotions = voiceEmotions.length > 1 ? voiceEmotions : AUDIO_DEFAULT_EMOTIONS;
  const emotionSelectionDisabled = Boolean(selectedVoice) && voiceEmotions.length === 1;

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (popoverRef.current?.contains(event.target) || anchorRef.current?.contains(event.target)) {
        return;
      }
      onClose();
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open, anchorRef, onClose]);

  if (!open) return null;

  return (
    <div
      ref={popoverRef}
      style={{
        position: 'absolute',
        left: 0,
        bottom: 'calc(100% + 12px)',
        width: '324px',
        borderRadius: '18px',
        border: '1px solid rgba(255,255,255,0.1)',
        backgroundColor: '#111111',
        boxShadow: '0 24px 80px rgba(0,0,0,0.45)',
        padding: '18px 18px 16px',
        zIndex: 50,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ color: '#FFFFFF', fontFamily: FONT, fontSize: '14px', lineHeight: '18px' }}>语速</span>
        <span style={{ color: '#FFFFFF', fontFamily: FONT, fontSize: '14px', lineHeight: '18px' }}>{Number(speed || 1).toFixed(1)}x</span>
      </div>
      <input
        type="range"
        min={0.5}
        max={2}
        step={0.1}
        value={Number(speed || 1)}
        onChange={(event) => onSpeedChange(Number(event.target.value))}
        style={{ width: '100%', marginTop: '12px', accentColor: '#FFFFFF' }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', color: '#FFFFFF59', fontFamily: FONT, fontSize: '12px', lineHeight: '16px' }}>
        <span>0.5x</span>
        <span>2.0x</span>
      </div>
      <div style={{ marginTop: '14px', color: '#FFFFFF', fontFamily: FONT, fontSize: '14px', lineHeight: '18px' }}>情绪</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '12px' }}>
        {availableEmotions.map((item) => {
          const active = emotion === item;
          return (
            <button
              key={item}
              type="button"
              disabled={emotionSelectionDisabled}
              onClick={() => onEmotionChange(item)}
              style={{
                minWidth: '56px',
                height: '34px',
                borderRadius: '10px',
                border: active ? '1px solid rgba(255,255,255,0.32)' : '1px solid transparent',
                backgroundColor: active ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.08)',
                color: active ? '#FFFFFF' : '#FFFFFFB8',
                fontFamily: FONT,
                fontSize: '12px',
                lineHeight: '16px',
                padding: '0 14px',
                cursor: emotionSelectionDisabled ? 'not-allowed' : 'pointer',
                opacity: emotionSelectionDisabled ? 0.45 : 1,
              }}
            >
              {item}
            </button>
          );
        })}
      </div>
      {emotionSelectionDisabled ? (
        <div style={{ marginTop: '10px', color: '#FFFFFF59', fontFamily: FONT, fontSize: '10px', lineHeight: '14px' }}>当前音色仅支持单情感</div>
      ) : null}
    </div>
  );
}

export function AudioPromptBar({
  activeTab,
  onActiveTabChange,
  audioText,
  setAudioText,
  audioModel,
  setAudioModel,
  audioModels,
  selectedVoice,
  voices,
  customVoices,
  voicesLoading,
  onFetchVoices,
  onSelectVoice,
  onToggleVoiceFavorite,
  onCreateCustomVoice,
  onUpdateCustomVoice,
  onRemoveCustomVoice,
  audioSpeed,
  setAudioSpeed,
  audioEmotion,
  setAudioEmotion,
  onSubmit,
  saving,
}) {
  const textareaRef = useRef(null);
  const voiceButtonRef = useRef(null);
  const speedButtonRef = useRef(null);
  const [voicePopoverOpen, setVoicePopoverOpen] = useState(false);
  const [speedPopoverOpen, setSpeedPopoverOpen] = useState(false);
  const canSubmit = Boolean(audioText.trim() && selectedVoice?.voiceId) && !selectedVoice?.isCustom && !saving;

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
        <div style={{ position: 'relative' }}>
          <button
            ref={voiceButtonRef}
            type="button"
            onClick={() => setVoicePopoverOpen((prev) => !prev)}
            style={{
              height: '52px',
              minWidth: selectedVoice ? '82px' : '52px',
              borderRadius: '6px',
              border: '1px solid rgba(255,255,255,0.12)',
              backgroundColor: 'rgba(255,255,255,0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: selectedVoice ? '0 10px' : 0,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px' }}>
              {selectedVoice ? <IconAudio color="#FFFFFFE6" /> : <IconPlus color="#FFFFFFE6" />}
              <span style={{ maxWidth: '56px', color: 'rgba(255,255,255,0.78)', fontFamily: FONT, fontSize: '10px', lineHeight: '11px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {selectedVoice ? selectedVoice.name : '音色'}
              </span>
            </div>
          </button>
          <AudioVoiceSelectorPopover
            open={voicePopoverOpen}
            anchorRef={voiceButtonRef}
            onClose={() => setVoicePopoverOpen(false)}
            audioModel={audioModel}
            voices={voices}
            customVoices={customVoices}
            voicesLoading={voicesLoading}
            selectedVoiceId={selectedVoice?.voiceId || ''}
            onFetchVoices={onFetchVoices}
            onSelectVoice={onSelectVoice}
            onToggleVoiceFavorite={onToggleVoiceFavorite}
            onCreateCustomVoice={onCreateCustomVoice}
            onUpdateCustomVoice={onUpdateCustomVoice}
            onRemoveCustomVoice={onRemoveCustomVoice}
          />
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
          {audioModels?.length ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ModelSelector
                label="配音"
                options={audioModels}
                selectedValue={audioModel}
                onChange={setAudioModel}
                minWidth="188px"
              />
              {isMiniMaxSpeech28HdModel(audioModel) ? (
                <CapabilityInfoButton
                  content={getMiniMaxSpeech28HdChineseVoiceCapabilityLines()}
                  label="查看 MiniMax 中文 voice_id"
                />
              ) : null}
            </div>
          ) : null}
          <div style={{ position: 'relative' }}>
            <button
              ref={speedButtonRef}
              type="button"
              onClick={() => setSpeedPopoverOpen((prev) => !prev)}
              style={{
                minWidth: '124px',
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
              <IconSettingsSliders />
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', paddingRight: '4px' }}>
                <span>{Number(audioSpeed || 1).toFixed(1)}X</span>
                <span>{audioEmotion || '中性'}</span>
              </div>
            </button>
            <AudioSpeedEmotionPopover
              open={speedPopoverOpen}
              anchorRef={speedButtonRef}
              onClose={() => setSpeedPopoverOpen(false)}
              speed={audioSpeed}
              onSpeedChange={setAudioSpeed}
              emotion={audioEmotion}
              onEmotionChange={setAudioEmotion}
              selectedVoice={selectedVoice}
            />
          </div>
          {selectedVoice?.isCustom ? (
            <div
              style={{
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.1)',
                backgroundColor: 'rgba(255,255,255,0.05)',
                color: 'rgba(255,220,160,0.9)',
                fontFamily: FONT,
                fontSize: '10px',
                lineHeight: '14px',
                padding: '8px 12px',
              }}
            >
              自定义音色已落库，但当前尚未接通真实克隆配音，请切换系统音色后生成
            </div>
          ) : null}
        </div>
        <SubmitButton disabled={!canSubmit} onClick={onSubmit} loading={saving} />
      </div>
    </PromptShell>
  );
}

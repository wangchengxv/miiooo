import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from 'tiptap-markdown';
import ReactMarkdown from 'react-markdown';
import { PulsingBorder } from '@paper-design/shaders-react';
import {
  apiCreateEpisode,
  apiDeleteEpisode,
  apiGetEpisodes,
  apiUpdateEpisode,
  apiUploadEpisodeScript,
  apiGenerateEpisodeScriptStream,
  getNextEpisodeNumber,
} from '../api/episode';
import {
  apiFinalizeProjectScript,
  apiPreviewProjectScriptSplit,
  apiUpdateProjectScript,
} from '../api/projectScript';
import { apiExtractSubjects, apiGetModels } from '../api/subject';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

const ALLOWED_EXTS = ['.txt', '.md', '.pdf', '.docx'];

function parseScriptOutline(markdown) {
  if (!markdown) return [];

  const entries = [];
  let offset = 0;

  markdown.split('\n').forEach((line) => {
    if (/^#\s/.test(line)) {
      entries.push({
        title: line.replace(/^#\s+/, '').trim(),
        level: 1,
        offset,
      });
    } else if (/^##\s/.test(line)) {
      entries.push({
        title: line.replace(/^##\s+/, '').trim(),
        level: 2,
        offset,
      });
    }

    offset += line.length + 1;
  });

  return entries;
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function truncateFileName(name) {
  const dotIndex = name.lastIndexOf('.');
  if (dotIndex === -1) return name;
  const base = name.slice(0, dotIndex);
  const ext = name.slice(dotIndex);
  const maxBase = 12;
  if (base.length <= maxBase) return name;
  return base.slice(0, maxBase) + '… ' + ext;
}

const ROTATE_STYLE_ID = 'chatbox-rotate-keyframe';
function ensureRotateKeyframe() {
  if (document.getElementById(ROTATE_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = ROTATE_STYLE_ID;
  style.textContent = `
    @property --chatbox-angle {
      syntax: '<angle>';
      initial-value: 161.1deg;
      inherits: false;
    }
    @keyframes chatbox-spin {
      from { --chatbox-angle: 161.1deg; }
      to { --chatbox-angle: 521.1deg; }
    }
  `;
  document.head.appendChild(style);
}

const THINKING_STYLE_ID = 'script-thinking-style';
function ensureThinkingStyle() {
  if (document.getElementById(THINKING_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = THINKING_STYLE_ID;
  style.textContent = `
    @keyframes thinking-dot {
      0%, 60%, 100% { opacity: 0.2; transform: translateY(0px); }
      30% { opacity: 1; transform: translateY(-4px); }
    }
    @keyframes thinking-label-in {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0px); }
    }
    @keyframes thinking-label-out {
      from { opacity: 1; transform: translateY(0px); }
      to { opacity: 0; transform: translateY(-6px); }
    }
    .thinking-dot { animation: thinking-dot 1.4s ease-in-out infinite; }
    .thinking-dot:nth-child(1) { animation-delay: 0s; }
    .thinking-dot:nth-child(2) { animation-delay: 0.2s; }
    .thinking-dot:nth-child(3) { animation-delay: 0.4s; }
    .thinking-label-in { animation: thinking-label-in 0.35s cubic-bezier(0.4,0,0.2,1) forwards; }
    .thinking-label-out { animation: thinking-label-out 0.25s cubic-bezier(0.4,0,0.2,1) forwards; }
  `;
  document.head.appendChild(style);
}

const SCROLLBAR_STYLE_ID = 'script-scrollbar-style';
function ensureScrollbarStyle() {
  if (document.getElementById(SCROLLBAR_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = SCROLLBAR_STYLE_ID;
  style.textContent = `
    .script-scroll::-webkit-scrollbar { width: 4px; }
    .script-scroll::-webkit-scrollbar-track { background: transparent; }
    .script-scroll::-webkit-scrollbar-thumb { background: transparent; border-radius: 9999px; transition: background 0.2s; }
    .script-scroll:hover::-webkit-scrollbar-thumb { background: #FFFFFF0D; }
    @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
    .ai-text--typing::after { content: '|'; display: inline; opacity: 1; animation: blink 1s step-end infinite; color: #FFFFFFCC; margin-left: 1px; }
  `;
  document.head.appendChild(style);
}

const EDITOR_STYLE_ID = 'script-editor-style';
function ensureEditorStyle() {
  if (document.getElementById(EDITOR_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = EDITOR_STYLE_ID;
  style.textContent = `
    .tiptap-editor .ProseMirror {
      outline: none;
      caret-color: #2DC3E1;
    }
    .tiptap-editor .ProseMirror h1 {
      color: #FFFFFF;
      font-family: 'AlibabaPuHuiTi_2_85_Bold', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
      font-size: 20px;
      line-height: 24px;
      font-weight: bold;
      margin: 0 0 8px;
    }
    .tiptap-editor .ProseMirror h2 {
      color: #FFFFFF;
      font-family: 'AlibabaPuHuiTi_2_85_Bold', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
      font-size: 16px;
      line-height: 20px;
      font-weight: bold;
      margin: 12px 0 6px;
    }
    .tiptap-editor .ProseMirror p {
      color: #FFFFFFCC;
      font-family: 'AlibabaPuHuiTi_2_55_Regular', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
      font-size: 14px;
      line-height: 150%;
      margin: 4px 0;
    }
    .tiptap-editor .ProseMirror strong {
      color: #FFFFFF;
      font-family: 'AlibabaPuHuiTi_2_65_Medium', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
    }
    .tiptap-editor .ProseMirror ul,
    .tiptap-editor .ProseMirror ol {
      padding-left: 20px;
      color: #FFFFFFCC;
      font-family: 'AlibabaPuHuiTi_2_55_Regular', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
      font-size: 14px;
      line-height: 150%;
      margin: 4px 0;
    }
    .tiptap-editor .ProseMirror li { margin: 2px 0; }
    .tiptap-editor .ProseMirror li p { margin: 0; }
    .tiptap-editor .ProseMirror p.is-editor-empty:first-child::before {
      color: #FFFFFF33;
      content: attr(data-placeholder);
      float: left;
      height: 0;
      pointer-events: none;
    }
    .script-md {
      min-height: 0;
      height: 100%;
      overflow-y: auto;
      padding-right: 4px;
      scroll-behavior: smooth;
    }
    .script-md h1 {
      color: #FFFFFF;
      font-family: 'AlibabaPuHuiTi_2_85_Bold', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
      font-size: 20px;
      line-height: 24px;
      font-weight: bold;
      margin: 0 0 8px;
    }
    .script-md h2 {
      color: #FFFFFF;
      font-family: 'AlibabaPuHuiTi_2_85_Bold', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
      font-size: 16px;
      line-height: 20px;
      font-weight: bold;
      margin: 12px 0 6px;
      scroll-margin-top: 20px;
    }
    .script-md p {
      color: #FFFFFFCC;
      font-family: 'AlibabaPuHuiTi_2_55_Regular', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
      font-size: 14px;
      line-height: 150%;
      margin: 4px 0;
    }
    .script-md strong {
      color: #FFFFFF;
      font-family: 'AlibabaPuHuiTi_2_65_Medium', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
    }
    .script-md ul,
    .script-md ol {
      padding-left: 20px;
      color: #FFFFFFCC;
      font-family: 'AlibabaPuHuiTi_2_55_Regular', 'Alibaba_PuHuiTi_2.0', system-ui, sans-serif;
      font-size: 14px;
      line-height: 150%;
      margin: 4px 0;
    }
    .script-md li { margin: 2px 0; }
  `;
  document.head.appendChild(style);
}

function UploadPlaceholder({ onFileSelect, disabled = false }) {
  const [hovered, setHovered] = useState(false);
  const fileInputRef = useRef(null);

  const defaultBack = { opacity: 0.6, bg: '#FFFFFF14', rotate: '0deg' };
  const defaultFront = { bg: '#262626', rotate: '345deg', tx: 'calc(-50% - 7.015px)', ty: 'calc(-50% + 6.717px)' };
  const defaultIcon = { stroke: '#FFFFFF33', tx: 'calc(-50% - 1.349px)', ty: 'calc(-50% + 1.757px)', rotate: '345deg' };

  const hoverBack = { opacity: 0.6, bg: '#FFFFFF3D', rotate: '5deg' };
  const hoverFront = { bg: '#3D3D3D', rotate: '351deg', tx: 'calc(-50% - 4.422px)', ty: 'calc(-50% + 3.811px)' };
  const hoverIcon = { stroke: '#FFFFFF80', tx: 'calc(-50% - 0.865px)', ty: 'calc(-50% + 1.012px)', rotate: '351deg' };

  const back = hovered ? hoverBack : defaultBack;
  const front = hovered ? hoverFront : defaultFront;
  const icon = hovered ? hoverIcon : defaultIcon;
  const transition = 'all 0.35s cubic-bezier(0.4, 0, 0.2, 1)';

  const handleChange = (e) => {
    const selected = Array.from(e.target.files || []);
    if (!selected.length) return;
    const invalid = selected.filter((file) => {
      const ext = '.' + file.name.split('.').pop().toLowerCase();
      return !ALLOWED_EXTS.includes(ext);
    });
    if (invalid.length) {
      alert('仅支持 txt、md、pdf、docx 格式的文件');
      e.target.value = '';
      return;
    }
    onFileSelect?.(selected);
    e.target.value = '';
  };

  return (
    <button
      type="button"
      onMouseEnter={() => !disabled && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => !disabled && fileInputRef.current?.click()}
      disabled={disabled}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0px',
        position: 'relative',
        padding: 0,
        cursor: disabled ? 'not-allowed' : 'pointer',
        background: 'transparent',
        border: 'none',
        opacity: disabled ? 0.45 : 1,
        outline: 'none',
        outlineOffset: '0px',
        borderRadius: '8px',
      }}
    >
      <input ref={fileInputRef} type="file" multiple accept=".txt,.md,.pdf,.docx" className="hidden" onChange={handleChange} />
      <div
        style={{
          width: '44px',
          height: '60px',
          borderRadius: '4px',
          flexShrink: 0,
          boxShadow: '#FFFFFF14 0px 0px 0px 0.5px inset',
          opacity: back.opacity,
          background: back.bg,
          rotate: back.rotate,
          transition,
        }}
      />
      <div
        style={{
          width: '44px',
          height: '60px',
          borderRadius: '4px',
          position: 'absolute',
          boxShadow: '#FFFFFF14 0px 0px 0px 0.5px inset',
          transformOrigin: 'top left',
          background: front.bg,
          rotate: front.rotate,
          left: '50%',
          top: '50%',
          translate: `${front.tx} ${front.ty}`,
          transition,
        }}
      />
      <svg
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          translate: `${icon.tx} ${icon.ty}`,
          rotate: icon.rotate,
          transformOrigin: '0% 0%',
          transition,
        }}
      >
        <path d="M8 3v10M3 8h10" stroke={icon.stroke} strokeWidth="1.5" strokeLinecap="round" style={{ transition }} />
      </svg>
    </button>
  );
}

const MODEL_OPTIONS_2 = ['集数：自动适应', '集数：1集', '集数：3集', '集数：5集', '集数：10集'];

function getModelOptionLabel(option) {
  if (option && typeof option === 'object') {
    return option.label || option.name || option.value || '';
  }
  return option || '';
}

function getModelOptionValue(option) {
  if (option && typeof option === 'object') {
    return option.value || option.modelId || option.name || option.label || '';
  }
  return option || '';
}

function ModelSelector({ value, options, width, disabled = false, onChange, placeholder = '请选择' }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const ref = useRef(null);
  const selectedLabel =
    getModelOptionLabel(options.find((option) => getModelOptionValue(option) === value)) || placeholder;

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const isActive = open || hovered;

  return (
    <div ref={ref} style={{ position: 'relative', width }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((value) => !value)}
        onMouseEnter={() => !disabled && setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          height: '32px',
          paddingLeft: '12px',
          paddingRight: '6px',
          borderRadius: '8px',
          justifyContent: 'space-between',
          flexShrink: 0,
          border: '1px solid',
          width: '100%',
          cursor: disabled ? 'not-allowed' : 'pointer',
          background: open ? '#252525' : isActive ? '#222222' : '#1D1E1E',
          borderColor: open ? '#FFFFFF33' : '#FFFFFF14',
          outline: focused || open ? '1px solid #2DC3E180' : '1px solid #00000080',
          transition: 'background 0.2s, border-color 0.2s, outline 0.2s, opacity 0.2s',
          opacity: disabled ? 0.45 : 1,
        }}
      >
        <div
          style={{
            fontFamily: FONT,
            fontSize: '12px',
            lineHeight: '16px',
            color: '#FFFFFFCC',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {selectedLabel}
        </div>
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{
            flexShrink: 0,
            transition: 'transform 0.2s',
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
          }}
        >
          <path d="M12 6.333L8 10.333L4 6.333H12Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="1.333" strokeLinejoin="round" />
        </svg>
      </button>

      {open && !disabled && (
        <div
          style={{
            position: 'absolute',
            zIndex: 50,
            left: 0,
            marginBottom: '4px',
            borderRadius: '8px',
            overflow: 'hidden',
            background: '#1D1E1E',
            border: '1px solid #FFFFFF14',
            outline: '1px solid #00000080',
            minWidth: '100%',
            boxShadow: '0 -8px 24px #00000066',
            bottom: '100%',
          }}
        >
          {options.map((option, index) => (
            <button
              key={`${getModelOptionValue(option)}-${index}`}
              type="button"
              onClick={() => {
                onChange?.(getModelOptionValue(option));
                setOpen(false);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                width: '100%',
                height: '32px',
                paddingLeft: '12px',
                paddingRight: '12px',
                cursor: 'pointer',
                border: 'none',
                textAlign: 'left',
                fontFamily: FONT,
                fontSize: '12px',
                lineHeight: '16px',
                color: getModelOptionValue(option) === value ? '#FFFFFF' : '#FFFFFFCC',
                background: getModelOptionValue(option) === value ? '#FFFFFF14' : 'transparent',
                transition: 'background 0.15s',
              }}
              onMouseEnter={(event) => {
                if (getModelOptionValue(option) !== value) event.currentTarget.style.background = '#FFFFFF0A';
              }}
              onMouseLeave={(event) => {
                if (getModelOptionValue(option) !== value) event.currentTarget.style.background = 'transparent';
              }}
            >
              {getModelOptionLabel(option)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SendButton({ onClick, disabled = false, loading = false, stopMode = false }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [focused, setFocused] = useState(false);

  const scale = pressed ? 'scale(0.9)' : hovered ? 'scale(1.1)' : 'scale(1)';

  return (
    <button
      type="button"
      disabled={disabled}
      onMouseEnter={() => !disabled && setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => !disabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={disabled ? undefined : onClick}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0px',
        borderRadius: '9999px',
        position: 'relative',
        flexShrink: 0,
        boxShadow: '#2DC3E133 0px 0px 12px',
        width: '40px',
        height: '40px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        transform: disabled ? 'scale(1)' : scale,
        transition: 'transform 0.15s cubic-bezier(0.4,0,0.2,1), opacity 0.15s',
        opacity: disabled ? 0.45 : 1,
        background: 'transparent',
        border: 'none',
        outline: focused ? '1px solid #2DC3E180' : 'none',
        outlineOffset: '4px',
        padding: 0,
      }}
    >
      <PulsingBorder
        speed={loading ? 1.3 : 1}
        roundness={1}
        thickness={0.41}
        softness={1}
        intensity={0.4}
        bloom={0.68}
        spots={4}
        spotSize={0.42}
        pulse={0.37}
        smoke={0.55}
        smokeSize={0.18}
        scale={0.94}
        rotation={0}
        aspectRatio="square"
        frame={34362983.25087259}
        colors={['#0DC1FDB3', '#E1F5FF', '#73FFE1']}
        colorBack="#00000000"
        className="rounded-full flex-1 w-full [box-shadow:#34DDFFB3_0px_0px_4px_2px_inset] bg-neutral-300"
      />
      {stopMode ? (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            translate: '-50% -50%',
            width: '10px',
            height: '10px',
            borderRadius: '3px',
            background: '#FFFFFF',
          }}
        />
      ) : (
        <svg width="20" height="20" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ position: 'absolute', left: '50%', top: '50%', translate: '-50% -50%' }}>
          <path d="M8.003 4.7V14" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 8.667L8 4.667L12 8.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 2H12" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}

function FileCard({ file, onRemove, disabled = false }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: '2px',
        paddingLeft: '8px',
        paddingRight: '8px',
        paddingTop: '6px',
        paddingBottom: '6px',
        borderRadius: '8px',
        width: '100px',
        height: '100px',
        justifyContent: 'space-between',
        flexShrink: 0,
        position: 'relative',
        background: '#1D1E1E',
        border: `1px solid ${hovered ? '#FFFFFF33' : '#FFFFFF14'}`,
        transition: 'border-color 0.15s',
        opacity: disabled ? 0.45 : 1,
      }}
      onMouseEnter={() => !disabled && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        style={{
          fontFamily: FONT,
          fontSize: '14px',
          lineHeight: '150%',
          alignSelf: 'stretch',
          flex: 1,
          overflow: 'hidden',
          color: '#FFFFFF',
        }}
      >
        {truncateFileName(file.name)}
      </div>
      <div style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '150%', alignSelf: 'stretch', color: '#FFFFFF66' }}>
        {formatFileSize(file.size)}
      </div>
      {hovered && !disabled && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          style={{
            position: 'absolute',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            top: '-5px',
            right: '-5px',
            width: '16px',
            height: '16px',
            borderRadius: '9999px',
            background: '#505151',
            border: 'none',
            cursor: 'pointer',
            padding: 0,
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M4.667 4.667L11.333 11.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4.667 11.333L11.333 4.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </div>
  );
}

function InputCard({
  onSend,
  width = '700px',
  disabled = false,
  isGenerating = false,
  onStop,
  modelOptions = [],
  selectedModel = '',
  onSelectedModelChange,
}) {
  const [text, setText] = useState('');
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [files, setFiles] = useState([]);

  useEffect(() => {
    ensureRotateKeyframe();
    ensureThinkingStyle();
  }, []);

  const handleFileSelect = (newFiles) => setFiles((prev) => [...prev, ...newFiles]);
  const handleRemoveFile = (index) => setFiles((prev) => prev.filter((_, itemIndex) => itemIndex !== index));

  const inputDisabled = disabled || isGenerating;
  const canSend = !inputDisabled && (text.trim() || files.length > 0);

  const handleSend = () => {
    if (!canSend) return;
    onSend(text.trim(), files, selectedModel);
    setText('');
    setFiles([]);
  };

  const handleKeyDown = (e) => {
    if (inputDisabled) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const isTyping = focused || text.length > 0;
  const hoverBg = 'conic-gradient(from var(--chatbox-angle), oklab(86.8% -0.081 -0.057 / 30%) 0%, oklab(75.5% -0.102 -0.072 / 25%) 15%, oklab(75.5% -0.102 -0.072 / 0%) 50%, oklab(100% 0 0 / 5%) 55%, oklab(86.8% -0.081 -0.057 / 30%) 100%)';
  const idleBg = 'linear-gradient(in oklab 161.1deg, oklab(86.8% -0.081 -0.057 / 30%) 9.06%, oklab(75.5% -0.102 -0.072 / 25%) 15.35%, oklab(75.5% -0.102 -0.072 / 0%) 52.98%, oklab(100% 0 0 / 5%) 56.39%)';

  const wrapperStyle = (() => {
    if (isTyping) return { background: '#2DC3E1', animation: 'none' };
    if (hovered) return { backgroundImage: hoverBg, animation: 'chatbox-spin 4s linear infinite' };
    return { backgroundImage: idleBg, animation: 'none' };
  })();

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: '0px',
        borderRadius: '20px',
        justifyContent: 'flex-end',
        padding: '1px',
        width,
        ...wrapperStyle,
        boxShadow: '-5px -10px 50px #2DC3E11F',
        opacity: inputDisabled ? 0.72 : 1,
        overflow: 'visible',
      }}
      onMouseEnter={() => !inputDisabled && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: '0px',
          borderRadius: '19px',
          paddingTop: '16px',
          paddingBottom: '12px',
          flex: 1,
          alignSelf: 'stretch',
          background: '#131313',
          paddingLeft: '16px',
          paddingRight: '16px',
          overflow: 'visible',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '16px',
            alignSelf: 'stretch',
            height: '110px',
            flexShrink: 0,
            padding: 0,
            position: 'relative',
            overflow: 'visible',
          }}
        >
          {files.length > 0 && (
            <div style={{ position: 'absolute', left: 0, display: 'flex', alignItems: 'flex-start', gap: '8px', bottom: 'calc(100% + 24px)' }}>
              {files.map((file, index) => (
                <FileCard key={index} file={file} onRemove={() => handleRemoveFile(index)} disabled={inputDisabled} />
              ))}
            </div>
          )}
          <UploadPlaceholder onFileSelect={handleFileSelect} disabled={inputDisabled} />
          <textarea
            disabled={inputDisabled}
            className="placeholder:text-[#FFFFFF66]"
            style={{
              flex: 1,
              alignSelf: 'stretch',
              resize: 'none',
              background: 'transparent',
              border: 'none',
              outline: 'none',
              fontFamily: FONT,
              fontSize: '14px',
              lineHeight: '18px',
              color: text ? '#FFFFFFCC' : '#FFFFFF66',
            }}
            placeholder="告诉导演你想拍什么或者直接上传剧本"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0px', justifyContent: 'space-between', alignSelf: 'stretch' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: 0 }}>
            <ModelSelector
              value={selectedModel}
              options={modelOptions}
              width="180px"
              disabled={inputDisabled || modelOptions.length === 0}
              onChange={onSelectedModelChange}
              placeholder={modelOptions.length === 0 ? '请先配置对话模型' : '请选择模型'}
            />
            <ModelSelector value={MODEL_OPTIONS_2[0]} options={MODEL_OPTIONS_2} width="140px" disabled={inputDisabled} />
          </div>
          <SendButton
            onClick={isGenerating ? onStop : handleSend}
            disabled={isGenerating ? typeof onStop !== 'function' : !canSend}
            loading={isGenerating}
            stopMode={isGenerating}
          />
        </div>
      </div>
    </div>
  );
}

function ScriptEmptyState({ onSend, modelOptions, selectedModel, onSelectedModelChange }) {
  return (
    <div
      style={{
        display: 'flex',
        flex: 1,
        minHeight: 0,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-end',
        alignSelf: 'stretch',
        paddingBottom: '24px',
      }}
    >
      <InputCard
        onSend={onSend}
        width="700px"
        modelOptions={modelOptions}
        selectedModel={selectedModel}
        onSelectedModelChange={onSelectedModelChange}
      />
    </div>
  );
}

function EpisodeItem({ title, level, isSelected, onClick, onDelete, deleteDisabled = false, deleting = false }) {
  const [hovered, setHovered] = useState(false);
  const [deleteHovered, setDeleteHovered] = useState(false);
  const showDelete = hovered || isSelected || deleting;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        height: '36px',
        borderRadius: '8px',
        alignSelf: 'stretch',
        flexShrink: 0,
        backgroundColor: isSelected ? '#FFFFFF0D' : hovered ? '#FFFFFF0A' : 'transparent',
        transition: 'background-color 0.15s',
      }}
    >
      <button
        type="button"
        onClick={onClick}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'center',
          height: '36px',
          paddingLeft: '16px',
          paddingRight: '8px',
          alignSelf: 'stretch',
          flex: 1,
          flexShrink: 0,
          cursor: 'pointer',
          background: 'transparent',
          border: 'none',
          outline: 'none',
          textAlign: 'left',
        }}
      >
        <span
          style={{
            fontFamily: FONT,
            fontSize: '14px',
            lineHeight: '18px',
            color: isSelected ? '#FFFFFF' : '#FFFFFF99',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            maxWidth: '100%',
            transition: 'color 0.15s',
            paddingLeft: level === 2 ? '16px' : '0px',
          }}
        >
          {title}
        </span>
      </button>

      <button
        type="button"
        disabled={deleteDisabled}
        onClick={(event) => {
          event.stopPropagation();
          onDelete?.();
        }}
        onMouseEnter={() => !deleteDisabled && setDeleteHovered(true)}
        onMouseLeave={() => setDeleteHovered(false)}
        style={{
          width: '28px',
          height: '28px',
          marginRight: '8px',
          borderRadius: '6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          border: 'none',
          background: deleteHovered && !deleteDisabled ? '#FFFFFF12' : 'transparent',
          cursor: deleteDisabled ? 'not-allowed' : 'pointer',
          opacity: showDelete ? (deleteDisabled && !deleting ? 0.35 : 1) : 0,
          pointerEvents: showDelete || deleting ? 'auto' : 'none',
          transition: 'opacity 0.15s, background 0.15s',
          outline: 'none',
          padding: 0,
        }}
        aria-label={deleting ? '删除中' : `删除${title}`}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M4.667 4.667L11.333 11.333" stroke={deleting ? '#FFFFFF' : '#FFFFFF80'} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4.667 11.333L11.333 4.667" stroke={deleting ? '#FFFFFF' : '#FFFFFF80'} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

function EpisodeList({ outline, selectedIndex, onSelect, onDelete, deletingEpisodeId = '', deleteDisabled = false, loading = false }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: '16px',
        width: '216px',
        minWidth: '216px',
        alignSelf: 'stretch',
        flexShrink: 0,
      }}
    >
      <div style={{ fontFamily: FONT_MEDIUM, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF', alignSelf: 'stretch' }}>
        剧集结构
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignSelf: 'stretch', gap: '4px' }}>
        {outline.length > 0 ? (
          outline.map((item, index) => (
            <EpisodeItem
              key={`${item.id || item.offset}-${item.level}-${index}`}
              title={item.title}
              level={item.level}
              isSelected={index === selectedIndex}
              onClick={() => onSelect(index)}
              onDelete={() => onDelete?.(item.id)}
              deleteDisabled={deleteDisabled}
              deleting={deletingEpisodeId === item.id}
            />
          ))
        ) : loading ? (
          [0, 1, 2].map((index) => (
            <div
              key={index}
              style={{
                height: '36px',
                borderRadius: '8px',
                alignSelf: 'stretch',
                background: index === 0 ? '#FFFFFF0A' : 'transparent',
                paddingLeft: '16px',
                paddingRight: '16px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <div
                style={{
                  width: index === 0 ? '96px' : index === 1 ? '120px' : '88px',
                  height: '10px',
                  borderRadius: '9999px',
                  background: '#FFFFFF12',
                }}
              />
            </div>
          ))
        ) : (
          <div style={{ paddingLeft: '16px', paddingRight: '16px', paddingTop: '8px' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF4D' }}>
              等待剧本生成
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

const THINKING_LABELS = ['分析剧情结构', '构建人物关系', '生成剧本内容', '润色台词细节'];

function AiThinkingMessage() {
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState('in');

  useEffect(() => {
    ensureThinkingStyle();
  }, []);

  useEffect(() => {
    const outTimer = setTimeout(() => setPhase('out'), 1500);
    const switchTimer = setTimeout(() => {
      setIdx((value) => (value + 1) % THINKING_LABELS.length);
      setPhase('in');
    }, 1800);

    return () => {
      clearTimeout(outTimer);
      clearTimeout(switchTimer);
    };
  }, [idx]);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', alignSelf: 'stretch', justifyContent: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', height: '20px' }}>
        {[0, 1, 2].map((index) => (
          <div key={index} className="thinking-dot" style={{ width: '5px', height: '5px', borderRadius: '9999px', flexShrink: 0, background: '#2DC3E1' }} />
        ))}
      </div>
      <div style={{ position: 'relative', height: '20px', minWidth: '120px', overflow: 'hidden' }}>
        <span
          key={idx}
          className={phase === 'in' ? 'thinking-label-in' : 'thinking-label-out'}
          style={{
            position: 'absolute',
            left: 0,
            top: '50%',
            translate: '0 -50%',
            fontFamily: FONT,
            fontSize: '13px',
            lineHeight: '20px',
            color: '#FFFFFF66',
            whiteSpace: 'nowrap',
          }}
        >
          {THINKING_LABELS[idx]}
        </span>
      </div>
    </div>
  );
}

const CHAR_INTERVAL = 5;

function AiStreamingContent({ content, index: indexProp, onIndexChange, onDone }) {
  const allChars = useMemo(() => [...content], [content]);
  const [indexLocal, setIndexLocal] = useState(0);
  const isControlled = indexProp !== undefined;
  const index = isControlled ? indexProp : indexLocal;
  const setIndex = isControlled
    ? (updater) => {
        const next = typeof updater === 'function' ? updater(indexProp) : updater;
        onIndexChange?.(next);
      }
    : setIndexLocal;

  const containerRef = useRef(null);
  const shouldStickToBottomRef = useRef(true);

  useEffect(() => {
    if (index >= allChars.length) {
      onDone?.();
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setIndex((value) => value + 1);
    }, CHAR_INTERVAL);

    return () => window.clearTimeout(timer);
  }, [allChars.length, index, onDone]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !shouldStickToBottomRef.current) return;
    container.scrollTop = container.scrollHeight;
  }, [index]);

  const handleScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    shouldStickToBottomRef.current = distanceToBottom <= 24;
  }, []);

  const displayed = allChars.slice(0, index).join('');
  const done = index >= allChars.length;

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className={done ? 'script-md script-scroll' : 'script-md script-scroll ai-text--typing'}
      style={{
        alignSelf: 'stretch',
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
      }}
    >
      <ReactMarkdown
        components={{
          h1: ({ children, ...props }) => <h1 {...props}>{children}</h1>,
          h2: ({ children, ...props }) => <h2 {...props}>{children}</h2>,
        }}
      >
        {displayed}
      </ReactMarkdown>
    </div>
  );
}

function ScriptRendered({ content, contentRef, onActiveIndexChange }) {
  const handleScroll = useCallback(() => {
    const container = contentRef?.current;
    if (!container) return;
    const containerTop = container.getBoundingClientRect().top;
    const headings = container.querySelectorAll('h2');
    let activeIndex = 0;
    for (let i = headings.length - 1; i >= 0; i--) {
      const rect = headings[i].getBoundingClientRect();
      if (rect.top - containerTop <= 24) {
        activeIndex = i;
        break;
      }
    }
    onActiveIndexChange?.(activeIndex);
  }, [contentRef, onActiveIndexChange]);

  return (
    <div
      ref={contentRef}
      className="script-md"
      style={{ alignSelf: 'stretch', flex: 1, minHeight: 0, overflowY: 'auto' }}
      onScroll={handleScroll}
    >
      <ReactMarkdown
        components={{
          h1: ({ children, ...props }) => <h1 {...props}>{children}</h1>,
          h2: ({ children, ...props }) => <h2 {...props}>{children}</h2>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function ToolbarBtn({ onClick, children, title }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        height: '26px',
        minWidth: '26px',
        paddingLeft: '8px',
        paddingRight: '8px',
        borderRadius: '5px',
        border: 'none',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '4px',
        fontFamily: FONT_MEDIUM,
        fontSize: '12px',
        lineHeight: '16px',
        background: pressed ? '#2DC3E1' : hovered ? '#FFFFFF14' : 'transparent',
        color: pressed ? '#090909' : '#FFFFFFCC',
        transition: 'background 0.15s, color 0.15s',
        transform: pressed ? 'scale(0.93)' : 'scale(1)',
        outline: 'none',
      }}
    >
      {children}
    </button>
  );
}

function EditorToolbar({ editor }) {
  if (!editor) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        paddingBottom: '12px',
        borderBottom: '1px solid #FFFFFF14',
        flexShrink: 0,
        position: 'sticky',
        top: 0,
        zIndex: 1,
        background: '#161616',
      }}
    >
      <ToolbarBtn onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} title="一级标题">
        H1
      </ToolbarBtn>
      <ToolbarBtn onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} title="二级标题">
        H2
      </ToolbarBtn>
      <ToolbarBtn onClick={() => editor.chain().focus().setParagraph().run()} title="正文">
        正文
      </ToolbarBtn>

      <div style={{ width: '1px', height: '16px', background: '#FFFFFF14', margin: '0px 2px', flexShrink: 0 }} />

      <ToolbarBtn onClick={() => editor.chain().focus().toggleBold().run()} title="加粗">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M3 6h4a2 2 0 0 0 0-4H3v4zm0 0h4.5a2.5 2.5 0 0 1 0 5H3V6z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </ToolbarBtn>

      <div style={{ width: '1px', height: '16px', background: '#FFFFFF14', margin: '0px 2px', flexShrink: 0 }} />

      <ToolbarBtn onClick={() => editor.chain().focus().toggleBulletList().run()} title="无序列表">
        <svg width="14" height="12" viewBox="0 0 14 12" fill="none">
          <circle cx="1.5" cy="2" r="1.2" fill="currentColor" />
          <circle cx="1.5" cy="6" r="1.2" fill="currentColor" />
          <circle cx="1.5" cy="10" r="1.2" fill="currentColor" />
          <path d="M5 2h8M5 6h8M5 10h8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </ToolbarBtn>
      <ToolbarBtn onClick={() => editor.chain().focus().toggleOrderedList().run()} title="有序列表">
        <svg width="14" height="12" viewBox="0 0 14 12" fill="none">
          <text x="0" y="3.5" fontSize="4" fill="currentColor" fontFamily="monospace">1.</text>
          <text x="0" y="7.5" fontSize="4" fill="currentColor" fontFamily="monospace">2.</text>
          <text x="0" y="11.5" fontSize="4" fill="currentColor" fontFamily="monospace">3.</text>
          <path d="M5 2h8M5 6h8M5 10h8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </ToolbarBtn>
    </div>
  );
}

function ScriptEditor({ initialContent, onContentChange, containerRef }) {
  useEffect(() => {
    ensureEditorStyle();
  }, []);

  const onContentChangeRef = useRef(onContentChange);
  useEffect(() => {
    onContentChangeRef.current = onContentChange;
  });

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2] } }),
      Markdown.configure({ html: false, transformCopiedText: true, transformPastedText: true }),
    ],
    content: initialContent || '',
    immediatelyRender: false,
    onUpdate: ({ editor: currentEditor }) => {
      onContentChangeRef.current?.(currentEditor.storage.markdown.getMarkdown());
    },
  });

  return (
    <div style={{ alignSelf: 'stretch', display: 'flex', flex: 1, minHeight: 0, flexDirection: 'column', gap: '12px', overflow: 'hidden' }}>
      <EditorToolbar editor={editor} />
      <div
        ref={containerRef}
        className="tiptap-editor"
        style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingRight: '4px' }}
      >
        <EditorContent editor={editor} style={{ width: '100%' }} />
      </div>
    </div>
  );
}

function SecondaryBtn({ onClick, children, disabled = false }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [focused, setFocused] = useState(false);

  return (
    <button
      type="button"
      disabled={disabled}
      onMouseEnter={() => !disabled && setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => !disabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={disabled ? undefined : onClick}
      style={{
        display: 'flex',
        flexShrink: 0,
        borderRadius: '8px',
        height: '36px',
        padding: '1px',
        backgroundImage: 'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 30%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF14, #FFFFFF14)',
        boxShadow: '#00000066 3px 3px 8px',
        outline: focused ? '1px solid #2DC3E180' : '1px solid #00000080',
        cursor: disabled ? 'not-allowed' : 'pointer',
        transition: 'opacity 0.15s, transform 0.15s',
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        transform: pressed ? 'scale(0.96)' : 'scale(1)',
        border: 'none',
        backgroundColor: 'transparent',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flex: 1,
          borderRadius: '7px',
          gap: '4px',
          paddingLeft: '15px',
          paddingRight: '15px',
          background: disabled ? '#121212' : hovered ? '#1A1A1A' : '#161616',
          transition: 'background 0.15s',
        }}
      >
        {children}
      </div>
    </button>
  );
}

function PrimaryBtn({ onClick, children, disabled = false }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [focused, setFocused] = useState(false);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      onMouseEnter={() => !disabled && setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => !disabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        borderRadius: '8px',
        gap: '4px',
        border: '1px solid #FFFFFF33',
        outline: focused ? '1px solid #2DC3E180' : '1px solid #00000080',
        cursor: disabled ? 'not-allowed' : 'pointer',
        height: '36px',
        paddingLeft: '16px',
        paddingRight: '16px',
        backgroundColor: '#2DC3E1',
        backgroundImage: 'linear-gradient(in oklab 107.51deg, oklab(84.6% -0.114 0.031 / 30%) 8.14%, oklab(84.6% -0.114 0.031 / 0%) 54.48%)',
        backgroundOrigin: 'border-box',
        opacity: disabled ? 0.45 : pressed ? 0.75 : hovered ? 0.88 : 1,
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: 'opacity 0.15s, transform 0.1s',
      }}
    >
      {children}
    </button>
  );
}

function ScriptPanel({
  phase,
  scriptContent,
  draftContent,
  onDraftChange,
  onEdit,
  onSave,
  onCancelEdit,
  onGoToSubject,
  onExtractSubject,
  extractingSubjects,
  savingScript,
  onStreamingDone,
  onActiveIndexChange,
  streamingIndex,
  onStreamingIndexChange,
  renderedContentRef,
  editorContentRef,
}) {
  const isThinking = phase === 'thinking';
  const isStreaming = phase === 'streaming';
  const isEditing = phase === 'edit';
  const hasScript = Boolean(scriptContent);
  const displayContent = isEditing ? draftContent : scriptContent;
  const showActions = phase === 'view' || phase === 'edit';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignSelf: 'stretch', minHeight: 0, flex: 1 }}>
      <div
        style={{
          background: '#161616',
          border: `1px solid ${isEditing ? '#2DC3E1' : '#FFFFFF14'}`,
          borderRadius: '16px',
          paddingTop: '16px',
          paddingBottom: '16px',
          paddingLeft: '12px',
          paddingRight: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          alignSelf: 'stretch',
          overflow: 'hidden',
          transition: 'border-color 0.2s',
          flex: 1,
          minHeight: '0px',
        }}
      >
        {isThinking ? (
          <div style={{ display: 'flex', flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center' }}>
            <AiThinkingMessage />
          </div>
        ) : isStreaming ? (
          <AiStreamingContent content={scriptContent} index={streamingIndex} onIndexChange={onStreamingIndexChange} onDone={onStreamingDone} />
        ) : isEditing ? (
          <ScriptEditor initialContent={draftContent} onContentChange={onDraftChange} containerRef={editorContentRef} />
        ) : (
          <ScriptRendered content={displayContent} contentRef={renderedContentRef} onActiveIndexChange={onActiveIndexChange} />
        )}
      </div>

      {showActions && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            alignSelf: 'stretch',
            minHeight: '36px',
            flexShrink: 0,
          }}
        >
          {isEditing ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <SecondaryBtn onClick={onSave} disabled={savingScript}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M13 4.5L6 11.5L3 8.5" stroke="#FFFFFF" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFFCC' }}>
                  {savingScript ? '处理中...' : '定稿'}
                </span>
              </SecondaryBtn>
              <SecondaryBtn onClick={onCancelEdit} disabled={savingScript}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M4.667 4.667L11.333 11.333" stroke="#FFFFFF" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4.667 11.333L11.333 4.667" stroke="#FFFFFF" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFFCC' }}>取消</span>
              </SecondaryBtn>
            </div>
          ) : (
            <SecondaryBtn onClick={onEdit} disabled={!hasScript}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M11.333 2a1.886 1.886 0 0 1 2.667 2.667L4.667 14H2v-2.667L11.333 2z" stroke="#FFFFFF" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFFCC' }}>编辑</span>
            </SecondaryBtn>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <PrimaryBtn onClick={onExtractSubject} disabled={!scriptContent || extractingSubjects || savingScript}>
              <span style={{ fontFamily: FONT_MEDIUM, fontSize: '14px', lineHeight: '18px', color: '#090909', whiteSpace: 'nowrap' }}>
                {extractingSubjects ? '提取中...' : '开始提取主体'}
              </span>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M14 8H2" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10 4L14 8L10 12" stroke="#090909" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </PrimaryBtn>
          </div>
        </div>
      )}
    </div>
  );
}

function SplitPreviewDialog({
  open,
  items,
  splitSource,
  finalizing,
  onCancel,
  onConfirm,
}) {
  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: 'rgba(0, 0, 0, 0.62)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        style={{
          width: 'min(960px, 100%)',
          maxHeight: 'min(760px, calc(100vh - 48px))',
          borderRadius: '16px',
          border: '1px solid #FFFFFF14',
          background: '#161616',
          boxShadow: '0 16px 48px rgba(0, 0, 0, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', padding: '20px 20px 16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
            <div style={{ fontFamily: FONT_MEDIUM, fontSize: '18px', lineHeight: '24px', color: '#FFFFFF' }}>
              分集拆分预览
            </div>
            <div style={{ fontFamily: FONT, fontSize: '13px', lineHeight: '18px', color: '#FFFFFF99' }}>
              本次识别方式：{splitSource === 'rule' ? '规则识别' : 'AI 拆分'}，确认后将覆盖现有正式分集并自动提取主体。
            </div>
          </div>
          <SecondaryBtn onClick={onCancel} disabled={finalizing}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFFCC' }}>关闭</span>
          </SecondaryBtn>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px', padding: '0 20px 20px', overflowY: 'auto' }}>
          {items.map((item) => (
            <div
              key={`${item.episodeNumber}-${item.title}`}
              style={{
                borderRadius: '12px',
                border: '1px solid #FFFFFF14',
                background: '#1A1A1A',
                padding: '14px 14px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                minHeight: '220px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ fontFamily: FONT_MEDIUM, fontSize: '15px', lineHeight: '20px', color: '#FFFFFF' }}>
                  {item.title}
                </div>
                {item.summary ? (
                  <div style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '18px', color: '#2DC3E1' }}>
                    {item.summary}
                  </div>
                ) : null}
              </div>
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: 'auto',
                  fontFamily: FONT,
                  fontSize: '13px',
                  lineHeight: '20px',
                  color: '#FFFFFFB2',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {item.content}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '0 20px 20px' }}>
          <div style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '18px', color: '#FFFFFF80' }}>
            共识别 {items.length} 集。确认后会覆盖左侧分集列表。
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <SecondaryBtn onClick={onCancel} disabled={finalizing}>
              <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFFCC' }}>暂不覆盖</span>
            </SecondaryBtn>
            <PrimaryBtn onClick={onConfirm} disabled={finalizing}>
              <span style={{ fontFamily: FONT_MEDIUM, fontSize: '14px', lineHeight: '18px', color: '#090909', whiteSpace: 'nowrap' }}>
                {finalizing ? '覆盖中...' : '确认覆盖并提取主体'}
              </span>
            </PrimaryBtn>
          </div>
        </div>
      </div>
    </div>
  );
}

function upsertEpisode(episodes, nextEpisode) {
  const nextList = [...episodes.filter((episode) => episode.id !== nextEpisode.id), nextEpisode];
  return nextList.sort((left, right) => left.episodeNumber - right.episodeNumber);
}

function createEpisodeListItems(episodes) {
  return episodes.map((episode) => ({
    id: episode.id,
    title: episode.title,
    level: 2,
    offset: episode.episodeNumber,
  }));
}

export default function ScriptPage({
  projectId,
  onGoToSubject,
  episodes: episodesProp,
  onEpisodesChange,
  selectedEpisodeId: selectedEpisodeIdProp,
  onSelectedEpisodeIdChange,
  phase: phaseProp,
  onPhaseChange,
  hasStarted: hasStartedProp,
  onHasStartedChange,
  streamingIndex: streamingIndexProp,
  onStreamingIndexChange,
}) {
  const [episodesLocal, setEpisodesLocal] = useState([]);
  const [selectedEpisodeIdLocal, setSelectedEpisodeIdLocal] = useState(null);
  const [phaseLocal, setPhaseLocal] = useState('initial');
  const [hasStartedLocal, setHasStartedLocal] = useState(false);
  const [streamingIndexLocal, setStreamingIndexLocal] = useState(0);
  const [draftContent, setDraftContent] = useState('');
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [deletingEpisodeId, setDeletingEpisodeId] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [extractingSubjects, setExtractingSubjects] = useState(false);
  const [chatModelOptions, setChatModelOptions] = useState([]);
  const [selectedChatModel, setSelectedChatModel] = useState('');
  const [splitPreviewOpen, setSplitPreviewOpen] = useState(false);
  const [splitPreviewItems, setSplitPreviewItems] = useState([]);
  const [splitPreviewSource, setSplitPreviewSource] = useState('rule');
  const [splitPreviewLoading, setSplitPreviewLoading] = useState(false);
  const [finalizingScript, setFinalizingScript] = useState(false);

  const renderedContentRef = useRef(null);
  const editorContentRef = useRef(null);
  const streamAbortRef = useRef(null);
  const activeStreamEpisodeRef = useRef(null);
  const activeStreamContentRef = useRef('');

  const episodes = episodesProp !== undefined ? episodesProp : episodesLocal;
  const selectedEpisodeId = selectedEpisodeIdProp !== undefined ? selectedEpisodeIdProp : selectedEpisodeIdLocal;
  const phase = phaseProp !== undefined ? phaseProp : phaseLocal;
  const hasStarted = hasStartedProp !== undefined ? hasStartedProp : hasStartedLocal;
  const streamingIndex = streamingIndexProp !== undefined ? streamingIndexProp : streamingIndexLocal;

  const setEpisodes = onEpisodesChange || setEpisodesLocal;
  const setSelectedEpisodeId = onSelectedEpisodeIdChange || setSelectedEpisodeIdLocal;
  const setPhase = onPhaseChange || setPhaseLocal;
  const setHasStarted = onHasStartedChange || setHasStartedLocal;
  const setStreamingIndex = onStreamingIndexChange || setStreamingIndexLocal;

  const selectedEpisode = useMemo(
    () => episodes.find((episode) => episode.id === selectedEpisodeId) || episodes[0] || null,
    [episodes, selectedEpisodeId],
  );

  const scriptContent = selectedEpisode?.content || '';
  const visibleContent = phase === 'edit' ? draftContent : scriptContent;
  const episodeItems = useMemo(() => createEpisodeListItems(episodes), [episodes]);
  const selectedEpisodeIndex = selectedEpisode
    ? Math.max(episodes.findIndex((episode) => episode.id === selectedEpisode.id), 0)
    : 0;

  useEffect(() => {
    ensureScrollbarStyle();
    ensureEditorStyle();
    ensureThinkingStyle();
  }, []);

  useEffect(() => () => {
    streamAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (phase !== 'edit') {
      setDraftContent(scriptContent);
    }
  }, [scriptContent, selectedEpisode?.id, phase]);

  useEffect(() => {
    if (!episodes.length) {
      setSelectedEpisodeId(null);
      setHasStarted(false);
      if (phase !== 'thinking' && phase !== 'streaming') {
        setPhase('initial');
      }
      return;
    }

    setHasStarted(true);

    if (!selectedEpisodeId || !episodes.some((episode) => episode.id === selectedEpisodeId)) {
      setSelectedEpisodeId(episodes[0].id);
    }

    if (phase === 'initial') {
      setPhase('view');
    }
  }, [episodes, selectedEpisodeId, phase, setHasStarted, setPhase, setSelectedEpisodeId]);

  const loadEpisodes = useCallback(async () => {
    if (!projectId) return;

    setLoadingEpisodes(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const list = await apiGetEpisodes(projectId);
      setEpisodes(list);
      setStreamingIndex(0);
    } catch (error) {
      console.error('加载分集失败', error);
      setEpisodes([]);
      setSelectedEpisodeId(null);
      setHasStarted(false);
      setPhase('initial');
      setErrorMessage(error.message || '加载分集失败');
    } finally {
      setLoadingEpisodes(false);
    }
  }, [projectId, setEpisodes, setHasStarted, setPhase, setSelectedEpisodeId, setStreamingIndex]);

  useEffect(() => {
    loadEpisodes();
  }, [loadEpisodes]);

  useEffect(() => {
    let cancelled = false;

    if (!projectId) {
      setChatModelOptions([]);
      setSelectedChatModel('');
      return undefined;
    }

    apiGetModels('chat')
      .then((list) => {
        if (cancelled) return;
        setChatModelOptions(list);
        setSelectedChatModel((current) => {
          if (list.some((option) => getModelOptionValue(option) === current)) {
            return current;
          }
          return getModelOptionValue(list[0]) || '';
        });
      })
      .catch(() => {
        if (cancelled) return;
        setChatModelOptions([]);
        setSelectedChatModel('');
      });

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const updateEpisodes = useCallback((updater) => {
    setEpisodes((previousEpisodes) => {
      const safePreviousEpisodes = Array.isArray(previousEpisodes) ? previousEpisodes : [];
      return typeof updater === 'function' ? updater(safePreviousEpisodes) : updater;
    });
  }, [setEpisodes]);

  const handleStopGenerating = useCallback(() => {
    streamAbortRef.current?.abort();
  }, []);

  const applyEpisodeList = useCallback((nextEpisodes, targetEpisodeNumber = null) => {
    const safeEpisodes = Array.isArray(nextEpisodes) ? nextEpisodes : [];
    updateEpisodes(safeEpisodes);

    const targetEpisode = targetEpisodeNumber
      ? safeEpisodes.find((episode) => episode.episodeNumber === targetEpisodeNumber)
      : safeEpisodes[0] || null;

    setSelectedEpisodeId(targetEpisode?.id || null);
    setDraftContent(targetEpisode?.content || '');
    setStreamingIndex(targetEpisode?.content?.length || 0);
    setHasStarted(Boolean(targetEpisode));
    setPhase(targetEpisode ? 'view' : 'initial');
  }, [
    setHasStarted,
    setPhase,
    setSelectedEpisodeId,
    setStreamingIndex,
    updateEpisodes,
  ]);

  const handleSend = useCallback(async (text, files, model) => {
    const prompt = text.trim();
    if (!projectId || (!prompt && files.length === 0)) return;

    setErrorMessage('');
    setStatusMessage('');
    setHasStarted(true);
    setDraftContent('');

    try {
      let targetEpisode = selectedEpisode;
      const shouldCreateEpisode = !selectedEpisode || Boolean(selectedEpisode.content?.trim());

      if (shouldCreateEpisode) {
        targetEpisode = await apiCreateEpisode(
          projectId,
          {
            episodeNumber: getNextEpisodeNumber(episodes),
          },
          episodes,
        );
        updateEpisodes((previousEpisodes) => upsertEpisode(previousEpisodes, targetEpisode));
      }

      setSelectedEpisodeId(targetEpisode.id);

      if (files.length > 0 && !prompt) {
        const uploadedEpisode = await apiUploadEpisodeScript(projectId, targetEpisode.id, files[0]);
        updateEpisodes((previousEpisodes) => upsertEpisode(previousEpisodes, uploadedEpisode));
        setSelectedEpisodeId(uploadedEpisode.id);
        setStreamingIndex(uploadedEpisode.content.length);
        setPhase('view');
        return;
      }

      if (!prompt) {
        setPhase('view');
        return;
      }

      streamAbortRef.current?.abort();
      streamAbortRef.current = new AbortController();
      activeStreamEpisodeRef.current = targetEpisode;
      activeStreamContentRef.current = '';

      setStreamingIndex(0);
      setPhase('thinking');
      updateEpisodes((previousEpisodes) => upsertEpisode(previousEpisodes, {
        ...targetEpisode,
        content: '',
        status: 'draft',
      }));

      let hasStreamStarted = false;
      const streamedContent = await apiGenerateEpisodeScriptStream(projectId, targetEpisode.id, {
        prompt,
        model: model || selectedChatModel || undefined,
        signal: streamAbortRef.current.signal,
        onChunk: (_chunk, fullContent) => {
          if (!hasStreamStarted) {
            hasStreamStarted = true;
            setPhase('streaming');
          }

          updateEpisodes((previousEpisodes) => upsertEpisode(previousEpisodes, {
            ...targetEpisode,
            content: fullContent,
            status: 'draft',
          }));
          activeStreamContentRef.current = fullContent;
        },
      });

      const persistedEpisode = await apiUpdateEpisode(projectId, targetEpisode.id, {
        content: streamedContent,
        status: 'scripted',
      });

      updateEpisodes((previousEpisodes) => upsertEpisode(previousEpisodes, persistedEpisode));
      setSelectedEpisodeId(persistedEpisode.id);
      setDraftContent(persistedEpisode.content);
      setStreamingIndex(persistedEpisode.content.length);
      setPhase('view');
    } catch (error) {
      if (error?.name === 'AbortError') {
        const activeEpisode = activeStreamEpisodeRef.current;
        const partialContent = activeStreamContentRef.current;

        if (activeEpisode?.id && partialContent) {
          try {
            const draftEpisode = await apiUpdateEpisode(projectId, activeEpisode.id, {
              content: partialContent,
              status: 'draft',
            });
            updateEpisodes((previousEpisodes) => upsertEpisode(previousEpisodes, draftEpisode));
            setSelectedEpisodeId(draftEpisode.id);
            setDraftContent(draftEpisode.content);
            setStreamingIndex(draftEpisode.content.length);
          } catch (persistError) {
            console.error('保存中断剧本草稿失败', persistError);
          }
        }

        setPhase('view');
        return;
      }

      console.error('处理剧本失败', error);
      setErrorMessage(error.message || '处理剧本失败');
      setPhase(episodes.length ? 'view' : 'initial');
    } finally {
      streamAbortRef.current = null;
      activeStreamEpisodeRef.current = null;
      activeStreamContentRef.current = '';
    }
  }, [
    episodes,
    projectId,
    selectedEpisode,
    setHasStarted,
    setPhase,
    setSelectedEpisodeId,
    setStreamingIndex,
    selectedChatModel,
    updateEpisodes,
  ]);

  const handleEdit = useCallback(() => {
    if (!selectedEpisode) return;
    setDraftContent(selectedEpisode.content || '');
    setErrorMessage('');
    setStatusMessage('');
    setPhase('edit');
  }, [selectedEpisode, setPhase]);

  const handleSave = useCallback(async () => {
    if (!projectId || !selectedEpisode) return;

    try {
      setErrorMessage('');
      setStatusMessage('');
      setSplitPreviewLoading(true);

      const updatedEpisode = await apiUpdateEpisode(projectId, selectedEpisode.id, {
        content: draftContent,
        status: 'scripted',
      });
      updateEpisodes((previousEpisodes) => upsertEpisode(previousEpisodes, updatedEpisode));
      setDraftContent(updatedEpisode.content);
      setSelectedEpisodeId(updatedEpisode.id);
      setPhase('view');

      await apiUpdateProjectScript(projectId, {
        content: draftContent,
      });

      const preview = await apiPreviewProjectScriptSplit(projectId, {
        splitMode: 'rule_first',
      });
      if (!preview.items.length) {
        throw new Error('未识别到可用的分集拆分结果');
      }
      setSplitPreviewItems(preview.items);
      setSplitPreviewSource(preview.splitSource);
      setSplitPreviewOpen(true);
      setStatusMessage(`整稿已保存，已生成 ${preview.items.length} 集拆分预览，请确认是否覆盖正式分集。`);
    } catch (error) {
      console.error('保存剧本失败', error);
      setErrorMessage(error.message || '保存剧本失败');
      setStatusMessage('');
    } finally {
      setSplitPreviewLoading(false);
    }
  }, [draftContent, projectId, selectedEpisode, setPhase, setSelectedEpisodeId, updateEpisodes]);

  const handleCancelEdit = useCallback(() => {
    setDraftContent(selectedEpisode?.content || '');
    setStatusMessage('');
    setPhase(selectedEpisode ? 'view' : 'initial');
  }, [selectedEpisode, setPhase]);

  const handleCancelSplitPreview = useCallback(() => {
    if (finalizingScript) return;
    setSplitPreviewOpen(false);
    setStatusMessage('整稿已保存，已取消覆盖正式分集。');
  }, [finalizingScript]);

  const handleConfirmSplitPreview = useCallback(async () => {
    if (!projectId) return;

    setFinalizingScript(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const finalized = await apiFinalizeProjectScript(projectId, {
        splitMode: 'rule_first',
        autoExtractSubjects: true,
      });
      const nextEpisodes = await apiGetEpisodes(projectId);
      applyEpisodeList(nextEpisodes, finalized.selectedEpisodeNumber);
      setSplitPreviewOpen(false);
      setSplitPreviewItems([]);
      setSplitPreviewSource(finalized.splitSource);

      if (finalized.failedEpisodeNumbers.length > 0) {
        setStatusMessage(
          `分集已覆盖并完成部分主体提取，失败集数：${finalized.failedEpisodeNumbers.map((item) => `第${item}集`).join('、')}。`,
        );
      } else {
        setStatusMessage(
          `已覆盖为 ${finalized.createdCount} 个正式分集，并完成 ${finalized.extractedEpisodeCount} 集主体提取。`,
        );
      }
    } catch (error) {
      console.error('应用分集拆分失败', error);
      setErrorMessage(error.message || '应用分集拆分失败');
    } finally {
      setFinalizingScript(false);
    }
  }, [applyEpisodeList, projectId]);

  const handleExtractSubject = useCallback(async () => {
    if (!projectId || !selectedEpisode?.id || !scriptContent.trim()) return;

    setErrorMessage('');
    setStatusMessage('');
    setExtractingSubjects(true);

    try {
      let latestEpisode = selectedEpisode;
      const shouldSaveDraft = phase === 'edit' && draftContent !== scriptContent;

      if (shouldSaveDraft) {
        latestEpisode = await apiUpdateEpisode(projectId, selectedEpisode.id, {
          content: draftContent,
          status: 'scripted',
        });
        updateEpisodes((previousEpisodes) => upsertEpisode(previousEpisodes, latestEpisode));
        setDraftContent(latestEpisode.content);
      }

      await apiExtractSubjects(projectId, latestEpisode.id);

      const extractedEpisode = await apiUpdateEpisode(projectId, latestEpisode.id, {
        status: 'extracted',
      });
      updateEpisodes((previousEpisodes) => upsertEpisode(previousEpisodes, extractedEpisode));
      setSelectedEpisodeId(extractedEpisode.id);
      setDraftContent(extractedEpisode.content);
      setPhase('view');
      onGoToSubject?.('char');
    } catch (error) {
      console.error('提取主体失败', error);
      setErrorMessage(error.message || '提取主体失败');
    } finally {
      setExtractingSubjects(false);
    }
  }, [
    draftContent,
    onGoToSubject,
    phase,
    projectId,
    scriptContent,
    selectedEpisode,
    setPhase,
    setSelectedEpisodeId,
    updateEpisodes,
  ]);

  const handleSelectEpisode = useCallback((index) => {
    const nextEpisode = episodes[index];
    if (!nextEpisode) return;

    setSelectedEpisodeId(nextEpisode.id);
    setDraftContent(nextEpisode.content || '');
    setStreamingIndex(0);
    setErrorMessage('');
    setStatusMessage('');

    if (phase === 'edit') {
      setPhase('view');
    }
  }, [episodes, phase, setPhase, setSelectedEpisodeId, setStreamingIndex]);

  const handleDeleteEpisode = useCallback(async (episodeId) => {
    if (!projectId || !episodeId) return;

    const targetEpisodeIndex = episodes.findIndex((episode) => episode.id === episodeId);
    const targetEpisode = targetEpisodeIndex >= 0 ? episodes[targetEpisodeIndex] : null;
    if (!targetEpisode) return;

    const confirmed = window.confirm(`确认删除 ${targetEpisode.title} 吗？此操作不可恢复。`);
    if (!confirmed) return;

    setErrorMessage('');
    setStatusMessage('');
    setDeletingEpisodeId(episodeId);

    try {
      await apiDeleteEpisode(projectId, episodeId);

      const remainingEpisodes = episodes.filter((episode) => episode.id !== episodeId);
      updateEpisodes(remainingEpisodes);

      if (selectedEpisodeId === episodeId) {
        const fallbackEpisode =
          remainingEpisodes[Math.max(targetEpisodeIndex - 1, 0)] ||
          remainingEpisodes[0] ||
          null;

        setSelectedEpisodeId(fallbackEpisode?.id || null);
        setDraftContent(fallbackEpisode?.content || '');
        setStreamingIndex(0);
        setPhase(fallbackEpisode ? 'view' : 'initial');
        setHasStarted(Boolean(fallbackEpisode));
      }
    } catch (error) {
      console.error('删除分集失败', error);
      setErrorMessage(error.message || '删除分集失败');
    } finally {
      setDeletingEpisodeId('');
    }
  }, [
    episodes,
    projectId,
    selectedEpisodeId,
    setHasStarted,
    setPhase,
    setSelectedEpisodeId,
    setStreamingIndex,
    updateEpisodes,
  ]);

  return (
    <div
      style={{
        display: 'flex',
        minHeight: 0,
        flex: 1,
        alignItems: 'stretch',
        gap: '24px',
        alignSelf: 'stretch',
        borderRadius: '16px',
        paddingTop: '16px',
        paddingBottom: '16px',
        paddingLeft: '24px',
        paddingRight: '24px',
        background: '#161616',
        border: '1px solid #FFFFFF14',
        overflow: 'hidden',
      }}
    >
      {!hasStarted ? (
        <ScriptEmptyState
          onSend={handleSend}
          modelOptions={chatModelOptions}
          selectedModel={selectedChatModel}
          onSelectedModelChange={setSelectedChatModel}
        />
      ) : (
        <div style={{ display: 'flex', minHeight: 0, flex: 1, alignItems: 'stretch', gap: '24px', alignSelf: 'stretch' }}>
          <EpisodeList
            outline={episodeItems}
            selectedIndex={selectedEpisodeIndex}
            onSelect={handleSelectEpisode}
            onDelete={handleDeleteEpisode}
            deletingEpisodeId={deletingEpisodeId}
            deleteDisabled={loadingEpisodes || extractingSubjects || phase === 'thinking' || phase === 'streaming' || Boolean(deletingEpisodeId)}
            loading={loadingEpisodes}
          />

          <div style={{ display: 'flex', minHeight: 0, flex: 1, flexDirection: 'column', alignItems: 'stretch', justifyContent: 'space-between', gap: '24px', alignSelf: 'stretch', overflow: 'hidden' }}>
            <div style={{ display: 'flex', flex: 1, minHeight: 0, justifyContent: 'center', alignItems: 'stretch', overflow: 'hidden' }}>
              <div style={{ display: 'flex', width: '80%', maxWidth: '80%', minWidth: '0px', minHeight: 0, flexDirection: 'column', alignSelf: 'stretch' }}>
                <ScriptPanel
                  phase={phase}
                  scriptContent={scriptContent}
                  draftContent={draftContent}
                  onDraftChange={setDraftContent}
                  onEdit={handleEdit}
                  onSave={handleSave}
                  onCancelEdit={handleCancelEdit}
                  onGoToSubject={onGoToSubject}
                  onExtractSubject={handleExtractSubject}
                  extractingSubjects={extractingSubjects}
                  savingScript={splitPreviewLoading || finalizingScript}
                  onStreamingDone={() => {}}
                  onActiveIndexChange={() => {}}
                  streamingIndex={streamingIndex}
                  onStreamingIndexChange={setStreamingIndex}
                  renderedContentRef={renderedContentRef}
                  editorContentRef={editorContentRef}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignSelf: 'stretch', paddingTop: '8px', overflow: 'visible', flexShrink: 0, gap: '8px' }}>
              {errorMessage ? (
                <div style={{ alignSelf: 'center', fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FF8F8F' }}>
                  {errorMessage}
                </div>
              ) : statusMessage ? (
                <div style={{ alignSelf: 'center', fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#8FDFFF' }}>
                  {statusMessage}
                </div>
              ) : null}
              <div style={{ display: 'flex', justifyContent: 'center', alignSelf: 'stretch' }}>
                <InputCard
                  onSend={handleSend}
                  width="min(700px, 100%)"
                  isGenerating={phase === 'thinking' || phase === 'streaming'}
                  onStop={handleStopGenerating}
                  modelOptions={chatModelOptions}
                  selectedModel={selectedChatModel}
                  onSelectedModelChange={setSelectedChatModel}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      <SplitPreviewDialog
        open={splitPreviewOpen}
        items={splitPreviewItems}
        splitSource={splitPreviewSource}
        finalizing={finalizingScript}
        onCancel={handleCancelSplitPreview}
        onConfirm={handleConfirmSplitPreview}
      />
    </div>
  );
}

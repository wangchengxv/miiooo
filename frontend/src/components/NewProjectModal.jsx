import { useEffect, useRef, useState } from 'react';
import suspenseAnime2dCover from '../assets/style-suspense-anime-2d.png';
import { apiCreateVisualStyle, apiGetVisualStyleOptions } from '../api/visualStyle';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

const CUSTOM_STYLE_CREATE_VALUE = '__create_custom_style__';
const CUSTOM_STYLE_CREATE_CARD = {
  id: CUSTOM_STYLE_CREATE_VALUE,
  value: CUSTOM_STYLE_CREATE_VALUE,
  label: '自定义',
  isCreateCard: true,
};

const PRIMARY_BTN_GRADIENT =
  'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 30%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF14, #FFFFFF14)';

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <path d="M2.667 2.667L13.333 13.333" stroke="#FFFFFF66" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M2.667 13.333L13.333 2.667" stroke="#FFFFFF66" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="3" width="18" height="18" rx="3" stroke="#FFFFFF33" strokeWidth="1.5" />
      <circle cx="8.5" cy="8.5" r="1.5" stroke="#FFFFFF33" strokeWidth="1.5" />
      <path d="M3 15l5-5 4 4 3-3 6 6" stroke="#FFFFFF33" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <line x1="10" y1="4" x2="10" y2="16" stroke="#FFFFFF33" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="4" y1="10" x2="16" y2="10" stroke="#FFFFFF33" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

const STYLE_PLACEHOLDER_BG = {
  realistic: 'linear-gradient(135deg, #3a3a3a 0%, #1a1a1a 100%)',
  anime:     'linear-gradient(135deg, #2d3a4a 0%, #1a2030 100%)',
  ink:       'linear-gradient(135deg, #252525 0%, #111111 100%)',
  cyber:     'linear-gradient(135deg, #1a1a2e 0%, #0d0d1a 100%)',
  retro:     'linear-gradient(135deg, #2e2416 0%, #1a1208 100%)',
};

const STYLE_PLACEHOLDER_IMAGE = {
  'suspense-anime-2d': suspenseAnime2dCover,
};

function hexToRgb(color) {
  if (!color || typeof color !== 'string') return null;
  const normalized = color.trim().replace('#', '');
  const value = normalized.length === 3
    ? normalized.split('').map((char) => `${char}${char}`).join('')
    : normalized;
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return null;
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function hashString(value) {
  return Array.from(String(value || '')).reduce((acc, char) => ((acc << 5) - acc + char.charCodeAt(0)) | 0, 0);
}

function buildStylePlaceholderBg(item) {
  const colorRgb = hexToRgb(item?.color);
  if (colorRgb) {
    return `linear-gradient(135deg, rgba(${colorRgb.r}, ${colorRgb.g}, ${colorRgb.b}, 0.34) 0%, rgba(${colorRgb.r}, ${colorRgb.g}, ${colorRgb.b}, 0.12) 100%), linear-gradient(135deg, #1A1A1A 0%, #111111 100%)`;
  }

  if (STYLE_PLACEHOLDER_BG[item?.value]) {
    return STYLE_PLACEHOLDER_BG[item.value];
  }

  const seed = Math.abs(hashString(item?.value || item?.label));
  const hueA = seed % 360;
  const hueB = (hueA + 36) % 360;
  return `linear-gradient(135deg, hsl(${hueA} 28% 24%) 0%, hsl(${hueB} 32% 12%) 100%)`;
}

function chunkStyles(items, size = 3) {
  const rows = [];
  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size));
  }
  return rows;
}

function StyleCard({ item, selected, customDesc, onClick }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const isCreateCard = item.isCreateCard;
  const hasPromptPreview = item.isCustom && !isCreateCard && item.prompt;
  const placeholderBg = buildStylePlaceholderBg(item);
  const coverImg = item.coverImg || STYLE_PLACEHOLDER_IMAGE[item.value];

  const hasCustomContent = isCreateCard && customDesc;
  const showSolidBorder = !isCreateCard || hasCustomContent;

  let borderColor;
  if (selected) borderColor = '#2DC3E1';
  else if (!showSolidBorder) borderColor = 'transparent';
  else if (hovered) borderColor = '#FFFFFF33';
  else borderColor = '#FFFFFF14';

  const labelColor = selected ? 'text-text-accent' : isCreateCard && !customDesc ? 'text-text-disabled' : 'text-text-secondary';

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      className="flex flex-col items-center gap-[6px] flex-1 bg-transparent border-0 p-0 cursor-pointer"
      style={{
        transform: pressed ? 'scale(0.96)' : hovered && !selected ? 'scale(1.02)' : 'scale(1)',
        transition: 'transform 150ms cubic-bezier(0.34,1.56,0.64,1)',
      }}
    >
      <div
        className="w-full h-[88px] rounded-md overflow-hidden relative shrink-0"
        style={{
          border: `1.5px solid ${borderColor}`,
          transition: 'border-color 150ms ease',
          boxShadow: selected ? '0 0 8px rgba(45,195,225,0.25)' : hovered ? '0 0 6px rgba(255,255,255,0.06)' : 'none',
        }}
      >
        {isCreateCard ? (
          customDesc ? (
            <div className="absolute inset-0 bg-input-bg-normal flex items-center justify-center p-[8px]">
              <span className="text-text-secondary text-font-size-12 text-center line-clamp-3" style={{ fontFamily: FONT }}>
                {customDesc}
              </span>
            </div>
          ) : (
            <div className="absolute inset-0 bg-input-bg-normal flex items-center justify-center" style={{ border: '1px dashed #FFFFFF33' }}>
              <PlusIcon />
            </div>
          )
        ) : hasPromptPreview ? (
          <div className="absolute inset-0 bg-input-bg-normal flex items-center justify-center p-[8px]">
            <span className="text-text-secondary text-font-size-12 text-center line-clamp-3" style={{ fontFamily: FONT }}>
              {item.prompt}
            </span>
          </div>
        ) : coverImg ? (
          <img src={coverImg} alt={item.label} className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0" style={{ background: placeholderBg }} />
        )}

        {hovered && !selected && !isCreateCard && !hasPromptPreview && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'rgba(255,255,255,0.06)', transition: 'opacity 150ms ease' }}
          />
        )}
      </div>
      <span className={`text-font-size-12 ${labelColor}`} style={{ fontFamily: FONT }}>
        {item.label}
      </span>
    </button>
  );
}

function CustomStyleModal({ open, onClose, onConfirm, initialDesc = '', saving = false, errorMessage = '' }) {
  const [styleDesc, setStyleDesc] = useState(initialDesc);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (open) {
      setStyleDesc(initialDesc);
    }
  }, [initialDesc, open]);

  if (!open) return null;

  const handleConfirm = async () => {
    const shouldClose = await onConfirm(styleDesc);
    if (shouldClose !== false) {
      onClose();
    }
  };

  const handleClose = () => {
    setStyleDesc(initialDesc);
    onClose();
  };

  const borderClass = focused
    ? 'border-input-border-focus'
    : hovered
    ? 'border-input-border-hover'
    : 'border-input-border-normal';
  const glowStyle = focused
    ? { boxShadow: '0px 0px 10px var(--color-glow)', mixBlendMode: 'lighten' }
    : {};

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-surface-overlay backdrop-blur-[20px]"
      onClick={handleClose}
    >
      <div
        className="w-[400px] flex flex-col rounded-large bg-surface-modal overflow-hidden [font-synthesis:none] antialiased"
        style={{ boxShadow: '0px 24px 64px rgba(0,0,0,0.6)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-[24px] py-[16px] bg-surface-modal shrink-0">
          <span className="text-text-primary text-font-size-16 font-font-weight-medium" style={{ fontFamily: FONT_MEDIUM }}>
            自定义风格
          </span>
          <button type="button" onClick={handleClose} className="cursor-pointer bg-transparent border-0 p-0">
            <CloseIcon />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-[8px] px-[24px] py-[8px] bg-surface-modal">
          <div className="flex items-center justify-between">
            <span className="text-text-secondary text-font-size-14" style={{ fontFamily: FONT }}>
              风格描述
            </span>
            <span className="text-text-disabled text-font-size-12" style={{ fontFamily: FONT }}>
              {styleDesc.length}/300
            </span>
          </div>
          <textarea
            value={styleDesc}
            placeholder="描述你想要的视觉风格，例如：赛博朋克风格，霓虹灯光，雨夜街道…"
            maxLength={300}
            disabled={saving}
            onChange={(e) => setStyleDesc(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={`h-[120px] w-full px-[12px] py-[9px] rounded-medium resize-none bg-input-bg-normal border border-solid ${borderClass} [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 text-font-size-14 text-input-text-content placeholder:text-input-text-hint antialiased transition-[border-color] duration-150`}
            style={{ fontFamily: FONT, ...glowStyle }}
          />
          {errorMessage && (
            <span className="text-status-wrong text-font-size-12" style={{ fontFamily: FONT }}>
              {errorMessage}
            </span>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-[12px] px-[24px] py-[16px] bg-surface-modal rounded-b-large">
          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="flex items-center h-9 shrink-0 rounded-medium px-[20px] bg-btn-primary-bg-normal border border-btn-primary-border [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 [box-shadow:var(--color-shadow)_3px_3px_8px] hover:bg-btn-primary-bg-hover active:bg-btn-primary-bg-active cursor-pointer"
          >
            <span className="text-btn-primary-text text-font-size-14" style={{ fontFamily: FONT }}>取消</span>
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={saving}
            className="flex flex-col h-9 shrink-0 rounded-medium p-px [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 [box-shadow:var(--color-shadow)_3px_3px_8px] cursor-pointer"
            style={{ backgroundImage: PRIMARY_BTN_GRADIENT }}
          >
            <div className="flex items-center grow shrink basis-[0%] rounded-[7px] px-[20px] gap-[4px] bg-btn-primary-bg-normal hover:bg-btn-primary-bg-hover active:bg-btn-primary-bg-active">
              <span className="text-text-primary text-font-size-14" style={{ fontFamily: FONT }}>{saving ? '保存中...' : '确定'}</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function NewProjectModal({ open, onClose, onConfirm }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [ratio, setRatio] = useState('');
  const [style, setStyle] = useState('');
  const [customStyleDesc, setCustomStyleDesc] = useState('');
  const [customStyleOpen, setCustomStyleOpen] = useState(false);
  const [styleOptions, setStyleOptions] = useState([]);
  const [stylesLoading, setStylesLoading] = useState(false);
  const [stylesError, setStylesError] = useState('');
  const [customStyleSaving, setCustomStyleSaving] = useState(false);
  const [customStyleError, setCustomStyleError] = useState('');
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState(null);
  const [nameFocused, setNameFocused] = useState(false);
  const [nameHovered, setNameHovered] = useState(false);
  const [descFocused, setDescFocused] = useState(false);
  const [descHovered, setDescHovered] = useState(false);
  const [coverHovered, setCoverHovered] = useState(false);
  const [coverPressed, setCoverPressed] = useState(false);
  const [nameError, setNameError] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;

    const loadVisualStyles = async () => {
      setStylesLoading(true);
      setStylesError('');
      try {
        const options = await apiGetVisualStyleOptions();
        if (!cancelled) {
          setStyleOptions(options);
        }
      } catch (error) {
        if (!cancelled) {
          setStyleOptions([]);
          setStylesError(error?.message || '加载视觉风格失败');
        }
      } finally {
        if (!cancelled) {
          setStylesLoading(false);
        }
      }
    };

    loadVisualStyles();

    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const handleCoverChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleConfirm = () => {
    if (!name.trim()) {
      setNameError(true);
      return;
    }
    onConfirm?.({ name: name.trim(), desc, ratio, style, customStyleDesc, coverFile });
    handleClose();
  };

  const handleClose = () => {
    setName('');
    setDesc('');
    setRatio('');
    setStyle('');
    setCustomStyleDesc('');
    setCustomStyleError('');
    setCoverFile(null);
    setCoverPreview(null);
    setNameError(false);
    onClose?.();
  };

  const handleStyleClick = (s) => {
    if (s.isCreateCard) {
      setCustomStyleError('');
      setCustomStyleOpen(true);
    } else {
      setStyle(s.value);
      if (!s.isCustom) {
        setCustomStyleDesc('');
      }
    }
  };

  const nameBorderClass = nameError
    ? 'border-input-border-wrong'
    : nameFocused
    ? 'border-input-border-focus'
    : nameHovered
    ? 'border-input-border-hover'
    : 'border-input-border-normal';

  const nameGlowStyle = nameFocused && !nameError
    ? { boxShadow: '0px 0px 10px var(--color-glow)', mixBlendMode: 'lighten' }
    : {};

  const descBorderClass = descFocused
    ? 'border-input-border-focus'
    : descHovered
    ? 'border-input-border-hover'
    : 'border-input-border-normal';

  const descGlowStyle = descFocused
    ? { boxShadow: '0px 0px 10px var(--color-glow)', mixBlendMode: 'lighten' }
    : {};

  const styleRows = chunkStyles([...styleOptions, CUSTOM_STYLE_CREATE_CARD], 3);

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-surface-overlay backdrop-blur-[20px]"
        onClick={handleClose}
      >
        <div
          className="w-[400px] h-[600px] flex flex-col rounded-large bg-surface-modal overflow-hidden relative [font-synthesis:none] antialiased"
          style={{ boxShadow: '0px 24px 64px rgba(0,0,0,0.6)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-[24px] py-[20px] bg-surface-modal shrink-0">
            <span className="text-text-primary text-font-size-16 font-font-weight-medium" style={{ fontFamily: FONT_MEDIUM }}>
              新建项目
            </span>
            <button type="button" onClick={handleClose} className="cursor-pointer bg-transparent border-0 p-0">
              <CloseIcon />
            </button>
          </div>

          {/* Body */}
          <div
            className="flex flex-col gap-[20px] px-[24px] py-[8px] bg-surface-modal overflow-y-auto flex-1"
            style={{ paddingBottom: '84px' }}
          >
            {/* 项目名称 */}
            <div className="flex flex-col gap-[8px]">
              <div className="flex items-center gap-[4px]">
                <span className="text-text-secondary text-font-size-14" style={{ fontFamily: FONT }}>项目名称</span>
                <span className="text-text-accent text-font-size-14" style={{ fontFamily: FONT }}>*</span>
              </div>
              <input
                type="text"
                value={name}
                placeholder="请输入项目名称"
                maxLength={50}
                onChange={(e) => { setName(e.target.value); if (e.target.value.trim()) setNameError(false); }}
                onFocus={() => setNameFocused(true)}
                onBlur={() => setNameFocused(false)}
                onMouseEnter={() => setNameHovered(true)}
                onMouseLeave={() => setNameHovered(false)}
                className={`h-[36px] w-full px-[12px] rounded-medium bg-input-bg-normal border border-solid ${nameBorderClass} [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 text-font-size-14 text-input-text-content placeholder:text-input-text-hint antialiased transition-[border-color] duration-150`}
                style={{ fontFamily: FONT, ...nameGlowStyle }}
              />
              {nameError && (
                <span className="text-status-wrong text-font-size-12 px-[12px]" style={{ fontFamily: FONT }}>
                  项目名称不能为空
                </span>
              )}
            </div>

            {/* 项目描述 */}
            <div className="flex flex-col gap-[8px]">
              <div className="flex items-center gap-[4px]">
                <span className="text-text-secondary text-font-size-14" style={{ fontFamily: FONT }}>项目描述</span>
                <span className="text-text-disabled text-font-size-12" style={{ fontFamily: FONT }}>选填</span>
              </div>
              <textarea
                value={desc}
                placeholder="简单描述一下这个项目…"
                maxLength={200}
                onChange={(e) => setDesc(e.target.value)}
                onFocus={() => setDescFocused(true)}
                onBlur={() => setDescFocused(false)}
                onMouseEnter={() => setDescHovered(true)}
                onMouseLeave={() => setDescHovered(false)}
                className={`h-[72px] w-full px-[12px] py-[9px] rounded-medium resize-none bg-input-bg-normal border border-solid ${descBorderClass} [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 text-font-size-14 text-input-text-content placeholder:text-input-text-hint antialiased transition-[border-color] duration-150`}
                style={{ fontFamily: FONT, ...descGlowStyle }}
              />
            </div>

            {/* 选择画面比例 */}
            <div className="[font-synthesis:none] flex flex-col gap-[8px] antialiased">
              <div className="inline-block font-['AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif] text-[#FFFFFF99] text-[14px] leading-[18px]">
                选择画面比例
              </div>
              <div className="flex gap-[24px] self-stretch items-center">
                {/* 16:9 */}
                <button
                  type="button"
                  onClick={() => setRatio('16:9')}
                  className="flex items-start gap-[8px] p-0 bg-transparent border-0 cursor-pointer"
                >
                  <div className="shrink-0 relative w-[16px] h-[16px]">
                    <div className={`rounded-[50%] border border-solid [outline:1px_solid_#00000080] w-[16px] h-[16px] ${ratio === '16:9' ? 'bg-[#2DC3E1] border-[#FFFFFF33]' : 'bg-[#090909] border-[#FFFFFF33]'}`} />
                    {ratio === '16:9' && (
                      <div className="absolute left-[50%] top-[50%] rounded-[50%] bg-[#0A0A0A] w-[6px] h-[6px]" style={{ translate: '-50% -50%' }} />
                    )}
                  </div>
                  <div className={`inline-block h-fit font-['AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif] text-[14px] leading-[18px] ${ratio === '16:9' ? 'text-white' : 'text-[#FFFFFF99]'}`}>
                    16:9
                  </div>
                  <div className="ml-auto w-[28px] h-[18px] rounded-[3px] shrink-0 [border-width:1.5px] border-solid border-[#FFFFFF33]" />
                </button>
                {/* 9:16 */}
                <button
                  type="button"
                  onClick={() => setRatio('9:16')}
                  className="flex items-center gap-[8px] p-0 bg-transparent border-0 cursor-pointer"
                >
                  <div className="shrink-0 relative w-[16px] h-[16px]">
                    <div className={`rounded-[50%] border border-solid [outline:1px_solid_#00000080] w-[16px] h-[16px] ${ratio === '9:16' ? 'bg-[#2DC3E1] border-[#FFFFFF33]' : 'bg-[#090909] border-[#FFFFFF33]'}`} />
                    {ratio === '9:16' && (
                      <div className="absolute left-[50%] top-[50%] rounded-[50%] bg-[#0A0A0A] w-[6px] h-[6px]" style={{ translate: '-50% -50%' }} />
                    )}
                  </div>
                  <div className={`inline-block h-fit font-['AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif] text-[14px] leading-[18px] ${ratio === '9:16' ? 'text-white' : 'text-[#FFFFFF99]'}`}>
                    9:16
                  </div>
                  <div className="ml-auto w-[18px] h-[28px] rounded-[3px] shrink-0 [border-width:1.5px] border-solid border-[#FFFFFF33]" />
                </button>
              </div>
            </div>

            {/* 视觉风格 */}
            <div className="flex flex-col gap-[8px]">
              <span className="text-text-secondary text-font-size-14" style={{ fontFamily: FONT }}>视觉风格</span>
              {stylesLoading && (
                <span className="text-text-disabled text-font-size-12" style={{ fontFamily: FONT }}>
                  正在加载真实视觉风格...
                </span>
              )}
              {stylesError && (
                <span className="text-status-wrong text-font-size-12" style={{ fontFamily: FONT }}>
                  {stylesError}
                </span>
              )}
              <div className="flex flex-col gap-[8px]">
                {styleRows.map((row, ri) => (
                  <div key={ri} className="flex gap-[8px]">
                    {row.map((s) => (
                      <StyleCard
                        key={s.value}
                        item={s}
                        selected={style === s.value}
                        customDesc={s.isCreateCard ? customStyleDesc : ''}
                        onClick={() => handleStyleClick(s)}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* 项目封面 */}
            <div className="flex flex-col gap-[8px]">
              <div className="flex items-center gap-[4px]">
                <span className="text-text-secondary text-font-size-14" style={{ fontFamily: FONT }}>项目封面</span>
                <span className="text-text-disabled text-font-size-12" style={{ fontFamily: FONT }}>选填</span>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onMouseEnter={() => setCoverHovered(true)}
                onMouseLeave={() => { setCoverHovered(false); setCoverPressed(false); }}
                onMouseDown={() => setCoverPressed(true)}
                onMouseUp={() => setCoverPressed(false)}
                className="flex flex-col items-center justify-center gap-[8px] h-[96px] w-full rounded-medium bg-input-bg-normal border border-dashed cursor-pointer overflow-hidden transition-[border-color,transform] duration-150"
                style={{
                  borderColor: coverHovered ? '#FFFFFF33' : '#FFFFFF1A',
                  transform: coverPressed ? 'scale(0.98)' : 'scale(1)',
                }}
              >
                {coverPreview ? (
                  <img src={coverPreview} alt="封面预览" className="w-full h-full object-cover" />
                ) : (
                  <>
                    <UploadIcon />
                    <div className="flex flex-col items-center gap-[2px]">
                      <span className="text-text-secondary text-font-size-12" style={{ fontFamily: FONT }}>点击上传封面图片</span>
                      <span className="text-text-disabled text-font-size-12" style={{ fontFamily: FONT }}>支持 JPG、PNG，建议尺寸 16:9</span>
                    </div>
                  </>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png"
                className="hidden"
                onChange={handleCoverChange}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="absolute left-0 right-0 bottom-0 flex items-center justify-end gap-[12px] px-[24px] py-[16px] bg-surface-modal rounded-b-large">
            <button
              type="button"
              onClick={handleClose}
              className="flex items-center h-9 shrink-0 rounded-medium px-[20px] bg-btn-primary-bg-normal border border-btn-primary-border [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 [box-shadow:var(--color-shadow)_3px_3px_8px] hover:bg-btn-primary-bg-hover active:bg-btn-primary-bg-active cursor-pointer"
            >
              <span className="text-btn-primary-text text-font-size-14" style={{ fontFamily: FONT }}>取消</span>
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="flex flex-col h-9 shrink-0 rounded-medium p-px [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 [box-shadow:var(--color-shadow)_3px_3px_8px] cursor-pointer"
              style={{ backgroundImage: PRIMARY_BTN_GRADIENT }}
            >
              <div className="flex items-center grow shrink basis-[0%] rounded-[7px] px-[20px] gap-[4px] bg-btn-primary-bg-normal hover:bg-btn-primary-bg-hover active:bg-btn-primary-bg-active">
                <span className="text-text-primary text-font-size-14" style={{ fontFamily: FONT }}>确定</span>
              </div>
            </button>
          </div>
        </div>
      </div>

      <CustomStyleModal
        open={customStyleOpen}
        onClose={() => setCustomStyleOpen(false)}
        saving={customStyleSaving}
        errorMessage={customStyleError}
        onConfirm={async (desc) => {
          const prompt = desc.trim();
          if (!prompt) {
            setCustomStyleError('请输入自定义风格描述');
            return false;
          }

          setCustomStyleSaving(true);
          setCustomStyleError('');

          try {
            const createdStyle = await apiCreateVisualStyle({ prompt });
            setStyleOptions((prev) => [createdStyle, ...prev.filter((item) => item.value !== createdStyle.value)]);
            setCustomStyleDesc(prompt);
            setStyle(createdStyle.value);
            return true;
          } catch (error) {
            setCustomStyleError(error?.message || '创建自定义风格失败');
            return false;
          } finally {
            setCustomStyleSaving(false);
          }
        }}
        initialDesc={customStyleDesc}
      />
    </>
  );
}

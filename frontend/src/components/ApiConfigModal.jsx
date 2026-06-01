import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Toggle from './Toggle';
import FloatingToast from './FloatingToast';
import {
  apiCreateCustomProvider,
  apiDeleteCustomProvider,
  apiGetApiConfig,
  apiSaveApiConfig,
  apiTestConnection,
} from '../api/config';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const INSET_BORDER_CLASS = 'shadow-[inset_0px_0px_0px_1px_var(--color-white-8)]';
const BUTTON_SHADOW_CLASS = 'shadow-[3px_3px_8px_var(--color-black-40)]';
const ACCENT_BUTTON_GRADIENT =
  'linear-gradient(in oklab 107.50999999999999deg, oklab(84.6% -0.114 0.031 / 30%) 8.14%, oklab(84.6% -0.114 0.031 / 0%) 54.48%)';
const PRIMARY_BUTTON_GRADIENT =
  'linear-gradient(in oklab 148.76deg, oklab(94.7% -0.078 -0.022 / 30%) 3.64%, oklab(75.5% -0.102 -0.072 / 0%) 42.81%), linear-gradient(in oklab 180deg, #FFFFFF14, #FFFFFF14)';
const RECOMMENDATION_GRADIENT =
  'linear-gradient(in oklab 180deg, oklab(75.5% -0.102 -0.072 / 10%) 0%, oklab(23.4% -0.001 -.0004) 100%)';
const ONELINK_GUIDE_URL = 'https://gcn0je6sgrhe.feishu.cn/docx/S5jJdyONIoKbRsxGWEhczH8mnAe';
const ONELINK_OFFICIAL_URL = 'http://www.onelinkai.cloud';
const AIPING_DEFAULT_BASE_URL = 'https://aiping.cn/api';
const AIPING_PLACEHOLDER_NOTE = '保存 AI Ping API Key 后，后端会自动完成 provider 配置、同步并启用 `MiniMax-Speech-2.8-hd` 配音模型；当前仍保留手动补充模型入口，便于后续扩展。';
const VIDU_PLACEHOLDER_NOTE = '保存 Vidu API Key 后，后端会自动完成官方 Vidu provider 配置，并同步图片模型与视频模型；一个 API Key 可复用多个官方 Vidu 模型。';
const VOLCENGINE_ARK_DEFAULT_BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3';
const VOLCENGINE_VOICE_DEFAULT_BASE_URL = 'https://openspeech.bytedance.com';
const VOLCENGINE_PLACEHOLDER_NOTE = '保存 Volcengine Ark / Voice 凭证后，后端会自动同步 chat、image、video、voice 四类官方预置模型。若 Voice 凭证还需要额外 appid，可直接在 Voice API Key 中填写 JSON：{"appid":"...","token":"..."}。';
const DEFAULT_PROVIDER_NAME = 'API服务商';
const MODEL_TABS = ['对话模型', '图片模型', '视频模型', '配音模型'];
const TAB_SLIDE_DURATION = 220;
const MAX_PROVIDER_CARDS = 9;
const MAX_CUSTOM_PROVIDERS = MAX_PROVIDER_CARDS - 4;
const PROVIDER_OPTIONS = [
  { label: 'OpenAI Compatible', value: 'openai-compatible' },
  { label: 'SiliconFlow', value: 'siliconflow' },
];
const PROVIDER_DEFAULT_BASE_URLS = {};
const PROVIDER_CARD_WIDTH_CLASS = 'w-[calc((100%-48px)/4)]';

function createEmptyModelDraft() {
  return { name: '', identifier: '', note: '' };
}

function createCustomProviderDraft() {
  return { name: '', vendor: '', baseUrl: '', apiKey: '', models: [] };
}

function sortModels(models) {
  return [...models].sort((a, b) => {
    if (a.enabled && !b.enabled) return -1;
    if (!a.enabled && b.enabled) return 1;
    if (a.isDefault && !b.isDefault) return -1;
    if (!a.isDefault && b.isDefault) return 1;
    if (a.enabled && b.enabled) {
      if (a.isNew && !b.isNew) return -1;
      if (!a.isNew && b.isNew) return 1;
    }
    if (!a.enabled && !b.enabled) {
      if (a.justDisabled && !b.justDisabled) return -1;
      if (!a.justDisabled && b.justDisabled) return 1;
    }
    return 0;
  });
}

function createEmptyModelsByTab() {
  return Object.fromEntries(MODEL_TABS.map((tab) => [tab, []]));
}

function countModels(modelsByTab) {
  return Object.values(modelsByTab ?? {}).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
}

function createDefaultState() {
  return {
    mainConfigured: false,
    childView: null,
    onelinkProviderId: null,
    onelinkEnabled: false,
    onelinkImageWatermarkEnabled: false,
    onelinkVideoWatermarkEnabled: false,
    activeModelTab: '对话模型',
    activeCustomProviderId: null,
    onelinkApiKey: '',
    onelinkApiKeyMasked: '',
    onelinkCreatedDate: '',
    aipingProviderId: null,
    aipingEnabled: false,
    aipingApiKey: '',
    aipingApiKeyMasked: '',
    aipingBaseUrl: AIPING_DEFAULT_BASE_URL,
    aipingCreatedDate: '',
    volcengineProviderId: null,
    volcengineEnabled: false,
    volcengineArkApiKey: '',
    volcengineArkApiKeyMasked: '',
    volcengineArkBaseUrl: VOLCENGINE_ARK_DEFAULT_BASE_URL,
    volcengineVoiceApiKey: '',
    volcengineVoiceApiKeyMasked: '',
    volcengineVoiceBaseUrl: VOLCENGINE_VOICE_DEFAULT_BASE_URL,
    volcengineCreatedDate: '',
    viduProviderId: null,
    viduEnabled: false,
    viduApiKey: '',
    viduApiKeyMasked: '',
    viduCreatedDate: '',
    customProviders: [],
    customProviderDraft: createCustomProviderDraft(),
    onelinkModelsByTab: {
      '对话模型': [],
      '图片模型': [],
      '视频模型': [],
      '配音模型': [],
    },
    aipingModelsByTab: {
      '对话模型': [],
      '图片模型': [],
      '视频模型': [],
      '配音模型': [],
    },
    volcengineModelsByTab: {
      '对话模型': [],
      '图片模型': [],
      '视频模型': [],
      '配音模型': [],
    },
    viduModelsByTab: {
      '对话模型': [],
      '图片模型': [],
      '视频模型': [],
      '配音模型': [],
    },
    onelinkModelDraft: createEmptyModelDraft(),
    aipingModelDraft: createEmptyModelDraft(),
    volcengineModelDraft: createEmptyModelDraft(),
    viduModelDraft: createEmptyModelDraft(),
    customProviderModelDraft: createEmptyModelDraft(),
  };
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 text-text-primary">
      <path d="M2.667 2.667L13.333 13.333" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.667 13.333L13.333 2.667" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlusIcon({ className = 'h-[16px] w-[16px] text-white-80' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 text-text-primary">
      <path d="M12 6.333L8 10.333L4 6.333H12Z" fill="currentColor" stroke="currentColor" strokeWidth="1.333" strokeLinejoin="round" />
    </svg>
  );
}

function TrashIcon({ stroke = '#D13A3B' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0' }}>
      <path d="M3 3.333V14.667H13V3.333H3Z" stroke={stroke} strokeLinejoin="round" />
      <path d="M6.667 6.667V11" stroke={stroke} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.333 6.667V11" stroke={stroke} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M1.333 3.333H14.667" stroke={stroke} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.333 3.333L6.43 1.333H9.592L10.667 3.333H5.333Z" stroke={stroke} strokeLinejoin="round" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0' }}>
      <path d="M14 8.667V13.333C14 13.701 13.701 14 13.333 14H2.667C2.298 14 2 13.701 2 13.333V2.667C2 2.298 2.298 2 2.667 2H7.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.667 8.907V11.333H7.106L14 4.436L11.565 2L4.667 8.907Z" stroke="#FFFFFF" strokeLinejoin="round" />
    </svg>
  );
}

function BoltIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0' }}>
      <path d="M6.333 1.333H12.333L8.667 6H13.667L5.667 14.667L7.333 8.333H2.667L6.333 1.333Z" stroke="#FFFFFF" strokeLinejoin="round" />
    </svg>
  );
}

function SecondaryButton({ children, className = '', onClick, type = 'button', icon = null, textClassName = '' }) {
  return (
    <button
      type={type}
      onClick={onClick}
      className={`flex shrink-0 items-center justify-center gap-[4px] rounded-lg border border-solid border-btn-primary-border bg-btn-primary-bg-normal px-[16px] outline outline-1 outline-stroke-outline transition-colors hover:bg-btn-primary-bg-hover active:bg-btn-primary-bg-active ${BUTTON_SHADOW_CLASS} ${className}`}
    >
      {icon}
      <div className={`shrink-0 text-sm/4.5 text-text-secondary ${textClassName}`} style={{ fontFamily: FONT }}>
        {children}
      </div>
    </button>
  );
}

function PrimaryButton({ children, className = '', innerClassName = '', onClick, type = 'button', textClassName = '', disabled = false }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`group flex shrink-0 rounded-lg p-[1px] outline outline-1 outline-stroke-outline ${BUTTON_SHADOW_CLASS} ${className} disabled:opacity-40 disabled:pointer-events-none`}
      style={{ backgroundImage: PRIMARY_BUTTON_GRADIENT }}
    >
      <div className={`flex grow items-center justify-center gap-[4px] rounded-[7px] bg-btn-primary-bg-normal transition-colors group-hover:bg-btn-primary-bg-hover group-active:bg-btn-primary-bg-active ${innerClassName}`}>
        <div className={`shrink-0 text-sm/4.5 text-text-primary ${textClassName}`} style={{ fontFamily: FONT }}>
          {children}
        </div>
      </div>
    </button>
  );
}

function AccentButton({ children, className = '', onClick, type = 'button', textClassName = '' }) {
  return (
    <button
      type={type}
      onClick={onClick}
      className={`flex shrink-0 items-center justify-center gap-[4px] rounded-lg border border-solid border-stroke-accent bg-btn-accent-bg-normal bg-origin-border px-[16px] outline outline-1 outline-stroke-outline transition-colors hover:bg-btn-accent-bg-hover active:bg-btn-accent-bg-active ${className}`}
      style={{ backgroundImage: ACCENT_BUTTON_GRADIENT }}
    >
      <div className={`shrink-0 text-center text-sm/4.5 font-medium text-text-inverse ${textClassName}`} style={{ fontFamily: FONT_MEDIUM }}>
        {children}
      </div>
    </button>
  );
}

function ConfirmDeleteModal({ onConfirm, onCancel }) {
  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-surface-overlay/60 backdrop-blur-[4px]"
      onClick={onCancel}
    >
      <div
        className="[font-synthesis:none] flex w-[360px] flex-col gap-[24px] rounded-2xl bg-surface-modal p-[24px] antialiased"
        style={{ boxShadow: '0px 8px 32px rgba(0,0,0,0.6)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-[8px]">
          <div className="flex flex-col gap-[8px]">
            <div className="text-base/5 font-medium text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
              确定要删除吗？
            </div>
            <div className="text-sm/4.5 text-text-secondary" style={{ fontFamily: FONT }}>
              此操作不可撤销，请谨慎操作！
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex shrink-0 items-center justify-center size-[28px] rounded-lg text-text-secondary transition-colors hover:text-text-primary hover:bg-white-8 active:bg-white-12"
            aria-label="关闭"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="flex items-center justify-end gap-[12px]">
          <SecondaryButton className="h-9" onClick={onCancel}>
            取消
          </SecondaryButton>
          <button
            type="button"
            onClick={onConfirm}
            className="flex h-9 shrink-0 items-center justify-center rounded-lg border border-solid border-[#FFFFFF33] bg-[#D13B3B] px-[16px] text-sm/4.5 font-medium text-white transition-colors hover:bg-[#E84545] active:bg-[#9B2929]"
            style={{ fontFamily: FONT_MEDIUM }}
          >
            删除
          </button>
        </div>
      </div>
    </div>
  );
}

function CardIconButton({ icon, onClick, disabled = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="group flex flex-col rounded-lg shrink-0 [box-shadow:#00000066_3px_3px_8px] [outline:1px_solid_#00000080] p-px size-[32px] disabled:opacity-40 disabled:pointer-events-none"
      style={{ backgroundImage: PRIMARY_BUTTON_GRADIENT }}
    >
      <div className="flex items-center grow shrink basis-[0%] rounded-[7px] gap-[4px] justify-center bg-[#161616] transition-colors group-hover:bg-btn-primary-bg-hover group-active:bg-btn-primary-bg-active">
        {icon}
      </div>
    </button>
  );
}

function CardTextButton({ icon, label, onClick, disabled = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="group flex flex-col h-[32px] rounded-lg [box-shadow:#00000066_3px_3px_8px] [outline:1px_solid_#00000080] p-px disabled:opacity-40 disabled:pointer-events-none"
      style={{ backgroundImage: PRIMARY_BUTTON_GRADIENT }}
    >
      <div className="flex items-center grow shrink basis-[0%] rounded-[7px] px-[16px] gap-[4px] justify-center bg-[#161616] transition-colors group-hover:bg-btn-primary-bg-hover group-active:bg-btn-primary-bg-active">
        {icon}
        <div className="inline-block w-max shrink-0 text-[#FFFFFFCC] text-sm/4.5" style={{ fontFamily: FONT }}>
          {label}
        </div>
      </div>
    </button>
  );
}

function DefaultStateButton({ active = false, onClick, disabled = false }) {
  const stateClassName = active
    ? 'border-[#2DC3E133] bg-[#2DC3E11A] text-[#2DC3E1]'
    : 'border-[#FFFFFF14] bg-[#FFFFFF08] text-[#FFFFFFCC] hover:bg-[#FFFFFF10] active:bg-[#FFFFFF08]';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex h-[24px] shrink-0 items-center justify-center rounded-md border px-[8px] text-xs/4 transition-colors disabled:pointer-events-none disabled:opacity-50 ${stateClassName}`}
      style={{ fontFamily: active ? FONT_MEDIUM : FONT }}
    >
      {active ? '默认中' : '设为默认'}
    </button>
  );
}

function CardDeleteButton({ onClick, disabled = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="shrink-0 transition-opacity hover:opacity-70 active:opacity-40 disabled:pointer-events-none"
      aria-label="删除服务商"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0' }}>
        <path d="M3 3.333V14.667H13V3.333H3Z" stroke={disabled ? '#A5A5A5' : '#D13A3B'} strokeLinejoin="round" />
        <path d="M6.667 6.667V11" stroke={disabled ? '#A5A5A5' : '#D13A3B'} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.333 6.667V11" stroke={disabled ? '#A5A5A5' : '#D13A3B'} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M1.333 3.333H14.667" stroke={disabled ? '#A5A5A5' : '#D13A3B'} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5.333 3.333L6.43 1.333H9.592L10.667 3.333H5.333Z" stroke={disabled ? '#A5A5A5' : '#D13A3B'} strokeLinejoin="round" />
      </svg>
    </button>
  );
}

// StatusSwitch → 统一使用共享 Toggle，适配 on/onClick 接口
function StatusSwitch({ on, onClick }) {
  return <Toggle value={on} onChange={onClick} />;
}

function Tag({ children, roundedClassName = 'rounded-sm' }) {
  return (
    <div className={`flex items-start bg-tag-bg-blue px-[4px] py-[0px] ${roundedClassName} ${INSET_BORDER_CLASS}`}>
      <div className="w-fit text-sm/4.5 text-tag-text-blue" style={{ fontFamily: FONT }}>
        {children}
      </div>
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-[8px] self-stretch">
      <div className="shrink-0 text-sm/4.5 text-[#FFFFFF99]" style={{ fontFamily: FONT }}>
        {label}
      </div>
      <div className="shrink-0 text-sm/4.5 text-white" style={{ fontFamily: FONT }}>
        {value}
      </div>
    </div>
  );
}

function TextInput({ value, onChange, placeholder, readOnly = false, disabled = false }) {
  const baseClassName = disabled
    ? 'h-9 w-full rounded-lg bg-input-bg-disabled px-[12px] pr-[6px] text-sm/4.5 text-input-text-hint outline outline-1 outline-stroke-outline placeholder:text-input-text-hint'
    : readOnly
      ? 'h-9 w-full rounded-lg bg-neutral-300 px-[12px] pr-[6px] text-sm/4.5 text-text-hint outline outline-1 outline-stroke-outline transition-colors hover:outline-stroke-accent focus:outline-stroke-active'
      : 'h-9 w-full rounded-lg border border-solid border-input-border-normal bg-input-bg-normal px-[12px] pr-[6px] text-sm/4.5 text-input-text-content outline outline-1 outline-stroke-outline transition-colors placeholder:text-text-hint hover:border-input-border-hover hover:bg-input-bg-hover focus:border-input-border-focus focus:bg-input-bg-focus focus:[box-shadow:0px_0px_10px_var(--color-glow)] focus:[mix-blend-mode:lighten]';
  return (
    <input
      type="text"
      readOnly={readOnly}
      disabled={disabled}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={baseClassName}
      style={{ fontFamily: FONT }}
    />
  );
}

function Field({ label, children }) {
  return (
    <div className="flex flex-col items-start gap-[4px] self-stretch">
      <div className="self-stretch text-sm/4.5 text-text-secondary" style={{ fontFamily: FONT }}>
        {label}
      </div>
      {children}
    </div>
  );
}

function SelectOption({ option, selected, onSelect }) {
  const stateClassName = option.disabled
    ? 'bg-select-item-bg-disabled text-select-item-text-disabled cursor-not-allowed'
    : selected
      ? 'bg-select-item-bg-active text-select-item-text-active'
      : 'bg-select-item-bg-normal text-select-item-text-normal hover:bg-select-item-bg-hover hover:text-select-item-text-hover active:bg-select-item-bg-active active:text-select-item-text-active cursor-pointer';

  return (
    <button
      type="button"
      disabled={option.disabled}
      onClick={() => onSelect(option.value)}
      className={`flex w-full items-center rounded-md px-[12px] py-[8px] text-left text-sm/4.5 transition-colors ${stateClassName}`}
      style={{ fontFamily: FONT }}
    >
      {option.label}
    </button>
  );
}

function ProviderSelect({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const selectedOption = PROVIDER_OPTIONS.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const triggerClassName = open
    ? 'border-input-border-focus bg-input-bg-focus [box-shadow:0px_0px_10px_var(--color-glow)] [mix-blend-mode:lighten]'
    : 'border-input-border-normal bg-input-bg-normal hover:border-input-border-hover hover:bg-input-bg-hover focus:border-input-border-focus focus:bg-input-bg-focus focus:[box-shadow:0px_0px_10px_var(--color-glow)] focus:[mix-blend-mode:lighten]';

  return (
    <div ref={containerRef} className="relative self-stretch">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`flex h-9 w-full items-center justify-between rounded-lg border border-solid px-[12px] pr-[6px] outline outline-1 outline-stroke-outline transition-colors ${triggerClassName}`}
        aria-expanded={open}
      >
        <div className={`flex-1 text-left text-sm/4.5 ${selectedOption ? 'text-input-text-content' : 'text-input-text-hint'}`} style={{ fontFamily: FONT }}>
          {selectedOption?.label ?? '请选择'}
        </div>
        <ChevronDownIcon />
      </button>
      {open ? (
        <div
          className="absolute top-[calc(100%+4px)] left-0 z-10 flex w-full flex-col rounded-lg border border-solid border-select-border bg-select-bg p-[4px]"
          style={{ boxShadow: '0px 4px 16px var(--color-select-shadow)' }}
        >
          {PROVIDER_OPTIONS.map((option) => (
            <SelectOption
              key={option.value}
              option={option}
              selected={option.value === value}
              onSelect={(nextValue) => { onChange(nextValue); setOpen(false); }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function RecommendationBanner() {
  return (
    <div
      className={`flex items-start gap-[12px] self-stretch rounded-lg bg-input-bg-normal px-[16px] py-[12px] ${INSET_BORDER_CLASS}`}
      style={{ backgroundImage: RECOMMENDATION_GRADIENT }}
    >
      <div className="flex flex-1 flex-col items-start gap-[8px]">
        <div className="self-stretch text-base/5 font-medium text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
          推荐使用OneLinkAI API
        </div>
        <div className="flex flex-col items-start gap-[2px] self-stretch">
          <div className="flex items-center gap-[2px] self-stretch">
            <div className="text-[14px] leading-[150%] text-text-secondary" style={{ fontFamily: FONT }}>OneLinkAI平台支持</div>
            <Tag>Seedance2.0</Tag>
            <Tag>Kling</Tag>
            <Tag>Vidu</Tag>
            <div className="text-[14px] leading-[150%] text-text-secondary" style={{ fontFamily: FONT }}>等多种模型，价格优惠，连接稳定。</div>
          </div>
          <div className="flex items-center gap-[2px] self-stretch">
            <div className="text-[14px] leading-[150%] text-text-secondary" style={{ fontFamily: FONT }}>新用户注册赠送</div>
            <Tag roundedClassName="rounded-md">50元</Tag>
            <div className="text-[14px] leading-[150%] text-text-secondary" style={{ fontFamily: FONT }}>算力金。</div>
          </div>
        </div>
      </div>
      <div className="[font-synthesis:none] flex items-end gap-[8px] self-stretch antialiased text-xs/4">
        <button
          type="button"
          className="flex h-[32px] items-center gap-[4px] rounded-lg border border-solid border-[#FFFFFF0D] bg-[#161616] px-[16px] [box-shadow:#00000066_3px_3px_8px] [outline:1px_solid_#00000080] transition-colors hover:bg-[#1D1E1E] active:bg-[#161616]"
          onClick={() => window.open(ONELINK_GUIDE_URL, '_blank', 'noopener,noreferrer')}
        >
          <div className="inline-block w-max shrink-0 text-sm/4.5 text-[#FFFFFF99]" style={{ fontFamily: FONT }}>教程</div>
        </button>
        <button
          type="button"
          className="flex h-[32px] items-center gap-[4px] rounded-lg border border-solid border-[#FFFFFF33] bg-[#2DC3E1] bg-origin-border px-[16px] [outline:1px_solid_#00000080] transition-colors hover:bg-[#53D3ED] active:bg-[#139EBA]"
          style={{ backgroundImage: ACCENT_BUTTON_GRADIENT }}
          onClick={() => window.open(ONELINK_OFFICIAL_URL, '_blank', 'noopener,noreferrer')}
        >
          <div className="inline-block w-max text-center text-sm/4.5 font-medium text-[#090909]" style={{ fontFamily: FONT_MEDIUM }}>获取</div>
        </button>
      </div>
    </div>
  );
}

const CARD_BASE = 'flex flex-col items-center gap-3 px-[16px] py-3 flex-1 rounded-lg h-50 bg-[#1D1E1E] text-xs/4 cursor-pointer hover:bg-[#242525] active:bg-[#141414] transition-colors';

function InitialProviderCard({ title = 'OneLinkAI', buttonLabel = '开始配置API', onConfigure, onToggle }) {
  return (
    <div className={CARD_BASE} onClick={onConfigure}>
      <div className="flex items-center justify-between gap-3 self-stretch">
        <div className="flex-1 text-base/5 font-medium text-white" style={{ fontFamily: FONT_MEDIUM }}>
          {title}
        </div>
        <div onClick={(e) => e.stopPropagation()}>
          <StatusSwitch on={false} onClick={onToggle} />
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center self-stretch">
        <AccentButton className="h-9" onClick={(e) => { e.stopPropagation(); onConfigure(); }} textClassName="text-center">
          {buttonLabel}
        </AccentButton>
      </div>
    </div>
  );
}

function ConfiguredProviderCard({ title, modelCount, date, enabled, onEdit, onTest, onToggle, deletable = false, onDelete }) {
  return (
    <div className={CARD_BASE} onClick={onEdit}>
      <div className="flex items-center gap-3 self-stretch justify-between">
        <div className="flex-1 font-medium text-white text-base/5" style={{ fontFamily: FONT_MEDIUM }}>
          {title}
        </div>
        <div onClick={(e) => e.stopPropagation()}>
          <StatusSwitch on={enabled} onClick={onToggle} />
        </div>
      </div>
      <div className="flex flex-col items-start gap-3 self-stretch flex-1">
        <InfoRow label="已配置模型" value={`${modelCount}个`} />
        <InfoRow label="添加时间" value={date} />
      </div>
      <div
        className={`flex items-center self-stretch h-[32px] shrink-0 ${deletable ? 'justify-between gap-[16px]' : 'justify-end gap-[32px]'}`}
        onClick={(e) => e.stopPropagation()}
      >
        {deletable && <CardDeleteButton onClick={onDelete} disabled={enabled} />}
        <div className="flex items-start gap-[12px]">
          <CardIconButton icon={<EditIcon />} onClick={onEdit} />
          <CardTextButton icon={<BoltIcon />} label="测试" onClick={onTest} />
        </div>
      </div>
    </div>
  );
}

function CustomProviderCard({ configured, enabled, modelCount, providerName, onConfigure, onEdit, onToggle, onDelete, onTest, date = '--' }) {
  if (configured) {
    return (
      <ConfiguredProviderCard
        title={providerName}
        modelCount={modelCount}
        date={date}
        enabled={enabled}
        onEdit={onEdit}
        onTest={onTest}
        onToggle={onToggle}
        deletable
        onDelete={onDelete}
      />
    );
  }

  return (
    <div className={CARD_BASE} onClick={onConfigure}>
      <div className="self-stretch text-center text-base/5 font-medium text-text-primary opacity-0" style={{ fontFamily: FONT_MEDIUM }}>
        OneLinkAI
      </div>
      <div className="flex flex-1 items-center justify-center self-stretch">
        <SecondaryButton
          className="h-9"
          icon={<PlusIcon className="h-[16px] w-[16px] grow-0 shrink basis-auto self-auto text-white-80" />}
          onClick={(e) => { e.stopPropagation(); onConfigure(); }}
          textClassName="text-white-80"
        >
          自定义服务商
        </SecondaryButton>
      </div>
      <div className="flex items-center justify-between self-stretch opacity-0">
        <div className="text-sm/4.5 text-text-secondary" style={{ fontFamily: FONT }}>状态</div>
        <div className="h-6 w-14" />
      </div>
    </div>
  );
}

function MainModal({
  onelinkConfigured,
  onelinkEnabled,
  onelinkModelsByTab,
  onelinkCreatedDate,
  aipingConfigured,
  aipingEnabled,
  aipingModelsByTab,
  aipingCreatedDate,
  volcengineConfigured,
  volcengineEnabled,
  volcengineModelsByTab,
  volcengineCreatedDate,
  viduConfigured,
  viduEnabled,
  viduModelsByTab,
  viduCreatedDate,
  onClose,
  onOpenOneLink,
  onOpenAiPing,
  onOpenVolcengine,
  onOpenVidu,
  onOpenCustomProvider,
  onComplete,
  onEditOneLink,
  onEditAiPing,
  onEditVolcengine,
  onEditVidu,
  onToggleOneLink,
  onToggleAiPing,
  onToggleVolcengine,
  onToggleVidu,
  customProviders,
  canAddCustomProvider,
  onEditCustomProvider,
  onToggleCustomProvider,
  onDeleteCustomProvider,
  onTestOneLink,
  onTestAiPing,
  onTestVolcengine,
  onTestVidu,
  onTestCustomProvider,
}) {
  const onelinkModelCount = countModels(onelinkModelsByTab);
  const aipingModelCount = countModels(aipingModelsByTab);
  const volcengineModelCount = countModels(volcengineModelsByTab);
  const viduModelCount = countModels(viduModelsByTab);

  return (
    <div className="[font-synthesis:none] flex h-[600px] w-[800px] max-w-[calc(100vw-48px)] flex-col overflow-hidden text-xs/4 antialiased">
      <div className="flex items-center justify-between gap-[16px] rounded-t-2xl bg-surface-modal px-[24px] py-[16px]">
        <div className="flex-1 text-base/5 font-medium text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
          API配置
        </div>
        <button type="button" onClick={onClose} className="flex shrink-0 items-center justify-center transition-opacity hover:opacity-80 active:opacity-60" aria-label="关闭API配置">
          <CloseIcon />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto bg-surface-modal px-[24px] py-[8px]">
        <RecommendationBanner />

        <div className="flex flex-col gap-[8px] self-stretch">
          <div className="self-stretch text-sm/4.5 font-medium text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
            API服务商
          </div>
          <div className="flex flex-wrap items-start gap-[16px] self-stretch">
            <div className={PROVIDER_CARD_WIDTH_CLASS}>
              {onelinkConfigured ? (
                <ConfiguredProviderCard
                  title="OneLinkAI"
                  modelCount={onelinkModelCount}
                  date={onelinkCreatedDate || '--'}
                  enabled={onelinkEnabled}
                  onEdit={onEditOneLink}
                  onTest={() => onTestOneLink('onelink')}
                  onToggle={onToggleOneLink}
                />
              ) : (
                <InitialProviderCard title="OneLinkAI" onConfigure={onOpenOneLink} onToggle={onOpenOneLink} />
              )}
            </div>

            <div className={PROVIDER_CARD_WIDTH_CLASS}>
              {aipingConfigured ? (
                <ConfiguredProviderCard
                  title="AI Ping"
                  modelCount={aipingModelCount}
                  date={aipingCreatedDate || '--'}
                  enabled={aipingEnabled}
                  onEdit={onEditAiPing}
                  onTest={() => onTestAiPing('aiping')}
                  onToggle={onToggleAiPing}
                />
              ) : (
                <InitialProviderCard title="AI Ping" onConfigure={onOpenAiPing} onToggle={onOpenAiPing} />
              )}
            </div>

            <div className={PROVIDER_CARD_WIDTH_CLASS}>
              {volcengineConfigured ? (
                <ConfiguredProviderCard
                  title="Volcengine"
                  modelCount={volcengineModelCount}
                  date={volcengineCreatedDate || '--'}
                  enabled={volcengineEnabled}
                  onEdit={onEditVolcengine}
                  onTest={() => onTestVolcengine('volcengine')}
                  onToggle={onToggleVolcengine}
                />
              ) : (
                <InitialProviderCard title="Volcengine" onConfigure={onOpenVolcengine} onToggle={onOpenVolcengine} />
              )}
            </div>

            <div className={PROVIDER_CARD_WIDTH_CLASS}>
              {viduConfigured ? (
                <ConfiguredProviderCard
                  title="Vidu"
                  modelCount={viduModelCount}
                  date={viduCreatedDate || '--'}
                  enabled={viduEnabled}
                  onEdit={onEditVidu}
                  onTest={() => onTestVidu('vidu')}
                  onToggle={onToggleVidu}
                />
              ) : (
                <InitialProviderCard title="Vidu" onConfigure={onOpenVidu} onToggle={onOpenVidu} />
              )}
            </div>

            {customProviders.map((provider) => (
              <div key={provider.id} className={PROVIDER_CARD_WIDTH_CLASS}>
                <CustomProviderCard
                  configured={provider.configured}
                  enabled={provider.enabled}
                  modelCount={countModels(provider.modelsByTab)}
                  providerName={provider.name || DEFAULT_PROVIDER_NAME}
                  onConfigure={onOpenCustomProvider}
                  onEdit={() => onEditCustomProvider(provider.id)}
                  onToggle={() => onToggleCustomProvider(provider.id)}
                  onDelete={() => onDeleteCustomProvider(provider.id)}
                  onTest={() => onTestCustomProvider(provider.id)}
                  date={provider.createdDate || '--'}
                />
              </div>
            ))}

            {canAddCustomProvider ? (
              <div className={PROVIDER_CARD_WIDTH_CLASS}>
                <CustomProviderCard
                  configured={false}
                  enabled={false}
                  modelCount={0}
                  providerName={DEFAULT_PROVIDER_NAME}
                  onConfigure={onOpenCustomProvider}
                  onEdit={() => undefined}
                  onToggle={() => undefined}
                  onDelete={() => undefined}
                />
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-[8px] self-stretch">
          <div className="self-stretch text-sm/4.5 font-medium text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
            配置说明
          </div>
          <div className="whitespace-pre-wrap text-[14px] leading-[150%] text-text-secondary" style={{ fontFamily: FONT }}>
            OneLinkAI 会根据后端预置模型自动同步当前账号可用模型，现已接入 {onelinkModelCount} 个模型。
            <br />
            AI Ping 现已支持输入 API Key 后自动完成 provider 配置，并同步启用 `MiniMax-Speech-2.8-hd` 配音模型。
            <br />
            Volcengine 现已支持一次配置 Ark / Voice 双凭证，并自动同步 chat / image / video / voice 四类模型，供统一模型开关与默认值管理复用。
            <br />
            Vidu 现已支持官方 API Key 独立配置，并会自动同步官方图片/视频模型供多个生成入口复用。
            <br />
            您也可以添加自定义 API 服务商，并为不同服务商维护独立模型列表。
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-[16px] rounded-b-2xl bg-surface-modal px-[24px] py-[16px]">
        <PrimaryButton className="h-9" innerClassName="px-[15px]" onClick={onComplete}>
          完成
        </PrimaryButton>
      </div>
    </div>
  );
}

function NestedModal({ title, children, footer, onClose }) {
  return (
    <div className="[font-synthesis:none] flex h-[600px] w-[400px] max-w-[calc(100vw-80px)] flex-col overflow-hidden text-xs/4 antialiased" onClick={(event) => event.stopPropagation()}>
      <div className="flex items-center justify-between gap-[16px] rounded-t-2xl bg-surface-modal px-[24px] py-[16px]">
        <div className="flex-1 text-base/5 font-medium text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
          {title}
        </div>
        <button type="button" onClick={onClose} className="flex shrink-0 items-center justify-center transition-opacity hover:opacity-80 active:opacity-60">
          <CloseIcon />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto bg-surface-modal px-[24px] py-[8px]">{children}</div>
      <div className="flex items-center justify-end gap-[16px] rounded-b-2xl bg-surface-modal px-[24px] py-[16px]">
        {footer}
      </div>
    </div>
  );
}

function ModelTabs({ activeTab, onChange, tabs = MODEL_TABS }) {
  return (
    <div className="flex items-start gap-[24px] self-stretch">
      {tabs.map((tab) => {
        const active = tab === activeTab;
        return (
          <button
            key={tab}
            type="button"
            className="flex flex-col items-center gap-[4px] transition-opacity hover:opacity-80 active:opacity-60"
            onClick={() => onChange(tab)}
          >
            <div
              className={`w-fit text-sm/4.5 transition-colors ${active ? 'font-medium text-text-primary' : 'text-text-secondary hover:text-text-primary active:text-text-secondary'}`}
              style={{ fontFamily: active ? FONT_MEDIUM : FONT }}
            >
              {tab}
            </div>
            {active ? <div className="h-0.5 self-stretch bg-[#DDDDDD]" /> : null}
          </button>
        );
      })}
    </div>
  );
}

const ModelCard = forwardRef(function ModelCard({ model, onToggle, onDelete, onSetDefault, animating = false }, ref) {
  return (
    <div
      ref={ref}
      className="flex items-start gap-1.5 px-3 rounded-lg flex-col justify-center self-stretch bg-[#1D1E1E]"
      style={animating ? { animation: 'model-card-disable 280ms ease' } : undefined}
    >
      <div className="flex items-center gap-1.5 justify-between self-stretch py-[8px]">
        <div className="flex min-w-0 items-center gap-[8px]">
          <div className="w-fit shrink-0 font-medium text-white text-sm/4.5" style={{ fontFamily: FONT_MEDIUM }}>
            {model.name}
          </div>
          <DefaultStateButton active={model.isDefault} onClick={onSetDefault} />
        </div>
        <div className="flex items-center gap-3 justify-end">
          <StatusSwitch on={model.enabled} onClick={onToggle} onLabel="启用" />
          {!model.enabled && (
            <button
              type="button"
              onClick={onDelete}
              className="transition-opacity hover:opacity-70 active:opacity-40"
              aria-label="删除模型"
            >
              <TrashIcon stroke="#D13A3B" />
            </button>
          )}
        </div>
      </div>
      <div className="self-stretch pb-[8px] text-[#FFFFFF99] text-xs/4" style={{ fontFamily: FONT }}>
        {model.description}
      </div>
    </div>
  );
});

function ConfigModelModal({
  title,
  apiValue,
  apiPlaceholder,
  onApiChange,
  apiDisabled = false,
  watermarkSettings = null,
  tabs = MODEL_TABS,
  helperText = '',
  extraContent = null,
  activeTab,
  onChangeTab,
  modelsByTab,
  onAddModel,
  onCancel,
  onSave,
  onToggleModel,
  onSetDefaultModel,
  onDeleteModel,
  onTest,
}) {
  const visibleTabs = Array.isArray(tabs) && tabs.length ? tabs : MODEL_TABS;
  const resolvedActiveTab = visibleTabs.includes(activeTab) ? activeTab : visibleTabs[0];
  const activeTabIndex = Math.max(visibleTabs.indexOf(resolvedActiveTab), 0);
  const [disablingId, setDisablingId] = useState(null);
  const cardRefs = useRef({});
  const pendingFlip = useRef(false);
  const prevPositions = useRef({});

  const activeModels = modelsByTab[resolvedActiveTab] ?? [];

  const snapshotPositions = useCallback(() => {
    prevPositions.current = {};
    for (const [id, el] of Object.entries(cardRefs.current)) {
      if (el) prevPositions.current[id] = el.getBoundingClientRect().top;
    }
  }, []);

  useLayoutEffect(() => {
    if (!pendingFlip.current) return;
    pendingFlip.current = false;
    for (const [id, el] of Object.entries(cardRefs.current)) {
      if (!el || prevPositions.current[id] == null) continue;
      const delta = prevPositions.current[id] - el.getBoundingClientRect().top;
      if (Math.abs(delta) < 1) continue;
      el.style.transition = 'none';
      el.style.transform = `translateY(${delta}px)`;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          el.style.transition = 'transform 320ms cubic-bezier(0.4, 0, 0.2, 1)';
          el.style.transform = 'translateY(0)';
        });
      });
    }
  }, [activeModels]);

  const handleToggleModel = useCallback((modelId) => {
    const model = activeModels.find((m) => m.id === modelId);
    if (model?.enabled) {
      snapshotPositions();
      setDisablingId(modelId);
      setTimeout(() => {
        pendingFlip.current = true;
        setDisablingId(null);
        onToggleModel(modelId);
      }, 260);
    } else {
      onToggleModel(modelId);
    }
  }, [activeModels, onToggleModel, snapshotPositions]);

  return (
    <NestedModal
      title={title}
      onClose={onCancel}
      footer={
        <PrimaryButton className="h-9" innerClassName="px-[15px]" onClick={onSave}>
          保存
        </PrimaryButton>
      }
    >
      <div className="flex flex-col items-start gap-[8px] self-stretch">
        <div className="self-stretch text-sm/4.5 text-text-primary" style={{ fontFamily: FONT }}>
          全局API
        </div>
        <div className="flex items-start gap-[8px] self-stretch">
          <TextInput
            value={apiValue}
            onChange={apiDisabled ? undefined : onApiChange}
            placeholder={apiPlaceholder}
            disabled={apiDisabled}
            readOnly={!apiDisabled && Boolean(apiValue && apiValue.includes('自动代入'))}
          />
          <AccentButton className="h-9" textClassName="text-center" onClick={onTest}>
            测试连接
          </AccentButton>
        </div>
      </div>

      {Array.isArray(watermarkSettings) && watermarkSettings.length ? (
        <div className="flex flex-col items-start gap-[8px] self-stretch">
          <div className="self-stretch text-sm/4.5 text-text-primary" style={{ fontFamily: FONT }}>
            默认 AI 水印
          </div>
          <div className="flex flex-col gap-[8px] self-stretch">
            {watermarkSettings.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-[12px] self-stretch rounded-lg bg-neutral-300 px-[12px] py-[10px] outline outline-1 outline-stroke-outline"
              >
                <div className="flex min-w-0 flex-col gap-[2px]">
                  <div className="text-sm/4.5 text-text-primary" style={{ fontFamily: FONT }}>
                    {item.label}
                  </div>
                  <div className="text-xs/4 text-text-secondary" style={{ fontFamily: FONT }}>
                    {item.description}
                  </div>
                </div>
                <StatusSwitch on={item.enabled} onClick={item.onToggle} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {helperText ? (
        <div className="self-stretch rounded-lg bg-neutral-300 px-[12px] py-[10px] text-xs/4 text-text-secondary outline outline-1 outline-stroke-outline" style={{ fontFamily: FONT }}>
          {helperText}
        </div>
      ) : null}

      {extraContent}

      <div className="flex flex-1 flex-col items-start gap-[12px] self-stretch overflow-hidden min-h-0">
        <ModelTabs activeTab={resolvedActiveTab} onChange={onChangeTab} tabs={visibleTabs} />
        <div className="w-full flex-1 overflow-hidden min-h-0">
          <div
            className="flex h-full will-change-transform"
            style={{
              width: `${visibleTabs.length * 100}%`,
              transform: `translateX(-${activeTabIndex * (100 / visibleTabs.length)}%)`,
              transition: `transform ${TAB_SLIDE_DURATION}ms ease`,
            }}
          >
            {visibleTabs.map((tab) => {
              const tabModels = modelsByTab[tab] ?? [];
              return (
                <div key={tab} className="flex shrink-0 flex-col gap-[12px] overflow-y-auto pr-[2px]" style={{ width: `${100 / visibleTabs.length}%`, height: '100%' }}>
                  {tabModels.map((model) => (
                    <ModelCard
                      key={model.id}
                      ref={(el) => { if (tab === resolvedActiveTab) cardRefs.current[model.id] = el; }}
                      model={model}
                      animating={tab === resolvedActiveTab && disablingId === model.id}
                      onToggle={() => handleToggleModel(model.id)}
                      onSetDefault={() => onSetDefaultModel?.(model.id)}
                      onDelete={() => onDeleteModel(model.id)}
                    />
                  ))}
                  {tabModels.length < 30 && onAddModel ? (
                    <SecondaryButton
                      className="h-9 w-full justify-center shrink-0"
                      icon={<PlusIcon className="h-[16px] w-[16px] text-text-secondary" />}
                      onClick={onAddModel}
                      textClassName="text-center"
                    >
                      添加模型
                    </SecondaryButton>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </NestedModal>
  );
}

function EditModelModal({ draft, onChange, onCancel, onSave, title = '添加模型' }) {
  const canSave = draft.name.trim() !== '' && draft.identifier.trim() !== '' && draft.note.trim() !== '';
  return (
    <NestedModal
      title={title}
      onClose={onCancel}
      footer={
        <PrimaryButton className="h-9" innerClassName="px-[15px]" onClick={onSave} disabled={!canSave}>
          添加并启用
        </PrimaryButton>
      }
    >
      <Field label="名称">
        <TextInput value={draft.name} onChange={(event) => onChange('name', event.target.value)} placeholder="请输入" />
      </Field>
      <Field label="模型标识">
        <TextInput value={draft.identifier} onChange={(event) => onChange('identifier', event.target.value)} placeholder="请输入" />
      </Field>
      <Field label="关联链接">
        <TextInput value="自动获取，不可修改" onChange={() => undefined} disabled />
      </Field>
      <Field label="备注">
        <TextInput value={draft.note} onChange={(event) => onChange('note', event.target.value)} placeholder="请输入" />
      </Field>
    </NestedModal>
  );
}

function CustomProviderModal({ draft, onChange, onCancel, onAdd }) {
  const canAdd = draft.name.trim() !== '' && draft.vendor !== '' && draft.baseUrl.trim() !== '' && draft.apiKey.trim() !== '';
  return (
    <NestedModal
      title="自定义API服务商"
      onClose={onCancel}
      footer={
        <>
          <SecondaryButton className="h-9" onClick={onCancel}>
            取消
          </SecondaryButton>
          <PrimaryButton className="h-9" innerClassName="px-[15px]" onClick={onAdd} disabled={!canAdd}>
            添加
          </PrimaryButton>
        </>
      }
    >
      <Field label="名称">
        <TextInput value={draft.name} onChange={(event) => onChange('name', event.target.value)} placeholder="请输入" />
      </Field>
      <Field label="服务商">
        <ProviderSelect value={draft.vendor} onChange={(value) => onChange('vendor', value)} />
      </Field>
      <Field label="Base URL">
        <TextInput value={draft.baseUrl} onChange={(event) => onChange('baseUrl', event.target.value)} placeholder="请输入" />
      </Field>
      <Field label="API key">
        <TextInput value={draft.apiKey} onChange={(event) => onChange('apiKey', event.target.value)} placeholder="请输入" />
      </Field>
    </NestedModal>
  );
}

export default function ApiConfigModal({ open, onClose, onConfigured }) {
  const [state, setState] = useState(createDefaultState);
  const [toasts, setToasts] = useState([]);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const showToast = useCallback((type, message) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3000);
  }, []);

  const applyRemoteConfig = useCallback((config, extra = {}) => {
    if (!config) return;
    setState((current) => ({
      ...current,
      mainConfigured: config.mainConfigured ?? current.mainConfigured,
      onelinkProviderId: config.onelinkProviderId ?? current.onelinkProviderId,
      onelinkEnabled: config.onelinkEnabled ?? current.onelinkEnabled,
      onelinkImageWatermarkEnabled: config.onelinkImageWatermarkEnabled ?? current.onelinkImageWatermarkEnabled,
      onelinkVideoWatermarkEnabled: config.onelinkVideoWatermarkEnabled ?? current.onelinkVideoWatermarkEnabled,
      onelinkApiKey: '',
      onelinkApiKeyMasked: config.onelinkApiKeyMasked ?? current.onelinkApiKeyMasked,
      onelinkCreatedDate: config.onelinkCreatedDate ?? current.onelinkCreatedDate,
      onelinkModelsByTab: config.onelinkModelsByTab ?? current.onelinkModelsByTab,
      aipingProviderId: config.aipingProviderId ?? current.aipingProviderId,
      aipingEnabled: config.aipingEnabled ?? current.aipingEnabled,
      aipingApiKey: '',
      aipingApiKeyMasked: config.aipingApiKeyMasked ?? current.aipingApiKeyMasked,
      aipingBaseUrl: config.aipingBaseUrl ?? current.aipingBaseUrl,
      aipingCreatedDate: config.aipingCreatedDate ?? current.aipingCreatedDate,
      aipingModelsByTab: config.aipingModelsByTab ?? current.aipingModelsByTab,
      volcengineProviderId: config.volcengineProviderId ?? current.volcengineProviderId,
      volcengineEnabled: config.volcengineEnabled ?? current.volcengineEnabled,
      volcengineArkApiKey: '',
      volcengineArkApiKeyMasked: config.volcengineArkApiKeyMasked ?? current.volcengineArkApiKeyMasked,
      volcengineArkBaseUrl: config.volcengineArkBaseUrl ?? current.volcengineArkBaseUrl,
      volcengineVoiceApiKey: '',
      volcengineVoiceApiKeyMasked: config.volcengineVoiceApiKeyMasked ?? current.volcengineVoiceApiKeyMasked,
      volcengineVoiceBaseUrl: config.volcengineVoiceBaseUrl ?? current.volcengineVoiceBaseUrl,
      volcengineCreatedDate: config.volcengineCreatedDate ?? current.volcengineCreatedDate,
      volcengineModelsByTab: config.volcengineModelsByTab ?? current.volcengineModelsByTab,
      viduProviderId: config.viduProviderId ?? current.viduProviderId,
      viduEnabled: config.viduEnabled ?? current.viduEnabled,
      viduApiKey: '',
      viduApiKeyMasked: config.viduApiKeyMasked ?? current.viduApiKeyMasked,
      viduCreatedDate: config.viduCreatedDate ?? current.viduCreatedDate,
      viduModelsByTab: config.viduModelsByTab ?? current.viduModelsByTab,
      customProviders: config.customProviders ?? current.customProviders,
      ...extra,
    }));
  }, []);

  const testConnection = useCallback(async (target = 'onelink') => {
    try {
      const savedConfig = await apiSaveApiConfig(state);
      applyRemoteConfig(savedConfig);

      const providerId = target === 'onelink'
        ? savedConfig.onelinkProviderId
        : target === 'aiping'
          ? savedConfig.aipingProviderId
          : target === 'volcengine'
            ? savedConfig.volcengineProviderId
          : target === 'vidu'
            ? savedConfig.viduProviderId
        : target;
      const result = await apiTestConnection({
        providerId,
        apiKey: target === 'onelink'
          ? state.onelinkApiKey
          : target === 'aiping'
            ? state.aipingApiKey
            : target === 'volcengine'
              ? state.volcengineArkApiKey
            : target === 'vidu'
              ? state.viduApiKey
              : '',
      });

      showToast(result?.success ? 'success' : 'error', result?.message || (result?.success ? '连接成功！' : '连接失败'));
    } catch (error) {
      showToast('error', error?.message || '测试连接失败');
    }
  }, [applyRemoteConfig, showToast, state]);

  const requestDelete = useCallback((type, id) => {
    setConfirmDelete({ type, id });
  }, []);

  function resetState() {
    setState(createDefaultState);
  }

  async function closeMain() {
    try {
      await apiSaveApiConfig(state);
      onConfigured?.();
      resetState();
      onClose?.();
    } catch (error) {
      showToast('error', error?.message || '保存 API 配置失败');
    }
  }

  function closeChild() {
    setState((current) => {
      const activeProvider = current.customProviders.find((provider) => provider.id === current.activeCustomProviderId);
      const shouldRemovePendingProvider = current.childView?.startsWith('custom-provider') && activeProvider && !activeProvider.configured;

      return {
        ...current,
        childView: null,
        activeCustomProviderId: shouldRemovePendingProvider ? null : current.activeCustomProviderId,
        customProviderDraft: current.childView === 'custom-provider-form' ? createCustomProviderDraft() : current.customProviderDraft,
        customProviderModelDraft: current.childView?.startsWith('custom-provider') ? createEmptyModelDraft() : current.customProviderModelDraft,
        customProviders: shouldRemovePendingProvider
          ? current.customProviders.filter((provider) => provider.id !== current.activeCustomProviderId)
          : current.customProviders,
      };
    });
  }

  useEffect(() => {
    if (!open) return undefined;

    apiGetApiConfig()
      .then((config) => {
        applyRemoteConfig(config);
      })
      .catch((error) => {
        showToast('error', error?.message || '加载 API 配置失败');
      });

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (state.childView) {
        closeChild();
        return;
      }
      setState(createDefaultState);
      onClose?.();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [applyRemoteConfig, open, onClose, showToast, state.childView]);

  const activeCustomProvider = useMemo(
    () => state.customProviders.find((provider) => provider.id === state.activeCustomProviderId) ?? null,
    [state.customProviders, state.activeCustomProviderId],
  );
  const customApiKey = activeCustomProvider?.apiKey ?? '';
  const canAddCustomProvider = state.customProviders.length < MAX_CUSTOM_PROVIDERS;

  if (!open) return null;

  const updateState = (key, value) => setState((current) => ({ ...current, [key]: value }));

  const updateDraft = (draftKey, field, value) =>
    setState((current) => ({ ...current, [draftKey]: { ...current[draftKey], [field]: value } }));

  const updateCustomProviderDraft = (field, value) =>
    setState((current) => {
      const nextDraft = { ...current.customProviderDraft, [field]: value };
      if (field === 'vendor') {
        const defaultBaseUrl = PROVIDER_DEFAULT_BASE_URLS[value];
        if (defaultBaseUrl && !String(current.customProviderDraft.baseUrl || '').trim()) {
          nextDraft.baseUrl = defaultBaseUrl;
        }
      }
      return { ...current, customProviderDraft: nextDraft };
    });

  const openOneLinkConfig = () => setState((current) => ({ ...current, childView: 'onelink-config' }));
  const openAiPingConfig = () => setState((current) => ({ ...current, childView: 'aiping-config', activeModelTab: '配音模型' }));
  const openVolcengineConfig = () => setState((current) => ({ ...current, childView: 'volcengine-config', activeModelTab: '对话模型' }));
  const openViduConfig = () => setState((current) => ({ ...current, childView: 'vidu-config', activeModelTab: '图片模型' }));
  const openCustomProviderForm = () =>
    setState((current) => ({
      ...current,
      childView: 'custom-provider-form',
      activeCustomProviderId: null,
      customProviderDraft: createCustomProviderDraft(),
      customProviderModelDraft: createEmptyModelDraft(),
      activeModelTab: '对话模型',
    }));
  const openCustomProviderConfig = (providerId) =>
    setState((current) => ({
      ...current,
      activeCustomProviderId: providerId,
      childView: 'custom-provider-model-config',
      customProviderModelDraft: createEmptyModelDraft(),
      activeModelTab: '对话模型',
    }));

  const saveOneLinkConfig = async () => {
    try {
      const savedConfig = await apiSaveApiConfig({
        ...state,
        mainConfigured: true,
        onelinkEnabled: true,
      });
      applyRemoteConfig(savedConfig, {
        childView: null,
        onelinkModelDraft: createEmptyModelDraft(),
      });
      onConfigured?.();
      showToast('success', 'OneLinkAI 配置已保存');
    } catch (error) {
      showToast('error', error?.message || '保存 OneLinkAI 配置失败');
    }
  };

  const saveAiPingConfig = async () => {
    try {
      const savedConfig = await apiSaveApiConfig({
        ...state,
        mainConfigured: true,
        aipingEnabled: true,
      });
      applyRemoteConfig(savedConfig, {
        childView: null,
        aipingModelDraft: createEmptyModelDraft(),
        activeModelTab: '配音模型',
      });
      onConfigured?.();
      showToast('success', 'AI Ping 配置已保存');
    } catch (error) {
      showToast('error', error?.message || '保存 AI Ping 配置失败');
    }
  };

  const saveVolcengineConfig = async () => {
    try {
      const savedConfig = await apiSaveApiConfig({
        ...state,
        mainConfigured: true,
        volcengineEnabled: true,
      });
      applyRemoteConfig(savedConfig, {
        childView: null,
        volcengineModelDraft: createEmptyModelDraft(),
        activeModelTab: '对话模型',
      });
      onConfigured?.();
      showToast('success', 'Volcengine 配置已保存');
    } catch (error) {
      showToast('error', error?.message || '保存 Volcengine 配置失败');
    }
  };

  const saveViduConfig = async () => {
    try {
      const savedConfig = await apiSaveApiConfig({
        ...state,
        mainConfigured: true,
        viduEnabled: true,
      });
      applyRemoteConfig(savedConfig, {
        childView: null,
        viduModelDraft: createEmptyModelDraft(),
        activeModelTab: '图片模型',
      });
      onConfigured?.();
      showToast('success', 'Vidu 配置已保存');
    } catch (error) {
      showToast('error', error?.message || '保存 Vidu 配置失败');
    }
  };

  const saveCustomProviderModelConfig = async () => {
    try {
      const savedConfig = await apiSaveApiConfig(state);
      applyRemoteConfig(savedConfig, {
        childView: null,
        customProviderModelDraft: createEmptyModelDraft(),
      });
      onConfigured?.();
      showToast('success', '自定义服务商配置已保存');
    } catch (error) {
      showToast('error', error?.message || '保存自定义服务商失败');
    }
  };

  const addCustomProvider = async () => {
    if (state.customProviders.length >= MAX_CUSTOM_PROVIDERS) return;

    try {
      const provider = await apiCreateCustomProvider(state.customProviderDraft);
      setState((current) => ({
        ...current,
        activeCustomProviderId: provider.id,
        childView: 'custom-provider-model-config',
        customProviderDraft: createCustomProviderDraft(),
        customProviderModelDraft: createEmptyModelDraft(),
        customProviders: [...current.customProviders, provider],
      }));
      showToast('success', '服务商已创建，请继续配置模型');
    } catch (error) {
      showToast('error', error?.message || '创建自定义服务商失败');
    }
  };

  const addOnelinkModel = () =>
    setState((current) => {
      const draft = current.onelinkModelDraft;
      const tab = current.activeModelTab;
      const newModel = {
        id: `onelinkModels-${Date.now()}`,
        name: draft.name.trim(),
        modelId: draft.identifier.trim(),
        identifier: draft.identifier.trim(),
        description: draft.note.trim(),
        enabled: true,
        isNew: true,
      };
      const sorted = sortModels([...(current.onelinkModelsByTab[tab] ?? []), newModel]);
      return {
        ...current,
        onelinkModelsByTab: { ...current.onelinkModelsByTab, [tab]: sorted },
        onelinkModelDraft: createEmptyModelDraft(),
        childView: 'onelink-config',
      };
    });

  const addAipingModel = () =>
    setState((current) => {
      const draft = current.aipingModelDraft;
      const tab = current.activeModelTab;
      const newModel = {
        id: `aipingModels-${Date.now()}`,
        name: draft.name.trim(),
        modelId: draft.identifier.trim(),
        identifier: draft.identifier.trim(),
        description: draft.note.trim(),
        enabled: true,
        isNew: true,
      };
      const sorted = sortModels([...(current.aipingModelsByTab[tab] ?? []), newModel]);
      return {
        ...current,
        aipingModelsByTab: { ...current.aipingModelsByTab, [tab]: sorted },
        aipingModelDraft: createEmptyModelDraft(),
        childView: 'aiping-config',
        activeModelTab: '配音模型',
      };
    });

  const addVolcengineModel = () =>
    setState((current) => {
      const draft = current.volcengineModelDraft;
      const tab = current.activeModelTab;
      const newModel = {
        id: `volcengineModels-${Date.now()}`,
        name: draft.name.trim(),
        modelId: draft.identifier.trim(),
        identifier: draft.identifier.trim(),
        description: draft.note.trim(),
        enabled: true,
        isNew: true,
      };
      const sorted = sortModels([...(current.volcengineModelsByTab[tab] ?? []), newModel]);
      return {
        ...current,
        volcengineModelsByTab: { ...current.volcengineModelsByTab, [tab]: sorted },
        volcengineModelDraft: createEmptyModelDraft(),
        childView: 'volcengine-config',
      };
    });

  const addViduModel = () =>
    setState((current) => {
      const draft = current.viduModelDraft;
      const tab = current.activeModelTab;
      const newModel = {
        id: `viduModels-${Date.now()}`,
        name: draft.name.trim(),
        modelId: draft.identifier.trim(),
        identifier: draft.identifier.trim(),
        description: draft.note.trim(),
        enabled: true,
        isNew: true,
      };
      const sorted = sortModels([...(current.viduModelsByTab[tab] ?? []), newModel]);
      return {
        ...current,
        viduModelsByTab: { ...current.viduModelsByTab, [tab]: sorted },
        viduModelDraft: createEmptyModelDraft(),
        childView: 'vidu-config',
      };
    });

  const addCustomProviderModel = () =>
    setState((current) => {
      const draft = current.customProviderModelDraft;
      const tab = current.activeModelTab;
      const newModel = {
        id: `customProviderModels-${Date.now()}`,
        name: draft.name.trim(),
        modelId: draft.identifier.trim(),
        identifier: draft.identifier.trim(),
        description: draft.note.trim(),
        enabled: true,
        isNew: true,
      };
      return {
        ...current,
        customProviderModelDraft: createEmptyModelDraft(),
        childView: 'custom-provider-model-config',
        customProviders: current.customProviders.map((provider) =>
          provider.id === current.activeCustomProviderId
            ? {
                ...provider,
                modelsByTab: {
                  ...(provider.modelsByTab ?? createEmptyModelsByTab()),
                  [tab]: sortModels([...(provider.modelsByTab?.[tab] ?? []), newModel]),
                },
              }
            : provider,
        ),
      };
    });

  const deleteOnelinkModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        onelinkModelsByTab: {
          ...current.onelinkModelsByTab,
          [tab]: (current.onelinkModelsByTab[tab] ?? []).filter((m) => m.id !== modelId),
        },
      };
    });

  const deleteAipingModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        aipingModelsByTab: {
          ...current.aipingModelsByTab,
          [tab]: (current.aipingModelsByTab[tab] ?? []).filter((m) => m.id !== modelId),
        },
      };
    });

  const deleteVolcengineModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        volcengineModelsByTab: {
          ...current.volcengineModelsByTab,
          [tab]: (current.volcengineModelsByTab[tab] ?? []).filter((m) => m.id !== modelId),
        },
      };
    });

  const deleteViduModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        viduModelsByTab: {
          ...current.viduModelsByTab,
          [tab]: (current.viduModelsByTab[tab] ?? []).filter((m) => m.id !== modelId),
        },
      };
    });

  const deleteCustomProviderModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        customProviders: current.customProviders.map((provider) =>
          provider.id === current.activeCustomProviderId
            ? {
                ...provider,
                modelsByTab: {
                  ...(provider.modelsByTab ?? createEmptyModelsByTab()),
                  [tab]: (provider.modelsByTab?.[tab] ?? []).filter((m) => m.id !== modelId),
                },
              }
            : provider,
        ),
      };
    });

  const deleteCustomProvider = (providerId) =>
    setState((current) => ({ ...current, customProviders: current.customProviders.filter((provider) => provider.id !== providerId) }));

  const toggleOnelinkModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      const updated = (current.onelinkModelsByTab[tab] ?? []).map((model) => {
        if (model.id !== modelId) return model;
        const nowEnabled = !model.enabled;
        return { ...model, enabled: nowEnabled, isDefault: nowEnabled ? model.isDefault : false, isNew: false, justDisabled: !nowEnabled };
      });
      return {
        ...current,
        onelinkModelsByTab: { ...current.onelinkModelsByTab, [tab]: sortModels(updated) },
      };
    });

  const toggleAipingModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      const updated = (current.aipingModelsByTab[tab] ?? []).map((model) => {
        if (model.id !== modelId) return model;
        const nowEnabled = !model.enabled;
        return { ...model, enabled: nowEnabled, isDefault: nowEnabled ? model.isDefault : false, isNew: false, justDisabled: !nowEnabled };
      });
      return {
        ...current,
        aipingModelsByTab: { ...current.aipingModelsByTab, [tab]: sortModels(updated) },
      };
    });

  const toggleVolcengineModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      const updated = (current.volcengineModelsByTab[tab] ?? []).map((model) => {
        if (model.id !== modelId) return model;
        const nowEnabled = !model.enabled;
        return { ...model, enabled: nowEnabled, isDefault: nowEnabled ? model.isDefault : false, isNew: false, justDisabled: !nowEnabled };
      });
      return {
        ...current,
        volcengineModelsByTab: { ...current.volcengineModelsByTab, [tab]: sortModels(updated) },
      };
    });

  const toggleViduModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      const updated = (current.viduModelsByTab[tab] ?? []).map((model) => {
        if (model.id !== modelId) return model;
        const nowEnabled = !model.enabled;
        return { ...model, enabled: nowEnabled, isDefault: nowEnabled ? model.isDefault : false, isNew: false, justDisabled: !nowEnabled };
      });
      return {
        ...current,
        viduModelsByTab: { ...current.viduModelsByTab, [tab]: sortModels(updated) },
      };
    });

  const toggleCustomProviderModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        customProviders: current.customProviders.map((provider) =>
          provider.id === current.activeCustomProviderId
            ? {
                ...provider,
                modelsByTab: {
                  ...(provider.modelsByTab ?? createEmptyModelsByTab()),
                  [tab]: sortModels(
                    (provider.modelsByTab?.[tab] ?? []).map((model) => {
                      if (model.id !== modelId) return model;
                      const nowEnabled = !model.enabled;
                      return { ...model, enabled: nowEnabled, isDefault: nowEnabled ? model.isDefault : false, isNew: false, justDisabled: !nowEnabled };
                    }),
                  ),
                },
              }
            : provider,
        ),
      };
    });

  const setOnelinkDefaultModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        onelinkModelsByTab: {
          ...current.onelinkModelsByTab,
          [tab]: sortModels(
            (current.onelinkModelsByTab[tab] ?? []).map((model) => ({
              ...model,
              enabled: model.id === modelId ? true : model.enabled,
              isDefault: model.id === modelId,
              isNew: false,
              justDisabled: model.id === modelId ? false : model.justDisabled,
            })),
          ),
        },
      };
    });

  const setAipingDefaultModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        aipingModelsByTab: {
          ...current.aipingModelsByTab,
          [tab]: sortModels(
            (current.aipingModelsByTab[tab] ?? []).map((model) => ({
              ...model,
              enabled: model.id === modelId ? true : model.enabled,
              isDefault: model.id === modelId,
              isNew: false,
              justDisabled: model.id === modelId ? false : model.justDisabled,
            })),
          ),
        },
      };
    });

  const setVolcengineDefaultModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        volcengineModelsByTab: {
          ...current.volcengineModelsByTab,
          [tab]: sortModels(
            (current.volcengineModelsByTab[tab] ?? []).map((model) => ({
              ...model,
              enabled: model.id === modelId ? true : model.enabled,
              isDefault: model.id === modelId,
              isNew: false,
              justDisabled: model.id === modelId ? false : model.justDisabled,
            })),
          ),
        },
      };
    });

  const setViduDefaultModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        viduModelsByTab: {
          ...current.viduModelsByTab,
          [tab]: sortModels(
            (current.viduModelsByTab[tab] ?? []).map((model) => ({
              ...model,
              enabled: model.id === modelId ? true : model.enabled,
              isDefault: model.id === modelId,
              isNew: false,
              justDisabled: model.id === modelId ? false : model.justDisabled,
            })),
          ),
        },
      };
    });

  const setCustomProviderDefaultModel = (modelId) =>
    setState((current) => {
      const tab = current.activeModelTab;
      return {
        ...current,
        customProviders: current.customProviders.map((provider) =>
          provider.id === current.activeCustomProviderId
            ? {
                ...provider,
                modelsByTab: {
                  ...(provider.modelsByTab ?? createEmptyModelsByTab()),
                  [tab]: sortModels(
                    (provider.modelsByTab?.[tab] ?? []).map((model) => ({
                      ...model,
                      enabled: model.id === modelId ? true : model.enabled,
                      isDefault: model.id === modelId,
                      isNew: false,
                      justDisabled: model.id === modelId ? false : model.justDisabled,
                    })),
                  ),
                },
              }
            : provider,
        ),
      };
    });

  const toggleCustomProvider = (providerId) =>
    setState((current) => ({
      ...current,
      customProviders: current.customProviders.map((provider) =>
        provider.id === providerId && provider.configured ? { ...provider, enabled: !provider.enabled } : provider,
      ),
    }));

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const { type, id } = confirmDelete;
    try {
      if (type === 'onelinkModel') {
        deleteOnelinkModel(id);
      } else if (type === 'aipingModel') {
        deleteAipingModel(id);
      } else if (type === 'volcengineModel') {
        deleteVolcengineModel(id);
      } else if (type === 'viduModel') {
        deleteViduModel(id);
      } else if (type === 'customProviderModel') {
        deleteCustomProviderModel(id);
      } else if (type === 'customProvider') {
        await apiDeleteCustomProvider(id);
        deleteCustomProvider(id);
      }
      setConfirmDelete(null);
    } catch (error) {
      showToast('error', error?.message || '删除失败');
    }
  };

  const renderChildModal = () => {
    switch (state.childView) {
      case 'onelink-config':
        return (
          <ConfigModelModal
            title="配置OneLinkAI API"
            apiValue={state.onelinkApiKey}
            apiPlaceholder={state.onelinkApiKeyMasked || '输入你的API'}
            onApiChange={(event) => updateState('onelinkApiKey', event.target.value)}
            watermarkSettings={[
              {
                key: 'image-watermark',
                label: '图片 AI 水印',
                description: '默认关闭；开启后，支持该能力的图片模型会生成带 AI 水印的资产。',
                enabled: state.onelinkImageWatermarkEnabled,
                onToggle: () => updateState('onelinkImageWatermarkEnabled', !state.onelinkImageWatermarkEnabled),
              },
              {
                key: 'video-watermark',
                label: '视频 AI 水印',
                description: '默认关闭；开启后，支持该能力的视频模型会生成带 AI 水印的资产。',
                enabled: state.onelinkVideoWatermarkEnabled,
                onToggle: () => updateState('onelinkVideoWatermarkEnabled', !state.onelinkVideoWatermarkEnabled),
              },
            ]}
            activeTab={state.activeModelTab}
            onChangeTab={(tab) => updateState('activeModelTab', tab)}
            modelsByTab={state.onelinkModelsByTab}
            onAddModel={() => updateState('childView', 'edit-onelink-model')}
            onCancel={closeChild}
            onSave={saveOneLinkConfig}
            onToggleModel={toggleOnelinkModel}
            onSetDefaultModel={setOnelinkDefaultModel}
            onDeleteModel={(id) => requestDelete('onelinkModel', id)}
            onTest={() => testConnection('onelink')}
          />
        );
      case 'edit-onelink-model':
        return (
          <EditModelModal
            draft={state.onelinkModelDraft}
            title="添加模型"
            onChange={(field, value) => updateDraft('onelinkModelDraft', field, value)}
            onCancel={() => updateState('childView', 'onelink-config')}
            onSave={addOnelinkModel}
          />
        );
      case 'aiping-config':
        return (
          <ConfigModelModal
            title="配置 AI Ping API"
            apiValue={state.aipingApiKey}
            apiPlaceholder={state.aipingApiKeyMasked || '输入你的API'}
            onApiChange={(event) => updateState('aipingApiKey', event.target.value)}
            helperText={AIPING_PLACEHOLDER_NOTE}
            tabs={['配音模型']}
            activeTab={state.activeModelTab}
            onChangeTab={(tab) => updateState('activeModelTab', tab)}
            modelsByTab={state.aipingModelsByTab}
            onAddModel={() => updateState('childView', 'edit-aiping-model')}
            onCancel={closeChild}
            onSave={saveAiPingConfig}
            onToggleModel={toggleAipingModel}
            onSetDefaultModel={setAipingDefaultModel}
            onDeleteModel={(id) => requestDelete('aipingModel', id)}
            onTest={() => testConnection('aiping')}
          />
        );
      case 'edit-aiping-model':
        return (
          <EditModelModal
            draft={state.aipingModelDraft}
            title="添加模型"
            onChange={(field, value) => updateDraft('aipingModelDraft', field, value)}
            onCancel={() => updateState('childView', 'aiping-config')}
            onSave={addAipingModel}
          />
        );
      case 'volcengine-config':
        return (
          <ConfigModelModal
            title="配置 Volcengine API"
            apiValue={state.volcengineArkApiKey}
            apiPlaceholder={state.volcengineArkApiKeyMasked || '输入 Ark API Key'}
            onApiChange={(event) => updateState('volcengineArkApiKey', event.target.value)}
            helperText={VOLCENGINE_PLACEHOLDER_NOTE}
            extraContent={(
              <div className="flex flex-col gap-[12px] self-stretch">
                <Field label="Ark Base URL">
                  <TextInput
                    value={state.volcengineArkBaseUrl}
                    onChange={(event) => updateState('volcengineArkBaseUrl', event.target.value)}
                    placeholder={VOLCENGINE_ARK_DEFAULT_BASE_URL}
                  />
                </Field>
                <Field label="Voice API Key">
                  <TextInput
                    value={state.volcengineVoiceApiKey}
                    onChange={(event) => updateState('volcengineVoiceApiKey', event.target.value)}
                    placeholder={state.volcengineVoiceApiKeyMasked || '输入 Voice API Key'}
                  />
                </Field>
                <Field label="Voice Base URL">
                  <TextInput
                    value={state.volcengineVoiceBaseUrl}
                    onChange={(event) => updateState('volcengineVoiceBaseUrl', event.target.value)}
                    placeholder={VOLCENGINE_VOICE_DEFAULT_BASE_URL}
                  />
                </Field>
              </div>
            )}
            activeTab={state.activeModelTab}
            onChangeTab={(tab) => updateState('activeModelTab', tab)}
            modelsByTab={state.volcengineModelsByTab}
            onAddModel={() => updateState('childView', 'edit-volcengine-model')}
            onCancel={closeChild}
            onSave={saveVolcengineConfig}
            onToggleModel={toggleVolcengineModel}
            onSetDefaultModel={setVolcengineDefaultModel}
            onDeleteModel={(id) => requestDelete('volcengineModel', id)}
            onTest={() => testConnection('volcengine')}
          />
        );
      case 'edit-volcengine-model':
        return (
          <EditModelModal
            draft={state.volcengineModelDraft}
            title="添加模型"
            onChange={(field, value) => updateDraft('volcengineModelDraft', field, value)}
            onCancel={() => updateState('childView', 'volcengine-config')}
            onSave={addVolcengineModel}
          />
        );
      case 'vidu-config':
        return (
          <ConfigModelModal
            title="配置 Vidu API"
            apiValue={state.viduApiKey}
            apiPlaceholder={state.viduApiKeyMasked || '输入你的API'}
            onApiChange={(event) => updateState('viduApiKey', event.target.value)}
            helperText={VIDU_PLACEHOLDER_NOTE}
            tabs={['图片模型', '视频模型']}
            activeTab={state.activeModelTab}
            onChangeTab={(tab) => updateState('activeModelTab', tab)}
            modelsByTab={state.viduModelsByTab}
            onAddModel={() => updateState('childView', 'edit-vidu-model')}
            onCancel={closeChild}
            onSave={saveViduConfig}
            onToggleModel={toggleViduModel}
            onSetDefaultModel={setViduDefaultModel}
            onDeleteModel={(id) => requestDelete('viduModel', id)}
            onTest={() => testConnection('vidu')}
          />
        );
      case 'edit-vidu-model':
        return (
          <EditModelModal
            draft={state.viduModelDraft}
            title="添加模型"
            onChange={(field, value) => updateDraft('viduModelDraft', field, value)}
            onCancel={() => updateState('childView', 'vidu-config')}
            onSave={addViduModel}
          />
        );
      case 'custom-provider-form':
        return <CustomProviderModal draft={state.customProviderDraft} onChange={updateCustomProviderDraft} onCancel={closeChild} onAdd={addCustomProvider} />;
      case 'custom-provider-model-config':
        return (
          <ConfigModelModal
            title="配置自定义API"
            apiValue={customApiKey}
            apiPlaceholder=""
            apiDisabled
            activeTab={state.activeModelTab}
            onChangeTab={(tab) => updateState('activeModelTab', tab)}
            modelsByTab={activeCustomProvider?.modelsByTab ?? createEmptyModelsByTab()}
            onAddModel={() => updateState('childView', 'edit-custom-model')}
            onCancel={closeChild}
            onSave={saveCustomProviderModelConfig}
            onToggleModel={toggleCustomProviderModel}
            onSetDefaultModel={setCustomProviderDefaultModel}
            onDeleteModel={(id) => requestDelete('customProviderModel', id)}
            onTest={() => testConnection(activeCustomProvider?.id)}
          />
        );
      case 'edit-custom-model':
        return (
          <EditModelModal
            draft={state.customProviderModelDraft}
            title="添加模型"
            onChange={(field, value) => updateDraft('customProviderModelDraft', field, value)}
            onCancel={() => updateState('childView', 'custom-provider-model-config')}
            onSave={addCustomProviderModel}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <FloatingToast toasts={toasts} />
      {confirmDelete && (
        <ConfirmDeleteModal
          onConfirm={handleConfirmDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-surface-overlay p-[24px] backdrop-blur-[20px]" onClick={closeMain}>
        <div className="relative overflow-hidden rounded-2xl" onClick={(event) => event.stopPropagation()}>
          <MainModal
            onelinkConfigured={Boolean(state.onelinkProviderId)}
            onelinkEnabled={state.onelinkEnabled}
            onelinkModelsByTab={state.onelinkModelsByTab}
            onelinkCreatedDate={state.onelinkCreatedDate}
            aipingConfigured={Boolean(state.aipingProviderId)}
            aipingEnabled={state.aipingEnabled}
            aipingModelsByTab={state.aipingModelsByTab}
            aipingCreatedDate={state.aipingCreatedDate}
            volcengineConfigured={Boolean(state.volcengineProviderId)}
            volcengineEnabled={state.volcengineEnabled}
            volcengineModelsByTab={state.volcengineModelsByTab}
            volcengineCreatedDate={state.volcengineCreatedDate}
            viduConfigured={Boolean(state.viduProviderId)}
            viduEnabled={state.viduEnabled}
            viduModelsByTab={state.viduModelsByTab}
            viduCreatedDate={state.viduCreatedDate}
            onClose={closeMain}
            onOpenOneLink={openOneLinkConfig}
            onOpenAiPing={openAiPingConfig}
            onOpenVolcengine={openVolcengineConfig}
            onOpenVidu={openViduConfig}
            onOpenCustomProvider={openCustomProviderForm}
            onComplete={closeMain}
            onEditOneLink={openOneLinkConfig}
            onEditAiPing={openAiPingConfig}
            onEditVolcengine={openVolcengineConfig}
            onEditVidu={openViduConfig}
            onToggleOneLink={() =>
              setState((current) => {
                if (!current.onelinkProviderId) return { ...current, childView: 'onelink-config' };
                return { ...current, onelinkEnabled: !current.onelinkEnabled };
              })
            }
            onToggleAiPing={() =>
              setState((current) => {
                if (!current.aipingProviderId) {
                  return { ...current, childView: 'aiping-config', activeModelTab: '配音模型' };
                }
                return { ...current, aipingEnabled: !current.aipingEnabled };
              })
            }
            onToggleVolcengine={() =>
              setState((current) => {
                if (!current.volcengineProviderId) {
                  return { ...current, childView: 'volcengine-config', activeModelTab: '对话模型' };
                }
                return { ...current, volcengineEnabled: !current.volcengineEnabled };
              })
            }
            onToggleVidu={() =>
              setState((current) => {
                if (!current.viduProviderId) {
                  return { ...current, childView: 'vidu-config', activeModelTab: '图片模型' };
                }
                return { ...current, viduEnabled: !current.viduEnabled };
              })
            }
            customProviders={state.customProviders}
            canAddCustomProvider={canAddCustomProvider}
            onEditCustomProvider={openCustomProviderConfig}
            onToggleCustomProvider={toggleCustomProvider}
            onDeleteCustomProvider={(id) => requestDelete('customProvider', id)}
            onTestOneLink={testConnection}
            onTestAiPing={testConnection}
            onTestVolcengine={testConnection}
            onTestVidu={testConnection}
            onTestCustomProvider={testConnection}
          />

          {state.childView ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-surface-overlay/60 backdrop-blur-[4px]" onClick={closeChild}>
              {renderChildModal()}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

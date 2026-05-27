const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif"
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif"

const RESOLUTION_OPTIONS = ['720p', '1080p', '2K']
const RATIO_OPTIONS = ['16:9', '9:16', '1:1', '4:3']

function ActionButton({ children, variant = 'primary', disabled = false, onClick }) {
  const className = variant === 'accent'
    ? 'border-btn-accent-border bg-btn-accent-bg-normal text-btn-accent-text hover:bg-btn-accent-bg-hover'
    : 'border-btn-primary-border bg-btn-primary-bg-normal text-text-primary hover:bg-btn-primary-bg-hover'

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`h-9 rounded-medium border px-[16px] text-font-size-14 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
      style={{ fontFamily: FONT_MEDIUM }}
    >
      {children}
    </button>
  )
}

function StatusBadge({ status }) {
  const className =
    status === 'completed'
      ? 'border-green-alpha-20 bg-green-alpha-10 text-text-success'
      : status === 'failed'
        ? 'border-red-alpha-20 bg-red-alpha-10 text-text-danger'
        : status === 'rendering'
          ? 'border-blue-alpha-20 bg-blue-alpha-10 text-text-accent'
          : 'border-white-8 bg-white-5 text-text-secondary'

  const label =
    status === 'completed'
      ? '已完成'
      : status === 'failed'
        ? '渲染失败'
        : status === 'rendering'
          ? '正在渲染'
          : '草稿中'

  return (
    <span className={`rounded-full border px-[12px] py-[6px] text-[12px] leading-[16px] ${className}`} style={{ fontFamily: FONT_MEDIUM }}>
      {label}
    </span>
  )
}

export default function RenderResultPanel({
  compositionName,
  resolution,
  aspectRatio,
  status,
  outputUrl,
  savePending,
  renderPending,
  disabled,
  onNameChange,
  onResolutionChange,
  onAspectRatioChange,
  onSave,
  onRender,
  onOpenOutput,
}) {
  return (
    <section className="flex h-full flex-col rounded-[16px] border border-stroke-normal bg-surface-card p-[16px]">
      <div className="mb-[12px] flex items-center justify-between gap-[12px]">
        <div>
          <p className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
            导出设置
          </p>
          <p className="mt-[4px] text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
            保存当前草稿后可提交后端渲染，完成后结果会回写到资产库。
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      <div className="flex flex-col gap-[12px]">
        <label className="flex flex-col gap-[6px]">
          <span className="text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
            成片名称
          </span>
          <input
            value={compositionName}
            onChange={(event) => onNameChange(event.target.value)}
            className="h-9 rounded-medium border border-input-border-normal bg-input-bg-normal px-[12px] text-font-size-14 text-input-text-content [outline:1px_solid_var(--color-stroke-outline)] placeholder:text-input-text-hint focus:border-input-border-focus focus:outline-none"
            style={{ fontFamily: FONT }}
            placeholder="请输入成片名称"
          />
        </label>

        <div className="grid grid-cols-2 gap-[12px]">
          <label className="flex flex-col gap-[6px]">
            <span className="text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
              分辨率
            </span>
            <select
              value={resolution}
              onChange={(event) => onResolutionChange(event.target.value)}
              className="h-9 rounded-medium border border-input-border-normal bg-input-bg-normal px-[12px] text-font-size-14 text-input-text-content [outline:1px_solid_var(--color-stroke-outline)] focus:border-input-border-focus focus:outline-none"
              style={{ fontFamily: FONT }}
            >
              {RESOLUTION_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-[6px]">
            <span className="text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
              画幅比例
            </span>
            <select
              value={aspectRatio}
              onChange={(event) => onAspectRatioChange(event.target.value)}
              className="h-9 rounded-medium border border-input-border-normal bg-input-bg-normal px-[12px] text-font-size-14 text-input-text-content [outline:1px_solid_var(--color-stroke-outline)] focus:border-input-border-focus focus:outline-none"
              style={{ fontFamily: FONT }}
            >
              {RATIO_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-[16px] flex flex-wrap gap-[8px]">
        <ActionButton disabled={disabled || savePending} onClick={onSave}>
          {savePending ? '保存中...' : '保存草稿'}
        </ActionButton>
        <ActionButton variant="accent" disabled={disabled || renderPending} onClick={onRender}>
          {renderPending ? '导出中...' : '导出成片'}
        </ActionButton>
        {outputUrl && (
          <ActionButton onClick={onOpenOutput}>
            查看结果
          </ActionButton>
        )}
      </div>

      <div className="mt-[16px] rounded-[12px] border border-white-8 bg-neutral-300 p-[12px]">
        <p className="text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
          当前结果
        </p>
        <p className="mt-[6px] text-font-size-14 leading-[22px] text-text-primary break-all" style={{ fontFamily: FONT }}>
          {outputUrl || '尚未生成导出文件'}
        </p>
      </div>
    </section>
  )
}

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif"
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif"

function MaterialCard({ item, onAdd, accentText }) {
  return (
    <div className="rounded-[12px] border border-white-8 bg-neutral-300 p-[12px]">
      <div className="flex items-start justify-between gap-[12px]">
        <div className="min-w-0">
          <p className="truncate text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
            {item.label}
          </p>
          <p className="mt-[4px] text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
            {item.meta || '项目素材'}{item.duration ? ` · ${Number(item.duration).toFixed(1)}s` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onAdd(item)}
          className="rounded-medium border border-white-8 bg-white-5 px-[12px] py-[6px] text-[12px] leading-[16px] text-text-primary transition-colors hover:bg-white-8"
          style={{ fontFamily: FONT }}
        >
          {accentText}
        </button>
      </div>
    </div>
  )
}

export default function MaterialLibraryPanel({
  visualMaterials = [],
  audioMaterials = [],
  onAddVisual,
  onAddAudio,
}) {
  return (
    <section className="flex h-full flex-col rounded-[16px] border border-stroke-normal bg-surface-card p-[16px]">
      <div className="mb-[12px]">
        <p className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
          素材池
        </p>
        <p className="mt-[4px] text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
          汇总项目中的分镜图、分镜视频、视频片段、配音与资产素材，可继续追加到时间线。
        </p>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-[16px] overflow-hidden xl:grid-cols-2">
        <div className="flex min-h-0 flex-col rounded-[12px] border border-white-8 bg-neutral-300 p-[12px]">
          <div className="mb-[10px] flex items-center justify-between gap-[12px]">
            <p className="text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
              视觉素材
            </p>
            <span className="text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
              {visualMaterials.length} 项
            </span>
          </div>
          <div className="flex-1 overflow-auto pr-[4px]">
            <div className="flex flex-col gap-[10px]">
              {visualMaterials.map((item) => (
                <MaterialCard key={item.id} item={item} onAdd={onAddVisual} accentText="加入时间线" />
              ))}
              {visualMaterials.length === 0 && (
                <p className="text-font-size-12 leading-[20px] text-text-secondary" style={{ fontFamily: FONT }}>
                  暂无可用视觉素材。
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-col rounded-[12px] border border-white-8 bg-neutral-300 p-[12px]">
          <div className="mb-[10px] flex items-center justify-between gap-[12px]">
            <p className="text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
              音频素材
            </p>
            <span className="text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
              {audioMaterials.length} 项
            </span>
          </div>
          <div className="flex-1 overflow-auto pr-[4px]">
            <div className="flex flex-col gap-[10px]">
              {audioMaterials.map((item) => (
                <MaterialCard key={item.id} item={item} onAdd={onAddAudio} accentText="加入音轨" />
              ))}
              {audioMaterials.length === 0 && (
                <p className="text-font-size-12 leading-[20px] text-text-secondary" style={{ fontFamily: FONT }}>
                  暂无可用音频素材。
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

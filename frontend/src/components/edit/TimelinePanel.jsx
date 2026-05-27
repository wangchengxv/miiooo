const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif"
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif"

export default function TimelinePanel({
  visuals = [],
  currentVisualId,
  subtitleMap = new Map(),
  audioCountMap = new Map(),
  onMove,
  onRemove,
  onSelect,
  onSubtitleChange,
}) {
  return (
    <section className="flex h-full flex-col rounded-[16px] border border-stroke-normal bg-surface-card p-[16px]">
      <div className="mb-[12px] flex items-center justify-between gap-[12px]">
        <div>
          <p className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
            时间线
          </p>
          <p className="mt-[4px] text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
            第一版支持顺序调整、删除片段、编辑字幕文案。
          </p>
        </div>
        <div className="rounded-medium border border-white-8 bg-white-5 px-[12px] py-[6px] text-[12px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
          共 {visuals.length} 段
        </div>
      </div>

      <div className="flex-1 overflow-auto pr-[4px]">
        <div className="flex flex-col gap-[12px]">
          {visuals.map((item, index) => {
            const subtitle = subtitleMap.get(item.id)
            const audioCount = audioCountMap.get(item.id) || 0

            return (
              <div
                key={item.id}
                className={`rounded-[12px] border p-[12px] transition-colors ${
                  item.id === currentVisualId
                    ? 'border-blue-alpha-40 bg-blue-alpha-10'
                    : 'border-white-8 bg-neutral-300'
                }`}
              >
                <div className="flex items-start justify-between gap-[12px]">
                  <button
                    type="button"
                    onClick={() => onSelect(item.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
                      {index + 1}. {item.label}
                    </p>
                    <p className="mt-[4px] text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
                      {item.type === 'video' ? '视频轨' : '图片轨'} · {Number(item.duration).toFixed(1)}s · 配音 {audioCount} 条
                    </p>
                  </button>

                  <div className="flex items-center gap-[8px]">
                    <button
                      type="button"
                      onClick={() => onMove(item.id, 'left')}
                      className="rounded-medium border border-white-8 bg-white-5 px-[10px] py-[6px] text-[12px] leading-[16px] text-text-secondary transition-colors hover:bg-white-8 hover:text-text-primary"
                      style={{ fontFamily: FONT }}
                    >
                      左移
                    </button>
                    <button
                      type="button"
                      onClick={() => onMove(item.id, 'right')}
                      className="rounded-medium border border-white-8 bg-white-5 px-[10px] py-[6px] text-[12px] leading-[16px] text-text-secondary transition-colors hover:bg-white-8 hover:text-text-primary"
                      style={{ fontFamily: FONT }}
                    >
                      右移
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      className="rounded-medium border border-red-alpha-20 bg-red-alpha-10 px-[10px] py-[6px] text-[12px] leading-[16px] text-text-danger transition-colors hover:bg-red-alpha-20"
                      style={{ fontFamily: FONT }}
                    >
                      删除
                    </button>
                  </div>
                </div>

                <div className="mt-[12px] rounded-medium border border-input-border-normal bg-input-bg-normal p-[10px]">
                  <p className="mb-[6px] text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
                    字幕文案
                  </p>
                  <textarea
                    value={subtitle?.text || ''}
                    onChange={(event) => onSubtitleChange(subtitle?.id, event.target.value)}
                    placeholder="当前片段暂无字幕，可在这里补充。"
                    className="min-h-[72px] w-full resize-none bg-transparent text-font-size-14 leading-[22px] text-input-text-content placeholder:text-input-text-hint focus:outline-none"
                    style={{ fontFamily: FONT }}
                  />
                </div>
              </div>
            )
          })}

          {visuals.length === 0 && (
            <div className="rounded-[12px] border border-dashed border-white-8 bg-white-5 px-[16px] py-[24px] text-center">
              <p className="text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
                还没有视觉轨片段
              </p>
              <p className="mt-[6px] text-font-size-12 leading-[20px] text-text-secondary" style={{ fontFamily: FONT }}>
                页面首次进入会自动按分镜生成初版时间线，你也可以从右侧素材池继续追加素材。
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

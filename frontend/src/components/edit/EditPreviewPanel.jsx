const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif"
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif"

function getStatusText(status) {
  if (status === 'rendering') return '正在渲染'
  if (status === 'completed') return '已完成'
  if (status === 'failed') return '渲染失败'
  if (status === 'saving') return '保存中'
  if (status === 'exporting') return '导出中'
  return '草稿中'
}

export default function EditPreviewPanel({
  currentVisual,
  currentSubtitle,
  compositionStatus,
  projectName,
}) {
  return (
    <section className="flex h-full flex-col rounded-[16px] border border-stroke-normal bg-surface-card p-[16px]">
      <div className="mb-[12px] flex items-center justify-between gap-[12px]">
        <div className="min-w-0">
          <p className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
            预览窗口
          </p>
          <p className="mt-[4px] truncate text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
            {projectName ? `项目「${projectName}」当前片段预览` : '当前片段预览'}
          </p>
        </div>
        <span
          className={`rounded-full border px-[12px] py-[6px] text-[12px] leading-[16px] ${
            compositionStatus === 'completed'
              ? 'border-green-alpha-20 bg-green-alpha-10 text-text-success'
              : compositionStatus === 'failed'
                ? 'border-red-alpha-20 bg-red-alpha-10 text-text-danger'
                : compositionStatus === 'rendering'
                  ? 'border-blue-alpha-20 bg-blue-alpha-10 text-text-accent'
                  : 'border-white-8 bg-white-5 text-text-secondary'
          }`}
          style={{ fontFamily: FONT_MEDIUM }}
        >
          {getStatusText(compositionStatus)}
        </span>
      </div>

      <div className="relative flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-[12px] border border-white-8 bg-surface-toolbar">
        {!currentVisual && (
          <div className="flex flex-col items-center gap-[8px] px-[24px] text-center">
            <p className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
              暂无预览片段
            </p>
            <p className="text-font-size-14 leading-[22px] text-text-secondary" style={{ fontFamily: FONT }}>
              先从自动时间线或素材池中生成一条视觉轨，即可在这里预览。
            </p>
          </div>
        )}

        {currentVisual?.type === 'video' && currentVisual?.url && (
          <video
            key={currentVisual.id}
            src={currentVisual.url}
            controls
            className="h-full w-full bg-black object-contain"
          />
        )}

        {currentVisual?.type === 'image' && currentVisual?.url && (
          <img
            src={currentVisual.url}
            alt={currentVisual.label || '预览素材'}
            className="h-full w-full object-contain"
          />
        )}

        {currentSubtitle && (
          <div className="pointer-events-none absolute inset-x-[24px] bottom-[24px] flex justify-center">
            <div className="rounded-[12px] bg-black-50 px-[16px] py-[10px] text-center backdrop-blur-[8px]">
              <p className="text-font-size-14 leading-[22px] text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
                {currentSubtitle.text}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="mt-[12px] flex items-center justify-between gap-[12px]">
        <div className="min-w-0">
          <p className="truncate text-font-size-14 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
            {currentVisual?.label || '等待素材'}
          </p>
          <p className="mt-[4px] truncate text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
            {currentVisual?.meta || '支持分镜视频、分镜图和项目资产'}
          </p>
        </div>
        <div className="rounded-medium border border-white-8 bg-white-5 px-[12px] py-[6px] text-[12px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
          {currentVisual?.duration ? `${Number(currentVisual.duration).toFixed(1)}s` : '未设置时长'}
        </div>
      </div>
    </section>
  )
}

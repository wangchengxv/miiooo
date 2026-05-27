const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif"
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif"

export default function EditEmptyState({
  title = '暂无可剪辑素材',
  description = '请先在分镜中生成图片或视频，再回来进行剪辑成片。',
}) {
  return (
    <div className="flex min-h-[220px] items-center justify-center rounded-[16px] border border-stroke-normal bg-surface-card px-[24px] py-[24px]">
      <div className="flex max-w-[420px] flex-col items-center gap-[12px] text-center">
        <div className="flex h-[56px] w-[56px] items-center justify-center rounded-full border border-white-8 bg-white-5">
          <span className="text-[24px] leading-none text-text-secondary">剪</span>
        </div>
        <h3 className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT_MEDIUM }}>
          {title}
        </h3>
        <p className="text-font-size-14 leading-[22px] text-text-secondary" style={{ fontFamily: FONT }}>
          {description}
        </p>
      </div>
    </div>
  )
}

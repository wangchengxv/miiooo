const DEFAULT_SEGMENT_DURATION = 4

export const DEFAULT_SUBTITLE_STYLE = {
  enabled: true,
  position: 'bottom',
  font_size: 26,
  font_color: '#FFFFFF',
  outline_color: '#111111',
  outline_width: 2,
  background: true,
  background_color: '#000000',
  background_opacity: 0.45,
  entries: [],
}

function createItemId(prefix = 'timeline') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

function normalizeDuration(value, fallback = DEFAULT_SEGMENT_DURATION) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value.replace(/s$/i, '').trim())
    if (Number.isFinite(parsed) && parsed > 0) return parsed
  }
  return fallback
}

function sortStoryboards(storyboards = []) {
  return [...storyboards].sort((left, right) => {
    const numberDiff = (left?.number || 0) - (right?.number || 0)
    if (numberDiff !== 0) return numberDiff
    return (left?.sortOrder || 0) - (right?.sortOrder || 0)
  })
}

function buildStoryboardSubtitleText(storyboard) {
  if (typeof storyboard?.voiceover === 'string' && storyboard.voiceover.trim()) {
    return storyboard.voiceover.trim()
  }
  if (Array.isArray(storyboard?.narration?.segments)) {
    const text = storyboard.narration.segments
      .map((segment) => segment?.value || '')
      .join('')
      .trim()
    if (text) return text
  }
  if (typeof storyboard?.description === 'string' && storyboard.description.trim()) {
    return storyboard.description.trim()
  }
  return ''
}

export function flattenProjectAssetGroups(groups = {}) {
  return [
    ...(Array.isArray(groups.chars) ? groups.chars : []),
    ...(Array.isArray(groups.scenes) ? groups.scenes : []),
    ...(Array.isArray(groups.props) ? groups.props : []),
    ...(Array.isArray(groups.storyboard_img) ? groups.storyboard_img : []),
    ...(Array.isArray(groups.storyboard_video) ? groups.storyboard_video : []),
    ...(Array.isArray(groups.audio) ? groups.audio : []),
    ...(Array.isArray(groups.final) ? groups.final : []),
  ]
}

export function recalculateTimeline(items = []) {
  const visuals = items.filter((item) => item.track === 'visual')
  const others = items.filter((item) => item.track !== 'visual')
  const visualMap = new Map()
  let cursor = 0

  const nextVisuals = visuals.map((item) => {
    const next = {
      ...item,
      start: cursor,
      duration: normalizeDuration(item.duration),
    }
    cursor += next.duration
    visualMap.set(next.id, next)
    return next
  })

  const nextOthers = others.map((item) => {
    const linkedVisual = item.linked_visual_id ? visualMap.get(item.linked_visual_id) : null
    if (!linkedVisual) {
      return {
        ...item,
        start: Math.max(0, Number(item.start) || 0),
        duration: normalizeDuration(item.duration),
      }
    }
    return {
      ...item,
      start: linkedVisual.start,
      duration:
        item.track === 'subtitle'
          ? linkedVisual.duration
          : normalizeDuration(item.duration, linkedVisual.duration),
    }
  })

  return [...nextVisuals, ...nextOthers]
}

export function buildAutoTimeline({ storyboards = [], audioClips = [], videoClips = [] }) {
  const sorted = sortStoryboards(storyboards)
  const audioByStoryboardId = new Map(
    audioClips.filter((item) => item.storyboardId).map((item) => [item.storyboardId, item])
  )
  const videoByStoryboardId = new Map(
    videoClips.filter((item) => item.storyboardId).map((item) => [item.storyboardId, item])
  )
  const timeline = []

  sorted.forEach((storyboard) => {
    const audioClip = audioByStoryboardId.get(storyboard.id)
    const videoClip = videoByStoryboardId.get(storyboard.id)
    const visualUrl = videoClip?.videoUrl || storyboard?.storyboardVideo?.url || storyboard?.storyboardImage?.url
    const visualType =
      videoClip?.videoUrl || storyboard?.storyboardVideo?.url
        ? 'video'
        : storyboard?.storyboardImage?.url
          ? 'image'
          : null

    if (!visualUrl || !visualType) {
      return
    }

    const visualId = createItemId('visual')
    const visualClipId =
      visualType === 'video'
        ? (videoClip?.id || storyboard?.storyboardVideo?.assetId || storyboard?.storyboardVideo?.id)
        : (storyboard?.id || storyboard?.storyboardImage?.assetId || storyboard?.storyboardImage?.id)

    if (!visualClipId) return

    const visualDuration = normalizeDuration(
      visualType === 'video'
        ? (videoClip?.duration || storyboard?.storyboardVideo?.duration)
        : (audioClip?.duration || storyboard?.params?.duration)
    )

    timeline.push({
      id: visualId,
      track: 'visual',
      type: visualType,
      clip_id: visualClipId,
      source_kind: visualType === 'video' ? 'video_clip' : 'storyboard',
      source_id: storyboard.id,
      start: 0,
      duration: visualDuration,
      label: visualType === 'video' ? `镜头 ${storyboard.number} 视频` : `镜头 ${storyboard.number} 分镜图`,
      url: visualUrl,
      shot_number: storyboard.number,
    })

    if (audioClip?.id && audioClip.audioUrl) {
      timeline.push({
        id: createItemId('audio'),
        track: 'audio',
        type: 'audio',
        clip_id: audioClip.id,
        source_kind: 'audio_clip',
        source_id: audioClip.storyboardId || audioClip.id,
        linked_visual_id: visualId,
        start: 0,
        duration: normalizeDuration(audioClip.duration, visualDuration),
        label: `配音 · 镜头 ${storyboard.number}`,
        url: audioClip.audioUrl,
        text: audioClip.text,
        shot_number: storyboard.number,
      })
    }

    const subtitleText = buildStoryboardSubtitleText(storyboard)
    if (subtitleText) {
      timeline.push({
        id: createItemId('subtitle'),
        track: 'subtitle',
        type: 'subtitle',
        clip_id: createItemId('subtitle-clip'),
        source_kind: 'storyboard',
        source_id: storyboard.id,
        linked_visual_id: visualId,
        start: 0,
        duration: visualDuration,
        label: `字幕 · 镜头 ${storyboard.number}`,
        text: subtitleText,
        shot_number: storyboard.number,
      })
    }
  })

  return recalculateTimeline(timeline)
}

export function hydrateTimeline(rawTimeline = [], { storyboards = [], audioClips = [], videoClips = [] } = {}) {
  if (!Array.isArray(rawTimeline) || rawTimeline.length === 0) {
    return []
  }

  const storyboardMap = new Map(storyboards.map((item) => [item.id, item]))
  const audioMap = new Map(audioClips.map((item) => [item.id, item]))
  const videoMap = new Map(videoClips.map((item) => [item.id, item]))

  const hydrated = rawTimeline.map((item) => {
    const storyboard = storyboardMap.get(item.source_id) || storyboardMap.get(item.clip_id)
    const audioClip = audioMap.get(item.clip_id)
    const videoClip = videoMap.get(item.clip_id)

    let url = item.url || null
    if (!url) {
      if (item.type === 'audio') {
        url = audioClip?.audioUrl || null
      } else if (item.type === 'video') {
        url = videoClip?.videoUrl || storyboard?.storyboardVideo?.url || null
      } else if (item.type === 'image') {
        url = storyboard?.storyboardImage?.url || null
      }
    }

    let text = item.text || ''
    if (!text && item.track === 'subtitle') {
      text = audioClip?.text || buildStoryboardSubtitleText(storyboard)
    }

    return {
      ...item,
      id: item.id || createItemId(item.track || 'timeline'),
      track: item.track || (item.type === 'audio' ? 'audio' : item.type === 'subtitle' ? 'subtitle' : 'visual'),
      start: Math.max(0, Number(item.start) || 0),
      duration: normalizeDuration(item.duration),
      label: item.label || '',
      url,
      text,
      source_kind: item.source_kind || (item.type === 'audio' ? 'audio_clip' : storyboard ? 'storyboard' : 'asset'),
      source_id: item.source_id || storyboard?.id || item.clip_id,
      shot_number: item.shot_number ?? storyboard?.number ?? null,
      linked_visual_id: item.linked_visual_id || null,
    }
  })

  return recalculateTimeline(hydrated)
}

export function mergeTimelineWithSubtitleEntries(baseTimeline = [], subtitleStyle = {}, context = {}) {
  const subtitleEntries = hydrateTimeline(
    Array.isArray(subtitleStyle?.entries) ? subtitleStyle.entries : [],
    context
  ).filter((item) => item.track === 'subtitle')

  return recalculateTimeline([
    ...baseTimeline.filter((item) => item.track !== 'subtitle'),
    ...subtitleEntries,
  ])
}

export function serializeCompositionPayload({
  timeline = [],
  name,
  resolution,
  aspectRatio,
  subtitleStyle = DEFAULT_SUBTITLE_STYLE,
}) {
  const visualAndAudioTimeline = timeline
    .filter((item) => item.track === 'visual' || item.track === 'audio')
    .map((item) => ({
      type: item.type,
      clip_id: item.clip_id,
      start: Number(item.start) || 0,
      duration: normalizeDuration(item.duration),
      track: item.track,
      source_kind: item.source_kind || undefined,
      source_id: item.source_id || undefined,
      linked_visual_id: item.linked_visual_id || undefined,
      label: item.label || undefined,
      url: item.url || undefined,
      text: item.text || undefined,
      shot_number: item.shot_number ?? undefined,
    }))

  const subtitleEntries = timeline
    .filter((item) => item.track === 'subtitle')
    .map((item) => ({
      id: item.id,
      type: 'subtitle',
      clip_id: item.clip_id || createItemId('subtitle-clip'),
      start: Number(item.start) || 0,
      duration: normalizeDuration(item.duration),
      track: 'subtitle',
      source_kind: item.source_kind || 'storyboard',
      source_id: item.source_id || '',
      linked_visual_id: item.linked_visual_id || null,
      label: item.label || '',
      text: item.text || '',
      shot_number: item.shot_number ?? null,
    }))

  return {
    name: name?.trim() || '未命名成片',
    timeline: visualAndAudioTimeline,
    resolution: resolution || '1080p',
    aspect_ratio: aspectRatio || '16:9',
    subtitle_style: {
      ...DEFAULT_SUBTITLE_STYLE,
      ...(subtitleStyle && typeof subtitleStyle === 'object' ? subtitleStyle : {}),
      entries: subtitleEntries,
    },
  }
}

export function buildMaterialLibrary({ storyboards = [], audioClips = [], videoClips = [], projectAssets = [] }) {
  const visualMaterials = []
  const audioMaterials = []

  sortStoryboards(storyboards).forEach((storyboard) => {
    if (storyboard?.storyboardImage?.url) {
      visualMaterials.push({
        id: `storyboard-image-${storyboard.id}`,
        kind: 'visual',
        type: 'image',
        clip_id: storyboard.id,
        source_kind: 'storyboard',
        source_id: storyboard.id,
        label: `镜头 ${storyboard.number} 分镜图`,
        meta: '分镜图',
        url: storyboard.storyboardImage.url,
        duration: normalizeDuration(storyboard?.params?.duration),
        shot_number: storyboard.number,
      })
    }

    if (storyboard?.storyboardVideo?.url && storyboard?.storyboardVideo?.assetId) {
      visualMaterials.push({
        id: `storyboard-video-${storyboard.id}`,
        kind: 'visual',
        type: 'video',
        clip_id: storyboard.storyboardVideo.assetId,
        source_kind: 'video_clip',
        source_id: storyboard.id,
        label: `镜头 ${storyboard.number} 视频`,
        meta: storyboard.storyboardVideo.model || '视频片段',
        url: storyboard.storyboardVideo.url,
        duration: normalizeDuration(storyboard.storyboardVideo.duration, DEFAULT_SEGMENT_DURATION + 1),
        shot_number: storyboard.number,
      })
    }
  })

  videoClips.forEach((clip) => {
    if (!clip?.id || !clip?.videoUrl) return
    if (clip.storyboardId && visualMaterials.some((item) => item.clip_id === clip.id)) return
    visualMaterials.push({
      id: `video-clip-${clip.id}`,
      kind: 'visual',
      type: 'video',
      clip_id: clip.id,
      source_kind: 'video_clip',
      source_id: clip.storyboardId || clip.id,
      label: clip.storyboardId ? '镜头视频片段' : '项目视频片段',
      meta: clip.model || '视频片段',
      url: clip.videoUrl,
      duration: normalizeDuration(clip.duration, DEFAULT_SEGMENT_DURATION + 1),
      shot_number: null,
    })
  })

  audioClips.forEach((clip) => {
    if (!clip?.id || !clip?.audioUrl) return
    audioMaterials.push({
      id: `audio-clip-${clip.id}`,
      kind: 'audio',
      type: 'audio',
      clip_id: clip.id,
      source_kind: 'audio_clip',
      source_id: clip.storyboardId || clip.id,
      label: clip.text ? `配音 · ${clip.text.slice(0, 10)}` : '配音片段',
      meta: clip.voiceId || '配音',
      url: clip.audioUrl,
      duration: normalizeDuration(clip.duration),
      shot_number: null,
      text: clip.text || '',
    })
  })

  projectAssets.forEach((asset) => {
    if (!asset?.id || !asset?.url) return
    if (asset.type === 'image' || asset.type === 'video') {
      visualMaterials.push({
        id: `asset-${asset.id}`,
        kind: 'visual',
        type: asset.type,
        clip_id: asset.id,
        source_kind: 'asset',
        source_id: asset.id,
        label: asset.name || '项目素材',
        meta: asset.category || '项目资产',
        url: asset.url,
        thumbnailUrl: asset.thumbnailUrl || asset.url,
        duration: normalizeDuration(asset.duration, DEFAULT_SEGMENT_DURATION),
        shot_number: null,
      })
    }

    if (asset.type === 'audio') {
      audioMaterials.push({
        id: `asset-audio-${asset.id}`,
        kind: 'audio',
        type: 'audio',
        clip_id: asset.id,
        source_kind: 'asset',
        source_id: asset.id,
        label: asset.name || '项目音频',
        meta: asset.category || '项目资产',
        url: asset.url,
        duration: normalizeDuration(asset.duration),
        shot_number: null,
        text: asset.prompt || '',
      })
    }
  })

  return {
    visualMaterials,
    audioMaterials,
  }
}

export function appendVisualMaterial(timeline = [], material) {
  if (!material?.clip_id || !material?.url) return recalculateTimeline(timeline)
  const nextTimeline = [...timeline]
  const visualId = createItemId('visual')

  nextTimeline.push({
    id: visualId,
    track: 'visual',
    type: material.type === 'video' ? 'video' : 'image',
    clip_id: material.clip_id,
    source_kind: material.source_kind || 'asset',
    source_id: material.source_id || material.clip_id,
    start: 0,
    duration: normalizeDuration(material.duration),
    label: material.label || '视觉素材',
    url: material.url,
    shot_number: material.shot_number ?? null,
  })

  return recalculateTimeline(nextTimeline)
}

export function appendAudioMaterial(timeline = [], material) {
  if (!material?.clip_id || !material?.url) return recalculateTimeline(timeline)
  const nextTimeline = [
    ...timeline,
    {
      id: createItemId('audio'),
      track: 'audio',
      type: 'audio',
      clip_id: material.clip_id,
      source_kind: material.source_kind || 'asset',
      source_id: material.source_id || material.clip_id,
      start: 0,
      duration: normalizeDuration(material.duration),
      label: material.label || '音频素材',
      url: material.url,
      text: material.text || '',
      shot_number: material.shot_number ?? null,
      linked_visual_id: null,
    },
  ]

  return recalculateTimeline(nextTimeline)
}

export function removeTimelineVisual(timeline = [], visualId) {
  if (!visualId) return timeline
  return recalculateTimeline(
    timeline.filter((item) => item.id !== visualId && item.linked_visual_id !== visualId)
  )
}

export function moveTimelineVisual(timeline = [], visualId, direction = 'left') {
  const visuals = timeline.filter((item) => item.track === 'visual')
  const others = timeline.filter((item) => item.track !== 'visual')
  const index = visuals.findIndex((item) => item.id === visualId)
  if (index < 0) return timeline

  const targetIndex = direction === 'left' ? index - 1 : index + 1
  if (targetIndex < 0 || targetIndex >= visuals.length) return timeline

  const nextVisuals = [...visuals]
  const [current] = nextVisuals.splice(index, 1)
  nextVisuals.splice(targetIndex, 0, current)
  return recalculateTimeline([...nextVisuals, ...others])
}

export function updateSubtitleText(timeline = [], subtitleId, text) {
  return timeline.map((item) => (
    item.id === subtitleId
      ? {
          ...item,
          text,
        }
      : item
  ))
}

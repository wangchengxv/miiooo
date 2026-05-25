import { apiRequest, buildApiUrl } from './http'

function formatRelativeTime(value) {
  if (!value) return ''

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  const diffMs = Date.now() - date.getTime()
  const diffMinutes = Math.floor(diffMs / 60000)

  if (diffMinutes < 1) return '刚刚'
  if (diffMinutes < 60) return `${diffMinutes}分钟前`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}小时前`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}天前`

  return date.toLocaleDateString('zh-CN')
}

function normalizeMediaUrl(url) {
  if (!url) return null
  if (/^https?:\/\//.test(url)) return url
  if (url.startsWith('/')) return buildApiUrl(url)
  return buildApiUrl(`/${url}`)
}

function normalizeOverview(overview) {
  const assetCounts = overview?.asset_counts || {}
  const storyboardThumbnails = Array.isArray(overview?.storyboard_thumbnails)
    ? overview.storyboard_thumbnails.map((item) => ({
      id: item.id,
      shotNumber: item.shot_number,
      imageUrl: normalizeMediaUrl(item.image_url),
    }))
    : []

  const episodeProgress = Array.isArray(overview?.episode_progress)
    ? overview.episode_progress.map((item) => ({
      episodeId: item.episode_id,
      title: item.title,
      episodeNumber: item.episode_number,
      storyboardCount: item.storyboard_count,
      imageGeneratedCount: item.image_generated_count,
      videoGeneratedCount: item.video_generated_count,
      thumbnailUrl: normalizeMediaUrl(item.thumbnail_url),
      status: item.status,
      operationHistory: Array.isArray(item.operation_history)
        ? item.operation_history.map((record) => ({
          storyboardId: record.storyboard_id,
          shotNumber: record.shot_number,
          action: record.action,
          actionLabel: record.action_label,
          occurredAt: record.occurred_at,
          description: record.description,
        }))
        : [],
    }))
    : []

  return {
    assetCounts: {
      character: assetCounts.character || 0,
      prop: assetCounts.prop || 0,
      scene: assetCounts.scene || 0,
      storyboard: assetCounts.storyboard || 0,
      image: assetCounts.image || 0,
      video: assetCounts.video || 0,
    },
    storyboardThumbnails,
    episodeProgress,
  }
}

function resolveVisualStyle(style, customStyleDesc) {
  if (typeof style === 'string' && style.startsWith('custom:')) {
    return style
  }
  if (style === 'custom' && customStyleDesc?.trim()) {
    return customStyleDesc.trim()
  }
  return style
}

export function normalizeProject(project) {
  if (!project?.id) return null

  return {
    id: project.id,
    name: project.name || '',
    desc: project.description || '',
    description: project.description || '',
    ratio: project.aspect_ratio || '',
    aspectRatio: project.aspect_ratio || '',
    style: project.visual_style || '',
    visualStyle: project.visual_style || '',
    styleLabel: project.visual_style_label || project.visual_style || '',
    cover: normalizeMediaUrl(project.cover_url),
    coverUrl: normalizeMediaUrl(project.cover_url),
    projectType: project.project_type || '',
    language: project.language || '',
    notes: project.notes || '',
    status: project.status || '',
    date: formatRelativeTime(project.updated_at || project.created_at),
    createdAt: project.created_at || '',
    updatedAt: project.updated_at || '',
  }
}

async function uploadProjectCover(coverFile) {
  if (!coverFile) return null

  const formData = new FormData()
  formData.append('file', coverFile)

  const result = await apiRequest('/api/images/upload', {
    method: 'POST',
    body: formData,
  })

  return result?.url || null
}

function buildCreatePayload(data, coverUrl) {
  return {
    name: data.name?.trim(),
    description: data.desc?.trim() || null,
    aspect_ratio: data.ratio || undefined,
    visual_style: resolveVisualStyle(data.style, data.customStyleDesc),
    project_type: data.projectType || undefined,
    cover_url: coverUrl,
  }
}

function buildUpdatePayload(data) {
  const payload = {}

  if (typeof data?.name === 'string') {
    payload.name = data.name.trim()
  }
  if (typeof data?.desc === 'string') {
    payload.description = data.desc
  }
  if (typeof data?.description === 'string') {
    payload.description = data.description
  }
  if (typeof data?.ratio === 'string') {
    payload.aspect_ratio = data.ratio
  }
  if (typeof data?.aspectRatio === 'string') {
    payload.aspect_ratio = data.aspectRatio
  }
  if (typeof data?.style === 'string') {
    payload.visual_style = resolveVisualStyle(data.style, data.customStyleDesc)
  }
  if (typeof data?.visualStyle === 'string') {
    payload.visual_style = data.visualStyle
  }
  if (typeof data?.coverUrl === 'string') {
    payload.cover_url = data.coverUrl
  }

  return payload
}

export async function apiUpdateProject(projectId, data) {
  const payload = buildUpdatePayload(data)
  if (data?.coverFile) {
    payload.cover_url = await uploadProjectCover(data.coverFile)
  }
  const response = await apiRequest(`/api/projects/${projectId}`, {
    method: 'PATCH',
    body: payload,
  })
  return normalizeProject(response)
}

export async function apiGetProjectOverview(projectId) {
  const response = await apiRequest(`/api/projects/${projectId}/overview`)
  return normalizeOverview(response)
}

export async function apiDeleteProject(projectId) {
  return apiRequest(`/api/projects/${projectId}`, {
    method: 'DELETE',
  })
}

export async function apiCreateProject(data) {
  const coverUrl = await uploadProjectCover(data.coverFile)
  const response = await apiRequest('/api/projects', {
    method: 'POST',
    body: buildCreatePayload(data, coverUrl),
  })
  return normalizeProject(response)
}

export async function apiGetProjects() {
  const response = await apiRequest('/api/projects')
  return Array.isArray(response) ? response.map(normalizeProject).filter(Boolean) : []
}

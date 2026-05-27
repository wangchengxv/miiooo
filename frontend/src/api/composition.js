import { apiRequest, buildApiUrl } from './http'

function normalizeMediaUrl(url) {
  if (!url) return null
  if (/^https?:\/\//.test(url)) return url
  if (url.startsWith('/')) return buildApiUrl(url)
  return buildApiUrl(`/${url}`)
}

function ensureList(response) {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.items)) return response.items
  if (Array.isArray(response?.data)) return response.data
  if (Array.isArray(response?.list)) return response.list
  return []
}

function normalizeDuration(value, fallback = 0) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : fallback
}

export function normalizeAudioClip(clip = {}) {
  return {
    id: clip.id || '',
    projectId: clip.project_id || clip.projectId || '',
    storyboardId: clip.storyboard_id || clip.storyboardId || null,
    text: clip.text || '',
    voiceId: clip.voice_id || clip.voiceId || '',
    audioUrl: normalizeMediaUrl(clip.audio_url || clip.audioUrl || clip.url),
    duration: normalizeDuration(clip.duration),
    speed: normalizeDuration(clip.speed, 1),
    emotion: clip.emotion || '',
    createdAt: clip.created_at || clip.createdAt || '',
    raw: clip,
  }
}

export function normalizeVideoClip(clip = {}) {
  return {
    id: clip.id || '',
    projectId: clip.project_id || clip.projectId || '',
    storyboardId: clip.storyboard_id || clip.storyboardId || null,
    videoUrl: normalizeMediaUrl(clip.video_url || clip.videoUrl || clip.url),
    duration: normalizeDuration(clip.duration),
    model: clip.model || '',
    prompt: clip.prompt || '',
    createdAt: clip.created_at || clip.createdAt || '',
    thumbnailUrl: normalizeMediaUrl(clip.thumbnail_url || clip.thumbnailUrl),
    raw: clip,
  }
}

export function normalizeComposition(composition = {}) {
  return {
    id: composition.id || '',
    projectId: composition.project_id || composition.projectId || '',
    name: composition.name || '未命名成片',
    timeline: Array.isArray(composition.timeline) ? composition.timeline : [],
    subtitleStyle:
      composition.subtitle_style && typeof composition.subtitle_style === 'object'
        ? composition.subtitle_style
        : composition.subtitleStyle && typeof composition.subtitleStyle === 'object'
          ? composition.subtitleStyle
          : null,
    resolution: composition.resolution || '1080p',
    aspectRatio: composition.aspect_ratio || composition.aspectRatio || '16:9',
    status: composition.status || 'draft',
    outputUrl: normalizeMediaUrl(composition.output_url || composition.outputUrl),
    createdAt: composition.created_at || composition.createdAt || '',
    updatedAt: composition.updated_at || composition.updatedAt || '',
    raw: composition,
  }
}

export async function apiGetProjectAudioClips(projectId) {
  if (!projectId) return []
  const response = await apiRequest(`/api/projects/${projectId}/audio-clips`)
  return ensureList(response).map(normalizeAudioClip).filter((item) => item.id)
}

export async function apiGetProjectVideoClips(projectId) {
  if (!projectId) return []
  const response = await apiRequest(`/api/projects/${projectId}/video-clips`)
  return ensureList(response).map(normalizeVideoClip).filter((item) => item.id)
}

export async function apiGetCompositions(projectId) {
  if (!projectId) return []
  const response = await apiRequest(`/api/projects/${projectId}/compositions`)
  return ensureList(response).map(normalizeComposition).filter((item) => item.id)
}

export async function apiCreateComposition(projectId, payload = {}) {
  if (!projectId) return null
  const response = await apiRequest(`/api/projects/${projectId}/compositions`, {
    method: 'POST',
    body: payload,
  })
  return normalizeComposition(response)
}

export async function apiUpdateComposition(projectId, compositionId, patch = {}) {
  if (!projectId || !compositionId) return null
  const response = await apiRequest(`/api/projects/${projectId}/compositions/${compositionId}`, {
    method: 'PATCH',
    body: patch,
  })
  return normalizeComposition(response)
}

export async function apiDeleteComposition(projectId, compositionId) {
  if (!projectId || !compositionId) return null
  return apiRequest(`/api/projects/${projectId}/compositions/${compositionId}`, {
    method: 'DELETE',
  })
}

export async function apiRenderComposition(projectId, compositionId) {
  if (!projectId || !compositionId) return null
  const response = await apiRequest(`/api/projects/${projectId}/compositions/${compositionId}/render`, {
    method: 'POST',
  })
  return normalizeComposition(response)
}

export async function apiPrepareExport(payload = {}) {
  const response = await apiRequest('/api/exports/prepare', {
    method: 'POST',
    body: payload,
  })
  return response || null
}

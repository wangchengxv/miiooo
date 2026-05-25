import { apiRequest, buildApiUrl, clearStoredAuthTokens } from './http'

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
  if (!url || typeof url !== 'string') return null
  if (/^https?:\/\//.test(url)) return url
  if (url.startsWith('/')) return buildApiUrl(url)
  return buildApiUrl(`/${url}`)
}

function normalizeUser(data) {
  if (!data?.id) return null

  return {
    id: data.id,
    name: data.nickname || '',
    nickname: data.nickname || '',
    phone: data.phone || '',
    wechat: data.wechat || '',
    avatarUrl: normalizeMediaUrl(data.avatar_url),
    hasApiConfigured: Boolean(data.has_api_configured),
  }
}

function normalizeNotification(item) {
  if (!item?.id) return null

  return {
    id: item.id,
    title: item.title || '',
    content: item.content || '',
    time: formatRelativeTime(item.created_at),
    createdAt: item.created_at || null,
    unread: !item.is_read,
    type: item.type || 'system',
    link: item.link || null,
  }
}

export async function apiGetCurrentUser() {
  try {
    const data = await apiRequest('/api/auth/me')
    return normalizeUser(data)
  } catch (error) {
    if (error?.status === 401) {
      clearStoredAuthTokens()
      return null
    }
    throw error
  }
}

export async function apiGetNotifications(options = {}) {
  const searchParams = new URLSearchParams()
  if (typeof options.isRead === 'boolean') {
    searchParams.set('is_read', String(options.isRead))
  }
  if (typeof options.limit === 'number' && options.limit > 0) {
    searchParams.set('limit', String(options.limit))
  }

  const requestPath = searchParams.size
    ? `/api/notifications?${searchParams.toString()}`
    : '/api/notifications'

  try {
    const data = await apiRequest(requestPath)
    return Array.isArray(data)
      ? data.map(normalizeNotification).filter(Boolean)
      : []
  } catch (error) {
    if (error?.status === 401) {
      return []
    }
    throw error
  }
}

export async function apiGetNotificationUnreadCount() {
  try {
    const data = await apiRequest('/api/notifications/unread-count')
    return Number.isFinite(data?.count) ? data.count : 0
  } catch (error) {
    if (error?.status === 401) {
      return 0
    }
    throw error
  }
}

export async function apiMarkNotificationRead(notificationId) {
  if (!notificationId) return null

  await apiRequest(`/api/notifications/${notificationId}/read`, {
    method: 'PATCH',
  })

  return notificationId
}

export async function apiMarkAllNotificationsRead() {
  await apiRequest('/api/notifications/read-all', {
    method: 'POST',
  })

  return true
}

export async function apiDeleteNotification(notificationId) {
  if (!notificationId) return null

  await apiRequest(`/api/notifications/${notificationId}`, {
    method: 'DELETE',
  })

  return notificationId
}

export async function apiUpdateUser(data) {
  const payload = {}

  if (typeof data?.name === 'string') {
    payload.nickname = data.name
  }
  if (typeof data?.nickname === 'string') {
    payload.nickname = data.nickname
  }
  if (typeof data?.avatarUrl === 'string') {
    payload.avatar_url = data.avatarUrl
  }

  if (!Object.keys(payload).length) {
    return null
  }

  const response = await apiRequest('/api/users/me', {
    method: 'PATCH',
    body: payload,
  })

  return normalizeUser(response)
}

export async function apiUploadAvatar(file) {
  const formData = new FormData()
  formData.append('file', file)

  const uploadResult = await apiRequest('/api/images/upload', {
    method: 'POST',
    body: formData,
  })

  const avatarUrl = normalizeMediaUrl(uploadResult?.url)
  if (!avatarUrl) {
    return { avatarUrl: null }
  }

  await apiUpdateUser({ avatarUrl })
  return { avatarUrl }
}

export async function apiDeleteAccount() {
  await apiRequest('/api/users/me', {
    method: 'DELETE',
  })
  clearStoredAuthTokens()
}

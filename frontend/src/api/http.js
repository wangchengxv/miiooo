function getDefaultApiBaseUrl() {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return `${window.location.protocol}//${window.location.hostname}:8000`
  }

  return 'http://localhost:8000'
}

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  getDefaultApiBaseUrl()
).replace(/\/$/, '')

const ACCESS_TOKEN_KEY = 'miioo_access_token'
const REFRESH_TOKEN_KEY = 'miioo_refresh_token'
let refreshPromise = null

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

function isBrowser() {
  return typeof window !== 'undefined'
}

function normalizeTokenResponse(data) {
  return {
    accessToken: data?.access_token || '',
    refreshToken: data?.refresh_token || '',
    tokenType: data?.token_type || 'bearer',
  }
}

export function buildApiUrl(path) {
  if (/^https?:\/\//.test(path)) return path
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

async function parseResponseBody(response) {
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    return response.json()
  }

  const text = await response.text()
  return text || null
}

function buildApiError(response, responseBody) {
  const message =
    (responseBody && typeof responseBody === 'object' && responseBody.detail) ||
    (typeof responseBody === 'string' && responseBody) ||
    `请求失败 (${response.status})`

  return new ApiError(message, response.status, responseBody)
}

export function getStoredAccessToken() {
  if (!isBrowser()) return null
  return window.localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function getStoredRefreshToken() {
  if (!isBrowser()) return null
  return window.localStorage.getItem(REFRESH_TOKEN_KEY)
}

export function setStoredAuthTokens({ accessToken, refreshToken }) {
  if (!isBrowser()) return
  if (accessToken) {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  }
  if (refreshToken) {
    window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
  }
}

export function clearStoredAuthTokens() {
  if (!isBrowser()) return
  window.localStorage.removeItem(ACCESS_TOKEN_KEY)
  window.localStorage.removeItem(REFRESH_TOKEN_KEY)
}

async function requestRaw(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    auth = true,
    accessTokenOverride,
  } = options

  const requestHeaders = new Headers(headers)
  const fetchOptions = {
    method,
    headers: requestHeaders,
    credentials: 'include',
  }

  if (auth) {
    const token = accessTokenOverride ?? getStoredAccessToken()
    if (token) {
      requestHeaders.set('Authorization', `Bearer ${token}`)
    }
  }

  if (body instanceof FormData) {
    fetchOptions.body = body
  } else if (body !== undefined) {
    requestHeaders.set('Content-Type', 'application/json')
    fetchOptions.body = JSON.stringify(body)
  }

  const response = await fetch(buildApiUrl(path), fetchOptions)
  const responseBody = await parseResponseBody(response)

  return { response, responseBody }
}

export async function refreshAccessToken() {
  if (refreshPromise) {
    return refreshPromise
  }

  refreshPromise = (async () => {
    const refreshToken = getStoredRefreshToken()
    const { response, responseBody } = await requestRaw('/api/auth/refresh', {
      method: 'POST',
      auth: false,
      body: refreshToken ? { refresh_token: refreshToken } : undefined,
    })

    if (!response.ok) {
      clearStoredAuthTokens()
      throw buildApiError(response, responseBody)
    }

    const tokens = normalizeTokenResponse(responseBody)
    if (!tokens.accessToken) {
      clearStoredAuthTokens()
      throw new ApiError('登录状态刷新失败，请重新登录', 401, responseBody)
    }

    setStoredAuthTokens(tokens)
    return tokens.accessToken
  })().finally(() => {
    refreshPromise = null
  })

  return refreshPromise
}

export async function apiRequest(path, options = {}) {
  const {
    auth = true,
    retryOnAuthError = true,
  } = options

  const { response, responseBody } = await requestRaw(path, options)

  if (response.ok) {
    return responseBody
  }

  const shouldRefresh =
    response.status === 401 &&
    auth &&
    retryOnAuthError &&
    path !== '/api/auth/refresh'

  if (shouldRefresh) {
    try {
      const accessToken = await refreshAccessToken()
      const retryResult = await requestRaw(path, {
        ...options,
        accessTokenOverride: accessToken,
      })

      if (!retryResult.response.ok) {
        throw buildApiError(retryResult.response, retryResult.responseBody)
      }

      return retryResult.responseBody
    } catch (error) {
      if (error instanceof ApiError) {
        throw error
      }
      clearStoredAuthTokens()
      throw new ApiError(error?.message || '登录已过期，请重新登录', 401, null)
    }
  }

  throw buildApiError(response, responseBody)
}

export async function apiDownload(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    auth = true,
    retryOnAuthError = true,
  } = options

  const runDownload = async (accessTokenOverride) => {
    const requestHeaders = new Headers(headers)
    const fetchOptions = {
      method,
      headers: requestHeaders,
      credentials: 'include',
    }

    if (auth) {
      const token = accessTokenOverride ?? getStoredAccessToken()
      if (token) {
        requestHeaders.set('Authorization', `Bearer ${token}`)
      }
    }

    if (body instanceof FormData) {
      fetchOptions.body = body
    } else if (body !== undefined) {
      requestHeaders.set('Content-Type', 'application/json')
      fetchOptions.body = JSON.stringify(body)
    }

    return fetch(buildApiUrl(path), fetchOptions)
  }

  const response = await runDownload()

  if (response.ok) {
    return {
      blob: await response.blob(),
      headers: response.headers,
    }
  }

  const shouldRefresh =
    response.status === 401 &&
    auth &&
    retryOnAuthError &&
    path !== '/api/auth/refresh'

  if (shouldRefresh) {
    try {
      const accessToken = await refreshAccessToken()
      const retryResponse = await runDownload(accessToken)

      if (!retryResponse.ok) {
        const retryBody = await parseResponseBody(retryResponse)
        throw buildApiError(retryResponse, retryBody)
      }

      return {
        blob: await retryResponse.blob(),
        headers: retryResponse.headers,
      }
    } catch (error) {
      if (error instanceof ApiError) {
        throw error
      }
      clearStoredAuthTokens()
      throw new ApiError(error?.message || '登录已过期，请重新登录', 401, null)
    }
  }

  const responseBody = await parseResponseBody(response)
  throw buildApiError(response, responseBody)
}

import {
  apiRequest,
  clearStoredAuthTokens,
  setStoredAuthTokens,
} from './http'

function normalizeTokenResponse(data) {
  return {
    accessToken: data?.access_token || '',
    refreshToken: data?.refresh_token || '',
    tokenType: data?.token_type || 'bearer',
  }
}

export async function sendVerificationCode(phone) {
  const data = await apiRequest('/api/auth/send-code', {
    method: 'POST',
    auth: false,
    body: { phone },
  })

  return {
    success: Boolean(data?.success),
    message: data?.message || '验证码已发送',
    expiresIn: data?.expires_in || 0,
    debugCode: data?.debug_code || null,
  }
}

export async function loginWithPhone(phone, code) {
  const data = await apiRequest('/api/auth/verify-code-login', {
    method: 'POST',
    auth: false,
    body: { phone, code },
  })

  const tokens = normalizeTokenResponse(data)
  setStoredAuthTokens(tokens)
  return tokens
}

export async function loginWithPassword(phone, password) {
  const data = await apiRequest('/api/auth/login', {
    method: 'POST',
    auth: false,
    body: { phone, password },
  })

  const tokens = normalizeTokenResponse(data)
  setStoredAuthTokens(tokens)
  return tokens
}

export async function bindPhone() {
  throw new Error('当前版本暂未接通微信绑定登录，请先使用手机号验证码登录')
}

export async function apiLogout() {
  try {
    await apiRequest('/api/auth/logout', {
      method: 'POST',
    })
  } finally {
    clearStoredAuthTokens()
  }
}

import { apiRequest } from './http'

function normalizeVisualStyleOption(option) {
  if (!option?.value) return null

  return {
    id: option.id || option.value,
    value: option.value,
    label: option.label || option.name || option.value,
    prompt: option.prompt || '',
    color: option.color || null,
    description: option.description || '',
    badge: option.badge || '',
    isBuiltIn: Boolean(option.is_builtin),
    isCustom: Boolean(option.is_custom),
  }
}

export async function apiGetVisualStyleOptions() {
  const response = await apiRequest('/api/user-styles/options')
  return Array.isArray(response) ? response.map(normalizeVisualStyleOption).filter(Boolean) : []
}

export async function apiCreateVisualStyle({ prompt, color }) {
  const normalizedPrompt = prompt?.trim()
  if (!normalizedPrompt) {
    throw new Error('自定义风格描述不能为空')
  }

  const response = await apiRequest('/api/user-styles', {
    method: 'POST',
    body: {
      name: normalizedPrompt.slice(0, 50),
      prompt: normalizedPrompt,
      color: color || null,
    },
  })

  return normalizeVisualStyleOption({
    ...response,
    value: response?.id ? `custom:${response.id}` : '',
    label: response?.name,
    prompt: response?.prompt,
    color: response?.color,
    description: response?.prompt,
    is_builtin: false,
    is_custom: true,
  })
}

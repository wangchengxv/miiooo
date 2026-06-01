import { apiRequest } from './http'

const MODEL_TABS = ['对话模型', '图片模型', '视频模型', '配音模型']
const CATEGORY_TO_TAB = {
  chat: '对话模型',
  image: '图片模型',
  video: '视频模型',
  voice: '配音模型',
}
const TAB_TO_CATEGORY = {
  对话模型: 'chat',
  图片模型: 'image',
  视频模型: 'video',
  配音模型: 'voice',
}
const ONELINK_PROVIDER_NAME = 'OneLinkAI'
const AIPING_PROVIDER_NAME = 'AI Ping'
const AIPING_DEFAULT_BASE_URL = 'https://aiping.cn/api'

function createEmptyModelsByTab() {
  return Object.fromEntries(MODEL_TABS.map((tab) => [tab, []]))
}

function isUuidLike(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''))
}

function isMaskedApiKey(value) {
  return typeof value === 'string' && value.includes('*')
}

function isOnelinkProvider(provider) {
  const providerType = String(provider?.provider_type || '').toLowerCase()
  const name = String(provider?.name || '').toLowerCase()
  return providerType === 'onelink' || providerType === 'onelinkai' || name === ONELINK_PROVIDER_NAME.toLowerCase()
}

function isAipingProvider(provider) {
  const providerType = String(provider?.provider_type || '').toLowerCase()
  const name = String(provider?.name || '').toLowerCase()
  return providerType === 'aiping' || name === AIPING_PROVIDER_NAME.toLowerCase()
}

function formatDateLabel(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('zh-CN')
}

function normalizeModel(model) {
  return {
    id: model.id,
    name: model.name || model.model_id || '未命名模型',
    modelId: model.model_id || '',
    identifier: model.model_id || '',
    description: model.description || '',
    enabled: Boolean(model.is_enabled),
    isDefault: Boolean(model.is_default),
    isNew: false,
    justDisabled: false,
    createdAt: model.created_at || '',
  }
}

function groupModelsByTab(models) {
  const result = createEmptyModelsByTab()
  for (const model of Array.isArray(models) ? models : []) {
    const tab = CATEGORY_TO_TAB[model.category]
    if (!tab) continue
    result[tab].push(normalizeModel(model))
  }
  return result
}

function countModels(modelsByTab) {
  return Object.values(modelsByTab || {}).reduce(
    (sum, models) => sum + (Array.isArray(models) ? models.length : 0),
    0,
  )
}

function normalizeProvider(provider, modelsByProviderId) {
  const modelsByTab = groupModelsByTab(modelsByProviderId.get(provider.id) || [])
  return {
    id: provider.id,
    configured: true,
    enabled: Boolean(provider.is_enabled),
    name: provider.name || '',
    vendor: provider.provider_type || '',
    baseUrl: provider.base_url || '',
    apiKey: provider.api_key_masked || '',
    apiKeyMasked: provider.api_key_masked || '',
    modelsByTab,
    modelCount: countModels(modelsByTab),
    createdAt: provider.created_at || '',
    createdDate: formatDateLabel(provider.created_at),
    isConnected: Boolean(provider.is_connected),
    lastTestedAt: provider.last_tested_at || null,
    defaultImageWatermark: Boolean(provider.default_image_watermark),
    defaultVideoWatermark: Boolean(provider.default_video_watermark),
  }
}

async function fetchProvidersAndModels() {
  const [providers, models] = await Promise.all([
    apiRequest('/api/providers'),
    apiRequest('/api/models'),
  ])

  const safeProviders = Array.isArray(providers) ? providers : []
  const safeModels = Array.isArray(models) ? models : []
  const modelsByProviderId = new Map()

  for (const model of safeModels) {
    if (!modelsByProviderId.has(model.provider_id)) {
      modelsByProviderId.set(model.provider_id, [])
    }
    modelsByProviderId.get(model.provider_id).push(model)
  }

  return {
    providers: safeProviders,
    models: safeModels,
    modelsByProviderId,
  }
}

function mapConfigResponse({ providers, modelsByProviderId }) {
  const onelinkProvider = providers.find(isOnelinkProvider) || null
  const aipingProvider = providers.find(isAipingProvider) || null
  const customProviders = providers
    .filter((provider) => !isOnelinkProvider(provider) && !isAipingProvider(provider))
    .map((provider) => normalizeProvider(provider, modelsByProviderId))

  const onelinkModelsByTab = onelinkProvider
    ? groupModelsByTab(modelsByProviderId.get(onelinkProvider.id) || [])
    : createEmptyModelsByTab()
  const aipingModelsByTab = aipingProvider
    ? groupModelsByTab(modelsByProviderId.get(aipingProvider.id) || [])
    : createEmptyModelsByTab()

  return {
    mainConfigured: Boolean(onelinkProvider || aipingProvider || customProviders.length),
    onelinkProviderId: onelinkProvider?.id || null,
    onelinkEnabled: Boolean(onelinkProvider?.is_enabled),
    onelinkImageWatermarkEnabled: Boolean(onelinkProvider?.default_image_watermark),
    onelinkVideoWatermarkEnabled: Boolean(onelinkProvider?.default_video_watermark),
    onelinkApiKey: onelinkProvider?.api_key_masked || '',
    onelinkApiKeyMasked: onelinkProvider?.api_key_masked || '',
    onelinkModelsByTab,
    onelinkModelCount: countModels(onelinkModelsByTab),
    onelinkCreatedAt: onelinkProvider?.created_at || '',
    onelinkCreatedDate: formatDateLabel(onelinkProvider?.created_at),
    onelinkIsConnected: Boolean(onelinkProvider?.is_connected),
    onelinkLastTestedAt: onelinkProvider?.last_tested_at || null,
    aipingProviderId: aipingProvider?.id || null,
    aipingEnabled: Boolean(aipingProvider?.is_enabled),
    aipingApiKey: aipingProvider?.api_key_masked || '',
    aipingApiKeyMasked: aipingProvider?.api_key_masked || '',
    aipingBaseUrl: aipingProvider?.base_url || AIPING_DEFAULT_BASE_URL,
    aipingModelsByTab,
    aipingModelCount: countModels(aipingModelsByTab),
    aipingCreatedAt: aipingProvider?.created_at || '',
    aipingCreatedDate: formatDateLabel(aipingProvider?.created_at),
    aipingIsConnected: Boolean(aipingProvider?.is_connected),
    aipingLastTestedAt: aipingProvider?.last_tested_at || null,
    customProviders,
  }
}

function buildModelPayload(providerId, tab, model) {
  return {
    provider_id: providerId,
    name: model.name?.trim() || model.identifier?.trim() || '未命名模型',
    model_id: model.modelId?.trim() || model.identifier?.trim() || model.name?.trim(),
    category: TAB_TO_CATEGORY[tab],
    description: model.description?.trim() || '',
    is_enabled: Boolean(model.enabled),
    is_default: Boolean(model.isDefault),
  }
}

function flattenModels(modelsByTab) {
  return MODEL_TABS.flatMap((tab) =>
    (modelsByTab?.[tab] || []).map((model) => ({
      ...model,
      tab,
      category: TAB_TO_CATEGORY[tab],
    })),
  )
}

async function syncProviderModels(providerId, localModelsByTab, remoteModels, options = {}) {
  const localModels = flattenModels(localModelsByTab)
  const remoteMap = new Map((remoteModels || []).map((model) => [model.id, model]))
  const localRemoteIds = new Set(
    localModels
      .map((model) => model.id)
      .filter((id) => remoteMap.has(id)),
  )
  const skipRemoteDeletion = Boolean(options.skipRemoteDeletionWhenLocalEmpty) && localModels.length === 0

  if (!skipRemoteDeletion) {
    for (const remoteModel of remoteModels || []) {
      if (!localRemoteIds.has(remoteModel.id)) {
        await apiRequest(`/api/models/${remoteModel.id}`, {
          method: 'DELETE',
        })
      }
    }
  }

  for (const localModel of localModels) {
    const remoteModel = remoteMap.get(localModel.id)
    if (!remoteModel) {
      await apiRequest('/api/models', {
        method: 'POST',
        body: buildModelPayload(providerId, localModel.tab, localModel),
      })
      continue
    }

    const nextName = localModel.name?.trim() || remoteModel.name
    const nextDescription = localModel.description?.trim() || ''
    const nextEnabled = Boolean(localModel.enabled)
    const nextDefault = Boolean(localModel.isDefault)
    const shouldUpdate =
      nextName !== (remoteModel.name || '') ||
      nextDescription !== (remoteModel.description || '') ||
      nextEnabled !== Boolean(remoteModel.is_enabled) ||
      nextDefault !== Boolean(remoteModel.is_default)

    if (!shouldUpdate) continue

    await apiRequest(`/api/models/${remoteModel.id}`, {
      method: 'PATCH',
      body: {
        name: nextName,
        description: nextDescription,
        is_enabled: nextEnabled,
        is_default: nextDefault,
      },
    })
  }
}

async function ensureOnelinkProvider(state, remoteOnelinkProvider) {
  const hasLocalModels = countModels(state?.onelinkModelsByTab) > 0
  const candidateApiKey = String(state?.onelinkApiKey || '').trim()
  const shouldKeepOnelink = Boolean(
    remoteOnelinkProvider ||
    candidateApiKey ||
    hasLocalModels ||
    state?.onelinkEnabled,
  )

  if (!shouldKeepOnelink) return null

  const shouldRunOneClickSetup =
    !remoteOnelinkProvider ||
    (candidateApiKey && !isMaskedApiKey(candidateApiKey) && candidateApiKey !== remoteOnelinkProvider.api_key_masked)

  if (shouldRunOneClickSetup) {
    if (!candidateApiKey) {
      throw new Error('请先输入 OneLinkAI API Key')
    }

    const response = await apiRequest('/api/providers/oneclick-setup', {
      method: 'POST',
      body: {
        api_key: candidateApiKey,
      },
    })

    return response?.provider || null
  }

  if (remoteOnelinkProvider && Boolean(remoteOnelinkProvider.is_enabled) !== Boolean(state?.onelinkEnabled)) {
    return apiRequest(`/api/providers/${remoteOnelinkProvider.id}`, {
      method: 'PATCH',
      body: {
        is_enabled: Boolean(state?.onelinkEnabled),
      },
    })
  }

  return remoteOnelinkProvider
}

async function ensureAipingProvider(state, remoteAipingProvider) {
  const hasLocalModels = countModels(state?.aipingModelsByTab) > 0
  const candidateApiKey = String(state?.aipingApiKey || '').trim()
  const candidateBaseUrl = String(state?.aipingBaseUrl || '').trim() || AIPING_DEFAULT_BASE_URL
  const shouldKeepAiping = Boolean(
    remoteAipingProvider ||
    candidateApiKey ||
    hasLocalModels ||
    state?.aipingEnabled,
  )

  if (!shouldKeepAiping) return null

  const shouldRunAipingSetup =
    !remoteAipingProvider ||
    (candidateApiKey &&
      !isMaskedApiKey(candidateApiKey) &&
      candidateApiKey !== remoteAipingProvider.api_key_masked)

  if (shouldRunAipingSetup) {
    if (!candidateApiKey) {
      throw new Error('请先输入 AI Ping API Key')
    }

    const response = await apiRequest('/api/providers/aiping-setup', {
      method: 'POST',
      body: {
        api_key: candidateApiKey,
      },
    })

    return response?.provider || null
  }

  const updatePayload = {}
  if (candidateBaseUrl !== (remoteAipingProvider.base_url || '')) {
    updatePayload.base_url = candidateBaseUrl
  }
  if (Boolean(state?.aipingEnabled) !== Boolean(remoteAipingProvider.is_enabled)) {
    updatePayload.is_enabled = Boolean(state?.aipingEnabled)
  }
  if (
    candidateApiKey &&
    !isMaskedApiKey(candidateApiKey) &&
    candidateApiKey !== remoteAipingProvider.api_key_masked
  ) {
    updatePayload.api_key = candidateApiKey
  }

  if (!Object.keys(updatePayload).length) {
    return remoteAipingProvider
  }

  return apiRequest(`/api/providers/${remoteAipingProvider.id}`, {
    method: 'PATCH',
    body: updatePayload,
  })
}

function buildCreateProviderPayload(draft) {
  return {
    name: draft.name?.trim(),
    provider_type: draft.vendor || 'openai-compatible',
    base_url: draft.baseUrl?.trim() || null,
    api_key: draft.apiKey?.trim(),
  }
}

export async function apiGetApiConfig() {
  const remote = await fetchProvidersAndModels()
  return mapConfigResponse(remote)
}

export async function apiCreateCustomProvider(draft) {
  const payload = buildCreateProviderPayload(draft || {})
  if (!payload.name || !payload.api_key) {
    throw new Error('请完整填写服务商名称和 API Key')
  }

  const provider = await apiRequest('/api/providers', {
    method: 'POST',
    body: payload,
  })

  return {
    id: provider.id,
    configured: false,
    enabled: Boolean(provider.is_enabled),
    name: provider.name || '',
    vendor: provider.provider_type || '',
    baseUrl: provider.base_url || '',
    apiKey: provider.api_key_masked || '',
    apiKeyMasked: provider.api_key_masked || '',
    modelsByTab: createEmptyModelsByTab(),
    modelCount: 0,
    createdAt: provider.created_at || '',
    createdDate: formatDateLabel(provider.created_at),
    isConnected: Boolean(provider.is_connected),
    lastTestedAt: provider.last_tested_at || null,
  }
}

export async function apiDeleteCustomProvider(providerId) {
  return apiRequest(`/api/providers/${providerId}`, {
    method: 'DELETE',
  })
}

export async function apiUpdateProviderEnabled(providerId, enabled) {
  return apiRequest(`/api/providers/${providerId}`, {
    method: 'PATCH',
    body: {
      is_enabled: Boolean(enabled),
    },
  })
}

export async function apiTestConnection(target) {
  if (target?.providerId) {
    return apiRequest(`/api/providers/${target.providerId}/test`, {
      method: 'POST',
    })
  }

  const apiKey = String(target?.apiKey || '').trim()
  if (!apiKey) {
    throw new Error('请先输入 API Key')
  }

  const response = await apiRequest('/api/providers/oneclick-setup', {
    method: 'POST',
    body: {
      api_key: apiKey,
    },
  })

  return {
    success: Boolean(response?.test_success),
    message: response?.test_message || '连接成功',
  }
}

export async function apiSaveApiConfig(state) {
  const initialRemote = await fetchProvidersAndModels()
  const remoteOnelinkProvider = initialRemote.providers.find(isOnelinkProvider) || null
  const remoteAipingProvider = initialRemote.providers.find(isAipingProvider) || null

  const ensuredOnelinkProvider = await ensureOnelinkProvider(state, remoteOnelinkProvider)
  const ensuredAipingProvider = await ensureAipingProvider(state, remoteAipingProvider)

  if (ensuredOnelinkProvider) {
    const onelinkUpdatePayload = {}
    if (Boolean(state?.onelinkEnabled) !== Boolean(ensuredOnelinkProvider.is_enabled)) {
      onelinkUpdatePayload.is_enabled = Boolean(state?.onelinkEnabled)
    }
    if (
      Boolean(state?.onelinkImageWatermarkEnabled) !==
      Boolean(ensuredOnelinkProvider.default_image_watermark)
    ) {
      onelinkUpdatePayload.default_image_watermark = Boolean(state?.onelinkImageWatermarkEnabled)
    }
    if (
      Boolean(state?.onelinkVideoWatermarkEnabled) !==
      Boolean(ensuredOnelinkProvider.default_video_watermark)
    ) {
      onelinkUpdatePayload.default_video_watermark = Boolean(state?.onelinkVideoWatermarkEnabled)
    }

    if (Object.keys(onelinkUpdatePayload).length) {
      await apiRequest(`/api/providers/${ensuredOnelinkProvider.id}`, {
        method: 'PATCH',
        body: onelinkUpdatePayload,
      })
    }
  }

  const remoteCustomProviders = initialRemote.providers.filter(
    (provider) => !isOnelinkProvider(provider) && !isAipingProvider(provider),
  )
  const localCustomProviders = Array.isArray(state?.customProviders) ? state.customProviders : []

  for (const remoteProvider of remoteCustomProviders) {
    const stillExists = localCustomProviders.some((provider) => provider.id === remoteProvider.id)
    if (!stillExists) {
      await apiRequest(`/api/providers/${remoteProvider.id}`, {
        method: 'DELETE',
      })
    }
  }

  for (const localProvider of localCustomProviders) {
    const remoteProvider = remoteCustomProviders.find((provider) => provider.id === localProvider.id)
    if (!remoteProvider) {
      const payload = buildCreateProviderPayload(localProvider)
      if (!payload.name || !payload.api_key) {
        throw new Error(`服务商「${localProvider.name || '未命名服务商'}」缺少 API Key，无法保存`)
      }
      await apiRequest('/api/providers', {
        method: 'POST',
        body: payload,
      })
      continue
    }

    const updatePayload = {}
    if ((localProvider.name || '') !== (remoteProvider.name || '')) {
      updatePayload.name = localProvider.name || remoteProvider.name
    }
    if ((localProvider.baseUrl || '') !== (remoteProvider.base_url || '')) {
      updatePayload.base_url = localProvider.baseUrl || null
    }
    if (Boolean(localProvider.enabled) !== Boolean(remoteProvider.is_enabled)) {
      updatePayload.is_enabled = Boolean(localProvider.enabled)
    }
    if (
      typeof localProvider.apiKey === 'string' &&
      localProvider.apiKey.trim() &&
      !isMaskedApiKey(localProvider.apiKey.trim()) &&
      localProvider.apiKey.trim() !== remoteProvider.api_key_masked
    ) {
      updatePayload.api_key = localProvider.apiKey.trim()
    }

    if (Object.keys(updatePayload).length) {
      await apiRequest(`/api/providers/${remoteProvider.id}`, {
        method: 'PATCH',
        body: updatePayload,
      })
    }
  }

  const afterProviderSync = await fetchProvidersAndModels()
  const syncedOnelinkProvider = afterProviderSync.providers.find(isOnelinkProvider) || null
  const syncedAipingProvider = afterProviderSync.providers.find(isAipingProvider) || null

  if (syncedOnelinkProvider) {
    await syncProviderModels(
      syncedOnelinkProvider.id,
      state?.onelinkModelsByTab || createEmptyModelsByTab(),
      afterProviderSync.modelsByProviderId.get(syncedOnelinkProvider.id) || [],
    )
  }

  if (syncedAipingProvider) {
    await syncProviderModels(
      syncedAipingProvider.id,
      state?.aipingModelsByTab || createEmptyModelsByTab(),
      afterProviderSync.modelsByProviderId.get(syncedAipingProvider.id) || [],
      {
        skipRemoteDeletionWhenLocalEmpty: true,
      },
    )
  }

  for (const provider of Array.isArray(state?.customProviders) ? state.customProviders : []) {
    const syncedProvider = afterProviderSync.providers.find((item) => item.id === provider.id)
    if (!syncedProvider) continue
    await syncProviderModels(
      syncedProvider.id,
      provider.modelsByTab || createEmptyModelsByTab(),
      afterProviderSync.modelsByProviderId.get(syncedProvider.id) || [],
    )
  }

  return apiGetApiConfig()
}

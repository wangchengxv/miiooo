import { apiDownload, apiRequest, buildApiUrl } from './http';
import { normalizeEpisode } from './episode';
import { getMiniMaxLocalizedVoiceName } from './aipingVoiceCapabilities';

const FRONTEND_TO_BACKEND_TYPE = {
  char: 'character',
  scene: 'scene',
  prop: 'prop',
};

const BACKEND_TO_FRONTEND_TYPE = {
  character: 'char',
  scene: 'scene',
  prop: 'prop',
};

function normalizeMediaUrl(url) {
  if (!url) return null;
  if (/^(?:[a-zA-Z][a-zA-Z\d+.-]*:|\/\/)/.test(url)) return url;
  if (url.startsWith('/')) return buildApiUrl(url);
  return buildApiUrl(`/${url}`);
}

function toBackendSubjectType(type) {
  return FRONTEND_TO_BACKEND_TYPE[type] || type || 'character';
}

function toBackendGenerationMode(mode) {
  if (mode === 'main') return 'single';
  if (mode === 'multi') return 'three_view';
  return mode || undefined;
}

function buildSubjectQuery(filters = {}) {
  const searchParams = new URLSearchParams();
  const type = toBackendSubjectType(filters.type);

  if (type) {
    searchParams.set('type', type);
  }
  if (filters.episodeId) {
    searchParams.set('episode_id', filters.episodeId);
  }
  if (filters.keyword?.trim()) {
    searchParams.set('keyword', filters.keyword.trim());
  }

  const queryString = searchParams.toString();
  return queryString ? `?${queryString}` : '';
}

function buildCreatePayload(type, data = {}) {
  return {
    type: toBackendSubjectType(type),
    name: data.name?.trim() || undefined,
    description: data.desc?.trim() || data.description?.trim() || undefined,
    prompt: data.prompt?.trim() || undefined,
    episode_id: data.episodeId || null,
    is_global: Boolean(data.isGlobal),
    voice_id: data.voiceId || undefined,
  };
}

function buildUpdatePayload(data = {}) {
  const payload = {};

  if (data.name !== undefined) {
    payload.name = data.name?.trim() || '';
  }
  if (data.desc !== undefined || data.description !== undefined) {
    payload.description = data.desc ?? data.description ?? '';
  }
  if (data.prompt !== undefined) {
    payload.prompt = data.prompt?.trim() || '';
  }
  if (data.imageUrl !== undefined) {
    payload.image_url = data.imageUrl || null;
  }
  if (data.voiceId !== undefined) {
    payload.voice_id = data.voiceId || null;
  }
  if (data.isGlobal !== undefined) {
    payload.is_global = Boolean(data.isGlobal);
  }

  return payload;
}

export function normalizeSubject(subject) {
  return {
    id: subject?.id || '',
    projectId: subject?.project_id || subject?.projectId || '',
    episodeId: subject?.episode_id || subject?.episodeId || null,
    type: BACKEND_TO_FRONTEND_TYPE[subject?.type] || subject?.type || '',
    backendType: subject?.type || '',
    name: subject?.name || '',
    desc: subject?.description || '',
    description: subject?.description || '',
    prompt: subject?.prompt || '',
    imageUrl: normalizeMediaUrl(subject?.primary_image_url || subject?.image_url),
    primaryImageUrl: normalizeMediaUrl(subject?.primary_image_url || subject?.image_url),
    imageCount: Number(subject?.image_count) || 0,
    isGlobal: Boolean(subject?.is_global),
    voiceId: subject?.voice_id || null,
    role: subject?.role || '',
    appearance: subject?.appearance || '',
    personality: subject?.personality || '',
    age: subject?.age || '',
    gender: subject?.gender || '',
    background: subject?.background || '',
    sceneType: subject?.scene_type || '',
    timeSetting: subject?.time_setting || '',
    atmosphere: subject?.atmosphere || '',
    importance: subject?.importance || '',
    createdAt: subject?.created_at || '',
    updatedAt: subject?.updated_at || '',
  };
}

function normalizeSubjectImage(image) {
  return {
    id: image?.id || '',
    imageUrl: normalizeMediaUrl(image?.image_url),
    assetId: image?.asset_id || null,
    isPrimary: Boolean(image?.is_primary),
    prompt: image?.prompt || '',
    model: image?.model || '',
    size: image?.size || '',
    generationMode: image?.generation_mode || '',
    createdAt: image?.created_at || '',
  };
}

function normalizeSubjectReferenceImage(image) {
  return {
    assetId: image?.asset_id || image?.assetId || '',
    fileUrl: normalizeMediaUrl(image?.file_url || image?.fileUrl),
    name: image?.name || '',
    isPrimary: Boolean(image?.is_primary ?? image?.isPrimary),
    createdAt: image?.created_at || image?.createdAt || '',
  };
}

function normalizeModel(model) {
  return {
    id: model?.id || '',
    providerId: model?.provider_id || '',
    name: model?.name || model?.model_id || '',
    modelId: model?.model_id || '',
    category: model?.category || '',
    description: model?.description || '',
    isEnabled: Boolean(model?.is_enabled),
    isDefault: Boolean(model?.is_default),
    label: model?.name || model?.model_id || '',
    value: model?.model_id || model?.name || '',
    capabilities: model?.capabilities && typeof model.capabilities === 'object' ? model.capabilities : {},
    createdAt: model?.created_at || '',
  };
}

function normalizeVoice(voice) {
  const voiceId = voice?.voice_id || '';
  const originalName = voice?.name || '';
  const provider = String(voice?.provider || '').toLowerCase();
  const shouldLocalizeMiniMaxName = provider.includes('minimax') || provider === 'aiping';
  return {
    id: voice?.id || '',
    voiceId,
    name: shouldLocalizeMiniMaxName
      ? getMiniMaxLocalizedVoiceName(voiceId, originalName)
      : (originalName || voiceId),
    originalName,
    gender: voice?.gender || '',
    ageGroup: voice?.age_group || '',
    language: voice?.language || '',
    style: voice?.style || '',
    emotions: voice?.emotions || '',
    previewUrl: normalizeMediaUrl(voice?.preview_url),
    provider: voice?.provider || '',
    isCustom: Boolean(voice?.is_custom),
    isFavorite: Boolean(voice?.is_favorite),
    sourceLabel: voice?.source_label || '',
    supportsFavorite: voice?.supports_favorite !== false,
    languageBoost: voice?.language_boost || '',
  };
}

function normalizeSubjectDetail(response) {
  return {
    subject: normalizeSubject(response?.subject || {}),
    primaryImage: response?.primary_image ? normalizeSubjectImage(response.primary_image) : null,
    candidateImages: Array.isArray(response?.candidate_images)
      ? response.candidate_images.map(normalizeSubjectImage)
      : [],
    referenceImages: Array.isArray(response?.reference_images)
      ? response.reference_images.map(normalizeSubjectReferenceImage)
      : [],
    latestGenerateConfig: response?.latest_generate_config || null,
  };
}

function parseDownloadFilename(headers, fallback) {
  const disposition = headers.get('content-disposition');
  const utf8Match = disposition?.match(/filename\*=UTF-8''([^;]+)/i);
  const plainMatch = disposition?.match(/filename="?([^"]+)"?/i);
  return (utf8Match?.[1] ? decodeURIComponent(utf8Match[1]) : plainMatch?.[1]) || fallback;
}

function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function apiCreateSubject(projectId, type, data = {}) {
  const response = await apiRequest(`/api/projects/${projectId}/subjects`, {
    method: 'POST',
    body: buildCreatePayload(type, data),
  });

  return normalizeSubject(response);
}

export async function apiUpdateSubject(projectId, id, data = {}) {
  const response = await apiRequest(`/api/projects/${projectId}/subjects/${id}`, {
    method: 'PATCH',
    body: buildUpdatePayload(data),
  });

  return normalizeSubject(response);
}

export async function apiDeleteSubject(projectId, id) {
  return apiRequest(`/api/projects/${projectId}/subjects/${id}`, {
    method: 'DELETE',
  });
}

export async function apiGetSubjectDetail(projectId, subjectId) {
  const response = await apiRequest(`/api/projects/${projectId}/subjects/${subjectId}`);
  return normalizeSubjectDetail(response);
}

export async function apiGetSubjects(projectId, filters = {}) {
  const response = await apiRequest(
    `/api/projects/${projectId}/subjects${buildSubjectQuery(filters)}`,
  );

  return Array.isArray(response) ? response.map(normalizeSubject) : [];
}

export async function apiExtractSubjects(projectId, episodeId) {
  const searchParams = new URLSearchParams();
  searchParams.set('episode_id', episodeId);

  const response = await apiRequest(
    `/api/projects/${projectId}/subjects/extract?${searchParams.toString()}`,
    {
      method: 'POST',
    },
  );

  return Array.isArray(response) ? response.map(normalizeSubject) : [];
}

export async function apiGetSubjectImages(projectId, subjectId) {
  const response = await apiRequest(`/api/projects/${projectId}/subjects/${subjectId}/images`);
  return Array.isArray(response) ? response.map(normalizeSubjectImage) : [];
}

export async function apiUploadSubjectReferenceImage(projectId, subjectId, file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await apiRequest(
    `/api/projects/${projectId}/subjects/${subjectId}/reference-images/upload`,
    {
      method: 'POST',
      body: formData,
    },
  );

  return normalizeSubjectReferenceImage(response);
}

export async function apiBindSubjectReferenceImages(projectId, subjectId, assetIds = [], primaryAssetId = null) {
  const response = await apiRequest(
    `/api/projects/${projectId}/subjects/${subjectId}/reference-images/bind`,
    {
      method: 'POST',
      body: {
        asset_ids: assetIds,
        primary_asset_id: primaryAssetId || assetIds[0] || null,
      },
    },
  );

  return Array.isArray(response) ? response.map(normalizeSubjectReferenceImage) : [];
}

export async function apiSetPrimarySubjectImage(projectId, subjectId, imageId) {
  const response = await apiRequest(
    `/api/projects/${projectId}/subjects/${subjectId}/images/${imageId}/set-primary`,
    {
      method: 'PATCH',
    },
  );

  return normalizeSubjectImage(response);
}

export async function apiDownloadSubjectImage(projectId, subjectId, imageId, fallbackFileName = 'subject-image.png') {
  const { blob, headers } = await apiDownload(
    `/api/projects/${projectId}/subjects/${subjectId}/images/${imageId}/download`,
  );
  const fileName = parseDownloadFilename(headers, fallbackFileName);
  triggerBlobDownload(blob, fileName);
}

export async function apiGenerateSubjectImage(projectId, subjectId, params = {}) {
  const resolvedCount = Number(params.count ?? params.imageCount);
  const response = await apiRequest(
    `/api/projects/${projectId}/subjects/${subjectId}/generate-image`,
    {
      method: 'POST',
      body: {
        prompt: params.prompt?.trim() || undefined,
        model: params.model || undefined,
        ratio: params.ratio || undefined,
        resolution: params.resolution || undefined,
        count: Number.isFinite(resolvedCount) && resolvedCount > 0 ? resolvedCount : undefined,
        generation_mode: toBackendGenerationMode(params.generationMode),
      },
    },
  );

  return normalizeSubjectImage(response);
}

export async function apiBatchGenerate(projectId, params = {}) {
  const resolvedCount = Number(params.count ?? params.imageCount);
  const response = await apiRequest(`/api/projects/${projectId}/subjects/batch-generate`, {
    method: 'POST',
    body: {
      subject_ids: params.subjectIds || [],
      model: params.model || undefined,
      ratio: params.ratio || undefined,
      resolution: params.resolution || undefined,
      count: Number.isFinite(resolvedCount) && resolvedCount > 0 ? resolvedCount : undefined,
      generation_mode: toBackendGenerationMode(params.mode),
    },
  });

  return Array.isArray(response)
    ? response.map((item) => ({
        subjectId: item?.subject_id || '',
        success: Boolean(item?.success),
        imageUrl: normalizeMediaUrl(item?.image_url),
        error: item?.error || '',
      }))
    : [];
}

export async function apiGetEpisodes(projectId) {
  const response = await apiRequest(`/api/projects/${projectId}/episodes`);
  return Array.isArray(response) ? response.map(normalizeEpisode) : [];
}

export async function apiGetModels(category = 'image') {
  const response = await apiRequest(`/api/models?category=${encodeURIComponent(category)}`);
  const normalized = Array.isArray(response)
    ? response.map(normalizeModel).filter((model) => model.isEnabled)
    : [];

  return normalized.sort((left, right) => Number(right.isDefault) - Number(left.isDefault));
}

export async function apiGetVoices(filters = {}) {
  const searchParams = new URLSearchParams();

  if (filters.tab) {
    searchParams.set('tab', filters.tab);
  }
  if (filters.gender) {
    searchParams.set('gender', filters.gender);
  }
  if (filters.ageGroup) {
    searchParams.set('age_group', filters.ageGroup);
  }
  if (filters.language) {
    searchParams.set('language', filters.language);
  }
  if (filters.emotionType) {
    searchParams.set('emotion_type', filters.emotionType);
  }

  const queryString = searchParams.toString();
  const response = await apiRequest(`/api/voices${queryString ? `?${queryString}` : ''}`);
  return Array.isArray(response) ? response.map(normalizeVoice) : [];
}

export async function apiGetOfficialVoices(filters = {}) {
  const searchParams = new URLSearchParams();

  if (filters.language) {
    searchParams.set('language', filters.language);
  }
  if (filters.provider) {
    searchParams.set('provider', filters.provider);
  }

  const queryString = searchParams.toString();
  const response = await apiRequest(`/api/voices/official${queryString ? `?${queryString}` : ''}`);
  return Array.isArray(response) ? response.map(normalizeVoice) : [];
}

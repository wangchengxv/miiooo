import { apiDownload, apiRequest } from './http';
import { apiGetModels, apiGetOfficialVoices, apiGetVoices } from './subject';
import { apiExtractAssetFrame, getPreviewImageUrl, normalizeMediaUrl } from './assets';
import {
  AIPING_COMPATIBILITY_VOICE_GROUPS,
  getMiniMaxLocalizedVoiceName,
  MINIMAX_SPEECH_28_HD_MODEL_ID,
} from './aipingVoiceCapabilities';

const AIPING_AUDIO_MODEL_IDS = new Set([MINIMAX_SPEECH_28_HD_MODEL_ID.toLowerCase()]);
const AIPING_DEFAULT_VOICE_ID = AIPING_COMPATIBILITY_VOICE_GROUPS[0]?.voices?.[0]?.voiceId || 'male-qn-qingse';
const LEGACY_VOICE_ID_PATTERNS = [
  /neural$/i,
  /^(?:zh|en|ja|ko)-[a-z]{2}/i,
];
const AUDIO_EMOTION_VALUE_MAP = {
  '中性': 'neutral',
  '冷漠': 'neutral',
  '平静': 'calm',
  '温暖': 'warm',
  '温柔': 'gentle',
  '开心': 'happy',
  '愤怒': 'angry',
  '悲伤': 'sad',
  '惊讶': 'surprised',
  '严肃': 'serious',
};
const HIDDEN_CREATION_VIDEO_MODEL_IDS = new Set([
  'happyhorse-1.0-video-edit',
]);

function ensureList(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.list)) return response.list;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.data)) return response.data;
  return [];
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

function resolveImageRatio(item = {}) {
  return item.aspect_ratio || item.aspectRatio || item.ratio || item.metadata_json?.aspect_ratio || '';
}

function resolveImageResolution(item = {}) {
  return item.resolution || item.size || item.metadata_json?.resolution || '';
}

function resolveReferenceImages(item = {}) {
  const references = item.reference_images || item.referenceImages || [];
  if (!Array.isArray(references)) return [];
  return references.map((url) => normalizeMediaUrl(url)).filter(Boolean);
}

function normalizeImageItem(item = {}) {
  return {
    id: item.id,
    assetId: item.asset_id || item.assetId || '',
    assetType: 'image',
    name: item.name || item.asset_name || '未命名图片',
    category: item.category || '',
    prompt: item.prompt || '',
    model: item.model || '',
    url: normalizeMediaUrl(item.file_url || item.original_url || item.url),
    thumbnailUrl: normalizeMediaUrl(item.thumbnail_url || item.thumbnailUrl) || normalizeMediaUrl(item.file_url || item.original_url || item.url),
    createdAt: item.created_at || '',
    liked: Boolean(item.is_liked),
    ratio: resolveImageRatio(item),
    resolution: resolveImageResolution(item),
    projectId: item.project_id || item.projectId || '',
    sessionId: item.session_id || item.sessionId || '',
    shotId: item.shot_id || item.shotId || '',
    source: item.source || '',
    referenceImages: resolveReferenceImages(item),
    isOwner: Boolean(item.is_owner ?? item.isOwner ?? true),
    metadata: item.metadata_json || {},
    raw: item,
  };
}

function normalizeVideoItem(item = {}) {
  return {
    id: item.id,
    assetId: item.asset_id || item.assetId || item.id || '',
    assetType: 'video',
    name: item.name || item.asset_name || '未命名视频',
    prompt: item.prompt || '',
    model: item.model || '',
    url: normalizeMediaUrl(item.file_url || item.video_url || item.url),
    thumbnailUrl: getPreviewImageUrl(item, 'video'),
    createdAt: item.created_at || '',
    liked: Boolean(item.is_liked),
    ratio: item.ratio || item.aspect_ratio || '',
    resolution: item.resolution || item.metadata_json?.resolution || '',
    duration: item.duration || item.metadata_json?.duration || '',
    generationMode: item.generation_mode || item.metadata_json?.generation_mode || '',
    referenceMode: item.reference_mode || item.metadata_json?.reference_mode || '',
    firstFrameUrl: normalizeMediaUrl(item.first_frame_url || item.metadata_json?.first_frame_url || ''),
    lastFrameUrl: normalizeMediaUrl(item.last_frame_url || item.metadata_json?.last_frame_url || ''),
    promptRaw: item.prompt_raw || item.metadata_json?.prompt_raw || item.prompt || '',
    promptResolved: item.prompt_resolved || item.metadata_json?.prompt_resolved || '',
    assetBindings: Array.isArray(item.asset_bindings || item.metadata_json?.asset_bindings)
      ? (item.asset_bindings || item.metadata_json?.asset_bindings).map((binding) => ({
        assetId: binding.asset_id || binding.assetId || '',
        assetType: binding.asset_type || binding.assetType || '',
        assetName: binding.asset_name || binding.assetName || '',
        role: binding.role || '',
        source: binding.source || '',
        url: normalizeMediaUrl(binding.url || ''),
        resolvedToken: binding.resolved_token || binding.resolvedToken || '',
      }))
      : [],
    raw: item,
  };
}

function normalizeVideoResolution(value) {
  return String(value || '').trim().toUpperCase() || undefined;
}

function normalizeVideoDuration(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  const parsed = Number.parseFloat(String(value).trim().replace(/s$/i, ''));
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeOptionalMediaUrl(url) {
  return url ? normalizeMediaUrl(url) : undefined;
}

function normalizeMentionItem(item = {}) {
  const displayText = String(item.display_text || item.displayText || '').trim();
  if (!displayText) return null;
  return {
    mention_id: item.mention_id || item.mentionId || undefined,
    asset_id: item.asset_id || item.assetId || undefined,
    asset_type: item.asset_type || item.assetType || undefined,
    asset_name: item.asset_name || item.assetName || undefined,
    display_text: displayText,
    start: Number.isInteger(item.start) ? item.start : undefined,
    end: Number.isInteger(item.end) ? item.end : undefined,
    intended_role: item.intended_role || item.intendedRole || undefined,
  };
}

function normalizeAttachmentItem(item = {}) {
  const normalizedUrl = normalizeOptionalMediaUrl(item.url || item.file_url || item.fileUrl);
  const assetType = String(item.asset_type || item.assetType || '').trim();
  if (!normalizedUrl || !assetType) return null;
  return {
    asset_id: item.asset_id || item.assetId || undefined,
    asset_type: assetType,
    asset_name: item.asset_name || item.assetName || item.name || undefined,
    url: normalizedUrl,
    role: item.role || undefined,
    source: item.source || undefined,
  };
}

function getModelId(model) {
  return String(model?.modelId || model?.model_id || model?.value || model || '').trim();
}

function buildCreationVideoPayload(payload = {}) {
  const modelId = getModelId(payload.model);
  const generationMode = String(payload.generation_mode || payload.generationMode || '').trim() || undefined;
  const referenceMode = String(payload.reference_mode || payload.referenceMode || 'full').trim() || 'full';
  const firstFrameUrl = normalizeOptionalMediaUrl(payload.first_frame_url || payload.firstFrameUrl);
  const lastFrameUrl = normalizeOptionalMediaUrl(payload.last_frame_url || payload.lastFrameUrl);
  const referenceVideoUrl = normalizeOptionalMediaUrl(payload.reference_video_url || payload.referenceVideoUrl);
  const referenceAudioUrl = normalizeOptionalMediaUrl(payload.reference_audio_url || payload.referenceAudioUrl);
  const mentions = Array.isArray(payload.mentions)
    ? payload.mentions.map(normalizeMentionItem).filter(Boolean)
    : undefined;
  const attachments = Array.isArray(payload.attachments)
    ? payload.attachments.map(normalizeAttachmentItem).filter(Boolean)
    : undefined;
  const referenceImageAssetIds = Array.isArray(payload.reference_image_asset_ids || payload.referenceImageAssetIds)
    ? (payload.reference_image_asset_ids || payload.referenceImageAssetIds).map((value) => String(value || '').trim()).filter(Boolean)
    : undefined;
  const subjects = Array.isArray(payload.subjects)
    ? payload.subjects
      .map((item) => {
        const name = String(item?.name || '').trim();
        const images = Array.isArray(item?.images)
          ? item.images.map((value) => normalizeOptionalMediaUrl(value)).filter(Boolean)
          : [];
        return name && images.length ? { name, images } : null;
      })
      .filter(Boolean)
    : undefined;
  const multiframeSegments = Array.isArray(payload.multiframe_segments || payload.multiframeSegments)
    ? (payload.multiframe_segments || payload.multiframeSegments)
      .map((item) => {
        const keyImage = normalizeOptionalMediaUrl(item?.key_image || item?.keyImage || item?.url);
        if (!keyImage) return null;
        return {
          prompt: item?.prompt?.trim?.() || item?.prompt || undefined,
          key_image: keyImage,
          duration: normalizeVideoDuration(item?.duration),
        };
      })
      .filter(Boolean)
    : undefined;

  const usesLegacyReferenceRouting = !generationMode || generationMode === 'full' || generationMode === 'video_ref';
  const shouldIncludeFirstFrame = usesLegacyReferenceRouting
    ? referenceMode === 'full' || referenceMode === 'video_ref' || referenceMode === 'first_frame'
    : generationMode === 'first_frame' || generationMode === 'start_end' || generationMode === 'multiframe';
  const shouldIncludeLastFrame = usesLegacyReferenceRouting
    ? referenceMode === 'full' || referenceMode === 'video_ref' || referenceMode === 'last_frame'
    : generationMode === 'start_end';
  const shouldIncludeReferenceVideo = usesLegacyReferenceRouting
    ? referenceMode === 'full' || referenceMode === 'video_ref'
    : generationMode === 'video_ref';
  const shouldIncludeReferenceAudio = usesLegacyReferenceRouting
    ? referenceMode === 'full'
    : generationMode === 'full';

  if (modelId === 'happyhorse-1.0-t2v') {
    return {
      prompt: payload.prompt?.trim() || '',
      model: payload.model || undefined,
      generation_mode: generationMode || 'text_to_video',
      reference_mode: 'full',
      ratio: payload.ratio || undefined,
      resolution: normalizeVideoResolution(payload.resolution),
      duration: normalizeVideoDuration(payload.duration),
      watermark: typeof payload.watermark === 'boolean' ? payload.watermark : undefined,
      mentions: mentions?.length ? mentions : undefined,
    };
  }

  if (modelId === 'happyhorse-1.0-i2v') {
    const i2vAttachments = (attachments || []).filter((item) => item.asset_type === 'image' && item.role === 'first_frame').slice(0, 1);
    return {
      prompt: payload.prompt?.trim() || '',
      model: payload.model || undefined,
      generation_mode: generationMode || 'first_frame',
      reference_mode: 'first_frame',
      resolution: normalizeVideoResolution(payload.resolution),
      duration: normalizeVideoDuration(payload.duration),
      watermark: typeof payload.watermark === 'boolean' ? payload.watermark : undefined,
      mentions: mentions?.length ? mentions : undefined,
      attachments: i2vAttachments.length ? i2vAttachments : undefined,
      first_frame_url: firstFrameUrl,
      first_frame_asset_id: payload.first_frame_asset_id || payload.firstFrameAssetId || undefined,
    };
  }

  if (modelId === 'happyhorse-1.0-r2v') {
    const r2vAttachments = (attachments || []).filter((item) => item.asset_type === 'image' && item.role === 'reference_image');
    return {
      prompt: payload.prompt?.trim() || '',
      model: payload.model || undefined,
      generation_mode: generationMode || 'reference_subjects',
      reference_mode: 'full',
      ratio: payload.ratio || undefined,
      resolution: normalizeVideoResolution(payload.resolution),
      duration: normalizeVideoDuration(payload.duration),
      watermark: typeof payload.watermark === 'boolean' ? payload.watermark : undefined,
      mentions: mentions?.length ? mentions : undefined,
      attachments: r2vAttachments.length ? r2vAttachments : undefined,
      reference_image_asset_ids: referenceImageAssetIds?.length ? referenceImageAssetIds : undefined,
    };
  }

  return {
    prompt: payload.prompt?.trim() || '',
    model: payload.model || undefined,
    generation_mode: generationMode,
    reference_mode: referenceMode,
    ratio: payload.ratio || undefined,
    resolution: normalizeVideoResolution(payload.resolution),
    duration: normalizeVideoDuration(payload.duration),
    with_audio: typeof payload.with_audio === 'boolean' ? payload.with_audio : undefined,
    audio_type: payload.audio_type || payload.audioType || undefined,
    off_peak: typeof payload.off_peak === 'boolean' ? payload.off_peak : typeof payload.offPeak === 'boolean' ? payload.offPeak : undefined,
    watermark: typeof payload.watermark === 'boolean' ? payload.watermark : undefined,
    mentions: mentions?.length ? mentions : undefined,
    attachments: attachments?.length ? attachments : undefined,
    subjects: subjects?.length ? subjects : undefined,
    multiframe_segments: multiframeSegments?.length ? multiframeSegments : undefined,
    first_frame_url: shouldIncludeFirstFrame ? firstFrameUrl : undefined,
    last_frame_url: shouldIncludeLastFrame ? lastFrameUrl : undefined,
    reference_video_url: shouldIncludeReferenceVideo ? referenceVideoUrl : undefined,
    reference_audio_url: shouldIncludeReferenceAudio ? referenceAudioUrl : undefined,
    first_frame_asset_id: payload.first_frame_asset_id || payload.firstFrameAssetId || undefined,
    last_frame_asset_id: payload.last_frame_asset_id || payload.lastFrameAssetId || undefined,
    reference_video_asset_id: payload.reference_video_asset_id || payload.referenceVideoAssetId || undefined,
    reference_audio_asset_id: payload.reference_audio_asset_id || payload.referenceAudioAssetId || undefined,
    reference_image_asset_ids: referenceImageAssetIds?.length ? referenceImageAssetIds : undefined,
  };
}

function isAipingAudioModel(model) {
  return AIPING_AUDIO_MODEL_IDS.has(String(model || '').trim().toLowerCase());
}

function isLegacyVoiceId(voiceId) {
  const normalized = String(voiceId || '').trim();
  if (!normalized) return true;
  return LEGACY_VOICE_ID_PATTERNS.some((pattern) => pattern.test(normalized));
}

function normalizeAudioEmotion(emotion, model) {
  const normalized = String(emotion || '').trim();
  if (!normalized) return undefined;
  if (!isAipingAudioModel(model)) {
    return normalized;
  }
  return AUDIO_EMOTION_VALUE_MAP[normalized] || normalized;
}

function buildCreationAudioPayload(payload = {}) {
  const model = String(payload.model || '').trim() || undefined;
  const text = String(payload.text || '').trim();
  const normalizedSpeed = payload.speed === undefined || payload.speed === null || payload.speed === ''
    ? undefined
    : Number(payload.speed);
  const normalizedEmotion = normalizeAudioEmotion(payload.emotion, model);
  const nextVoiceId = (() => {
    const voiceId = String(payload.voice_id || payload.voiceId || '').trim();
    if (isAipingAudioModel(model) && isLegacyVoiceId(voiceId)) {
      return AIPING_DEFAULT_VOICE_ID;
    }
    return voiceId || undefined;
  })();
  const voiceSetting = {
    ...(payload.voice_setting || payload.voiceSetting || {}),
  };

  if (isAipingAudioModel(model)) {
    if (!voiceSetting.voice_id) {
      voiceSetting.voice_id = nextVoiceId;
    }
    if (voiceSetting.speed === undefined && Number.isFinite(normalizedSpeed)) {
      voiceSetting.speed = normalizedSpeed;
    }
    if (voiceSetting.vol === undefined) {
      voiceSetting.vol = 1;
    }
    if (voiceSetting.pitch === undefined) {
      voiceSetting.pitch = 0;
    }
    if (voiceSetting.emotion === undefined && normalizedEmotion) {
      voiceSetting.emotion = normalizedEmotion;
    }
  }

  return {
    ...payload,
    text,
    model,
    voice_id: nextVoiceId,
    speed: Number.isFinite(normalizedSpeed) ? normalizedSpeed : undefined,
    emotion: normalizedEmotion,
    stream: isAipingAudioModel(model) ? false : payload.stream,
    voice_setting: Object.keys(voiceSetting).length ? voiceSetting : payload.voice_setting || payload.voiceSetting,
  };
}

function normalizeAudioItem(item = {}) {
  return {
    id: item.id,
    assetId: item.asset_id || item.assetId || item.id || '',
    assetType: 'audio',
    projectId: item.project_id || item.projectId || '',
    name: item.voice_name || item.name || '未命名配音',
    text: item.text || '',
    prompt: item.prompt || item.text || '',
    voiceName: item.voice_name || '',
    voiceId: item.voice_id || '',
    url: normalizeMediaUrl(item.file_url || item.audio_url || item.url),
    createdAt: item.created_at || '',
    favorite: Boolean(item.is_favorite),
    duration: item.duration || item.metadata_json?.duration || '',
    model: item.model || item.metadata_json?.model || '',
    metadataJson: item.metadata_json || null,
    raw: item,
  };
}

function normalizeVoiceItem(voice = {}) {
  const voiceId = voice.voiceId || voice.voice_id || '';
  const originalName = voice.name || '';
  return {
    id: voice.id || '',
    voiceId,
    name: getMiniMaxLocalizedVoiceName(voiceId, originalName),
    originalName,
    gender: voice.gender || '',
    ageGroup: voice.ageGroup || voice.age_group || '',
    language: voice.language || '',
    style: voice.style || '',
    emotions: voice.emotions || '',
    previewUrl: normalizeMediaUrl(voice.previewUrl || voice.preview_url),
    provider: voice.provider || '',
    isCustom: Boolean(voice.isCustom ?? voice.is_custom),
    isFavorite: Boolean(voice.isFavorite ?? voice.is_favorite),
    sourceLabel: voice.sourceLabel || voice.source_label || '',
    supportsFavorite: voice.supportsFavorite ?? voice.supports_favorite ?? true,
    languageBoost: voice.languageBoost || voice.language_boost || '',
  };
}

function normalizeImageTask(task = {}) {
  const images = ensureList(task.images).map(normalizeImageItem);
  return {
    taskId: task.task_id || task.taskId || task.id,
    status: task.status || 'pending',
    progress: Number(task.progress || 0),
    images,
    error: task.error || task.error_msg || '',
    completedCount: Number(task.completed_count || 0),
    totalCount: Number(task.total_count || images.length || 0),
  };
}

function normalizeVideoTask(task = {}) {
  return {
    taskId: task.task_id || task.taskId || task.id,
    status: task.status || 'pending',
    progress: Number(task.progress || 0),
    result: task.result ? normalizeVideoItem(task.result) : null,
    error: task.error || task.error_msg || '',
  };
}

function buildQuery(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    searchParams.set(key, String(value));
  });
  const queryString = searchParams.toString();
  return queryString ? `?${queryString}` : '';
}

export async function apiGetCreationPageBootstrap() {
  const [imageModels, rawVideoModels, audioModels, voices] = await Promise.all([
    apiGetModels('image'),
    apiGetModels('video'),
    apiGetModels('voice'),
    apiGetCreationVoices(),
  ]);
  const videoModels = (Array.isArray(rawVideoModels) ? rawVideoModels : [])
    .filter((model) => !HIDDEN_CREATION_VIDEO_MODEL_IDS.has(getModelId(model)));

  return {
    imageModels,
    videoModels,
    audioModels,
    voices,
  };
}

export async function apiGetCreationVoices(filters = {}) {
  const source = filters.source || 'default';
  const response = source === 'official'
    ? await apiGetOfficialVoices({
      language: filters.language,
      provider: filters.provider,
    })
    : await apiGetVoices({
      tab: filters.tab,
      gender: filters.gender,
      ageGroup: filters.ageGroup || filters.age_group,
      language: filters.language,
      emotionType: filters.emotionType || filters.emotion_type,
    });
  return Array.isArray(response) ? response.map(normalizeVoiceItem) : [];
}

export async function apiToggleCreationVoiceFavorite(voiceId, nextFavorite) {
  if (!voiceId) {
    throw new Error('缺少音色 ID');
  }

  if (nextFavorite) {
    await apiRequest(`/api/voices/${voiceId}/favorite`, {
      method: 'POST',
    });
  } else {
    await apiRequest(`/api/voices/${voiceId}/favorite`, {
      method: 'DELETE',
    });
  }

  return { isFavorite: Boolean(nextFavorite) };
}

export async function apiCreateCreationCustomVoice(payload = {}) {
  if (!payload.file) {
    throw new Error('缺少音频文件');
  }

  const formData = new FormData();
  formData.append('file', payload.file);
  formData.append('name', payload.name || payload.file.name?.replace(/\.[^.]+$/, '') || '自定义音色');
  if (payload.gender) formData.append('gender', payload.gender);
  if (payload.ageGroup) formData.append('age_group', payload.ageGroup);
  if (payload.language) formData.append('language', payload.language);
  if (payload.style) formData.append('style', payload.style);
  if (payload.emotions) formData.append('emotions', payload.emotions);

  const response = await apiRequest('/api/voices/custom', {
    method: 'POST',
    body: formData,
  });
  return normalizeVoiceItem(response);
}

export async function apiUpdateCreationCustomVoice(voiceId, payload = {}) {
  if (!voiceId) {
    throw new Error('缺少音色 ID');
  }

  const response = await apiRequest(`/api/voices/${voiceId}`, {
    method: 'PATCH',
    body: {
      name: payload.name,
      gender: payload.gender,
      age_group: payload.ageGroup || payload.age_group,
      language: payload.language,
      style: payload.style,
      emotions: payload.emotions,
    },
  });
  return normalizeVoiceItem(response);
}

export async function apiDeleteCreationCustomVoice(voiceId) {
  if (!voiceId) {
    throw new Error('缺少音色 ID');
  }

  return apiRequest(`/api/voices/${voiceId}`, {
    method: 'DELETE',
  });
}

export async function apiGetCreationImages(params = {}) {
  const response = await apiRequest(`/api/creation/images${buildQuery({ page: 1, page_size: 60, ...params })}`);
  return ensureList(response).map(normalizeImageItem);
}

export async function apiGetCreationImageDetail(imageId) {
  if (!imageId) return null;
  const response = await apiRequest(`/api/creation/images/${imageId}`);
  return response ? normalizeImageItem(response) : null;
}

export async function apiGenerateCreationImage(payload) {
  const response = await apiRequest('/api/creation/images/generate', {
    method: 'POST',
    body: payload,
  });
  return normalizeImageTask(response);
}

export async function apiPollCreationImageTask(taskId) {
  const response = await apiRequest(`/api/creation/tasks/${taskId}`);
  return normalizeImageTask(response);
}

function buildCreationUploadEndpoint(basePath, options = {}) {
  const query = new URLSearchParams();
  if (options.category) query.set('category', options.category);
  if (options.assetName) query.set('asset_name', options.assetName);
  if (options.sessionId) query.set('session_id', options.sessionId);
  if (options.shotId) query.set('shot_id', options.shotId);
  if (options.projectId) query.set('project_id', options.projectId);
  return query.size ? `${basePath}?${query.toString()}` : basePath;
}

async function uploadCreationMedia(basePath, file, options = {}) {
  const formData = new FormData();
  formData.append('file', file);
  const endpoint = buildCreationUploadEndpoint(basePath, options);
  const response = await apiRequest(endpoint, {
    method: 'POST',
    body: formData,
  });
  const uploadedUrl = normalizeMediaUrl(
    response?.uploaded_url ||
      response?.uploadedUrl ||
      response?.url ||
      response?.image?.url ||
      response?.image?.original_url ||
      response?.video?.video_url ||
      response?.video?.url ||
      response?.audio?.audio_url ||
      response?.audio?.url,
  );
  if (!options.returnAssetObject) {
    return uploadedUrl;
  }

  if (response?.image) {
    const image = normalizeImageItem(response.image);
    return { ...image, id: image.id || response.asset_id || response.file_id, assetId: image.assetId || response.asset_id || response.file_id };
  }
  if (response?.video) {
    const video = normalizeVideoItem(response.video);
    return { ...video, id: video.id || response.asset_id || response.file_id, assetId: video.assetId || response.asset_id || response.file_id };
  }
  if (response?.audio) {
    const audio = normalizeAudioItem(response.audio);
    return { ...audio, id: audio.id || response.asset_id || response.file_id, assetId: audio.assetId || response.asset_id || response.file_id };
  }

  return {
    id: response?.asset_id || response?.file_id || uploadedUrl,
    assetId: response?.asset_id || response?.file_id || '',
    assetType: options.assetType || '',
    name: file?.name || '',
    url: uploadedUrl,
    thumbnailUrl: uploadedUrl,
  };
}

export async function apiUploadCreationImage(file, options = {}) {
  return uploadCreationMedia('/api/creation/images/upload', file, options);
}

export async function apiUploadCreationVideo(file, options = {}) {
  return uploadCreationMedia('/api/creation/videos/upload', file, options);
}

export async function apiUploadCreationAudio(file, options = {}) {
  return uploadCreationMedia('/api/creation/audios/upload', file, options);
}

export async function apiToggleCreationImageFavorite(imageId, liked) {
  return apiRequest(`/api/creation/images/${imageId}/favorite`, {
    method: 'POST',
    body: { liked },
  });
}

export async function apiDeleteCreationImage(imageId) {
  return apiRequest(`/api/creation/images/${imageId}`, {
    method: 'DELETE',
  });
}

export async function apiBatchDeleteCreationImages(imageIds = []) {
  return apiRequest('/api/creation/images/batch-delete', {
    method: 'POST',
    body: { asset_ids: imageIds },
  });
}

export async function apiBatchDownloadCreationImages(imageIds = []) {
  const { blob, headers } = await apiDownload('/api/creation/images/batch-download', {
    method: 'POST',
    body: { asset_ids: imageIds },
  });
  triggerBlobDownload(blob, parseDownloadFilename(headers, `creation_images_${Date.now()}.zip`));
}

export async function apiDownloadCreationImage(imageId, fileName = 'creation-image.png') {
  const { blob, headers } = await apiDownload(`/api/creation/images/${imageId}/download`);
  triggerBlobDownload(blob, parseDownloadFilename(headers, fileName));
}

export async function apiGetCreationVideos(params = {}) {
  const response = await apiRequest(`/api/creation/videos${buildQuery({ page: 1, page_size: 60, ...params })}`);
  return ensureList(response).map(normalizeVideoItem);
}

export async function apiGenerateCreationVideo(payload) {
  const response = await apiRequest('/api/creation/videos/generate', {
    method: 'POST',
    body: buildCreationVideoPayload(payload),
  });
  return normalizeVideoTask(response);
}

export async function apiPollCreationVideoTask(taskId) {
  const response = await apiRequest(`/api/creation/videos/tasks/${taskId}`);
  return normalizeVideoTask(response);
}

export async function apiToggleCreationVideoFavorite(videoId, liked) {
  return apiRequest(`/api/creation/videos/${videoId}/favorite`, {
    method: 'POST',
    body: { liked },
  });
}

export async function apiDeleteCreationVideo(videoId) {
  return apiRequest(`/api/creation/videos/${videoId}`, {
    method: 'DELETE',
  });
}

export async function apiBatchDeleteCreationVideos(videoIds = []) {
  return apiRequest('/api/creation/videos/batch-delete', {
    method: 'POST',
    body: { asset_ids: videoIds },
  });
}

export async function apiBatchDownloadCreationVideos(videoIds = []) {
  const { blob, headers } = await apiDownload('/api/creation/videos/batch-download', {
    method: 'POST',
    body: { asset_ids: videoIds },
  });
  triggerBlobDownload(blob, parseDownloadFilename(headers, `creation_videos_${Date.now()}.zip`));
}

export async function apiDownloadCreationVideo(videoId, fileName = 'creation-video.mp4') {
  const { blob, headers } = await apiDownload(`/api/creation/videos/${videoId}/download`);
  triggerBlobDownload(blob, parseDownloadFilename(headers, fileName));
}

export async function apiExtractCreationVideoFrame(video, position) {
  const assetId = typeof video === 'string'
    ? video
    : video?.assetId || video?.asset_id || video?.id || '';
  if (!assetId) {
    throw new Error('当前视频缺少可提帧的资产 ID');
  }
  const extracted = await apiExtractAssetFrame(assetId, position);
  return normalizeImageItem({
    ...extracted?.raw,
    asset_id: extracted?.id || assetId,
    is_liked: Boolean(extracted?.starred),
    original_url: extracted?.url,
    thumbnail_url: extracted?.thumbnailUrl,
  });
}

export async function apiGetCreationAudios(params = {}) {
  const response = await apiRequest(`/api/creation/audios${buildQuery({ page: 1, page_size: 60, ...params })}`);
  return ensureList(response).map(normalizeAudioItem);
}

export async function apiGenerateCreationAudio(payload) {
  const response = await apiRequest('/api/creation/audios/generate', {
    method: 'POST',
    body: buildCreationAudioPayload(payload),
  });
  return normalizeAudioItem(response);
}

export async function apiToggleCreationAudioFavorite(audioId, liked) {
  return apiRequest(`/api/creation/audios/${audioId}/favorite`, {
    method: 'POST',
    body: { liked },
  });
}

export async function apiDeleteCreationAudio(audioId) {
  return apiRequest(`/api/creation/audios/${audioId}`, {
    method: 'DELETE',
  });
}

export async function apiBatchDeleteCreationAudios(audioIds = []) {
  return apiRequest('/api/creation/audios/batch-delete', {
    method: 'POST',
    body: { audio_ids: audioIds },
  });
}

export async function apiBatchDownloadCreationAudios(audioIds = []) {
  const { blob, headers } = await apiDownload('/api/creation/audios/batch-download', {
    method: 'POST',
    body: { audio_ids: audioIds },
  });
  triggerBlobDownload(blob, parseDownloadFilename(headers, `creation_audios_${Date.now()}.zip`));
}

export async function apiDownloadCreationAudio(audioId, fileName = 'creation-audio.mp3') {
  const { blob, headers } = await apiDownload(`/api/creation/audios/${audioId}/download`);
  triggerBlobDownload(blob, parseDownloadFilename(headers, fileName));
}

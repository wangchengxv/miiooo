import { apiDownload, apiRequest } from './http';
import { apiGetModels, apiGetVoices } from './subject';
import { getPreviewImageUrl, normalizeMediaUrl } from './assets';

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

function buildCreationVideoPayload(payload = {}) {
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

  return {
    prompt: payload.prompt?.trim() || '',
    model: payload.model || undefined,
    reference_mode: referenceMode,
    ratio: payload.ratio || undefined,
    resolution: normalizeVideoResolution(payload.resolution),
    duration: normalizeVideoDuration(payload.duration),
    with_audio: typeof payload.with_audio === 'boolean' ? payload.with_audio : undefined,
    mentions: mentions?.length ? mentions : undefined,
    attachments: attachments?.length ? attachments : undefined,
    first_frame_url:
      referenceMode === 'full' || referenceMode === 'video_ref' || referenceMode === 'first_frame'
        ? firstFrameUrl
        : undefined,
    last_frame_url:
      referenceMode === 'full' || referenceMode === 'video_ref' || referenceMode === 'last_frame'
        ? lastFrameUrl
        : undefined,
    reference_video_url: referenceMode === 'full' ? referenceVideoUrl : undefined,
    reference_audio_url: referenceMode === 'full' ? referenceAudioUrl : undefined,
    first_frame_asset_id: payload.first_frame_asset_id || payload.firstFrameAssetId || undefined,
    last_frame_asset_id: payload.last_frame_asset_id || payload.lastFrameAssetId || undefined,
    reference_video_asset_id: payload.reference_video_asset_id || payload.referenceVideoAssetId || undefined,
    reference_audio_asset_id: payload.reference_audio_asset_id || payload.referenceAudioAssetId || undefined,
    reference_image_asset_ids: referenceImageAssetIds?.length ? referenceImageAssetIds : undefined,
    watermark: typeof payload.watermark === 'boolean' ? payload.watermark : undefined,
  };
}

function normalizeAudioItem(item = {}) {
  return {
    id: item.id,
    assetId: item.asset_id || item.assetId || item.id || '',
    assetType: 'audio',
    name: item.voice_name || item.name || '未命名配音',
    text: item.text || '',
    voiceName: item.voice_name || '',
    voiceId: item.voice_id || '',
    url: normalizeMediaUrl(item.file_url || item.audio_url || item.url),
    createdAt: item.created_at || '',
    favorite: Boolean(item.is_favorite),
    duration: item.duration || item.metadata_json?.duration || '',
    raw: item,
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
  const [imageModels, videoModels, voices] = await Promise.all([
    apiGetModels('image'),
    apiGetModels('video'),
    apiGetVoices(),
  ]);

  return {
    imageModels,
    videoModels,
    voices,
  };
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

export async function apiGetCreationAudios(params = {}) {
  const response = await apiRequest(`/api/creation/audios${buildQuery({ page: 1, page_size: 60, ...params })}`);
  return ensureList(response).map(normalizeAudioItem);
}

export async function apiGenerateCreationAudio(payload) {
  const response = await apiRequest('/api/creation/audios/generate', {
    method: 'POST',
    body: payload,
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

import { apiDownload, apiRequest } from './http';
import { apiGetModels, apiGetVoices } from './subject';
import { normalizeMediaUrl } from './assets';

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

function normalizeImageItem(item = {}) {
  return {
    id: item.id,
    name: item.name || item.asset_name || '未命名图片',
    prompt: item.prompt || '',
    model: item.model || '',
    url: normalizeMediaUrl(item.file_url || item.original_url || item.url),
    thumbnailUrl: normalizeMediaUrl(item.thumbnail_url || item.thumbnailUrl) || normalizeMediaUrl(item.file_url || item.original_url || item.url),
    createdAt: item.created_at || '',
    liked: Boolean(item.is_liked),
    ratio: item.aspect_ratio || item.ratio || item.metadata_json?.aspect_ratio || '',
    resolution: item.resolution || item.size || item.metadata_json?.resolution || '',
    raw: item,
  };
}

function normalizeVideoItem(item = {}) {
  return {
    id: item.id,
    name: item.name || item.asset_name || '未命名视频',
    prompt: item.prompt || '',
    model: item.model || '',
    url: normalizeMediaUrl(item.file_url || item.video_url || item.url),
    thumbnailUrl: normalizeMediaUrl(item.thumbnail_url || item.thumbnailUrl),
    createdAt: item.created_at || '',
    liked: Boolean(item.is_liked),
    ratio: item.ratio || item.aspect_ratio || '',
    resolution: item.resolution || item.metadata_json?.resolution || '',
    duration: item.duration || item.metadata_json?.duration || '',
    raw: item,
  };
}

function normalizeAudioItem(item = {}) {
  return {
    id: item.id,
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

export async function apiUploadCreationImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await apiRequest('/api/creation/images/upload', {
    method: 'POST',
    body: formData,
  });
  return normalizeMediaUrl(response?.uploaded_url || response?.uploadedUrl || response?.url || response?.image?.url);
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
    body: payload,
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

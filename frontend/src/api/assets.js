import { apiDownload, apiRequest, buildApiUrl } from './http';

export function normalizeMediaUrl(url) {
  if (!url) return null;
  if (/^(?:data|blob):/i.test(url)) return url;
  if (/^https?:\/\//.test(url)) return url;
  if (url.startsWith('/')) return buildApiUrl(url);
  return buildApiUrl(`/${url}`);
}

export function isVideoFileUrl(url) {
  if (!url) return false;
  return /\.(mp4|mov|m4v|webm|m3u8)(?:[?#]|$)/i.test(url);
}

export function getPreviewImageUrl(asset = {}, explicitType = '') {
  const type = explicitType || asset.type || asset.assetType || asset.asset_type || '';
  const previewUrl = normalizeMediaUrl(asset.previewUrl || asset.preview_url);
  const thumbnailUrl = normalizeMediaUrl(asset.thumbnail_url || asset.thumbnailUrl);
  const originalUrl = normalizeMediaUrl(asset.file_url || asset.url || asset.original_url || asset.audio_url || asset.video_url);

  if (type === 'video') {
    if (previewUrl && !isVideoFileUrl(previewUrl)) return previewUrl;
    if (thumbnailUrl && !isVideoFileUrl(thumbnailUrl)) return thumbnailUrl;
    return null;
  }

  return previewUrl || thumbnailUrl || originalUrl;
}

function ensureList(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.list)) return response.list;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.data)) return response.data;
  return [];
}

function parseFileNameFromHeaders(headers, fallback) {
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

function resolveAssetRatio(asset = {}) {
  const metadata = asset.metadata_json || asset.metadataJson || {};
  return metadata.aspect_ratio || metadata.aspectRatio || metadata.ratio || asset.aspect_ratio || asset.ratio || null;
}

function resolveAssetResolution(asset = {}) {
  const metadata = asset.metadata_json || asset.metadataJson || {};
  return (
    metadata.resolution ||
    metadata.output_resolution ||
    metadata.outputResolution ||
    asset.size ||
    asset.resolution ||
    null
  );
}

function resolveAssetDuration(asset = {}) {
  const metadata = asset.metadata_json || asset.metadataJson || {};
  return metadata.duration || metadata.video_duration || asset.duration || '';
}

function resolveAssetPrompt(asset = {}) {
  const metadata = asset.metadata_json || asset.metadataJson || {};
  return asset.prompt || metadata.text || metadata.text_preview || '';
}

function resolveAssetModel(asset = {}) {
  const metadata = asset.metadata_json || asset.metadataJson || {};
  return asset.model || metadata.model || '';
}

function normalizePickerAsset(asset = {}) {
  const type = asset.asset_type || asset.type || null;
  const url = normalizeMediaUrl(asset.file_url || asset.url || asset.original_url || asset.audio_url);
  const thumbnailUrl = getPreviewImageUrl(asset, type);

  return {
    id: asset.id,
    assetId: asset.asset_id || asset.assetId || asset.id || '',
    projectId: asset.project_id || asset.projectId || '',
    name: asset.name || asset.asset_name || asset.voice_name || '未命名资产',
    type,
    url,
    thumbnailUrl,
    starred: Boolean(asset.is_starred ?? asset.starred ?? asset.is_liked ?? asset.is_favorite),
    category: asset.category || '',
    bgColor: '#1D1E1E',
    duration: resolveAssetDuration(asset),
    prompt: resolveAssetPrompt(asset),
    model: resolveAssetModel(asset),
    resolution: resolveAssetResolution(asset) || '',
    ratio: resolveAssetRatio(asset) || '',
    createdAt: asset.created_at || asset.createdAt || '',
    deletedAt: asset.deleted_at || asset.deletedAt || '',
    isDeleted: Boolean(asset.is_deleted ?? asset.isDeleted),
    raw: asset,
  };
}

function normalizeCreationImageAsset(image = {}) {
  return normalizePickerAsset({
    ...image,
    asset_type: 'image',
    file_url: image.file_url || image.original_url || image.url,
    thumbnail_url: image.thumbnail_url || image.thumbnailUrl,
    is_starred: image.is_liked,
  });
}

function normalizeCreationVideoAsset(video = {}) {
  return normalizePickerAsset({
    ...video,
    asset_type: 'video',
    file_url: video.file_url || video.video_url || video.url,
    thumbnail_url: video.thumbnail_url || video.thumbnailUrl,
    is_starred: video.is_liked,
  });
}

function normalizeCreationAudioAsset(audio = {}) {
  return normalizePickerAsset({
    ...audio,
    asset_type: 'audio',
    file_url: audio.file_url || audio.audio_url || audio.url,
    name: audio.voice_name || audio.name,
    is_starred: audio.is_favorite,
  });
}

export function apiNormalizeAssetItem(asset = {}) {
  return normalizePickerAsset(asset);
}

function emptyProjectAssetGroups() {
  return {
    chars: [],
    scenes: [],
    props: [],
    storyboard_img: [],
    storyboard_video: [],
    audio: [],
    final: [],
  };
}

function emptyCreativeAssetGroups() {
  return {
    images: [],
    videos: [],
    dubbing: [],
  };
}

function groupProjectAssets(assets = []) {
  const grouped = emptyProjectAssetGroups();

  assets.map(normalizePickerAsset).forEach((asset) => {
    if (asset.type === 'image') {
      if (asset.category === 'character') grouped.chars.push(asset);
      else if (asset.category === 'scene') grouped.scenes.push(asset);
      else if (asset.category === 'prop') grouped.props.push(asset);
      else if (asset.category === 'storyboard') grouped.storyboard_img.push(asset);
    } else if (asset.type === 'video') {
      if (asset.category === 'storyboard') grouped.storyboard_video.push(asset);
      else grouped.final.push(asset);
    } else if (asset.type === 'audio') {
      grouped.audio.push(asset);
    }
  });

  return grouped;
}

function groupCreativeAssets(payload = {}) {
  return {
    images: ensureList(payload.images).map(normalizeCreationImageAsset),
    videos: ensureList(payload.videos).map(normalizeCreationVideoAsset),
    dubbing: ensureList(payload.audios).map(normalizeCreationAudioAsset),
  };
}

function groupDeletedCreativeAssets(assets = []) {
  return assets.reduce(
    (groups, asset) => {
      const normalized = normalizePickerAsset(asset);
      if (normalized.type === 'image') groups.images.push(normalized);
      else if (normalized.type === 'video') groups.videos.push(normalized);
      else if (normalized.type === 'audio') groups.dubbing.push(normalized);
      return groups;
    },
    emptyCreativeAssetGroups(),
  );
}

async function apiListAssets(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    searchParams.set(key, String(value));
  });

  const queryString = searchParams.toString();
  const response = await apiRequest(`/api/assets${queryString ? `?${queryString}` : ''}`);
  return ensureList(response);
}

function normalizeAssetImages(asset = {}) {
  const primaryUrl = normalizeMediaUrl(asset.file_url || asset.url || asset.original_url);
  const referenceUrls = Array.isArray(asset.reference_image_urls)
    ? asset.reference_image_urls.map(normalizeMediaUrl).filter(Boolean)
    : [];
  const imageUrls = [primaryUrl, ...referenceUrls].filter(Boolean);

  return imageUrls.map((src, index) => ({
    id: `${asset.id || 'asset'}-image-${index}`,
    src,
    finalized: index === 0,
  }));
}

function normalizeAssetFrames(asset = {}) {
  const thumbnailUrl = normalizeMediaUrl(asset.thumbnail_url || asset.thumbnailUrl);
  const referenceUrls = Array.isArray(asset.reference_image_urls)
    ? asset.reference_image_urls.map(normalizeMediaUrl).filter(Boolean)
    : [];
  const frameUrls = [thumbnailUrl, ...referenceUrls].filter(Boolean);

  return frameUrls.map((src, index) => ({
    id: `${asset.id || 'asset'}-frame-${index}`,
    src,
    finalized: index === 0,
  }));
}

function normalizeAssetDetail(asset = {}) {
  return {
    id: asset.id || '',
    name: asset.name || '',
    description: asset.description || '',
    prompt: asset.prompt || '',
    model: asset.model || '',
    ratio: resolveAssetRatio(asset) || '',
    resolution: resolveAssetResolution(asset) || '',
    generatedAt: asset.created_at || '',
    images: normalizeAssetImages(asset),
  };
}

function normalizeShotDetail(asset = {}) {
  const metadata = asset.metadata_json || asset.metadataJson || {};

  return {
    id: asset.id || '',
    shotNumber:
      metadata.shot_number ||
      metadata.shotNumber ||
      metadata.storyboard_number ||
      metadata.storyboardNumber ||
      '',
    prompt: asset.prompt || '',
    model: asset.model || '',
    resolution: resolveAssetResolution(asset) || '',
    generatedAt: asset.created_at || '',
    images: normalizeAssetImages(asset),
  };
}

function normalizeShotVideoDetail(asset = {}) {
  const metadata = asset.metadata_json || asset.metadataJson || {};

  return {
    id: asset.id || '',
    shotNumber:
      metadata.shot_number ||
      metadata.shotNumber ||
      metadata.storyboard_number ||
      metadata.storyboardNumber ||
      '',
    prompt: asset.prompt || '',
    model: asset.model || '',
    resolution: resolveAssetResolution(asset) || '',
    duration: resolveAssetDuration(asset),
    ratio: resolveAssetRatio(asset) || '',
    generatedAt: asset.created_at || '',
    videoSrc: normalizeMediaUrl(asset.file_url || asset.url),
    frames: normalizeAssetFrames(asset),
  };
}

function formatDayLabel(value) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday - startOfTarget) / 86400000);

  if (diffDays === 0) return '今天';
  if (diffDays === 1) return '昨天';
  return date.toLocaleDateString('zh-CN');
}

function groupCreativeDaysByType(payload = {}) {
  const grouped = {
    image: [],
    video: [],
    dubbing: [],
  };

  const buckets = {
    image: new Map(),
    video: new Map(),
    dubbing: new Map(),
  };

  const merged = [
    ...ensureList(payload.images).map(normalizeCreationImageAsset),
    ...ensureList(payload.videos).map(normalizeCreationVideoAsset),
    ...ensureList(payload.audios).map(normalizeCreationAudioAsset),
  ];

  merged.forEach((asset) => {
    const groupKey = asset.type === 'image' ? 'image' : asset.type === 'video' ? 'video' : asset.type === 'audio' ? 'dubbing' : null;
    if (!groupKey) return;

    const dateKey = asset.createdAt || '';
    const bucketKey = dateKey ? new Date(dateKey).toISOString().slice(0, 10) : `${groupKey}-unknown`;
    const label = formatDayLabel(dateKey);
    const card = {
      id: asset.id,
      name: asset.name,
      duration: asset.duration,
      starred: asset.starred,
      url: asset.url,
      thumbnailUrl: asset.thumbnailUrl,
      type: asset.type,
      model: asset.model,
      prompt: asset.prompt,
      createdAt: asset.createdAt,
    };

    if (!buckets[groupKey].has(bucketKey)) {
      buckets[groupKey].set(bucketKey, {
        date: label || '更早',
        sortValue: dateKey || '',
        cards: [],
      });
    }

    buckets[groupKey].get(bucketKey).cards.push(card);
  });

  Object.entries(buckets).forEach(([key, map]) => {
    grouped[key] = Array.from(map.values())
      .sort((left, right) => (left.sortValue < right.sortValue ? 1 : -1))
      .map(({ sortValue, ...item }) => item)
      .filter((item) => item.cards.length > 0);
  });

  return grouped;
}

async function apiGetCreationPayload() {
  const [images, videos, audios] = await Promise.all([
    apiRequest('/api/creation/images?page=1&page_size=100'),
    apiRequest('/api/creation/videos?page=1&page_size=100'),
    apiRequest('/api/creation/audios?page=1&page_size=100'),
  ]);

  return { images, videos, audios };
}

export async function apiGetAssetDetail(assetId) {
  if (!assetId) return null;
  const response = await apiRequest(`/api/assets/${assetId}`);
  return response ? normalizeAssetDetail(response) : null;
}

export async function apiGetCreativeAudioDetail(audioId, assetId) {
  if (!audioId && !assetId) return null;

  const [audioResponse, assetResponse] = await Promise.all([
    audioId ? apiRequest(`/api/creation/audios/${audioId}`) : Promise.resolve(null),
    assetId ? apiRequest(`/api/assets/${assetId}`) : Promise.resolve(null),
  ]);

  const merged = {
    ...(assetResponse || {}),
    ...(audioResponse || {}),
    id: audioResponse?.id || assetResponse?.id || audioId || assetId || '',
    asset_id: assetResponse?.id || audioResponse?.asset_id || assetId || '',
    asset_type: 'audio',
    category: assetResponse?.category || 'audio',
    name: assetResponse?.name || audioResponse?.name || audioResponse?.voice_name || '未命名配音',
    file_url: assetResponse?.file_url || audioResponse?.audio_url || audioResponse?.url,
    prompt: assetResponse?.prompt || audioResponse?.prompt || audioResponse?.text || '',
    model: assetResponse?.model || audioResponse?.model || '',
    metadata_json: {
      ...(assetResponse?.metadata_json || {}),
      ...(audioResponse?.metadata_json || {}),
      voice_name: audioResponse?.voice_name || assetResponse?.metadata_json?.voice_name,
      voice_id: audioResponse?.voice_id || assetResponse?.metadata_json?.voice_id,
      speed: audioResponse?.speed ?? assetResponse?.metadata_json?.speed,
      emotion: audioResponse?.emotion ?? assetResponse?.metadata_json?.emotion,
      text: audioResponse?.text || assetResponse?.metadata_json?.text || assetResponse?.prompt || '',
      duration: audioResponse?.duration ?? assetResponse?.metadata_json?.duration,
    },
    duration: audioResponse?.duration ?? assetResponse?.metadata_json?.duration,
    created_at: audioResponse?.created_at || assetResponse?.created_at,
    is_favorite: audioResponse?.is_favorite ?? assetResponse?.is_starred,
    is_starred: assetResponse?.is_starred ?? audioResponse?.is_favorite,
  };

  return normalizePickerAsset(merged);
}

export async function apiGetShotDetail(shotId) {
  if (!shotId) return null;
  const response = await apiRequest(`/api/assets/${shotId}`);
  return response ? normalizeShotDetail(response) : null;
}

export async function apiGetShotVideoDetail(shotId) {
  if (!shotId) return null;
  const response = await apiRequest(`/api/assets/${shotId}`);
  return response ? normalizeShotVideoDetail(response) : null;
}

export async function apiGetCreativeDays() {
  return groupCreativeDaysByType(await apiGetCreationPayload());
}

export async function apiGetProjectAssets(projectId) {
  if (!projectId) {
    return emptyProjectAssetGroups();
  }

  const assets = await apiListAssets({
    project_id: projectId,
    page: 1,
    page_size: 200,
  });

  return groupProjectAssets(assets);
}

export async function apiGetCreativeAssets() {
  return groupCreativeAssets(await apiGetCreationPayload());
}

export async function apiGetCreativeTrashAssets() {
  const assets = await apiListAssets({
    deleted_only: true,
    scope: 'creation',
    page: 1,
    page_size: 200,
  });
  return groupDeletedCreativeAssets(assets);
}

export async function apiGetAssets(params = {}) {
  const assets = await apiListAssets({
    page: 1,
    page_size: 200,
    ...params,
  });

  return assets.map(normalizePickerAsset);
}

export async function apiUpdateAsset(assetId, patch = {}) {
  if (!assetId) return null;
  return apiRequest(`/api/assets/${assetId}`, {
    method: 'PATCH',
    body: patch,
  });
}

export async function apiToggleAssetStar(assetId, starred) {
  if (!assetId) return null;
  return apiUpdateAsset(assetId, { is_starred: starred });
}

export async function apiDeleteAsset(assetId) {
  if (!assetId) return null;
  return apiRequest(`/api/assets/${assetId}`, {
    method: 'DELETE',
  });
}

export async function apiBatchDeleteAssets(assetIds = []) {
  if (!assetIds.length) return null;
  return apiRequest('/api/assets/batch-delete', {
    method: 'POST',
    body: { asset_ids: assetIds },
  });
}

export async function apiRestoreAsset(assetId) {
  if (!assetId) return null;
  return apiRequest(`/api/assets/${assetId}/restore`, {
    method: 'POST',
  });
}

export async function apiBatchRestoreAssets(assetIds = []) {
  if (!assetIds.length) return null;
  return apiRequest('/api/assets/restore', {
    method: 'POST',
    body: { asset_ids: assetIds },
  });
}

export async function apiDownloadProjectAssets(projectId) {
  const { blob, headers } = await apiDownload(`/api/projects/${projectId}/assets/download`, {
    method: 'POST',
  });
  triggerBlobDownload(blob, parseFileNameFromHeaders(headers, `project_assets_${projectId}.zip`));
}

export async function apiDownloadAsset(assetId, fallbackName = 'asset', options = {}) {
  if (!assetId) return;
  const { preferOriginal = true } = options;
  const searchParams = new URLSearchParams();
  searchParams.set('prefer_origin', preferOriginal ? 'true' : 'false');
  const { blob, headers } = await apiDownload(`/api/assets/${assetId}/download?${searchParams.toString()}`, {
    method: 'GET',
  });
  triggerBlobDownload(blob, parseFileNameFromHeaders(headers, fallbackName));
}

export async function apiExtractAssetFrame(assetId, position) {
  if (!assetId) {
    throw new Error('缺少视频资产 ID');
  }
  if (!['first', 'last'].includes(position)) {
    throw new Error('提帧位置仅支持 first 或 last');
  }
  const response = await apiRequest(`/api/assets/${assetId}/extract-frame`, {
    method: 'POST',
    body: { position },
  });
  return apiNormalizeAssetItem(response);
}

export async function apiDownloadByUrl(url, fileName = 'asset') {
  if (!url) return;
  const { blob } = await apiDownload(url, {
    method: 'GET',
  });
  triggerBlobDownload(blob, fileName);
}

export async function apiToggleCreativeFavorite(type, id, liked) {
  const pathMap = {
    image: `/api/creation/images/${id}/favorite`,
    video: `/api/creation/videos/${id}/favorite`,
    dubbing: `/api/creation/audios/${id}/favorite`,
  };

  const path = pathMap[type];
  if (!path) return null;
  return apiRequest(path, {
    method: 'POST',
    body: { liked },
  });
}

export async function apiDeleteCreativeAsset(type, id) {
  const pathMap = {
    image: `/api/creation/images/${id}`,
    video: `/api/creation/videos/${id}`,
    dubbing: `/api/creation/audios/${id}`,
  };

  const path = pathMap[type];
  if (!path) return null;
  return apiRequest(path, {
    method: 'DELETE',
  });
}

export async function apiBatchDeleteCreativeAssets(type, ids = []) {
  if (!ids.length) return null;
  const configMap = {
    image: { path: '/api/creation/images/batch-delete', body: { asset_ids: ids } },
    video: { path: '/api/creation/videos/batch-delete', body: { asset_ids: ids } },
    dubbing: { path: '/api/creation/audios/batch-delete', body: { audio_ids: ids } },
  };

  const config = configMap[type];
  if (!config) return null;
  return apiRequest(config.path, {
    method: 'POST',
    body: config.body,
  });
}

export async function apiDownloadCreativeAsset(type, id, fallbackName = 'asset') {
  if (type === 'image') {
    const { blob, headers } = await apiDownload(`/api/creation/images/${id}/download`);
    triggerBlobDownload(blob, parseFileNameFromHeaders(headers, `${fallbackName}.png`));
    return;
  }

  if (type === 'dubbing') {
    const { blob, headers } = await apiDownload(`/api/creation/audios/${id}/download`);
    triggerBlobDownload(blob, parseFileNameFromHeaders(headers, `${fallbackName}.mp3`));
    return;
  }

  if (type === 'video') {
    const { blob, headers } = await apiDownload(`/api/creation/videos/${id}/download`);
    triggerBlobDownload(blob, parseFileNameFromHeaders(headers, `${fallbackName}.mp4`));
  }
}

export async function apiBatchDownloadCreativeAssets(type, ids = [], fallbackName = 'creation_assets') {
  if (!ids.length) return;

  if (type === 'image') {
    const { blob, headers } = await apiDownload('/api/creation/images/batch-download', {
      method: 'POST',
      body: { asset_ids: ids },
    });
    triggerBlobDownload(blob, parseFileNameFromHeaders(headers, `${fallbackName}.zip`));
    return;
  }

  if (type === 'dubbing') {
    const { blob, headers } = await apiDownload('/api/creation/audios/batch-download', {
      method: 'POST',
      body: { audio_ids: ids },
    });
    triggerBlobDownload(blob, parseFileNameFromHeaders(headers, `${fallbackName}.zip`));
    return;
  }

  if (type === 'video') {
    const { blob, headers } = await apiDownload('/api/creation/videos/batch-download', {
      method: 'POST',
      body: { asset_ids: ids },
    });
    triggerBlobDownload(blob, parseFileNameFromHeaders(headers, `${fallbackName}.zip`));
  }
}

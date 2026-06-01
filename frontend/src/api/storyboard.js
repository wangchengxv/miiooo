import { apiRequest, buildApiUrl } from './http';

function normalizeMediaUrl(url) {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  if (url.startsWith('/')) return buildApiUrl(url);
  return buildApiUrl(`/${url}`);
}

function toDurationLabel(duration) {
  const numericDuration = Number(duration);
  if (!Number.isFinite(numericDuration) || numericDuration <= 0) return '';
  return Number.isInteger(numericDuration) ? `${numericDuration}s` : `${numericDuration}s`;
}

function parseDuration(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const normalized = String(value).trim();
  if (!normalized || normalized === '自动匹配') return null;
  const parsed = Number.parseFloat(normalized.replace(/s$/i, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeVideoResolution(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized || undefined;
}

function normalizeOptionalMediaUrl(url) {
  return url ? normalizeMediaUrl(url) : undefined;
}

function resolveStoryboardReferenceMode(params = {}) {
  const explicit = String(params.referenceMode || params.reference_mode || '').trim();
  if (explicit) return explicit;

  if (params.mode === 'first-last') {
    return extractMediaUrl(params.lastFrame) ? 'video_ref' : 'first_frame';
  }

  return 'full';
}

function normalizeNarrationSegments(storyboard) {
  const rawSegments = storyboard?.gen_params?.narration_segments;
  if (Array.isArray(rawSegments) && rawSegments.length > 0) {
    return rawSegments
      .map((segment) => ({
        type: segment?.type || 'text',
        value: segment?.value || '',
      }))
      .filter((segment) => segment.value !== '');
  }

  if (storyboard?.voiceover) {
    return [{ type: 'text', value: storyboard.voiceover }];
  }

  return [];
}

function normalizeMainRefs(storyboard) {
  const rawRefs = Array.isArray(storyboard?.gen_params?.main_refs)
    ? storyboard.gen_params.main_refs
    : Array.isArray(storyboard?.reference_image_urls)
      ? storyboard.reference_image_urls
      : [];

  return rawRefs
    .map((item, index) => {
      if (typeof item === 'string') {
        const url = normalizeMediaUrl(item);
        return url
          ? {
              id: `${storyboard?.id || 'storyboard'}-ref-${index}`,
              url,
              name: '',
              type: 'image',
            }
          : null;
      }

      const url = normalizeMediaUrl(item?.url || item?.imageUrl);
      return {
        id: item?.id || url || `${storyboard?.id || 'storyboard'}-ref-${index}`,
        url,
        name: item?.name || '',
        type: item?.type || 'image',
      };
    })
    .filter(Boolean);
}

function buildImageMedia(storyboard) {
  const url = normalizeMediaUrl(storyboard?.image_url);
  if (!url) return null;

  return {
    id: storyboard?.id ? `${storyboard.id}-image` : url,
    url,
    name: `shot-${storyboard?.shot_number || 1}-image.png`,
    type: 'image',
  };
}

function buildVideoMedia(storyboard) {
  const url = normalizeMediaUrl(storyboard?.video_url);
  if (!url) return null;

  return {
    id: storyboard?.video_asset_id || (storyboard?.id ? `${storyboard.id}-video` : url),
    assetId: storyboard?.video_asset_id || (storyboard?.id ? `${storyboard.id}-video` : url),
    url,
    name: `shot-${storyboard?.shot_number || 1}-video.mp4`,
    type: 'video',
    model: storyboard?.video_model || storyboard?.gen_params?.video_model || '',
    resolution: storyboard?.video_resolution || storyboard?.gen_params?.video_resolution || '',
    duration:
      storyboard?.video_duration ??
      storyboard?.gen_params?.video_duration ??
      storyboard?.duration ??
      null,
    thumbnailUrl:
      normalizeMediaUrl(storyboard?.video_thumbnail_url) ||
      normalizeMediaUrl(storyboard?.image_url),
    promptRaw: storyboard?.gen_params?.prompt_raw || storyboard?.content || '',
    promptResolved: storyboard?.gen_params?.prompt_resolved || '',
    assetBindings: Array.isArray(storyboard?.gen_params?.asset_bindings) ? storyboard.gen_params.asset_bindings : [],
    finalized: Boolean(storyboard?.gen_params?.video_finalized),
  };
}

function serializeNarrationSegments(narration) {
  const segments = Array.isArray(narration?.segments) ? narration.segments : [];
  return segments
    .map((segment) => ({
      type: segment?.type || 'text',
      value: segment?.value || '',
    }))
    .filter((segment) => segment.value !== '');
}

function serializeMainRefs(mainRefs) {
  if (!Array.isArray(mainRefs)) return [];
  return mainRefs
    .map((item, index) => {
      const url = normalizeMediaUrl(item?.url || item?.imageUrl || item);
      if (!url) return null;
      return {
        id: item?.id || `${index}`,
        url,
        name: item?.name || '',
        type: item?.type || 'image',
      };
    })
    .filter(Boolean);
}

function extractMediaUrl(media) {
  if (!media) return null;
  return normalizeMediaUrl(media?.url || media?.imageUrl || media?.videoUrl || media);
}

function extractMediaAssetId(media) {
  if (!media) return undefined;
  return media.assetId || media.asset_id || media.id || undefined;
}

function normalizeStoryboardVideoMention(item = {}) {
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

function normalizeStoryboardVideoAttachment(item = {}) {
  const assetType = String(item.asset_type || item.assetType || item.type || '').trim();
  const url = normalizeOptionalMediaUrl(item.url || item.imageUrl || item.videoUrl || item.audioUrl);
  if (!assetType || !url) return null;
  return {
    asset_id: item.asset_id || item.assetId || item.id || undefined,
    asset_type: assetType,
    asset_name: item.asset_name || item.assetName || item.name || undefined,
    url,
    role: item.role || undefined,
    source: item.source || undefined,
  };
}

function resolveStoryboardVideoReferenceImages(params = {}) {
  const directReferences = Array.isArray(params.referenceImages)
    ? params.referenceImages
    : Array.isArray(params.reference_images)
      ? params.reference_images
      : [];

  const mergedReferences = [
    ...directReferences,
    params.referenceSubject,
    params.referenceImage,
  ];

  return [...new Set(mergedReferences.map((item) => extractMediaUrl(item)).filter(Boolean))];
}

export function normalizeStoryboard(storyboard) {
  const narrationSegments = normalizeNarrationSegments(storyboard);
  const description = storyboard?.content || '';

  return {
    id: storyboard?.id || '',
    projectId: storyboard?.project_id || '',
    episodeId: storyboard?.episode_id || null,
    number: Number(storyboard?.shot_number) || 1,
    description,
    params: {
      framing: storyboard?.shot_type || '',
      cameraMotion: storyboard?.camera || '',
      angle: storyboard?.camera_angle || '',
      composition: storyboard?.composition || '',
      duration: toDurationLabel(storyboard?.duration),
    },
    lightShadow: storyboard?.lighting || '',
    ambientSound: storyboard?.ambient_sound || '',
    narration: {
      segments: narrationSegments,
    },
    mainRefs: normalizeMainRefs(storyboard),
    storyboardImage: buildImageMedia(storyboard),
    storyboardVideo: buildVideoMedia(storyboard),
    characterIds: Array.isArray(storyboard?.character_ids) ? storyboard.character_ids : [],
    sceneId: storyboard?.scene_id || null,
    propIds: Array.isArray(storyboard?.prop_ids) ? storyboard.prop_ids : [],
    imagePrompt: storyboard?.image_prompt || description,
    voiceover:
      storyboard?.voiceover ||
      narrationSegments.map((segment) => segment.value).join(''),
    sortOrder: Number(storyboard?.sort_order) || 0,
    genParams:
      storyboard?.gen_params && typeof storyboard.gen_params === 'object'
        ? storyboard.gen_params
        : {},
    createdAt: storyboard?.created_at || '',
    updatedAt: storyboard?.updated_at || '',
  };
}

function buildCreatePayload(data = {}) {
  const narrationSegments = serializeNarrationSegments(data.narration);

  return {
    episode_id: data.episodeId || null,
    shot_number: Number(data.number) || 1,
    content: data.description?.trim() || undefined,
    shot_type: data.params?.framing || undefined,
    camera: data.params?.cameraMotion || undefined,
    camera_angle: data.params?.angle || undefined,
    composition: data.params?.composition || undefined,
    duration: parseDuration(data.params?.duration),
    lighting: data.lightShadow || undefined,
    ambient_sound: data.ambientSound || undefined,
    voiceover:
      narrationSegments.length > 0
        ? narrationSegments.map((segment) => segment.value).join('')
        : undefined,
    image_prompt: data.imagePrompt || data.description?.trim() || undefined,
    character_ids: Array.isArray(data.characterIds) ? data.characterIds : undefined,
    scene_id: data.sceneId || undefined,
    prop_ids: Array.isArray(data.propIds) ? data.propIds : undefined,
    anchor_storyboard_id: data.anchorShotId || undefined,
    position: data.position || undefined,
    clone_from_storyboard_id: data.cloneFromShotId || undefined,
  };
}

function buildUpdatePayload(data = {}) {
  const payload = {};
  const nextGenParams =
    data.genParams && typeof data.genParams === 'object'
      ? { ...data.genParams }
      : {};

  if (data.description !== undefined) {
    payload.content = data.description;
    if (!data.imagePrompt && data.description?.trim()) {
      payload.image_prompt = data.description.trim();
    }
  }
  if (data.params?.framing !== undefined) {
    payload.shot_type = data.params.framing || null;
  }
  if (data.params?.cameraMotion !== undefined) {
    payload.camera = data.params.cameraMotion || null;
  }
  if (data.params?.angle !== undefined) {
    payload.camera_angle = data.params.angle || null;
  }
  if (data.params?.composition !== undefined) {
    payload.composition = data.params.composition || null;
  }
  if (data.params?.duration !== undefined) {
    payload.duration = parseDuration(data.params.duration);
  }
  if (data.lightShadow !== undefined) {
    payload.lighting = data.lightShadow || null;
  }
  if (data.ambientSound !== undefined) {
    payload.ambient_sound = data.ambientSound || null;
  }
  if (data.imagePrompt !== undefined) {
    payload.image_prompt = data.imagePrompt || null;
  }
  if (data.storyboardImage !== undefined) {
    payload.image_url = extractMediaUrl(data.storyboardImage);
  }
  if (data.storyboardVideo !== undefined) {
    payload.video_url = extractMediaUrl(data.storyboardVideo);
  }
  if (data.characterIds !== undefined) {
    payload.character_ids = Array.isArray(data.characterIds) ? data.characterIds : [];
  }
  if (data.sceneId !== undefined) {
    payload.scene_id = data.sceneId || null;
  }
  if (data.propIds !== undefined) {
    payload.prop_ids = Array.isArray(data.propIds) ? data.propIds : [];
  }
  if (data.mainRefs !== undefined) {
    const mainRefs = serializeMainRefs(data.mainRefs);
    payload.reference_image_urls = mainRefs.map((item) => item.url).filter(Boolean);
    nextGenParams.main_refs = mainRefs;
  }
  if (data.narration !== undefined) {
    const narrationSegments = serializeNarrationSegments(data.narration);
    payload.voiceover = narrationSegments.map((segment) => segment.value).join('');
    nextGenParams.narration_segments = narrationSegments;
  }
  if (data.storyboardVideo?.finalized !== undefined) {
    nextGenParams.video_finalized = Boolean(data.storyboardVideo.finalized);
  }
  if (data.globalVoiceParams !== undefined) {
    nextGenParams.global_voice_params = data.globalVoiceParams || {};
  }

  if (Object.keys(nextGenParams).length > 0) {
    payload.gen_params = nextGenParams;
  }

  return payload;
}

export async function apiUpdateShotFinalized(projectId, shotId, finalized, currentGenParams = {}) {
  if (!projectId || !shotId) {
    return null;
  }

  const response = await apiRequest(`/api/projects/${projectId}/storyboards/${shotId}`, {
    method: 'PATCH',
    body: {
      gen_params: {
        ...(currentGenParams && typeof currentGenParams === 'object' ? currentGenParams : {}),
        video_finalized: Boolean(finalized),
      },
    },
  });

  return normalizeStoryboard(response);
}

export async function apiGetShots(projectId, episodeId) {
  if (!projectId) return [];

  const searchParams = new URLSearchParams();
  if (episodeId) {
    searchParams.set('episode_id', episodeId);
  }

  const queryString = searchParams.toString();
  const response = await apiRequest(
    `/api/projects/${projectId}/storyboards${queryString ? `?${queryString}` : ''}`,
  );

  return Array.isArray(response) ? response.map(normalizeStoryboard) : [];
}

export async function apiGenerateStoryboardsFromEpisode(projectId, episodeId, model) {
  if (!projectId || !episodeId) return [];

  const response = await apiRequest(`/api/projects/${projectId}/storyboards/generate`, {
    method: 'POST',
    body: {
      episode_id: episodeId,
      model: model || undefined,
    },
  });

  return Array.isArray(response) ? response.map(normalizeStoryboard) : [];
}

export async function apiUploadFile(projectId, shotId, file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await apiRequest(`/api/projects/${projectId}/storyboards/${shotId}/upload-image`, {
    method: 'POST',
    body: formData,
  });

  return normalizeStoryboard(response);
}

export async function apiUploadVideo(projectId, shotId, file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await apiRequest(`/api/projects/${projectId}/storyboards/${shotId}/upload-video`, {
    method: 'POST',
    body: formData,
  });

  return normalizeStoryboard(response);
}

export async function apiGenerateImage(projectId, shotId, params = {}) {
  const referenceImages = Array.isArray(params.refImages)
    ? params.refImages.map((item) => extractMediaUrl(item)).filter(Boolean)
    : [];
  const resolvedCount = Number(params.count ?? params.imageCount);

  const response = await apiRequest(
    `/api/projects/${projectId}/storyboards/${shotId}/generate-image`,
    {
      method: 'POST',
      body: {
        prompt: params.prompt?.trim() || undefined,
        model: params.model || undefined,
        resolution: params.resolution || undefined,
        aspect_ratio: params.ratio || undefined,
        reference_images: referenceImages.length > 0 ? referenceImages : undefined,
        count: Number.isFinite(resolvedCount) && resolvedCount > 0 ? resolvedCount : undefined,
      },
    },
  );

  return normalizeStoryboard(response);
}

export async function apiGenerateVideo(projectId, shotId, params = {}) {
  const referenceMode = resolveStoryboardReferenceMode(params);
  const referenceImages = resolveStoryboardVideoReferenceImages(params);
  const attachments = Array.isArray(params.attachments)
    ? params.attachments.map(normalizeStoryboardVideoAttachment).filter(Boolean)
    : undefined;
  const mentions = Array.isArray(params.mentions)
    ? params.mentions.map(normalizeStoryboardVideoMention).filter(Boolean)
    : undefined;
  const referenceImageAssetIds = Array.isArray(params.reference_image_asset_ids || params.referenceImageAssetIds)
    ? (params.reference_image_asset_ids || params.referenceImageAssetIds).map((value) => String(value || '').trim()).filter(Boolean)
    : undefined;

  const response = await apiRequest(
    `/api/projects/${projectId}/storyboards/${shotId}/generate-video`,
    {
      method: 'POST',
      body: {
        mode: params.mode || undefined,
        prompt: params.prompt?.trim() || undefined,
        model: params.model || undefined,
        reference_mode: referenceMode,
        first_frame_url:
          referenceMode === 'full' || referenceMode === 'video_ref' || referenceMode === 'first_frame'
            ? extractMediaUrl(params.firstFrame)
            : undefined,
        last_frame_url:
          referenceMode === 'full' || referenceMode === 'video_ref' || referenceMode === 'last_frame'
            ? extractMediaUrl(params.lastFrame)
            : undefined,
        duration: parseDuration(params.duration) ?? undefined,
        resolution: normalizeVideoResolution(params.resolution || params.quality),
        sound_effect: Boolean(params.sound),
        reference_video_url:
          referenceMode === 'full' || referenceMode === 'video_ref'
            ? extractMediaUrl(params.referenceVideo)
            : undefined,
        reference_audio_url: referenceMode === 'full' ? extractMediaUrl(params.referenceAudio) : undefined,
        reference_images: referenceImages.length > 0 ? referenceImages : undefined,
        mentions: mentions?.length ? mentions : undefined,
        attachments: attachments?.length ? attachments : undefined,
        first_frame_asset_id: extractMediaAssetId(params.firstFrame),
        last_frame_asset_id: extractMediaAssetId(params.lastFrame),
        reference_video_asset_id: extractMediaAssetId(params.referenceVideo),
        reference_audio_asset_id: extractMediaAssetId(params.referenceAudio),
        reference_image_asset_ids: referenceImageAssetIds?.length ? referenceImageAssetIds : undefined,
        mentioned_subjects: Array.isArray(params.mentionedSubjects) ? params.mentionedSubjects : undefined,
        ratio: params.ratio || undefined,
        generate_mode: params.generateMode || undefined,
      },
    },
  );

  return normalizeStoryboard(response);
}

export async function apiCreateShot(projectId, data = {}) {
  const response = await apiRequest(`/api/projects/${projectId}/storyboards`, {
    method: 'POST',
    body: buildCreatePayload(data),
  });

  return normalizeStoryboard(response);
}

export async function apiUpdateShot(projectId, shotId, data = {}) {
  const response = await apiRequest(`/api/projects/${projectId}/storyboards/${shotId}`, {
    method: 'PATCH',
    body: buildUpdatePayload(data),
  });

  return normalizeStoryboard(response);
}

export async function apiDeleteShot(projectId, shotId) {
  return apiRequest(`/api/projects/${projectId}/storyboards/${shotId}`, {
    method: 'DELETE',
  });
}

export async function apiReorderShots(projectId, orderedIds) {
  return apiRequest(`/api/projects/${projectId}/storyboards/reorder`, {
    method: 'POST',
    body: {
      ordered_ids: orderedIds,
    },
  });
}

const DEFAULT_IMAGE_RATIOS = ['1:1'];
const DEFAULT_IMAGE_RESOLUTIONS = ['1K'];
const DEFAULT_VIDEO_RATIOS = ['16:9'];
const DEFAULT_VIDEO_RESOLUTIONS = ['720P'];
const DEFAULT_VIDEO_DURATIONS = ['5'];
const DEFAULT_VIDEO_GENERATION_MODES = ['full'];
const DEFAULT_VIDEO_REFERENCE_MODES = ['full'];
const VIDEO_GENERATION_MODE_LABELS = {
  full: '全能参考',
  text_to_video: '文生视频',
  first_frame: '首帧参考',
  start_end: '首尾帧',
  reference_subjects: '主体参考',
  multiframe: '智能多帧',
  video_ref: '视频参考',
};
const VIDEO_REFERENCE_MODE_LABELS = {
  full: '全能参考',
  video_ref: '首尾帧',
  first_frame: '首帧参考',
  last_frame: '尾帧参考',
};

function getModelId(model) {
  return String(model?.modelId || model?.model_id || model?.value || '').trim();
}

const KLING_UNIFIED_VIDEO_MODEL_IDS = ['video-kling-v3', 'kling-v2-6', 'kling-v1', 'kling-v1-6', 'kling-v3'];
const KLING_OMNI_VIDEO_MODEL_IDS = ['video-kling-v3-omni', 'kling-video-o1', 'kling-v3-omni'];
const HAPPYHORSE_TEXT_MODEL_IDS = ['happyhorse-1.0-t2v'];
const HAPPYHORSE_IMAGE_MODEL_IDS = ['happyhorse-1.0-i2v'];
const HAPPYHORSE_REFERENCE_MODEL_IDS = ['happyhorse-1.0-r2v'];

function getKlingVideoModeLabels(modelId) {
  if (KLING_UNIFIED_VIDEO_MODEL_IDS.includes(modelId)) {
    return {
      ...VIDEO_REFERENCE_MODE_LABELS,
      full: '文生视频',
      first_frame: '首帧参考',
    };
  }
  if (KLING_OMNI_VIDEO_MODEL_IDS.includes(modelId)) {
    return {
      ...VIDEO_REFERENCE_MODE_LABELS,
      video_ref: '参考视频驱动',
    };
  }
  return VIDEO_REFERENCE_MODE_LABELS;
}

function getVideoGenerationModeLabel(value, capabilities = {}) {
  if (capabilities.isKlingUnifiedModel && value === 'reference_subjects') return '多图参考';
  if (capabilities.isKlingOmniModel && value === 'video_ref') return '参考视频驱动';
  if (HAPPYHORSE_IMAGE_MODEL_IDS.includes(capabilities.modelId) && value === 'first_frame') return '图生视频';
  if (HAPPYHORSE_REFERENCE_MODEL_IDS.includes(capabilities.modelId) && value === 'reference_subjects') return '参考生视频';
  return VIDEO_GENERATION_MODE_LABELS[value] || value;
}

function getVideoSemanticConfig(model) {
  const modelId = getModelId(model);
  const isKlingUnifiedModel = KLING_UNIFIED_VIDEO_MODEL_IDS.includes(modelId);
  const isKlingOmniModel = KLING_OMNI_VIDEO_MODEL_IDS.includes(modelId);
  const isHappyHorseTextModel = HAPPYHORSE_TEXT_MODEL_IDS.includes(modelId);
  const isHappyHorseImageModel = HAPPYHORSE_IMAGE_MODEL_IDS.includes(modelId);
  const isHappyHorseReferenceModel = HAPPYHORSE_REFERENCE_MODEL_IDS.includes(modelId);
  return {
    modelId,
    referenceModeLabels: getKlingVideoModeLabels(modelId),
    isKlingUnifiedModel,
    supportsKlingTextMode: isKlingUnifiedModel,
    supportsKlingImageMode: isKlingUnifiedModel,
    supportsKlingMultiImageMode: isKlingUnifiedModel,
    isKlingTextModel: ['kling-v2-6', 'kling-v3'].includes(modelId),
    isKlingImageModel: modelId === 'kling-v1',
    isKlingMultiImageModel: modelId === 'kling-v1-6',
    isKlingOmniModel,
    isHappyHorseTextModel,
    isHappyHorseImageModel,
    isHappyHorseReferenceModel,
  };
}

function getReferenceModeLabel(value, labels = VIDEO_REFERENCE_MODE_LABELS) {
  return labels?.[value] || VIDEO_REFERENCE_MODE_LABELS[value] || value;
}

function normalizeList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item || '').trim())
    .filter(Boolean);
}

function uniqueList(value) {
  return [...new Set(normalizeList(value))];
}

function uniqueNormalizedList(value, normalizer) {
  return [...new Set(normalizeList(value).map((item) => normalizer(item)).filter(Boolean))];
}

function toPositiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function clampPositiveInteger(value, minimum = 1) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return minimum;
  return Math.max(minimum, parsed);
}

function normalizeVideoResolutionValue(value) {
  return String(value || '').trim().toUpperCase();
}

function normalizeVideoDurationValue(value) {
  const normalized = String(value || '').trim().replace(/s$/i, '');
  if (!normalized) return '';
  const parsed = Number.parseInt(normalized, 10);
  return Number.isFinite(parsed) && parsed > 0 ? String(parsed) : '';
}

function toNonNegativeInteger(value, fallback = 0) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function getImageModelCapabilities(model) {
  const rawCapabilities = model?.capabilities && typeof model.capabilities === 'object'
    ? model.capabilities
    : {};
  const resolutionSizeMap = rawCapabilities?.resolution_size_map && typeof rawCapabilities.resolution_size_map === 'object'
    ? rawCapabilities.resolution_size_map
    : {};
  const modelId = getModelId(model);

  const supportedRatios = uniqueList(rawCapabilities.supported_aspect_ratios);
  const supportedResolutions = uniqueList(
    rawCapabilities.supported_resolutions?.length
      ? rawCapabilities.supported_resolutions
      : Object.keys(resolutionSizeMap),
  );

  return {
    modelId,
    category: rawCapabilities.category || 'image',
    supportedRatios: supportedRatios.length ? supportedRatios : DEFAULT_IMAGE_RATIOS,
    supportedResolutions: supportedResolutions.length ? supportedResolutions : DEFAULT_IMAGE_RESOLUTIONS,
    resolutionSizeMap,
    maxReferenceImages: toPositiveInteger(rawCapabilities.max_reference_images, 1),
    maxOutputImages: toPositiveInteger(rawCapabilities.max_output_images, 1),
    maxTotalImages:
      rawCapabilities.max_total_images === null || rawCapabilities.max_total_images === undefined
        ? null
        : toPositiveInteger(rawCapabilities.max_total_images, 1),
    supportsReferenceImages: rawCapabilities.supports_reference_images !== false,
    supportsMultiImage: rawCapabilities.supports_multi_image !== false,
    notes: rawCapabilities.notes || '',
    raw: rawCapabilities,
  };
}

export function getSupportedImageRatios(model) {
  return getImageModelCapabilities(model).supportedRatios;
}

export function getSupportedImageResolutions(model, ratio) {
  const capabilities = getImageModelCapabilities(model);
  const normalizedRatio = String(ratio || '').trim();
  const resolutionSizeMap = capabilities.resolutionSizeMap || {};
  const resolutionMapKeys = Object.keys(resolutionSizeMap);

  if (!normalizedRatio || !resolutionMapKeys.length) {
    return capabilities.supportedResolutions;
  }

  const filtered = resolutionMapKeys.filter((resolution) => {
    const mappedRatios = resolutionSizeMap?.[resolution];
    return mappedRatios && Object.prototype.hasOwnProperty.call(mappedRatios, normalizedRatio);
  });

  return filtered.length ? filtered : capabilities.supportedResolutions;
}

export function getSupportedImageCounts(model, referenceCount = 0) {
  const capabilities = getImageModelCapabilities(model);
  const normalizedReferenceCount = Math.max(0, clampPositiveInteger(referenceCount, 0));
  const maxByOutput = capabilities.supportsMultiImage ? capabilities.maxOutputImages : 1;
  const maxByTotal = capabilities.maxTotalImages === null
    ? maxByOutput
    : Math.max(0, capabilities.maxTotalImages - normalizedReferenceCount);
  const maxCount = Math.max(0, Math.min(maxByOutput, maxByTotal));

  return Array.from({ length: maxCount }, (_, index) => String(index + 1));
}

export function getImageCapabilitySummary(model, referenceCount = 0, count = 1) {
  if (!model) {
    return {
      lines: [],
      text: '',
    };
  }
  const capabilities = getImageModelCapabilities(model);
  const normalizedReferenceCount = Math.max(0, clampPositiveInteger(referenceCount, 0));
  const normalizedCount = clampPositiveInteger(count, 1);
  const summary = [];

  if (capabilities.supportsReferenceImages) {
    summary.push(`当前模型最多支持 ${capabilities.maxReferenceImages} 张参考图`);
  } else {
    summary.push('当前模型不支持参考图');
  }

  if (capabilities.maxTotalImages !== null) {
    summary.push(`参考图 + 生成数量总和不能超过 ${capabilities.maxTotalImages}`);
    const remaining = Math.max(0, capabilities.maxTotalImages - normalizedReferenceCount);
    summary.push(`当前最多还能生成 ${remaining} 张图片`);
  } else {
    summary.push(`当前模型最多生成 ${capabilities.maxOutputImages} 张图片`);
  }

  if (!capabilities.supportsMultiImage || normalizedCount > capabilities.maxOutputImages) {
    summary.push('当前模型不支持更高的多图输出');
  }
  if (capabilities.notes) {
    summary.push(capabilities.notes);
  }

  return {
    lines: summary,
    text: summary.join('；'),
  };
}

export function getVideoModelCapabilities(model) {
  const rawCapabilities = model?.capabilities && typeof model.capabilities === 'object'
    ? model.capabilities
    : {};
  const semanticConfig = getVideoSemanticConfig(model);
  const supportsRatioSelection = rawCapabilities.supports_ratio_selection !== false;
  const supportsDurationSelection = rawCapabilities.supports_duration_selection !== false;

  const supportedRatios = uniqueList(rawCapabilities.supported_aspect_ratios);
  const supportedResolutions = uniqueNormalizedList(
    rawCapabilities.supported_resolutions,
    normalizeVideoResolutionValue,
  );
  const supportedDurations = uniqueNormalizedList(
    rawCapabilities.supported_durations,
    normalizeVideoDurationValue,
  );
  const supportedGenerationModes = uniqueList(rawCapabilities.supported_generation_modes);
  const referenceModes = uniqueList(rawCapabilities.reference_modes);

  return {
    modelId: semanticConfig.modelId,
    category: rawCapabilities.category || 'video',
    supportedRatios: supportsRatioSelection
      ? (supportedRatios.length ? supportedRatios : DEFAULT_VIDEO_RATIOS)
      : [],
    supportedResolutions: supportedResolutions.length ? supportedResolutions : DEFAULT_VIDEO_RESOLUTIONS,
    supportedDurations: supportsDurationSelection
      ? (supportedDurations.length ? supportedDurations : DEFAULT_VIDEO_DURATIONS)
      : [],
    supportedGenerationModes: supportedGenerationModes.length ? supportedGenerationModes : DEFAULT_VIDEO_GENERATION_MODES,
    referenceModes: referenceModes.length ? referenceModes : DEFAULT_VIDEO_REFERENCE_MODES,
    maxReferenceImages: toNonNegativeInteger(rawCapabilities.max_reference_images, 0),
    maxReferenceVideos: toNonNegativeInteger(rawCapabilities.max_reference_videos, 0),
    maxReferenceAudios: toNonNegativeInteger(rawCapabilities.max_reference_audios, 0),
    maxTotalAttachments:
      rawCapabilities.max_total_attachments === null || rawCapabilities.max_total_attachments === undefined
        ? null
        : toPositiveInteger(rawCapabilities.max_total_attachments, 1),
    promptMaxChars:
      rawCapabilities.prompt_max_chars === null || rawCapabilities.prompt_max_chars === undefined
        ? null
        : toPositiveInteger(rawCapabilities.prompt_max_chars, 1),
    supportsReferenceVideo: rawCapabilities.supports_reference_video === true,
    supportsReferenceAudio: rawCapabilities.supports_reference_audio === true,
    supportsGenerateAudioToggle: rawCapabilities.supports_generate_audio_toggle === true,
    supportsWatermarkToggle: rawCapabilities.supports_watermark_toggle === true,
    supportsTextOnly: rawCapabilities.supports_text_only === true,
    supportsReferenceSubjects: rawCapabilities.supports_reference_subjects === true,
    supportsMultiframe: rawCapabilities.supports_multiframe === true,
    supportsAudioType: rawCapabilities.supports_audio_type === true,
    supportsOffPeak: rawCapabilities.supports_off_peak === true,
    supportsAudioSetting: rawCapabilities.supports_audio_setting === true,
    supportsVideoEdit: rawCapabilities.supports_video_edit === true,
    supportsRatioSelection,
    supportsDurationSelection,
    requiresFirstFrame: rawCapabilities.requires_first_frame === true,
    requiresReferenceVideo: rawCapabilities.requires_reference_video === true,
    maxSubjects: toNonNegativeInteger(rawCapabilities.max_subjects, 0),
    maxSubjectImagesPerSubject: toNonNegativeInteger(rawCapabilities.max_subject_images_per_subject, 0),
    maxMultiframeSegments: toNonNegativeInteger(rawCapabilities.max_multiframe_segments, 0),
    referenceModeLabels: semanticConfig.referenceModeLabels,
    isKlingUnifiedModel: semanticConfig.isKlingUnifiedModel,
    supportsKlingTextMode: semanticConfig.supportsKlingTextMode,
    supportsKlingImageMode: semanticConfig.supportsKlingImageMode,
    supportsKlingMultiImageMode: semanticConfig.supportsKlingMultiImageMode,
    isKlingTextModel: semanticConfig.isKlingTextModel,
    isKlingImageModel: semanticConfig.isKlingImageModel,
    isKlingMultiImageModel: semanticConfig.isKlingMultiImageModel,
    isKlingOmniModel: semanticConfig.isKlingOmniModel,
    isHappyHorseTextModel: semanticConfig.isHappyHorseTextModel,
    isHappyHorseImageModel: semanticConfig.isHappyHorseImageModel,
    isHappyHorseReferenceModel: semanticConfig.isHappyHorseReferenceModel,
    notes: rawCapabilities.notes || '',
    raw: rawCapabilities,
  };
}

export function getVideoGenerationModeOptions(model) {
  const capabilities = getVideoModelCapabilities(model);
  return capabilities.supportedGenerationModes.map((value) => ({
    value,
    label: getVideoGenerationModeLabel(value, capabilities),
  }));
}

export function getVideoReferenceModeOptions(model) {
  const capabilities = getVideoModelCapabilities(model);
  return capabilities.referenceModes.map((value) => ({
    value,
    label: getReferenceModeLabel(value, capabilities.referenceModeLabels),
  }));
}

export function getVideoCapabilitySummary(model) {
  if (!model) {
    return {
      lines: [],
      text: '',
    };
  }

  const capabilities = getVideoModelCapabilities(model);
  const summary = [];

  if (capabilities.supportedRatios.length) {
    summary.push(`比例：${capabilities.supportedRatios.join(' / ')}`);
  }
  if (capabilities.supportedResolutions.length) {
    summary.push(`分辨率：${capabilities.supportedResolutions.join(' / ')}`);
  }
  if (capabilities.supportedDurations.length) {
    summary.push(`时长：${capabilities.supportedDurations.map((value) => `${value}s`).join(' / ')}`);
  }
  if (capabilities.supportedGenerationModes.length) {
    summary.push(`生成方式：${capabilities.supportedGenerationModes.map((value) => {
      return getVideoGenerationModeLabel(value, capabilities);
    }).join(' / ')}`);
  }
  if (capabilities.referenceModes.length) {
    summary.push(`参考模式：${capabilities.referenceModes.map((value) => getReferenceModeLabel(value, capabilities.referenceModeLabels)).join(' / ')}`);
  }
  if (capabilities.isKlingUnifiedModel) {
    summary.push('当前模型按同一真实模型名承接文生视频、单图参考和多图参考，接口会按输入素材自动分发');
  } else if (capabilities.isKlingMultiImageModel) {
    summary.push('当前模型会把参考图按多图参考语义提交，不展示首尾帧语义');
  } else if (capabilities.isKlingOmniModel) {
    summary.push('当前模型按参考视频驱动语义提交，不使用首尾帧模式');
  } else if (capabilities.isHappyHorseTextModel) {
    summary.push('当前模型仅支持纯文生视频，不接受参考素材');
  } else if (capabilities.isHappyHorseImageModel) {
    summary.push('当前模型仅支持单张首帧图生视频，输出比例跟随输入图片近似一致');
  } else if (capabilities.isHappyHorseReferenceModel) {
    summary.push('当前模型仅支持多图参考生视频，可上传 1 至 9 张参考图');
  } else if (capabilities.referenceModes.includes('full')) {
    summary.push('全能参考下首帧、尾帧、参考视频、参考音频都可按需提供');
  }
  if (capabilities.maxReferenceImages > 0) {
    summary.push(`图片参考上限：${capabilities.maxReferenceImages}`);
  }
  if (capabilities.maxReferenceVideos > 0) {
    summary.push(`视频参考上限：${capabilities.maxReferenceVideos}`);
  }
  if (capabilities.maxReferenceAudios > 0) {
    summary.push(`音频参考上限：${capabilities.maxReferenceAudios}`);
  }
  if (capabilities.maxTotalAttachments !== null) {
    summary.push(`参考素材总数上限：${capabilities.maxTotalAttachments}`);
  }
  if (capabilities.promptMaxChars !== null) {
    summary.push(`提示词上限：${capabilities.promptMaxChars} 字符`);
  }
  if (capabilities.notes) {
    summary.push(capabilities.notes);
  }

  return {
    lines: summary,
    text: summary.join('；'),
  };
}

export function validateVideoInputsAgainstCapabilities(model, input = {}) {
  const capabilities = getVideoModelCapabilities(model);
  const promptLength = String(input.prompt || '').length;
  const imageCount = Math.max(0, toNonNegativeInteger(input.imageCount, 0));
  const videoCount = Math.max(0, toNonNegativeInteger(input.videoCount, 0));
  const audioCount = Math.max(0, toNonNegativeInteger(input.audioCount, 0));
  const totalCount = Math.max(
    0,
    toNonNegativeInteger(input.totalCount, imageCount + videoCount + audioCount),
  );
  const reasons = [];

  if (capabilities.promptMaxChars !== null && promptLength > capabilities.promptMaxChars) {
    reasons.push(`当前模型提示词最多支持 ${capabilities.promptMaxChars} 个字符`);
  }
  if (imageCount > capabilities.maxReferenceImages) {
    reasons.push(`当前模型最多支持 ${capabilities.maxReferenceImages} 个图片参考素材`);
  }
  if (videoCount > capabilities.maxReferenceVideos) {
    reasons.push(`当前模型最多支持 ${capabilities.maxReferenceVideos} 个视频参考素材`);
  }
  if (audioCount > capabilities.maxReferenceAudios) {
    reasons.push(`当前模型最多支持 ${capabilities.maxReferenceAudios} 个音频参考素材`);
  }
  if (capabilities.maxTotalAttachments !== null && totalCount > capabilities.maxTotalAttachments) {
    reasons.push(`当前模型参考素材总数不能超过 ${capabilities.maxTotalAttachments}`);
  }

  return {
    valid: reasons.length === 0,
    reasons,
    counts: {
      promptLength,
      imageCount,
      videoCount,
      audioCount,
      totalCount,
    },
    capabilities,
  };
}

export function getVideoAttachmentQuotaSummary(model, input = {}) {
  const validation = validateVideoInputsAgainstCapabilities(model, input);
  const { capabilities, counts } = validation;

  function buildMetric(label, used, limit) {
    if (limit === null || limit === undefined) return null;
    const safeLimit = Math.max(0, Number(limit) || 0);
    const safeUsed = Math.max(0, Number(used) || 0);
    return {
      label,
      used: safeUsed,
      limit: safeLimit,
      remaining: Math.max(0, safeLimit - safeUsed),
      exceeded: safeUsed > safeLimit,
    };
  }

  const metrics = [
    buildMetric('图片', counts.imageCount, capabilities.maxReferenceImages),
    buildMetric('视频', counts.videoCount, capabilities.maxReferenceVideos),
    buildMetric('音频', counts.audioCount, capabilities.maxReferenceAudios),
    buildMetric('总素材', counts.totalCount, capabilities.maxTotalAttachments),
  ].filter(Boolean);

  const promptMetric = capabilities.promptMaxChars === null
    ? null
    : {
      label: '提示词',
      used: counts.promptLength,
      limit: capabilities.promptMaxChars,
      remaining: Math.max(0, capabilities.promptMaxChars - counts.promptLength),
      exceeded: counts.promptLength > capabilities.promptMaxChars,
    };

  return {
    ...validation,
    metrics,
    promptMetric,
  };
}

function buildReason(field, from, to, message) {
  return {
    field,
    from: from ?? '',
    to: to ?? '',
    message,
  };
}

export function resolveImageSelection(model, selection = {}) {
  const capabilities = getImageModelCapabilities(model);
  const requestedRatio = String(selection.ratio || '').trim();
  const requestedResolution = String(selection.resolution || '').trim();
  const requestedCount = String(selection.count || '').trim();
  const referenceCount = Math.max(0, clampPositiveInteger(selection.referenceCount, 0));
  const reasons = [];

  const allowedRatios = getSupportedImageRatios(model);
  let nextRatio = requestedRatio;
  if (!allowedRatios.includes(nextRatio)) {
    nextRatio = allowedRatios[0] || '';
    if (requestedRatio) {
      reasons.push(buildReason('ratio', requestedRatio, nextRatio, `当前模型不支持比例 ${requestedRatio}`));
    }
  }

  const allowedResolutions = getSupportedImageResolutions(model, nextRatio);
  let nextResolution = requestedResolution;
  if (!allowedResolutions.includes(nextResolution)) {
    nextResolution = allowedResolutions[0] || '';
    if (requestedResolution) {
      reasons.push(
        buildReason(
          'resolution',
          requestedResolution,
          nextResolution,
          requestedRatio && nextRatio === requestedRatio
            ? `当前模型不支持 ${requestedRatio} + ${requestedResolution} 的组合`
            : `当前模型不支持分辨率 ${requestedResolution}`,
        ),
      );
    }
  }

  const allowedCounts = getSupportedImageCounts(model, referenceCount);
  const requestedCountNumber = clampPositiveInteger(requestedCount || 1, 1);
  const maxAllowedCount = allowedCounts.length ? Number(allowedCounts[allowedCounts.length - 1]) : 0;
  let nextCount = requestedCount || '1';

  if (!allowedCounts.includes(nextCount)) {
    nextCount = maxAllowedCount > 0 ? String(Math.min(requestedCountNumber, maxAllowedCount)) : '1';
    if (!allowedCounts.includes(nextCount) && allowedCounts.length) {
      nextCount = allowedCounts[0];
    }
    reasons.push(
      buildReason(
        'count',
        requestedCount || '1',
        nextCount,
        maxAllowedCount <= 0
          ? '当前参考图数量已占满可生成名额'
          : capabilities.maxTotalImages !== null && referenceCount + requestedCountNumber > capabilities.maxTotalImages
            ? `当前模型的参考图数量与生成数量总和不能超过 ${capabilities.maxTotalImages}`
            : `当前模型最多生成 ${maxAllowedCount} 张图片`,
      ),
    );
  }

  return {
    nextRatio,
    nextResolution,
    nextCount,
    allowedRatios,
    allowedResolutions,
    allowedCounts,
    changed: reasons.length > 0,
    reasons,
  };
}

export function resolveVideoSelection(model, selection = {}) {
  const capabilities = getVideoModelCapabilities(model);
  const requestedRatio = String(selection.ratio || '').trim();
  const requestedResolution = normalizeVideoResolutionValue(selection.resolution);
  const requestedDuration = normalizeVideoDurationValue(selection.duration);
  const requestedGenerationMode = String(selection.generationMode || '').trim();
  const requestedReferenceMode = String(selection.referenceMode || '').trim();
  const requestedWithAudio = selection.withAudio;
  const reasons = [];

  const allowedRatios = capabilities.supportedRatios;
  let nextRatio = capabilities.supportsRatioSelection ? requestedRatio : '';
  if (!capabilities.supportsRatioSelection) {
    if (requestedRatio) {
      reasons.push(buildReason('ratio', requestedRatio, '', '当前模型不支持手动选择比例'));
    }
  } else if (nextRatio && !allowedRatios.includes(nextRatio)) {
    nextRatio = allowedRatios[0] || '';
    reasons.push(buildReason('ratio', requestedRatio, nextRatio, `当前模型不支持比例 ${requestedRatio}`));
  } else if (!nextRatio) {
    nextRatio = allowedRatios[0] || '';
  }

  const allowedResolutions = capabilities.supportedResolutions;
  let nextResolution = requestedResolution;
  if (nextResolution && !allowedResolutions.includes(nextResolution)) {
    nextResolution = allowedResolutions[0] || '';
    reasons.push(buildReason('resolution', requestedResolution, nextResolution, `当前模型不支持分辨率 ${requestedResolution}`));
  } else if (!nextResolution) {
    nextResolution = allowedResolutions[0] || '';
  }

  const allowedDurations = capabilities.supportedDurations;
  let nextDuration = capabilities.supportsDurationSelection ? requestedDuration : '';
  if (!capabilities.supportsDurationSelection) {
    if (requestedDuration) {
      reasons.push(buildReason('duration', requestedDuration, '', '当前模型不支持手动选择时长'));
    }
  } else if (nextDuration && !allowedDurations.includes(nextDuration)) {
    nextDuration = allowedDurations[0] || '';
    reasons.push(buildReason('duration', requestedDuration, nextDuration, `当前模型不支持 ${requestedDuration} 秒时长`));
  } else if (!nextDuration) {
    nextDuration = allowedDurations[0] || '';
  }

  const allowedGenerationModes = capabilities.supportedGenerationModes;
  let nextGenerationMode = requestedGenerationMode;
  if (nextGenerationMode && !allowedGenerationModes.includes(nextGenerationMode)) {
    nextGenerationMode = allowedGenerationModes[0] || '';
    reasons.push(buildReason('generationMode', requestedGenerationMode, nextGenerationMode, `当前模型不支持 ${requestedGenerationMode} 生成方式`));
  } else if (!nextGenerationMode) {
    nextGenerationMode = allowedGenerationModes[0] || '';
  }

  const allowedReferenceModes = capabilities.referenceModes;
  let nextReferenceMode = requestedReferenceMode;
  if (nextReferenceMode && !allowedReferenceModes.includes(nextReferenceMode)) {
    nextReferenceMode = allowedReferenceModes[0] || '';
    reasons.push(buildReason('referenceMode', requestedReferenceMode, nextReferenceMode, `当前模型不支持 ${requestedReferenceMode} 参考模式`));
  } else if (!nextReferenceMode) {
    nextReferenceMode = allowedReferenceModes[0] || '';
  }

  let nextWithAudio = Boolean(requestedWithAudio);
  if (!capabilities.supportsGenerateAudioToggle && requestedWithAudio === false) {
    nextWithAudio = true;
    reasons.push(buildReason('withAudio', 'false', 'true', '当前模型不支持关闭音频开关'));
  }

  return {
    nextRatio,
    nextResolution,
    nextDuration,
    nextGenerationMode,
    nextReferenceMode,
    nextWithAudio,
    allowedRatios,
    allowedResolutions,
    allowedDurations,
    allowedGenerationModes,
    allowedReferenceModes,
    changed: reasons.length > 0,
    reasons,
  };
}

export function buildImageCapabilityCorrectionMessage(modelName, previousSelection = {}, nextSelection = {}, reasons = []) {
  const lines = [
    `切换到模型“${modelName || '当前模型'}”后，当前参数不再兼容。`,
  ];

  if (reasons.length) {
    lines.push('不兼容项：');
    reasons.forEach((reason) => {
      lines.push(`- ${reason.message}`);
    });
  }

  lines.push('将自动调整为：');
  if (nextSelection.nextRatio) {
    lines.push(`- 比例：${previousSelection.ratio || '未设置'} -> ${nextSelection.nextRatio}`);
  }
  if (nextSelection.nextResolution) {
    lines.push(`- 分辨率：${previousSelection.resolution || '未设置'} -> ${nextSelection.nextResolution}`);
  }
  if (nextSelection.nextCount) {
    lines.push(`- 数量：${previousSelection.count || '1'} -> ${nextSelection.nextCount}`);
  }
  lines.push('点击“取消”将保留原模型和原参数。');

  return lines.join('\n');
}

export function buildVideoCapabilityCorrectionMessage(modelName, previousSelection = {}, nextSelection = {}, reasons = []) {
  const lines = [
    `切换到模型“${modelName || '当前模型'}”后，当前视频参数不再兼容。`,
  ];

  if (reasons.length) {
    lines.push('不兼容项：');
    reasons.forEach((reason) => {
      lines.push(`- ${reason.message}`);
    });
  }

  lines.push('将自动调整为：');
  if (nextSelection.nextRatio) {
    lines.push(`- 比例：${previousSelection.ratio || '未设置'} -> ${nextSelection.nextRatio}`);
  }
  if (nextSelection.nextResolution) {
    lines.push(`- 分辨率：${previousSelection.resolution || '未设置'} -> ${nextSelection.nextResolution}`);
  }
  if (nextSelection.nextDuration) {
    lines.push(`- 时长：${previousSelection.duration || '未设置'} -> ${nextSelection.nextDuration}s`);
  }
  if (nextSelection.nextGenerationMode) {
    lines.push(
      `- 方式：${VIDEO_GENERATION_MODE_LABELS[previousSelection.generationMode] || previousSelection.generationMode || '未设置'} -> ${VIDEO_GENERATION_MODE_LABELS[nextSelection.nextGenerationMode] || nextSelection.nextGenerationMode}`,
    );
  }
  if (nextSelection.nextReferenceMode) {
    lines.push(
      `- 参考：${VIDEO_REFERENCE_MODE_LABELS[previousSelection.referenceMode] || previousSelection.referenceMode || '未设置'} -> ${VIDEO_REFERENCE_MODE_LABELS[nextSelection.nextReferenceMode] || nextSelection.nextReferenceMode}`,
    );
  }
  if (typeof previousSelection.withAudio === 'boolean' && typeof nextSelection.nextWithAudio === 'boolean' && previousSelection.withAudio !== nextSelection.nextWithAudio) {
    lines.push(`- 音频：${previousSelection.withAudio ? '开启' : '关闭'} -> ${nextSelection.nextWithAudio ? '开启' : '关闭'}`);
  }
  lines.push('点击“取消”将保留原模型和原参数。');

  return lines.join('\n');
}

const DEFAULT_IMAGE_RATIOS = ['1:1'];
const DEFAULT_IMAGE_RESOLUTIONS = ['1K'];
const DEFAULT_VIDEO_RATIOS = ['16:9'];
const DEFAULT_VIDEO_RESOLUTIONS = ['720P'];
const DEFAULT_VIDEO_DURATIONS = ['5'];
const DEFAULT_VIDEO_REFERENCE_MODES = ['full'];
const VIDEO_REFERENCE_MODE_LABELS = {
  full: '全能参考',
  video_ref: '首尾帧',
  first_frame: '首帧参考',
  last_frame: '尾帧参考',
};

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

  const supportedRatios = uniqueList(rawCapabilities.supported_aspect_ratios);
  const supportedResolutions = uniqueList(
    rawCapabilities.supported_resolutions?.length
      ? rawCapabilities.supported_resolutions
      : Object.keys(resolutionSizeMap),
  );

  return {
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

  return {
    lines: summary,
    text: summary.join('；'),
  };
}

export function getVideoModelCapabilities(model) {
  const rawCapabilities = model?.capabilities && typeof model.capabilities === 'object'
    ? model.capabilities
    : {};

  const supportedRatios = uniqueList(rawCapabilities.supported_aspect_ratios);
  const supportedResolutions = uniqueNormalizedList(
    rawCapabilities.supported_resolutions,
    normalizeVideoResolutionValue,
  );
  const supportedDurations = uniqueNormalizedList(
    rawCapabilities.supported_durations,
    normalizeVideoDurationValue,
  );
  const referenceModes = uniqueList(rawCapabilities.reference_modes);

  return {
    category: rawCapabilities.category || 'video',
    supportedRatios: supportedRatios.length ? supportedRatios : DEFAULT_VIDEO_RATIOS,
    supportedResolutions: supportedResolutions.length ? supportedResolutions : DEFAULT_VIDEO_RESOLUTIONS,
    supportedDurations: supportedDurations.length ? supportedDurations : DEFAULT_VIDEO_DURATIONS,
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
    requiresFirstFrame: rawCapabilities.requires_first_frame === true,
    requiresReferenceVideo: rawCapabilities.requires_reference_video === true,
    notes: rawCapabilities.notes || '',
    raw: rawCapabilities,
  };
}

export function getVideoReferenceModeOptions(model) {
  return getVideoModelCapabilities(model).referenceModes.map((value) => ({
    value,
    label: VIDEO_REFERENCE_MODE_LABELS[value] || value,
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
  if (capabilities.referenceModes.length) {
    summary.push(`参考模式：${capabilities.referenceModes.map((value) => VIDEO_REFERENCE_MODE_LABELS[value] || value).join(' / ')}`);
  }
  if (capabilities.referenceModes.includes('full')) {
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
  const requestedReferenceMode = String(selection.referenceMode || '').trim();
  const requestedWithAudio = selection.withAudio;
  const reasons = [];

  const allowedRatios = capabilities.supportedRatios;
  let nextRatio = requestedRatio;
  if (nextRatio && !allowedRatios.includes(nextRatio)) {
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
  let nextDuration = requestedDuration;
  if (nextDuration && !allowedDurations.includes(nextDuration)) {
    nextDuration = allowedDurations[0] || '';
    reasons.push(buildReason('duration', requestedDuration, nextDuration, `当前模型不支持 ${requestedDuration} 秒时长`));
  } else if (!nextDuration) {
    nextDuration = allowedDurations[0] || '';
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
    nextReferenceMode,
    nextWithAudio,
    allowedRatios,
    allowedResolutions,
    allowedDurations,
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

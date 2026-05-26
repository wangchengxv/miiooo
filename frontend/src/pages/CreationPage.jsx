import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AssetPickerModal from '../components/AssetPickerModal';
import FloatingToast from '../components/FloatingToast';
import {
  AudioPromptBar,
  ImagePromptBar,
  VideoPromptBar,
} from '../components/creation/CreationPromptBars';
import {
  BatchToolbar,
  EmptyState,
  MediaCard,
  PreviewModal,
  SummaryRow,
  TaskCard,
  WorkspaceTabBar,
} from '../components/creation/CreationWorkspaceChrome';
import {
  apiBatchDeleteCreationAudios,
  apiBatchDeleteCreationImages,
  apiBatchDeleteCreationVideos,
  apiBatchDownloadCreationAudios,
  apiBatchDownloadCreationImages,
  apiBatchDownloadCreationVideos,
  apiDeleteCreationAudio,
  apiDeleteCreationImage,
  apiDeleteCreationVideo,
  apiDownloadCreationAudio,
  apiDownloadCreationImage,
  apiDownloadCreationVideo,
  apiGetCreationImageDetail,
  apiGenerateCreationAudio,
  apiGenerateCreationImage,
  apiGenerateCreationVideo,
  apiGetCreationAudios,
  apiGetCreationImages,
  apiGetCreationPageBootstrap,
  apiGetCreationVideos,
  apiPollCreationImageTask,
  apiPollCreationVideoTask,
  apiToggleCreationAudioFavorite,
  apiToggleCreationImageFavorite,
  apiToggleCreationVideoFavorite,
  apiUploadCreationAudio,
  apiUploadCreationImage,
  apiUploadCreationVideo,
} from '../api/creation';
import {
  getPreviewImageUrl,
  apiGetCreativeAssets,
  apiGetProjectAssets,
} from '../api/assets';
import {
  buildVideoCapabilityCorrectionMessage,
  buildImageCapabilityCorrectionMessage,
  getImageCapabilitySummary,
  getImageModelCapabilities,
  getVideoAttachmentQuotaSummary,
  getVideoModelCapabilities,
  getVideoReferenceModeOptions,
  resolveImageSelection,
  resolveVideoSelection,
  validateVideoInputsAgainstCapabilities,
} from '../api/modelCapabilities';

export default function CreationPage({ projects = [] }) {
  const [activeTab, setActiveTab] = useState('image');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [floatingToasts, setFloatingToasts] = useState([]);

  const [imageModels, setImageModels] = useState([]);
  const [videoModels, setVideoModels] = useState([]);
  const [voices, setVoices] = useState([]);
  const projectAssetsMapRef = useRef({});

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projectAssetsMap, setProjectAssetsMap] = useState({});
  const [creativeAssets, setCreativeAssets] = useState({ images: [], videos: [], dubbing: [] });
  const [pickerState, setPickerState] = useState({ open: false, accept: 'image', mode: '' });

  const [previewItem, setPreviewItem] = useState(null);
  const [previewType, setPreviewType] = useState('image');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());

  const [images, setImages] = useState([]);
  const [videos, setVideos] = useState([]);
  const [audios, setAudios] = useState([]);
  const [activeImageTasks, setActiveImageTasks] = useState([]);
  const [activeVideoTasks, setActiveVideoTasks] = useState([]);

  const [imagePrompt, setImagePrompt] = useState('');
  const [imageModel, setImageModel] = useState('');
  const [imageRatio, setImageRatio] = useState('1:1');
  const [imageResolution, setImageResolution] = useState('1K');
  const [imageCount, setImageCount] = useState('1');
  const [imageReferences, setImageReferences] = useState([]);

  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoModel, setVideoModel] = useState('');
  const [videoRatio, setVideoRatio] = useState('16:9');
  const [videoResolution, setVideoResolution] = useState('720P');
  const [videoDuration, setVideoDuration] = useState('5');
  const [videoReferenceMode, setVideoReferenceMode] = useState('full');
  const [videoWithAudio, setVideoWithAudio] = useState(false);
  const [firstFrame, setFirstFrame] = useState(null);
  const [lastFrame, setLastFrame] = useState(null);
  const [referenceVideo, setReferenceVideo] = useState(null);
  const [referenceAudio, setReferenceAudio] = useState(null);
  const [videoAssetPool, setVideoAssetPool] = useState([]);
  const [videoMentions, setVideoMentions] = useState([]);

  const [audioText, setAudioText] = useState('');
  const [audioVoiceId, setAudioVoiceId] = useState('');
  const [audioSpeed, setAudioSpeed] = useState('1');
  const [audioEmotion, setAudioEmotion] = useState('warm');
  const toastTimersRef = useRef(new Map());

  const currentList = activeTab === 'image' ? images : activeTab === 'video' ? videos : audios;
  const assetPickerProjects = useMemo(() => projects, [projects]);
  const defaultPickerProjectId = useMemo(() => {
    if (selectedProjectId && projects.some((project) => project.id === selectedProjectId)) {
      return selectedProjectId;
    }
    return projects[0]?.id || null;
  }, [projects, selectedProjectId]);
  const selectedProjectName = useMemo(
    () => (selectedProjectId === '' ? '未关联' : projects.find((project) => project.id === selectedProjectId)?.name || ''),
    [projects, selectedProjectId],
  );
  const currentImageModel = useMemo(
    () => imageModels.find((model) => model.value === imageModel) || imageModels[0] || null,
    [imageModels, imageModel],
  );
  const imageSelection = useMemo(
    () => resolveImageSelection(currentImageModel, {
      ratio: imageRatio,
      resolution: imageResolution,
      count: imageCount,
      referenceCount: imageReferences.length,
    }),
    [currentImageModel, imageRatio, imageResolution, imageCount, imageReferences.length],
  );
  const imageCapabilitySummary = useMemo(
    () => getImageCapabilitySummary(currentImageModel, imageReferences.length, imageSelection.nextCount),
    [currentImageModel, imageReferences.length, imageSelection.nextCount],
  );
  const currentVideoModel = useMemo(
    () => videoModels.find((model) => model.value === videoModel) || videoModels[0] || null,
    [videoModels, videoModel],
  );
  const currentVideoCapabilities = useMemo(
    () => getVideoModelCapabilities(currentVideoModel),
    [currentVideoModel],
  );
  const videoSelection = useMemo(
    () => resolveVideoSelection(currentVideoModel, {
      ratio: videoRatio,
      resolution: videoResolution,
      duration: videoDuration,
      referenceMode: videoReferenceMode,
      withAudio: videoWithAudio,
    }),
    [currentVideoModel, videoRatio, videoResolution, videoDuration, videoReferenceMode, videoWithAudio],
  );
  const videoReferenceModeOptions = useMemo(
    () => getVideoReferenceModeOptions(currentVideoModel),
    [currentVideoModel],
  );
  const videoQuotaSummary = useMemo(() => {
    const attachments = (videoAssetPool || [])
      .map((item) => normalizeVideoPoolAsset(item))
      .filter((item) => item.assetType && item.url);
    return getVideoAttachmentQuotaSummary(currentVideoModel, {
      prompt: videoPrompt.trim(),
      imageCount: attachments.filter((item) => item.assetType === 'image').length,
      videoCount: attachments.filter((item) => item.assetType === 'video').length,
      audioCount: attachments.filter((item) => item.assetType === 'audio').length,
      totalCount: attachments.length,
    });
  }, [currentVideoModel, videoAssetPool, videoPrompt]);
  const maxAllowedImageReferences = useMemo(() => {
    const capabilities = getImageModelCapabilities(currentImageModel);
    if (!capabilities.supportsReferenceImages) return 0;
    const reservedOutputCount = Number(imageSelection.nextCount || 1);
    const maxByTotal = capabilities.maxTotalImages === null
      ? capabilities.maxReferenceImages
      : Math.max(0, capabilities.maxTotalImages - reservedOutputCount);
    return Math.max(0, Math.min(capabilities.maxReferenceImages, maxByTotal));
  }, [currentImageModel, imageSelection.nextCount]);

  useEffect(() => {
    if (!projects.length) {
      setSelectedProjectId('');
      return;
    }
    if (selectedProjectId && !projects.find((project) => project.id === selectedProjectId)) {
      setSelectedProjectId('');
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    projectAssetsMapRef.current = projectAssetsMap;
  }, [projectAssetsMap]);

  useEffect(() => () => {
    toastTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    toastTimersRef.current.clear();
  }, []);

  const pushFloatingToast = useCallback((message, type = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setFloatingToasts((prev) => [...prev, { id, type, message }]);
    const timerId = window.setTimeout(() => {
      setFloatingToasts((prev) => prev.filter((toast) => toast.id !== id));
      toastTimersRef.current.delete(id);
    }, 2500);
    toastTimersRef.current.set(id, timerId);
  }, []);

  const pushNotice = useCallback((message, tone = 'info') => {
    const type = tone === 'error' ? 'error' : tone === 'info' ? 'info' : 'success';
    pushFloatingToast(message, type);
  }, [pushFloatingToast]);

  const setNotice = useCallback((payload) => {
    if (!payload?.message) return;
    pushNotice(payload.message, payload.tone || 'info');
  }, [pushNotice]);

  const ensureProjectAssetsLoaded = useCallback(async (projectId, options = {}) => {
    const { force = false } = options;
    if (!projectId) return null;
    if (!force && projectAssetsMapRef.current[projectId]) {
      return projectAssetsMapRef.current[projectId];
    }

    const result = await apiGetProjectAssets(projectId);
    setProjectAssetsMap((prev) => ({
      ...prev,
      [projectId]: result || {},
    }));
    return result;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setLoading(true);
      try {
        const [bootstrapData, imageList, videoList, audioList, creativeAssetGroups] = await Promise.all([
          apiGetCreationPageBootstrap(),
          apiGetCreationImages(),
          apiGetCreationVideos(),
          apiGetCreationAudios(),
          apiGetCreativeAssets(),
        ]);

        if (cancelled) return;

        setImageModels(bootstrapData.imageModels || []);
        setVideoModels(bootstrapData.videoModels || []);
        setVoices(bootstrapData.voices || []);
        setImages(imageList);
        setVideos(videoList);
        setAudios(audioList);
        setCreativeAssets(creativeAssetGroups);
        setImageModel((prev) => prev || bootstrapData.imageModels?.[0]?.value || '');
        setVideoModel((prev) => prev || bootstrapData.videoModels?.[0]?.value || '');
        setAudioVoiceId((prev) => prev || bootstrapData.voices?.[0]?.voiceId || bootstrapData.voices?.[0]?.id || '');
      } catch (error) {
        if (!cancelled) {
          setNotice({ tone: 'error', message: error?.message || '创作页初始化失败，请稍后重试' });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return undefined;

    let cancelled = false;

    ensureProjectAssetsLoaded(selectedProjectId)
      .then((result) => {
        if (!cancelled && result) {
          setProjectAssetsMap((prev) => ({
            ...prev,
            [selectedProjectId]: result,
          }));
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setProjectAssetsMap((prev) => ({
            ...prev,
            [selectedProjectId]: {},
          }));
          setNotice({ tone: 'error', message: error?.message || '项目资产加载失败' });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [ensureProjectAssetsLoaded, selectedProjectId]);

  useEffect(() => {
    if (!pickerState.open || !defaultPickerProjectId) return undefined;

    let cancelled = false;

    ensureProjectAssetsLoaded(defaultPickerProjectId)
      .catch((error) => {
        if (!cancelled) {
          setNotice({ tone: 'error', message: error?.message || '项目资产加载失败' });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [defaultPickerProjectId, ensureProjectAssetsLoaded, pickerState.open]);

  useEffect(() => {
    if (!activeImageTasks.length) return undefined;

    const timer = window.setInterval(async () => {
      const results = await Promise.all(
        activeImageTasks.map((task) => apiPollCreationImageTask(task.taskId).catch(() => task)),
      );

      setActiveImageTasks(results.filter((task) => task.status !== 'completed' && task.status !== 'failed'));

      const completedTasks = results.filter((task) => task.status === 'completed' && task.images?.length);
      const failedTasks = results.filter((task) => task.status === 'failed');

      if (completedTasks.length) {
        const nextImages = completedTasks.flatMap((task) => task.images);
        setImages((prev) => [...nextImages, ...prev]);
        setNotice({ tone: 'success', message: `图片生成完成，共新增 ${nextImages.length} 张图片` });
        try {
          const [creativeAssetGroups, nextProjectAssets] = await Promise.all([
            apiGetCreativeAssets(),
            selectedProjectId ? apiGetProjectAssets(selectedProjectId) : Promise.resolve(null),
          ]);
          setCreativeAssets(creativeAssetGroups);
          if (nextProjectAssets && selectedProjectId) {
            setProjectAssetsMap((prev) => ({
              ...prev,
              [selectedProjectId]: nextProjectAssets,
            }));
          }
        } catch {
          // Keep optimistic UI even if refresh fails.
        }
      }

      if (failedTasks.length) {
        setNotice({ tone: 'error', message: failedTasks[0].error || '图片生成失败' });
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [activeImageTasks, selectedProjectId]);

  useEffect(() => {
    if (!activeVideoTasks.length) return undefined;

    const timer = window.setInterval(async () => {
      const results = await Promise.all(
        activeVideoTasks.map((task) => apiPollCreationVideoTask(task.taskId).catch(() => task)),
      );

      setActiveVideoTasks(results.filter((task) => task.status !== 'completed' && task.status !== 'failed'));

      const completedTasks = results.filter((task) => task.status === 'completed' && task.result);
      const failedTasks = results.filter((task) => task.status === 'failed');

      if (completedTasks.length) {
        const nextVideos = completedTasks.map((task) => task.result);
        setVideos((prev) => [...nextVideos, ...prev]);
        setNotice({ tone: 'success', message: `视频生成完成，共新增 ${nextVideos.length} 条视频` });
        try {
          setCreativeAssets(await apiGetCreativeAssets());
        } catch {
          // Ignore refresh failure and keep the latest list already appended.
        }
      }

      if (failedTasks.length) {
        setNotice({ tone: 'error', message: failedTasks[0].error || '视频生成失败' });
      }
    }, 4000);

    return () => window.clearInterval(timer);
  }, [activeVideoTasks]);

  function resetBatchState() {
    setBatchMode(false);
    setSelectedIds(new Set());
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openPicker(mode, accept) {
    setPickerState({ open: true, mode, accept });
  }

  function closePicker() {
    setPickerState({ open: false, mode: '', accept: 'image' });
  }

  const handlePickerProjectChange = useCallback((projectId) => {
    if (!projectId) return;
    ensureProjectAssetsLoaded(projectId).catch((error) => {
      setNotice({ tone: 'error', message: error?.message || '项目资产加载失败' });
    });
  }, [ensureProjectAssetsLoaded]);

  async function refreshCurrentTab() {
    try {
      setRefreshing(true);
      const tasks = [apiGetCreativeAssets()];
      if (activeTab === 'image') tasks.unshift(apiGetCreationImages());
      if (activeTab === 'video') tasks.unshift(apiGetCreationVideos());
      if (activeTab === 'audio') tasks.unshift(apiGetCreationAudios());
      if (selectedProjectId) tasks.push(apiGetProjectAssets(selectedProjectId));

      const results = await Promise.all(tasks);
      const currentResult = results[0];
      const creativeResult = results[1];
      const projectResult = results.length > 2 ? results[2] : null;

      if (activeTab === 'image') setImages(currentResult);
      if (activeTab === 'video') setVideos(currentResult);
      if (activeTab === 'audio') setAudios(currentResult);
      setCreativeAssets(creativeResult);
      if (projectResult && selectedProjectId) {
        setProjectAssetsMap((prev) => ({
          ...prev,
          [selectedProjectId]: projectResult,
        }));
      }
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '刷新失败，请稍后再试' });
    } finally {
      setRefreshing(false);
    }
  }

  async function refreshCreativeAssetsOnly() {
    setCreativeAssets(await apiGetCreativeAssets());
  }

  function syncImageSelection(resolved) {
    if (!resolved) return;
    if (resolved.nextRatio && resolved.nextRatio !== imageRatio) {
      setImageRatio(resolved.nextRatio);
    }
    if (resolved.nextResolution && resolved.nextResolution !== imageResolution) {
      setImageResolution(resolved.nextResolution);
    }
    if (resolved.nextCount && resolved.nextCount !== imageCount) {
      setImageCount(resolved.nextCount);
    }
  }

  function syncVideoSelection(resolved) {
    if (!resolved) return;
    if (resolved.nextRatio && resolved.nextRatio !== videoRatio) {
      setVideoRatio(resolved.nextRatio);
    }
    if (resolved.nextResolution && resolved.nextResolution !== videoResolution) {
      setVideoResolution(resolved.nextResolution);
    }
    if (resolved.nextDuration && resolved.nextDuration !== videoDuration) {
      setVideoDuration(resolved.nextDuration);
    }
    if (resolved.nextReferenceMode && resolved.nextReferenceMode !== videoReferenceMode) {
      setVideoReferenceMode(resolved.nextReferenceMode);
    }
    if (resolved.nextWithAudio !== videoWithAudio) {
      setVideoWithAudio(resolved.nextWithAudio);
    }
  }

  function appendImageReferences(nextItems = []) {
    if (!nextItems.length) return;
    const capabilities = getImageModelCapabilities(currentImageModel);
    if (!capabilities.supportsReferenceImages) {
      setNotice({ tone: 'error', message: '当前模型不支持参考图，请先切换模型后再添加' });
      return;
    }

    const remainingSlots = Math.max(0, maxAllowedImageReferences - imageReferences.length);
    if (!remainingSlots) {
      setNotice({
        tone: 'error',
        message: imageCapabilitySummary.text || '当前模型的参考图数量已达到上限',
      });
      return;
    }

    const existingIds = new Set(imageReferences.map((item) => item.id));
    const dedupedItems = nextItems.filter((item) => item?.id && !existingIds.has(item.id));
    const acceptedItems = dedupedItems.slice(0, remainingSlots);

    if (!acceptedItems.length) {
      return;
    }

    setImageReferences((prev) => [...prev, ...acceptedItems]);

    if (acceptedItems.length < dedupedItems.length) {
      setNotice({
        tone: 'info',
        message: `当前模型最多还能添加 ${remainingSlots} 张参考图，其余图片已忽略`,
      });
    }
  }

  function createUploadedReferenceItem(uploadedUrl, file, assetType = 'image') {
    return {
      id: `${uploadedUrl}-${Date.now()}`,
      url: uploadedUrl,
      thumbnailUrl: assetType === 'image' ? uploadedUrl : null,
      previewUrl: assetType === 'image' ? uploadedUrl : null,
      assetType,
      name: file.name,
    };
  }

  function normalizeVideoPoolAsset(asset = {}, fallbackType = '') {
    const assetId = asset.assetId || asset.asset_id || asset.id || '';
    const assetType = asset.assetType || asset.asset_type || asset.type || fallbackType || '';
    const url = asset.url || asset.video_url || asset.audio_url || asset.original_url || '';
    const thumbnailUrl = getPreviewImageUrl(asset, assetType);
    return {
      id: String(assetId || asset.id || `${assetType}-${url}`),
      assetId: String(assetId || ''),
      assetType: String(assetType || ''),
      name: asset.name || asset.asset_name || `未命名${assetType || '素材'}`,
      url,
      thumbnailUrl,
      previewUrl: thumbnailUrl,
      assignedRole: asset.assignedRole || asset.role || null,
      source: asset.source || '',
      raw: asset.raw || asset,
    };
  }

  function getSupportedVideoRoleValues(assetType, capabilities = {}) {
    const referenceModes = Array.isArray(capabilities.referenceModes) ? capabilities.referenceModes : [];
    const imageSupported = Number(capabilities.maxReferenceImages || 0) > 0;
    const videoSupported = Boolean(capabilities.supportsReferenceVideo) && Number(capabilities.maxReferenceVideos || 0) > 0;
    const audioSupported = Boolean(capabilities.supportsReferenceAudio) && Number(capabilities.maxReferenceAudios || 0) > 0;

    if (assetType === 'image') {
      const values = [''];
      if (imageSupported && referenceModes.includes('full')) {
        values.push('reference_image');
      }
      if (imageSupported && (referenceModes.includes('first_frame') || referenceModes.includes('video_ref') || referenceModes.includes('full'))) {
        values.push('first_frame');
      }
      if (imageSupported && Number(capabilities.maxReferenceImages || 0) > 1 && (referenceModes.includes('last_frame') || referenceModes.includes('video_ref') || referenceModes.includes('full'))) {
        values.push('last_frame');
      }
      return values;
    }

    if (assetType === 'video') {
      return [''].concat(videoSupported ? ['reference_video'] : []);
    }

    if (assetType === 'audio') {
      return [''].concat(audioSupported ? ['reference_audio'] : []);
    }

    return [];
  }

  function getImplicitVideoAssetRole(assetType, capabilities = {}) {
    const supportedRoles = getSupportedVideoRoleValues(assetType, capabilities);
    if (assetType === 'image') {
      return supportedRoles.includes('reference_image') ? 'reference_image' : null;
    }
    if (assetType === 'video') {
      return supportedRoles.includes('reference_video') ? 'reference_video' : null;
    }
    if (assetType === 'audio') {
      return supportedRoles.includes('reference_audio') ? 'reference_audio' : null;
    }
    return null;
  }

  function isVideoAssetTypeSupported(assetType, capabilities = {}) {
    if (assetType === 'image') return Number(capabilities.maxReferenceImages || 0) > 0;
    if (assetType === 'video') {
      return Boolean(capabilities.supportsReferenceVideo) && Number(capabilities.maxReferenceVideos || 0) > 0;
    }
    if (assetType === 'audio') {
      return Boolean(capabilities.supportsReferenceAudio) && Number(capabilities.maxReferenceAudios || 0) > 0;
    }
    return false;
  }

  function sanitizeVideoAssetPool(items = [], capabilities = {}) {
    let changed = false;
    const nextItems = (Array.isArray(items) ? items : []).reduce((result, item) => {
      const normalized = normalizeVideoPoolAsset(item);
      if (!normalized.assetType || !normalized.url) {
        changed = true;
        return result;
      }
      if (!isVideoAssetTypeSupported(normalized.assetType, capabilities)) {
        changed = true;
        return result;
      }
      const currentRole = normalized.assignedRole || null;
      const supportedRoles = getSupportedVideoRoleValues(normalized.assetType, capabilities);
      const nextRole = currentRole && supportedRoles.includes(currentRole) ? currentRole : null;
      if (nextRole !== currentRole) {
        changed = true;
      }
      result.push(
        nextRole === currentRole
          ? normalized
          : { ...normalized, assignedRole: nextRole },
      );
      return result;
    }, []);

    if (!changed && nextItems.length !== items.length) {
      changed = true;
    }

    return {
      changed,
      items: nextItems,
    };
  }

  function appendVideoAssets(nextItems = []) {
    if (!nextItems.length) return;
    setVideoAssetPool((prev) => {
      const next = [...prev];
      nextItems
        .map((item) => normalizeVideoPoolAsset(item))
        .filter((item) => item.assetType && item.url)
        .forEach((item) => {
          const key = item.assetId || item.id || item.url;
          const index = next.findIndex((current) => (current.assetId || current.id || current.url) === key);
          if (index >= 0) {
            next[index] = {
              ...next[index],
              ...item,
              assignedRole: item.assignedRole ?? next[index].assignedRole ?? null,
            };
          } else {
            next.push(item);
          }
        });
      return next;
    });
  }

  function syncLegacyVideoBindings(items) {
    setFirstFrame(items.find((item) => item.assignedRole === 'first_frame') || null);
    setLastFrame(items.find((item) => item.assignedRole === 'last_frame') || null);
    setReferenceVideo(items.find((item) => item.assignedRole === 'reference_video') || null);
    setReferenceAudio(items.find((item) => item.assignedRole === 'reference_audio') || null);
  }

  function bindVideoAssetRole(asset, nextRole) {
    const normalized = normalizeVideoPoolAsset(asset);
    setVideoAssetPool((prev) => {
      const next = prev.map((item) => {
        const sameKey = (item.assetId || item.id || item.url) === (normalized.assetId || normalized.id || normalized.url);
        if (sameKey) {
          return { ...item, assignedRole: nextRole || null };
        }
        if (item.assignedRole === nextRole && nextRole && nextRole !== 'reference_image') {
          return { ...item, assignedRole: null };
        }
        return item;
      });
      const exists = next.some((item) => (item.assetId || item.id || item.url) === (normalized.assetId || normalized.id || normalized.url));
      const merged = exists ? next : [...next, { ...normalized, assignedRole: nextRole || null }];
      syncLegacyVideoBindings(merged);
      return merged;
    });
  }

  function removeVideoAsset(asset) {
    const normalized = normalizeVideoPoolAsset(asset);
    const assetKey = normalized.assetId || normalized.id || normalized.url;
    setVideoAssetPool((prev) => {
      const next = prev.filter((item) => (item.assetId || item.id || item.url) !== assetKey);
      syncLegacyVideoBindings(next);
      return next;
    });
    setVideoMentions((prev) => prev.filter((item) => (item.assetId || item.asset_id || '') !== normalized.assetId));
  }

  async function handleLocalReferenceUpload(file, setter) {
    try {
      setSaving(true);
      const uploadedUrl = await apiUploadCreationImage(file, {
        projectId: selectedProjectId || undefined,
      });
      setter(createUploadedReferenceItem(uploadedUrl, file, 'image'));
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '参考图上传失败' });
    } finally {
      setSaving(false);
    }
  }

  async function handleLocalImageReferenceUpload(file) {
    try {
      setSaving(true);
      const uploadedUrl = await apiUploadCreationImage(file, {
        projectId: selectedProjectId || undefined,
      });
      appendImageReferences([createUploadedReferenceItem(uploadedUrl, file, 'image')]);
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '参考图上传失败' });
    } finally {
      setSaving(false);
    }
  }

  async function handleLocalReferenceVideoUpload(file) {
    try {
      setSaving(true);
      const uploadedUrl = await apiUploadCreationVideo(file, {
        category: 'reference',
        projectId: selectedProjectId || undefined,
      });
      setReferenceVideo(createUploadedReferenceItem(uploadedUrl, file, 'video'));
      await refreshCreativeAssetsOnly();
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '参考视频上传失败' });
    } finally {
      setSaving(false);
    }
  }

  async function handleLocalReferenceAudioUpload(file) {
    try {
      setSaving(true);
      const uploadedUrl = await apiUploadCreationAudio(file, {
        category: 'reference',
        projectId: selectedProjectId || undefined,
      });
      setReferenceAudio(createUploadedReferenceItem(uploadedUrl, file, 'audio'));
      await refreshCreativeAssetsOnly();
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '参考音频上传失败' });
    } finally {
      setSaving(false);
    }
  }

  async function handleLocalVideoAssetUpload(assetType, file) {
    try {
      setSaving(true);
      let uploadedAsset = null;
      if (assetType === 'image') {
        uploadedAsset = await apiUploadCreationImage(file, {
          projectId: selectedProjectId || undefined,
          returnAssetObject: true,
          assetType,
        });
      } else if (assetType === 'video') {
        uploadedAsset = await apiUploadCreationVideo(file, {
          category: 'reference',
          projectId: selectedProjectId || undefined,
          returnAssetObject: true,
          assetType,
        });
      } else {
        uploadedAsset = await apiUploadCreationAudio(file, {
          category: 'reference',
          projectId: selectedProjectId || undefined,
          returnAssetObject: true,
          assetType,
        });
      }
      appendVideoAssets([normalizeVideoPoolAsset(uploadedAsset, assetType)]);
      await refreshCreativeAssetsOnly();
    } catch (error) {
      const labels = { image: '图片', video: '视频', audio: '音频' };
      setNotice({ tone: 'error', message: error?.message || `${labels[assetType] || '素材'}上传失败` });
    } finally {
      setSaving(false);
    }
  }

  function handleImageModelChange(nextModel) {
    if (!nextModel || nextModel === imageModel) return;
    const nextModelObject = imageModels.find((model) => model.value === nextModel);
    if (!nextModelObject) {
      setImageModel(nextModel);
      return;
    }

    const resolved = resolveImageSelection(nextModelObject, {
      ratio: imageRatio,
      resolution: imageResolution,
      count: imageCount,
      referenceCount: imageReferences.length,
    });

    if (resolved.changed) {
      const confirmed = window.confirm(
        buildImageCapabilityCorrectionMessage(
          nextModelObject.label || nextModelObject.name || nextModelObject.value,
          { ratio: imageRatio, resolution: imageResolution, count: imageCount },
          resolved,
          resolved.reasons,
        ),
      );
      if (!confirmed) return;
    }

    setImageModel(nextModel);
    syncImageSelection(resolved);
  }

  function handleVideoModelChange(nextModel) {
    if (!nextModel || nextModel === videoModel) return;
    const nextModelObject = videoModels.find((model) => model.value === nextModel);
    if (!nextModelObject) {
      setVideoModel(nextModel);
      return;
    }

    const resolved = resolveVideoSelection(nextModelObject, {
      ratio: videoRatio,
      resolution: videoResolution,
      duration: videoDuration,
      referenceMode: videoReferenceMode,
      withAudio: videoWithAudio,
    });

    if (resolved.changed) {
      const confirmed = window.confirm(
        buildVideoCapabilityCorrectionMessage(
          nextModelObject.label || nextModelObject.name || nextModelObject.value,
          {
            ratio: videoRatio,
            resolution: videoResolution,
            duration: videoDuration,
            referenceMode: videoReferenceMode,
            withAudio: videoWithAudio,
          },
          resolved,
          resolved.reasons,
        ),
      );
      if (!confirmed) return;
    }

    setVideoModel(nextModel);
    syncVideoSelection(resolved);
  }

  async function handleCreateImage() {
    if (!imagePrompt.trim()) {
      setNotice({ tone: 'error', message: '请输入图片提示词后再开始生成' });
      return;
    }
    if (!currentImageModel) {
      setNotice({ tone: 'error', message: '请先选择一个可用的图片模型' });
      return;
    }
    if (!imageSelection.allowedCounts.length) {
      setNotice({ tone: 'error', message: imageCapabilitySummary.text || '当前参数组合无法生成图片，请先调整参考图或模型' });
      return;
    }

    try {
      setSaving(true);
      const task = await apiGenerateCreationImage({
        prompt: imagePrompt.trim(),
        model: (imageModel || currentImageModel?.value) || undefined,
        aspect_ratio: imageSelection.nextRatio || undefined,
        resolution: imageSelection.nextResolution || undefined,
        count: Number(imageSelection.nextCount || 1),
        reference_images: imageReferences.map((item) => item.url).filter(Boolean),
        save_to_assets: true,
        project_id: selectedProjectId || undefined,
      });
      setActiveImageTasks((prev) => [task, ...prev]);
      setNotice({ tone: 'info', message: '图片任务已提交，正在轮询生成结果' });
      setImagePrompt('');
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '图片生成失败' });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateVideo() {
    if (!videoPrompt.trim()) {
      setNotice({ tone: 'error', message: '请输入视频提示词后再开始生成' });
      return;
    }
    if (!currentVideoModel) {
      setNotice({ tone: 'error', message: '请先选择一个可用的视频模型' });
      return;
    }

    try {
      setSaving(true);
      const resolvedVideoAssets = videoAssetPool
        .map((item) => normalizeVideoPoolAsset(item))
        .filter((item) => item.assetType && item.url);
      const effectiveVideoAssets = resolvedVideoAssets
        .map((item) => ({
          ...item,
          resolvedRole: item.assignedRole || getImplicitVideoAssetRole(item.assetType, currentVideoCapabilities),
        }))
        .filter((item) => item.resolvedRole);
      const firstFrameAsset = effectiveVideoAssets.find((item) => item.resolvedRole === 'first_frame') || firstFrame;
      const lastFrameAsset = effectiveVideoAssets.find((item) => item.resolvedRole === 'last_frame') || lastFrame;
      const referenceVideoAsset = effectiveVideoAssets.find((item) => item.resolvedRole === 'reference_video') || referenceVideo;
      const referenceAudioAsset = effectiveVideoAssets.find((item) => item.resolvedRole === 'reference_audio') || referenceAudio;
      const referenceImageAssetIds = effectiveVideoAssets
        .filter((item) => item.assetType === 'image' && item.resolvedRole === 'reference_image')
        .map((item) => item.assetId)
        .filter(Boolean);
      const attachments = effectiveVideoAssets.map((item) => ({
        asset_id: item.assetId || undefined,
        asset_type: item.assetType,
        asset_name: item.name,
        url: item.url,
        role: item.resolvedRole,
        source: item.source || undefined,
      }));
      const capabilityValidation = validateVideoInputsAgainstCapabilities(currentVideoModel, {
        prompt: videoPrompt.trim(),
        imageCount: attachments.filter((item) => item.asset_type === 'image').length,
        videoCount: attachments.filter((item) => item.asset_type === 'video').length,
        audioCount: attachments.filter((item) => item.asset_type === 'audio').length,
        totalCount: attachments.length,
      });
      if (!capabilityValidation.valid) {
        setNotice({
          tone: 'error',
          message: capabilityValidation.reasons.join('；') || '当前模型不支持所选参考素材组合',
        });
        setSaving(false);
        return;
      }
      const task = await apiGenerateCreationVideo({
        prompt: videoPrompt.trim(),
        model: (videoModel || currentVideoModel?.value) || undefined,
        reference_mode: videoSelection.nextReferenceMode || undefined,
        ratio: videoSelection.nextRatio || undefined,
        resolution: videoSelection.nextResolution || undefined,
        duration: videoSelection.nextDuration ? Number(videoSelection.nextDuration) : undefined,
        with_audio: currentVideoCapabilities.supportsGenerateAudioToggle
          ? videoSelection.nextWithAudio
          : undefined,
        first_frame_url: firstFrameAsset?.url || undefined,
        last_frame_url: lastFrameAsset?.url || undefined,
        reference_video_url: referenceVideoAsset?.url || undefined,
        reference_audio_url: referenceAudioAsset?.url || undefined,
        first_frame_asset_id: firstFrameAsset?.assetId || undefined,
        last_frame_asset_id: lastFrameAsset?.assetId || undefined,
        reference_video_asset_id: referenceVideoAsset?.assetId || undefined,
        reference_audio_asset_id: referenceAudioAsset?.assetId || undefined,
        reference_image_asset_ids: referenceImageAssetIds,
        mentions: videoMentions,
        attachments,
      });
      setActiveVideoTasks((prev) => [task, ...prev]);
      setNotice({ tone: 'info', message: '视频任务已提交，正在轮询生成结果' });
      setVideoPrompt('');
      setVideoMentions([]);
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '视频生成失败' });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateAudio() {
    if (!audioText.trim()) {
      setNotice({ tone: 'error', message: '请输入配音文案后再开始生成' });
      return;
    }

    if (!audioVoiceId) {
      setNotice({ tone: 'error', message: '请先选择一个音色' });
      return;
    }

    try {
      setSaving(true);
      const created = await apiGenerateCreationAudio({
        text: audioText.trim(),
        voice_id: audioVoiceId,
        speed: Number(audioSpeed || 1),
        emotion: audioEmotion || undefined,
      });
      setAudios((prev) => [created, ...prev]);
      await refreshCreativeAssetsOnly();
      setNotice({ tone: 'success', message: '配音生成成功' });
      setAudioText('');
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '配音生成失败' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(item) {
    try {
      if (activeTab === 'image') {
        await apiDeleteCreationImage(item.id);
        setImages((prev) => prev.filter((current) => current.id !== item.id));
      } else if (activeTab === 'video') {
        await apiDeleteCreationVideo(item.id);
        setVideos((prev) => prev.filter((current) => current.id !== item.id));
      } else {
        await apiDeleteCreationAudio(item.id);
        setAudios((prev) => prev.filter((current) => current.id !== item.id));
      }
      await refreshCreativeAssetsOnly();
      setNotice({ tone: 'success', message: '删除成功' });
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '删除失败' });
    }
  }

  async function handleToggleFavorite(item) {
    try {
      if (activeTab === 'image') {
        const nextLiked = !item.liked;
        await apiToggleCreationImageFavorite(item.id, nextLiked);
        setImages((prev) => prev.map((current) => (
          current.id === item.id ? { ...current, liked: nextLiked } : current
        )));
        setPreviewItem((current) => (
          current?.id === item.id ? { ...current, liked: nextLiked } : current
        ));
      } else if (activeTab === 'video') {
        const nextLiked = !item.liked;
        await apiToggleCreationVideoFavorite(item.id, nextLiked);
        setVideos((prev) => prev.map((current) => (
          current.id === item.id ? { ...current, liked: nextLiked } : current
        )));
        setPreviewItem((current) => (
          current?.id === item.id ? { ...current, liked: nextLiked } : current
        ));
      } else {
        const nextFavorite = !item.favorite;
        await apiToggleCreationAudioFavorite(item.id, nextFavorite);
        setAudios((prev) => prev.map((current) => (
          current.id === item.id ? { ...current, favorite: nextFavorite } : current
        )));
        setPreviewItem((current) => (
          current?.id === item.id ? { ...current, favorite: nextFavorite } : current
        ));
      }
      await refreshCreativeAssetsOnly();
      pushFloatingToast(
        activeTab === 'audio'
          ? (item.favorite ? '已取消收藏' : '已收藏')
          : (item.liked ? '已取消收藏' : '已收藏'),
        'success',
      );
    } catch (error) {
      pushFloatingToast(error?.message || '收藏操作失败', 'error');
    }
  }

  async function handleDownloadItem(item) {
    try {
      if (activeTab === 'image') {
        await apiDownloadCreationImage(item.id, `${item.name || 'creation-image'}.png`);
      } else if (activeTab === 'video') {
        await apiDownloadCreationVideo(item.id, `${item.name || 'creation-video'}.mp4`);
      } else {
        await apiDownloadCreationAudio(item.id, `${item.name || 'creation-audio'}.mp3`);
      }
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '下载失败' });
    }
  }

  async function handleBatchAction(action) {
    const ids = Array.from(selectedIds);
    if (!ids.length) {
      setNotice({ tone: 'error', message: '请先选择至少一项素材' });
      return;
    }

    try {
      if (activeTab === 'image') {
        if (action === 'delete') {
          await apiBatchDeleteCreationImages(ids);
          setImages((prev) => prev.filter((item) => !selectedIds.has(item.id)));
        } else {
          await apiBatchDownloadCreationImages(ids);
        }
      } else if (activeTab === 'video') {
        if (action === 'delete') {
          await apiBatchDeleteCreationVideos(ids);
          setVideos((prev) => prev.filter((item) => !selectedIds.has(item.id)));
        } else {
          await apiBatchDownloadCreationVideos(ids);
        }
      } else if (action === 'delete') {
        await apiBatchDeleteCreationAudios(ids);
        setAudios((prev) => prev.filter((item) => !selectedIds.has(item.id)));
      } else {
        await apiBatchDownloadCreationAudios(ids);
      }

      await refreshCreativeAssetsOnly();
      resetBatchState();
      setNotice({ tone: 'success', message: action === 'delete' ? '批量删除成功' : '批量下载已开始' });
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '批量操作失败' });
    }
  }

  function handlePickerConfirm(assets) {
    if (!assets?.length) {
      closePicker();
      return;
    }

    const normalizedAssets = assets.map((picked) => ({
      id: picked.id,
      assetId: picked.assetId || picked.id,
      url: picked.url,
      thumbnailUrl: picked.thumbnailUrl || picked.url,
      previewUrl: picked.thumbnailUrl || picked.url,
      name: picked.name,
      type: picked.type || pickerState.accept,
      assetType: picked.assetType || picked.type || pickerState.accept,
      source: picked.source || '',
    }));

    if (pickerState.mode === 'image-reference') {
      appendImageReferences(normalizedAssets);
    } else if (pickerState.mode === 'video-unified-image') {
      appendVideoAssets(normalizedAssets.map((item) => ({ ...item, assetType: 'image' })));
    } else if (pickerState.mode === 'video-unified-video') {
      appendVideoAssets(normalizedAssets.map((item) => ({ ...item, assetType: 'video' })));
    } else if (pickerState.mode === 'video-unified-audio') {
      appendVideoAssets(normalizedAssets.map((item) => ({ ...item, assetType: 'audio' })));
    } else if (pickerState.mode === 'first-frame') {
      setFirstFrame(normalizedAssets[0]);
    } else if (pickerState.mode === 'last-frame') {
      setLastFrame(normalizedAssets[0]);
    } else if (pickerState.mode === 'reference-video') {
      setReferenceVideo(normalizedAssets[0]);
    } else if (pickerState.mode === 'reference-audio') {
      setReferenceAudio(normalizedAssets[0]);
    }

    closePicker();
  }

  function openPreview(item, type) {
    setPreviewItem(item);
    setPreviewType(type);
    setPreviewBusy(false);

    if (type === 'image' && item?.id) {
      apiGetCreationImageDetail(item.id)
        .then((detail) => {
          if (!detail) return;
          setPreviewItem((current) => (
            current?.id === item.id ? { ...current, ...detail } : current
          ));
        })
        .catch(() => {
          // Keep the preview available even if detail fetching fails.
        });
    }
  }

  async function handleCopyPreviewPrompt() {
    const prompt = (previewItem?.prompt || '').trim();
    if (!prompt) {
      setNotice({ tone: 'error', message: '当前结果没有可复制的提示词' });
      return;
    }

    try {
      await navigator.clipboard.writeText(prompt);
      setNotice({ tone: 'success', message: '提示词已复制' });
    } catch {
      setNotice({ tone: 'error', message: '复制失败，请稍后重试' });
    }
  }

  async function handlePreviewFavorite() {
    if (!previewItem) return;
    try {
      setPreviewBusy(true);
      await handleToggleFavorite(previewItem);
    } finally {
      setPreviewBusy(false);
    }
  }

  async function handlePreviewDownload() {
    if (!previewItem) return;
    try {
      setPreviewBusy(true);
      await handleDownloadItem(previewItem);
    } finally {
      setPreviewBusy(false);
    }
  }

  async function handlePreviewDelete() {
    if (!previewItem) return;
    try {
      setPreviewBusy(true);
      await handleDeleteItem(previewItem);
      setPreviewItem(null);
    } finally {
      setPreviewBusy(false);
    }
  }

  function handleTabChange(tab) {
    setActiveTab(tab);
    resetBatchState();
  }

  useEffect(() => {
    if (!currentImageModel) return;
    if (!imageModel && currentImageModel.value) {
      setImageModel(currentImageModel.value);
    }
  }, [currentImageModel, imageModel]);

  useEffect(() => {
    if (!currentImageModel) return;
    if (!imageSelection.changed) return;
    syncImageSelection(imageSelection);
  }, [currentImageModel, imageSelection]);

  useEffect(() => {
    if (!currentVideoModel) return;
    if (!videoModel && currentVideoModel.value) {
      setVideoModel(currentVideoModel.value);
    }
  }, [currentVideoModel, videoModel]);

  useEffect(() => {
    if (!currentVideoModel) return;
    if (!videoSelection.changed) return;
    syncVideoSelection(videoSelection);
  }, [currentVideoModel, videoSelection]);

  useEffect(() => {
    const sanitized = sanitizeVideoAssetPool(videoAssetPool, currentVideoCapabilities);
    if (!sanitized.changed) return;
    syncLegacyVideoBindings(sanitized.items);
    setVideoAssetPool(sanitized.items);
    const validAssetIds = new Set(
      sanitized.items
        .map((item) => item.assetId || item.id || '')
        .filter(Boolean),
    );
    setVideoMentions((prev) => prev.filter((item) => validAssetIds.has(item.assetId || item.asset_id || '')));
  }, [currentVideoCapabilities, videoAssetPool]);

  useEffect(() => {
    const imageRoleValues = getSupportedVideoRoleValues('image', currentVideoCapabilities);
    if (!imageRoleValues.includes('first_frame')) {
      setFirstFrame(null);
    }
    if (!imageRoleValues.includes('last_frame')) {
      setLastFrame(null);
    }
    if (!getSupportedVideoRoleValues('video', currentVideoCapabilities).includes('reference_video')) {
      setReferenceVideo(null);
    }
    if (!getSupportedVideoRoleValues('audio', currentVideoCapabilities).includes('reference_audio')) {
      setReferenceAudio(null);
    }
  }, [currentVideoCapabilities]);

  return (
    <>
      <style>{'@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }'}</style>
      <FloatingToast toasts={floatingToasts} />
      <div
        style={{
          flex: '1 1 0%',
          minWidth: 0,
          height: '100%',
          paddingRight: '24px',
          paddingBottom: '24px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.08)',
            backgroundColor: '#161616',
            overflow: 'hidden',
          }}
        >
          <WorkspaceTabBar
            activeTab={activeTab}
            onChange={handleTabChange}
            currentList={currentList}
            batchMode={batchMode}
            onEnterBatch={() => setBatchMode(true)}
            onRefresh={refreshCurrentTab}
            refreshing={refreshing}
          />

          {batchMode ? (
            <BatchToolbar
              activeTab={activeTab}
              selectedCount={selectedIds.size}
              onDownload={() => handleBatchAction('download')}
              onDelete={() => handleBatchAction('delete')}
              onCancel={resetBatchState}
            />
          ) : null}

          <SummaryRow
            activeTab={activeTab}
            currentList={currentList}
            selectedProjectName={selectedProjectName}
            taskCount={activeTab === 'image' ? activeImageTasks.length : activeTab === 'video' ? activeVideoTasks.length : 0}
          />

          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {!currentList.length && !(activeTab === 'image' && activeImageTasks.length) && !(activeTab === 'video' && activeVideoTasks.length) ? (
              <EmptyState activeTab={activeTab} loading={loading} />
            ) : (
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: 'auto',
                  padding: '24px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: activeTab === 'audio' ? 'column' : 'row',
                    flexWrap: activeTab === 'audio' ? 'nowrap' : 'wrap',
                    gap: '16px',
                    alignContent: 'flex-start',
                  }}
                >
                  {activeTab === 'image' ? activeImageTasks.map((task) => (
                    <TaskCard key={task.taskId} task={task} type="image" />
                  )) : null}
                  {activeTab === 'video' ? activeVideoTasks.map((task) => (
                    <TaskCard key={task.taskId} task={task} type="video" />
                  )) : null}

                  {currentList.map((item) => (
                    <MediaCard
                      key={item.id}
                      item={item}
                      type={activeTab}
                      selected={selectedIds.has(item.id)}
                      batchMode={batchMode}
                      onToggleSelect={toggleSelect}
                      onToggleFavorite={handleToggleFavorite}
                      onDelete={handleDeleteItem}
                      onDownload={handleDownloadItem}
                      onPreview={(current) => openPreview(current, activeTab)}
                    />
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'image' ? (
              <ImagePromptBar
                activeTab={activeTab}
                onActiveTabChange={handleTabChange}
                projects={projects}
                selectedProjectId={selectedProjectId}
                setSelectedProjectId={setSelectedProjectId}
                imagePrompt={imagePrompt}
                setImagePrompt={setImagePrompt}
                imageModel={imageModel || currentImageModel?.value || ''}
                setImageModel={handleImageModelChange}
                imageModels={imageModels}
                imageRatio={imageRatio}
                setImageRatio={setImageRatio}
                imageResolution={imageResolution}
                setImageResolution={setImageResolution}
                imageCount={imageCount}
                setImageCount={setImageCount}
                imageRatioOptions={imageSelection.allowedRatios}
                imageResolutionOptions={imageSelection.allowedResolutions}
                imageCountOptions={imageSelection.allowedCounts}
                imageCapabilitySummary={imageCapabilitySummary}
                imageReferences={imageReferences}
                onRemoveReference={(id) => setImageReferences((prev) => prev.filter((item) => item.id !== id))}
                onLocalUpload={handleLocalImageReferenceUpload}
                onOpenPicker={openPicker}
                onSubmit={handleCreateImage}
                saving={saving}
              />
            ) : null}

            {activeTab === 'video' ? (
              <VideoPromptBar
                activeTab={activeTab}
                onActiveTabChange={handleTabChange}
                projects={projects}
                selectedProjectId={selectedProjectId}
                setSelectedProjectId={setSelectedProjectId}
                videoPrompt={videoPrompt}
                setVideoPrompt={setVideoPrompt}
                videoModel={videoModel || currentVideoModel?.value || ''}
                setVideoModel={handleVideoModelChange}
                videoModels={videoModels}
                videoRatio={videoSelection.nextRatio || videoRatio}
                setVideoRatio={setVideoRatio}
                videoResolution={videoSelection.nextResolution || videoResolution}
                setVideoResolution={setVideoResolution}
                videoDuration={videoSelection.nextDuration || videoDuration}
                setVideoDuration={setVideoDuration}
                videoRatioOptions={videoSelection.allowedRatios}
                videoResolutionOptions={videoSelection.allowedResolutions}
                videoDurationOptions={videoSelection.allowedDurations}
                videoReferenceMode={videoSelection.nextReferenceMode || videoReferenceMode}
                setVideoReferenceMode={setVideoReferenceMode}
                videoReferenceModeOptions={videoReferenceModeOptions}
                videoCapabilities={currentVideoCapabilities}
                videoWithAudio={videoSelection.nextWithAudio}
                setVideoWithAudio={setVideoWithAudio}
                videoAssetPool={videoAssetPool}
                setVideoMentions={setVideoMentions}
                videoMentions={videoMentions}
                onBindVideoAssetRole={bindVideoAssetRole}
                onRemoveVideoAsset={removeVideoAsset}
                onLocalVideoAssetUpload={handleLocalVideoAssetUpload}
                onOpenPicker={openPicker}
                videoQuotaSummary={videoQuotaSummary}
                onSubmit={handleCreateVideo}
                saving={saving}
              />
            ) : null}

            {activeTab === 'audio' ? (
              <AudioPromptBar
                activeTab={activeTab}
                onActiveTabChange={handleTabChange}
                audioText={audioText}
                setAudioText={setAudioText}
                audioVoiceId={audioVoiceId}
                setAudioVoiceId={setAudioVoiceId}
                voices={voices}
                audioSpeed={audioSpeed}
                setAudioSpeed={setAudioSpeed}
                audioEmotion={audioEmotion}
                setAudioEmotion={setAudioEmotion}
                onSubmit={handleCreateAudio}
                saving={saving}
              />
            ) : null}
          </div>
        </div>
      </div>

      <AssetPickerModal
        open={pickerState.open}
        onClose={closePicker}
        onConfirm={handlePickerConfirm}
        accept={pickerState.accept}
        projects={assetPickerProjects}
        projectAssetsMap={projectAssetsMap}
        creativeAssets={creativeAssets}
        defaultProjectId={defaultPickerProjectId}
        onProjectChange={handlePickerProjectChange}
      />

      <PreviewModal
        item={previewItem}
        type={previewType}
        busy={previewBusy}
        onClose={() => {
          setPreviewItem(null);
          setPreviewBusy(false);
        }}
        onCopyPrompt={previewType === 'image' || previewType === 'video' ? handleCopyPreviewPrompt : undefined}
        onDownload={previewType === 'image' || previewType === 'video' ? handlePreviewDownload : undefined}
        onToggleFavorite={previewType === 'image' || previewType === 'video' ? handlePreviewFavorite : undefined}
        onDelete={previewType === 'image' || previewType === 'video' ? handlePreviewDelete : undefined}
      />
    </>
  );
}

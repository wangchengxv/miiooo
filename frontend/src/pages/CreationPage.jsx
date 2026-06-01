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
  apiDeleteCreationCustomVoice,
  apiDeleteCreationImage,
  apiDeleteCreationVideo,
  apiDownloadCreationAudio,
  apiDownloadCreationImage,
  apiDownloadCreationVideo,
  apiExtractCreationVideoFrame,
  apiCreateCreationCustomVoice,
  apiGetCreationImageDetail,
  apiGenerateCreationAudio,
  apiGenerateCreationImage,
  apiGenerateCreationVideo,
  apiGetCreationAudios,
  apiGetCreationVoices,
  apiGetCreationImages,
  apiGetCreationPageBootstrap,
  apiGetCreationVideos,
  apiPollCreationImageTask,
  apiPollCreationVideoTask,
  apiToggleCreationVoiceFavorite,
  apiToggleCreationAudioFavorite,
  apiToggleCreationImageFavorite,
  apiToggleCreationVideoFavorite,
  apiUpdateCreationCustomVoice,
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
  getVideoCapabilitySummary,
  getVideoGenerationModeOptions,
  getVideoModelCapabilities,
  getVideoReferenceModeOptions,
  resolveImageSelection,
  resolveVideoSelection,
  validateVideoInputsAgainstCapabilities,
} from '../api/modelCapabilities';
import {
  findMiniMaxSpeech28HdCapabilityVoiceById,
  isMiniMaxSpeech28HdModel,
} from '../api/aipingVoiceCapabilities';

function getOfficialVoiceProvider(modelId) {
  const normalizedModelId = String(modelId || '').trim().toLowerCase();
  if (isMiniMaxSpeech28HdModel(normalizedModelId)) {
    return 'aiping';
  }
  if (normalizedModelId.startsWith('doubao-seed-tts')) {
    return 'volcengine';
  }
  return '';
}

function isUuidLike(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

export default function CreationPage({ projects = [] }) {
  const [activeTab, setActiveTab] = useState('image');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [floatingToasts, setFloatingToasts] = useState([]);

  const [imageModels, setImageModels] = useState([]);
  const [videoModels, setVideoModels] = useState([]);
  const [audioModels, setAudioModels] = useState([]);
  const [audioVoices, setAudioVoices] = useState([]);
  const [audioVoicesLoading, setAudioVoicesLoading] = useState(false);
  const [customAudioVoices, setCustomAudioVoices] = useState([]);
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
  const [videoGenerationMode, setVideoGenerationMode] = useState('full');
  const [videoReferenceMode, setVideoReferenceMode] = useState('full');
  const [videoWithAudio, setVideoWithAudio] = useState(false);
  const [firstFrame, setFirstFrame] = useState(null);
  const [lastFrame, setLastFrame] = useState(null);
  const [referenceVideo, setReferenceVideo] = useState(null);
  const [referenceAudio, setReferenceAudio] = useState(null);
  const [videoAssetPool, setVideoAssetPool] = useState([]);
  const [videoMentions, setVideoMentions] = useState([]);

  const [audioText, setAudioText] = useState('');
  const [audioModel, setAudioModel] = useState('');
  const [audioVoiceId, setAudioVoiceId] = useState('');
  const [audioSpeed, setAudioSpeed] = useState('1');
  const [audioEmotion, setAudioEmotion] = useState('中性');
  const toastTimersRef = useRef(new Map());

  const splitVoiceCollections = useCallback((items = []) => {
    const systemVoices = [];
    const customVoices = [];
    items.forEach((voice) => {
      const normalized = {
        ...voice,
        status: voice.isCustom ? voice.status || 'ready' : voice.status,
        pitch: voice.isCustom ? Number(voice.pitch || 1) : voice.pitch,
        sourceLabel: voice.isCustom ? voice.sourceLabel || '已落库' : voice.sourceLabel,
      };
      if (normalized.isCustom) {
        customVoices.push(normalized);
      } else {
        systemVoices.push(normalized);
      }
    });
    return { systemVoices, customVoices };
  }, []);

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
  const selectedAudioVoice = useMemo(() => {
    const allVoices = [...customAudioVoices, ...audioVoices];
    return allVoices.find((voice) => (voice.voiceId || voice.id) === audioVoiceId)
      || findMiniMaxSpeech28HdCapabilityVoiceById(audioVoiceId)
      || null;
  }, [audioVoiceId, audioVoices, customAudioVoices]);

  function resolveMediaItemKey(item, tab = activeTab) {
    if (!item) return '';
    if (tab === 'audio') {
      return String(item.id || item.assetId || item.url || '');
    }
    return String(item.assetId || item.asset_id || item.id || item.url || '');
  }

  function resolveMediaRemoteId(item, tab = activeTab) {
    if (!item) return '';
    if (tab === 'audio') {
      return isUuidLike(item.id) ? String(item.id) : '';
    }
    const candidate = item.assetId || item.asset_id || item.id || '';
    return isUuidLike(candidate) ? String(candidate) : '';
  }

  function removeMediaItemLocally(item, tab = activeTab) {
    const targetKey = resolveMediaItemKey(item, tab);
    if (!targetKey) return;

    const matcher = (current) => resolveMediaItemKey(current, tab) !== targetKey;
    if (tab === 'image') {
      setImages((prev) => prev.filter(matcher));
    } else if (tab === 'video') {
      setVideos((prev) => prev.filter(matcher));
    } else {
      setAudios((prev) => prev.filter(matcher));
    }

    setSelectedIds((prev) => {
      if (!prev.size) return prev;
      const next = new Set(prev);
      next.delete(item.id);
      next.delete(targetKey);
      return next;
    });
    setPreviewItem((current) => (resolveMediaItemKey(current, tab) === targetKey ? null : current));
  }

  const currentAudioModel = useMemo(
    () => audioModels.find((model) => model.value === audioModel) || audioModels[0] || null,
    [audioModels, audioModel],
  );
  const videoSelection = useMemo(
    () => resolveVideoSelection(currentVideoModel, {
      ratio: videoRatio,
      resolution: videoResolution,
      duration: videoDuration,
      generationMode: videoGenerationMode,
      referenceMode: videoReferenceMode,
      withAudio: videoWithAudio,
    }),
    [currentVideoModel, videoRatio, videoResolution, videoDuration, videoGenerationMode, videoReferenceMode, videoWithAudio],
  );
  const videoGenerationModeOptions = useMemo(
    () => getVideoGenerationModeOptions(currentVideoModel),
    [currentVideoModel],
  );
  const videoCapabilitySummary = useMemo(
    () => getVideoCapabilitySummary(currentVideoModel),
    [currentVideoModel],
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
        const [bootstrapData, customVoiceList, imageList, videoList, audioList, creativeAssetGroups] = await Promise.all([
          apiGetCreationPageBootstrap(),
          apiGetCreationVoices({ tab: 'custom' }),
          apiGetCreationImages(),
          apiGetCreationVideos(),
          apiGetCreationAudios(),
          apiGetCreativeAssets(),
        ]);

        if (cancelled) return;

        setImageModels(bootstrapData.imageModels || []);
        setVideoModels(bootstrapData.videoModels || []);
        setAudioModels(bootstrapData.audioModels || []);
        setAudioVoices(bootstrapData.voices || []);
        setCustomAudioVoices(
          (Array.isArray(customVoiceList) ? customVoiceList : []).map((voice) => ({
            ...voice,
            status: 'ready',
            pitch: Number(voice.pitch || 1),
            sourceLabel: voice.sourceLabel || '已落库',
          })),
        );
        setImages(imageList);
        setVideos(videoList);
        setAudios(audioList);
        setCreativeAssets(creativeAssetGroups);
        setImageModel((prev) => prev || bootstrapData.imageModels?.[0]?.value || '');
        setVideoModel((prev) => prev || bootstrapData.videoModels?.[0]?.value || '');
        setAudioModel((prev) => prev || bootstrapData.audioModels?.[0]?.value || '');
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
    const voiceEmotions = String(selectedAudioVoice?.emotions || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (voiceEmotions.length === 1 && audioEmotion !== voiceEmotions[0]) {
      setAudioEmotion(voiceEmotions[0]);
    }
  }, [audioEmotion, selectedAudioVoice]);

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

  const fetchAudioVoices = useCallback(async (filters = {}) => {
    try {
      setAudioVoicesLoading(true);
      const officialVoiceProvider = getOfficialVoiceProvider(audioModel);
      const officialVoiceMode = Boolean(officialVoiceProvider)
        && filters.tab !== 'favorite'
        && filters.tab !== 'custom';
      const nextVoices = await apiGetCreationVoices({
        ...filters,
        language: officialVoiceMode
          ? (filters.language || 'zh')
          : filters.language,
        source: officialVoiceMode ? 'official' : undefined,
        provider: officialVoiceMode ? officialVoiceProvider : undefined,
      });
      if (filters.tab === 'favorite') {
        const favoriteIds = new Set(nextVoices.map((voice) => voice.id).filter(Boolean));
        setAudioVoices((prev) => prev.map((voice) => ({
          ...voice,
          isFavorite: favoriteIds.has(voice.id),
        })));
        setCustomAudioVoices((prev) => prev.map((voice) => ({
          ...voice,
          isFavorite: favoriteIds.has(voice.id),
        })));
      } else if (filters.tab === 'custom') {
        setCustomAudioVoices(nextVoices.map((voice) => ({
          ...voice,
          status: 'ready',
          pitch: Number(voice.pitch || 1),
          sourceLabel: voice.sourceLabel || '已落库',
        })));
      } else {
        const { systemVoices } = splitVoiceCollections(nextVoices);
        setAudioVoices(systemVoices);
      }
      return nextVoices;
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '音色列表加载失败' });
      return [];
    } finally {
      setAudioVoicesLoading(false);
    }
  }, [audioModel, setNotice, splitVoiceCollections]);

  useEffect(() => {
    if (!getOfficialVoiceProvider(audioModel)) {
      return undefined;
    }

    let cancelled = false;

    async function refreshOfficialVoices() {
      const nextVoices = await fetchAudioVoices({ tab: 'all', language: 'zh' });
      if (cancelled || !nextVoices.length) return;

      const selectedStillExists = nextVoices.some((voice) => (voice.voiceId || voice.id) === audioVoiceId);
      if (!selectedStillExists) {
        setAudioVoiceId(nextVoices[0]?.voiceId || nextVoices[0]?.id || '');
      }
    }

    refreshOfficialVoices();
    return () => {
      cancelled = true;
    };
  }, [audioModel, audioVoiceId, fetchAudioVoices]);

  function handleSelectAudioVoice(voice) {
    const nextVoiceId = voice?.voiceId || voice?.id || '';
    setAudioVoiceId(nextVoiceId);
    const voiceEmotions = String(voice?.emotions || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (voiceEmotions.length === 1) {
      setAudioEmotion(voiceEmotions[0]);
    } else if (!audioEmotion) {
      setAudioEmotion('中性');
    }
  }

  async function handleToggleAudioVoiceFavorite(voice) {
    if (!voice) return;
    try {
      const voiceId = voice.id || '';
      const nextFavorite = !voice.isFavorite;
      await apiToggleCreationVoiceFavorite(voiceId, nextFavorite);
      setAudioVoices((prev) => prev.map((item) => (
        item.id === voiceId ? { ...item, isFavorite: nextFavorite } : item
      )));
      setCustomAudioVoices((prev) => prev.map((item) => (
        item.id === voiceId ? { ...item, isFavorite: nextFavorite } : item
      )));
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '音色收藏操作失败' });
    }
  }

  async function handleCreateCustomAudioVoice(file) {
    if (!file) {
      throw new Error('请选择音频文件');
    }
    if (!String(file.type || '').startsWith('audio/')) {
      throw new Error('请上传音频文件');
    }
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('音频文件不能超过 25MB');
    }

    const localUrl = URL.createObjectURL(file);
    const draftVoiceId = `pending-voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const draft = {
      id: draftVoiceId,
      voiceId: draftVoiceId,
      name: file.name.replace(/\.[^.]+$/, '') || '自定义音色',
      previewUrl: localUrl,
      provider: 'custom-upload',
      isCustom: true,
      isFavorite: false,
      status: 'creating',
      pitch: 1,
      sourceLabel: '上传中',
    };

    setCustomAudioVoices((prev) => [draft, ...prev]);
    try {
      const created = await apiCreateCreationCustomVoice({
        file,
        name: draft.name,
      });
      const persisted = {
        ...created,
        status: 'ready',
        pitch: 1,
        sourceLabel: '已落库',
      };
      setCustomAudioVoices((prev) => prev.map((item) => (
        item.id === draftVoiceId ? persisted : item
      )));
      URL.revokeObjectURL(localUrl);
      return persisted;
    } catch (error) {
      setCustomAudioVoices((prev) => prev.filter((item) => item.id !== draftVoiceId));
      URL.revokeObjectURL(localUrl);
      setNotice({ tone: 'error', message: error?.message || '自定义音色创建失败' });
      throw error;
    }
  }

  async function handleUpdateCustomAudioVoice(voiceId, patch = {}) {
    try {
      const currentVoice = customAudioVoices.find((item) => item.voiceId === voiceId || item.id === voiceId);
      if (!currentVoice?.id) return;

      const updated = await apiUpdateCreationCustomVoice(currentVoice.id, {
        name: patch.name,
      });
      setCustomAudioVoices((prev) => prev.map((item) => (
        item.id === currentVoice.id
          ? {
            ...item,
            ...updated,
            pitch: patch.pitch ?? item.pitch ?? 1,
            status: 'ready',
            sourceLabel: item.sourceLabel || '已落库',
          }
          : item
      )));
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '自定义音色保存失败' });
    }
  }

  async function handleRemoveCustomAudioVoice(voiceId) {
    try {
      const removedVoice = customAudioVoices.find((item) => item.voiceId === voiceId || item.id === voiceId) || null;
      if (!removedVoice?.id) return;

      await apiDeleteCreationCustomVoice(removedVoice.id);
      setCustomAudioVoices((prev) => prev.filter((item) => item.id !== removedVoice.id));
      if (audioVoiceId === voiceId || audioVoiceId === removedVoice.voiceId) {
        const fallbackVoice = audioVoices[0] || null;
        setAudioVoiceId(fallbackVoice?.voiceId || fallbackVoice?.id || '');
      }
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '自定义音色删除失败' });
    }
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
    if (resolved.nextGenerationMode && resolved.nextGenerationMode !== videoGenerationMode) {
      setVideoGenerationMode(resolved.nextGenerationMode);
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

  function getSupportedVideoRoleValues(assetType, capabilities = {}, generationMode = '') {
    const referenceModes = Array.isArray(capabilities.referenceModes) ? capabilities.referenceModes : [];
    const imageSupported = Number(capabilities.maxReferenceImages || 0) > 0;
    const videoSupported = Boolean(capabilities.supportsReferenceVideo) && Number(capabilities.maxReferenceVideos || 0) > 0;
    const audioSupported = Boolean(capabilities.supportsReferenceAudio) && Number(capabilities.maxReferenceAudios || 0) > 0;
    const mode = String(generationMode || '').trim();

    if (['text_to_video'].includes(mode)) return [];
    if (assetType === 'image' && mode === 'first_frame') return ['first_frame'];
    if (assetType === 'image' && mode === 'start_end') return ['first_frame', 'last_frame'];
    if (assetType === 'image' && mode === 'reference_subjects') return ['reference_image'];
    if (assetType === 'image' && mode === 'multiframe') return ['first_frame', 'reference_image'];
    if ((assetType === 'video' || assetType === 'audio') && ['first_frame', 'start_end', 'reference_subjects', 'multiframe'].includes(mode)) {
      return [];
    }

    if (assetType === 'image') {
      const values = [''];
      if (capabilities.isKlingUnifiedModel) {
        values.push('first_frame', 'reference_image');
        return values;
      }
      if (capabilities.isKlingImageModel) {
        values.push('first_frame');
        return values;
      }
      if (capabilities.isKlingMultiImageModel) {
        values.push('reference_image');
        return values;
      }
      if (capabilities.isKlingOmniModel || capabilities.isKlingTextModel) {
        return values;
      }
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

  function getImplicitVideoAssetRole(assetType, capabilities = {}, generationMode = '') {
    const supportedRoles = getSupportedVideoRoleValues(assetType, capabilities, generationMode);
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

  function isVideoAssetTypeSupported(assetType, capabilities = {}, generationMode = '') {
    if (generationMode === 'text_to_video') return false;
    if (assetType === 'image') return getSupportedVideoRoleValues(assetType, capabilities, generationMode).length > 0;
    if (assetType === 'video') {
      return getSupportedVideoRoleValues(assetType, capabilities, generationMode).length > 0;
    }
    if (assetType === 'audio') {
      return getSupportedVideoRoleValues(assetType, capabilities, generationMode).length > 0;
    }
    return false;
  }

  function sanitizeVideoAssetPool(items = [], capabilities = {}, generationMode = '') {
    let changed = false;
    const nextItems = (Array.isArray(items) ? items : []).reduce((result, item) => {
      const normalized = normalizeVideoPoolAsset(item);
      if (!normalized.assetType || !normalized.url) {
        changed = true;
        return result;
      }
      if (!isVideoAssetTypeSupported(normalized.assetType, capabilities, generationMode)) {
        changed = true;
        return result;
      }
      const currentRole = normalized.assignedRole || null;
      const supportedRoles = getSupportedVideoRoleValues(normalized.assetType, capabilities, generationMode);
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
      const normalizedBatch = nextItems
        .map((item) => normalizeVideoPoolAsset(item))
        .filter((item) => item.assetType && item.url);
      if (!normalizedBatch.length) {
        return prev;
      }

      const remaining = [...prev];
      const promotedKeys = new Set();
      const frontItems = [];

      normalizedBatch.forEach((item) => {
        const key = item.assetId || item.id || item.url;
        if (!key || promotedKeys.has(key)) {
          return;
        }

        const index = remaining.findIndex((current) => (current.assetId || current.id || current.url) === key);
        if (index >= 0) {
          const existing = remaining[index];
          remaining.splice(index, 1);
          frontItems.push({
            ...existing,
            ...item,
            assignedRole: item.assignedRole ?? existing.assignedRole ?? null,
          });
        } else {
          frontItems.push(item);
        }
        promotedKeys.add(key);
      });

      if (!frontItems.length) {
        return prev;
      }

      return [...frontItems, ...remaining];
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

  async function handleLocalVideoAssetUpload(assetType, fileOrFiles) {
    const files = Array.isArray(fileOrFiles)
      ? fileOrFiles
      : fileOrFiles
        ? [fileOrFiles]
        : [];
    if (!files.length) return;

    try {
      setSaving(true);

      if (assetType === 'image') {
        const attachments = (videoAssetPool || [])
          .map((item) => normalizeVideoPoolAsset(item))
          .filter((item) => item.assetType && item.url);
        const validation = validateVideoInputsAgainstCapabilities(currentVideoModel, {
          prompt: videoPrompt.trim(),
          imageCount: attachments.filter((item) => item.assetType === 'image').length + files.length,
          videoCount: attachments.filter((item) => item.assetType === 'video').length,
          audioCount: attachments.filter((item) => item.assetType === 'audio').length,
          totalCount: attachments.length + files.length,
        });
        if (!validation.valid) {
          setNotice({
            tone: 'error',
            message: validation.reasons.join('；') || '当前模型不支持所选图片数量',
          });
          return;
        }
      }

      const uploadedAssets = [];
      const failedFiles = [];

      if (assetType === 'image') {
        for (const file of files) {
          try {
            const uploadedAsset = await apiUploadCreationImage(file, {
              projectId: selectedProjectId || undefined,
              returnAssetObject: true,
              assetType,
            });
            uploadedAssets.push(normalizeVideoPoolAsset(uploadedAsset, assetType));
          } catch (error) {
            failedFiles.push({
              name: file?.name || '未命名图片',
              message: error?.message || '图片上传失败',
            });
          }
        }
      } else if (assetType === 'video') {
        const uploadedAsset = await apiUploadCreationVideo(files[0], {
          category: 'reference',
          projectId: selectedProjectId || undefined,
          returnAssetObject: true,
          assetType,
        });
        uploadedAssets.push(normalizeVideoPoolAsset(uploadedAsset, assetType));
      } else {
        const uploadedAsset = await apiUploadCreationAudio(files[0], {
          category: 'reference',
          projectId: selectedProjectId || undefined,
          returnAssetObject: true,
          assetType,
        });
        uploadedAssets.push(normalizeVideoPoolAsset(uploadedAsset, assetType));
      }

      if (uploadedAssets.length) {
        appendVideoAssets(uploadedAssets);
        await refreshCreativeAssetsOnly();
      }

      if (assetType === 'image') {
        if (uploadedAssets.length && failedFiles.length) {
          setNotice({
            tone: 'info',
            message: `已上传 ${uploadedAssets.length} 张图片，${failedFiles.length} 张失败`,
          });
        } else if (failedFiles.length) {
          setNotice({
            tone: 'error',
            message: failedFiles[0]?.message || '图片上传失败',
          });
        } else if (uploadedAssets.length > 1) {
          setNotice({
            tone: 'success',
            message: `已上传 ${uploadedAssets.length} 张图片参考`,
          });
        }
      }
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
            generationMode: videoGenerationMode,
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
          resolvedRole: item.assignedRole || getImplicitVideoAssetRole(item.assetType, currentVideoCapabilities, videoSelection.nextGenerationMode || videoGenerationMode),
        }))
        .filter((item) => item.resolvedRole);
      const firstFrameAsset = effectiveVideoAssets.find((item) => item.resolvedRole === 'first_frame') || firstFrame;
      const lastFrameAsset = effectiveVideoAssets.find((item) => item.resolvedRole === 'last_frame') || lastFrame;
      const referenceVideoAsset = effectiveVideoAssets.find((item) => item.resolvedRole === 'reference_video') || referenceVideo;
      const referenceAudioAsset = effectiveVideoAssets.find((item) => item.resolvedRole === 'reference_audio') || referenceAudio;
      const effectiveGenerationMode = videoSelection.nextGenerationMode || videoGenerationMode || 'full';
      const currentVideoModelId = String(currentVideoCapabilities.modelId || currentVideoModel?.value || videoModel || '').trim();
      const effectiveReferenceMode = (() => {
        if (effectiveGenerationMode === 'first_frame') return 'first_frame';
        if (effectiveGenerationMode === 'start_end' || effectiveGenerationMode === 'video_ref') return 'video_ref';
        if (['text_to_video', 'reference_subjects', 'multiframe'].includes(effectiveGenerationMode)) {
          return 'full';
        }
        return videoSelection.nextReferenceMode || 'full';
      })();
      const referenceImageAssetIds = effectiveVideoAssets
        .filter((item) => item.assetType === 'image' && item.resolvedRole === 'reference_image')
        .map((item) => item.assetId)
        .filter(Boolean);
      const allAttachments = effectiveVideoAssets.map((item) => ({
        asset_id: item.assetId || undefined,
        asset_type: item.assetType,
        asset_name: item.name,
        url: item.url,
        role: item.resolvedRole,
        source: item.source || undefined,
      }));
      const attachments = allAttachments.filter((item) => {
        if (effectiveGenerationMode === 'text_to_video') return false;
        if (effectiveGenerationMode === 'first_frame') return item.role === 'first_frame';
        if (effectiveGenerationMode === 'start_end') return item.role === 'first_frame' || item.role === 'last_frame';
        if (effectiveGenerationMode === 'reference_subjects') return item.role === 'reference_image';
        if (effectiveGenerationMode === 'multiframe') return item.role === 'first_frame' || item.role === 'reference_image';
        return true;
      });
      if (currentVideoModelId === 'happyhorse-1.0-t2v' && allAttachments.length > 0) {
        setNotice({ tone: 'error', message: 'HappyHorse 文生视频当前只支持纯提示词输入，请先移除参考素材' });
        setSaving(false);
        return;
      }
      if (effectiveGenerationMode === 'first_frame' && !firstFrameAsset?.url) {
        setNotice({ tone: 'error', message: '当前模式需要至少一张首帧图片' });
        setSaving(false);
        return;
      }
      if (effectiveGenerationMode === 'start_end' && !(firstFrameAsset?.url && lastFrameAsset?.url)) {
        setNotice({ tone: 'error', message: '当前模式需要同时提供首帧和尾帧图片' });
        setSaving(false);
        return;
      }
      if (effectiveGenerationMode === 'reference_subjects' && !attachments.some((item) => item.asset_type === 'image')) {
        setNotice({ tone: 'error', message: '主体参考模式至少需要 1 张参考图' });
        setSaving(false);
        return;
      }
      if (effectiveGenerationMode === 'multiframe') {
        const segmentImages = attachments.filter((item) => item.asset_type === 'image' && item.role === 'reference_image');
        if (!firstFrameAsset?.url || segmentImages.length < 2) {
          setNotice({ tone: 'error', message: '智能多帧模式需要 1 张起始图和至少 2 张关键帧图' });
          setSaving(false);
          return;
        }
      }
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
        generation_mode: effectiveGenerationMode,
        reference_mode: effectiveReferenceMode,
        ratio: videoSelection.nextRatio || undefined,
        resolution: videoSelection.nextResolution || undefined,
        duration: videoSelection.nextDuration ? Number(videoSelection.nextDuration) : undefined,
        with_audio: currentVideoCapabilities.supportsGenerateAudioToggle
          ? videoSelection.nextWithAudio
          : undefined,
        off_peak: currentVideoCapabilities.supportsOffPeak ? false : undefined,
        watermark: currentVideoCapabilities.supportsWatermarkToggle ? false : undefined,
        first_frame_url: firstFrameAsset?.url || undefined,
        last_frame_url: lastFrameAsset?.url || undefined,
        reference_video_url: referenceVideoAsset?.url || undefined,
        reference_audio_url: referenceAudioAsset?.url || undefined,
        first_frame_asset_id: firstFrameAsset?.assetId || undefined,
        last_frame_asset_id: lastFrameAsset?.assetId || undefined,
        reference_video_asset_id: referenceVideoAsset?.assetId || undefined,
        reference_audio_asset_id: referenceAudioAsset?.assetId || undefined,
        reference_image_asset_ids: referenceImageAssetIds,
        multiframe_segments: effectiveGenerationMode === 'multiframe'
          ? attachments
            .filter((item) => item.asset_type === 'image' && item.role === 'reference_image')
            .map((item) => ({
              key_image: item.url,
              prompt: videoPrompt.trim(),
              duration: videoSelection.nextDuration ? Number(videoSelection.nextDuration) : undefined,
            }))
          : undefined,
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

    if (!selectedAudioVoice?.voiceId) {
      setNotice({ tone: 'error', message: '请先选择一个音色' });
      return;
    }

    if (selectedAudioVoice.isCustom) {
      setNotice({ tone: 'error', message: '自定义音色已保存，但当前尚未接通真实克隆配音，请切换系统音色后生成' });
      return;
    }

    try {
      setSaving(true);
      const created = await apiGenerateCreationAudio({
        text: audioText.trim(),
        model: (audioModel || currentAudioModel?.value) || undefined,
        voice_id: selectedAudioVoice.voiceId,
        speed: Number(audioSpeed || 1),
        emotion: audioEmotion || undefined,
        language_boost: selectedAudioVoice.languageBoost || undefined,
        project_id: selectedProjectId || undefined,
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
    const remoteId = resolveMediaRemoteId(item, activeTab);

    try {
      if (activeTab === 'image') {
        if (remoteId) {
          await apiDeleteCreationImage(remoteId);
        }
      } else if (activeTab === 'video') {
        if (remoteId) {
          await apiDeleteCreationVideo(remoteId);
        }
      } else {
        if (remoteId) {
          await apiDeleteCreationAudio(remoteId);
        }
      }

      removeMediaItemLocally(item, activeTab);
      if (remoteId) {
        await refreshCreativeAssetsOnly();
      }
      setNotice({ tone: 'success', message: remoteId ? '删除成功' : '异常卡片已从当前列表移除' });
    } catch (error) {
      if (error?.status === 404) {
        removeMediaItemLocally(item, activeTab);
        try {
          await refreshCreativeAssetsOnly();
        } catch {
          // Keep the card removed locally if the refresh fails too.
        }
        setNotice({ tone: 'success', message: '对应资源已不存在，已从当前列表移除' });
        return;
      }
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
    const selectedItems = currentList.filter((item) => selectedIds.has(item.id));
    if (!selectedItems.length) {
      setNotice({ tone: 'error', message: '请先选择至少一项素材' });
      return;
    }

    const ids = selectedItems
      .map((item) => resolveMediaRemoteId(item, activeTab))
      .filter(Boolean);

    try {
      if (activeTab === 'image') {
        if (action === 'delete') {
          if (ids.length) {
            await apiBatchDeleteCreationImages(ids);
          }
          selectedItems.forEach((item) => removeMediaItemLocally(item, 'image'));
        } else {
          await apiBatchDownloadCreationImages(ids);
        }
      } else if (activeTab === 'video') {
        if (action === 'delete') {
          if (ids.length) {
            await apiBatchDeleteCreationVideos(ids);
          }
          selectedItems.forEach((item) => removeMediaItemLocally(item, 'video'));
        } else {
          await apiBatchDownloadCreationVideos(ids);
        }
      } else if (action === 'delete') {
        if (ids.length) {
          await apiBatchDeleteCreationAudios(ids);
        }
        selectedItems.forEach((item) => removeMediaItemLocally(item, 'audio'));
      } else {
        await apiBatchDownloadCreationAudios(ids);
      }

      if (action === 'delete') {
        if (ids.length) {
          await refreshCreativeAssetsOnly();
        }
      } else {
        await refreshCreativeAssetsOnly();
      }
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

  async function handleExtractPreviewFrame(position) {
    if (previewType !== 'video' || !previewItem) return;
    if (!previewItem.assetId) {
      setNotice({ tone: 'error', message: '当前视频缺少可提帧的资产信息' });
      return;
    }

    const label = position === 'last' ? '尾帧' : '首帧';
    try {
      setPreviewBusy(true);
      const extractedImage = await apiExtractCreationVideoFrame(previewItem, position);
      const [nextImages] = await Promise.all([
        apiGetCreationImages(),
        refreshCreativeAssetsOnly(),
      ]);
      setImages(nextImages);
      const previewTarget = nextImages.find((item) => item.id === extractedImage?.id) || extractedImage;
      setActiveTab('image');
      openPreview(previewTarget, 'image');
      setNotice({ tone: 'success', message: `已提取${label}，已加入创作图片` });
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || `提取${label}失败` });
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
    if ((!imageModel || !imageModels.some((model) => model.value === imageModel)) && currentImageModel.value) {
      setImageModel(currentImageModel.value);
    }
  }, [currentImageModel, imageModel, imageModels]);

  useEffect(() => {
    if (!currentImageModel) return;
    if (!imageSelection.changed) return;
    syncImageSelection(imageSelection);
  }, [currentImageModel, imageSelection]);

  useEffect(() => {
    if (!currentVideoModel) return;
    if ((!videoModel || !videoModels.some((model) => model.value === videoModel)) && currentVideoModel.value) {
      setVideoModel(currentVideoModel.value);
    }
  }, [currentVideoModel, videoModel, videoModels]);

  useEffect(() => {
    if (!currentAudioModel) return;
    if ((!audioModel || !audioModels.some((model) => model.value === audioModel)) && currentAudioModel.value) {
      setAudioModel(currentAudioModel.value);
    }
  }, [currentAudioModel, audioModel, audioModels]);

  useEffect(() => {
    if (!currentVideoModel) return;
    if (!videoSelection.changed) return;
    syncVideoSelection(videoSelection);
  }, [currentVideoModel, videoSelection]);

  useEffect(() => {
    const sanitized = sanitizeVideoAssetPool(videoAssetPool, currentVideoCapabilities, videoSelection.nextGenerationMode || videoGenerationMode);
    if (!sanitized.changed) return;
    syncLegacyVideoBindings(sanitized.items);
    setVideoAssetPool(sanitized.items);
    const validAssetIds = new Set(
      sanitized.items
        .map((item) => item.assetId || item.id || '')
        .filter(Boolean),
    );
    setVideoMentions((prev) => prev.filter((item) => validAssetIds.has(item.assetId || item.asset_id || '')));
  }, [currentVideoCapabilities, videoAssetPool, videoSelection.nextGenerationMode, videoGenerationMode]);

  useEffect(() => {
    const imageRoleValues = getSupportedVideoRoleValues('image', currentVideoCapabilities, videoSelection.nextGenerationMode || videoGenerationMode);
    if (!imageRoleValues.includes('first_frame')) {
      setFirstFrame(null);
    }
    if (!imageRoleValues.includes('last_frame')) {
      setLastFrame(null);
    }
    if (!getSupportedVideoRoleValues('video', currentVideoCapabilities, videoSelection.nextGenerationMode || videoGenerationMode).includes('reference_video')) {
      setReferenceVideo(null);
    }
    if (!getSupportedVideoRoleValues('audio', currentVideoCapabilities, videoSelection.nextGenerationMode || videoGenerationMode).includes('reference_audio')) {
      setReferenceAudio(null);
    }
  }, [currentVideoCapabilities, videoSelection.nextGenerationMode, videoGenerationMode]);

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
                videoGenerationMode={videoSelection.nextGenerationMode || videoGenerationMode}
                setVideoGenerationMode={setVideoGenerationMode}
                videoGenerationModeOptions={videoGenerationModeOptions}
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
                videoCapabilitySummary={videoCapabilitySummary}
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
                audioModel={audioModel}
                setAudioModel={setAudioModel}
                audioModels={audioModels}
                selectedVoice={selectedAudioVoice}
                voices={audioVoices}
                customVoices={customAudioVoices}
                voicesLoading={audioVoicesLoading}
                onFetchVoices={fetchAudioVoices}
                onSelectVoice={handleSelectAudioVoice}
                onToggleVoiceFavorite={handleToggleAudioVoiceFavorite}
                onCreateCustomVoice={handleCreateCustomAudioVoice}
                onUpdateCustomVoice={handleUpdateCustomAudioVoice}
                onRemoveCustomVoice={handleRemoveCustomAudioVoice}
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
        onExtractFirstFrame={previewType === 'video' ? () => handleExtractPreviewFrame('first') : undefined}
        onExtractLastFrame={previewType === 'video' ? () => handleExtractPreviewFrame('last') : undefined}
        onToggleFavorite={previewType === 'image' || previewType === 'video' ? handlePreviewFavorite : undefined}
        onDelete={previewType === 'image' || previewType === 'video' ? handlePreviewDelete : undefined}
      />
    </>
  );
}

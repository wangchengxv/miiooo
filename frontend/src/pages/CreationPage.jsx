import { useEffect, useMemo, useState } from 'react';
import AssetPickerModal from '../components/AssetPickerModal';
import {
  AudioPromptBar,
  ImagePromptBar,
  VideoPromptBar,
} from '../components/creation/CreationPromptBars';
import {
  BatchToolbar,
  EmptyState,
  MediaCard,
  NoticeBar,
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
  apiDeleteCreationAudio,
  apiDeleteCreationImage,
  apiDeleteCreationVideo,
  apiDownloadCreationAudio,
  apiDownloadCreationImage,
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
  apiUploadCreationImage,
} from '../api/creation';
import {
  apiDownloadByUrl,
  apiGetCreativeAssets,
  apiGetProjectAssets,
} from '../api/assets';

export default function CreationPage({ projects = [] }) {
  const [activeTab, setActiveTab] = useState('image');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const [imageModels, setImageModels] = useState([]);
  const [videoModels, setVideoModels] = useState([]);
  const [voices, setVoices] = useState([]);

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projectAssets, setProjectAssets] = useState({});
  const [creativeAssets, setCreativeAssets] = useState({ images: [], videos: [], dubbing: [] });
  const [pickerState, setPickerState] = useState({ open: false, accept: 'image', mode: '' });

  const [previewItem, setPreviewItem] = useState(null);
  const [previewType, setPreviewType] = useState('image');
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
  const [videoResolution, setVideoResolution] = useState('720p');
  const [videoDuration, setVideoDuration] = useState('5');
  const [videoReferenceMode, setVideoReferenceMode] = useState('full');
  const [videoWithAudio, setVideoWithAudio] = useState(false);
  const [firstFrame, setFirstFrame] = useState(null);
  const [lastFrame, setLastFrame] = useState(null);
  const [referenceVideo, setReferenceVideo] = useState(null);
  const [referenceAudio, setReferenceAudio] = useState(null);

  const [audioText, setAudioText] = useState('');
  const [audioVoiceId, setAudioVoiceId] = useState('');
  const [audioSpeed, setAudioSpeed] = useState('1');
  const [audioEmotion, setAudioEmotion] = useState('warm');

  const currentList = activeTab === 'image' ? images : activeTab === 'video' ? videos : audios;
  const selectedProjectAssetsMap = useMemo(
    () => (selectedProjectId ? { [selectedProjectId]: projectAssets } : {}),
    [selectedProjectId, projectAssets],
  );
  const assetPickerProjects = useMemo(
    () => (selectedProjectId ? projects.filter((project) => project.id === selectedProjectId) : []),
    [projects, selectedProjectId],
  );
  const selectedProjectName = useMemo(
    () => (selectedProjectId === '' ? '未关联' : projects.find((project) => project.id === selectedProjectId)?.name || ''),
    [projects, selectedProjectId],
  );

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
    if (!selectedProjectId) {
      setProjectAssets({});
      return;
    }

    let cancelled = false;

    apiGetProjectAssets(selectedProjectId)
      .then((result) => {
        if (!cancelled) setProjectAssets(result || {});
      })
      .catch((error) => {
        if (!cancelled) {
          setProjectAssets({});
          setNotice({ tone: 'error', message: error?.message || '项目资产加载失败' });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProjectId]);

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
          if (nextProjectAssets) setProjectAssets(nextProjectAssets);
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
      if (projectResult) setProjectAssets(projectResult);
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '刷新失败，请稍后再试' });
    } finally {
      setRefreshing(false);
    }
  }

  async function refreshCreativeAssetsOnly() {
    setCreativeAssets(await apiGetCreativeAssets());
  }

  async function handleLocalReferenceUpload(file, setter) {
    try {
      setSaving(true);
      const uploadedUrl = await apiUploadCreationImage(file);
      setter({
        id: `${uploadedUrl}-${Date.now()}`,
        url: uploadedUrl,
        previewUrl: uploadedUrl,
        name: file.name,
      });
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '参考图上传失败' });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateImage() {
    if (!imagePrompt.trim()) {
      setNotice({ tone: 'error', message: '请输入图片提示词后再开始生成' });
      return;
    }

    try {
      setSaving(true);
      const task = await apiGenerateCreationImage({
        prompt: imagePrompt.trim(),
        model: imageModel || undefined,
        aspect_ratio: imageRatio || undefined,
        resolution: imageResolution || undefined,
        count: Number(imageCount || 1),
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

    try {
      setSaving(true);
      const task = await apiGenerateCreationVideo({
        prompt: videoPrompt.trim(),
        model: videoModel || undefined,
        ratio: videoRatio || undefined,
        resolution: videoResolution || undefined,
        duration: videoDuration === 'auto' ? undefined : Number(videoDuration || 5),
        with_audio: videoWithAudio,
        first_frame_url: firstFrame?.url || undefined,
        last_frame_url: lastFrame?.url || undefined,
        reference_video_url: referenceVideo?.url || undefined,
        reference_audio_url: referenceAudio?.url || undefined,
      });
      setActiveVideoTasks((prev) => [task, ...prev]);
      setNotice({ tone: 'info', message: '视频任务已提交，正在轮询生成结果' });
      setVideoPrompt('');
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
      } else if (activeTab === 'video') {
        const nextLiked = !item.liked;
        await apiToggleCreationVideoFavorite(item.id, nextLiked);
        setVideos((prev) => prev.map((current) => (
          current.id === item.id ? { ...current, liked: nextLiked } : current
        )));
      } else {
        const nextFavorite = !item.favorite;
        await apiToggleCreationAudioFavorite(item.id, nextFavorite);
        setAudios((prev) => prev.map((current) => (
          current.id === item.id ? { ...current, favorite: nextFavorite } : current
        )));
      }
      await refreshCreativeAssetsOnly();
    } catch (error) {
      setNotice({ tone: 'error', message: error?.message || '收藏操作失败' });
    }
  }

  async function handleDownloadItem(item) {
    try {
      if (activeTab === 'image') {
        await apiDownloadCreationImage(item.id, `${item.name || 'creation-image'}.png`);
      } else if (activeTab === 'video') {
        await apiDownloadByUrl(item.url, `${item.name || 'creation-video'}.mp4`);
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
          const downloads = videos.filter((video) => selectedIds.has(video.id));
          for (const item of downloads) {
            // eslint-disable-next-line no-await-in-loop
            await apiDownloadByUrl(item.url, `${item.name || 'creation-video'}.mp4`);
          }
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
      url: picked.url,
      thumbnailUrl: picked.thumbnailUrl || picked.url,
      previewUrl: picked.thumbnailUrl || picked.url,
      name: picked.name,
      type: picked.type,
    }));

    if (pickerState.mode === 'image-reference') {
      setImageReferences((prev) => [...prev, ...normalizedAssets]);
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
  }

  function handleTabChange(tab) {
    setActiveTab(tab);
    resetBatchState();
  }

  return (
    <>
      <style>{'@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }'}</style>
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

          {notice ? <NoticeBar tone={notice.tone} message={notice.message} /> : null}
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
                imageModel={imageModel}
                setImageModel={setImageModel}
                imageModels={imageModels}
                imageRatio={imageRatio}
                setImageRatio={setImageRatio}
                imageResolution={imageResolution}
                setImageResolution={setImageResolution}
                imageCount={imageCount}
                setImageCount={setImageCount}
                imageReferences={imageReferences}
                onRemoveReference={(id) => setImageReferences((prev) => prev.filter((item) => item.id !== id))}
                onLocalUpload={(file) => handleLocalReferenceUpload(file, (item) => setImageReferences((prev) => [...prev, item]))}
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
                videoModel={videoModel}
                setVideoModel={setVideoModel}
                videoModels={videoModels}
                videoRatio={videoRatio}
                setVideoRatio={setVideoRatio}
                videoResolution={videoResolution}
                setVideoResolution={setVideoResolution}
                videoDuration={videoDuration}
                setVideoDuration={setVideoDuration}
                videoReferenceMode={videoReferenceMode}
                setVideoReferenceMode={setVideoReferenceMode}
                videoWithAudio={videoWithAudio}
                setVideoWithAudio={setVideoWithAudio}
                firstFrame={firstFrame}
                setFirstFrame={setFirstFrame}
                lastFrame={lastFrame}
                setLastFrame={setLastFrame}
                referenceVideo={referenceVideo}
                setReferenceVideo={setReferenceVideo}
                referenceAudio={referenceAudio}
                setReferenceAudio={setReferenceAudio}
                onLocalFirstFrameUpload={(file) => handleLocalReferenceUpload(file, setFirstFrame)}
                onLocalLastFrameUpload={(file) => handleLocalReferenceUpload(file, setLastFrame)}
                onOpenPicker={openPicker}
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
        projectAssetsMap={selectedProjectAssetsMap}
        creativeAssets={creativeAssets}
      />

      <PreviewModal item={previewItem} type={previewType} onClose={() => setPreviewItem(null)} />
    </>
  );
}

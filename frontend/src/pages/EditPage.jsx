import { useCallback, useEffect, useMemo, useState } from 'react';
import FloatingToast from '../components/FloatingToast';
import EditEmptyState from '../components/edit/EditEmptyState';
import EditPreviewPanel from '../components/edit/EditPreviewPanel';
import TimelinePanel from '../components/edit/TimelinePanel';
import MaterialLibraryPanel from '../components/edit/MaterialLibraryPanel';
import RenderResultPanel from '../components/edit/RenderResultPanel';
import { apiGetProjectAssets } from '../api/assets';
import { apiGetShots } from '../api/storyboard';
import {
  apiCreateComposition,
  apiGetCompositions,
  apiGetProjectAudioClips,
  apiGetProjectVideoClips,
  apiRenderComposition,
  apiUpdateComposition,
} from '../api/composition';
import {
  DEFAULT_SUBTITLE_STYLE,
  appendAudioMaterial,
  appendVisualMaterial,
  buildAutoTimeline,
  buildMaterialLibrary,
  flattenProjectAssetGroups,
  hydrateTimeline,
  mergeTimelineWithSubtitleEntries,
  moveTimelineVisual,
  recalculateTimeline,
  removeTimelineVisual,
  serializeCompositionPayload,
  updateSubtitleText,
} from '../lib/composition';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

function createSubtitleDraft(visualItem, text = '') {
  return {
    id: `subtitle-${visualItem.id}-${Date.now()}`,
    track: 'subtitle',
    type: 'subtitle',
    clip_id: `subtitle-${visualItem.id}`,
    source_kind: visualItem.source_kind || 'storyboard',
    source_id: visualItem.source_id || visualItem.clip_id,
    linked_visual_id: visualItem.id,
    start: visualItem.start || 0,
    duration: visualItem.duration || 4,
    label: `字幕 · ${visualItem.label || '片段'}`,
    text,
    shot_number: visualItem.shot_number ?? null,
  };
}

export default function EditPage({ projectId, projectName }) {
  const [loading, setLoading] = useState(true);
  const [savePending, setSavePending] = useState(false);
  const [renderPending, setRenderPending] = useState(false);
  const [error, setError] = useState('');
  const [floatingToasts, setFloatingToasts] = useState([]);

  const [storyboards, setStoryboards] = useState([]);
  const [projectAssets, setProjectAssets] = useState([]);
  const [audioClips, setAudioClips] = useState([]);
  const [videoClips, setVideoClips] = useState([]);

  const [compositionId, setCompositionId] = useState('');
  const [compositionName, setCompositionName] = useState('');
  const [resolution, setResolution] = useState('1080p');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [compositionStatus, setCompositionStatus] = useState('draft');
  const [outputUrl, setOutputUrl] = useState('');
  const [subtitleStyle, setSubtitleStyle] = useState(DEFAULT_SUBTITLE_STYLE);
  const [timeline, setTimeline] = useState([]);
  const [selectedVisualId, setSelectedVisualId] = useState('');

  const pushToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setFloatingToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setFloatingToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2400);
  }, []);

  const loadEditorData = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError('');

    try {
      const [shots, groupedAssets, audios, videos, compositions] = await Promise.all([
        apiGetShots(projectId),
        apiGetProjectAssets(projectId),
        apiGetProjectAudioClips(projectId),
        apiGetProjectVideoClips(projectId),
        apiGetCompositions(projectId),
      ]);

      const flattenedAssets = flattenProjectAssetGroups(groupedAssets);
      const latestComposition = Array.isArray(compositions) && compositions.length > 0 ? compositions[0] : null;
      const context = {
        storyboards: shots,
        audioClips: audios,
        videoClips: videos,
      };
      const baseTimeline = latestComposition
        ? hydrateTimeline(latestComposition.timeline, context)
        : buildAutoTimeline({
            storyboards: shots,
            audioClips: audios,
            videoClips: videos,
          });
      const mergedTimeline = latestComposition
        ? mergeTimelineWithSubtitleEntries(baseTimeline, latestComposition.subtitleStyle, context)
        : baseTimeline;

      setStoryboards(shots);
      setProjectAssets(flattenedAssets);
      setAudioClips(audios);
      setVideoClips(videos);
      setCompositionId(latestComposition?.id || '');
      setCompositionName(latestComposition?.name || `${projectName || '未命名项目'} 成片`);
      setResolution(latestComposition?.resolution || '1080p');
      setAspectRatio(latestComposition?.aspectRatio || '16:9');
      setCompositionStatus(latestComposition?.status || 'draft');
      setOutputUrl(latestComposition?.outputUrl || '');
      setSubtitleStyle({
        ...DEFAULT_SUBTITLE_STYLE,
        ...(latestComposition?.subtitleStyle && typeof latestComposition.subtitleStyle === 'object'
          ? latestComposition.subtitleStyle
          : {}),
      });
      setTimeline(mergedTimeline);
      const firstVisual = mergedTimeline.find((item) => item.track === 'visual');
      setSelectedVisualId(firstVisual?.id || '');
    } catch (loadError) {
      console.error('加载剪辑页失败', loadError);
      setError(loadError?.message || '加载剪辑页失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, [projectId, projectName]);

  useEffect(() => {
    loadEditorData();
  }, [loadEditorData]);

  useEffect(() => {
    if (!projectId || !compositionId || compositionStatus !== 'rendering') {
      return undefined;
    }

    const timer = window.setInterval(async () => {
      try {
        const compositions = await apiGetCompositions(projectId);
        const matched = compositions.find((item) => item.id === compositionId);
        if (!matched) return;

        setCompositionStatus(matched.status || 'draft');
        setOutputUrl(matched.outputUrl || '');
        if (matched.status === 'completed') {
          pushToast('成片导出完成，已回写到资产库', 'success');
        }
        if (matched.status === 'failed') {
          pushToast('成片导出失败，请检查时间线素材是否完整', 'error');
        }
      } catch (pollError) {
        console.error('轮询成片状态失败', pollError);
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [compositionId, compositionStatus, projectId, pushToast]);

  useEffect(() => {
    const visualIds = new Set(timeline.filter((item) => item.track === 'visual').map((item) => item.id));
    if (!selectedVisualId || !visualIds.has(selectedVisualId)) {
      const firstVisual = timeline.find((item) => item.track === 'visual');
      setSelectedVisualId(firstVisual?.id || '');
    }
  }, [selectedVisualId, timeline]);

  const visuals = useMemo(
    () => timeline.filter((item) => item.track === 'visual'),
    [timeline]
  );

  const subtitleMap = useMemo(() => {
    const map = new Map();
    timeline
      .filter((item) => item.track === 'subtitle' && item.linked_visual_id)
      .forEach((item) => {
        map.set(item.linked_visual_id, item);
      });
    return map;
  }, [timeline]);

  const audioCountMap = useMemo(() => {
    const map = new Map();
    timeline
      .filter((item) => item.track === 'audio' && item.linked_visual_id)
      .forEach((item) => {
        map.set(item.linked_visual_id, (map.get(item.linked_visual_id) || 0) + 1);
      });
    return map;
  }, [timeline]);

  const selectedVisual = useMemo(
    () => visuals.find((item) => item.id === selectedVisualId) || visuals[0] || null,
    [selectedVisualId, visuals]
  );

  const selectedSubtitle = useMemo(
    () => (selectedVisual ? subtitleMap.get(selectedVisual.id) || null : null),
    [selectedVisual, subtitleMap]
  );

  const materialLibrary = useMemo(
    () => buildMaterialLibrary({ storyboards, audioClips, videoClips, projectAssets }),
    [storyboards, audioClips, videoClips, projectAssets]
  );

  const handleSubtitleChange = useCallback((subtitleId, value) => {
    if (!selectedVisual) return;

    setTimeline((prev) => {
      if (subtitleId) {
        return updateSubtitleText(prev, subtitleId, value);
      }

      return recalculateTimeline([
        ...prev,
        createSubtitleDraft(selectedVisual, value),
      ]);
    });
  }, [selectedVisual]);

  const handleSave = useCallback(async ({ silent = false } = {}) => {
    if (!projectId) return null;
    if (!visuals.length) {
      if (!silent) pushToast('至少需要一条视觉轨才能保存成片', 'error');
      return null;
    }

    setSavePending(true);
    setError('');

    try {
      const payload = serializeCompositionPayload({
        timeline,
        name: compositionName,
        resolution,
        aspectRatio,
        subtitleStyle,
      });

      const saved = compositionId
        ? await apiUpdateComposition(projectId, compositionId, payload)
        : await apiCreateComposition(projectId, payload);

      if (!saved) {
        throw new Error('保存成片失败');
      }

      setCompositionId(saved.id);
      setCompositionName(saved.name);
      setResolution(saved.resolution);
      setAspectRatio(saved.aspectRatio);
      setCompositionStatus(saved.status || 'draft');
      setOutputUrl(saved.outputUrl || '');
      setSubtitleStyle({
        ...DEFAULT_SUBTITLE_STYLE,
        ...(saved.subtitleStyle && typeof saved.subtitleStyle === 'object' ? saved.subtitleStyle : {}),
      });

      if (!silent) {
        pushToast('成片草稿已保存', 'success');
      }
      return saved;
    } catch (saveError) {
      console.error('保存成片失败', saveError);
      setError(saveError?.message || '保存成片失败，请稍后重试');
      if (!silent) {
        pushToast(saveError?.message || '保存成片失败', 'error');
      }
      return null;
    } finally {
      setSavePending(false);
    }
  }, [
    projectId,
    visuals.length,
    timeline,
    compositionName,
    resolution,
    aspectRatio,
    subtitleStyle,
    compositionId,
    pushToast,
  ]);

  const handleRender = useCallback(async () => {
    if (!projectId) return;
    setRenderPending(true);
    setError('');

    try {
      const saved = await handleSave({ silent: true });
      if (!saved?.id) {
        throw new Error('请先完成草稿保存');
      }

      const rendered = await apiRenderComposition(projectId, saved.id);
      if (!rendered) {
        throw new Error('导出成片失败');
      }

      setCompositionId(rendered.id);
      setCompositionStatus(rendered.status || 'rendering');
      setOutputUrl(rendered.outputUrl || '');
      pushToast('已提交后端渲染，请稍后查看结果', 'info');
    } catch (renderError) {
      console.error('导出成片失败', renderError);
      setError(renderError?.message || '导出成片失败，请稍后重试');
      pushToast(renderError?.message || '导出成片失败', 'error');
    } finally {
      setRenderPending(false);
    }
  }, [handleSave, projectId, pushToast]);

  if (loading) {
    return (
      <div
        style={{
          flex: '1 1 0%',
          overflow: 'auto',
          padding: '0px 24px 24px 0px',
          height: '100%',
          boxSizing: 'border-box',
        }}
      >
        <div className="flex min-h-full items-center justify-center rounded-[16px] border border-white-8 bg-neutral-200">
          <p className="text-font-size-14 text-text-secondary" style={{ fontFamily: FONT }}>
            正在加载剪辑工作区...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        flex: '1 1 0%',
        overflow: 'auto',
        padding: '0px 24px 24px 0px',
        height: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div className="flex min-h-full flex-col rounded-[16px] border border-white-8 bg-neutral-200 p-[16px]">
        <div className="mb-[16px] flex flex-wrap items-start justify-between gap-[12px]">
          <div>
            <h2 className="text-font-size-16 text-text-primary" style={{ fontFamily: FONT }}>
              剪辑成片
            </h2>
            <p className="mt-[4px] text-font-size-12 text-text-secondary" style={{ fontFamily: FONT }}>
              参考 `frontendcankao` 的项目级轻剪辑器迁移，当前版本优先打通自动时间线、保存草稿与导出闭环。
            </p>
          </div>
          <div className="rounded-medium border border-white-8 bg-white-5 px-[12px] py-[6px] text-[12px] leading-[16px] text-text-secondary" style={{ fontFamily: FONT }}>
            分镜 {storyboards.length} · 项目素材 {projectAssets.length}
          </div>
        </div>

        {error && (
          <div className="mb-[16px] rounded-[12px] border border-red-alpha-20 bg-red-alpha-10 px-[12px] py-[10px] text-font-size-14 text-text-danger" style={{ fontFamily: FONT }}>
            {error}
          </div>
        )}

        {!visuals.length ? (
          <EditEmptyState />
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-[16px] xl:grid-cols-[1.15fr_1fr]">
            <div className="grid min-h-0 grid-cols-1 gap-[16px]">
              <div className="min-h-[0]">
                <EditPreviewPanel
                  currentVisual={selectedVisual}
                  currentSubtitle={selectedSubtitle}
                  compositionStatus={renderPending ? 'rendering' : compositionStatus}
                  projectName={projectName}
                />
              </div>
              <div className="min-h-[320px]">
                <TimelinePanel
                  visuals={visuals}
                  currentVisualId={selectedVisual?.id || ''}
                  subtitleMap={subtitleMap}
                  audioCountMap={audioCountMap}
                  onMove={(visualId, direction) => {
                    setTimeline((prev) => moveTimelineVisual(prev, visualId, direction));
                  }}
                  onRemove={(visualId) => {
                    setTimeline((prev) => removeTimelineVisual(prev, visualId));
                  }}
                  onSelect={setSelectedVisualId}
                  onSubtitleChange={handleSubtitleChange}
                />
              </div>
            </div>

            <div className="grid min-h-0 grid-cols-1 gap-[16px]">
              <div className="min-h-[280px]">
                <MaterialLibraryPanel
                  visualMaterials={materialLibrary.visualMaterials}
                  audioMaterials={materialLibrary.audioMaterials}
                  onAddVisual={(material) => {
                    setTimeline((prev) => appendVisualMaterial(prev, material));
                    pushToast('已加入视觉素材到时间线', 'success');
                  }}
                  onAddAudio={(material) => {
                    setTimeline((prev) => appendAudioMaterial(prev, material));
                    pushToast('已加入音频素材到时间线', 'success');
                  }}
                />
              </div>
              <div className="min-h-[260px]">
                <RenderResultPanel
                  compositionName={compositionName}
                  resolution={resolution}
                  aspectRatio={aspectRatio}
                  status={renderPending ? 'rendering' : compositionStatus}
                  outputUrl={outputUrl}
                  savePending={savePending}
                  renderPending={renderPending}
                  disabled={!visuals.length}
                  onNameChange={setCompositionName}
                  onResolutionChange={setResolution}
                  onAspectRatioChange={setAspectRatio}
                  onSave={() => handleSave()}
                  onRender={handleRender}
                  onOpenOutput={() => {
                    if (outputUrl) {
                      window.open(outputUrl, '_blank', 'noopener,noreferrer');
                    }
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <FloatingToast toasts={floatingToasts} />
    </div>
  );
}

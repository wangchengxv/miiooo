import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import ScriptPage from './ScriptPage';
import { apiGetProjectOverview, apiUpdateProject } from '../api/project';

// ─────────────────────────────────────────────────────────────────────────────

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

// ── Stat card ──────────────────────────────────────────────────────────────

function StatCard({ label, count, images = [], onClick }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const isClickable = !!onClick;
  const hasImages = images.length > 0;
  const gridImages = images.slice(0, 9);

  return (
    <div
      onMouseEnter={() => isClickable && setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => isClickable && setPressed(true)}
      onMouseUp={() => isClickable && setPressed(false)}
      onClick={onClick}
      style={{
        height: '200px',
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        borderRadius: '8px',
        padding: '16px',
        position: 'relative',
        background: pressed ? '#252525' : hovered ? '#222222' : '#1D1E1E',
        border: `1px solid ${hovered ? '#FFFFFF26' : '#FFFFFF14'}`,
        cursor: isClickable ? 'pointer' : 'default',
        transition: 'background 0.15s, border-color 0.15s',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* header inside card */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, position: 'relative', zIndex: 1 }}>
        <span style={{ fontFamily: FONT_MEDIUM, fontSize: '14px', lineHeight: '100%', color: '#FFFFFF' }}>{label}</span>
        <span style={{ fontFamily: FONT, fontSize: '13px', lineHeight: '16px', color: '#FFFFFF99' }}>{count ?? 0} 个</span>
      </div>
      {/* content area */}
      {hasImages ? (
        <div style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gridTemplateRows: 'repeat(3, 1fr)',
          gap: '4px',
          minHeight: 0,
        }}>
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} style={{ borderRadius: '4px', overflow: 'hidden', background: '#FFFFFF08' }}>
              {gridImages[i] && (
                <img src={gridImages[i]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              )}
            </div>
          ))}
        </div>
      ) : (
        <div style={{
          flex: 1,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: '8px',
        }}>
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="4" y="4" width="24" height="24" rx="4" stroke="#FFFFFF26" strokeWidth="1.5" />
            <circle cx="12" cy="13" r="2.5" stroke="#FFFFFF26" strokeWidth="1.5" />
            <path d="M4 22L10 16L14 20L20 13L28 22" stroke="#FFFFFF26" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF33' }}>暂无素材</span>
        </div>
      )}
      {isClickable && hovered && (
        <div style={{
          position: 'absolute', bottom: '10px', right: '10px',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: '20px', height: '20px', borderRadius: '9999px',
          background: '#FFFFFF14', zIndex: 1,
        }}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M4 12L12 4M12 4H6M12 4V10" stroke="#FFFFFF99" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
    </div>
  );
}

// ── Episode grid ───────────────────────────────────────────────────────────

const EPISODE_STATUS = {
  edited:    { bg: '#003422', border: '#52BF9266', color: '#52BF92', label: '已剪辑定稿' },
  generated: { bg: '#06252C', border: '#2DC3E166', color: '#2DC3E1', label: '已生成视频，待剪辑' },
  pending:   { bg: '#FFFFFF08', border: '#FFFFFF14', color: '#FFFFFF99', label: '未生成视频' },
};

function EpisodeCard({ index, status = 'pending', onClick }) {
  const [hovered, setHovered] = useState(false);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const s = EPISODE_STATUS[status];
  const label = String(index + 1).padStart(2, '0');
  const isClickable = typeof onClick === 'function';

  const handleMouseEnter = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltipPos({ x: rect.left + rect.width / 2, y: rect.top - 8 });
    setHovered(true);
  }, []);

  return (
    <div style={{ position: 'relative' }}>
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => setHovered(false)}
        onClick={onClick}
        style={{
          width: '100%',
          height: '32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '5px',
          background: s.bg,
          border: `1px solid ${s.border}`,
          cursor: isClickable ? 'pointer' : 'default',
          transition: 'opacity 0.12s',
          opacity: hovered ? 0.8 : 1,
        }}
      >
        <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '100%', color: s.color }}>{label}</span>
      </div>
      {hovered && (
        <div style={{
          position: 'fixed',
          left: tooltipPos.x,
          top: tooltipPos.y,
          transform: 'translate(-50%, -100%)',
          background: '#2A2A2A',
          border: '1px solid #FFFFFF14',
          borderRadius: '6px',
          padding: '6px 10px',
          pointerEvents: 'none',
          zIndex: 9999,
          whiteSpace: 'nowrap',
        }}>
          <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF99' }}>
            第{index + 1}集 · {s.label}
          </span>
        </div>
      )}
    </div>
  );
}

function EpisodeGrid({ episodes = [], statuses = {}, onEpisodeClick }) {
  const total = episodes.length;
  const isEmpty = total === 0;

  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      borderRadius: '8px',
      padding: '16px',
      background: '#1D1E1E',
      border: '1px solid #FFFFFF14',
      height: '200px',
      boxSizing: 'border-box',
    }}>
      {/* header inside card */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <span style={{ fontFamily: FONT_MEDIUM, fontSize: '14px', lineHeight: '100%', color: '#FFFFFF' }}>剧集结构</span>
        {!isEmpty && <span style={{ fontFamily: FONT, fontSize: '13px', lineHeight: '16px', color: '#FFFFFF99' }}>共 {total} 集</span>}
      </div>
      {isEmpty ? (
        <div style={{
          flex: 1,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: '8px',
        }}>
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="4" y="6" width="24" height="20" rx="3" stroke="#FFFFFF26" strokeWidth="1.5" />
            <path d="M4 12H28" stroke="#FFFFFF26" strokeWidth="1.5" />
            <path d="M11 6V12" stroke="#FFFFFF26" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M21 6V12" stroke="#FFFFFF26" strokeWidth="1.5" strokeLinecap="round" />
            <rect x="8" y="16" width="4" height="3" rx="1" fill="#FFFFFF26" />
            <rect x="14" y="16" width="4" height="3" rx="1" fill="#FFFFFF26" />
            <rect x="20" y="16" width="4" height="3" rx="1" fill="#FFFFFF26" />
          </svg>
          <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF33' }}>暂无剧集</span>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(32px, 1fr))',
          gap: '6px',
          overflowY: 'auto',
          alignContent: 'flex-start',
          flex: 1,
          paddingRight: '2px',
        }}>
          {episodes.map((episode, i) => (
            <EpisodeCard
              key={episode?.id || episode?.episodeId || i}
              index={i}
              status={statuses[i] ?? 'pending'}
              onClick={onEpisodeClick ? () => onEpisodeClick(episode, i) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Text input ─────────────────────────────────────────────────────────────

function TextInput({ value, onChange, placeholder, maxLength }) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        height: '36px',
        width: '100%',
        borderRadius: '8px',
        paddingLeft: '12px',
        paddingRight: '6px',
        background: focused ? '#252525' : hovered ? '#222222' : '#1D1E1E',
        border: `1px solid ${focused ? '#FFFFFF33' : '#FFFFFF14'}`,
        outline: focused ? '1px solid #2DC3E180' : '1px solid #00000080',
        boxSizing: 'border-box',
        transition: 'background 0.2s, border-color 0.2s, outline 0.2s',
      }}
    >
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="placeholder:text-[#FFFFFF66]"
        style={{
          flex: 1,
          minWidth: 0,
          background: 'transparent',
          border: 'none',
          outline: 'none',
          fontFamily: FONT,
          fontSize: '14px',
          lineHeight: '18px',
          color: '#FFFFFF',
        }}
      />
      {maxLength !== undefined && (
        <span
          style={{
            fontFamily: FONT,
            fontSize: '14px',
            lineHeight: '18px',
            color: '#FFFFFF66',
            flexShrink: 0,
            whiteSpace: 'nowrap',
          }}
        >
          {value.length}/{maxLength}
        </span>
      )}
    </div>
  );
}

// ── Textarea ───────────────────────────────────────────────────────────────

function TextArea({ value, onChange, placeholder }) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);

  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        height: '72px',
        width: '100%',
        borderRadius: '8px',
        padding: '9px 12px',
        background: focused ? '#252525' : hovered ? '#222222' : '#1D1E1E',
        border: `1px solid ${focused ? '#FFFFFF33' : '#FFFFFF14'}`,
        outline: focused ? '1px solid #2DC3E180' : '1px solid #00000080',
        fontFamily: FONT,
        fontSize: '14px',
        lineHeight: '18px',
        color: value ? '#FFFFFF' : '#FFFFFF66',
        resize: 'none',
        boxSizing: 'border-box',
        transition: 'background 0.2s, border-color 0.2s, outline 0.2s',
      }}
    />
  );
}

// ── Cover upload ───────────────────────────────────────────────────────────

function CoverUpload({ coverUrl, onUpload }) {
  const [hovered, setHovered] = useState(false);
  const fileInputRef = useRef(null);

  const handleChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onUpload(file);
    e.target.value = '';
  };

  return (
    <div
      onClick={() => fileInputRef.current?.click()}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '200px',
        borderRadius: '8px',
        gap: '8px',
        alignSelf: 'stretch',
        flexShrink: 0,
        background: coverUrl ? 'transparent' : '#1D1E1E',
        border: coverUrl ? 'none' : `1.5px dashed ${hovered ? '#FFFFFF33' : '#FFFFFF1A'}`,
        cursor: 'pointer',
        overflow: 'hidden',
        position: 'relative',
        transition: 'border-color 0.2s',
      }}
    >
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleChange} />
      {coverUrl ? (
        <>
          <img src={coverUrl} alt="项目封面" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          {hovered && (
            <div style={{
              position: 'absolute', inset: 0,
              background: 'rgba(0,0,0,0.5)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexDirection: 'column', gap: '8px',
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
                <rect x="3" y="3" width="18" height="18" rx="3" stroke="#FFFFFF99" strokeWidth="1.5" />
                <circle cx="8.5" cy="8.5" r="1.5" stroke="#FFFFFF99" strokeWidth="1.5" />
                <path d="M3 15l5-5 4 4 3-3 6 6" stroke="#FFFFFF99" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span style={{ fontFamily: FONT, fontSize: '13px', lineHeight: '18px', color: '#FFFFFF99' }}>点击更换封面</span>
            </div>
          )}
        </>
      ) : (
        <>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
            <rect x="3" y="3" width="18" height="18" rx="3" stroke={hovered ? '#FFFFFF66' : '#FFFFFF33'} strokeWidth="1.5" style={{ transition: 'stroke 0.2s' }} />
            <circle cx="8.5" cy="8.5" r="1.5" stroke={hovered ? '#FFFFFF66' : '#FFFFFF33'} strokeWidth="1.5" style={{ transition: 'stroke 0.2s' }} />
            <path d="M3 15l5-5 4 4 3-3 6 6" stroke={hovered ? '#FFFFFF66' : '#FFFFFF33'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'stroke 0.2s' }} />
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
            <span style={{ fontFamily: FONT, fontSize: '13px', lineHeight: '18px', color: hovered ? '#FFFFFF99' : '#FFFFFF66', transition: 'color 0.2s' }}>点击上传封面图片</span>
            <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: '#FFFFFF33' }}>支持 JPG、PNG，建议尺寸 16:9</span>
          </div>
        </>
      )}
    </div>
  );
}

// ── Project name heading (editable inline) ─────────────────────────────────

function ProjectNameHeading({ value, onChange }) {
  const [editing, setEditing] = useState(false);
  const [hovered, setHovered] = useState(false);
  const inputRef = useRef(null);

  const startEdit = () => {
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 0);
  };

  const stopEdit = () => setEditing(false);

  return editing ? (
    <input
      ref={inputRef}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={stopEdit}
      onKeyDown={(e) => { if (e.key === 'Enter') stopEdit(); }}
      style={{
        fontFamily: FONT_MEDIUM,
        fontWeight: 500,
        fontSize: '20px',
        lineHeight: '24px',
        color: '#FFFFFF',
        background: 'transparent',
        border: 'none',
        outline: 'none',
        borderBottom: '1px solid #FFFFFF33',
        padding: '0 2px',
        minWidth: '120px',
      }}
      autoFocus
    />
  ) : (
    <div
      style={{
        fontFamily: FONT_MEDIUM,
        fontWeight: 500,
        fontSize: '20px',
        lineHeight: '24px',
        color: '#FFFFFF',
        cursor: 'text',
        borderBottom: hovered ? '1px solid #FFFFFF33' : '1px solid transparent',
        padding: '0 2px',
        transition: 'border-color 0.15s',
      }}
      onClick={startEdit}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {value || '项目名称'}
    </div>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────

const OVERVIEW_STATUS_TO_PAGE_STATUS = {
  no_storyboard: 'pending',
  no_image: 'pending',
  in_progress: 'pending',
  images_ready: 'pending',
  videos_ready: 'generated',
}

export default function GlobalSettings({ projectName = '这里是项目名称', projectId, project, onBack, onProjectChange, activeStep, onStepChange, onGoToSubject, onGoToStoryboard, onEpisodesChange, chars = [], scenes = [], props = [], episodes = [], selectedEpisodeId, onSelectedEpisodeIdChange, scriptPhase, onScriptPhaseChange, scriptHasStarted, onScriptHasStartedChange, scriptStreamingIndex, onScriptStreamingIndexChange, episodeStatuses = {}, onOverviewChange }) {
  const [name, setName] = useState(project?.name || projectName);
  const [description, setDescription] = useState(project?.desc || '');
  const [coverUrl, setCoverUrl] = useState(project?.coverUrl || project?.cover || '');
  const [pendingCoverFile, setPendingCoverFile] = useState(null);
  const [overview, setOverview] = useState(null);
  const [saving, setSaving] = useState(false);
  const saveTimerRef = useRef(null);
  const latestSavedRef = useRef({
    name: project?.name || projectName,
    description: project?.desc || '',
    coverUrl: project?.coverUrl || project?.cover || '',
  });

  useEffect(() => {
    const nextName = project?.name || projectName
    const nextDescription = project?.desc || ''
    const nextCoverUrl = project?.coverUrl || project?.cover || ''

    setName(nextName)
    setDescription(nextDescription)
    setCoverUrl(nextCoverUrl)
    setPendingCoverFile(null)
    latestSavedRef.current = {
      name: nextName,
      description: nextDescription,
      coverUrl: nextCoverUrl,
    }
  }, [project?.id, project?.name, project?.desc, project?.coverUrl, project?.cover, projectName])

  useEffect(() => {
    if (!projectId) return undefined

    let cancelled = false
    apiGetProjectOverview(projectId)
      .then((data) => {
        if (!cancelled) {
          setOverview(data)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error('加载项目概况失败', error)
          setOverview(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [projectId])

  useEffect(() => {
    if (!projectId) return undefined

    const nextPayload = {
      name: name.trim(),
      description,
      coverUrl,
      coverFile: pendingCoverFile,
    }

    const prevPayload = latestSavedRef.current
    if (
      nextPayload.name === prevPayload.name &&
      nextPayload.description === prevPayload.description &&
      nextPayload.coverUrl === prevPayload.coverUrl
    ) {
      return undefined
    }

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current)
    }

    saveTimerRef.current = window.setTimeout(async () => {
      try {
        setSaving(true)
        const updatedProject = await apiUpdateProject(projectId, nextPayload)
        setPendingCoverFile(null)
        latestSavedRef.current = {
          name: updatedProject.name || '',
          description: updatedProject.desc || '',
          coverUrl: updatedProject.coverUrl || '',
        }
        onProjectChange?.(updatedProject)
      } catch (error) {
        console.error('自动保存项目信息失败', error)
      } finally {
        setSaving(false)
      }
    }, 500)

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current)
      }
    }
  }, [projectId, name, description, coverUrl, pendingCoverFile, onProjectChange])

  const assetCounts = overview?.assetCounts || {}
  const characterCount = chars.length || assetCounts.character || 0
  const sceneCount = scenes.length || assetCounts.scene || 0
  const propCount = props.length || assetCounts.prop || 0
  const overviewEpisodes = overview?.episodeProgress || []
  const displayEpisodes = episodes.length ? episodes : overviewEpisodes
  const mergedEpisodeStatuses = useMemo(() => {
    if (episodes.length) return episodeStatuses

    const nextStatuses = {}
    overviewEpisodes.forEach((episode, index) => {
      nextStatuses[index] = OVERVIEW_STATUS_TO_PAGE_STATUS[episode.status] || 'pending'
    })
    return nextStatuses
  }, [episodes.length, episodeStatuses, overviewEpisodes])
  const overviewSummary = useMemo(() => ({
    characterCount,
    sceneCount,
    propCount,
    episodeCount: displayEpisodes.length,
    videoCount: assetCounts.video || 0,
  }), [characterCount, sceneCount, propCount, displayEpisodes.length, assetCounts.video])

  const ratioLabel = project?.ratio || project?.aspectRatio || '16:9'
  const styleLabel = project?.styleLabel || project?.style || project?.visualStyle || '未设置'

  useEffect(() => {
    onOverviewChange?.(overviewSummary)
  }, [onOverviewChange, overviewSummary])

  if (activeStep === 'script') {
    return (
      <div
        style={{
          flex: '1 1 0%',
          overflow: 'hidden',
          padding: '0px 24px 24px 0px',
          height: '100%',
          minHeight: 0,
          boxSizing: 'border-box',
          display: 'flex',
        }}
      >
        <ScriptPage
          projectId={projectId}
          onGoToSubject={onGoToSubject}
          episodes={episodes}
          onEpisodesChange={onEpisodesChange}
          selectedEpisodeId={selectedEpisodeId}
          onSelectedEpisodeIdChange={onSelectedEpisodeIdChange}
          phase={scriptPhase}
          onPhaseChange={onScriptPhaseChange}
          hasStarted={scriptHasStarted}
          onHasStartedChange={onScriptHasStartedChange}
          streamingIndex={scriptStreamingIndex}
          onStreamingIndexChange={onScriptStreamingIndexChange}
        />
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
      <div
        style={{
          borderRadius: '16px',
          padding: '16px 24px',
          background: '#161616',
          border: '1px solid #FFFFFF14',
          minHeight: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
        }}
      >
        {/* Header row: project name + search */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', alignSelf: 'stretch' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
            <svg
              width="24" height="24" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"
              style={{ flexShrink: 0, rotate: '90deg', transformOrigin: '50% 50%', cursor: 'pointer' }}
              onClick={onBack}
            >
              <path d="M12 6L8 10L4 6" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <ProjectNameHeading value={name} onChange={setName} />
          </div>
          <span style={{ fontFamily: FONT, fontSize: '12px', lineHeight: '16px', color: saving ? '#2DC3E1' : '#FFFFFF66' }}>
            {saving ? '正在保存...' : '自动保存'}
          </span>
        </div>

        {/* Asset overview */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '16px', alignSelf: 'stretch' }}>
          <span style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF' }}>资产概况</span>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '20px', alignSelf: 'stretch' }}>
            {[
              { label: '角色', tab: 'char', count: characterCount, items: chars },
              { label: '场景', tab: 'scene', count: sceneCount, items: scenes },
              { label: '道具', tab: 'prop', count: propCount, items: props },
            ].map(({ label, tab, count, items }) => (
              <StatCard
                key={label}
                label={label}
                count={count}
                images={items.map((it) => it.imageUrl).filter(Boolean)}
                onClick={count > 0 && tab ? () => onGoToSubject?.(tab) : undefined}
              />
            ))}
            <EpisodeGrid
              episodes={displayEpisodes}
              statuses={mergedEpisodeStatuses}
              onEpisodeClick={displayEpisodes.length > 0 ? (episode) => onGoToStoryboard?.(episode) : undefined}
            />
          </div>
        </div>

        {/* Project info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', alignSelf: 'stretch' }}>
          <span style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF' }}>项目信息</span>
          {/* Row 1: 项目名称 + 画面比例 */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '20px', width: '50%' }}>
            {/* 项目名称 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
              <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>项目名称</span>
              <TextInput value={name} onChange={setName} placeholder="输入项目名称" maxLength={50} />
            </div>
            {/* 画面比例 — 只读展示 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
              <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>画面比例</span>
              <div style={{ display: 'flex', gap: '24px', alignItems: 'center', height: '36px', flexShrink: 0 }}>
                {/* 16:9 selected */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <div style={{ borderRadius: '9999px', flexShrink: 0, background: ratioLabel === '16:9' ? '#2DC3E133' : '#090909', border: '1px solid #FFFFFF1A', outline: '1px solid #00000080', width: '16px', height: '16px' }} />
                      {ratioLabel === '16:9' && (
                        <div style={{ borderRadius: '9999px', position: 'absolute', left: '50%', top: '50%', background: '#0A0A0A', width: '6px', height: '6px', translate: '-50% -50%' }} />
                      )}
                    </div>
                    <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: ratioLabel === '16:9' ? '#FFFFFF' : '#FFFFFF66' }}>16:9</span>
                    <div style={{ marginLeft: 'auto', width: '28px', height: '18px', borderRadius: '3px', flexShrink: 0, borderWidth: '1.5px', borderStyle: 'solid', borderColor: '#FFFFFF33' }} />
                  </div>
                </div>
                {/* 9:16 unselected */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ borderRadius: '9999px', flexShrink: 0, background: ratioLabel === '9:16' ? '#2DC3E133' : '#090909', border: '1px solid transparent', outline: '1px solid #00000080', width: '16px', height: '16px', position: 'relative' }}>
                    {ratioLabel === '9:16' && (
                      <div style={{ borderRadius: '9999px', position: 'absolute', left: '50%', top: '50%', background: '#0A0A0A', width: '6px', height: '6px', translate: '-50% -50%' }} />
                    )}
                  </div>
                  <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: ratioLabel === '9:16' ? '#FFFFFF' : '#FFFFFF66' }}>9:16</span>
                  <div style={{ marginLeft: 'auto', width: '18px', height: '28px', borderRadius: '3px', flexShrink: 0, borderWidth: '1.5px', borderStyle: 'solid', borderColor: '#FFFFFF33' }} />
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: 项目描述 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '50%' }}>
            <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>项目描述</span>
            <TextArea value={description} onChange={setDescription} placeholder="简单描述一下这个项目…" />
          </div>

          {/* Row 3: 视觉风格 + 项目封面 */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '20px', width: '50%' }}>
            {/* 视觉风格 — 只读展示 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
              <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>视觉风格</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', flex: 1 }}>
                  <div style={{ height: '200px', borderRadius: '6px', overflow: 'hidden', alignSelf: 'stretch', position: 'relative', flexShrink: 0, background: '#2A2A2A' }}>
                    <div
                      style={{
                        position: 'absolute', left: 0, right: 0, bottom: -1,
                        paddingTop: '18px', paddingBottom: '12px', paddingLeft: '16px', paddingRight: '16px',
                        display: 'flex', alignItems: 'flex-end', gap: '4px', justifyContent: 'space-between',
                        borderRadius: '0 0 6px 6px',
                        backgroundImage: 'linear-gradient(in oklab 180deg, oklab(0% 0 0 / 0%) 0%, oklab(0% 0 0 / 60%) 100%)',
                      }}
                    >
                      <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '16px', color: '#FFFFFF' }}>{styleLabel}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            {/* 项目封面 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
              <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF99' }}>项目封面</span>
              <CoverUpload
                coverUrl={coverUrl}
                onUpload={(file) => {
                  const previewUrl = URL.createObjectURL(file)
                  setPendingCoverFile(file)
                  setCoverUrl(previewUrl)
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

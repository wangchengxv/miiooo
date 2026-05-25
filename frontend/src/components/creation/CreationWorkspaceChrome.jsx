import { useEffect, useRef } from 'react';
import {
  FONT,
  FONT_MEDIUM,
  TAB_OPTIONS,
  IconAudio,
  IconBatch,
  IconImage,
  IconPlay,
  IconRefresh,
  IconSpark,
  IconVideo,
  formatDateTime,
  getMediaCountLabel,
} from './CreationShared';

export function WorkspaceTabBar({
  activeTab,
  onChange,
  currentList,
  batchMode,
  onEnterBatch,
  onRefresh,
  refreshing,
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 24px',
        height: '58px',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
        {TAB_OPTIONS.map((tab) => {
          const isActive = tab.key === activeTab;
          const color = isActive ? '#FFFFFF' : '#FFFFFF80';
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onChange(tab.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                height: '100%',
                padding: 0,
                border: 'none',
                borderBottom: isActive ? '2px solid #FFFFFF' : '2px solid transparent',
                background: 'transparent',
                cursor: 'pointer',
                color,
                fontFamily: isActive ? FONT_MEDIUM : FONT,
                fontWeight: isActive ? 500 : 400,
                fontSize: '14px',
                lineHeight: '18px',
              }}
            >
              {tab.key === 'image' ? <IconImage color={color} /> : null}
              {tab.key === 'video' ? <IconVideo color={color} /> : null}
              {tab.key === 'audio' ? <IconAudio color={color} /> : null}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {!batchMode ? (
          <HeaderActionButton onClick={onEnterBatch} disabled={!currentList.length}>
            <IconBatch />
            <span>批量操作</span>
          </HeaderActionButton>
        ) : null}
        <HeaderActionButton onClick={onRefresh} disabled={refreshing}>
          <IconRefresh color={refreshing ? '#FFFFFF40' : '#FFFFFF99'} />
          <span>{refreshing ? '刷新中' : '刷新'}</span>
        </HeaderActionButton>
      </div>
    </div>
  );
}

function HeaderActionButton({ children, onClick, disabled = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        height: '30px',
        padding: '0 12px',
        borderRadius: '999px',
        border: '1px solid rgba(255,255,255,0.08)',
        backgroundColor: disabled ? '#151515' : '#1A1A1A',
        color: disabled ? '#FFFFFF40' : '#FFFFFF99',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        fontFamily: FONT,
        fontSize: '12px',
        lineHeight: '16px',
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {children}
    </button>
  );
}

export function NoticeBar({ tone = 'info', message }) {
  const color = tone === 'error' ? '#F75F5F' : tone === 'success' ? '#7AE5B9' : '#2DC3E1';
  return (
    <div
      style={{
        margin: '16px 24px 0 24px',
        padding: '10px 12px',
        borderRadius: '12px',
        border: `1px solid ${color}33`,
        backgroundColor: `${color}12`,
        color,
        fontFamily: FONT,
        fontSize: '13px',
        lineHeight: '18px',
      }}
    >
      {message}
    </div>
  );
}

export function BatchToolbar({
  activeTab,
  selectedCount,
  onDownload,
  onDelete,
  onCancel,
}) {
  return (
    <div
      style={{
        margin: '16px 24px 0 24px',
        padding: '12px 14px',
        borderRadius: '14px',
        backgroundColor: '#131313',
        border: '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <IconBatch color="#FFFFFFCC" />
        <span
          style={{
            fontFamily: FONT_MEDIUM,
            fontWeight: 500,
            fontSize: '13px',
            lineHeight: '18px',
            color: '#FFFFFFCC',
          }}
        >
          已选择 {selectedCount} 项{activeTab === 'image' ? '图片' : activeTab === 'video' ? '视频' : '配音'}
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <GhostButton onClick={onDownload} disabled={!selectedCount}>批量下载</GhostButton>
        <GhostButton onClick={onDelete} disabled={!selectedCount} danger>批量删除</GhostButton>
        <GhostButton onClick={onCancel}>退出批量</GhostButton>
      </div>
    </div>
  );
}

export function GhostButton({ children, onClick, danger = false, disabled = false, compact = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        height: compact ? '28px' : '34px',
        padding: compact ? '0 10px' : '0 14px',
        borderRadius: compact ? '999px' : '10px',
        border: '1px solid rgba(255,255,255,0.08)',
        backgroundColor: '#1A1A1A',
        color: danger ? '#F75F5F' : disabled ? '#FFFFFF40' : '#FFFFFFCC',
        fontFamily: FONT,
        fontSize: compact ? '12px' : '13px',
        lineHeight: '16px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </button>
  );
}

export function SummaryRow({ activeTab, currentList, selectedProjectName, taskCount }) {
  return (
    <div
      style={{
        margin: '20px 24px 0 24px',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: '16px',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span
          style={{
            fontFamily: FONT_MEDIUM,
            fontWeight: 500,
            fontSize: '18px',
            lineHeight: '22px',
            color: '#FFFFFF',
          }}
        >
          {activeTab === 'image' ? '图片创作结果' : activeTab === 'video' ? '视频创作结果' : '配音创作结果'}
        </span>
        <span
          style={{
            fontFamily: FONT,
            fontSize: '13px',
            lineHeight: '18px',
            color: '#FFFFFF66',
          }}
        >
          {selectedProjectName ? `${selectedProjectName === '未关联' ? '当前未关联项目' : `关联项目：${selectedProjectName}`} · ` : ''}
          当前共 {getMediaCountLabel(activeTab, currentList)}
          {taskCount ? ` · ${taskCount} 个任务进行中` : ''}
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 12px',
          borderRadius: '999px',
          backgroundColor: '#131313',
          border: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <IconSpark color="#FFFFFF80" />
        <span
          style={{
            fontFamily: FONT,
            fontSize: '12px',
            lineHeight: '16px',
            color: '#FFFFFF80',
          }}
        >
          参考素材和生成结果保持真实后端同步
        </span>
      </div>
    </div>
  );
}

export function EmptyState({ activeTab, loading }) {
  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          minHeight: '260px',
          borderRadius: '18px',
          border: '1px solid rgba(255,255,255,0.06)',
          backgroundColor: '#111111',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '14px',
        }}
      >
        <div
          style={{
            width: '68px',
            height: '68px',
            borderRadius: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.06)',
          }}
        >
          {activeTab === 'image' ? <IconImage color="#FFFFFF40" /> : null}
          {activeTab === 'video' ? <IconVideo color="#FFFFFF40" /> : null}
          {activeTab === 'audio' ? <IconAudio color="#FFFFFF40" /> : null}
        </div>
        <span
          style={{
            fontFamily: FONT_MEDIUM,
            fontWeight: 500,
            fontSize: '15px',
            lineHeight: '20px',
            color: '#FFFFFFCC',
          }}
        >
          {loading ? '正在加载创作结果' : activeTab === 'image' ? '还没有图片结果' : activeTab === 'video' ? '还没有视频结果' : '还没有配音结果'}
        </span>
        <span
          style={{
            fontFamily: FONT,
            fontSize: '13px',
            lineHeight: '18px',
            color: '#FFFFFF4D',
          }}
        >
          {loading ? '请稍候，系统正在同步真实数据' : '从底部工作台输入提示词并开始生成'}
        </span>
      </div>
    </div>
  );
}

export function TaskCard({ task, type }) {
  return (
    <div
      style={{
        width: type === 'video' ? 'calc(50% - 8px)' : '196px',
        minWidth: type === 'video' ? '300px' : '196px',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.08)',
        backgroundColor: '#151515',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div
        style={{
          height: type === 'video' ? '170px' : '196px',
          borderRadius: '12px',
          background: 'linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.02))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#FFFFFF80',
        }}
      >
        {type === 'video' ? <IconVideo color="#FFFFFF66" /> : <IconImage color="#FFFFFF66" />}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span
          style={{
            fontFamily: FONT_MEDIUM,
            fontWeight: 500,
            fontSize: '13px',
            lineHeight: '18px',
            color: '#FFFFFFCC',
          }}
        >
          {type === 'video' ? '视频生成中' : '图片生成中'}
        </span>
        <div
          style={{
            height: '6px',
            borderRadius: '999px',
            backgroundColor: 'rgba(255,255,255,0.08)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${Math.max(4, Number(task.progress || 0))}%`,
              height: '100%',
              borderRadius: '999px',
              backgroundColor: '#2DC3E1',
            }}
          />
        </div>
        <span
          style={{
            fontFamily: FONT,
            fontSize: '12px',
            lineHeight: '16px',
            color: '#FFFFFF66',
          }}
        >
          {task.status} · {Number(task.progress || 0)}%
          {type === 'image' ? ` · ${task.completedCount || 0}/${task.totalCount || 0}` : ''}
        </span>
        {task.error ? (
          <span
            style={{
              fontFamily: FONT,
              fontSize: '12px',
              lineHeight: '16px',
              color: '#F75F5F',
            }}
          >
            {task.error}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function MediaCard({
  item,
  type,
  selected,
  batchMode,
  onToggleSelect,
  onToggleFavorite,
  onDelete,
  onDownload,
  onPreview,
}) {
  const previewUrl = item.thumbnailUrl || item.url;
  const metaText = type === 'audio'
    ? item.text || item.voiceName || ''
    : item.prompt || item.model || '';

  return (
    <div
      style={{
        width: type === 'video' ? 'calc(50% - 8px)' : type === 'audio' ? '100%' : '196px',
        minWidth: type === 'video' ? '300px' : type === 'audio' ? '100%' : '196px',
        borderRadius: '16px',
        overflow: 'hidden',
        backgroundColor: '#161616',
        border: selected ? '1px solid #2DC3E1' : '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        flexDirection: type === 'audio' ? 'row' : 'column',
      }}
    >
      <div
        style={{
          width: type === 'audio' ? '132px' : '100%',
          height: type === 'video' ? '170px' : type === 'audio' ? '132px' : '196px',
          position: 'relative',
          backgroundColor: '#111111',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {batchMode ? (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(item.id)}
            style={{ position: 'absolute', top: '10px', left: '10px', zIndex: 2 }}
          />
        ) : null}
        {type === 'audio' ? (
          <button
            type="button"
            onClick={() => onPreview(item)}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <IconPlay />
          </button>
        ) : previewUrl ? (
          <img
            src={previewUrl}
            alt=""
            onClick={() => onPreview(item)}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              cursor: 'pointer',
            }}
          />
        ) : (
          <span style={{ color: '#FFFFFF33', fontFamily: FONT, fontSize: '12px' }}>暂无预览</span>
        )}
      </div>

      <div
        style={{
          padding: '14px',
          display: 'flex',
          flex: 1,
          minWidth: 0,
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
          <span
            style={{
              fontFamily: FONT_MEDIUM,
              fontWeight: 500,
              fontSize: '14px',
              lineHeight: '18px',
              color: '#FFFFFF',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {item.name || '未命名素材'}
          </span>
          {metaText ? (
            <span
              style={{
                fontFamily: FONT,
                fontSize: '12px',
                lineHeight: '18px',
                color: '#FFFFFF66',
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: type === 'audio' ? 3 : 2,
                overflow: 'hidden',
              }}
            >
              {metaText}
            </span>
          ) : null}
          <span
            style={{
              fontFamily: FONT,
              fontSize: '11px',
              lineHeight: '14px',
              color: '#FFFFFF40',
            }}
          >
            {formatDateTime(item.createdAt)}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {!batchMode ? (
            <>
              <GhostButton compact onClick={() => onToggleFavorite(item)}>
                {item.liked || item.favorite ? '取消收藏' : '收藏'}
              </GhostButton>
              <GhostButton compact onClick={() => onDownload(item)}>下载</GhostButton>
              <GhostButton compact danger onClick={() => onDelete(item)}>删除</GhostButton>
            </>
          ) : (
            <GhostButton compact onClick={() => onToggleSelect(item.id)}>
              {selected ? '取消选中' : '选中'}
            </GhostButton>
          )}
        </div>
      </div>
    </div>
  );
}

export function PreviewModal({ item, type, onClose }) {
  const audioRef = useRef(null);

  useEffect(() => {
    if (!item || type !== 'audio') return undefined;
    const audio = audioRef.current;
    if (!audio) return undefined;
    audio.play().catch(() => {});
    return () => {
      audio.pause();
    };
  }, [item, type]);

  if (!item) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        backgroundColor: 'rgba(0,0,0,0.58)',
        backdropFilter: 'blur(14px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          width: type === 'audio' ? '480px' : '820px',
          maxWidth: '100%',
          borderRadius: '20px',
          backgroundColor: '#161616',
          border: '1px solid rgba(255,255,255,0.08)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '18px 24px',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
            <span
              style={{
                fontFamily: FONT_MEDIUM,
                fontWeight: 500,
                fontSize: '16px',
                lineHeight: '20px',
                color: '#FFFFFF',
              }}
            >
              结果预览
            </span>
            <span
              style={{
                fontFamily: FONT,
                fontSize: '12px',
                lineHeight: '16px',
                color: '#FFFFFF66',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: '560px',
              }}
            >
              {item.name}
            </span>
          </div>
          <GhostButton onClick={onClose}>关闭</GhostButton>
        </div>

        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {type === 'audio' ? (
            <>
              <audio ref={audioRef} controls src={item.url} style={{ width: '100%' }} />
              <div
                style={{
                  padding: '14px',
                  borderRadius: '14px',
                  backgroundColor: '#111111',
                  border: '1px solid rgba(255,255,255,0.06)',
                  fontFamily: FONT,
                  fontSize: '13px',
                  lineHeight: '20px',
                  color: '#FFFFFF99',
                }}
              >
                {item.text || item.voiceName || '暂无配音文案'}
              </div>
            </>
          ) : type === 'video' ? (
            <video
              src={item.url}
              controls
              style={{
                width: '100%',
                maxHeight: '540px',
                borderRadius: '16px',
                backgroundColor: '#0F0F0F',
              }}
            />
          ) : (
            <img
              src={item.url}
              alt=""
              style={{
                width: '100%',
                maxHeight: '600px',
                objectFit: 'contain',
                borderRadius: '16px',
                backgroundColor: '#0F0F0F',
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

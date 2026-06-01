import { useEffect, useRef } from 'react';
import { getPreviewImageUrl } from '../../api/assets';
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
        width: type === 'video' ? 'calc(50% - 12px)' : '196px',
        minWidth: type === 'video' ? '280px' : '196px',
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
  const previewUrl = getPreviewImageUrl(item, type);
  const metaText = type === 'audio'
    ? item.text || item.voiceName || ''
    : item.prompt || item.model || '';
  const handleCardActivate = () => {
    if (batchMode) {
      onToggleSelect(item.id);
      return;
    }
    onPreview(item);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleCardActivate}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleCardActivate();
        }
      }}
      style={{
        width: type === 'video' ? 'calc(50% - 12px)' : type === 'audio' ? '100%' : '196px',
        minWidth: type === 'video' ? '280px' : type === 'audio' ? '100%' : '196px',
        borderRadius: '16px',
        overflow: 'hidden',
        backgroundColor: '#161616',
        border: selected ? '1px solid #2DC3E1' : '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        flexDirection: type === 'audio' ? 'row' : 'column',
        cursor: 'pointer',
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
            onClick={(event) => event.stopPropagation()}
            onChange={() => onToggleSelect(item.id)}
            style={{ position: 'absolute', top: '10px', left: '10px', zIndex: 2 }}
          />
        ) : null}
        {type === 'audio' ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onPreview(item);
            }}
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
            onClick={(event) => {
              event.stopPropagation();
              onPreview(item);
            }}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              cursor: 'pointer',
            }}
          />
        ) : type === 'video' ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onPreview(item);
            }}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <IconVideo color="#FFFFFF40" />
          </button>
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
              <GhostButton compact onClick={(event) => {
                event.stopPropagation();
                onToggleFavorite(item);
              }}>
                {item.liked || item.favorite ? '取消收藏' : '收藏'}
              </GhostButton>
              <GhostButton compact onClick={(event) => {
                event.stopPropagation();
                onDownload(item);
              }}>下载</GhostButton>
              <GhostButton compact danger onClick={(event) => {
                event.stopPropagation();
                onDelete(item);
              }}>删除</GhostButton>
            </>
          ) : (
            <GhostButton compact onClick={(event) => {
              event.stopPropagation();
              onToggleSelect(item.id);
            }}>
              {selected ? '取消选中' : '选中'}
            </GhostButton>
          )}
        </div>
      </div>
    </div>
  );
}

function PreviewDetailRow({ label, value }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <span
        style={{
          fontFamily: FONT,
          fontSize: '11px',
          lineHeight: '16px',
          color: '#FFFFFF66',
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontFamily: FONT,
          fontSize: '14px',
          lineHeight: '20px',
          color: '#FFFFFFCC',
          wordBreak: 'break-word',
        }}
      >
        {value}
      </span>
    </div>
  );
}

function PreviewTextPanel({ label, value, action = null }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span
          style={{
            fontFamily: FONT,
            fontSize: '11px',
            lineHeight: '16px',
            color: '#FFFFFF66',
          }}
        >
          {label}
        </span>
        {action}
      </div>
      <div
        style={{
          borderRadius: '16px',
          border: '1px solid rgba(255,255,255,0.08)',
          backgroundColor: '#1A1A1A',
          padding: '12px',
          fontFamily: FONT,
          fontSize: '14px',
          lineHeight: '22px',
          color: '#FFFFFFCC',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {value || '未记录'}
      </div>
    </div>
  );
}

function PreviewAssetBindingList({ bindings = [] }) {
  if (!bindings.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <span
        style={{
          fontFamily: FONT,
          fontSize: '11px',
          lineHeight: '16px',
          color: '#FFFFFF66',
        }}
      >
        素材映射
      </span>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        {bindings.map((binding, index) => (
          <div
            key={`${binding.assetId || binding.url || binding.resolvedToken || 'binding'}-${index}`}
            style={{
              borderRadius: '16px',
              border: '1px solid rgba(255,255,255,0.08)',
              backgroundColor: '#1A1A1A',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  color: '#FFFFFF',
                  fontFamily: FONT_MEDIUM,
                  fontSize: '11px',
                  lineHeight: '16px',
                }}
              >
                {binding.resolvedToken || '未编号'}
              </span>
              <span
                style={{
                  color: '#FFFFFFCC',
                  fontFamily: FONT,
                  fontSize: '13px',
                  lineHeight: '18px',
                  wordBreak: 'break-word',
                }}
              >
                {binding.assetName || '未命名素材'}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              <PreviewDetailRow label="类型" value={binding.assetType || '未记录'} />
              <PreviewDetailRow label="角色" value={binding.role || '未记录'} />
              <PreviewDetailRow label="来源" value={binding.source || '未记录'} />
              <PreviewDetailRow label="资产ID" value={binding.assetId || '未记录'} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PreviewActionButton({ children, onClick, danger = false, disabled = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        height: '36px',
        borderRadius: '12px',
        border: danger ? '1px solid rgba(247,95,95,0.24)' : '1px solid rgba(255,255,255,0.08)',
        backgroundColor: danger ? 'rgba(247,95,95,0.14)' : '#1A1A1A',
        color: danger ? '#F75F5F' : disabled ? '#FFFFFF40' : '#FFFFFFCC',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        padding: '0 14px',
        fontFamily: FONT,
        fontSize: '13px',
        lineHeight: '18px',
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {children}
    </button>
  );
}

function IconModalDownload({ color = 'currentColor' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M2.333 9.333V11.667H11.667V9.333" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 2.333V8.75" stroke={color} strokeLinecap="round" />
      <path d="M4.667 6.417L7 8.75L9.333 6.417" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconModalStar({ filled = false }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M7 1.55L8.52 4.63L11.92 5.13L9.46 7.52L10.04 10.9L7 9.29L3.96 10.9L4.54 7.52L2.08 5.13L5.48 4.63L7 1.55Z"
        fill={filled ? '#F0B429' : 'none'}
        stroke={filled ? '#F0B429' : 'currentColor'}
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconModalTrash({ color = 'currentColor' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M2.667 3.333H11.333" stroke={color} strokeLinecap="round" />
      <path d="M4 3.333V11.333H10V3.333" stroke={color} strokeLinejoin="round" />
      <path d="M5.667 5.667V9.333M8.333 5.667V9.333" stroke={color} strokeLinecap="round" />
      <path d="M5.333 1.833H8.667L9.333 3.333H4.667L5.333 1.833Z" stroke={color} strokeLinejoin="round" />
    </svg>
  );
}

function IconModalCopy({ color = 'currentColor' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="4.333" y="2.333" width="6.667" height="8.333" rx="1.5" stroke={color} />
      <path d="M9.667 11.667H4C2.895 11.667 2 10.772 2 9.667V4.833" stroke={color} strokeLinecap="round" />
    </svg>
  );
}

function IconModalImage({ color = 'currentColor' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="1.75" y="2.333" width="10.5" height="9.333" rx="1.5" stroke={color} />
      <circle cx="4.958" cy="5.25" r="1.042" fill={color} />
      <path d="M12.25 9.625L9.441 7.048C9.172 6.801 8.753 6.804 8.487 7.054L6.929 8.516L5.52 7.2C5.254 6.951 4.838 6.949 4.57 7.195L1.75 9.771" stroke={color} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function resolveImageSourceLabel(item = {}) {
  if (item.shotId) return '分镜生成';
  if (item.projectId) return '项目关联创作';

  const sourceMap = {
    ai_generation: 'AI 生成',
    upload: '上传素材',
    imported: '导入素材',
    reference: '参考图生成',
  };

  return sourceMap[item.source] || item.source || '创作结果';
}

function resolveVideoReferenceModeLabel(value) {
  const mode = String(value || '').trim();
  if (!mode) return '未记录';

  const labelMap = {
    full: '全能参考（可选）',
    video_ref: '首尾帧',
    first_frame: '首帧参考',
    last_frame: '尾帧参考',
  };

  return labelMap[mode] || mode;
}

export function PreviewModal({
  item,
  type,
  busy = false,
  onClose,
  onDownload,
  onDelete,
  onToggleFavorite,
  onCopyPrompt,
  onExtractFirstFrame,
  onExtractLastFrame,
}) {
  const audioRef = useRef(null);
  const videoRef = useRef(null);

  useEffect(() => {
    if (!item || type !== 'audio') return undefined;
    const audio = audioRef.current;
    if (!audio) return undefined;
    audio.play().catch(() => {});
    return () => {
      audio.pause();
    };
  }, [item, type]);

  useEffect(() => {
    if (!item || type !== 'video') return undefined;
    const video = videoRef.current;
    if (!video) return undefined;
    video.play().catch(() => {});
    return () => {
      video.pause();
    };
  }, [item, type]);

  if (!item) return null;

  if (type === 'image') {
    const referenceImages = Array.isArray(item.referenceImages) ? item.referenceImages : [];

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
            width: '1180px',
            maxWidth: '100%',
            maxHeight: '88vh',
            borderRadius: '28px',
            backgroundColor: '#161616',
            border: '1px solid rgba(255,255,255,0.08)',
            overflow: 'hidden',
            display: 'flex',
            boxShadow: '0 24px 48px rgba(0,0,0,0.5)',
          }}
        >
          <div
            style={{
              flex: 1,
              minHeight: '520px',
              backgroundColor: '#111111',
              padding: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {item.url ? (
              <img
                src={item.url}
                alt={item.name || '创作图片'}
                style={{
                  maxWidth: '100%',
                  maxHeight: '78vh',
                  borderRadius: '20px',
                  objectFit: 'contain',
                }}
              />
            ) : (
              <IconImage color="#FFFFFF33" />
            )}
          </div>

          <div
            style={{
              width: '360px',
              maxWidth: '42%',
              borderLeft: '1px solid rgba(255,255,255,0.08)',
              backgroundColor: '#161616',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '16px 20px',
                borderBottom: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span
                  style={{
                    fontFamily: FONT_MEDIUM,
                    fontWeight: 500,
                    fontSize: '16px',
                    lineHeight: '20px',
                    color: '#FFFFFF',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.name || '未命名图片'}
                </span>
                <span
                  style={{
                    fontFamily: FONT,
                    fontSize: '12px',
                    lineHeight: '16px',
                    color: '#FFFFFF66',
                  }}
                >
                  {formatDateTime(item.createdAt) || '未记录时间'}
                </span>
              </div>
              <GhostButton compact onClick={onClose}>关闭</GhostButton>
            </div>

            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '18px',
              }}
            >
              <PreviewDetailRow label="分类" value={item.category || '未记录'} />
              <PreviewDetailRow label="模型" value={item.model || '未记录'} />
              <PreviewDetailRow label="分辨率" value={item.resolution || '未记录'} />
              <PreviewDetailRow label="比例" value={item.ratio || '未记录'} />
              <PreviewDetailRow label="来源" value={resolveImageSourceLabel(item)} />
              {item.sessionId ? <PreviewDetailRow label="会话 ID" value={item.sessionId} /> : null}
              {item.shotId ? <PreviewDetailRow label="镜头 ID" value={item.shotId} /> : null}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                  <span
                    style={{
                      fontFamily: FONT,
                      fontSize: '11px',
                      lineHeight: '16px',
                      color: '#FFFFFF66',
                    }}
                  >
                    提示词
                  </span>
                  {onCopyPrompt ? (
                    <button
                      type="button"
                      onClick={onCopyPrompt}
                      style={{
                        borderRadius: '999px',
                        border: '1px solid rgba(255,255,255,0.08)',
                        backgroundColor: 'transparent',
                        color: '#FFFFFF99',
                        height: '24px',
                        padding: '0 10px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer',
                        fontFamily: FONT,
                        fontSize: '11px',
                        lineHeight: '16px',
                      }}
                    >
                      <IconModalCopy />
                      复制
                    </button>
                  ) : null}
                </div>
                <div
                  style={{
                    borderRadius: '16px',
                    border: '1px solid rgba(255,255,255,0.08)',
                    backgroundColor: '#111111',
                    padding: '12px',
                    fontFamily: FONT,
                    fontSize: '14px',
                    lineHeight: '22px',
                    color: '#FFFFFFCC',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {item.prompt || '未记录提示词'}
                </div>
              </div>

              {referenceImages.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span
                    style={{
                      fontFamily: FONT,
                      fontSize: '11px',
                      lineHeight: '16px',
                      color: '#FFFFFF66',
                    }}
                  >
                    参考图
                  </span>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: '8px',
                    }}
                  >
                    {referenceImages.map((src, index) => (
                      <img
                        key={`${src}-${index}`}
                        src={src}
                        alt={`参考图 ${index + 1}`}
                        style={{
                          width: '100%',
                          aspectRatio: '1 / 1',
                          borderRadius: '12px',
                          objectFit: 'cover',
                          border: '1px solid rgba(255,255,255,0.08)',
                          backgroundColor: '#111111',
                        }}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div
              style={{
                padding: '16px 20px',
                borderTop: '1px solid rgba(255,255,255,0.08)',
                display: 'grid',
                gap: '8px',
              }}
            >
              {onDownload ? (
                <PreviewActionButton onClick={onDownload} disabled={busy}>
                  <IconModalDownload />
                  下载原图
                </PreviewActionButton>
              ) : null}
              {onToggleFavorite ? (
                <PreviewActionButton onClick={onToggleFavorite} disabled={busy}>
                  <IconModalStar filled={Boolean(item.liked)} />
                  {item.liked ? '取消收藏' : '收藏图片'}
                </PreviewActionButton>
              ) : null}
              {onDelete ? (
                <PreviewActionButton onClick={onDelete} danger disabled={busy}>
                  <IconModalTrash />
                  删除图片
                </PreviewActionButton>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (type === 'video') {
    const hasReferenceFrames = Boolean(item.firstFrameUrl || item.lastFrameUrl);
    const hasResolvedPrompt = item.promptResolved && item.promptResolved !== item.prompt;
    const assetBindings = Array.isArray(item.assetBindings) ? item.assetBindings : [];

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
            width: '1120px',
            maxWidth: '100%',
            height: '85vh',
            borderRadius: '24px',
            backgroundColor: '#161616',
            border: '1px solid rgba(255,255,255,0.08)',
            overflow: 'hidden',
            display: 'flex',
            boxShadow: '0 24px 48px rgba(0,0,0,0.5)',
          }}
        >
          <div
            style={{
              flex: 1,
              minWidth: 0,
              backgroundColor: '#111111',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '24px',
              }}
            >
              <video
                ref={videoRef}
                src={item.url}
                controls
                autoPlay
                muted
                loop
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                  borderRadius: '18px',
                  backgroundColor: '#0F0F0F',
                }}
              />
            </div>
          </div>

          <div
            style={{
              position: 'relative',
              width: '340px',
              borderLeft: '1px solid rgba(255,255,255,0.08)',
              backgroundColor: '#161616',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                position: 'absolute',
                right: '12px',
                top: '12px',
                width: '28px',
                height: '28px',
                border: 'none',
                borderRadius: '10px',
                backgroundColor: 'transparent',
                color: '#FFFFFF66',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M2.667 2.667L13.333 13.333" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M2.667 13.333L13.333 2.667" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '22px',
              }}
            >
              <div style={{ paddingRight: '28px' }}>
                <span
                  style={{
                    display: 'block',
                    fontFamily: FONT_MEDIUM,
                    fontWeight: 500,
                    fontSize: '14px',
                    lineHeight: '20px',
                    color: '#FFFFFF',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.name || '未命名视频'}
                </span>
              </div>

              <PreviewTextPanel
                label="资产描述"
                value={item.promptRaw || item.prompt || '未记录提示词'}
                action={onCopyPrompt ? (
                  <button
                    type="button"
                    onClick={onCopyPrompt}
                    style={{
                      borderRadius: '999px',
                      border: '1px solid rgba(255,255,255,0.08)',
                      backgroundColor: 'transparent',
                      padding: '4px 10px',
                      fontFamily: FONT,
                      fontSize: '11px',
                      lineHeight: '16px',
                      color: '#FFFFFF99',
                      cursor: 'pointer',
                    }}
                  >
                    复制
                  </button>
                ) : null}
              />

              {hasResolvedPrompt ? (
                <PreviewTextPanel
                  label="模型最终提示词"
                  value={item.promptResolved}
                />
              ) : null}

              <PreviewDetailRow label="资产类型" value="视频" />
              <PreviewDetailRow label="模型" value={item.model || '未记录'} />
              <PreviewDetailRow label="比例" value={item.ratio || '未记录'} />
              <PreviewDetailRow label="分辨率" value={item.resolution || '未记录'} />
              <PreviewDetailRow label="时长" value={item.duration ? `${item.duration}s` : '未记录'} />
              <PreviewDetailRow label="参考模式" value={resolveVideoReferenceModeLabel(item.referenceMode)} />
              <PreviewDetailRow label="创建时间" value={formatDateTime(item.createdAt) || '未记录'} />

              {assetBindings.length ? (
                <PreviewAssetBindingList bindings={assetBindings} />
              ) : null}

              {hasReferenceFrames ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span
                    style={{
                      fontFamily: FONT,
                      fontSize: '11px',
                      lineHeight: '16px',
                      color: '#FFFFFF66',
                    }}
                  >
                    参考帧
                  </span>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: '8px',
                    }}
                  >
                    {item.firstFrameUrl ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <img
                          src={item.firstFrameUrl}
                          alt="首帧"
                          style={{
                            width: '100%',
                            aspectRatio: '16 / 9',
                            borderRadius: '12px',
                            objectFit: 'cover',
                            border: '1px solid rgba(255,255,255,0.08)',
                            backgroundColor: '#111111',
                          }}
                        />
                        <span
                          style={{
                            fontFamily: FONT,
                            fontSize: '11px',
                            lineHeight: '16px',
                            color: '#FFFFFF66',
                          }}
                        >
                          首帧
                        </span>
                      </div>
                    ) : null}
                    {item.lastFrameUrl ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <img
                          src={item.lastFrameUrl}
                          alt="尾帧"
                          style={{
                            width: '100%',
                            aspectRatio: '16 / 9',
                            borderRadius: '12px',
                            objectFit: 'cover',
                            border: '1px solid rgba(255,255,255,0.08)',
                            backgroundColor: '#111111',
                          }}
                        />
                        <span
                          style={{
                            fontFamily: FONT,
                            fontSize: '11px',
                            lineHeight: '16px',
                            color: '#FFFFFF66',
                          }}
                        >
                          尾帧
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div
              style={{
                display: 'grid',
                gap: '8px',
                padding: '16px 20px',
                borderTop: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              {onCopyPrompt ? (
                <PreviewActionButton onClick={onCopyPrompt} disabled={busy}>
                  <IconModalCopy />
                  复制提示词
                </PreviewActionButton>
              ) : null}
              {onDownload ? (
                <PreviewActionButton onClick={onDownload} disabled={busy}>
                  <IconModalDownload />
                  下载视频
                </PreviewActionButton>
              ) : null}
              {onExtractFirstFrame ? (
                <PreviewActionButton onClick={onExtractFirstFrame} disabled={busy}>
                  <IconModalImage />
                  提取首帧
                </PreviewActionButton>
              ) : null}
              {onExtractLastFrame ? (
                <PreviewActionButton onClick={onExtractLastFrame} disabled={busy}>
                  <IconModalImage />
                  提取尾帧
                </PreviewActionButton>
              ) : null}
              {onToggleFavorite ? (
                <PreviewActionButton onClick={onToggleFavorite} disabled={busy}>
                  <IconModalStar filled={Boolean(item.liked)} />
                  {item.liked ? '取消收藏' : '收藏视频'}
                </PreviewActionButton>
              ) : null}
              {onDelete ? (
                <PreviewActionButton onClick={onDelete} danger disabled={busy}>
                  <IconModalTrash />
                  删除视频
                </PreviewActionButton>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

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
        </div>
      </div>
    </div>
  );
}

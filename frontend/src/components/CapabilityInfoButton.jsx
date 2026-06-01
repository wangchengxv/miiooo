import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
const TOOLTIP_GAP = 8;
const TOOLTIP_MAX_WIDTH = 360;
const VIEWPORT_PADDING = 12;

function normalizeLines(content) {
  if (Array.isArray(content)) {
    return content
      .map((item) => String(item || '').trim())
      .filter(Boolean);
  }
  if (typeof content === 'string') {
    return content
      .split(/[;\n]|；/g)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export default function CapabilityInfoButton({
  content,
  label = '查看模型说明',
  size = 16,
}) {
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const lines = useMemo(() => normalizeLines(content), [content]);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const centerX = rect.left + rect.width / 2;
    const tooltipWidth = Math.min(TOOLTIP_MAX_WIDTH, window.innerWidth - VIEWPORT_PADDING * 2);
    const left = Math.min(
      Math.max(centerX, VIEWPORT_PADDING + tooltipWidth / 2),
      window.innerWidth - VIEWPORT_PADDING - tooltipWidth / 2,
    );

    setPosition({
      left,
      top: rect.top - TOOLTIP_GAP,
      width: tooltipWidth,
    });
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [updatePosition, visible]);

  if (!lines.length) return null;

  return (
    <span
      ref={triggerRef}
      style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
    >
      <button
        type="button"
        aria-label={label}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.14)',
          backgroundColor: visible ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)',
          color: '#FFFFFF99',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          cursor: 'default',
          fontFamily: FONT,
          fontSize: size <= 14 ? '10px' : '11px',
          lineHeight: 1,
          boxSizing: 'border-box',
          transition: 'background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease',
        }}
      >
        ?
      </button>
      {visible && position
        ? createPortal(
          <div
            style={{
              position: 'fixed',
              left: `${position.left}px`,
              top: `${position.top}px`,
              transform: 'translate(-50%, -100%)',
              width: `${position.width}px`,
              maxWidth: `calc(100vw - ${VIEWPORT_PADDING * 2}px)`,
              pointerEvents: 'none',
              zIndex: 9999,
            }}
          >
            <div
              style={{
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.12)',
                backgroundColor: 'rgba(9,9,9,0.96)',
                boxShadow: '0 12px 32px rgba(0,0,0,0.42)',
                backdropFilter: 'blur(14px)',
                padding: '10px 12px',
              }}
            >
              {lines.map((line, index) => (
                <div
                  key={`${line}-${index}`}
                  style={{
                    fontFamily: FONT,
                    fontSize: '12px',
                    lineHeight: '18px',
                    color: 'rgba(255,255,255,0.86)',
                    whiteSpace: 'normal',
                    wordBreak: 'break-word',
                    marginTop: index === 0 ? 0 : '4px',
                  }}
                >
                  {line}
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )
        : null}
    </span>
  );
}

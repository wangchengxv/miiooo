import { createPortal } from 'react-dom';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

function CheckCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
      <circle cx="8" cy="8" r="7" stroke="#52BF92" strokeWidth="1.333" />
      <path d="M4.667 8L7 10.333L11.333 6" stroke="#52BF92" strokeWidth="1.333" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AlertCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
      <circle cx="8" cy="8" r="7" stroke="#D13A3B" strokeWidth="1.333" />
      <path d="M8 5v3.333" stroke="#D13A3B" strokeWidth="1.333" strokeLinecap="round" />
      <circle cx="8" cy="11" r="0.667" fill="#D13A3B" />
    </svg>
  );
}

function InfoCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
      <circle cx="8" cy="8" r="7" stroke="#2DC3E1" strokeWidth="1.333" />
      <path d="M8 7v3" stroke="#2DC3E1" strokeWidth="1.333" strokeLinecap="round" />
      <circle cx="8" cy="5" r="0.667" fill="#2DC3E1" />
    </svg>
  );
}

function getToastMeta(type) {
  if (type === 'success') {
    return {
      icon: <CheckCircleIcon />,
      textClassName: 'text-[#52BF92]',
    };
  }

  if (type === 'error') {
    return {
      icon: <AlertCircleIcon />,
      textClassName: 'text-[#D13A3B]',
    };
  }

  return {
    icon: <InfoCircleIcon />,
    textClassName: 'text-[#2DC3E1]',
  };
}

export default function FloatingToast({ toasts = [] }) {
  if (!toasts.length || typeof document === 'undefined') return null;

  return createPortal(
    <>
      <style>{'@keyframes toast-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }'}</style>
      <div className="pointer-events-none fixed left-1/2 top-[24px] z-[2000] flex -translate-x-1/2 flex-col items-center gap-[8px]">
        {toasts.map((toast) => {
          const meta = getToastMeta(toast.type);

          return (
            <div
              key={toast.id}
              className="flex items-center gap-[8px] rounded-lg px-[16px] py-[10px] text-sm/4.5"
              style={{
                background: '#1D1E1E',
                boxShadow: '0px 4px 16px rgba(0,0,0,0.6), inset 0px 0px 0px 1px rgba(255,255,255,0.08)',
                fontFamily: FONT,
                animation: 'toast-in 0.2s ease',
              }}
            >
              {meta.icon}
              <span className={meta.textClassName}>{toast.message}</span>
            </div>
          );
        })}
      </div>
    </>,
    document.body,
  );
}

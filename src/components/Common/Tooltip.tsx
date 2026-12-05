import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface TooltipProps {
  label: string;
  children: ReactNode;
  placement?: 'bottom' | 'right';
  pinned?: boolean;
}

export default function Tooltip({ label, children, placement = 'bottom', pinned = false }: TooltipProps) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const visible = pinned || hovered || focused;

  useLayoutEffect(() => {
    if (!visible) return;

    const place = () => {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      setPosition(placement === 'right'
        ? { left: rect.right + 8, top: rect.top + rect.height / 2 }
        : { left: Math.max(40, Math.min(innerWidth - 40, rect.left + rect.width / 2)), top: rect.bottom + 34 < innerHeight ? rect.bottom + 6 : rect.top - 30 });
    };

    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [placement, visible]);

  return <span ref={anchor} className="inline-flex"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
    {children}
    {visible && position && createPortal(<span role={pinned ? 'status' : 'tooltip'} className={`pointer-events-none fixed z-[11000] rounded bg-gray-800 px-2 py-1 text-xs text-white ${placement === 'right' ? '-translate-y-1/2 max-w-[calc(100vw-84px)] whitespace-normal break-words' : '-translate-x-1/2 whitespace-nowrap'}`} style={position}>{label}</span>, document.body)}
  </span>;
}

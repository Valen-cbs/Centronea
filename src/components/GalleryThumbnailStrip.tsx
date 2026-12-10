import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { vehiclePhotoUrls } from '../lib/photoDisplayUrl.js';

interface ThumbnailStripProps {
  photos: string[];
  currentIndex: number;
  onNavigate: (index: number) => void;
  reducedMotion: boolean | null;
}

function GalleryThumbnail({ url, index, requested, selected, onNavigate }: {
  url: string;
  index: number;
  requested: boolean;
  selected: boolean;
  onNavigate: (index: number) => void;
}) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const label = `Miniatura ${index + 1}`;

  return <button type="button" data-thumbnail-index={index}
    aria-label={status === 'failed' ? `Reintentar miniatura ${index + 1}` : label}
    aria-current={selected ? 'true' : undefined} onClick={() => {
      onNavigate(index);
      if (status === 'failed') {
        setStatus('loading');
        setAttempt(current => current + 1);
      }
    }}
    className={`relative flex h-12 w-16 sm:h-14 sm:w-20 shrink-0 items-center justify-center touch-manipulation overflow-hidden rounded-md border-2 transition-opacity ${selected ? 'border-amber-400 opacity-100' : 'border-transparent opacity-50 hover:opacity-100'}`}>
    {requested && <img key={attempt} src={url} alt={label} draggable={false} decoding="async" fetchPriority="high"
      className={`absolute inset-0 h-full w-full object-cover ${status !== 'ready' ? 'invisible' : ''}`}
      onLoad={() => setStatus('ready')} onError={() => setStatus('failed')} />}
    {status !== 'ready' && <span aria-hidden="true" className="text-xs text-zinc-400">{index + 1}{status === 'failed' ? ' ↻' : ''}</span>}
  </button>;
}

export default function GalleryThumbnailStrip({ photos, currentIndex, onNavigate, reducedMotion }: ThumbnailStripProps) {
  const thumbs = useRef<HTMLDivElement>(null);
  const previousIndex = useRef<number>(undefined);
  const [requested, setRequested] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    const container = thumbs.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      const nearby = entries.filter(entry => entry.isIntersecting);
      if (!active || !nearby.length) return;
      setRequested(current => {
        const next = new Set(current);
        for (const { target } of nearby) next.add(Number(target.getAttribute('data-thumbnail-index')));
        return next;
      });
      for (const { target } of nearby) observer.unobserve(target);
    }, {
      root: container,
      // Dejá lista una miniatura a cada lado para el próximo desplazamiento.
      rootMargin: '0px 80px',
    });
    for (const button of container.querySelectorAll('[data-thumbnail-index]')) observer.observe(button);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [photos]);

  useLayoutEffect(() => {
    const container = thumbs.current;
    const thumb = container?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (!container || !thumb) return;
    const animate = previousIndex.current !== undefined && previousIndex.current !== currentIndex && !reducedMotion;
    previousIndex.current = currentIndex;
    container.scrollTo?.({
      left: Math.max(0, thumb.offsetLeft - (container.clientWidth - thumb.clientWidth) / 2),
      behavior: animate ? 'smooth' : 'instant',
    });
  }, [currentIndex, reducedMotion]);

  return <div ref={thumbs}
    className="relative flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain no-scrollbar py-1 min-h-14 sm:min-h-16"
    style={{ scrollbarWidth: 'none' }}>
    {photos.map((photo, index) => (
      <GalleryThumbnail key={JSON.stringify([index, photo])} url={vehiclePhotoUrls.thumbnail(photo)}
        index={index} selected={index === currentIndex} onNavigate={onNavigate}
        requested={index === currentIndex || requested.has(index) || typeof IntersectionObserver === 'undefined'} />
    ))}
  </div>;
}

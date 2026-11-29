import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { catalogPhotoUrl } from '../lib/photoDisplayUrl.js';
import { hasPreparedGalleryPreviews, prepareGalleryPreviews, retryGalleryPreview } from '../services/galleryPreviews.js';

interface ThumbnailStripProps {
  photos: string[];
  currentIndex: number;
  onNavigate: (index: number) => void;
  reducedMotion: boolean | null;
}

function ThumbnailBatch({ photos, currentIndex, onNavigate, reducedMotion }: ThumbnailStripProps) {
  const [urls] = useState(() => photos.map(catalogPhotoUrl));
  const [loaded, setLoaded] = useState<boolean[] | undefined>(() =>
    hasPreparedGalleryPreviews(photos) ? photos.map(() => true) : undefined);
  const images = useRef<(HTMLImageElement | null)[]>([]);
  const thumbs = useRef<HTMLDivElement>(null);
  const lifetime = useRef<AbortController>(null);
  const retries = useRef(new Set<number>());

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    const targets = images.current.flatMap((image, index) => image ? [{ image, url: urls[index] }] : []);
    if (loaded) return () => controller.abort();
    void prepareGalleryPreviews(targets, controller.signal).then(result => {
      if (!controller.signal.aborted) setLoaded(result);
    });
    return () => controller.abort();
  // Sólo se prepara al montar este lote. Los reintentos se gestionan por separado.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urls]);

  useLayoutEffect(() => {
    const container = thumbs.current;
    const thumb = container?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (loaded && container && thumb) container.scrollTo?.({
      left: Math.max(0, thumb.offsetLeft - (container.clientWidth - thumb.clientWidth) / 2),
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [currentIndex, loaded, reducedMotion]);

  async function retry(index: number) {
    const image = images.current[index];
    const signal = lifetime.current?.signal;
    if (!image || !signal || retries.current.has(index)) return;
    retries.current.add(index);
    try {
      if (await retryGalleryPreview({ image, url: urls[index] }, signal) && !signal.aborted) {
        setLoaded(current => current?.map((value, position) => position === index ? true : value));
      }
    } finally {
      retries.current.delete(index);
    }
  }

  return <div ref={thumbs} aria-hidden={!loaded}
    className={`relative flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain no-scrollbar py-1 min-h-14 sm:min-h-16 ${loaded ? '' : 'invisible'}`}
    style={{ scrollbarWidth: 'none' }}>
    {urls.map((_, index) => {
      const available = loaded?.[index];
      const label = `Miniatura ${index + 1}`;
      return <button key={index} type="button" disabled={!loaded} aria-label={available ? label : `Reintentar miniatura ${index + 1}`}
        aria-current={index === currentIndex ? 'true' : undefined} onClick={() => {
          onNavigate(index);
          if (!available) void retry(index);
        }}
        className={`h-12 w-16 sm:h-14 sm:w-20 shrink-0 touch-manipulation overflow-hidden rounded-md border-2 transition-opacity ${index === currentIndex ? 'border-amber-400 opacity-100' : 'border-transparent opacity-50 hover:opacity-100'}`}>
        <img ref={image => { images.current[index] = image; }} src={loaded?.[index] ? urls[index] : undefined} alt={label} draggable={false}
          className={available ? 'h-full w-full object-cover' : 'hidden'} />
        {loaded && !available && <span aria-hidden="true" className="text-xs">{index + 1} ↻</span>}
      </button>;
    })}
  </div>;
}

export default function GalleryThumbnailStrip(props: ThumbnailStripProps) {
  return <ThumbnailBatch key={JSON.stringify(props.photos)} {...props} />;
}

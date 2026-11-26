import type { KeyboardEvent, PointerEvent } from 'react';
import type { PhotoCrop } from '../../lib/photoEditor.js';
import type { VehiclePhotoRevision } from '../../types/vehiclePhotos.js';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crop, Loader2, RotateCcw } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { FULL_CROP, cropDimensions, fitCrop, loadEditableImage, loadPhotoPreview, moveCrop, renderPhotoEdit } from '../../lib/photoEditor.js';
import './photo-editor.css';

type RestorePhoto = () => void | Promise<unknown>;

export default function PhotoEditor({ photo, onApply, onRestore, onRestoreOriginal, onClose, quiet = false }: {
  photo: { preview?: string; url?: string; history?: VehiclePhotoRevision[] };
  quiet?: boolean;
  onApply: (file: File) => void | Promise<unknown>;
  onRestore?: RestorePhoto;
  onRestoreOriginal?: RestorePhoto;
  onClose: () => void;
}) {
  const editorRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ x: number; y: number; crop: PhotoCrop; handle: string; bounds: DOMRect } | null>(null);
  const applyingRef = useRef(false);
  const preparedCropRef = useRef<{ src: string; crop: PhotoCrop; file: File } | null>(null);
  const editableSource = useRef<{ src: string; image: Promise<HTMLImageElement | null> } | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState(FULL_CROP);
  const [aspect, setAspect] = useState('');
  const [error, setError] = useState('');
  const [applyStatus, setApplyStatus] = useState('');
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [adjusting, setAdjusting] = useState(false);
  const src = photo.preview || photo.url || '';
  const busy = Boolean(applyStatus);
  useDialogFocus({ isOpen: true, dialogRef: editorRef, onClose, canClose: !busy, initialFocusRef: cancelRef });

  useEffect(() => {
    let active = true;
    loadPhotoPreview(src).then(loaded => { if (active) setImage(loaded); })
      .catch(() => { if (active) setError('No se pudo abrir la imagen. Volvé a intentarlo.'); });
    return () => { active = false; };
  }, [src]);

  useEffect(() => {
    if (!quiet || /^(blob:|data:)/.test(src)) return;
    editableSource.current = { src, image: loadEditableImage(src).catch(() => null) };
  }, [quiet, src]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const observer = new ResizeObserver(([entry]) => setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    if (stageRef.current) observer.observe(stageRef.current);
    return () => { document.body.style.overflow = previousOverflow; observer.disconnect(); };
  }, []);

  const dimensions = image ? cropDimensions(image, crop) : { width: 1, height: 1 };
  const normalizedRatio = aspect && image ? Number(aspect) / (image.naturalWidth / image.naturalHeight) : null;
  const displayScale = image ? Math.min(1, stageSize.width / image.naturalWidth, stageSize.height / image.naturalHeight) : 1;
  const hasChanges = image && (crop.x > .0001 || crop.y > .0001 || crop.width < .9999 || crop.height < .9999 ||
    dimensions.width !== cropDimensions(image, FULL_CROP).width || dimensions.height !== cropDimensions(image, FULL_CROP).height);

  const startDrag = (event: PointerEvent<HTMLButtonElement>, handle: string) => {
    if (busy || !image || !imageRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    setAdjusting(true);
    dragRef.current = { x: event.clientX, y: event.clientY, crop, handle, bounds: imageRef.current.getBoundingClientRect() };
  };
  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setCrop(moveCrop(drag.crop, (event.clientX - drag.x) / drag.bounds.width,
      (event.clientY - drag.y) / drag.bounds.height, drag.handle, normalizedRatio));
  };
  const keyboardCrop = (event: KeyboardEvent<HTMLButtonElement>, handle: string) => {
    const directions: Record<string, [number, number] | undefined> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? .05 : .01;
    setCrop(previous => moveCrop(previous, direction[0] * step, direction[1] * step, handle, normalizedRatio));
  };
  const apply = async () => {
    if (applyingRef.current || !image || !hasChanges) return;
    applyingRef.current = true;
    setApplyStatus('Preparando recorte…');
    setError('');
    try {
      let prepared = preparedCropRef.current;
      if (!prepared || prepared.src !== src || prepared.crop !== crop) {
        const warmed = editableSource.current?.src === src ? await editableSource.current.image : null;
        const editable = /^(blob:|data:)/.test(src) ? image : warmed ?? await loadEditableImage(src);
        const file = await renderPhotoEdit(editable, crop, dimensions);
        prepared = { src, crop, file };
        preparedCropRef.current = prepared;
      }
      setApplyStatus('Aplicando recorte…');
      await onApply(prepared.file);
      onClose();
    } catch (error) {
      setError((error instanceof Error && error.message) || 'No se pudo recortar la imagen. Volvé a intentarlo.');
    } finally {
      applyingRef.current = false;
      setApplyStatus('');
    }
  };

  const restore = async (action: RestorePhoto) => {
    if (applyingRef.current) return;
    applyingRef.current = true;
    setError('');
    try {
      const pending = action();
      if (pending) {
        setApplyStatus('Restableciendo imagen…');
        await pending;
      }
      onClose();
    } catch (error) {
      setError((error instanceof Error && error.message) || 'No se pudo restablecer la imagen. Volvé a intentarlo.');
    } finally {
      applyingRef.current = false;
      setApplyStatus('');
    }
  };

  const revisionCount = photo.history?.length ?? 0;
  const endDrag = () => { dragRef.current = null; setAdjusting(false); };

  return createPortal(
      <section ref={editorRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="photo-editor-screen admin-ui">
        <header className="photo-editor-header">
          <div className="photo-editor-heading">
            <h2 id={titleId}><Crop size={16} aria-hidden="true" />Recortar imagen</h2>
            {onRestore && revisionCount > (onRestoreOriginal ? 1 : 0) && <button type="button" className="photo-editor-restore" disabled={busy}
              aria-label="Restaurar versión anterior" title="Restaurar versión anterior" onClick={() => restore(onRestore)}>
              <RotateCcw size={17} aria-hidden="true" />
            </button>}
          </div>
          <div className="photo-editor-actions">
            <button ref={cancelRef} type="button" className="photo-editor-cancel" disabled={busy} onClick={onClose}>Cancelar</button>
            <button type="button" className="photo-editor-apply" aria-label="Aplicar" disabled={!hasChanges || busy} onClick={apply}>{busy && !quiet ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : 'Aplicar'}</button>
          </div>
        </header>
          <div ref={stageRef} className="photo-editor-stage" aria-busy={!image && !error}>
            {image ? <div className="photo-editor-image-wrap" style={{ width: image.naturalWidth * displayScale, height: image.naturalHeight * displayScale }}>
              <img ref={imageRef} src={image.src} alt="Imagen para recortar" draggable={false} />
              <div className={`photo-editor-selection${adjusting ? ' is-adjusting' : ''}`} style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%` }}>
                <button type="button" className="photo-editor-move touch-none" aria-label="Mover recorte con las flechas" disabled={busy}
                  onPointerDown={event => startDrag(event, 'move')} onPointerMove={moveDrag}
                  onPointerUp={endDrag} onPointerCancel={endDrag}
                  onKeyDown={event => keyboardCrop(event, 'move')} />
                {['nw', 'ne', 'sw', 'se'].map((handle, index) => <button type="button" key={handle}
                  className={`photo-editor-handle photo-editor-handle-${handle} touch-none`} disabled={busy}
                  aria-label={`Ajustar esquina ${['superior izquierda', 'superior derecha', 'inferior izquierda', 'inferior derecha'][index]} con las flechas`}
                  onPointerDown={event => startDrag(event, handle)} onPointerMove={moveDrag}
                  onPointerUp={endDrag} onPointerCancel={endDrag}
                  onKeyDown={event => keyboardCrop(event, handle)} />)}
              </div>
            </div> : !error && <Loader2 className="animate-spin" size={24} aria-label="Cargando imagen" />}
          </div>
        <div className="photo-editor-toolbar">
          {error && <p role="alert" className="photo-editor-error">{error}</p>}
          {applyStatus && !quiet && <p role="status" className="text-xs text-center">{applyStatus}</p>}
          <fieldset disabled={!image || busy} className="photo-editor-ratios">
            <legend className="sr-only">Proporción</legend>
            {[['', 'Libre'], ['1.3333333333333333', '4:3'], ['1.7777777777777777', '16:9'], ['1', '1:1'], ['0.75', '3:4']].map(([value, label]) =>
              <button type="button" key={value} aria-pressed={aspect === value} onClick={() => {
                if (!image) return;
                setAspect(value);
                setCrop(fitCrop(Number(value), image.naturalWidth, image.naturalHeight));
              }}>{label}</button>
            )}
          </fieldset>
          {onRestoreOriginal && revisionCount > 0 && <button type="button" className="photo-editor-restore photo-editor-restore-text"
            disabled={busy} onClick={() => restore(onRestoreOriginal)}><RotateCcw size={16} aria-hidden="true" />Restablecer original</button>}
        </div>
      </section>
    , document.body);
}

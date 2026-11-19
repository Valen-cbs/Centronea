import type { DragEndEvent, DragStartEvent, UniqueIdentifier } from '@dnd-kit/core';
import type { EditableVehiclePhoto, UploadPhotoFile } from '../../types/vehiclePhotos.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  closestCenter,
  defaultDropAnimationSideEffects,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, GripVertical, Trash2, Upload } from 'lucide-react';
import RemovePhotosModal from './RemovePhotosModal.jsx';

import PhotoEditor from './PhotoEditor.jsx';
import CarLightbox from '../CarLightbox.jsx';

type PhotoSelection = { id: string; isNew: boolean };
type GalleryPhoto = { id: string; url: string } & ({ isNew: true; photo: UploadPhotoFile } | { isNew: false; photo: EditableVehiclePhoto });
interface ImageManagerProps {
  newFiles?: UploadPhotoFile[];
  onFilesSelected: (files: UploadPhotoFile[]) => void;
  onRemoveNewFile: (file: UploadPhotoFile | string) => void;
  onReorderNewFiles?: (files: UploadPhotoFile[]) => void;
  existingPhotos?: EditableVehiclePhoto[];
  onRemoveExistingPhoto: (photo: EditableVehiclePhoto) => void;
  onReorderExistingPhotos?: (photos: EditableVehiclePhoto[]) => void;
  onEditPhoto?: (id: string, file: File, isNew: boolean) => void;
  onRestorePhoto?: (id: string, isNew: boolean) => void;
  disabled?: boolean;
}

function formatFileSize(size?: number) {
  if (!size) return '';
  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

const getFileId = (file?: UploadPhotoFile | null) => file?.id || file?.preview || file?.name || String(Math.random());
const photoKey = (id: string, isNew: boolean) => `${isNew ? 'new' : 'existing'}:${id}`;

const dropAnimationConfig = {
  duration: 220,
  easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0',
      },
    },
  }),
};

function SortablePhotoCard({
  id,
  url,
  alt,
  badgeText,
  isCover,
  fileSize = '',
  removeLabel,
  onRemove,
  onPreview,
  previewLabel,
  disabled = false,
  selectionMode = false,
  isSelected = false,
  onToggleSelection,
}: {
  id: string; url?: string; alt: string; badgeText: string; isCover: boolean; fileSize?: string;
  removeLabel: string; onRemove: () => void; onPreview: () => void; previewLabel: string;
  disabled?: boolean; selectionMode?: boolean; isSelected?: boolean; onToggleSelection: () => void;
}) {
  const press = useRef<{ x: number; y: number; pointerId: number; timer: number } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => {
    const currentPress = press;
    return () => window.clearTimeout(currentPress.current?.timer);
  }, []);
  useEffect(() => { if (disabled) window.clearTimeout(press.current?.timer); }, [disabled]);
  const endPress = () => {
    window.clearTimeout(press.current?.timer);
    press.current = null;
  };
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: disabled || selectionMode });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? 'none' : transition,
  };

  return (
    <figure
      ref={setNodeRef}
      style={style}
      className={`relative overflow-hidden rounded-2xl border bg-white dark:bg-dm-900 select-none ${
        isDragging
          ? 'opacity-30 border-dashed border-2 border-accent-400 dark:border-accent-500'
          : isSelected ? 'border-accent-500 ring-2 ring-accent-500/25 shadow-sm'
            : 'border-slate-200 dark:border-dm-700 shadow-sm transition-shadow'
      }`}
    >
      <button type="button" disabled={disabled}
        onClick={() => {
          if (suppressClick.current) { suppressClick.current = false; return; }
          if (selectionMode) onToggleSelection();
          else onPreview();
        }}
        onPointerDown={event => {
          if (disabled || event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
          endPress();
          suppressClick.current = false;
          press.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, timer: window.setTimeout(() => {
            suppressClick.current = true;
            onToggleSelection();
          }, 500) };
        }}
        onPointerMove={event => {
          const current = press.current;
          if (current && current.pointerId === event.pointerId &&
              Math.hypot(event.clientX - current.x, event.clientY - current.y) > 10) {
            endPress(); suppressClick.current = true;
          }
        }}
        onPointerUp={endPress} onPointerLeave={endPress}
        onPointerCancel={() => { endPress(); suppressClick.current = true; }}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') suppressClick.current = false; }}
        onContextMenu={event => event.preventDefault()}
        data-preview-photo-id={id}
        aria-label={selectionMode ? previewLabel.replace('Ampliar', 'Seleccionar') : previewLabel}
        aria-pressed={selectionMode ? isSelected : undefined} title={selectionMode ? 'Seleccionar foto' : 'Ampliar imagen'}
        style={{ WebkitTouchCallout: 'none' }}
        className={`group relative block aspect-[4/3] w-full bg-slate-100 touch-pan-y dark:bg-dm-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500 ${selectionMode ? 'cursor-pointer' : 'cursor-zoom-in'}`}>
        <img
          src={url}
          alt={alt}
          draggable={false}
          className="h-full w-full select-none object-cover"
        />
        <span
          className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] shadow-sm pointer-events-none ${
            isCover
              ? 'bg-accent-600 text-white font-bold'
              : 'bg-white/95 dark:bg-dm-950/95 text-slate-700 dark:text-dm-200'
          }`}
        >
          {badgeText}
        </span>
        {fileSize ? (
          <span className="absolute bottom-2 left-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-medium text-white shadow-sm pointer-events-none">
            {fileSize}
          </span>
        ) : null}
        {selectionMode && <span aria-hidden="true" className={`pointer-events-none absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border ${isSelected ? 'border-accent-400 bg-accent-400 text-zinc-950' : 'border-white/80 bg-zinc-950/40 text-transparent'}`}>
          <Check className="h-4 w-4" />
        </span>}
      </button>

      <figcaption className="grid grid-cols-[1fr_auto] gap-2 p-2 sm:p-3">
        {selectionMode ? <span aria-hidden="true" className="col-span-2 inline-flex h-10 items-center justify-center text-xs font-medium text-slate-500 dark:text-dm-300">
          {isSelected ? 'Seleccionada' : 'Tocá para seleccionar'}
        </span> : <><div
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Mover foto ${badgeText || ''}`}
          className="inline-flex h-10 min-w-0 items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-2.5 sm:px-3 text-xs sm:text-sm font-semibold text-slate-600 dark:text-dm-300 select-none touch-none cursor-grab active:cursor-grabbing hover:bg-slate-100 dark:hover:bg-dm-700/80 active:bg-slate-200 dark:active:bg-dm-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
        >
          <GripVertical className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 pointer-events-none" />
          <span className="pointer-events-none">Mover</span>
        </div>

        <button
          type="button"
          disabled={disabled}
          aria-label={removeLabel}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-2 sm:px-3 text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400 transition hover:bg-rose-100 dark:hover:bg-rose-500/20 cursor-pointer touch-auto"
        >
          <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span className="hidden sm:inline">{removeLabel}</span>
        </button>
        </>}
      </figcaption>
    </figure>
  );
}

function PhotoOverlayCard({ url, isCover, removeLabel = 'Eliminar' }: { url?: string; isCover: boolean; removeLabel?: string }) {
  return (
    <figure className="admin-ui relative overflow-hidden rounded-2xl border-2 border-accent-500 dark:border-accent-400 bg-white dark:bg-dm-900 shadow-2xl shadow-slate-900/25 cursor-grabbing pointer-events-none w-full h-full transform-gpu will-change-transform">
      <div className="relative aspect-[4/3] bg-slate-100 dark:bg-dm-800">
        <img
          src={url}
          alt="Foto en movimiento"
          draggable={false}
          className="h-full w-full select-none object-cover"
        />
        <span
          className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] shadow-sm text-white ${
            isCover ? 'bg-accent-600 font-bold' : 'bg-accent-500 font-semibold'
          }`}
        >
          Moviendo
        </span>
      </div>

      <figcaption className="grid grid-cols-[1fr_auto] gap-2 p-2 sm:p-3">
        <div
          aria-hidden="true"
          className="inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-xl border border-accent-300 dark:border-accent-600 bg-accent-50 dark:bg-accent-950/40 px-3 text-sm font-semibold text-accent-700 dark:text-accent-300 pointer-events-none select-none"
        >
          <GripVertical className="h-4 w-4 shrink-0" />
          <span>Mover</span>
        </div>

        <div
          aria-hidden="true"
          className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-3 text-sm font-semibold text-slate-400 pointer-events-none select-none"
        >
          <Trash2 className="h-4 w-4" />
          <span className="hidden sm:inline">{removeLabel}</span>
        </div>
      </figcaption>
    </figure>
  );
}

function isImageFile(file?: File | null) {
  if (!file) return false;
  if (typeof file.type === 'string' && file.type.startsWith('image/')) {
    return true;
  }
  const fileName = typeof file.name === 'string' ? file.name : '';
  if (/\.(jpe?g|png|webp|avif|heic|heif|gif|bmp)$/i.test(fileName)) {
    return true;
  }
  // Soporte para archivos de galería móvil que omiten extensión o usan MIME genérico
  return (!file.type || file.type === 'application/octet-stream') && Number(file.size) > 0;
}

function reorderPhotos<Item>(items: Item[], getId: (item: Item) => UniqueIdentifier, { active, over }: DragEndEvent, onReorder?: (items: Item[]) => void) {
  if (!over || active.id === over.id) return;
  const oldIndex = items.findIndex((item) => getId(item) === active.id);
  const newIndex = items.findIndex((item) => getId(item) === over.id);
  if (oldIndex === -1 || newIndex === -1) return;
  onReorder?.(arrayMove(items, oldIndex, newIndex));
}

export default function ImageManager({
  newFiles = [],
  onFilesSelected,
  onRemoveNewFile,
  onReorderNewFiles,
  existingPhotos = [],
  onRemoveExistingPhoto,
  onReorderExistingPhotos,
  onEditPhoto,
  onRestorePhoto,
  disabled = false,
}: ImageManagerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const managerRef = useRef<HTMLElement>(null);

  const [activeExistingId, setActiveExistingId] = useState<UniqueIdentifier | null>(null);
  const [activeNewId, setActiveNewId] = useState<UniqueIdentifier | null>(null);
  const [selected, setSelected] = useState<PhotoSelection | null>(null);
  const [editing, setEditing] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [marked, setMarked] = useState(() => new Set<string>());
  const [pendingRemoval, setPendingRemoval] = useState<GalleryPhoto[] | null>(null);
  const gallery = useMemo(() => [
    ...existingPhotos.map(photo => ({ id: photo.id, isNew: false as const, url: photo.url, photo })),
    ...newFiles.map(file => ({ id: getFileId(file), isNew: true as const, url: file.preview, photo: file })),
  ].filter((item): item is GalleryPhoto => Boolean(item.url)), [existingPhotos, newFiles]);
  const galleryUrls = useMemo(() => gallery.map(item => item.url), [gallery]);
  const selectedIndex = selected ? gallery.findIndex(item => item.id === selected.id && item.isNew === selected.isNew) : -1;
  const selectedPhoto = gallery[selectedIndex];
  const markedPhotos = gallery.filter(item => marked.has(photoKey(item.id, item.isNew)));
  const resetSelection = useCallback(() => {
    setSelectionMode(false);
    setMarked(new Set());
    requestAnimationFrame(() => {
      const target = managerRef.current?.querySelector<HTMLElement>('[data-photo-selection]') ||
        managerRef.current?.querySelector<HTMLElement>('label[for="car-photos-upload-input"]');
      target?.focus({ preventScroll: true });
    });
  }, []);
  const toggleSelection = (id: string, isNew: boolean) => {
    if (disabled) return;
    setSelectionMode(true);
    setMarked(previous => {
      const next = new Set(previous);
      const key = photoKey(id, isNew);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };
  const requestRemoval = (id: string, isNew: boolean) => {
    if (disabled) return;
    const target = gallery.find(item => item.id === id && item.isNew === isNew);
    if (target) setPendingRemoval([target]);
  };
  const confirmRemoval = () => {
    if (disabled || !pendingRemoval) return;
    const keys = new Set(pendingRemoval.map(item => photoKey(item.id, item.isNew)));
    for (const item of gallery.filter(photo => keys.has(photoKey(photo.id, photo.isNew)))) {
      if (item.isNew) onRemoveNewFile(item.photo.preview || item.photo);
      else onRemoveExistingPhoto(item.photo);
    }
    setPendingRemoval(null);
    resetSelection();
  };
  const openPreview = (id: string, isNew: boolean) => {
    if (disabled) return;
    setSelected({ id, isNew });
    setEditing(false);
  };
  const closePreview = () => {
    const id = selected?.id;
    setSelected(null);
    setEditing(false);
    requestAnimationFrame(() => {
      const trigger = Array.from(managerRef.current?.querySelectorAll('[data-preview-photo-id]') || [])
        .find(element => element instanceof HTMLElement && element.dataset.previewPhotoId === String(id));
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    });
  };

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 8,
      },
    }),
  );

  const handleFiles = (fileList: ArrayLike<File> | null) => {
    if (!fileList || !fileList.length) return;
    const validFiles = Array.from(fileList).filter(isImageFile);
    if (validFiles.length) {
      onFilesSelected(validFiles);
    }
  };

  // Drag & drop para fotos existentes
  const handleExistingDragStart = (event: DragStartEvent) => {
    setActiveExistingId(event.active.id);
  };

  const handleExistingDragEnd = (event: DragEndEvent) => {
    setActiveExistingId(null);
    reorderPhotos(existingPhotos, (photo) => photo.id, event, onReorderExistingPhotos);
  };

  const handleExistingDragCancel = () => {
    setActiveExistingId(null);
  };

  // Drag & drop para archivos nuevos
  const handleNewDragStart = (event: DragStartEvent) => {
    setActiveNewId(event.active.id);
  };

  const handleNewDragEnd = (event: DragEndEvent) => {
    setActiveNewId(null);
    reorderPhotos(newFiles, getFileId, event, onReorderNewFiles);
  };

  const handleNewDragCancel = () => {
    setActiveNewId(null);
  };

  const activeExistingPhoto = activeExistingId
    ? existingPhotos.find((photo) => photo.id === activeExistingId)
    : null;

  const activeNewFile = activeNewId
    ? newFiles.find((file) => getFileId(file) === activeNewId)
    : null;

  useEffect(() => {
    if (!selectionMode || pendingRemoval || selected) return;
    const cancelSelection = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      resetSelection();
    };
    document.addEventListener('keydown', cancelSelection);
    return () => document.removeEventListener('keydown', cancelSelection);
  }, [selectionMode, pendingRemoval, selected, resetSelection]);

  return (
    <section ref={managerRef} className="relative space-y-4">
      {/* Dropzone de selección y carga de imágenes */}
      <label
        htmlFor="car-photos-upload-input"
        tabIndex={0}
        aria-label="Subir imágenes"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          handleFiles(event.dataTransfer.files);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        className="block rounded-xl border border-dashed border-slate-300 dark:border-dm-700 bg-slate-50/50 dark:bg-dm-900/40 p-4 text-center transition hover:bg-accent-50/20 dark:hover:bg-accent-500/5 sm:p-5 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
      >
        <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 dark:bg-dm-800 text-slate-500 dark:text-dm-400 pointer-events-none">
          <Upload className="h-4 w-4" />
        </div>
        <span className="block text-sm font-medium text-slate-900 dark:text-white pointer-events-none">
          Subir imágenes
        </span>
      </label>

      <input
        ref={inputRef}
        id="car-photos-upload-input"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/*"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = Array.from(event.target.files || []);
          if (files.length) {
            handleFiles(files);
          }
          event.target.value = '';
        }}
        className="sr-only"
      />

      {gallery.length > 0 && <div className="sticky top-[calc(5rem+env(safe-area-inset-top))] z-20 flex h-12 min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2 shadow-sm dark:border-dm-700 dark:bg-dm-900">
        <span role="status" className="min-w-0 text-xs font-medium tabular-nums text-slate-600 dark:text-dm-300">
          {selectionMode ? `${markedPhotos.length} ${markedPhotos.length === 1 ? 'seleccionada' : 'seleccionadas'}`
            : `${gallery.length} ${gallery.length === 1 ? 'foto' : 'fotos'}`}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {selectionMode ? <>
            <button type="button" disabled={disabled} onClick={() => setMarked(markedPhotos.length === gallery.length ? new Set() : new Set(gallery.map(item => photoKey(item.id, item.isNew))))}
              className="min-h-10 rounded-lg px-2 text-xs font-medium text-slate-600 touch-manipulation hover:bg-slate-50 dark:text-dm-300 dark:hover:bg-dm-800"
              aria-label={markedPhotos.length === gallery.length ? 'Deseleccionar todas las fotos' : 'Seleccionar todas las fotos'}>Todas</button>
            <button type="button" data-photo-selection onClick={resetSelection} className="min-h-10 rounded-lg px-2 text-xs font-medium text-slate-600 touch-manipulation hover:bg-slate-50 dark:text-dm-300 dark:hover:bg-dm-800">Cancelar</button>
            <button type="button" disabled={disabled || !markedPhotos.length} onClick={() => setPendingRemoval(markedPhotos)}
              aria-label="Eliminar fotos seleccionadas" title="Eliminar fotos seleccionadas"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-rose-600 touch-manipulation hover:bg-rose-50 disabled:opacity-35 dark:text-rose-400 dark:hover:bg-rose-500/10"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
          </> : <button type="button" disabled={disabled} data-photo-selection onClick={() => setSelectionMode(true)}
            className="min-h-10 rounded-lg px-3 text-xs font-semibold text-slate-600 touch-manipulation hover:bg-slate-50 dark:text-dm-300 dark:hover:bg-dm-800">Seleccionar</button>}
        </div>
      </div>}

      {/* Sección de archivos nuevos (recién subidos) con Drag & Drop completo */}
      {newFiles.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Archivos nuevos</p>
            </div>
            <span className="shrink-0 rounded-full bg-white dark:bg-dm-800 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-dm-300 shadow-sm border border-slate-200/60 dark:border-dm-700">
              {newFiles.length} pendientes
            </span>
          </div>

          <DndContext
            id="new-files-dnd"
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleNewDragStart}
            onDragEnd={handleNewDragEnd}
            onDragCancel={handleNewDragCancel}
          >
            <SortableContext
              items={newFiles.map(getFileId)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 min-[1920px]:grid-cols-6">
                {newFiles.map((file, index) => {
                  const id = getFileId(file);
                  const isCover = existingPhotos.length === 0 && index === 0;
                  return (
                    <SortablePhotoCard
                      key={id}
                      id={id}
                      url={file.preview}
                      alt="Foto nueva"
                      badgeText={isCover ? 'Portada' : 'Nueva'}
                      isCover={isCover}
                      fileSize={formatFileSize(file.size)}
                      removeLabel="Quitar"
                      onRemove={() => requestRemoval(id, true)}
                      previewLabel={`Ampliar foto ${existingPhotos.length + index + 1}`}
                      onPreview={() => openPreview(id, true)}
                      disabled={disabled}
                      selectionMode={selectionMode}
                      isSelected={marked.has(photoKey(id, true))}
                      onToggleSelection={() => toggleSelection(id, true)}
                    />
                  );
                })}
              </div>
            </SortableContext>

            {typeof document !== 'undefined'
              ? createPortal(
                  <DragOverlay dropAnimation={dropAnimationConfig}>
                    {activeNewFile ? (
                      <PhotoOverlayCard
                        url={activeNewFile.preview}
                        isCover={existingPhotos.length === 0 && newFiles.findIndex((f) => getFileId(f) === getFileId(activeNewFile)) === 0}
                        removeLabel="Quitar"
                      />
                    ) : null}
                  </DragOverlay>,
                  document.body
                )
              : null}
          </DndContext>
        </div>
      )}

      {/* Sección de fotos existentes con Drag & Drop completo */}
      {existingPhotos.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Fotos existentes</p>
            </div>
            <span className="shrink-0 rounded-full bg-white dark:bg-dm-800 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-dm-300 shadow-sm border border-slate-200/60 dark:border-dm-700">
              {existingPhotos.length} cargadas
            </span>
          </div>

          <DndContext
            id="existing-photos-dnd"
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleExistingDragStart}
            onDragEnd={handleExistingDragEnd}
            onDragCancel={handleExistingDragCancel}
          >
            <SortableContext
              items={existingPhotos.map((photo) => photo.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 min-[1920px]:grid-cols-6">
                {existingPhotos.map((photo, index) => {
                  const isCover = index === 0;
                  return (
                    <SortablePhotoCard
                      key={photo.id}
                      id={photo.id}
                      url={photo.url}
                      alt="Foto existente"
                      badgeText={isCover ? 'Portada' : 'Actual'}
                      isCover={isCover}
                      removeLabel="Eliminar"
                      onRemove={() => requestRemoval(photo.id, false)}
                      previewLabel={`Ampliar foto ${index + 1}`}
                      onPreview={() => openPreview(photo.id, false)}
                      disabled={disabled}
                      selectionMode={selectionMode}
                      isSelected={marked.has(photoKey(photo.id, false))}
                      onToggleSelection={() => toggleSelection(photo.id, false)}
                    />
                  );
                })}
              </div>
            </SortableContext>

            {typeof document !== 'undefined'
              ? createPortal(
                  <DragOverlay dropAnimation={dropAnimationConfig}>
                    {activeExistingPhoto ? (
                      <PhotoOverlayCard
                        url={activeExistingPhoto.url}
                        isCover={existingPhotos.findIndex((p) => p.id === activeExistingPhoto.id) === 0}
                        removeLabel="Eliminar"
                      />
                    ) : null}
                  </DragOverlay>,
                  document.body
                )
              : null}
          </DndContext>
        </div>
      )}
      {pendingRemoval && <RemovePhotosModal photos={pendingRemoval} disabled={disabled}
        onClose={() => setPendingRemoval(null)} onConfirm={confirmRemoval} />}
      {selectedPhoto && !disabled && <>
        {editing ? <PhotoEditor key={`${selectedPhoto.isNew}:${selectedPhoto.id}`} photo={selectedPhoto.photo}
          onApply={file => onEditPhoto?.(selectedPhoto.id, file, selectedPhoto.isNew)}
          onRestore={() => onRestorePhoto?.(selectedPhoto.id, selectedPhoto.isNew)}
          onClose={() => setEditing(false)} />
          : <CarLightbox isOpen onClose={closePreview} photos={galleryUrls} currentIndex={selectedIndex}
            onNavigate={index => {
              const next = gallery[index];
              if (next) setSelected({ id: next.id, isNew: next.isNew });
            }}
            autoTitle="Fotos del vehículo"
            onEdit={onEditPhoto ? () => setEditing(true) : null} />}
      </>}
    </section>
  );
}

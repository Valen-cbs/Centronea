import { useRef, useState } from 'react';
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
import { GripVertical, Trash2, Upload } from 'lucide-react';

function formatFileSize(size) {
  if (!size) return '';
  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

const getFileId = (file) => file?.id || file?.preview || file?.name || String(Math.random());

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
  fileSize,
  removeLabel,
  onRemove,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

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
          : 'border-slate-200 dark:border-dm-700 shadow-sm hover:shadow-md transition-shadow'
      }`}
    >
      <div className="relative aspect-[4/3] bg-slate-100 dark:bg-dm-800 pointer-events-none">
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
          <span className="absolute right-2 top-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-medium text-white shadow-sm pointer-events-none">
            {fileSize}
          </span>
        ) : null}
      </div>

      <figcaption className="grid grid-cols-[1fr_auto] gap-2 p-2 sm:p-3">
        <div
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Mover foto ${badgeText || ''}`}
          className="inline-flex h-8 sm:h-10 min-w-0 items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-2.5 sm:px-3 text-xs sm:text-sm font-semibold text-slate-600 dark:text-dm-300 select-none touch-none cursor-grab active:cursor-grabbing hover:bg-slate-100 dark:hover:bg-dm-700/80 active:bg-slate-200 dark:active:bg-dm-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
        >
          <GripVertical className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 pointer-events-none" />
          <span className="pointer-events-none">Mover</span>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="inline-flex h-8 sm:h-10 min-w-8 sm:min-w-10 shrink-0 items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-2 sm:px-3 text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400 transition hover:bg-rose-100 dark:hover:bg-rose-500/20 cursor-pointer touch-auto"
        >
          <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span className="hidden sm:inline">{removeLabel}</span>
        </button>
      </figcaption>
    </figure>
  );
}

function PhotoOverlayCard({ url, isCover, removeLabel = 'Eliminar' }) {
  return (
    <figure className="relative overflow-hidden rounded-2xl border-2 border-accent-500 dark:border-accent-400 bg-white dark:bg-dm-900 shadow-2xl shadow-slate-900/25 cursor-grabbing pointer-events-none w-full h-full transform-gpu will-change-transform">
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

function isImageFile(file) {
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

export default function ImageManager({
  newFiles = [],
  onFilesSelected,
  onRemoveNewFile,
  onReorderNewFiles,
  existingPhotos = [],
  onRemoveExistingPhoto,
  onReorderExistingPhotos,
}) {
  const inputRef = useRef(null);

  const [activeExistingId, setActiveExistingId] = useState(null);
  const [activeNewId, setActiveNewId] = useState(null);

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

  const handleFiles = (fileList) => {
    if (!fileList || !fileList.length) return;
    const validFiles = Array.from(fileList).filter(isImageFile);
    if (validFiles.length) {
      onFilesSelected(validFiles);
    }
  };

  // Drag & drop para fotos existentes
  const handleExistingDragStart = (event) => {
    setActiveExistingId(event.active.id);
  };

  const handleExistingDragEnd = (event) => {
    setActiveExistingId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = existingPhotos.findIndex((photo) => photo.id === active.id);
    const newIndex = existingPhotos.findIndex((photo) => photo.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const nextOrder = arrayMove(existingPhotos, oldIndex, newIndex);
    onReorderExistingPhotos?.(nextOrder);
  };

  const handleExistingDragCancel = () => {
    setActiveExistingId(null);
  };

  const handleRemoveExisting = (photo) => {
    onRemoveExistingPhoto(photo);
  };

  // Drag & drop para archivos nuevos
  const handleNewDragStart = (event) => {
    setActiveNewId(event.active.id);
  };

  const handleNewDragEnd = (event) => {
    setActiveNewId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = newFiles.findIndex((file) => getFileId(file) === active.id);
    const newIndex = newFiles.findIndex((file) => getFileId(file) === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const nextOrder = arrayMove(newFiles, oldIndex, newIndex);
    onReorderNewFiles?.(nextOrder);
  };

  const handleNewDragCancel = () => {
    setActiveNewId(null);
  };

  const handleRemoveNew = (file) => {
    onRemoveNewFile(file.preview || file);
  };

  const activeExistingPhoto = activeExistingId
    ? existingPhotos.find((photo) => photo.id === activeExistingId)
    : null;

  const activeNewFile = activeNewId
    ? newFiles.find((file) => getFileId(file) === activeNewId)
    : null;

  return (
    <section className="relative space-y-4 sm:space-y-6 rounded-2xl border border-slate-200 dark:border-dm-800 bg-slate-50/80 dark:bg-dm-900/40 p-3 sm:p-5 shadow-inner">
      {/* Dropzone de selección y carga de imágenes */}
      <label
        htmlFor="car-photos-upload-input"
        tabIndex={0}
        aria-label="Seleccionar o subir imágenes del vehículo"
        onClick={(event) => {
          if (event.target !== inputRef.current) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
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
        className="block rounded-2xl border border-dashed border-slate-300 dark:border-dm-700 bg-white dark:bg-dm-900 p-4 text-center transition hover:border-accent-400 hover:bg-accent-50/20 dark:hover:border-accent-500 dark:hover:bg-accent-500/5 sm:p-8 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"
      >
        <div className="mx-auto mb-2.5 sm:mb-4 flex h-11 w-11 sm:h-14 sm:w-14 items-center justify-center rounded-2xl sm:rounded-3xl bg-slate-100 dark:bg-dm-800 text-slate-700 dark:text-accent-400 shadow-sm pointer-events-none">
          <Upload className="h-5 w-5 sm:h-7 sm:w-7" />
        </div>
        <span className="block text-sm sm:text-base font-semibold text-slate-900 dark:text-white pointer-events-none">
          Subir imágenes
        </span>
        <span className="mt-1 block text-xs text-slate-500 dark:text-dm-400 pointer-events-none">
          Tocá para elegir desde tu galería o arrastrá fotos aquí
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
                      onRemove={() => handleRemoveNew(file)}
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
                      onRemove={() => handleRemoveExisting(photo)}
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
    </section>
  );
}

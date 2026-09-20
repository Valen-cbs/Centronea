import { useEffect, useRef, useState } from 'react';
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
  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

const dropAnimationConfig = {
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0.4',
      },
    },
  }),
};

function SortableExistingPhoto({ photo, onRemove }) {
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: photo.id,
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? 'none' : transition,
  };

  return (
    <figure
      ref={setNodeRef}
      style={style}
      className={`relative overflow-hidden rounded-2xl border bg-white dark:bg-dm-900 will-change-transform ${
        isDragging
          ? 'opacity-20 border-dashed border-accent-400 dark:border-accent-500 scale-[0.98]'
          : 'border-slate-200 dark:border-dm-700 shadow-sm hover:shadow-md transition-shadow'
      }`}
    >
      <div className="relative aspect-[4/3] bg-slate-100 dark:bg-dm-800">
        <img
          src={photo.url}
          alt="Foto existente"
          draggable={false}
          className="h-full w-full select-none object-cover"
        />
        <span className="absolute left-2 top-2 rounded-full bg-white/95 dark:bg-dm-950/95 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-700 dark:text-dm-200 shadow-sm">
          Actual
        </span>
      </div>

      <figcaption className="grid grid-cols-[1fr_auto] gap-2 p-2 sm:p-3">
        <button
          ref={setActivatorNodeRef}
          type="button"
          aria-label="Reordenar foto"
          className="inline-flex h-10 min-w-0 touch-none select-none items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-3 text-sm font-semibold text-slate-700 dark:text-dm-200 hover:border-slate-300 dark:hover:border-dm-600 active:cursor-grabbing sm:cursor-grab cursor-grab"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Mover</span>
        </button>

        <button
          type="button"
          onClick={() => onRemove(photo)}
          className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 text-sm font-semibold text-rose-600 dark:text-rose-400 transition hover:bg-rose-100 dark:hover:bg-rose-500/20"
        >
          <Trash2 className="h-4 w-4" />
          <span className="hidden sm:inline">Eliminar</span>
        </button>
      </figcaption>
    </figure>
  );
}

export default function ImageManager({
  newFiles,
  onFilesSelected,
  onRemoveNewFile,
  existingPhotos,
  onRemoveExistingPhoto,
  onReorderExistingPhotos,
}) {
  const inputRef = useRef(null);
  const [orderedExistingPhotos, setOrderedExistingPhotos] = useState(existingPhotos);
  const [activeId, setActiveId] = useState(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
  );

  useEffect(() => {
    setOrderedExistingPhotos(existingPhotos);
  }, [existingPhotos]);

  const handleFiles = (fileList) => {
    const validFiles = Array.from(fileList).filter((file) => file.type.startsWith('image/'));
    if (validFiles.length) {
      onFilesSelected(validFiles);
    }
  };

  const handleDragStart = (event) => {
    setActiveId(event.active.id);
  };

  const handleDragEnd = (event) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = orderedExistingPhotos.findIndex((photo) => photo.id === active.id);
    const newIndex = orderedExistingPhotos.findIndex((photo) => photo.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const nextOrder = arrayMove(orderedExistingPhotos, oldIndex, newIndex);
    setOrderedExistingPhotos(nextOrder);
    onReorderExistingPhotos(nextOrder);
  };

  const handleDragCancel = () => {
    setActiveId(null);
  };

  const handleRemoveExisting = (photo) => {
    setOrderedExistingPhotos((prev) => prev.filter((item) => item.id !== photo.id));
    onRemoveExistingPhoto(photo);
  };

  const activePhoto = activeId
    ? orderedExistingPhotos.find((photo) => photo.id === activeId)
    : null;

  return (
    <section className="space-y-6 rounded-2xl border border-slate-200 dark:border-dm-800 bg-slate-50/80 dark:bg-dm-900/40 p-4 shadow-inner sm:p-5">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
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
        className="rounded-2xl border border-dashed border-slate-300 dark:border-dm-700 bg-white dark:bg-dm-900 p-5 text-center transition hover:border-accent-400 hover:bg-accent-50/20 dark:hover:border-accent-500 dark:hover:bg-accent-500/5 sm:p-8 cursor-pointer"
      >
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-3xl bg-slate-100 dark:bg-dm-800 text-slate-700 dark:text-accent-400 shadow-sm">
          <Upload className="h-7 w-7" />
        </div>
        <p className="text-base font-semibold text-slate-900 dark:text-white">
          Arrastra imágenes aquí o haz clic para seleccionarlas
        </p>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = '';
          }}
          className="hidden"
        />
      </div>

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

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {newFiles.map((file) => (
              <div
                key={file.preview}
                className="grid grid-cols-[4rem_1fr] gap-3 rounded-2xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 p-3 shadow-sm sm:grid-cols-[4rem_1fr_auto] sm:items-center"
              >
                <img
                  src={file.preview}
                  alt={file.name}
                  className="h-16 w-16 rounded-2xl object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                  <p className="text-xs text-slate-500 dark:text-dm-400">{formatFileSize(file.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveNewFile(file.preview)}
                  className="col-span-2 inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-dm-700 px-3 text-xs font-semibold text-slate-700 dark:text-dm-300 transition hover:border-rose-300 hover:text-rose-600 sm:col-span-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Quitar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {orderedExistingPhotos.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Fotos existentes</p>
            </div>
            <span className="shrink-0 rounded-full bg-white dark:bg-dm-800 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-dm-300 shadow-sm border border-slate-200/60 dark:border-dm-700">
              {orderedExistingPhotos.length} cargadas
            </span>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <SortableContext
              items={orderedExistingPhotos.map((photo) => photo.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {orderedExistingPhotos.map((photo) => (
                  <SortableExistingPhoto
                    key={photo.id}
                    photo={photo}
                    onRemove={handleRemoveExisting}
                  />
                ))}
              </div>
            </SortableContext>

            <DragOverlay dropAnimation={dropAnimationConfig}>
              {activePhoto ? (
                <figure className="relative overflow-hidden rounded-2xl border-2 border-accent-400 dark:border-accent-500 bg-white dark:bg-dm-900 shadow-2xl scale-105 cursor-grabbing z-50 pointer-events-none transform-gpu will-change-transform">
                  <div className="relative aspect-[4/3] bg-slate-100 dark:bg-dm-800">
                    <img
                      src={activePhoto.url}
                      alt="Foto en movimiento"
                      draggable={false}
                      className="h-full w-full select-none object-cover"
                    />
                    <span className="absolute left-2 top-2 rounded-full bg-accent-500 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white shadow-md">
                      Moviendo
                    </span>
                  </div>

                  <figcaption className="grid grid-cols-[1fr_auto] gap-2 p-2 sm:p-3">
                    <div className="inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-xl border border-accent-300 dark:border-accent-600 bg-accent-50 dark:bg-accent-950/40 px-3 text-sm font-semibold text-accent-700 dark:text-accent-300">
                      <GripVertical className="h-4 w-4 shrink-0" />
                      <span className="hidden sm:inline">Mover</span>
                    </div>

                    <div className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-3 text-sm font-semibold text-slate-400">
                      <Trash2 className="h-4 w-4" />
                      <span className="hidden sm:inline">Eliminar</span>
                    </div>
                  </figcaption>
                </figure>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      )}
    </section>
  );
}

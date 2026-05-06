import { useEffect, useRef, useState } from 'react';
import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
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
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? undefined : transition,
  };

  return (
    <figure
      ref={setNodeRef}
      style={style}
      className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-white transition will-change-transform ${
        isDragging ? 'z-20 shadow-lg ring-2 ring-brand-300' : 'shadow-sm hover:shadow-md'
      }`}
    >
      <div className="relative aspect-[4/3] bg-slate-100">
        <img
          src={photo.url}
          alt="Foto existente"
          draggable={false}
          className="h-full w-full select-none object-cover"
        />
        <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-700 shadow-sm">
          Actual
        </span>
      </div>

      <figcaption className="grid grid-cols-[1fr_auto] gap-2 p-2 sm:p-3">
        <button
          ref={setActivatorNodeRef}
          type="button"
          aria-label="Reordenar foto"
          className="inline-flex h-10 min-w-0 touch-none select-none items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700 transition hover:border-brand-300 hover:text-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-100 active:cursor-grabbing sm:cursor-grab"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Mover</span>
        </button>

        <button
          type="button"
          onClick={() => onRemove(photo)}
          className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-100 bg-rose-50 px-3 text-sm font-semibold text-rose-600 transition hover:border-rose-200 hover:bg-rose-100 focus:outline-none focus:ring-4 focus:ring-rose-100"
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
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { distance: 6 } }),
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

  const handleDragEnd = (event) => {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    const oldIndex = orderedExistingPhotos.findIndex((photo) => photo.id === active.id);
    const newIndex = orderedExistingPhotos.findIndex((photo) => photo.id === over.id);

    if (oldIndex === -1 || newIndex === -1) {
      return;
    }

    const nextOrder = arrayMove(orderedExistingPhotos, oldIndex, newIndex);

    setOrderedExistingPhotos(nextOrder);
    onReorderExistingPhotos(nextOrder);
  };

  const handleRemoveExisting = (photo) => {
    setOrderedExistingPhotos((previous) => previous.filter((item) => item.id !== photo.id));
    onRemoveExistingPhoto(photo);
  };

  return (
    <section className="space-y-6 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 shadow-inner sm:p-5">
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
        className="rounded-2xl border border-dashed border-brand-300 bg-white p-5 text-center transition hover:border-accent-400 hover:bg-accent-50/60 sm:p-8"
      >
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-3xl bg-brand-50 text-brand-700 shadow-sm">
          <Upload className="h-7 w-7" />
        </div>
        <p className="text-base font-semibold text-slate-900">
          Arrastra imágenes aquí o haz clic para seleccionarlas
        </p>
        <p className="mt-2 text-sm text-slate-500">
          JPG, PNG y WEBP recomendados. Puedes agregar varias fotos en una sola tanda.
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
              <p className="text-sm font-semibold text-slate-900">Archivos nuevos</p>
              <p className="text-xs text-slate-500">Se subirán cuando guardes el vehículo.</p>
            </div>
            <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm">
              {newFiles.length} pendientes
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {newFiles.map((file) => (
              <div
                key={file.preview}
                className="grid grid-cols-[4rem_1fr] gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[4rem_1fr_auto] sm:items-center"
              >
                <img
                  src={file.preview}
                  alt={file.name}
                  className="h-16 w-16 rounded-2xl object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{file.name}</p>
                  <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveNewFile(file.preview)}
                  className="col-span-2 inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition hover:border-rose-300 hover:text-rose-600 focus:outline-none focus:ring-4 focus:ring-rose-100 sm:col-span-1"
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
              <p className="text-sm font-semibold text-slate-900">Fotos existentes</p>
              <p className="text-xs text-slate-500">Orden visible en el catálogo.</p>
            </div>
            <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm">
              {orderedExistingPhotos.length} cargadas
            </span>
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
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
          </DndContext>
        </div>
      )}
    </section>
  );
}

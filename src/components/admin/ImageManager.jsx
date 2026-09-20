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

/**
 * Modifier que centra el DragOverlay en el cursor/dedo en todo momento.
 * Equivale a @dnd-kit/modifiers snapCenterToCursor sin instalar el paquete extra.
 * 
 * Cuando el overlay se ancla al top-left del elemento origen, al empezar a mover
 * desde el botón "Mover" (parte inferior de la tarjeta), el overlay completo salta
 * hacia arriba porque su referencia es el top-left de la figura. Este modifier
 * recalcula el transform para que el CENTRO del overlay siempre coincida con
 * la posición actual del puntero/dedo.
 */
function snapCenterToCursor({ transform, draggingNodeRect, activatorEvent }) {
  if (!draggingNodeRect || !activatorEvent) return transform;

  // Coordenadas del cursor en el momento actual del drag
  const activatorCoordinates = {
    x: 'clientX' in activatorEvent ? activatorEvent.clientX : activatorEvent.touches?.[0]?.clientX ?? 0,
    y: 'clientY' in activatorEvent ? activatorEvent.clientY : activatorEvent.touches?.[0]?.clientY ?? 0,
  };

  // Offset desde el top-left del elemento al centro del elemento
  const offsetX = draggingNodeRect.width / 2;
  const offsetY = draggingNodeRect.height / 2;

  // Offset desde el punto de activación (donde hizo click/touch) al cursor actual
  const activatorOffsetX = activatorCoordinates.x - draggingNodeRect.left;
  const activatorOffsetY = activatorCoordinates.y - draggingNodeRect.top;

  return {
    ...transform,
    x: transform.x + offsetX - activatorOffsetX,
    y: transform.y + offsetY - activatorOffsetY,
  };
}

const dropAnimationConfig = {
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0',
      },
    },
  }),
};

function SortableExistingPhoto({ photo, onRemove }) {
  const {
    attributes,
    listeners,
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
      // La figura entera recibe los listeners — no solo el botón
      {...attributes}
      {...listeners}
      className={`relative overflow-hidden rounded-2xl border bg-white dark:bg-dm-900 select-none touch-none ${
        isDragging
          ? 'opacity-0 border-dashed border-accent-400 dark:border-accent-500'
          : 'border-slate-200 dark:border-dm-700 shadow-sm hover:shadow-md transition-shadow cursor-grab active:cursor-grabbing'
      }`}
    >
      <div className="relative aspect-[4/3] bg-slate-100 dark:bg-dm-800 pointer-events-none">
        <img
          src={photo.url}
          alt="Foto existente"
          draggable={false}
          className="h-full w-full select-none object-cover"
        />
        <span className="absolute left-2 top-2 rounded-full bg-white/95 dark:bg-dm-950/95 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-700 dark:text-dm-200 shadow-sm pointer-events-none">
          Actual
        </span>
      </div>

      <figcaption className="grid grid-cols-[1fr_auto] gap-2 p-2 sm:p-3">
        {/* Botón visual de hint — los listeners van en la figura entera */}
        <div
          aria-hidden="true"
          className="inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-3 text-sm font-semibold text-slate-500 dark:text-dm-400 pointer-events-none select-none"
        >
          <GripVertical className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Mantené para mover</span>
        </div>

        <button
          type="button"
          // stopPropagation: el click en eliminar no activa el drag del padre
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(photo);
          }}
          className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 text-sm font-semibold text-rose-600 dark:text-rose-400 transition hover:bg-rose-100 dark:hover:bg-rose-500/20 cursor-pointer touch-auto"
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
    useSensor(MouseSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        // Delay suficiente para diferenciar scroll de intención de drag
        delay: 200,
        tolerance: 8,
      },
    }),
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
                    isActive={photo.id === activeId}
                  />
                ))}
              </div>
            </SortableContext>

            {/* DragOverlay: miniatura flotante centrada en el cursor (comportamiento iOS) */}
            <DragOverlay
              dropAnimation={dropAnimationConfig}
              modifiers={[snapCenterToCursor]}
            >
              {activePhoto ? (
                <figure
                  className="relative overflow-hidden rounded-2xl border-2 border-accent-400 dark:border-accent-500 bg-white dark:bg-dm-900 shadow-2xl shadow-accent-500/30 scale-90 cursor-grabbing z-50 pointer-events-none transform-gpu will-change-transform"
                  style={{ width: '100%' }}
                >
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
                </figure>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      )}
    </section>
  );
}

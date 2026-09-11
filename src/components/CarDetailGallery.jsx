import { useEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { motion } from 'framer-motion';
import CarLightbox from './CarLightbox.jsx';
import { trackCarPhotoNavigation } from '../lib/analytics.js';

export default function CarDetailGallery({
  photos = [],
  marca = '',
  modelo = '',
  carId = '',
  primaryPhoto = '',
}) {
  const [selectedImage, setSelectedImage] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const mainImageRef = useRef(null);

  useEffect(() => {
    setSelectedImage(0);
  }, [carId]);

  const displayPhotos = photos.length > 0 ? photos : [primaryPhoto].filter(Boolean);
  const activePhoto = displayPhotos[selectedImage] || primaryPhoto || '';

  // Desplaza la vista suavemente hacia la foto principal (ideal para móviles)
  const scrollToMainPhoto = () => {
    if (!mainImageRef.current) return;
    const rect = mainImageRef.current.getBoundingClientRect();
    // Altura del header pegajoso superior
    const navOffset = 90;
    const targetY = window.scrollY + rect.top - navOffset;

    window.scrollTo({
      top: Math.max(0, targetY),
      behavior: 'smooth',
    });
  };

  const handleThumbnailClick = (index, e) => {
    e?.preventDefault();

    // Si la foto ya estaba seleccionada y el usuario vuelve a tocarla, abrir pantalla completa
    if (selectedImage === index) {
      setIsLightboxOpen(true);
      return;
    }

    // Cambiar la foto activa y subir la vista a la foto principal para guiar al usuario
    setSelectedImage(index);
    trackCarPhotoNavigation({
      carId,
      carTitle: `${marca} ${modelo}`.trim(),
      photoIndex: index + 1,
      totalPhotos: displayPhotos.length,
      method: 'thumbnail',
    });
    scrollToMainPhoto();
  };

  const handleDirectZoom = (index, e) => {
    e?.stopPropagation();
    setSelectedImage(index);
    trackCarPhotoNavigation({
      carId,
      carTitle: `${marca} ${modelo}`.trim(),
      photoIndex: index + 1,
      totalPhotos: displayPhotos.length,
      method: 'thumbnail',
    });
    setIsLightboxOpen(true);
  };

  return (
    <>
      <div className="space-y-4">
        {/* Imagen principal con click para abrir pantalla completa */}
        <div
          ref={mainImageRef}
          role="button"
          tabIndex={0}
          onClick={() => activePhoto && setIsLightboxOpen(true)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && activePhoto) {
              e.preventDefault();
              setIsLightboxOpen(true);
            }
          }}
          className="group relative cursor-zoom-in overflow-hidden rounded-[2rem] border border-slate-200/80 dark:border-dm-800 bg-white dark:bg-dm-950 shadow-md select-none scroll-mt-24"
          title="Haz clic para ver en pantalla completa"
        >
          <motion.img
            key={activePhoto}
            src={activePhoto}
            alt={`${marca} ${modelo}`}
            initial={{ opacity: 0.85, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="aspect-[4/3] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />

          {/* Badge flotante de zoom en la foto principal */}
          {activePhoto && (
            <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 px-3 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition-all group-hover:bg-slate-950/90 group-hover:scale-105">
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Ver en pantalla completa</span>
            </div>
          )}
        </div>

        {/* Miniaturas de fotos */}
        {displayPhotos.length > 1 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {displayPhotos.map((photo, index) => {
              const isSelected = index === selectedImage;
              return (
                <div
                  key={`${carId}-detail-photo-${index}`}
                  className="relative group/thumb"
                >
                  <button
                    type="button"
                    onClick={(e) => handleThumbnailClick(index, e)}
                    className={`w-full overflow-hidden rounded-2xl border bg-white dark:bg-dm-950 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${
                      isSelected
                        ? 'border-accent-500 ring-4 ring-accent-500/20 dark:border-accent-400'
                        : 'border-slate-200 dark:border-dm-800 opacity-70 hover:opacity-100'
                    }`}
                    title={
                      isSelected
                        ? 'Toca de nuevo para pantalla completa'
                        : 'Ver esta foto arriba'
                    }
                  >
                    <img
                      src={photo}
                      alt={`${marca} ${modelo} foto ${index + 1}`}
                      className="aspect-[4/3] w-full object-cover"
                      loading="lazy"
                    />
                  </button>

                  {/* Botón de acceso directo a pantalla completa en la miniatura */}
                  <button
                    type="button"
                    onClick={(e) => handleDirectZoom(index, e)}
                    aria-label={`Ampliar foto ${index + 1}`}
                    className="absolute top-2 right-2 p-1.5 rounded-xl bg-slate-950/75 text-white opacity-80 sm:opacity-0 sm:group-hover/thumb:opacity-100 transition-opacity hover:bg-slate-950/95 shadow-md backdrop-blur-sm"
                    title="Ampliar a pantalla completa"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Lightbox / Visor de pantalla completa */}
      <CarLightbox
        isOpen={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
        photos={displayPhotos}
        currentIndex={selectedImage}
        onNavigate={(nextIndex) => setSelectedImage(nextIndex)}
        autoTitle={`${marca} ${modelo}`}
        totalCount={displayPhotos.length}
        carId={carId}
      />
    </>
  );
}

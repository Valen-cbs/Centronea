import { useEffect, useState } from 'react';
import { DEFAULT_CAR_IMAGE_URL } from '../lib/storage.js';

export default function CarDetailGallery({
  photos = [],
  marca = '',
  modelo = '',
  carId = '',
  primaryPhoto = '',
}) {
  const [selectedImage, setSelectedImage] = useState(0);

  useEffect(() => {
    setSelectedImage(0);
  }, [carId]);

  const activePhoto = photos[selectedImage] || primaryPhoto || DEFAULT_CAR_IMAGE_URL;

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-[2rem] border border-slate-200/80 dark:border-dm-800 bg-white dark:bg-dm-950 shadow-md">
        <img
          src={activePhoto}
          alt={`${marca} ${modelo}`}
          className="aspect-[4/3] w-full object-cover"
        />
      </div>

      {photos.length > 1 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map((photo, index) => (
            <button
              key={`${carId}-detail-photo-${index}`}
              type="button"
              onClick={() => setSelectedImage(index)}
              className={`overflow-hidden rounded-2xl border bg-white dark:bg-dm-950 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                index === selectedImage
                  ? 'border-accent-500 ring-4 ring-accent-500/20 dark:border-accent-400'
                  : 'border-slate-200 dark:border-dm-800 opacity-70 hover:opacity-100'
              }`}
            >
              <img
                src={photo}
                alt={`${marca} ${modelo} foto ${index + 1}`}
                className="aspect-[4/3] w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

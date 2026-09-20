import { useNavigate } from 'react-router-dom';
import heroImage from '../assets/hero-car.webp';

export default function HeroSlide({ car, priority = false }) {
  const navigate = useNavigate();
  const imageUrl = car.fotos?.[0] || heroImage;
  return (
    <div onClick={() => navigate(`/auto/${car.id}`, { state: { auto: car } })}
      className="relative h-full w-full cursor-pointer group select-none overflow-hidden"
      style={{ contain: 'paint' }}
    >
      {/* Imagen principal de fondo con optimización de LCP */}
      <img
        src={imageUrl}
        alt={`${car.marca} ${car.modelo}`}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding={priority ? 'sync' : 'async'}
        className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
      />

      {/* Degradado oscuro para máxima legibilidad */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10 sm:from-black/80 sm:via-black/20 sm:to-transparent pointer-events-none" />

      {/* Información del auto en el slide */}
      <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8 md:p-12 z-10 pointer-events-none">
        <div className="max-w-2xl transform transition-transform duration-300 group-hover:translate-x-1">
          <h2 className="font-['Fraunces'] text-2xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white drop-shadow-md leading-tight">
            {car.marca}{' '}
            <span className="text-accent-400 font-semibold">
              {car.modelo}
            </span>
          </h2>
          <p className="mt-1 sm:mt-1.5 text-xs sm:text-sm md:text-base font-medium text-slate-300 drop-shadow">
            Año {car.anio}
          </p>
        </div>
      </div>
    </div>
  );
}

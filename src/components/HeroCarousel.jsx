import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
import HeroSlide from './HeroSlide.jsx';

export default function HeroCarousel({ cars }) {
  return (
    <Swiper modules={[Autoplay, Pagination]}
      pagination={{ clickable: true, dynamicBullets: true }}
      autoplay={{ delay: 6000, disableOnInteraction: false }}
      speed={800} loop className="w-full h-full">
      {cars.map((car, index) => (
        <SwiperSlide key={car.id}>
          <HeroSlide car={car} priority={index === 0} />
        </SwiperSlide>
      ))}
    </Swiper>
  );
}

import { useEffect, useState } from 'react';
import type { LightboxProps } from './CarLightbox.jsx';
import { getLoadedCarLightbox, loadCarLightbox } from '../lib/loadCarLightbox.js';

export default function LazyCarLightbox(props: LightboxProps) {
  const [Lightbox, setLightbox] = useState(getLoadedCarLightbox);
  const { onClose } = props;

  useEffect(() => {
    if (Lightbox) return;
    let active = true;
    void loadCarLightbox().then(module => {
      if (active) setLightbox(() => module.default);
    }).catch(error => {
      if (active) {
        console.error('No se pudo cargar el visor de fotos.', error);
        onClose();
      }
    });
    return () => { active = false; };
  }, [Lightbox, onClose]);

  return Lightbox ? <Lightbox {...props} /> : <span className="sr-only" role="status">Abriendo fotos…</span>;
}

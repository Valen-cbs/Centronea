import { useEffect } from 'react';

const DEFAULT_TITLE = 'Centronea - Autos Nuevos y Usados';
const DEFAULT_DESC =
  'Centronea, catálogo de venta de autos nuevos y usados en Resistencia, Chaco. Encontrá tu próximo vehículo con financiación y permuta.';
const DEFAULT_IMAGE = 'https://centronea.com/og-image.webp';
const DEFAULT_URL = 'https://centronea.com/';

function setMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  let element = document.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attrName, attrValue);
    document.head.appendChild(element);
  }
  if (element.getAttribute('content') !== content) {
    element.setAttribute('content', content);
  }
}

function setCanonical(url: string) {
  let element = document.querySelector('link[rel="canonical"]');
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', 'canonical');
    document.head.appendChild(element);
  }
  if (element.getAttribute('href') !== url) {
    element.setAttribute('href', url);
  }
}

function setJsonLd(schemaData: object | null) {
  const SCRIPT_ID = 'centronea-schema-jsonld';
  let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  if (!schemaData) {
    if (script) script.remove();
    return;
  }
  const jsonString = JSON.stringify(schemaData);
  if (!script) {
    script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.type = 'application/ld+json';
    script.textContent = jsonString;
    document.head.appendChild(script);
  } else if (script.textContent !== jsonString) {
    script.textContent = jsonString;
  }
}

/**
 * @typedef {object} PageSeoOptions
 * @property {string} [title]
 * @property {string} [description]
 * @property {string} [canonicalUrl]
 * @property {string} [ogImage]
 * @property {object} [schemaData]
 */

/**
 * Hook para gestión dinámica de SEO, Open Graph y Schema.org JSON-LD en cliente.
 * @param {PageSeoOptions} [options]
 */
export function usePageSeo({
  title,
  description,
  canonicalUrl,
  ogImage,
  schemaData,
}: { title?: string; description?: string; canonicalUrl?: string; ogImage?: string; schemaData?: object | null } = {}) {
  useEffect(() => {
    const finalTitle = title
      ? (title.includes('Centronea') ? title : `${title} | Centronea`)
      : DEFAULT_TITLE;
    const finalDesc = description || DEFAULT_DESC;
    const finalImage = ogImage || DEFAULT_IMAGE;
    const finalUrl = canonicalUrl || DEFAULT_URL;

    if (document.title !== finalTitle) {
      document.title = finalTitle;
    }
    setMetaTag('name', 'description', finalDesc);
    setMetaTag('property', 'og:title', finalTitle);
    setMetaTag('property', 'og:description', finalDesc);
    setMetaTag('property', 'og:image', finalImage);
    setMetaTag('property', 'og:url', finalUrl);
    setCanonical(finalUrl);

    if (schemaData) {
      setJsonLd(schemaData);
    }

    return () => {
      document.title = DEFAULT_TITLE;
      setMetaTag('name', 'description', DEFAULT_DESC);
      setMetaTag('property', 'og:title', DEFAULT_TITLE);
      setMetaTag('property', 'og:description', DEFAULT_DESC);
      setMetaTag('property', 'og:image', DEFAULT_IMAGE);
      setMetaTag('property', 'og:url', DEFAULT_URL);
      setCanonical(DEFAULT_URL);
      setJsonLd(null);
    };
  }, [title, description, canonicalUrl, ogImage, schemaData]);
}

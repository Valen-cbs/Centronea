import type { VercelConfig } from '@vercel/config/v1';
import { parsePhotoBase } from './shared/photoBase.ts';
import { THUMBNAIL_SIZE, LEGACY_THUMBNAIL_QUALITY } from './shared/photoVariants.ts';

const photoBase = process.env.R2_PUBLIC_URL?.trim();
const base = photoBase ? parsePhotoBase(photoBase) : null;
const escapePattern = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const config: VercelConfig = {
  images: {
    sizes: [THUMBNAIL_SIZE],
    qualities: [LEGACY_THUMBNAIL_QUALITY],
    domains: [],
    localPatterns: [],
    remotePatterns: base ? [{
      protocol: 'https',
      hostname: '^' + escapePattern(base.hostname) + '$',
      port: base.port,
      pathname: '^' + escapePattern(base.pathname) + 'autos/.+$',
      search: '',
    }] : [],
    formats: ['image/webp'],
  },
  "buildCommand": "node --experimental-strip-types scripts/check-admin-operation-schema.mts && npm run build",
  "regions": ["gru1"],
  "crons": [
    {
      "path": "/api/autos?action=maintenance",
      "schedule": "0 10 * * *"
    }
  ],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "Content-Security-Policy", "value": "object-src 'none'; base-uri 'self'; frame-ancestors 'none'" },
        { "key": "Permissions-Policy", "value": "camera=(), geolocation=(), microphone=(self)" }
      ]
    },
    {
      "source": "/assets/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    },
    {
      "source": "/(index\\.html|)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }
      ]
    },
    {
      "source": "/(favicon.*|.*\\.svg|.*\\.ico|.*\\.png|.*\\.webp|manifest\\.json|robots\\.txt)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=86400, stale-while-revalidate=604800" }
      ]
    },
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Frame-Options", "value": "SAMEORIGIN" },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(self), geolocation=()" },
        { "key": "Strict-Transport-Security", "value": "max-age=63072000; includeSubDomains; preload" }
      ]
    }
  ],
  "rewrites": [
    {
      "source": "/sitemap.xml",
      "destination": "/api/sitemap"
    },
    {
      "source": "/api/autos/:id/fotos",
      "destination": "/api/autos/:id?fotosOnly=1"
    },
    {
      "source": "/auto/:id",
      "has": [
        {
          "type": "header",
          "key": "user-agent",
          "value": "(?i).*(facebookexternalhit|Facebot|Twitterbot|TelegramBot|WhatsApp|LinkedInBot|Discordbot|Slackbot).*"
        }
      ],
      "destination": "/api/og-preview?id=:id"
    },
    {
      "source": "/((?!api/|_vercel/image).*)",
      "destination": "/index.html"
    }
  ]
};

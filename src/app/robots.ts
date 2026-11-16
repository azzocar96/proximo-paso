import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';

// Sustituye a public/robots.txt, que tenía el dominio escrito a mano.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/liderazgo', '/api', '/a/', '/autorizar/'] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}

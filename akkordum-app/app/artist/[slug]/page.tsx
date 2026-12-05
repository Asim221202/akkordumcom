import { notFound, permanentRedirect } from 'next/navigation';
import { getAllCatalogData } from '@/src/db/repository';
import { buildArtistPath, findArtistByUrlSlug } from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface LegacyArtistRedirectProps {
  params: Promise<{ slug: string }>;
}

export default async function LegacyArtistRedirectPage({
  params,
}: LegacyArtistRedirectProps) {
  const { slug } = await params;
  if (!slug || slug.includes('.')) {
    notFound();
  }

  const catalog = await getAllCatalogData();
  const artist = findArtistByUrlSlug(catalog.artists, slug);
  if (!artist) {
    notFound();
  }

  permanentRedirect(buildArtistPath(artist));
}

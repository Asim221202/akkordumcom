import type { MetadataRoute } from 'next';
import { getAllCatalogData } from '@/src/db/repository';
import { buildArtistPath, buildSongPath, getSiteBaseUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteBaseUrl();
  const catalog = await getAllCatalogData();

  const entries: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${baseUrl}/ifacilar`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/albomlar`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/akkordlar`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
  ];

  for (const artist of catalog.artists) {
    const artistUrl = `${baseUrl}${buildArtistPath(artist)}`;
    entries.push({
      url: artistUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
      ...(artist.coverUrl && /^https?:\/\//i.test(artist.coverUrl)
        ? { images: [artist.coverUrl] }
        : {}),
    });
  }

  for (const song of catalog.songs) {
    const songUrl = `${baseUrl}${buildSongPath(song, catalog.songs)}`;
    const parsedDate = song.createdAt ? new Date(song.createdAt) : new Date();
    const lastModified = Number.isNaN(parsedDate.getTime())
      ? new Date()
      : parsedDate;
    const cover = song.coverUrl || song.albumCoverUrl || song.artistCoverUrl;

    entries.push({
      url: songUrl,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
      ...(cover && /^https?:\/\//i.test(cover) ? { images: [cover] } : {}),
    });
  }

  return entries;
}

import type { Config, Context } from '@netlify/functions';
import { getUser } from '@netlify/identity';
import { getStore } from '@netlify/blobs';
import { and, asc, desc, eq, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { entries, type Photo } from '../../db/schema.ts';
import { canManage, entryData, imageType, maxBytes, maxPhotos } from '../../collection-rules.mjs';

const privateHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const publicFields = {
  id: entries.id, kind: entries.kind, title: entries.title, category: entries.category,
  description: entries.description, tags: entries.tags, source: entries.source, photos: entries.photos, date: entries.date,
};
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function photoId(photo: Photo) {
  return photo.key.split('/').at(-1);
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: privateHeaders });
}

function error(message: string, status: number) {
  return json({ error: message }, status);
}

function images() {
  return getStore({ name: 'durfboot-beelden', consistency: 'strong' });
}

async function clean(photos: Photo[], scope: string) {
  await Promise.allSettled(photos.filter(photo => photo.key.startsWith(`${scope}/`)).map(async photo => {
    await images().delete(photo.key);
  }));
}

export default async (request: Request, context: Context) => {
  const url = new URL(request.url);
  const params = url.searchParams;
  const admin = params.get('beheer') === '1';
  const read = request.method === 'GET';
  const id = params.get('id');
  const selectedPhoto = params.get('foto');
  const scope = context?.deploy?.context === 'production' ? 'live' : 'preview';

  try {
    if (!read && !['POST', 'DELETE'].includes(request.method)) return error('Methode niet ondersteund.', 405);
    if (!read && request.headers.get('Origin') !== url.origin) return error('Herkomst niet toegestaan.', 403);
    if ((admin || !read) && !canManage(await getUser())) return error('Geen toegang tot beheer.', 403);
    if (id !== null && !uuid.test(id)) return error('Item niet gevonden.', 404);
    if (read && params.has('sessie') && admin) return json({ beheer: true });

    if (read && selectedPhoto !== null) {
      if (!id || !uuid.test(selectedPhoto)) return error('Foto niet gevonden.', 404);
      const [entry] = await db.select({ photos: entries.photos }).from(entries)
        .where(and(eq(entries.id, id), admin ? undefined : eq(entries.visible, true)));
      const photo = entry?.photos.find(photo => photoId(photo) === selectedPhoto);
      if (!photo || !extensions[photo.type]) return error('Foto niet gevonden.', 404);
      const data = await images().get(photo.key, { type: 'arrayBuffer' });
      if (!data) return error('Foto niet gevonden.', 404);
      return new Response(data, { headers: {
        ...privateHeaders, 'Content-Type': photo.type,
        'Content-Disposition': `${params.has('download') ? 'attachment' : 'inline'}; filename="durfboot-${selectedPhoto}.${extensions[photo.type]}"`,
      } });
    }

    if (read) {
      const kind = params.get('type');
      if (admin) {
        const rows = await db.select().from(entries).orderBy(desc(entries.date), asc(entries.title));
        return json(rows.map(entry => ({ ...entry, photos: entry.photos.map(photo => ({ alt: photo.alt, id: photoId(photo) })) })));
      }
      if (kind !== 'logboek' && kind !== 'beeldbank') return error('Kies logboek of beeldbank.', 400);
      const collection = kind === 'logboek' ? eq(entries.kind, kind) : or(eq(entries.kind, kind), eq(entries.inGallery, true));
      const rows = await db.select(publicFields).from(entries)
        .where(and(eq(entries.visible, true), collection)).orderBy(desc(entries.date), asc(entries.title));
      return json(rows.map(entry => ({ ...entry, photos: entry.photos.map(photo => ({ alt: photo.alt, id: photoId(photo) })) })));
    }

    const [existing] = id ? await db.select().from(entries).where(eq(entries.id, id)) : [];
    if (id && !existing) return error('Item niet gevonden.', 404);
    if (request.method === 'DELETE') {
      if (!existing) return error('Item niet gevonden.', 404);
      if (params.get('versie') !== String(existing.revision)) return error('Dit item is intussen gewijzigd. Vernieuw de lijst.', 409);
      const deleted = await db.delete(entries).where(and(eq(entries.id, existing.id), eq(entries.revision, existing.revision))).returning();
      if (!deleted.length) return error('Dit item is intussen gewijzigd. Vernieuw de lijst.', 409);
      await clean(existing.photos, scope);
      return json({ ok: true });
    }

    if (Number(request.headers.get('Content-Length')) > maxBytes + 80_000) return error('Gebruik maximaal 3 MB aan nieuwe foto’s per keer.', 413);
    let data;
    let form: FormData;
    try {
      form = await request.formData();
      data = entryData(form);
    } catch (cause) {
      return error(cause instanceof TypeError ? 'Ongeldig formulier.' : (cause as Error).message, 400);
    }
    if (existing && form.get('revision') !== String(existing.revision)) return error('Dit item is intussen gewijzigd. Vernieuw de lijst.', 409);

    const remove = new Set(form.getAll('remove'));
    const kept = (existing?.photos ?? []).filter((_, index) => !remove.has(String(index)));
    const files = form.getAll('photos');
    if (kept.length + files.length > maxPhotos) return error('Gebruik maximaal zes foto’s per item.', 400);
    if (files.some(file => !(file instanceof File))) return error('Ongeldige foto.', 400);
    if ((files as File[]).reduce((sum, file) => sum + file.size, 0) > maxBytes) return error('Gebruik maximaal 3 MB aan nieuwe foto’s per keer.', 413);
    const uploads = [];
    for (const [index, file] of (files as File[]).entries()) {
      const buffer = await file.arrayBuffer();
      const type = imageType(new Uint8Array(buffer));
      const alt = form.get(`alt-${index}`);
      if (!type || typeof alt !== 'string' || !alt.trim() || alt.length > 220) return error('Gebruik JPG, PNG of WebP en beschrijf elke foto kort.', 400);
      uploads.push({ buffer, photo: { key: `${scope}/${crypto.randomUUID()}`, type, alt: alt.trim() } });
    }

    const added: Photo[] = [];
    try {
      for (const { buffer, photo } of uploads) {
        added.push(photo);
        await images().set(photo.key, buffer);
      }
      const values = { ...data, kind: data.kind as 'beeldbank' | 'logboek', photos: [...kept, ...added] };
      if (!existing) {
        const [created] = await db.insert(entries).values(values).returning({ id: entries.id });
        return json(created, 201);
      }
      const [updated] = await db.update(entries).set({ ...values, revision: existing.revision + 1 })
        .where(and(eq(entries.id, existing.id), eq(entries.revision, existing.revision))).returning({ id: entries.id });
      if (!updated) {
        await clean(added, scope);
        return error('Dit item is intussen gewijzigd. Vernieuw de lijst.', 409);
      }
      await clean(existing.photos.filter(photo => !kept.includes(photo)), scope);
      return json(updated);
    } catch (cause) {
      await clean(added, scope);
      throw cause;
    }
  } catch {
    console.error('Durfboot: collectieaanvraag mislukt.');
    return error('De collectie is tijdelijk niet bereikbaar. Probeer het later opnieuw.', 503);
  }
};

export const config: Config = { path: '/api/collectie' };

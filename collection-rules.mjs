export const ownerEmail = 'bgmkoot@gmail.com';
export const categories = ['Bouwverslag', 'Werkzaamheden', 'Techniek', 'Vaarverhaal'];
export const maxBytes = 3_000_000;
export const maxPhotos = 6;

export function canManage(user) {
  return Boolean(user?.confirmedAt && user.email?.toLowerCase() === ownerEmail);
}

export function validSource(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function imageType(bytes) {
  const matches = (offset, signature) => signature.every((byte, index) => bytes[offset + index] === byte);
  const ascii = (offset, value) => matches(offset, Array.from(value, character => character.charCodeAt(0)));
  if (bytes.length < 16) return '';
  if (matches(0, [255, 216, 255])) return 'image/jpeg';
  if (matches(0, [137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp';
  return '';
}

export function entryData(form) {
  function field(key, limit) {
    const value = form.get(key);
    if (value === null) return '';
    if (typeof value !== 'string' || value.length > limit) throw new Error('Een veld is te lang of ongeldig.');
    return value.trim();
  }
  const kind = field('kind', 12);
  const title = field('title', 160);
  const category = field('category', 32);
  const day = field('date', 10);
  const date = `${day}T00:00:00.000Z`;
  const parsedDate = new Date(date);
  const sourceInput = field('source', 2048);
  const source = validSource(sourceInput);
  if (!title || !['beeldbank', 'logboek'].includes(kind) || (kind === 'logboek' && !categories.includes(category))) {
    throw new Error('Vul een titel en het juiste type in. Kies voor een logboekbericht ook een rubriek.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000') || !Number.isFinite(+parsedDate) || parsedDate.toISOString() !== date) {
    throw new Error('Vul een geldige datum in.');
  }
  if (sourceInput && !source) throw new Error('Gebruik een bronlink die begint met https:// of http://.');
  const tags = [...new Set(field('tags', 400).split(',').map(tag => tag.trim().toLocaleLowerCase('nl')).filter(Boolean))];
  if (tags.length > 15 || tags.some(tag => tag.length > 40)) throw new Error('Gebruik maximaal 15 labels van elk 40 tekens.');
  return {
    kind, title, category: kind === 'logboek' ? category : '', date, source, tags,
    description: field('description', 12000), notes: field('notes', 6000),
    visible: form.get('visible') === 'on', inGallery: kind === 'logboek' && form.get('inGallery') === 'on',
  };
}

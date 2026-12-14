import { validSource } from './collection-rules.mjs';

export function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

export function photoUrl(entry, photo, options = {}) {
  const params = new URLSearchParams({ id: entry.id, foto: photo.id, ...options });
  return `/api/collectie?${params}`;
}

export async function api(params, init) {
  const response = await fetch(`/api/collectie?${new URLSearchParams(params)}`, init);
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(result?.error ?? 'De collectie is tijdelijk niet bereikbaar. Probeer het later opnieuw.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function photoFigure(entry, photo) {
  const figure = node('figure');
  const button = node('button', '', 'photo-open');
  button.type = 'button';
  button.setAttribute('aria-label', `Vergroot foto: ${photo.alt}`);
  const img = node('img');
  img.src = photoUrl(entry, photo);
  img.alt = photo.alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  button.append(img);
  const actions = node('figcaption', '', 'photo-actions');
  const download = node('a', 'Download foto');
  download.href = photoUrl(entry, photo, { download: '1' });
  download.setAttribute('aria-label', `Download foto: ${photo.alt}`);
  actions.append(download);
  button.addEventListener('click', () => {
    const dialog = node('dialog', '', 'photo-dialog');
    dialog.setAttribute('aria-label', 'Vergrote foto');
    const bar = node('div', '', 'link-row');
    const close = node('button', 'Sluiten', 'button button--outline');
    const full = node('img');
    full.src = img.src;
    full.alt = photo.alt;
    close.addEventListener('click', () => dialog.close());
    bar.append(download.cloneNode(true), close);
    dialog.append(bar, full, node('p', photo.alt));
    document.body.append(dialog);
    dialog.addEventListener('close', () => { dialog.remove(); button.focus(); }, { once: true });
    dialog.showModal();
    close.focus();
  });
  figure.append(button, actions);
  return figure;
}

function card(entry) {
  const article = node('article', '', 'entry-card');
  const date = new Date(`${entry.date.slice(0, 10)}T00:00:00Z`);
  const metadata = node('p', '', 'entry-meta');
  if (entry.category) metadata.append(`${entry.category} · `);
  const time = node('time', new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeZone: 'UTC' }).format(date));
  time.dateTime = entry.date.slice(0, 10);
  metadata.append(time);
  article.append(metadata, node('h3', entry.title));
  if (entry.photos.length) {
    const photos = node('div', '', 'entry-photos');
    photos.append(...entry.photos.map(photo => photoFigure(entry, photo)));
    article.append(photos);
  }
  if (entry.description) article.append(node('p', entry.description, 'entry-copy'));
  const source = validSource(entry.source);
  if (source) {
    const link = node('a', 'Open de bron');
    link.href = source;
    link.rel = 'noreferrer';
    article.append(link);
  }
  if (entry.tags.length) {
    const list = node('ul', '', 'entry-tags');
    list.setAttribute('aria-label', 'Labels');
    list.append(...entry.tags.map(tag => node('li', tag)));
    article.append(list);
  }
  return article;
}

function options(select, values) {
  if (!select) return;
  const sorted = [...new Set(values.filter(Boolean))].sort((first, second) => first.localeCompare(second, 'nl'));
  for (const value of sorted) select.add(new Option(value, value));
}

async function list(root) {
  const type = root.dataset.collection;
  const status = root.querySelector('[data-status]');
  const list = root.querySelector('[data-entries]');
  const search = root.querySelector('[data-search]');
  const tag = root.querySelector('[data-tag]');
  const category = root.querySelector('[data-category]');
  status.textContent = type === 'logboek' ? 'Logboek laden…' : 'Beeldbank laden…';
  try {
    const entries = await api({ type });
    if (!entries.length) {
      status.textContent = type === 'logboek' ? 'Er zijn nog geen logboekberichten.' : 'Er zijn nog geen openbare items in de beeldbank.';
      return;
    }
    options(tag, entries.flatMap(entry => entry.tags));
    options(category, entries.map(entry => entry.category));
    root.querySelector('.collection-filters').hidden = false;
    const cards = entries.map(card);
    function filter() {
      const words = search?.value.toLocaleLowerCase('nl').trim().split(/\s+/).filter(Boolean) ?? [];
      let shown = 0;
      entries.forEach((entry, index) => {
        const content = [entry.title, entry.description, entry.source, ...entry.tags].join(' ').toLocaleLowerCase('nl');
        const matches = (!tag?.value || entry.tags.includes(tag.value)) && (!category?.value || entry.category === category.value) && words.every(word => content.includes(word));
        cards[index].hidden = !matches;
        if (matches) shown++;
      });
      status.textContent = shown ? `${shown} ${shown === 1 ? 'item' : 'items'}` : 'Geen items die bij je selectie passen.';
    }
    list.append(...cards);
    search?.addEventListener('input', filter);
    tag?.addEventListener('change', filter);
    category?.addEventListener('change', filter);
    filter();
  } catch (error) {
    status.textContent = error.message;
  }
}

document.querySelectorAll('[data-collection]').forEach(list);

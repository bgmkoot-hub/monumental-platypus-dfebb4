import { getUser, handleAuthCallback, login, logout, requestPasswordRecovery, signup, updateUser } from '@netlify/identity';
import { api, node, photoUrl } from '../collectie.js';
import { categories, maxBytes, maxPhotos, ownerEmail } from '../collection-rules.mjs';

const find = id => document.getElementById(id);
const loginForm = find('login');
const resetForm = find('reset');
const workspace = find('workspace');
const editor = find('editor');
const authStatus = find('auth-status');
const status = find('edit-status');
const fields = editor.elements;
const saved = find('saved-entries');
const drop = find('drop-zone');
const fileInput = find('photos');
const adminParams = { beheer: '1' };
let entries = [];
let selected;
let uploads = [];
let busy = false;

for (const category of categories) fields.category.add(new Option(category, category));

function showKind() {
  const logbook = fields.kind.value === 'logboek';
  find('category-field').hidden = !logbook;
  find('gallery-field').hidden = !logbook;
}

function markActive() {
  for (const button of saved.querySelectorAll('button')) {
    if (button.dataset.id === selected?.id) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }
}

function openEditor(entry, focus = false) {
  selected = entry;
  uploads = [];
  fileInput.value = '';
  editor.reset();
  status.textContent = '';
  find('editor-title').textContent = entry ? 'Item bewerken' : 'Nieuw item';
  find('delete-entry').hidden = !entry;
  fields.date.value = entry?.date.slice(0, 10) ?? new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });
  if (entry) {
    for (const key of ['kind', 'title', 'description', 'notes', 'source']) fields[key].value = entry[key];
    fields.category.value = entry.category || categories[0];
    fields.tags.value = entry.tags.join(', ');
    fields.visible.checked = entry.visible;
    fields.inGallery.checked = entry.inGallery;
  }
  const photos = find('existing-photos');
  photos.replaceChildren();
  entry?.photos.forEach((photo, index) => {
    const row = node('div', '', 'link-row');
    const img = node('img');
    img.src = photoUrl(entry, photo, adminParams);
    img.alt = photo.alt;
    img.loading = 'lazy';
    const label = node('label', '', 'check-field');
    const remove = node('input');
    remove.type = 'checkbox';
    remove.name = 'remove';
    remove.value = String(index);
    label.append(remove, `Verwijder: ${photo.alt}`);
    row.append(img, label);
    photos.append(row);
  });
  showKind();
  renderUploads();
  markActive();
  if (focus) find('editor-title').focus();
}

async function loadEntries(id) {
  entries = await api(adminParams);
  saved.replaceChildren();
  for (const entry of entries) {
    const item = node('li');
    const button = node('button', entry.title, 'manage-entry');
    button.type = 'button';
    button.dataset.id = entry.id;
    button.append(node('small', `${entry.kind === 'logboek' ? 'Logboek' : 'Beeldbank'} · ${entry.visible ? 'Openbaar' : 'Verborgen'}`));
    button.addEventListener('click', () => { if (!busy) openEditor(entry, true); });
    item.append(button);
    saved.append(item);
  }
  if (!entries.length) saved.append(node('li', 'Nog geen items.'));
  openEditor(entries.find(entry => entry.id === id));
}

async function session() {
  const user = await getUser();
  if (!user) {
    loginForm.hidden = false;
    return;
  }
  try {
    await api({ ...adminParams, sessie: '1' });
  } catch (error) {
    if (error.status !== 403) throw error;
    await logout();
    loginForm.hidden = false;
    authStatus.textContent = 'Dit account heeft geen toegang tot beheer.';
    return;
  }
  await loadEntries();
  loginForm.hidden = true;
  resetForm.hidden = true;
  workspace.hidden = false;
  authStatus.textContent = '';
}

function authAction(action) {
  return async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    authStatus.textContent = 'Even geduld…';
    try { await action(); }
    catch { authStatus.textContent = 'Dit is niet gelukt. Controleer je gegevens en probeer het opnieuw.'; }
    finally { busy = false; }
  };
}

function ownerAddress() {
  return loginForm.elements.email.value.trim().toLowerCase() === ownerEmail;
}

loginForm.addEventListener('submit', authAction(async () => {
  if (!ownerAddress()) {
    authStatus.textContent = 'Dit account heeft geen toegang tot beheer.';
    return;
  }
  await login(ownerEmail, loginForm.elements.password.value);
  loginForm.elements.password.value = '';
  await session();
}));

find('activate').addEventListener('click', authAction(async () => {
  const password = loginForm.elements.password.value;
  if (!ownerAddress() || password.length < 8) {
    authStatus.textContent = 'Vul het beheeradres en een wachtwoord van minimaal acht tekens in.';
    return;
  }
  await signup(ownerEmail, password);
  loginForm.elements.password.value = '';
  authStatus.textContent = 'Controleer de inbox van het beheeradres voor de bevestigingslink.';
}));

find('recover').addEventListener('click', authAction(async () => {
  if (!ownerAddress()) {
    authStatus.textContent = 'Vul het beheeradres in.';
    return;
  }
  await requestPasswordRecovery(ownerEmail);
  authStatus.textContent = 'Controleer de inbox van het beheeradres voor een link om je wachtwoord te wijzigen.';
}));

resetForm.addEventListener('submit', authAction(async () => {
  await api({ ...adminParams, sessie: '1' });
  await updateUser({ password: resetForm.elements.password.value });
  resetForm.reset();
  await session();
}));

find('logout').addEventListener('click', authAction(async () => {
  await logout();
  location.replace('/beheer/');
}));

async function start() {
  try {
    const result = await handleAuthCallback();
    if (result?.type === 'recovery') {
      await api({ ...adminParams, sessie: '1' });
      resetForm.hidden = false;
    } else {
      await session();
    }
  } catch {
    loginForm.hidden = false;
    authStatus.textContent = 'De sessie of link werkt niet. Log opnieuw in of vraag een nieuwe link aan.';
  }
}

function renderUploads() {
  const queue = find('queued-photos');
  queue.replaceChildren();
  uploads.forEach((upload, index) => {
    const row = node('div', '', 'queued-photo');
    const label = node('label', 'Korte fotobeschrijving', 'form-field');
    const alt = node('input');
    alt.maxLength = 220;
    alt.required = true;
    alt.value = upload.alt;
    alt.addEventListener('input', () => { upload.alt = alt.value; });
    label.append(alt);
    const remove = node('button', 'Niet toevoegen', 'text-button');
    remove.type = 'button';
    remove.addEventListener('click', () => { uploads.splice(index, 1); renderUploads(); drop.focus(); });
    row.append(node('p', upload.file.name || `Geplakte foto ${index + 1}`), label, remove);
    queue.append(row);
  });
}

function queueFiles(files) {
  if (!files.length || busy) return;
  const kept = (selected?.photos.length ?? 0) - editor.querySelectorAll('[name="remove"]:checked').length;
  const next = [...uploads, ...Array.from(files, file => ({ file, alt: '' }))];
  if (kept + next.length > maxPhotos || next.reduce((sum, item) => sum + item.file.size, 0) > maxBytes) {
    status.textContent = 'Gebruik maximaal zes foto’s per item en 3 MB aan nieuwe foto’s per keer.';
    return;
  }
  if (next.some(item => !['image/jpeg', 'image/png', 'image/webp'].includes(item.file.type))) {
    status.textContent = 'Kies foto’s in JPG, PNG of WebP.';
    return;
  }
  status.textContent = `${next.length} ${next.length === 1 ? 'foto klaar' : 'foto’s klaar'} om op te slaan.`;
  uploads = next;
  renderUploads();
}

fileInput.addEventListener('change', () => { queueFiles(fileInput.files); fileInput.value = ''; });
for (const eventName of ['dragenter', 'dragover']) drop.addEventListener(eventName, event => {
  event.preventDefault();
  drop.classList.add('is-over');
});
drop.addEventListener('dragleave', event => { if (!drop.contains(event.relatedTarget)) drop.classList.remove('is-over'); });
drop.addEventListener('drop', event => {
  event.preventDefault();
  drop.classList.remove('is-over');
  queueFiles(event.dataTransfer.files);
});
drop.addEventListener('paste', event => {
  const files = event.clipboardData.files;
  if (files.length) { event.preventDefault(); queueFiles(files); }
});
fields.kind.addEventListener('change', showKind);
find('new-entry').addEventListener('click', () => { if (!busy) openEditor(undefined, true); });

async function mutate(action) {
  if (busy) return;
  busy = true;
  for (const button of [...editor.querySelectorAll('button'), find('new-entry')]) button.disabled = true;
  status.textContent = 'Bezig…';
  try { await action(); }
  catch (error) { status.textContent = error.message; }
  finally {
    busy = false;
    for (const button of [...editor.querySelectorAll('button'), find('new-entry')]) button.disabled = false;
  }
}

editor.addEventListener('submit', event => {
  event.preventDefault();
  if (busy) return;
  const body = new FormData(editor);
  uploads.forEach(({ file, alt }, index) => {
    body.append('photos', file);
    body.append(`alt-${index}`, alt);
  });
  if (selected) body.set('revision', selected.revision);
  void mutate(async () => {
    const result = await api({ ...adminParams, ...(selected ? { id: selected.id } : {}) }, { method: 'POST', body });
    await loadEntries(result.id);
    status.textContent = 'Opgeslagen.';
  });
});

find('delete-entry').addEventListener('click', () => {
  if (!selected || busy) return;
  const dialog = node('dialog', '', 'confirmation-dialog');
  dialog.setAttribute('aria-label', 'Verwijderen bevestigen');
  const form = node('form', '', 'link-row');
  form.method = 'dialog';
  const cancel = node('button', 'Annuleren', 'button button--outline');
  cancel.value = 'annuleren';
  const confirm = node('button', 'Definitief verwijderen', 'button');
  confirm.value = 'verwijderen';
  form.append(cancel, confirm);
  dialog.append(node('p', `‘${selected.title}’ definitief verwijderen?`), form);
  document.body.append(dialog);
  dialog.addEventListener('close', () => {
    dialog.remove();
    find('delete-entry').focus();
    if (dialog.returnValue !== 'verwijderen') return;
    void mutate(async () => {
      await api({ ...adminParams, id: selected.id, versie: selected.revision }, { method: 'DELETE' });
      await loadEntries();
      status.textContent = 'Verwijderd.';
      find('new-entry').focus();
    });
  }, { once: true });
  dialog.showModal();
  cancel.focus();
});

void start();

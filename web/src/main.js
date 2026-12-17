import { createAuth0Client } from '@auth0/auth0-spa-js';
import './styles.css';
import './admin.css';
import './ux.css';

const auth0Domain = import.meta.env.VITE_AUTH0_DOMAIN?.trim();
const auth0ClientId = import.meta.env.VITE_AUTH0_CLIENT_ID?.trim();
const auth0Audience = import.meta.env.VITE_AUTH0_AUDIENCE?.trim();
const grid = document.querySelector('#catalog-grid');
const statsList = document.querySelector('#stats-list');
const detailsDialog = document.querySelector('#details-dialog');
let authClient = null;
let authInitialization = null;
let authInitializationError = null;
let currentUser = null;
let catalogItems = [];
let currentFilter = 'all';
let currentSearch = '';
let loadedLimit = 40;
let currentPermissions = new Set();
let adminKind = 'movie';
let adminPage = 1;
let adminLoadSequence = 0;
let adminSearchTimer = null;
const adminPageSize = 20;

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function formatReleaseDate(value) {
  if (!value) return '';
  const text = String(value).slice(0, 10);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`;
  return text;
}

function isValidDmyDate(value) {
  if (!value) return true;
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  if (!match) return false;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1000 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function toast(message) {
  const node = document.querySelector('#toast');
  node.textContent = message;
  node.classList.add('show');
  window.setTimeout(() => node.classList.remove('show'), 3600);
}

function setSession(user, isAdmin = false) {
  currentUser = user;
  const loggedIn = Boolean(user);
  document.querySelector('#account-label').textContent = loggedIn ? (user.name ?? user.email ?? 'Cuenta activa') : 'Sesión no iniciada';
  document.querySelector('#login-button').classList.toggle('hidden', loggedIn);
  document.querySelector('#logout-button').classList.toggle('hidden', !loggedIn);
  document.querySelector('#hero-login').textContent = loggedIn ? 'Sesión activa ✓' : 'Iniciar sesión';
  document.querySelector('#admin-link').classList.toggle('hidden', !loggedIn || !isAdmin);
  document.querySelector('#administrar').classList.toggle('hidden', !loggedIn || !isAdmin);
  document.querySelector('#search-input').disabled = !loggedIn;
  document.querySelector('#catalog-search button[type="submit"]').disabled = !loggedIn;
  document.querySelectorAll('.filter-chip').forEach((button) => { button.disabled = !loggedIn; });
}

async function getToken() {
  if (!authClient || !currentUser) throw new Error('Inicia sesión para continuar.');
  return authClient.getTokenSilently();
}

async function api(path, options = {}) {
  const token = await getToken();
  const response = await fetch(path, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const message = body.error?.message ?? (response.status === 401 ? 'La sesión expiró. Vuelve a iniciar sesión.' : 'No se pudo completar la solicitud.');
    throw new Error(message);
  }
  if (response.status === 204) return null;
  return response.json();
}

function decodeAccessToken(token) {
  const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const payload = JSON.parse(decodeURIComponent(Array.from(atob(encoded), (char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')));
  return new Set([...(payload.permissions ?? []), ...(payload.scope ?? '').split(' ')]);
}

function setEmptyState(title, description) {
  grid.innerHTML = `<div class="empty-state"><span class="empty-icon">✦</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(description)}</p></div>`;
}

function renderCatalog() {
  const filtered = catalogItems.filter((item) => currentFilter === 'all' || item.type === currentFilter);
  document.querySelector('#all-count').textContent = catalogItems.length;
  document.querySelector('#catalog-total').textContent = catalogItems.length.toLocaleString('es-EC');
  document.querySelector('#results-label').textContent = `${filtered.length} títulos encontrados`;
  document.querySelector('#load-more').classList.toggle('hidden', catalogItems.length < loadedLimit);
  if (!filtered.length) {
    setEmptyState(currentSearch ? 'No encontramos ese título' : 'No hay títulos en esta categoría', 'Prueba otra búsqueda o cambia el filtro.');
    return;
  }
  grid.innerHTML = filtered.map((item, index) => {
    const typeLabel = item.type === 'movie' ? 'PELÍCULA' : 'SERIE';
    const secondary = item.type === 'movie'
      ? [item.release_date?.slice(0, 4), item.runtime ? `${item.runtime} min` : null].filter(Boolean).join(' · ')
      : `${item.season_count ?? 0} temporadas`;
    const gradients = ['card-gradient-a', 'card-gradient-b', 'card-gradient-c', 'card-gradient-d'];
    return `<button class="title-card ${gradients[index % gradients.length]}" type="button" data-type="${item.type}" data-id="${item.id}">
      <span class="card-index">${String(index + 1).padStart(2, '0')}</span><span class="card-art-symbol">${item.type === 'movie' ? '◈' : '✧'}</span>
      <span class="card-type">${typeLabel}</span><span class="card-info"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(secondary || 'NetflixDB')}</small></span><span class="card-arrow">↗</span>
    </button>`;
  }).join('');
}

async function loadCatalog() {
  if (!currentUser) return;
  grid.innerHTML = '<div class="loading-state"><span class="spinner"></span><span>Cargando historias…</span></div>';
  try {
    const params = new URLSearchParams({ q: currentSearch, limit: String(loadedLimit) });
    catalogItems = await api(`/api/catalog?${params}`);
    renderCatalog();
  } catch (error) {
    setEmptyState('No pudimos cargar el catálogo', error.message);
    toast(error.message);
  }
}

async function loadStats() {
  if (!currentUser) return;
  try {
    const items = await api('/api/stats/top?limit=5');
    statsList.innerHTML = items.map((item, index) => `<div class="stat-row"><span class="stat-rank">0${index + 1}</span><div class="stat-title"><span>${item.type === 'movie' ? 'PELÍCULA' : 'SERIE'}</span><strong>${escapeHtml(item.title)}</strong></div><div class="stat-bars" aria-hidden="true"><i style="height:${Math.max(18, 28 + 12 * (items.length - index))}%"></i><i style="height:${Math.max(30, 42 + 9 * (items.length - index))}%"></i><i style="height:${Math.max(45, 55 + 7 * (items.length - index))}%"></i><i style="height:${Math.max(60, 70 + 4 * (items.length - index))}%"></i></div><strong class="stat-hours">${Number(item.hours_viewed ?? 0).toLocaleString('es-EC')}<small> horas</small></strong></div>`).join('') || '<div class="stats-empty">Aún no hay estadísticas para mostrar.</div>';
  } catch (error) {
    statsList.innerHTML = `<div class="stats-empty">${escapeHtml(error.message)}</div>`;
  }
}

async function showDetails(item) {
  const content = document.querySelector('#details-content');
  content.innerHTML = '<div class="loading-state"><span class="spinner"></span><span>Cargando detalles…</span></div>';
  detailsDialog.showModal();
  try {
    const path = item.type === 'movie' ? `/api/movies/${item.id}` : `/api/series/${item.id}`;
    const data = await api(path);
    const seasons = data.seasons ?? [];
    content.innerHTML = `<p class="eyebrow">${item.type === 'movie' ? 'PELÍCULA' : 'SERIE'} · NETFLIXDB</p><h2>${escapeHtml(data.title)}</h2><p class="detail-original">${escapeHtml(data.original_title ?? 'Título original no registrado')}</p><div class="detail-metadata"><span>${escapeHtml(formatReleaseDate(data.release_date) || 'Fecha sin registro')}</span>${data.runtime ? `<span>${data.runtime} min</span>` : ''}<span>${data.available_globally ? 'Disponible globalmente' : 'Disponibilidad regional'}</span></div>${item.type === 'series' ? `<h3 class="season-heading">Temporadas <span>${seasons.length}</span></h3><div class="season-list">${seasons.map((season) => `<div class="season-item"><span class="season-number">${String(season.season_number ?? '—').padStart(2, '0')}</span><strong>${escapeHtml(season.title)}</strong><span>${season.runtime ? `${season.runtime} min` : ''}</span></div>`).join('') || '<p class="detail-original">No hay temporadas registradas.</p>'}</div>` : ''}`;
  } catch (error) {
    content.innerHTML = `<p class="eyebrow">DETALLE</p><h2>No se pudo abrir</h2><p class="detail-original">${escapeHtml(error.message)}</p>`;
  }
}

const adminEndpoints = { movie: '/api/movies', series: '/api/series', season: '/api/seasons' };
const adminListEndpoints = { movie: '/api/admin/movies', series: '/api/admin/series', season: '/api/admin/seasons' };
const kindNames = { movie: 'película', series: 'serie', season: 'temporada' };

async function loadAdmin() {
  if (!currentPermissions.has('catalog:write')) return;
  const loadSequence = ++adminLoadSequence;
  const tbody = document.querySelector('#admin-rows');
  tbody.innerHTML = '<tr><td colspan="4" class="admin-message">Cargando registros…</td></tr>';
  try {
    const params = new URLSearchParams({
      q: document.querySelector('#admin-search-input').value.trim(),
      page: String(adminPage),
      pageSize: String(adminPageSize),
    });
    const result = await api(`${adminListEndpoints[adminKind]}?${params}`);
    if (loadSequence !== adminLoadSequence) return;
    const totalPages = Math.max(1, result.totalPages);
    if (adminPage > totalPages) {
      adminPage = totalPages;
      return loadAdmin();
    }
    document.querySelector('#admin-count').textContent = `${result.total.toLocaleString('es-EC')} registros`;
    document.querySelector('#admin-page-status').textContent = `Página ${adminPage} de ${totalPages}`;
    document.querySelector('#admin-previous').disabled = adminPage <= 1;
    document.querySelector('#admin-next').disabled = adminPage >= totalPages;
    tbody.innerHTML = result.items.map((item) => {
      const related = adminKind === 'season' ? item.series_title : (adminKind === 'series' ? `${item.season_count ?? 0} temporadas` : 'Película');
      return `<tr data-id="${item.id}"><td data-label="Título"><strong>${escapeHtml(item.title)}</strong><small>#${item.id}</small></td><td data-label="Tipo / serie">${escapeHtml(related)}</td><td data-label="Fecha">${escapeHtml(formatReleaseDate(item.release_date) || '—')}</td><td data-label="Acciones" class="admin-actions"><button type="button" data-action="edit">Editar</button><button type="button" data-action="delete">Eliminar</button></td></tr>`;
    }).join('') || '<tr><td colspan="4" class="admin-message">No hay registros que coincidan con la búsqueda.</td></tr>';
  } catch (error) {
    if (loadSequence !== adminLoadSequence) return;
    tbody.innerHTML = `<tr><td colspan="4" class="admin-message">${escapeHtml(error.message)}</td></tr>`;
    toast(error.message);
  }
}

function fieldMarkup({ name, label, type = 'text', value = '', required = false, options }) {
  const req = required ? 'required' : '';
  const labelHtml = `<label class="form-field"><span>${escapeHtml(label)}${required ? ' *' : ''}</span>`;
  if (options) {
    const optionHtml = options.map((option) => `<option value="${escapeHtml(option.value)}" ${String(option.value) === String(value) ? 'selected' : ''}>${escapeHtml(option.label)}</option>`).join('');
    return `${labelHtml}<select name="${escapeHtml(name)}" ${req}>${optionHtml}</select></label>`;
  }
  if (type === 'date') {
    return `${labelHtml}<input class="date-input" name="${escapeHtml(name)}" type="text" inputmode="numeric" placeholder="DD-MM-YYYY" pattern="(?:0[1-9]|[12][0-9]|3[01])-(?:0[1-9]|1[0-2])-[0-9]{4}" title="Escribe la fecha como DD-MM-YYYY, por ejemplo 05-09-2024." value="${escapeHtml(value ?? '')}" ${req}><small class="form-hint">Día-mes-año, por ejemplo 05-09-2024</small></label>`;
  }
  const inputType = type === 'textarea' ? 'textarea' : 'input';
  if (inputType === 'textarea') return `${labelHtml}<textarea name="${escapeHtml(name)}" maxlength="255" ${req}>${escapeHtml(value)}</textarea></label>`;
  return `${labelHtml}<input name="${escapeHtml(name)}" type="${type}" value="${escapeHtml(value ?? '')}" ${type === 'number' ? 'min="1" step="1"' : ''} ${req}></label>`;
}

function commonFields(prefix = '', data = {}, includeRuntime = false) {
  const key = (name) => prefix ? `${prefix}.${name}` : name;
  const fields = [
    { name: key('title'), label: 'Título', value: data.title ?? '', required: true },
    { name: key('original_title'), label: 'Título original', value: data.original_title ?? '' },
    { name: key('release_date'), label: 'Fecha de estreno', type: 'date', value: formatReleaseDate(data.release_date) },
  ];
  if (includeRuntime) fields.push({ name: key('runtime'), label: 'Duración (minutos)', type: 'number', value: data.runtime ?? '' });
  fields.push({
    name: key('available_globally'), label: 'Disponibilidad global', value: data.available_globally ?? '',
    options: [{ value: '', label: 'Sin especificar' }, { value: '1', label: 'Sí' }, { value: '0', label: 'No' }],
  });
  fields.push({ name: key('locale'), label: 'Idioma / región', value: data.locale ?? '' });
  return fields;
}

async function openAdminForm(kind, record = null) {
  const dialog = document.querySelector('#admin-dialog');
  const isBundle = kind === 'bundle';
  let fields = [];
  if (isBundle) {
    fields = [
      ...commonFields('serie', {}, false),
      { section: 'Primera temporada' },
      { name: 'season.title', label: 'Título de temporada', value: '', required: true },
      { name: 'season.original_title', label: 'Título original', value: '' },
      { name: 'season.release_date', label: 'Fecha de estreno', type: 'date', value: '' },
      { name: 'season.runtime', label: 'Duración total (minutos)', type: 'number', value: '' },
      { name: 'season.season_number', label: 'Número de temporada', type: 'number', value: 1, required: true },
    ];
  } else if (kind === 'movie') fields = commonFields('', record ?? {}, true);
  else if (kind === 'series') fields = commonFields('', record ?? {}, false);
  else {
    const series = await api('/api/series?limit=500');
    fields = [
      { name: 'title', label: 'Título', value: record?.title ?? '', required: true },
      { name: 'original_title', label: 'Título original', value: record?.original_title ?? '' },
      { name: 'release_date', label: 'Fecha de estreno', type: 'date', value: formatReleaseDate(record?.release_date) },
      { name: 'runtime', label: 'Duración total (minutos)', type: 'number', value: record?.runtime ?? '' },
      { name: 'season_number', label: 'Número de temporada', type: 'number', value: record?.season_number ?? '', required: true },
      { name: 'tv_show_id', label: 'Serie asociada', value: record?.tv_show_id ?? '', required: true,
        options: [{ value: '', label: 'Selecciona una serie' }, ...series.map((serie) => ({ value: serie.id, label: serie.title }))] },
    ];
  }

  const title = isBundle ? 'Registrar serie y temporada' : `${record ? 'Editar' : 'Nueva'} ${kindNames[kind]}`;
  document.querySelector('#admin-form-content').innerHTML = `<p class="eyebrow">${isBundle ? 'OPERACIÓN TRANSACCIONAL' : 'GESTIÓN DE CONTENIDO'}</p><h2>${title}</h2><form id="admin-form" class="admin-form" data-kind="${kind}" data-id="${record?.id ?? ''}"><div class="form-grid">${fields.map((field) => field.section ? `<h3 class="form-section-title">${field.section}</h3>` : fieldMarkup(field)).join('')}</div><div class="admin-form-footer"><span>* Campos obligatorios</span><button class="button button-primary" type="submit">${record ? 'Guardar cambios' : 'Crear registro'}</button></div></form>`;
  dialog.showModal();
}

function readForm(form) {
  const output = {};
  for (const [name, rawValue] of new FormData(form).entries()) {
    const control = form.elements.namedItem(name);
    const type = control?.type;
    let value = rawValue.trim();
    if (!value) value = null;
    else if (type === 'number') value = Number(value);
    else if (type === 'select-one' && (value === '1' || value === '0') && name.endsWith('available_globally')) value = value === '1';
    if (name.includes('.')) {
      const [group, field] = name.split('.', 2);
      output[group] ??= {};
      output[group][field] = value;
    } else output[name] = value;
  }
  return output;
}

async function saveAdminForm(form) {
  for (const input of form.querySelectorAll('.date-input')) {
    input.setCustomValidity(isValidDmyDate(input.value.trim()) ? '' : 'Escribe una fecha real con formato DD-MM-YYYY.');
  }
  if (!form.reportValidity()) return;

  const kind = form.dataset.kind;
  const id = form.dataset.id;
  const payload = readForm(form);
  let endpoint;
  let method;
  if (kind === 'bundle') { endpoint = '/api/series/with-first-season'; method = 'POST'; }
  else { endpoint = adminEndpoints[kind] + (id ? `/${id}` : ''); method = id ? 'PUT' : 'POST'; }
  await api(endpoint, { method, body: JSON.stringify(payload) });
  document.querySelector('#admin-dialog').close();
  toast(id ? 'Cambios guardados.' : 'Registro creado.');
  // LOS REGISTROS NUEVOS Y EDITADOS APARECEN PRIMERO; SE LIMPIAN LOS FILTROS Y SE VUELVE A LA PÁGINA UNO
  // PARA QUE EL ADMINISTRADOR VEA DE INMEDIATO EL REGISTRO GUARDADO.
  document.querySelector('#admin-search-input').value = '';
  adminPage = 1;
  await Promise.all([loadAdmin(), loadCatalog(), loadStats()]);
}

async function handleAdminAction(event) {
  const button = event.target.closest('[data-action]');
  const row = button?.closest('tr[data-id]');
  if (!button || !row) return;
  const id = row.dataset.id;
  try {
    if (button.dataset.action === 'delete') {
      if (!window.confirm('¿Eliminar este registro? La base de datos puede impedirlo si tiene información relacionada.')) return;
      await api(`${adminEndpoints[adminKind]}/${id}`, { method: 'DELETE' });
      toast('Registro eliminado.');
      await Promise.all([loadAdmin(), loadCatalog(), loadStats()]);
      return;
    }
    const record = await api(`${adminEndpoints[adminKind]}/${id}`);
    await openAdminForm(adminKind, record);
  } catch (error) { toast(error.message); }
}

async function login() {
  if (authInitialization) await authInitialization;
  if (authInitializationError) return;
  if (!authClient) {
    toast('Falta configurar Auth0 en el archivo local .env.');
    return;
  }
  await authClient.loginWithRedirect();
}

async function initializeAuth() {
  if (!auth0Domain || !auth0ClientId || !auth0Audience) {
    setSession(null);
    return;
  }
  authClient = await createAuth0Client({
    domain: auth0Domain,
    clientId: auth0ClientId,
    authorizationParams: {
      redirect_uri: window.location.origin,
      audience: auth0Audience,
      scope: 'openid profile email catalog:read catalog:write',
    },
    cacheLocation: 'memory',
  });
  if (window.location.search.includes('code=') && window.location.search.includes('state=')) {
    await authClient.handleRedirectCallback();
    window.history.replaceState({}, document.title, window.location.pathname);
  }
  if (await authClient.isAuthenticated()) {
    currentPermissions = decodeAccessToken(await authClient.getTokenSilently());
    setSession(await authClient.getUser(), currentPermissions.has('catalog:write'));
    await Promise.all([loadCatalog(), loadStats()]);
    if (currentPermissions.has('catalog:write')) await loadAdmin();
  } else setSession(null);
}

document.querySelector('#login-button').addEventListener('click', () => login().catch((error) => toast(error.message)));
document.querySelector('#hero-login').addEventListener('click', () => login().catch((error) => toast(error.message)));
document.querySelector('#logout-button').addEventListener('click', () => authClient?.logout({ logoutParams: { returnTo: window.location.origin } }));
document.querySelector('#close-details').addEventListener('click', () => detailsDialog.close());
detailsDialog.addEventListener('click', (event) => { if (event.target === detailsDialog) detailsDialog.close(); });
document.querySelector('#catalog-search').addEventListener('submit', (event) => {
  event.preventDefault();
  currentSearch = document.querySelector('#search-input').value.trim();
  loadedLimit = 40;
  loadCatalog();
});
document.querySelectorAll('.filter-chip').forEach((button) => button.addEventListener('click', () => {
  document.querySelector('.filter-chip.active')?.classList.remove('active');
  button.classList.add('active'); currentFilter = button.dataset.filter; renderCatalog();
}));
document.querySelector('#load-more').addEventListener('click', () => { loadedLimit += 40; loadCatalog(); });
document.querySelector('#create-content').addEventListener('click', () => openAdminForm(adminKind).catch((error) => toast(error.message)));
document.querySelector('#create-series-bundle').addEventListener('click', () => openAdminForm('bundle').catch((error) => toast(error.message)));
document.querySelector('#admin-rows').addEventListener('click', (event) => handleAdminAction(event));
document.querySelector('#close-admin').addEventListener('click', () => document.querySelector('#admin-dialog').close());
document.querySelector('#admin-form-content').addEventListener('submit', (event) => {
  if (event.target.id === 'admin-form') {
    event.preventDefault();
    saveAdminForm(event.target).catch((error) => toast(error.message));
  }
});
document.querySelectorAll('.admin-tab').forEach((button) => button.addEventListener('click', () => {
  document.querySelector('.admin-tab.active')?.classList.remove('active');
  button.classList.add('active');
  document.querySelectorAll('.admin-tab').forEach((tab) => tab.setAttribute('aria-selected', String(tab === button)));
  adminKind = button.dataset.kind;
  adminPage = 1;
  document.querySelector('#create-series-bundle').classList.toggle('hidden', adminKind !== 'series');
  loadAdmin();
}));
document.querySelector('#admin-search').addEventListener('submit', (event) => {
  event.preventDefault();
  adminPage = 1;
  loadAdmin();
});
document.querySelector('#admin-search-input').addEventListener('input', () => {
  window.clearTimeout(adminSearchTimer);
  adminSearchTimer = window.setTimeout(() => {
    adminPage = 1;
    loadAdmin();
  }, 250);
});
document.querySelector('#admin-previous').addEventListener('click', () => {
  if (adminPage > 1) { adminPage -= 1; loadAdmin(); }
});
document.querySelector('#admin-next').addEventListener('click', () => {
  adminPage += 1;
  loadAdmin();
});
grid.addEventListener('click', (event) => {
  if (event.target.closest('[data-login]')) { login().catch((error) => toast(error.message)); return; }
  const card = event.target.closest('[data-type][data-id]');
  if (card) showDetails({ type: card.dataset.type, id: card.dataset.id });
});

const navLinks = [...document.querySelectorAll('.main-nav a[href^="#"]')];
const navSections = navLinks
  .map((link) => ({ link, section: document.querySelector(link.getAttribute('href')) }))
  .filter(({ section }) => section);

function setActiveNavigation(sectionId) {
  navLinks.forEach((link) => {
    const active = link.getAttribute('href') === `#${sectionId}`;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

function updateActiveNavigation() {
  const topbar = document.querySelector('.topbar');
  const activationLine = (topbar?.getBoundingClientRect().bottom ?? 0) + 36;
  const current = navSections
    .filter(({ section }) => section.getClientRects().length && section.getBoundingClientRect().top <= activationLine)
    .at(-1);
  setActiveNavigation(current?.section.id ?? navSections.find(({ section }) => section.getClientRects().length)?.section.id ?? 'inicio');
}

let navUpdatePending = false;
window.addEventListener('scroll', () => {
  if (navUpdatePending) return;
  navUpdatePending = true;
  window.requestAnimationFrame(() => { navUpdatePending = false; updateActiveNavigation(); });
}, { passive: true });
window.addEventListener('resize', updateActiveNavigation);
window.addEventListener('hashchange', () => {
  const requestedSection = window.location.hash.slice(1);
  if (navSections.some(({ section }) => section.id === requestedSection)) setActiveNavigation(requestedSection);
  window.requestAnimationFrame(updateActiveNavigation);
});
updateActiveNavigation();

authInitialization = initializeAuth().catch((error) => {
  authInitializationError = error;
  currentPermissions = new Set();
  setSession(null);
  setEmptyState('No pudimos iniciar sesión', error.message);
  toast(error.message);
});

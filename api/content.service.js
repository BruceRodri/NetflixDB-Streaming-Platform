import { AppError } from './errors.js';

function nullableText(value, field, maxLength = 255) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} debe ser texto de hasta ${maxLength} caracteres.`);
  }
  return value.trim() || null;
}

function normalizeReleaseDate(value) {
  const text = nullableText(value, 'release_date', 10);
  if (!text) return null;

  // EL FORMULARIO USA DD-MM-YYYY. SE SIGUEN ACEPTANDO FECHAS ISO PARA CLIENTES DE LA API Y
  // SCRIPTS EXISTENTES; DESPUÉS SE GUARDA UN ÚNICO FORMATO YYYY-MM-DD EN MYSQL.
  const dmy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const dayText = dmy?.[1] ?? iso?.[3];
  const monthText = dmy?.[2] ?? iso?.[2];
  const yearText = dmy?.[3] ?? iso?.[1];
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText);
  const date = new Date(Date.UTC(year, month - 1, day));

  if ((!dmy && !iso) || year < 1000 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new AppError(400, 'VALIDATION_ERROR', 'release_date debe ser una fecha válida con formato DD-MM-YYYY.');
  }

  return `${yearText}-${monthText}-${dayText}`;
}

function normalizeContent(input, { runtime = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Envía un objeto JSON con los datos del contenido.');
  }
  const title = nullableText(input.title, 'title');
  if (!title) throw new AppError(400, 'VALIDATION_ERROR', 'El título es obligatorio.');
  const releaseDate = normalizeReleaseDate(input.release_date);
  let contentRuntime = null;
  if (runtime && input.runtime !== undefined && input.runtime !== null && input.runtime !== '') {
    contentRuntime = Number(input.runtime);
    if (!Number.isSafeInteger(contentRuntime) || contentRuntime <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'runtime debe ser un entero positivo.');
    }
  }
  let available = null;
  if (input.available_globally !== undefined && input.available_globally !== null && input.available_globally !== '') {
    if (![true, false, 0, 1, '0', '1'].includes(input.available_globally)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'available_globally debe ser verdadero o falso.');
    }
    available = input.available_globally === true || input.available_globally === 1 || input.available_globally === '1';
  }
  return {
    title,
    original_title: nullableText(input.original_title, 'original_title'),
    release_date: releaseDate,
    runtime: contentRuntime,
    available_globally: available,
    locale: nullableText(input.locale, 'locale', 10),
  };
}

function normalizeSeason(input) {
  const season = normalizeContent(input, { runtime: true });
  const number = input.season_number === undefined || input.season_number === null || input.season_number === ''
    ? null : Number(input.season_number);
  if (number !== null && (!Number.isSafeInteger(number) || number <= 0)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'season_number debe ser un entero positivo.');
  }
  const showId = Number(input.tv_show_id);
  if (!Number.isSafeInteger(showId) || showId <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'tv_show_id debe identificar una serie existente.');
  }
  return { ...season, season_number: number, tv_show_id: showId };
}

function validId(raw) {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', 'El identificador debe ser un entero positivo seguro.');
  return id;
}

function limitedInteger(raw, fallback, maximum) {
  const value = raw === undefined ? fallback : Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > maximum) {
    throw new AppError(400, 'VALIDATION_ERROR', `El límite debe ser un entero entre 1 y ${maximum}.`);
  }
  return value;
}

function pageInteger(raw, fallback, field) {
  const value = raw === undefined ? fallback : Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} debe ser un entero positivo.`);
  }
  return value;
}

export class ContentService {
  constructor(repository, events) {
    this.repository = repository;
    this.events = events;
  }
  catalog(search, limit) { return this.repository.listCatalog(search, limitedInteger(limit, 40, 100)); }
  movies(search, limit) { return this.repository.getMovies(search, limitedInteger(limit, 100, 500)); }
  series(search, limit) { return this.repository.getSeries(search, limitedInteger(limit, 100, 500)); }
  async adminMovies(search, page, pageSize) {
    const size = limitedInteger(pageSize, 20, 20);
    const currentPage = pageInteger(page, 1, 'page');
    const offset = (currentPage - 1) * size;
    if (!Number.isSafeInteger(offset)) throw new AppError(400, 'VALIDATION_ERROR', 'page está fuera del rango permitido.');
    const result = await this.repository.getMoviesPage(search, size, offset);
    return { ...result, total: Number(result.total), page: currentPage, pageSize: size,
      totalPages: Math.ceil(Number(result.total) / size) };
  }
  async adminSeries(search, page, pageSize) {
    const size = limitedInteger(pageSize, 20, 20);
    const currentPage = pageInteger(page, 1, 'page');
    const offset = (currentPage - 1) * size;
    if (!Number.isSafeInteger(offset)) throw new AppError(400, 'VALIDATION_ERROR', 'page está fuera del rango permitido.');
    const result = await this.repository.getSeriesPage(search, size, offset);
    return { ...result, total: Number(result.total), page: currentPage, pageSize: size,
      totalPages: Math.ceil(Number(result.total) / size) };
  }
  async adminSeasons(search, page, pageSize) {
    const size = limitedInteger(pageSize, 20, 20);
    const currentPage = pageInteger(page, 1, 'page');
    const offset = (currentPage - 1) * size;
    if (!Number.isSafeInteger(offset)) throw new AppError(400, 'VALIDATION_ERROR', 'page está fuera del rango permitido.');
    const result = await this.repository.getAllSeasonsPage(search, size, offset);
    return { ...result, total: Number(result.total), page: currentPage, pageSize: size,
      totalPages: Math.ceil(Number(result.total) / size) };
  }
  topViewed(limit) { return this.repository.getTopViewed(limitedInteger(limit, 10, 50)); }

  async serie(id) {
    const result = await this.repository.getSerie(validId(id));
    if (!result) throw new AppError(404, 'NOT_FOUND', 'No se encontró la serie.');
    return result;
  }
  async movie(id) {
    const result = await this.repository.getMovie(validId(id));
    if (!result) throw new AppError(404, 'NOT_FOUND', 'No se encontró la película.');
    return result;
  }
  async seasons(tvShowId) {
    const id = validId(tvShowId);
    await this.serie(id);
    return this.repository.getSeasons(id);
  }
  async allSeasons(search, limit) {
    return this.repository.getAllSeasons(search ?? '', limitedInteger(limit, 200, 500));
  }
  async season(id) {
    const result = await this.repository.getSeason(validId(id));
    if (!result) throw new AppError(404, 'NOT_FOUND', 'No se encontró la temporada.');
    return result;
  }

  async createMovie(body, requestId) {
    const result = await this.repository.createMovie(normalizeContent(body, { runtime: true }));
    this.publish('movie', 'created', result.id, requestId);
    return result;
  }
  async updateMovie(id, body, requestId) {
    const key = validId(id);
    const result = await this.repository.updateMovie(key, normalizeContent(body, { runtime: true }));
    if (!result) throw new AppError(404, 'NOT_FOUND', 'No se encontró la película.');
    this.publish('movie', 'updated', key, requestId);
    return result;
  }
  async deleteMovie(id, requestId) {
    const key = validId(id);
    if (!(await this.repository.deleteMovie(key))) throw new AppError(404, 'NOT_FOUND', 'No se encontró la película.');
    this.publish('movie', 'deleted', key, requestId);
  }

  async createSerie(body, requestId) {
    const result = await this.repository.createSerie(normalizeContent(body));
    this.publish('tv_show', 'created', result.id, requestId);
    return result;
  }
  async updateSerie(id, body, requestId) {
    const key = validId(id);
    const result = await this.repository.updateSerie(key, normalizeContent(body));
    if (!result) throw new AppError(404, 'NOT_FOUND', 'No se encontró la serie.');
    this.publish('tv_show', 'updated', key, requestId);
    return result;
  }
  async deleteSerie(id, requestId) {
    const key = validId(id);
    if (!(await this.repository.deleteSerie(key))) throw new AppError(404, 'NOT_FOUND', 'No se encontró la serie.');
    this.publish('tv_show', 'deleted', key, requestId);
  }

  async createSeason(body, requestId) {
    const result = await this.repository.createSeason(normalizeSeason(body));
    this.publish('season', 'created', result.id, requestId);
    return result;
  }
  async updateSeason(id, body, requestId) {
    const key = validId(id);
    const result = await this.repository.updateSeason(key, normalizeSeason(body));
    if (!result) throw new AppError(404, 'NOT_FOUND', 'No se encontró la temporada.');
    this.publish('season', 'updated', key, requestId);
    return result;
  }
  async deleteSeason(id, requestId) {
    const key = validId(id);
    if (!(await this.repository.deleteSeason(key))) throw new AppError(404, 'NOT_FOUND', 'No se encontró la temporada.');
    this.publish('season', 'deleted', key, requestId);
  }

  async createSerieWithFirstSeason(body, requestId) {
    if (!body || typeof body !== 'object') throw new AppError(400, 'VALIDATION_ERROR', 'Faltan los datos de la serie y su temporada.');
    const serie = normalizeContent(body.serie);
    const seasonContent = normalizeContent(body.season, { runtime: true });
    const seasonNumber = Number(body.season?.season_number ?? 1);
    if (!Number.isSafeInteger(seasonNumber) || seasonNumber < 1) {
      throw new AppError(400, 'VALIDATION_ERROR', 'season_number debe ser un entero positivo.');
    }
    const result = await this.repository.createSerieWithFirstSeason(serie, {
      ...seasonContent,
      season_number: seasonNumber,
    });
    this.publish('tv_show', 'created_with_first_season', result.id, requestId);
    return result;
  }

  publish(entity, action, id, requestId) {
    this.events.emit('content.changed', { entity, action, id, requestId });
  }
}

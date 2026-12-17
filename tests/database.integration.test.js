import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { pool } from '../api/database.js';
import { ContentRepository } from '../api/content.repository.js';
import { ContentService } from '../api/content.service.js';

const repository = new ContentRepository(pool);
const service = new ContentService(repository, { emit() {} });
const tag = randomUUID().slice(0, 8);
const names = new Set();

function newTitle(prefix) {
  const title = `NETFLIXDB TEST ${prefix} ${tag} ${names.size + 1}`;
  names.add(title);
  return title;
}

async function removeMovieByTitle(title) {
  await pool.execute('DELETE FROM movie WHERE title = ?', [title]);
}

async function removeSeriesByTitle(title) {
  const [rows] = await pool.execute('SELECT id FROM tv_show WHERE title = ?', [title]);
  if (rows[0]) {
    await pool.execute('DELETE FROM season WHERE tv_show_id = ?', [rows[0].id]);
    await pool.execute('DELETE FROM tv_show WHERE id = ?', [rows[0].id]);
  }
}

test('movie CRUD persists create, read, update, and delete in MySQL', async () => {
  const title = newTitle('MOVIE');
  let record;
  try {
    record = await service.createMovie({ title, runtime: 98, release_date: '2024-01-02' });
    assert.ok(record.id);
    assert.equal((await service.movie(record.id)).title, title);

    const updated = await service.updateMovie(record.id, { title: `${title} EDITED`, runtime: 99 });
    assert.equal(updated.title, `${title} EDITED`);
    assert.equal((await service.movie(record.id)).runtime, 99);

    await service.deleteMovie(record.id);
    await assert.rejects(service.movie(record.id), (error) => error.status === 404);
  } finally {
    await removeMovieByTitle(title);
    await removeMovieByTitle(`${title} EDITED`);
  }
});

test('series and season CRUD preserve their foreign-key relationship', async () => {
  const seriesTitle = newTitle('SERIES');
  let series;
  let season;
  try {
    series = await service.createSerie({ title: seriesTitle, release_date: '2020-03-04' });
    assert.equal((await service.serie(series.id)).title, seriesTitle);
    const updatedSeries = await service.updateSerie(series.id, { title: `${seriesTitle} EDITED` });
    assert.equal(updatedSeries.title, `${seriesTitle} EDITED`);

    season = await service.createSeason({ title: newTitle('SEASON'), tv_show_id: series.id, season_number: 1, runtime: 42 });
    assert.equal(season.tv_show_id, series.id);
    assert.equal((await service.seasons(series.id))[0].id, season.id);
    const updatedSeason = await service.updateSeason(season.id, {
      title: `${season.title} EDITED`, tv_show_id: series.id, season_number: 2, runtime: 43,
    });
    assert.equal(updatedSeason.season_number, 2);
    assert.equal((await service.season(season.id)).runtime, 43);

    await assert.rejects(service.deleteSerie(series.id), (error) => error.code === 'ER_ROW_IS_REFERENCED_2');
    assert.equal((await service.serie(series.id)).id, series.id);

    await service.deleteSeason(season.id);
    await service.deleteSerie(series.id);
    await assert.rejects(service.serie(series.id), (error) => error.status === 404);
  } finally {
    if (series) await removeSeriesByTitle(seriesTitle);
    if (series) await removeSeriesByTitle(`${seriesTitle} EDITED`);
  }
});

test('admin lists return at most 20 rows, search records, and put edited movies first', async () => {
  const marker = `NETFLIXDB TEST ADMIN PAGE ${tag}`;
  const titles = Array.from({ length: 21 }, (_, index) => `${marker} ${String(index + 1).padStart(2, '0')}`);
  let editedTitle;
  try {
    const records = [];
    for (const title of titles) records.push(await service.createMovie({ title }));

    const firstPage = await service.adminMovies(marker, 1, 20);
    const secondPage = await service.adminMovies(marker, 2, 20);
    assert.equal(firstPage.total, 21);
    assert.equal(firstPage.items.length, 20);
    assert.equal(secondPage.items.length, 1);
    assert.equal(secondPage.totalPages, 2);
    assert.equal(firstPage.items[0].id, records.at(-1).id, 'newly created movies appear first');

    editedTitle = `${titles[0]} EDITED`;
    await service.updateMovie(records[0].id, { title: editedTitle });
    const afterEdit = await service.adminMovies(marker, 1, 20);
    assert.equal(afterEdit.items[0].id, records[0].id);
    assert.equal(afterEdit.items[0].title, editedTitle);

    // LOS DATOS EXISTENTES DE NETFLIXDB TAMBIÉN PRUEBAN LA PAGINACIÓN DE SERIES Y TEMPORADAS.
    const seriesPage = await service.adminSeries('', 1, 20);
    const seasonPage = await service.adminSeasons('', 1, 20);
    assert.equal(seriesPage.items.length, 20);
    assert.equal(seasonPage.items.length, 20);
    assert.ok(seriesPage.total > 20);
    assert.ok(seasonPage.total > 20);
  } finally {
    await Promise.all([...titles, ...(editedTitle ? [editedTitle] : [])].map(removeMovieByTitle));
  }
});

test('transaction commits a series and first season together', async () => {
  const title = newTitle('TX-COMMIT');
  try {
    const result = await service.createSerieWithFirstSeason({
      serie: { title },
      season: { title: `${title} SEASON 1`, season_number: 1, runtime: 45 },
    });
    const [persistedSeason] = await pool.execute('SELECT * FROM season WHERE tv_show_id = ?', [result.id]);
    assert.equal(result.title, title);
    assert.equal(persistedSeason.length, 1);
    assert.equal(persistedSeason[0].title, `${title} SEASON 1`);
  } finally {
    await removeSeriesByTitle(title);
  }
});

test('transaction rolls back the series when the related season insert fails', async () => {
  const title = newTitle('TX-ROLLBACK');
  await assert.rejects(repository.createSerieWithFirstSeason(
    { title, original_title: null, release_date: null, available_globally: null, locale: null },
    { title: null, original_title: null, release_date: null, runtime: null, season_number: 1 },
  ));
  const [rows] = await pool.execute('SELECT id FROM tv_show WHERE title = ?', [title]);
  assert.equal(rows.length, 0, 'failed transaction must leave no partially inserted series');
});

after(async () => {
  for (const title of names) {
    await removeMovieByTitle(title);
    await removeSeriesByTitle(title);
    await removeSeriesByTitle(`${title} EDITED`);
  }
  await pool.end();
});

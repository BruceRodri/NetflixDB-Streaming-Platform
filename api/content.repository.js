export class ContentRepository {
  constructor(database) { this.database = database; }

  async listCatalog(search = '', limit = 40) {
    const term = `%${search}%`;
    const [rows] = await this.database.execute(
      `SELECT * FROM (
         SELECT 'movie' AS type, id, title, original_title, release_date, runtime,
                available_globally, locale, NULL AS season_count
           FROM movie WHERE title LIKE ?
         UNION ALL
         SELECT 'series' AS type, t.id, t.title, t.original_title, t.release_date, NULL AS runtime,
                t.available_globally, t.locale,
                (SELECT COUNT(*) FROM season s WHERE s.tv_show_id = t.id) AS season_count
           FROM tv_show t WHERE t.title LIKE ?
       ) AS catalog ORDER BY title LIMIT ?`,
      [term, term, limit],
    );
    return rows;
  }

  async getMovies(search = '', limit = 100) {
    const [rows] = await this.database.execute(
      `SELECT id, title, original_title, release_date, runtime, available_globally, locale
         FROM movie WHERE title LIKE ? ORDER BY title LIMIT ?`, [`%${search}%`, limit]);
    return rows;
  }
  async getMoviesPage(search = '', limit = 20, offset = 0) {
    const term = `%${search}%`;
    const [[{ total }]] = await this.database.execute('SELECT COUNT(*) AS total FROM movie WHERE title LIKE ?', [term]);
    const [items] = await this.database.execute(
      `SELECT id, title, original_title, release_date, runtime, available_globally, locale
         FROM movie WHERE title LIKE ? ORDER BY modified_date DESC, id DESC LIMIT ? OFFSET ?`,
      [term, limit, offset]);
    return { items, total };
  }
  async getMovie(id) {
    const [rows] = await this.database.execute('SELECT * FROM movie WHERE id = ?', [id]);
    return rows[0] ?? null;
  }
  async createMovie(item) {
    const [result] = await this.database.execute(
      `INSERT INTO movie (created_date, modified_date, title, original_title, runtime,
                          release_date, available_globally, locale)
       VALUES (NOW(6), NOW(6), ?, ?, ?, ?, ?, ?)`,
      [item.title, item.original_title, item.runtime, item.release_date, item.available_globally, item.locale]);
    return this.getMovie(result.insertId);
  }
  async updateMovie(id, item) {
    const [result] = await this.database.execute(
      `UPDATE movie SET title = ?, original_title = ?, runtime = ?, release_date = ?,
                        available_globally = ?, locale = ?, modified_date = NOW(6) WHERE id = ?`,
      [item.title, item.original_title, item.runtime, item.release_date, item.available_globally, item.locale, id]);
    return result.affectedRows ? this.getMovie(id) : null;
  }
  async deleteMovie(id) {
    const [result] = await this.database.execute('DELETE FROM movie WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  async getSeries(search = '', limit = 100) {
    const [rows] = await this.database.execute(
      `SELECT t.id, t.title, t.original_title, t.release_date, t.available_globally,
              t.locale, COUNT(s.id) AS season_count
         FROM tv_show t LEFT JOIN season s ON s.tv_show_id = t.id
        WHERE t.title LIKE ?
        GROUP BY t.id, t.title, t.original_title, t.release_date, t.available_globally, t.locale
        ORDER BY t.title LIMIT ?`, [`%${search}%`, limit]);
    return rows;
  }
  async getSeriesPage(search = '', limit = 20, offset = 0) {
    const term = `%${search}%`;
    const [[{ total }]] = await this.database.execute('SELECT COUNT(*) AS total FROM tv_show WHERE title LIKE ?', [term]);
    const [items] = await this.database.execute(
      `SELECT t.id, t.title, t.original_title, t.release_date, t.available_globally,
              t.locale, COUNT(s.id) AS season_count
         FROM tv_show t LEFT JOIN season s ON s.tv_show_id = t.id
        WHERE t.title LIKE ?
        GROUP BY t.id, t.title, t.original_title, t.release_date, t.available_globally, t.locale
        ORDER BY t.modified_date DESC, t.id DESC LIMIT ? OFFSET ?`,
      [term, limit, offset]);
    return { items, total };
  }
  async getSerie(id) {
    const [rows] = await this.database.execute('SELECT * FROM tv_show WHERE id = ?', [id]);
    if (!rows[0]) return null;
    return { ...rows[0], seasons: await this.getSeasons(id) };
  }
  async createSerie(item) {
    const [result] = await this.database.execute(
      `INSERT INTO tv_show (created_date, modified_date, title, original_title,
                            release_date, available_globally, locale)
       VALUES (NOW(6), NOW(6), ?, ?, ?, ?, ?)`,
      [item.title, item.original_title, item.release_date, item.available_globally, item.locale]);
    return this.getSerie(result.insertId);
  }
  async updateSerie(id, item) {
    const [result] = await this.database.execute(
      `UPDATE tv_show SET title = ?, original_title = ?, release_date = ?,
                          available_globally = ?, locale = ?, modified_date = NOW(6) WHERE id = ?`,
      [item.title, item.original_title, item.release_date, item.available_globally, item.locale, id]);
    return result.affectedRows ? this.getSerie(id) : null;
  }
  async deleteSerie(id) {
    const [result] = await this.database.execute('DELETE FROM tv_show WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  async getSeasons(tvShowId) {
    const [rows] = await this.database.execute(
      `SELECT id, title, original_title, release_date, runtime, season_number, tv_show_id
         FROM season WHERE tv_show_id = ? ORDER BY season_number, title`, [tvShowId]);
    return rows;
  }
  async getAllSeasons(search = '', limit = 200) {
    const [rows] = await this.database.execute(
      `SELECT s.id, s.title, s.original_title, s.release_date, s.runtime, s.season_number,
              s.tv_show_id, t.title AS series_title
         FROM season s JOIN tv_show t ON t.id = s.tv_show_id
        WHERE s.title LIKE ? OR t.title LIKE ?
        ORDER BY t.title, s.season_number LIMIT ?`, [`%${search}%`, `%${search}%`, limit]);
    return rows;
  }
  async getAllSeasonsPage(search = '', limit = 20, offset = 0) {
    const term = `%${search}%`;
    const [[{ total }]] = await this.database.execute(
      'SELECT COUNT(*) AS total FROM season s JOIN tv_show t ON t.id = s.tv_show_id WHERE s.title LIKE ? OR t.title LIKE ?',
      [term, term]);
    const [items] = await this.database.execute(
      `SELECT s.id, s.title, s.original_title, s.release_date, s.runtime, s.season_number,
              s.tv_show_id, t.title AS series_title
         FROM season s JOIN tv_show t ON t.id = s.tv_show_id
        WHERE s.title LIKE ? OR t.title LIKE ?
        ORDER BY s.modified_date DESC, s.id DESC LIMIT ? OFFSET ?`,
      [term, term, limit, offset]);
    return { items, total };
  }
  async getSeason(id) {
    const [rows] = await this.database.execute('SELECT * FROM season WHERE id = ?', [id]);
    return rows[0] ?? null;
  }
  async createSeason(item) {
    const [result] = await this.database.execute(
      `INSERT INTO season (created_date, modified_date, title, original_title, release_date,
                           runtime, season_number, tv_show_id)
       VALUES (NOW(6), NOW(6), ?, ?, ?, ?, ?, ?)`,
      [item.title, item.original_title, item.release_date, item.runtime, item.season_number, item.tv_show_id]);
    return this.getSeason(result.insertId);
  }
  async updateSeason(id, item) {
    const [result] = await this.database.execute(
      `UPDATE season SET title = ?, original_title = ?, release_date = ?, runtime = ?,
                         season_number = ?, tv_show_id = ?, modified_date = NOW(6) WHERE id = ?`,
      [item.title, item.original_title, item.release_date, item.runtime, item.season_number, item.tv_show_id, id]);
    return result.affectedRows ? this.getSeason(id) : null;
  }
  async deleteSeason(id) {
    const [result] = await this.database.execute('DELETE FROM season WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  async getTopViewed(limit = 10) {
    const [rows] = await this.database.execute(
      `SELECT COALESCE(m.title, s.title) AS title,
              CASE WHEN m.id IS NOT NULL THEN 'movie' ELSE 'series' END AS type,
              SUM(v.hours_viewed) AS hours_viewed, SUM(COALESCE(v.views, 0)) AS views
         FROM view_summary v
         LEFT JOIN movie m ON m.id = v.movie_id
         LEFT JOIN season s ON s.id = v.season_id
        GROUP BY COALESCE(m.title, s.title), CASE WHEN m.id IS NOT NULL THEN 'movie' ELSE 'series' END
        ORDER BY hours_viewed DESC LIMIT ?`, [limit]);
    return rows;
  }

  async createSerieWithFirstSeason(serie, season) {
    const connection = await this.database.getConnection();
    try {
      await connection.beginTransaction();
      const [serieResult] = await connection.execute(
        `INSERT INTO tv_show (created_date, modified_date, title, original_title,
                              release_date, available_globally, locale)
         VALUES (NOW(6), NOW(6), ?, ?, ?, ?, ?)`,
        [serie.title, serie.original_title, serie.release_date, serie.available_globally, serie.locale]);
      const [seasonResult] = await connection.execute(
        `INSERT INTO season (created_date, modified_date, title, original_title, release_date,
                             runtime, season_number, tv_show_id)
         VALUES (NOW(6), NOW(6), ?, ?, ?, ?, ?, ?)`,
        [season.title, season.original_title, season.release_date, season.runtime,
          season.season_number, serieResult.insertId]);
      await connection.commit();
      const [serieRows] = await connection.execute('SELECT * FROM tv_show WHERE id = ?', [serieResult.insertId]);
      const [seasonRows] = await connection.execute('SELECT * FROM season WHERE id = ?', [seasonResult.insertId]);
      return { ...serieRows[0], seasons: [seasonRows[0]] };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}

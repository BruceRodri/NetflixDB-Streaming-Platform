import mysql from 'mysql2/promise';

const connection = await mysql.createConnection({
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 33063),
  user: process.env.DB_USER ?? 'root',
  password: process.env.DB_PASSWORD ?? process.env.MYSQL_ROOT_PASSWORD,
  database: process.env.DB_NAME ?? 'netflixdb',
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
});

try {
  console.log(`Base: ${process.env.DB_NAME ?? 'netflixdb'} @ ${process.env.DB_HOST ?? '127.0.0.1'}:${process.env.DB_PORT ?? 33063}`);
  for (const table of ['movie', 'tv_show', 'season', 'view_summary']) {
    const [rows] = await connection.query(`SELECT COUNT(*) AS total FROM \`${table}\``);
    console.log(`${table.padEnd(14)} ${Number(rows[0].total).toLocaleString('es-EC')} registros`);
  }
  const [keys] = await connection.query(
    `SELECT COUNT(*) AS total FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?`,
    [process.env.DB_NAME ?? 'netflixdb'],
  );
  console.log(`Claves foráneas: ${keys[0].total}`);
} finally {
  await connection.end();
}

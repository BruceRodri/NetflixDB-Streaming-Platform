import mysql from 'mysql2/promise';

export const pool = mysql.createPool({
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 33063),
  user: process.env.DB_USER ?? 'root',
  password: process.env.DB_PASSWORD ?? process.env.MYSQL_ROOT_PASSWORD,
  database: process.env.DB_NAME ?? 'netflixdb',
  // This compose database is bound to loopback only; MySQL 8.4 uses caching_sha2_password.
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
  charset: 'utf8mb4',
});

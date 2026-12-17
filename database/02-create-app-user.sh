#!/bin/sh
set -eu

if [ -z "${APP_DB_PASSWORD:-}" ]; then
  echo "APP_DB_PASSWORD must be configured" >&2
  exit 1
fi

mysql --protocol=socket -uroot -p"$MYSQL_ROOT_PASSWORD" --database=netflixdb <<SQL
CREATE USER IF NOT EXISTS 'netflix_app'@'%' IDENTIFIED BY '${APP_DB_PASSWORD}';
GRANT SELECT, INSERT, UPDATE, DELETE ON netflixdb.* TO 'netflix_app'@'%';
FLUSH PRIVILEGES;
SQL

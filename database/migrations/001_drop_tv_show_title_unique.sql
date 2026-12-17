-- Apply once after importing the course's original MySQL 8 script.
-- Repeated titles in the supplied dataset require this index to be non-unique.
USE netflixdb;
ALTER TABLE tv_show DROP INDEX idx_tv_show_title;

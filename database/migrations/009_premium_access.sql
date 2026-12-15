USE peliculero_db;

ALTER TABLE users
ADD COLUMN premium_until DATETIME DEFAULT NULL;

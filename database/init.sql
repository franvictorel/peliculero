
-- ========================================
-- PELICULERO DATABASE
-- ========================================

CREATE DATABASE IF NOT EXISTS peliculero_db
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE peliculero_db;

-- ========================================
-- USERS
-- ========================================

CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED AUTO_INCREMENT,

    username VARCHAR(50) NOT NULL,

    email VARCHAR(254) NOT NULL,

    password_hash VARCHAR(255) NOT NULL,

    created_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_users_username (username),

    UNIQUE KEY uq_users_email (email)
);

-- ========================================
-- MOVIES
-- ========================================

CREATE TABLE IF NOT EXISTS movies (
    id INT UNSIGNED AUTO_INCREMENT,

    tmdb_id INT UNSIGNED NOT NULL,

    title VARCHAR(255) NOT NULL,

    original_title VARCHAR(255),

    poster_path VARCHAR(500),

    release_year SMALLINT UNSIGNED,

    created_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_movies_tmdb_id (tmdb_id)
);

-- ========================================
-- USER MOVIES
-- ========================================

CREATE TABLE IF NOT EXISTS user_movies (
    user_id INT UNSIGNED NOT NULL,

    movie_id INT UNSIGNED NOT NULL,

    status ENUM('watchlist', 'watched')
        NOT NULL DEFAULT 'watchlist',

    personal_rating TINYINT UNSIGNED DEFAULT NULL,

    created_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    watched_at DATETIME DEFAULT NULL,

    updated_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id, movie_id),

    CONSTRAINT fk_user_movies_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_user_movies_movie
        FOREIGN KEY (movie_id)
        REFERENCES movies(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_personal_rating
        CHECK (
            personal_rating IS NULL
            OR personal_rating BETWEEN 1 AND 10
        ),

    CONSTRAINT chk_watchlist_rating
        CHECK (
            status = 'watched'
            OR personal_rating IS NULL
        ),

    CONSTRAINT chk_watched_date
        CHECK (
            (status = 'watchlist' AND watched_at IS NULL)
            OR status = 'watched'
        ),

    INDEX idx_user_movies_status (user_id, status)
);

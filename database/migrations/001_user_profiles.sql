-- ========================================
-- MIGRATION 001 - USER PROFILES
-- ========================================

USE peliculero_db;

-- ========================================
-- EXTEND USERS TABLE
-- ========================================

ALTER TABLE users

    ADD COLUMN display_name VARCHAR(60)
        DEFAULT NULL AFTER username,

    ADD COLUMN bio VARCHAR(300)
        DEFAULT NULL AFTER display_name,

    ADD COLUMN avatar_url VARCHAR(500)
        DEFAULT NULL AFTER bio;


-- ========================================
-- USER FAVORITE MOVIES
-- ========================================

CREATE TABLE IF NOT EXISTS user_favorites (

    user_id INT UNSIGNED NOT NULL,

    movie_id INT UNSIGNED NOT NULL,

    position TINYINT UNSIGNED NOT NULL,

    created_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id, movie_id),

    UNIQUE KEY uq_user_favorite_position (
        user_id,
        position
    ),

    CONSTRAINT fk_user_favorites_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_user_favorites_movie
        FOREIGN KEY (movie_id)
        REFERENCES movies(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_favorite_position
        CHECK (position BETWEEN 1 AND 4)
);
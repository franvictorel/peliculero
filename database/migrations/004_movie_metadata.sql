USE peliculero_db;


-- ========================================
-- EXTEND MOVIES
-- ========================================

ALTER TABLE movies

    ADD COLUMN metadata_updated_at DATETIME
        DEFAULT NULL;


-- ========================================
-- GENRES
-- ========================================

CREATE TABLE IF NOT EXISTS genres (

    id INT UNSIGNED NOT NULL,

    name VARCHAR(100) NOT NULL,

    PRIMARY KEY (id)
);


-- ========================================
-- PEOPLE
-- ========================================

CREATE TABLE IF NOT EXISTS people (

    id INT UNSIGNED NOT NULL,

    name VARCHAR(255) NOT NULL,

    PRIMARY KEY (id)
);


-- ========================================
-- MOVIE GENRES
-- ========================================

CREATE TABLE IF NOT EXISTS movie_genres (

    movie_id INT UNSIGNED NOT NULL,

    genre_id INT UNSIGNED NOT NULL,

    PRIMARY KEY (movie_id, genre_id),

    CONSTRAINT fk_movie_genres_movie
        FOREIGN KEY (movie_id)
        REFERENCES movies(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_movie_genres_genre
        FOREIGN KEY (genre_id)
        REFERENCES genres(id)
        ON DELETE CASCADE,

    INDEX idx_movie_genres_genre (genre_id)
);


-- ========================================
-- MOVIE CREDITS
-- ========================================

CREATE TABLE IF NOT EXISTS movie_credits (

    movie_id INT UNSIGNED NOT NULL,

    person_id INT UNSIGNED NOT NULL,

    role ENUM('actor', 'director') NOT NULL,

    credit_order SMALLINT UNSIGNED DEFAULT NULL,

    PRIMARY KEY (movie_id, person_id, role),

    CONSTRAINT fk_movie_credits_movie
        FOREIGN KEY (movie_id)
        REFERENCES movies(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_movie_credits_person
        FOREIGN KEY (person_id)
        REFERENCES people(id)
        ON DELETE CASCADE,

    INDEX idx_movie_credits_person_role (
        person_id,
        role
    )
);
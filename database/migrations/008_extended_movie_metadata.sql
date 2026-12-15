USE peliculero_db;

-- ========================================
-- EXTENDED MOVIE METADATA
-- ========================================

ALTER TABLE movies

    ADD COLUMN runtime_minutes SMALLINT UNSIGNED
        DEFAULT NULL,

    ADD COLUMN original_language VARCHAR(10)
        DEFAULT NULL,

    ADD COLUMN extended_metadata_updated_at DATETIME
        DEFAULT NULL;


-- ========================================
-- PRODUCTION COUNTRIES
-- ========================================

CREATE TABLE IF NOT EXISTS countries (

    code CHAR(2) NOT NULL,

    name VARCHAR(100) NOT NULL,

    PRIMARY KEY (code)
);


-- ========================================
-- MOVIE COUNTRIES
-- ========================================

CREATE TABLE IF NOT EXISTS movie_countries (

    movie_id INT UNSIGNED NOT NULL,

    country_code CHAR(2) NOT NULL,

    PRIMARY KEY (movie_id, country_code),

    CONSTRAINT fk_movie_countries_movie
        FOREIGN KEY (movie_id)
        REFERENCES movies(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_movie_countries_country
        FOREIGN KEY (country_code)
        REFERENCES countries(code)
        ON DELETE CASCADE,

    INDEX idx_movie_countries_country (country_code)
);
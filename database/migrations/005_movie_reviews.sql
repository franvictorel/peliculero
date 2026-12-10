USE peliculero_db;


-- ========================================
-- MOVIE REVIEWS
-- ========================================

CREATE TABLE IF NOT EXISTS reviews (

    id INT UNSIGNED AUTO_INCREMENT,

    user_id INT UNSIGNED NOT NULL,

    movie_id INT UNSIGNED NOT NULL,

    content TEXT NOT NULL,

    contains_spoilers BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_reviews_user_movie (
        user_id,
        movie_id
    ),

    CONSTRAINT fk_reviews_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_reviews_movie
        FOREIGN KEY (movie_id)
        REFERENCES movies(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_reviews_content
        CHECK (
            CHAR_LENGTH(TRIM(content))
            BETWEEN 10 AND 3000
        ),

    CONSTRAINT chk_reviews_spoilers
        CHECK (contains_spoilers IN (0, 1)),

    INDEX idx_reviews_movie_date (
        movie_id,
        created_at
    ),

    INDEX idx_reviews_user_date (
        user_id,
        created_at
    )

);


-- ========================================
-- REVIEW LIKES
-- ========================================

CREATE TABLE IF NOT EXISTS review_likes (

    review_id INT UNSIGNED NOT NULL,

    user_id INT UNSIGNED NOT NULL,

    created_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (
        review_id,
        user_id
    ),

    CONSTRAINT fk_review_likes_review
        FOREIGN KEY (review_id)
        REFERENCES reviews(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_review_likes_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    INDEX idx_review_likes_user (
        user_id
    )

);
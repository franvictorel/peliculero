USE peliculero_db;

CREATE TABLE IF NOT EXISTS user_activity (

    id BIGINT UNSIGNED AUTO_INCREMENT,

    user_id INT UNSIGNED NOT NULL,

    activity_type ENUM(
        'watchlist_added',
        'movie_watched',
        'movie_rated',
        'favorites_updated',
        'user_followed'
    ) NOT NULL,

    movie_id INT UNSIGNED DEFAULT NULL,

    target_user_id INT UNSIGNED DEFAULT NULL,

    rating TINYINT UNSIGNED DEFAULT NULL,

    created_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    CONSTRAINT fk_activity_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_activity_movie
        FOREIGN KEY (movie_id)
        REFERENCES movies(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_activity_target_user
        FOREIGN KEY (target_user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_activity_rating
        CHECK (
            rating IS NULL
            OR rating BETWEEN 1 AND 10
        ),

    CONSTRAINT chk_activity_payload
        CHECK (
            (
                activity_type IN (
                    'watchlist_added',
                    'movie_watched'
                )
                AND movie_id IS NOT NULL
                AND target_user_id IS NULL
                AND rating IS NULL
            )
            OR
            (
                activity_type = 'movie_rated'
                AND movie_id IS NOT NULL
                AND target_user_id IS NULL
                AND rating IS NOT NULL
            )
            OR
            (
                activity_type = 'favorites_updated'
                AND movie_id IS NULL
                AND target_user_id IS NULL
                AND rating IS NULL
            )
            OR
            (
                activity_type = 'user_followed'
                AND movie_id IS NULL
                AND target_user_id IS NOT NULL
                AND target_user_id <> user_id
                AND rating IS NULL
            )
        ),

    INDEX idx_activity_user_date (
        user_id,
        created_at,
        id
    ),

    INDEX idx_activity_date (
        created_at,
        id
    )
);
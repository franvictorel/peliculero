USE peliculero_db;

-- ========================================
-- MOVIE VIEWINGS
-- ========================================

CREATE TABLE movie_viewings (

    id INT UNSIGNED AUTO_INCREMENT,

    user_id INT UNSIGNED NOT NULL,
    movie_id INT UNSIGNED NOT NULL,

    viewed_at DATE NOT NULL,

    rating TINYINT UNSIGNED DEFAULT NULL,

    is_rewatch BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    CONSTRAINT fk_viewings_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_viewings_movie
        FOREIGN KEY (movie_id)
        REFERENCES movies(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_viewings_rating
        CHECK (rating BETWEEN 1 AND 10),

    CONSTRAINT chk_viewings_rewatch
        CHECK (is_rewatch IN (0, 1)),

    INDEX idx_viewings_user_date (
        user_id,
        viewed_at,
        id
    ),

    INDEX idx_viewings_user_movie (
        user_id,
        movie_id
    ),

    INDEX idx_viewings_movie (
        movie_id
    )
);


-- ========================================
-- EXTEND USER ACTIVITY
-- ========================================

ALTER TABLE user_activity
    DROP CHECK chk_activity_payload;


ALTER TABLE user_activity

    MODIFY COLUMN activity_type ENUM(
        'watchlist_added',
        'movie_watched',
        'movie_rated',
        'favorites_updated',
        'user_followed',
        'review_created',
        'movie_viewed'
    ) NOT NULL,

    ADD COLUMN viewing_id INT UNSIGNED DEFAULT NULL,

    ADD CONSTRAINT fk_activity_viewing
        FOREIGN KEY (viewing_id)
        REFERENCES movie_viewings(id)
        ON DELETE CASCADE,

    ADD CONSTRAINT uq_activity_viewing
        UNIQUE (viewing_id);


-- ========================================
-- ACTIVITY PAYLOAD VALIDATION
-- ========================================

ALTER TABLE user_activity

    ADD CONSTRAINT chk_activity_payload

    CHECK (

        (
            viewing_id IS NULL
            AND review_id IS NULL

            AND (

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
            )
        )

        OR

        (
            activity_type = 'review_created'
            AND review_id IS NOT NULL
            AND viewing_id IS NULL
            AND movie_id IS NOT NULL
            AND target_user_id IS NULL
            AND rating IS NULL
        )

        OR

        (
            activity_type = 'movie_viewed'
            AND viewing_id IS NOT NULL
            AND review_id IS NULL
            AND movie_id IS NOT NULL
            AND target_user_id IS NULL
            AND rating IS NULL
        )
    );

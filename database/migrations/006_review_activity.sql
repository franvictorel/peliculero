USE peliculero_db;

ALTER TABLE user_activity
    DROP CHECK chk_activity_payload;

ALTER TABLE user_activity
    MODIFY COLUMN activity_type ENUM(
        'watchlist_added',
        'movie_watched',
        'movie_rated',
        'favorites_updated',
        'user_followed',
        'review_created'
    ) NOT NULL,

    ADD COLUMN review_id INT UNSIGNED DEFAULT NULL,

    ADD CONSTRAINT fk_activity_review
        FOREIGN KEY (review_id)
        REFERENCES reviews(id)
        ON DELETE CASCADE,

    ADD CONSTRAINT uq_activity_review
        UNIQUE (review_id);

ALTER TABLE user_activity
    ADD CONSTRAINT chk_activity_payload
    CHECK (
        (
            review_id IS NULL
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
            AND movie_id IS NOT NULL
            AND target_user_id IS NULL
            AND rating IS NULL
        )
    );

CREATE TABLE user_recent_music (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    video_id VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    channel_name VARCHAR(255) NOT NULL,
    thumbnail_url VARCHAR(500) NULL,
    played_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_recent_user_video (user_id, video_id),
    KEY idx_recent_user_played (user_id, played_at),
    CONSTRAINT fk_recent_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE user_favorite_music (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    video_id VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    channel_name VARCHAR(255) NOT NULL,
    thumbnail_url VARCHAR(500) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_favorite_user_video (user_id, video_id),
    KEY idx_favorite_user_created (user_id, created_at),
    CONSTRAINT fk_favorite_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE youtube_search_cache (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    search_query VARCHAR(255) NOT NULL,
    results JSON NOT NULL,
    cached_at TIMESTAMP NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    UNIQUE KEY uq_youtube_search_query (search_query),
    KEY idx_youtube_search_expiry (expires_at)
);
CREATE TABLE recommended_playlists (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

CREATE TABLE recommended_playlist_tracks (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  playlist_id INT UNSIGNED NOT NULL,
  video_id VARCHAR(20) NOT NULL,
  title VARCHAR(255) NOT NULL,
  channel_title VARCHAR(255) NOT NULL,
  thumbnail VARCHAR(500) NULL,
  position INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_recommended_playlist_video (playlist_id, video_id),
  CONSTRAINT fk_recommended_playlist_tracks_playlist
    FOREIGN KEY (playlist_id) REFERENCES recommended_playlists (id)
    ON DELETE CASCADE
);

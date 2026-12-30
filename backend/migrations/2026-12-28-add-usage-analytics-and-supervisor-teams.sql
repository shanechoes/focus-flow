ALTER TABLE users
  ADD COLUMN last_login_at DATETIME NULL,
  ADD COLUMN team_id INT UNSIGNED NULL;

CREATE TABLE supervisor_teams (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  supervisor_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_supervisor_teams_name (name),
  KEY idx_supervisor_teams_supervisor (supervisor_id),
  CONSTRAINT fk_supervisor_teams_supervisor
    FOREIGN KEY (supervisor_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE users
  ADD KEY idx_users_team (team_id),
  ADD CONSTRAINT fk_users_team
    FOREIGN KEY (team_id) REFERENCES supervisor_teams (id)
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE music_play_events (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  music_id INT UNSIGNED NULL,
  video_id VARCHAR(20) NULL,
  playlist_id INT UNSIGNED NULL,
  track_title VARCHAR(255) NOT NULL,
  artist VARCHAR(255) NULL,
  playlist_name VARCHAR(150) NULL,
  completed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_music_play_events_video (video_id),
  KEY idx_music_play_events_playlist (playlist_id),
  KEY idx_music_play_events_completed_at (completed_at),
  CONSTRAINT fk_music_play_events_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_music_play_events_music
    FOREIGN KEY (music_id) REFERENCES music (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_music_play_events_playlist
    FOREIGN KEY (playlist_id) REFERENCES recommended_playlists (id)
    ON DELETE SET NULL ON UPDATE CASCADE
);

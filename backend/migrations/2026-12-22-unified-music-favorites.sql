-- Keep existing YouTube rows intact; legacy rows become music_type='youtube'.
ALTER TABLE user_favorite_music
  MODIFY video_id VARCHAR(32) NULL,
  ADD COLUMN music_type ENUM('youtube', 'my_music') NOT NULL DEFAULT 'youtube' AFTER video_id,
  ADD COLUMN music_id INT UNSIGNED NULL AFTER music_type,
  ADD UNIQUE KEY uq_favorite_user_type_music (user_id, music_type, music_id);

ALTER TABLE users
  ADD COLUMN role ENUM('Admin', 'Supervisor', 'Member') NOT NULL DEFAULT 'Member';

ALTER TABLE tasks
  ADD COLUMN supervisor_id INT UNSIGNED NULL,
  ADD INDEX IDX_tasks_supervisor_id (supervisor_id),
  ADD CONSTRAINT FK_tasks_supervisor_id
    FOREIGN KEY (supervisor_id) REFERENCES users(id)
    ON DELETE SET NULL
    ON UPDATE CASCADE;

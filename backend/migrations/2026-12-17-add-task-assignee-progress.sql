ALTER TABLE task_assignees
  ADD COLUMN status ENUM('Pending', 'In Progress', 'Completed')
    NOT NULL DEFAULT 'Pending',
  ADD COLUMN started_at DATETIME NULL,
  ADD COLUMN completed_at DATETIME NULL;

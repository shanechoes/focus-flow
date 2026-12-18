ALTER TABLE tasks
  MODIFY COLUMN status ENUM('Pending', 'In Progress', 'Completed')
  NOT NULL DEFAULT 'Pending';

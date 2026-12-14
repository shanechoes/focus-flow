CREATE TABLE task_notification_supervisors (
  task_id INT UNSIGNED NOT NULL,
  supervisor_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (task_id, supervisor_id),
  INDEX idx_task_notification_supervisors_supervisor_id (supervisor_id),
  CONSTRAINT fk_task_notification_supervisors_task
    FOREIGN KEY (task_id) REFERENCES tasks(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_task_notification_supervisors_supervisor
    FOREIGN KEY (supervisor_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE task_assignees (
  task_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (task_id, member_id),
  INDEX IDX_task_assignees_member_id (member_id),
  CONSTRAINT FK_task_assignees_task_id
    FOREIGN KEY (task_id) REFERENCES tasks(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT FK_task_assignees_member_id
    FOREIGN KEY (member_id) REFERENCES users(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
);

INSERT INTO task_assignees (task_id, member_id)
SELECT task.id, task.user_id
FROM tasks task
INNER JOIN users assigned_user ON assigned_user.id = task.user_id
WHERE assigned_user.role = 'Member';

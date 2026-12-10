export type GuestTaskPriority = 'Low' | 'Medium' | 'High';
export type GuestTaskStatus = 'Pending' | 'Completed';

export interface GuestTask {
  id: string;
  title: string;
  description: string;
  deadline: string | null;
  priority: GuestTaskPriority;
  status: GuestTaskStatus;
}

export const GUEST_TASKS_STORAGE_KEY = 'focusflow_guest_tasks';

const isGuestTask = (value: unknown): value is GuestTask => {
  if (!value || typeof value !== 'object') return false;
  const task = value as Record<string, unknown>;

  return (
    typeof task.id === 'string' &&
    typeof task.title === 'string' &&
    typeof task.description === 'string' &&
    (task.deadline === null || typeof task.deadline === 'string') &&
    (task.priority === 'Low' ||
      task.priority === 'Medium' ||
      task.priority === 'High') &&
    (task.status === 'Pending' || task.status === 'Completed')
  );
};

export const readGuestTasks = (): GuestTask[] => {
  const storedTasks = localStorage.getItem(GUEST_TASKS_STORAGE_KEY);
  if (storedTasks === null) return [];

  let parsedTasks: unknown;
  try {
    parsedTasks = JSON.parse(storedTasks);
  } catch {
    throw new Error('Data tugas tamu di browser tidak dapat dibaca.');
  }

  if (
    !Array.isArray(parsedTasks) ||
    parsedTasks.length > 5 ||
    !parsedTasks.every(isGuestTask)
  ) {
    throw new Error('Data tugas tamu di browser tidak valid.');
  }

  return parsedTasks;
};

export const saveGuestTasks = (tasks: GuestTask[]) => {
  localStorage.setItem(GUEST_TASKS_STORAGE_KEY, JSON.stringify(tasks));
};

export const clearGuestTasks = () => {
  localStorage.removeItem(GUEST_TASKS_STORAGE_KEY);
};

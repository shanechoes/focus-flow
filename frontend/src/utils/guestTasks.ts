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
const LEGACY_GUEST_TASKS_STORAGE_KEY = GUEST_TASKS_STORAGE_KEY;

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

const parseGuestTasks = (storedTasks: string): GuestTask[] => {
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

export const readGuestTasks = (): GuestTask[] => {
  const sessionTasks = sessionStorage.getItem(GUEST_TASKS_STORAGE_KEY);

  if (sessionTasks !== null) {
    const tasks = parseGuestTasks(sessionTasks);
    localStorage.removeItem(LEGACY_GUEST_TASKS_STORAGE_KEY);
    return tasks;
  }

  const legacyTasks = localStorage.getItem(LEGACY_GUEST_TASKS_STORAGE_KEY);
  if (legacyTasks === null) return [];

  const tasks = parseGuestTasks(legacyTasks);
  sessionStorage.setItem(GUEST_TASKS_STORAGE_KEY, JSON.stringify(tasks));
  localStorage.removeItem(LEGACY_GUEST_TASKS_STORAGE_KEY);
  return tasks;
};

export const saveGuestTasks = (tasks: GuestTask[]) => {
  sessionStorage.setItem(GUEST_TASKS_STORAGE_KEY, JSON.stringify(tasks));
};

export const clearGuestTasks = () => {
  sessionStorage.removeItem(GUEST_TASKS_STORAGE_KEY);
  localStorage.removeItem(GUEST_TASKS_STORAGE_KEY);
};

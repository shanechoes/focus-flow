<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import api from '../services/api';

interface Task {
  id: number;
  title: string;
  description?: string | null;
  supervisorEmail?: string | null;
  deadline?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  totalFocusSeconds?: number;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Pending' | 'In Progress' | 'Completed';
}

interface ActivePomodoroSession {
  taskId?: number | null;
  sessionType: 'Focus' | 'Short Break' | 'Long Break';
  status: 'Running' | 'Paused' | 'Completed' | 'Interrupted';
  remainingSeconds?: number;
}

type TaskListEntry =
  | { type: 'day'; key: string; label: string; count: number }
  | { type: 'task'; key: string; task: Task };

interface TaskForm {
  title: string;
  description: string;
  supervisorEmail: string;
  deadline: string;
  priority: 'Low' | 'Medium' | 'High';
}

const tasks = ref<Task[]>([]);
const loading = ref(false);
const saving = ref(false);
const errorMessage = ref('');
const formError = ref('');
const focusTimeErrorMessage = ref('');
const activeFocusSession = ref<ActivePomodoroSession | null>(null);
const focusTimeSyncedAt = ref(Date.now());
const focusTimeTick = ref(Date.now());

const today = new Date();
const todayDateTime = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, '0'),
  String(today.getDate()).padStart(2, '0'),
].join('-');
const todayDateLabel = today.toLocaleDateString('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const activeTab = ref<'Pending' | 'In Progress' | 'Completed'>('Pending');
const selectedCompletionDate = ref('recent');

const showForm = ref(false);
const editingTaskId = ref<number | null>(null);

const form = ref<TaskForm>({
  title: '',
  description: '',
  supervisorEmail: '',
  deadline: '',
  priority: 'Medium',
});

const filteredTasks = computed(() => {
  return tasks.value.filter(
    task => task.status === activeTab.value
  );
});

const getDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const getRecentCompletionDateKeys = () => {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  return [getDateKey(today), getDateKey(yesterday)];
};

const completedTaskGroups = computed(() => {
  const groups = new Map<string, { label: string; tasks: Task[] }>();

  for (const task of filteredTasks.value) {
    const completedDate = task.completedAt
      ? new Date(task.completedAt)
      : null;
    const validDate =
      completedDate && !Number.isNaN(completedDate.getTime())
        ? completedDate
        : null;
    const key = validDate ? getDateKey(validDate) : 'unknown';

    let label = 'Tanggal tidak tersedia';

    if (validDate) {
      const today = new Date();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      if (key === getDateKey(today)) {
        label = 'Hari ini';
      } else if (key === getDateKey(yesterday)) {
        label = 'Kemarin';
      } else {
        label = new Date(
          validDate.getFullYear(),
          validDate.getMonth(),
          validDate.getDate(),
        ).toLocaleDateString('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
      }
    }

    const group = groups.get(key) ?? { label, tasks: [] };
    group.tasks.push(task);
    groups.set(key, group);
  }

  return [...groups.entries()]
    .sort(([dateA], [dateB]) => {
      if (dateA === 'unknown') return 1;
      if (dateB === 'unknown') return -1;
      return dateB.localeCompare(dateA);
    })
    .map(([key, group]) => ({
      key,
      label: group.label,
      tasks: group.tasks.sort(
        (taskA, taskB) =>
          new Date(taskB.completedAt ?? 0).getTime() -
          new Date(taskA.completedAt ?? 0).getTime(),
      ),
    }));
});

const olderCompletedTaskGroups = computed(() => {
    const recentDateKeys = getRecentCompletionDateKeys();

    return completedTaskGroups.value.filter(
      group => group.key === 'unknown' || !recentDateKeys.includes(group.key),
    );
});

const taskListEntries = computed<TaskListEntry[]>(() => {
  if (activeTab.value !== 'Completed') {
    return filteredTasks.value.map(task => ({
      type: 'task',
      key: `task-${task.id}`,
      task,
    }));
  }

  const visibleGroups =
    selectedCompletionDate.value === 'recent'
      ? completedTaskGroups.value.filter(group =>
          getRecentCompletionDateKeys().includes(group.key),
        )
      : completedTaskGroups.value.filter(
          group => group.key === selectedCompletionDate.value,
        );

  return visibleGroups.flatMap(group => [
    {
      type: 'day' as const,
      key: `day-${group.key}`,
      label: group.label,
      count: group.tasks.length,
    },
    ...group.tasks.map(task => ({
      type: 'task' as const,
      key: `task-${task.id}`,
      task,
    })),
  ]);
});

const pendingCount = computed(() => {
  return tasks.value.filter(
    task => task.status === 'Pending'
  ).length;
});

const inProgressCount = computed(() => {
  return tasks.value.filter(
    task => task.status === 'In Progress'
  ).length;
});

const completedCount = computed(() => {
  return tasks.value.filter(
    task => task.status === 'Completed'
  ).length;
});

const activeTaskCount = computed(
  () => pendingCount.value + inProgressCount.value,
);

let focusTimeRefreshInterval: ReturnType<typeof setInterval> | null = null;
let focusTimeTickInterval: ReturnType<typeof setInterval> | null = null;

// Mengambil daftar tugas
const loadTasks = async () => {
  try {
    loading.value = true;
    errorMessage.value = '';

    const response = await api.get('/tasks');

    tasks.value = Array.isArray(response.data)
      ? response.data
      : response.data.data ?? [];
    focusTimeSyncedAt.value = Date.now();
  } catch (error: any) {
    console.error('Tasks error:', error);

    errorMessage.value =
      error.response?.data?.message ||
      'Failed to load tasks.';
  } finally {
    loading.value = false;
  }
};

const refreshActiveFocusSession = async () => {
  try {
    const response = await api.get('/pomodoro/active');
    activeFocusSession.value = response.data;
    focusTimeSyncedAt.value = Date.now();
    return true;
  } catch (error) {
    console.error('Active focus session refresh error:', error);
    activeFocusSession.value = null;
    focusTimeSyncedAt.value = Date.now();
    return false;
  }
};

const refreshFocusTimes = async () => {
  try {
    const response = await api.get('/tasks');
    const latestTasks = Array.isArray(response.data)
      ? response.data
      : response.data.data ?? [];
    const focusTimes = new Map<number, number>(
      latestTasks.map((task: Task) => [
        task.id,
        task.totalFocusSeconds ?? 0,
      ]),
    );

    tasks.value = tasks.value.map(task => ({
      ...task,
      totalFocusSeconds: focusTimes.get(task.id) ?? 0,
    }));
    const sessionSynced = await refreshActiveFocusSession();
    focusTimeErrorMessage.value = sessionSynced
      ? ''
      : 'Failed to sync focus timer.';
  } catch (error) {
    console.error('Task focus time refresh error:', error);
    focusTimeErrorMessage.value =
      'Failed to update total focus time. Try reloading the page.';
  }
};

// Membuka formulir tambah tugas
const openAddForm = () => {
  editingTaskId.value = null;

  form.value = {
    title: '',
    description: '',
    supervisorEmail: '',
    deadline: '',
    priority: 'Medium',
  };

  formError.value = '';
  showForm.value = true;
};

const toDateTimeLocal = (dateTime: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateTime)) {
    return `${dateTime}T00:00`;
  }

  const parsedDate = new Date(dateTime);
  if (Number.isNaN(parsedDate.getTime())) return '';

  const localDate = new Date(
    parsedDate.getTime() - parsedDate.getTimezoneOffset() * 60_000,
  );
  return localDate.toISOString().slice(0, 16);
};

// Membuka formulir edit tugas
const openEditForm = (task: Task) => {
  editingTaskId.value = task.id;

  form.value = {
    title: task.title,
    description: task.description || '',
    supervisorEmail: task.supervisorEmail || '',
    deadline: task.deadline
      ? toDateTimeLocal(String(task.deadline))
      : '',
    priority: task.priority,
  };

  formError.value = '';
  showForm.value = true;
};

// Menutup formulir
const closeForm = () => {
  showForm.value = false;
  editingTaskId.value = null;
  formError.value = '';
};

// Menambah atau mengedit tugas
const saveTask = async () => {
  if (!form.value.title.trim()) {
    formError.value = 'Task title is required.';
    return;
  }

  try {
    saving.value = true;
    formError.value = '';

    const payload = {
      title: form.value.title.trim(),
      description: form.value.description.trim() || null,
      supervisorEmail: form.value.supervisorEmail.trim() || null,
      deadline: form.value.deadline
        ? new Date(form.value.deadline).toISOString()
        : null,
      priority: form.value.priority,
    };

    if (editingTaskId.value !== null) {
      await api.patch(
        `/tasks/${editingTaskId.value}`,
        payload
      );
    } else {
      await api.post('/tasks', payload);
    }

    closeForm();
    await loadTasks();
  } catch (error: any) {
    console.error('Save task error:', error);

    formError.value =
      error.response?.data?.message ||
      'Failed to save task.';
  } finally {
    saving.value = false;
  }
};

// Menyelesaikan tugas
const completeTask = async (id: number) => {
  try {
    await api.patch(`/tasks/${id}/complete`);
    await loadTasks();
  } catch (error: any) {
    alert(
      error.response?.data?.message ||
      'Failed to complete task.'
    );
  }
};

const startTask = async (id: number) => {
  try {
    await api.patch(`/tasks/${id}/start`);
    await loadTasks();
  } catch (error: any) {
    alert(
      error.response?.data?.message ||
      'Failed to start task.'
    );
  }
};

// Memulihkan tugas
const restoreTask = async (id: number) => {
  try {
    await api.patch(`/tasks/${id}/restore`);
    await loadTasks();
  } catch (error: any) {
    alert(
      error.response?.data?.message ||
      'Failed to restore task.'
    );
  }
};

// Menghapus tugas
const deleteTask = async (id: number) => {
  const confirmed = window.confirm(
    'Are you sure you want to delete this task?'
  );

  if (!confirmed) return;

  try {
    await api.delete(`/tasks/${id}`);
    await loadTasks();
  } catch (error: any) {
    alert(
      error.response?.data?.message ||
      'Failed to delete task.'
    );
  }
};

const priorityClass = (priority: string) => {
  return priority.toLowerCase();
};

const formatDeadline = (deadline?: string | null) => {
  if (!deadline) return 'No deadline';

  return new Date(deadline).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatCompletedAt = (completedAt?: string | null) => {
  if (!completedAt) return 'Waktu selesai tidak tersedia';

  const date = new Date(completedAt);
  if (Number.isNaN(date.getTime())) return 'Waktu selesai tidak tersedia';

  return date.toLocaleString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatStartedAt = (startedAt?: string | null) => {
  if (!startedAt) return null;

  const date = new Date(startedAt);
  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatFocusTime = (seconds?: number) => {
  const totalMinutes = Math.floor(Math.max(0, seconds ?? 0) / 60);
  return `${totalMinutes}m`;
};

const getTaskFocusSeconds = (task: Task) => {
  const session = activeFocusSession.value;
  if (
    !session ||
    session.status !== 'Running' ||
    session.sessionType !== 'Focus' ||
    session.taskId !== task.id
  ) {
    return task.totalFocusSeconds;
  }

  const secondsSinceSync = Math.max(
    0,
    Math.floor((focusTimeTick.value - focusTimeSyncedAt.value) / 1000),
  );
  const elapsedSeconds =
    session.remainingSeconds === undefined
      ? secondsSinceSync
      : Math.min(secondsSinceSync, session.remainingSeconds);

  return (task.totalFocusSeconds ?? 0) + elapsedSeconds;
};

onMounted(() => {
  void loadTasks();
  void refreshActiveFocusSession();
  focusTimeTickInterval = setInterval(() => {
    focusTimeTick.value = Date.now();
  }, 1000);
  focusTimeRefreshInterval = setInterval(() => {
    void refreshFocusTimes();
  }, 15_000);
});

onUnmounted(() => {
  if (focusTimeRefreshInterval) {
    clearInterval(focusTimeRefreshInterval);
    focusTimeRefreshInterval = null;
  }
  if (focusTimeTickInterval) {
    clearInterval(focusTimeTickInterval);
    focusTimeTickInterval = null;
  }
});
</script>

<template>
  <div class="tasks-page">

    <!-- HEADER -->
    <header class="page-header">
      <div>
        <p class="eyebrow">ORGANIZE YOUR WORK</p>
        <h1>My Tasks</h1>
        <p class="subtitle">
          Manage your tasks and make every day productive.
        </p>
        <time class="today-date" :datetime="todayDateTime">
          {{ todayDateLabel }}
        </time>
      </div>

      <button class="add-button" @click="openAddForm">
        + Add Task
      </button>
    </header>

    <!-- SUMMARY -->
    <section class="task-summary">
      <div>
        <span>Active Tasks</span>
        <strong>{{ activeTaskCount }}</strong>
      </div>

      <div>
        <span>Completed</span>
        <strong>{{ completedCount }}</strong>
      </div>
    </section>

    <p v-if="focusTimeErrorMessage" class="focus-time-error">
      {{ focusTimeErrorMessage }}
    </p>

    <!-- TABS -->
    <div class="task-tabs">
      <button
        :class="{ selected: activeTab === 'Pending' }"
        @click="activeTab = 'Pending'"
      >
        Tasks
        <span>{{ pendingCount }}</span>
      </button>

      <button
        :class="{ selected: activeTab === 'In Progress' }"
        @click="activeTab = 'In Progress'"
      >
        In Progress
        <span>{{ inProgressCount }}</span>
      </button>

      <button
        :class="{ selected: activeTab === 'Completed' }"
        @click="activeTab = 'Completed'"
      >
        Completed
        <span>{{ completedCount }}</span>
      </button>
    </div>

    <div
      v-if="activeTab === 'Completed' && completedTaskGroups.length"
      class="history-filter"
    >
      <label for="completion-date">Tampilkan riwayat task</label>
      <select id="completion-date" v-model="selectedCompletionDate">
        <option value="recent">Hari ini &amp; Kemarin</option>
        <option
          v-for="group in olderCompletedTaskGroups"
          :key="group.key"
          :value="group.key"
        >
          {{ group.label }}
        </option>
      </select>
    </div>

    <!-- LOADING -->
    <div v-if="loading" class="empty-state" role="status" aria-live="polite">
      Memuat tugas...
    </div>

    <!-- ERROR -->
    <div v-else-if="errorMessage" class="error-state" role="alert">
      <div class="error-icon" aria-hidden="true">!</div>
      <div class="error-copy">
        <h3>Tugas belum bisa dimuat</h3>
        <p>{{ errorMessage }}</p>
        <p class="error-help">
          Periksa koneksi internet, lalu coba muat ulang daftar tugas.
        </p>
      </div>
      <button @click="loadTasks" :disabled="loading">
        {{ loading ? 'Memuat...' : 'Coba lagi' }}
      </button>
    </div>

    <!-- EMPTY -->
    <div v-else-if="taskListEntries.length === 0" class="empty-state">
      <div class="empty-icon">🍅</div>

      <h3>
        {{
          activeTab === 'Pending'
            ? 'No tasks yet'
            : activeTab === 'In Progress'
              ? 'No tasks in progress'
              : completedCount === 0
                ? 'No completed tasks'
                : selectedCompletionDate === 'recent'
                  ? 'Tidak ada task selesai hari ini atau kemarin'
                  : 'Tidak ada task selesai pada tanggal ini'
        }}
      </h3>

      <p>
        {{
          activeTab === 'Pending'
            ? 'Add your first task and start making progress.'
            : activeTab === 'In Progress'
              ? 'Tasks you have started will appear here.'
              : completedCount === 0
                ? 'Your completed tasks will appear here.'
                : selectedCompletionDate === 'recent'
                  ? 'Pilih tanggal lain untuk melihat riwayat sebelumnya.'
                  : 'Pilih tanggal lain untuk melihat riwayat.'
        }}
      </p>
    </div>

    <!-- TASK LIST -->
    <div v-else class="task-list">
      <template v-for="entry in taskListEntries" :key="entry.key">
        <div v-if="entry.type === 'day'" class="task-day-heading">
          <h2>{{ entry.label }}</h2>
          <span>{{ entry.count }} tugas</span>
        </div>

        <article v-else class="task-card">
          <div class="task-main">
            <div class="task-title-row">
              <h3 :class="{ completed: entry.task.status === 'Completed' }">
                {{ entry.task.title }}
              </h3>

              <span
                class="priority-badge"
                :class="priorityClass(entry.task.priority)"
              >
                {{ entry.task.priority }}
              </span>
              <span
                class="status-badge"
                :class="entry.task.status.toLowerCase().replace(' ', '-')"
              >
                {{
                  entry.task.status === 'In Progress'
                    ? 'Sedang dalam proses'
                    : entry.task.status === 'Pending'
                      ? 'Belum dimulai'
                      : 'Selesai'
                }}
              </span>
            </div>

            <p
              v-if="entry.task.description"
              class="task-description"
            >
              {{ entry.task.description }}
            </p>

            <p
              v-if="entry.task.supervisorEmail"
              class="task-supervisor-email"
            >
              Email atasan: {{ entry.task.supervisorEmail }}
            </p>

            <div class="task-meta">
              <span v-if="formatStartedAt(entry.task.startedAt)">
                ▶ Mulai: {{ formatStartedAt(entry.task.startedAt) }}
              </span>
              <span v-if="entry.task.status === 'Completed'">
                ✓ Selesai: {{ formatCompletedAt(entry.task.completedAt) }}
              </span>
              <span v-else>
                ◷ {{ formatDeadline(entry.task.deadline) }}
              </span>
              <span>
                ⏱ Focus time: {{ formatFocusTime(getTaskFocusSeconds(entry.task)) }}
              </span>
            </div>
          </div>

          <div class="task-actions">
            <button
              v-if="entry.task.status !== 'Completed'"
              class="edit-button"
              @click="openEditForm(entry.task)"
            >
              Edit
            </button>

            <button
              v-if="entry.task.status === 'Pending'"
              class="progress-button"
              @click="startTask(entry.task.id)"
            >
              ▶ Start
            </button>

            <button
              v-if="entry.task.status !== 'Completed'"
              class="complete-button"
              @click="completeTask(entry.task.id)"
            >
              ✓ Complete
            </button>

            <button
              v-if="entry.task.status === 'In Progress'"
              class="restore-button"
              @click="restoreTask(entry.task.id)"
            >
              ↶ Back to Tasks
            </button>

            <button
              v-else-if="entry.task.status === 'Completed'"
              class="restore-button"
              @click="restoreTask(entry.task.id)"
            >
              ↶ Restore
            </button>

            <button
              class="delete-button"
              title="Delete task"
              @click="deleteTask(entry.task.id)"
            >
              ×
            </button>
          </div>
        </article>
      </template>
    </div>

    <!-- ADD / EDIT MODAL -->
    <div
      v-if="showForm"
      class="modal-overlay"
      @click.self="closeForm"
    >
      <div class="task-modal">

        <div class="modal-header">
          <div>
            <p class="eyebrow">TASK MANAGEMENT</p>

            <h2>
              {{ editingTaskId !== null ? 'Edit Task' : 'Add New Task' }}
            </h2>
          </div>

          <button
            class="close-button"
            type="button"
            @click="closeForm"
          >
            ×
          </button>
        </div>

        <form @submit.prevent="saveTask">

          <div class="form-group">
            <label for="task-title">Task Title *</label>

            <input
              id="task-title"
              v-model="form.title"
              type="text"
              placeholder="Enter your task title"
              maxlength="255"
              required
            />
          </div>

          <div class="form-group">
            <label for="task-description">
              Description
              <span>(Optional)</span>
            </label>

            <textarea
              id="task-description"
              v-model="form.description"
              placeholder="Describe your task..."
              rows="3"
            ></textarea>
          </div>

          <div class="form-group">
            <label for="task-supervisor-email">
              Email atasan / pemberi tugas
              <span>(Opsional)</span>
            </label>

            <input
              id="task-supervisor-email"
              v-model="form.supervisorEmail"
              type="email"
              autocomplete="email"
              placeholder="nama@perusahaan.com"
              maxlength="150"
            />
          </div>

          <div class="form-group">
            <label for="task-deadline">
              Deadline date &amp; time
              <span>(Optional)</span>
            </label>

            <input
              id="task-deadline"
              v-model="form.deadline"
              type="datetime-local"
            />
          </div>

          <div class="form-group">
            <label for="task-priority">Priority *</label>

            <select
              id="task-priority"
              v-model="form.priority"
              required
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </div>

          <p v-if="formError" class="form-error">
            {{ formError }}
          </p>

          <div class="modal-actions">
            <button
              type="button"
              class="cancel-button"
              @click="closeForm"
            >
              Cancel
            </button>

            <button
              type="submit"
              class="save-button"
              :disabled="saving"
            >
              {{
                saving
                  ? 'Saving...'
                  : editingTaskId !== null
                    ? 'Save Changes'
                    : 'Create Task'
              }}
            </button>
          </div>

        </form>
      </div>
    </div>

  </div>
</template>

<style scoped>
.tasks-page {
  width: 100%;
  color: var(--text-main);
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 28px;
}

.eyebrow {
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  margin-bottom: 10px;
}

.page-header h1 {
  font-size: 27px;
  color: var(--text-main);
}

.subtitle {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 8px;
}

.today-date {
  display: inline-flex;
  margin-top: 10px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--bg-accent);
  color: var(--accent-hover);
  font-size: 11px;
  font-weight: 600;
}

.add-button,
.save-button {
  border: none;
  border-radius: 9px;
  padding: 11px 15px;
  background: var(--accent-color);
  color: var(--bg-card);
  font-size: 11px;
  cursor: pointer;
}

.add-button:hover,
.save-button:hover:not(:disabled) {
  background: var(--accent-color);
}

.task-summary {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 28px;
}

.task-summary div {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  padding: 16px;
  border-radius: 12px;
}

.task-summary span {
  display: block;
  color: var(--text-secondary);
  font-size: 10px;
}

.task-summary strong {
  display: block;
  font-size: 24px;
  margin-top: 9px;
  color: var(--text-main);
}

.task-tabs {
  display: flex;
  gap: 22px;
  border-bottom: 1px solid var(--border-color);
  margin-bottom: 20px;
}

.task-tabs button {
  background: none;
  border: none;
  padding: 12px 2px;
  color: var(--text-secondary);
  font-size: 12px;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}

.task-tabs button.selected {
  color: var(--accent-color);
  font-weight: 600;
  border-bottom-color: var(--accent-color);
}

.task-tabs span {
  margin-left: 5px;
  font-size: 10px;
}

.history-filter {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin: -5px 0 18px;
}

.history-filter label {
  color: var(--text-secondary);
  font-size: 11px;
}

.history-filter select {
  min-width: 190px;
  max-width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-card);
  color: var(--text-main);
  font-size: 11px;
}

.task-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.task-day-heading {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-top: 12px;
  padding: 0 2px 8px;
  border-bottom: 1px solid var(--border-color);
}

.task-day-heading:first-child {
  margin-top: 0;
}

.task-day-heading h2 {
  color: var(--text-main);
  font-size: 14px;
  text-transform: capitalize;
}

.task-day-heading span {
  color: var(--text-secondary);
  font-size: 11px;
}

.task-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 17px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
}

.task-main {
  min-width: 0;
}

.task-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 9px;
}

.task-title-row h3 {
  font-size: 13px;
  color: var(--text-main);
  overflow-wrap: anywhere;
}

.task-title-row h3.completed {
  text-decoration: line-through;
  color: var(--text-muted);
}

.priority-badge {
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 9px;
}

.status-badge {
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 9px;
}

.status-badge.pending {
  color: #8a641e;
  background: #fbf3df;
}

.status-badge.in-progress {
  color: #6e5a92;
  background: #f1edf8;
}

.status-badge.completed {
  color: #4f7655;
  background: #edf5ec;
}

.priority-badge.high {
  color: var(--accent-color);
  background: var(--bg-accent);
}

.priority-badge.medium {
  color: var(--text-secondary);
  background: var(--bg-soft);
}

.priority-badge.low {
  color: var(--text-secondary);
  background: var(--bg-soft);
}

.task-description {
  font-size: 11px;
  color: var(--text-secondary);
  margin-top: 9px;
  line-height: 1.5;
}

.task-supervisor-email {
  margin-top: 8px;
  color: var(--text-secondary);
  font-size: 10px;
  overflow-wrap: anywhere;
}

.task-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--text-secondary);
  font-size: 10px;
  margin-top: 12px;
}

.focus-time-error {
  margin-bottom: 12px;
  color: #b75d51;
  font-size: 11px;
}

.task-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.task-actions button {
  border: none;
  border-radius: 7px;
  padding: 9px 10px;
  font-size: 10px;
  cursor: pointer;
}

.edit-button {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.complete-button {
  background: var(--bg-accent);
  color: var(--accent-color);
}

.progress-button {
  background: #f1edf8;
  color: #6e5a92;
}

.restore-button {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.delete-button {
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 16px !important;
}

.empty-state {
  text-align: center;
  padding: 55px 15px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 13px;
  color: var(--text-secondary);
}

.empty-icon {
  font-size: 42px;
  margin-bottom: 15px;
}

.empty-state h3 {
  color: var(--text-main);
  font-size: 14px;
  margin-bottom: 8px;
}

.empty-state p {
  font-size: 11px;
  color: var(--text-secondary, #aaa39a);
}

.error-state {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 18px;
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: var(--bg-accent);
  color: var(--text-main);
}

.error-state button {
  flex: 0 0 auto;
  margin-left: auto;
  padding: 9px 13px;
  border: none;
  border-radius: 7px;
  background: var(--bg-card);
  color: var(--text-main);
  cursor: pointer;
}

.error-state button:disabled {
  opacity: 0.65;
  cursor: wait;
}

.error-icon {
  display: grid;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 50%;
  background: #f9e4df;
  font-weight: 700;
}

.error-copy {
  min-width: 0;
}

.error-copy h3 {
  margin-bottom: 5px;
  font-size: 13px;
}

.error-copy p {
  font-size: 11px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.error-copy .error-help {
  margin-top: 4px;
  color: #96746f;
}

.error-state button:hover:not(:disabled) {
  background: #9d584e;
}

/* MODAL */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(45, 39, 35, 0.35);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 20px;
}

.task-modal {
  background: var(--bg-card);
  width: 100%;
  max-width: 480px;
  border-radius: 17px;
  padding: 25px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 15px 50px rgba(0, 0, 0, 0.1);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 25px;
}

.modal-header h2 {
  font-size: 21px;
  color: var(--text-main);
}

.close-button {
  border: none;
  background: var(--bg-soft);
  color: var(--text-secondary);
  width: 30px;
  height: 30px;
  border-radius: 50%;
  font-size: 19px;
  cursor: pointer;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 18px;
}

.form-group label {
  color: var(--text-main);
  font-size: 11px;
  font-weight: 600;
}

.form-group label span {
  color: var(--text-muted);
  font-weight: 400;
}

.form-group input,
.form-group textarea,
.form-group select {
  width: 100%;
  border: 1px solid var(--border-color);
  background: var(--bg-soft);
  border-radius: 8px;
  padding: 12px;
  font-size: 11px;
  color: var(--text-main);
  outline: none;
}

.form-group input:focus,
.form-group textarea:focus,
.form-group select:focus {
  border-color: var(--accent-color);
}

.form-group textarea {
  resize: vertical;
}

.form-error {
  background: var(--bg-accent);
  color: var(--text-main);
  padding: 10px;
  border-radius: 7px;
  font-size: 11px;
  margin-bottom: 15px;
  border: 1px solid var(--border-color);
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 25px;
}

.cancel-button {
  border: 1px solid var(--border-color);
  background: var(--bg-soft);
  color: var(--text-secondary);
  border-radius: 8px;
  padding: 11px 15px;
  font-size: 11px;
  cursor: pointer;
}

.save-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

@media (max-width: 600px) {
  .page-header {
    align-items: stretch;
    flex-direction: column;
  }

  .page-header h1 {
    font-size: 23px;
  }

  .add-button {
    align-self: flex-start;
  }

  .task-tabs {
    gap: 16px;
    overflow-x: auto;
    white-space: nowrap;
  }

  .task-summary {
    gap: 8px;
  }

  .task-summary div {
    padding: 12px;
  }

  .history-filter {
    align-items: stretch;
    flex-direction: column;
  }

  .history-filter select {
    width: 100%;
  }

  .task-card {
    align-items: flex-start;
    flex-direction: column;
  }

  .task-actions {
    width: 100%;
    justify-content: flex-start;
    flex-wrap: wrap;
  }

  .task-actions button {
    min-height: 38px;
  }

  .task-modal {
    padding: 20px;
  }

  .error-state {
    flex-wrap: wrap;
  }

  .error-state button {
    margin-left: 36px;
  }
}
</style>

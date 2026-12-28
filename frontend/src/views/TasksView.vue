<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { AxiosError } from 'axios';
import api from '../services/api';
import { useAuthStore } from '../stores/auth';
import { useConfirmationStore } from '../stores/confirmation';

interface Task {
  id: number;
  title: string;
  description?: string | null;
  imagePath?: string | null;
  supervisorEmail?: string | null;
  notificationSupervisors?: SupervisorAccount[];
  deadline?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string | null;
  totalFocusSeconds?: number;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Pending' | 'In Progress' | 'Completed';
}

interface SupervisorAccount {
  id: number;
  name: string;
  email: string;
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
  supervisorIds: number[];
  deadline: string;
  priority: 'Low' | 'Medium' | 'High';
}

const tasks = ref<Task[]>([]);
const authStore = useAuthStore();
const confirmationStore = useConfirmationStore();
const isSupervisor = computed(() => authStore.user?.role === 'Supervisor');
const supervisors = ref<SupervisorAccount[]>([]);
const supervisorsLoading = ref(false);
const supervisorsError = ref('');
const taskImageUrls = ref<Record<number, string>>({});
const taskImagePaths = ref<Record<number, string>>({});
const taskImageErrors = ref<Record<number, string>>({});
const selectedTask = ref<Task | null>(null);
const loading = ref(false);
const saving = ref(false);
const errorMessage = ref('');
const taskActionError = ref('');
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

const getTaskActionError = (error: unknown, fallback: string) => {
  if (error instanceof AxiosError) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(', ');
    if (typeof message === 'string') return message;
  }
  return fallback;
};
const selectedCompletionDate = ref('today');

const getTaskSupervisorEmails = (task: Task) => {
  const selectedEmails =
    task.notificationSupervisors?.map(supervisor => supervisor.email) ?? [];

  return selectedEmails.length > 0
    ? [...new Set(selectedEmails)].join(', ')
    : task.supervisorEmail ?? '';
};

const showForm = ref(false);
const editingTaskId = ref<number | null>(null);
const selectedTaskImage = ref<File | null>(null);
const selectedTaskImagePreview = ref<string | null>(null);
const editingTaskImageUrl = computed(() =>
  editingTaskId.value === null
    ? null
    : taskImageUrls.value[editingTaskId.value] ?? null,
);

const form = ref<TaskForm>({
  title: '',
  description: '',
  supervisorIds: [],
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

const getTodayCompletionDateKeys = () => {
  const today = new Date();

  return [getDateKey(today)];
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

      if (key === getDateKey(today)) {
        label = 'Hari ini';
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
    const todayDateKeys = getTodayCompletionDateKeys();

    return completedTaskGroups.value.filter(
      group => group.key === 'unknown' || !todayDateKeys.includes(group.key),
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
    selectedCompletionDate.value === 'today'
      ? completedTaskGroups.value.filter(group =>
          getTodayCompletionDateKeys().includes(group.key),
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

const releaseTaskImage = (taskId: number) => {
  const imageUrl = taskImageUrls.value[taskId];
  if (imageUrl) URL.revokeObjectURL(imageUrl);

  const { [taskId]: _imageUrl, ...remainingUrls } = taskImageUrls.value;
  const { [taskId]: _imagePath, ...remainingPaths } = taskImagePaths.value;
  const { [taskId]: _imageError, ...remainingErrors } = taskImageErrors.value;
  taskImageUrls.value = remainingUrls;
  taskImagePaths.value = remainingPaths;
  taskImageErrors.value = remainingErrors;
};

const loadTaskImage = async (task: Task, force = false) => {
  if (!task.imagePath) {
    releaseTaskImage(task.id);
    return;
  }

  if (force || taskImagePaths.value[task.id] !== task.imagePath) {
    releaseTaskImage(task.id);
  } else if (taskImageUrls.value[task.id]) {
    return;
  }

  taskImagePaths.value[task.id] = task.imagePath;
  try {
    const response = await api.get(`/tasks/${task.id}/image`, {
      responseType: 'blob',
    });
    taskImageUrls.value[task.id] = URL.createObjectURL(response.data);
    delete taskImageErrors.value[task.id];
  } catch (error) {
    console.error(`Gagal memuat gambar tugas #${task.id}:`, error);
    taskImageErrors.value[task.id] = 'Gambar tugas gagal dimuat.';
  }
};

const loadTaskImages = async (taskList: Task[]) => {
  const imageTaskIds = new Set(
    taskList.filter(task => task.imagePath).map(task => task.id),
  );
  Object.keys(taskImageUrls.value).forEach(taskId => {
    if (!imageTaskIds.has(Number(taskId))) releaseTaskImage(Number(taskId));
  });
  await Promise.all(taskList.map(task => loadTaskImage(task)));
};

const releaseSelectedTaskImagePreview = () => {
  if (selectedTaskImagePreview.value) {
    URL.revokeObjectURL(selectedTaskImagePreview.value);
    selectedTaskImagePreview.value = null;
  }
};

const handleTaskImageChange = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0] ?? null;
  input.value = '';
  formError.value = '';
  selectedTaskImage.value = null;
  releaseSelectedTaskImagePreview();

  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    formError.value = 'Pilih gambar berformat JPG, PNG, atau WEBP.';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    formError.value = 'Ukuran gambar maksimal 5 MB.';
    return;
  }

  selectedTaskImage.value = file;
  selectedTaskImagePreview.value = URL.createObjectURL(file);
};

const formatTaskDate = (value?: string | null) => {
  if (!value) return 'Tidak tersedia';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Tidak tersedia';

  return date.toLocaleString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

let focusTimeRefreshInterval: ReturnType<typeof setInterval> | null = null;
let focusTimeTickInterval: ReturnType<typeof setInterval> | null = null;

const loadSupervisors = async () => {
  supervisorsLoading.value = true;
  supervisorsError.value = '';
  try {
    const response = await api.get('/users/supervisors');
    if (!Array.isArray(response.data)) {
      throw new Error('Daftar akun Supervisor tidak valid.');
    }
    supervisors.value = response.data;
  } catch (error) {
    console.error('Gagal memuat daftar Supervisor:', error);
    supervisorsError.value =
      'Gagal memuat akun Supervisor. Muat ulang halaman sebelum membuat tugas.';
  } finally {
    supervisorsLoading.value = false;
  }
};

// Mengambil daftar tugas
const loadTasks = async () => {
  try {
    loading.value = true;
    errorMessage.value = '';

    const response = await api.get('/tasks', {
      params: { scope: 'personal' },
    });

    tasks.value = Array.isArray(response.data)
      ? response.data
      : response.data.data ?? [];
    await loadTaskImages(tasks.value);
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
    const response = await api.get('/tasks', {
      params: { scope: 'personal' },
    });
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
  selectedTaskImage.value = null;
  releaseSelectedTaskImagePreview();

  form.value = {
    title: '',
    description: '',
    supervisorIds: [],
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
  selectedTaskImage.value = null;
  releaseSelectedTaskImagePreview();

  form.value = {
    title: task.title,
    description: task.description || '',
    supervisorIds: task.notificationSupervisors?.map(
      supervisor => supervisor.id,
    ) ?? [],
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
  selectedTaskImage.value = null;
  releaseSelectedTaskImagePreview();
  formError.value = '';
};

// Menambah atau mengedit tugas
const saveTask = async () => {
  if (!form.value.title.trim()) {
    formError.value = 'Task title is required.';
    return;
  }
  if (!isSupervisor.value && supervisorsError.value) {
    formError.value = supervisorsError.value;
    return;
  }

  let savedTaskId = editingTaskId.value;
  let taskDataSaved = false;
  try {
    saving.value = true;
    formError.value = '';

    const payload = {
      title: form.value.title.trim(),
      description: form.value.description.trim() || null,
      ...(isSupervisor.value ? {} : { supervisorIds: form.value.supervisorIds }),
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
      const response = await api.post('/tasks', payload);
      savedTaskId = response.data.id;
    }

    taskDataSaved = true;
    if (selectedTaskImage.value && savedTaskId !== null) {
      const formData = new FormData();
      formData.append('file', selectedTaskImage.value);
      await api.post(`/tasks/${savedTaskId}/image`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }

    closeForm();
    await loadTasks();
  } catch (error: unknown) {
    console.error('Save task error:', error);
    const responseMessage =
      error instanceof AxiosError ? error.response?.data?.message : null;
    const message = Array.isArray(responseMessage)
      ? responseMessage.join(', ')
      : responseMessage;
    formError.value = taskDataSaved
      ? `Data tugas tersimpan, tetapi gambar gagal diunggah: ${message || 'Coba lagi.'}`
      : message || 'Failed to save task.';
    if (taskDataSaved) await loadTasks();
  } finally {
    saving.value = false;
  }
};

const openTaskDetails = async (task: Task) => {
  selectedTask.value = task;
  await loadTaskImage(task);
};

const retrySelectedTaskImage = () => {
  if (selectedTask.value) {
    void loadTaskImage(selectedTask.value, true);
  }
};

// Menyelesaikan tugas
const completeTask = async (id: number) => {
  taskActionError.value = '';
  try {
    await api.patch(`/tasks/${id}/complete`);
    await loadTasks();
  } catch (error: unknown) {
    taskActionError.value = getTaskActionError(
      error,
      'Gagal menyelesaikan tugas.',
    );
    await loadTasks();
  }
};

const startTask = async (id: number) => {
  taskActionError.value = '';
  try {
    await api.patch(`/tasks/${id}/start`);
    await loadTasks();
  } catch (error: unknown) {
    taskActionError.value = getTaskActionError(
      error,
      'Gagal memulai tugas.',
    );
  }
};

// Memulihkan tugas
const restoreTask = async (id: number) => {
  taskActionError.value = '';
  try {
    await api.patch(`/tasks/${id}/restore`);
    await loadTasks();
  } catch (error: unknown) {
    taskActionError.value = getTaskActionError(
      error,
      'Gagal memulihkan tugas.',
    );
  }
};

// Menghapus tugas
const deleteTask = async (id: number) => {
  const task = tasks.value.find((item) => item.id === id);
  const confirmed = await confirmationStore.confirm({
    title: 'Hapus tugas?',
    message: `Tugas "${task?.title ?? 'ini'}" akan dihapus permanen.`,
    confirmText: 'Hapus tugas',
    variant: 'danger',
  });
  if (!confirmed) return;

  taskActionError.value = '';
  try {
    await api.delete(`/tasks/${id}`);
    await loadTasks();
  } catch (error: unknown) {
    taskActionError.value = getTaskActionError(
      error,
      'Gagal menghapus tugas.',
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
  if (!isSupervisor.value) void loadSupervisors();
  void refreshActiveFocusSession();
  focusTimeTickInterval = setInterval(() => {
    focusTimeTick.value = Date.now();
  }, 1000);
  focusTimeRefreshInterval = setInterval(() => {
    void refreshFocusTimes();
  }, 15_000);
});

onUnmounted(() => {
  Object.keys(taskImageUrls.value).forEach(taskId =>
    releaseTaskImage(Number(taskId)),
  );
  releaseSelectedTaskImagePreview();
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
        <h1>{{ isSupervisor ? 'Personal Tasks' : 'My Tasks' }}</h1>
        <p class="subtitle">
          {{
            isSupervisor
              ? 'Kelola task pribadi dan pilih task tersebut saat fokus di timer.'
              : 'Manage your tasks and make every day productive.'
          }}
        </p>
        <time class="today-date" :datetime="todayDateTime">
          {{ todayDateLabel }}
        </time>
      </div>

      <button class="add-button" @click="openAddForm">
        {{ isSupervisor ? '+ Add Personal Task' : '+ Add Task' }}
      </button>
    </header>

    <div v-if="taskActionError" class="task-action-error" role="alert">
      <span aria-hidden="true">!</span>
      <p>{{ taskActionError }}</p>
      <button
        type="button"
        aria-label="Tutup notifikasi"
        @click="taskActionError = ''"
      >
        ×
      </button>
    </div>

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
        <option value="today">Hari ini</option>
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
                : selectedCompletionDate === 'today'
                  ? 'Tidak ada task selesai hari ini'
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
                : selectedCompletionDate === 'today'
                  ? 'Pilih tanggal lain untuk melihat riwayat.'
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

        <article
          v-else
          class="task-card"
          tabindex="0"
          :aria-label="`Lihat detail tugas ${entry.task.title}`"
          @click="openTaskDetails(entry.task)"
          @keydown.enter.self.prevent="openTaskDetails(entry.task)"
          @keydown.space.self.prevent="openTaskDetails(entry.task)"
        >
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
              v-if="getTaskSupervisorEmails(entry.task)"
              class="task-supervisor-email"
            >
              Email atasan: {{ getTaskSupervisorEmails(entry.task) }}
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
              @click.stop="openEditForm(entry.task)"
            >
              Edit
            </button>

            <button
              v-if="entry.task.status === 'Pending'"
              class="progress-button"
              @click.stop="startTask(entry.task.id)"
            >
              ▶ Start
            </button>

            <button
              v-if="entry.task.status !== 'Completed'"
              class="complete-button"
              @click.stop="completeTask(entry.task.id)"
            >
              ✓ Complete
            </button>

            <button
              v-if="entry.task.status === 'In Progress'"
              class="restore-button"
              @click.stop="restoreTask(entry.task.id)"
            >
              ↶ Back to Tasks
            </button>

            <button
              v-else-if="entry.task.status === 'Completed'"
              class="restore-button"
              @click.stop="restoreTask(entry.task.id)"
            >
              ↶ Restore
            </button>

            <button
              class="delete-button"
              title="Delete task"
              @click.stop="deleteTask(entry.task.id)"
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
            <label for="task-image">
              Gambar tugas <span>(Opsional, maks. 5 MB)</span>
            </label>
            <input
              id="task-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              @change="handleTaskImageChange"
            />
            <img
              v-if="selectedTaskImagePreview || editingTaskImageUrl"
              class="form-image-preview"
              :src="selectedTaskImagePreview || editingTaskImageUrl || ''"
              alt="Pratinjau gambar tugas"
            />
          </div>

          <div v-if="!isSupervisor" class="form-group">
            <label>
              Supervisor penerima notifikasi
              <span>(Opsional, pilih satu atau lebih)</span>
            </label>

            <p v-if="supervisorsLoading" class="supervisor-state">
              Memuat akun Supervisor...
            </p>
            <p v-else-if="supervisorsError" class="supervisor-state error">
              {{ supervisorsError }}
            </p>
            <p v-else-if="supervisors.length === 0" class="supervisor-state">
              Belum ada akun Supervisor terdaftar.
            </p>
            <div v-else class="supervisor-options">
              <label
                v-for="supervisor in supervisors"
                :key="supervisor.id"
                class="supervisor-option"
              >
                <input
                  v-model="form.supervisorIds"
                  type="checkbox"
                  :value="supervisor.id"
                />
                <span>
                  <strong>{{ supervisor.name }}</strong>
                  <small>{{ supervisor.email }}</small>
                </span>
              </label>
            </div>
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

    <div
      v-if="selectedTask"
      class="modal-overlay"
      @click.self="selectedTask = null"
    >
      <section
        class="task-modal task-detail-modal"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`task-detail-title-${selectedTask.id}`"
      >
        <div class="modal-header">
          <div>
            <p class="eyebrow">DETAIL TUGAS</p>
            <h2 :id="`task-detail-title-${selectedTask.id}`">
              {{ selectedTask.title }}
            </h2>
          </div>
          <button
            class="close-button"
            type="button"
            aria-label="Tutup detail tugas"
            @click="selectedTask = null"
          >
            ×
          </button>
        </div>

        <img
          v-if="taskImageUrls[selectedTask.id]"
          class="detail-image"
          :src="taskImageUrls[selectedTask.id]"
          :alt="`Gambar tugas ${selectedTask.title}`"
        />
        <p v-else-if="taskImageErrors[selectedTask.id]" class="detail-image-message">
          {{ taskImageErrors[selectedTask.id] }}
          <button type="button" @click="retrySelectedTaskImage">
            Coba muat ulang
          </button>
        </p>
        <div v-else class="detail-image-placeholder">
          Belum ada gambar untuk tugas ini.
        </div>

        <p class="detail-description">
          {{ selectedTask.description || 'Belum ada deskripsi tugas.' }}
        </p>

        <dl class="detail-fields">
          <div>
            <dt>Status</dt>
            <dd>{{ selectedTask.status }}</dd>
          </div>
          <div>
            <dt>Prioritas</dt>
            <dd>{{ selectedTask.priority }}</dd>
          </div>
          <div>
            <dt>Deadline</dt>
            <dd>{{ formatTaskDate(selectedTask.deadline) }}</dd>
          </div>
          <div>
            <dt>Mulai</dt>
            <dd>{{ formatTaskDate(selectedTask.startedAt) }}</dd>
          </div>
          <div>
            <dt>Selesai</dt>
            <dd>{{ formatTaskDate(selectedTask.completedAt) }}</dd>
          </div>
          <div>
            <dt>Total waktu fokus</dt>
            <dd>{{ formatFocusTime(getTaskFocusSeconds(selectedTask)) }}</dd>
          </div>
          <div v-if="getTaskSupervisorEmails(selectedTask)">
            <dt>Email atasan</dt>
            <dd>{{ getTaskSupervisorEmails(selectedTask) }}</dd>
          </div>
          <div v-if="selectedTask.notificationSupervisors?.length">
            <dt>Supervisor penerima notifikasi</dt>
            <dd>
              {{ selectedTask.notificationSupervisors.map(supervisor => supervisor.name).join(', ') }}
            </dd>
          </div>
          <div>
            <dt>Dibuat</dt>
            <dd>{{ formatTaskDate(selectedTask.createdAt) }}</dd>
          </div>
        </dl>
      </section>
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
  color: var(--accent-contrast);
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
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.task-card:hover,
.task-card:focus-visible {
  border-color: var(--accent-color);
  box-shadow: 0 4px 14px var(--bg-accent);
  outline: none;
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
  color: var(--accent-color);
  background: var(--bg-accent);
}

.status-badge.in-progress {
  color: var(--accent-hover);
  background: var(--bg-accent);
}

.status-badge.completed {
  color: var(--text-secondary);
  background: var(--bg-soft);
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
  color: var(--accent-color);
  font-size: 11px;
}

.task-action-error {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 13px;
  margin-bottom: 14px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 11px;
}

.task-action-error p {
  flex: 1;
  margin: 0;
}

.task-action-error button {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 18px;
  cursor: pointer;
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
  background: var(--bg-accent);
  color: var(--accent-hover);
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
  color: var(--text-secondary);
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
  background: var(--bg-card);
  color: var(--accent-color);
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
  color: var(--text-muted);
}

.error-state button:hover:not(:disabled) {
  background: var(--accent-hover);
  color: var(--accent-contrast);
}

/* MODAL */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(20, 18, 16, 0.55);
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
  box-shadow: 0 15px 50px var(--shadow-color);
}

.task-detail-modal {
  max-width: 620px;
}

.detail-image,
.form-image-preview {
  display: block;
  width: 100%;
  max-height: 300px;
  object-fit: contain;
  border-radius: 10px;
  background: var(--bg-soft);
}

.detail-image-placeholder,
.detail-image-message {
  padding: 28px 14px;
  border-radius: 10px;
  background: var(--bg-soft);
  color: var(--text-muted);
  text-align: center;
  font-size: 11px;
}

.detail-image-message button {
  display: block;
  margin: 10px auto 0;
  border: 0;
  border-radius: 7px;
  padding: 8px 11px;
  background: var(--bg-accent);
  color: var(--accent-color);
  cursor: pointer;
}

.detail-description {
  margin: 17px 0;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.detail-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.detail-fields div {
  min-width: 0;
  padding: 11px;
  border-radius: 8px;
  background: var(--bg-soft);
}

.detail-fields dt {
  margin-bottom: 5px;
  color: var(--text-muted);
  font-size: 10px;
}

.detail-fields dd {
  color: var(--text-main);
  font-size: 11px;
  overflow-wrap: anywhere;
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

.supervisor-options {
  display: grid;
  gap: 7px;
}

.supervisor-option {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-soft);
  cursor: pointer;
}

.supervisor-option input {
  width: auto;
  margin: 0;
  accent-color: var(--accent-color);
}

.supervisor-option span {
  display: grid;
  gap: 3px;
}

.supervisor-option strong {
  color: var(--text-main);
  font-size: 11px;
}

.supervisor-option small,
.supervisor-state {
  color: var(--text-muted);
  font-size: 10px;
  overflow-wrap: anywhere;
}

.supervisor-state.error {
  color: var(--accent-color);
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

  .detail-fields {
    grid-template-columns: 1fr;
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

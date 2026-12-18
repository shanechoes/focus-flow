<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { AxiosError } from 'axios';
import api from '../services/api';

const props = defineProps<{
  supervisorPersonalMode?: boolean;
}>();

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
const isSupervisorPersonalMode = computed(
  () => props.supervisorPersonalMode === true,
);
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
const selectedCompletionDate = ref('today');
const searchQuery = ref('');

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

const statusFilteredTasks = computed(() =>
  tasks.value.filter(task => task.status === activeTab.value),
);

const matchesSearch = (task: Task) => {
  const query = searchQuery.value.trim().toLocaleLowerCase();
  if (!query) return true;

  const searchableText = [
    task.title,
    task.description ?? '',
    task.supervisorEmail ?? '',
    ...(task.notificationSupervisors ?? []).flatMap(supervisor => [
      supervisor.name,
      supervisor.email,
    ]),
  ];

  return searchableText.some(text =>
    text.toLocaleLowerCase().includes(query),
  );
};

const filteredTasks = computed(() =>
  statusFilteredTasks.value.filter(matchesSearch),
);

const getDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const completedTaskGroups = computed(() => {
  const groups = new Map<string, { label: string; tasks: Task[] }>();

  for (const task of statusFilteredTasks.value) {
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

const otherCompletedTaskGroups = computed(() => {
  const todayKey = getDateKey(new Date());

  return completedTaskGroups.value.filter(
    group => group.key === 'unknown' || group.key !== todayKey,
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

  const dateFilteredGroups = searchQuery.value.trim()
    ? completedTaskGroups.value
    : selectedCompletionDate.value === 'today'
      ? completedTaskGroups.value.filter(
          group => group.key === getDateKey(new Date()),
        )
      : completedTaskGroups.value.filter(
          group => group.key === selectedCompletionDate.value,
        );
  const visibleGroups = dateFilteredGroups
    .map(group => ({
      ...group,
      tasks: group.tasks.filter(matchesSearch),
    }))
    .filter(group => group.tasks.length > 0);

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

const emptyStateTitle = computed(() => {
  if (searchQuery.value.trim()) return 'Task tidak ditemukan';
  if (activeTab.value === 'Pending') return 'No tasks yet';
  if (activeTab.value === 'In Progress') return 'No tasks in progress';
  if (completedCount.value === 0) return 'No completed tasks';
  return selectedCompletionDate.value === 'today'
    ? 'Tidak ada task selesai hari ini'
    : 'Tidak ada task selesai pada tanggal ini';
});

const emptyStateDescription = computed(() => {
  if (searchQuery.value.trim()) {
    return `Tidak ada task yang cocok dengan "${searchQuery.value.trim()}". Coba kata kunci lain.`;
  }
  if (activeTab.value === 'Pending') {
    return 'Add your first task and start making progress.';
  }
  if (activeTab.value === 'In Progress') {
    return 'Tasks you have started will appear here.';
  }
  if (completedCount.value === 0) {
    return 'Your completed tasks will appear here.';
  }
  return selectedCompletionDate.value === 'today'
    ? 'Pilih tanggal lain untuk melihat riwayat sebelumnya.'
    : 'Pilih tanggal lain untuk melihat riwayat.';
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
  if (isSupervisorPersonalMode.value) return;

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

    const response = await api.get(
      isSupervisorPersonalMode.value ? '/tasks/personal' : '/tasks',
    );

    tasks.value = Array.isArray(response.data)
      ? response.data
      : response.data.data ?? [];
    await loadTaskImages(tasks.value);
    focusTimeSyncedAt.value = Date.now();
  } catch (error: any) {
    console.error('Tasks error:', error);

    errorMessage.value =
      error.response?.data?.message ||
      'Gagal memuat tugas. Periksa koneksi internet lalu coba lagi.';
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
    const response = await api.get(
      isSupervisorPersonalMode.value ? '/tasks/personal' : '/tasks',
    );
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
      : 'Gagal menyinkronkan timer fokus.';
  } catch (error) {
    console.error('Task focus time refresh error:', error);
    focusTimeErrorMessage.value =
      'Gagal memperbarui total waktu fokus. Coba muat ulang halaman.';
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
  if (supervisorsError.value) {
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
      ...(isSupervisorPersonalMode.value
        ? {}
        : { supervisorIds: form.value.supervisorIds }),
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
      const response = await api.post(
        isSupervisorPersonalMode.value ? '/tasks/personal' : '/tasks',
        payload,
      );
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
  try {
    await api.patch(`/tasks/${id}/complete`);
    await loadTasks();
  } catch (error: any) {
    alert(
      error.response?.data?.message ||
      'Failed to complete task.'
    );
    await loadTasks();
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
  void loadSupervisors();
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
        <h1>{{ isSupervisorPersonalMode ? 'Tugas Pribadi' : 'My Tasks' }}</h1>
        <p class="subtitle">
          {{
            isSupervisorPersonalMode
              ? 'Kelola tugas pribadi dan pantau waktu fokus Anda.'
              : 'Manage your tasks and make every day productive.'
          }}
        </p>
        <time class="today-date" :datetime="todayDateTime">
          {{ todayDateLabel }}
        </time>
      </div>

      <button class="add-button" @click="openAddForm">
        {{ isSupervisorPersonalMode ? '+ Tambah Tugas' : '+ Add Task' }}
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

    <div class="task-search">
      <label for="task-search">Cari task</label>
      <div class="task-search-control">
        <span aria-hidden="true">⌕</span>
        <input
          id="task-search"
          v-model="searchQuery"
          type="search"
          :placeholder="
            isSupervisorPersonalMode
              ? 'Cari judul atau deskripsi tugas'
              : 'Cari judul, deskripsi, atau atasan'
          "
          autocomplete="off"
        />
        <button
          v-if="searchQuery"
          type="button"
          aria-label="Hapus pencarian"
          @click="searchQuery = ''"
        >
          ×
        </button>
      </div>
      <p
        v-if="activeTab === 'Completed' && searchQuery.trim()"
        class="task-search-hint"
      >
        Pencarian mencakup semua tanggal; tanggal penyelesaian ditampilkan pada hasil.
      </p>
    </div>

    <div
      v-if="
        activeTab === 'Completed' &&
        completedTaskGroups.length &&
        !searchQuery.trim()
      "
      class="history-filter"
    >
      <label for="completion-date">Tampilkan riwayat task</label>
      <select id="completion-date" v-model="selectedCompletionDate">
        <option value="today">Hari ini</option>
        <option
          v-for="group in otherCompletedTaskGroups"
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
      <div class="empty-icon">🍓</div>
      <h3>{{ emptyStateTitle }}</h3>
      <p>{{ emptyStateDescription }}</p>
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
              {{
                isSupervisorPersonalMode
                  ? editingTaskId !== null
                    ? 'Edit Tugas Pribadi'
                    : 'Tambah Tugas Pribadi'
                  : editingTaskId !== null
                    ? 'Edit Task'
                    : 'Add New Task'
              }}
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
            <label for="task-title">
              {{ isSupervisorPersonalMode ? 'Judul tugas pribadi *' : 'Task Title *' }}
            </label>

            <input
              id="task-title"
              v-model="form.title"
              type="text"
              :placeholder="
                isSupervisorPersonalMode
                  ? 'Masukkan judul tugas pribadi'
                  : 'Enter your task title'
              "
              :maxlength="isSupervisorPersonalMode ? 150 : 255"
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

          <div v-if="!isSupervisorPersonalMode" class="form-group">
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
          <div v-if="selectedTask.supervisorEmail">
            <dt>Email atasan</dt>
            <dd>{{ selectedTask.supervisorEmail }}</dd>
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
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 28px;
}

.eyebrow {
  color: #a96559;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  margin-bottom: 10px;
}

.page-header h1 {
  font-size: 27px;
}

.subtitle {
  font-size: 11px;
  color: #77736d;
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
  background: #ad665b;
  color: white;
  font-size: 11px;
  cursor: pointer;
}

.add-button:hover,
.save-button:hover:not(:disabled) {
  background: #9d584e;
}

.task-summary {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 28px;
}

.task-summary div {
  background: white;
  border: 1px solid #f0ece6;
  padding: 16px;
  border-radius: 12px;
}

.task-summary span {
  display: block;
  color: #817a72;
  font-size: 10px;
}

.task-summary strong {
  display: block;
  font-size: 24px;
  margin-top: 9px;
}

.task-tabs {
  display: flex;
  gap: 22px;
  border-bottom: 1px solid #eeeae4;
  margin-bottom: 20px;
}

.task-tabs button {
  background: none;
  border: none;
  padding: 12px 2px;
  color: #817a72;
  font-size: 12px;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}

.task-tabs button.selected {
  color: #9d584e;
  font-weight: 600;
  border-bottom-color: #ad665b;
}

.task-tabs span {
  margin-left: 5px;
  font-size: 10px;
}

.task-search {
  max-width: 460px;
  margin: -5px 0 18px;
}

.task-search label {
  display: block;
  margin-bottom: 7px;
  color: var(--text-secondary);
  font-size: 11px;
}

.task-search-hint {
  margin-top: 7px;
  color: var(--text-muted);
  font-size: 10px;
  line-height: 1.5;
}

.task-search-control {
  position: relative;
}

.task-search-control > span {
  position: absolute;
  top: 50%;
  left: 12px;
  transform: translateY(-50%);
  color: var(--text-muted);
  font-size: 18px;
  line-height: 1;
  pointer-events: none;
}

.task-search-control input {
  width: 100%;
  height: 39px;
  padding: 0 38px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  outline: none;
  background: var(--bg-card);
  color: var(--text-main);
  font: inherit;
  font-size: 12px;
}

.task-search-control input:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px rgba(223, 155, 141, 0.13);
}

.task-search-control input::placeholder {
  color: var(--text-muted);
}

.task-search-control input::-webkit-search-cancel-button {
  display: none;
}

.task-search-control button {
  position: absolute;
  top: 50%;
  right: 8px;
  transform: translateY(-50%);
  padding: 4px 7px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--text-muted);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.task-search-control button:hover {
  background: var(--bg-soft);
  color: var(--text-main);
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
  background: white;
  border: 1px solid #f0ece6;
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
  border-color: #d7b4ad;
  box-shadow: 0 4px 14px rgba(87, 82, 76, 0.08);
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
  overflow-wrap: anywhere;
}

.task-title-row h3.completed {
  text-decoration: line-through;
  color: #77736d;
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
  color: #a44f47;
  background: #fff0ed;
}

.priority-badge.medium {
  color: #8a641e;
  background: #fbf3df;
}

.priority-badge.low {
  color: #4f7655;
  background: #edf5ec;
}

.task-description {
  font-size: 11px;
  color: #77736d;
  margin-top: 9px;
  line-height: 1.5;
}

.task-supervisor-email {
  margin-top: 8px;
  color: #77736d;
  font-size: 10px;
  overflow-wrap: anywhere;
}

.task-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: #817a72;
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
  background: #f1edf8;
  color: #6e5a92;
}

.complete-button {
  background: #edf5ec;
  color: #4e7655;
}

.progress-button {
  background: #f1edf8;
  color: #6e5a92;
}

.restore-button {
  background: #f1edf8;
  color: #6e5a92;
}

.delete-button {
  background: #fff0ed;
  color: #a85e54;
  font-size: 16px !important;
}

.empty-state {
  text-align: center;
  padding: 55px 15px;
  background: white;
  border: 1px solid #f0ece6;
  border-radius: 13px;
  color: #77736d;
}

.empty-icon {
  font-size: 42px;
  margin-bottom: 15px;
}

.empty-state h3 {
  color: #57524c;
  font-size: 14px;
  margin-bottom: 8px;
}

.empty-state p {
  font-size: 11px;
}

.error-state {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 18px;
  border: 1px solid #f1d2cc;
  border-radius: 12px;
  background: #fff8f6;
  color: #8d4941;
}

.error-state button {
  flex: 0 0 auto;
  margin-left: auto;
  padding: 9px 13px;
  border: none;
  border-radius: 7px;
  background: #ad665b;
  color: white;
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
  background: white;
  width: 100%;
  max-width: 480px;
  border-radius: 17px;
  padding: 25px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 15px 50px rgba(0, 0, 0, 0.1);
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
  background: #f7f3ef;
}

.detail-image-placeholder,
.detail-image-message {
  padding: 28px 14px;
  border-radius: 10px;
  background: #f7f3ef;
  color: #77736d;
  text-align: center;
  font-size: 11px;
}

.detail-image-message button {
  display: block;
  margin: 10px auto 0;
  border: 0;
  border-radius: 7px;
  padding: 8px 11px;
  background: #f1edf8;
  color: #6e5a92;
  cursor: pointer;
}

.detail-description {
  margin: 17px 0;
  color: #57524c;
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
  background: #fdfcfb;
}

.detail-fields dt {
  margin-bottom: 5px;
  color: #817a72;
  font-size: 10px;
}

.detail-fields dd {
  color: #57524c;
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
}

.close-button {
  border: none;
  background: #f7f3ef;
  color: #77736d;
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
  color: #57524c;
  font-size: 11px;
  font-weight: 600;
}

.form-group label span {
  color: #817a72;
  font-weight: 400;
}

.form-group input,
.form-group textarea,
.form-group select {
  width: 100%;
  border: 1px solid #eee8e2;
  background: #fdfcfb;
  border-radius: 8px;
  padding: 12px;
  font-size: 11px;
  color: #57524c;
  outline: none;
}

.form-group input:focus,
.form-group textarea:focus,
.form-group select:focus {
  border-color: #e99b8b;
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
  border: 1px solid #eee8e2;
  border-radius: 8px;
  background: #fdfcfb;
  cursor: pointer;
}

.supervisor-option input {
  width: auto;
  margin: 0;
  accent-color: #ad665b;
}

.supervisor-option span {
  display: grid;
  gap: 3px;
}

.supervisor-option strong {
  color: #57524c;
  font-size: 11px;
}

.supervisor-option small,
.supervisor-state {
  color: #817a72;
  font-size: 10px;
  overflow-wrap: anywhere;
}

.supervisor-state.error {
  color: #b75d51;
}

.form-error {
  background: #fff0ed;
  color: #b75d51;
  padding: 10px;
  border-radius: 7px;
  font-size: 11px;
  margin-bottom: 15px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 25px;
}

.cancel-button {
  border: 1px solid #eee8e2;
  background: white;
  color: #77736d;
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

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  clearGuestTasks,
  readGuestTasks,
  saveGuestTasks,
  type GuestTask,
  type GuestTaskPriority,
} from '../utils/guestTasks';
import GuestPomodoroTimer from '../components/GuestPomodoroTimer.vue';

const taskLimit = 5;
const tasks = ref<GuestTask[]>([]);
const loading = ref(true);
const storageError = ref('');
const formError = ref('');
const showForm = ref(false);
const editingTaskId = ref<string | null>(null);
const deletedTask = ref<{ task: GuestTask; index: number } | null>(null);
let undoTimer: ReturnType<typeof setTimeout> | null = null;

const form = ref({
  title: '',
  description: '',
  deadline: '',
  priority: 'Medium' as GuestTaskPriority,
});

const limitReached = computed(() => tasks.value.length >= taskLimit);
const completedCount = computed(
  () => tasks.value.filter((task) => task.status === 'Completed').length,
);

const toDateTimeLocal = (dateTime: string) => {
  const parsedDate = new Date(dateTime);
  if (Number.isNaN(parsedDate.getTime())) return '';

  const localDate = new Date(
    parsedDate.getTime() - parsedDate.getTimezoneOffset() * 60_000,
  );
  return localDate.toISOString().slice(0, 16);
};

const formatDeadline = (deadline: string | null) => {
  if (!deadline) return 'Tanpa deadline';
  return new Date(deadline).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const persistTasks = (nextTasks: GuestTask[]) => {
  try {
    saveGuestTasks(nextTasks);
    tasks.value = nextTasks;
    storageError.value = '';
    return true;
  } catch (error) {
    console.error('Gagal menyimpan tugas tamu:', error);
    storageError.value =
      'Tugas tidak dapat disimpan di browser ini. Periksa ruang penyimpanan browser.';
    return false;
  }
};

const clearUndoNotice = () => {
  if (undoTimer) {
    clearTimeout(undoTimer);
    undoTimer = null;
  }
  deletedTask.value = null;
};

const showUndoNotice = (task: GuestTask, index: number) => {
  clearUndoNotice();
  deletedTask.value = { task, index };
  undoTimer = setTimeout(clearUndoNotice, 5000);
};

const resetForm = () => {
  editingTaskId.value = null;
  form.value = {
    title: '',
    description: '',
    deadline: '',
    priority: 'Medium',
  };
  formError.value = '';
};

const openAddForm = () => {
  if (limitReached.value) return;
  resetForm();
  showForm.value = true;
};

const editTask = (task: GuestTask) => {
  editingTaskId.value = task.id;
  form.value = {
    title: task.title,
    description: task.description,
    deadline: task.deadline ? toDateTimeLocal(task.deadline) : '',
    priority: task.priority,
  };
  formError.value = '';
  showForm.value = true;
};

const closeForm = () => {
  showForm.value = false;
  resetForm();
};

const saveTask = () => {
  const title = form.value.title.trim();
  if (!title) {
    formError.value = 'Judul tugas wajib diisi.';
    return;
  }

  const deadline = form.value.deadline
    ? new Date(form.value.deadline).toISOString()
    : null;

  if (editingTaskId.value) {
    const updatedTasks = tasks.value.map((task) =>
      task.id === editingTaskId.value
        ? {
            ...task,
            title,
            description: form.value.description.trim(),
            deadline,
            priority: form.value.priority,
          }
        : task,
    );

    if (persistTasks(updatedTasks)) {
      clearUndoNotice();
      closeForm();
    }
    return;
  }

  if (limitReached.value) {
    formError.value = 'Batas 5 tugas tamu tercapai. Daftar untuk menambah tugas.';
    return;
  }

  const nextTask: GuestTask = {
    id:
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
    title,
    description: form.value.description.trim(),
    deadline,
    priority: form.value.priority,
    status: 'Pending',
  };

  if (persistTasks([...tasks.value, nextTask])) {
    clearUndoNotice();
    closeForm();
  }
};

const toggleTaskStatus = (task: GuestTask) => {
  const nextStatus: GuestTask['status'] =
    task.status === 'Completed' ? 'Pending' : 'Completed';
  const updatedTasks = tasks.value.map((currentTask) =>
    currentTask.id === task.id
      ? { ...currentTask, status: nextStatus }
      : currentTask,
  );
  if (persistTasks(updatedTasks)) clearUndoNotice();
};

const deleteTask = (taskId: string) => {
  const index = tasks.value.findIndex((task) => task.id === taskId);
  if (index < 0) return;

  const task = tasks.value[index];
  if (!task) return;

  if (!persistTasks(tasks.value.filter((currentTask) => currentTask.id !== taskId))) {
    return;
  }

  showUndoNotice(task, index);
  if (editingTaskId.value === taskId) closeForm();
};

const undoDelete = () => {
  if (!deletedTask.value || limitReached.value) return;

  const restoredTasks = [...tasks.value];
  restoredTasks.splice(deletedTask.value.index, 0, deletedTask.value.task);
  if (persistTasks(restoredTasks)) clearUndoNotice();
};

const clearInvalidStorage = () => {
  if (
    !window.confirm(
      'Reset data akan menghapus semua tugas tamu yang tersimpan di browser ini. Lanjutkan?',
    )
  ) {
    return;
  }

  try {
    clearGuestTasks();
    tasks.value = [];
    storageError.value = '';
  } catch (error) {
    console.error('Gagal menghapus data tugas tamu:', error);
    storageError.value = 'Data tugas di browser tidak dapat dihapus.';
  }
};

const addExampleTask = () => {
  if (limitReached.value || storageError.value) return;

  const exampleTask: GuestTask = {
    id:
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
    title: 'Contoh: Selesaikan satu prioritas',
    description: 'Edit tugas ini atau tandai selesai untuk mencoba mode tamu.',
    deadline: null,
    priority: 'Medium',
    status: 'Pending',
  };

  if (persistTasks([...tasks.value, exampleTask])) clearUndoNotice();
};

onMounted(() => {
  try {
    tasks.value = readGuestTasks();
  } catch (error) {
    console.error('Gagal membaca tugas tamu:', error);
    storageError.value =
      error instanceof Error
        ? `${error.message} Reset data tamu untuk memulai lagi.`
        : 'Data tugas tamu tidak dapat dibaca.';
  } finally {
    loading.value = false;
  }
});

onUnmounted(clearUndoNotice);
</script>

<template>
  <main class="guest-page">
    <header class="guest-header">
      <RouterLink class="brand" to="/login">
        <span class="brand-icon">🍅</span>
        VeloTask
      </RouterLink>
      <RouterLink class="sign-in" to="/login">Masuk</RouterLink>
    </header>

    <section class="guest-content">
      <div class="page-heading">
        <div>
          <p class="eyebrow">MODE TAMU</p>
          <h1>Tugas Saya</h1>
          <p class="intro">
            Coba kelola tugas tanpa akun. Tugas hanya tersimpan di tab ini.
          </p>
        </div>
        <div class="task-count">
          <strong>{{ tasks.length }}/{{ taskLimit }}</strong>
          <span>Tugas tamu</span>
        </div>
      </div>

      <div class="guest-notice">
        Maksimal 5 tugas disimpan sementara di sesi tab ini. Orang yang memakai
        tab yang sama dapat melihatnya; data tidak disinkronkan ke perangkat lain
        dan biasanya hilang saat sesi berakhir. Daftar dari tab ini untuk
        menyimpan tugas di akun.
      </div>

      <p v-if="storageError" class="message error">
        {{ storageError }}
        <button type="button" class="text-button" @click="clearInvalidStorage">
          Reset semua tugas tamu
        </button>
      </p>

      <GuestPomodoroTimer />

      <div v-if="deletedTask" class="undo-notice" role="status">
        <span>Tugas “{{ deletedTask.task.title }}” dihapus.</span>
        <button type="button" class="secondary-button" @click="undoDelete">
          Urungkan
        </button>
      </div>

      <section v-if="showForm" class="task-form-card">
        <h2>{{ editingTaskId ? 'Edit Tugas' : 'Tambah Tugas' }}</h2>
        <form @submit.prevent="saveTask">
          <label>
            Judul tugas *
            <input v-model="form.title" maxlength="150" required />
          </label>

          <label>
            Deskripsi
            <textarea v-model="form.description" rows="3"></textarea>
          </label>

          <div class="form-row">
            <label>
              Deadline
              <input v-model="form.deadline" type="datetime-local" />
            </label>

            <label>
              Prioritas
              <select v-model="form.priority">
                <option value="Low">Rendah</option>
                <option value="Medium">Sedang</option>
                <option value="High">Tinggi</option>
              </select>
            </label>
          </div>

          <p v-if="formError" class="message error">{{ formError }}</p>

          <div class="form-actions">
            <button type="submit" class="primary-button">Simpan Tugas</button>
            <button type="button" class="secondary-button" @click="closeForm">
              Batal
            </button>
          </div>
        </form>
      </section>

      <div class="list-heading">
        <h2>Daftar Tugas</h2>
        <button
          v-if="!limitReached"
          type="button"
          class="primary-button"
          :disabled="loading || !!storageError"
          @click="openAddForm"
        >
          + Tambah Tugas
        </button>
        <RouterLink v-else class="primary-button" to="/register">
          Daftar untuk tambah
        </RouterLink>
      </div>

      <div v-if="loading" class="empty-state">Memuat tugas...</div>
      <div v-else-if="tasks.length === 0" class="empty-state">
        <p>Belum ada tugas. Tambahkan tugas sendiri atau coba contoh.</p>
        <button
          type="button"
          class="secondary-button"
          :disabled="!!storageError"
          @click="addExampleTask"
        >
          Coba dengan contoh tugas
        </button>
      </div>
      <div v-else class="task-list">
        <article
          v-for="task in tasks"
          :key="task.id"
          class="task-card"
          :class="{ completed: task.status === 'Completed' }"
        >
          <button
            type="button"
            class="status-button"
            :aria-label="task.status === 'Completed' ? 'Tandai belum selesai' : 'Tandai selesai'"
            @click="toggleTaskStatus(task)"
          >
            {{ task.status === 'Completed' ? '✓' : '' }}
          </button>

          <div class="task-info">
            <h3>{{ task.title }}</h3>
            <p v-if="task.description" class="description">{{ task.description }}</p>
            <div class="task-meta">
              <span>◷ {{ formatDeadline(task.deadline) }}</span>
              <span class="priority" :class="task.priority.toLowerCase()">
                {{ task.priority === 'High' ? 'Tinggi' : task.priority === 'Low' ? 'Rendah' : 'Sedang' }}
              </span>
            </div>
          </div>

          <div class="task-actions">
            <button type="button" class="secondary-button" @click="editTask(task)">
              Edit
            </button>
            <button type="button" class="delete-button" @click="deleteTask(task.id)">
              Hapus
            </button>
          </div>
        </article>
      </div>

      <p class="completion-count">
        Selesai {{ completedCount }} dari {{ tasks.length }} tugas.
      </p>
      <div v-if="limitReached" class="signup-card">
        <div>
          <h2>Batas 5 tugas tercapai</h2>
          <p>
            Buat akun gratis untuk menambah tugas. Tugas tamu ini akan
            dipindahkan ke akunmu saat mendaftar.
          </p>
        </div>
        <RouterLink class="primary-button" to="/register">
          Daftar dan lanjutkan
        </RouterLink>
      </div>
      <div class="signup-benefits">
        <div>
          <h2>Lebih banyak dengan akun gratis</h2>
          <ul>
            <li>Simpan tugas di akun dan akses lagi setelah masuk.</li>
            <li>Kelola lebih dari 5 tugas tamu.</li>
            <li>Gunakan preset, siklus Pomodoro penuh, dan riwayat sesi.</li>
            <li>Akses musik fokus dan pengaturan produktivitas.</li>
          </ul>
          <p>Tugas yang dibuat di tab ini akan dipindahkan saat kamu mendaftar.</p>
        </div>
        <RouterLink class="primary-button" to="/register">
          Buat akun gratis
        </RouterLink>
      </div>
    </section>
  </main>
</template>

<style scoped>
.guest-page {
  min-height: 100vh;
  padding: 25px max(20px, calc((100vw - 980px) / 2));
  background: var(--bg-main);
  color: var(--text-main);
}

.guest-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text-main);
  font-size: 19px;
  font-weight: 700;
  text-decoration: none;
}

.brand-icon {
  font-size: 25px;
}

.sign-in {
  color: #a96559;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
}

.guest-content {
  max-width: 800px;
  margin: 8vh auto 50px;
}

.page-heading,
.list-heading,
.signup-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
}

.eyebrow {
  color: #a96559;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
}

h1 {
  margin-top: 9px;
  font-size: 30px;
}

.intro {
  margin-top: 8px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.7;
}

.task-count {
  display: grid;
  gap: 4px;
  min-width: 96px;
  padding: 12px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-card);
  text-align: center;
}

.task-count strong {
  color: #a96559;
  font-size: 19px;
}

.task-count span,
.completion-count {
  color: var(--text-muted);
  font-size: 10px;
}

.guest-notice {
  margin: 20px 0;
  padding: 12px 14px;
  border-radius: 9px;
  background: #fbf3df;
  color: #775a23;
  font-size: 11px;
  line-height: 1.6;
}

.undo-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  padding: 10px 12px;
  border: 1px solid var(--border-color);
  border-radius: 9px;
  background: var(--bg-card);
  color: var(--text-main);
  font-size: 11px;
}

.task-form-card,
.task-card,
.empty-state,
.signup-card {
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: var(--bg-card);
}

.task-form-card {
  padding: 20px;
  margin-bottom: 22px;
}

.task-form-card h2,
.list-heading h2 {
  margin-bottom: 14px;
  font-size: 15px;
}

form {
  display: grid;
  gap: 13px;
}

form label {
  display: grid;
  gap: 7px;
  color: var(--text-main);
  font-size: 11px;
  font-weight: 600;
}

input,
textarea,
select {
  width: 100%;
  padding: 11px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--input-bg);
  color: var(--text-main);
  font: inherit;
}

textarea {
  resize: vertical;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.form-actions,
.task-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

button,
.primary-button,
.secondary-button,
.delete-button {
  border: 0;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 10px;
  cursor: pointer;
  text-decoration: none;
}

button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.primary-button {
  display: inline-flex;
  justify-content: center;
  background: #ad665b;
  color: white;
  white-space: nowrap;
}

.secondary-button {
  background: #f1edf8;
  color: #6e5a92;
}

.delete-button {
  background: #fff0ed;
  color: #a85e54;
}

.list-heading {
  margin: 25px 0 12px;
}

.list-heading h2 {
  margin: 0;
}

.task-list {
  display: grid;
  gap: 10px;
}

.task-card {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 15px;
}

.task-card.completed h3 {
  color: var(--text-muted);
  text-decoration: line-through;
}

.status-button {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  flex: 0 0 22px;
  padding: 0;
  border: 1px solid #d7d0c8;
  border-radius: 50%;
  background: transparent;
  color: #4f7655;
}

.completed .status-button {
  border-color: #8ab08e;
  background: #edf5ec;
}

.task-info {
  min-width: 0;
  flex: 1;
}

.task-info h3 {
  overflow-wrap: anywhere;
  font-size: 12px;
}

.description {
  margin-top: 6px;
  color: var(--text-secondary);
  font-size: 10px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.task-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 8px;
  color: var(--text-muted);
  font-size: 10px;
}

.priority {
  font-weight: 600;
}

.priority.high {
  color: #a44f47;
}

.priority.medium {
  color: #8a641e;
}

.priority.low {
  color: #4f7655;
}

.empty-state {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 30px;
  color: var(--text-secondary);
  font-size: 11px;
  text-align: center;
}

.completion-count {
  margin-top: 12px;
  text-align: right;
}

.signup-card {
  margin-top: 22px;
  padding: 17px;
}

.signup-benefits {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-top: 22px;
  padding: 20px;
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: var(--bg-card);
}

.signup-benefits h2 {
  font-size: 15px;
}

.signup-benefits ul {
  display: grid;
  gap: 7px;
  margin: 11px 0;
  padding-left: 18px;
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.5;
}

.signup-benefits p {
  color: var(--text-muted);
  font-size: 10px;
  line-height: 1.5;
}

.signup-card h2 {
  font-size: 13px;
}

.signup-card p {
  margin-top: 5px;
  color: var(--text-secondary);
  font-size: 10px;
}

.message {
  padding: 11px 13px;
  border-radius: 8px;
  font-size: 11px;
}

.message.error {
  margin: 12px 0;
  background: #fff0ed;
  color: #a44f47;
}

.text-button {
  margin-left: 7px;
  padding: 0;
  background: transparent;
  color: #a44f47;
  font-weight: 600;
  text-decoration: underline;
}

@media (max-width: 620px) {
  .guest-content {
    margin-top: 5vh;
  }

  .form-row {
    grid-template-columns: 1fr;
  }

  .task-card {
    align-items: flex-start;
  }

  .task-actions {
    flex-direction: column;
  }

  .signup-card {
    align-items: flex-start;
    flex-direction: column;
  }

  .signup-benefits {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>

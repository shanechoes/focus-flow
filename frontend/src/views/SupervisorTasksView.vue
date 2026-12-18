<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { AxiosError } from 'axios';
import api from '../services/api';

interface Member {
  id: number;
  name: string;
  email: string;
}

interface TeamTask {
  id: number;
  userId: number;
  title: string;
  description?: string | null;
  imagePath?: string | null;
  deadline?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string | null;
  totalFocusSeconds?: number;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Pending' | 'In Progress' | 'Completed';
  user?: Member;
}

const members = ref<Member[]>([]);
const tasks = ref<TeamTask[]>([]);
const taskImageUrls = ref<Record<number, string>>({});
const taskImagePaths = ref<Record<number, string>>({});
const taskImageErrors = ref<Record<number, string>>({});
const selectedTask = ref<TeamTask | null>(null);
const loading = ref(false);
const saving = ref(false);
const deletingTaskId = ref<number | null>(null);
const errorMessage = ref('');
const formError = ref('');
const successMessage = ref('');
const editingTaskId = ref<number | null>(null);
const selectedTaskImage = ref<File | null>(null);
const selectedTaskImagePreview = ref<string | null>(null);

const editingTaskImageUrl = computed(() =>
  editingTaskId.value === null
    ? null
    : taskImageUrls.value[editingTaskId.value] ?? null,
);

const form = ref({
  title: '',
  description: '',
  assigneeId: '',
  deadline: '',
  priority: 'Medium' as TeamTask['priority'],
});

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

const loadTaskImage = async (task: TeamTask, force = false) => {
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

const loadTaskImages = async (taskList: TeamTask[]) => {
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

const formatFocusTime = (seconds?: number) => {
  const totalMinutes = Math.floor(Math.max(0, seconds ?? 0) / 60);
  return `${Math.floor(totalMinutes / 60)} jam ${totalMinutes % 60} menit`;
};

const apiErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof AxiosError) {
    const message = error.response?.data?.message;
    return Array.isArray(message) ? message.join(', ') : message || fallback;
  }
  return fallback;
};

const loadPageData = async () => {
  loading.value = true;
  errorMessage.value = '';

  try {
    const [membersResponse, tasksResponse] = await Promise.all([
      api.get('/users/team-members'),
      api.get('/tasks'),
    ]);
    members.value = membersResponse.data;
    tasks.value = tasksResponse.data;
    await loadTaskImages(tasks.value);
  } catch (error) {
    console.error('Gagal memuat tugas anggota:', error);
    errorMessage.value = apiErrorMessage(
      error,
      'Gagal memuat daftar tugas anggota.',
    );
  } finally {
    loading.value = false;
  }
};

const resetForm = () => {
  selectedTaskImage.value = null;
  releaseSelectedTaskImagePreview();
  editingTaskId.value = null;
  form.value = {
    title: '',
    description: '',
    assigneeId: '',
    deadline: '',
    priority: 'Medium',
  };
};

const editTask = (task: TeamTask) => {
  selectedTaskImage.value = null;
  releaseSelectedTaskImagePreview();
  editingTaskId.value = task.id;
  form.value = {
    title: task.title,
    description: task.description ?? '',
    assigneeId: String(task.userId),
    deadline: task.deadline ? toDateTimeLocal(task.deadline) : '',
    priority: task.priority,
  };
  formError.value = '';
  successMessage.value = '';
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

const formatDeadline = (deadline?: string | null) => {
  if (!deadline) return 'Tanpa deadline';
  return new Date(deadline).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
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
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const saveTask = async () => {
  if (!form.value.title.trim()) {
    formError.value = 'Judul tugas wajib diisi.';
    return;
  }
  if (!form.value.assigneeId) {
    formError.value = 'Pilih anggota yang akan menerima tugas.';
    return;
  }

  saving.value = true;
  formError.value = '';
  successMessage.value = '';
  const payload = {
    title: form.value.title.trim(),
    description: form.value.description.trim() || null,
    assigneeId: Number(form.value.assigneeId),
    deadline: form.value.deadline
      ? new Date(form.value.deadline).toISOString()
      : null,
    priority: form.value.priority,
  };

  let savedTaskId = editingTaskId.value;
  let taskDataSaved = false;
  try {
    if (editingTaskId.value !== null) {
      await api.patch(`/tasks/${editingTaskId.value}`, payload);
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

    successMessage.value =
      editingTaskId.value !== null
        ? 'Tugas anggota berhasil diperbarui.'
        : 'Tugas berhasil diberikan kepada anggota.';
    resetForm();
    await loadPageData();
  } catch (error) {
    console.error('Gagal menyimpan tugas anggota:', error);
    const message = apiErrorMessage(error, 'Coba lagi.');
    formError.value = taskDataSaved
      ? `Data tugas tersimpan, tetapi gambar gagal diunggah: ${message}`
      : apiErrorMessage(error, 'Gagal menyimpan tugas.');
    if (taskDataSaved) await loadPageData();
  } finally {
    saving.value = false;
  }
};

const openTaskDetails = async (task: TeamTask) => {
  selectedTask.value = task;
  await loadTaskImage(task);
};

const retrySelectedTaskImage = () => {
  if (selectedTask.value) {
    void loadTaskImage(selectedTask.value, true);
  }
};

const deleteTask = async (task: TeamTask) => {
  if (!window.confirm(`Hapus tugas "${task.title}"?`)) return;

  deletingTaskId.value = task.id;
  errorMessage.value = '';
  try {
    await api.delete(`/tasks/${task.id}`);
    if (editingTaskId.value === task.id) resetForm();
    await loadPageData();
  } catch (error) {
    console.error('Gagal menghapus tugas anggota:', error);
    errorMessage.value = apiErrorMessage(error, 'Gagal menghapus tugas.');
  } finally {
    deletingTaskId.value = null;
  }
};

onMounted(loadPageData);

onUnmounted(() => {
  Object.keys(taskImageUrls.value).forEach(taskId =>
    releaseTaskImage(Number(taskId)),
  );
  releaseSelectedTaskImagePreview();
});
</script>

<template>
  <section class="team-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">SUPERVISOR WORKSPACE</p>
        <h1>Tugas Anggota</h1>
        <p class="subtitle">Berikan tugas dan pantau progres anggota.</p>
      </div>
    </header>

    <p v-if="errorMessage" class="message error">{{ errorMessage }}</p>
    <p v-if="successMessage" class="message success">{{ successMessage }}</p>

    <section class="task-form-card">
      <h2>{{ editingTaskId ? 'Edit Tugas' : 'Berikan Tugas' }}</h2>
      <form @submit.prevent="saveTask">
        <label>
          Judul tugas
          <input v-model="form.title" maxlength="150" required />
        </label>

        <label>
          Anggota
          <select v-model="form.assigneeId" required>
            <option value="" disabled>Pilih anggota</option>
            <option v-for="member in members" :key="member.id" :value="String(member.id)">
              {{ member.name }} ({{ member.email }})
            </option>
          </select>
        </label>

        <label>
          Deskripsi
          <textarea v-model="form.description" rows="3"></textarea>
        </label>

        <label>
          Gambar tugas (opsional, maks. 5 MB)
          <input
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
          <button type="submit" class="primary-button" :disabled="saving">
            {{ saving ? 'Menyimpan...' : editingTaskId ? 'Simpan Perubahan' : 'Berikan Tugas' }}
          </button>
          <button
            v-if="editingTaskId"
            type="button"
            class="secondary-button"
            @click="resetForm"
          >
            Batal Edit
          </button>
        </div>
      </form>
    </section>

    <section class="task-section">
      <h2>Daftar Tugas</h2>
      <div v-if="loading" class="state">Memuat tugas...</div>
      <div v-else-if="tasks.length === 0" class="state">
        Belum ada tugas yang diberikan.
      </div>
      <div v-else class="task-list">
        <article
          v-for="task in tasks"
          :key="task.id"
          class="task-card"
          tabindex="0"
          :aria-label="`Lihat detail tugas ${task.title}`"
          @click="openTaskDetails(task)"
          @keydown.enter.self.prevent="openTaskDetails(task)"
          @keydown.space.self.prevent="openTaskDetails(task)"
        >
          <div class="task-main">
            <div class="task-heading">
              <h3>{{ task.title }}</h3>
              <span
                class="status"
                :class="task.status.toLowerCase().replace(' ', '-')"
              >
                {{
                  task.status === 'Completed'
                    ? 'Selesai'
                    : task.status === 'In Progress'
                      ? 'Sedang dalam proses'
                      : 'Belum dimulai'
                }}
              </span>
            </div>
            <p class="assignee">
              Anggota: {{ task.user?.name ?? `Pengguna #${task.userId}` }}
            </p>
            <p
              v-if="task.status === 'In Progress' && formatStartedAt(task.startedAt)"
              class="started-at"
            >
              Mulai: {{ formatStartedAt(task.startedAt) }}
            </p>
            <p class="deadline">◷ {{ formatDeadline(task.deadline) }}</p>
          </div>
          <div class="task-actions">
            <button type="button" class="secondary-button" @click.stop="editTask(task)">
              Edit
            </button>
            <button
              type="button"
              class="delete-button"
              :disabled="deletingTaskId === task.id"
              @click.stop="deleteTask(task)"
            >
              {{ deletingTaskId === task.id ? 'Menghapus...' : 'Hapus' }}
            </button>
          </div>
        </article>
      </div>
    </section>

    <div
      v-if="selectedTask"
      class="modal-overlay"
      @click.self="selectedTask = null"
    >
      <section
        class="task-modal task-detail-modal"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`team-task-detail-title-${selectedTask.id}`"
      >
        <div class="modal-header">
          <div>
            <p class="eyebrow">DETAIL TUGAS</p>
            <h2 :id="`team-task-detail-title-${selectedTask.id}`">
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
            <dt>Anggota</dt>
            <dd>{{ selectedTask.user?.name ?? `Pengguna #${selectedTask.userId}` }}</dd>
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
            <dd>{{ formatFocusTime(selectedTask.totalFocusSeconds) }}</dd>
          </div>
          <div>
            <dt>Dibuat</dt>
            <dd>{{ formatTaskDate(selectedTask.createdAt) }}</dd>
          </div>
        </dl>
      </section>
    </div>
  </section>
</template>

<style scoped>
.team-page {
  max-width: 1000px;
  margin: 0 auto;
}

.page-header {
  margin-bottom: 22px;
}

.eyebrow {
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  margin-bottom: 10px;
}

h1 {
  font-size: 27px;
}

.subtitle {
  color: var(--text-secondary);
  font-size: 12px;
  margin-top: 8px;
}

.task-form-card,
.task-card,
.state {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
}

.task-form-card {
  padding: 20px;
  margin-bottom: 28px;
}

.task-form-card h2,
.task-section > h2 {
  color: var(--text-main);
  font-size: 16px;
  margin-bottom: 17px;
}

form {
  display: grid;
  gap: 14px;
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
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 11px;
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
  gap: 14px;
}

.form-actions,
.task-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

button {
  border: 0;
  border-radius: 8px;
  padding: 10px 13px;
  font-size: 11px;
  cursor: pointer;
}

button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.primary-button {
  background: var(--accent-color);
  color: white;
}

.secondary-button {
  background: var(--bg-soft);
  color: var(--text-main);
}

.delete-button {
  background: var(--bg-accent);
  color: var(--accent-hover);
}

.task-section {
  display: grid;
  gap: 12px;
}

.task-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding: 17px;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.task-card:hover,
.task-card:focus-visible {
  border-color: var(--accent-color);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
  outline: none;
}

.form-image-preview {
  display: block;
  width: 100%;
  max-height: 220px;
  object-fit: contain;
  border-radius: 9px;
  background: var(--bg-soft);
}

.task-main {
  min-width: 0;
}

.task-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.task-heading h3 {
  color: var(--text-main);
  font-size: 13px;
}

.status {
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 10px;
}

.status.pending {
  color: #8a641e;
  background: #fbf3df;
}

.status.in-progress {
  color: #6e5a92;
  background: #f1edf8;
}

.status.completed {
  color: #4f7655;
  background: #edf5ec;
}

.assignee,
.description,
.started-at,
.deadline {
  color: var(--text-secondary);
  font-size: 11px;
  margin-top: 8px;
  overflow-wrap: anywhere;
}

.message,
.state {
  padding: 12px;
  border-radius: 8px;
  font-size: 11px;
}

.message.error {
  color: #a44f47;
  background: #fff0ed;
}

.message.success {
  color: #4f7655;
  background: #edf5ec;
}

.state {
  color: var(--text-secondary);
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  text-align: center;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.45);
}

.task-modal {
  width: 100%;
  max-width: 620px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 25px;
  border-radius: 17px;
  background: var(--bg-card);
  box-shadow: 0 15px 50px rgba(0, 0, 0, 0.1);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 20px;
}

.modal-header h2 {
  color: var(--text-main);
  font-size: 21px;
  overflow-wrap: anywhere;
}

.close-button {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: var(--bg-soft);
  color: var(--text-secondary);
  font-size: 19px;
}

.detail-image {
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
  color: var(--text-secondary);
  text-align: center;
  font-size: 11px;
}

.detail-image-message button {
  display: block;
  margin: 10px auto 0;
  background: var(--bg-soft);
  color: var(--text-main);
}

.detail-description {
  margin: 17px 0;
  color: var(--text-main);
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

:global(.dark-theme) .primary-button {
  color: #292a36;
}

:global(.dark-theme) .status.pending {
  color: #e3c47e;
  background: #4b402c;
}

:global(.dark-theme) .status.in-progress {
  color: #d1bbee;
  background: #40384f;
}

:global(.dark-theme) .status.completed,
:global(.dark-theme) .message.success {
  color: #afd1b1;
  background: #304334;
}

:global(.dark-theme) .message.error {
  color: #edaaa3;
  background: #493334;
}

:global(.dark-theme) .delete-button {
  color: #edaaa3;
  background: #493334;
}

:global(.dark-theme) .secondary-button,
:global(.dark-theme) .detail-image-message button {
  color: #d1bbee;
  background: #40384f;
}

:global(.dark-theme) .modal-overlay {
  background: rgba(0, 0, 0, 0.65);
}

@media (max-width: 650px) {
  .form-row {
    grid-template-columns: 1fr;
  }

  .task-card {
    align-items: flex-start;
    flex-direction: column;
  }

  .task-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .detail-fields {
    grid-template-columns: 1fr;
  }
}
</style>

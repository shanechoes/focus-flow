<script setup lang="ts">
import { onMounted, ref } from 'vue';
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
  deadline?: string | null;
  startedAt?: string | null;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Pending' | 'In Progress' | 'Completed';
  user?: Member;
}

const members = ref<Member[]>([]);
const tasks = ref<TeamTask[]>([]);
const loading = ref(false);
const saving = ref(false);
const deletingTaskId = ref<number | null>(null);
const errorMessage = ref('');
const formError = ref('');
const successMessage = ref('');
const editingTaskId = ref<number | null>(null);

const form = ref({
  title: '',
  description: '',
  assigneeId: '',
  deadline: '',
  priority: 'Medium' as TeamTask['priority'],
});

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

  try {
    if (editingTaskId.value !== null) {
      await api.patch(`/tasks/${editingTaskId.value}`, payload);
      successMessage.value = 'Tugas anggota berhasil diperbarui.';
    } else {
      await api.post('/tasks', payload);
      successMessage.value = 'Tugas berhasil diberikan kepada anggota.';
    }
    resetForm();
    await loadPageData();
  } catch (error) {
    console.error('Gagal menyimpan tugas anggota:', error);
    formError.value = apiErrorMessage(error, 'Gagal menyimpan tugas.');
  } finally {
    saving.value = false;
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
        <article v-for="task in tasks" :key="task.id" class="task-card">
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
            <p v-if="task.description" class="description">{{ task.description }}</p>
            <p
              v-if="task.status === 'In Progress' && formatStartedAt(task.startedAt)"
              class="started-at"
            >
              Mulai: {{ formatStartedAt(task.startedAt) }}
            </p>
            <p class="deadline">◷ {{ formatDeadline(task.deadline) }}</p>
          </div>
          <div class="task-actions">
            <button type="button" class="secondary-button" @click="editTask(task)">
              Edit
            </button>
            <button
              type="button"
              class="delete-button"
              :disabled="deletingTaskId === task.id"
              @click="deleteTask(task)"
            >
              {{ deletingTaskId === task.id ? 'Menghapus...' : 'Hapus' }}
            </button>
          </div>
        </article>
      </div>
    </section>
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
  color: #a96559;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  margin-bottom: 10px;
}

h1 {
  font-size: 27px;
}

.subtitle {
  color: #77736d;
  font-size: 12px;
  margin-top: 8px;
}

.task-form-card,
.task-card,
.state {
  background: white;
  border: 1px solid #f0ece6;
  border-radius: 12px;
}

.task-form-card {
  padding: 20px;
  margin-bottom: 28px;
}

.task-form-card h2,
.task-section > h2 {
  color: #57524c;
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
  color: #57524c;
  font-size: 11px;
  font-weight: 600;
}

input,
textarea,
select {
  width: 100%;
  border: 1px solid #eee8e2;
  border-radius: 8px;
  padding: 11px;
  background: #fdfcfb;
  color: #57524c;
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
  background: #ad665b;
  color: white;
}

.secondary-button {
  background: #f1edf8;
  color: #6e5a92;
}

.delete-button {
  background: #fff0ed;
  color: #a85e54;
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
  color: #57524c;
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
  color: #77736d;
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
  color: #77736d;
  background: white;
  border: 1px solid #f0ece6;
  text-align: center;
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
}
</style>

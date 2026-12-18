<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { AxiosError } from 'axios';
import api from '../services/api';
import type { UserRole } from '../stores/auth';

type TaskStatus = 'Pending' | 'In Progress' | 'Completed';
type TaskPriority = 'Low' | 'Medium' | 'High';

interface AdminTask {
  id: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  deadline: string | null;
  createdAt: string;
  assignees?: { id: number; name: string; email: string }[];
  user?: { id: number; name: string; email: string };
  supervisor?: { id: number; name: string; email: string } | null;
}

interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

const tasks = ref<AdminTask[]>([]);
const users = ref<AdminUser[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = 25;
const loading = ref(false);
const errorMessage = ref('');
const filters = reactive({
  status: '',
  priority: '',
  userId: '',
  overdue: false,
});

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));

const loadTasks = async (requestedPage = 1) => {
  loading.value = true;
  errorMessage.value = '';
  page.value = requestedPage;

  try {
    const response = await api.get('/tasks/admin', {
      params: {
        status: filters.status || undefined,
        priority: filters.priority || undefined,
        userId: filters.userId || undefined,
        overdue: filters.overdue ? 'true' : undefined,
        page: page.value,
        limit: pageSize,
      },
    });
    tasks.value = response.data.data;
    total.value = response.data.total;
  } catch (error) {
    console.error('Gagal memuat tugas admin:', error);
    errorMessage.value =
      error instanceof AxiosError
        ? String(error.response?.data?.message ?? 'Gagal memuat tugas.')
        : 'Gagal memuat tugas.';
  } finally {
    loading.value = false;
  }
};

const applyFilters = () => {
  void loadTasks(1);
};

const loadUsers = async () => {
  try {
    const response = await api.get<AdminUser[]>('/users/admin/users');
    users.value = response.data;
  } catch (error) {
    console.error('Gagal memuat filter pengguna:', error);
  }
};

const formatDeadline = (deadline: string | null) => {
  if (!deadline) return 'Tanpa tenggat';
  return new Date(deadline).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const isOverdue = (task: AdminTask) =>
  task.status !== 'Completed' &&
  task.deadline !== null &&
  new Date(task.deadline).getTime() < Date.now();

onMounted(() => {
  void Promise.all([loadTasks(), loadUsers()]);
});
</script>

<template>
  <section class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">ADMIN WORKSPACE</p>
        <h1>Pantauan tugas</h1>
        <p class="subtitle">Lihat progres tugas seluruh pengguna.</p>
      </div>
      <button class="refresh-button" type="button" :disabled="loading" @click="loadTasks(page)">
        {{ loading ? 'Memuat...' : '↻ Refresh' }}
      </button>
    </header>

    <form class="filters" @submit.prevent="applyFilters">
      <label>
        <span>Status</span>
        <select v-model="filters.status">
          <option value="">Semua status</option>
          <option value="Pending">Menunggu</option>
          <option value="In Progress">Sedang dikerjakan</option>
          <option value="Completed">Selesai</option>
        </select>
      </label>
      <label>
        <span>Prioritas</span>
        <select v-model="filters.priority">
          <option value="">Semua prioritas</option>
          <option value="High">Tinggi</option>
          <option value="Medium">Sedang</option>
          <option value="Low">Rendah</option>
        </select>
      </label>
      <label>
        <span>Pemilik tugas</span>
        <select v-model="filters.userId">
          <option value="">Semua pengguna</option>
          <option v-for="user in users" :key="user.id" :value="String(user.id)">
            {{ user.name }}{{ user.isActive ? '' : ' (nonaktif)' }}
          </option>
        </select>
      </label>
      <label class="overdue-filter">
        <input v-model="filters.overdue" type="checkbox" />
        <span>Terlambat saja</span>
      </label>
      <button class="filter-button" type="submit" :disabled="loading">
        Terapkan filter
      </button>
    </form>

    <p v-if="errorMessage" class="state error" role="alert">
      {{ errorMessage }}
    </p>
    <p v-else-if="loading && tasks.length === 0" class="state" role="status">
      Memuat tugas...
    </p>
    <p v-else-if="tasks.length === 0" class="state">
      Tidak ada tugas yang cocok dengan filter.
    </p>
    <template v-else>
      <div class="results-heading">
        <span>{{ total }} tugas ditemukan</span>
        <span>Halaman {{ page }} dari {{ totalPages }}</span>
      </div>
      <div class="task-list">
        <article v-for="task in tasks" :key="task.id" class="task-card">
          <div class="task-heading">
            <div>
              <h2>{{ task.title }}</h2>
              <p v-if="task.description">{{ task.description }}</p>
            </div>
            <span class="status-badge" :class="`status-${task.status.toLowerCase().replace(' ', '-')}`">
              {{ task.status }}
            </span>
          </div>
          <div class="task-meta">
            <span>
              <strong>Anggota:</strong>
              {{
                task.assignees?.length
                  ? task.assignees.map(member => member.name).join(', ')
                  : task.user?.name ?? 'Tidak diketahui'
              }}
            </span>
            <span><strong>Prioritas:</strong> {{ task.priority }}</span>
            <span :class="{ overdue: isOverdue(task) }">
              <strong>Tenggat:</strong> {{ formatDeadline(task.deadline) }}
            </span>
            <span v-if="task.supervisor">
              <strong>Atasan:</strong> {{ task.supervisor.name }}
            </span>
          </div>
        </article>
      </div>
      <nav class="pagination" aria-label="Navigasi halaman tugas">
        <button type="button" :disabled="page <= 1 || loading" @click="loadTasks(page - 1)">
          Sebelumnya
        </button>
        <button type="button" :disabled="page >= totalPages || loading" @click="loadTasks(page + 1)">
          Berikutnya
        </button>
      </nav>
    </template>
  </section>
</template>

<style scoped>
.admin-page {
  max-width: 1080px;
  margin: 0 auto;
  padding-bottom: 30px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 18px;
  padding: 24px;
  border: 1px solid var(--border-color);
  border-radius: 16px;
  background: var(--bg-card);
}

.eyebrow {
  margin-bottom: 8px;
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.3px;
}

h1 {
  color: var(--text-main);
  font-size: 25px;
}

.subtitle {
  margin-top: 7px;
  color: var(--text-secondary);
  font-size: 12px;
}

.refresh-button,
.filter-button,
.pagination button {
  padding: 9px 12px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-main);
  color: var(--text-secondary);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.refresh-button:disabled,
.filter-button:disabled,
.pagination button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 12px;
  margin-bottom: 16px;
  padding: 16px;
  border: 1px solid var(--border-color);
  border-radius: 13px;
  background: var(--bg-card);
}

.filters > label:not(.overdue-filter) {
  display: grid;
  min-width: 145px;
  flex: 1 1 145px;
  gap: 5px;
}

.filters label > span {
  color: var(--text-secondary);
  font-size: 10px;
}

.filters select {
  min-height: 36px;
  padding: 7px 9px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-main);
  color: var(--text-main);
  font: inherit;
  font-size: 11px;
}

.overdue-filter {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  white-space: nowrap;
}

.overdue-filter input {
  accent-color: var(--accent-color);
}

.filter-button {
  background: var(--accent-color);
  color: white;
}

.state {
  padding: 26px;
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: var(--bg-card);
  color: var(--text-secondary);
  font-size: 12px;
}

.state.error {
  color: #a44f47;
}

.results-heading {
  display: flex;
  justify-content: space-between;
  margin: 14px 2px;
  color: var(--text-secondary);
  font-size: 11px;
}

.task-list {
  display: grid;
  gap: 10px;
}

.task-card {
  padding: 16px;
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: var(--bg-card);
}

.task-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.task-heading h2 {
  color: var(--text-main);
  font-size: 13px;
}

.task-heading p {
  margin-top: 5px;
  color: var(--text-secondary);
  font-size: 11px;
  white-space: pre-wrap;
}

.status-badge {
  flex: 0 0 auto;
  padding: 5px 8px;
  border-radius: 7px;
  background: var(--bg-soft);
  color: var(--text-secondary);
  font-size: 9px;
}

.status-completed {
  background: #edf5ec;
  color: #4f7655;
}

.status-in-progress {
  background: #f1edf8;
  color: #6e5a92;
}

.task-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 7px 18px;
  margin-top: 13px;
  color: var(--text-secondary);
  font-size: 10px;
}

.task-meta strong {
  color: var(--text-main);
}

.task-meta .overdue {
  color: #a44f47;
}

.pagination {
  display: flex;
  justify-content: space-between;
  margin-top: 16px;
}

@media (max-width: 580px) {
  .page-header {
    align-items: flex-start;
  }

  .task-heading {
    flex-direction: column-reverse;
  }
}
</style>

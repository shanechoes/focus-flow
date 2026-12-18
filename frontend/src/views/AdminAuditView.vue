<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { AxiosError } from 'axios';
import api from '../services/api';

interface AuditRecord {
  id: number;
  actorUserId: number | null;
  actor: { name: string; email: string } | null;
  action: string;
  targetType: string;
  targetId: number | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

const records = ref<AuditRecord[]>([]);
const page = ref(1);
const total = ref(0);
const limit = 25;
const loading = ref(false);
const errorMessage = ref('');
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / limit)));

const actionLabels: Record<string, string> = {
  'user.created': 'Akun dibuat',
  'user.role_changed': 'Role diubah',
  'user.activated': 'Akun diaktifkan',
  'user.deactivated': 'Akun dinonaktifkan',
  'user.password_reset_requested': 'Permintaan reset password dikirim',
};

const loadRecords = async (requestedPage = 1) => {
  loading.value = true;
  errorMessage.value = '';
  page.value = requestedPage;

  try {
    const response = await api.get('/admin/audit-logs', {
      params: { page: page.value, limit },
    });
    records.value = response.data.data;
    total.value = response.data.total;
  } catch (error) {
    console.error('Gagal memuat audit log:', error);
    errorMessage.value =
      error instanceof AxiosError
        ? String(error.response?.data?.message ?? 'Gagal memuat audit log.')
        : 'Gagal memuat audit log.';
  } finally {
    loading.value = false;
  }
};

const formatDate = (value: string) =>
  new Date(value).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const formatDetails = (details: AuditRecord['details']) => {
  if (!details) return '—';
  return Object.entries(details)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(' · ');
};

onMounted(() => {
  void loadRecords();
});
</script>

<template>
  <section class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">ADMIN WORKSPACE</p>
        <h1>Audit aktivitas admin</h1>
        <p class="subtitle">Riwayat perubahan akun dan tindakan sensitif.</p>
      </div>
      <button class="refresh-button" type="button" :disabled="loading" @click="loadRecords(page)">
        {{ loading ? 'Memuat...' : '↻ Refresh' }}
      </button>
    </header>

    <p v-if="errorMessage" class="state error" role="alert">
      {{ errorMessage }}
    </p>
    <p v-else-if="loading && records.length === 0" class="state" role="status">
      Memuat audit log...
    </p>
    <p v-else-if="records.length === 0" class="state">
      Belum ada aktivitas admin.
    </p>
    <template v-else>
      <div class="records-heading">
        <span>{{ total }} aktivitas tercatat</span>
        <span>Halaman {{ page }} dari {{ totalPages }}</span>
      </div>
      <ol class="record-list">
        <li v-for="record in records" :key="record.id" class="record-card">
          <div class="record-heading">
            <strong>{{ actionLabels[record.action] ?? record.action }}</strong>
            <time :datetime="record.createdAt">{{ formatDate(record.createdAt) }}</time>
          </div>
          <p>
            Oleh: {{ record.actor?.name ?? 'Akun admin tidak tersedia' }}
            <span v-if="record.actor?.email">({{ record.actor.email }})</span>
          </p>
          <p>
            Target: {{ record.targetType }}
            <span v-if="record.targetId !== null">#{{ record.targetId }}</span>
          </p>
          <p v-if="record.details" class="details">
            {{ formatDetails(record.details) }}
          </p>
        </li>
      </ol>
      <nav class="pagination" aria-label="Navigasi audit log">
        <button type="button" :disabled="page <= 1 || loading" @click="loadRecords(page - 1)">
          Sebelumnya
        </button>
        <button type="button" :disabled="page >= totalPages || loading" @click="loadRecords(page + 1)">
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
.pagination button:disabled {
  cursor: wait;
  opacity: 0.6;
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

.records-heading {
  display: flex;
  justify-content: space-between;
  margin: 14px 2px;
  color: var(--text-secondary);
  font-size: 11px;
}

.record-list {
  display: grid;
  gap: 9px;
  padding: 0;
  list-style: none;
}

.record-card {
  padding: 15px;
  border: 1px solid var(--border-color);
  border-radius: 11px;
  background: var(--bg-card);
}

.record-heading {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 9px;
}

.record-heading strong {
  color: var(--text-main);
  font-size: 12px;
}

.record-heading time,
.record-card p {
  color: var(--text-secondary);
  font-size: 10px;
}

.record-card p + p {
  margin-top: 5px;
}

.record-card .details {
  margin-top: 9px;
  color: var(--text-muted);
  overflow-wrap: anywhere;
}

.pagination {
  display: flex;
  justify-content: space-between;
  margin-top: 16px;
}

@media (max-width: 600px) {
  .page-header,
  .record-heading {
    align-items: flex-start;
  }

  .record-heading {
    flex-direction: column;
    gap: 5px;
  }
}
</style>

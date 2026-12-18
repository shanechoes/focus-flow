<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { AxiosError } from 'axios';
import api from '../services/api';

interface AdminOverview {
  users: {
    total: number;
    active: number;
    inactive: number;
  };
}

const overview = ref<AdminOverview | null>(null);
const loading = ref(false);
const errorMessage = ref('');

const loadOverview = async () => {
  loading.value = true;
  errorMessage.value = '';

  try {
    const response = await api.get<AdminOverview>(
      '/dashboard/admin/overview',
    );
    overview.value = response.data;
  } catch (error) {
    console.error('Gagal memuat ringkasan admin:', error);
    errorMessage.value =
      error instanceof AxiosError
        ? String(
            error.response?.data?.message ??
              'Gagal memuat ringkasan admin.',
          )
        : 'Gagal memuat ringkasan admin.';
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  void loadOverview();
});
</script>

<template>
  <section class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">ADMIN WORKSPACE</p>
        <h1>Ringkasan tim</h1>
        <p class="subtitle">Pantau informasi akun pengguna VeloTask.</p>
      </div>
      <button class="refresh-button" type="button" :disabled="loading" @click="loadOverview">
        {{ loading ? 'Memuat...' : '↻ Refresh' }}
      </button>
    </header>

    <p v-if="errorMessage" class="state error" role="alert">
      {{ errorMessage }}
    </p>
    <p v-else-if="loading && !overview" class="state" role="status">
      Memuat ringkasan...
    </p>
    <div v-else-if="overview" class="metrics">
      <section class="metric-group">
        <h2>Akun</h2>
        <div class="metric-grid">
          <article class="metric-card">
            <span>Total akun</span>
            <strong>{{ overview.users.total }}</strong>
          </article>
          <article class="metric-card">
            <span>Akun aktif</span>
            <strong>{{ overview.users.active }}</strong>
          </article>
          <article class="metric-card">
            <span>Akun nonaktif</span>
            <strong>{{ overview.users.inactive }}</strong>
          </article>
        </div>
      </section>

    </div>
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
  margin-bottom: 26px;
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

.refresh-button {
  padding: 9px 12px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-main);
  color: var(--text-secondary);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.refresh-button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.metrics {
  display: grid;
  gap: 24px;
}

.metric-group h2 {
  margin-bottom: 12px;
  color: var(--text-main);
  font-size: 15px;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 12px;
}

.metric-card {
  display: grid;
  gap: 12px;
  padding: 17px;
  border: 1px solid var(--border-color);
  border-radius: 13px;
  background: var(--bg-card);
}

.metric-card span {
  color: var(--text-secondary);
  font-size: 11px;
}

.metric-card strong {
  color: var(--text-main);
  font-size: 26px;
}

.metric-card.overdue strong {
  color: #a44f47;
}

.state {
  padding: 28px;
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: var(--bg-card);
  color: var(--text-secondary);
  font-size: 12px;
}

.state.error {
  color: #a44f47;
}

@media (max-width: 560px) {
  .page-header {
    align-items: flex-start;
  }

  h1 {
    font-size: 21px;
  }
}
</style>

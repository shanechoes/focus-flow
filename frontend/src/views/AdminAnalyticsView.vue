<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { AxiosError } from "axios";
import api from "../services/api";

interface AnalyticsOverview {
  totalUsers: number;
  activeUsers: number;
  activePeriodDays: number;
  tasks: {
    total: number;
    completed: number;
    pending: number;
    completedRate: number;
    pendingRate: number;
  };
  topSongs: {
    musicId: number | null;
    videoId: string | null;
    title: string;
    artist: string | null;
    playCount: number;
  }[];
  topPlaylists: {
    playlistId: number;
    name: string;
    playCount: number;
  }[];
}

const overview = ref<AnalyticsOverview | null>(null);
const loading = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

const loadOverview = async () => {
  loading.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    const response = await api.get("/admin/analytics/overview");
    overview.value = response.data;
    successMessage.value = "Statistik berhasil dimuat.";
  } catch (error) {
    console.error("Gagal memuat statistik penggunaan:", error);
    errorMessage.value =
      error instanceof AxiosError
        ? String(error.response?.data?.message ?? "Gagal memuat statistik.")
        : "Gagal memuat statistik.";
  } finally {
    loading.value = false;
  }
};

const taskProgressStyle = computed(() => ({
  "--completed-rate": `${overview.value?.tasks.completedRate ?? 0}%`,
}));

const formatRate = (rate: number) => `${rate.toFixed(1)}%`;

onMounted(() => {
  void loadOverview();
});
</script>

<template>
  <section class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow"><span></span> ADMIN WORKSPACE</p>
        <h1>Statistik Penggunaan</h1>
        <p class="page-description">
          Ringkasan aktivitas pengguna, tugas, dan musik yang paling sering diputar.
        </p>
      </div>
      <span class="header-badge">📊 Overview</span>
      <button type="button" class="add-account-button" :disabled="loading" @click="loadOverview">
        {{ loading ? "Memuat..." : "↻ Perbarui" }}
      </button>
    </header>

    <p v-if="errorMessage" class="message error" role="alert">
      <span aria-hidden="true">!</span>
      {{ errorMessage }}
    </p>
    <p v-if="successMessage && !loading" class="message success" role="status">
      <span aria-hidden="true">✓</span>
      {{ successMessage }}
    </p>

    <div v-if="loading && !overview" class="state" role="status" aria-live="polite">
      <span class="loading-mark" aria-hidden="true"></span>
      Memuat statistik penggunaan...
    </div>

    <template v-else-if="overview">
      <section class="role-summary" aria-label="Ringkasan statistik penggunaan">
        <article class="summary-card">
          <div class="summary-icon users-icon" aria-hidden="true">◎</div>
          <div>
            <span>Total user</span>
            <strong>{{ overview.totalUsers }}</strong>
          </div>
        </article>
        <article class="summary-card">
          <div class="summary-icon active-icon" aria-hidden="true">🟢</div>
          <div>
            <span>User aktif</span>
            <strong>{{ overview.activeUsers }}</strong>
          </div>
        </article>
        <article class="summary-card">
          <div class="summary-icon tasks-icon" aria-hidden="true">✓</div>
          <div>
            <span>Tugas selesai</span>
            <strong>{{ formatRate(overview.tasks.completedRate) }}</strong>
          </div>
        </article>
      </section>

      <section class="users-section">
        <div class="section-header">
          <div>
            <h2>Status tugas keseluruhan</h2>
            <p>{{ overview.tasks.total }} tugas dari semua pengguna</p>
          </div>
          <span class="account-count">{{ overview.tasks.completed }} selesai</span>
        </div>

        <div class="task-card">
          <div class="task-bar" :style="taskProgressStyle">
            <span class="completed-bar"></span>
            <span class="pending-bar"></span>
          </div>
          <div class="legend">
            <span><i class="completed-dot"></i>Selesai {{ overview.tasks.completed }}</span>
            <span><i class="pending-dot"></i>Tertunda {{ overview.tasks.pending }}</span>
          </div>
        </div>
      </section>

      <section class="ranked-section">
        <div class="section-header">
          <div>
            <h2>Lagu &amp; playlist paling sering diputar</h2>
            <p>Diurutkan berdasarkan jumlah pemutaran sampai selesai</p>
          </div>
        </div>

        <div class="ranked-grid">
          <article class="ranked-card">
            <div class="ranked-card-header">
              <h3>Lagu terpopuler</h3>
              <p>Pemutaran lagu individual</p>
            </div>
            <ol v-if="overview.topSongs.length" class="ranked-list">
              <li v-for="(song, index) in overview.topSongs" :key="song.videoId ?? String(song.musicId ?? index)">
                <span class="rank">{{ index + 1 }}</span>
                <div class="rank-info">
                  <strong>{{ song.title }}</strong>
                  <span>{{ song.artist || "Artis tidak diketahui" }}</span>
                </div>
                <span class="play-count">{{ song.playCount }}×</span>
              </li>
            </ol>
            <p v-else class="empty-hint">Belum ada pemutaran selesai yang tercatat.</p>
          </article>

          <article class="ranked-card">
            <div class="ranked-card-header">
              <h3>Playlist terpopuler</h3>
              <p>Playlist dengan lagu paling sering diputar</p>
            </div>
            <ol v-if="overview.topPlaylists.length" class="ranked-list">
              <li v-for="(playlist, index) in overview.topPlaylists" :key="playlist.playlistId">
                <span class="rank">{{ index + 1 }}</span>
                <div class="rank-info">
                  <strong>{{ playlist.name }}</strong>
                </div>
                <span class="play-count">{{ playlist.playCount }}×</span>
              </li>
            </ol>
            <p v-else class="empty-hint">Belum ada pemutaran playlist selesai yang tercatat.</p>
          </article>
        </div>
      </section>
    </template>
  </section>
</template>

<style scoped>
.add-account-button {
  border: 0;
  border-radius: 9px;
  padding: 10px 14px;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}

.add-account-button:hover:not(:disabled) {
  filter: brightness(0.96);
}

.add-account-button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.admin-page {
  max-width: 1080px;
  margin: 0 auto;
  padding-bottom: 30px;
}

.page-header {
  position: relative;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  overflow: hidden;
  margin-bottom: 22px;
  padding: 27px 30px;
  border: 1px solid var(--border-color);
  border-radius: 18px;
  background:
    radial-gradient(circle at 90% 15%, color-mix(in srgb, var(--accent-color) 19%, transparent), transparent 30%),
    var(--bg-card);
  box-shadow: 0 8px 26px var(--shadow-color);
}

.page-header > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.eyebrow {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.4px;
  margin-bottom: 9px;
}

.eyebrow span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent-color);
  box-shadow: 0 0 0 4px var(--bg-accent);
}

.page-header h1 {
  color: var(--text-main);
  font-size: 26px;
  letter-spacing: -0.5px;
  margin: 0;
}

.page-description {
  margin-top: 7px;
  color: var(--text-secondary);
  font-size: 12px;
}

.header-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  padding: 10px 13px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-soft);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.role-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 13px;
  margin-bottom: 27px;
}

.summary-card {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 15px 17px;
  border: 1px solid var(--border-color);
  border-radius: 13px;
  background: var(--bg-card);
  box-shadow: 0 5px 16px var(--shadow-color);
}

.summary-icon {
  display: grid;
  flex: 0 0 38px;
  width: 38px;
  height: 38px;
  place-items: center;
  border-radius: 11px;
  font-size: 17px;
}

.users-icon {
  background: var(--info-bg);
  color: var(--info-color);
}

.active-icon {
  background: var(--success-bg);
  color: var(--success-color);
}

.tasks-icon {
  background: var(--bg-accent);
  color: var(--accent-color);
}

.summary-card > div {
  display: grid;
  min-width: 0;
  gap: 4px;
}

.summary-card span {
  color: var(--text-secondary);
  font-size: 10px;
}

.summary-card strong {
  color: var(--text-main);
  font-size: 20px;
  line-height: 1;
}

.users-section {
  padding: 20px;
  border: 1px solid var(--border-color);
  border-radius: 16px;
  background: var(--bg-card);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  margin-bottom: 15px;
}

.section-header h2 {
  color: var(--text-main);
  font-size: 15px;
  margin: 0;
}

.section-header p {
  margin-top: 5px;
  color: var(--text-secondary);
  font-size: 11px;
}

.account-count {
  flex: 0 0 auto;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 600;
}

.task-card {
  min-width: 0;
  padding: 20px;
  border: 1px solid var(--border-color);
  border-radius: 16px;
  background: var(--bg-card);
  display: grid;
  gap: 16px;
}

.task-bar {
  display: flex;
  height: 10px;
  overflow: hidden;
  border-radius: 99px;
  background: var(--bg-soft);
}

.completed-bar {
  width: var(--completed-rate);
  background: var(--accent-color);
  border-radius: 99px;
}

.pending-bar {
  flex: 1;
  background: var(--border-color);
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  color: var(--text-secondary);
  font-size: 12px;
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.legend i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.completed-dot {
  background: var(--accent-color);
}

.pending-dot {
  background: var(--border-color);
}

.ranked-section {
  padding: 20px;
  border: 1px solid var(--border-color);
  border-radius: 16px;
  background: var(--bg-card);
}

.ranked-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.ranked-card {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--border-color);
  border-radius: 13px;
  background: var(--bg-card);
  display: grid;
  gap: 14px;
}

.ranked-card-header h3 {
  color: var(--text-main);
  font-size: 14px;
  margin: 0;
}

.ranked-card-header p {
  color: var(--text-secondary);
  font-size: 10px;
  margin: 4px 0 0;
}

.ranked-list {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ranked-list li {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-color);
}

.ranked-list li:last-child {
  border-bottom: 0;
}

.rank {
  display: grid;
  width: 28px;
  height: 28px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 8px;
  background: var(--bg-soft);
  color: var(--accent-color);
  font-weight: 700;
  font-size: 11px;
}

.rank-info {
  display: grid;
  min-width: 0;
  flex: 1;
  gap: 3px;
}

.rank-info strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--text-main);
}

.rank-info span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10px;
  color: var(--text-secondary);
}

.play-count {
  flex: 0 0 auto;
  font-weight: 700;
  font-size: 11px;
  color: var(--text-main);
}

.empty-hint {
  margin: 0;
  color: var(--text-secondary);
  font-size: 11px;
  text-align: center;
  padding-top: 10px;
}

.state,
.empty-state {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 38px 20px;
  border: 1px solid var(--border-color);
  border-radius: 14px;
  background: var(--bg-card);
  color: var(--text-secondary);
  text-align: center;
  font-size: 11px;
}

.loading-mark {
  width: 22px;
  height: 22px;
  border: 2px solid var(--border-color);
  border-top-color: var(--accent-color);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.message {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 15px;
  padding: 12px 14px;
  border: 1px solid transparent;
  border-radius: 10px;
  font-size: 11px;
}

.message.error {
  border-color: var(--danger-color);
  background: var(--danger-bg);
  color: var(--danger-color);
}

.message.success {
  border-color: var(--success-color);
  background: var(--success-bg);
  color: var(--success-color);
}

@media (max-width: 700px) {
  .page-header {
    align-items: flex-start;
    flex-wrap: wrap;
    padding: 23px;
  }

  .header-badge {
    display: none;
  }

  .add-account-button {
    margin-left: auto;
  }

  .role-summary {
    gap: 7px;
  }

  .summary-card {
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
    padding: 11px;
  }

  .summary-card strong {
    font-size: 18px;
  }

  .ranked-grid {
    grid-template-columns: 1fr;
  }

  .users-section,
  .ranked-section {
    padding: 15px;
  }
}
</style>

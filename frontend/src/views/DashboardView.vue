<script setup lang="ts">
import { ref, onMounted } from 'vue';
import api from '../services/api';

interface DashboardData {
  tasks?: {
    total?: number;
    pending?: number;
    completed?: number;
  };
  pomodoro?: {
    totalSessions?: number;
    totalFocusMinutes?: number;
  };
}

interface StatisticsData {
  data?: Array<{
    date?: string;
    label?: string;
    focusSessions?: number;
    focusMinutes?: number;
    completedTasks?: number;
  }>;
}

const loading = ref(true);
const errorMessage = ref('');

const dashboard = ref<DashboardData>({});
const weeklyStatistics = ref<StatisticsData>({});

const loadDashboard = async () => {
  try {
    loading.value = true;
    errorMessage.value = '';

    const [dashboardResponse, statisticsResponse] = await Promise.all([
      api.get('/dashboard'),
      api.get('/dashboard/statistics', {
        params: { period: 'daily' },
      }),
    ]);

    dashboard.value = dashboardResponse.data;
    weeklyStatistics.value = statisticsResponse.data;
  } catch (error: any) {
    console.error('Dashboard error:', error);
    errorMessage.value =
      error.response?.data?.message ||
      'Gagal mengambil data Dashboard.';
  } finally {
    loading.value = false;
  }
};

const formatMinutes = (minutes: number = 0) => {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours > 0) {
    return `${hours} jam ${remainingMinutes} menit`;
  }

  return `${remainingMinutes} menit`;
};

onMounted(loadDashboard);
</script>

<template>
  <div class="dashboard">
    <header class="dashboard-header">
      <div>
        <p class="eyebrow">YOUR PRODUCTIVITY SPACE</p>
        <h1>Dashboard</h1>
        <p class="subtitle">
          Track your progress and keep moving forward.
        </p>
      </div>

      <button class="refresh-button" @click="loadDashboard">
        ↻ Refresh
      </button>
    </header>

    <div v-if="loading" class="message">
      Loading your dashboard...
    </div>

    <div v-else-if="errorMessage" class="error-message">
      {{ errorMessage }}
      <button @click="loadDashboard">Try again</button>
    </div>

    <template v-else>
      <!-- KARTU SAMBUTAN "WELCOME BACK!" DI SINI -->
      <section class="welcome-card">
        <div>
          <p>WELCOME BACK!</p>
          <h2>Make today count ✨</h2>
          <span>Small progress is still progress.</span>
        </div>
        <div class="welcome-decoration">🍅</div>
      </section>

      <section class="section">
        <div class="section-heading">
          <h2>Overview</h2>
          <span>Your productivity summary</span>
        </div>

        <div class="stats-grid">
          <article class="stat-card">
            <div class="stat-icon peach">☷</div>
            <p>Total Tasks</p>
            <h3>{{ dashboard.tasks?.total ?? 0 }}</h3>
            <span>All your tasks</span>
          </article>

          <article class="stat-card">
            <div class="stat-icon green">✓</div>
            <p>Completed Tasks</p>
            <h3>{{ dashboard.tasks?.completed ?? 0 }}</h3>
            <span>Tasks completed</span>
          </article>

          <article class="stat-card">
            <div class="stat-icon purple">◷</div>
            <p>Focus Sessions</p>
            <h3>{{ dashboard.pomodoro?.totalSessions ?? 0 }}</h3>
            <span>Completed sessions</span>
          </article>

          <article class="stat-card">
            <div class="stat-icon yellow">⌛</div>
            <p>Focus Time</p>
            <h3 class="focus-time">
              {{ formatMinutes(dashboard.pomodoro?.totalFocusMinutes) }}
            </h3>
            <span>Total focus duration</span>
          </article>
        </div>
      </section>

      <section class="section activity-section">
        <div class="section-heading">
          <div>
            <h2>Weekly Activity</h2>
            <span>Your focus activity over the last 7 days</span>
          </div>
          <span class="period-label">LAST 7 DAYS</span>
        </div>

        <div
          v-if="!weeklyStatistics.data?.length"
          class="empty-chart"
        >
          No activity data available yet.
        </div>

        <div v-else class="activity-list">
          <div
            v-for="(item, index) in weeklyStatistics.data"
            :key="item.date ?? index"
            class="activity-row"
          >
            <span class="activity-date">
              {{ item.label ?? item.date ?? `Day ${index + 1}` }}
            </span>

            <div class="activity-bar-background">
              <div
                class="activity-bar"
                :style="{
                  width: `${Math.min(
                    (item.focusMinutes ?? 0) / Math.max(
                      1,
                      ...weeklyStatistics.data!.map(
                        (entry) => entry.focusMinutes ?? 0
                      )
                    ) * 100,
                    100
                  )}%`
                }"
              ></div>
            </div>

            <span class="activity-value">
              {{ item.focusMinutes ?? 0 }} min
            </span>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.dashboard {
  width: 100%;
  color: var(--text-main);
}

.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  margin-bottom: 30px;
}

.eyebrow {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
<<<<<<< HEAD
  color: var(--accent-color, #d58d7e);
=======
  color: var(--accent-color);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  margin-bottom: 10px;
}

.dashboard-header h1 {
  font-size: 28px;
  font-weight: 700;
  color: var(--text-main);
}

.subtitle {
<<<<<<< HEAD
  color: var(--text-secondary, #aaa39a);
=======
  color: var(--text-muted);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  font-size: 12px;
  margin-top: 8px;
}

.refresh-button {
  border: 1px solid var(--border-color);
  background: var(--bg-card);
  color: var(--text-secondary);
  padding: 10px 14px;
  border-radius: 9px;
  font-size: 11px;
  cursor: pointer;
}

.welcome-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 16px;
  padding: 25px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  overflow: hidden;
}

.welcome-card p {
<<<<<<< HEAD
  color: var(--accent-color, #c58e77);
=======
  color: var(--accent-color);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1px;
}

.welcome-card h2 {
  font-size: 21px;
  color: var(--text-main);
  margin: 12px 0 7px;
  color: var(--text-main);
}

.welcome-card span {
  font-size: 11px;
<<<<<<< HEAD
  color: var(--text-muted, #9b8175);
=======
  color: var(--text-secondary);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
}

.welcome-decoration {
  font-size: 65px;
}

.section {
  margin-top: 32px;
}

.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 17px;
  gap: 10px;
}

.section-heading h2 {
  font-size: 16px;
  color: var(--text-main);
  margin-bottom: 5px;
  color: var(--text-main);
}

.section-heading span {
<<<<<<< HEAD
  color: var(--text-secondary, #aaa39a);
=======
  color: var(--text-muted);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  font-size: 10px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 13px;
}

.stat-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 13px;
  padding: 17px;
}

.stat-icon {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  margin-bottom: 15px;
  font-size: 17px;
}

.peach {
<<<<<<< HEAD
  background: var(--bg-soft);
  color: #d58d7e;
=======
  background: var(--bg-accent);
  color: var(--accent-color);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
}

.green {
  background: var(--bg-soft);
  color: #78a17b;
}

.purple {
  background: var(--bg-soft);
  color: #9885bd;
}

.yellow {
  background: var(--bg-soft);
  color: #c49d4c;
}

.stat-card p {
<<<<<<< HEAD
  color: var(--text-secondary, #99928a);
=======
  color: var(--text-secondary);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  font-size: 10px;
}

.stat-card h3 {
  font-size: 25px;
  color: var(--text-main);
  margin: 8px 0;
  color: var(--text-main);
}

.stat-card span {
<<<<<<< HEAD
  color: var(--text-muted, #aaa39a);
=======
  color: var(--text-muted);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  font-size: 9px;
}

.stat-card .focus-time {
  font-size: 17px;
  margin-top: 12px;
}

.activity-section {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  padding: 20px;
}

.period-label {
<<<<<<< HEAD
  background: var(--bg-soft, #fff2ed);
  color: var(--accent-color, #cf8c7e) !important;
=======
  background: var(--bg-accent);
  color: var(--accent-color) !important;
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  padding: 7px 9px;
  border-radius: 7px;
  font-weight: 600;
  white-space: nowrap;
}

.activity-list {
  display: flex;
  flex-direction: column;
  gap: 17px;
  margin-top: 22px;
}

.activity-row {
  display: grid;
  grid-template-columns: 75px minmax(40px, 1fr) 50px;
  align-items: center;
  gap: 10px;
}

.activity-date,
.activity-value {
  font-size: 10px;
<<<<<<< HEAD
  color: var(--text-secondary, #99928a);
=======
  color: var(--text-secondary);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
}

.activity-value {
  text-align: right;
}

.activity-bar-background {
  height: 9px;
  background: var(--border-color);
  border-radius: 20px;
  overflow: hidden;
}

.activity-bar {
  height: 100%;
<<<<<<< HEAD
  background: var(--accent-color, #e99b8b);
=======
  background: var(--accent-color);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  border-radius: 20px;
}

.empty-chart,
.message {
  padding: 35px 10px;
  text-align: center;
<<<<<<< HEAD
  color: var(--text-secondary, #aaa39a);
=======
  color: var(--text-muted);
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  font-size: 12px;
}

.error-message {
  background: var(--bg-soft);
  color: #b75d51;
  border-radius: 10px;
  padding: 18px;
  font-size: 12px;
  border: 1px solid var(--border-color);
}

.error-message button {
  display: block;
  margin-top: 12px;
  padding: 8px 12px;
  border: 1px solid var(--border-color);
  border-radius: 7px;
<<<<<<< HEAD
  background: var(--bg-card);
  color: var(--text-main);
=======
  background: white;
  color: #b75d51;
>>>>>>> 45c752f6c839c1b8c4df62f8ac348b771e78339e
  cursor: pointer;
}

@media (max-width: 600px) {
  .dashboard-header h1 {
    font-size: 23px;
  }

  .welcome-card {
    padding: 20px;
  }

  .welcome-decoration {
    font-size: 45px;
  }

  .stat-card {
    padding: 13px;
  }

  .activity-section {
    padding: 14px;
  }
}
</style>
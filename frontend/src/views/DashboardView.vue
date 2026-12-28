<script setup lang="ts">
import { ref, onMounted } from "vue";
import api from "../services/api";
import { useMotivationStore } from "../stores/motivation";

interface DashboardData {
  tasks?: {
    total?: number;
    pending?: number;
    completed?: number;
  };
  focus?: {
    sessionsToday?: number;
    totalFocusMinutesToday?: number;
  };
}

interface StatisticsData {
  data?: Array<{
    period?: string;
    date?: string;
    label?: string;
    focusMinutes?: number;
    completedTasks?: number;
  }>;
}

const loading = ref(true);
const errorMessage = ref("");
const motivationStore = useMotivationStore();

const dashboard = ref<DashboardData>({});
const weeklyStatistics = ref<StatisticsData>({});

const today = new Date();
const todayDateParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).formatToParts(today);
const todayDateValues = Object.fromEntries(
  todayDateParts.map((part) => [part.type, part.value]),
);
const todayDateTime = `${todayDateValues.year}-${todayDateValues.month}-${todayDateValues.day}`;
const todayDateLabel = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
}).format(today);

const loadDashboard = async () => {
  try {
    loading.value = true;
    errorMessage.value = "";

    const [dashboardResponse, statisticsResponse] = await Promise.all([
      api.get("/dashboard"),
      api.get("/dashboard/statistics", {
        params: { period: "daily" },
      }),
    ]);

    dashboard.value = dashboardResponse.data;
    weeklyStatistics.value = statisticsResponse.data;
  } catch (error: any) {
    console.error("Dashboard error:", error);
    errorMessage.value =
      error.response?.data?.message || "Gagal mengambil data Dashboard.";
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

const parseActivityDate = (value?: string) => {
  if (!value) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) return null;

  const [, year, month, day] = match;
  return new Date(Number(year), Number(month) - 1, Number(day));
};

const formatActivityDate = (value?: string) => {
  const date = parseActivityDate(value);

  if (!date) return "Tanggal tidak tersedia";

  return date.toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

const formatFullActivityDate = (value?: string) => {
  const date = parseActivityDate(value);

  if (!date) return "Tanggal tidak tersedia";

  return date.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

onMounted(loadDashboard);
</script>

<template>
  <div class="dashboard">
    <header class="dashboard-header">
      <div>
        <p class="eyebrow">YOUR PRODUCTIVITY SPACE</p>
        <h1>Dashboard</h1>
        <p class="subtitle">Track your progress and keep moving forward.</p>
        <time class="today-date" :datetime="todayDateTime">
          {{ todayDateLabel }}
        </time>
      </div>

      <button class="refresh-button" @click="loadDashboard">↻ Refresh</button>
    </header>

    <div v-if="loading" class="message">Loading your dashboard...</div>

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

      <section class="dashboard-motivation" aria-label="Daily Motivation">
        <p>DAILY MOTIVATION</p>
        <blockquote>
          {{
            motivationStore.dailyMotivation?.motivation.quote ||
            "Small steps every day lead to big results."
          }}
        </blockquote>
        <span
          >—
          {{
            motivationStore.dailyMotivation?.motivation.author || "FocusFlow"
          }}</span
        >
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
            <h3>{{ dashboard.focus?.sessionsToday ?? 0 }}</h3>
            <span>Sessions completed today</span>
          </article>

          <article class="stat-card">
            <div class="stat-icon yellow">⌛</div>
            <p>Focus Time</p>
            <h3 class="focus-time">
              {{ formatMinutes(dashboard.focus?.totalFocusMinutesToday) }}
            </h3>
            <span>Focus duration today</span>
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

        <div v-if="!weeklyStatistics.data?.length" class="empty-chart">
          No activity data available yet.
        </div>

        <div v-else class="activity-list">
          <div
            v-for="(item, index) in weeklyStatistics.data"
            :key="item.period ?? item.date ?? index"
            class="activity-row"
          >
            <span
              class="activity-date"
              :title="formatFullActivityDate(item.period ?? item.date)"
            >
              {{ item.label ?? formatActivityDate(item.period ?? item.date) }}
            </span>

            <div class="activity-bar-background">
              <div
                class="activity-bar"
                :style="{
                  width: `${Math.min(
                    ((item.focusMinutes ?? 0) /
                      Math.max(
                        1,
                        ...weeklyStatistics.data!.map(
                          (entry) => entry.focusMinutes ?? 0,
                        ),
                      )) *
                      100,
                    100,
                  )}%`,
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

.dashboard-motivation {
  display: none;
  margin: 18px 0 24px;
  padding: 16px;
  border: 1px solid var(--border-color);
  border-radius: 14px;
  background: var(--bg-card);
}

.dashboard-motivation > p {
  color: var(--text-muted);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.2px;
}

.dashboard-motivation blockquote {
  margin: 9px 0;
  color: var(--text-main);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
}

.dashboard-motivation span {
  color: var(--text-muted);
  font-size: 11px;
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
  color: var(--accent-color);
  margin-bottom: 10px;
}

.dashboard-header h1 {
  font-size: 28px;
  font-weight: 700;
  color: var(--text-main);
}

.subtitle {
  color: var(--text-muted);
  font-size: 12px;
  margin-top: 8px;
}

.today-date {
  display: inline-flex;
  margin-top: 10px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 11px;
  font-weight: 600;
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
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1px;
}

.welcome-card h2 {
  font-size: 21px;
  color: var(--text-main);
  margin: 12px 0 7px;
}

.welcome-card span {
  font-size: 11px;
  color: var(--text-secondary);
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
}

.section-heading span {
  color: var(--text-muted);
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
  background: var(--bg-accent);
  color: var(--accent-color);
}

.green {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.purple {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.yellow {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.stat-card p {
  color: var(--text-secondary);
  font-size: 10px;
}

.stat-card h3 {
  font-size: 25px;
  color: var(--text-main);
  margin: 8px 0;
}

.stat-card span {
  color: var(--text-muted);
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
  background: var(--bg-accent);
  color: var(--accent-color) !important;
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
  grid-template-columns: 90px minmax(40px, 1fr) 50px;
  align-items: center;
  gap: 10px;
}

.activity-date,
.activity-value {
  font-size: 10px;
  color: var(--text-secondary);
}

.activity-row > span:last-child {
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
  background: var(--accent-color);
  border-radius: 20px;
}

.empty-chart,
.message {
  padding: 35px 10px;
  text-align: center;
  color: var(--text-muted);
  font-size: 12px;
}

.error-message {
  background: var(--bg-accent);
  color: var(--text-main);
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
  background: var(--bg-card);
  color: var(--accent-color);
  cursor: pointer;
}

@media (max-width: 600px) {
  .dashboard-motivation {
    display: block;
  }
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

<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch } from "vue";
import { useRoute } from "vue-router";
import { AxiosError } from "axios";
import api from "../services/api";
import { useMusicStore } from "../stores/music";
import { useMotivationStore } from "../stores/motivation";
import GlobalMusicPlayer from "../components/GlobalMusicPlayer.vue";

import {
  prepareTimerSound,
  playTimerTransitionSound,
} from "../utils/timerSound";

type SessionType = "Focus" | "Short Break" | "Long Break";
type SessionStatus = "Running" | "Paused" | "Completed" | "Interrupted";
type Theme = "Light" | "Dark";

interface DailyMotivation {
  quote: string;
  author: string;
}

interface PomodoroSession {
  id: number;
  taskId?: number | null;
  sessionType: SessionType;
  plannedDurationSeconds: number;
  actualDurationSeconds: number;
  startedAt: string;
  totalPausedSeconds: number;
  status: SessionStatus;
  remainingSeconds?: number;
}

const route = useRoute();

const musicStore = useMusicStore();
const motivationStore = useMotivationStore();

const currentMusic = computed(() => musicStore.currentMusic);

const isMusicPlaying = computed(() => musicStore.isPlaying);

const dailyMotivation = ref<DailyMotivation>({
  quote: "Small steps every day lead to big results.",
  author: "FocusFlow",
});

const sidebarProfilePhotoUrl = ref<string | null>(null);
let isLayoutMounted = false;

const releaseSidebarProfilePhotoUrl = () => {
  if (sidebarProfilePhotoUrl.value) {
    URL.revokeObjectURL(sidebarProfilePhotoUrl.value);
    sidebarProfilePhotoUrl.value = null;
  }
};

const loadSidebarProfilePhoto = async () => {
  try {
    const response = await api.get("/users/profile/photo", {
      params: { _: Date.now() },
      responseType: "blob",
    });

    if (!isLayoutMounted) return;

    const nextPhotoUrl = URL.createObjectURL(response.data);
    releaseSidebarProfilePhotoUrl();
    sidebarProfilePhotoUrl.value = nextPhotoUrl;
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 404) {
      releaseSidebarProfilePhotoUrl();
      return;
    }

    console.error("Failed to load sidebar profile photo:", error);
  }
};

// Menerapkan tema ke seluruh aplikasi
const applyTheme = (theme: Theme) => {
  document.documentElement.classList.remove("light-theme", "dark-theme");

  document.documentElement.classList.add(
    theme === "Dark" ? "dark-theme" : "light-theme",
  );
};

// Mengambil tema pengguna dari backend
const loadAppTheme = async () => {
  try {
    const response = await api.get("/settings");

    const theme: Theme = response.data.theme ?? "Light";

    applyTheme(theme);
  } catch (error) {
    console.error("Failed to load application theme:", error);
    applyTheme("Light");
  }
};

const loadTodayMotivation = async () => {
  try {
    const response = await api.get("/motivations/today");
    const motivation = response.data?.motivation;

    if (motivation?.quote) {
      dailyMotivation.value = {
        quote: motivation.quote,
        author: motivation.author || "FocusFlow",
      };
    }
  } catch (error) {
    console.error("Failed to load daily motivation:", error);
  }
};

const isTimerPage = computed(() => {
  return route.path === "/dashboard/timer";
});

const getJakartaDate = () => {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    dateParts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
};

// MINI TIMER
const miniSession = ref<PomodoroSession | null>(null);
const miniRemainingSeconds = ref(0);

const miniSettings = ref({
  timerPreset: "Pomodoro",
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
});

const miniLoading = ref(true);
const miniError = ref(false);

let miniInterval: ReturnType<typeof setInterval> | null = null;
let motivationDateCheckInterval: ReturnType<typeof setInterval> | null = null;
let isCheckingSession = false;
let isTransitioning = false;
let lastFocusTaskId: number | null = null;

const miniIsRunning = computed(() => miniSession.value?.status === "Running");

const miniIsPaused = computed(() => miniSession.value?.status === "Paused");

const miniMode = computed(
  () => miniSession.value?.sessionType ?? "Ready to focus",
);

const miniSessionIcon = computed(() => {
  const sessionType = miniSession.value?.sessionType;

  if (sessionType === "Short Break") {
    return "☕";
  }

  if (sessionType === "Long Break") {
    return "🌿";
  }

  return "🍅";
});

const formatMiniTime = (seconds: number) => {
  const safeSeconds = Math.max(0, seconds);
  const minutes = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

const miniProgress = computed(() => {
  if (!miniSession.value) return 0;

  const total = miniSession.value.plannedDurationSeconds;

  if (!total) return 0;

  return Math.max(
    0,
    Math.min(100, ((total - miniRemainingSeconds.value) / total) * 100),
  );
});

const calculateMiniRemaining = (session: PomodoroSession) => {
  const planned = session.plannedDurationSeconds;

  if (session.status === "Paused") {
    if (
      typeof session.remainingSeconds === "number" &&
      Number.isFinite(session.remainingSeconds)
    ) {
      miniRemainingSeconds.value = Math.max(0, session.remainingSeconds);
      return;
    }

    miniRemainingSeconds.value = Math.max(
      0,
      planned - (session.actualDurationSeconds ?? 0),
    );

    return;
  }

  const startTime = new Date(session.startedAt).getTime();
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const paused = session.totalPausedSeconds ?? 0;

  miniRemainingSeconds.value = Math.max(0, planned - elapsed + paused);
};

const stopMiniPolling = () => {
  if (miniInterval) {
    clearInterval(miniInterval);
    miniInterval = null;
  }
};

const getSessionFromResponse = (data: any): PomodoroSession | null => {
  const session = data?.session ?? data;
  if (!session || typeof session !== "object" || !session.id) return null;

  return typeof data?.remainingSeconds === "number"
    ? { ...session, remainingSeconds: data.remainingSeconds }
    : session;
};

// Memulai sesi berikutnya setelah sesi sebelumnya selesai
const startNextMiniSession = async (
  completed: PomodoroSession,
  nextBreakType?: SessionType | null,
) => {
  if (isTransitioning) return;

  isTransitioning = true;

  try {
    if (completed.sessionType === "Focus") {
      lastFocusTaskId = completed.taskId ?? null;
    }

    const nextType: SessionType =
      completed.sessionType === "Focus"
        ? nextBreakType === "Long Break"
          ? "Long Break"
          : "Short Break"
        : "Focus";

    const payload: {
      sessionType: SessionType;
      taskId?: number;
    } = {
      sessionType: nextType,
    };

    // Menghubungkan Focus berikutnya dengan task sebelumnya
    if (nextType === "Focus" && lastFocusTaskId !== null) {
      payload.taskId = lastFocusTaskId;
    }

    const response = await api.post("/pomodoro/sessions/start", payload);

    const nextSession = getSessionFromResponse(response.data);

    if (!nextSession) {
      throw new Error("Next session was not returned by server.");
    }

    miniSession.value = nextSession;
    calculateMiniRemaining(nextSession);

    // Bel berbunyi setelah sesi baru berhasil dimulai
    void playTimerTransitionSound();

    if (nextType === "Focus") {
      lastFocusTaskId = nextSession.taskId ?? null;
    }

    if (nextType === "Focus" && completed.sessionType === "Long Break") {
      lastFocusTaskId = null;
    }
  } catch (error) {
    console.error("Mini timer transition error:", error);
    miniError.value = true;
    miniSession.value = null;
    miniRemainingSeconds.value = 0;
  } finally {
    isTransitioning = false;
  }
};

// Mengambil sesi aktif dari backend
const loadMiniSession = async () => {
  if (isCheckingSession || isTransitioning || isTimerPage.value) {
    return;
  }

  isCheckingSession = true;

  try {
    const response = await api.get("/pomodoro/active");
    const data = response.data;

    const session = getSessionFromResponse(data);

    if (session?.status === "Completed") {
      await startNextMiniSession(session, data.nextBreakType);

      return;
    }

    if (
      session &&
      (session.status === "Running" || session.status === "Paused")
    ) {
      miniSession.value = session;

      if (session.sessionType === "Focus") {
        lastFocusTaskId = session.taskId ?? null;
      }

      calculateMiniRemaining(session);
    } else {
      miniSession.value = null;
      miniRemainingSeconds.value = 0;
    }

    miniError.value = false;
  } catch (error) {
    console.error("Mini timer loading error:", error);
    miniError.value = true;
  } finally {
    miniLoading.value = false;
    isCheckingSession = false;
  }
};

// Memperbarui hitung mundur setiap detik
const tickMiniTimer = async () => {
  if (!miniSession.value || isTransitioning) return;

  if (miniSession.value.status === "Paused") {
    calculateMiniRemaining(miniSession.value);
    return;
  }

  calculateMiniRemaining(miniSession.value);

  if (miniRemainingSeconds.value <= 0) {
    await loadMiniSession();
  }
};

const startMiniPolling = () => {
  stopMiniPolling();

  if (isTimerPage.value) return;

  miniInterval = setInterval(() => {
    void tickMiniTimer();
  }, 1000);
};

// Mengambil pengaturan preset
const loadMiniSettings = async () => {
  try {
    const response = await api.get("/pomodoro/settings");
    const data = response.data.settings ?? response.data;

    miniSettings.value = {
      timerPreset: data.timerPreset ?? "Pomodoro",
      focusDuration: data.focusDuration ?? 25,
      shortBreakDuration: data.shortBreakDuration ?? 5,
      longBreakDuration: data.longBreakDuration ?? 15,
    };
  } catch (error) {
    console.error("Mini settings loading error:", error);
  }
};

// Mengikuti perpindahan halaman
watch(isTimerPage, async (timerPage) => {
  if (timerPage) {
    stopMiniPolling();
  } else {
    // Muat ulang preset terbaru dari backend
    await loadMiniSettings();

    // Muat ulang sesi timer yang sedang berjalan
    await loadMiniSession();

    startMiniPolling();
  }
});

// Membuka izin audio setelah pengguna berinteraksi dengan halaman
const unlockTimerSound = () => {
  void prepareTimerSound();

  window.removeEventListener("pointerdown", unlockTimerSound);
  window.removeEventListener("keydown", unlockTimerSound);
};

onMounted(async () => {
  isLayoutMounted = true;
  window.addEventListener("profile-photo-updated", loadSidebarProfilePhoto);
  void loadSidebarProfilePhoto();
  void loadTodayMotivation();

  applyTheme("Light");
  await loadAppTheme();

  void motivationStore.loadDailyMotivation();
  motivationDateCheckInterval = setInterval(() => {
    if (motivationStore.dailyMotivation?.date !== getJakartaDate()) {
      void motivationStore.loadDailyMotivation();
    }
  }, 60_000);

  window.addEventListener("pointerdown", unlockTimerSound);
  window.addEventListener("keydown", unlockTimerSound);

  await loadMiniSettings();

  if (!isTimerPage.value) {
    await loadMiniSession();
    startMiniPolling();
  }
});

onUnmounted(() => {
  isLayoutMounted = false;
  window.removeEventListener("profile-photo-updated", loadSidebarProfilePhoto);
  releaseSidebarProfilePhotoUrl();

  window.removeEventListener("pointerdown", unlockTimerSound);
  window.removeEventListener("keydown", unlockTimerSound);

  stopMiniPolling();

  if (motivationDateCheckInterval) {
    clearInterval(motivationDateCheckInterval);
    motivationDateCheckInterval = null;
  }
});
</script>

<template>
  <div class="app-layout" :class="{ 'timer-page': isTimerPage }">
    <!-- SIDEBAR -->
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-icon">🍅</div>
        <div>
          <h2>FocusFlow</h2>
          <p>Stay focused, stay productive</p>
        </div>
      </div>

      <div class="nav-section">
        <p class="nav-label">MENU</p>

        <RouterLink
          to="/dashboard"
          class="nav-item"
          active-class="dashboard-parent-active"
          exact-active-class="router-link-active"
        >
          <span>⌂</span>
          Dashboard
        </RouterLink>

        <RouterLink to="/dashboard/tasks" class="nav-item">
          <span>☷</span>
          Tasks
        </RouterLink>

        <RouterLink to="/dashboard/timer" class="nav-item">
          <span>◷</span>
          Timer
        </RouterLink>

        <RouterLink to="/dashboard/music" class="nav-item">
          <span>♫</span>
          Music
        </RouterLink>
      </div>

      <div class="sidebar-bottom">
        <RouterLink to="/dashboard/settings" class="nav-item">
          <span>⚙</span>
          Settings
        </RouterLink>

        <RouterLink to="/dashboard/profile" class="nav-item profile-nav-item">
          <img
            v-if="sidebarProfilePhotoUrl"
            class="profile-nav-avatar"
            :src="sidebarProfilePhotoUrl"
            alt=""
          />
          <span v-else>◎</span>
          Profile
        </RouterLink>
      </div>
    </aside>

    <main class="workspace">
      <RouterView />
    </main>

    <aside v-if="!isTimerPage" class="pomodoro-panel">
      <div class="panel-heading">
        <span>FOCUS TIMER</span>

        <span
          class="status-dot"
          :class="{
            paused: miniIsPaused,
            inactive: !miniSession,
          }"
        ></span>
      </div>

      <div class="strawberry-mascot">{{ miniSessionIcon }}</div>

      <p class="timer-mode">{{ miniMode }}</p>

      <h1 class="timer-display">
        {{ formatMiniTime(miniRemainingSeconds) }}
      </h1>

      <p class="timer-caption">
        {{
          miniLoading
            ? "Loading timer..."
            : miniError
              ? "Unable to synchronize timer"
              : miniIsRunning
                ? "Stay focused. You are doing great!"
                : miniIsPaused
                  ? "Your session is paused."
                  : "Ready to make progress?"
        }}
      </p>

      <div class="timer-progress">
        <div
          class="timer-progress-fill"
          :style="{ width: `${miniProgress}%` }"
        ></div>
      </div>

      <div class="timer-preset">
        <p>Current Preset</p>

        <strong>{{ miniSettings.timerPreset }}</strong>

        <span>
          {{ miniSettings.focusDuration }} min focus ·
          {{ miniSettings.shortBreakDuration }} min break
        </span>
      </div>

      <p class="mini-timer-note">
        {{
          miniIsRunning
            ? "Session in progress"
            : miniIsPaused
              ? "Waiting to resume"
              : "Start a session from Timer"
        }}
      </p>
    </aside>

    <!-- PANEL KANAN: MOTIVASI DAN MUSIK -->
    <!-- Tetap tampil pada halaman Timer maupun halaman lain -->
    <aside class="right-panel">
      <section class="motivation-card">
        <div class="card-icon">✦</div>
        <p class="card-label">DAILY MOTIVATION</p>
        <h3>{{ dailyMotivation.quote }}</h3>
        <p class="quote-author">— {{ dailyMotivation.author }}</p>
      </section>

      <!-- Kartu Musik -->
      <GlobalMusicPlayer />
    </aside>
  </div>
</template>

<style scoped>
.app-layout {
  min-height: 100vh;
  display: grid;
  grid-template-columns: 220px minmax(280px, 1fr) 300px 250px;
  background: var(--bg-main);
  color: var(--text-main);
  font-family: "Inter", sans-serif;
}

/* HALAMAN TIMER: TANPA PANEL TIMER KEDUA */
.app-layout.timer-page {
  grid-template-columns: 220px minmax(280px, 1fr) 250px;
}

/* SIDEBAR */
.sidebar {
  background: var(--bg-card);
  border-right: 1px solid var(--border-color);
  padding: 28px 18px;
  display: flex;
  flex-direction: column;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 55px;
}

.brand-icon {
  font-size: 32px;
}

.brand h2 {
  font-size: 19px;
  font-weight: 700;
}

.brand p {
  color: var(--text-muted);
  font-size: 10px;
  margin-top: 4px;
}

.nav-label,
.card-label,
.panel-heading {
  font-size: 10px;
  letter-spacing: 1.5px;
  font-weight: 700;
  color: var(--text-muted);
}

.nav-label {
  margin: 0 0 15px 10px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 13px 12px;
  margin-bottom: 7px;
  border-radius: 10px;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}

.nav-item span {
  font-size: 18px;
}

.profile-nav-avatar {
  width: 26px;
  height: 26px;
  flex: 0 0 26px;
  border-radius: 50%;
  object-fit: cover;
}

.profile-nav-item {
  padding-top: 14px;
  padding-bottom: 14px;
  font-size: 14px;
}

.nav-item.router-link-active {
  background: var(--bg-accent);
  color: var(--accent-color);
  font-weight: 600;
}

a {
  text-decoration: none;
}

.sidebar-bottom {
  margin-top: auto;
}

/* WORKSPACE */
.workspace {
  min-width: 0;
  padding: 35px 28px;
}

/* POMODORO PANEL KEDUA */
.pomodoro-panel {
  background: var(--bg-card);
  border-left: 1px solid var(--border-color);
  border-right: 1px solid var(--border-color);
  padding: 30px 22px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.panel-heading {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.status-dot {
  width: 8px;
  height: 8px;
  background: #a5c9a5;
  border-radius: 50%;
}

.status-dot.paused {
  background: #e9b76f;
}

.status-dot.inactive {
  background: var(--text-muted);
}

.mini-timer-note {
  margin-top: 25px;
  color: var(--text-muted);
  font-size: 10px;
}

.strawberry-mascot {
  font-size: 75px;
  margin-top: 65px;
  margin-bottom: 22px;
}

.timer-mode {
  font-size: 13px;
  color: var(--text-muted);
}

.timer-display {
  font-size: 55px;
  font-weight: 600;
  letter-spacing: 2px;
  margin: 12px 0;
}

.timer-caption {
  font-size: 11px;
  color: var(--text-muted);
}

.timer-progress {
  width: 90%;
  height: 5px;
  background: var(--border-color);
  border-radius: 10px;
  margin-top: 35px;
  overflow: hidden;
}

.timer-progress-fill {
  width: 65%;
  height: 100%;
  background: var(--accent-color);
  border-radius: 10px;
}

.timer-actions {
  display: flex;
  gap: 15px;
  margin-top: 30px;
}

.timer-button {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  background: var(--accent-color);
  color: white;
  border-radius: 50%;
  font-size: 16px;
}

.timer-button.secondary {
  background: var(--bg-soft);
  color: var(--accent-color);
}

.timer-preset {
  width: 100%;
  margin-top: 55px;
  padding: 17px;
  background: var(--bg-soft);
  border-radius: 12px;
  text-align: left;
}

.timer-preset p,
.timer-preset span {
  display: block;
  color: var(--text-muted);
  font-size: 10px;
}

.timer-preset strong {
  display: block;
  font-size: 13px;
  margin: 8px 0;
}

/* RIGHT PANEL */
.right-panel {
  padding: 30px 17px;
  background: var(--bg-main);
}

.motivation-card,
.music-card {
  background: var(--bg-card);
  padding: 20px 16px;
  border: 1px solid var(--border-color);
  border-radius: 15px;
  margin-bottom: 20px;
}

.card-icon {
  color: var(--accent-color);
  font-size: 23px;
  margin-bottom: 15px;
}

.motivation-card h3 {
  font-size: 16px;
  line-height: 1.6;
  margin-top: 18px;
  font-weight: 600;
}

.quote-author {
  color: var(--text-muted);
  font-size: 11px;
  margin-top: 15px;
}

.motivation-status {
  color: var(--text-muted);
  font-size: 11px;
  margin-top: 18px;
}

.motivation-retry {
  margin-top: 12px;
  padding: 6px 10px;
  border: 1px solid var(--border-color);
  border-radius: 7px;
  background: var(--bg-card);
  color: var(--text-secondary);
  cursor: pointer;
  font-size: 11px;
}

.album-art {
  height: 145px;
  margin: 20px 0 15px;
  border-radius: 12px;
  background: var(--bg-soft);
  display: grid;
  place-items: center;
  overflow: hidden;
  font-size: 45px;
  color: var(--accent-color);
}

.album-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.now-playing-title {
  font-size: 14px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.music-artist {
  color: var(--text-muted);
  font-size: 10px;
  margin-top: 5px;
  overflow-wrap: anywhere;
}

.music-source {
  display: inline-block;
  margin-top: 12px;
  padding: 5px 9px;
  border-radius: 6px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 9px;
  font-weight: 600;
}

.music-status {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin-top: 18px;
  color: var(--text-secondary);
  font-size: 10px;
}

.status-indicator {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-muted);
}

.status-indicator.playing {
  background: #78a17b;
}

.music-card h3 {
  font-size: 14px;
}

.music-progress {
  height: 4px;
  background: var(--border-color);
  border-radius: 10px;
  margin-top: 22px;
}

.music-progress div {
  width: 35%;
  height: 100%;
  background: var(--accent-color);
  border-radius: 10px;
}

.music-time {
  display: flex;
  justify-content: space-between;
  color: var(--text-muted);
  font-size: 9px;
  margin-top: 7px;
}

.music-controls {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 25px;
  margin-top: 18px;
  color: var(--text-secondary);
}

.play-button {
  width: 35px;
  height: 35px;
  border-radius: 50%;
  background: var(--accent-color);
  color: white;
  display: grid;
  place-items: center;
}

/* RESPONSIVE */
@media (max-width: 1200px) {
  .app-layout {
    grid-template-columns: 190px minmax(250px, 1fr) 280px;
  }

  .app-layout:not(.timer-page) .right-panel {
    display: none;
  }

  .app-layout.timer-page {
    grid-template-columns: 190px minmax(250px, 1fr) 230px;
  }

  .app-layout.timer-page .pomodoro-panel {
    display: none;
  }
}

@media (max-width: 850px) {
  .app-layout {
    grid-template-columns: 75px minmax(0, 1fr);
  }

  .sidebar {
    padding: 25px 10px;
  }

  .brand {
    justify-content: center;
  }

  .brand > div:last-child,
  .nav-label {
    display: none;
  }

  .nav-item {
    justify-content: center;
    padding: 14px 5px;
    font-size: 0;
  }

  .nav-item span {
    font-size: 20px;
  }

  .pomodoro-panel {
    display: none;
  }

  .workspace {
    padding: 25px 18px;
  }

  /* Motivasi dan musik tetap terlihat di halaman Timer */
  .app-layout.timer-page {
    grid-template-columns: 75px minmax(0, 1fr);
  }

  .app-layout.timer-page .right-panel {
    grid-column: 2;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    padding: 15px;
  }

  .app-layout.timer-page .motivation-card,
  .app-layout.timer-page .music-card {
    margin-bottom: 0;
    min-width: 0;
  }
}
</style>

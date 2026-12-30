<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch } from "vue";
import { useRoute } from "vue-router";
import { AxiosError } from "axios";
import api from "../services/api";
import { useMusicStore } from "../stores/music";
import { useMotivationStore } from "../stores/motivation";
import GlobalMusicPlayer from "../components/GlobalMusicPlayer.vue";
import ConfirmationDialog from "../components/ConfirmationDialog.vue";
import { useAuthStore } from "../stores/auth";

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
  continuationTaskId?: number | null;
  remainingSeconds?: number;
}

const route = useRoute();

const musicStore = useMusicStore();
const motivationStore = useMotivationStore();

const currentMusic = computed(() => musicStore.currentMusic);

const isMusicPlaying = computed(() => musicStore.isPlaying);

const dailyMotivation = ref<DailyMotivation>({
  quote: "Small steps every day lead to big results.",
  author: "VeloTask",
});
const authStore = useAuthStore();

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
    console.error("Failed to load app theme:", error);
    applyTheme("Light");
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
const miniLinkedTaskName = ref<string | null>(null);
const miniSelectedTaskId = ref<number | null>(null);
const miniSelectedTaskName = ref<string | null>(null);
const miniTaskLoading = ref(false);
const miniTaskError = ref(false);

const miniSettings = ref({
  timerPreset: "Pomodoro",
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
});

const miniLoading = ref(true);
const miniError = ref(false);
const completionToast = ref("");

let miniInterval: ReturnType<typeof setInterval> | null = null;
let completionToastTimeout: ReturnType<typeof setTimeout> | null = null;
let motivationDateCheckInterval: ReturnType<typeof setInterval> | null = null;
let isCheckingSession = false;
let isTransitioning = false;

const miniIsRunning = computed(() => miniSession.value?.status === "Running");

const miniIsPaused = computed(() => miniSession.value?.status === "Paused");

const syncMiniMusicWithTimer = (running: boolean) => {
  if (musicStore.syncWithTimer && musicStore.currentMusic) {
    musicStore.setPlayingStatus(running);
  }
};

watch(
  () => musicStore.syncWithTimer,
  (enabled) => {
    if (enabled && miniSession.value) {
      syncMiniMusicWithTimer(miniSession.value.status === "Running");
    }
  },
);

const miniTaskId = computed(() =>
  miniSession.value?.sessionType === "Focus"
    ? (miniSession.value.taskId ?? miniSelectedTaskId.value)
    : null,
);

const miniTaskLabel = computed(() => {
  if (miniTaskId.value === null) return null;
  if (miniTaskLoading.value) return "Loading task...";
  if (miniTaskError.value) return "Unable to load linked task.";
  return miniLinkedTaskName.value;
});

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

const showCompletionToast = (sessionType: SessionType) => {
  if (completionToastTimeout) {
    clearTimeout(completionToastTimeout);
  }

  completionToast.value =
    sessionType === "Focus"
      ? "Sesi fokus selesai! Waktunya istirahat."
      : "Waktu istirahat selesai! Saatnya kembali fokus.";

  completionToastTimeout = setTimeout(() => {
    completionToast.value = "";
    completionToastTimeout = null;
  }, 5_000);
};

const handlePomodoroSessionCompleted = (event: Event) => {
  if (!(event instanceof CustomEvent)) return;

  const sessionType = event.detail;
  if (
    sessionType !== "Focus" &&
    sessionType !== "Short Break" &&
    sessionType !== "Long Break"
  ) {
    return;
  }

  showCompletionToast(sessionType);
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

const handlePomodoroTaskLinked = (event: Event) => {
  if (!(event instanceof CustomEvent)) return;

  const detail: unknown = event.detail;
  if (!detail || typeof detail !== "object") return;

  const taskId = (detail as Record<string, unknown>).taskId;
  const taskName = (detail as Record<string, unknown>).taskName;
  if (
    (taskId !== null && typeof taskId !== "number") ||
    (taskName !== null && typeof taskName !== "string")
  ) {
    return;
  }

  miniSelectedTaskId.value = taskId;
  miniSelectedTaskName.value =
    typeof taskName === "string" && taskName.trim() ? taskName : null;
};

watch(
  miniTaskId,
  async (taskId, _previousTaskId, onCleanup) => {
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
    });

    miniLinkedTaskName.value = null;
    miniTaskError.value = false;
    miniTaskLoading.value = taskId !== null;

    if (taskId === null) return;

    if (miniSelectedTaskId.value === taskId && miniSelectedTaskName.value) {
      miniLinkedTaskName.value = miniSelectedTaskName.value;
      miniTaskLoading.value = false;
      return;
    }

    try {
      const response = await api.get(`/tasks/${taskId}`);
      const title = response.data?.title;

      if (typeof title !== "string" || !title.trim()) {
        throw new Error("The linked task title was not returned.");
      }

      if (!cancelled) {
        miniLinkedTaskName.value = title;
      }
    } catch (error) {
      if (cancelled) return;

      console.error("Mini timer task loading error:", error);
      miniTaskError.value = true;
    } finally {
      if (!cancelled) {
        miniTaskLoading.value = false;
      }
    }
  },
  { immediate: true },
);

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
  showCompletionToast(completed.sessionType);

  try {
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
    if (nextType === "Focus" && completed.continuationTaskId != null) {
      payload.taskId = completed.continuationTaskId;
    }

    const response = await api.post("/pomodoro/sessions/start", payload);

    const nextSession = getSessionFromResponse(response.data);

    if (!nextSession) {
      throw new Error("Next session was not returned by server.");
    }

    miniSession.value = nextSession;
    calculateMiniRemaining(nextSession);
    syncMiniMusicWithTimer(nextSession.status === "Running");

    // Bel berbunyi setelah sesi baru berhasil dimulai
    void playTimerTransitionSound();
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
      session.continuationTaskId = data.continuationTaskId ?? null;
      await startNextMiniSession(session, data.nextBreakType);

      return;
    }

    if (
      session &&
      (session.status === "Running" || session.status === "Paused")
    ) {
      miniSession.value = session;
      syncMiniMusicWithTimer(session.status === "Running");

      calculateMiniRemaining(session);
    } else {
      miniSession.value = null;
      miniRemainingSeconds.value = 0;
      miniSelectedTaskId.value = null;
      miniSelectedTaskName.value = null;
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
  window.addEventListener("pomodoro-task-linked", handlePomodoroTaskLinked);
  window.addEventListener(
    "pomodoro-session-completed",
    handlePomodoroSessionCompleted,
  );
  void loadSidebarProfilePhoto();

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
  if (motivationDateCheckInterval) {
    clearInterval(motivationDateCheckInterval);
    motivationDateCheckInterval = null;
  }
  window.removeEventListener("profile-photo-updated", loadSidebarProfilePhoto);
  window.removeEventListener("pomodoro-task-linked", handlePomodoroTaskLinked);
  window.removeEventListener(
    "pomodoro-session-completed",
    handlePomodoroSessionCompleted,
  );
  releaseSidebarProfilePhotoUrl();

  window.removeEventListener("pointerdown", unlockTimerSound);
  window.removeEventListener("keydown", unlockTimerSound);

  stopMiniPolling();
  if (completionToastTimeout) {
    clearTimeout(completionToastTimeout);
  }
});
</script>

<template>
  <div
    class="app-layout"
    :class="{
      'timer-page': isTimerPage,
      'admin-workspace': authStore.user?.role === 'Admin',
    }"
  >
    <div
      v-if="completionToast"
      class="completion-toast"
      role="status"
      aria-live="polite"
    >
      {{ completionToast }}
    </div>

    <!-- SIDEBAR -->
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-icon">🍅</div>
        <div>
          <h2>VeloTask</h2>
          <p>Stay focused, stay productive</p>
        </div>
      </div>

      <div class="nav-section">
        <p class="nav-label">MENU</p>

        <RouterLink
          v-if="authStore.user?.role === 'Member'"
          to="/dashboard"
          class="nav-item"
          active-class="dashboard-parent-active"
          exact-active-class="router-link-active"
        >
          <span>⌂</span>
          Dashboard
        </RouterLink>

        <RouterLink
          v-if="authStore.user?.role === 'Member'"
          to="/dashboard/tasks"
          class="nav-item"
        >
          <span>☷</span>
          Tasks
        </RouterLink>

        <RouterLink
          v-if="authStore.user?.role === 'Supervisor'"
          to="/dashboard/team-tasks"
          class="nav-item"
        >
          <span>☷</span>
          Team Tasks
        </RouterLink>

        <RouterLink
          v-if="authStore.user?.role === 'Supervisor'"
          to="/dashboard/personal-tasks"
          class="nav-item"
        >
          <span>✓</span>
          Personal Tasks
        </RouterLink>

        <RouterLink
          v-if="authStore.user?.role === 'Admin'"
          to="/dashboard/analytics"
          class="nav-item"
        >
          <span>▥</span>
          Statistics
        </RouterLink>

        <RouterLink
          v-if="authStore.user?.role === 'Admin'"
          to="/dashboard/teams"
          class="nav-item"
        >
          <span>♙</span>
          Teams
        </RouterLink>

        <RouterLink
          v-if="authStore.user?.role === 'Admin'"
          to="/dashboard/users"
          class="nav-item"
        >
          <span>◎</span>
          Users
        </RouterLink>

        <RouterLink
          v-if="authStore.user?.role === 'Admin'"
          to="/dashboard/music-management"
          class="nav-item"
        >
          <span>♫</span>
          Music
        </RouterLink>

        <RouterLink
          v-if="authStore.user?.role !== 'Admin'"
          to="/dashboard/timer"
          class="nav-item"
        >
          <span>◷</span>
          Timer
        </RouterLink>

        <RouterLink
          v-if="authStore.user?.role !== 'Admin'"
          to="/dashboard/music"
          class="nav-item"
        >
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

    <nav class="mobile-nav" aria-label="Main navigation">
      <RouterLink
        v-if="authStore.user?.role === 'Member'"
        to="/dashboard"
        class="mobile-nav-item"
        exact-active-class="router-link-active"
        ><span>⌂</span><small>Home</small></RouterLink
      >
      <RouterLink
        v-else-if="authStore.user?.role === 'Supervisor'"
        to="/dashboard/team-tasks"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>☷</span><small>Tasks</small></RouterLink
      >
      <RouterLink
        v-else
        to="/dashboard/users"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>◉</span><small>Home</small></RouterLink
      >
      <RouterLink
        v-if="authStore.user?.role === 'Admin'"
        to="/dashboard/analytics"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>▥</span><small>Stats</small></RouterLink
      >
      <RouterLink
        v-if="authStore.user?.role === 'Admin'"
        to="/dashboard/teams"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>♙</span><small>Teams</small></RouterLink
      >
      <RouterLink
        v-if="authStore.user?.role === 'Admin'"
        to="/dashboard/music-management"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>♫</span><small>Music</small></RouterLink
      >
      <RouterLink
        v-if="authStore.user?.role === 'Member'"
        to="/dashboard/tasks"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>☷</span><small>Tasks</small></RouterLink
      >
      <RouterLink
        v-if="authStore.user?.role === 'Supervisor'"
        to="/dashboard/personal-tasks"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>✓</span><small>Personal</small></RouterLink
      >
      <RouterLink
        v-if="authStore.user?.role !== 'Admin'"
        to="/dashboard/timer"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>◷</span><small>Timer</small></RouterLink
      >
      <RouterLink
        v-if="authStore.user?.role !== 'Admin'"
        to="/dashboard/music"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>♫</span><small>Music</small></RouterLink
      >
      <RouterLink
        to="/dashboard/settings"
        class="mobile-nav-item"
        active-class="router-link-active"
        ><span>⚙</span><small>Settings</small></RouterLink
      >
      <RouterLink
        to="/dashboard/profile"
        class="mobile-nav-item"
        active-class="router-link-active"
      >
        <img
          v-if="sidebarProfilePhotoUrl"
          class="mobile-profile-avatar"
          :src="sidebarProfilePhotoUrl"
          alt=""
        />
        <span v-else>◎</span>
        <small>Profile</small>
      </RouterLink>
    </nav>

    <main class="workspace">
      <RouterView />
    </main>

    <aside
      v-if="!isTimerPage && authStore.user?.role !== 'Admin'"
      class="pomodoro-panel"
    >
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
      <p v-if="miniTaskLabel" class="mini-linked-task">
        Task: {{ miniTaskLabel }}
      </p>
    </aside>

    <!-- PANEL KANAN: MOTIVASI DAN MUSIK -->
    <!-- Tetap tampil pada halaman Timer maupun halaman lain -->
    <aside class="right-panel">
      <section class="motivation-card">
        <div class="card-icon">✦</div>
        <p class="card-label">DAILY MOTIVATION</p>
        <h3>
          {{
            motivationStore.dailyMotivation?.motivation.quote ||
            "Small steps every day lead to big results."
          }}
        </h3>
        <p class="quote-author">
          —
          {{
            motivationStore.dailyMotivation?.motivation.author || "VeloTask"
          }}
        </p>
      </section>

      <!-- Kartu Musik -->
      <GlobalMusicPlayer />
    </aside>
    <ConfirmationDialog />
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

.mobile-nav {
  display: none;
}

/* HALAMAN TIMER: TANPA PANEL TIMER KEDUA */
.app-layout.timer-page {
  grid-template-columns: 220px minmax(280px, 1fr) 250px;
}

.app-layout.admin-workspace {
  grid-template-columns: 220px minmax(280px, 1fr) 250px;
}

/* SIDEBAR */
.sidebar {
  position: sticky;
  top: 0;
  align-self: start;
  height: 100vh;
  overflow-y: auto;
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
  color: var(--accent-hover);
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

.completion-toast {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 1200;
  max-width: min(360px, calc(100vw - 32px));
  padding: 14px 18px;
  border: 1px solid var(--border-color);
  border-left: 4px solid var(--accent-hover);
  border-radius: 12px;
  background: var(--bg-card);
  color: var(--text-main);
  box-shadow: 0 8px 24px var(--shadow-color);
  font-size: 12px;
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
  background: var(--success-color);
  border-radius: 50%;
}

.status-dot.paused {
  background: var(--warning-color);
}

.status-dot.inactive {
  background: var(--text-muted);
}

.mini-timer-note {
  margin-top: 25px;
  color: var(--text-muted);
  font-size: 10px;
}

.mini-linked-task {
  margin-top: 8px;
  color: var(--text-main);
  font-size: 11px;
  font-weight: 600;
  overflow-wrap: anywhere;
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
  color: var(--accent-contrast);
  border-radius: 50%;
  font-size: 16px;
}

.timer-button.secondary {
  background: var(--bg-soft);
  color: var(--text-main);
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
  color: var(--accent-hover);
}

.album-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.now-playing-title {
  line-height: 1.5;
  overflow-wrap: anywhere;
  font-size: 14px;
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
  background: var(--accent-color);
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
  color: var(--accent-contrast);
  display: grid;
  place-items: center;
}

/* RESPONSIVE */
@media (min-width: 1025px) and (max-width: 1200px) {
  .app-layout {
    grid-template-columns: 190px minmax(250px, 1fr) 280px 230px;
  }
  .app-layout.timer-page {
    grid-template-columns: 190px minmax(250px, 1fr) 230px;
  }
  .app-layout.admin-workspace {
    grid-template-columns: 190px minmax(250px, 1fr) 230px;
  }
}

@media (min-width: 601px) and (max-width: 1024px) {
  .app-layout,
  .app-layout.timer-page,
  .app-layout.admin-workspace {
    grid-template-columns: 190px minmax(0, 1fr);
  }
  .sidebar {
    padding: 22px 12px;
  }
  .workspace {
    grid-column: 2;
    padding: 26px 22px;
  }
  .pomodoro-panel {
    grid-column: 2;
    padding: 24px;
  }
  .strawberry-mascot {
    margin-top: 18px;
  }
  .timer-preset {
    margin-top: 22px;
  }
  .right-panel {
    grid-column: 2;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 14px;
    padding: 16px 22px 24px;
  }
  .right-panel:has(.global-music-card) {
    min-width: 0;
  }
  .motivation-card {
    margin: 0;
  }
  .global-music-card {
    min-width: 0;
  }
  .app-layout.admin-workspace .right-panel {
    display: none;
  }
}

@media (max-width: 850px) and (min-width: 601px) {
  .app-layout,
  .app-layout.timer-page,
  .app-layout.admin-workspace {
    grid-template-columns: 72px minmax(0, 1fr);
  }
  .sidebar {
    padding: 20px 8px;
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
    padding: 13px 5px;
    font-size: 0;
  }
  .nav-item span {
    font-size: 20px;
  }
  .right-panel {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 600px) {
  .app-layout,
  .app-layout.timer-page,
  .app-layout.admin-workspace {
    display: block;
    min-height: 100vh;
    padding-bottom: calc(148px + env(safe-area-inset-bottom));
  }
  .sidebar {
    display: none;
  }
  .workspace {
    min-width: 0;
    padding: 22px 16px 28px;
  }
  .pomodoro-panel {
    display: none;
  }
  .right-panel {
    display: contents;
  }
  .motivation-card {
    display: none;
  }
  .mobile-nav {
    position: fixed;
    z-index: 1100;
    right: 0;
    bottom: 0;
    left: 0;
    display: flex;
    justify-content: space-around;
    padding: 7px 5px calc(7px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--border-color);
    background: var(--bg-card);
  }
  .mobile-nav-item {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    padding: 4px 2px;
    border-radius: 10px;
    color: var(--text-secondary);
    text-decoration: none;
  }
  .mobile-nav-item span {
    font-size: 19px;
    line-height: 1;
  }
  .mobile-profile-avatar {
    width: 19px;
    height: 19px;
    border-radius: 50%;
    object-fit: cover;
  }
  .mobile-nav-item small {
    font-size: 9px;
  }
  .mobile-nav-item.router-link-active {
    background: var(--bg-accent);
    color: var(--accent-hover);
  }
  .completion-toast {
    top: 12px;
    right: 12px;
    left: 12px;
    max-width: none;
  }
}
</style>


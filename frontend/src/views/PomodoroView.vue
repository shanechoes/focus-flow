<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import api from "../services/api";
import { useMusicStore } from "../stores/music";

import {
  prepareTimerSound,
  playTimerTransitionSound,
} from "../utils/timerSound";

type SessionType = "Focus" | "Short Break" | "Long Break";
type SessionStatus = "Running" | "Paused" | "Completed" | "Interrupted";
type PresetName = "Pomodoro" | "Reading" | "Sprint" | "Custom";

interface Task {
  id: number;
  title: string;
  status: string;
}

interface PomodoroSession {
  id: number;
  taskId?: number | null;
  sessionType: SessionType;
  plannedDurationSeconds: number;
  actualDurationSeconds: number;
  startedAt: string;
  endedAt?: string | null;
  pausedAt?: string | null;
  totalPausedSeconds: number;
  status: SessionStatus;
  continuationTaskId?: number | null;
  remainingSeconds?: number;
}

interface TimerSettings {
  timerPreset: string;
  focusDuration: number;
  shortBreakDuration: number;
  longBreakDuration: number;
  sessionsBeforeLongBreak: number;
}

const presets: Array<{
  name: PresetName;
  icon: string;
  focus: number;
  shortBreak: number;
  longBreak: number;
  sessionsBeforeLongBreak: number;
}> = [
  {
    name: "Pomodoro",
    icon: "🍅",
    focus: 25,
    shortBreak: 5,
    longBreak: 15,
    sessionsBeforeLongBreak: 4,
  },
  {
    name: "Reading",
    icon: "📖",
    focus: 60,
    shortBreak: 5,
    longBreak: 20,
    sessionsBeforeLongBreak: 3,
  },
  {
    name: "Sprint",
    icon: "⚡",
    focus: 15,
    shortBreak: 3,
    longBreak: 10,
    sessionsBeforeLongBreak: 4,
  },
];

const tasks = ref<Task[]>([]);
const settings = ref<TimerSettings>({
  timerPreset: "Pomodoro",
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  sessionsBeforeLongBreak: 4,
});

const activeSession = ref<PomodoroSession | null>(null);
const selectedTaskId = ref<number | null>(null);
const selectedMode = ref<SessionType>("Focus");
const musicStore = useMusicStore();

const loading = ref(true);
const actionLoading = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

const today = new Date();
const todayDateTime = [
  today.getFullYear(),
  String(today.getMonth() + 1).padStart(2, "0"),
  String(today.getDate()).padStart(2, "0"),
].join("-");
const todayDateLabel = today.toLocaleDateString("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const remainingSeconds = ref(0);
const cycleFocusCount = ref(0);

let timerInterval: ReturnType<typeof setInterval> | null = null;

const syncMusicWithTimer = (running: boolean) => {
  if (musicStore.syncWithTimer && musicStore.currentMusic) {
    musicStore.setPlayingStatus(running);
  }
};

const isRunning = computed(() => activeSession.value?.status === "Running");
const isPaused = computed(() => activeSession.value?.status === "Paused");

const formatTime = (seconds: number) => {
  const safeSeconds = Math.max(0, seconds);
  const minutes = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

const timerPercentage = computed(() => {
  if (!activeSession.value) return 0;
  const total = activeSession.value.plannedDurationSeconds;
  if (!total) return 0;
  return Math.max(
    0,
    Math.min(100, ((total - remainingSeconds.value) / total) * 100),
  );
});

const selectedTaskName = computed(() => {
  if (selectedTaskId.value === null) return "Free Focus";
  return (
    tasks.value.find((task) => task.id === selectedTaskId.value)?.title ??
    "Selected Task"
  );
});

const currentModeLabel = computed(
  () => activeSession.value?.sessionType ?? "Focus",
);

const currentSessionIcon = computed(() => {
  const sessionType = activeSession.value?.sessionType;

  if (sessionType === "Short Break") {
    return "☕";
  }

  if (sessionType === "Long Break") {
    return "🌿";
  }

  return "🍅";
});

const getListData = (data: any): any[] => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.sessions)) return data.sessions;
  return [];
};

const getSessionFromResponse = (data: any): PomodoroSession | null => {
  const session = data?.session ?? data;
  if (!session || typeof session !== "object" || !session.id) return null;

  return typeof data?.remainingSeconds === "number"
    ? { ...session, remainingSeconds: data.remainingSeconds }
    : session;
};

const updateCycleProgress = (history: PomodoroSession[]) => {
  const lastCompletedLongBreak = history
    .filter(
      (session) =>
        session.sessionType === "Long Break" && session.status === "Completed",
    )
    .sort(
      (a, b) =>
        new Date(b.endedAt ?? b.startedAt).getTime() -
        new Date(a.endedAt ?? a.startedAt).getTime(),
    )[0];

  const lastLongBreakTime = lastCompletedLongBreak
    ? new Date(
        lastCompletedLongBreak.endedAt ?? lastCompletedLongBreak.startedAt,
      ).getTime()
    : 0;

  cycleFocusCount.value = history.filter(
    (session) =>
      session.sessionType === "Focus" &&
      session.status === "Completed" &&
      new Date(session.startedAt).getTime() > lastLongBreakTime,
  ).length;
};

const loadHistory = async () => {
  const response = await api.get("/pomodoro/sessions");
  updateCycleProgress(getListData(response.data));
};

const calculateRemainingTime = (session: PomodoroSession) => {
  const planned = session.plannedDurationSeconds;

  if (session.status === "Paused") {
    if (
      typeof session.remainingSeconds === "number" &&
      Number.isFinite(session.remainingSeconds)
    ) {
      remainingSeconds.value = Math.max(0, session.remainingSeconds);
      return;
    }

    remainingSeconds.value = Math.max(
      0,
      planned - (session.actualDurationSeconds ?? 0),
    );
    return;
  }

  const startTime = new Date(session.startedAt).getTime();
  const elapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
  const pausedSeconds = session.totalPausedSeconds ?? 0;
  remainingSeconds.value = Math.max(
    0,
    planned - elapsedSeconds + pausedSeconds,
  );
};

const stopLocalTimer = () => {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
};

const startLocalTimer = () => {
  stopLocalTimer();
  timerInterval = setInterval(async () => {
    if (!activeSession.value || activeSession.value.status !== "Running") {
      stopLocalTimer();
      return;
    }

    calculateRemainingTime(activeSession.value);
    if (remainingSeconds.value <= 0) {
      stopLocalTimer();
      await completeSession();
    }
  }, 1000);
};

const createSession = async (
  sessionType: SessionType,
  continuationTaskId?: number | null,
) => {
  const payload: { sessionType: SessionType; taskId?: number } = {
    sessionType,
  };

  const taskId = continuationTaskId === undefined
    ? selectedTaskId.value
    : continuationTaskId;
  if (sessionType === "Focus" && taskId !== null) {
    payload.taskId = taskId;
  }

  const response = await api.post("/pomodoro/sessions/start", payload);
  const session = getSessionFromResponse(response.data);

  if (!session) throw new Error("The server did not return a session.");

  activeSession.value = session;
  selectedMode.value = sessionType;

  if (sessionType === "Focus") {
    const linkedTaskId = session.taskId ?? taskId;
    selectedTaskId.value = session.taskId ?? null;
    const taskName =
      linkedTaskId === null
        ? null
        : (tasks.value.find((task) => task.id === linkedTaskId)?.title ?? null);

    window.dispatchEvent(
      new CustomEvent("pomodoro-task-linked", {
        detail: { taskId: linkedTaskId, taskName },
      }),
    );
  }

  calculateRemainingTime(session);
  syncMusicWithTimer(session.status === "Running");
  startLocalTimer();
  return session;
};

const startSession = async () => {
  if (activeSession.value || actionLoading.value) return;

  try {
    actionLoading.value = true;
    errorMessage.value = "";
    successMessage.value = "";
    await createSession("Focus");
    successMessage.value = "Your Focus session has started!";
  } catch (error: any) {
    console.error("Start session error:", error);
    errorMessage.value =
      error.response?.data?.message ??
      error.message ??
      "Failed to start session.";
  } finally {
    actionLoading.value = false;
  }
};

const startNextSession = async (
  nextType: SessionType,
  continuationTaskId?: number | null,
) => {
  activeSession.value = null;
  remainingSeconds.value = 0;
  await createSession(nextType, continuationTaskId);
};

const processCompletedSession = async (
  session: PomodoroSession,
  nextBreakType?: SessionType | null,
  continuationTaskId?: number | null,
) => {
  if (session.sessionType === "Focus") {
    cycleFocusCount.value += 1;
  } else if (session.sessionType === "Long Break") {
    cycleFocusCount.value = 0;
  }

  const nextType: SessionType =
    session.sessionType === "Focus"
      ? nextBreakType === "Long Break"
        ? "Long Break"
        : "Short Break"
      : "Focus";

  // Putar suara setiap kali terjadi pergantian sesi otomatis
  try {
    await prepareTimerSound();
    await playTimerTransitionSound();
  } catch (error) {
    console.error("Gagal memutar suara transisi:", error);
  }

  window.dispatchEvent(
    new CustomEvent("pomodoro-session-completed", {
      detail: session.sessionType,
    }),
  );
  await startNextSession(
    nextType,
    session.sessionType === "Focus"
      ? null
      : continuationTaskId !== undefined
        ? continuationTaskId
        : session.continuationTaskId,
  );
};

const loadInitialData = async () => {
  try {
    loading.value = true;
    errorMessage.value = "";

    const [settingsResponse, tasksResponse, activeResponse, historyResponse] =
      await Promise.all([
        api.get("/pomodoro/settings"),
        api.get("/tasks"),
        api.get("/pomodoro/active"),
        api.get("/pomodoro/sessions"),
      ]);

    const settingData = settingsResponse.data.settings ?? settingsResponse.data;
    const customSettings = settingData.customSettings ?? settingData;
    settings.value = {
      timerPreset: settingData.timerPreset ?? "Pomodoro",
      focusDuration: customSettings.focusDuration ?? 25,
      shortBreakDuration: customSettings.shortBreakDuration ?? 5,
      longBreakDuration: customSettings.longBreakDuration ?? 15,
      sessionsBeforeLongBreak: customSettings.sessionsBeforeLongBreak ?? 4,
    };

    const taskData = getListData(tasksResponse.data);
    tasks.value = taskData.filter(
      (task: Task) =>
        task.status === "Pending" || task.status === "In Progress",
    );

    const history = getListData(historyResponse.data);
    updateCycleProgress(history);

    const activeData = activeResponse.data;
    const active = getSessionFromResponse(activeData);

    if (active?.status === "Completed") {
      // Backend may complete an expired session while /active is being loaded.
      await processCompletedSession(
        active,
        activeData.nextBreakType,
        activeData.continuationTaskId,
      );
    } else if (
      active &&
      (active.status === "Running" || active.status === "Paused")
    ) {
      activeSession.value = active;
      if (active.sessionType === "Focus") {
        selectedTaskId.value = active.taskId ?? null;
      } else {
        selectedTaskId.value = active.continuationTaskId ?? null;
      }
      calculateRemainingTime(active);
      if (active.status === "Running") {
        syncMusicWithTimer(true);
        startLocalTimer();
      } else {
        syncMusicWithTimer(false);
      }
    } else {
      activeSession.value = null;
      remainingSeconds.value = 0;
      selectedMode.value = "Focus";
    }
  } catch (error: any) {
    console.error("Pomodoro loading error:", error);
    errorMessage.value =
      error.response?.data?.message ??
      error.message ??
      "Failed to load Pomodoro data.";
  } finally {
    loading.value = false;
  }
};

const pauseSession = async () => {
  if (!activeSession.value || actionLoading.value) return;

  try {
    actionLoading.value = true;
    stopLocalTimer();
    const response = await api.patch(
      `/pomodoro/sessions/${activeSession.value.id}/pause`,
    );
    const session = getSessionFromResponse(response.data);
    if (!session)
      throw new Error("The server did not return the paused session.");
    activeSession.value = session;
    calculateRemainingTime(session);
    syncMusicWithTimer(false);
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ??
      error.message ??
      "Failed to pause session.";
    await loadInitialData();
  } finally {
    actionLoading.value = false;
  }
};

const resumeSession = async () => {
  if (!activeSession.value || actionLoading.value) return;

  try {
    actionLoading.value = true;
    const response = await api.patch(
      `/pomodoro/sessions/${activeSession.value.id}/resume`,
    );
    const session = getSessionFromResponse(response.data);
    if (!session)
      throw new Error("The server did not return the resumed session.");
    activeSession.value = session;
    calculateRemainingTime(session);
    syncMusicWithTimer(true);
    startLocalTimer();
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ??
      error.message ??
      "Failed to resume session.";
    await loadInitialData();
  } finally {
    actionLoading.value = false;
  }
};

const completeSession = async () => {
  if (!activeSession.value || actionLoading.value) return;

  try {
    actionLoading.value = true;
    errorMessage.value = "";
    successMessage.value = "";
    stopLocalTimer();

    const response = await api.patch(
      `/pomodoro/sessions/${activeSession.value.id}/complete`,
    );
    const completed = getSessionFromResponse(response.data);

    if (!completed)
      throw new Error("The server did not return the completed session.");

    await processCompletedSession(
      completed,
      response.data.nextBreakType,
      response.data.continuationTaskId,
    );
    successMessage.value =
      completed.sessionType === "Focus"
        ? "Focus completed! Your next break has started automatically."
        : "Break completed! Your next Focus session has started automatically.";
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ??
      error.message ??
      "Failed to complete session.";
    try {
      const response = await api.get("/pomodoro/active");
      const session = getSessionFromResponse(response.data);
      if (session?.status === "Running" || session?.status === "Paused") {
        activeSession.value = session;
        calculateRemainingTime(session);
        if (session.status === "Running") startLocalTimer();
      }
    } catch {
      // Keep the original completion error visible.
    }
  } finally {
    actionLoading.value = false;
  }
};

const interruptSession = async () => {
  if (!activeSession.value || actionLoading.value) return;

  const confirmed = window.confirm(
    "Are you sure you want to interrupt this session?",
  );
  if (!confirmed) return;

  try {
    actionLoading.value = true;
    errorMessage.value = "";
    successMessage.value = "";
    stopLocalTimer();

    await api.patch(`/pomodoro/sessions/${activeSession.value.id}/interrupt`);
    activeSession.value = null;
    remainingSeconds.value = 0;
    selectedMode.value = "Focus";
    syncMusicWithTimer(false);
    successMessage.value = "Session interrupted. No next session was started.";
    await loadHistory();
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ?? "Failed to interrupt session.";
    try {
      const response = await api.get("/pomodoro/active");
      const session = getSessionFromResponse(response.data);
      if (session?.status === "Running" || session?.status === "Paused") {
        activeSession.value = session;
        calculateRemainingTime(session);
        if (session.status === "Running") startLocalTimer();
      }
    } catch {
      // Keep the original error visible.
    }
  } finally {
    actionLoading.value = false;
  }
};

const selectPreset = async (presetName: PresetName) => {
  if (
    activeSession.value ||
    actionLoading.value ||
    settings.value.timerPreset === presetName
  ) {
    return;
  }
  try {
    actionLoading.value = true;
    errorMessage.value = "";
    successMessage.value = "";

    const response = await api.patch("/pomodoro/settings", {
      timerPreset: presetName,
    });

    const data = response.data.settings ?? response.data;

    const preset = presets.find((item) => item.name === presetName);
    const currentSettings = settings.value;

    settings.value = {
      timerPreset: data.timerPreset ?? presetName,

      focusDuration:
        data.focusDuration ?? preset?.focus ?? settings.value.focusDuration,

      shortBreakDuration:
        data.shortBreakDuration ??
        preset?.shortBreak ??
        settings.value.shortBreakDuration, 

      longBreakDuration:
        data.longBreakDuration ??
        preset?.longBreak ??
        settings.value.longBreakDuration,

      sessionsBeforeLongBreak:
        data.sessionsBeforeLongBreak ??
        preset?.sessionsBeforeLongBreak ??
        settings.value.sessionsBeforeLongBreak,
    };

    await musicStore.startRandomYouTubeMusic(
      preset?.focus ?? settings.value.focusDuration,
      false,
    );

    successMessage.value = `${presetName} preset selected.`;
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ?? "Failed to change timer preset.";
  } finally {
    actionLoading.value = false;
  }
};

// Fungsi untuk mengetes bel sementara
// const testTimerSound = async () => {
//   await prepareTimerSound();
//   await playTimerTransitionSound();
// };

onMounted(async () => {
  await loadInitialData();
});

onUnmounted(() => {
  stopLocalTimer();
});
</script>

<template>
  <div class="pomodoro-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">FOCUS ON WHAT MATTERS</p>
        <h1>Pomodoro Timer</h1>
        <p class="subtitle">Take one step at a time. You've got this!</p>
        <time class="today-date" :datetime="todayDateTime">
          {{ todayDateLabel }}
        </time>
      </div>
    </header>

    <div v-if="loading" class="message">Loading Pomodoro...</div>

    <div v-else-if="errorMessage && !activeSession" class="error-message">
      {{ errorMessage }}
      <button @click="loadInitialData">Try again</button>
    </div>

    <template v-else>
      <div v-if="successMessage" class="success-message">
        {{ successMessage }}
      </div>

      <div v-if="errorMessage" class="error-message">
        {{ errorMessage }}
      </div>

      <section class="timer-card">
        <div class="strawberry">{{ currentSessionIcon }}</div>

        <p class="mode-label">{{ currentModeLabel }}</p>

        <h2 class="timer-display">
          {{ formatTime(remainingSeconds) }}
        </h2>

        <p class="timer-description">
          {{
            isRunning
              ? "Stay focused. You are doing great!"
              : isPaused
                ? "Your session is paused."
                : "Ready to make progress?"
          }}
        </p>

        <div class="progress-track">
          <div
            class="progress-fill"
            :style="{ width: `${timerPercentage}%` }"
          ></div>
        </div>

        <div class="timer-buttons">
          <button
            v-if="!activeSession"
            class="primary-button"
            :disabled="actionLoading"
            @click="startSession"
          >
            {{ actionLoading ? "Starting..." : "▶ Start Focus" }}
          </button>

          <template v-else>
            <button
              v-if="isRunning"
              class="primary-button"
              :disabled="actionLoading"
              @click="pauseSession"
            >
              Ⅱ Pause
            </button>

            <button
              v-if="isPaused"
              class="primary-button"
              :disabled="actionLoading"
              @click="resumeSession"
            >
              ▶ Resume
            </button>

            <button
              class="interrupt-button"
              :disabled="actionLoading"
              @click="interruptSession"
            >
              Interrupt
            </button>

            <!-- <button type="button" @click="testTimerSound">
              🔔 Test Timer Sound
            </button> -->
          </template>
        </div>

        <p class="task-caption">
          {{
            activeSession
              ? activeSession.sessionType === 'Focus'
                ? `Working on: ${selectedTaskName}`
                : 'Break session'
              : `Selected task: ${selectedTaskName}`
          }}
        </p>
      </section>

      <section class="mode-section">
        <h2>Choose your timer preset</h2>
        <p>
          Choose a focus rhythm. The preset can only be changed when no session
          is running or paused.
        </p>

        <div class="mode-grid">
          <button
            v-for="preset in presets"
            :key="preset.name"
            class="mode-card"
            :class="{ selected: settings.timerPreset === preset.name }"
            :disabled="!!activeSession || actionLoading"
            @click="selectPreset(preset.name)"
          >
            <span class="mode-icon">{{ preset.icon }}</span>
            <strong>{{ preset.name }}</strong>
            <span>{{ preset.focus }} min focus</span>
            <small
              >{{ preset.shortBreak }} min short · {{ preset.longBreak }} min
              long</small
            >
          </button>

          <button
            class="mode-card"
            :class="{ selected: settings.timerPreset === 'Custom' }"
            :disabled="!!activeSession || actionLoading"
            @click="selectPreset('Custom')"
          >
            <span class="mode-icon">⚙</span>
            <strong>Custom</strong>
            <span>{{ settings.focusDuration }} min focus</span>
            <small>
              {{ settings.shortBreakDuration }} min short ·
              {{ settings.longBreakDuration }} min long
            </small>
          </button>
        </div>
      </section>

      <section class="task-selection">
        <label for="selected-task">Link focus session to a task</label>

        <select
          id="selected-task"
          v-model="selectedTaskId"
          :disabled="!!activeSession || selectedMode !== 'Focus'"
        >
          <option :value="null">Free Focus — No task</option>

          <option v-for="task in tasks" :key="task.id" :value="task.id">
            {{ task.title }}
          </option>
        </select>

        <p>You can focus freely or connect your session to an active task.</p>
      </section>

      <section class="session-info">
        <div>
          <span>Focus Sessions in This Cycle</span>
          <strong
            >{{ cycleFocusCount }} /
            {{ settings.sessionsBeforeLongBreak }}</strong
          >
        </div>

        <div>
          <span>Long Break After</span>
          <strong>{{ settings.sessionsBeforeLongBreak }} sessions</strong>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.pomodoro-page {
  width: 100%;
    color: var(--text-main);
}

.page-header {
  margin-bottom: 25px;
}

.eyebrow {
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  margin-bottom: 10px;
}

.page-header h1 {
  font-size: 27px;
    color: var(--text-main);

}

.subtitle {
  color: var(--text-muted);
  font-size: 11px;
  margin-top: 8px;
}

.today-date {
  display: inline-flex;
  margin-top: 10px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--bg-accent);
  color: var(--accent-hover);
  font-size: 11px;
  font-weight: 600;
}

.timer-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 17px;
  padding: 30px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.strawberry {
  font-size: 65px;
  margin-bottom: 18px;
}

.mode-label {
  color: var(--accent-color);
  font-size: 12px;
  font-weight: 600;
}

.timer-display {
  font-size: clamp(48px, 9vw, 68px);
  font-weight: 600;
  letter-spacing: 3px;
  margin: 12px 0;
  color: var(--text-main);
  font-variant-numeric: tabular-nums;
}

.timer-description {
  color: var(--text-muted);
  font-size: 11px;
}

.progress-track {
  width: 85%;
  height: 7px;
  background: var(--border-color);
  border-radius: 20px;
  margin-top: 28px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--accent-color);
  border-radius: 20px;
  transition: width 0.3s linear;
}

.timer-buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 9px;
  margin-top: 25px;
}

.timer-buttons button {
  border: none;
  border-radius: 9px;
  padding: 12px 16px;
  font-size: 11px;
  cursor: pointer;
}

.primary-button {
  background: var(--accent-color);
  color: var(--bg-card);
}

.secondary-button {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.interrupt-button {
  background: var(--bg-accent);
  color: var(--accent-color);
}

.timer-buttons button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.task-caption {
  margin-top: 22px;
  font-size: 10px;
  color: var(--text-muted);
}

.mode-section {
  margin-top: 30px;
}

.mode-section h2 {
  font-size: 16px;
  color: var(--text-main);
}

.mode-section > p {
  color: var(--text-secondary);
  font-size: 11px;
  margin-top: 6px;
}

.mode-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 17px;
}

.mode-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 17px 7px;
  color: var(--text-main);
  cursor: pointer;
}

.mode-card.selected {
  border: 1.5px solid var(--accent-color);
  background: var(--bg-accent);
}

.mode-card:disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.mode-icon {
  font-size: 25px;
}

.mode-card strong {
  font-size: 11px;
  color: var(--text-main);

}

.mode-card > span:last-child {
  color: var(--text-muted);
  font-size: 9px;
}

.mode-card small {
  color: var(--text-muted);
  font-size: 9px;
  line-height: 1.4;
}

.task-selection {
  margin-top: 25px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 18px;
}

.task-selection label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-main);
  margin-bottom: 10px;
}

.task-selection select {
  width: 100%;
  padding: 11px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-soft);
  font-size: 11px;
  color: var(--text-main);
}

.task-selection p {
  color: var(--text-muted);
  font-size: 10px;
  margin-top: 9px;
}

.session-info {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 20px;
}

.session-info div {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 15px;
}

.session-info span {
  display: block;
  color: var(--text-muted);
  font-size: 10px;
}

.session-info strong {
  display: block;
  font-size: 17px;
  margin-top: 9px;
  color: var(--text-main);
}

.message,
.error-message,
.success-message {
  padding: 13px;
  border-radius: 9px;
  font-size: 11px;
  margin-bottom: 15px;
  border: 1px solid var(--border-color);
}

.message {
  text-align: center;
  color: var(--text-secondary);
}

.error-message {
  background: var(--bg-accent);
  color: var(--text-main);
}

.error-message button {
  display: block;
  margin-top: 8px;
  background: var(--bg-card);
  color: var(--text-main);
  border: 1px solid var(--border-color);
  padding: 5px 10px;
  border-radius: 5px;
  cursor: pointer;
}

.success-message {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

@media (max-width: 600px) {
  .page-header h1 {
    font-size: 23px;
  }

  .mode-grid {
    grid-template-columns: 1fr;
  }

  .mode-card {
    flex-direction: row;
    justify-content: flex-start;
    padding: 13px;
  }

  .mode-card > span:last-child {
    margin-left: auto;
  }
}
</style>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import api from "../services/api";
import { useAuthStore } from "../stores/auth";

// import {
//   prepareTimerSound,
//   playTimerTransitionSound,
// } from "../utils/timerSound";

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
const authStore = useAuthStore();
const isSupervisor = computed(
  () => authStore.user?.role === "Supervisor",
);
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

const loading = ref(true);
const actionLoading = ref(false);
const errorMessage = ref("");
const successMessage = ref("");
const personalTaskTitle = ref("");
const personalTaskSaving = ref(false);
const personalTaskError = ref("");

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
  return session && typeof session === "object" && session.id ? session : null;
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
  const startTime = new Date(session.startedAt).getTime();
  const endTime =
    session.status === "Paused" && session.pausedAt
      ? new Date(session.pausedAt).getTime()
      : Date.now();
  const elapsedSeconds = Math.floor((endTime - startTime) / 1000);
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

const createSession = async (sessionType: SessionType) => {
  const payload: { sessionType: SessionType; taskId?: number } = {
    sessionType,
  };

  if (sessionType === "Focus" && selectedTaskId.value !== null) {
    payload.taskId = selectedTaskId.value;
  }

  const response = await api.post("/pomodoro/sessions/start", payload);
  const session = getSessionFromResponse(response.data);

  if (!session) throw new Error("The server did not return a session.");

  activeSession.value = session;
  selectedMode.value = sessionType;

  if (sessionType === "Focus") {
    const taskId = session.taskId ?? selectedTaskId.value;
    const taskName =
      taskId === null
        ? null
        : (tasks.value.find((task) => task.id === taskId)?.title ?? null);

    window.dispatchEvent(
      new CustomEvent("pomodoro-task-linked", {
        detail: { taskId, taskName },
      }),
    );
  }

  calculateRemainingTime(session);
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

const startNextSession = async (nextType: SessionType) => {
  activeSession.value = null;
  remainingSeconds.value = 0;
  await createSession(nextType);
};

const processCompletedSession = async (
  session: PomodoroSession,
  nextBreakType?: SessionType | null,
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

  window.dispatchEvent(
    new CustomEvent("pomodoro-session-completed", {
      detail: session.sessionType,
    }),
  );
  await startNextSession(nextType);
};

const loadInitialData = async () => {
  try {
    loading.value = true;
    errorMessage.value = "";

    const [settingsResponse, tasksResponse, activeResponse, historyResponse] =
      await Promise.all([
        api.get("/pomodoro/settings"),
        api.get(isSupervisor.value ? "/tasks/personal" : "/tasks"),
        api.get("/pomodoro/active"),
        api.get("/pomodoro/sessions"),
      ]);

    const settingData = settingsResponse.data.settings ?? settingsResponse.data;
    settings.value = {
      timerPreset: settingData.timerPreset ?? "Pomodoro",
      focusDuration: settingData.focusDuration ?? 25,
      shortBreakDuration: settingData.shortBreakDuration ?? 5,
      longBreakDuration: settingData.longBreakDuration ?? 15,
      sessionsBeforeLongBreak: settingData.sessionsBeforeLongBreak ?? 4,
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
      await processCompletedSession(active, activeData.nextBreakType);
    } else if (
      active &&
      (active.status === "Running" || active.status === "Paused")
    ) {
      activeSession.value = active;
      if (active.sessionType === "Focus") {
        selectedTaskId.value = active.taskId ?? null;
      }
      calculateRemainingTime(active);
      if (active.status === "Running") startLocalTimer();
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

    await processCompletedSession(completed, response.data.nextBreakType);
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
  )
    return;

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
      focusDuration: data.focusDuration ?? preset?.focus ?? currentSettings.focusDuration,
      shortBreakDuration:
        data.shortBreakDuration ?? preset?.shortBreak ?? currentSettings.shortBreakDuration,
      longBreakDuration:
        data.longBreakDuration ?? preset?.longBreak ?? currentSettings.longBreakDuration,
      sessionsBeforeLongBreak:
        data.sessionsBeforeLongBreak ??
        preset?.sessionsBeforeLongBreak ??
        currentSettings.sessionsBeforeLongBreak,
    };

    successMessage.value = `${presetName} preset selected.`;
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ?? "Failed to change timer preset.";
  } finally {
    actionLoading.value = false;
  }
};

const createPersonalTask = async () => {
  const title = personalTaskTitle.value.trim();
  if (!title || personalTaskSaving.value) return;

  personalTaskSaving.value = true;
  personalTaskError.value = "";
  try {
    const response = await api.post("/tasks/personal", { title });
    const task = response.data as Task;
    if (!task || typeof task.id !== "number" || !task.title) {
      throw new Error("The server did not return the created task.");
    }

    tasks.value = [task, ...tasks.value];
    selectedTaskId.value = task.id;
    personalTaskTitle.value = "";
  } catch (error: any) {
    console.error("Create personal task error:", error);
    personalTaskError.value =
      error.response?.data?.message ??
      error.message ??
      "Failed to create your personal task.";
  } finally {
    personalTaskSaving.value = false;
  }
};

const completePersonalTask = async () => {
  const taskId = selectedTaskId.value;
  if (
    !isSupervisor.value ||
    taskId === null ||
    activeSession.value ||
    actionLoading.value
  ) {
    return;
  }

  actionLoading.value = true;
  errorMessage.value = "";
  successMessage.value = "";
  try {
    await api.patch(`/tasks/${taskId}/complete`);
    tasks.value = tasks.value.filter((task) => task.id !== taskId);
    selectedTaskId.value = null;
    successMessage.value = "Personal task completed.";
  } catch (error: any) {
    console.error("Complete personal task error:", error);
    errorMessage.value =
      error.response?.data?.message ?? "Failed to complete your task.";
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
              ? `Working on: ${selectedTaskName}`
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

        <button
          v-if="isSupervisor && selectedTaskId !== null"
          class="complete-personal-task"
          type="button"
          :disabled="!!activeSession || actionLoading"
          @click="completePersonalTask"
        >
          Mark personal task complete
        </button>

        <form
          v-if="isSupervisor"
          class="personal-task-form"
          @submit.prevent="createPersonalTask"
        >
          <label for="personal-task-title">Add a personal task</label>
          <div class="personal-task-fields">
            <input
              id="personal-task-title"
              v-model="personalTaskTitle"
              type="text"
              maxlength="150"
              placeholder="What do you need to get done?"
              :disabled="personalTaskSaving"
              required
            />
            <button type="submit" :disabled="personalTaskSaving">
              {{ personalTaskSaving ? "Adding..." : "Add task" }}
            </button>
          </div>
          <p v-if="personalTaskError" class="personal-task-error">
            {{ personalTaskError }}
          </p>
        </form>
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
}

.page-header {
  margin-bottom: 25px;
}

.eyebrow {
  color: #9d584e;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  margin-bottom: 10px;
}

.page-header h1 {
  font-size: 27px;
}

.subtitle {
  color: #77736d;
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
  background: white;
  border: 1px solid #f0ece6;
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
  color: #9d584e;
  font-size: 12px;
  font-weight: 600;
}

.timer-display {
  font-size: clamp(48px, 9vw, 68px);
  font-weight: 600;
  letter-spacing: 3px;
  margin: 12px 0;
  color: #37352f;
  font-variant-numeric: tabular-nums;
}

.timer-description {
  color: #77736d;
  font-size: 11px;
}

.progress-track {
  width: 85%;
  height: 7px;
  background: #f2ece7;
  border-radius: 20px;
  margin-top: 28px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: #e99b8b;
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
  background: #ad665b;
  color: white;
}

.secondary-button {
  background: #eaf3e9;
  color: #4e7655;
}

.interrupt-button {
  background: #fff0ed;
  color: #a44f47;
}

.timer-buttons button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.task-caption {
  margin-top: 22px;
  font-size: 10px;
  color: #77736d;
}

.mode-section {
  margin-top: 30px;
}

.mode-section h2 {
  font-size: 16px;
}

.mode-section > p {
  color: #77736d;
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
  background: white;
  border: 1px solid #f0ece6;
  border-radius: 12px;
  padding: 17px 7px;
  color: #57524c;
  cursor: pointer;
}

.mode-card.selected {
  border: 1.5px solid #e99b8b;
  background: #fff8f5;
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
}

.mode-card > span:last-child {
  color: #77736d;
  font-size: 9px;
}

.mode-card small {
  color: #77736d;
  font-size: 9px;
  line-height: 1.4;
}

.task-selection {
  margin-top: 25px;
  background: white;
  border: 1px solid #f0ece6;
  border-radius: 12px;
  padding: 18px;
}

.task-selection label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  margin-bottom: 10px;
}

.task-selection select {
  width: 100%;
  padding: 11px;
  border: 1px solid #eee8e2;
  border-radius: 8px;
  background: #fdfcfb;
  font-size: 11px;
}

.task-selection p {
  color: #77736d;
  font-size: 10px;
  margin-top: 9px;
}

.personal-task-form {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid #f0ece6;
}

.complete-personal-task {
  margin-top: 12px;
  padding: 8px 12px;
  border: 1px solid #e5ddd5;
  border-radius: 8px;
  background: white;
  color: #77736d;
  cursor: pointer;
  font: inherit;
  font-size: 10px;
}

.complete-personal-task:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.personal-task-form label {
  margin-bottom: 8px;
}

.personal-task-fields {
  display: flex;
  gap: 8px;
}

.personal-task-fields input {
  flex: 1;
  min-width: 0;
  padding: 10px;
  border: 1px solid #eee8e2;
  border-radius: 8px;
  font: inherit;
}

.personal-task-fields button {
  padding: 0 14px;
  border: 0;
  border-radius: 8px;
  background: #e99b8b;
  color: white;
  cursor: pointer;
  font: inherit;
}

.personal-task-fields button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.personal-task-error {
  color: #b75d51 !important;
}

.session-info {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 20px;
}

.session-info div {
  background: white;
  border: 1px solid #f0ece6;
  border-radius: 12px;
  padding: 15px;
}

.session-info span {
  display: block;
  color: #77736d;
  font-size: 10px;
}

.session-info strong {
  display: block;
  font-size: 17px;
  margin-top: 9px;
}

.message,
.error-message,
.success-message {
  padding: 13px;
  border-radius: 9px;
  font-size: 11px;
  margin-bottom: 15px;
}

.message {
  text-align: center;
  color: #77736d;
}

.error-message {
  background: #fff0ed;
  color: #b75d51;
}

.error-message button {
  display: block;
  margin-top: 8px;
}

.success-message {
  background: #edf5ec;
  color: #4e7655;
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

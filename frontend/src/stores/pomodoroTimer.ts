import { ref, computed } from 'vue';
import api from '../services/api';

import {
    prepareTimerSound,
    playTimerTransitionSound,
} from '../utils/timerSound';

export type SessionType = 'Focus' | 'Short Break' | 'Long Break';
export type SessionStatus = 'Running' | 'Paused' | 'Completed' | 'Interrupted';
export type PresetName = 'Pomodoro' | 'Reading' | 'Sprint';

export interface PomodoroSession {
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
  remainingSeconds?: number;
}

interface Task {
  id: number;
  title: string;
  status: string;
}

interface TimerSettings {
  timerPreset: string;
  focusDuration: number;
  shortBreakDuration: number;
  longBreakDuration: number;
  sessionsBeforeLongBreak: number;
}

const tasks = ref<Task[]>([]);

const settings = ref<TimerSettings>({
  timerPreset: 'Pomodoro',
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  sessionsBeforeLongBreak: 4,
});

const activeSession = ref<PomodoroSession | null>(null);
const selectedTaskId = ref<number | null>(null);
const selectedMode = ref<SessionType>('Focus');

const remainingSeconds = ref(0);
const cycleFocusCount = ref(0);

const loading = ref(true);
const actionLoading = ref(false);
const errorMessage = ref('');
const successMessage = ref('');

const isRunning = computed(
  () => activeSession.value?.status === 'Running'
);

const isPaused = computed(
  () => activeSession.value?.status === 'Paused'
);

const currentModeLabel = computed(
  () => activeSession.value?.sessionType ?? 'Focus'
);

const timerPercentage = computed(() => {
  if (!activeSession.value) return 0;

  const total = activeSession.value.plannedDurationSeconds;

  if (!total) return 0;

  return Math.max(
    0,
    Math.min(
      100,
      ((total - remainingSeconds.value) / total) * 100
    )
  );
});

const selectedTaskName = computed(() => {
  if (selectedTaskId.value === null) return 'Free Focus';

  return tasks.value.find(
    task => task.id === selectedTaskId.value
  )?.title ?? 'Selected Task';
});

const formatTime = (seconds: number) => {
  const safeSeconds = Math.max(0, seconds);
  const minutes = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const getListData = (data: any): any[] => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.sessions)) return data.sessions;

  return [];
};

const getSessionFromResponse = (data: any): PomodoroSession | null => {
  const session = data?.session ?? data;

  if (!session || typeof session !== 'object' || !session.id) {
    return null;
  }

  return typeof data?.remainingSeconds === 'number'
    ? { ...session, remainingSeconds: data.remainingSeconds }
    : session;
};

const calculateRemainingTime = (session: PomodoroSession) => {
  const planned = session.plannedDurationSeconds;

  if (session.status === 'Paused') {
    if (
      typeof session.remainingSeconds === 'number' &&
      Number.isFinite(session.remainingSeconds)
    ) {
      remainingSeconds.value = Math.max(0, session.remainingSeconds);
      return;
    }

    remainingSeconds.value = Math.max(
      0,
      planned - (session.actualDurationSeconds ?? 0)
    );

    return;
  }

  const startTime = new Date(session.startedAt).getTime();

  const elapsedSeconds = Math.floor(
    (Date.now() - startTime) / 1000
  );

  const pausedSeconds = session.totalPausedSeconds ?? 0;

  remainingSeconds.value = Math.max(
    0,
    planned - elapsedSeconds + pausedSeconds
  );
};

// TIMER GLOBAL
let timerInterval: ReturnType<typeof setInterval> | null = null;
let completing = false;
let initialized = false;
let initializationPromise: Promise<void> | null = null;

const stopTimer = () => {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
};

const startTimer = () => {
  if (timerInterval) return;

  timerInterval = setInterval(() => {
    if (!activeSession.value) return;

    if (activeSession.value.status !== 'Running') return;

    calculateRemainingTime(activeSession.value);

    if (remainingSeconds.value <= 0) {
      void completeSession();
    }
  }, 1000);
};

// PROGRESS SIKLUS
const updateCycleProgress = (history: PomodoroSession[]) => {
  const lastCompletedLongBreak = history
    .filter(session =>
      session.sessionType === 'Long Break' &&
      session.status === 'Completed'
    )
    .sort(
      (a, b) =>
        new Date(b.endedAt ?? b.startedAt).getTime() -
        new Date(a.endedAt ?? a.startedAt).getTime()
    )[0];

  const lastLongBreakTime = lastCompletedLongBreak
    ? new Date(
        lastCompletedLongBreak.endedAt ??
        lastCompletedLongBreak.startedAt
      ).getTime()
    : 0;

  cycleFocusCount.value = history.filter(session =>
    session.sessionType === 'Focus' &&
    session.status === 'Completed' &&
    new Date(session.startedAt).getTime() > lastLongBreakTime
  ).length;
};

const loadHistory = async () => {
  const response = await api.get('/pomodoro/sessions');

  updateCycleProgress(getListData(response.data));
};

// MEMBUAT SESI
const createSession = async (sessionType: SessionType) => {
  const payload: {
    sessionType: SessionType;
    taskId?: number;
  } = { sessionType };

  if (
    sessionType === 'Focus' &&
    selectedTaskId.value !== null
  ) {
    payload.taskId = selectedTaskId.value;
  }

  const response = await api.post(
    '/pomodoro/sessions/start',
    payload
  );

  const session = getSessionFromResponse(response.data);

  if (!session) {
    throw new Error('Server tidak mengembalikan data sesi.');
  }

  activeSession.value = session;
  selectedMode.value = sessionType;

  calculateRemainingTime(session);
  startTimer();

  return session;
};

// SIKLUS OTOMATIS
const processCompletedSession = async (
  session: PomodoroSession,
  nextBreakType?: SessionType | null
) => {
  if (session.sessionType === 'Focus') {
    cycleFocusCount.value += 1;
  }

  if (session.sessionType === 'Long Break') {
    cycleFocusCount.value = 0;
  }

  const nextType: SessionType =
    session.sessionType === 'Focus'
      ? (
          nextBreakType === 'Long Break'
            ? 'Long Break'
            : 'Short Break'
        )
      : 'Focus';

  activeSession.value = null;
  remainingSeconds.value = 0;

  await createSession(nextType);

  // bel berbunyi setelah sesi berikutnya berhasil dimulai
  void playTimerTransitionSound();
};

// COMPLETE
const completeSession = async () => {
  if (!activeSession.value || completing) return;

  completing = true;

  try {
    const sessionId = activeSession.value.id;

    const response = await api.patch(
      `/pomodoro/sessions/${sessionId}/complete`
    );

    const completed = getSessionFromResponse(response.data);

    if (!completed) {
      throw new Error('Data sesi selesai tidak ditemukan.');
    }

    await processCompletedSession(
      completed,
      response.data.nextBreakType
    );

    await loadHistory();
  } catch (error: any) {
    console.error('Complete session error:', error);

    errorMessage.value =
      error.response?.data?.message ??
      error.message ??
      'Gagal menyelesaikan sesi.';

    // Coba sinkronkan kembali sesi dari backend.
    try {
      const response = await api.get('/pomodoro/active');
      const data = response.data;
      const session = getSessionFromResponse(data);

      if (session?.status === 'Completed') {
        await processCompletedSession(
          session,
          data.nextBreakType
        );
      } else if (
        session?.status === 'Running' ||
        session?.status === 'Paused'
      ) {
        activeSession.value = session;
        calculateRemainingTime(session);
      } else {
        activeSession.value = null;
        remainingSeconds.value = 0;
      }
    } catch (syncError) {
      console.error('Timer sync error:', syncError);
    }
  } finally {
    completing = false;
  }
};

// START FOCUS
const startSession = async () => {
  if (activeSession.value || actionLoading.value) return;

  try {
    actionLoading.value = true;
    errorMessage.value = '';
    successMessage.value = '';

    // menyiapkan suara setelah pengguna menekan tombol start
    void prepareTimerSound();

    await createSession('Focus');

    successMessage.value = 'Your Focus session has started!';
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ??
      error.message ??
      'Failed to start session.';
  } finally {
    actionLoading.value = false;
  }
};

// PAUSE
const pauseSession = async () => {
  if (!activeSession.value || actionLoading.value) return;

  try {
    actionLoading.value = true;

    const response = await api.patch(
      `/pomodoro/sessions/${activeSession.value.id}/pause`
    );

    const session = getSessionFromResponse(response.data);

    if (!session) {
      throw new Error('Data sesi tidak ditemukan.');
    }

    activeSession.value = session;
    calculateRemainingTime(session);
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ??
      'Failed to pause session.';
  } finally {
    actionLoading.value = false;
  }
};

// RESUME
const resumeSession = async () => {
  if (!activeSession.value || actionLoading.value) return;

  try {
    actionLoading.value = true;

    const response = await api.patch(
      `/pomodoro/sessions/${activeSession.value.id}/resume`
    );

    const session = getSessionFromResponse(response.data);

    if (!session) {
      throw new Error('Data sesi tidak ditemukan.');
    }

    activeSession.value = session;
    calculateRemainingTime(session);
    startTimer();
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ??
      'Failed to resume session.';
  } finally {
    actionLoading.value = false;
  }
};

// INTERRUPT
const interruptSession = async () => {
  if (!activeSession.value || actionLoading.value) return;

  const confirmed = window.confirm(
    'Are you sure you want to interrupt this session?'
  );

  if (!confirmed) return;

  try {
    actionLoading.value = true;
    errorMessage.value = '';
    successMessage.value = '';

    await api.patch(
      `/pomodoro/sessions/${activeSession.value.id}/interrupt`
    );

    activeSession.value = null;
    remainingSeconds.value = 0;
    selectedMode.value = 'Focus';

    successMessage.value =
      'Session interrupted. No next session was started.';

    await loadHistory();
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ??
      'Failed to interrupt session.';
  } finally {
    actionLoading.value = false;
  }
};

// PILIH PRESET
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
    errorMessage.value = '';
    successMessage.value = '';

    const response = await api.patch(
      '/pomodoro/settings',
      { timerPreset: presetName }
    );

    const data = response.data.settings ?? response.data;

    settings.value = {
      timerPreset: data.timerPreset ?? presetName,
      focusDuration: data.focusDuration,
      shortBreakDuration: data.shortBreakDuration,
      longBreakDuration: data.longBreakDuration,
      sessionsBeforeLongBreak: data.sessionsBeforeLongBreak,
    };

    successMessage.value = `${presetName} preset selected.`;
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ??
      'Failed to change timer preset.';
  } finally {
    actionLoading.value = false;
  }
};

// LOAD DATA PERTAMA KALI
const initializePomodoro = async () => {
  if (initialized) return;

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    try {
      loading.value = true;

      const [
        settingsResponse,
        tasksResponse,
        activeResponse,
        historyResponse,
      ] = await Promise.all([
        api.get('/pomodoro/settings'),
        api.get('/tasks'),
        api.get('/pomodoro/active'),
        api.get('/pomodoro/sessions'),
      ]);

      const settingData =
        settingsResponse.data.settings ??
        settingsResponse.data;

      settings.value = {
        timerPreset: settingData.timerPreset ?? 'Pomodoro',
        focusDuration: settingData.focusDuration ?? 25,
        shortBreakDuration: settingData.shortBreakDuration ?? 5,
        longBreakDuration: settingData.longBreakDuration ?? 15,
        sessionsBeforeLongBreak:
          settingData.sessionsBeforeLongBreak ?? 4,
      };

      tasks.value = getListData(tasksResponse.data).filter(
        (task: Task) => task.status === 'Pending'
      );

      updateCycleProgress(getListData(historyResponse.data));

      const activeData = activeResponse.data;
      const session = getSessionFromResponse(activeData);

      if (session?.status === 'Completed') {
        await processCompletedSession(
          session,
          activeData.nextBreakType
        );
      } else if (
        session?.status === 'Running' ||
        session?.status === 'Paused'
      ) {
        activeSession.value = session;
        selectedTaskId.value = session.taskId ?? null;
        selectedMode.value = session.sessionType;

        calculateRemainingTime(session);

        if (session.status === 'Running') {
          startTimer();
        }
      } else {
        activeSession.value = null;
        remainingSeconds.value = 0;
        selectedMode.value = 'Focus';
      }

      initialized = true;
    } catch (error: any) {
      console.error('Pomodoro initialization error:', error);

      errorMessage.value =
        error.response?.data?.message ??
        'Failed to load Pomodoro data.';
    } finally {
      loading.value = false;
      initializationPromise = null;
    }
  })();

  return initializationPromise;
};

export function usePomodoroTimer() {
  return {
    tasks,
    settings,
    activeSession,
    selectedTaskId,
    selectedMode,
    remainingSeconds,
    cycleFocusCount,
    loading,
    actionLoading,
    errorMessage,
    successMessage,
    isRunning,
    isPaused,
    currentModeLabel,
    timerPercentage,
    selectedTaskName,
    formatTime,
    initializePomodoro,
    startSession,
    pauseSession,
    resumeSession,
    interruptSession,
    selectPreset,
  };
}

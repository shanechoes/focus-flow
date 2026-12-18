<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';

type GuestCyclePhase = 'focus' | 'break';
type GuestCycleState =
  | { phase: GuestCyclePhase; status: 'running'; endsAt: number }
  | { phase: GuestCyclePhase; status: 'paused'; remainingSeconds: number }
  | { phase: 'complete'; status: 'complete' };

const storageKey = 'focusflow_guest_pomodoro_cycle';
const focusDuration = 25 * 60;
const breakDuration = 5 * 60;
const cycleState = ref<GuestCycleState | null>(null);
const remainingSeconds = ref(focusDuration);
const storageError = ref('');
let timerInterval: ReturnType<typeof setInterval> | null = null;

const phaseDuration = computed(() =>
  cycleState.value?.phase === 'break' ? breakDuration : focusDuration,
);
const progress = computed(() => {
  if (!cycleState.value) return 0;
  return Math.max(
    0,
    Math.min(
      100,
      ((phaseDuration.value - remainingSeconds.value) / phaseDuration.value) *
        100,
    ),
  );
});
const phaseLabel = computed(() => {
  if (cycleState.value?.phase === 'complete') return 'Siklus selesai';
  if (cycleState.value?.phase === 'break') return 'Istirahat singkat';
  return 'Waktu fokus';
});

const formatTime = (seconds: number) => {
  const safeSeconds = Math.max(0, seconds);
  const minutes = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const stopTimer = () => {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
};

const saveCycleState = (nextState: GuestCycleState) => {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(nextState));
    cycleState.value = nextState;
    storageError.value = '';
    return true;
  } catch (error) {
    console.error('Gagal menyimpan siklus Pomodoro tamu:', error);
    storageError.value =
      'Siklus Pomodoro tidak dapat disimpan di tab ini. Periksa pengaturan penyimpanan browser.';
    return false;
  }
};

const tick = () => {
  const currentState = cycleState.value;
  if (!currentState || currentState.status !== 'running') return;

  const remaining = Math.ceil((currentState.endsAt - Date.now()) / 1000);
  if (remaining > 0) {
    remainingSeconds.value = remaining;
    return;
  }

  stopTimer();
  if (currentState.phase === 'focus') {
    const nextState: GuestCycleState = {
      phase: 'break',
      status: 'running',
      endsAt: Date.now() + breakDuration * 1000,
    };
    if (saveCycleState(nextState)) {
      remainingSeconds.value = breakDuration;
      timerInterval = setInterval(tick, 1000);
    }
    return;
  }

  remainingSeconds.value = 0;
  saveCycleState({ phase: 'complete', status: 'complete' });
};

const startCycle = () => {
  if (cycleState.value || storageError.value) return;

  const nextState: GuestCycleState = {
    phase: 'focus',
    status: 'running',
    endsAt: Date.now() + focusDuration * 1000,
  };
  if (saveCycleState(nextState)) {
    remainingSeconds.value = focusDuration;
    timerInterval = setInterval(tick, 1000);
  }
};

const pauseCycle = () => {
  const currentState = cycleState.value;
  if (!currentState || currentState.status !== 'running') return;

  stopTimer();
  const remaining = Math.max(
    0,
    Math.ceil((currentState.endsAt - Date.now()) / 1000),
  );
  const nextState: GuestCycleState = {
    phase: currentState.phase,
    status: 'paused',
    remainingSeconds: remaining,
  };
  if (saveCycleState(nextState)) remainingSeconds.value = remaining;
};

const resumeCycle = () => {
  const currentState = cycleState.value;
  if (!currentState || currentState.status !== 'paused') return;

  const nextState: GuestCycleState = {
    phase: currentState.phase,
    status: 'running',
    endsAt: Date.now() + currentState.remainingSeconds * 1000,
  };
  if (saveCycleState(nextState)) {
    remainingSeconds.value = currentState.remainingSeconds;
    timerInterval = setInterval(tick, 1000);
  }
};

const isStoredCycleState = (value: unknown): value is GuestCycleState => {
  if (!value || typeof value !== 'object') return false;
  const state = value as Record<string, unknown>;

  if (state.phase === 'complete') return state.status === 'complete';
  if (state.phase !== 'focus' && state.phase !== 'break') return false;
  if (state.status === 'running') {
    return typeof state.endsAt === 'number' && Number.isFinite(state.endsAt);
  }
  if (state.status !== 'paused') return false;

  const maxDuration = state.phase === 'focus' ? focusDuration : breakDuration;
  return (
    typeof state.remainingSeconds === 'number' &&
    Number.isInteger(state.remainingSeconds) &&
    state.remainingSeconds >= 0 &&
    state.remainingSeconds <= maxDuration
  );
};

onMounted(() => {
  try {
    const storedState = sessionStorage.getItem(storageKey);
    if (!storedState) return;

    const parsedState: unknown = JSON.parse(storedState);
    if (!isStoredCycleState(parsedState)) {
      throw new Error('Data siklus Pomodoro tamu tidak valid.');
    }

    cycleState.value = parsedState;
    if (parsedState.status === 'running') {
      tick();
      if (cycleState.value?.status === 'running' && !timerInterval) {
        timerInterval = setInterval(tick, 1000);
      }
    } else if (parsedState.status === 'paused') {
      remainingSeconds.value = parsedState.remainingSeconds;
    }
  } catch (error) {
    console.error('Gagal memuat siklus Pomodoro tamu:', error);
    storageError.value =
      error instanceof Error
        ? error.message
        : 'Siklus Pomodoro tamu tidak dapat dimuat.';
  }
});

onUnmounted(stopTimer);
</script>

<template>
  <section class="guest-pomodoro">
    <div class="pomodoro-heading">
      <div>
        <p class="eyebrow">COBA POMODORO</p>
        <h2>Fokus, lalu istirahat</h2>
        <p class="pomodoro-intro">
          Coba satu siklus gratis: 25 menit fokus dan 5 menit istirahat.
        </p>
      </div>
      <span class="cycle-limit">1 siklus per tab</span>
    </div>

    <div class="timer-panel">
      <span class="timer-icon">
        {{ cycleState?.phase === 'break' ? '☕' : '🍅' }}
      </span>
      <p class="phase-label">{{ phaseLabel }}</p>
      <strong class="timer-display">{{ formatTime(remainingSeconds) }}</strong>

      <div
        class="progress-track"
        role="progressbar"
        :aria-valuenow="Math.round(progress)"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-label="`Progres ${phaseLabel}`"
      >
        <div class="progress-fill" :style="{ width: `${progress}%` }"></div>
      </div>

      <p class="timer-message">
        {{
          cycleState?.status === 'complete'
            ? 'Siklus tamu selesai. Daftar untuk melanjutkan fokus dan menyimpan riwayat.'
            : cycleState?.phase === 'break'
              ? 'Waktu fokus selesai. Nikmati istirahat singkatmu.'
              : cycleState?.status === 'paused'
                ? 'Timer dijeda. Lanjutkan saat siap.'
                : cycleState?.status === 'running'
                  ? 'Satu siklus fokus sedang berjalan.'
                  : 'Mulai timer untuk mencoba satu siklus Pomodoro.'
        }}
      </p>

      <div class="timer-actions">
        <button
          v-if="!cycleState"
          type="button"
          class="primary-button"
          :disabled="!!storageError"
          @click="startCycle"
        >
          Mulai siklus
        </button>
        <button
          v-else-if="cycleState.status === 'running'"
          type="button"
          class="primary-button"
          @click="pauseCycle"
        >
          Jeda
        </button>
        <button
          v-else-if="cycleState.status === 'paused'"
          type="button"
          class="primary-button"
          @click="resumeCycle"
        >
          Lanjutkan
        </button>
        <RouterLink
          v-else
          class="primary-button"
          to="/register"
        >
          Daftar untuk lanjut
        </RouterLink>
      </div>

      <p v-if="storageError" class="timer-error" role="alert">
        {{ storageError }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.guest-pomodoro {
  margin: 22px 0;
  padding: 20px;
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: var(--bg-card);
}

.pomodoro-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.eyebrow {
  color: #a96559;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.2px;
}

.pomodoro-heading h2 {
  margin-top: 6px;
  font-size: 17px;
}

.pomodoro-intro {
  margin-top: 6px;
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.6;
}

.cycle-limit {
  flex: 0 0 auto;
  padding: 7px 9px;
  border-radius: 20px;
  background: var(--bg-soft);
  color: var(--text-secondary);
  font-size: 10px;
  font-weight: 600;
}

.timer-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 18px;
  padding: 20px 14px;
  border-radius: 10px;
  background: var(--bg-soft);
  text-align: center;
}

.timer-icon {
  font-size: 30px;
}

.phase-label {
  margin-top: 7px;
  color: #a96559;
  font-size: 11px;
  font-weight: 700;
}

.timer-display {
  margin-top: 4px;
  color: var(--text-main);
  font-size: clamp(36px, 8vw, 48px);
  font-variant-numeric: tabular-nums;
  letter-spacing: 2px;
}

.progress-track {
  width: min(100%, 360px);
  height: 6px;
  margin-top: 12px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--border-color);
}

.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: var(--accent-color);
  transition: width 0.4s linear;
}

.timer-message {
  margin-top: 12px;
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.5;
}

.timer-actions {
  margin-top: 14px;
}

.primary-button {
  display: inline-flex;
  justify-content: center;
  border: 0;
  border-radius: 8px;
  padding: 10px 16px;
  background: #ad665b;
  color: white;
  font-size: 11px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}

.primary-button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.timer-error {
  margin-top: 12px;
  color: #a44f47;
  font-size: 11px;
}

@media (max-width: 480px) {
  .guest-pomodoro {
    padding: 15px;
  }

  .cycle-limit {
    font-size: 9px;
  }
}
</style>

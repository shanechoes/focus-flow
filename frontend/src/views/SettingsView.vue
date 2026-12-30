<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import api from "../services/api";
import { useMusicStore } from "../stores/music";
import { useAuthStore } from "../stores/auth";

import {
  setTimerSoundEnabled,
  setTimerSoundVolume,
  prepareTimerSound,
  playTimerTransitionSound,
} from "../utils/timerSound";

type TimerPreset = "Pomodoro" | "Reading" | "Sprint" | "Custom";
type Theme = "Light" | "Dark";

interface PomodoroSettings {
  timerPreset: TimerPreset;
  focusDuration: number;
  shortBreakDuration: number;
  longBreakDuration: number;
  sessionsBeforeLongBreak: number;
}

const loading = ref(true);
const savingPomodoro = ref(false);
const musicStore = useMusicStore();
const authStore = useAuthStore();
const isAdmin = computed(() => authStore.user?.role === "Admin");
const savingTheme = ref(false);

const savingSound = ref(false);

// Sound Settings
const soundEnabled = ref(true);
const soundVolume = ref(50);

const SOUND_STORAGE_KEY = "focusflow_sound_settings";

const errorMessage = ref("");
const successMessage = ref("");

const theme = ref<Theme>("Light");

// Menerapkan tema ke seluruh aplikasi
const applyTheme = (selectedTheme: Theme) => {
  document.documentElement.classList.remove("light-theme", "dark-theme");

  document.documentElement.classList.add(
    selectedTheme === "Dark" ? "dark-theme" : "light-theme",
  );
};

const pomodoroSettings = ref<PomodoroSettings>({
  timerPreset: "Pomodoro",
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  sessionsBeforeLongBreak: 4,
});
const savedCustomSettings = ref<Omit<PomodoroSettings, "timerPreset">>({
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  sessionsBeforeLongBreak: 4,
});

const presetConfigurations: Record<
  Exclude<TimerPreset, "Custom">,
  Omit<PomodoroSettings, "timerPreset">
> = {
  Pomodoro: {
    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
    sessionsBeforeLongBreak: 4,
  },
  Reading: {
    focusDuration: 60,
    shortBreakDuration: 5,
    longBreakDuration: 20,
    sessionsBeforeLongBreak: 3,
  },
  Sprint: {
    focusDuration: 15,
    shortBreakDuration: 3,
    longBreakDuration: 10,
    sessionsBeforeLongBreak: 4,
  },
};

const loadSettings = async () => {
  loading.value = true;
  errorMessage.value = "";

  try {
    const themeResponse = await api.get("/settings");

    theme.value = themeResponse.data.theme;
    applyTheme(theme.value);

    if (!isAdmin.value) {
      const pomodoroResponse = await api.get("/pomodoro/settings");
      const loadedSettings = pomodoroResponse.data;
      const customSettings = loadedSettings.customSettings ?? loadedSettings;
      const timerPreset = loadedSettings.timerPreset as TimerPreset;
      savedCustomSettings.value = {
        focusDuration: customSettings.focusDuration,
        shortBreakDuration: customSettings.shortBreakDuration,
        longBreakDuration: customSettings.longBreakDuration,
        sessionsBeforeLongBreak: customSettings.sessionsBeforeLongBreak,
      };
      pomodoroSettings.value = {
        timerPreset,
        ...(timerPreset === "Custom"
          ? savedCustomSettings.value
          : presetConfigurations[timerPreset]),
      };
    }
  } catch (error) {
    console.error("Failed to load settings:", error);
    errorMessage.value = "Failed to load settings. Please try again.";
  } finally {
    loading.value = false;
  }
};

const selectPreset = (preset: TimerPreset) => {
  if (pomodoroSettings.value.timerPreset === "Custom") {
    savedCustomSettings.value = {
      focusDuration: pomodoroSettings.value.focusDuration,
      shortBreakDuration: pomodoroSettings.value.shortBreakDuration,
      longBreakDuration: pomodoroSettings.value.longBreakDuration,
      sessionsBeforeLongBreak: pomodoroSettings.value.sessionsBeforeLongBreak,
    };
  }

  pomodoroSettings.value.timerPreset = preset;

  Object.assign(
    pomodoroSettings.value,
    preset === "Custom"
      ? savedCustomSettings.value
      : presetConfigurations[preset],
  );
};

const savePomodoroSettings = async () => {
  successMessage.value = "";
  errorMessage.value = "";

  const settings = pomodoroSettings.value;

  if (
    !Number.isInteger(settings.focusDuration) ||
    settings.focusDuration < 1 ||
    settings.focusDuration > 180
  ) {
    errorMessage.value = "Focus duration must be between 1–180 minutes.";
    return;
  }

  if (
    !Number.isInteger(settings.shortBreakDuration) ||
    settings.shortBreakDuration < 1 ||
    settings.shortBreakDuration > 60
  ) {
    errorMessage.value = "Short break must be between 1–60 minutes.";
    return;
  }

  if (
    !Number.isInteger(settings.longBreakDuration) ||
    settings.longBreakDuration < 1 ||
    settings.longBreakDuration > 120
  ) {
    errorMessage.value = "Long break must be between 1–120 minutes.";
    return;
  }

  if (
    !Number.isInteger(settings.sessionsBeforeLongBreak) ||
    settings.sessionsBeforeLongBreak < 1 ||
    settings.sessionsBeforeLongBreak > 10
  ) {
    errorMessage.value = "Number of sessions must be between 1–10.";
    return;
  }

  savingPomodoro.value = true;

  try {
    const payload =
      settings.timerPreset === "Custom"
        ? {
            timerPreset: settings.timerPreset,
            focusDuration: settings.focusDuration,
            shortBreakDuration: settings.shortBreakDuration,
            longBreakDuration: settings.longBreakDuration,
            sessionsBeforeLongBreak: settings.sessionsBeforeLongBreak,
          }
        : { timerPreset: settings.timerPreset };

    await api.patch("/pomodoro/settings", payload);

    if (settings.timerPreset === "Custom") {
      savedCustomSettings.value = {
        focusDuration: settings.focusDuration,
        shortBreakDuration: settings.shortBreakDuration,
        longBreakDuration: settings.longBreakDuration,
        sessionsBeforeLongBreak: settings.sessionsBeforeLongBreak,
      };
    }

    successMessage.value = "Pomodoro settings saved successfully.";
  } catch (error: any) {
    console.error("Failed to save Pomodoro settings:", error);

    errorMessage.value =
      error.response?.data?.message || "Failed to save Pomodoro settings.";
  } finally {
    savingPomodoro.value = false;
  }
};

const saveTheme = async () => {
  successMessage.value = "";
  errorMessage.value = "";
  savingTheme.value = true;

  try {
    await api.patch("/settings", {
      theme: theme.value,
    });

    applyTheme(theme.value);

    successMessage.value = "Theme saved successfully.";
  } catch (error: any) {
    console.error("Failed to save theme:", error);

    errorMessage.value =
      error.response?.data?.message || "Failed to save theme.";
  } finally {
    savingTheme.value = false;
  }
};

// Mengambil pengaturan suara dari localStorage
const loadSoundSettings = () => {
  try {
    const savedSettings = localStorage.getItem(SOUND_STORAGE_KEY);

    if (savedSettings) {
      const parsedSettings = JSON.parse(savedSettings);

      soundEnabled.value =
        typeof parsedSettings.enabled === "boolean"
          ? parsedSettings.enabled
          : true;

      soundVolume.value =
        typeof parsedSettings.volume === "number"
          ? Math.min(100, Math.max(0, parsedSettings.volume))
          : 50;
    }

    // Terapkan pengaturan ke sistem suara timer
    setTimerSoundEnabled(soundEnabled.value);
    setTimerSoundVolume(soundVolume.value);
  } catch (error) {
    console.error("Gagal mengambil Sound Settings:", error);
  }
};

// Mengubah status suara
const toggleSound = () => {
  setTimerSoundEnabled(soundEnabled.value);
};

// Mengubah volume suara
const updateSoundVolume = () => {
  setTimerSoundVolume(soundVolume.value);
};

// Menyimpan Sound Settings
const saveSoundSettings = () => {
  successMessage.value = "";
  errorMessage.value = "";
  savingSound.value = true;

  try {
    const settings = {
      enabled: soundEnabled.value,
      volume: soundVolume.value,
    };

    localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(settings));

    setTimerSoundEnabled(soundEnabled.value);
    setTimerSoundVolume(soundVolume.value);

    successMessage.value = "Sound settings saved successfully.";
  } catch (error) {
    console.error("Failed to save sound settings:", error);

    errorMessage.value = "Failed to save sound settings in your browser.";
  } finally {
    savingSound.value = false;
  }
};

// Menguji suara timer
const testSound = async () => {
  try {
    await prepareTimerSound();
    await playTimerTransitionSound();
  } catch (error) {
    console.error("Gagal menguji suara timer:", error);
  }
};

onMounted(() => {
  loadSettings();
  if (!isAdmin.value) {
    loadSoundSettings();
  }
});
</script>

<template>
  <div class="settings-page">
    <!-- HEADER -->
    <header class="settings-header">
      <div>
        <p class="eyebrow">PERSONALIZE YOUR EXPERIENCE</p>
        <h1>Settings</h1>
        <p class="subtitle">Manage your preferences and customize VeloTask.</p>
      </div>

      <button class="refresh-button" @click="loadSettings" :disabled="loading">
        ↻ Refresh
      </button>
    </header>

    <!-- LOADING -->
    <div v-if="loading" class="message">Loading your settings...</div>

    <template v-else>
      <!-- ALERT -->
      <div v-if="errorMessage" class="error-message">
        {{ errorMessage }}
      </div>

      <div v-if="successMessage" class="success-message">
        ✓ {{ successMessage }}
      </div>

      <!-- POMODORO SETTINGS -->
      <section v-if="!isAdmin" class="settings-section">
        <div class="section-heading">
          <div>
            <h2>Pomodoro Settings</h2>
            <span>Customize your focus and break sessions.</span>
          </div>

          <div class="section-icon purple">◷</div>
        </div>

        <!-- PRESET -->
        <div class="setting-group">
          <label>Timer Preset</label>

          <div class="preset-grid">
            <button
              v-for="preset in ['Pomodoro', 'Reading', 'Sprint', 'Custom']"
              :key="preset"
              type="button"
              class="preset-card"
              :class="{
                selected: pomodoroSettings.timerPreset === preset,
              }"
              @click="selectPreset(preset as TimerPreset)"
            >
              <span class="preset-icon">
                {{
                  preset === "Pomodoro"
                    ? "🍅"
                    : preset === "Reading"
                      ? "📖"
                      : preset === "Sprint"
                        ? "⚡"
                        : "⚙"
                }}
              </span>

              <strong>{{ preset }}</strong>

              <span class="preset-description">
                {{
                  preset === "Pomodoro"
                    ? "25 / 5 / 15 min"
                    : preset === "Reading"
                      ? "60 / 5 / 20 min"
                      : preset === "Sprint"
                        ? "15 / 3 / 10 min"
                        : "Your own settings"
                }}
              </span>

              <span
                v-if="pomodoroSettings.timerPreset === preset"
                class="selected-label"
              >
                ✓ Selected
              </span>
            </button>
          </div>
        </div>

        <!-- DURATIONS -->
        <div class="setting-group">
          <div class="setting-title">
            <label>Session Duration</label>
            <span>
              {{
                pomodoroSettings.timerPreset === "Custom"
                  ? "Customize your durations"
                  : "Preset duration"
              }}
            </span>
          </div>

          <div class="duration-grid">
            <div class="duration-card">
              <div class="duration-icon peach">🍅</div>
              <label for="focusDuration">Focus Duration</label>

              <div class="duration-input">
                <input
                  id="focusDuration"
                  v-model.number="pomodoroSettings.focusDuration"
                  type="number"
                  min="1"
                  max="180"
                  :disabled="pomodoroSettings.timerPreset !== 'Custom'"
                />
                <span>min</span>
              </div>

              <small>1–180 minutes</small>
            </div>

            <div class="duration-card">
              <div class="duration-icon green">☕</div>
              <label for="shortBreakDuration">Short Break</label>

              <div class="duration-input">
                <input
                  id="shortBreakDuration"
                  v-model.number="pomodoroSettings.shortBreakDuration"
                  type="number"
                  min="1"
                  max="60"
                  :disabled="pomodoroSettings.timerPreset !== 'Custom'"
                />
                <span>min</span>
              </div>

              <small>1–60 minutes</small>
            </div>

            <div class="duration-card">
              <div class="duration-icon purple">🌿</div>
              <label for="longBreakDuration">Long Break</label>

              <div class="duration-input">
                <input
                  id="longBreakDuration"
                  v-model.number="pomodoroSettings.longBreakDuration"
                  type="number"
                  min="1"
                  max="120"
                  :disabled="pomodoroSettings.timerPreset !== 'Custom'"
                />
                <span>min</span>
              </div>

              <small>1–120 minutes</small>
            </div>
          </div>
        </div>

        <!-- LONG BREAK INTERVAL -->
        <div class="setting-group">
          <label for="sessionsBeforeLongBreak">
            Sessions Before Long Break
          </label>

          <p class="field-description">
            Number of completed Focus sessions before taking a Long Break.
          </p>

          <div class="interval-control">
            <button
              type="button"
              @click="
                pomodoroSettings.sessionsBeforeLongBreak = Math.max(
                  1,
                  pomodoroSettings.sessionsBeforeLongBreak - 1,
                )
              "
              :disabled="
                pomodoroSettings.timerPreset !== 'Custom' ||
                pomodoroSettings.sessionsBeforeLongBreak <= 1
              "
            >
              −
            </button>

            <strong>
              {{ pomodoroSettings.sessionsBeforeLongBreak }}
            </strong>

            <button
              type="button"
              @click="
                pomodoroSettings.sessionsBeforeLongBreak = Math.min(
                  10,
                  pomodoroSettings.sessionsBeforeLongBreak + 1,
                )
              "
              :disabled="
                pomodoroSettings.timerPreset !== 'Custom' ||
                pomodoroSettings.sessionsBeforeLongBreak >= 10
              "
            >
              +
            </button>

            <span>Focus sessions</span>
          </div>
        </div>

        <div class="section-footer">
          <span>Changes will be applied to your next session.</span>

          <button
            class="save-button"
            @click="savePomodoroSettings"
            :disabled="savingPomodoro"
          >
            {{ savingPomodoro ? "Saving..." : "Save Changes" }}
          </button>
        </div>
      </section>

      <!-- SOUND SETTINGS -->
      <section v-if="!isAdmin" class="settings-section">
        <div class="section-heading">
          <div>
            <h2>Sound Settings</h2>
            <span>Manage your timer notification sounds.</span>
          </div>

          <div class="section-icon peach">🔔</div>
        </div>

        <!-- SOUND TOGGLE -->
        <div class="sound-setting-row">
          <div class="sound-info">
            <strong>Timer Notification Sound</strong>
            <span> Play a notification when a timer session ends. </span>
          </div>

          <label class="switch">
            <input
              v-model="soundEnabled"
              type="checkbox"
              @change="toggleSound"
            />

            <span class="switch-slider"></span>
          </label>
        </div>

        <!-- VOLUME -->
        <div class="setting-group">
          <div class="volume-heading">
            <label for="soundVolume">Sound Volume</label>

            <strong>{{ soundVolume }}%</strong>
          </div>

          <input
            id="soundVolume"
            v-model.number="soundVolume"
            class="volume-slider"
            type="range"
            min="0"
            max="100"
            step="1"
            :disabled="!soundEnabled"
            @input="updateSoundVolume"
          />

          <div class="volume-labels">
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
          </div>
        </div>

        <!-- TEST SOUND -->
        <div class="sound-test-area">
          <div>
            <strong>Test Notification Sound</strong>
            <p>Preview the notification sound using your current volume.</p>
          </div>

          <button
            type="button"
            class="test-sound-button"
            :disabled="!soundEnabled || soundVolume === 0"
            @click="testSound"
          >
            🔔 Test Sound
          </button>
        </div>

        <!-- SAVE -->
        <div class="section-footer">
          <span>Sound preferences are saved in this browser.</span>

          <button
            class="save-button"
            @click="saveSoundSettings"
            :disabled="savingSound"
          >
            {{ savingSound ? "Saving..." : "Save Sound Settings" }}
          </button>
        </div>
      </section>

      <!-- APPEARANCE -->
      <section class="settings-section">
        <div class="section-heading">
          <div>
            <h2>Appearance</h2>
            <span>Choose your preferred application theme.</span>
          </div>

          <div class="section-icon yellow">◐</div>
        </div>

        <div class="setting-group">
          <label>Application Theme</label>

          <div class="theme-grid">
            <button
              type="button"
              class="theme-card"
              :class="{ selected: theme === 'Light' }"
              @click="theme = 'Light'"
            >
              <div class="theme-preview light-preview">
                <span></span>
                <span></span>
                <span></span>
              </div>

              <strong>☀ Light Mode</strong>

              <small>Clean and bright appearance</small>
            </button>

            <button
              type="button"
              class="theme-card"
              :class="{ selected: theme === 'Dark' }"
              @click="theme = 'Dark'"
            >
              <div class="theme-preview dark-preview">
                <span></span>
                <span></span>
                <span></span>
              </div>

              <strong>☾ Dark Mode</strong>

              <small>Comfortable in low light</small>
            </button>
          </div>
        </div>

        <div class="section-footer">
          <span>Save your preferred appearance.</span>

          <button
            class="save-button"
            @click="saveTheme"
            :disabled="savingTheme"
          >
            {{ savingTheme ? "Saving..." : "Save Theme" }}
          </button>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.settings-page {
  width: 100%;
  color: var(--text-main);
}

.settings-header {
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

.settings-header h1 {
  font-size: 28px;
  font-weight: 700;
  color: var(--text-main);
}

.subtitle {
  color: var(--text-muted);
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

.refresh-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.settings-section {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  padding: 22px;
  margin-bottom: 22px;
}

.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 25px;
  gap: 10px;
}

.section-heading h2 {
  font-size: 16px;
  margin-bottom: 5px;
  color: var(--text-main);
}

.section-heading span {
  color: var(--text-muted);
  font-size: 10px;
}

.section-icon {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  font-size: 19px;
}

.purple {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.yellow {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.peach {
  background: var(--bg-accent);
  color: var(--accent-color);
}

.green {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.setting-group {
  margin-top: 25px;
}

.setting-group > label,
.setting-title > label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 12px;
  color: var(--text-main);
}

.setting-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.setting-title > span {
  font-size: 10px;
  color: var(--text-muted);
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.preset-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  gap: 9px;
  padding: 15px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  cursor: pointer;
  color: var(--text-main);
  transition: 0.2s;
}

.preset-card:hover,
.theme-card:hover {
  border-color: var(--accent-color);
}

.preset-card.selected,
.theme-card.selected {
  border: 1.5px solid var(--accent-color);
  background: var(--bg-accent);
}

.preset-icon {
  font-size: 24px;
}

.preset-card strong {
  font-size: 12px;
  color: var(--text-main);
}

.preset-description {
  font-size: 9px;
  color: var(--text-muted);
}

.selected-label {
  font-size: 9px;
  color: var(--accent-color);
  font-weight: 700;
}

.duration-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 13px;
}

.duration-card {
  background: var(--bg-soft);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 15px;
}

.duration-icon {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  margin-bottom: 13px;
}

.duration-card > label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  margin-bottom: 12px;
  color: var(--text-main);
}

.duration-input {
  display: flex;
  align-items: center;
  gap: 7px;
}

.duration-input input {
  width: 65px;
  min-width: 0;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 9px;
  font-size: 13px;
  color: var(--text-main);
  background: var(--bg-card);
}

.duration-input input:disabled {
  background: var(--bg-soft);
  color: var(--text-muted);
}

.duration-input span {
  color: var(--text-muted);
  font-size: 10px;
}

.duration-card small {
  display: block;
  margin-top: 9px;
  color: var(--text-muted);
  font-size: 9px;
}

.field-description {
  color: var(--text-secondary);
  font-size: 10px;
  margin: -5px 0 13px;
}

.interval-control {
  display: flex;
  align-items: center;
  gap: 15px;
}

.interval-control button {
  width: 32px;
  height: 32px;
  border: 1px solid var(--border-color);
  background: var(--bg-card);
  border-radius: 8px;
  color: var(--text-secondary);
  font-size: 17px;
  cursor: pointer;
}

.interval-control button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.interval-control strong {
  font-size: 15px;
  min-width: 15px;
  text-align: center;
  color: var(--text-main);
}

.interval-control span {
  color: var(--text-secondary);
  font-size: 10px;
}

.section-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  border-top: 1px solid var(--border-color);
  padding-top: 18px;
  margin-top: 25px;
}

.section-footer > span {
  color: var(--text-muted);
  font-size: 10px;
}

.save-button {
  border: none;
  background: var(--accent-color);
  color: var(--bg-card);
  padding: 11px 17px;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.save-button:hover {
  background: var(--accent-color);
}

.save-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.theme-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 15px;
}

.theme-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 14px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 9px;
  cursor: pointer;
  color: var(--text-main);
}

.theme-card strong {
  font-size: 11px;
  color: var(--text-main);
}

.theme-card small {
  color: var(--text-muted);
  font-size: 9px;
}

.theme-preview {
  height: 75px;
  width: 100%;
  border-radius: 8px;
  padding: 10px;
  display: flex;
  gap: 7px;
}

.theme-preview span {
  display: block;
  border-radius: 4px;
}

.light-preview {
  background: #faf9f6;
}

.light-preview span:first-child {
  width: 20%;
  background: #faf6f2;
}

.light-preview span:nth-child(2) {
  width: 45%;
  background: white;
}

.light-preview span:last-child {
  flex: 1;
  background: #fff0ed;
}

.dark-preview {
  background: #20212b;
}

.dark-preview span:first-child {
  width: 20%;
  background: #30313e;
}

.dark-preview span:nth-child(2) {
  width: 45%;
  background: #292a36;
}

.dark-preview span:last-child {
  flex: 1;
  background: #40313a;
}

.message,
.error-message,
.success-message {
  padding: 15px 18px;
  border-radius: 10px;
  font-size: 11px;
  margin-bottom: 18px;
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

.success-message {
  background: var(--bg-soft);
  color: var(--text-secondary);
}

/* SOUND SETTINGS */

.sound-setting-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  padding: 16px;
  background: var(--bg-soft);
  border: 1px solid var(--border-color);
  border-radius: 11px;
}

.sound-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sound-info strong {
  font-size: 11px;
  color: var(--text-main);
}

.sound-info span {
  color: var(--text-muted);
  font-size: 10px;
}

/* TOGGLE SWITCH */

.switch {
  position: relative;
  display: inline-block;
  width: 42px;
  height: 23px;
  flex-shrink: 0;
}

.switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.switch-slider {
  position: absolute;
  cursor: pointer;
  inset: 0;
  background: var(--border-color);
  border-radius: 20px;
  transition: 0.2s;
}

.switch-slider::before {
  position: absolute;
  content: "";
  height: 17px;
  width: 17px;
  left: 3px;
  bottom: 3px;
  background: var(--bg-card);
  border-radius: 50%;
  transition: 0.2s;
}

.switch input:checked + .switch-slider {
  background: var(--accent-color);
}

.switch input:checked + .switch-slider::before {
  transform: translateX(19px);
}

/* VOLUME */

.volume-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}

.volume-heading label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-main);
}

.volume-heading strong {
  color: var(--accent-color);
  font-size: 12px;
}

.volume-slider {
  width: 100%;
  accent-color: var(--accent-color);
  cursor: pointer;
}

.volume-slider:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.volume-labels {
  display: flex;
  justify-content: space-between;
  color: var(--text-muted);
  font-size: 9px;
  margin-top: 5px;
}

/* TEST SOUND */

.sound-test-area {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  padding: 16px;
  margin-top: 22px;
  background: var(--bg-accent);
  border: 1px solid var(--border-color);
  border-radius: 11px;
}

.sound-test-area strong {
  font-size: 11px;
  color: var(--text-main);
}

.sound-test-area p {
  color: var(--text-secondary);
  font-size: 10px;
  margin-top: 6px;
}

.test-sound-button {
  border: 1px solid var(--border-color);
  background: var(--bg-card);
  color: var(--accent-color);
  padding: 10px 13px;
  border-radius: 9px;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.test-sound-button:hover {
  background: var(--bg-accent);
}

.test-sound-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

@media (max-width: 800px) {
  .preset-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .settings-header h1 {
    font-size: 23px;
  }

  .settings-section {
    padding: 16px;
  }

  .duration-grid {
    grid-template-columns: 1fr;
  }

  .section-footer {
    align-items: flex-start;
    flex-direction: column;
  }

  .theme-grid {
    grid-template-columns: 1fr;
  }
}
</style>


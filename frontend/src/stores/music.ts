import { defineStore } from "pinia";
import api from "../services/api";

export interface CurrentMusic {
  id: number | string;
  title: string;
  artist: string;
  type: "youtube" | "local";
  thumbnail: string | null;
  videoId?: string;
}

const legacySavedMusicKey = "focusflow-current-music";
const getSavedMusicKey = (userId: number) =>
  `${legacySavedMusicKey}:${userId}`;
const lastYouTubeMusicKey = "focusflow-last-youtube-music";
const timerSyncKey = "focusflow-sync-music-with-timer";

const loadTimerSyncPreference = () => {
  try {
    return localStorage.getItem(timerSyncKey) !== "false";
  } catch {
    return true;
  }
};

const isCurrentMusic = (value: unknown): value is CurrentMusic => {
  if (!value || typeof value !== "object") return false;

  const music = value as Partial<CurrentMusic>;
  return (
    (typeof music.id === "number" || typeof music.id === "string") &&
    typeof music.title === "string" &&
    typeof music.artist === "string" &&
    (music.type === "youtube" || music.type === "local") &&
    (typeof music.thumbnail === "string" || music.thumbnail === null) &&
    (music.type !== "youtube" || typeof music.videoId === "string")
  );
};

const loadSavedMusic = (userId: number): CurrentMusic | null => {
  try {
    const saved = localStorage.getItem(getSavedMusicKey(userId));
    if (!saved) return null;

    const music: unknown = JSON.parse(saved);
    return isCurrentMusic(music) ? music : null;
  } catch {
    return null;
  }
};

let musicSelectionPromise: Promise<void> | null = null;

const getYouTubeQueryForFocusDuration = (focusDuration: number) => {
  if (focusDuration <= 15) return "lofi hip hop focus";
  if (focusDuration <= 25) return "lofi study music";
  if (focusDuration <= 45) return "deep focus music";
  if (focusDuration <= 60) return "one hour concentration music";
  if (focusDuration <= 90) return "long deep work music";
  return "two hour deep focus music";
};

export const useMusicStore = defineStore("music", {
  state: () => ({
    currentMusic: null as CurrentMusic | null,
    isPlaying: false,
    syncWithTimer: loadTimerSyncPreference(),
    currentTime: 0,
    duration: 0,
    activeUserId: null as number | null,
  }),

  actions: {
    restoreLastPlayedMusic(userId: number) {
      this.activeUserId = userId;
      this.currentMusic = loadSavedMusic(userId);
      this.isPlaying = false;
      this.currentTime = 0;
      this.duration = 0;
      localStorage.removeItem(legacySavedMusicKey);
    },

    setCurrentMusic(music: CurrentMusic) {
      this.currentMusic = music;
      this.isPlaying = true;
      this.currentTime = 0;
      this.duration = 0;
      if (this.activeUserId !== null) {
        localStorage.setItem(
          getSavedMusicKey(this.activeUserId),
          JSON.stringify(music),
        );
      }
    },

    setPlayingStatus(status: boolean) {
      this.isPlaying = status;
    },

    setSyncWithTimer(enabled: boolean) {
      this.syncWithTimer = enabled;
      localStorage.setItem(timerSyncKey, String(enabled));
    },

    updateProgress(currentTime: number, duration: number) {
      this.currentTime = currentTime;
      this.duration = duration;
    },

    clearCurrentMusic() {
      this.currentMusic = null;
      this.isPlaying = false;
      this.currentTime = 0;
      this.duration = 0;
    },

    deactivateUser() {
      this.clearCurrentMusic();
      this.activeUserId = null;
    },

    async startRandomYouTubeMusic(
      focusDuration: number,
      running = true,
    ) {
      if (musicSelectionPromise) {
        await musicSelectionPromise;
      }

      musicSelectionPromise = (async () => {
        try {
          const response = await api.get("/music/youtube/search", {
            params: {
              q: getYouTubeQueryForFocusDuration(focusDuration),
            },
          });

          const items = Array.isArray(response.data.items)
            ? response.data.items
            : [];
          const validItems = items.filter(
            (item: { videoId?: string }) => Boolean(item.videoId),
          );

          if (validItems.length === 0) return;

          const lastVideoId =
            localStorage.getItem(lastYouTubeMusicKey);
          const availableItems =
            validItems.filter(
              (item: { videoId?: string }) =>
                item.videoId !== lastVideoId,
            );
          const candidates =
            availableItems.length > 0
              ? availableItems
              : validItems;
          const randomIndex = Math.floor(
            Math.random() * candidates.length,
          );
          const music = candidates[randomIndex];

          this.setCurrentMusic({
            id: music.videoId,
            title: music.title,
            artist: music.channelTitle ?? "YouTube",
            type: "youtube",
            thumbnail: music.thumbnail ?? null,
            videoId: music.videoId,
          });
          localStorage.setItem(
            lastYouTubeMusicKey,
            String(music.videoId),
          );
          this.setPlayingStatus(running);
        } catch (error) {
          console.error("Failed to select random YouTube music:", error);
        }
      })();

      await musicSelectionPromise;
      musicSelectionPromise = null;
    },

  },
});

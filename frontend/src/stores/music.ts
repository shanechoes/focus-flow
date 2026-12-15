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

const savedMusicKey = "focusflow-current-music";
const lastYouTubeMusicKey = "focusflow-last-youtube-music";
const timerSyncKey = "focusflow-sync-music-with-timer";

const loadTimerSyncPreference = () => {
  try {
    return localStorage.getItem(timerSyncKey) !== "false";
  } catch {
    return true;
  }
};

const loadSavedMusic = (): CurrentMusic | null => {
  try {
    const saved = localStorage.getItem(savedMusicKey);
    return saved ? (JSON.parse(saved) as CurrentMusic) : null;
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
    currentMusic: loadSavedMusic(),
    isPlaying: false,
    syncWithTimer: loadTimerSyncPreference(),
    currentTime: 0,
    duration: 0,
  }),

  actions: {
    setCurrentMusic(music: CurrentMusic) {
      this.currentMusic = music;
      this.isPlaying = true;
      this.currentTime = 0;
      this.duration = 0;
      localStorage.setItem(savedMusicKey, JSON.stringify(music));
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
      localStorage.removeItem(savedMusicKey);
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

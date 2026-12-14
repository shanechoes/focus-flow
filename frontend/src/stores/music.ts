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
const focusDurationKey = "focusflow-focus-duration";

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
  if (focusDuration <= 15) return "lofi 15 minute focus music";
  if (focusDuration <= 25) return "lofi 25 minute focus music";
  if (focusDuration <= 45) return "lofi 45 minute study music";
  if (focusDuration <= 60) return "1 hour lofi focus music";
  if (focusDuration <= 90) return "90 minute deep work music";
  return "2 hour deep focus study music";
};

export const useMusicStore = defineStore("music", {
  state: () => ({
    currentMusic: loadSavedMusic(),
    isPlaying: false,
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

    async syncMusicForFocusDuration(
      focusDuration: number,
      running = true,
    ) {
      const savedFocusDuration = localStorage.getItem(focusDurationKey);

      if (savedFocusDuration === String(focusDuration)) {
        this.setPlayingStatus(running);
        return;
      }

      if (!savedFocusDuration) {
        localStorage.setItem(focusDurationKey, String(focusDuration));
        return;
      }

      localStorage.setItem(focusDurationKey, String(focusDuration));
      this.clearCurrentMusic();

      if (musicSelectionPromise) {
        await musicSelectionPromise;
      }

      musicSelectionPromise = (async () => {
        try {
          const bucketIndex = Math.max(0, focusDuration - 1);
          const personalResponse = await api.get("/music/my");
          const personalMusic = Array.isArray(personalResponse.data)
            ? personalResponse.data
            : [];

          if (personalMusic.length) {
            const music =
              personalMusic[bucketIndex % personalMusic.length];
            this.setCurrentMusic({
              id: music.id,
              title: music.title,
              artist: music.artist ?? "Personal Music",
              type: "local",
              thumbnail: null,
            });
            this.setPlayingStatus(running);
            return;
          }

          const defaultResponse = await api.get("/music/default");
          const defaultMusic = Array.isArray(defaultResponse.data)
            ? defaultResponse.data
            : [];

          if (defaultMusic.length) {
            const music =
              defaultMusic[bucketIndex % defaultMusic.length];
            this.setCurrentMusic({
              id: music.id,
              title: music.title,
              artist: music.artist ?? "FocusFlow Music",
              type: "local",
              thumbnail: null,
            });
            this.setPlayingStatus(running);
            return;
          }

          const youtubeResponse = await api.get("/music/youtube/search", {
            params: {
              q: getYouTubeQueryForFocusDuration(focusDuration),
            },
          });
          const youtubeMusic =
            youtubeResponse.data.items?.[bucketIndex % 10];

          if (!youtubeMusic?.videoId) return;

          this.setCurrentMusic({
            id: youtubeMusic.videoId,
            title: youtubeMusic.title,
            artist: youtubeMusic.channelTitle ?? "YouTube",
            type: "youtube",
            thumbnail: youtubeMusic.thumbnail ?? null,
            videoId: youtubeMusic.videoId,
          });
          this.setPlayingStatus(running);
        } catch (error) {
          console.error("Failed to change music for focus duration:", error);
        }
      })();

      await musicSelectionPromise;
      musicSelectionPromise = null;
    },

    async ensureMusicSelected(running = true) {
      if (this.currentMusic) {
        this.setPlayingStatus(running);
        return;
      }

      if (musicSelectionPromise) {
        await musicSelectionPromise;
        if (this.currentMusic) this.setPlayingStatus(running);
        return;
      }

      musicSelectionPromise = (async () => {
        try {
          const personalResponse = await api.get("/music/my");
          const personalMusic = Array.isArray(personalResponse.data)
            ? personalResponse.data
            : [];

          if (personalMusic.length) {
            const music = personalMusic[0];
            this.setCurrentMusic({
              id: music.id,
              title: music.title,
              artist: music.artist ?? "Personal Music",
              type: "local",
              thumbnail: null,
            });
            this.setPlayingStatus(running);
            return;
          }

          const defaultResponse = await api.get("/music/default");
          const defaultMusic = Array.isArray(defaultResponse.data)
            ? defaultResponse.data
            : [];

          if (defaultMusic.length) {
            const music = defaultMusic[0];
            this.setCurrentMusic({
              id: music.id,
              title: music.title,
              artist: music.artist ?? "FocusFlow Music",
              type: "local",
              thumbnail: null,
            });
            this.setPlayingStatus(running);
            return;
          }

          const youtubeResponse = await api.get("/music/youtube/search", {
            params: { q: "lofi focus study music" },
          });
          const youtubeMusic = youtubeResponse.data.items?.[0];

          if (!youtubeMusic?.videoId) return;

          this.setCurrentMusic({
            id: youtubeMusic.videoId,
            title: youtubeMusic.title,
            artist: youtubeMusic.channelTitle ?? "YouTube",
            type: "youtube",
            thumbnail: youtubeMusic.thumbnail ?? null,
            videoId: youtubeMusic.videoId,
          });
          this.setPlayingStatus(running);
        } catch (error) {
          console.error("Failed to select music automatically:", error);
        }
      })();

      await musicSelectionPromise;
      musicSelectionPromise = null;
    },
  },
});

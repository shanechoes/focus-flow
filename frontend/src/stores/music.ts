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

const loadSavedMusic = (): CurrentMusic | null => {
  try {
    const saved = localStorage.getItem(savedMusicKey);
    return saved ? (JSON.parse(saved) as CurrentMusic) : null;
  } catch {
    return null;
  }
};

let musicSelectionPromise: Promise<void> | null = null;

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

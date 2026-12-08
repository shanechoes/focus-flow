import { defineStore } from "pinia";

export interface CurrentMusic {
  id: number | string;
  title: string;
  artist: string;
  type: "youtube" | "local";
  thumbnail: string | null;
  videoId?: string;
}

export const useMusicStore = defineStore("music", {
  state: () => ({
    currentMusic: null as CurrentMusic | null,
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
    },
  },
});

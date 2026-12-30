<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import api from "../services/api";
import { useMusicStore } from "../stores/music";

interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  loadVideoById(videoId: string): void;
  cueVideoById(videoId: string): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  setSize(width: number, height: number): void;
  getIframe(): HTMLIFrameElement;
  getVideoData(): {
    isLiveContent?: boolean;
    isLive?: boolean;
  };
  destroy(): void;
}

interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YouTubePlayer }) => void;
        onStateChange?: (event: {
          data: number;
          target: YouTubePlayer;
        }) => void;
        onError?: () => void;
      };
    },
  ) => YouTubePlayer;

  PlayerState: {
    PLAYING: number;
    PAUSED: number;
    ENDED: number;
  };
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const musicStore = useMusicStore();

let audio: HTMLAudioElement | null = null;
let objectUrl: string | null = null;
let youtubePlayer: YouTubePlayer | null = null;
let youtubeApiPromise: Promise<void> | null = null;
let progressInterval: number | null = null;
let loadId = 0;
let recentRecordedForLoad = -1;

const youtubeContainer = ref<HTMLDivElement | null>(null);
const youtubeFrame = ref<HTMLDivElement | null>(null);
const loading = ref(false);
const errorMessage = ref("");
const isLiveStream = ref(false);
const isExpanded = ref(false);

const currentMusic = computed(() => musicStore.currentMusic);

const isLocalMusic = computed(() => currentMusic.value?.type === "local");

const isYouTubeMusic = computed(() => currentMusic.value?.type === "youtube");

const currentTime = computed(() => musicStore.currentTime);
const duration = computed(() => musicStore.duration);
const hasPlaybackQueue = computed(() => musicStore.queueIndex >= 0);
const canPlayPrevious = computed(() => musicStore.queueIndex > 0);
const canPlayNext = computed(
  () =>
    musicStore.queueIndex >= 0 &&
    musicStore.queueIndex < musicStore.playbackQueue.length - 1,
);

const progress = computed(() => {
  if (!duration.value) return 0;

  return Math.min((currentTime.value / duration.value) * 100, 100);
});

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0:00";
  }

  const totalSeconds = Math.floor(seconds);

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;

  const formattedMinutes = String(minutes).padStart(2, "0");
  const formattedSeconds = String(remainingSeconds).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${formattedMinutes}:${formattedSeconds}`;
  }

  return `${minutes}:${formattedSeconds}`;
}

function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) {
    return Promise.resolve();
  }

  if (youtubeApiPromise) {
    return youtubeApiPromise;
  }

  youtubeApiPromise = new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve();

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]',
    );

    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";

      script.onerror = () => {
        youtubeApiPromise = null;
        reject(new Error("YouTube API failed to load."));
      };

      document.head.appendChild(script);
    }
  });

  return youtubeApiPromise;
}

function stopProgressInterval() {
  if (progressInterval !== null) {
    window.clearInterval(progressInterval);
    progressInterval = null;
  }
}

function startYouTubeProgress() {
  stopProgressInterval();

  progressInterval = window.setInterval(() => {
    if (!youtubePlayer) return;

    const time = youtubePlayer.getCurrentTime();
    const total = youtubePlayer.getDuration();

    const videoData = youtubePlayer.getVideoData();

    // YouTube Live dapat memiliki durasi berupa waktu sejak siaran dimulai.
    // Durasi lebih dari 24 jam juga dianggap sebagai Live.
    const isLive =
      videoData?.isLiveContent === true ||
      videoData?.isLive === true ||
      total > 24 * 60 * 60;

    if (isLive) {
      isLiveStream.value = true;
    }

    musicStore.updateProgress(time, total);
  }, 500);
}

function destroyYouTubePlayer() {
  stopProgressInterval();

  if (youtubePlayer) {
    youtubePlayer.destroy();
    youtubePlayer = null;
  }
}

function resizeYouTubePlayer() {
  if (!youtubePlayer) return;

  const iframe = youtubePlayer.getIframe();
  if (!iframe) return;

  iframe.style.width = "100%";
  iframe.style.height = "100%";
}

async function loadYouTubeMusic(videoId: string, currentLoadId: number) {
  loading.value = true;

  try {
    await loadYouTubeApi();

    if (currentLoadId !== loadId) return;

    await nextTick();

    if (currentLoadId !== loadId || !youtubeContainer.value) {
      return;
    }

    const YT = window.YT;

    if (!YT) {
      throw new Error("YouTube API is unavailable.");
    }

    youtubePlayer = new YT.Player(youtubeContainer.value, {
      videoId,
      playerVars: {
        autoplay: musicStore.isPlaying ? 1 : 0,
        controls: 1,
        loop: 1,
        playlist: videoId,
        rel: 0,
        playsinline: 1,
      },
      events: {
        onReady: (event) => {
          if (currentLoadId !== loadId) return;

          resizeYouTubePlayer();

          const videoData = event.target.getVideoData();
          const total = event.target.getDuration();

          isLiveStream.value =
            videoData?.isLiveContent === true ||
            videoData?.isLive === true ||
            total > 24 * 60 * 60;

          musicStore.updateProgress(event.target.getCurrentTime(), total);

          if (musicStore.isPlaying) {
            event.target.playVideo();
          } else {
            event.target.pauseVideo();
          }
        },

        onStateChange: (event) => {
          if (currentLoadId !== loadId) return;

          if (event.data === YT.PlayerState.PLAYING) {
            musicStore.setPlayingStatus(true);
            startYouTubeProgress();
            const currentMusic = musicStore.currentMusic;
            if (
              currentMusic?.type === "youtube" &&
              recentRecordedForLoad !== currentLoadId
            ) {
              recentRecordedForLoad = currentLoadId;
              void api
                .post("/music/recent", {
                  videoId: currentMusic.videoId ?? String(currentMusic.id),
                  title: currentMusic.title,
                  channelName: currentMusic.artist || "YouTube",
                  thumbnailUrl: currentMusic.thumbnail,
                })
                .catch((error) =>
                  console.error("Failed to save recent music:", error),
                );
            }
          } else if (event.data === YT.PlayerState.PAUSED) {
            musicStore.setPlayingStatus(false);
            stopProgressInterval();
          } else if (event.data === YT.PlayerState.ENDED) {
            stopProgressInterval();

            if (!isLiveStream.value) {
              // Catat musik yang sudah selesai diputar
              if (musicStore.currentMusic) {
                void musicStore.recordCompletedPlayback(
                  musicStore.currentMusic,
                );
              }

              // Putar lagu berikutnya jika tersedia
              if (!musicStore.playNextInQueue()) {
                // Jika antrean kosong, ulangi musik saat ini
                musicStore.updateProgress(0, duration.value);
                event.target.seekTo(0, true);
                event.target.playVideo();
                musicStore.setPlayingStatus(true);
              }
            } else {
              musicStore.setPlayingStatus(false);
            }
          }
        },

        onError: () => {
          errorMessage.value = "YouTube video could not be played.";
          musicStore.setPlayingStatus(false);
        },
      },
    });
  } catch (error) {
    console.error("YouTube player error:", error);
    errorMessage.value = "Failed to load YouTube player.";
    musicStore.setPlayingStatus(false);
  } finally {
    if (currentLoadId === loadId) {
      loading.value = false;
    }
  }
}

function releaseAudio() {
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    audio = null;
  }

  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
}

async function loadLocalMusic(musicId: number | string, currentLoadId: number) {
  loading.value = true;
  errorMessage.value = "";

  try {
    const response = await api.get(`/music/${musicId}/stream`, {
      responseType: "blob",
    });

    if (currentLoadId !== loadId) return;

    objectUrl = URL.createObjectURL(response.data);

    audio = new Audio(objectUrl);
    audio.loop = true;
    let previousTime = 0;

    audio.addEventListener("loadedmetadata", () => {
      if (!audio) return;

      musicStore.updateProgress(audio.currentTime, audio.duration);
    });

    audio.addEventListener("timeupdate", () => {
      if (!audio) return;

      if (
        audio.loop &&
        Number.isFinite(audio.duration) &&
        previousTime >= audio.duration - 1.5 &&
        audio.currentTime < 1.5
      ) {
        if (musicStore.currentMusic) {
          void musicStore.recordCompletedPlayback(musicStore.currentMusic);
        }
      }

      previousTime = audio.currentTime;
      musicStore.updateProgress(audio.currentTime, audio.duration);
    });

    audio.addEventListener("seeked", () => {
      if (audio) previousTime = audio.currentTime;
    });

    audio.addEventListener("play", () => {
      musicStore.setPlayingStatus(true);
    });

    audio.addEventListener("pause", () => {
      musicStore.setPlayingStatus(false);
    });

    audio.addEventListener("error", () => {
      errorMessage.value = "Music could not be played.";
      musicStore.setPlayingStatus(false);
    });

    if (musicStore.isPlaying) {
      await audio.play();
    }
  } catch (error) {
    if (currentLoadId !== loadId) return;

    console.error("Failed to load music:", error);
    errorMessage.value = "Failed to load music.";
    musicStore.setPlayingStatus(false);
  } finally {
    if (currentLoadId === loadId) {
      loading.value = false;
    }
  }
}

function togglePlayback() {
  if (isYouTubeMusic.value && youtubePlayer) {
    if (musicStore.isPlaying) {
      youtubePlayer.pauseVideo();
    } else {
      youtubePlayer.playVideo();
    }

    return;
  }

  if (isLocalMusic.value && audio) {
    if (musicStore.isPlaying) {
      audio.pause();
    } else {
      audio.play().catch((error) => {
        console.error("Failed to play music:", error);
        errorMessage.value = "Music could not be played.";
      });
    }
  }
}

function stopMusic() {
  musicStore.clearCurrentMusic();
}

function seekMusic(event: Event) {
  const target = event.target as HTMLInputElement;
  const percentage = Number(target.value);

  if (isLocalMusic.value && audio && duration.value) {
    audio.currentTime = (percentage / 100) * duration.value;
  }

  if (isYouTubeMusic.value && youtubePlayer && duration.value) {
    youtubePlayer.seekTo((percentage / 100) * duration.value, true);
  }
}

watch(
  () => musicStore.currentMusic,
  async (music, previousMusic) => {
    if (
      music?.type === "youtube" &&
      music.videoId &&
      previousMusic?.type === "youtube" &&
      youtubePlayer
    ) {
      errorMessage.value = "";
      isLiveStream.value = false;
      musicStore.updateProgress(0, 0);

      try {
        if (musicStore.isPlaying) {
          youtubePlayer.loadVideoById(music.videoId);
        } else {
          youtubePlayer.cueVideoById(music.videoId);
        }
      } catch (error) {
        console.error("Failed to load next YouTube playlist track:", error);
        errorMessage.value = "YouTube video could not be played.";
        musicStore.setPlayingStatus(false);
      }

      return;
    }

    const currentLoadId = ++loadId;

    releaseAudio();
    destroyYouTubePlayer();

    errorMessage.value = "";
    loading.value = false;
    isLiveStream.value = false;
    musicStore.updateProgress(0, 0);

    if (!music) return;

    if (music.type === "local") {
      await loadLocalMusic(music.id, currentLoadId);
    } else if (music.type === "youtube" && music.videoId) {
      await loadYouTubeMusic(music.videoId, currentLoadId);
    }
  },
  { immediate: true },
);

watch(
  youtubeFrame,
  (frame, _previousFrame, onCleanup) => {
    if (!frame) return;

    const observer = new ResizeObserver(resizeYouTubePlayer);
    observer.observe(frame);
    onCleanup(() => observer.disconnect());
  },
  { flush: "post" },
);

watch(
  () => musicStore.isPlaying,
  (isPlaying) => {
    if (isYouTubeMusic.value && youtubePlayer) {
      if (isPlaying) {
        youtubePlayer.playVideo();
      } else {
        youtubePlayer.pauseVideo();
      }

      return;
    }

    if (!audio) return;

    if (isPlaying && audio.paused) {
      audio.play().catch((error) => {
        console.error("Failed to resume music:", error);
        musicStore.setPlayingStatus(false);
      });
    } else if (!isPlaying && !audio.paused) {
      audio.pause();
    }
  },
);

onBeforeUnmount(() => {
  loadId++;
  releaseAudio();
  destroyYouTubePlayer();
});
</script>
<template>
  <section class="global-music-card" :class="{ 'mobile-expanded': isExpanded }">
    <div class="mobile-mini-player">
      <button
        class="mini-track"
        type="button"
        @click="isExpanded = true"
        aria-label="Open full music player"
      >
        <img
          v-if="currentMusic?.thumbnail"
          :src="currentMusic.thumbnail"
          alt=""
        />
        <span v-else class="mini-placeholder">♫</span>
        <span class="mini-track-copy">
          <strong>{{ currentMusic?.title || "No music selected" }}</strong>
          <small>{{ currentMusic?.artist || "Choose music on Music" }}</small>
        </span>
      </button>
      <button
        v-if="currentMusic"
        class="mini-play"
        type="button"
        @click="togglePlayback"
        :aria-label="musicStore.isPlaying ? 'Pause music' : 'Resume music'"
      >
        {{ musicStore.isPlaying ? "Ⅱ" : "▶" }}
      </button>
      <button
        class="mini-expand"
        type="button"
        @click="isExpanded = true"
        aria-label="Open full music player"
      >
        ⌃
      </button>
      <span class="mini-progress"
        ><i :style="{ width: `${progress}%` }"></i
      ></span>
    </div>
    <button
      class="mobile-close-player"
      type="button"
      @click="isExpanded = false"
    >
      Close player
    </button>
    <div class="music-heading">
      <div>
        <p class="eyebrow">VELOTASK PLAYER</p>
        <h3>Now Playing</h3>
      </div>

      <span v-if="currentMusic" class="playing-indicator">
        {{ musicStore.isPlaying ? "PLAYING" : "PAUSED" }}
      </span>
    </div>

    <div v-if="!currentMusic" class="empty-player">
      <div class="empty-icon">♫</div>
      <p>No music selected</p>
      <span>Choose music to start listening</span>
    </div>

    <template v-else>
      <div class="music-information">
        <img
          v-if="currentMusic.thumbnail"
          :src="currentMusic.thumbnail"
          alt="Music thumbnail"
          class="music-thumbnail"
        />

        <div v-else class="music-thumbnail placeholder-thumbnail">♫</div>

        <div class="music-details">
          <div class="title-marquee">
            <strong>{{ currentMusic.title }}</strong>
          </div>

          <span>{{ currentMusic.artist }}</span>

          <small>
            {{ isYouTubeMusic ? "YouTube" : "My Music" }}
          </small>
        </div>
      </div>

      <div v-if="isYouTubeMusic" ref="youtubeFrame" class="youtube-player">
        <div ref="youtubeContainer"></div>
      </div>

      <div v-if="isLocalMusic" class="local-controls">
        <p v-if="loading" class="player-message">Loading music...</p>

        <p v-if="errorMessage" class="player-error">
          {{ errorMessage }}
        </p>

        <div v-if="!loading && !errorMessage">
          <input
            type="range"
            min="0"
            max="100"
            :value="progress"
            class="progress-slider"
            @input="seekMusic"
          />

          <div class="time-labels">
            <span>{{ formatTime(currentTime) }}</span>
            <span>{{ formatTime(duration) }}</span>
          </div>

          <button class="play-button" @click="togglePlayback">
            {{ musicStore.isPlaying ? "Pause" : "Resume" }}
          </button>
        </div>
      </div>

      <div v-if="isYouTubeMusic" class="youtube-controls">
        <!-- Tampilan video biasa -->
        <template v-if="!isLiveStream">
          <input
            type="range"
            min="0"
            max="100"
            :value="progress"
            class="progress-slider"
            :disabled="!duration"
            @input="seekMusic"
          />

          <div class="time-labels">
            <span>{{ formatTime(currentTime) }}</span>
            <span>{{ formatTime(duration) }}</span>
          </div>
        </template>

        <!-- Tampilan khusus YouTube Live -->
        <div v-else class="live-status">
          <span class="live-indicator"></span>
          <strong>LIVE</strong>
          <span>Live stream</span>
        </div>

        <p class="youtube-hint">
          You can also control playback from the YouTube player.
        </p>

        <button class="play-button" @click="togglePlayback">
          {{ musicStore.isPlaying ? "Pause" : "Resume" }}
        </button>
      </div>

      <div v-if="hasPlaybackQueue" class="queue-navigation">
        <button
          type="button"
          :disabled="!canPlayPrevious"
          aria-label="Previous song"
          @click="musicStore.playPreviousInQueue()"
        >
          ⏮ Prev
        </button>
        <button
          type="button"
          :disabled="!canPlayNext"
          aria-label="Next song"
          @click="musicStore.playNextInQueue()"
        >
          Next ⏭
        </button>
      </div>

      <button class="stop-button" @click="stopMusic">Stop Music</button>
    </template>
    <button
      class="sync-toggle"
      type="button"
      :aria-pressed="musicStore.syncWithTimer"
      @click="musicStore.setSyncWithTimer(!musicStore.syncWithTimer)"
    >
      Timer sync: {{ musicStore.syncWithTimer ? "On" : "Off" }}
    </button>
  </section>
</template>

<style scoped>
.global-music-card {
  padding: 18px;
  border: 1px solid var(--border-color);
  border-radius: 18px;
  background: var(--bg-card);
  color: var(--text-main);
}

.queue-navigation {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 12px;
}

.queue-navigation button {
  min-width: 90px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 9px 12px;
  background: var(--bg-soft);
  color: var(--text-main);
  font-size: 11px;
  cursor: pointer;
}

.queue-navigation button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.mobile-mini-player,
.mobile-close-player {
  display: none;
}

.music-heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  column-gap: 8px;
  row-gap: 7px;
  margin-bottom: 16px;
}

.music-heading > div:first-child {
  min-width: 0;
}

.eyebrow {
  margin: 0 0 5px;
  color: var(--text-muted);
  font-size: 10px;
  letter-spacing: 1.2px;
  font-weight: 700;
}

.music-heading h3 {
  margin: 0;
  font-size: 16px;
}

.sync-toggle {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 9px;
  border: 1px solid var(--border-color);
  border-radius: 9px;
  background: var(--bg-soft);
  color: var(--text-main);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  line-height: 1.25;
  text-align: center;
  white-space: normal;
  overflow-wrap: anywhere;
}

.playing-indicator {
  grid-column: 2;
  grid-row: 1;
  align-self: center;
  white-space: nowrap;
  padding: 5px 8px;
  border-radius: 20px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 9px;
  font-weight: 700;
}

.empty-player {
  padding: 22px 8px;
  text-align: center;
}

.empty-icon {
  font-size: 30px;
  color: var(--accent-color);
}

.empty-player p {
  margin: 8px 0 4px;
  font-weight: 600;
}

.empty-player span,
.music-details span,
.music-details small,
.youtube-hint {
  color: var(--text-muted);
  font-size: 11px;
}

.music-information {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  min-width: 0;
}

.music-thumbnail {
  width: 54px;
  height: 54px;
  flex-shrink: 0;
  border-radius: 10px;
  object-fit: cover;
}

.placeholder-thumbnail {
  display: grid;
  place-items: center;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 24px;
}

.music-details {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.music-details strong {
  font-size: 12px;
  overflow-wrap: anywhere;
}

.music-details small {
  font-size: 10px;
}

.youtube-player {
  position: relative;
  display: block;
  width: 100%;
  min-width: 0;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 12px;
  background: var(--bg-card);
}

.youtube-player > div,
.youtube-player > iframe {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* YouTube API membuat iframe secara otomatis */
.youtube-player :deep(iframe) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100% !important;
  height: 100% !important;
  max-width: 100%;
  box-sizing: border-box;
  border: 0;
  border-radius: 12px;
}

.youtube-controls {
  margin-top: 12px;
}

.youtube-controls .youtube-hint {
  line-height: 1.5;
  margin-bottom: 10px;
}

.youtube-hint {
  line-height: 1.5;
  margin: 10px 0;
}

.local-controls {
  margin-top: 12px;
}

.progress-slider {
  width: 100%;
  accent-color: var(--accent-color);
  cursor: pointer;
}

.progress-slider:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.time-labels {
  display: flex;
  justify-content: space-between;
  color: var(--text-muted);
  font-size: 10px;
}

.play-button,
.stop-button {
  width: 100%;
  padding: 9px;
  border: 0;
  border-radius: 9px;
  cursor: pointer;
  font-weight: 600;
}

.play-button {
  margin-top: 12px;
  background: var(--accent-color);
  color: var(--accent-contrast);
}

.stop-button {
  margin-top: 12px;
  background: var(--bg-soft);
  color: var(--text-main);
}

.player-message,
.player-error {
  font-size: 12px;
}

.player-error {
  color: var(--accent-color);
}

.live-status {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 0;
  color: var(--text-muted);
  font-size: 11px;
}

.live-status strong {
  color: var(--accent-color);
  font-size: 11px;
  letter-spacing: 0.8px;
}

.live-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent-color);
  display: inline-block;
}

.title-marquee {
  width: 100%;
  overflow: hidden;
  white-space: nowrap;
}

.title-marquee strong {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: clip;
  white-space: nowrap;
  font-size: 12px;
}

.title-marquee:hover strong {
  max-width: none;
  overflow: visible;
  text-overflow: clip;
  animation: marquee-scroll 8s linear infinite;
}

@keyframes marquee-scroll {
  0% {
    transform: translateX(0);
  }

  15% {
    transform: translateX(0);
  }

  85% {
    transform: translateX(-100%);
  }

  100% {
    transform: translateX(-100%);
  }
}

@media (max-width: 600px) {
  .global-music-card:not(.mobile-expanded) {
    position: fixed;
    z-index: 1050;
    right: 10px;
    bottom: calc(66px + env(safe-area-inset-bottom));
    left: 10px;
    display: flex;
    align-items: center;
    min-width: 0;
    min-height: 62px;
    padding: 8px 10px 10px;
    border-radius: 14px;
    box-shadow: 0 5px 20px var(--shadow-color);
  }
  .mobile-mini-player {
    display: flex;
    width: 100%;
    min-width: 0;
    align-items: center;
    gap: 8px;
  }
  .mini-track {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    gap: 9px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text-main);
    text-align: left;
  }
  .mini-track img,
  .mini-placeholder {
    width: 42px;
    height: 42px;
    flex: 0 0 42px;
    border-radius: 8px;
    object-fit: cover;
  }
  .mini-placeholder {
    display: grid;
    place-items: center;
    background: var(--bg-accent);
    color: var(--accent-color);
  }
  .mini-track-copy {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 4px;
  }
  .mini-track-copy strong,
  .mini-track-copy small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mini-track-copy strong {
    font-size: 11px;
  }
  .mini-track-copy small {
    color: var(--text-muted);
    font-size: 9px;
  }
  .mini-play,
  .mini-expand {
    display: grid;
    width: 34px;
    height: 34px;
    flex: 0 0 34px;
    place-items: center;
    border: 0;
    border-radius: 50%;
    background: var(--bg-soft);
    color: var(--text-main);
  }
  .mini-play {
    background: var(--accent-color);
    color: var(--accent-contrast);
  }
  .mini-progress {
    position: absolute;
    right: 12px;
    bottom: 5px;
    left: 12px;
    height: 2px;
    overflow: hidden;
    border-radius: 2px;
    background: var(--border-color);
  }
  .mini-progress i {
    display: block;
    height: 100%;
    background: var(--accent-color);
  }
  .mobile-close-player {
    display: none;
  }
  .global-music-card:not(.mobile-expanded) > :not(.mobile-mini-player) {
    display: none;
  }
  .global-music-card.mobile-expanded {
    position: fixed;
    z-index: 1201;
    inset: 0;
    display: block;
    overflow-y: auto;
    padding: calc(20px + env(safe-area-inset-top)) 16px
      calc(20px + env(safe-area-inset-bottom));
    border: 0;
    border-radius: 0;
    background: var(--bg-main);
  }
  .mobile-expanded .mobile-mini-player {
    display: none;
  }
  .mobile-expanded .mobile-close-player {
    display: block;
    margin: 0 0 14px auto;
    padding: 8px 12px;
    border: 1px solid var(--border-color);
    border-radius: 9px;
    background: var(--bg-card);
    color: var(--text-main);
  }
}
</style>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import api from "../services/api";
import { useMusicStore } from "../stores/music";

interface MusicItem {
  id: number;
  title: string;
  artist?: string;
  musicType?: string;
  videoId?: string;
  channelTitle?: string;
  thumbnail?: string;
}

const activeTab = ref<"youtube" | "my">("youtube");
const musicStore = useMusicStore();

const keyword = ref("");
const youtubeResults = ref<MusicItem[]>([]);
const myMusic = ref<MusicItem[]>([]);

const loading = ref(false);
const uploading = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

async function searchYouTube() {
  if (keyword.value.trim().length < 2) {
    errorMessage.value = "Enter at least 2 characters.";
    return;
  }

  loading.value = true;
  errorMessage.value = "";

  try {
    const response = await api.get("/music/youtube/search", {
      params: { q: keyword.value.trim() },
    });

    youtubeResults.value = response.data.items ?? [];
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ?? "Failed to search YouTube music.";
  } finally {
    loading.value = false;
  }
}

function playYouTube(item: MusicItem) {
  if (!item.videoId) {
    errorMessage.value = "This YouTube video does not have a valid ID.";
    return;
  }

  errorMessage.value = "";

  musicStore.setCurrentMusic({
    id: item.videoId,
    title: item.title,
    artist: item.channelTitle ?? "YouTube",
    type: "youtube",
    thumbnail: item.thumbnail ?? null,
    videoId: item.videoId,
  });
}

async function loadMyMusic() {
  try {
    const response = await api.get("/music/my");
    myMusic.value = response.data;
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ?? "Failed to load your music library.";
  }
}

async function uploadMusic(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];

  if (!file) return;

  const formData = new FormData();
  formData.append("file", file);
  formData.append("title", file.name.replace(/\.[^/.]+$/, ""));

  uploading.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    await api.post("/music/upload", formData);

    successMessage.value = "Music uploaded successfully!";
    await loadMyMusic();
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ?? "Failed to upload music.";
  } finally {
    uploading.value = false;
    input.value = "";
  }
}

function playLocalMusic(item: MusicItem) {
  errorMessage.value = "";

  // Jika musik yang sama dipilih, ubah status
  // pemutaran melalui Global Music Player.
  if (
    musicStore.currentMusic?.type === "local" &&
    String(musicStore.currentMusic.id) === String(item.id)
  ) {
    musicStore.setPlayingStatus(!musicStore.isPlaying);
    return;
  }

  // Jika memilih musik berbeda, kirim ke Global Music Player.
  musicStore.setCurrentMusic({
    id: item.id,
    title: item.title,
    artist: item.artist ?? "Personal Music",
    type: "local",
    thumbnail: null,
  });
}

async function deleteMusic(item: MusicItem) {
  if (!window.confirm(`Delete "${item.title}"?`)) return;

  try {
    await api.delete(`/music/${item.id}`);

    // Jika musik yang sedang diputar dihapus, hentikan pemutaran.
    if (
      musicStore.currentMusic?.type === "local" &&
      String(musicStore.currentMusic.id) === String(item.id)
    ) {
      musicStore.clearCurrentMusic();
    }

    successMessage.value = "Music deleted successfully.";
    await loadMyMusic();
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ?? "Failed to delete music.";
  }
}

onMounted(loadMyMusic);
</script>

<template>
  <div class="music-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">YOUR SOUNDSPACE</p>
        <h1>Music</h1>
        <p class="subtitle">Find music to accompany your focus time.</p>
      </div>
    </header>

    <div class="tabs">
      <button
        :class="{ active: activeTab === 'youtube' }"
        @click="activeTab = 'youtube'"
      >
        YouTube
      </button>

      <button :class="{ active: activeTab === 'my' }" @click="activeTab = 'my'">
        My Music
      </button>
    </div>

    <p v-if="errorMessage" class="message error">
      {{ errorMessage }}
    </p>

    <p v-if="successMessage" class="message success">
      {{ successMessage }}
    </p>

    <section v-if="activeTab === 'youtube'" class="music-section">
      <div class="search-box">
        <input
          v-model="keyword"
          placeholder="Search lofi, piano, relaxing music..."
          @keyup.enter="searchYouTube"
        />

        <button @click="searchYouTube" :disabled="loading">
          {{ loading ? "Searching..." : "Search Music" }}
        </button>
      </div>

      <div v-if="youtubeResults.length" class="music-list">
        <h2>Search Results</h2>

        <article
          v-for="item in youtubeResults"
          :key="item.videoId"
          class="music-item"
        >
          <img
            v-if="item.thumbnail"
            :src="item.thumbnail"
            alt="Music thumbnail"
          />

          <div class="music-info">
            <h3>{{ item.title }}</h3>
            <p>{{ item.channelTitle }}</p>
          </div>

          <button @click="playYouTube(item)">Play</button>
        </article>
      </div>

      <p v-else-if="!loading" class="empty-state">
        Search for YouTube music to accompany your focus sessions.
      </p>
    </section>

    <section v-else class="music-section">
      <div class="upload-card">
        <div>
          <h2>My Music Collection</h2>
          <p>Upload your own MP3, WAV, or OGG music files.</p>
        </div>

        <label class="upload-button">
          {{ uploading ? "Uploading..." : "+ Upload Music" }}
          <input
            type="file"
            accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg"
            :disabled="uploading"
            @change="uploadMusic"
          />
        </label>
      </div>

      <div v-if="myMusic.length" class="music-list">
        <article v-for="item in myMusic" :key="item.id" class="music-item">
          <div class="music-icon">♫</div>

          <div class="music-info">
            <h3>{{ item.title }}</h3>
            <p>Personal Music</p>
          </div>

          <button @click="playLocalMusic(item)">Play</button>

          <button class="delete-button" @click="deleteMusic(item)">
            Delete
          </button>
        </article>
      </div>

      <p v-else class="empty-state">
        No personal music yet. Upload your first music file!
      </p>
    </section>
  </div>
</template>

<style scoped>
.music-page {
  width: 100%;
  color: var(--text-main);
}

/* HEADER */
.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 28px;
}

.eyebrow {
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  margin-bottom: 10px;
}

.page-header h1 {
  font-size: 27px;
  color: var(--text-main);
}

.subtitle {
  font-size: 11px;
  color: var(--text-secondary);
  margin-top: 8px;
}

/* TABS */
.tabs {
  display: flex;
  gap: 22px;
  border-bottom: 1px solid var(--border-color);
  margin-bottom: 20px;
}

.tabs button {
  background: none;
  border: none;
  padding: 12px 2px;
  color: var(--text-muted);
  font-size: 12px;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}

.tabs button.active {
  color: var(--accent-color);
  font-weight: 600;
  border-bottom-color: var(--accent-color);
}

/* SEARCH */
.search-box {
  display: flex;
  gap: 10px;
  margin-bottom: 22px;
}

.search-box input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--border-color);
  background: var(--bg-soft);
  border-radius: 8px;
  padding: 12px;
  font-size: 11px;
  color: var(--text-main);
  outline: none;
}

.search-box input::placeholder {
  color: var(--text-muted);
}

.search-box input:focus {
  border-color: var(--accent-color);
}

.search-box button {
  border: none;
  border-radius: 9px;
  padding: 11px 15px;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 11px;
  cursor: pointer;
}

.search-box button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* MUSIC SECTION */
.music-list,
.player-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 17px;
  margin-bottom: 18px;
}

.upload-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 17px;
  margin-bottom: 18px;
}

.music-list h2,
.player-card h2 {
  color: var(--text-main);
  font-size: 14px;
  margin: 0 0 15px;
}

.upload-card h2 {
  color: var(--text-main);
  font-size: 14px;
  margin: 0 0 6px;
}

.player-card p,
.upload-card p {
  color: var(--text-secondary);
  font-size: 11px;
  margin-bottom: 12px;
}

/* MUSIC ITEM */
.music-item {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 13px 0;
  border-bottom: 1px solid var(--border-color);
}

.music-item:last-child {
  border-bottom: none;
}

.music-item img {
  width: 58px;
  height: 48px;
  object-fit: cover;
  border-radius: 8px;
  flex-shrink: 0;
}

.music-icon {
  width: 58px;
  height: 48px;
  border-radius: 8px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 23px;
}

.music-info {
  flex: 1;
  min-width: 0;
}

.music-info h3 {
  color: var(--text-main);
  font-size: 12px;
  margin: 0 0 5px;
  overflow-wrap: anywhere;
}

.music-info p {
  color: var(--text-secondary);
  font-size: 10px;
  margin: 0;
}

.music-item button {
  border: none;
  border-radius: 7px;
  padding: 9px 12px;
  font-size: 10px;
  cursor: pointer;
  background: var(--accent-color);
  color: var(--accent-contrast);
  flex-shrink: 0;
}

.music-item .delete-button {
  background: var(--bg-accent);
  color: var(--accent-color);
}

/* UPLOAD */
.upload-button {
  border: none;
  border-radius: 9px;
  padding: 11px 15px;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}

.upload-button input {
  display: none;
}

/* YOUTUBE PLAYER */
.youtube-player {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 10px;
  background: var(--bg-soft);
}

.youtube-player iframe {
  width: 100%;
  height: 100%;
  border: 0;
}

/* LOCAL MUSIC PLAYER */
.local-player {
  padding: 20px;
}

.local-player .eyebrow {
  margin-bottom: 15px;
}

.local-player-content {
  display: flex;
  align-items: center;
  gap: 15px;
  margin-bottom: 18px;
  width: 100%;
}

.local-player-info {
  flex: 1;
  min-width: 0;
  width: 0;
}

.local-player-info h2 {
  overflow-wrap: anywhere;
  margin-bottom: 7px;
}

.local-progress {
  width: 100%;
  box-sizing: border-box;
  margin-top: 15px;
}

.local-player-art {
  width: 85px;
  height: 85px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 38px;
}

.local-player-info p {
  color: var(--text-secondary);
  font-size: 11px;
  margin-bottom: 8px;
}

.local-player-status {
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 600;
}

.local-control-button {
  width: 100%;
  padding: 11px;
  border: none;
  border-radius: 8px;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.local-control-button:hover {
  opacity: 0.9;
}

/* LOCAL MUSIC PROGRESS */
.local-progress input {
  width: 100%;
  height: 5px;
  cursor: pointer;
  accent-color: var(--accent-color);
}

.local-progress input:disabled {
  cursor: not-allowed;
}

.local-time {
  display: flex;
  justify-content: space-between;
  margin-top: 5px;
  color: var(--text-secondary);
  font-size: 10px;
}

/* EMPTY STATE */
.empty-state {
  text-align: center;
  padding: 55px 15px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 13px;
  color: var(--text-secondary);
  font-size: 11px;
}

/* MESSAGES */
.message {
  padding: 12px;
  border-radius: 8px;
  margin-bottom: 15px;
  font-size: 11px;
}

.error {
  background: var(--bg-accent);
  color: var(--accent-color);
}

.success {
  background: var(--bg-soft);
  color: var(--text-main);
}

/* RESPONSIVE */
@media (max-width: 600px) {
  .page-header h1 {
    font-size: 23px;
  }

  .search-box,
  .upload-card {
    flex-direction: column;
    align-items: stretch;
  }

  .music-item {
    flex-wrap: wrap;
  }

  .music-item button {
    margin-left: auto;
  }
}
</style>

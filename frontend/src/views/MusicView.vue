<script setup lang="ts">
import { ref, onMounted, computed, nextTick, watch } from "vue";
import api from "../services/api";
import { useMusicStore } from "../stores/music";
import { useConfirmationStore } from "../stores/confirmation";

interface MusicItem {
  id: number | string;
  title: string;
  artist?: string;
  musicType?: string;
  videoId?: string;
  channelTitle?: string;
  thumbnail?: string;
  channelName?: string;
  thumbnailUrl?: string;
  musicId?: number | null;
  createdAt?: string | Date;
}

const activeTab = ref<"youtube" | "favorites" | "recommended" | "my">(
  "youtube",
);
interface RecommendedPlaylist {
  id: number;
  name: string;
  description: string | null;
  tracks: MusicItem[];
}

const musicStore = useMusicStore();
const confirmationStore = useConfirmationStore();

const keyword = ref("");
const youtubeResults = ref<MusicItem[]>([]);
const myMusic = ref<MusicItem[]>([]);
const recentMusic = ref<MusicItem[]>([]);
const favorites = ref<MusicItem[]>([]);
const favoriteSource = ref<"all" | "youtube" | "my_music">("all");
const favoriteSort = ref<"recent" | "oldest" | "az">("recent");
const favoriteFilter = ref("");
const myMusicFilter = ref("");
const myMusicSort = ref<"recent" | "oldest" | "az">("recent");
const filteredMyMusic = computed(() => {
  const query = myMusicFilter.value.trim().toLocaleLowerCase();
  return myMusic.value
    .filter((item) => item.title.toLocaleLowerCase().includes(query))
    .slice()
    .sort((a, b) =>
      myMusicSort.value === "az"
        ? a.title.localeCompare(b.title)
        : myMusicSort.value === "oldest"
          ? new Date(a.createdAt ?? 0).getTime() -
            new Date(b.createdAt ?? 0).getTime()
          : new Date(b.createdAt ?? 0).getTime() -
            new Date(a.createdAt ?? 0).getTime(),
    );
});
const filteredFavorites = computed(() => {
  const query = favoriteFilter.value.trim().toLocaleLowerCase();
  const list = favorites.value.filter(
    (item) =>
      (favoriteSource.value === "all" ||
        item.musicType === favoriteSource.value) &&
      item.title.toLocaleLowerCase().includes(query),
  );
  return [...list].sort((a, b) =>
    favoriteSort.value === "recent"
      ? new Date(b.createdAt ?? 0).getTime() -
        new Date(a.createdAt ?? 0).getTime()
      : favoriteSort.value === "oldest"
        ? new Date(a.createdAt ?? 0).getTime() -
          new Date(b.createdAt ?? 0).getTime()
        : a.title.localeCompare(b.title),
  );
});
const recommendedPlaylists = ref<RecommendedPlaylist[]>([]);
const selectedPlaylist = ref<RecommendedPlaylist | null>(null);
const playlistCloseButton = ref<HTMLButtonElement | null>(null);

const loading = ref(false);
const hasSearched = ref(false);
const uploading = ref(false);
const errorMessage = ref("");
const successMessage = ref("");
const toastMessage = computed(() => errorMessage.value || successMessage.value);
let toastTimer: number | undefined;

function clearToast() {
  window.clearTimeout(toastTimer);
  toastTimer = undefined;
  errorMessage.value = "";
  successMessage.value = "";
}

function notify(message: string, isError = false) {
  clearToast();
  errorMessage.value = isError ? message : "";
  successMessage.value = isError ? "" : message;
  toastTimer = window.setTimeout(() => {
    errorMessage.value = "";
    successMessage.value = "";
    toastTimer = undefined;
  }, 3000);
}

watch(selectedPlaylist, async (playlist) => {
  if (!playlist) return;
  await nextTick();
  playlistCloseButton.value?.focus();
});

async function searchYouTube() {
  if (keyword.value.trim().length < 2) {
    notify("Enter at least 2 characters.", true);
    return;
  }

  loading.value = true;
  hasSearched.value = false;
  youtubeResults.value = [];
  clearToast();

  try {
    const response = await api.get("/music/youtube/search", {
      params: { q: keyword.value.trim() },
    });

    youtubeResults.value = response.data.items ?? [];
    hasSearched.value = true;
  } catch (error: any) {
    notify(
      error.response?.data?.message ?? "Failed to search YouTube music.",
      true,
    );
  } finally {
    loading.value = false;
  }
}

watch(keyword, () => {
  hasSearched.value = false;
  youtubeResults.value = [];
});

function playYouTube(item: MusicItem) {
  if (!item.videoId) {
    notify("This YouTube video does not have a valid ID.", true);
    return;
  }

  clearToast();

  musicStore.setCurrentMusic({
    id: item.videoId,
    title: item.title,
    artist: item.channelTitle ?? "YouTube",
    type: "youtube",
    thumbnail: item.thumbnail ?? null,
    videoId: item.videoId,
  });
}

watch(
  () => [musicStore.currentMusic?.id, musicStore.isPlaying] as const,
  ([, playing]) => {
    if (playing) window.setTimeout(() => void loadRecent(), 1500);
  },
);

async function loadRecent() {
  try {
    recentMusic.value = (await api.get("/music/recent")).data;
  } catch {
    notify("Failed to load recent music.", true);
  }
}
async function loadFavorites() {
  try {
    favorites.value = (await api.get("/music/favorites")).data;
  } catch {
    notify("Failed to load favorites.", true);
  }
}

async function toggleFavorite(item: MusicItem) {
  if (item.musicType === "my_music" || (activeTab.value === "my" && item.id)) {
    const existing = favorites.value.find(
      (favorite) =>
        favorite.musicType === "my_music" &&
        favorite.musicId === Number(item.id),
    );
    try {
      if (existing) {
        await api.delete(`/music/favorites/${existing.id}`);
        notify("Removed from favorites.");
      } else {
        await api.post("/music/favorites", {
          musicType: "my_music",
          musicId: Number(item.id),
          title: item.title,
        });
        notify("Added to favorites.");
      }
      await loadFavorites();
    } catch {
      notify("Failed to save favorite.", true);
    }
    return;
  }
  const videoId = item.videoId;

  if (!videoId) {
    notify("Invalid YouTube video ID.", true);
    return;
  }

  const existing = favorites.value.find((f) => f.videoId === videoId);

  try {
    if (existing) {
      await api.delete(`/music/favorites/${existing.id}`);
      notify("Removed from favorites.");
    } else {
      await api.post("/music/favorites", {
        musicType: "youtube",
        videoId,
        title: item.title,
        channelName: item.channelTitle ?? item.channelName ?? "YouTube",
        thumbnailUrl: item.thumbnail ?? item.thumbnailUrl ?? null,
      });

      notify("Added to favorites.");
    }

    await loadFavorites();
  } catch {
    notify("Failed to save favorite.", true);
  }
}

async function deleteRecent(item: MusicItem) {
  await api.delete(`/music/recent/${item.id}`);
  await loadRecent();
}
function playSaved(item: MusicItem) {
  playYouTube({
    ...item,
    videoId: item.videoId ?? String(item.id),
    channelTitle: item.channelName,
    thumbnail: item.thumbnailUrl,
  });
}

async function loadMyMusic() {
  try {
    const response = await api.get("/music/my");
    myMusic.value = response.data;
  } catch (error: any) {
    notify(
      error.response?.data?.message ?? "Failed to load your music library.",
      true,
    );
  }
}

async function loadRecommendedPlaylists() {
  try {
    const response = await api.get("/music/playlists");
    recommendedPlaylists.value = response.data;
  } catch (error: any) {
    errorMessage.value =
      error.response?.data?.message ?? "Failed to load recommended playlists.";
  }
}

function playRecommendedPlaylist(
  playlist: RecommendedPlaylist,
  startIndex = 0,
) {
  const queue = playlist.tracks.map((track) => ({
    id: track.videoId ?? "",
    title: track.title,
    artist: track.channelTitle ?? "YouTube",
    type: "youtube" as const,
    thumbnail: track.thumbnail ?? null,
    videoId: track.videoId,
    playlistId: playlist.id,
  }));
  musicStore.playQueue(queue, startIndex);
}

function playSelectedPlaylist(startIndex = 0) {
  if (!selectedPlaylist.value) return;
  playRecommendedPlaylist(selectedPlaylist.value, startIndex);
}

async function uploadMusic(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];

  if (!file) return;

  const formData = new FormData();
  formData.append("file", file);
  formData.append("title", file.name.replace(/\.[^/.]+$/, ""));

  uploading.value = true;
  clearToast();

  try {
    await api.post("/music/upload", formData);

    notify("Music uploaded successfully!");
    await loadMyMusic();
  } catch (error: any) {
    notify(error.response?.data?.message ?? "Failed to upload music.", true);
  } finally {
    uploading.value = false;
    input.value = "";
  }
}

function playLocalMusic(item: MusicItem) {
  clearToast();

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
  const confirmed = await confirmationStore.confirm({
    title: "Hapus musik?",
    message: `"${item.title}" akan dihapus permanen dari koleksi musikmu.`,
    confirmText: "Hapus musik",
    variant: "danger",
  });
  if (!confirmed) return;

  try {
    await api.delete(`/music/${item.id}`);

    // Jika musik yang sedang diputar dihapus, hentikan pemutaran.
    if (
      musicStore.currentMusic?.type === "local" &&
      String(musicStore.currentMusic.id) === String(item.id)
    ) {
      musicStore.clearCurrentMusic();
    }

    notify("Music deleted successfully.");
    await loadMyMusic();
  } catch (error: any) {
    notify(error.response?.data?.message ?? "Failed to delete music.", true);
  }
}

onMounted(() => {
  void loadMyMusic();
  void loadRecent();
  void loadFavorites();
  void loadRecommendedPlaylists();
});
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
        Search
      </button>

      <button
        :class="{ active: activeTab === 'recommended' }"
        @click="activeTab = 'recommended'"
      >
        Recommended
      </button>

      <button
        :class="{ active: activeTab === 'favorites' }"
        @click="
          activeTab = 'favorites';
          loadFavorites();
        "
      >
        Favorite
      </button>

      <button :class="{ active: activeTab === 'my' }" @click="activeTab = 'my'">
        My Music
      </button>
    </div>

    <Transition
      ><p
        v-if="toastMessage"
        class="toast"
        role="status"
      >
        {{ toastMessage }}
      </p></Transition
    >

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

      <!-- LOADING STATE -->
      <div v-if="loading" class="empty-state">Searching YouTube music...</div>

      <!-- SEARCH RESULTS -->
      <div v-else-if="hasSearched" class="music-list">
        <template v-if="youtubeResults.length">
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

            <button
              class="favorite-button"
              :class="{
                'is-favorite': favorites.some((f) => f.videoId === item.videoId),
              }"
              @click="toggleFavorite(item)"
              :title="
                favorites.some((f) => f.videoId === item.videoId)
                  ? 'Remove from favorites'
                  : 'Add to favorites'
              "
            >
              {{ favorites.some((f) => f.videoId === item.videoId) ? "♥" : "♡" }}
            </button>
          </article>
        </template>

        <p v-else class="recent-empty">
          No music found. Try another search keyword.
        </p>
      </div>

      <!-- RECENTLY PLAYED -->
      <div v-else-if="recentMusic.length" class="music-list recent-list">
        <h2>Recently Played</h2>

        <article v-for="item in recentMusic" :key="item.id" class="music-item">
          <img
            v-if="item.thumbnailUrl || item.thumbnail"
            :src="item.thumbnailUrl || item.thumbnail"
            alt="Music thumbnail"
          />

          <div class="music-info">
            <h3>{{ item.title }}</h3>
            <p>{{ item.channelName || item.channelTitle }}</p>
          </div>

          <button
            class="favorite-button"
            :class="{
              'is-favorite': favorites.some((f) => f.videoId === item.videoId),
            }"
            @click="toggleFavorite(item)"
            :title="
              favorites.some((f) => f.videoId === item.videoId)
                ? 'Remove from favorites'
                : 'Add to favorites'
            "
          >
            {{ favorites.some((f) => f.videoId === item.videoId) ? "♥" : "♡" }}
          </button>

          <button @click="playSaved(item)">Play</button>

          <button class="delete-button" @click="deleteRecent(item)">
            Delete
          </button>
        </article>
      </div>

      <!-- EMPTY STATE -->
      <p v-else class="empty-state">
        Search for YouTube music to accompany your focus sessions.
      </p>
    </section>

    <section v-else-if="activeTab === 'favorites'" class="music-section">
      <div class="favorite-filters">
        <label
          >Title
          <input
            v-model="favoriteFilter"
            type="search"
            placeholder="Search title..."
        /></label>
        <label
          >Source
          <select v-model="favoriteSource">
            <option value="all">All</option>
            <option value="youtube">YouTube</option>
            <option value="my_music">My Music</option>
          </select></label
        >
        <label
          >Sort
          <select v-model="favoriteSort">
            <option value="recent">Recently Added</option>
            <option value="oldest">Oldest Added</option>
            <option value="az">A–Z</option>
          </select></label
        >
        <span>{{ filteredFavorites.length }} items</span>
      </div>
      <div v-if="filteredFavorites.length" class="music-list">
        <article
          v-for="item in filteredFavorites"
          :key="item.id"
          class="music-item"
        >
          <img
            v-if="item.musicType === 'youtube' && item.thumbnailUrl"
            :src="item.thumbnailUrl"
            alt="Music thumbnail"
          />
          <div v-else class="music-icon">♫</div>
          <div class="music-info">
            <h3>{{ item.title }}</h3>
            <p>
              {{
                item.musicType === "my_music"
                  ? "Personal Music"
                  : item.channelName
              }}
            </p>
          </div>

          <button
            class="favorite-button is-favorite"
            @click="toggleFavorite(item)"
            title="Remove from favorites"
          >
            ♥
          </button>

          <button
            @click="
              item.musicType === 'my_music'
                ? playLocalMusic({ id: item.musicId!, title: item.title })
                : playSaved(item)
            "
          >
            Play
          </button>
        </article>
      </div>
      <p v-else class="empty-state">No favorite music yet.</p>
    </section>

    <section v-else-if="activeTab === 'recommended'" class="music-section">
      <div v-if="recommendedPlaylists.length" class="playlist-grid">
        <article
          v-for="playlist in recommendedPlaylists"
          :key="playlist.id"
          class="recommended-playlist"
        >
          <button
            class="playlist-open"
            type="button"
            :aria-label="`Lihat playlist ${playlist.name}`"
            @click="selectedPlaylist = playlist"
          >
            <div class="playlist-cover" aria-hidden="true">
              <div
                v-for="track in playlist.tracks.slice(0, 4)"
                :key="track.videoId"
                class="cover-tile"
              >
                <img v-if="track.thumbnail" :src="track.thumbnail" alt="" />
                <span v-else>♫</span>
              </div>
            </div>
            <div class="playlist-copy">
              <h2>{{ playlist.name }}</h2>
              <p>{{ playlist.description || "Direkomendasikan untukmu" }}</p>
            </div>
          </button>
          <div class="playlist-footer">
            <span>Playlist · {{ playlist.tracks.length }} lagu</span>
            <button
              class="playlist-play"
              type="button"
              :aria-label="`Putar playlist ${playlist.name}`"
              @click="playRecommendedPlaylist(playlist)"
            >
              ▶
            </button>
          </div>
        </article>
      </div>

      <p v-else class="empty-state">
        No recommended playlists are available yet.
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

      <div class="favorite-filters my-music-filters">
        <label>
          Title
          <input
            v-model="myMusicFilter"
            type="search"
            placeholder="Search title..."
            aria-label="Search My Music by title"
          />
        </label>

        <label>
          Sort
          <select v-model="myMusicSort" aria-label="Sort My Music">
            <option value="recent">Recently Added</option>
            <option value="oldest">Oldest Added</option>
            <option value="az">A–Z</option>
          </select>
        </label>

        <span>{{ filteredMyMusic.length }} items</span>
      </div>

      <div v-if="filteredMyMusic.length" class="music-list">
        <article
          v-for="item in filteredMyMusic"
          :key="item.id"
          class="music-item"
        >
          <div class="music-icon">♫</div>

          <div class="music-info">
            <h3>{{ item.title }}</h3>
            <p>Personal Music</p>
          </div>

          <button
            class="favorite-button"
            :class="{
              'is-favorite': favorites.some(
                (f) =>
                  f.musicType === 'my_music' && f.musicId === Number(item.id),
              ),
            }"
            @click="toggleFavorite({ ...item, musicType: 'my_music' })"
          >
            {{
              favorites.some(
                (f) =>
                  f.musicType === "my_music" && f.musicId === Number(item.id),
              )
                ? "♥"
                : "♡"
            }}
          </button>

          <button @click="playLocalMusic(item)">Play</button>

          <button class="delete-button" @click="deleteMusic(item)">
            Delete
          </button>
        </article>
      </div>

      <p v-else class="empty-state">
        {{
          myMusic.length
            ? "No music matches this filter."
            : "No personal music yet. Upload your first music file!"
        }}
      </p>
    </section>

    <Teleport to="body">
      <div
        v-if="selectedPlaylist"
        class="playlist-modal-backdrop"
        @click.self="selectedPlaylist = null"
      >
        <section
          class="playlist-detail"
          role="dialog"
          aria-modal="true"
          aria-labelledby="playlist-detail-title"
          tabindex="-1"
          @keydown.esc.stop.prevent="selectedPlaylist = null"
        >
          <button
            ref="playlistCloseButton"
            class="playlist-close"
            type="button"
            aria-label="Tutup detail playlist"
            @click="selectedPlaylist = null"
          >
            ×
          </button>
          <div class="playlist-detail-heading">
            <div class="playlist-cover detail-cover" aria-hidden="true">
              <div
                v-for="track in selectedPlaylist.tracks.slice(0, 4)"
                :key="track.videoId"
                class="cover-tile"
              >
                <img v-if="track.thumbnail" :src="track.thumbnail" alt="" />
                <span v-else>♫</span>
              </div>
            </div>
            <div class="playlist-detail-copy">
              <p class="eyebrow">PLAYLIST REKOMENDASI</p>
              <h2 id="playlist-detail-title">{{ selectedPlaylist.name }}</h2>
              <p>{{ selectedPlaylist.description || "Direkomendasikan untukmu" }}</p>
              <span>{{ selectedPlaylist.tracks.length }} lagu</span>
              <button
                class="play-all-button"
                type="button"
                @click="playSelectedPlaylist()"
              >
                ▶ Putar semua
              </button>
            </div>
          </div>

          <div class="playlist-track-list">
            <article
              v-for="(track, index) in selectedPlaylist.tracks"
              :key="track.videoId"
              class="playlist-track"
            >
              <span class="playlist-track-number">{{ index + 1 }}</span>
              <img v-if="track.thumbnail" :src="track.thumbnail" :alt="track.title" />
              <div v-else class="playlist-track-placeholder">♫</div>
              <div class="playlist-track-copy">
                <strong>{{ track.title }}</strong>
                <span>{{ track.channelTitle }}</span>
              </div>
              <button
                type="button"
                class="playlist-track-play"
                :aria-label="`Putar ${track.title}`"
                @click="playSelectedPlaylist(index)"
              >
                ▶
              </button>
            </article>
          </div>
        </section>
      </div>
    </Teleport>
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

.playlist-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 12px;
}

.recommended-playlist {
  min-width: 0;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 12px;
  transition: transform 140ms ease, box-shadow 140ms ease;
}

.recommended-playlist:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 22px var(--shadow-color);
}

.playlist-cover {
  aspect-ratio: 1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  overflow: hidden;
  border-radius: 9px;
  background: var(--bg-accent);
}

.playlist-open {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.playlist-open:focus-visible,
.playlist-play:focus-visible,
.playlist-track-play:focus-visible,
.playlist-close:focus-visible {
  outline: 2px solid var(--accent-color);
  outline-offset: 3px;
}

.cover-tile {
  display: grid;
  place-items: center;
  overflow: hidden;
  background: var(--bg-soft);
  color: var(--accent-color);
  font-size: 24px;
}

.cover-tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.playlist-copy {
  min-width: 0;
  padding: 11px 2px 2px;
}

.playlist-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px;
}

.playlist-footer > span {
  color: var(--text-secondary);
  font-size: 10px;
}

.playlist-copy h2 {
  display: -webkit-box;
  overflow: hidden;
  color: var(--text-main);
  font-size: 13px;
  line-height: 1.35;
  margin: 0 0 4px;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.playlist-copy p {
  display: -webkit-box;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 10px;
  line-height: 1.35;
  margin: 0 0 5px;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.playlist-play {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border: none;
  border-radius: 50%;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 13px;
  cursor: pointer;
  box-shadow: 0 4px 10px var(--shadow-color);
}

.playlist-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 3100;
  display: grid;
  place-items: center;
  padding: 18px;
  background: var(--overlay-color);
  backdrop-filter: blur(4px);
}

.playlist-detail {
  position: relative;
  width: min(100%, 680px);
  max-height: min(88vh, 820px);
  overflow: auto;
  box-sizing: border-box;
  padding: 24px;
  border: 1px solid var(--border-color);
  border-radius: 18px;
  background: var(--bg-card);
  color: var(--text-main);
  box-shadow: 0 24px 80px var(--shadow-color);
}

.playlist-close {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 1;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 50%;
  background: var(--bg-soft);
  color: var(--text-main);
  font-size: 22px;
  cursor: pointer;
}

.playlist-detail-heading {
  display: flex;
  align-items: flex-end;
  gap: 18px;
  padding: 6px 36px 18px 0;
  border-bottom: 1px solid var(--border-color);
}

.detail-cover {
  width: 150px;
  flex-shrink: 0;
}

.playlist-detail-copy {
  min-width: 0;
}

.playlist-detail-copy .eyebrow {
  margin-bottom: 8px;
}

.playlist-detail-copy h2 {
  margin: 0 0 7px;
  color: var(--text-main);
  font-size: 22px;
  overflow-wrap: anywhere;
}

.playlist-detail-copy > p:not(.eyebrow) {
  margin: 0 0 7px;
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.5;
}

.playlist-detail-copy > span {
  color: var(--text-secondary);
  font-size: 10px;
}

.play-all-button {
  display: block;
  margin-top: 12px;
  padding: 9px 13px;
  border: 0;
  border-radius: 20px;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.playlist-track-list {
  margin-top: 10px;
}

.playlist-track {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-color);
}

.playlist-track:last-child {
  border-bottom: 0;
}

.playlist-track-number {
  width: 20px;
  flex-shrink: 0;
  color: var(--text-secondary);
  text-align: center;
  font-size: 10px;
}

.playlist-track > img,
.playlist-track-placeholder {
  width: 48px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 6px;
  object-fit: cover;
}

.playlist-track-placeholder {
  display: grid;
  place-items: center;
  background: var(--bg-accent);
  color: var(--accent-color);
}

.playlist-track-copy {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 4px;
}

.playlist-track-copy strong {
  overflow: hidden;
  color: var(--text-main);
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
}

.playlist-track-copy span {
  overflow: hidden;
  color: var(--text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10px;
}

.playlist-track-play {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border: 0;
  border-radius: 50%;
  background: var(--bg-accent);
  color: var(--accent-color);
  cursor: pointer;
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

.favorite-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
  color: var(--text-secondary);
  font-size: 11px;
}

.favorite-filters label {
  display: flex;
  align-items: center;
  gap: 7px;
}

.favorite-filters input,
.favorite-filters select,
.my-music-filter select {
  min-height: 37px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 9px 11px;
  background: var(--bg-soft);
  color: var(--text-main);
  font: inherit;
  outline: none;
}

.favorite-filters input::placeholder {
  color: var(--text-muted);
}

.favorite-filters input:focus,
.favorite-filters select:focus,
.my-music-filter select:focus {
  border-color: var(--accent-color);
}

.favorite-filters span {
  margin-left: auto;
}

.my-music-filter select {
  flex: 0 0 auto;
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

.music-item .favorite-button {
  background: var(--bg-accent);
  color: var(--text-secondary);
  font-size: 17px;
  padding: 5px 10px;
}

.music-item .favorite-button.is-favorite {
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

.recent-empty {
  text-align: center;
  padding: 35px 15px;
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

.success {
  background: var(--bg-soft);
  color: var(--text-main);
}

.toast {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 1200;
  max-width: min(360px, calc(100vw - 32px));
  padding: 14px 18px;
  border: 1px solid var(--border-color);
  border-left: 4px solid var(--accent-hover);
  border-radius: 12px;
  background: var(--bg-card);
  color: var(--text-main);
  box-shadow: 0 8px 24px var(--shadow-color);
  font-size: 12px;
}
.v-enter-active,
.v-leave-active {
  transition:
    opacity 0.18s,
    transform 0.18s;
}
.v-enter-from,
.v-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

/* RESPONSIVE */
@media (max-width: 600px) {
  .toast {
    top: 12px;
    right: 12px;
    left: 12px;
    max-width: none;
  }

  .page-header h1 {
    font-size: 23px;
  }

  .search-box,
  .upload-card {
    flex-direction: column;
    align-items: stretch;
  }

  .playlist-grid {
    display: grid;
    grid-template-columns: 1fr;
  }

  .music-item {
    flex-wrap: wrap;
  }

  .music-item button {
    margin-left: auto;
  }
}

@media (max-width: 480px) {
  .playlist-modal-backdrop {
    padding: 8px;
  }

  .playlist-detail {
    padding: 17px;
  }

  .playlist-detail-heading {
    align-items: flex-start;
    flex-direction: column;
    padding-right: 28px;
  }

  .detail-cover {
    width: 112px;
  }

  .playlist-detail-copy h2 {
    font-size: 18px;
  }
}
</style>

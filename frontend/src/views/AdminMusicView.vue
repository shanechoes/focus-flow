<script setup lang="ts">
import { onMounted, ref } from "vue";
import { AxiosError } from "axios";
import api from "../services/api";
import { useConfirmationStore } from "../stores/confirmation";

interface PlaylistTrack {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail?: string;
}

interface RecommendedPlaylist {
  id: number;
  name: string;
  description: string | null;
  tracks: PlaylistTrack[];
}

const playlists = ref<RecommendedPlaylist[]>([]);
const confirmationStore = useConfirmationStore();
const searchQuery = ref("");
const searchResults = ref<PlaylistTrack[]>([]);
const selectedTracks = ref<PlaylistTrack[]>([]);
const playlistName = ref("");
const playlistDescription = ref("");
const editingPlaylistId = ref<number | null>(null);
const loading = ref(false);
const searching = ref(false);
const saving = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof AxiosError
    ? String(error.response?.data?.message ?? fallback)
    : fallback;

const loadPlaylists = async () => {
  loading.value = true;
  errorMessage.value = "";

  try {
    const response = await api.get("/music/admin/playlists");
    playlists.value = response.data;
  } catch (error) {
    errorMessage.value = getErrorMessage(error, "Gagal memuat playlist.");
  } finally {
    loading.value = false;
  }
};

const searchYouTube = async () => {
  if (searchQuery.value.trim().length < 2) {
    errorMessage.value = "Masukkan kata kunci minimal 2 karakter.";
    return;
  }

  searching.value = true;
  errorMessage.value = "";

  try {
    const response = await api.get("/music/youtube/search", {
      params: { q: searchQuery.value.trim() },
    });
    searchResults.value = response.data.items ?? [];
  } catch (error) {
    errorMessage.value = getErrorMessage(error, "Gagal mencari lagu YouTube.");
  } finally {
    searching.value = false;
  }
};

const addTrack = (track: PlaylistTrack) => {
  if (selectedTracks.value.some((selected) => selected.videoId === track.videoId)) {
    return;
  }
  selectedTracks.value.push(track);
};

const moveTrack = (index: number, direction: -1 | 1) => {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= selectedTracks.value.length) return;

  const tracks = [...selectedTracks.value];
  const currentTrack = tracks[index];
  const nextTrack = tracks[nextIndex];
  if (!currentTrack || !nextTrack) return;

  tracks[index] = nextTrack;
  tracks[nextIndex] = currentTrack;
  selectedTracks.value = tracks;
};

const removeTrack = (videoId: string) => {
  selectedTracks.value = selectedTracks.value.filter(
    (track) => track.videoId !== videoId,
  );
};

const resetForm = () => {
  playlistName.value = "";
  playlistDescription.value = "";
  selectedTracks.value = [];
  editingPlaylistId.value = null;
  searchResults.value = [];
  searchQuery.value = "";
};

const editPlaylist = (playlist: RecommendedPlaylist) => {
  editingPlaylistId.value = playlist.id;
  playlistName.value = playlist.name;
  playlistDescription.value = playlist.description ?? "";
  selectedTracks.value = playlist.tracks.map((track) => ({ ...track }));
  searchResults.value = [];
  errorMessage.value = "";
  successMessage.value = "";
  window.scrollTo({ top: 0, behavior: "smooth" });
};

const savePlaylist = async () => {
  if (!playlistName.value.trim()) {
    errorMessage.value = "Nama playlist wajib diisi.";
    return;
  }
  if (selectedTracks.value.length === 0) {
    errorMessage.value = "Tambahkan minimal satu lagu ke playlist.";
    return;
  }

  saving.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  const payload = {
    name: playlistName.value.trim(),
    description: playlistDescription.value.trim(),
    tracks: selectedTracks.value,
  };

  try {
    if (editingPlaylistId.value !== null) {
      await api.patch(
        `/music/admin/playlists/${editingPlaylistId.value}`,
        payload,
      );
      successMessage.value = "Playlist rekomendasi berhasil diperbarui.";
    } else {
      await api.post("/music/admin/playlists", payload);
      successMessage.value = "Playlist rekomendasi berhasil dibuat.";
    }

    resetForm();
    await loadPlaylists();
  } catch (error) {
    errorMessage.value = getErrorMessage(error, "Gagal menyimpan playlist.");
  } finally {
    saving.value = false;
  }
};

const deletePlaylist = async (playlist: RecommendedPlaylist) => {
  const confirmed = await confirmationStore.confirm({
    title: "Hapus playlist?",
    message: `Playlist "${playlist.name}" dan semua lagunya akan dihapus.`,
    confirmText: "Hapus playlist",
    variant: "danger",
  });
  if (!confirmed) return;

  errorMessage.value = "";
  successMessage.value = "";

  try {
    await api.delete(`/music/admin/playlists/${playlist.id}`);
    successMessage.value = "Playlist rekomendasi berhasil dihapus.";
    if (editingPlaylistId.value === playlist.id) resetForm();
    await loadPlaylists();
  } catch (error) {
    errorMessage.value = getErrorMessage(error, "Gagal menghapus playlist.");
  }
};

onMounted(loadPlaylists);
</script>

<template>
  <section class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow"><span></span> ADMIN WORKSPACE</p>
        <h1>Playlist Rekomendasi</h1>
        <p class="page-description">
          Susun playlist dari lagu YouTube untuk direkomendasikan ke anggota.
        </p>
      </div>
      <span class="header-badge">♫ {{ playlists.length }} playlist</span>
    </header>

    <p v-if="errorMessage" class="message error" role="alert">
      {{ errorMessage }}
    </p>
    <p v-if="successMessage" class="message success" role="status">
      {{ successMessage }}
    </p>

    <section class="editor-card">
      <div class="section-heading">
        <div>
          <p class="eyebrow">{{ editingPlaylistId ? "EDIT PLAYLIST" : "PLAYLIST BARU" }}</p>
          <h2>{{ editingPlaylistId ? "Atur playlist" : "Buat playlist rekomendasi" }}</h2>
        </div>
        <button
          v-if="editingPlaylistId !== null"
          class="text-button"
          type="button"
          @click="resetForm"
        >
          Batal mengedit
        </button>
      </div>

      <div class="playlist-fields">
        <label>
          Nama playlist
          <input v-model="playlistName" maxlength="150" placeholder="Contoh: Fokus & Lofi" />
        </label>
        <label>
          Deskripsi
          <input
            v-model="playlistDescription"
            maxlength="500"
            placeholder="Musik untuk menemani sesi fokus"
          />
        </label>
      </div>

      <div class="search-panel">
        <h3>Cari lagu di YouTube</h3>
        <form class="search-box" @submit.prevent="searchYouTube">
          <input
            v-model="searchQuery"
            placeholder="Cari judul lagu atau channel..."
            aria-label="Cari lagu YouTube"
          />
          <button type="submit" :disabled="searching">
            {{ searching ? "Mencari..." : "Cari lagu" }}
          </button>
        </form>

        <div v-if="searchResults.length" class="search-results">
          <article
            v-for="track in searchResults"
            :key="track.videoId"
            class="track-row search-result"
          >
            <img v-if="track.thumbnail" :src="track.thumbnail" :alt="track.title" />
            <div v-else class="track-art">♫</div>
            <div class="track-info">
              <strong>{{ track.title }}</strong>
              <span>{{ track.channelTitle }}</span>
            </div>
            <button
              type="button"
              class="secondary-button"
              :disabled="selectedTracks.some((selected) => selected.videoId === track.videoId)"
              @click="addTrack(track)"
            >
              {{ selectedTracks.some((selected) => selected.videoId === track.videoId) ? "Ditambahkan" : "+ Tambah" }}
            </button>
          </article>
        </div>
        <p v-else-if="!searching" class="hint">
          Hasil pencarian yang dipilih akan masuk ke daftar lagu playlist.
        </p>
      </div>

      <div class="selected-section">
        <div class="section-heading compact">
          <div>
            <h3>Urutan lagu</h3>
            <p>{{ selectedTracks.length }} lagu dipilih</p>
          </div>
        </div>
        <div v-if="selectedTracks.length" class="selected-tracks">
          <article
            v-for="(track, index) in selectedTracks"
            :key="track.videoId"
            class="track-row"
          >
            <span class="track-number">{{ index + 1 }}</span>
            <img v-if="track.thumbnail" :src="track.thumbnail" :alt="track.title" />
            <div v-else class="track-art">♫</div>
            <div class="track-info">
              <strong>{{ track.title }}</strong>
              <span>{{ track.channelTitle }}</span>
            </div>
            <div class="track-actions">
              <button
                type="button"
                :disabled="index === 0"
                :aria-label="`Naikkan ${track.title}`"
                @click="moveTrack(index, -1)"
              >↑</button>
              <button
                type="button"
                :disabled="index === selectedTracks.length - 1"
                :aria-label="`Turunkan ${track.title}`"
                @click="moveTrack(index, 1)"
              >↓</button>
              <button
                type="button"
                class="remove-track"
                :aria-label="`Hapus ${track.title} dari playlist`"
                @click="removeTrack(track.videoId)"
              >×</button>
            </div>
          </article>
        </div>
        <p v-else class="hint">Cari lalu tambahkan lagu untuk mengisi playlist.</p>
      </div>

      <div class="form-actions">
        <button
          v-if="editingPlaylistId !== null"
          class="secondary-button"
          type="button"
          @click="resetForm"
        >
          Batal
        </button>
        <button
          class="save-button"
          type="button"
          :disabled="saving || !selectedTracks.length"
          @click="savePlaylist"
        >
          {{ saving ? "Menyimpan..." : editingPlaylistId ? "Simpan perubahan" : "Buat playlist" }}
        </button>
      </div>
    </section>

    <section class="playlist-section">
      <div class="section-heading">
        <div>
          <h2>Playlist yang tersedia</h2>
          <p>Playlist ini akan terlihat di fitur musik anggota.</p>
        </div>
      </div>
      <div v-if="loading" class="state">Memuat playlist...</div>
      <div v-else-if="!playlists.length" class="empty-state">
        Belum ada playlist rekomendasi.
      </div>
      <div v-else class="playlist-grid">
        <article v-for="playlist in playlists" :key="playlist.id" class="playlist-card">
          <div class="playlist-card-heading">
            <div>
              <h3>{{ playlist.name }}</h3>
              <p>{{ playlist.description || "Playlist rekomendasi" }}</p>
            </div>
            <span>{{ playlist.tracks.length }} lagu</span>
          </div>
          <ol class="preview-list">
            <li v-for="track in playlist.tracks.slice(0, 3)" :key="track.videoId">
              {{ track.title }}
            </li>
            <li v-if="playlist.tracks.length > 3" class="more-tracks">
              + {{ playlist.tracks.length - 3 }} lagu lainnya
            </li>
          </ol>
          <div class="card-actions">
            <button class="secondary-button" type="button" @click="editPlaylist(playlist)">
              Edit playlist
            </button>
            <button class="delete-button" type="button" @click="deletePlaylist(playlist)">
              Hapus
            </button>
          </div>
        </article>
      </div>
    </section>
  </section>
</template>

<style scoped>
.admin-page {
  max-width: 1080px;
  margin: 0 auto;
  padding-bottom: 30px;
  color: var(--text-main);
}

.page-header,
.section-heading,
.playlist-card-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}

.page-header {
  position: relative;
  align-items: center;
  overflow: hidden;
  margin-bottom: 22px;
  padding: 27px 30px;
  border: 1px solid var(--border-color);
  border-radius: 18px;
  background:
    radial-gradient(circle at 90% 15%, color-mix(in srgb, var(--accent-color) 19%, transparent), transparent 30%),
    var(--bg-card);
  box-shadow: 0 8px 26px var(--shadow-color);
}

.eyebrow {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0 0 9px;
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.4px;
}

.eyebrow span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent-color);
  box-shadow: 0 0 0 4px var(--bg-accent);
}

.page-header h1 {
  margin: 0;
  color: var(--text-main);
  font-size: 26px;
  letter-spacing: -0.5px;
}

.page-description,
.section-heading p {
  margin: 7px 0 0;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.header-badge {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  padding: 10px 13px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-soft);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.message {
  margin: 0 0 14px;
  padding: 12px 14px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  font-size: 12px;
}

.error {
  border-color: color-mix(in srgb, var(--danger-color) 25%, var(--border-color));
  background: var(--danger-bg);
  color: var(--danger-color);
}

.success {
  border-color: color-mix(in srgb, var(--success-color) 25%, var(--border-color));
  background: var(--success-bg);
  color: var(--success-color);
}

.editor-card,
.playlist-section {
  margin-bottom: 18px;
  padding: 20px;
  border: 1px solid var(--border-color);
  border-radius: 16px;
  background: var(--bg-card);
  box-shadow: 0 5px 16px var(--shadow-color);
}

.section-heading {
  align-items: center;
  margin-bottom: 16px;
}

.section-heading h2,
.section-heading h3 {
  margin: 0;
  color: var(--text-main);
  font-size: 15px;
  letter-spacing: -0.2px;
}

.playlist-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 20px;
}

.playlist-fields label {
  display: grid;
  gap: 7px;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
}

.playlist-fields input,
.search-box input {
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid var(--border-color);
  border-radius: 9px;
  outline: none;
  background: var(--input-bg);
  color: var(--text-main);
  font-size: 12px;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.playlist-fields input:focus,
.search-box input:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-color) 14%, transparent);
}

.search-panel,
.selected-section {
  margin-top: 16px;
  padding-top: 17px;
  border-top: 1px solid var(--border-color);
}

.search-panel h3,
.selected-section h3 {
  margin: 0 0 10px;
  color: var(--text-main);
  font-size: 12px;
}

.search-box {
  display: flex;
  gap: 9px;
}

.search-box input {
  flex: 1;
}

.search-box button,
.save-button {
  padding: 10px 14px;
  border: 0;
  border-radius: 9px;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 11px;
  font-weight: 650;
  transition: filter 140ms ease, opacity 140ms ease;
}

.search-box button:hover:not(:disabled),
.save-button:hover:not(:disabled) {
  filter: brightness(0.96);
}

.search-box button:disabled,
.save-button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.search-results,
.selected-tracks {
  margin-top: 12px;
}

.track-row {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
  padding: 10px 8px;
  border-bottom: 1px solid var(--border-color);
  border-radius: 8px;
  transition: background-color 140ms ease;
}

.track-row:hover {
  background: var(--bg-soft);
}

.track-row:last-child {
  border-bottom-color: transparent;
}

.track-row img,
.track-art {
  width: 56px;
  height: 42px;
  flex: 0 0 auto;
  border-radius: 7px;
  object-fit: cover;
}

.track-art {
  display: grid;
  place-items: center;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 18px;
}

.track-info {
  display: grid;
  flex: 1;
  gap: 4px;
  min-width: 0;
}

.track-info strong {
  overflow: hidden;
  color: var(--text-main);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.track-info span,
.hint {
  color: var(--text-secondary);
  font-size: 11px;
}

.hint {
  margin: 10px 0 3px;
  line-height: 1.6;
}

.track-number {
  width: 22px;
  color: var(--text-secondary);
  font-size: 11px;
  text-align: center;
}

.track-actions {
  display: flex;
  gap: 5px;
}

.track-actions button {
  width: 30px;
  height: 30px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-soft);
  color: var(--text-main);
  transition: border-color 140ms ease, background-color 140ms ease;
}

.track-actions button:hover:not(:disabled) {
  border-color: var(--accent-color);
  background: var(--bg-accent);
}

.track-actions button:disabled {
  cursor: default;
  opacity: 0.4;
}

.track-actions .remove-track {
  color: var(--danger-color);
}

.secondary-button,
.delete-button,
.text-button {
  padding: 9px 12px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 600;
  transition: filter 140ms ease, border-color 140ms ease;
}

.secondary-button {
  border-color: var(--border-color);
  background: var(--bg-soft);
  color: var(--text-main);
}

.secondary-button:hover:not(:disabled) {
  border-color: var(--accent-color);
}

.secondary-button:disabled {
  cursor: default;
  opacity: 0.55;
}

.delete-button {
  background: var(--danger-bg);
  color: var(--danger-color);
}

.text-button {
  background: transparent;
  color: var(--accent-color);
}

.delete-button:hover,
.text-button:hover {
  filter: brightness(0.94);
}

.compact {
  margin-bottom: 5px;
}

.compact p {
  margin-top: 4px;
}

.form-actions,
.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}

.playlist-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.playlist-card {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--border-color);
  border-radius: 13px;
  background: var(--bg-card);
  transition: border-color 140ms ease, box-shadow 140ms ease, transform 140ms ease;
}

.playlist-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--accent-color) 45%, var(--border-color));
  box-shadow: 0 8px 22px var(--shadow-color);
}

.playlist-card-heading h3 {
  margin: 0;
  color: var(--text-main);
  font-size: 13px;
}

.playlist-card-heading p {
  margin: 5px 0 0;
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.5;
}

.playlist-card-heading > span {
  flex: 0 0 auto;
  padding: 5px 8px;
  border-radius: 8px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.preview-list {
  padding-left: 20px;
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.9;
}

.preview-list li {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.preview-list .more-tracks {
  margin-left: -20px;
  color: var(--accent-color);
  list-style: none;
}

.state,
.empty-state {
  padding: 32px 14px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
  text-align: center;
}

button:focus-visible {
  outline: 2px solid var(--accent-color);
  outline-offset: 3px;
}

@media (max-width: 700px) {
  .page-header {
    align-items: flex-start;
    flex-direction: column;
    padding: 22px;
  }

  .playlist-fields,
  .playlist-grid {
    grid-template-columns: 1fr;
  }

  .editor-card,
  .playlist-section {
    padding: 16px;
  }

  .track-row {
    flex-wrap: wrap;
  }
}
</style>

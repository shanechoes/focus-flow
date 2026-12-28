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
.admin-page { color: var(--text-main); }
.page-header, .section-heading, .playlist-card-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
.page-header { align-items: center; margin-bottom: 22px; }
.eyebrow { color: var(--accent-color); font-size: 10px; font-weight: 700; letter-spacing: 1.3px; margin: 0 0 8px; }
.eyebrow span { display: inline-block; width: 18px; height: 1px; background: var(--accent-color); vertical-align: middle; margin-right: 8px; }
h1 { margin: 0; font-size: 27px; }
.page-description, .section-heading p { color: var(--text-secondary); font-size: 11px; margin: 7px 0 0; }
.header-badge { border-radius: 18px; background: var(--bg-accent); color: var(--accent-color); padding: 9px 13px; font-size: 11px; white-space: nowrap; }
.message { padding: 12px; border-radius: 8px; margin: 0 0 14px; font-size: 11px; }
.error { background: var(--bg-accent); color: var(--accent-color); }
.success { background: var(--bg-soft); color: var(--text-main); }
.editor-card, .playlist-section { background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 12px; padding: 18px; margin-bottom: 18px; }
.section-heading { align-items: center; margin-bottom: 14px; }
.section-heading h2, .section-heading h3 { margin: 0; font-size: 14px; }
.playlist-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; }
.playlist-fields label { display: grid; gap: 7px; color: var(--text-secondary); font-size: 10px; }
.playlist-fields input, .search-box input { min-width: 0; border: 1px solid var(--border-color); border-radius: 8px; background: var(--bg-soft); color: var(--text-main); padding: 11px; font-size: 11px; }
.search-panel, .selected-section { border-top: 1px solid var(--border-color); padding-top: 16px; margin-top: 15px; }
.search-panel h3, .selected-section h3 { font-size: 12px; margin: 0 0 10px; }
.search-box { display: flex; gap: 9px; }
.search-box input { flex: 1; }
.search-box button, .save-button { border: 0; border-radius: 8px; background: var(--accent-color); color: var(--accent-contrast); padding: 10px 13px; font-size: 10px; cursor: pointer; }
.search-box button:disabled, .save-button:disabled { opacity: .6; cursor: not-allowed; }
.search-results, .selected-tracks { margin-top: 10px; }
.track-row { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 9px 0; border-bottom: 1px solid var(--border-color); }
.track-row:last-child { border-bottom: 0; }
.track-row img, .track-art { width: 54px; height: 40px; flex-shrink: 0; border-radius: 6px; object-fit: cover; }
.track-art { display: grid; place-items: center; background: var(--bg-accent); color: var(--accent-color); font-size: 18px; }
.track-info { flex: 1; min-width: 0; display: grid; gap: 4px; }
.track-info strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
.track-info span, .hint { color: var(--text-secondary); font-size: 10px; }
.hint { margin: 10px 0 3px; }
.track-number { width: 20px; text-align: center; color: var(--text-secondary); font-size: 10px; }
.track-actions { display: flex; gap: 4px; }
.track-actions button { width: 27px; height: 27px; border: 1px solid var(--border-color); border-radius: 6px; background: var(--bg-soft); color: var(--text-main); cursor: pointer; }
.track-actions button:disabled { opacity: .35; cursor: default; }
.track-actions .remove-track { color: var(--accent-color); }
.secondary-button, .delete-button, .text-button { border: 0; border-radius: 7px; padding: 8px 10px; font-size: 10px; cursor: pointer; }
.secondary-button { background: var(--bg-soft); color: var(--text-main); }
.secondary-button:disabled { opacity: .5; cursor: default; }
.delete-button, .text-button { background: var(--bg-accent); color: var(--accent-color); }
.text-button { background: transparent; }
.compact { margin-bottom: 4px; }
.compact p { margin-top: 4px; }
.form-actions, .card-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
.playlist-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.playlist-card { border: 1px solid var(--border-color); border-radius: 10px; padding: 14px; min-width: 0; }
.playlist-card-heading h3 { font-size: 13px; margin: 0; }
.playlist-card-heading p { color: var(--text-secondary); font-size: 10px; margin: 5px 0 0; }
.playlist-card-heading > span { color: var(--accent-color); font-size: 10px; white-space: nowrap; }
.preview-list { padding-left: 20px; color: var(--text-secondary); font-size: 10px; line-height: 1.8; }
.preview-list li { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.preview-list .more-tracks { list-style: none; margin-left: -20px; color: var(--accent-color); }
.state, .empty-state { color: var(--text-secondary); text-align: center; padding: 28px 10px; font-size: 11px; }
@media (max-width: 700px) {
  .page-header { align-items: flex-start; flex-direction: column; }
  .playlist-fields, .playlist-grid { grid-template-columns: 1fr; }
  .track-row { flex-wrap: wrap; }
}
</style>

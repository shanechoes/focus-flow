<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import { AxiosError } from "axios";
import { useRouter } from "vue-router";
import api from "../services/api";
import { useAuthStore } from "../stores/auth";

interface UserProfile {
  id: number;
  name: string;
  email: string;
  profilePhoto: string | null;
  role: "Admin" | "Supervisor" | "Member";
  createdAt?: string;
}

const router = useRouter();
const authStore = useAuthStore();
const profile = ref<UserProfile | null>(null);
const profilePhotoUrl = ref<string | null>(null);
const activeProfileTab = ref<"profile" | "password">("profile");
const loading = ref(true);
const uploadingPhoto = ref(false);
const changingPassword = ref(false);
const savingProfile = ref(false);
const editingProfile = ref(false);
const errorMessage = ref("");
const photoErrorMessage = ref("");
const successMessage = ref("");
const profileErrorMessage = ref("");
const profileSuccessMessage = ref("");
const passwordErrorMessage = ref("");
const passwordSuccessMessage = ref("");
const currentPassword = ref("");
const newPassword = ref("");
const confirmNewPassword = ref("");
const profileForm = ref({ name: "", email: "" });

const releaseProfilePhotoUrl = () => {
  if (profilePhotoUrl.value) {
    URL.revokeObjectURL(profilePhotoUrl.value);
    profilePhotoUrl.value = null;
  }
};

const loadProfilePhoto = async () => {
  photoErrorMessage.value = "";

  if (!profile.value?.profilePhoto) {
    releaseProfilePhotoUrl();
    return;
  }

  try {
    const response = await api.get("/users/profile/photo", {
      params: { _: Date.now() },
      responseType: "blob",
    });
    const nextPhotoUrl = URL.createObjectURL(response.data);
    releaseProfilePhotoUrl();
    profilePhotoUrl.value = nextPhotoUrl;
  } catch (error) {
    if (!(error instanceof AxiosError) || error.response?.status !== 404) {
      console.error("Gagal mengambil foto profil:", error);
      photoErrorMessage.value = "Gagal memuat foto profil.";
    }
  }
};

const loadProfile = async () => {
  try {
    const response = await api.get("/users/profile");
    profile.value = response.data;
    await loadProfilePhoto();
  } catch (error) {
    console.error("Gagal mengambil profil:", error);
    errorMessage.value = "Gagal memuat informasi profil.";
  } finally {
    loading.value = false;
  }
};

const getApiErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof AxiosError) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(", ");
    }

    if (typeof message === "string") {
      return message;
    }
  }

  return fallback;
};

const startProfileEdit = () => {
  if (!profile.value) return;

  profileForm.value = {
    name: profile.value.name,
    email: profile.value.email,
  };
  profileErrorMessage.value = "";
  profileSuccessMessage.value = "";
  editingProfile.value = true;
};

const cancelProfileEdit = () => {
  editingProfile.value = false;
  profileErrorMessage.value = "";
};

const saveProfile = async () => {
  const name = profileForm.value.name.trim();
  const email = profileForm.value.email.trim();

  profileErrorMessage.value = "";
  profileSuccessMessage.value = "";

  if (!name || !email) {
    profileErrorMessage.value = "Nama dan email wajib diisi.";
    return;
  }

  savingProfile.value = true;

  try {
    const response = await api.patch("/users/profile", { name, email });
    const updatedProfile: UserProfile | undefined = response.data.user;

    if (!updatedProfile) {
      throw new Error("Data profil yang diperbarui tidak ditemukan.");
    }

    const currentProfile = profile.value;
    if (!currentProfile) {
      throw new Error("Data profil tidak tersedia.");
    }

    profile.value = { ...currentProfile, ...updatedProfile };

    if (authStore.user) {
      authStore.setUser({
        ...authStore.user,
        email: updatedProfile.email,
      });
    }

    editingProfile.value = false;
    profileSuccessMessage.value =
      response.data.message || "Profil berhasil diperbarui.";
  } catch (error) {
    console.error("Gagal memperbarui profil:", error);
    profileErrorMessage.value = getApiErrorMessage(
      error,
      "Gagal memperbarui profil.",
    );
  } finally {
    savingProfile.value = false;
  }
};

const handlePhotoChange = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";

  if (!file) return;

  successMessage.value = "";
  photoErrorMessage.value = "";

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    photoErrorMessage.value = "Pilih foto berformat JPG, PNG, atau WEBP.";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    photoErrorMessage.value = "Ukuran foto maksimal 5 MB.";
    return;
  }

  const formData = new FormData();
  formData.append("file", file);
  uploadingPhoto.value = true;

  try {
    const response = await api.post("/users/profile/photo", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });

    if (profile.value && response.data.profilePhoto) {
      profile.value.profilePhoto = response.data.profilePhoto;
    }

    window.dispatchEvent(new Event("profile-photo-updated"));
    successMessage.value = "Foto profil berhasil diperbarui.";
    await loadProfilePhoto();
  } catch (error) {
    console.error("Gagal mengunggah foto profil:", error);
    photoErrorMessage.value = getApiErrorMessage(
      error,
      "Gagal memperbarui foto profil.",
    );
  } finally {
    uploadingPhoto.value = false;
  }
};

const logout = async () => {
  authStore.logout();
  await router.replace({ name: "login" });
};

const handlePasswordChange = async () => {
  passwordErrorMessage.value = "";
  passwordSuccessMessage.value = "";

  if (newPassword.value.length < 8) {
    passwordErrorMessage.value = "Password baru minimal 8 karakter.";
    return;
  }

  if (newPassword.value !== confirmNewPassword.value) {
    passwordErrorMessage.value = "Konfirmasi password baru tidak cocok.";
    return;
  }

  changingPassword.value = true;

  try {
    const response = await api.patch("/users/profile/password", {
      currentPassword: currentPassword.value,
      newPassword: newPassword.value,
    });

    passwordSuccessMessage.value =
      response.data.message || "Password berhasil diperbarui.";
    currentPassword.value = "";
    newPassword.value = "";
    confirmNewPassword.value = "";
  } catch (error) {
    console.error("Gagal mengganti password:", error);
    passwordErrorMessage.value = getApiErrorMessage(
      error,
      "Gagal mengganti password.",
    );
  } finally {
    changingPassword.value = false;
  }
};

const formatMemberSince = (createdAt?: string) => {
  if (!createdAt) return "Tanggal tidak tersedia";

  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "Tanggal tidak tersedia";

  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

onMounted(loadProfile);
onUnmounted(releaseProfilePhotoUrl);
</script>

<template>
  <div class="profile-page">
    <header class="page-header">
      <div>
        <p class="eyebrow">ACCOUNT SETTINGS</p>
        <h1>My Profile</h1>
        <p class="subtitle">Kelola informasi akun dan profil kamu.</p>
      </div>
    </header>

    <div v-if="loading" class="profile-card message">Memuat profil...</div>

    <div v-else-if="errorMessage" class="profile-card message">
      {{ errorMessage }}
    </div>

    <template v-else-if="profile">
      <div class="profile-card">
        <nav class="profile-tabs" aria-label="Navigasi profil">
          <button
            type="button"
            class="profile-tab"
            :class="{ active: activeProfileTab === 'profile' }"
            :aria-selected="activeProfileTab === 'profile'"
            role="tab"
            @click="activeProfileTab = 'profile'"
          >
            Profile
          </button>
          <button
            type="button"
            class="profile-tab"
            :class="{ active: activeProfileTab === 'password' }"
            :aria-selected="activeProfileTab === 'password'"
            role="tab"
            @click="activeProfileTab = 'password'"
          >
            Ganti Password
          </button>
        </nav>

        <div v-if="activeProfileTab === 'profile'" class="profile-content">
          <div class="profile-avatar">
            <img
              v-if="profilePhotoUrl"
              :src="profilePhotoUrl"
              alt="Foto profil"
            />
            <span v-else>{{ profile.name.charAt(0).toUpperCase() }}</span>
          </div>

          <template v-if="!editingProfile">
            <h2>{{ profile.name }}</h2>
            <p class="profile-email">{{ profile.email }}</p>
          </template>

          <div v-if="!editingProfile" class="profile-details">
            <div class="detail-item">
              <span>Peran</span>
              <strong>{{ profile.role }}</strong>
            </div>
            <div class="detail-item">
              <span>Bergabung sejak</span>
              <strong>{{ formatMemberSince(profile.createdAt) }}</strong>
            </div>
          </div>

          <form
            v-else
            class="profile-edit-form"
            @submit.prevent="saveProfile"
          >
            <label for="profile-name">Nama</label>
            <input
              id="profile-name"
              v-model="profileForm.name"
              type="text"
              maxlength="100"
              required
            />

            <label for="profile-email">Email</label>
            <input
              id="profile-email"
              v-model="profileForm.email"
              type="email"
              maxlength="150"
              required
            />

            <p v-if="profileErrorMessage" class="feedback error-message">
              {{ profileErrorMessage }}
            </p>

            <div class="profile-edit-actions">
              <button
                class="action-button change-photo"
                type="submit"
                :disabled="savingProfile"
              >
                {{ savingProfile ? "Menyimpan..." : "Simpan Profil" }}
              </button>
              <button
                class="action-button logout-button"
                type="button"
                :disabled="savingProfile"
                @click="cancelProfileEdit"
              >
                Batal
              </button>
            </div>
          </form>

          <div class="profile-actions">
            <button
              v-if="!editingProfile"
              class="action-button logout-button"
              type="button"
              @click="startProfileEdit"
            >
              Edit Profil
            </button>
            <label
              class="action-button change-photo"
              :class="{ disabled: uploadingPhoto }"
            >
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                :disabled="uploadingPhoto"
                @change="handlePhotoChange"
              />
              {{ uploadingPhoto ? "Mengunggah..." : "Ubah Foto Profil" }}
            </label>
            <button class="action-button logout-button" @click="logout">
              Logout
            </button>
          </div>

          <p v-if="profileSuccessMessage" class="feedback success-message">
            {{ profileSuccessMessage }}
          </p>
          <p v-if="photoErrorMessage" class="feedback error-message">
            {{ photoErrorMessage }}
          </p>
          <p v-if="successMessage" class="feedback success-message">
            {{ successMessage }}
          </p>
        </div>

        <form
          v-else
          class="password-section"
          @submit.prevent="handlePasswordChange"
        >
          <h2>Ganti Password</h2>
          <p class="password-description">
            Gunakan password saat ini untuk mengatur password baru.
          </p>

          <label for="current-password">Password Saat Ini</label>
          <input
            id="current-password"
            v-model="currentPassword"
            type="password"
            autocomplete="current-password"
            required
          />

          <label for="new-password">Password Baru</label>
          <input
            id="new-password"
            v-model="newPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            maxlength="72"
            required
          />

          <label for="confirm-new-password">Konfirmasi Password Baru</label>
          <input
            id="confirm-new-password"
            v-model="confirmNewPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            maxlength="72"
            required
          />

          <p v-if="passwordErrorMessage" class="feedback error-message">
            {{ passwordErrorMessage }}
          </p>
          <p v-if="passwordSuccessMessage" class="feedback success-message">
            {{ passwordSuccessMessage }}
          </p>

          <button
            class="action-button change-photo password-submit"
            type="submit"
            :disabled="changingPassword"
          >
            {{ changingPassword ? "Menyimpan..." : "Simpan Password Baru" }}
          </button>
        </form>
      </div>
    </template>
  </div>
</template>

<style scoped>
.profile-page {
  width: 100%;
  color: var(--text-main);
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 28px;
}

.eyebrow {
  margin-bottom: 10px;
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
}

.page-header h1 {
  color: var(--text-main);
  font-size: 27px;
}

.subtitle {
  margin-top: 8px;
  color: var(--text-muted);
  font-size: 11px;
}

.profile-card {
  width: 100%;
  max-width: 900px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  padding: 28px;
  box-shadow: 0 2px 8px var(--shadow-color);
}

.profile-tabs {
  display: flex;
  gap: 24px;
  margin: -28px -28px 28px;
  padding: 0 28px;
  border-bottom: 1px solid var(--border-color);
}

.profile-tab {
  padding: 15px 2px 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease;
}

.profile-tab.active {
  border-bottom-color: var(--accent-color);
  color: var(--accent-color);
  font-weight: 600;
}

.profile-content {
  text-align: center;
}

.profile-avatar {
  width: 90px;
  height: 90px;
  margin: 0 auto 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 34px;
  font-weight: 700;
  overflow: hidden;
  box-shadow: 0 0 0 5px var(--bg-soft);
}

.profile-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.profile-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 24px;
}

.profile-details {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  max-width: 540px;
  margin: 24px auto 0;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-soft);
  text-align: center;
}

.detail-item span {
  color: var(--text-secondary);
  font-size: 12px;
}

.detail-item strong {
  font-size: 13px;
}

.profile-edit-form {
  max-width: 480px;
  margin: 24px auto 0;
  text-align: left;
}

.profile-edit-form label {
  display: block;
  margin: 14px 0 7px;
  font-size: 13px;
  font-weight: 600;
}

.profile-edit-form input {
  width: 100%;
  height: 42px;
  padding: 0 12px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  outline: none;
  background: var(--input-bg);
  color: var(--text-main);
}

.profile-edit-form input:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px
    color-mix(in srgb, var(--accent-color) 14%, transparent);
}

.profile-edit-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
}

.action-button {
  min-height: 40px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    transform 0.2s ease;
}

.action-button:hover:not(:disabled):not(.disabled) {
  transform: translateY(-1px);
}

.change-photo {
  background: var(--accent-color);
  border-color: var(--accent-color);
  color: var(--accent-contrast);
}

.change-photo:hover:not(.disabled) {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
}

.change-photo.disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.change-photo input {
  display: none;
}

.logout-button {
  background: var(--bg-card);
  color: var(--text-main);
  border-color: var(--border-color);
}

.logout-button:hover {
  background: var(--bg-soft);
}

.feedback {
  margin-top: 12px;
  font-size: 12px;
}

.error-message {
  color: var(--danger-color);
}

.success-message {
  color: var(--success-color);
}

.profile-content h2 {
  margin: 8px 0 6px;
  font-size: 20px;
}

.profile-email {
  color: var(--text-muted);
  font-size: 13px;
}

.password-section {
  max-width: 560px;
  margin: 0 auto;
  text-align: left;
}

.password-section h2 {
  margin-bottom: 6px;
  font-size: 18px;
}

.password-description {
  margin-bottom: 20px;
  color: var(--text-secondary);
  font-size: 13px;
}

.password-section label {
  display: block;
  margin: 14px 0 7px;
  color: var(--text-main);
  font-size: 13px;
  font-weight: 600;
}

.password-section input {
  width: 100%;
  height: 42px;
  padding: 0 12px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  outline: none;
  background: var(--input-bg);
}

.password-section input:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px
    color-mix(in srgb, var(--accent-color) 14%, transparent);
}

.password-submit {
  margin-top: 18px;
}

.password-submit:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.profile-edit-actions button:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.message {
  color: var(--text-main);
  padding: 24px 28px;
}

@media (max-width: 600px) {
  .page-header h1 {
    font-size: 23px;
  }

  .profile-card {
    padding: 20px;
  }

  .profile-tabs {
    gap: 18px;
    margin: -20px -20px 24px;
    padding: 0 20px;
  }

  .profile-details {
    grid-template-columns: 1fr;
  }

  .profile-actions {
    justify-content: stretch;
  }

  .profile-actions > *,
  .profile-edit-actions > * {
    flex: 1 1 auto;
  }

  .password-section h2 {
    font-size: 17px;
  }
}
</style>

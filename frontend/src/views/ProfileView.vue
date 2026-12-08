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
  createdAt?: string;
}

const router = useRouter();
const authStore = useAuthStore();
const profile = ref<UserProfile | null>(null);
const profilePhotoUrl = ref<string | null>(null);
const loading = ref(true);
const uploadingPhoto = ref(false);
const changingPassword = ref(false);
const errorMessage = ref("");
const photoErrorMessage = ref("");
const successMessage = ref("");
const passwordErrorMessage = ref("");
const passwordSuccessMessage = ref("");
const currentPassword = ref("");
const newPassword = ref("");
const confirmNewPassword = ref("");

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

onMounted(loadProfile);
onUnmounted(releaseProfilePhotoUrl);
</script>

<template>
  <div class="profile-page">
    <div class="profile-header">
      <h1>My Profile</h1>
      <p>Kelola informasi akun dan profil kamu.</p>
    </div>

    <div class="profile-card">
      <div v-if="loading" class="message">Memuat profil...</div>

      <div v-else-if="errorMessage" class="message">
        {{ errorMessage }}
      </div>

      <div v-else-if="profile" class="profile-content">
        <div class="profile-avatar">
          <img
            v-if="profilePhotoUrl"
            :src="profilePhotoUrl"
            alt="Foto profil"
          />
          <span v-else>{{ profile.name.charAt(0).toUpperCase() }}</span>
        </div>

        <h2>{{ profile.name }}</h2>
        <p class="profile-email">{{ profile.email }}</p>

        <div class="profile-actions">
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

        <p v-if="photoErrorMessage" class="feedback error-message">
          {{ photoErrorMessage }}
        </p>
        <p v-if="successMessage" class="feedback success-message">
          {{ successMessage }}
        </p>

        <div class="profile-details">
          <div class="detail-item">
            <span>Nama Lengkap</span>
            <strong>{{ profile.name }}</strong>
          </div>

          <div class="detail-item">
            <span>Email</span>
            <strong>{{ profile.email }}</strong>
          </div>
        </div>

        <form
          v-if="profile && !loading && !errorMessage"
          class="password-section"
          @submit.prevent="handlePasswordChange"
        >
          <h2>Ganti Password</h2>
          <p>Gunakan password saat ini untuk mengatur password baru.</p>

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
    </div>
  </div>
</template>

<style scoped>
.profile-page {
  padding: 35px;
  color: var(--text-main);
}

.profile-header {
  margin-bottom: 25px;
}

.profile-header h1 {
  font-size: 28px;
  margin-bottom: 8px;
  color: var(--text-main);
}

.profile-header p {
  color: var(--text-secondary);
}

.profile-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 18px;
  padding: 35px;
  max-width: 650px;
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
  font-size: 36px;
  font-weight: 700;
  overflow: hidden;
}

.profile-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.profile-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 20px;
}

.action-button {
  min-height: 40px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-color);
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease;
}

.change-photo {
  background: var(--accent-color);
  border-color: var(--accent-color);
  color: var(--bg-card);
}

.change-photo:hover:not(.disabled) {
  background: var(--accent-color);
  border-color: var(--accent-color);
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
  color: var(--accent-color);
}

.success-message {
  color: var(--text-secondary);
}

.profile-content h2 {
  margin-bottom: 6px;
}

.profile-email {
  color: var(--text-main);
}

.profile-details {
  margin-top: 30px;
  text-align: left;
}

.password-section {
  margin-top: 30px;
  padding-top: 24px;
  border-top: 1px solid var(--border-color);
  text-align: left;
}

.password-section h2 {
  margin-bottom: 6px;
  font-size: 18px;
}

.password-section > p:first-of-type {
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
  background: var(--bg-soft);
  color: var(--text-main);
}

.password-section input:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px rgba(173, 102, 91, 0.14);
}

.password-submit {
  margin-top: 18px;
}

.password-submit:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.detail-item {
  padding: 17px 0;
  border-top: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.detail-item span {
  font-size: 13px;
  color: var(--text-main);
}

.detail-item strong {
  font-size: 15px;
}

.message {
  color: var(--text-main);
}
</style>

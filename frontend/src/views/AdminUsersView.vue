<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { AxiosError } from 'axios';
import api from '../services/api';
import { useAuthStore, type UserRole } from '../stores/auth';

interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  profilePhoto: string | null;
  createdAt: string;
}

const authStore = useAuthStore();
const router = useRouter();
const users = ref<ManagedUser[]>([]);
const userPhotoUrls = ref<Record<number, string>>({});
const userPhotoErrors = ref<Record<number, string>>({});
const loading = ref(false);
const savingUserId = ref<number | null>(null);
const showCreateForm = ref(false);
const creatingUser = ref(false);
const createUserError = ref('');
const newUserForm = ref({
  name: '',
  email: '',
  password: '',
  role: 'Member' as UserRole,
});
const errorMessage = ref('');
const successMessage = ref('');
const roleCounts = computed(() => ({
  members: users.value.filter(user => user.role === 'Member').length,
  supervisors: users.value.filter(user => user.role === 'Supervisor').length,
  admins: users.value.filter(user => user.role === 'Admin').length,
}));

const getInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('') || '?';

const getRoleLabel = (role: UserRole) =>
  role === 'Supervisor' ? 'Atasan' : role === 'Member' ? 'Anggota' : 'Admin';

let isViewMounted = false;

const releaseUserPhotoUrls = () => {
  Object.values(userPhotoUrls.value).forEach(URL.revokeObjectURL);
  userPhotoUrls.value = {};
  userPhotoErrors.value = {};
};

const loadUserPhotos = async (userList: ManagedUser[]) => {
  releaseUserPhotoUrls();

  await Promise.all(
    userList
      .filter(user => user.profilePhoto)
      .map(async user => {
        try {
          const response = await api.get(
            `/users/admin/users/${user.id}/photo`,
            { responseType: 'blob' },
          );
          const photoUrl = URL.createObjectURL(response.data);
          if (isViewMounted) {
            userPhotoUrls.value[user.id] = photoUrl;
          } else {
            URL.revokeObjectURL(photoUrl);
          }
        } catch (error) {
          console.error(`Gagal memuat foto profil pengguna #${user.id}:`, error);
          if (isViewMounted) {
            userPhotoErrors.value[user.id] =
              'Foto profil gagal dimuat; inisial ditampilkan.';
          }
        }
      }),
  );
};

const loadUsers = async () => {
  loading.value = true;
  errorMessage.value = '';

  try {
    const response = await api.get('/users/admin/users');
    users.value = response.data;
    await loadUserPhotos(users.value);
  } catch (error) {
    console.error('Gagal memuat daftar pengguna:', error);
    errorMessage.value =
      error instanceof AxiosError
        ? String(error.response?.data?.message ?? 'Gagal memuat pengguna.')
        : 'Gagal memuat pengguna.';
  } finally {
    loading.value = false;
  }
};

const updateRole = async (user: ManagedUser, event: Event) => {
  const select = event.target;
  if (!(select instanceof HTMLSelectElement)) return;

  const previousRole = user.role;
  const nextRole = select.value as UserRole;
  if (nextRole === previousRole) return;

  savingUserId.value = user.id;
  errorMessage.value = '';
  successMessage.value = '';

  try {
    const response = await api.patch(
      `/users/admin/users/${user.id}/role`,
      { role: nextRole },
    );
    user.role = response.data.role;

    if (authStore.user?.userId === user.id) {
      authStore.setUser({ ...authStore.user, role: response.data.role });
      if (response.data.role !== 'Admin') {
        await router.replace({ name: 'dashboard' });
      }
    }

    successMessage.value = `Role ${user.name} diperbarui menjadi ${user.role}.`;
  } catch (error) {
    console.error('Gagal mengubah role pengguna:', error);
    user.role = previousRole;
    select.value = previousRole;
    errorMessage.value =
      error instanceof AxiosError
        ? String(error.response?.data?.message ?? 'Gagal mengubah role.')
        : 'Gagal mengubah role.';
  } finally {
    savingUserId.value = null;
  }
};

const createUser = async () => {
  createUserError.value = '';
  successMessage.value = '';

  try {
    creatingUser.value = true;
    const response = await api.post('/users/admin/users', {
      name: newUserForm.value.name.trim(),
      email: newUserForm.value.email.trim(),
      password: newUserForm.value.password,
      role: newUserForm.value.role,
    });

    successMessage.value = `Akun ${response.data.name} berhasil ditambahkan.`;
    showCreateForm.value = false;
    newUserForm.value = {
      name: '',
      email: '',
      password: '',
      role: 'Member',
    };
    await loadUsers();
  } catch (error) {
    console.error('Gagal menambahkan akun:', error);
    createUserError.value =
      error instanceof AxiosError
        ? String(error.response?.data?.message ?? 'Gagal menambahkan akun.')
        : 'Gagal menambahkan akun.';
  } finally {
    creatingUser.value = false;
  }
};

const openCreateForm = () => {
  createUserError.value = '';
  showCreateForm.value = true;
};

const closeCreateForm = () => {
  if (creatingUser.value) return;

  showCreateForm.value = false;
  createUserError.value = '';
  newUserForm.value = {
    name: '',
    email: '',
    password: '',
    role: 'Member',
  };
};

onMounted(() => {
  isViewMounted = true;
  void loadUsers();
});

onUnmounted(() => {
  isViewMounted = false;
  releaseUserPhotoUrls();
});
</script>

<template>
  <section class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow"><span></span> ADMIN WORKSPACE</p>
        <h1>Pengguna &amp; Role</h1>
        <p class="page-description">
          Kelola akun dan atur akses tim VeloTask.
        </p>
      </div>
      <div class="header-badge">
        <span aria-hidden="true">✦</span>
        Kontrol akses
      </div>
      <button
        class="add-account-button"
        type="button"
        @click="openCreateForm"
      >
        + Tambah akun
      </button>
    </header>

    <section
      v-if="!loading && !errorMessage && users.length"
      class="role-summary"
      aria-label="Ringkasan role pengguna"
    >
      <article class="summary-card">
        <div class="summary-icon member-icon" aria-hidden="true">♙</div>
        <div>
          <span>Anggota</span>
          <strong>{{ roleCounts.members }}</strong>
        </div>
      </article>
      <article class="summary-card">
        <div class="summary-icon supervisor-icon" aria-hidden="true">✦</div>
        <div>
          <span>Atasan</span>
          <strong>{{ roleCounts.supervisors }}</strong>
        </div>
      </article>
      <article class="summary-card">
        <div class="summary-icon admin-icon" aria-hidden="true">⚙</div>
        <div>
          <span>Admin</span>
          <strong>{{ roleCounts.admins }}</strong>
        </div>
      </article>
    </section>

    <p v-if="errorMessage" class="message error" role="alert">
      <span aria-hidden="true">!</span>
      {{ errorMessage }}
    </p>
    <p v-if="successMessage" class="message success" role="status">
      <span aria-hidden="true">✓</span>
      {{ successMessage }}
    </p>

    <div v-if="loading" class="state" role="status" aria-live="polite">
      <span class="loading-mark" aria-hidden="true"></span>
      Memuat daftar pengguna...
    </div>
    <div v-else-if="users.length === 0" class="empty-state">
      <div class="empty-icon" aria-hidden="true">♙</div>
      <h2>Belum ada pengguna</h2>
      <p>Akun yang terdaftar akan muncul di sini.</p>
    </div>
    <section v-else class="users-section">
      <div class="section-header">
        <div>
          <h2>Daftar akun</h2>
          <p>Pilih role untuk mengatur hak akses setiap pengguna.</p>
        </div>
        <span class="account-count">{{ users.length }} akun</span>
      </div>

      <div class="user-grid">
        <article v-for="user in users" :key="user.id" class="user-card">
          <div class="user-card-header">
            <div class="user-identity">
              <div
                class="user-avatar"
                :class="`avatar-${user.role.toLowerCase()}`"
                :title="userPhotoErrors[user.id]"
                aria-hidden="true"
              >
                <img
                  v-if="userPhotoUrls[user.id]"
                  :src="userPhotoUrls[user.id]"
                  alt=""
                />
                <span v-else>{{ getInitials(user.name) }}</span>
              </div>
              <div class="user-info">
                <h3>{{ user.name }}</h3>
                <span>{{ user.email }}</span>
              </div>
            </div>
            <span class="role-badge" :class="`role-${user.role.toLowerCase()}`">
              {{ getRoleLabel(user.role) }}
            </span>
          </div>

          <div class="user-card-footer">
            <div class="role-hint">
              <span class="role-indicator" aria-hidden="true"></span>
              <span>Hak akses akun</span>
            </div>
            <label class="role-control">
              <span>Ubah role</span>
              <select
                :value="user.role"
                :aria-label="`Ubah role ${user.name}`"
                :disabled="savingUserId === user.id"
                @change="updateRole(user, $event)"
              >
                <option value="Member">Anggota</option>
                <option value="Supervisor">Atasan</option>
                <option value="Admin">Admin</option>
              </select>
            </label>
          </div>
          <div v-if="savingUserId === user.id" class="saving-indicator">
            Menyimpan perubahan...
          </div>
        </article>
      </div>
    </section>

    <div
      v-if="showCreateForm"
      class="modal-overlay"
      @click.self="closeCreateForm"
    >
      <section
        class="create-user-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-user-title"
      >
        <div class="modal-heading">
          <div>
            <p class="eyebrow"><span></span> AKUN BARU</p>
            <h2 id="create-user-title">Tambah akun</h2>
          </div>
          <button
            type="button"
            class="modal-close"
            aria-label="Tutup formulir"
            :disabled="creatingUser"
            @click="closeCreateForm"
          >
            ×
          </button>
        </div>
        <form class="create-user-form" @submit.prevent="createUser">
          <label>
            Nama
            <input
              v-model="newUserForm.name"
              type="text"
              maxlength="100"
              autocomplete="name"
              required
            />
          </label>
          <label>
            Email
            <input
              v-model="newUserForm.email"
              type="email"
              maxlength="150"
              autocomplete="email"
              required
            />
          </label>
          <label>
            Password awal
            <input
              v-model="newUserForm.password"
              type="password"
              minlength="8"
              maxlength="72"
              autocomplete="new-password"
              required
            />
            <small>Minimal 8 karakter.</small>
          </label>
          <label>
            Role
            <select v-model="newUserForm.role">
              <option value="Member">Anggota</option>
              <option value="Supervisor">Atasan</option>
              <option value="Admin">Admin</option>
            </select>
          </label>
          <p v-if="createUserError" class="message error" role="alert">
            {{ createUserError }}
          </p>
          <div class="modal-actions">
            <button
              type="button"
              class="cancel-button"
              :disabled="creatingUser"
              @click="closeCreateForm"
            >
              Batal
            </button>
            <button
              type="submit"
              class="submit-button"
              :disabled="creatingUser"
            >
              {{ creatingUser ? 'Menyimpan...' : 'Buat akun' }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </section>
</template>

<style scoped>
.add-account-button,
.submit-button {
  border: 0;
  border-radius: 9px;
  padding: 10px 14px;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}

.add-account-button:hover,
.submit-button:hover:not(:disabled) {
  filter: brightness(0.96);
}

.submit-button:disabled,
.cancel-button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.modal-overlay {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 20px;
  background: var(--overlay-color);
}

.create-user-modal {
  width: min(100%, 440px);
  max-height: min(90vh, 680px);
  overflow: auto;
  padding: 23px;
  border: 1px solid var(--border-color);
  border-radius: 16px;
  background: var(--bg-card);
  box-shadow: 0 18px 55px var(--shadow-color);
}

.modal-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 20px;
}

.modal-heading h2 {
  color: var(--text-main);
  font-size: 19px;
}

.modal-close {
  width: 30px;
  height: 30px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-main);
  color: var(--text-secondary);
  font-size: 20px;
  cursor: pointer;
}

.modal-close:disabled {
  cursor: wait;
  opacity: 0.65;
}

.create-user-form {
  display: grid;
  gap: 14px;
}

.create-user-form label {
  display: grid;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
}

.create-user-form input,
.create-user-form select {
  width: 100%;
  padding: 10px 11px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  outline: none;
  background: var(--bg-main);
  color: var(--text-main);
  font: inherit;
}

.create-user-form input:focus,
.create-user-form select:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px var(--bg-accent);
}

.create-user-form small {
  color: var(--text-muted);
  font-weight: 400;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 5px;
}

.cancel-button {
  padding: 9px 13px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-main);
  color: var(--text-main);
  font-size: 11px;
  cursor: pointer;
}

.create-user-form .message {
  margin: 0;
  padding: 9px 11px;
}

.admin-page {
  max-width: 1080px;
  margin: 0 auto;
  padding-bottom: 30px;
}

.page-header {
  position: relative;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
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
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.4px;
  margin-bottom: 9px;
}

.eyebrow span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent-color);
  box-shadow: 0 0 0 4px var(--bg-accent);
}

.page-header h1 {
  color: var(--text-main);
  font-size: 26px;
  letter-spacing: -0.5px;
}

.page-description {
  margin-top: 7px;
  color: var(--text-secondary);
  font-size: 12px;
}

.header-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  padding: 10px 13px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-soft);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
}

.header-badge span {
  color: var(--accent-color);
  font-size: 15px;
}

.role-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 13px;
  margin-bottom: 27px;
}

.summary-card {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 15px 17px;
  border: 1px solid var(--border-color);
  border-radius: 13px;
  background: var(--bg-card);
  box-shadow: 0 5px 16px var(--shadow-color);
}

.summary-icon {
  display: grid;
  flex: 0 0 38px;
  width: 38px;
  height: 38px;
  place-items: center;
  border-radius: 11px;
  font-size: 17px;
}

.member-icon {
  background: var(--role-member-bg);
  color: var(--role-member-color);
}

.supervisor-icon {
  background: var(--info-bg);
  color: var(--role-supervisor-color);
}

.admin-icon {
  background: var(--success-bg);
  color: var(--role-admin-color);
}

.summary-card > div:last-child {
  display: grid;
  min-width: 0;
  gap: 4px;
}

.summary-card span {
  color: var(--text-secondary);
  font-size: 10px;
}

.summary-card strong {
  color: var(--text-main);
  font-size: 20px;
  line-height: 1;
}

.users-section {
  padding: 20px;
  border: 1px solid var(--border-color);
  border-radius: 16px;
  background: var(--bg-card);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  margin-bottom: 15px;
}

.section-header h2 {
  color: var(--text-main);
  font-size: 15px;
}

.section-header p {
  margin-top: 5px;
  color: var(--text-secondary);
  font-size: 11px;
}

.account-count {
  flex: 0 0 auto;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 600;
}

.user-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 12px;
}

.user-card {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--border-color);
  border-radius: 13px;
  background: var(--bg-card);
  transition:
    border-color 0.18s ease,
    box-shadow 0.18s ease,
    transform 0.18s ease;
}

.user-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--accent-color) 32%, transparent);
  box-shadow: 0 8px 22px var(--shadow-color);
}

.user-card-header,
.user-identity,
.user-card-footer {
  display: flex;
  align-items: center;
}

.user-card-header {
  justify-content: space-between;
  gap: 10px;
}

.user-identity {
  min-width: 0;
  gap: 11px;
}

.user-avatar {
  display: grid;
  flex: 0 0 42px;
  width: 42px;
  height: 42px;
  place-items: center;
  border-radius: 13px;
  overflow: hidden;
  font-size: 12px;
  font-weight: 700;
}

.user-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.user-avatar span {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
}

.avatar-member {
  background: var(--role-member-bg);
  color: var(--role-member-color);
}

.avatar-supervisor {
  background: var(--info-bg);
  color: var(--role-supervisor-color);
}

.avatar-admin {
  background: var(--success-bg);
  color: var(--role-admin-color);
}

.user-info {
  display: grid;
  min-width: 0;
  gap: 4px;
}

.user-info h3 {
  overflow: hidden;
  color: var(--text-main);
  font-size: 12px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-info span {
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.role-badge {
  flex: 0 0 auto;
  padding: 5px 8px;
  border-radius: 7px;
  font-size: 9px;
  font-weight: 600;
}

.role-member {
  background: var(--role-member-bg);
  color: var(--role-member-color);
}

.role-supervisor {
  background: var(--info-bg);
  color: var(--info-color);
}

.role-admin {
  background: var(--success-bg);
  color: var(--success-color);
}

.user-card-footer {
  justify-content: space-between;
  gap: 12px;
  margin-top: 15px;
  padding-top: 13px;
  border-top: 1px solid var(--border-color);
}

.role-hint {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--text-muted);
  font-size: 10px;
}

.role-indicator {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--success-color);
}

.role-control {
  display: grid;
  flex: 0 0 145px;
  gap: 5px;
}

.role-control > span {
  color: var(--text-secondary);
  font-size: 9px;
}

.role-control select {
  width: 100%;
  padding: 8px 9px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  outline: none;
  background: var(--bg-main);
  color: var(--text-main);
  font-size: 10px;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.role-control select:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px var(--bg-accent);
}

.role-control select:disabled {
  cursor: wait;
  opacity: 0.65;
}

.saving-indicator {
  margin-top: 8px;
  color: var(--accent-color);
  font-size: 9px;
  text-align: right;
}

.state,
.empty-state {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 38px 20px;
  border: 1px solid var(--border-color);
  border-radius: 14px;
  background: var(--bg-card);
  color: var(--text-secondary);
  text-align: center;
  font-size: 11px;
}

.loading-mark {
  width: 22px;
  height: 22px;
  border: 2px solid var(--border-color);
  border-top-color: var(--accent-color);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.empty-icon {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border-radius: 14px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 20px;
}

.empty-state h2 {
  color: var(--text-main);
  font-size: 14px;
}

.empty-state p {
  font-size: 11px;
}

.message {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 15px;
  padding: 12px 14px;
  border: 1px solid transparent;
  border-radius: 10px;
  font-size: 11px;
}

.message.error {
  border-color: var(--danger-color);
  background: var(--danger-bg);
  color: var(--danger-color);
}

.message.success {
  border-color: var(--success-color);
  background: var(--success-bg);
  color: var(--success-color);
}

@media (max-width: 700px) {
  .page-header {
    align-items: flex-start;
    flex-wrap: wrap;
    padding: 23px;
  }

  .header-badge {
    display: none;
  }

  .add-account-button {
    margin-left: auto;
  }

  .users-section {
    padding: 15px;
  }

  .user-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 460px) {
  .page-header {
    padding: 20px;
  }

  .page-header h1 {
    font-size: 22px;
  }

  .role-summary {
    gap: 7px;
  }

  .summary-card {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
    padding: 11px;
  }

  .summary-icon {
    width: 32px;
    height: 32px;
    flex-basis: 32px;
  }

  .summary-card strong {
    font-size: 18px;
  }

  .section-header {
    align-items: flex-start;
  }

  .user-card {
    padding: 13px;
  }

  .user-card-header {
    align-items: flex-start;
  }

  .user-card-footer {
    align-items: flex-start;
    flex-direction: column;
  }

  .role-control {
    flex-basis: auto;
    width: 100%;
  }
}
</style>


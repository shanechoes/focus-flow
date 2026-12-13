<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { AxiosError } from 'axios';
import api from '../services/api';
import { useAuthStore, type UserRole } from '../stores/auth';

interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

const authStore = useAuthStore();
const router = useRouter();
const users = ref<ManagedUser[]>([]);
const loading = ref(false);
const savingUserId = ref<number | null>(null);
const errorMessage = ref('');
const successMessage = ref('');

const loadUsers = async () => {
  loading.value = true;
  errorMessage.value = '';

  try {
    const response = await api.get('/users/admin/users');
    users.value = response.data;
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

onMounted(loadUsers);
</script>

<template>
  <section class="admin-page">
    <header>
      <p class="eyebrow">ADMINISTRATION</p>
      <h1>Pengguna &amp; Role</h1>
      <p>Atur akses anggota dan atasan FocusFlow.</p>
    </header>

    <p v-if="errorMessage" class="message error">{{ errorMessage }}</p>
    <p v-if="successMessage" class="message success">{{ successMessage }}</p>

    <div v-if="loading" class="state">Memuat pengguna...</div>
    <div v-else-if="users.length === 0" class="state">
      Belum ada pengguna.
    </div>
    <div v-else class="user-list">
      <article v-for="user in users" :key="user.id" class="user-row">
        <div class="user-info">
          <strong>{{ user.name }}</strong>
          <span>{{ user.email }}</span>
        </div>

        <label class="role-control">
          <span>Role</span>
          <select
            :value="user.role"
            :disabled="savingUserId === user.id"
            @change="updateRole(user, $event)"
          >
            <option value="Member">Anggota</option>
            <option value="Supervisor">Atasan</option>
            <option value="Admin">Admin</option>
          </select>
        </label>
      </article>
    </div>
  </section>
</template>

<style scoped>
.admin-page {
  max-width: 900px;
  margin: 0 auto;
}

header {
  margin-bottom: 24px;
}

.eyebrow {
  color: #a96559;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  margin-bottom: 10px;
}

h1 {
  font-size: 27px;
}

header > p:last-child {
  color: #77736d;
  font-size: 12px;
  margin-top: 8px;
}

.user-list,
.state {
  background: white;
  border: 1px solid #f0ece6;
  border-radius: 12px;
}

.user-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 17px 20px;
  border-bottom: 1px solid #f0ece6;
}

.user-row:last-child {
  border-bottom: 0;
}

.user-info {
  display: grid;
  gap: 5px;
  min-width: 0;
}

.user-info strong {
  color: #57524c;
  font-size: 13px;
}

.user-info span,
.role-control span {
  color: #817a72;
  font-size: 11px;
  overflow-wrap: anywhere;
}

.role-control {
  display: grid;
  gap: 6px;
}

.role-control select {
  min-width: 135px;
  padding: 9px;
  border: 1px solid #eee8e2;
  border-radius: 8px;
  background: #fdfcfb;
  color: #57524c;
}

.state {
  padding: 30px;
  color: #77736d;
  font-size: 12px;
  text-align: center;
}

.message {
  margin-bottom: 15px;
  padding: 11px 13px;
  border-radius: 8px;
  font-size: 12px;
}

.message.error {
  color: #a44f47;
  background: #fff0ed;
}

.message.success {
  color: #4f7655;
  background: #edf5ec;
}

@media (max-width: 520px) {
  .user-row {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { AxiosError } from 'axios';

import api from '../services/api';
import { useAuthStore } from '../stores/auth';

const router = useRouter();
const authStore = useAuthStore();

const email = ref('');
const password = ref('');

const loading = ref(false);
const errorMessage = ref('');

async function handleLogin() {
  errorMessage.value = '';
  loading.value = true;

  try {
    // Mengirim email dan password ke backend
    const response = await api.post('/auth/login', {
      email: email.value,
      password: password.value,
    });

    const token = response.data.access_token;

    // Simpan token agar request berikutnya membawa JWT
    localStorage.setItem('access_token', token);

    // Mengambil informasi pengguna
    const profileResponse = await api.get('/auth/profile');

    // Simpan sesi ke Pinia
    authStore.setSession(token, profileResponse.data);

    // Pindah ke Dashboard
    await router.push({ name: 'dashboard' });

  } catch (error) {
    localStorage.removeItem('access_token');
    authStore.logout();

    if (error instanceof AxiosError) {
      if (error.response?.status === 401) {
        errorMessage.value = 'Email atau password salah.';
      } else {
        errorMessage.value =
          error.response?.data?.message ||
          'Terjadi kesalahan. Silakan coba lagi.';
      }
    } else {
      errorMessage.value = 'Terjadi kesalahan. Silakan coba lagi.';
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main>
    <h1>FocusFlow</h1>

    <h2>Login</h2>
    <p>Welcome back to FocusFlow!</p>

    <form @submit.prevent="handleLogin">
      <div>
        <label for="email">Email</label>
        <input
          id="email"
          v-model="email"
          type="email"
          placeholder="Enter your email"
          required
        />
      </div>

      <div>
        <label for="password">Password</label>
        <input
          id="password"
          v-model="password"
          type="password"
          placeholder="Enter your password"
          required
        />
      </div>

      <p v-if="errorMessage">
        {{ errorMessage }}
      </p>

      <button type="submit" :disabled="loading">
        {{ loading ? 'Logging in...' : 'Login' }}
      </button>
    </form>

    <p>
      Don't have an account?
      <RouterLink to="/register">Register</RouterLink>
    </p>
  </main>
</template>

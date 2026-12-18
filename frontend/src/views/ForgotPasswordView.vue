<script setup lang="ts">
import { ref } from 'vue';
import { AxiosError } from 'axios';
import api from '../services/api';

const email = ref('');
const loading = ref(false);
const errorMessage = ref('');
const successMessage = ref('');

async function requestPasswordReset() {
  loading.value = true;
  errorMessage.value = '';
  successMessage.value = '';

  try {
    const response = await api.post('/auth/forgot-password', {
      email: email.value.trim(),
    });
    successMessage.value =
      response.data?.message ??
      'If the email is registered, a password reset link will be sent.';
  } catch (error) {
    console.error('Gagal meminta reset password:', error);
    errorMessage.value =
      error instanceof AxiosError
        ? String(
            error.response?.data?.message ??
              'Unable to send a password reset link. Please try again.',
          )
        : 'Unable to send a password reset link. Please try again.';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="auth-page">
    <section class="auth-card">
      <div class="brand">
        <span class="brand-icon" aria-hidden="true">✓</span>
        VeloTask
      </div>
      <h1>Forgot password?</h1>
      <p class="description">
        Enter the email address linked to your account. If it is registered,
        we’ll send you a reset link.
      </p>

      <form v-if="!successMessage" @submit.prevent="requestPasswordReset">
        <label class="form-field" for="email">Email Address</label>
        <input
          id="email"
          v-model="email"
          type="email"
          autocomplete="email"
          placeholder="name@example.com"
          required
        />
        <p v-if="errorMessage" class="message error" role="alert">
          {{ errorMessage }}
        </p>
        <button class="submit-button" type="submit" :disabled="loading">
          {{ loading ? 'Sending...' : 'Send reset link' }}
        </button>
      </form>

      <p v-if="successMessage" class="message success" role="status">
        {{ successMessage }}
      </p>
      <RouterLink class="back-link" to="/login">Back to sign in</RouterLink>
    </section>
  </main>
</template>

<style scoped>
.auth-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--bg-main);
}

.auth-card {
  width: 100%;
  max-width: 430px;
  padding: 38px;
  border: 1px solid var(--border-color);
  border-radius: 18px;
  background: var(--bg-card);
  box-shadow: 0 16px 48px rgba(90, 70, 55, 0.08);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 32px;
  color: var(--text-main);
  font-size: 18px;
  font-weight: 800;
}

.brand-icon {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 11px;
  background: var(--accent-color);
  color: white;
}

h1 {
  color: var(--text-main);
  font-size: 26px;
}

.description {
  margin: 10px 0 26px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.form-field {
  display: block;
  margin-bottom: 9px;
  color: var(--text-main);
  font-size: 12px;
  font-weight: 700;
}

input {
  width: 100%;
  height: 50px;
  padding: 0 14px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  outline: none;
  background: var(--bg-soft);
  color: var(--text-main);
  font: inherit;
}

input:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px rgba(223, 155, 141, 0.13);
}

.submit-button {
  width: 100%;
  min-height: 50px;
  margin-top: 16px;
  border: 0;
  border-radius: 10px;
  background: var(--accent-color);
  color: white;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.submit-button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.message {
  margin-top: 15px;
  padding: 12px;
  border-radius: 9px;
  font-size: 12px;
  line-height: 1.5;
}

.message.error {
  background: var(--bg-accent);
  color: var(--text-main);
}

.message.success {
  background: #f1f8ef;
  color: #4f7655;
}

.back-link {
  display: block;
  margin-top: 22px;
  color: var(--accent-color);
  font-size: 12px;
  font-weight: 700;
  text-align: center;
  text-decoration: none;
}

.back-link:hover {
  text-decoration: underline;
}

@media (max-width: 480px) {
  .auth-card {
    padding: 28px 22px;
  }
}
</style>

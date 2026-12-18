<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { AxiosError } from 'axios';
import api from '../services/api';

const route = useRoute();
const token = computed(() =>
  typeof route.query.token === 'string' ? route.query.token : '',
);
const approvalRequired = computed(
  () => route.query.approval === 'required',
);
const newPassword = ref('');
const confirmPassword = ref('');
const approvalConfirmed = ref(false);
const loading = ref(false);
const errorMessage = ref('');
const successMessage = ref('');

async function completePasswordReset() {
  errorMessage.value = '';
  successMessage.value = '';

  if (!token.value) {
    errorMessage.value = 'This reset link is invalid or incomplete.';
    return;
  }

  if (newPassword.value !== confirmPassword.value) {
    errorMessage.value = 'The password confirmation does not match.';
    return;
  }

  if (approvalRequired.value && !approvalConfirmed.value) {
    errorMessage.value =
      'Approve the administrator’s request before resetting your password.';
    return;
  }

  loading.value = true;

  try {
    const response = await api.post('/auth/reset-password', {
      token: token.value,
      newPassword: newPassword.value,
      approved: approvalRequired.value && approvalConfirmed.value,
    });
    successMessage.value =
      response.data?.message ?? 'Your password has been updated.';
    newPassword.value = '';
    confirmPassword.value = '';
  } catch (error) {
    console.error('Gagal menyimpan password baru:', error);
    errorMessage.value =
      error instanceof AxiosError
        ? String(
            error.response?.data?.message ??
              'Unable to reset your password. Request a new link and try again.',
          )
        : 'Unable to reset your password. Request a new link and try again.';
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
      <h1>Set a new password</h1>
      <p class="description">
        Choose a password with at least 8 characters.
      </p>

      <form v-if="!successMessage" @submit.prevent="completePasswordReset">
        <template v-if="token">
          <label class="form-field" for="new-password">New password</label>
          <input
            id="new-password"
            v-model="newPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            maxlength="72"
            required
          />

          <label class="form-field second-field" for="confirm-password">
            Confirm new password
          </label>
          <input
            id="confirm-password"
            v-model="confirmPassword"
            type="password"
            autocomplete="new-password"
            minlength="8"
            maxlength="72"
            required
          />

          <label v-if="approvalRequired" class="approval-check">
            <input
              v-model="approvalConfirmed"
              type="checkbox"
              name="approval"
              required
            />
            <span>
              I approve this password reset request and want to set a new
              password for my account.
            </span>
          </label>
        </template>
        <p v-else class="message error" role="alert">
          This reset link is invalid or incomplete. Request a new one.
        </p>

        <p v-if="errorMessage" class="message error" role="alert">
          {{ errorMessage }}
        </p>
        <button
          v-if="token"
          class="submit-button"
          type="submit"
          :disabled="loading"
        >
          {{
            loading
              ? 'Updating...'
              : approvalRequired
                ? 'Approve and set password'
                : 'Update password'
          }}
        </button>
      </form>

      <p v-if="successMessage" class="message success" role="status">
        {{ successMessage }}
      </p>
      <RouterLink class="back-link" to="/forgot-password">
        Request a new reset link
      </RouterLink>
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

.second-field {
  margin-top: 18px;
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

.approval-check {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-top: 18px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.approval-check input {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin: 1px 0 0;
  accent-color: var(--accent-color);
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

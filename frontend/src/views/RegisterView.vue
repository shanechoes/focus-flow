<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { AxiosError } from "axios";

import api from "../services/api";
import {
  clearGuestTasks,
  readGuestTasks,
} from "../utils/guestTasks";

const router = useRouter();

const name = ref("");
const email = ref("");
const password = ref("");
const confirmPassword = ref("");

const showPassword = ref(false);
const loading = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

async function handleRegister() {
  errorMessage.value = "";
  successMessage.value = "";

  if (password.value.length < 8) {
    errorMessage.value = "Password minimal harus 8 karakter.";
    return;
  }

  if (password.value !== confirmPassword.value) {
    errorMessage.value = "Konfirmasi password tidak cocok.";
    return;
  }

  loading.value = true;

  try {
    let guestTasks: ReturnType<typeof readGuestTasks> = [];
    let guestTasksWarning = "";

    try {
      guestTasks = readGuestTasks();
    } catch (error) {
      console.error("Tugas tamu tidak dapat disiapkan untuk dipindahkan:", error);
      guestTasksWarning =
        " Akun tetap dibuat, tetapi tugas tamu tidak dapat dipindahkan.";
    }

    await api.post("/users/register", {
      name: name.value.trim(),
      email: email.value.trim(),
      password: password.value,
      ...(guestTasks.length > 0
        ? {
            guestTasks: guestTasks.map(
              ({ title, description, deadline, priority, status }) => ({
                title,
                description,
                deadline,
                priority,
                status,
              }),
            ),
          }
        : {}),
    });

    if (guestTasks.length > 0) {
      try {
        clearGuestTasks();
      } catch (error) {
        console.error("Tugas tamu berhasil dipindahkan tetapi gagal dihapus:", error);
        guestTasksWarning =
          " Tugas sudah dipindahkan, tetapi data lokal gagal dihapus.";
      }
    }

    successMessage.value = guestTasksWarning
      ? `Akun berhasil dibuat! Silakan login.${guestTasksWarning}`
      : guestTasks.length > 0
        ? `Akun berhasil dibuat! ${guestTasks.length} tugas tamu dipindahkan ke akun. Silakan login.`
        : "Akun berhasil dibuat! Silakan login menggunakan akun kamu.";

    setTimeout(() => {
      router.push({ name: "login" });
    }, 1500);
  } catch (error) {
    if (error instanceof AxiosError) {
      if (error.response?.status === 409) {
        errorMessage.value = "Email tersebut sudah terdaftar.";
      } else if (!error.response) {
        errorMessage.value =
          "Tidak dapat terhubung ke server. Pastikan backend berjalan.";
      } else {
        const message = error.response.data?.message;

        errorMessage.value = Array.isArray(message)
          ? message.join(", ")
          : message || "Registrasi gagal. Silakan coba lagi.";
      }
    } else {
      errorMessage.value = "Terjadi kesalahan saat registrasi.";
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="auth-page">
    <div class="auth-card">
      <!-- LEFT PANEL -->
      <section class="auth-decoration">
        <div class="brand">
          <span class="brand-icon">✓</span>
          <span>FocusFlow</span>
        </div>

        <div class="decoration-content">
          <span class="eyebrow">START YOUR JOURNEY</span>

          <h1>
            A fresh start
            <span>begins here.</span>
          </h1>

          <p>
            Build better habits, organize your daily activities, and make time
            for what matters.
          </p>

          <div class="quote-card">
            <span class="quote-icon">✦</span>
            <p>"The secret of getting ahead is getting started."</p>
            <small>— Mark Twain</small>
          </div>
        </div>

        <div class="decoration-footer">
          Create your own productivity journey. ✨
        </div>
      </section>

      <!-- REGISTER FORM -->
      <section class="auth-form-section">
        <div class="auth-form">
          <div class="mobile-brand">
            <span class="brand-icon">✓</span>
            VeloTask
          </div>

          <span class="eyebrow">GET STARTED</span>

          <h2>Create your account</h2>

          <p class="form-description">
            Join VeloTask and start organizing your day.
          </p>

          <form @submit.prevent="handleRegister">
            <div class="form-group">
              <label for="name">Full Name</label>

              <input
                id="name"
                v-model="name"
                type="text"
                placeholder="Enter your full name"
                autocomplete="name"
                maxlength="100"
                required
              />
            </div>

            <div class="form-group">
              <label for="email">Email Address</label>

              <input
                id="email"
                v-model="email"
                type="email"
                placeholder="name@example.com"
                autocomplete="email"
                maxlength="150"
                required
              />
            </div>

            <div class="form-group">
              <label for="password">Password</label>

              <div class="password-input">
                <input
                  id="password"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  placeholder="Minimum 8 characters"
                  autocomplete="new-password"
                  maxlength="72"
                  required
                />

                <button
                  type="button"
                  class="show-password"
                  @click="showPassword = !showPassword"
                >
                  {{ showPassword ? "Hide" : "Show" }}
                </button>
              </div>

              <small class="input-hint"> Use at least 8 characters. </small>
            </div>

            <div class="form-group">
              <label for="confirm-password"> Confirm Password </label>

              <input
                id="confirm-password"
                v-model="confirmPassword"
                type="password"
                placeholder="Re-enter your password"
                autocomplete="new-password"
                maxlength="72"
                required
              />
            </div>

            <div v-if="errorMessage" class="error-message">
              {{ errorMessage }}
            </div>

            <div v-if="successMessage" class="success-message">
              {{ successMessage }}
            </div>

            <button type="submit" class="submit-button" :disabled="loading">
              {{ loading ? "Creating Account..." : "Create Account" }}
              <span>→</span>
            </button>
          </form>

          <p class="auth-switch">
            Already have an account?
            <RouterLink to="/login">Sign In</RouterLink>
          </p>

          <div class="auth-bottom">
            VeloTask © 2026 · Your productivity companion
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
/* Menggunakan desain dan warna yang sama dengan Login */

.auth-page {
  min-height: 100vh;
  padding: 35px 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-main);
}

.auth-card {
  width: 100%;
  max-width: 1020px;
  min-height: 680px;
  display: grid;
  grid-template-columns: 0.9fr 1.1fr;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 22px;
  overflow: hidden;
  box-shadow: 0 20px 60px var(--shadow-color);
}

.auth-decoration {
  padding: 42px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: linear-gradient(145deg, var(--bg-accent), var(--bg-soft));
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--text-main);
  font-size: 21px;
  font-weight: 800;
}

.brand-icon {
  width: 39px;
  height: 39px;
  border-radius: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 22px;
  font-weight: 700;
}

.decoration-content {
  max-width: 350px;
}

.eyebrow {
  color: var(--accent-hover);
  font-size: 10px;
  letter-spacing: 1.8px;
  font-weight: 800;
}

.decoration-content h1 {
  color: var(--text-main);
  font-size: 43px;
  line-height: 1.2;
  letter-spacing: -1.5px;
  margin: 18px 0;
}

.decoration-content h1 span {
  display: block;
  color: var(--accent-color);
}

.decoration-content > p {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.9;
}

.quote-card {
  margin-top: 40px;
  padding: 22px;
  border-radius: 15px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
}

.quote-icon {
  color: var(--accent-color);
  font-size: 23px;
}

.quote-card p {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.8;
  margin: 10px 0;
  font-style: italic;
}

.quote-card small {
  color: var(--text-muted);
  font-size: 10px;
}

.decoration-footer {
  color: var(--text-muted);
  font-size: 11px;
}

.auth-form-section {
  padding: 40px 55px;
  display: flex;
  justify-content: center;
  align-items: center;
  background: var(--bg-card);
}

.auth-form {
  width: 100%;
  max-width: 360px;
}

.mobile-brand {
  display: none;
}

.auth-form h2 {
  color: var(--text-main);
  font-size: 27px;
  margin-top: 13px;
  letter-spacing: -0.7px;
}

.form-description {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.8;
  margin: 10px 0 25px;
}

.form-group {
  margin-bottom: 17px;
}

.form-group label {
  display: block;
  color: var(--text-main);
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 9px;
}

.form-group input {
  width: 100%;
  height: 46px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 0 14px;
  outline: none;
  background: var(--input-bg);
  color: var(--text-main);
  font-size: 12px;
  transition: 0.2s;
}

.form-group input:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px
    color-mix(in srgb, var(--accent-color) 14%, transparent);
}

.form-group input::placeholder {
  color: var(--text-muted);
}

.password-input {
  position: relative;
}

.password-input input {
  padding-right: 65px;
}

.show-password {
  position: absolute;
  right: 13px;
  top: 50%;
  transform: translateY(-50%);
  border: none;
  background: transparent;
  color: var(--accent-color);
  font-size: 10px;
  font-weight: 700;
}

.input-hint {
  display: block;
  color: var(--text-muted);
  font-size: 10px;
  margin-top: 7px;
}

.error-message,
.success-message {
  padding: 11px 12px;
  border-radius: 9px;
  font-size: 11px;
  line-height: 1.6;
  margin-bottom: 13px;
}

.error-message {
  color: var(--danger-color);
  background: var(--danger-bg);
}

.success-message {
  color: var(--success-color);
  background: var(--success-bg);
}

.submit-button {
  width: 100%;
  height: 48px;
  margin-top: 5px;
  border: none;
  border-radius: 10px;
  background: var(--accent-color);
  color: var(--accent-contrast);
  font-size: 13px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  transition: 0.2s;
}

.submit-button:hover:not(:disabled) {
  background: var(--accent-hover);
  transform: translateY(-2px);
}

.submit-button:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.submit-button span {
  font-size: 18px;
}

.auth-switch {
  color: var(--text-secondary);
  text-align: center;
  font-size: 11px;
  margin-top: 22px;
}

.auth-switch a {
  color: var(--accent-color);
  font-weight: 700;
  text-decoration: none;
  margin-left: 4px;
}

.auth-switch a:hover {
  text-decoration: underline;
}

.auth-bottom {
  text-align: center;
  color: var(--text-muted);
  font-size: 9px;
  margin-top: 30px;
}

@media (max-width: 700px) {
  .auth-page {
    padding: 15px;
  }

  .auth-card {
    max-width: 430px;
    min-height: auto;
    display: block;
  }

  .auth-decoration {
    display: none;
  }

  .auth-form-section {
    padding: 35px 27px;
  }

  .mobile-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--text-main);
    font-weight: 800;
    font-size: 20px;
    margin-bottom: 35px;
  }

  .auth-form h2 {
    font-size: 24px;
  }
}
</style>


<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { AxiosError } from "axios";

import api from "../services/api";
import { useAuthStore } from "../stores/auth";

const router = useRouter();
const authStore = useAuthStore();

const email = ref("");
const password = ref("");
const showPassword = ref(false);
const loading = ref(false);
const errorMessage = ref("");

async function handleLogin() {
  errorMessage.value = "";
  loading.value = true;

  try {
    // Login menggunakan API backend
    const response = await api.post("/auth/login", {
      email: email.value.trim(),
      password: password.value,
    });

    const token = response.data.access_token;

    if (!token) {
      throw new Error("Token tidak ditemukan dari server.");
    }

    // Simpan token sebelum mengambil profil
    localStorage.setItem("access_token", token);

    try {
      const profileResponse = await api.get("/auth/profile");

      authStore.setSession(token, profileResponse.data);

      await router.push({ name: "dashboard" });
    } catch {
      localStorage.removeItem("access_token");
      authStore.logout();

      errorMessage.value =
        "Login berhasil, tetapi profil gagal dimuat. Silakan coba lagi.";
    }
  } catch (error) {
    if (error instanceof AxiosError) {
      if (error.response?.status === 401) {
        errorMessage.value =
          "Email atau password salah. Periksa kembali akun kamu.";
      } else if (!error.response) {
        errorMessage.value =
          "Tidak dapat terhubung ke server. Pastikan backend berjalan.";
      } else {
        errorMessage.value =
          error.response.data?.message ||
          "Terjadi kesalahan. Silakan coba lagi.";
      }
    } else {
      errorMessage.value =
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat login.";
    }

    if (!localStorage.getItem("access_token") || errorMessage.value) {
      localStorage.removeItem("access_token");
      authStore.logout();
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="auth-page">
    <div class="auth-card">
      <section class="auth-decoration">
        <div class="brand">
          <span class="brand-icon">✓</span>
          <span>FocusFlow</span>
        </div>

        <div class="decoration-content">
          <span class="eyebrow">YOUR PRODUCTIVITY SPACE</span>

          <h1>
            Make every day
            <span>count.</span>
          </h1>

          <p>
            Plan your tasks, stay focused, and celebrate every small
            achievement.
          </p>

          <div class="quote-card">
            <span class="quote-icon">✦</span>
            <p>
              "Great things are done by a series of small things brought
              together."
            </p>
            <small>— Vincent van Gogh</small>
          </div>
        </div>

        <div class="decoration-footer">Small steps. Big progress. ✨</div>
      </section>

      <section class="auth-form-section">
        <div class="auth-form">
          <div class="mobile-brand">
            <span class="brand-icon">✓</span>
            VeloTask
          </div>

          <span class="eyebrow">WELCOME BACK</span>
          <h2>Sign in to VeloTask</h2>
          <p class="form-description">
            Continue your journey and make today productive.
          </p>

          <form @submit.prevent="handleLogin">
            <div class="form-group">
              <label for="email">Email Address</label>

              <input
                id="email"
                v-model="email"
                type="email"
                placeholder="name@example.com"
                autocomplete="email"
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
                  placeholder="Enter your password"
                  autocomplete="current-password"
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
            </div>

            <div v-if="errorMessage" class="error-message">
              {{ errorMessage }}
            </div>

            <button class="submit-button" type="submit" :disabled="loading">
              {{ loading ? "Signing in..." : "Sign In" }}
              <span>→</span>
            </button>
          </form>

          <p class="auth-switch">
            Don't have an account?
            <RouterLink to="/register">Create Account</RouterLink>
          </p>

          <p class="guest-switch">
            Just looking around?
            <RouterLink to="/guest">Continue as guest</RouterLink>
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
  min-height: 620px;
  display: grid;
  grid-template-columns: 0.9fr 1.1fr;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 22px;
  overflow: hidden;
  box-shadow: 0 20px 60px var(--shadow-color);
}

/* LEFT PANEL */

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

/* RIGHT PANEL */

.auth-form-section {
  padding: 55px;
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
  margin: 10px 0 35px;
}

.form-group {
  margin-bottom: 23px;
}

.form-group label {
  display: block;
  color: var(--text-main);
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 10px;
}

.form-group input {
  width: 100%;
  height: 49px;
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

.submit-button {
  width: 100%;
  height: 49px;
  margin-top: 10px;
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

.error-message {
  padding: 12px;
  border-radius: 9px;
  color: var(--danger-color);
  background: var(--danger-bg);
  font-size: 11px;
  line-height: 1.6;
  margin-bottom: 15px;
}

.auth-switch {
  color: var(--text-secondary);
  text-align: center;
  font-size: 11px;
  margin-top: 27px;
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

.guest-switch {
  color: var(--text-secondary);
  text-align: center;
  font-size: 11px;
  margin-top: 13px;
}

.guest-switch a {
  color: var(--accent-color);
  font-weight: 700;
  text-decoration: none;
  margin-left: 4px;
}

.guest-switch a:hover {
  text-decoration: underline;
}

.auth-bottom {
  text-align: center;
  color: var(--text-muted);
  font-size: 9px;
  margin-top: 65px;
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
    padding: 42px 27px;
  }

  .mobile-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--text-main);
    font-weight: 800;
    font-size: 20px;
    margin-bottom: 40px;
  }

  .auth-form h2 {
    font-size: 24px;
  }

  .auth-bottom {
    margin-top: 45px;
  }
}
</style>


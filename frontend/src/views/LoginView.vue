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
      throw new Error("The server did not return an access token.");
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
        "Sign-in succeeded, but your profile could not be loaded. Please try again.";
    }
  } catch (error) {
    if (error instanceof AxiosError) {
      if (error.response?.status === 401) {
        errorMessage.value =
          "Incorrect email or password. Please check your credentials.";
      } else if (!error.response) {
        errorMessage.value =
          "Unable to connect to the server. Please make sure the backend is running.";
      } else {
        errorMessage.value =
          error.response.data?.message ||
          "An error occurred. Please try again.";
      }
    } else {
      errorMessage.value =
        error instanceof Error
          ? error.message
          : "An error occurred while signing in.";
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
      <section class="auth-decoration" aria-label="VeloTask">
        <div class="brand">
          <span class="brand-icon">✓</span>
          <span>VeloTask</span>
        </div>

        <div class="decoration-content">
          <h2>Focus on what matters.</h2>
          <p>Your space for focused work and daily progress.</p>
        </div>
      </section>

      <section class="auth-form-section">
        <div class="auth-form">
          <div class="mobile-brand">
            <span class="brand-icon">✓</span>
            VeloTask
          </div>

          <h1>Sign in to VeloTask</h1>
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
              <div class="password-label-row">
                <label for="password">Password</label>
                <RouterLink class="forgot-password-link" to="/forgot-password">
                  Forgot password?
                </RouterLink>
              </div>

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
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.auth-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px 20px;
  background: var(--bg-main);
}

.auth-card {
  display: grid;
  grid-template-columns: 0.85fr 1.15fr;
  width: 100%;
  max-width: 960px;
  min-height: 560px;
  overflow: hidden;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 20px;
  box-shadow: 0 16px 48px rgba(90, 70, 55, 0.08);
}

.auth-decoration {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 64px;
  padding: 38px;
  background: linear-gradient(145deg, var(--bg-accent), var(--bg-soft));
}

.brand,
.mobile-brand {
  display: flex;
  align-items: center;
  gap: 11px;
  color: var(--text-main);
  font-size: 20px;
  font-weight: 800;
}

.brand-icon {
  display: inline-flex;
  width: 38px;
  height: 38px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: var(--accent-color);
  color: white;
  font-size: 21px;
  font-weight: 700;
}

.decoration-content {
  width: 100%;
  max-width: 280px;
}

.decoration-content h2 {
  color: var(--text-main);
  font-size: 34px;
  line-height: 1.2;
  letter-spacing: -1px;
}

.decoration-content p {
  margin-top: 14px;
  color: var(--text-secondary);
  font-size: 14px;
  line-height: 1.7;
}

.auth-form-section {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px;
}

.auth-form {
  width: 100%;
  max-width: 370px;
}

.mobile-brand {
  display: none;
}

.auth-form h1 {
  color: var(--text-main);
  font-size: 30px;
  line-height: 1.2;
  letter-spacing: -0.8px;
}

.form-description {
  color: var(--text-secondary);
  font-size: 14px;
  line-height: 1.6;
  margin: 12px 0 34px;
}

.form-group {
  margin-bottom: 22px;
}

.form-group label {
  display: block;
  color: var(--text-main);
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 10px;
}

.form-group input {
  width: 100%;
  height: 54px;
  border: 1px solid var(--border-color);
  border-radius: 11px;
  padding: 0 15px;
  outline: none;
  background: var(--bg-soft);
  color: var(--text-main);
  font-size: 13px;
  transition: 0.2s;
}

.form-group input:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px rgba(223, 155, 141, 0.13);
}

.form-group input::placeholder {
  color: var(--text-muted);
}

.password-input {
  position: relative;
}

.password-label-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.password-label-row label {
  margin-bottom: 0;
}

.forgot-password-link {
  color: var(--accent-color);
  font-size: 11px;
  font-weight: 700;
  text-decoration: none;
}

.forgot-password-link:hover {
  text-decoration: underline;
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
  font-size: 11px;
  font-weight: 700;
}

.submit-button {
  width: 100%;
  height: 54px;
  margin-top: 4px;
  border: none;
  border-radius: 11px;
  background: var(--accent-color);
  color: white;
  font-size: 14px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  transition: 0.2s;
}

.submit-button:hover:not(:disabled) {
  background: var(--accent-color);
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
  color: var(--text-main);
  background: var(--bg-accent);
  font-size: 12px;
  line-height: 1.6;
  margin-bottom: 15px;
}

.auth-switch {
  color: var(--text-secondary);
  text-align: center;
  font-size: 12px;
  margin-top: 25px;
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
  font-size: 12px;
  margin-top: 12px;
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

@media (max-width: 700px) {
  .auth-page {
    padding: 16px;
  }

  .auth-card {
    display: block;
    max-width: 440px;
    min-height: 0;
  }

  .auth-decoration {
    display: none;
  }

  .auth-form-section {
    padding: 36px 28px;
  }

  .mobile-brand {
    margin-bottom: 32px;
  }

  .mobile-brand .brand-icon {
    width: 34px;
    height: 34px;
  }

  .auth-form h1 {
    font-size: 27px;
  }
}
</style>

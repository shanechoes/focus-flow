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

          <h1>Create your account</h1>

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
            </div>

            <div class="form-group">
              <label for="confirm-password">Confirm Password</label>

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
  min-height: 620px;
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
  padding: 42px 48px;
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
  margin: 12px 0 28px;
}

.form-group {
  margin-bottom: 18px;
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

.error-message,
.success-message {
  padding: 11px 12px;
  border-radius: 9px;
  font-size: 12px;
  line-height: 1.6;
  margin-bottom: 13px;
}

.error-message {
  color: #b94d4d;
  background: #fff0ed;
}

.success-message {
  color: #3f7151;
  background: #eaf6ee;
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
    display: flex;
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

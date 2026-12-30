<script setup lang="ts">
import { onMounted, ref } from "vue";
import { AxiosError } from "axios";
import api from "../services/api";
import type { UserRole } from "../stores/auth";

interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  teamId: number | null;
}

interface SupervisorTeam {
  id: number;
  name: string;
  supervisorId: number;
  supervisor: ManagedUser;
  members: ManagedUser[];
}

const users = ref<ManagedUser[]>([]);
const teams = ref<SupervisorTeam[]>([]);
const loading = ref(false);
const saving = ref(false);
const editingTeamId = ref<number | null>(null);
const formOpen = ref(false);
const errorMessage = ref("");
const successMessage = ref("");
const formError = ref("");
const form = ref({
  name: "",
  supervisorId: 0,
  memberIds: [] as number[],
});

const supervisors = () => users.value.filter((user) => user.role === "Supervisor");
const members = () => users.value.filter((user) => user.role === "Member");

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof AxiosError
    ? String(error.response?.data?.message ?? fallback)
    : fallback;

const loadTeamsAndUsers = async () => {
  loading.value = true;
  errorMessage.value = "";

  try {
    const [teamResponse, userResponse] = await Promise.all([
      api.get("/users/admin/teams"),
      api.get("/users/admin/users"),
    ]);
    teams.value = teamResponse.data;
    users.value = userResponse.data;
    successMessage.value = "Data tim dan pengguna berhasil dimuat.";
  } catch (error) {
    console.error("Gagal memuat tim dan pengguna:", error);
    errorMessage.value = getErrorMessage(error, "Gagal memuat data tim.");
  } finally {
    loading.value = false;
  }
};

const resetForm = () => {
  editingTeamId.value = null;
  form.value = { name: "", supervisorId: 0, memberIds: [] };
  formError.value = "";
};

const openCreateForm = () => {
  resetForm();
  formOpen.value = true;
};

const editTeam = (team: SupervisorTeam) => {
  editingTeamId.value = team.id;
  form.value = {
    name: team.name,
    supervisorId: team.supervisorId,
    memberIds: team.members.map((member) => member.id),
  };
  formError.value = "";
  formOpen.value = true;
};

const closeForm = () => {
  if (saving.value) return;
  formOpen.value = false;
  resetForm();
};

const saveTeam = async () => {
  saving.value = true;
  formError.value = "";
  errorMessage.value = "";
  successMessage.value = "";

  try {
    const payload = {
      name: form.value.name.trim(),
      supervisorId: form.value.supervisorId,
      memberIds: form.value.memberIds,
    };
    if (editingTeamId.value) {
      await api.patch(`/users/admin/teams/${editingTeamId.value}`, payload);
      successMessage.value = "Tim berhasil diperbarui.";
    } else {
      await api.post("/users/admin/teams", payload);
      successMessage.value = "Tim berhasil dibuat.";
    }

    formOpen.value = false;
    resetForm();
    await loadTeamsAndUsers();
  } catch (error) {
    console.error("Gagal menyimpan tim:", error);
    formError.value = getErrorMessage(error, "Gagal menyimpan tim.");
  } finally {
    saving.value = false;
  }
};

const deleteTeam = async (team: SupervisorTeam) => {
  if (!window.confirm(`Hapus tim "${team.name}"? Anggotanya akan menjadi belum ditugaskan.`)) {
    return;
  }

  errorMessage.value = "";
  successMessage.value = "";
  try {
    await api.delete(`/users/admin/teams/${team.id}`);
    successMessage.value = `Tim ${team.name} berhasil dihapus.`;
    await loadTeamsAndUsers();
  } catch (error) {
    console.error("Gagal menghapus tim:", error);
    errorMessage.value = getErrorMessage(error, "Gagal menghapus tim.");
  }
};

onMounted(() => {
  void loadTeamsAndUsers();
});
</script>

<template>
  <section class="admin-page">
    <header class="page-header">
      <div>
        <p class="eyebrow"><span></span> ADMIN WORKSPACE</p>
        <h1>Tim &amp; Supervisor</h1>
        <p class="page-description">
          Buat divisi, tentukan supervisor, lalu tempatkan member ke dalam tim.
        </p>
      </div>
      <span class="header-badge">👥 {{ teams.length }} tim</span>
      <button type="button" class="add-account-button" @click="openCreateForm">
        + Buat tim
      </button>
    </header>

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
      Memuat data tim...
    </div>

    <div v-else-if="teams.length === 0" class="empty-state">
      <div class="empty-icon" aria-hidden="true">♙</div>
      <h2>Belum ada tim</h2>
      <p>Buat tim pertama untuk mulai mengelompokkan member.</p>
    </div>

    <div v-else class="team-grid">
      <article v-for="team in teams" :key="team.id" class="team-card">
        <header class="team-card-header">
          <div>
            <p class="team-label">TIM / DIVISI</p>
            <h2>{{ team.name }}</h2>
          </div>
          <span class="member-count">{{ team.members.length }} member</span>
        </header>
        <div class="supervisor">
          <span class="supervisor-icon" aria-hidden="true">✦</span>
          <div>
            <small>Supervisor</small>
            <strong>{{ team.supervisor.name }}</strong>
            <span>{{ team.supervisor.email }}</span>
          </div>
        </div>
        <div class="member-list">
          <p>Anggota</p>
          <span v-if="team.members.length === 0" class="muted">Belum ada member di tim ini.</span>
          <ul v-else>
            <li v-for="member in team.members" :key="member.id">
              <span>{{ member.name }}</span><small>{{ member.email }}</small>
            </li>
          </ul>
        </div>
        <footer class="team-actions">
          <button type="button" class="secondary-button" @click="editTeam(team)">
            Kelola
          </button>
          <button type="button" class="danger-button" @click="deleteTeam(team)">
            Hapus tim
          </button>
        </footer>
      </article>
    </div>

    <div v-if="formOpen" class="modal-overlay" @click.self="closeForm">
      <section class="create-user-modal" role="dialog" aria-modal="true" aria-labelledby="team-modal-title">
        <div class="modal-heading">
          <div>
            <p class="eyebrow"><span></span> PENGELOLAAN TIM</p>
            <h2 id="team-modal-title">{{ editingTeamId ? "Kelola tim" : "Buat tim baru" }}</h2>
          </div>
          <button type="button" class="modal-close" :disabled="saving" @click="closeForm">
            ×
          </button>
        </div>
        <form class="create-user-form" @submit.prevent="saveTeam">
          <label>
            Nama tim/divisi
            <input v-model="form.name" type="text" maxlength="100" required />
          </label>
          <label>
            Supervisor
            <select v-model="form.supervisorId" required>
              <option :value="0" disabled>Pilih supervisor</option>
              <option v-for="supervisor in supervisors()" :key="supervisor.id" :value="supervisor.id">
                {{ supervisor.name }} — {{ supervisor.email }}
              </option>
            </select>
            <small v-if="supervisors().length === 0" class="form-hint">
              Tambahkan atau ubah role pengguna menjadi Supervisor terlebih dahulu.
            </small>
          </label>
          <fieldset>
            <legend>Member tim</legend>
            <p class="form-hint">Satu member hanya dapat berada di satu tim.</p>
            <div v-if="members().length" class="member-options">
              <label v-for="member in members()" :key="member.id" class="member-option">
                <input v-model="form.memberIds" type="checkbox" :value="member.id" />
                <span>
                  <strong>{{ member.name }}</strong>
                  <small>
                    {{ member.email }}
                    <template v-if="member.teamId && member.teamId !== editingTeamId">
                      · akan dipindahkan dari tim lain
                    </template>
                  </small>
                </span>
              </label>
            </div>
            <p v-else class="muted">Belum ada akun dengan role Member.</p>
          </fieldset>
          <p v-if="formError" class="message error" role="alert">{{ formError }}</p>
          <div class="modal-actions">
            <button type="button" class="cancel-button" :disabled="saving" @click="closeForm">
              Batal
            </button>
            <button type="submit" class="submit-button" :disabled="saving || supervisors().length === 0">
              {{ saving ? "Menyimpan..." : "Simpan tim" }}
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

.add-account-button:hover:not(:disabled),
.submit-button:hover:not(:disabled) {
  filter: brightness(0.96);
}

.submit-button:disabled,
.cancel-button:disabled {
  cursor: wait;
  opacity: 0.65;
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

.page-header > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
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
  margin: 0;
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
  white-space: nowrap;
}

.team-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  gap: 16px;
}

.team-card {
  min-width: 0;
  padding: 18px;
  border: 1px solid var(--border-color);
  border-radius: 16px;
  background: var(--bg-card);
  box-shadow: 0 5px 16px var(--shadow-color);
  display: grid;
  gap: 16px;
}

.team-card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.team-card-header > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.team-label {
  color: var(--text-secondary);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.2px;
  text-transform: uppercase;
}

.team-card-header h2 {
  margin: 0;
  color: var(--text-main);
  font-size: 18px;
}

.member-count {
  flex: 0 0 auto;
  padding: 7px 10px;
  border-radius: 99px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.supervisor {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border-radius: 13px;
  background: var(--bg-soft);
}

.supervisor-icon {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 10px;
  background: var(--bg-card);
  color: var(--accent-color);
  font-size: 16px;
}

.supervisor > div {
  display: grid;
  gap: 3px;
}

.supervisor small {
  color: var(--text-secondary);
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.supervisor strong {
  color: var(--text-main);
  font-size: 13px;
}

.supervisor span {
  color: var(--text-secondary);
  font-size: 11px;
}

.member-list p {
  margin: 0;
  color: var(--text-main);
  font-size: 12px;
  font-weight: 650;
}

.muted {
  color: var(--text-secondary);
  font-size: 11px;
  margin: 0;
}

.member-list ul {
  display: grid;
  gap: 9px;
  max-height: 150px;
  overflow: auto;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.member-list li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 7px;
  border-bottom: 1px solid var(--border-color);
  font-size: 11px;
}

.member-list li span {
  color: var(--text-main);
}

.member-list li small {
  color: var(--text-secondary);
}

.team-actions {
  display: flex;
  gap: 9px;
  padding-top: 4px;
}

.secondary-button {
  border: 1px solid var(--border-color);
  border-radius: 9px;
  padding: 9px 13px;
  background: var(--bg-card);
  color: var(--text-main);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.secondary-button:hover:not(:disabled) {
  filter: brightness(0.96);
}

.danger-button {
  border: 1px solid var(--border-color);
  border-radius: 9px;
  padding: 9px 13px;
  background: var(--danger-bg);
  color: var(--danger-color);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.danger-button:hover:not(:disabled) {
  filter: brightness(0.92);
}

button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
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
  width: min(100%, 520px);
  max-height: min(90vh, 700px);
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
  margin: 0;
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
  font-size: 11px;
}

.create-user-form input:focus,
.create-user-form select:focus {
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px var(--bg-accent);
}

.create-user-form small,
.form-hint {
  color: var(--text-secondary);
  font-weight: 400;
  font-size: 10px;
}

.form-hint {
  margin-top: 2px;
}

.create-user-form fieldset {
  min-width: 0;
  margin: 0;
  padding: 14px;
  border: 1px solid var(--border-color);
  border-radius: 12px;
}

.create-user-form legend {
  padding: 0 5px;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-main);
}

.create-user-form fieldset > p {
  margin-bottom: 11px;
  font-size: 11px;
  color: var(--text-secondary);
}

.member-options {
  display: grid;
  max-height: 220px;
  gap: 8px;
  overflow: auto;
}

.member-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px;
  border-radius: 10px;
  cursor: pointer;
  border: 1px solid transparent;
}

.member-option:hover {
  background: var(--bg-soft);
  border-color: var(--border-color);
}

.member-option input {
  margin-top: 3px;
  accent-color: var(--accent-color);
}

.member-option strong {
  font-size: 12px;
  color: var(--text-main);
}

.member-option small {
  color: var(--text-secondary);
  font-size: 10px;
  display: block;
  margin-top: 2px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 6px;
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

.cancel-button:hover:not(:disabled) {
  filter: brightness(0.96);
}

.create-user-form .message {
  margin: 0;
  padding: 9px 11px;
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

.state {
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

.empty-state {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 40px 20px;
  border: 1px dashed var(--border-color);
  border-radius: 16px;
  background: var(--bg-card);
  color: var(--text-secondary);
  text-align: center;
  font-size: 11px;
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
  font-size: 15px;
  margin: 10px 0 6px;
}

.empty-state p {
  margin: 0;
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

  .team-card {
    padding: 14px;
  }

  .create-user-modal {
    width: min(100%, 420px);
    padding: 18px;
  }
}
</style>

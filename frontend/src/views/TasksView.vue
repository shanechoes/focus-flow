<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import api from '../services/api';

interface Task {
  id: number;
  title: string;
  description?: string | null;
  deadline?: string | null;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Pending' | 'Completed';
}

interface TaskForm {
  title: string;
  description: string;
  deadline: string;
  priority: 'Low' | 'Medium' | 'High';
}

const tasks = ref<Task[]>([]);
const loading = ref(false);
const saving = ref(false);
const errorMessage = ref('');
const formError = ref('');

const activeTab = ref<'Pending' | 'Completed'>('Pending');

const showForm = ref(false);
const editingTaskId = ref<number | null>(null);

const form = ref<TaskForm>({
  title: '',
  description: '',
  deadline: '',
  priority: 'Medium',
});

const filteredTasks = computed(() => {
  return tasks.value.filter(
    task => task.status === activeTab.value
  );
});

const pendingCount = computed(() => {
  return tasks.value.filter(
    task => task.status === 'Pending'
  ).length;
});

const completedCount = computed(() => {
  return tasks.value.filter(
    task => task.status === 'Completed'
  ).length;
});

// Mengambil daftar tugas
const loadTasks = async () => {
  try {
    loading.value = true;
    errorMessage.value = '';

    const response = await api.get('/tasks');

    tasks.value = Array.isArray(response.data)
      ? response.data
      : response.data.data ?? [];
  } catch (error: any) {
    console.error('Tasks error:', error);

    errorMessage.value =
      error.response?.data?.message ||
      'Failed to load tasks.';
  } finally {
    loading.value = false;
  }
};

// Membuka formulir tambah tugas
const openAddForm = () => {
  editingTaskId.value = null;

  form.value = {
    title: '',
    description: '',
    deadline: '',
    priority: 'Medium',
  };

  formError.value = '';
  showForm.value = true;
};

// Membuka formulir edit tugas
const openEditForm = (task: Task) => {
  editingTaskId.value = task.id;

  form.value = {
    title: task.title,
    description: task.description || '',
    deadline: task.deadline
      ? String(task.deadline).slice(0, 10)
      : '',
    priority: task.priority,
  };

  formError.value = '';
  showForm.value = true;
};

// Menutup formulir
const closeForm = () => {
  showForm.value = false;
  editingTaskId.value = null;
  formError.value = '';
};

// Menambah atau mengedit tugas
const saveTask = async () => {
  if (!form.value.title.trim()) {
    formError.value = 'Task title is required.';
    return;
  }

  try {
    saving.value = true;
    formError.value = '';

    const payload = {
      title: form.value.title.trim(),
      description: form.value.description.trim() || null,
      deadline: form.value.deadline || null,
      priority: form.value.priority,
    };

    if (editingTaskId.value !== null) {
      await api.patch(
        `/tasks/${editingTaskId.value}`,
        payload
      );
    } else {
      await api.post('/tasks', payload);
    }

    closeForm();
    await loadTasks();
  } catch (error: any) {
    console.error('Save task error:', error);

    formError.value =
      error.response?.data?.message ||
      'Failed to save task.';
  } finally {
    saving.value = false;
  }
};

// Menyelesaikan tugas
const completeTask = async (id: number) => {
  try {
    await api.patch(`/tasks/${id}/complete`);
    await loadTasks();
  } catch (error: any) {
    alert(
      error.response?.data?.message ||
      'Failed to complete task.'
    );
  }
};

// Memulihkan tugas
const restoreTask = async (id: number) => {
  try {
    await api.patch(`/tasks/${id}/restore`);
    await loadTasks();
  } catch (error: any) {
    alert(
      error.response?.data?.message ||
      'Failed to restore task.'
    );
  }
};

// Menghapus tugas
const deleteTask = async (id: number) => {
  const confirmed = window.confirm(
    'Are you sure you want to delete this task?'
  );

  if (!confirmed) return;

  try {
    await api.delete(`/tasks/${id}`);
    await loadTasks();
  } catch (error: any) {
    alert(
      error.response?.data?.message ||
      'Failed to delete task.'
    );
  }
};

const priorityClass = (priority: string) => {
  return priority.toLowerCase();
};

const formatDeadline = (deadline?: string | null) => {
  if (!deadline) return 'No deadline';

  return new Date(deadline).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

onMounted(loadTasks);
</script>

<template>
  <div class="tasks-page">

    <!-- HEADER -->
    <header class="page-header">
      <div>
        <p class="eyebrow">ORGANIZE YOUR WORK</p>
        <h1>My Tasks</h1>
        <p class="subtitle">
          Manage your tasks and make every day productive.
        </p>
      </div>

      <button class="add-button" @click="openAddForm">
        + Add Task
      </button>
    </header>

    <!-- SUMMARY -->
    <section class="task-summary">
      <div>
        <span>Active Tasks</span>
        <strong>{{ pendingCount }}</strong>
      </div>

      <div>
        <span>Completed</span>
        <strong>{{ completedCount }}</strong>
      </div>
    </section>

    <!-- TABS -->
    <div class="task-tabs">
      <button
        :class="{ selected: activeTab === 'Pending' }"
        @click="activeTab = 'Pending'"
      >
        Tasks
        <span>{{ pendingCount }}</span>
      </button>

      <button
        :class="{ selected: activeTab === 'Completed' }"
        @click="activeTab = 'Completed'"
      >
        Completed
        <span>{{ completedCount }}</span>
      </button>
    </div>

    <!-- LOADING -->
    <div v-if="loading" class="empty-state">
      Loading tasks...
    </div>

    <!-- ERROR -->
    <div v-else-if="errorMessage" class="error-state">
      {{ errorMessage }}
      <button @click="loadTasks">Try again</button>
    </div>

    <!-- EMPTY -->
    <div v-else-if="filteredTasks.length === 0" class="empty-state">
      <div class="empty-icon">🍓</div>

      <h3>
        {{
          activeTab === 'Pending'
            ? 'No tasks yet'
            : 'No completed tasks'
        }}
      </h3>

      <p>
        {{
          activeTab === 'Pending'
            ? 'Add your first task and start making progress.'
            : 'Your completed tasks will appear here.'
        }}
      </p>
    </div>

    <!-- TASK LIST -->
    <div v-else class="task-list">
      <article
        v-for="task in filteredTasks"
        :key="task.id"
        class="task-card"
      >
        <div class="task-main">
          <div class="task-title-row">
            <h3 :class="{ completed: task.status === 'Completed' }">
              {{ task.title }}
            </h3>

            <span
              class="priority-badge"
              :class="priorityClass(task.priority)"
            >
              {{ task.priority }}
            </span>
          </div>

          <p
            v-if="task.description"
            class="task-description"
          >
            {{ task.description }}
          </p>

          <div class="task-meta">
            <span>◷ {{ formatDeadline(task.deadline) }}</span>
          </div>
        </div>

        <div class="task-actions">
          <button
            v-if="task.status === 'Pending'"
            class="edit-button"
            @click="openEditForm(task)"
          >
            Edit
          </button>

          <button
            v-if="task.status === 'Pending'"
            class="complete-button"
            @click="completeTask(task.id)"
          >
            ✓ Complete
          </button>

          <button
            v-else
            class="restore-button"
            @click="restoreTask(task.id)"
          >
            ↶ Restore
          </button>

          <button
            class="delete-button"
            title="Delete task"
            @click="deleteTask(task.id)"
          >
            ×
          </button>
        </div>
      </article>
    </div>

    <!-- ADD / EDIT MODAL -->
    <div
      v-if="showForm"
      class="modal-overlay"
      @click.self="closeForm"
    >
      <div class="task-modal">

        <div class="modal-header">
          <div>
            <p class="eyebrow">TASK MANAGEMENT</p>

            <h2>
              {{ editingTaskId !== null ? 'Edit Task' : 'Add New Task' }}
            </h2>
          </div>

          <button
            class="close-button"
            type="button"
            @click="closeForm"
          >
            ×
          </button>
        </div>

        <form @submit.prevent="saveTask">

          <div class="form-group">
            <label for="task-title">Task Title *</label>

            <input
              id="task-title"
              v-model="form.title"
              type="text"
              placeholder="Enter your task title"
              maxlength="255"
              required
            />
          </div>

          <div class="form-group">
            <label for="task-description">
              Description
              <span>(Optional)</span>
            </label>

            <textarea
              id="task-description"
              v-model="form.description"
              placeholder="Describe your task..."
              rows="3"
            ></textarea>
          </div>

          <div class="form-group">
            <label for="task-deadline">
              Deadline
              <span>(Optional)</span>
            </label>

            <input
              id="task-deadline"
              v-model="form.deadline"
              type="date"
            />
          </div>

          <div class="form-group">
            <label for="task-priority">Priority *</label>

            <select
              id="task-priority"
              v-model="form.priority"
              required
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </div>

          <p v-if="formError" class="form-error">
            {{ formError }}
          </p>

          <div class="modal-actions">
            <button
              type="button"
              class="cancel-button"
              @click="closeForm"
            >
              Cancel
            </button>

            <button
              type="submit"
              class="save-button"
              :disabled="saving"
            >
              {{
                saving
                  ? 'Saving...'
                  : editingTaskId !== null
                    ? 'Save Changes'
                    : 'Create Task'
              }}
            </button>
          </div>

        </form>
      </div>
    </div>

  </div>
</template>

<style scoped>
.tasks-page {
  width: 100%;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 28px;
}

.eyebrow {
  color: var(--accent-color, #d58d7e);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  margin-bottom: 10px;
}

.page-header h1 {
  font-size: 27px;
  color: var(--text-main);
}

.subtitle {
  font-size: 11px;
  color: var(--text-secondary, #aaa39a);
  margin-top: 8px;
}

.add-button,
.save-button {
  border: none;
  border-radius: 9px;
  padding: 11px 15px;
  background: var(--accent-color, #e99b8b);
  color: white;
  font-size: 11px;
  cursor: pointer;
}

.task-summary {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 28px;
}

.task-summary div {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  padding: 16px;
  border-radius: 12px;
}

.task-summary span {
  display: block;
  color: var(--text-secondary, #aaa39a);
  font-size: 10px;
}

.task-summary strong {
  display: block;
  font-size: 24px;
  margin-top: 9px;
  color: var(--text-main);
}

.task-tabs {
  display: flex;
  gap: 22px;
  border-bottom: 1px solid var(--border-color);
  margin-bottom: 20px;
}

.task-tabs button {
  background: none;
  border: none;
  padding: 12px 2px;
  color: var(--text-secondary, #aaa39a);
  font-size: 12px;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}

.task-tabs button.selected {
  color: var(--accent-color, #d58d7e);
  font-weight: 600;
  border-bottom-color: var(--accent-color, #e99b8b);
}

.task-tabs span {
  margin-left: 5px;
  font-size: 10px;
}

.task-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.task-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 17px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
}

.task-main {
  min-width: 0;
}

.task-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 9px;
}

.task-title-row h3 {
  font-size: 13px;
  overflow-wrap: anywhere;
  color: var(--text-main);
}

.task-title-row h3.completed {
  text-decoration: line-through;
  color: var(--text-muted, #aaa39a);
}

.priority-badge {
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 9px;
}

.priority-badge.high {
  color: #c86f66;
  background: var(--bg-soft);
}

.priority-badge.medium {
  color: #b58b43;
  background: var(--bg-soft);
}

.priority-badge.low {
  color: #739b79;
  background: var(--bg-soft);
}

.task-description {
  font-size: 11px;
  color: var(--text-secondary, #99928a);
  margin-top: 9px;
  line-height: 1.5;
}

.task-meta {
  color: var(--text-muted, #aaa39a);
  font-size: 10px;
  margin-top: 12px;
}

.task-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.task-actions button {
  border: none;
  border-radius: 7px;
  padding: 9px 10px;
  font-size: 10px;
  cursor: pointer;
}

.edit-button {
  background: var(--bg-soft);
  color: #8d7caf;
}

.complete-button {
  background: var(--bg-soft);
  color: #729477;
}

.restore-button {
  background: var(--bg-soft);
  color: #8d7caf;
}

.delete-button {
  background: var(--bg-soft);
  color: #cb8074;
  font-size: 16px !important;
}

.empty-state {
  text-align: center;
  padding: 55px 15px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 13px;
  color: var(--text-secondary, #aaa39a);
}

.empty-icon {
  font-size: 42px;
  margin-bottom: 15px;
}

.empty-state h3 {
  color: var(--text-main);
  font-size: 14px;
  margin-bottom: 8px;
}

.empty-state p {
  font-size: 11px;
  color: var(--text-secondary, #aaa39a);
}

.error-state {
  background: var(--bg-soft);
  color: #b75d51;
  padding: 18px;
  border-radius: 10px;
  font-size: 12px;
  border: 1px solid var(--border-color);
}

.error-state button {
  display: block;
  margin-top: 12px;
  padding: 8px 12px;
  border: 1px solid var(--border-color);
  border-radius: 7px;
  cursor: pointer;
  background: var(--bg-card);
  color: var(--text-main);
}

/* MODAL */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(45, 39, 35, 0.65);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 20px;
}

.task-modal {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  width: 100%;
  max-width: 480px;
  border-radius: 17px;
  padding: 25px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 15px 50px rgba(0, 0, 0, 0.3);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 25px;
}

.modal-header h2 {
  font-size: 21px;
  color: var(--text-main);
}

.close-button {
  border: 1px solid var(--border-color);
  background: var(--bg-soft);
  color: var(--text-main);
  width: 30px;
  height: 30px;
  border-radius: 50%;
  font-size: 19px;
  cursor: pointer;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 18px;
}

.form-group label {
  color: var(--text-main);
  font-size: 11px;
  font-weight: 600;
}

.form-group label span {
  color: var(--text-secondary, #aaa39a);
  font-weight: 400;
}

.form-group input,
.form-group textarea,
.form-group select {
  width: 100%;
  border: 1px solid var(--border-color);
  background: var(--bg-main);
  border-radius: 8px;
  padding: 12px;
  font-size: 11px;
  color: var(--text-main);
  outline: none;
}

.form-group input:focus,
.form-group textarea:focus,
.form-group select:focus {
  border-color: var(--accent-color, #e99b8b);
}

.form-group textarea {
  resize: vertical;
}

.form-error {
  background: var(--bg-soft);
  color: #b75d51;
  padding: 10px;
  border-radius: 7px;
  font-size: 11px;
  margin-bottom: 15px;
  border: 1px solid var(--border-color);
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 25px;
}

.cancel-button {
  border: 1px solid var(--border-color);
  background: var(--bg-card);
  color: var(--text-main);
  border-radius: 8px;
  padding: 11px 15px;
  font-size: 11px;
  cursor: pointer;
}

.save-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

@media (max-width: 600px) {
  .page-header h1 {
    font-size: 23px;
  }

  .task-card {
    align-items: flex-start;
    flex-direction: column;
  }

  .task-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .task-modal {
    padding: 20px;
  }
}
</style>
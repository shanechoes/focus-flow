<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useConfirmationStore } from "../stores/confirmation";

const confirmationStore = useConfirmationStore();
const confirmButton = ref<HTMLButtonElement | null>(null);
const confirmation = computed(() => confirmationStore.activeConfirmation);

watch(
  confirmation,
  async (active) => {
    if (!active) return;
    await nextTick();
    confirmButton.value?.focus();
  },
);
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog">
      <div
        v-if="confirmation"
        class="dialog-backdrop"
        @click.self="confirmationStore.resolve(false)"
      >
        <section
          class="confirmation-dialog"
          :class="`dialog-${confirmation.variant}`"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirmation-title"
          aria-describedby="confirmation-message"
          tabindex="-1"
          @keydown.esc.stop.prevent="confirmationStore.resolve(false)"
        >
          <div class="dialog-icon" aria-hidden="true">
            {{ confirmation.variant === "danger" ? "!" : "?" }}
          </div>
          <div class="dialog-copy">
            <h2 id="confirmation-title">{{ confirmation.title }}</h2>
            <p id="confirmation-message">{{ confirmation.message }}</p>
          </div>
          <div class="dialog-actions">
            <button
              type="button"
              class="cancel-button"
              @click="confirmationStore.resolve(false)"
            >
              {{ confirmation.cancelText }}
            </button>
            <button
              ref="confirmButton"
              type="button"
              class="confirm-button"
              @click="confirmationStore.resolve(true)"
            >
              {{ confirmation.confirmText }}
            </button>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: var(--overlay-color);
  backdrop-filter: blur(5px);
}

.confirmation-dialog {
  width: min(100%, 410px);
  box-sizing: border-box;
  display: grid;
  grid-template-columns: 44px 1fr;
  gap: 12px 14px;
  padding: 24px;
  border: 1px solid var(--border-color);
  border-radius: 18px;
  background: var(--bg-card);
  color: var(--text-main);
  box-shadow: 0 24px 80px var(--shadow-color);
}

.dialog-icon {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border-radius: 13px;
  background: var(--bg-accent);
  color: var(--accent-color);
  font-size: 19px;
  font-weight: 700;
}

.dialog-copy h2 {
  margin: 2px 0 7px;
  color: var(--text-main);
  font-size: 16px;
}

.dialog-copy p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.dialog-actions {
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 8px;
}

.dialog-actions button {
  min-height: 38px;
  border: 0;
  border-radius: 9px;
  padding: 0 14px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 120ms ease, opacity 120ms ease;
}

.dialog-actions button:hover {
  transform: translateY(-1px);
}

.cancel-button {
  background: var(--bg-soft);
  color: var(--text-main);
}

.confirm-button {
  background: var(--accent-color);
  color: var(--accent-contrast);
}

.dialog-danger .dialog-icon {
  color: var(--danger-color);
  background: var(--danger-bg);
}

.dialog-danger .confirm-button {
  background: var(--danger-color);
  color: var(--accent-contrast);
}

.dialog-enter-active,
.dialog-leave-active {
  transition: opacity 160ms ease;
}

.dialog-enter-active .confirmation-dialog,
.dialog-leave-active .confirmation-dialog {
  transition: transform 160ms ease, opacity 160ms ease;
}

.dialog-enter-from,
.dialog-leave-to {
  opacity: 0;
}

.dialog-enter-from .confirmation-dialog,
.dialog-leave-to .confirmation-dialog {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

@media (max-width: 480px) {
  .confirmation-dialog {
    padding: 20px;
  }
}
</style>

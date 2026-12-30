import { defineStore } from "pinia";

export interface ConfirmationOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "warning";
}

interface ActiveConfirmation {
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  variant: "danger" | "warning";
}

let pendingResolver: ((confirmed: boolean) => void) | null = null;

export const useConfirmationStore = defineStore("confirmation", {
  state: () => ({
    activeConfirmation: null as ActiveConfirmation | null,
  }),

  actions: {
    confirm(options: ConfirmationOptions) {
      if (pendingResolver) {
        pendingResolver(false);
      }

      this.activeConfirmation = {
        title: options.title,
        message: options.message,
        confirmText: options.confirmText ?? "Ya, lanjutkan",
        cancelText: options.cancelText ?? "Batal",
        variant: options.variant ?? "warning",
      };

      return new Promise<boolean>((resolve) => {
        pendingResolver = resolve;
      });
    },

    resolve(confirmed: boolean) {
      this.activeConfirmation = null;
      const resolver = pendingResolver;
      pendingResolver = null;
      resolver?.(confirmed);
    },
  },
});

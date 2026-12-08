import { defineStore } from "pinia";
import { ref } from "vue";

import api from "../services/api";

export interface DailyMotivation {
  date: string;
  motivation: {
    id: number;
    quote: string;
    author: string | null;
  };
}

export const useMotivationStore = defineStore("motivation", () => {
  const dailyMotivation = ref<DailyMotivation | null>(null);
  const errorMessage = ref("");

  const loadDailyMotivation = async () => {
    try {
      const response = await api.get<DailyMotivation>("/motivations/today");

      dailyMotivation.value = response.data;
      errorMessage.value = "";
    } catch (error) {
      console.error("Gagal mengambil motivasi harian:", error);
      dailyMotivation.value = null;
      errorMessage.value = "Motivasi harian tidak dapat dimuat.";
    }
  };

  return {
    dailyMotivation,
    errorMessage,
    loadDailyMotivation,
  };
});

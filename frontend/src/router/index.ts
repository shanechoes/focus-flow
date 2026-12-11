import "vue-router";

declare module "vue-router" {
  interface RouteMeta {
    requiresAuth?: boolean;
    guestOnly?: boolean;
  }
}

import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "../stores/auth";
import LoginView from "../views/LoginView.vue";
import RegisterView from "../views/RegisterView.vue";
import DashboardView from "../views/DashboardView.vue";
import AppLayout from "../layouts/AppLayout.vue";
import TasksView from "../views/TasksView.vue";
import PomodoroView from "../views/PomodoroView.vue";
import SettingsView from "../views/SettingsView.vue";
import MusicView from "../views/MusicView.vue";
import ProfileView from "../views/ProfileView.vue";

const router = createRouter({
  history: createWebHistory(),

  routes: [
    {
      path: "/",
      redirect: "/login",
    },
    {
      path: "/login",
      name: "login",
      component: LoginView,
      meta: { guestOnly: true },
    },
    {
      path: "/register",
      name: "register",
      component: RegisterView,
      meta: { guestOnly: true },
    },
    {
      path: "/dashboard",
      component: AppLayout,
      meta: { requiresAuth: true },
      children: [
        {
          path: "",
          name: "dashboard",
          component: DashboardView,
        },
        {
          path: "tasks",
          name: "tasks",
          component: TasksView,
        },
        {
          path: "timer",
          name: "timer",
          component: PomodoroView,
        },
        {
          path: "music",
          name: "music",
          component: MusicView,
        },
        {
          path: "settings",
          name: "settings",
          component: SettingsView,
        },
        {
          path: "profile",
          name: "profile",
          component: ProfileView,
        },
      ],
    },
  ],
});

router.beforeEach((to) => {
  const token = localStorage.getItem("access_token");

  if (to.meta.requiresAuth && !token) {
    return { name: "login" };
  }

  if (to.meta.guestOnly && token) {
    return { name: "dashboard" };
  }

  return true;
});

window.addEventListener("auth:unauthorized", () => {
  useAuthStore().logout();

  if (router.currentRoute.value.name !== "login") {
    void router.replace({ name: "login" });
  }
});

export default router;

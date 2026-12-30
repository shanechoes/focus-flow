import "vue-router";
import { useAuthStore, type UserRole } from "../stores/auth";
import api from "../services/api";

declare module "vue-router" {
  interface RouteMeta {
    requiresAuth?: boolean;
    guestOnly?: boolean;
    allowedRoles?: UserRole[];
  }
}

import { createRouter, createWebHistory } from "vue-router";
import LoginView from "../views/LoginView.vue";
import RegisterView from "../views/RegisterView.vue";
import DashboardView from "../views/DashboardView.vue";
import AppLayout from "../layouts/AppLayout.vue";
import TasksView from "../views/TasksView.vue";
import PomodoroView from "../views/PomodoroView.vue";
import MusicView from "../views/MusicView.vue";
import SettingsView from "../views/SettingsView.vue";
import ProfileView from "../views/ProfileView.vue";
import AdminUsersView from "../views/AdminUsersView.vue";
import AdminMusicView from "../views/AdminMusicView.vue";
import AdminAnalyticsView from "../views/AdminAnalyticsView.vue";
import AdminTeamsView from "../views/AdminTeamsView.vue";
import SupervisorTasksView from "../views/SupervisorTasksView.vue";
import GuestDemoView from "../views/GuestDemoView.vue";

const homeForRole = (role?: UserRole) => {
  if (role === "Admin") return { name: "admin-users" };
  if (role === "Supervisor") return { name: "supervisor-tasks" };
  return { name: "dashboard" };
};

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
      path: "/guest",
      name: "guest-demo",
      component: GuestDemoView,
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
          meta: { allowedRoles: ["Member"] },
        },
        {
          path: "team-tasks",
          name: "supervisor-tasks",
          component: SupervisorTasksView,
          meta: { allowedRoles: ["Supervisor"] },
        },
        {
          path: "personal-tasks",
          name: "supervisor-personal-tasks",
          component: TasksView,
          meta: { allowedRoles: ["Supervisor"] },
        },
        {
          path: "users",
          name: "admin-users",
          component: AdminUsersView,
          meta: { allowedRoles: ["Admin"] },
        },
        {
          path: "analytics",
          name: "admin-analytics",
          component: AdminAnalyticsView,
          meta: { allowedRoles: ["Admin"] },
        },
        {
          path: "teams",
          name: "admin-teams",
          component: AdminTeamsView,
          meta: { allowedRoles: ["Admin"] },
        },
        {
          path: "music-management",
          name: "admin-music",
          component: AdminMusicView,
          meta: { allowedRoles: ["Admin"] },
        },
        {
          path: "timer",
          name: "timer",
          component: PomodoroView,
          meta: { allowedRoles: ["Member", "Supervisor"] },
        },
        {
          path: "music",
          name: "music",
          component: MusicView,
          meta: { allowedRoles: ["Member", "Supervisor"] },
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

router.beforeEach(async (to) => {
  const token = localStorage.getItem("access_token");
  const authStore = useAuthStore();

  if (to.meta.requiresAuth && !token) {
    return { name: "login" };
  }

  if (token && !authStore.user) {
    try {
      const response = await api.get("/auth/profile");
      authStore.setSession(token, response.data);
    } catch (error) {
      console.error("Gagal memuat profil untuk validasi akses:", error);
      authStore.logout();
      return { name: "login" };
    }
  }

  if (to.meta.guestOnly && token) {
    return homeForRole(authStore.user?.role);
  }

  if (to.name === "dashboard" && authStore.user?.role !== "Member") {
    return homeForRole(authStore.user?.role);
  }

  if (
    to.meta.allowedRoles?.length &&
    (!authStore.user || !to.meta.allowedRoles.includes(authStore.user.role))
  ) {
    return homeForRole(authStore.user?.role);
  }

  return true;
});

export default router;

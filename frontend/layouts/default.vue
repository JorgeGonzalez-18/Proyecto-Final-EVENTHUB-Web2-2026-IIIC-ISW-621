<template>
  <div class="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
    <header class="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div
        class="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4"
      >
        <div class="flex items-center gap-6">
          <NuxtLink
            to="/"
            class="text-xl font-bold text-indigo-600 tracking-tight"
          >
            EventHub
          </NuxtLink>

          <nav
            class="hidden sm:flex items-center gap-4 text-sm font-medium text-slate-600"
          >
            <NuxtLink to="/" class="hover:text-indigo-600">Eventos</NuxtLink>
            <NuxtLink v-if="user" to="/bookings" class="hover:text-indigo-600">
              Mis Entradas
            </NuxtLink>
            <NuxtLink
              v-if="
                user && (user.role === 'organizer' || user.role === 'admin')
              "
              to="/organizer/scanner"
              class="hover:text-indigo-600"
            >
              Validar QR
            </NuxtLink>
            <NuxtLink
              v-if="
                user && (user.role === 'organizer' || user.role === 'admin')
              "
              to="/organizer/dashboard"
              class="hover:text-indigo-600"
            >
              Panel Organizador
            </NuxtLink>
            <NuxtLink
              v-if="user && user.role === 'admin'"
              to="/admin"
              class="hover:text-indigo-600"
            >
              Panel Admin
            </NuxtLink>
          </nav>
        </div>

        <div class="flex items-center gap-3 text-sm">
          <template v-if="user">
            <span class="hidden md:inline text-slate-600">
              {{ user.name }}
              <span
                class="ml-1 px-2 py-0.5 text-xs rounded-full bg-indigo-50 text-indigo-700 font-medium"
              >
                {{ user.role }}
              </span>
            </span>
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
              @click="logout"
            >
              Cerrar sesión
            </button>
          </template>

          <template v-else>
            <NuxtLink
              to="/auth/login"
              class="px-3 py-1.5 rounded-lg text-slate-700 hover:bg-slate-100 font-medium"
            >
              Iniciar sesión
            </NuxtLink>
            <NuxtLink
              to="/auth/register"
              class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 font-medium"
            >
              Registrarse
            </NuxtLink>
          </template>
        </div>
      </div>
    </header>

    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
const { user, initialized, fetchMe, logout } = useAuth();

onMounted(async () => {
  if (!initialized.value) {
    await fetchMe();
  }
});
</script>

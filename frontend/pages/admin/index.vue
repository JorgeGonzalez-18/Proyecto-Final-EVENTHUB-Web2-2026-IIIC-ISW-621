<template>
  <div class="space-y-8">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold text-slate-900">
        Panel de Administración
      </h1>
      <p class="text-sm text-slate-500 mt-1">
        Gestión de usuarios, roles, categorías y estadísticas globales de
        EventHub.
      </p>
    </div>

    <div
      v-if="errorMsg"
      class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm"
    >
      {{ errorMsg }}
    </div>

    <div v-if="loading" class="text-center py-12 text-slate-500">
      Cargando panel administrativo...
    </div>

    <template v-else-if="stats">
      <!-- KPIs Globales -->
      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p class="text-xs font-semibold uppercase text-slate-500">Usuarios</p>
          <p class="text-3xl font-bold text-slate-900 mt-2">
            {{ stats.users.total }}
          </p>
          <p class="text-xs text-slate-500 mt-1">
            {{ stats.users.organizer }} org. · {{ stats.users.attendee }} asist.
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p class="text-xs font-semibold uppercase text-slate-500">Eventos</p>
          <p class="text-3xl font-bold text-slate-900 mt-2">
            {{ stats.events.total }}
          </p>
          <p class="text-xs text-emerald-600 mt-1">
            {{ stats.events.published }} publicados
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p class="text-xs font-semibold uppercase text-slate-500">
            Reservaciones
          </p>
          <p class="text-3xl font-bold text-slate-900 mt-2">
            {{ stats.bookings.total }}
          </p>
          <p class="text-xs text-slate-500 mt-1">
            {{ stats.bookings.ticketsSold }} entradas vendidas
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p class="text-xs font-semibold uppercase text-slate-500">
            Ingresos Totales
          </p>
          <p class="text-3xl font-bold text-indigo-600 mt-2">
            ₡{{ stats.bookings.totalRevenue.toLocaleString() }}
          </p>
          <p class="text-xs text-slate-500 mt-1">
            {{ stats.categories }} categorías · {{ stats.reviews }} reseñas
          </p>
        </div>
      </section>

      <!-- Gestión de Usuarios -->
      <section
        class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-lg font-semibold text-slate-900">Usuarios y Roles</h2>
          <div class="flex gap-2">
            <input
              v-model="userSearch"
              type="text"
              placeholder="Buscar por nombre o correo..."
              class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              @keyup.enter="loadUsers"
            />
            <select
              v-model="roleFilter"
              class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              @change="loadUsers"
            >
              <option value="">Todos los roles</option>
              <option value="attendee">Attendee</option>
              <option value="organizer">Organizer</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-sm text-left">
            <thead
              class="text-xs uppercase text-slate-500 border-b border-slate-200"
            >
              <tr>
                <th class="py-2 pr-4">Nombre</th>
                <th class="py-2 pr-4">Correo</th>
                <th class="py-2 pr-4">Verificado</th>
                <th class="py-2">Rol</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="u in users" :key="u._id">
                <td class="py-2.5 pr-4 font-medium">{{ u.name }}</td>
                <td class="py-2.5 pr-4 text-slate-600">{{ u.email }}</td>
                <td class="py-2.5 pr-4">
                  <span
                    class="px-2 py-0.5 text-xs rounded-full"
                    :class="
                      u.isEmailVerified
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    "
                  >
                    {{ u.isEmailVerified ? "Sí" : "Pendiente" }}
                  </span>
                </td>
                <td class="py-2.5">
                  <select
                    :value="u.role"
                    class="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                    @change="
                      changeRole(
                        u._id,
                        ($event.target as HTMLSelectElement).value,
                      )
                    "
                  >
                    <option value="attendee">attendee</option>
                    <option value="organizer">organizer</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Gestión Rápida de Categorías -->
      <section
        class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
      >
        <h2 class="text-lg font-semibold text-slate-900">Categorías</h2>
        <form class="flex flex-wrap gap-2" @submit.prevent="createCategory">
          <input
            v-model="newCategoryName"
            type="text"
            required
            placeholder="Nueva categoría (ej. Tecnología)"
            class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm flex-1 min-w-[200px]"
          />
          <button
            type="submit"
            class="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
          >
            Agregar categoría
          </button>
        </form>

        <div class="flex flex-wrap gap-2">
          <span
            v-for="cat in categories"
            :key="cat._id"
            class="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium"
          >
            {{ cat.name }}
          </span>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
const { request } = useApi();

const loading = ref(true);
const errorMsg = ref("");
const stats = ref<any>(null);
const users = ref<any[]>([]);
const categories = ref<any[]>([]);
const userSearch = ref("");
const roleFilter = ref("");
const newCategoryName = ref("");

const loadUsers = async () => {
  const params = new URLSearchParams();
  if (userSearch.value) params.set("search", userSearch.value);
  if (roleFilter.value) params.set("role", roleFilter.value);
  const res = await request<{ data: any[] }>(
    `/admin/users?${params.toString()}`,
  );
  users.value = res.data;
};

const loadAll = async () => {
  loading.value = true;
  errorMsg.value = "";
  try {
    const [statsRes, usersRes, catsRes] = await Promise.all([
      request<any>("/admin/stats"),
      request<{ data: any[] }>("/admin/users"),
      request<{ data: any[] }>("/categories"),
    ]);
    stats.value = statsRes;
    users.value = usersRes.data;
    categories.value = catsRes.data || [];
  } catch (err: any) {
    errorMsg.value =
      err?.data?.error ||
      "Acceso restringido: debes iniciar sesión como administrador.";
  } finally {
    loading.value = false;
  }
};

const changeRole = async (userId: string, role: string) => {
  try {
    await request(`/admin/users/${userId}/role`, {
      method: "PATCH",
      body: { role },
    });
    await loadAll();
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudo cambiar el rol";
  }
};

const createCategory = async () => {
  if (!newCategoryName.value.trim()) return;
  try {
    await request("/categories", {
      method: "POST",
      body: { name: newCategoryName.value.trim() },
    });
    newCategoryName.value = "";
    const catsRes = await request<{ data: any[] }>("/categories");
    categories.value = catsRes.data || [];
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudo crear la categoría";
  }
};

onMounted(loadAll);
</script>

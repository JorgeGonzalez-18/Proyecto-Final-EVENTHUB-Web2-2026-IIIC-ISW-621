<template>
  <div class="space-y-8">
    <!-- Encabezado -->
    <section class="bg-indigo-600 text-white rounded-2xl p-6 sm:p-8 shadow-sm">
      <h1 class="text-2xl sm:text-3xl font-bold">Descubre eventos en EventHub</h1>
      <p class="mt-2 text-indigo-100 text-sm sm:text-base max-w-2xl">
        Explora conferencias, conciertos, talleres y actividades disponibles. Filtra por categoría,
        fecha, ubicación o precio y reserva tu espacio.
      </p>
    </section>

    <!-- Panel de búsqueda y filtros -->
    <section class="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input
          v-model="filters.search"
          type="text"
          placeholder="Buscar por nombre o descripción..."
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          @keyup.enter="applyFilters"
        />

        <select
          v-model="filters.category"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">Todas las categorías</option>
          <option v-for="cat in categories" :key="cat._id" :value="cat.slug">
            {{ cat.name }}
          </option>
        </select>

        <input
          v-model="filters.location"
          type="text"
          placeholder="Ubicación (ej. San José)"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          @keyup.enter="applyFilters"
        />

        <input
          v-model="filters.startDate"
          type="date"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
        <div class="flex flex-wrap items-center gap-4 text-sm text-slate-600">
          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input v-model="filters.free" type="checkbox" class="rounded text-indigo-600" />
            Solo gratuitos
          </label>
          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input v-model="filters.onlyAvailable" type="checkbox" class="rounded text-indigo-600" />
            Con cupos disponibles
          </label>
          <select
            v-model="filters.sortBy"
            class="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          >
            <option value="date">Ordenar: Próximos</option>
            <option value="price">Ordenar: Precio</option>
            <option value="averageRating">Ordenar: Mejor calificados</option>
          </select>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            @click="resetFilters"
            class="px-3 py-1.5 text-sm rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
          >
            Limpiar
          </button>
          <button
            type="button"
            @click="applyFilters"
            class="px-4 py-1.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
          >
            Buscar
          </button>
        </div>
      </div>
    </section>

    <!-- Estado de carga o error -->
    <div v-if="loading" class="text-center py-12 text-slate-500">
      Cargando eventos...
    </div>

    <div
      v-else-if="errorMsg"
      class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm"
    >
      {{ errorMsg }}
    </div>

    <div
      v-else-if="events.length === 0"
      class="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500"
    >
      No se encontraron eventos con los filtros seleccionados.
    </div>

    <!-- Grid de eventos -->
    <section v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      <NuxtLink
        v-for="event in events"
        :key="event._id"
        :to="`/events/${event._id}`"
        class="group bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
      >
        <div class="h-44 bg-slate-200 relative overflow-hidden">
          <img
            v-if="event.coverImage?.url"
            :src="event.coverImage.url"
            :alt="event.title"
            class="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          />
          <div
            v-else
            class="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-100 to-slate-200 text-indigo-400 font-semibold text-sm"
          >
            Sin imagen de portada
          </div>

          <span
            v-if="event.category?.name"
            class="absolute top-3 left-3 bg-white/90 backdrop-blur text-indigo-700 text-xs font-semibold px-2.5 py-1 rounded-full"
          >
            {{ event.category.name }}
          </span>
        </div>

        <div class="p-4 flex-1 flex flex-col justify-between space-y-3">
          <div>
            <h2 class="font-semibold text-slate-900 group-hover:text-indigo-600 line-clamp-1">
              {{ event.title }}
            </h2>
            <p class="text-xs text-slate-500 mt-1">
              📅 {{ formatDate(event.date) }} · 📍 {{ event.location }}
            </p>
            <p class="text-sm text-slate-600 mt-2 line-clamp-2">
              {{ event.description }}
            </p>
          </div>

          <div class="pt-3 border-t border-slate-100 flex items-center justify-between text-sm">
            <div class="flex items-center gap-1">
              <StarRating :model-value="event.averageRating || 0" />
              <span class="text-xs text-slate-500">({{ event.ratingsCount || 0 }})</span>
            </div>

            <div class="text-right">
              <p class="font-bold text-indigo-600">
                {{ event.price === 0 ? "Gratis" : `$${event.price}` }}
              </p>
              <p class="text-xs text-slate-500">
                {{ event.availableSpots }} / {{ event.capacity }} cupos
              </p>
            </div>
          </div>
        </div>
      </NuxtLink>
    </section>

    <!-- Paginación -->
    <div
      v-if="pagination.totalPages > 1"
      class="flex items-center justify-center gap-4 pt-2"
    >
      <button
        type="button"
        :disabled="!pagination.hasPrevPage"
        @click="changePage(pagination.page - 1)"
        class="px-4 py-2 text-sm rounded-lg border border-slate-300 bg-white disabled:opacity-40"
      >
        ← Anterior
      </button>
      <span class="text-sm text-slate-600">
        Página {{ pagination.page }} de {{ pagination.totalPages }}
      </span>
      <button
        type="button"
        :disabled="!pagination.hasNextPage"
        @click="changePage(pagination.page + 1)"
        class="px-4 py-2 text-sm rounded-lg border border-slate-300 bg-white disabled:opacity-40"
      >
        Siguiente →
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from "vue";
import { useApi } from "../composables/useApi";
const { request } = useApi();
const categories = ref<any[]>([]);
const events = ref<any[]>([]);
const loading = ref(true);
const errorMsg = ref("");

const pagination = ref({
  total: 0,
  page: 1,
  limit: 9,
  totalPages: 1,
  hasNextPage: false,
  hasPrevPage: false,
});

const filters = reactive({
  search: "",
  category: "",
  location: "",
  startDate: "",
  free: false,
  onlyAvailable: false,
  sortBy: "date",
});

const formatDate = (isoDate: string) => {
  return new Date(isoDate).toLocaleDateString("es-CR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const fetchCategories = async () => {
  try {
    const res: any = await request("/categories?limit=50");
    categories.value = res.data || [];
  } catch {
    categories.value = [];
  }
};

const fetchEvents = async (page = 1) => {
  loading.value = true;
  errorMsg.value = "";
  try {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(pagination.value.limit));
    params.set("sortBy", filters.sortBy);
    params.set("order", filters.sortBy === "averageRating" ? "desc" : "asc");

    if (filters.search.trim()) params.set("search", filters.search.trim());
    if (filters.category) params.set("category", filters.category);
    if (filters.location.trim()) params.set("location", filters.location.trim());
    if (filters.startDate) params.set("startDate", filters.startDate);
    if (filters.free) params.set("free", "true");
    if (filters.onlyAvailable) params.set("onlyAvailable", "true");

    const res: any = await request(`/events?${params.toString()}`);
    events.value = res.data || [];
    if (res.pagination) {
      pagination.value = res.pagination;
    }
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudieron cargar los eventos. Verifica que el backend esté activo.";
  } finally {
    loading.value = false;
  }
};

const applyFilters = () => fetchEvents(1);

const resetFilters = () => {
  filters.search = "";
  filters.category = "";
  filters.location = "";
  filters.startDate = "";
  filters.free = false;
  filters.onlyAvailable = false;
  filters.sortBy = "date";
  fetchEvents(1);
};

const changePage = (newPage: number) => fetchEvents(newPage);

onMounted(async () => {
  await Promise.all([fetchCategories(), fetchEvents(1)]);
});
</script>
<template>
  <div class="space-y-8">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold text-slate-900">Dashboard del Organizador</h1>
        <p class="text-sm text-slate-500 mt-1">
          Métricas en tiempo real de tus eventos, ocupación, calificaciones y reservaciones.
        </p>
      </div>
      <NuxtLink
        to="/organizer/events/create"
        class="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
      >
        + Crear nuevo evento
      </NuxtLink>
    </div>

    <div v-if="loading" class="text-center py-12 text-slate-500">
      Cargando estadísticas del organizador...
    </div>

    <div
      v-else-if="errorMsg"
      class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm"
    >
      {{ errorMsg }}
    </div>

    <template v-else-if="summary">
      <!-- Tarjetas KPI principales -->
      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p class="text-xs font-semibold uppercase text-slate-500">Eventos creados</p>
          <p class="text-3xl font-bold text-slate-900 mt-2">{{ summary.overview.totalEvents }}</p>
          <p class="text-xs text-emerald-600 mt-1">
            {{ summary.overview.activeEvents }} activos · {{ summary.overview.draftEvents }} borradores
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p class="text-xs font-semibold uppercase text-slate-500">Ocupación global</p>
          <p class="text-3xl font-bold text-indigo-600 mt-2">
            {{ summary.overview.occupancyPercentage }}%
          </p>
          <p class="text-xs text-slate-500 mt-1">
            {{ summary.overview.totalReservedSpots }} reservados / {{ summary.overview.totalAvailableSpots }} disponibles
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p class="text-xs font-semibold uppercase text-slate-500">Ingresos estimados</p>
          <p class="text-3xl font-bold text-emerald-600 mt-2">
            ${{ summary.overview.totalEstimatedRevenue }}
          </p>
          <p class="text-xs text-slate-500 mt-1">
            Capacidad total: {{ summary.overview.totalCapacity }} cupos
          </p>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p class="text-xs font-semibold uppercase text-slate-500">Calificación promedio</p>
          <p class="text-3xl font-bold text-amber-500 mt-2">
            ★ {{ summary.overview.averageRating }}
          </p>
          <p class="text-xs text-slate-500 mt-1">
            Basado en {{ summary.overview.totalReviews }} reseña(s)
          </p>
        </div>
      </section>

      <!-- Gráficos de barras visuales: Ocupación por categoría y Próximos eventos -->
      <section class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Ocupación por categoría -->
        <div class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
          <h2 class="text-lg font-bold text-slate-900">Ocupación por categoría</h2>

          <div v-if="summary.byCategory.length === 0" class="text-sm text-slate-500">
            Aún no hay datos de categorías.
          </div>

          <div v-else class="space-y-4">
            <div v-for="cat in summary.byCategory" :key="cat.categoryId" class="space-y-1.5">
              <div class="flex justify-between text-sm">
                <span class="font-medium text-slate-700">
                  {{ cat.categoryName }} ({{ cat.eventsCount }} evento/s)
                </span>
                <span class="font-semibold text-indigo-600">{{ cat.occupancyPercentage }}%</span>
              </div>
              <div class="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                <div
                  class="bg-indigo-600 h-3 rounded-full transition-all"
                  :style="{ width: `${Math.min(100, cat.occupancyPercentage)}%` }"
                />
              </div>
              <p class="text-xs text-slate-500">
                {{ cat.totalReservedSpots }} / {{ cat.totalCapacity }} espacios ocupados
              </p>
            </div>
          </div>
        </div>

        <!-- Próximos eventos -->
        <div class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
          <h2 class="text-lg font-bold text-slate-900">Próximos eventos publicados</h2>

          <div v-if="summary.upcomingEvents.length === 0" class="text-sm text-slate-500">
            No tienes eventos próximos publicados.
          </div>

          <div v-else class="space-y-4">
            <div
              v-for="ev in summary.upcomingEvents"
              :key="ev._id"
              class="p-3 rounded-xl border border-slate-100 bg-slate-50 space-y-2"
            >
              <div class="flex items-center justify-between gap-2">
                <NuxtLink
                  :to="`/events/${ev._id}`"
                  class="font-semibold text-sm text-slate-800 hover:text-indigo-600"
                >
                  {{ ev.title }}
                </NuxtLink>
                <span class="text-xs font-semibold text-indigo-600">
                  {{ ev.occupancyPercentage }}%
                </span>
              </div>
              <p class="text-xs text-slate-500">
                📅 {{ formatDate(ev.date) }} · {{ ev.reservedSpots }}/{{ ev.capacity }} cupos
              </p>
              <div class="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                <div
                  class="bg-emerald-500 h-2 rounded-full"
                  :style="{ width: `${Math.min(100, ev.occupancyPercentage)}%` }"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Tabla de Mis Eventos -->
      <section class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <h2 class="text-lg font-bold text-slate-900">Mis eventos</h2>

        <div v-if="myEvents.length === 0" class="text-sm text-slate-500">
          Aún no has creado ningún evento.
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th class="py-3 pr-4">Evento</th>
                <th class="py-3 pr-4">Fecha</th>
                <th class="py-3 pr-4">Estado</th>
                <th class="py-3 pr-4">Cupos</th>
                <th class="py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="ev in myEvents" :key="ev._id">
                <td class="py-3 pr-4 font-medium text-slate-800">{{ ev.title }}</td>
                <td class="py-3 pr-4 text-slate-500">{{ formatDate(ev.date) }}</td>
                <td class="py-3 pr-4">
                  <span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 uppercase">
                    {{ ev.status }}
                  </span>
                </td>
                <td class="py-3 pr-4 text-slate-600">
                  {{ ev.capacity - ev.availableSpots }} / {{ ev.capacity }}
                </td>
                <td class="py-3 text-right space-x-2">
                  <NuxtLink
                    :to="`/events/${ev._id}`"
                    class="text-xs text-slate-600 hover:underline"
                  >
                    Ver
                  </NuxtLink>
                  <NuxtLink
                    :to="`/organizer/events/${ev._id}/edit`"
                    class="text-xs text-indigo-600 font-medium hover:underline"
                  >
                    Editar
                  </NuxtLink>
                  <button
                    type="button"
                    :disabled="downloadingReportId === ev._id"
                    class="text-xs text-emerald-600 font-medium hover:underline disabled:opacity-50"
                    @click="downloadReport(ev._id)"
                  >
                    {{ downloadingReportId === ev._id ? "Generando..." : "Reporte CSV" }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="reportError" class="text-sm text-red-600">{{ reportError }}</p>
      </section>

      <!-- Reportes diarios generados por el cron (EventBridge + Lambda) -->
      <section class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-lg font-bold text-slate-900">Reportes diarios</h2>
          <button
            type="button"
            class="text-xs text-indigo-600 font-medium hover:underline disabled:opacity-50"
            :disabled="loadingReports"
            @click="fetchDailyReports"
          >
            {{ loadingReports ? "Actualizando..." : "Actualizar" }}
          </button>
        </div>
        <p class="text-xs text-slate-500">
          Se generan automáticamente todos los días a las 11:00 PM y también te llegan por correo.
        </p>

        <p v-if="dailyReportsError" class="text-sm text-red-600">{{ dailyReportsError }}</p>
        <div v-else-if="dailyReports.length === 0" class="text-sm text-slate-500">
          Aún no se ha generado ningún reporte diario.
        </div>
        <ul v-else class="divide-y divide-slate-100">
          <li
            v-for="report in dailyReports"
            :key="report.key"
            class="py-2 flex items-center justify-between gap-4 text-sm"
          >
            <span class="text-slate-700">
              {{ report.fileName }}
              <span class="text-xs text-slate-400">· {{ formatDate(report.generatedAt) }}</span>
            </span>
            <a
              :href="report.downloadUrl"
              class="text-xs text-emerald-600 font-medium hover:underline"
            >
              Descargar CSV
            </a>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useApi } from "../../composables/useApi";

const { request } = useApi();

const summary = ref<any>(null);
const myEvents = ref<any[]>([]);
const loading = ref(true);
const errorMsg = ref("");
const downloadingReportId = ref<string | null>(null);
const reportError = ref("");

interface DailyReport {
  key: string;
  fileName: string;
  generatedAt: string;
  downloadUrl: string;
}
const dailyReports = ref<DailyReport[]>([]);
const loadingReports = ref(false);
const dailyReportsError = ref("");

const formatDate = (isoDate: string) => {
  return new Date(isoDate).toLocaleDateString("es-CR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const fetchDashboard = async () => {
  loading.value = true;
  errorMsg.value = "";
  try {
    const [summaryRes, eventsRes]: any = await Promise.all([
      request("/dashboard/organizer/summary"),
      request("/events/mine?limit=20"),
    ]);
    summary.value = summaryRes;
    myEvents.value = eventsRes.data || [];
  } catch (err: any) {
    errorMsg.value =
      err?.data?.error ||
      "No se pudo cargar el dashboard. Debes iniciar sesión con una cuenta de organizador o administrador.";
  } finally {
    loading.value = false;
  }
};

const fetchDailyReports = async () => {
  loadingReports.value = true;
  dailyReportsError.value = "";
  try {
    const res = await request<{ reports: DailyReport[] }>("/dashboard/organizer/reports");
    dailyReports.value = res.reports || [];
  } catch (err: any) {
    dailyReportsError.value = err?.data?.error || "No se pudieron cargar los reportes diarios.";
  } finally {
    loadingReports.value = false;
  }
};

// Se usa un error propio: errorMsg reemplaza todo el dashboard
const downloadReport = async (eventId: string) => {
  downloadingReportId.value = eventId;
  reportError.value = "";
  try {
    const res = await request<{ downloadUrl: string }>(
      `/dashboard/organizer/events/${eventId}/report`,
      { method: "POST" }
    );
    if (res.downloadUrl) {
      // Navegación directa: window.open después de un await lo bloquean los navegadores
      window.location.href = res.downloadUrl;
    }
  } catch (err: any) {
    reportError.value = err?.data?.error || "No se pudo generar el reporte.";
  } finally {
    downloadingReportId.value = null;
  }
};

onMounted(() => {
  fetchDashboard();
  fetchDailyReports();
});
</script>

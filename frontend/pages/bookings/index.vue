<template>
  <div class="space-y-8">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold text-slate-900">
        Mis Reservaciones y Entradas
      </h1>
      <p class="text-sm text-slate-500 mt-1">
        Consulta tu historial, visualiza tus códigos QR digitales o cancela
        reservaciones con al menos 24h de anticipación.
      </p>
    </div>

    <div
      v-if="errorMsg"
      class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm"
    >
      {{ errorMsg }}
    </div>

    <div v-if="loading" class="text-center py-12 text-slate-500">
      Cargando tus reservaciones...
    </div>

    <div
      v-else-if="bookings.length === 0"
      class="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500"
    >
      Aún no tienes reservaciones.
      <NuxtLink to="/" class="text-indigo-600 font-medium hover:underline ml-1">
        Explorar eventos
      </NuxtLink>
    </div>

    <div v-else class="space-y-4">
      <div
        v-for="b in bookings"
        :key="b._id"
        class="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <h2 class="text-lg font-semibold text-slate-900">
              {{ b.event?.title || "Evento" }}
            </h2>
            <span
              class="px-2.5 py-0.5 text-xs rounded-full font-medium"
              :class="{
                'bg-emerald-50 text-emerald-700': b.status === 'confirmed',
                'bg-slate-100 text-slate-600': b.status === 'completed',
                'bg-red-50 text-red-700': b.status === 'cancelled',
              }"
            >
              {{ b.status }}
            </span>
          </div>
          <p class="text-sm text-slate-600">
            📍 {{ b.event?.location || "-" }} · 📅
            {{ formatDate(b.event?.date) }}
          </p>
          <p class="text-xs text-slate-500">
            Entradas: <strong>{{ b.quantity }}</strong> · Total:
            <strong>{{
              b.totalPrice === 0 ? "Gratis" : `$${b.totalPrice}`
            }}</strong>
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button
            v-if="b.status === 'confirmed' || b.status === 'completed'"
            type="button"
            class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
            @click="openTickets(b._id)"
          >
            Ver Entradas QR
          </button>
          <button
            v-if="b.status === 'confirmed'"
            type="button"
            class="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-sm hover:bg-red-50"
            @click="cancelBooking(b._id)"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>

    <!-- Modal de Entradas QR -->
    <div
      v-if="selectedTickets.length > 0"
      class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
      @click.self="selectedTickets = []"
    >
      <div
        class="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
      >
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold text-slate-900">
            Tus Entradas Digitales
          </h3>
          <button
            type="button"
            class="text-slate-400 hover:text-slate-600 text-xl"
            @click="selectedTickets = []"
          >
            ✕
          </button>
        </div>

        <div
          v-for="(item, idx) in selectedTickets"
          :key="item.ticket._id"
          class="border border-slate-200 rounded-xl p-4 text-center space-y-3"
        >
          <p class="text-xs font-semibold uppercase text-slate-500">
            Entrada #{{ idx + 1 }} · Estado: {{ item.ticket.status }}
          </p>
          <img
            :src="item.qrDataUrl"
            alt="Código QR de entrada"
            class="mx-auto w-48 h-48 border border-slate-100 rounded-lg"
          />
          <p
            class="text-xs font-mono text-slate-500 break-all bg-slate-50 p-2 rounded"
          >
            {{ item.ticket.code }}
          </p>
          <a
            :href="item.qrDataUrl"
            :download="`entrada-${idx + 1}.png`"
            class="inline-block text-xs text-indigo-600 font-medium hover:underline"
          >
            Descargar QR (.png)
          </a>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { request } = useApi();

const loading = ref(true);
const errorMsg = ref("");
const bookings = ref<any[]>([]);
const selectedTickets = ref<any[]>([]);

const formatDate = (date?: string) => {
  if (!date) return "-";
  return new Date(date).toLocaleString("es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const loadBookings = async () => {
  loading.value = true;
  errorMsg.value = "";
  try {
    const res = await request<{ data: any[] }>("/bookings/mine");
    bookings.value = res.data || [];
  } catch (err: any) {
    errorMsg.value =
      err?.data?.error || "Debes iniciar sesión para ver tus reservaciones.";
  } finally {
    loading.value = false;
  }
};

const openTickets = async (bookingId: string) => {
  errorMsg.value = "";
  try {
    const detail = await request<{ tickets: any[] }>(`/bookings/${bookingId}`);
    const fullTickets = await Promise.all(
      detail.tickets.map((t) => request<any>(`/tickets/${t._id}`)),
    );
    selectedTickets.value = fullTickets;
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudieron cargar las entradas.";
  }
};

const cancelBooking = async (bookingId: string) => {
  errorMsg.value = "";
  try {
    await request(`/bookings/${bookingId}/cancel`, { method: "PATCH" });
    await loadBookings();
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudo cancelar la reservación.";
  }
};

onMounted(loadBookings);
</script>

<template>
  <div class="space-y-8">
    <NuxtLink
      to="/"
      class="inline-flex items-center text-sm text-indigo-600 hover:underline"
    >
      ← Volver al catálogo
    </NuxtLink>

    <div v-if="loading" class="text-center py-12 text-slate-500">
      Cargando detalle del evento...
    </div>

    <div
      v-else-if="errorMsg"
      class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm"
    >
      {{ errorMsg }}
    </div>

    <template v-else-if="event">
      <!-- Encabezado y Galería -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <!-- Columna izquierda: Galería + Descripción -->
        <div class="lg:col-span-2 space-y-4">
          <div class="bg-slate-200 rounded-2xl overflow-hidden h-72 sm:h-96">
            <img
              v-if="activeImage"
              :src="activeImage"
              :alt="event.title"
              class="w-full h-full object-cover"
            />
            <div
              v-else
              class="w-full h-full flex items-center justify-center text-slate-400 font-medium"
            >
              Este evento aún no tiene imágenes
            </div>
          </div>

          <!-- Miniaturas de galería S3 -->
          <div
            v-if="allImages.length > 1"
            class="flex gap-3 overflow-x-auto pb-1"
          >
            <button
              v-for="(img, idx) in allImages"
              :key="idx"
              type="button"
              @click="activeImage = img.url"
              class="w-20 h-16 rounded-lg overflow-hidden border-2 shrink-0 transition"
              :class="
                activeImage === img.url
                  ? 'border-indigo-600'
                  : 'border-transparent opacity-75 hover:opacity-100'
              "
            >
              <img
                :src="img.url"
                :alt="`Foto ${idx + 1}`"
                class="w-full h-full object-cover"
              />
            </button>
          </div>

          <div
            class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span
                v-if="event.category?.name"
                class="bg-indigo-50 text-indigo-700 text-xs font-semibold px-3 py-1 rounded-full"
              >
                {{ event.category.name }}
              </span>
              <span
                class="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 uppercase"
              >
                {{ event.status }}
              </span>
            </div>

            <h1 class="text-2xl sm:text-3xl font-bold text-slate-900">
              {{ event.title }}
            </h1>
            <p class="text-slate-600 whitespace-pre-line leading-relaxed">
              {{ event.description }}
            </p>
          </div>
        </div>

        <!-- Columna derecha: Ficha rápida -->
        <aside
          class="bg-white rounded-2xl border border-slate-200 p-6 h-fit space-y-5 shadow-sm"
        >
          <div>
            <p class="text-xs text-slate-500 uppercase font-semibold">
              Precio de entrada
            </p>
            <p class="text-3xl font-bold text-indigo-600 mt-1">
              {{ event.price === 0 ? "Gratis" : `$${event.price}` }}
            </p>
          </div>

          <div
            class="space-y-2 text-sm text-slate-600 border-t border-slate-100 pt-4"
          >
            <p><strong>📅 Fecha:</strong> {{ formatDate(event.date) }}</p>
            <p><strong>📍 Ubicación:</strong> {{ event.location }}</p>
            <p v-if="event.organizer?.name">
              <strong>👤 Organizador:</strong> {{ event.organizer.name }}
            </p>
          </div>

          <!-- Barra de disponibilidad -->
          <div class="space-y-2 border-t border-slate-100 pt-4">
            <div class="flex justify-between text-xs text-slate-600">
              <span>Cupos disponibles</span>
              <strong>{{ event.availableSpots }} / {{ event.capacity }}</strong>
            </div>
            <div class="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
              <div
                class="bg-indigo-600 h-2.5 rounded-full transition-all"
                :style="{ width: `${occupancyPercent}%` }"
              />
            </div>
            <p class="text-xs text-slate-500">
              {{ occupancyPercent }}% ocupado
            </p>
          </div>

          <div
            class="pt-2 border-t border-slate-100 flex items-center justify-between"
          >
            <div class="flex items-center gap-1.5">
              <StarRating :model-value="reviewSummary.averageRating" />
              <span class="text-sm font-semibold text-slate-800">
                {{ reviewSummary.averageRating.toFixed(1) }}
              </span>
            </div>
            <span class="text-xs text-slate-500">
              {{ reviewSummary.ratingsCount }} reseña(s)
            </span>
          </div>
          <!-- Formulario de Reservación -->
          <div class="pt-4 border-t border-slate-100 space-y-3">
            <div
              v-if="bookingError"
              class="bg-red-50 border border-red-200 text-red-700 rounded-lg p-2.5 text-xs"
            >
              {{ bookingError }}
            </div>
            <div
              v-if="bookingSuccess"
              class="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg p-3 text-xs space-y-2"
            >
              <p>{{ bookingSuccess }}</p>
              <NuxtLink
                to="/bookings"
                class="inline-block font-semibold underline"
              >
                Ver mis entradas y códigos QR →
              </NuxtLink>
            </div>

            <template
              v-if="event.status === 'published' && event.availableSpots > 0"
            >
              <div class="flex items-center justify-between gap-3">
                <label class="text-xs font-medium text-slate-700"
                  >Cantidad:</label
                >
                <input
                  v-model.number="bookingQty"
                  type="number"
                  min="1"
                  :max="Math.min(10, event.availableSpots)"
                  class="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-center"
                />
              </div>
              <button
                type="button"
                :disabled="bookingLoading"
                class="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 disabled:opacity-50"
                @click="handleBooking"
              >
                {{ bookingLoading ? "Procesando..." : "Reservar entradas" }}
              </button>
            </template>
            <p v-else class="text-xs text-center text-slate-500 font-medium">
              {{
                event.availableSpots === 0
                  ? "Evento agotado"
                  : "No disponible para reservación"
              }}
            </p>
          </div>
        </aside>
      </div>

      <!-- Sección de Reseñas y Calificaciones -->
      <section
        class="bg-white rounded-2xl border border-slate-200 p-6 space-y-6"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-xl font-bold text-slate-900">
            Comentarios y Calificaciones
          </h2>
          <div class="flex items-center gap-2">
            <StarRating :model-value="reviewSummary.averageRating" />
            <span class="text-sm text-slate-600">
              {{ reviewSummary.averageRating.toFixed(1) }} / 5 ({{
                reviewSummary.ratingsCount
              }})
            </span>
          </div>
        </div>

        <!-- Formulario para dejar reseña -->
        <form
          @submit.prevent="submitReview"
          class="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3"
        >
          <p class="text-sm font-semibold text-slate-800">
            Deja tu calificación
          </p>

          <div class="flex items-center gap-2">
            <span class="text-xs text-slate-500">Tu puntuación:</span>
            <StarRating v-model="newReview.rating" :interactive="true" />
          </div>

          <textarea
            v-model="newReview.comment"
            rows="3"
            placeholder="Cuéntanos tu experiencia en este evento (solo asistentes con reserva confirmada)..."
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            required
          />

          <p v-if="reviewError" class="text-xs text-red-600">
            {{ reviewError }}
          </p>
          <p v-if="reviewSuccess" class="text-xs text-emerald-600">
            {{ reviewSuccess }}
          </p>

          <button
            type="submit"
            :disabled="submittingReview"
            class="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {{ submittingReview ? "Publicando..." : "Publicar reseña" }}
          </button>
        </form>

        <!-- Listado de reseñas -->
        <div v-if="reviews.length === 0" class="text-sm text-slate-500 py-4">
          Aún no hay comentarios para este evento. ¡Sé el primero en calificar!
        </div>

        <div v-else class="divide-y divide-slate-100">
          <article
            v-for="rev in reviews"
            :key="rev._id"
            class="py-4 space-y-1.5"
          >
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="font-semibold text-sm text-slate-800">
                  {{ rev.user?.name || "Asistente" }}
                </span>
                <StarRating :model-value="rev.rating" />
              </div>
              <span class="text-xs text-slate-400">{{
                formatDate(rev.createdAt)
              }}</span>
            </div>
            <p class="text-sm text-slate-600">{{ rev.comment }}</p>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
const route = useRoute();
const { request } = useApi();

const event = ref<any>(null);
const reviews = ref<any[]>([]);
const reviewSummary = ref({ averageRating: 0, ratingsCount: 0 });
const activeImage = ref<string | null>(null);

const loading = ref(true);
const errorMsg = ref("");

const newReview = reactive({
  rating: 5,
  comment: "",
});
const submittingReview = ref(false);
const reviewError = ref("");
const reviewSuccess = ref("");

const allImages = computed(() => {
  if (!event.value) return [];
  const list = [];
  if (event.value.coverImage?.url) list.push(event.value.coverImage);
  if (Array.isArray(event.value.gallery)) list.push(...event.value.gallery);
  return list;
});

const occupancyPercent = computed(() => {
  if (!event.value || !event.value.capacity) return 0;
  const reserved = event.value.capacity - event.value.availableSpots;
  return Math.round((reserved / event.value.capacity) * 100);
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

const fetchReviews = async () => {
  try {
    const res: any = await request(
      `/reviews/event/${route.params.id}?limit=20`,
    );
    reviews.value = res.data || [];
    if (res.summary) {
      reviewSummary.value = res.summary;
    }
  } catch {
    reviews.value = [];
  }
};

const fetchEventDetail = async () => {
  loading.value = true;
  errorMsg.value = "";
  try {
    const data: any = await request(`/events/${route.params.id}`);
    event.value = data;
    activeImage.value = data.coverImage?.url || data.gallery?.[0]?.url || null;
    await fetchReviews();
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudo cargar el evento.";
  } finally {
    loading.value = false;
  }
};

const submitReview = async () => {
  reviewError.value = "";
  reviewSuccess.value = "";
  submittingReview.value = true;
  try {
    await request(`/reviews/event/${route.params.id}`, {
      method: "POST",
      body: {
        rating: newReview.rating,
        comment: newReview.comment,
      },
    });
    newReview.comment = "";
    newReview.rating = 5;
    reviewSuccess.value = "¡Reseña publicada exitosamente!";
    await fetchReviews();
  } catch (err: any) {
    reviewError.value =
      err?.data?.error ||
      "No se pudo publicar la reseña (debes iniciar sesión y tener una reserva).";
  } finally {
    submittingReview.value = false;
  }
};
const bookingQty = ref(1);
const bookingLoading = ref(false);
const bookingError = ref("");
const bookingSuccess = ref("");

const handleBooking = async () => {
  bookingError.value = "";
  bookingSuccess.value = "";
  bookingLoading.value = true;
  try {
    await request("/bookings", {
      method: "POST",
      body: {
        eventId: route.params.id,
        quantity: bookingQty.value,
      },
    });
    bookingSuccess.value =
      "¡Reservación confirmada! Tus entradas QR han sido generadas.";
    await fetchEventDetail();
  } catch (err: any) {
    bookingError.value =
      err?.data?.error || "Debes iniciar sesión para realizar una reservación.";
  } finally {
    bookingLoading.value = false;
  }
};

onMounted(fetchEventDetail);
</script>

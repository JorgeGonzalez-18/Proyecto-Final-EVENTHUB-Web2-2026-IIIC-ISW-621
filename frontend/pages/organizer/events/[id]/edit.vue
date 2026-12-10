<template>
  <div class="max-w-3xl mx-auto space-y-6">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-bold text-slate-900">Editar evento</h1>
      <NuxtLink to="/organizer/dashboard" class="text-sm text-indigo-600 hover:underline">
        ← Volver al Dashboard
      </NuxtLink>
    </div>

    <div v-if="loading" class="text-center py-12 text-slate-500">Cargando evento...</div>

    <template v-else>
      <form
        @submit.prevent="handleUpdate"
        class="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-sm"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <span class="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold uppercase">
            Estado actual: {{ currentStatus }}
          </span>
          <div class="flex gap-2">
            <button
              v-if="currentStatus === 'draft'"
              type="button"
              @click="changeStatus('publish')"
              class="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Publicar evento
            </button>
            <button
              v-if="['draft', 'published'].includes(currentStatus)"
              type="button"
              @click="changeStatus('cancel')"
              class="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700"
            >
              Cancelar evento
            </button>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Nombre</label>
          <input
            v-model="form.title"
            type="text"
            required
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
          <textarea
            v-model="form.description"
            rows="4"
            required
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">Categoría</label>
            <select
              v-model="form.category"
              required
              class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option v-for="cat in categories" :key="cat._id" :value="cat._id">
                {{ cat.name }}
              </option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">Ubicación</label>
            <input
              v-model="form.location"
              type="text"
              required
              class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">Fecha y hora</label>
            <input
              v-model="form.date"
              type="datetime-local"
              required
              class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">Capacidad</label>
            <input
              v-model.number="form.capacity"
              type="number"
              min="1"
              required
              class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">Precio (USD)</label>
            <input
              v-model.number="form.price"
              type="number"
              min="0"
              step="0.01"
              class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <p v-if="errorMsg" class="text-sm text-red-600">{{ errorMsg }}</p>
        <p v-if="successMsg" class="text-sm text-emerald-600">{{ successMsg }}</p>

        <div class="flex justify-end">
          <button
            type="submit"
            :disabled="saving"
            class="px-5 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {{ saving ? "Guardando..." : "Guardar cambios" }}
          </button>
        </div>
      </form>

      <!-- Gestión de imágenes S3 -->
      <section class="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <h2 class="text-lg font-semibold text-slate-900">Imágenes actuales en Amazon S3</h2>

        <div v-if="coverImage || gallery.length > 0" class="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div v-if="coverImage" class="relative rounded-xl overflow-hidden border border-indigo-300">
            <img :src="coverImage.url" alt="Portada" class="h-32 w-full object-cover" />
            <span class="absolute top-2 left-2 bg-indigo-600 text-white text-[10px] px-2 py-0.5 rounded">
              Portada
            </span>
            <button
              type="button"
              @click="removeImage(coverImage.key)"
              class="absolute top-2 right-2 bg-red-600 text-white text-xs px-2 py-0.5 rounded hover:bg-red-700"
            >
              ✕
            </button>
          </div>

          <div
            v-for="img in gallery"
            :key="img.key"
            class="relative rounded-xl overflow-hidden border border-slate-200"
          >
            <img :src="img.url" alt="Galería" class="h-32 w-full object-cover" />
            <button
              type="button"
              @click="removeImage(img.key)"
              class="absolute top-2 right-2 bg-red-600 text-white text-xs px-2 py-0.5 rounded hover:bg-red-700"
            >
              ✕
            </button>
          </div>
        </div>

        <p v-else class="text-sm text-slate-500">Este evento no tiene imágenes cargadas aún.</p>

        <div class="pt-3 border-t border-slate-100 space-y-3">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            @change="onNewCover"
            class="block w-full text-sm text-slate-600"
          />
          <button
            type="button"
            :disabled="!newCoverFile || uploading"
            @click="uploadNewCover"
            class="px-4 py-1.5 text-sm font-medium rounded-lg bg-slate-800 text-white hover:bg-slate-900 disabled:opacity-40"
          >
            {{ uploading ? "Subiendo a S3..." : "Subir / Reemplazar portada" }}
          </button>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from "vue";
import { useRoute } from "vue-router";
import { useApi } from "../../../../composables/useApi";

const route = useRoute();
const { request } = useApi();

const categories = ref<any[]>([]);
const loading = ref(true);
const saving = ref(false);
const uploading = ref(false);
const errorMsg = ref("");
const successMsg = ref("");

const currentStatus = ref("draft");
const coverImage = ref<any>(null);
const gallery = ref<any[]>([]);
const newCoverFile = ref<File | null>(null);

const form = reactive({
  title: "",
  description: "",
  category: "",
  location: "",
  date: "",
  capacity: 1,
  price: 0,
});

const toLocalDatetime = (iso: string) => {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

const loadData = async () => {
  loading.value = true;
  try {
    const [catRes, eventData]: any = await Promise.all([
      request("/categories?limit=50"),
      request(`/events/${route.params.id}`),
    ]);
    categories.value = catRes.data || [];
    form.title = eventData.title;
    form.description = eventData.description;
    form.category = eventData.category?._id || eventData.category;
    form.location = eventData.location;
    form.date = toLocalDatetime(eventData.date);
    form.capacity = eventData.capacity;
    form.price = eventData.price;
    currentStatus.value = eventData.status;
    coverImage.value = eventData.coverImage || null;
    gallery.value = eventData.gallery || [];
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudo cargar el evento.";
  } finally {
    loading.value = false;
  }
};

const handleUpdate = async () => {
  errorMsg.value = "";
  successMsg.value = "";
  saving.value = true;
  try {
    await request(`/events/${route.params.id}`, {
      method: "PUT",
      body: {
        title: form.title,
        description: form.description,
        category: form.category,
        location: form.location,
        date: new Date(form.date).toISOString(),
        capacity: form.capacity,
        price: form.price,
      },
    });
    successMsg.value = "Evento actualizado correctamente.";
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudieron guardar los cambios.";
  } finally {
    saving.value = false;
  }
};

const changeStatus = async (action: "publish" | "cancel") => {
  errorMsg.value = "";
  successMsg.value = "";
  try {
    const res: any = await request(`/events/${route.params.id}/${action}`, {
      method: "PATCH",
    });
    currentStatus.value = res.event.status;
    successMsg.value = res.message;
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudo cambiar el estado.";
  }
};

const onNewCover = (e: Event) => {
  const input = e.target as HTMLInputElement;
  newCoverFile.value = input.files?.[0] || null;
};

const uploadNewCover = async () => {
  if (!newCoverFile.value) return;
  uploading.value = true;
  errorMsg.value = "";
  try {
    const fd = new FormData();
    fd.append("coverImage", newCoverFile.value);
    const res: any = await request(`/events/${route.params.id}/images`, {
      method: "POST",
      body: fd,
    });
    coverImage.value = res.coverImage;
    gallery.value = res.gallery;
    newCoverFile.value = null;
    successMsg.value = "Imagen subida a Amazon S3.";
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "Error al subir imagen a S3.";
  } finally {
    uploading.value = false;
  }
};

const removeImage = async (key: string) => {
  errorMsg.value = "";
  try {
    const res: any = await request(`/events/${route.params.id}/images`, {
      method: "DELETE",
      body: { key },
    });
    coverImage.value = res.coverImage;
    gallery.value = res.gallery;
  } catch (err: any) {
    errorMsg.value = err?.data?.error || "No se pudo eliminar la imagen.";
  }
};

onMounted(loadData);
</script>
<template>
  <div class="max-w-3xl mx-auto space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Crear nuevo evento</h1>
        <p class="text-sm text-slate-500 mt-1">
          Completa los datos del evento y sube tus imágenes a Amazon S3.
        </p>
      </div>
      <NuxtLink to="/organizer/dashboard" class="text-sm text-indigo-600 hover:underline">
        ← Ir al Dashboard
      </NuxtLink>
    </div>

    <form
      @submit.prevent="handleSubmit"
      class="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-sm"
    >
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Nombre del evento *</label>
        <input
          v-model="form.title"
          type="text"
          required
          minlength="3"
          maxlength="120"
          placeholder="Ej. Conferencia Web 2026"
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">Descripción *</label>
        <textarea
          v-model="form.description"
          rows="4"
          required
          minlength="10"
          maxlength="2000"
          placeholder="Describe de qué trata el evento, agenda, requisitos..."
          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Categoría *</label>
          <select
            v-model="form.category"
            required
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="" disabled>Selecciona una categoría</option>
            <option v-for="cat in categories" :key="cat._id" :value="cat._id">
              {{ cat.name }}
            </option>
          </select>
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Ubicación *</label>
          <input
            v-model="form.location"
            type="text"
            required
            placeholder="Ej. Centro de Convenciones, Heredia"
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Fecha y hora de inicio *</label>
          <input
            v-model="form.date"
            type="datetime-local"
            required
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Fecha de cierre (opcional)</label>
          <input
            v-model="form.endDate"
            type="datetime-local"
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Capacidad máxima *</label>
          <input
            v-model.number="form.capacity"
            type="number"
            min="1"
            required
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Precio (USD, 0 = Gratis)</label>
          <input
            v-model.number="form.price"
            type="number"
            min="0"
            step="0.01"
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">Estado inicial</label>
          <select
            v-model="form.status"
            class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="draft">Borrador (draft)</option>
            <option value="published">Publicado (published)</option>
          </select>
        </div>
      </div>

      <!-- Carga de imágenes para Amazon S3 -->
      <div class="border-t border-slate-100 pt-5 space-y-4">
        <h2 class="text-sm font-semibold text-slate-800">Imágenes del evento (Amazon S3)</h2>

        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">
            Imagen de portada (JPG, PNG o WEBP, máx. 5 MB)
          </label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            @change="onCoverChange"
            class="block w-full text-sm text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
          />
          <img
            v-if="coverPreview"
            :src="coverPreview"
            alt="Vista previa portada"
            class="mt-3 h-40 w-full sm:w-72 object-cover rounded-xl border border-slate-200"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">
            Galería adicional (hasta 5 imágenes)
          </label>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            @change="onGalleryChange"
            class="block w-full text-sm text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
          />
          <p v-if="galleryFiles.length > 0" class="text-xs text-slate-500 mt-1">
            {{ galleryFiles.length }} imagen(es) seleccionada(s) para galería.
          </p>
        </div>
      </div>

      <div
        v-if="errorMsg"
        class="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm"
      >
        {{ errorMsg }}
      </div>

      <div class="flex items-center justify-end gap-3 pt-2">
        <NuxtLink
          to="/organizer/dashboard"
          class="px-4 py-2 text-sm rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
        >
          Cancelar
        </NuxtLink>
        <button
          type="submit"
          :disabled="submitting"
          class="px-5 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {{ submitting ? "Guardando..." : "Crear evento" }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from "vue";
import { useRouter } from "vue-router";
import { useApi } from "../../../composables/useApi";

const router = useRouter();
const { request } = useApi();

const categories = ref<any[]>([]);
const submitting = ref(false);
const errorMsg = ref("");

const coverFile = ref<File | null>(null);
const coverPreview = ref<string | null>(null);
const galleryFiles = ref<File[]>([]);

const form = reactive({
  title: "",
  description: "",
  category: "",
  location: "",
  date: "",
  endDate: "",
  capacity: 50,
  price: 0,
  status: "draft",
});

const onCoverChange = (e: Event) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0] || null;
  coverFile.value = file;
  coverPreview.value = file ? URL.createObjectURL(file) : null;
};

const onGalleryChange = (e: Event) => {
  const input = e.target as HTMLInputElement;
  galleryFiles.value = Array.from(input.files || []).slice(0, 5);
};

const fetchCategories = async () => {
  try {
    const res: any = await request("/categories?limit=50");
    categories.value = res.data || [];
  } catch {
    categories.value = [];
  }
};

const handleSubmit = async () => {
  errorMsg.value = "";
  submitting.value = true;

  try {
    const payload: any = {
      title: form.title,
      description: form.description,
      category: form.category,
      location: form.location,
      date: new Date(form.date).toISOString(),
      capacity: form.capacity,
      price: form.price,
      status: form.status,
    };

    if (form.endDate) {
      payload.endDate = new Date(form.endDate).toISOString();
    }

    const created: any = await request("/events", {
      method: "POST",
      body: payload,
    });

    // Si el organizador seleccionó imágenes, subirlas a Amazon S3
    if (coverFile.value || galleryFiles.value.length > 0) {
      const formData = new FormData();
      if (coverFile.value) {
        formData.append("coverImage", coverFile.value);
      }
      for (const file of galleryFiles.value) {
        formData.append("gallery", file);
      }

      await request(`/events/${created._id}/images`, {
        method: "POST",
        body: formData,
      });
    }

    await router.push(`/events/${created._id}`);
  } catch (err: any) {
    errorMsg.value =
      err?.data?.details?.join(", ") ||
      err?.data?.error ||
      "No se pudo crear el evento. Verifica haber iniciado sesión como organizador.";
  } finally {
    submitting.value = false;
  }
};

onMounted(fetchCategories);
</script>
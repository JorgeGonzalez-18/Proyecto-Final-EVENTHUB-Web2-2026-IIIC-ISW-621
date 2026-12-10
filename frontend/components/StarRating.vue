<template>
  <div class="inline-flex items-center gap-0.5">
    <button
      v-for="star in 5"
      :key="star"
      type="button"
      :disabled="!interactive"
      @click="interactive && emit('update:modelValue', star)"
      @mouseenter="interactive && (hoverRating = star)"
      @mouseleave="interactive && (hoverRating = 0)"
      class="focus:outline-none transition"
      :class="interactive ? 'cursor-pointer hover:scale-110' : 'cursor-default'"
      :aria-label="`${star} estrellas`"
    >
      <span
        class="text-lg leading-none"
        :class="star <= displayRating ? 'text-amber-400' : 'text-slate-300'"
      >
        ★
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue?: number;
    interactive?: boolean;
  }>(),
  {
    modelValue: 0,
    interactive: false,
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: number): void;
}>();

const hoverRating = ref(0);
const displayRating = computed(() =>
  props.interactive && hoverRating.value > 0
    ? hoverRating.value
    : Math.round(props.modelValue)
);
</script>
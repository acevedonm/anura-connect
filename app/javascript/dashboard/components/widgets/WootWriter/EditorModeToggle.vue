<script setup>
import { computed } from 'vue';
import { REPLY_EDITOR_MODES } from './constants';

const props = defineProps({
  mode: {
    type: String,
    default: REPLY_EDITOR_MODES.REPLY,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  isReplyRestricted: {
    type: Boolean,
    default: false,
  },
});

defineEmits(['reply', 'note']);

const isPrivate = computed(
  () => props.isReplyRestricted || props.mode === REPLY_EDITOR_MODES.NOTE
);
</script>

<template>
  <div class="flex items-center gap-1">
    <button
      type="button"
      class="rounded-full px-2 py-1 hover:bg-n-alpha-2"
      :class="{ 'bg-n-solid-1 shadow-sm': !isPrivate }"
      :disabled="disabled || isReplyRestricted"
      @click="$emit('reply')"
    >
      {{ $t('CONVERSATION.REPLYBOX.REPLY') }}
    </button>
    <button
      type="button"
      class="flex items-center gap-1 rounded-full px-2 py-1 hover:bg-n-alpha-2"
      :class="{ 'bg-n-solid-1 shadow-sm': isPrivate }"
      :disabled="disabled || isReplyRestricted || isPrivate"
      aria-haspopup="dialog"
      @click="$emit('note')"
    >
      <span class="i-lucide-lock-keyhole size-3.5" />
      {{ $t('CONVERSATION.REPLYBOX.PRIVATE_NOTE') }}
    </button>
  </div>
</template>

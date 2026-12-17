<script setup>
import ConversationChannelIcon from 'dashboard/components-next/Conversation/ConversationChannelIcon.vue';

defineProps({
  inbox: {
    type: Object,
    default: () => {},
  },
});
</script>

<template>
  <div :title="inbox.name" class="flex items-center gap-0.5 min-w-0">
    <ConversationChannelIcon :inbox="inbox" class="size-4 shrink-0" />
    <span class="truncate text-label-small text-n-slate-11">
      {{ inbox.name }}
    </span>
  </div>
</template>

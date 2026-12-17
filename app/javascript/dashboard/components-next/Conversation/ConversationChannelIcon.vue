<script setup>
import { computed } from 'vue';
import Icon from 'dashboard/components-next/icon/Icon.vue';
import {
  useChannelBrandIcon,
  useChannelIcon,
} from 'dashboard/components-next/icon/provider';
import { getInboxIconByType } from 'dashboard/helper/inbox';

const props = defineProps({
  inbox: { type: Object, required: true },
  filled: { type: Boolean, default: false },
});

const channel = computed(() => ({
  channel_type: props.inbox.channel_type ?? props.inbox.channelType,
  medium: props.inbox.medium,
  provider: props.inbox.provider,
  voice_enabled: props.inbox.voice_enabled ?? props.inbox.voiceEnabled,
}));

const channelIcon = useChannelIcon(channel);
const brandIcon = useChannelBrandIcon(channel);

const icon = computed(() => {
  const {
    channel_type: type,
    medium,
    voice_enabled: voiceEnabled,
  } = channel.value;
  switch (channelIcon.value) {
    case 'i-woot-whatsapp':
    case 'i-woot-instagram':
      return brandIcon.value;
    case 'i-woot-messenger':
      return 'i-ri-messenger-fill text-[#0099ff] dark:text-[#52b8ff]';
    case 'i-woot-whatsapp-voice':
      return 'i-woot-whatsapp-voice text-[#128c49] dark:text-[#25d366]';
    default:
      return props.filled
        ? getInboxIconByType(type, medium, 'fill', voiceEnabled)
        : channelIcon.value;
  }
});
</script>

<template>
  <span class="inline-flex text-n-slate-11">
    <Icon :icon="icon" class="size-full" />
  </span>
</template>

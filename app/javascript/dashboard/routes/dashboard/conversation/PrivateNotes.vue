<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import { useDebounceFn, useWindowSize } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import MessageApi from 'dashboard/api/inbox/message';
import AccordionItem from 'dashboard/components/Accordion/AccordionItem.vue';
import Button from 'dashboard/components-next/button/Button.vue';
import { useStore } from 'dashboard/composables/store';
import { useAbortableRequest } from 'dashboard/composables/useAbortableRequest';
import { useUISettings } from 'dashboard/composables/useUISettings';
import wootConstants from 'dashboard/constants/globals';
import types from 'dashboard/store/mutation-types';
import { useExactTimestamp } from 'shared/composables/useExactTimestamp';
import { BUS_EVENTS } from 'shared/constants/busEvents';
import { emitter } from 'shared/helpers/mitt';

const props = defineProps({
  conversationId: { type: Number, required: true },
});

const OPEN_KEY = 'is_private_notes_open';
const SEARCH_DELAY = 300;
const { t } = useI18n();
const store = useStore();
const exactTimestamp = useExactTimestamp();
const { width } = useWindowSize();
const { isContactSidebarItemOpen, toggleSidebarUIState, updateUISettings } =
  useUISettings();
const isOpen = computed(() => isContactSidebarItemOpen(OPEN_KEY));
const { run, abort, isPending } = useAbortableRequest();
const query = ref('');
const search = ref('');
watch(
  query,
  useDebounceFn(value => {
    search.value = value.trim();
  }, SEARCH_DELAY)
);
const notes = ref([]);
const total = ref(null);
const hasMore = ref(false);
const retry = ref(null);
const jumping = ref(false);
const title = computed(() => {
  const label = t('CONVERSATION.REPLYBOX.PRIVATE_NOTE');
  return isOpen.value && total.value !== null
    ? `${label} (${total.value})`
    : label;
});

async function loadNotes(before) {
  retry.value = null;
  if (!before) {
    notes.value = [];
    total.value = null;
    hasMore.value = false;
  }
  try {
    const result = await run(signal =>
      MessageApi.getPrivateNotes(props.conversationId, {
        q: search.value || undefined,
        before,
        signal,
      })
    );
    if (!result) return;
    const { data } = result;
    notes.value.push(...data.notes);
    hasMore.value = data.has_more;
    if (!before) total.value = data.total;
  } catch {
    retry.value = () => loadNotes(before);
  }
}

watch(
  [isOpen, search],
  ([open]) => {
    if (open) loadNotes();
    else abort();
  },
  { immediate: true }
);

const unsubscribe = store.subscribe(({ type, payload }) => {
  if (
    isOpen.value &&
    type === types.ADD_MESSAGE &&
    payload.private &&
    payload.conversation_id === props.conversationId &&
    Number.isInteger(payload.id)
  ) {
    loadNotes();
  }
});
onUnmounted(unsubscribe);

async function jumpToNote(messageId) {
  const { conversationId } = props;
  const chat = store.getters.getSelectedChat;
  if (chat.id !== conversationId || jumping.value) return;
  retry.value = null;
  jumping.value = true;
  try {
    if (!chat.messages.some(message => message.id === messageId)) {
      await store.dispatch('fetchPreviousMessages', {
        conversationId,
        after: messageId,
        before: chat.messages[0]?.id ?? messageId + 1,
      });
    }
    if (store.getters.getSelectedChat.id === conversationId) {
      if (width.value < wootConstants.SMALL_SCREEN_BREAKPOINT) {
        updateUISettings({ is_contact_sidebar_open: false });
      }
      emitter.emit(BUS_EVENTS.SCROLL_TO_MESSAGE, { messageId });
    }
  } catch {
    retry.value = () => jumpToNote(messageId);
  } finally {
    jumping.value = false;
  }
}

function addNote() {
  emitter.emit(BUS_EVENTS.OPEN_PRIVATE_NOTE, props.conversationId);
}
</script>

<template>
  <AccordionItem
    :title="title"
    :is-open="isOpen"
    compact
    @toggle="toggleSidebarUIState(OPEN_KEY)"
  >
    <div class="flex flex-col gap-2 p-2">
      <Button
        sm
        faded
        color="amber"
        icon="i-lucide-lock-keyhole"
        :label="t('CONVERSATION.REPLYBOX.CREATE')"
        @click="addNote"
      />
      <input
        v-model="query"
        type="search"
        maxlength="200"
        :placeholder="t('CONVERSATION.SEARCH.TITLE')"
        :aria-label="t('CONVERSATION.SEARCH.TITLE')"
        class="w-full !mb-0 !text-sm"
      />
      <div class="flex max-h-96 flex-col gap-2 overflow-y-auto">
        <button
          v-for="note in notes"
          :key="note.id"
          type="button"
          :disabled="jumping"
          class="flex min-w-0 shrink-0 flex-col gap-1 rounded-lg bg-n-solid-amber p-3 text-start text-n-slate-12 hover:ring-1 hover:ring-inset hover:ring-n-amber-8"
          @click="jumpToNote(note.id)"
        >
          <span class="flex items-center gap-1 text-xs font-medium">
            <span class="i-lucide-lock-keyhole size-3 shrink-0" />
            {{ note.author || t('CONVERSATION.REPLYBOX.PRIVATE_NOTE') }}
          </span>
          <span class="line-clamp-4 whitespace-pre-wrap break-words text-sm">
            {{
              note.content || t('CONVERSATION_SIDEBAR.ACCORDION.SHARED_FILES')
            }}
          </span>
          <time class="text-xs text-n-slate-11">{{
            exactTimestamp(note.created_at)
          }}</time>
        </button>
      </div>
      <p
        v-if="isPending || jumping"
        role="status"
        class="m-0 p-2 text-center text-xs text-n-slate-11"
      >
        {{ t('SEARCH.LOADING_DATA') }}
      </p>
      <Button
        v-else-if="retry"
        sm
        ghost
        :label="t('CONVERSATION.TRY_AGAIN')"
        @click="retry()"
      />
      <Button
        v-else-if="hasMore"
        sm
        ghost
        :label="t('SEARCH.LOAD_MORE')"
        @click="loadNotes(notes.at(-1).id)"
      />
      <p
        v-else-if="!notes.length"
        class="m-0 p-2 text-center text-xs text-n-slate-11"
      >
        {{ t('CONVERSATION.SEARCH.NO_MATCHING_RESULTS') }}
      </p>
    </div>
  </AccordionItem>
</template>

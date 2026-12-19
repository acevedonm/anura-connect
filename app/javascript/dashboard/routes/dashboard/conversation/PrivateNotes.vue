<script setup>
import { computed, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useDebounceFn, useWindowSize } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import MessageApi from 'dashboard/api/inbox/message';
import AccordionItem from 'dashboard/components/Accordion/AccordionItem.vue';
import Button from 'dashboard/components-next/button/Button.vue';
import Dialog from 'dashboard/components-next/dialog/Dialog.vue';
import Editor from 'dashboard/components-next/Editor/Editor.vue';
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
const dialog = useTemplateRef('dialog');
const selectedNote = ref(null);
const draft = ref('');
const originalContent = ref(null);
const deleting = ref(false);
const pending = ref(false);
const error = ref('');
const canConfirm = computed(
  () =>
    deleting.value ||
    (originalContent.value !== null &&
      !!draft.value.trim() &&
      draft.value !== originalContent.value)
);
const title = computed(() => {
  const label = t('CONVERSATION.REPLYBOX.PRIVATE_NOTE');
  return isOpen.value && total.value !== null
    ? `${label} (${total.value})`
    : label;
});

async function loadNotes(before, preserveLoaded = false) {
  retry.value = null;
  const loadedCount = preserveLoaded ? notes.value.length : 0;
  if (!before && !preserveLoaded) {
    notes.value = [];
    total.value = null;
    hasMore.value = false;
  }
  try {
    const result = await run(async signal => {
      const loadedNotes = [];
      let firstPageTotal;
      const fetchPage = async cursor => {
        const { data } = await MessageApi.getPrivateNotes(
          props.conversationId,
          {
            q: search.value || undefined,
            before: cursor,
            signal,
          }
        );
        if (signal.aborted) return undefined;
        if (!cursor) firstPageTotal = data.total;
        loadedNotes.push(...data.notes);
        const nextCursor = data.notes.at(-1)?.id;
        if (data.has_more && nextCursor && loadedNotes.length < loadedCount) {
          return fetchPage(nextCursor);
        }
        return {
          notes: loadedNotes,
          hasMore: data.has_more,
          total: firstPageTotal,
        };
      };
      return fetchPage(before);
    });
    if (!result) return;
    if (before) notes.value.push(...result.notes);
    else notes.value = result.notes;
    hasMore.value = result.hasMore;
    if (!before) total.value = result.total;
  } catch {
    retry.value = () => loadNotes(before, preserveLoaded);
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
    loadNotes(undefined, true);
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

async function loadNoteContent() {
  pending.value = true;
  error.value = '';
  try {
    const { data } = await MessageApi.getPrivateNote(
      props.conversationId,
      selectedNote.value.id
    );
    originalContent.value = data.content;
    draft.value = data.content;
  } catch {
    error.value = t('CONVERSATION.PRIVATE_NOTE_ACTIONS.LOAD_ERROR');
  } finally {
    pending.value = false;
  }
}

function openDialog(note, action) {
  selectedNote.value = note;
  deleting.value = action === 'delete';
  draft.value = '';
  originalContent.value = null;
  error.value = '';
  dialog.value.open();
  if (!deleting.value) loadNoteContent();
}

async function confirm() {
  if (pending.value || !canConfirm.value) return;
  pending.value = true;
  error.value = '';
  const { conversationId } = props;
  const messageId = selectedNote.value.id;
  try {
    if (deleting.value) {
      await store.dispatch('deleteMessage', { conversationId, messageId });
    } else {
      const { data } = await MessageApi.updatePrivateNote(
        conversationId,
        messageId,
        draft.value
      );
      store.dispatch('updateMessage', data);
    }
    dialog.value?.close();
  } catch {
    error.value = t(
      deleting.value
        ? 'CONVERSATION.PRIVATE_NOTE_ACTIONS.DELETE_ERROR'
        : 'CONVERSATION.PRIVATE_NOTE_ACTIONS.UPDATE_ERROR'
    );
  } finally {
    pending.value = false;
  }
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
        <div
          v-for="note in notes"
          :key="note.id"
          class="flex min-w-0 shrink-0 flex-col rounded-lg bg-n-solid-amber p-3 text-n-slate-12"
        >
          <div class="flex items-center justify-between gap-1">
            <span class="flex min-w-0 items-center gap-1 text-xs font-medium">
              <span class="i-lucide-lock-keyhole size-3 shrink-0" />
              {{ note.author || t('CONVERSATION.REPLYBOX.PRIVATE_NOTE') }}
            </span>
            <div class="flex shrink-0">
              <Button
                v-if="note.editable"
                ghost
                slate
                sm
                icon="i-lucide-pencil"
                :aria-label="t('CONVERSATION.PRIVATE_NOTE_ACTIONS.EDIT')"
                @click="openDialog(note, 'edit')"
              />
              <Button
                ghost
                ruby
                sm
                icon="i-lucide-trash"
                :aria-label="t('CONVERSATION.PRIVATE_NOTE_ACTIONS.DELETE')"
                @click="openDialog(note, 'delete')"
              />
            </div>
          </div>
          <button
            type="button"
            :disabled="jumping"
            class="flex min-w-0 flex-col gap-1 text-start hover:ring-1 hover:ring-inset hover:ring-n-amber-8"
            @click="jumpToNote(note.id)"
          >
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
  <Dialog
    ref="dialog"
    :type="deleting ? 'alert' : 'edit'"
    :title="
      t(`CONVERSATION.PRIVATE_NOTE_ACTIONS.${deleting ? 'DELETE' : 'EDIT'}`)
    "
    :description="
      deleting ? t('CONVERSATION.PRIVATE_NOTE_ACTIONS.DELETE_CONFIRM') : ''
    "
    :confirm-button-label="
      t(`CONVERSATION.PRIVATE_NOTE_ACTIONS.${deleting ? 'DELETE' : 'SAVE'}`)
    "
    :disable-confirm-button="!canConfirm"
    :is-loading="pending"
    :disable-close="pending"
    overflow-y-auto
    @confirm="confirm"
  >
    <p
      v-if="deleting"
      class="line-clamp-4 whitespace-pre-wrap break-words text-sm text-n-slate-11"
    >
      {{ selectedNote.content }}
    </p>
    <div
      v-else-if="originalContent !== null"
      @keydown.ctrl.enter.stop.prevent="confirm"
      @keydown.meta.enter.stop.prevent="confirm"
    >
      <Editor
        v-model="draft"
        focus-on-mount
        :disabled="pending"
        :show-character-count="false"
        :placeholder="t('CONTACTS_LAYOUT.SIDEBAR.NOTES.PLACEHOLDER')"
      />
    </div>
    <p v-if="error" role="alert" class="text-sm text-n-ruby-11">{{ error }}</p>
    <Button
      v-if="error && !deleting && originalContent === null"
      sm
      ghost
      type="button"
      :label="t('CONVERSATION.TRY_AGAIN')"
      @click="loadNoteContent"
    />
  </Dialog>
</template>

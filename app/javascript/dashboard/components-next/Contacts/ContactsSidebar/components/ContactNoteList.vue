<script setup>
import { computed, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMapGetter, useStore } from 'dashboard/composables/store';
import Dialog from 'dashboard/components-next/dialog/Dialog.vue';
import Editor from 'dashboard/components-next/Editor/Editor.vue';
import ContactNoteItem from './ContactNoteItem.vue';

const props = defineProps({
  contactId: { type: [String, Number], required: true },
  notes: { type: Array, required: true },
  collapsible: { type: Boolean, default: false },
});

const { t } = useI18n();
const store = useStore();
const currentUser = useMapGetter('getCurrentUser');
const dialog = useTemplateRef('dialog');
const selectedNote = ref(null);
const draft = ref('');
const deleting = ref(false);
const pending = ref(false);
const error = ref('');

const canConfirm = computed(
  () =>
    deleting.value ||
    (!!draft.value.trim() && draft.value !== selectedNote.value?.content)
);

const writtenBy = note => {
  if (note.user?.id === currentUser.value.id) {
    return t('CONTACTS_LAYOUT.SIDEBAR.NOTES.YOU');
  }
  return note.user?.name || t('CONVERSATION.BOT');
};

const openDialog = (note, action) => {
  selectedNote.value = note;
  draft.value = note.content;
  deleting.value = action === 'delete';
  error.value = '';
  dialog.value.open();
};

const confirm = async () => {
  if (pending.value || !canConfirm.value) return;
  pending.value = true;
  error.value = '';
  const { contactId } = props;
  const noteId = selectedNote.value.id;
  try {
    if (deleting.value) {
      await store.dispatch('contactNotes/delete', { contactId, noteId });
    } else {
      await store.dispatch('contactNotes/update', {
        contactId,
        noteId,
        content: draft.value,
      });
    }
    dialog.value?.close();
  } catch {
    error.value = deleting.value
      ? t('CONTACTS_LAYOUT.SIDEBAR.NOTES.DELETE_ERROR')
      : t('CONTACTS_LAYOUT.SIDEBAR.NOTES.UPDATE_ERROR');
  } finally {
    pending.value = false;
  }
};
</script>

<template>
  <ContactNoteItem
    v-for="note in notes"
    :key="note.id"
    :class="collapsible ? 'px-4 py-4 last-of-type:border-b-0' : 'mx-6 py-4'"
    :note="note"
    :written-by="writtenBy(note)"
    :collapsible="collapsible"
    show-actions
    @edit="openDialog(note, 'edit')"
    @delete="openDialog(note, 'delete')"
  />
  <Dialog
    ref="dialog"
    :type="deleting ? 'alert' : 'edit'"
    :title="
      deleting
        ? t('CONTACTS_LAYOUT.SIDEBAR.NOTES.DELETE')
        : t('CONTACTS_LAYOUT.SIDEBAR.NOTES.EDIT')
    "
    :description="
      deleting ? t('CONTACTS_LAYOUT.SIDEBAR.NOTES.DELETE_CONFIRM') : ''
    "
    :confirm-button-label="
      deleting
        ? t('CONTACTS_LAYOUT.SIDEBAR.NOTES.DELETE')
        : t('CONTACTS_LAYOUT.SIDEBAR.NOTES.SAVE')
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
      v-else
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
  </Dialog>
</template>

<script setup>
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMapGetter, useStore } from 'dashboard/composables/store';
import { useAlert } from 'dashboard/composables';
import {
  DuplicateContactException,
  ExceptionWithMessage,
} from 'shared/helpers/CustomErrors';
import Dialog from 'dashboard/components-next/dialog/Dialog.vue';
import Button from 'dashboard/components-next/button/Button.vue';
import TagMultiSelectComboBox from 'dashboard/components-next/combobox/TagMultiSelectComboBox.vue';
import TextArea from 'dashboard/components-next/textarea/TextArea.vue';
import ContactsForm from './ContactsForm.vue';

const { t } = useI18n();
const store = useStore();

const dialogRef = ref(null);
const contactsFormRef = ref(null);
const contact = ref(null);
const selectedLabels = ref([]);
const note = ref('');
const isSaving = ref(false);

const labels = useMapGetter('labels/getLabels');
const labelOptions = computed(() =>
  labels.value.map(({ title }) => ({ label: title, value: title }))
);

const resetDraft = () => {
  contact.value = null;
  selectedLabels.value = [];
  note.value = '';
};

const creationError = error => {
  if (error instanceof DuplicateContactException) {
    if (error.data?.includes('email')) {
      return t(
        'CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.EMAIL_ADDRESS_DUPLICATE'
      );
    }
    if (error.data?.includes('phone_number')) {
      return t(
        'CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.PHONE_NUMBER_DUPLICATE'
      );
    }
  }
  if (error instanceof ExceptionWithMessage) return error.data;
  return t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.ERROR_MESSAGE');
};

const saveDetails = async contactId => {
  const content = note.value.trim();
  const [labelResult, noteResult] = await Promise.allSettled([
    selectedLabels.value.length
      ? store.dispatch('contactLabels/update', {
          contactId,
          labels: selectedLabels.value,
        })
      : undefined,
    content
      ? store.dispatch('contactNotes/create', { contactId, content })
      : undefined,
  ]);

  if (labelResult.status === 'rejected') {
    return noteResult.status === 'rejected'
      ? t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.DETAILS_ERROR')
      : t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.LABELS_ERROR');
  }
  return noteResult.status === 'rejected'
    ? t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.NOTE_ERROR')
    : t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.SUCCESS_MESSAGE');
};

const handleDialogConfirm = async () => {
  if (!contact.value || contactsFormRef.value.isFormInvalid || isSaving.value)
    return;

  isSaving.value = true;
  try {
    const { id } = await store.dispatch('contacts/create', contact.value);
    const message = await saveDetails(id);
    dialogRef.value?.close();
    useAlert(message);
  } catch (error) {
    useAlert(creationError(error));
  } finally {
    isSaving.value = false;
  }
};

defineExpose({ dialogRef });
</script>

<template>
  <Dialog
    ref="dialogRef"
    width="3xl"
    overflow-y-auto
    :disable-close="isSaving"
    @close="resetDraft"
    @confirm="handleDialogConfirm"
  >
    <ContactsForm
      ref="contactsFormRef"
      is-new-contact
      :inert="isSaving"
      @update="contact = $event"
    >
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TagMultiSelectComboBox
          v-model="selectedLabels"
          :options="labelOptions"
          :placeholder="t('CONTACT_PANEL.LABELS.LABEL_SELECT.TITLE')"
          :search-placeholder="
            t('CONTACT_PANEL.LABELS.LABEL_SELECT.PLACEHOLDER')
          "
          :empty-state="t('CONTACT_PANEL.LABELS.LABEL_SELECT.NO_RESULT')"
          @keydown.enter.prevent
        />
        <TextArea
          v-model="note"
          :placeholder="t('CONTACTS_LAYOUT.SIDEBAR.NOTES.PLACEHOLDER')"
          auto-height
        />
      </div>
    </ContactsForm>
    <template #footer>
      <div class="flex items-center justify-between w-full gap-3">
        <Button
          :label="t('DIALOG.BUTTONS.CANCEL')"
          variant="link"
          type="reset"
          :disabled="isSaving"
          class="h-10 hover:!no-underline hover:text-n-brand"
          @click="dialogRef.close()"
        />
        <Button
          type="submit"
          :label="
            t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.SAVE_CONTACT')
          "
          color="blue"
          :disabled="contactsFormRef?.isFormInvalid"
          :is-loading="isSaving"
        />
      </div>
    </template>
  </Dialog>
</template>

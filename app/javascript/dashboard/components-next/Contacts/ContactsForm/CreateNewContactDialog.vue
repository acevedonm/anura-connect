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
const createdContactId = ref(null);
const selectedLabels = ref([]);
const note = ref('');
const isSaving = ref(false);
const labelsSaved = ref(false);
const noteSaved = ref(false);
const detailsError = ref('');
const creationErrorMessage = ref('');

const labels = useMapGetter('labels/getLabels');
const labelOptions = computed(() =>
  labels.value.map(({ title }) => ({ label: title, value: title }))
);
const isContactCreated = computed(() => createdContactId.value !== null);

const resetDraft = () => {
  contact.value = null;
  createdContactId.value = null;
  selectedLabels.value = [];
  note.value = '';
  labelsSaved.value = false;
  noteSaved.value = false;
  detailsError.value = '';
  creationErrorMessage.value = '';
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
    !labelsSaved.value && selectedLabels.value.length
      ? store.dispatch('contactLabels/update', {
          contactId,
          labels: selectedLabels.value,
        })
      : undefined,
    !noteSaved.value && content
      ? store.dispatch('contactNotes/create', { contactId, content })
      : undefined,
  ]);

  if (labelResult.status === 'fulfilled') {
    labelsSaved.value = true;
  }
  if (noteResult.status === 'fulfilled') {
    noteSaved.value = true;
  }

  const labelsFailed = labelResult.status === 'rejected';
  const noteFailed = noteResult.status === 'rejected';
  if (labelsFailed && noteFailed) {
    return t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.DETAILS_ERROR');
  }
  if (labelsFailed) {
    return t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.LABELS_ERROR');
  }
  if (noteFailed) {
    return t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.NOTE_ERROR');
  }
  return '';
};

const handleDialogConfirm = async () => {
  if (!contact.value || contactsFormRef.value?.isFormInvalid || isSaving.value)
    return;

  isSaving.value = true;
  detailsError.value = '';
  creationErrorMessage.value = '';
  try {
    if (!isContactCreated.value) {
      const { id } = await store.dispatch('contacts/create', contact.value);
      createdContactId.value = id;
    }

    detailsError.value = await saveDetails(createdContactId.value);
    if (detailsError.value) return;

    dialogRef.value?.close();
    useAlert(
      t('CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.SUCCESS_MESSAGE')
    );
  } catch (error) {
    creationErrorMessage.value = creationError(error);
    useAlert(creationErrorMessage.value);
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
      :inert="isSaving ? '' : null"
      :disable-contact-fields="isContactCreated"
      @update="contact = $event"
    >
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div :inert="isSaving || labelsSaved ? '' : null">
          <TagMultiSelectComboBox
            v-model="selectedLabels"
            :options="labelOptions"
            :disabled="isSaving || labelsSaved"
            :placeholder="t('CONTACT_PANEL.LABELS.LABEL_SELECT.TITLE')"
            :search-placeholder="
              t('CONTACT_PANEL.LABELS.LABEL_SELECT.PLACEHOLDER')
            "
            :empty-state="t('CONTACT_PANEL.LABELS.LABEL_SELECT.NO_RESULT')"
            @keydown.enter.prevent
          />
        </div>
        <TextArea
          v-model="note"
          :placeholder="t('CONTACTS_LAYOUT.SIDEBAR.NOTES.PLACEHOLDER')"
          :disabled="isSaving || noteSaved"
          auto-height
        />
      </div>
    </ContactsForm>
    <p
      v-if="creationErrorMessage || detailsError"
      role="alert"
      class="mb-0 text-sm text-n-ruby-11"
    >
      {{ detailsError || creationErrorMessage }}
    </p>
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
          :disabled="
            (!isContactCreated && contactsFormRef?.isFormInvalid) || isSaving
          "
          :is-loading="isSaving"
        />
      </div>
    </template>
  </Dialog>
</template>

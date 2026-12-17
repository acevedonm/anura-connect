import { mount, flushPromises } from '@vue/test-utils';
import { ref } from 'vue';
import ContactNoteList from '../ContactNoteList.vue';

const dispatch = vi.fn();
vi.mock('dashboard/composables/store', () => ({
  useStore: () => ({ dispatch }),
  useMapGetter: () => ref({ id: 1 }),
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }));
vi.mock('shared/composables/useMessageFormatter', () => ({
  useMessageFormatter: () => ({ formatMessage: text => text }),
}));
vi.mock('shared/composables/useExactTimestamp', () => ({
  useExactTimestamp: () => () => '',
}));
vi.mock('dashboard/components-next/Editor/Editor.vue', () => ({
  default: {
    props: ['modelValue'],
    template: `<textarea :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" />`,
  },
}));

const mountList = collapsible => {
  const wrapper = mount(ContactNoteList, {
    props: {
      collapsible,
      notes: [
        {
          id: 9,
          contactId: 42,
          content: 'Original',
          user: { id: 1 },
          createdAt: 123,
        },
      ],
    },
    global: {
      stubs: {
        OnClickOutside: { template: '<div><slot /></div>' },
        Avatar: true,
        Icon: true,
        TeleportWithDirection: { template: '<div><slot /></div>' },
      },
      directives: { dompurifyHtml: {} },
    },
  });
  const dialog = wrapper.get('dialog').element;
  dialog.showModal = vi.fn();
  dialog.close = vi.fn();
  return wrapper;
};

describe('contact note actions', () => {
  it.each([false, true])(
    'edits the saved contact note (collapsible %s)',
    async collapsible => {
      const wrapper = mountList(collapsible);
      await wrapper.get('[aria-label$=".EDIT"]').trigger('click');
      const input = wrapper.get('textarea');
      expect(input.element.value).toBe('Original');
      const submit = wrapper.get('[type="submit"]');
      expect(submit.element.disabled).toBe(true);
      await input.setValue('   ');
      expect(submit.element.disabled).toBe(true);
      await input.setValue('Revised');
      expect(submit.element.disabled).toBe(false);
      await wrapper.get('form').trigger('submit');
      await flushPromises();
      expect(dispatch).toHaveBeenCalledWith('contactNotes/update', {
        contactId: 42,
        noteId: 9,
        content: 'Revised',
      });
      expect(wrapper.find('textarea').exists()).toBe(false);
    }
  );

  it('keeps the draft after a failed edit and discards it on cancel', async () => {
    dispatch.mockRejectedValueOnce(new Error('Failed'));
    const wrapper = mountList(false);
    await wrapper.get('[aria-label$=".EDIT"]').trigger('click');
    await wrapper.get('textarea').setValue('Draft');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('UPDATE_ERROR');
    expect(wrapper.get('textarea').element.value).toBe('Draft');
    await wrapper.get('form button[type="button"]').trigger('click');
    await wrapper.get('[aria-label$=".EDIT"]').trigger('click');
    expect(wrapper.get('textarea').element.value).toBe('Original');
  });

  it('shows an error and allows retrying a failed deletion', async () => {
    dispatch.mockRejectedValueOnce(new Error('Failed'));
    const wrapper = mountList(false);
    await wrapper.get('[aria-label$=".DELETE"]').trigger('click');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('DELETE_ERROR');
    expect(wrapper.get('[type="submit"]').element.disabled).toBe(false);
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('only deletes after confirmation', async () => {
    const wrapper = mountList(true);
    await wrapper.get('[aria-label$=".DELETE"]').trigger('click');
    expect(wrapper.get('form').text()).toContain('Original');
    await wrapper.get('form button[type="button"]').trigger('click');
    expect(dispatch).not.toHaveBeenCalled();
    await wrapper.get('[aria-label$=".DELETE"]').trigger('click');
    await wrapper.get('form').trigger('submit');
    expect(dispatch).toHaveBeenCalledWith('contactNotes/delete', {
      contactId: 42,
      noteId: 9,
    });
  });
});

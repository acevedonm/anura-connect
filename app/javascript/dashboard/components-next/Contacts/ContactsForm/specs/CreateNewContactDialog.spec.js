import { flushPromises, mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import { useAlert } from 'dashboard/composables';
import { DuplicateContactException } from 'shared/helpers/CustomErrors';
import CreateNewContactDialog from '../CreateNewContactDialog.vue';

vi.mock('dashboard/composables', () => ({ useAlert: vi.fn() }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }));

describe('CreateNewContactDialog', () => {
  let wrapper;
  let dispatch;
  let dialog;
  let form;
  const close = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    const store = createStore({
      getters: {
        'labels/getLabels': () => [{ title: 'vip' }, { title: 'sales' }],
      },
    });
    dispatch = vi.spyOn(store, 'dispatch').mockResolvedValue({ id: 42 });
    wrapper = mount(CreateNewContactDialog, {
      global: {
        plugins: [store],
        stubs: {
          OnClickOutside: { template: '<div><slot /></div>' },
          Dialog: {
            name: 'Dialog',
            template: '<div><slot /></div>',
            methods: { close },
          },
          ContactsForm: {
            name: 'ContactsForm',
            template: '<div><slot /></div>',
          },
        },
      },
    });
    dialog = wrapper.getComponent({ name: 'Dialog' });
    form = wrapper.getComponent({ name: 'ContactsForm' });
    form.vm.$emit('update', { name: 'Ana' });
  });

  afterEach(() => wrapper.unmount());

  const submit = async () => {
    dialog.vm.$emit('confirm');
    await flushPromises();
  };

  const fillDetails = async () => {
    const [vip, sales] = wrapper.findAll('[role="option"]');
    await vip.trigger('click');
    await sales.trigger('click');
    await wrapper.get('textarea').setValue('  Call tomorrow  ');
  };

  it('saves the selected titles and trimmed note against the new contact once', async () => {
    await fillDetails();
    dialog.vm.$emit('confirm');
    await submit();
    expect(dispatch.mock.calls).toEqual([
      ['contacts/create', { name: 'Ana' }],
      ['contactLabels/update', { contactId: 42, labels: ['vip', 'sales'] }],
      ['contactNotes/create', { contactId: 42, content: 'Call tomorrow' }],
    ]);
    expect(close).toHaveBeenCalledOnce();
    expect(useAlert).toHaveBeenCalledWith(
      expect.stringMatching(/SUCCESS_MESSAGE$/)
    );
  });

  it('discards cancelled details and skips blank notes', async () => {
    await fillDetails();
    dialog.vm.$emit('close');
    form.vm.$emit('update', { name: 'Leo' });
    await wrapper.get('textarea').setValue('  ');
    await submit();
    expect(dispatch.mock.calls).toEqual([['contacts/create', { name: 'Leo' }]]);
  });

  it('saves just the remaining label after a selection is removed', async () => {
    await fillDetails();
    await wrapper.get('[role="option"]').trigger('click');
    await wrapper.get('textarea').setValue('');
    await submit();
    expect(dispatch.mock.calls).toEqual([
      ['contacts/create', { name: 'Ana' }],
      ['contactLabels/update', { contactId: 42, labels: ['sales'] }],
    ]);
  });

  it('saves a standalone note without updating labels', async () => {
    await wrapper.get('textarea').setValue('Follow up');
    await submit();
    expect(dispatch.mock.calls).toEqual([
      ['contacts/create', { name: 'Ana' }],
      ['contactNotes/create', { contactId: 42, content: 'Follow up' }],
    ]);
  });

  it('keeps the draft on a duplicate without sending details', async () => {
    await fillDetails();
    dispatch.mockRejectedValueOnce(new DuplicateContactException(['email']));
    await submit();
    expect(dispatch).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(wrapper.get('textarea').element.value.trim()).toBe('Call tomorrow');
    expect(useAlert).toHaveBeenCalledWith(
      expect.stringMatching(/EMAIL_ADDRESS_DUPLICATE$/)
    );
  });

  it.each([
    [true, false, 'LABELS_ERROR'],
    [false, true, 'NOTE_ERROR'],
    [true, true, 'DETAILS_ERROR'],
  ])(
    'reports failures for labels=%s and note=%s',
    async (labelsFail, noteFails, message) => {
      await fillDetails();
      dispatch.mockImplementation(async action => {
        if (action === 'contacts/create') return { id: 42 };
        if (action === 'contactLabels/update' ? labelsFail : noteFails)
          throw new Error();
        return undefined;
      });
      await submit();
      expect(dispatch).toHaveBeenCalledTimes(3);
      expect(close).toHaveBeenCalledOnce();
      expect(useAlert).toHaveBeenCalledWith(
        `CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.${message}`
      );
    }
  );
});

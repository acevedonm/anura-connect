import { flushPromises, mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import { useAlert } from 'dashboard/composables';
import { DuplicateContactException } from 'shared/helpers/CustomErrors';
import CreateNewContactDialog from '../CreateNewContactDialog.vue';
import ContactsForm from '../ContactsForm.vue';

vi.mock('dashboard/composables', () => ({ useAlert: vi.fn() }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }));
vi.mock('dashboard/composables/useAccount', () => ({
  useAccount: () => ({
    currentAccount: { value: null },
    isCloudFeatureEnabled: vi.fn(),
  }),
}));

describe('ContactsForm partial save state', () => {
  it('locks contact fields without locking the detail slot', async () => {
    const form = mount(ContactsForm, {
      props: { isNewContact: true },
      slots: { default: '<textarea data-test="detail"></textarea>' },
      global: {
        stubs: ['Input', 'ComboBox', 'PhoneNumberInput', 'CompanySelector'],
      },
    });

    expect(form.findAll('[inert]')).toHaveLength(0);
    await form.setProps({ disableContactFields: true });
    expect(form.findAll('[inert]')).toHaveLength(2);
    expect(
      form.get('[data-test="detail"]').element.closest('[inert]')
    ).toBeNull();
    form.unmount();
  });
});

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
            setup() {
              return { isFormInvalid: false };
            },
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
    'keeps the failed details and retries only failed writes for labels=%s and note=%s',
    async (labelsFail, noteFails, message) => {
      await fillDetails();
      const attempts = new Map();
      dispatch.mockImplementation(async action => {
        if (action === 'contacts/create') return { id: 42 };
        const shouldFail =
          action === 'contactLabels/update' ? labelsFail : noteFails;
        const attempt = attempts.get(action) || 0;
        attempts.set(action, attempt + 1);
        if (shouldFail && attempt === 0) throw new Error();
        return undefined;
      });

      await submit();
      expect(close).not.toHaveBeenCalled();
      expect(wrapper.get('[role="alert"]').text()).toBe(
        `CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.${message}`
      );
      expect(wrapper.get('textarea').element.value.trim()).toBe(
        'Call tomorrow'
      );

      await submit();

      expect(
        dispatch.mock.calls.filter(([action]) => action === 'contacts/create')
      ).toHaveLength(1);
      const labelCalls = dispatch.mock.calls.filter(
        ([action]) => action === 'contactLabels/update'
      );
      expect(labelCalls.map(([, params]) => params)).toEqual(
        Array(labelsFail ? 2 : 1).fill({
          contactId: 42,
          labels: ['vip', 'sales'],
        })
      );
      const noteCalls = dispatch.mock.calls.filter(
        ([action]) => action === 'contactNotes/create'
      );
      expect(noteCalls.map(([, params]) => params)).toEqual(
        Array(noteFails ? 2 : 1).fill({
          contactId: 42,
          content: 'Call tomorrow',
        })
      );
      expect(close).toHaveBeenCalledOnce();
      expect(useAlert).toHaveBeenCalledWith(
        'CONTACTS_LAYOUT.HEADER.ACTIONS.CONTACT_CREATION.SUCCESS_MESSAGE'
      );
    }
  );

  it('only allows editing the failed note after labels were saved', async () => {
    await fillDetails();
    dispatch.mockImplementation(async action => {
      if (action === 'contacts/create') return { id: 42 };
      if (action === 'contactNotes/create') throw new Error();
      return undefined;
    });
    await submit();

    const labelSelector = wrapper.getComponent({
      name: 'TagMultiSelectComboBox',
    });
    expect(labelSelector.props('disabled')).toBe(true);
    expect(labelSelector.element.closest('[inert]')).not.toBeNull();
    expect(wrapper.get('textarea').element.disabled).toBe(false);
    expect(form.attributes('inert')).toBeUndefined();
    expect(form.attributes('disable-contact-fields')).toBe('true');

    await wrapper.get('textarea').setValue('Updated note');
    dispatch.mockResolvedValue(undefined);
    await submit();
    expect(dispatch.mock.calls.at(-1)).toEqual([
      'contactNotes/create',
      { contactId: 42, content: 'Updated note' },
    ]);
    expect(
      dispatch.mock.calls.filter(
        ([action]) => action === 'contactLabels/update'
      )
    ).toHaveLength(1);
  });

  it('only allows editing failed labels after the note was saved', async () => {
    await fillDetails();
    dispatch.mockImplementation(async action => {
      if (action === 'contacts/create') return { id: 42 };
      if (action === 'contactLabels/update') throw new Error();
      return undefined;
    });
    await submit();

    const labelSelector = wrapper.getComponent({
      name: 'TagMultiSelectComboBox',
    });
    expect(labelSelector.props('disabled')).toBe(false);
    expect(labelSelector.element.closest('[inert]')).toBeNull();
    expect(wrapper.get('textarea').element.disabled).toBe(true);
    await wrapper.get('[role="option"]').trigger('click');
    dispatch.mockResolvedValue(undefined);
    await submit();
    expect(dispatch.mock.calls.at(-1)).toEqual([
      'contactLabels/update',
      { contactId: 42, labels: ['sales'] },
    ]);
    expect(
      dispatch.mock.calls.filter(([action]) => action === 'contactNotes/create')
    ).toHaveLength(1);
  });
});

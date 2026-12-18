import { mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import { copyTextToClipboard } from 'shared/helpers/clipboard';
import ConversationHeader from '../ConversationHeader.vue';

vi.mock('../../BackButton.vue', () => ({ default: {} }));
vi.mock('vue-router', () => ({ useRoute: () => ({}) }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }));
vi.mock('dashboard/composables/useInbox', () => ({
  useInbox: () => ({
    isAWebWidgetInbox: { value: false },
    isAnEmailChannel: { value: false },
  }),
}));
vi.mock('dashboard/composables', () => ({ useAlert: vi.fn() }));
vi.mock('shared/helpers/clipboard', () => ({ copyTextToClipboard: vi.fn() }));

const mountHeader = (thumbnail = '') => {
  const chat = { id: 42, meta: { sender: { id: 7 } } };
  const updateUISettings = vi.fn(({ state }, { uiSettings }) => {
    state.settings = uiSettings;
  });
  const store = createStore({
    state: { settings: { is_copilot_panel_open: true } },
    getters: {
      getSelectedChat: () => chat,
      getUISettings: state => state.settings,
      'contacts/getContact': () => () => ({ name: 'Ana Ruiz', thumbnail }),
      'inboxes/getInboxes': () => [],
      'inboxes/getInbox': () => () => ({}),
    },
    actions: { updateUISettings },
  });
  const wrapper = mount(ConversationHeader, {
    props: { chat },
    global: {
      plugins: [store],
      mocks: { $t: key => key },
      stubs: {
        ConversationCallButton: true,
        MoreActions: true,
        FluentIcon: true,
      },
    },
  });
  return { wrapper, store, updateUISettings };
};

describe('ConversationHeader', () => {
  it.each([
    ['name', 'Ana Ruiz', ''],
    ['initials', 'AR', ''],
    ['photo', '', '/avatar.png'],
  ])(
    'opens the contact panel from the %s and keeps it open',
    async (_, label, photo) => {
      const { wrapper, store, updateUISettings } = mountHeader(photo);
      const trigger = photo
        ? wrapper.get('img')
        : wrapper.findAll('button').find(button => button.text() === label);

      await trigger.trigger('click');
      expect(store.state.settings).toEqual({
        is_contact_sidebar_open: true,
        is_copilot_panel_open: false,
      });
      await trigger.trigger('click');
      expect(updateUISettings).toHaveBeenCalledTimes(1);
      wrapper.unmount();
    }
  );

  it('copies the conversation number without opening the panel', async () => {
    const { wrapper, updateUISettings } = mountHeader();
    const id = wrapper
      .findAll('button')
      .find(button => button.text() === '#42');
    await id.trigger('click');
    expect(copyTextToClipboard).toHaveBeenCalledWith('42');
    expect(updateUISettings).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

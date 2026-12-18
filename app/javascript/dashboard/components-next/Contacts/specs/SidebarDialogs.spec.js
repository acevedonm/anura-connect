import { nextTick, ref } from 'vue';
import { shallowMount } from '@vue/test-utils';
import ContactsDetailsLayout from '../ContactsDetailsLayout.vue';
import ConversationSidebar from 'dashboard/components/widgets/conversation/ConversationSidebar.vue';

const state = vi.hoisted(() => ({
  uiSettings: null,
  updateUISettings: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { contactId: '42' } }),
}));
vi.mock('dashboard/composables/useUISettings', async () => {
  const { ref: createRef } = await import('vue');
  state.uiSettings = createRef({ is_contact_sidebar_open: true });
  return {
    useUISettings: () => ({
      uiSettings: state.uiSettings,
      updateUISettings: state.updateUISettings,
    }),
  };
});
vi.mock('@vueuse/core', async importOriginal => ({
  ...(await importOriginal()),
  useWindowSize: () => ({ width: ref(600) }),
}));

const click = (element, input = 'pointer') => {
  if (input === 'pointer') {
    element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  }
  element.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      detail: input === 'pointer' ? 1 : 0,
    })
  );
};

const createDialog = () => {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('open', '');
  dialog.innerHTML = '<button>Confirm</button>';
  document.body.appendChild(dialog);
  return dialog;
};

describe('contact sidebars and dialogs', () => {
  beforeEach(() => {
    state.uiSettings.value = { is_contact_sidebar_open: true };
    state.updateUISettings.mockReset();
  });

  it.each(['pointer', 'keyboard'])(
    'keeps the conversation sidebar open when interacting with a dialog via %s',
    async input => {
      const wrapper = shallowMount(ConversationSidebar, {
        attachTo: document.body,
        props: { currentChat: { id: 1, inbox_id: 2 } },
      });
      const dialog = createDialog();

      try {
        click(dialog.querySelector('button'), input);
        await nextTick();
        expect(state.updateUISettings).not.toHaveBeenCalled();
      } finally {
        dialog.remove();
        wrapper.unmount();
      }
    }
  );

  it('still closes the conversation sidebar for an ordinary outside click', () => {
    const wrapper = shallowMount(ConversationSidebar, {
      attachTo: document.body,
      props: { currentChat: { id: 1, inbox_id: 2 } },
    });

    try {
      click(document.body);
      expect(state.updateUISettings).toHaveBeenCalledWith({
        is_contact_sidebar_open: false,
        is_copilot_panel_open: false,
      });
    } finally {
      wrapper.unmount();
    }
  });

  it.each(['pointer', 'keyboard'])(
    'keeps the contact sidebar open when interacting with a dialog via %s',
    async input => {
      const wrapper = shallowMount(ContactsDetailsLayout, {
        attachTo: document.body,
        slots: { sidebar: '<div>Notes</div>' },
        global: {
          stubs: {
            Transition: { template: '<div><slot /></div>' },
            Button: {
              emits: ['click'],
              template:
                '<button @click="$emit(\'click\', $event)"><slot /></button>',
            },
          },
        },
      });
      const dialog = createDialog();

      try {
        await wrapper.get('[data-contact-sidebar-toggle]').trigger('click');
        expect(wrapper.find('#contact-sidebar-content').exists()).toBe(true);
        await new Promise(resolve => {
          setTimeout(resolve, 0);
        });
        click(dialog.querySelector('button'), input);
        await nextTick();
        expect(wrapper.find('#contact-sidebar-content').exists()).toBe(true);
      } finally {
        dialog.remove();
        wrapper.unmount();
      }
    }
  );

  it('still closes the contact sidebar for an ordinary outside click', async () => {
    const wrapper = shallowMount(ContactsDetailsLayout, {
      attachTo: document.body,
      slots: { sidebar: '<div>Notes</div>' },
      global: {
        stubs: {
          Transition: { template: '<div><slot /></div>' },
          Button: {
            emits: ['click'],
            template:
              '<button @click="$emit(\'click\', $event)"><slot /></button>',
          },
        },
      },
    });

    try {
      await wrapper.get('[data-contact-sidebar-toggle]').trigger('click');
      expect(wrapper.find('#contact-sidebar-content').exists()).toBe(true);
      await new Promise(resolve => {
        setTimeout(resolve, 0);
      });
      click(document.body);
      await nextTick();
      expect(wrapper.find('#contact-sidebar-content').exists()).toBe(false);
    } finally {
      wrapper.unmount();
    }
  });
});

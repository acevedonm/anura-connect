import { shallowMount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createStore } from 'vuex';
import TabBar from 'dashboard/components-next/tabbar/TabBar.vue';
import ContactNotes from 'dashboard/components-next/Contacts/ContactsSidebar/ContactNotes.vue';
import ContactHistory from 'dashboard/components-next/Contacts/ContactsSidebar/ContactHistory.vue';
import ContactManageView from './ContactManageView.vue';

describe('Contact details sidebar', () => {
  it('opens notes first for each contact and allows switching tabs', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/app/accounts/:accountId/contacts/:contactId',
          component: ContactManageView,
        },
      ],
    });
    const store = createStore({
      getters: {
        'contacts/getContactById': () => id => ({ id }),
        'contacts/getUIFlags': () => ({}),
      },
    });
    vi.spyOn(store, 'dispatch').mockResolvedValue();
    await router.push('/app/accounts/1/contacts/42');
    const wrapper = shallowMount(ContactManageView, {
      global: {
        plugins: [router, store],
        stubs: {
          ContactsDetailsLayout: {
            template:
              '<div><slot name="sidebarHeader" /><slot name="sidebar" /></div>',
          },
          TabBar: false,
        },
      },
    });

    const tabs = wrapper.getComponent(TabBar);
    expect(tabs.props('tabs').map(tab => tab.value)).toEqual([
      'notes',
      'attributes',
      'history',
      'media',
      'merge',
    ]);
    expect(wrapper.findComponent(ContactNotes).exists()).toBe(true);

    await tabs.findAll('button')[2].trigger('click');
    expect(wrapper.findComponent(ContactHistory).exists()).toBe(true);

    await router.push('/app/accounts/1/contacts/43');
    expect(tabs.props('initialActiveTab')).toBe(0);
    expect(wrapper.findComponent(ContactNotes).exists()).toBe(true);
    expect(store.dispatch).toHaveBeenCalledWith('contactNotes/get', {
      contactId: '43',
    });
    wrapper.unmount();
  });
});

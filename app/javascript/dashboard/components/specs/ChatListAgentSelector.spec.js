import { reactive, nextTick } from 'vue';
import { shallowMount, flushPromises } from '@vue/test-utils';
import ChatList from '../ChatList.vue';
import ChatListHeader from '../ChatListHeader.vue';
import ComboBox from 'dashboard/components-next/combobox/ComboBox.vue';
import ConversationList from '../ConversationList.vue';
import ChatTypeTabs from '../widgets/ChatTypeTabs.vue';
import { useCamelCase } from 'dashboard/composables/useTransformKeys';
import { useAlert } from 'dashboard/composables';

vi.mock('vue-router', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useRoute: () => ({ query: {}, params: {}, name: 'home' }),
}));

vi.mock('dashboard/composables/useUISettings', async () => {
  const { ref } = await import('vue');
  return { useUISettings: () => ({ uiSettings: ref({}) }) };
});

vi.mock('dashboard/composables/chatlist/useBulkActions', async () => {
  const { ref } = await import('vue');
  return {
    useBulkActions: () => ({
      selectedConversations: ref([]),
      selectedInboxes: ref([]),
      resetBulkActions: vi.fn(),
    }),
  };
});

vi.mock('dashboard/composables/useConversationRequiredAttributes', () => ({
  useConversationRequiredAttributes: () => ({
    checkMissingAttributes: vi.fn(),
  }),
}));

vi.mock('dashboard/composables/useConversationRoutePath', () => ({
  useConversationRoutePath: () => ({
    buildConversationPath: vi.fn(),
    buildConversationListPath: vi.fn(),
  }),
}));

vi.mock('dashboard/composables/emitter', () => ({ useEmitter: vi.fn() }));
vi.mock('dashboard/composables', () => ({
  useAlert: vi.fn(),
  useTrack: vi.fn(),
}));

const agents = [
  { id: 7, name: 'Ana' },
  { id: 8, name: 'Luis' },
];

const createFixture = async ({
  role = 'administrator',
  props = {},
  selectAllTab = true,
} = {}) => {
  const pagination = reactive({ page: 0 });
  const getters = reactive({
    getCurrentRole: role,
    getCurrentUser: {
      id: 1,
      name: 'Admin',
      accounts: [{ id: 1, permissions: ['administrator'] }],
    },
    getCurrentAccountId: 1,
    getFilteredConversations: [],
    getMineChats: () => [],
    getAllStatusChats: () => [],
    getUnAssignedChats: () => [],
    getParticipatingChats: () => [],
    getChatListLoadingStatus: false,
    getSelectedInbox: null,
    'conversationStats/getStats': {
      mineCount: 0,
      unAssignedCount: 0,
      allCount: 0,
    },
    getAppliedConversationFiltersV2: [],
    getAppliedConversationFiltersQuery: [],
    getAppliedContactFilter: null,
    'customViews/getConversationCustomViews': [],
    'customViews/getActiveFolderContactId': null,
    'agents/getAgents': agents,
    'teams/getTeams': [],
    'inboxes/getInboxes': [],
    'campaigns/getAllCampaigns': [],
    'labels/getLabels': [],
    'teams/getTeam': () => ({}),
    getConversationById: () => ({}),
    'contacts/getContact': () => ({}),
    'inboxes/getInbox': () => ({}),
    'conversationPage/getCurrentPageFilter': () => pagination.page,
    'conversationPage/getHasEndReached': () => false,
    'attributes/getAttributesByModel': () => [],
  });
  const dispatch = vi.fn((action, payload) => {
    if (action === 'applyConversationFilters') {
      getters.getAppliedConversationFiltersV2 =
        payload.filters.map(useCamelCase);
      pagination.page = 1;
    }
    if (action === 'clearConversationFilters') {
      getters.getAppliedConversationFiltersV2 = [];
    }
    if (action === 'conversationPage/reset') pagination.page = 0;
    return Promise.resolve();
  });
  const store = { getters, dispatch };
  const wrapper = shallowMount(ChatList, {
    props,
    global: {
      plugins: [
        {
          install(app) {
            app.provide('store', store);
            app.config.globalProperties.$store = store;
          },
        },
      ],
      mocks: { $t: key => key },
    },
  });
  await flushPromises();
  if (selectAllTab) {
    wrapper.findComponent(ChatTypeTabs).vm.$emit('chatTabChange', 'all');
    await flushPromises();
  }
  dispatch.mockClear();
  return { wrapper, getters, dispatch };
};

describe('ChatList agent shortcut', () => {
  it('is available to administrators only in the main conversation list', async () => {
    const mine = await createFixture({ selectAllTab: false });
    expect(mine.wrapper.findComponent(ComboBox).exists()).toBe(false);
    mine.wrapper.findComponent(ChatTypeTabs).vm.$emit('chatTabChange', 'all');
    await nextTick();
    expect(mine.wrapper.findComponent(ComboBox).exists()).toBe(true);

    const admin = await createFixture();
    expect(admin.wrapper.text()).toContain(
      'CONVERSATION_SIDEBAR.ASSIGNEE_LABEL'
    );
    expect(admin.wrapper.findComponent(ComboBox).props()).toMatchObject({
      compact: true,
      ariaLabel: 'CONVERSATION_SIDEBAR.ASSIGNEE_LABEL',
    });
    expect(admin.wrapper.findComponent(ComboBox).props('options')).toEqual([
      { value: '', label: 'CHAT_LIST.FILTER_ALL' },
      { value: 7, label: 'Ana' },
      { value: 8, label: 'Luis' },
    ]);

    const agent = await createFixture({ role: 'agent' });
    expect(agent.wrapper.findComponent(ComboBox).exists()).toBe(false);

    const inbox = await createFixture({ props: { conversationInbox: 3 } });
    expect(inbox.wrapper.findComponent(ComboBox).exists()).toBe(false);
  });

  it('filters by agent and status on the server, pages, and returns to all', async () => {
    const { wrapper, dispatch } = await createFixture();
    wrapper.findComponent(ComboBox).vm.$emit('update:modelValue', 7);
    await flushPromises();
    expect(dispatch).toHaveBeenCalledWith('applyConversationFilters', {
      filters: [
        expect.objectContaining({
          attribute_key: 'assignee_id',
          values: [{ id: 7, name: 'Ana' }],
          query_operator: 'and',
        }),
        expect.objectContaining({
          attribute_key: 'status',
          values: [
            {
              id: 'open',
              name: 'CHAT_LIST.CHAT_STATUS_FILTER_ITEMS.open.TEXT',
            },
          ],
        }),
      ],
    });
    expect(
      wrapper.findComponent(ChatListHeader).props('showFilteredStatus')
    ).toBe(true);

    wrapper
      .findComponent(ChatListHeader)
      .vm.$emit('basicFilterChange', 'resolved', 'status');
    await flushPromises();
    expect(dispatch).toHaveBeenLastCalledWith('applyConversationFilters', {
      filters: [
        expect.objectContaining({
          attribute_key: 'assignee_id',
          values: [{ id: 7, name: 'Ana' }],
        }),
        expect.objectContaining({
          attribute_key: 'status',
          values: [
            {
              id: 'resolved',
              name: 'CHAT_LIST.CHAT_STATUS_FILTER_ITEMS.resolved.TEXT',
            },
          ],
        }),
      ],
    });

    wrapper.findComponent(ConversationList).vm.$emit('loadMore');
    await flushPromises();
    expect(dispatch).toHaveBeenCalledWith(
      'fetchFilteredConversations',
      expect.objectContaining({
        page: 2,
        queryData: {
          payload: [
            expect.objectContaining({
              attribute_key: 'assignee_id',
              values: [7],
            }),
            expect.objectContaining({
              attribute_key: 'status',
              values: ['resolved'],
            }),
          ],
        },
      })
    );

    wrapper
      .findComponent(ChatListHeader)
      .vm.$emit('basicFilterChange', 'all', 'status');
    await flushPromises();
    expect(dispatch).toHaveBeenLastCalledWith('applyConversationFilters', {
      filters: [
        expect.objectContaining({
          attribute_key: 'assignee_id',
          values: [{ id: 7, name: 'Ana' }],
        }),
        expect.objectContaining({
          attribute_key: 'status',
          values: [
            { id: 'all', name: 'CHAT_LIST.CHAT_STATUS_FILTER_ITEMS.all.TEXT' },
          ],
        }),
      ],
    });

    wrapper.findComponent(ComboBox).vm.$emit('update:modelValue', 8);
    await flushPromises();
    expect(dispatch).toHaveBeenLastCalledWith('applyConversationFilters', {
      filters: [
        expect.objectContaining({
          attribute_key: 'assignee_id',
          values: [{ id: 8, name: 'Luis' }],
        }),
        expect.objectContaining({
          attribute_key: 'status',
          values: [
            { id: 'all', name: 'CHAT_LIST.CHAT_STATUS_FILTER_ITEMS.all.TEXT' },
          ],
        }),
      ],
    });

    wrapper.findComponent(ComboBox).vm.$emit('update:modelValue', '');
    await flushPromises();
    expect(dispatch).toHaveBeenCalledWith('clearConversationFilters');
    expect(dispatch).toHaveBeenCalledWith(
      'updateChatListFilters',
      expect.objectContaining({
        assigneeType: 'all',
        status: 'all',
      })
    );
    expect(dispatch).toHaveBeenCalledWith('fetchAllConversations');
    expect(
      wrapper.findComponent(ChatListHeader).props('showFilteredStatus')
    ).toBe(false);
  });

  it('shows an error when the filtered request fails', async () => {
    const { wrapper, dispatch } = await createFixture();
    dispatch.mockRejectedValueOnce(new Error('Network error'));
    wrapper.findComponent(ComboBox).vm.$emit('update:modelValue', 7);
    await flushPromises();
    expect(useAlert).toHaveBeenCalledWith('CHAT_LIST.FETCH_ERROR');
  });

  it('relinquishes the shortcut when other filters replace it', async () => {
    const { wrapper, getters } = await createFixture();
    wrapper.findComponent(ComboBox).vm.$emit('update:modelValue', 7);
    await flushPromises();
    getters.getAppliedConversationFiltersV2 = [
      {
        attributeKey: 'contact_id',
        filterOperator: 'equal_to',
        values: [{ id: 4 }],
      },
    ];
    await nextTick();
    expect(wrapper.findComponent(ComboBox).exists()).toBe(false);
    expect(
      wrapper.findComponent(ChatListHeader).props('showFilteredStatus')
    ).toBe(false);
  });
});

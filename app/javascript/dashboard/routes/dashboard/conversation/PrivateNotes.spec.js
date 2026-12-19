import { flushPromises, mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import MessageApi from 'dashboard/api/inbox/message';
import { emitter } from 'shared/helpers/mitt';
import { BUS_EVENTS } from 'shared/constants/busEvents';
import PrivateNotes from './PrivateNotes.vue';

vi.mock('dashboard/api/inbox/message', () => ({
  default: {
    getPrivateNotes: vi.fn(),
    getPrivateNote: vi.fn(),
    updatePrivateNote: vi.fn(),
  },
}));
vi.mock('dashboard/components-next/Editor/Editor.vue', () => ({
  default: {
    props: ['modelValue'],
    template:
      '<textarea :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
}));

const note = {
  id: 14,
  created_at: 1700000000,
  author: 'Alex',
  content: 'Refund approved',
  editable: true,
};
const page = { data: { total: 1, notes: [note], has_more: false } };
let wrapper;
const fetchPreviousMessages = vi.fn();
const deleteMessage = vi.fn();

function renderPanel(open = true) {
  const store = createStore({
    state: { open, chat: { id: 5, messages: [{ id: 95 }] } },
    getters: {
      getUISettings: state => ({ is_private_notes_open: state.open }),
      getSelectedChat: state => state.chat,
    },
    mutations: { ADD_MESSAGE: vi.fn() },
    actions: {
      fetchPreviousMessages,
      deleteMessage,
      updateMessage: ({ commit }, message) => commit('ADD_MESSAGE', message),
      updateUISettings: ({ state }, { uiSettings }) => {
        state.open = uiSettings.is_private_notes_open;
      },
    },
  });
  wrapper = mount(PrivateNotes, {
    props: { conversationId: 5 },
    global: {
      plugins: [store],
      stubs: {
        EmojiOrIcon: true,
        FluentIcon: true,
        Button: { props: ['label'], template: '<button>{{ label }}</button>' },
        OnClickOutside: { template: '<div><slot /></div>' },
        TeleportWithDirection: { template: '<div><slot /></div>' },
      },
    },
  });
  wrapper.get('dialog').element.showModal = vi.fn();
  wrapper.get('dialog').element.close = vi.fn();
  return store;
}

describe('PrivateNotes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    MessageApi.getPrivateNotes.mockResolvedValue(page);
    MessageApi.getPrivateNote.mockResolvedValue({
      data: { content: note.content },
    });
  });

  afterEach(() => {
    wrapper.unmount();
    vi.restoreAllMocks();
  });

  it('loads on expansion and opens the note composer for this conversation', async () => {
    const emit = vi.spyOn(emitter, 'emit');
    renderPanel(false);
    expect(MessageApi.getPrivateNotes).not.toHaveBeenCalled();
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Alex');
    expect(wrapper.text()).toContain('(1)');
    expect(wrapper.get('time').text()).toContain('2023');
    await wrapper.findAll('button')[1].trigger('click');
    expect(emit).toHaveBeenCalledWith(BUS_EVENTS.OPEN_PRIVATE_NOTE, 5);
  });

  it('appends older results using the last note as cursor', async () => {
    MessageApi.getPrivateNotes
      .mockResolvedValueOnce({
        data: { ...page.data, has_more: true, total: 2 },
      })
      .mockResolvedValueOnce({
        data: {
          notes: [{ ...note, id: 7, content: 'Older note' }],
          has_more: false,
        },
      });
    renderPanel();
    await flushPromises();
    await wrapper
      .findAll('button')
      .find(button => button.text() === 'SEARCH.LOAD_MORE')
      .trigger('click');
    await flushPromises();
    expect(MessageApi.getPrivateNotes).toHaveBeenLastCalledWith(
      5,
      expect.objectContaining({ before: 14 })
    );
    expect(wrapper.text()).toContain('Older note');
    expect(wrapper.findAll('time')).toHaveLength(2);
    expect(wrapper.text()).not.toContain('SEARCH.LOAD_MORE');
  });

  it('searches the full conversation and cancels a previous request', async () => {
    MessageApi.getPrivateNotes.mockImplementationOnce(
      () => new Promise(() => {})
    );
    renderPanel();
    const { signal } = MessageApi.getPrivateNotes.mock.calls[0][1];
    await wrapper.get('input').setValue('  refund  ');
    await vi.waitFor(() => expect(signal.aborted).toBe(true));
    expect(MessageApi.getPrivateNotes).toHaveBeenLastCalledWith(
      5,
      expect.objectContaining({ q: 'refund', before: undefined })
    );
    expect(wrapper.text()).toContain(note.content);
  });

  it('loads history before scrolling to an older note and skips already loaded history', async () => {
    const emit = vi.spyOn(emitter, 'emit');
    const store = renderPanel();
    await flushPromises();
    await wrapper.get('time').trigger('click');
    await flushPromises();
    expect(fetchPreviousMessages).toHaveBeenCalledWith(expect.anything(), {
      conversationId: 5,
      after: 14,
      before: 95,
    });
    expect(emit).toHaveBeenCalledWith(BUS_EVENTS.SCROLL_TO_MESSAGE, {
      messageId: 14,
    });
    store.state.chat.messages.unshift(note);
    await wrapper.get('time').trigger('click');
    expect(fetchPreviousMessages).toHaveBeenCalledTimes(1);
  });

  it('does not scroll a different conversation when history finishes loading', async () => {
    const emit = vi.spyOn(emitter, 'emit');
    const store = renderPanel();
    await flushPromises();
    const jump = wrapper.get('time').trigger('click');
    store.state.chat = { id: 6, messages: [] };
    await jump;
    await flushPromises();
    expect(emit).not.toHaveBeenCalledWith(
      BUS_EVENTS.SCROLL_TO_MESSAGE,
      expect.anything()
    );
  });

  it('only refreshes for persisted private messages in the active conversation', async () => {
    const store = renderPanel();
    await flushPromises();
    store.commit('ADD_MESSAGE', { private: false, conversation_id: 5, id: 15 });
    store.commit('ADD_MESSAGE', { private: true, conversation_id: 6, id: 16 });
    store.commit('ADD_MESSAGE', {
      private: true,
      conversation_id: 5,
      id: 'pending',
    });
    expect(MessageApi.getPrivateNotes).toHaveBeenCalledTimes(1);
    MessageApi.getPrivateNotes.mockResolvedValueOnce({
      data: { notes: [], total: 0, has_more: false },
    });
    store.commit('ADD_MESSAGE', {
      ...note,
      private: true,
      conversation_id: 5,
      content_attributes: { deleted: true },
    });
    await flushPromises();
    expect(wrapper.text()).not.toContain(note.content);
    expect(wrapper.text()).toContain('CONVERSATION.SEARCH.NO_MATCHING_RESULTS');
  });

  it('keeps older pages visible when a note is updated or deleted', async () => {
    const older = { ...note, id: 7, content: 'Older note' };
    const oldest = { ...note, id: 6, content: 'Oldest note' };
    MessageApi.getPrivateNotes
      .mockResolvedValueOnce({
        data: { notes: [note], total: 3, has_more: true },
      })
      .mockResolvedValueOnce({
        data: { notes: [older, oldest], has_more: false },
      });
    const store = renderPanel();
    await flushPromises();
    await wrapper
      .findAll('button')
      .find(button => button.text() === 'SEARCH.LOAD_MORE')
      .trigger('click');
    await flushPromises();

    MessageApi.getPrivateNotes
      .mockResolvedValueOnce({
        data: { notes: [note], total: 3, has_more: true },
      })
      .mockResolvedValueOnce({
        data: {
          notes: [{ ...older, content: 'Revised' }, oldest],
          has_more: false,
        },
      });
    store.commit('ADD_MESSAGE', {
      ...older,
      content: 'Revised',
      private: true,
      conversation_id: 5,
    });
    await flushPromises();
    expect(wrapper.text()).toContain('Revised');
    expect(wrapper.findAll('time')).toHaveLength(3);

    MessageApi.getPrivateNotes
      .mockResolvedValueOnce({
        data: { notes: [note], total: 2, has_more: true },
      })
      .mockResolvedValueOnce({
        data: { notes: [oldest], has_more: false },
      });
    store.commit('ADD_MESSAGE', {
      ...older,
      private: true,
      conversation_id: 5,
      content_attributes: { deleted: true },
    });
    await flushPromises();
    expect(wrapper.text()).not.toContain('Revised');
    expect(wrapper.text()).toContain('Oldest note');
    expect(wrapper.findAll('time')).toHaveLength(2);
    expect(wrapper.text()).toContain('(2)');
  });

  it('lets the agent retry a failed request', async () => {
    MessageApi.getPrivateNotes.mockRejectedValueOnce(new Error('offline'));
    renderPanel();
    await flushPromises();
    expect(wrapper.text()).toContain('CONVERSATION.TRY_AGAIN');
    await wrapper
      .findAll('button')
      .find(button => button.text() === 'CONVERSATION.TRY_AGAIN')
      .trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain(note.content);
  });

  it('loads the full note before editing and updates the conversation', async () => {
    const fullContent = 'Long note '.repeat(60);
    MessageApi.getPrivateNote.mockResolvedValueOnce({
      data: { content: fullContent },
    });
    MessageApi.updatePrivateNote.mockResolvedValueOnce({
      data: { ...note, content: 'Revised', private: true, conversation_id: 5 },
    });
    const store = renderPanel();
    const dispatch = vi.spyOn(store, 'dispatch');
    await flushPromises();
    await wrapper.get('[aria-label$=".EDIT"]').trigger('click');
    await flushPromises();
    expect(wrapper.get('textarea').element.value).toBe(fullContent);
    expect(wrapper.get('form [type="submit"]').element.disabled).toBe(true);
    await wrapper.get('textarea').setValue('Revised');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(MessageApi.updatePrivateNote).toHaveBeenCalledWith(5, 14, 'Revised');
    expect(dispatch).toHaveBeenCalledWith(
      'updateMessage',
      expect.objectContaining({ content: 'Revised' })
    );
  });

  it('keeps the draft on failure and permits retry', async () => {
    MessageApi.updatePrivateNote
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        data: { ...note, private: true, conversation_id: 5 },
      });
    renderPanel();
    await flushPromises();
    await wrapper.get('[aria-label$=".EDIT"]').trigger('click');
    await flushPromises();
    await wrapper.get('textarea').setValue('Draft');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('UPDATE_ERROR');
    expect(wrapper.get('textarea').element.value).toBe('Draft');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(MessageApi.updatePrivateNote).toHaveBeenCalledTimes(2);
  });

  it('deletes only after confirmation and preserves attachment-only notes', async () => {
    MessageApi.getPrivateNotes.mockResolvedValueOnce({
      data: {
        notes: [{ ...note, content: null, editable: false }],
        total: 1,
        has_more: false,
      },
    });
    const store = renderPanel();
    const dispatch = vi.spyOn(store, 'dispatch');
    await flushPromises();
    expect(wrapper.find('[aria-label$=".EDIT"]').exists()).toBe(false);
    await wrapper.get('[aria-label$=".DELETE"]').trigger('click');
    expect(dispatch).not.toHaveBeenCalledWith(
      'deleteMessage',
      expect.anything()
    );
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(dispatch).toHaveBeenCalledWith('deleteMessage', {
      conversationId: 5,
      messageId: 14,
    });
  });

  it('retries loading a note without editing the truncated preview', async () => {
    MessageApi.getPrivateNote.mockRejectedValueOnce(new Error('offline'));
    renderPanel();
    await flushPromises();
    await wrapper.get('[aria-label$=".EDIT"]').trigger('click');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('LOAD_ERROR');
    expect(wrapper.find('textarea').exists()).toBe(false);
    await wrapper
      .get('form')
      .findAll('button')
      .find(button => button.text() === 'CONVERSATION.TRY_AGAIN')
      .trigger('click');
    await flushPromises();
    expect(wrapper.get('textarea').element.value).toBe(note.content);
  });

  it('keeps the confirmation open after a failed deletion and retries', async () => {
    deleteMessage.mockRejectedValueOnce(new Error('offline'));
    const store = renderPanel();
    const dispatch = vi.spyOn(store, 'dispatch');
    await flushPromises();
    await wrapper.get('[aria-label$=".DELETE"]').trigger('click');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('DELETE_ERROR');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(dispatch).toHaveBeenCalledWith('deleteMessage', {
      conversationId: 5,
      messageId: 14,
    });
    expect(deleteMessage).toHaveBeenCalledTimes(2);
  });
});

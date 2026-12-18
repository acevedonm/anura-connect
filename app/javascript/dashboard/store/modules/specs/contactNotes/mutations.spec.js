import types from '../../../mutation-types';
import { mutations } from '../../contactNotes';
import allNotes from './fixtures';

describe('#mutations', () => {
  describe('#SET_CONTACT_NOTES', () => {
    it('set allNotes records', () => {
      const state = { records: {} };
      mutations[types.SET_CONTACT_NOTES](state, {
        data: allNotes,
        contactId: 1,
      });
      expect(state.records).toEqual({ 1: allNotes });
    });
  });

  describe('#ADD_CONTACT_NOTE', () => {
    it('push newly created note to the store', () => {
      const state = { records: { 1: [allNotes[0]] } };
      mutations[types.ADD_CONTACT_NOTE](state, {
        data: allNotes[1],
        contactId: 1,
      });
      expect(state.records[1]).toEqual([allNotes[0], allNotes[1]]);
    });
  });
  it('replaces only the edited note without changing the order', () => {
    const original = { id: 2, content: 'Original' };
    const data = { ...original, content: 'Changed' };
    const state = { records: { 1: [{ id: 3 }, original], 2: [{ id: 4 }] } };
    mutations[types.EDIT_CONTACT_NOTE](state, { contactId: 1, data });
    expect(state.records).toEqual({ 1: [{ id: 3 }, data], 2: [{ id: 4 }] });
  });

  describe('#DELETE_CONTACT_NOTE', () => {
    it('Delete existing note from records', () => {
      const state = { records: { 1: [{ id: 2 }] } };
      mutations[types.DELETE_CONTACT_NOTE](state, {
        noteId: 2,
        contactId: 1,
      });
      expect(state.records[1]).toEqual([]);
    });
  });
});

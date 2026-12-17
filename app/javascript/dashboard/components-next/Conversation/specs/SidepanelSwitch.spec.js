import { nextTick } from 'vue';
import Button from 'dashboard/components-next/button/Button.vue';
import { mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import SidepanelSwitch from '../SidepanelSwitch.vue';

describe('SidepanelSwitch', () => {
  it('highlights the contact button while the panel is open', async () => {
    const store = createStore({
      state: { settings: {} },
      getters: {
        getUISettings: state => state.settings,
        getCurrentAccountId: () => 1,
        'accounts/isFeatureEnabledonAccount': () => () => false,
      },
      actions: {
        updateUISettings: ({ state }, { uiSettings }) => {
          state.settings = uiSettings;
        },
      },
    });
    const wrapper = mount(SidepanelSwitch, {
      global: { plugins: [store] },
    });
    const button = wrapper.getComponent(Button);
    expect(button.classes()).toContain('bg-n-brand/10');
    button.vm.$emit('click');
    await nextTick();
    expect(button.attributes('aria-expanded')).toBe('true');
    expect(button.classes()).toContain('bg-n-brand');
    button.vm.$emit('click');
    await nextTick();
    expect(button.attributes('aria-expanded')).toBe('false');
    expect(button.classes()).toContain('bg-n-brand/10');
    wrapper.unmount();
  });
});

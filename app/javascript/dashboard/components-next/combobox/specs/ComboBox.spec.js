import { mount } from '@vue/test-utils';
import ComboBox from '../ComboBox.vue';

const options = [
  { value: '', label: 'All' },
  { value: 7, label: 'Ana' },
  { value: 8, label: 'Luis' },
];

describe('ComboBox compact mode', () => {
  it('keeps the normal form control as the default', () => {
    const wrapper = mount(ComboBox, { props: { options } });
    expect(wrapper.find('button').classes()).toContain('w-full');
    expect(wrapper.find('button').classes()).not.toContain('bg-n-slate-9/10');
  });

  it('searches and selects an agent in the compact dropdown', async () => {
    const wrapper = mount(ComboBox, {
      props: { options, compact: true, ariaLabel: 'Assigned agent' },
    });
    const button = wrapper.find('button');
    expect(button.attributes('aria-label')).toBe('Assigned agent: All');
    expect(button.attributes('aria-expanded')).toBe('false');
    expect(button.classes()).toContain('bg-n-slate-9/10');

    await button.trigger('click');
    expect(button.attributes('aria-expanded')).toBe('true');
    await wrapper.find('input[type="search"]').setValue('lui');
    const choices = wrapper.findAll('[role="option"]');
    expect(choices).toHaveLength(1);
    expect(choices[0].text()).toBe('Luis');
    await choices[0].trigger('click');
    expect(wrapper.emitted('update:modelValue')[0]).toEqual([8]);

    await wrapper.setProps({ modelValue: 8 });
    expect(button.attributes('aria-label')).toBe('Assigned agent: Luis');
    await button.trigger('click');
    await wrapper.findAll('[role="option"]')[0].trigger('click');
    expect(wrapper.emitted('update:modelValue')[1]).toEqual(['']);
  });
});

import { mount } from '@vue/test-utils';
import ConversationChannelIcon from '../ConversationChannelIcon.vue';
import InboxName from '../InboxName.vue';

describe('Conversation channel icons', () => {
  it('updates the logo when switching conversations', async () => {
    const wrapper = mount(InboxName, {
      props: { inbox: { name: 'Sales', channel_type: 'Channel::Whatsapp' } },
    });
    expect(wrapper.find('.i-logos-whatsapp-icon').exists()).toBe(true);

    await wrapper.setProps({
      inbox: { name: 'Support', channel_type: 'Channel::Instagram' },
    });
    expect(wrapper.find('.i-woot-instagram-color').exists()).toBe(true);
    expect(wrapper.text()).toBe('Support');

    await wrapper.setProps({
      inbox: { name: 'Inbox', channel_type: 'Channel::FacebookPage' },
    });
    expect(wrapper.get('.i-ri-messenger-fill').classes()).toContain(
      'text-[#0099ff]'
    );
  });

  it.each([
    [
      { channelType: 'Channel::TwilioSms', medium: 'whatsapp' },
      'i-logos-whatsapp-icon',
    ],
    [
      { channelType: 'Channel::Whatsapp', voiceEnabled: true },
      'i-woot-whatsapp-voice',
    ],
    [{ channelType: 'Channel::Email' }, 'i-ri-mail-fill'],
  ])('keeps the correct badge for %o', (inbox, icon) => {
    const wrapper = mount(ConversationChannelIcon, {
      props: { inbox, filled: true },
    });
    expect(wrapper.find('.' + icon).exists()).toBe(true);
  });
});

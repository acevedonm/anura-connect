require 'rails_helper'

RSpec.describe 'Conversation private notes', type: :request do
  let(:account) { create(:account) }
  let(:inbox) { create(:inbox, account: account) }
  let(:conversation) { create(:conversation, account: account, inbox: inbox) }
  let(:agent) { create(:user, account: account, role: :agent) }
  let(:url) { api_v1_account_conversation_private_notes_url(account_id: account.id, conversation_id: conversation.display_id) }
  let(:headers) { agent.create_new_auth_token }
  let(:attributes) { { account: account, inbox: inbox, conversation: conversation, sender: agent, private: true, message_type: :outgoing } }

  it 'requires authentication' do
    get url
    expect(response).to have_http_status(:unauthorized)
  end

  it 'denies agents outside the inbox' do
    get url, headers: headers
    expect(response).to have_http_status(:unauthorized)
  end

  context 'with inbox access' do
    before { create(:inbox_member, inbox: inbox, user: agent) }

    it 'only returns visible private notes from this conversation, newest first' do
      first = create(:message, **attributes, content: 'First')
      create(:message, **attributes, private: false)
      create(:message, **attributes, content_attributes: { deleted: true })
      create(:message, **attributes, message_type: :activity)
      create(:message, **attributes, conversation: create(:conversation, account: account, inbox: inbox))
      last = create(:message, **attributes, content: 'Last')

      get url, headers: headers

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body['total']).to eq(2)
      expect(response.parsed_body['notes'].pluck('id')).to eq([last.id, first.id])
      expect(response.parsed_body['notes'].first).to include('author' => agent.name, 'content' => 'Last', 'created_at' => last.created_at.to_i)
    end

    it 'searches case insensitively and treats SQL wildcards literally' do
      match = create(:message, **attributes, content: 'Rebate 10%')
      create(:message, **attributes, content: 'Rebate 100')

      get url, headers: headers, params: { q: 'rebate 10%' }

      expect(response.parsed_body['notes'].pluck('id')).to eq([match.id])
    end

    it 'paginates tied timestamps without duplicates' do
      notes = create_list(:message, 21, **attributes, created_at: 1.day.ago)
      get url, headers: headers
      expect(response.parsed_body['has_more']).to be(true)
      expect(response.parsed_body['notes'].pluck('id')).to eq(notes.last(20).reverse.map(&:id))

      get url, headers: headers, params: { before: notes.second.id }
      expect(response.parsed_body['notes'].pluck('id')).to eq([notes.first.id])
      expect(response.parsed_body['has_more']).to be(false)
    end

    it 'does not allow a cursor from another conversation' do
      other = create(:conversation, account: account, inbox: inbox)
      note = create(:message, **attributes, conversation: other)
      get url, headers: headers, params: { before: note.id }
      expect(response).to have_http_status(:not_found)
    end

    it 'rejects malformed search terms and cursors' do
      [{ q: ['foo'] }, { q: 'x' * 201 }, { before: '0' }, { before: '2147483648' }].each do |filters|
        get url, headers: headers, params: filters
        expect(response).to have_http_status(:unprocessable_entity)
      end
    end
  end
end

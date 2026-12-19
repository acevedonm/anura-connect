class Api::V1::Accounts::Conversations::PrivateNotesController < Api::V1::Accounts::Conversations::BaseController
  PAGE_SIZE = 20
  MAX_QUERY_LENGTH = 200
  PREVIEW_LENGTH = 300

  def index
    return head :unprocessable_entity unless valid_filters?

    notes = @conversation.messages.private_notes.matching_note_text(params[:q]&.strip)
    total = notes.count unless params[:before]
    page = load_page(notes)
    render json: { notes: page.first(PAGE_SIZE).map { |note| preview(note) }, has_more: page.size > PAGE_SIZE, total: total }.compact
  end

  def show
    render json: { content: note.content }
  end

  def update
    content = params[:content]
    return head :unprocessable_entity unless content.is_a?(String) && content.present? && content.length <= 150_000
    return head :unprocessable_entity unless note.text? && note.content.present?

    attributes = note.content_attributes.except('translations', 'translation_provider', 'translation_failed', 'source_language')
    note.update!(content: content, content_attributes: attributes)
    render json: note.push_event_data
  end

  private

  def note
    @note ||= @conversation.messages.private_notes.find(params[:id])
  end

  def valid_filters?
    return false if params.key?(:q) && (!params[:q].is_a?(String) || params[:q].length > MAX_QUERY_LENGTH)
    return true unless params.key?(:before)

    value = params[:before]
    value.is_a?(String) && value.match?(/\A[1-9]\d{0,9}\z/) && value.to_i <= MessageFinder::MESSAGE_ID_MAX
  end

  def load_page(notes)
    notes = before_cursor(notes) if params[:before]
    notes.reorder(created_at: :desc, id: :desc).preload(:sender).limit(PAGE_SIZE + 1).to_a
  end

  def before_cursor(notes)
    cursor = @conversation.messages.where(private: true).select(:id, :created_at).find(params[:before])
    earlier = notes.where(created_at: ...cursor.created_at)
    earlier.or(notes.where(created_at: cursor.created_at, id: ...cursor.id))
  end

  def preview(note)
    { id: note.id, content: note.content&.truncate(PREVIEW_LENGTH), author: note.sender&.name, created_at: note.created_at.to_i,
      editable: note.text? && note.content.present? }
  end
end

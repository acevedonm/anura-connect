module ContactSearch
  def search_in_account(account, query, case_sensitive_identifier: false)
    pattern = "%#{query}%"
    ids = matching_contact_ids(account, pattern, case_sensitive_identifier)
    account.contacts.where(arel_table[:id].in(ids))
  end

  private

  def matching_contact_ids(account, pattern, case_sensitive_identifier)
    fields = contact_fields_match(pattern, case_sensitive_identifier)
    contacts = account.contacts.where(fields).select(:id)
    notes = account.notes.where(Note.arel_table[:content].matches(pattern)).select(:contact_id)
    labels = account.contacts.joins(:labels).where(ActsAsTaggableOn::Tag.arel_table[:name].matches(pattern)).select(:id)

    # Search each source separately so contacts without labels still match and IN removes duplicate IDs.
    Arel::Nodes::UnionAll.new(contacts.arel.union(:all, notes.arel), labels.arel.ast)
  end

  def contact_fields_match(pattern, case_sensitive_identifier)
    fields = %i[name email phone_number].map { |field| arel_table[field].matches(pattern) }
    fields << arel_table[:identifier].matches(pattern, nil, case_sensitive_identifier)
    fields.reduce(:or)
  end
end

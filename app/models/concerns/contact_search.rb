module ContactSearch
  def search_in_account(account, query, case_sensitive_identifier: false)
    pattern = "%#{query}%"
    fields = contact_fields_match(pattern, case_sensitive_identifier)
    contacts = account.contacts.where(fields).select(:id)
    notes = account.notes.where(Note.arel_table[:content].matches(pattern)).select(:contact_id)

    # Keep both trigram indexes usable and let IN handle repeated contact IDs.
    matching_ids = contacts.arel.union(:all, notes.arel)
    account.contacts.where(arel_table[:id].in(matching_ids))
  end

  private

  def contact_fields_match(pattern, case_sensitive_identifier)
    fields = %i[name email phone_number].map { |field| arel_table[field].matches(pattern) }
    fields << arel_table[:identifier].matches(pattern, nil, case_sensitive_identifier)
    fields.reduce(:or)
  end
end

class AddTrigramIndexToNotesContent < ActiveRecord::Migration[8.0]
  disable_ddl_transaction!

  def up
    add_index :notes, :content, using: :gin, opclass: :gin_trgm_ops, algorithm: :concurrently
  end

  def down
    remove_index :notes, :content, algorithm: :concurrently
  end
end

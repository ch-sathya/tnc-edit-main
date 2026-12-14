import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

// The older group-file migrations have a separate contract from the room editor.
// Keep these types scoped to the legacy services until schema history is reconciled.
// Define the row type manually since the table was just created
export type CollaborationFileRow = {
  id: string;
  group_id: string;
  name: string;
  path: string;
  content: string;
  language: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  version: number;
}

// Define the row type manually since the table was just created
export type FileChangeRow = {
  id: string;
  file_id: string;
  user_id: string;
  operation_type: string;
  position_start: number;
  position_end: number | null;
  content: string | null;
  version: number;
  timestamp: string;
  applied: boolean;
}

type Table<Row, Insert> = {
  Row: Row;
  Insert: Insert;
  Update: Partial<Row>;
  Relationships: [];
};

type GroupFileDatabase = {
  public: {
    Tables: {
      collaboration_files: Table<CollaborationFileRow, Omit<CollaborationFileRow, 'id' | 'created_at' | 'updated_at' | 'version'> & { version?: number }>;
      file_changes: Table<FileChangeRow, Omit<FileChangeRow, 'id' | 'timestamp'>>;
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
  };
};

export const groupFiles = supabase as unknown as SupabaseClient<GroupFileDatabase>;

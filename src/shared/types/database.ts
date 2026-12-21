export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string | null;
          created_at: string;
          vault_salt: string;
          library: string | null;
          library_revision: number;
          quota_bytes: number | null;
        };
        Insert: { id: string; email?: string | null; created_at?: string; vault_salt?: string };
        Update: { id?: string; email?: string | null; created_at?: string; vault_salt?: string };
        Relationships: [];
      };
      vault_envelopes: {
        Row: {
          user_id: string;
          version: number;
          primary_wrap: string;
          recovery_wrap: string;
          revision: number;
          updated_at: string;
        };
        Insert: { user_id: string; version?: number; primary_wrap: string; recovery_wrap: string; revision?: number };
        Update: { primary_wrap?: string; recovery_wrap?: string; revision?: number; updated_at?: string };
        Relationships: [];
      };
      documents: {
        Row: { id: string; user_id: string; deleting: boolean; created_at: string; updated_at: string };
        Insert: { id?: string; user_id: string; deleting?: boolean; created_at?: string; updated_at?: string };
        Update: { id?: string; user_id?: string; deleting?: boolean; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      document_versions: {
        Row: {
          id: string;
          document_id: string;
          version_number: number;
          storage_path: string;
          encrypted_metadata: string;
          iv: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          document_id: string;
          version_number: number;
          storage_path: string;
          encrypted_metadata: string;
          iv: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          document_id?: string;
          version_number?: number;
          storage_path?: string;
          encrypted_metadata?: string;
          iv?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "document_versions_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          id: string;
          user_id: string | null;
          document_id: string | null;
          action: string;
          details: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          document_id?: string | null;
          action: string;
          details?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          document_id?: string | null;
          action?: string;
          details?: Json | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      accept_delivery: {
        Args: {delivery:string; p_document_id:string; p_version_number:number; p_storage_path:string; p_iv:string; p_metadata:string};
        Returns:string;
      };
      save_library_with_trash: { Args: { expected:number; payload:string; removed:string[] }; Returns:number };
      save_library: { Args: { expected: number; payload: string }; Returns: number };
      save_vault_envelope: {
        Args: { p_expected_revision: number; p_primary: string; p_recovery: string };
        Returns: number;
      };
      vault_usage: { Args: Record<never, never>; Returns: number };
      vault_sessions: { Args: Record<never, never>; Returns: { started: string; expires: string | null }[] };
      commit_vault_version: {
        Args: {
          p_document_id: string;
          p_version_number: number;
          p_storage_path: string;
          p_iv: string;
          p_metadata: string;
        };
        Returns: string;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
}

type PublicTables = Database["public"]["Tables"];
export type TableRow<T extends keyof PublicTables> = PublicTables[T]["Row"];
export type TableInsert<T extends keyof PublicTables> = PublicTables[T]["Insert"];
export type TableUpdate<T extends keyof PublicTables> = PublicTables[T]["Update"];
export type ProfileRow = TableRow<"profiles">;
export type ProfileInsert = TableInsert<"profiles">;
export type DocumentRow = TableRow<"documents">;
export type DocumentInsert = TableInsert<"documents">;
export type DocumentVersionRow = TableRow<"document_versions">;
export type DocumentVersionInsert = TableInsert<"document_versions">;
export type AuditLogRow = TableRow<"audit_logs">;
export type AuditLogInsert = TableInsert<"audit_logs">;
export const VAULT_BUCKET = "vault_files" as const;

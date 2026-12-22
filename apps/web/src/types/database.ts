
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string | null,"id": number,"meta": Json | null,"target_id": string | null,"target_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string | null,"id"?: number,"meta"?: Json | null,"target_id"?: string | null,"target_type"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string | null,"id"?: number,"meta"?: Json | null,"target_id"?: string | null,"target_type"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"certificate_templates": {
                  Row: {
                    "background_url": string | null,"created_at": string | null,"created_by": string | null,"id": string,"institution_id": string,"is_default": boolean | null,"layout": NonNullable<Json>,"name": string,"signature_url": string | null,"signer_name": string | null,"signer_title": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "background_url"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"id"?: string,"institution_id": string,"is_default"?: boolean | null,"layout": NonNullable<Json>,"name": string,"signature_url"?: string | null,"signer_name"?: string | null,"signer_title"?: string | null
                  }
                  Update: {
                    "background_url"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"id"?: string,"institution_id"?: string,"is_default"?: boolean | null,"layout"?: NonNullable<Json>,"name"?: string,"signature_url"?: string | null,"signer_name"?: string | null,"signer_title"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificate_templates_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    }
                  ]
                },"certificates": {
                  Row: {
                    "activity_name": string,"category": Database["public"]['Enums']["cert_category"] | null,"cert_uid": string,"claimed_at": string | null,"contract_address": string | null,"created_at": string | null,"description": string | null,"doc_hash": string,"expires_at": string | null,"file_deleted_at": string | null,"file_deleted_by": string | null,"file_purged_at": string | null,"file_url": string | null,"id": string,"idempotency_key": string | null,"institution_id": string,"ipfs_cid": string | null,"issued_at": string | null,"issued_by": string | null,"metadata": Json | null,"mime_type": string | null,"revoke_reason": string | null,"revoked_at": string | null,"status": Database["public"]['Enums']["cert_status"],"student_email": string | null,"student_id": string | null,"template_id": string | null,"tx_hash_issue": string | null,"tx_hash_revoke": string | null,"visibility": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_name": string,"category"?: Database["public"]['Enums']["cert_category"] | null,"cert_uid": string,"claimed_at"?: string | null,"contract_address"?: string | null,"created_at"?: string | null,"description"?: string | null,"doc_hash": string,"expires_at"?: string | null,"file_deleted_at"?: string | null,"file_deleted_by"?: string | null,"file_purged_at"?: string | null,"file_url"?: string | null,"id"?: string,"idempotency_key"?: string | null,"institution_id": string,"ipfs_cid"?: string | null,"issued_at"?: string | null,"issued_by"?: string | null,"metadata"?: Json | null,"mime_type"?: string | null,"revoke_reason"?: string | null,"revoked_at"?: string | null,"status"?: Database["public"]['Enums']["cert_status"],"student_email"?: string | null,"student_id"?: string | null,"template_id"?: string | null,"tx_hash_issue"?: string | null,"tx_hash_revoke"?: string | null,"visibility"?: boolean
                  }
                  Update: {
                    "activity_name"?: string,"category"?: Database["public"]['Enums']["cert_category"] | null,"cert_uid"?: string,"claimed_at"?: string | null,"contract_address"?: string | null,"created_at"?: string | null,"description"?: string | null,"doc_hash"?: string,"expires_at"?: string | null,"file_deleted_at"?: string | null,"file_deleted_by"?: string | null,"file_purged_at"?: string | null,"file_url"?: string | null,"id"?: string,"idempotency_key"?: string | null,"institution_id"?: string,"ipfs_cid"?: string | null,"issued_at"?: string | null,"issued_by"?: string | null,"metadata"?: Json | null,"mime_type"?: string | null,"revoke_reason"?: string | null,"revoked_at"?: string | null,"status"?: Database["public"]['Enums']["cert_status"],"student_email"?: string | null,"student_id"?: string | null,"template_id"?: string | null,"tx_hash_issue"?: string | null,"tx_hash_revoke"?: string | null,"visibility"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificates_file_deleted_by_fkey"
      columns: ["file_deleted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_issued_by_fkey"
      columns: ["issued_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fk_template"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "certificate_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"chain_txs": {
                  Row: {
                    "attempts": number | null,"confirmed_at": string | null,"created_at": string | null,"error": string | null,"gas_used": number | null,"id": string,"kind": string,"nonce": number | null,"ref_id": string | null,"status": Database["public"]['Enums']["tx_status"],"tx_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number | null,"confirmed_at"?: string | null,"created_at"?: string | null,"error"?: string | null,"gas_used"?: number | null,"id"?: string,"kind": string,"nonce"?: number | null,"ref_id"?: string | null,"status"?: Database["public"]['Enums']["tx_status"],"tx_hash"?: string | null
                  }
                  Update: {
                    "attempts"?: number | null,"confirmed_at"?: string | null,"created_at"?: string | null,"error"?: string | null,"gas_used"?: number | null,"id"?: string,"kind"?: string,"nonce"?: number | null,"ref_id"?: string | null,"status"?: Database["public"]['Enums']["tx_status"],"tx_hash"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"institution_docs": {
                  Row: {
                    "created_at": string | null,"doc_type": string,"file_url": string,"id": string,"institution_id": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"doc_type": string,"file_url": string,"id"?: string,"institution_id": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"doc_type"?: string,"file_url"?: string,"id"?: string,"institution_id"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "institution_docs_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "institution_docs_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"institution_members": {
                  Row: {
                    "created_at": string | null,"department": string | null,"id": string,"institution_id": string,"invited_by": string | null,"joined_at": string | null,"member_role": Database["public"]['Enums']["member_role"],"status": Database["public"]['Enums']["member_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"department"?: string | null,"id"?: string,"institution_id": string,"invited_by"?: string | null,"joined_at"?: string | null,"member_role"?: Database["public"]['Enums']["member_role"],"status"?: Database["public"]['Enums']["member_status"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string | null,"department"?: string | null,"id"?: string,"institution_id"?: string,"invited_by"?: string | null,"joined_at"?: string | null,"member_role"?: Database["public"]['Enums']["member_role"],"status"?: Database["public"]['Enums']["member_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "institution_members_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "institution_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "institution_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"institutions": {
                  Row: {
                    "address": string,"approved_at": string | null,"approved_by": string | null,"contact_email": string | null,"created_at": string | null,"default_signature_path": string | null,"default_signer_name": string | null,"default_signer_title": string | null,"default_template": string | null,"description": string | null,"facebook_url": string | null,"id": string,"is_platform": boolean,"logo_url": string | null,"name": string,"owner_id": string,"status": Database["public"]['Enums']["inst_status"],"wallet_address": string | null,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"approved_at"?: string | null,"approved_by"?: string | null,"contact_email"?: string | null,"created_at"?: string | null,"default_signature_path"?: string | null,"default_signer_name"?: string | null,"default_signer_title"?: string | null,"default_template"?: string | null,"description"?: string | null,"facebook_url"?: string | null,"id"?: string,"is_platform"?: boolean,"logo_url"?: string | null,"name": string,"owner_id": string,"status"?: Database["public"]['Enums']["inst_status"],"wallet_address"?: string | null,"website"?: string | null
                  }
                  Update: {
                    "address"?: string,"approved_at"?: string | null,"approved_by"?: string | null,"contact_email"?: string | null,"created_at"?: string | null,"default_signature_path"?: string | null,"default_signer_name"?: string | null,"default_signer_title"?: string | null,"default_template"?: string | null,"description"?: string | null,"facebook_url"?: string | null,"id"?: string,"is_platform"?: boolean,"logo_url"?: string | null,"name"?: string,"owner_id"?: string,"status"?: Database["public"]['Enums']["inst_status"],"wallet_address"?: string | null,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "institutions_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "institutions_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "code": string,"created_at": string | null,"created_by": string | null,"email": string | null,"expires_at": string | null,"id": string,"institution_id": string,"max_uses": number | null,"member_role": Database["public"]['Enums']["member_role"],"used_count": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string | null,"created_by"?: string | null,"email"?: string | null,"expires_at"?: string | null,"id"?: string,"institution_id": string,"max_uses"?: number | null,"member_role"?: Database["public"]['Enums']["member_role"],"used_count"?: number | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string | null,"created_by"?: string | null,"email"?: string | null,"expires_at"?: string | null,"id"?: string,"institution_id"?: string,"max_uses"?: number | null,"member_role"?: Database["public"]['Enums']["member_role"],"used_count"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    }
                  ]
                },"issue_job_items": {
                  Row: {
                    "activity_name": string | null,"certificate_id": string | null,"description": string | null,"error": string | null,"expires_at": string | null,"id": string,"job_id": string,"recipient_email": string | null,"recipient_name": string | null,"row_no": number | null,"status": Database["public"]['Enums']["job_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_name"?: string | null,"certificate_id"?: string | null,"description"?: string | null,"error"?: string | null,"expires_at"?: string | null,"id"?: string,"job_id": string,"recipient_email"?: string | null,"recipient_name"?: string | null,"row_no"?: number | null,"status"?: Database["public"]['Enums']["job_status"]
                  }
                  Update: {
                    "activity_name"?: string | null,"certificate_id"?: string | null,"description"?: string | null,"error"?: string | null,"expires_at"?: string | null,"id"?: string,"job_id"?: string,"recipient_email"?: string | null,"recipient_name"?: string | null,"row_no"?: number | null,"status"?: Database["public"]['Enums']["job_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "issue_job_items_certificate_id_fkey"
      columns: ["certificate_id"]
isOneToOne: false
      referencedRelation: "certificates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_job_items_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "issue_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"issue_jobs": {
                  Row: {
                    "created_at": string | null,"created_by": string | null,"done": number,"failed": number,"finished_at": string | null,"id": string,"institution_id": string,"status": Database["public"]['Enums']["job_status"],"template_id": string | null,"total": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"created_by"?: string | null,"done"?: number,"failed"?: number,"finished_at"?: string | null,"id"?: string,"institution_id": string,"status"?: Database["public"]['Enums']["job_status"],"template_id"?: string | null,"total"?: number
                  }
                  Update: {
                    "created_at"?: string | null,"created_by"?: string | null,"done"?: number,"failed"?: number,"finished_at"?: string | null,"id"?: string,"institution_id"?: string,"status"?: Database["public"]['Enums']["job_status"],"template_id"?: string | null,"total"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "issue_jobs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_jobs_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_jobs_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "certificate_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"login_events": {
                  Row: {
                    "created_at": string | null,"email": string | null,"id": number,"ip": unknown,"success": boolean,"user_agent": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"email"?: string | null,"id"?: number,"ip"?: unknown,"success": boolean,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"email"?: string | null,"id"?: number,"ip"?: unknown,"success"?: boolean,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "login_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string | null,"email_sent": boolean,"id": string,"is_read": boolean,"link": string | null,"title": string,"type": Database["public"]['Enums']["notif_type"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string | null,"email_sent"?: boolean,"id"?: string,"is_read"?: boolean,"link"?: string | null,"title": string,"type": Database["public"]['Enums']["notif_type"],"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string | null,"email_sent"?: boolean,"id"?: string,"is_read"?: boolean,"link"?: string | null,"title"?: string,"type"?: Database["public"]['Enums']["notif_type"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"portfolio_items": {
                  Row: {
                    "certificate_id": string | null,"created_at": string | null,"deleted_at": string | null,"deleted_by": string | null,"doc_hash": string | null,"file_url": string,"id": string,"is_public": boolean | null,"mime_type": string | null,"review_note": string | null,"review_status": string,"reviewed_at": string | null,"reviewed_by": string | null,"reviewed_by_label": string | null,"scan_status": string,"size_bytes": number,"student_id": string,"title": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "certificate_id"?: string | null,"created_at"?: string | null,"deleted_at"?: string | null,"deleted_by"?: string | null,"doc_hash"?: string | null,"file_url": string,"id"?: string,"is_public"?: boolean | null,"mime_type"?: string | null,"review_note"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reviewed_by_label"?: string | null,"scan_status"?: string,"size_bytes"?: number,"student_id": string,"title"?: string | null
                  }
                  Update: {
                    "certificate_id"?: string | null,"created_at"?: string | null,"deleted_at"?: string | null,"deleted_by"?: string | null,"doc_hash"?: string | null,"file_url"?: string,"id"?: string,"is_public"?: boolean | null,"mime_type"?: string | null,"review_note"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reviewed_by_label"?: string | null,"scan_status"?: string,"size_bytes"?: number,"student_id"?: string,"title"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "portfolio_items_certificate_id_fkey"
      columns: ["certificate_id"]
isOneToOne: false
      referencedRelation: "certificates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "portfolio_items_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "portfolio_items_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "portfolio_items_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "address": string | null,"avatar_url": string | null,"bio": string | null,"consent_at": string | null,"consent_version": string | null,"created_at": string | null,"deleted_at": string | null,"education_level": Database["public"]['Enums']["education_level"] | null,"email": string,"first_name": string | null,"id": string,"is_active": boolean,"last_name": string | null,"last_seen_at": string | null,"notify_email": boolean,"phone": string | null,"position": string | null,"privacy": NonNullable<Json>,"role": Database["public"]['Enums']["user_role"],"share_slug": string | null,"skills": (string)[] | null,"two_factor_enabled": boolean,"university": string | null,"updated_at": string | null,"verification_rejected_at": string | null,"verified_at": string | null,"verified_by": string | null,"verified_by_label": string | null,"verified_institution_id": string | null,"visibility": Database["public"]['Enums']["profile_visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"avatar_url"?: string | null,"bio"?: string | null,"consent_at"?: string | null,"consent_version"?: string | null,"created_at"?: string | null,"deleted_at"?: string | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"email": string,"first_name"?: string | null,"id": string,"is_active"?: boolean,"last_name"?: string | null,"last_seen_at"?: string | null,"notify_email"?: boolean,"phone"?: string | null,"position"?: string | null,"privacy"?: NonNullable<Json>,"role": Database["public"]['Enums']["user_role"],"share_slug"?: string | null,"skills"?: (string)[] | null,"two_factor_enabled"?: boolean,"university"?: string | null,"updated_at"?: string | null,"verification_rejected_at"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null,"verified_by_label"?: string | null,"verified_institution_id"?: string | null,"visibility"?: Database["public"]['Enums']["profile_visibility"]
                  }
                  Update: {
                    "address"?: string | null,"avatar_url"?: string | null,"bio"?: string | null,"consent_at"?: string | null,"consent_version"?: string | null,"created_at"?: string | null,"deleted_at"?: string | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"email"?: string,"first_name"?: string | null,"id"?: string,"is_active"?: boolean,"last_name"?: string | null,"last_seen_at"?: string | null,"notify_email"?: boolean,"phone"?: string | null,"position"?: string | null,"privacy"?: NonNullable<Json>,"role"?: Database["public"]['Enums']["user_role"],"share_slug"?: string | null,"skills"?: (string)[] | null,"two_factor_enabled"?: boolean,"university"?: string | null,"updated_at"?: string | null,"verification_rejected_at"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null,"verified_by_label"?: string | null,"verified_institution_id"?: string | null,"visibility"?: Database["public"]['Enums']["profile_visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_verified_institution_id_fkey"
      columns: ["verified_institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    }
                  ]
                },"rate_limits": {
                  Row: {
                    "count": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"key": string,"window_start"?: string
                  }
                  Update: {
                    "count"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"share_links": {
                  Row: {
                    "cert_ids": (string)[],"created_at": string,"expires_at": string | null,"id": string,"item_id": string | null,"item_ids": (string)[],"last_viewed_at": string | null,"owner_id": string,"revoked_at": string | null,"token": string,"view_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cert_ids"?: (string)[],"created_at"?: string,"expires_at"?: string | null,"id"?: string,"item_id"?: string | null,"item_ids"?: (string)[],"last_viewed_at"?: string | null,"owner_id": string,"revoked_at"?: string | null,"token": string,"view_count"?: number
                  }
                  Update: {
                    "cert_ids"?: (string)[],"created_at"?: string,"expires_at"?: string | null,"id"?: string,"item_id"?: string | null,"item_ids"?: (string)[],"last_viewed_at"?: string | null,"owner_id"?: string,"revoked_at"?: string | null,"token"?: string,"view_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "share_links_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "portfolio_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "share_links_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"system_config": {
                  Row: {
                    "key": string,"updated_at": string | null,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string | null,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string | null,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"system_wallet_state": {
                  Row: {
                    "address": string,"balance_checked_at": string | null,"id": number,"last_balance_wei": number | null,"next_nonce": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"balance_checked_at"?: string | null,"id"?: number,"last_balance_wei"?: number | null,"next_nonce"?: number
                  }
                  Update: {
                    "address"?: string,"balance_checked_at"?: string | null,"id"?: number,"last_balance_wei"?: number | null,"next_nonce"?: number
                  }
                  Relationships: [
                    
                  ]
                },"verification_events": {
                  Row: {
                    "certificate_id": string | null,"created_at": string,"id": number,"method": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "certificate_id"?: string | null,"created_at"?: string,"id"?: number,"method": string,"status": string
                  }
                  Update: {
                    "certificate_id"?: string | null,"created_at"?: string,"id"?: number,"method"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "verification_events_certificate_id_fkey"
      columns: ["certificate_id"]
isOneToOne: false
      referencedRelation: "certificates"
      referencedColumns: ["id"]
    }
                  ]
                },"verification_requests": {
                  Row: {
                    "created_at": string | null,"id": string,"institution_id": string,"note": string | null,"reject_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["inst_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"id"?: string,"institution_id": string,"note"?: string | null,"reject_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["inst_status"]
                  }
                  Update: {
                    "created_at"?: string | null,"id"?: string,"institution_id"?: string,"note"?: string | null,"reject_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["inst_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "verification_requests_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "verification_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wallets": {
                  Row: {
                    "address": string,"created_at": string | null,"encrypted_private_key": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"created_at"?: string | null,"encrypted_private_key": string,"user_id": string
                  }
                  Update: {
                    "address"?: string,"created_at"?: string | null,"encrypted_private_key"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wallets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "can_issue":
{ Args: { "inst": string }; Returns: boolean
                           },
"check_rate_limit":
{ Args: { "p_key": string,"p_limit": number,"p_window": string }; Returns: boolean
                           },
"confirmed_profile_id":
{ Args: { "p_email": string }; Returns: string
                           },
"institution_people":
{ Args: { "inst": string }; Returns: {
              "avatar_url": string,"docs": Json,"name": string,"university": string,"user_id": string,"verified": boolean,"verified_by_label": string
            }[]
                           },
"institution_recipients":
{ Args: { "inst": string }; Returns: {
              "avatar_url": string,"email": string,"member_role": Database["public"]['Enums']["member_role"],"name": string,"user_id": string,"verified": boolean
            }[]
                           },
"is_inst_admin":
{ Args: { "inst": string }; Returns: boolean
                           },
"is_platform_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_member_role":
{ Args: { "inst": string }; Returns: Database["public"]['Enums']["member_role"]
                           },
"my_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["user_role"]
                           },
"otp_ok":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"register_institution":
{ Args: { "p_address": string,"p_contact_email": string,"p_name": string,"p_user": string,"p_website": string }; Returns: string
                           },
"reserve_nonce":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"reserve_nonce_at_least":
{ Args: { "p_min": number }; Returns: number
                           },
"search_public_profiles":
{ Args: { "p_query": string }; Returns: Json
                           },
"super_admin_log":
{ Args: { "p_since"?: string,"p_source"?: string }; Returns: {
              "action": string,"at": string,"id": string,"meta": Json,"source": string,"status": string,"target": string,"who": string
            }[]
                           },
"touch_last_seen":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           }
          }
          Enums: {
            "cert_category": "activity"|"academic"|"training"|"skill"|"award"|"other","cert_status": "pending"|"verified"|"revoked"|"failed"|"unclaimed","education_level": "secondary"|"higher"|"other","inst_status": "pending"|"approved"|"suspended","job_status": "queued"|"running"|"done"|"failed"|"partial","member_role": "owner"|"admin"|"issuer"|"member","member_status": "pending"|"active"|"removed","notif_type": "cert_issued"|"cert_revoked"|"institution_approved"|"institution_rejected"|"institution_suspended"|"new_verification_request"|"login_new_device"|"account_deleted"|"invited_to_institution"|"join_request"|"join_approved"|"member_role_changed"|"issue_failed"|"join_rejected","profile_visibility": "public"|"link_only"|"private","tx_status": "pending"|"confirmed"|"failed","user_role": "learner"|"educator"|"institution_admin"|"platform_admin"|"super_admin"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "cert_category": ["activity", "academic", "training", "skill", "award", "other"],"cert_status": ["pending", "verified", "revoked", "failed", "unclaimed"],"education_level": ["secondary", "higher", "other"],"inst_status": ["pending", "approved", "suspended"],"job_status": ["queued", "running", "done", "failed", "partial"],"member_role": ["owner", "admin", "issuer", "member"],"member_status": ["pending", "active", "removed"],"notif_type": ["cert_issued", "cert_revoked", "institution_approved", "institution_rejected", "institution_suspended", "new_verification_request", "login_new_device", "account_deleted", "invited_to_institution", "join_request", "join_approved", "member_role_changed", "issue_failed", "join_rejected"],"profile_visibility": ["public", "link_only", "private"],"tx_status": ["pending", "confirmed", "failed"],"user_role": ["learner", "educator", "institution_admin", "platform_admin", "super_admin"]
          }
        }
} as const

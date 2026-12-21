
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"changed_fields": (string)[] | null,"created_at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"organization_id": string,"reason": string | null,"row_id": string,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"changed_fields"?: (string)[] | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id": string,"reason"?: string | null,"row_id": string,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"changed_fields"?: (string)[] | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id"?: string,"reason"?: string | null,"row_id"?: string,"table_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"auth_failures": {
                  Row: {
                    "created_at": string,"id": number,"ip": unknown,"key_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"ip"?: unknown,"key_hash": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"ip"?: unknown,"key_hash"?: string
                  }
                  Relationships: [
                    
                  ]
                },"clock_attempts": {
                  Row: {
                    "accuracy_m": number | null,"action": string,"created_at": string,"id": string,"idempotency_key": string,"ip": unknown,"lat": number | null,"lng": number | null,"ok": boolean,"organization_id": string,"result": NonNullable<Json>,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy_m"?: number | null,"action": string,"created_at"?: string,"id"?: string,"idempotency_key": string,"ip"?: unknown,"lat"?: number | null,"lng"?: number | null,"ok": boolean,"organization_id": string,"result": NonNullable<Json>,"user_id": string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"action"?: string,"created_at"?: string,"id"?: string,"idempotency_key"?: string,"ip"?: unknown,"lat"?: number | null,"lng"?: number | null,"ok"?: boolean,"organization_id"?: string,"result"?: NonNullable<Json>,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clock_attempts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clock_attempts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cut_details": {
                  Row: {
                    "across_flats": number | null,"diameter": number | null,"heat_lot": string | null,"length": number,"log_id": string,"material_grade": string | null,"organization_id": string,"outer_diameter": number | null,"shape": Database["public"]['Enums']["stock_shape"],"thickness": number | null,"unit": Database["public"]['Enums']["length_unit"],"wall": number | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "across_flats"?: number | null,"diameter"?: number | null,"heat_lot"?: string | null,"length": number,"log_id": string,"material_grade"?: string | null,"organization_id": string,"outer_diameter"?: number | null,"shape": Database["public"]['Enums']["stock_shape"],"thickness"?: number | null,"unit"?: Database["public"]['Enums']["length_unit"],"wall"?: number | null,"width"?: number | null
                  }
                  Update: {
                    "across_flats"?: number | null,"diameter"?: number | null,"heat_lot"?: string | null,"length"?: number,"log_id"?: string,"material_grade"?: string | null,"organization_id"?: string,"outer_diameter"?: number | null,"shape"?: Database["public"]['Enums']["stock_shape"],"thickness"?: number | null,"unit"?: Database["public"]['Enums']["length_unit"],"wall"?: number | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cut_details_organization_id_log_id_fkey"
      columns: ["organization_id","log_id"]
isOneToOne: false
      referencedRelation: "production_logs"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "enabled": boolean,"key": string,"name": string,"organization_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"key": string,"name": string,"organization_id": string,"sort_order"?: number
                  }
                  Update: {
                    "enabled"?: boolean,"key"?: string,"name"?: string,"organization_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"insert_changes": {
                  Row: {
                    "changed_at": string,"changed_by": string,"created_at": string,"deleted_at": string | null,"edge_number": number,"edges_total": number,"grade": string | null,"id": string,"idempotency_key": string | null,"insert_designation": string,"kind": Database["public"]['Enums']["insert_change_kind"],"machine_id": string | null,"nose_radius": number | null,"notes": string | null,"organization_id": string,"part_id": string | null,"pieces_override": number | null,"reason": Database["public"]['Enums']["insert_change_reason"],"tool_id": string,"unit": Database["public"]['Enums']["length_unit"],"updated_at": string,"updated_by": string | null,"work_order_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string,"created_at"?: string,"deleted_at"?: string | null,"edge_number"?: number,"edges_total"?: number,"grade"?: string | null,"id"?: string,"idempotency_key"?: string | null,"insert_designation": string,"kind"?: Database["public"]['Enums']["insert_change_kind"],"machine_id"?: string | null,"nose_radius"?: number | null,"notes"?: string | null,"organization_id": string,"part_id"?: string | null,"pieces_override"?: number | null,"reason"?: Database["public"]['Enums']["insert_change_reason"],"tool_id": string,"unit"?: Database["public"]['Enums']["length_unit"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string | null
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string,"created_at"?: string,"deleted_at"?: string | null,"edge_number"?: number,"edges_total"?: number,"grade"?: string | null,"id"?: string,"idempotency_key"?: string | null,"insert_designation"?: string,"kind"?: Database["public"]['Enums']["insert_change_kind"],"machine_id"?: string | null,"nose_radius"?: number | null,"notes"?: string | null,"organization_id"?: string,"part_id"?: string | null,"pieces_override"?: number | null,"reason"?: Database["public"]['Enums']["insert_change_reason"],"tool_id"?: string,"unit"?: Database["public"]['Enums']["length_unit"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "insert_changes_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "insert_changes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "insert_changes_organization_id_machine_id_fkey"
      columns: ["organization_id","machine_id"]
isOneToOne: false
      referencedRelation: "machines"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "insert_changes_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "insert_changes_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "insert_changes_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "insert_changes_organization_id_tool_id_fkey"
      columns: ["organization_id","tool_id"]
isOneToOne: false
      referencedRelation: "tool_life_stats"
      referencedColumns: ["organization_id","tool_id"]
    },{
      foreignKeyName: "insert_changes_organization_id_tool_id_fkey"
      columns: ["organization_id","tool_id"]
isOneToOne: false
      referencedRelation: "tools"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "insert_changes_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "insert_changes_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "insert_changes_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "insert_changes_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","work_order_id","id"]
    }
                  ]
                },"inspection_characteristics": {
                  Row: {
                    "active": boolean,"balloon": string | null,"check_every_n": number | null,"created_at": string,"created_by": string | null,"id": string,"instrument": string,"is_first_run": boolean,"is_tight_tolerance": boolean,"lower_tol": number,"name": string,"nominal": number,"organization_id": string,"part_number": string,"sort_order": number,"unit": Database["public"]['Enums']["length_unit"],"updated_at": string,"updated_by": string | null,"upper_tol": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"balloon"?: string | null,"check_every_n"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"instrument"?: string,"is_first_run"?: boolean,"is_tight_tolerance"?: boolean,"lower_tol": number,"name": string,"nominal": number,"organization_id": string,"part_number": string,"sort_order"?: number,"unit"?: Database["public"]['Enums']["length_unit"],"updated_at"?: string,"updated_by"?: string | null,"upper_tol": number
                  }
                  Update: {
                    "active"?: boolean,"balloon"?: string | null,"check_every_n"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"instrument"?: string,"is_first_run"?: boolean,"is_tight_tolerance"?: boolean,"lower_tol"?: number,"name"?: string,"nominal"?: number,"organization_id"?: string,"part_number"?: string,"sort_order"?: number,"unit"?: Database["public"]['Enums']["length_unit"],"updated_at"?: string,"updated_by"?: string | null,"upper_tol"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspection_characteristics_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"inspection_measurements": {
                  Row: {
                    "acknowledged_at": string | null,"acknowledged_by": string | null,"characteristic_id": string,"deviation": number | null,"id": string,"instrument": string | null,"lower_limit": number | null,"measured": number,"nominal": number | null,"note": string | null,"organization_id": string,"record_id": string,"result": Database["public"]['Enums']["inspection_result"] | null,"upper_limit": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"characteristic_id": string,"deviation"?: number | null,"id"?: string,"instrument"?: string | null,"lower_limit"?: number | null,"measured": number,"nominal"?: number | null,"note"?: string | null,"organization_id": string,"record_id": string,"result"?: Database["public"]['Enums']["inspection_result"] | null,"upper_limit"?: number | null
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"characteristic_id"?: string,"deviation"?: number | null,"id"?: string,"instrument"?: string | null,"lower_limit"?: number | null,"measured"?: number,"nominal"?: number | null,"note"?: string | null,"organization_id"?: string,"record_id"?: string,"result"?: Database["public"]['Enums']["inspection_result"] | null,"upper_limit"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspection_measurements_organization_id_characteristic_id_fkey"
      columns: ["organization_id","characteristic_id"]
isOneToOne: false
      referencedRelation: "inspection_characteristics"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "inspection_measurements_organization_id_record_id_fkey"
      columns: ["organization_id","record_id"]
isOneToOne: false
      referencedRelation: "inspection_records"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"inspection_records": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"created_at": string,"deleted_at": string | null,"id": string,"idempotency_key": string | null,"inspected_at": string,"inspected_by": string,"machine_id": string | null,"notes": string | null,"organization_id": string,"part_id": string,"piece_number": number,"result": Database["public"]['Enums']["inspection_result"],"setup_id": string | null,"tool_id": string | null,"type": Database["public"]['Enums']["inspection_type"],"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"idempotency_key"?: string | null,"inspected_at"?: string,"inspected_by"?: string,"machine_id"?: string | null,"notes"?: string | null,"organization_id": string,"part_id": string,"piece_number"?: number,"result"?: Database["public"]['Enums']["inspection_result"],"setup_id"?: string | null,"tool_id"?: string | null,"type": Database["public"]['Enums']["inspection_type"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"idempotency_key"?: string | null,"inspected_at"?: string,"inspected_by"?: string,"machine_id"?: string | null,"notes"?: string | null,"organization_id"?: string,"part_id"?: string,"piece_number"?: number,"result"?: Database["public"]['Enums']["inspection_result"],"setup_id"?: string | null,"tool_id"?: string | null,"type"?: Database["public"]['Enums']["inspection_type"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspection_records_inspected_by_fkey"
      columns: ["inspected_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_records_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_records_organization_id_machine_id_fkey"
      columns: ["organization_id","machine_id"]
isOneToOne: false
      referencedRelation: "machines"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "inspection_records_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "inspection_records_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "inspection_records_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "inspection_records_organization_id_setup_id_fkey"
      columns: ["organization_id","setup_id"]
isOneToOne: false
      referencedRelation: "setups"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "inspection_records_organization_id_tool_id_fkey"
      columns: ["organization_id","tool_id"]
isOneToOne: false
      referencedRelation: "tool_life_stats"
      referencedColumns: ["organization_id","tool_id"]
    },{
      foreignKeyName: "inspection_records_organization_id_tool_id_fkey"
      columns: ["organization_id","tool_id"]
isOneToOne: false
      referencedRelation: "tools"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "inspection_records_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "inspection_records_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "inspection_records_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "inspection_records_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","work_order_id","id"]
    }
                  ]
                },"machine_checks": {
                  Row: {
                    "check_date": string,"checked_at": string,"checked_by": string,"clear_note": string | null,"cleared_at": string | null,"cleared_by": string | null,"created_at": string,"has_issue": boolean | null,"id": string,"idempotency_key": string | null,"items": NonNullable<Json>,"machine_id": string,"notes": string | null,"organization_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "check_date": string,"checked_at"?: string,"checked_by"?: string,"clear_note"?: string | null,"cleared_at"?: string | null,"cleared_by"?: string | null,"created_at"?: string,"has_issue"?: never,"id"?: string,"idempotency_key"?: string | null,"items": NonNullable<Json>,"machine_id": string,"notes"?: string | null,"organization_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "check_date"?: string,"checked_at"?: string,"checked_by"?: string,"clear_note"?: string | null,"cleared_at"?: string | null,"cleared_by"?: string | null,"created_at"?: string,"has_issue"?: never,"id"?: string,"idempotency_key"?: string | null,"items"?: NonNullable<Json>,"machine_id"?: string,"notes"?: string | null,"organization_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "machine_checks_checked_by_fkey"
      columns: ["checked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "machine_checks_cleared_by_fkey"
      columns: ["cleared_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "machine_checks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "machine_checks_organization_id_machine_id_fkey"
      columns: ["organization_id","machine_id"]
isOneToOne: false
      referencedRelation: "machines"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"machines": {
                  Row: {
                    "created_at": string,"created_by": string | null,"department": string,"id": string,"machine_type": string | null,"name": string,"notes": string | null,"organization_id": string,"status": Database["public"]['Enums']["machine_status"],"status_changed_at": string | null,"status_changed_by": string | null,"status_note": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"department": string,"id"?: string,"machine_type"?: string | null,"name": string,"notes"?: string | null,"organization_id": string,"status"?: Database["public"]['Enums']["machine_status"],"status_changed_at"?: string | null,"status_changed_by"?: string | null,"status_note"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"department"?: string,"id"?: string,"machine_type"?: string | null,"name"?: string,"notes"?: string | null,"organization_id"?: string,"status"?: Database["public"]['Enums']["machine_status"],"status_changed_at"?: string | null,"status_changed_by"?: string | null,"status_note"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "machines_organization_id_department_fkey"
      columns: ["organization_id","department"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["organization_id","key"]
    },{
      foreignKeyName: "machines_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "machines_status_changed_by_fkey"
      columns: ["status_changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_logs": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"description": string,"downtime_minutes": number,"id": string,"idempotency_key": string | null,"machine_id": string,"organization_id": string,"performed_on": string,"photo_path": string | null,"technician_id": string,"type": Database["public"]['Enums']["maintenance_type"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"description": string,"downtime_minutes"?: number,"id"?: string,"idempotency_key"?: string | null,"machine_id": string,"organization_id": string,"performed_on"?: string,"photo_path"?: string | null,"technician_id"?: string,"type": Database["public"]['Enums']["maintenance_type"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"description"?: string,"downtime_minutes"?: number,"id"?: string,"idempotency_key"?: string | null,"machine_id"?: string,"organization_id"?: string,"performed_on"?: string,"photo_path"?: string | null,"technician_id"?: string,"type"?: Database["public"]['Enums']["maintenance_type"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_logs_organization_id_machine_id_fkey"
      columns: ["organization_id","machine_id"]
isOneToOne: false
      referencedRelation: "machines"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "maintenance_logs_technician_id_fkey"
      columns: ["technician_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"membership_departments": {
                  Row: {
                    "department": string,"membership_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "department": string,"membership_id": string,"organization_id": string
                  }
                  Update: {
                    "department"?: string,"membership_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "membership_departments_organization_id_department_fkey"
      columns: ["organization_id","department"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["organization_id","key"]
    },{
      foreignKeyName: "membership_departments_organization_id_membership_id_fkey"
      columns: ["organization_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "active": boolean,"created_at": string,"created_by": string | null,"id": string,"invited_at": string | null,"job_title": string | null,"organization_id": string,"role": Database["public"]['Enums']["app_role"],"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invited_at"?: string | null,"job_title"?: string | null,"organization_id": string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invited_at"?: string | null,"job_title"?: string | null,"organization_id"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"org_secrets": {
                  Row: {
                    "organization_id": string,"presence_secret": string,"traveler_secret": string
                  }
                  ComputedFields: never
                  Insert: {
                    "organization_id": string,"presence_secret"?: string,"traveler_secret"?: string
                  }
                  Update: {
                    "organization_id"?: string,"presence_secret"?: string,"traveler_secret"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_secrets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"org_settings": {
                  Row: {
                    "default_length_unit": Database["public"]['Enums']["length_unit"],"geofence_mode": Database["public"]['Enums']["geofence_mode"],"inspection_warn_fraction": number,"max_accuracy_m": number,"open_entry_limit_hours": number,"organization_id": string,"presence_code_enabled": boolean,"presence_code_period_s": number,"timezone": string,"traveler_enabled": boolean,"traveler_qr_size_in": number,"traveler_require_carrier": boolean,"traveler_require_clock_in": boolean,"traveler_require_heat_lot": boolean,"traveler_stuck_hours": number,"trusted_networks": (unknown)[],"unit_system": Database["public"]['Enums']["unit_system"],"updated_at": string,"updated_by": string | null,"week_starts_on": number
                  }
                  ComputedFields: never
                  Insert: {
                    "default_length_unit"?: Database["public"]['Enums']["length_unit"],"geofence_mode"?: Database["public"]['Enums']["geofence_mode"],"inspection_warn_fraction"?: number,"max_accuracy_m"?: number,"open_entry_limit_hours"?: number,"organization_id": string,"presence_code_enabled"?: boolean,"presence_code_period_s"?: number,"timezone"?: string,"traveler_enabled"?: boolean,"traveler_qr_size_in"?: number,"traveler_require_carrier"?: boolean,"traveler_require_clock_in"?: boolean,"traveler_require_heat_lot"?: boolean,"traveler_stuck_hours"?: number,"trusted_networks"?: (unknown)[],"unit_system"?: Database["public"]['Enums']["unit_system"],"updated_at"?: string,"updated_by"?: string | null,"week_starts_on"?: number
                  }
                  Update: {
                    "default_length_unit"?: Database["public"]['Enums']["length_unit"],"geofence_mode"?: Database["public"]['Enums']["geofence_mode"],"inspection_warn_fraction"?: number,"max_accuracy_m"?: number,"open_entry_limit_hours"?: number,"organization_id"?: string,"presence_code_enabled"?: boolean,"presence_code_period_s"?: number,"timezone"?: string,"traveler_enabled"?: boolean,"traveler_qr_size_in"?: number,"traveler_require_carrier"?: boolean,"traveler_require_clock_in"?: boolean,"traveler_require_heat_lot"?: boolean,"traveler_stuck_hours"?: number,"trusted_networks"?: (unknown)[],"unit_system"?: Database["public"]['Enums']["unit_system"],"updated_at"?: string,"updated_by"?: string | null,"week_starts_on"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"slug": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"parts": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"material": string | null,"material_size": string | null,"name": string,"operations": (string)[],"organization_id": string,"part_number": string,"quantity": number | null,"revision": string | null,"updated_at": string,"updated_by": string | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"material"?: string | null,"material_size"?: string | null,"name": string,"operations"?: (string)[],"organization_id": string,"part_number": string,"quantity"?: number | null,"revision"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"material"?: string | null,"material_size"?: string | null,"name"?: string,"operations"?: (string)[],"organization_id"?: string,"part_number"?: string,"quantity"?: number | null,"revision"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "parts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parts_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"production_logs": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"department": string,"id": string,"idempotency_key": string | null,"logged_at": string,"machine_id": string | null,"notes": string | null,"operation": string | null,"organization_id": string,"part_id": string,"pieces": number,"setup_id": string | null,"updated_at": string,"updated_by": string | null,"user_id": string,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"department": string,"id"?: string,"idempotency_key"?: string | null,"logged_at"?: string,"machine_id"?: string | null,"notes"?: string | null,"operation"?: string | null,"organization_id": string,"part_id": string,"pieces": number,"setup_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"department"?: string,"id"?: string,"idempotency_key"?: string | null,"logged_at"?: string,"machine_id"?: string | null,"notes"?: string | null,"operation"?: string | null,"organization_id"?: string,"part_id"?: string,"pieces"?: number,"setup_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "production_logs_organization_id_department_fkey"
      columns: ["organization_id","department"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["organization_id","key"]
    },{
      foreignKeyName: "production_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "production_logs_organization_id_machine_id_fkey"
      columns: ["organization_id","machine_id"]
isOneToOne: false
      referencedRelation: "machines"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "production_logs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "production_logs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "production_logs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "production_logs_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "production_logs_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "production_logs_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "production_logs_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","work_order_id","id"]
    },{
      foreignKeyName: "production_logs_setup_fk"
      columns: ["organization_id","setup_id"]
isOneToOne: false
      referencedRelation: "setups"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "production_logs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"id": string,"last_org_id": string | null,"privacy_ack_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name"?: string,"id": string,"last_org_id"?: string | null,"privacy_ack_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"last_org_id"?: string | null,"privacy_ack_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_last_org_id_fkey"
      columns: ["last_org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"setup_photos": {
                  Row: {
                    "caption": string | null,"created_at": string,"id": string,"organization_id": string,"setup_id": string,"storage_path": string,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "caption"?: string | null,"created_at"?: string,"id"?: string,"organization_id": string,"setup_id": string,"storage_path": string,"uploaded_by"?: string
                  }
                  Update: {
                    "caption"?: string | null,"created_at"?: string,"id"?: string,"organization_id"?: string,"setup_id"?: string,"storage_path"?: string,"uploaded_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "setup_photos_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "setup_photos_organization_id_setup_id_fkey"
      columns: ["organization_id","setup_id"]
isOneToOne: false
      referencedRelation: "setups"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "setup_photos_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"setups": {
                  Row: {
                    "chuck": string | null,"cloned_from_id": string | null,"collet": string | null,"created_at": string,"deleted_at": string | null,"ended_at": string | null,"finalized_at": string | null,"finalized_by": string | null,"id": string,"jaw_bore_size": number | null,"jaw_type": string | null,"machine_id": string | null,"notes": string | null,"operation": string,"organization_id": string,"part_id": string,"part_number": string,"program_name": string | null,"program_revision": string | null,"set_up_by": string,"setup_date": string,"started_at": string | null,"status": Database["public"]['Enums']["setup_status"],"steady_rest": boolean,"stick_out": number | null,"stop_position": string | null,"tailstock": boolean,"tool_layout": NonNullable<Json>,"unit": Database["public"]['Enums']["length_unit"],"updated_at": string,"updated_by": string | null,"version": number,"work_order_id": string,"workholding_notes": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "chuck"?: string | null,"cloned_from_id"?: string | null,"collet"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"ended_at"?: string | null,"finalized_at"?: string | null,"finalized_by"?: string | null,"id"?: string,"jaw_bore_size"?: number | null,"jaw_type"?: string | null,"machine_id"?: string | null,"notes"?: string | null,"operation"?: string,"organization_id": string,"part_id": string,"part_number": string,"program_name"?: string | null,"program_revision"?: string | null,"set_up_by"?: string,"setup_date"?: string,"started_at"?: string | null,"status"?: Database["public"]['Enums']["setup_status"],"steady_rest"?: boolean,"stick_out"?: number | null,"stop_position"?: string | null,"tailstock"?: boolean,"tool_layout"?: NonNullable<Json>,"unit"?: Database["public"]['Enums']["length_unit"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"work_order_id": string,"workholding_notes"?: string | null
                  }
                  Update: {
                    "chuck"?: string | null,"cloned_from_id"?: string | null,"collet"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"ended_at"?: string | null,"finalized_at"?: string | null,"finalized_by"?: string | null,"id"?: string,"jaw_bore_size"?: number | null,"jaw_type"?: string | null,"machine_id"?: string | null,"notes"?: string | null,"operation"?: string,"organization_id"?: string,"part_id"?: string,"part_number"?: string,"program_name"?: string | null,"program_revision"?: string | null,"set_up_by"?: string,"setup_date"?: string,"started_at"?: string | null,"status"?: Database["public"]['Enums']["setup_status"],"steady_rest"?: boolean,"stick_out"?: number | null,"stop_position"?: string | null,"tailstock"?: boolean,"tool_layout"?: NonNullable<Json>,"unit"?: Database["public"]['Enums']["length_unit"],"updated_at"?: string,"updated_by"?: string | null,"version"?: number,"work_order_id"?: string,"workholding_notes"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "setups_organization_id_cloned_from_id_fkey"
      columns: ["organization_id","cloned_from_id"]
isOneToOne: false
      referencedRelation: "setups"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "setups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "setups_organization_id_machine_id_fkey"
      columns: ["organization_id","machine_id"]
isOneToOne: false
      referencedRelation: "machines"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "setups_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "setups_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "setups_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "setups_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "setups_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "setups_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "setups_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","work_order_id","id"]
    },{
      foreignKeyName: "setups_set_up_by_fkey"
      columns: ["set_up_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shim_logs": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"idempotency_key": string | null,"items": NonNullable<Json>,"location": Database["public"]['Enums']["shim_location"],"machine_id": string,"notes": string | null,"organization_id": string,"part_id": string | null,"reason": string | null,"recorded_at": string,"recorded_by": string,"setup_id": string | null,"tool_id": string | null,"total_thickness": number | null,"unit": Database["public"]['Enums']["length_unit"],"updated_at": string,"updated_by": string | null,"work_order_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"idempotency_key"?: string | null,"items": NonNullable<Json>,"location": Database["public"]['Enums']["shim_location"],"machine_id": string,"notes"?: string | null,"organization_id": string,"part_id"?: string | null,"reason"?: string | null,"recorded_at"?: string,"recorded_by"?: string,"setup_id"?: string | null,"tool_id"?: string | null,"total_thickness"?: never,"unit"?: Database["public"]['Enums']["length_unit"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"idempotency_key"?: string | null,"items"?: NonNullable<Json>,"location"?: Database["public"]['Enums']["shim_location"],"machine_id"?: string,"notes"?: string | null,"organization_id"?: string,"part_id"?: string | null,"reason"?: string | null,"recorded_at"?: string,"recorded_by"?: string,"setup_id"?: string | null,"tool_id"?: string | null,"total_thickness"?: never,"unit"?: Database["public"]['Enums']["length_unit"],"updated_at"?: string,"updated_by"?: string | null,"work_order_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "shim_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shim_logs_organization_id_machine_id_fkey"
      columns: ["organization_id","machine_id"]
isOneToOne: false
      referencedRelation: "machines"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "shim_logs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "shim_logs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "shim_logs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "shim_logs_organization_id_setup_id_fkey"
      columns: ["organization_id","setup_id"]
isOneToOne: false
      referencedRelation: "setups"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "shim_logs_organization_id_tool_id_fkey"
      columns: ["organization_id","tool_id"]
isOneToOne: false
      referencedRelation: "tool_life_stats"
      referencedColumns: ["organization_id","tool_id"]
    },{
      foreignKeyName: "shim_logs_organization_id_tool_id_fkey"
      columns: ["organization_id","tool_id"]
isOneToOne: false
      referencedRelation: "tools"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "shim_logs_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "shim_logs_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "shim_logs_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "shim_logs_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","work_order_id","id"]
    },{
      foreignKeyName: "shim_logs_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sites": {
                  Row: {
                    "active": boolean,"created_at": string,"created_by": string | null,"id": string,"lat": number,"lng": number,"max_accuracy_m": number | null,"name": string,"organization_id": string,"radius_m": number,"shape": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"lat": number,"lng": number,"max_accuracy_m"?: number | null,"name": string,"organization_id": string,"radius_m": number,"shape"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"lat"?: number,"lng"?: number,"max_accuracy_m"?: number | null,"name"?: string,"organization_id"?: string,"radius_m"?: number,"shape"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sites_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"time_correction_requests": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"organization_id": string,"reason": string,"requested_clock_in": string,"requested_clock_out": string | null,"status": Database["public"]['Enums']["correction_status"],"time_entry_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"organization_id": string,"reason": string,"requested_clock_in": string,"requested_clock_out"?: string | null,"status"?: Database["public"]['Enums']["correction_status"],"time_entry_id"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"organization_id"?: string,"reason"?: string,"requested_clock_in"?: string,"requested_clock_out"?: string | null,"status"?: Database["public"]['Enums']["correction_status"],"time_entry_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_correction_requests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "time_correction_requests_organization_id_time_entry_id_fkey"
      columns: ["organization_id","time_entry_id"]
isOneToOne: false
      referencedRelation: "time_entries"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "time_correction_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"time_entries": {
                  Row: {
                    "clock_in_at": string,"clock_out_at": string | null,"corrected_at": string | null,"corrected_by": string | null,"correction_reason": string | null,"created_at": string,"flags": (string)[],"id": string,"in_accuracy_m": number | null,"in_altitude": number | null,"in_device_hash": string | null,"in_distance_m": number | null,"in_heading": number | null,"in_ip": unknown,"in_lat": number | null,"in_lng": number | null,"in_user_agent": string | null,"in_verified_by": string | null,"notes": string | null,"organization_id": string,"out_accuracy_m": number | null,"out_altitude": number | null,"out_device_hash": string | null,"out_distance_m": number | null,"out_heading": number | null,"out_ip": unknown,"out_lat": number | null,"out_lng": number | null,"out_site_id": string | null,"out_user_agent": string | null,"out_verified_by": string | null,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"site_id": string | null,"status": Database["public"]['Enums']["time_entry_status"],"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clock_in_at"?: string,"clock_out_at"?: string | null,"corrected_at"?: string | null,"corrected_by"?: string | null,"correction_reason"?: string | null,"created_at"?: string,"flags"?: (string)[],"id"?: string,"in_accuracy_m"?: number | null,"in_altitude"?: number | null,"in_device_hash"?: string | null,"in_distance_m"?: number | null,"in_heading"?: number | null,"in_ip"?: unknown,"in_lat"?: number | null,"in_lng"?: number | null,"in_user_agent"?: string | null,"in_verified_by"?: string | null,"notes"?: string | null,"organization_id": string,"out_accuracy_m"?: number | null,"out_altitude"?: number | null,"out_device_hash"?: string | null,"out_distance_m"?: number | null,"out_heading"?: number | null,"out_ip"?: unknown,"out_lat"?: number | null,"out_lng"?: number | null,"out_site_id"?: string | null,"out_user_agent"?: string | null,"out_verified_by"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"site_id"?: string | null,"status"?: Database["public"]['Enums']["time_entry_status"],"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "clock_in_at"?: string,"clock_out_at"?: string | null,"corrected_at"?: string | null,"corrected_by"?: string | null,"correction_reason"?: string | null,"created_at"?: string,"flags"?: (string)[],"id"?: string,"in_accuracy_m"?: number | null,"in_altitude"?: number | null,"in_device_hash"?: string | null,"in_distance_m"?: number | null,"in_heading"?: number | null,"in_ip"?: unknown,"in_lat"?: number | null,"in_lng"?: number | null,"in_user_agent"?: string | null,"in_verified_by"?: string | null,"notes"?: string | null,"organization_id"?: string,"out_accuracy_m"?: number | null,"out_altitude"?: number | null,"out_device_hash"?: string | null,"out_distance_m"?: number | null,"out_heading"?: number | null,"out_ip"?: unknown,"out_lat"?: number | null,"out_lng"?: number | null,"out_site_id"?: string | null,"out_user_agent"?: string | null,"out_verified_by"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"site_id"?: string | null,"status"?: Database["public"]['Enums']["time_entry_status"],"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_entries_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "time_entries_organization_id_out_site_id_fkey"
      columns: ["organization_id","out_site_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "time_entries_organization_id_site_id_fkey"
      columns: ["organization_id","site_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "time_entries_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tools": {
                  Row: {
                    "active": boolean,"created_at": string,"created_by": string | null,"default_insert": string | null,"description": string,"edges_per_insert": number,"expected_life_pieces": number | null,"holder": string | null,"id": string,"machine_id": string | null,"operation": Database["public"]['Enums']["tool_operation"],"organization_id": string,"station": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"default_insert"?: string | null,"description": string,"edges_per_insert"?: number,"expected_life_pieces"?: number | null,"holder"?: string | null,"id"?: string,"machine_id"?: string | null,"operation"?: Database["public"]['Enums']["tool_operation"],"organization_id": string,"station": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"default_insert"?: string | null,"description"?: string,"edges_per_insert"?: number,"expected_life_pieces"?: number | null,"holder"?: string | null,"id"?: string,"machine_id"?: string | null,"operation"?: Database["public"]['Enums']["tool_operation"],"organization_id"?: string,"station"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tools_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tools_organization_id_machine_id_fkey"
      columns: ["organization_id","machine_id"]
isOneToOne: false
      referencedRelation: "machines"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"traveler_events": {
                  Row: {
                    "carrier": string | null,"client_event_id": string,"comment": string | null,"condition": string | null,"exception_reason": string | null,"heat_lot": string | null,"id": string,"kind": Database["public"]['Enums']["traveler_event_kind"],"location": string | null,"machine_id": string | null,"material_text": string | null,"occurred_at": string,"organization_id": string,"quantity": number | null,"scrap_quantity": number | null,"seq": number,"ship_date": string | null,"source": Database["public"]['Enums']["traveler_source"],"station": string | null,"step": Database["public"]['Enums']["traveler_step"],"supplier": string | null,"tracking_number": string | null,"user_id": string,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carrier"?: string | null,"client_event_id": string,"comment"?: string | null,"condition"?: string | null,"exception_reason"?: string | null,"heat_lot"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["traveler_event_kind"],"location"?: string | null,"machine_id"?: string | null,"material_text"?: string | null,"occurred_at"?: string,"organization_id": string,"quantity"?: number | null,"scrap_quantity"?: number | null,"seq"?: never,"ship_date"?: string | null,"source"?: Database["public"]['Enums']["traveler_source"],"station"?: string | null,"step": Database["public"]['Enums']["traveler_step"],"supplier"?: string | null,"tracking_number"?: string | null,"user_id": string,"work_order_id": string
                  }
                  Update: {
                    "carrier"?: string | null,"client_event_id"?: string,"comment"?: string | null,"condition"?: string | null,"exception_reason"?: string | null,"heat_lot"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["traveler_event_kind"],"location"?: string | null,"machine_id"?: string | null,"material_text"?: string | null,"occurred_at"?: string,"organization_id"?: string,"quantity"?: number | null,"scrap_quantity"?: number | null,"seq"?: never,"ship_date"?: string | null,"source"?: Database["public"]['Enums']["traveler_source"],"station"?: string | null,"step"?: Database["public"]['Enums']["traveler_step"],"supplier"?: string | null,"tracking_number"?: string | null,"user_id"?: string,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "traveler_events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "traveler_events_organization_id_machine_id_fkey"
      columns: ["organization_id","machine_id"]
isOneToOne: false
      referencedRelation: "machines"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "traveler_events_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "traveler_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"travelers": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"short_id": string,"token_rotated_at": string | null,"token_version": number,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"short_id": string,"token_rotated_at"?: string | null,"token_version"?: number,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"short_id"?: string,"token_rotated_at"?: string | null,"token_version"?: number,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "travelers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "travelers_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: true
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"user_devices": {
                  Row: {
                    "device_hash": string,"first_seen_at": string,"id": string,"last_seen_at": string,"organization_id": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "device_hash": string,"first_seen_at"?: string,"id"?: string,"last_seen_at"?: string,"organization_id": string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "device_hash"?: string,"first_seen_at"?: string,"id"?: string,"last_seen_at"?: string,"organization_id"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_devices_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_devices_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_order_sheets": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"deleted_by": string | null,"file_name": string,"header_mode": string,"id": string,"organization_id": string,"page_count": number,"size_bytes": number,"storage_path": string,"uploaded_by": string,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"file_name": string,"header_mode"?: string,"id"?: string,"organization_id": string,"page_count": number,"size_bytes": number,"storage_path": string,"uploaded_by"?: string,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"file_name"?: string,"header_mode"?: string,"id"?: string,"organization_id"?: string,"page_count"?: number,"size_bytes"?: number,"storage_path"?: string,"uploaded_by"?: string,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_sheets_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_sheets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_order_sheets_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_order_sheets_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_orders": {
                  Row: {
                    "created_at": string,"created_by": string | null,"customer": string | null,"due_date": string | null,"id": string,"notes": string | null,"number": string,"organization_id": string,"po_number": string | null,"quantity_ordered": number,"requires_milling": boolean,"requires_saw": boolean,"status": Database["public"]['Enums']["work_order_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"customer"?: string | null,"due_date"?: string | null,"id"?: string,"notes"?: string | null,"number": string,"organization_id": string,"po_number"?: string | null,"quantity_ordered": number,"requires_milling"?: boolean,"requires_saw"?: boolean,"status"?: Database["public"]['Enums']["work_order_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"customer"?: string | null,"due_date"?: string | null,"id"?: string,"notes"?: string | null,"number"?: string,"organization_id"?: string,"po_number"?: string | null,"quantity_ordered"?: number,"requires_milling"?: boolean,"requires_saw"?: boolean,"status"?: Database["public"]['Enums']["work_order_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_orders_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "insert_change_stats": {
                  Row: {
                    "changed_at": string,"changed_by": string,"edge_number": number,"edges_total": number,"grade": string | null,"id": string,"insert_designation": string,"is_current": boolean | null,"kind": Database["public"]['Enums']["insert_change_kind"],"machine_id": string | null,"next_changed_at": string | null,"nose_radius": number | null,"notes": string | null,"organization_id": string,"part_id": string | null,"pieces_computed": number | null,"pieces_override": number | null,"pieces_run": number | null,"reason": Database["public"]['Enums']["insert_change_reason"],"tool_id": string,"unit": Database["public"]['Enums']["length_unit"],"work_order_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "insert_changes_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "insert_changes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "insert_changes_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "insert_changes_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "insert_changes_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "insert_changes_organization_id_tool_id_fkey"
      columns: ["organization_id","tool_id"]
isOneToOne: false
      referencedRelation: "tool_life_stats"
      referencedColumns: ["organization_id","tool_id"]
    },{
      foreignKeyName: "insert_changes_organization_id_tool_id_fkey"
      columns: ["organization_id","tool_id"]
isOneToOne: false
      referencedRelation: "tools"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "insert_changes_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "insert_changes_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "insert_changes_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "insert_changes_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","work_order_id","id"]
    }
                  ]
                },"part_operation_progress": {
                  Row: {
                    "operation": string | null,"organization_id": string,"part_id": string,"pieces": number | null,"quantity_required": number | null,"seq": number | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "parts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parts_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"part_progress": {
                  Row: {
                    "organization_id": string,"part_id": string,"pieces_cut": number | null,"pieces_machined": number | null,"pieces_total": number | null,"quantity_required": number | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "parts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parts_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"production_by_department": {
                  Row: {
                    "department": string,"last_logged_at": string | null,"organization_id": string,"part_id": string,"pieces": number | null,"work_order_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "production_logs_organization_id_department_fkey"
      columns: ["organization_id","department"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["organization_id","key"]
    },{
      foreignKeyName: "production_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "production_logs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "production_logs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","part_id"]
    },{
      foreignKeyName: "production_logs_organization_id_part_id_fkey"
      columns: ["organization_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "production_logs_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "production_logs_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_operation_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "production_logs_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "part_progress"
      referencedColumns: ["organization_id","work_order_id","part_id"]
    },{
      foreignKeyName: "production_logs_part_in_wo_fk"
      columns: ["organization_id","work_order_id","part_id"]
isOneToOne: false
      referencedRelation: "parts"
      referencedColumns: ["organization_id","work_order_id","id"]
    }
                  ]
                },"tool_life_stats": {
                  Row: {
                    "avg_pieces_per_edge": number | null,"avg_pieces_per_insert": number | null,"change_count": number | null,"current_pieces": number | null,"expected_life_pieces": number | null,"last_changed_at": string | null,"life_status": string | null,"organization_id": string,"tool_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "tools_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "acknowledge_measurement":
{ Args: { "p_measurement": string }; Returns: undefined
                           },
"approve_first_run":
{ Args: { "p_record": string }; Returns: undefined
                           },
"auth_lockout_seconds":
{ Args: { "p_key_hash": string }; Returns: number
                           },
"bootstrap_organization":
{ Args: { "p_full_name": string,"p_org_name": string,"p_slug": string,"p_user_id": string }; Returns: string
                           },
"clear_auth_failures":
{ Args: { "p_key_hash": string }; Returns: undefined
                           },
"clear_machine_check":
{ Args: { "p_check": string,"p_note": string }; Returns: undefined
                           },
"clock_punch":
{ Args: { "p_accuracy": number,"p_action": string,"p_altitude": number,"p_altitude_accuracy": number,"p_device_hash": string,"p_heading": number,"p_idempotency_key": string,"p_ip": unknown,"p_lat": number,"p_lng": number,"p_org": string,"p_presence_code": string,"p_speed": number,"p_user_agent": string,"p_user_id": string }; Returns: Json
                           },
"clone_setup":
{ Args: { "p_machine"?: string,"p_part": string,"p_setup": string,"p_work_order": string }; Returns: string
                           },
"correct_time_entry":
{ Args: { "p_clock_in": string,"p_clock_out": string,"p_entry": string,"p_reason": string }; Returns: undefined
                           },
"current_presence_code":
{ Args: { "p_org": string }; Returns: Json
                           },
"decide_correction_request":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_request": string }; Returns: undefined
                           },
"flag_stale_time_entries":
{ Args: { "p_org"?: string }; Returns: number
                           },
"init_organization_defaults":
{ Args: { "p_org": string }; Returns: undefined
                           },
"log_production":
{ Args: { "p": Json }; Returns: string
                           },
"record_auth_failure":
{ Args: { "p_ip": unknown,"p_key_hash": string }; Returns: undefined
                           },
"record_inspection":
{ Args: { "p_idempotency_key": string,"p_machine": string,"p_measurements": Json,"p_notes": string,"p_org": string,"p_part": string,"p_piece_number": number,"p_setup": string,"p_tool": string,"p_type": Database["public"]['Enums']["inspection_type"],"p_work_order": string }; Returns: string
                           },
"review_time_entry":
{ Args: { "p_entry": string,"p_note"?: string }; Returns: undefined
                           },
"search_jobs":
{ Args: { "p_include_closed"?: boolean,"p_limit"?: number,"p_org": string,"p_query": string }; Returns: {
              "customer": string,"due_date": string,"part_id": string,"part_name": string,"part_number": string,"quantity": number,"status": Database["public"]['Enums']["work_order_status"],"work_order_id": string,"work_order_number": string
            }[]
                           },
"set_machine_status":
{ Args: { "p_machine": string,"p_note"?: string,"p_status": Database["public"]['Enums']["machine_status"] }; Returns: undefined
                           },
"soft_delete_record":
{ Args: { "p_id": string,"p_reason": string,"p_table": string }; Returns: undefined
                           },
"traveler_open":
{ Args: { "p_short_id": string,"p_token"?: string }; Returns: Json
                           },
"traveler_print_link":
{ Args: { "p_rotate"?: boolean,"p_work_order": string }; Returns: Json
                           },
"traveler_scan":
{ Args: { "p": Json }; Returns: Json
                           },
"traveler_state":
{ Args: { "p_work_order": string }; Returns: Json
                           },
"trust_network":
{ Args: { "p_org": string,"p_value": string }; Returns: unknown
                           },
"untrust_network":
{ Args: { "p_org": string,"p_value": unknown }; Returns: undefined
                           },
"update_production_log":
{ Args: { "p_id": string,"p_notes": string,"p_pieces": number,"p_reason": string }; Returns: undefined
                           },
"update_record":
{ Args: { "p_changes": Json,"p_id": string,"p_reason": string,"p_table": string }; Returns: undefined
                           }
          }
          Enums: {
            "app_role": "operator"|"supervisor"|"admin"|"owner","correction_status": "pending"|"approved"|"rejected","geofence_mode": "strict"|"lenient","insert_change_kind": "new_insert"|"index","insert_change_reason": "planned"|"worn"|"chipped"|"broken"|"tolerance_drift"|"other","inspection_result": "pass"|"warn"|"fail","inspection_type": "first_run"|"tight_tolerance","length_unit": "in"|"mm","machine_status": "active"|"down"|"retired"|"crashed"|"maintenance","maintenance_type": "scheduled"|"repair"|"inspection"|"lubrication","setup_status": "draft"|"final","shim_location": "tool_height"|"center_height"|"holder"|"fixture"|"chuck_jaws"|"other","stock_shape": "round"|"square"|"hex"|"flat"|"tube","time_entry_status": "open"|"closed"|"needs_review"|"corrected","tool_operation": "od_rough"|"od_finish"|"face"|"groove"|"thread"|"bore"|"drill"|"cut_off"|"other","traveler_event_kind": "confirm"|"close_step"|"override"|"reverse","traveler_source": "traveler_qr"|"station_qr"|"manual","traveler_step": "material_received"|"released_to_saw"|"cut_complete"|"ready_at_workstation"|"received_at_milling"|"received_for_shipping"|"shipped","unit_system": "imperial"|"metric","work_order_status": "open"|"in_progress"|"on_hold"|"completed"|"cancelled"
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
            "app_role": ["operator", "supervisor", "admin", "owner"],"correction_status": ["pending", "approved", "rejected"],"geofence_mode": ["strict", "lenient"],"insert_change_kind": ["new_insert", "index"],"insert_change_reason": ["planned", "worn", "chipped", "broken", "tolerance_drift", "other"],"inspection_result": ["pass", "warn", "fail"],"inspection_type": ["first_run", "tight_tolerance"],"length_unit": ["in", "mm"],"machine_status": ["active", "down", "retired", "crashed", "maintenance"],"maintenance_type": ["scheduled", "repair", "inspection", "lubrication"],"setup_status": ["draft", "final"],"shim_location": ["tool_height", "center_height", "holder", "fixture", "chuck_jaws", "other"],"stock_shape": ["round", "square", "hex", "flat", "tube"],"time_entry_status": ["open", "closed", "needs_review", "corrected"],"tool_operation": ["od_rough", "od_finish", "face", "groove", "thread", "bore", "drill", "cut_off", "other"],"traveler_event_kind": ["confirm", "close_step", "override", "reverse"],"traveler_source": ["traveler_qr", "station_qr", "manual"],"traveler_step": ["material_received", "released_to_saw", "cut_complete", "ready_at_workstation", "received_at_milling", "received_for_shipping", "shipped"],"unit_system": ["imperial", "metric"],"work_order_status": ["open", "in_progress", "on_hold", "completed", "cancelled"]
          }
        }
} as const

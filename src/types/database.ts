export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      ai_questions: {
        Row: {
          answer: string | null
          asked_at: string
          conversation_id: string
          cost_usd: number | null
          finished_at: string | null
          id: string
          model: string | null
          question: string | null
          sources: NonNullable<Json>
          status: string
          ticket: string
          tokens_in: number
          tokens_out: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          asked_at?: string
          conversation_id: string
          cost_usd?: number | null
          finished_at?: string | null
          id?: string
          model?: string | null
          question?: string | null
          sources?: NonNullable<Json>
          status?: string
          ticket?: string
          tokens_in?: number
          tokens_out?: number
          user_id: string
        }
        Update: {
          answer?: string | null
          asked_at?: string
          conversation_id?: string
          cost_usd?: number | null
          finished_at?: string | null
          id?: string
          model?: string | null
          question?: string | null
          sources?: NonNullable<Json>
          status?: string
          ticket?: string
          tokens_in?: number
          tokens_out?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_questions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: number
          metadata: Json | null
          new_data: Json | null
          old_data: Json | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: never
          metadata?: Json | null
          new_data?: Json | null
          old_data?: Json | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: never
          metadata?: Json | null
          new_data?: Json | null
          old_data?: Json | null
        }
        Relationships: []
      }
      bank_accounts: {
        Row: {
          active: boolean
          id: string
          name: string
          opening_balance: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id?: string
          name: string
          opening_balance?: number
        }
        Update: {
          active?: boolean
          id?: string
          name?: string
          opening_balance?: number
        }
        Relationships: []
      }
      brands: {
        Row: {
          active: boolean
          created_at: string
          id: string
          is_own_brand: boolean
          logo_url: string | null
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          is_own_brand?: boolean
          logo_url?: string | null
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          is_own_brand?: boolean
          logo_url?: string | null
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      buyer_profiles: {
        Row: {
          budget: number | null
          category_ids: string[]
          channels: string[]
          conditions: string[]
          created_at: string
          customer_id: string | null
          freight: string | null
          id: string
          lead_id: string | null
          looking: boolean
          max_turnover_days: number | null
          min_quantity: number | null
          notes: string | null
          payment_terms: string | null
          states: string[]
          target_margin_pct: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          budget?: number | null
          category_ids?: string[]
          channels?: string[]
          conditions?: string[]
          created_at?: string
          customer_id?: string | null
          freight?: string | null
          id?: string
          lead_id?: string | null
          looking?: boolean
          max_turnover_days?: number | null
          min_quantity?: number | null
          notes?: string | null
          payment_terms?: string | null
          states?: string[]
          target_margin_pct?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          budget?: number | null
          category_ids?: string[]
          channels?: string[]
          conditions?: string[]
          created_at?: string
          customer_id?: string | null
          freight?: string | null
          id?: string
          lead_id?: string | null
          looking?: boolean
          max_turnover_days?: number | null
          min_quantity?: number | null
          notes?: string | null
          payment_terms?: string | null
          states?: string[]
          target_margin_pct?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyer_profiles_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_profiles_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_profiles_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "v_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_profiles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          active: boolean
          audience: string
          channel: string
          code: string
          created_at: string
          created_by: string | null
          ends_on: string | null
          id: string
          name: string
          notes: string | null
          starts_on: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          audience: string
          channel: string
          code: string
          created_at?: string
          created_by?: string | null
          ends_on?: string | null
          id?: string
          name: string
          notes?: string | null
          starts_on?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          audience?: string
          channel?: string
          code?: string
          created_at?: string
          created_by?: string | null
          ends_on?: string | null
          id?: string
          name?: string
          notes?: string | null
          starts_on?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      captures: {
        Row: {
          audience: string
          campaign_id: string | null
          created_at: string
          customer_id: string | null
          details: NonNullable<Json>
          id: string
          is_new: boolean
          lead_id: string | null
          referrer: string | null
          supplier_lead_id: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          audience: string
          campaign_id?: string | null
          created_at?: string
          customer_id?: string | null
          details?: NonNullable<Json>
          id?: string
          is_new: boolean
          lead_id?: string | null
          referrer?: string | null
          supplier_lead_id?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          audience?: string
          campaign_id?: string | null
          created_at?: string
          customer_id?: string | null
          details?: NonNullable<Json>
          id?: string
          is_new?: boolean
          lead_id?: string | null
          referrer?: string | null
          supplier_lead_id?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "captures_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captures_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captures_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captures_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captures_supplier_lead_id_fkey"
            columns: ["supplier_lead_id"]
            isOneToOne: false
            referencedRelation: "supplier_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captures_supplier_lead_id_fkey"
            columns: ["supplier_lead_id"]
            isOneToOne: false
            referencedRelation: "v_supplier_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      cart_items: {
        Row: {
          added_at: string
          cart_id: string
          product_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          cart_id: string
          product_id: string
          quantity: number
        }
        Update: {
          added_at?: string
          cart_id?: string
          product_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          customer_id: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          customer_id: string
          id?: string
          updated_at?: string
        }
        Update: {
          customer_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "carts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_transactions: {
        Row: {
          amount: number
          bank_account_id: string | null
          category_id: string | null
          created_at: string
          created_by: string | null
          description: string
          id: string
          kind: Database["public"]["Enums"]["finance_kind"]
          occurred_on: string
          payable_id: string | null
          payment_id: string | null
          receivable_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_account_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          kind: Database["public"]["Enums"]["finance_kind"]
          occurred_on: string
          payable_id?: string | null
          payment_id?: string | null
          receivable_id?: string | null
        }
        Update: {
          amount?: number
          bank_account_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          kind?: Database["public"]["Enums"]["finance_kind"]
          occurred_on?: string
          payable_id?: string | null
          payment_id?: string | null
          receivable_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_transactions_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "finance_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_transactions_payable_id_fkey"
            columns: ["payable_id"]
            isOneToOne: false
            referencedRelation: "payables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_transactions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_transactions_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: false
            referencedRelation: "receivables"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          name: string
          parent_id: string | null
          segment_id: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          parent_id?: string | null
          segment_id?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          parent_id?: string | null
          segment_id?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_blocks: {
        Row: {
          created_at: string
          created_by: string | null
          hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          hash: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_blocks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_consents: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string | null
          granted: boolean
          id: number
          lead_id: string | null
          note: string | null
          origin: string
          purpose: string
          supplier_lead_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          granted: boolean
          id?: never
          lead_id?: string | null
          note?: string | null
          origin: string
          purpose: string
          supplier_lead_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          granted?: boolean
          id?: never
          lead_id?: string | null
          note?: string | null
          origin?: string
          purpose?: string
          supplier_lead_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contact_consents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_consents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_consents_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_consents_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_consents_supplier_lead_id_fkey"
            columns: ["supplier_lead_id"]
            isOneToOne: false
            referencedRelation: "supplier_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_consents_supplier_lead_id_fkey"
            columns: ["supplier_lead_id"]
            isOneToOne: false
            referencedRelation: "v_supplier_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_activities: {
        Row: {
          created_at: string
          customer_id: string | null
          description: string
          id: string
          lead_id: string | null
          next_action_at: string | null
          occurred_at: string
          opportunity_id: string | null
          supplier_lead_id: string | null
          type: Database["public"]["Enums"]["activity_type"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string | null
          description: string
          id?: string
          lead_id?: string | null
          next_action_at?: string | null
          occurred_at?: string
          opportunity_id?: string | null
          supplier_lead_id?: string | null
          type: Database["public"]["Enums"]["activity_type"]
          user_id?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          description?: string
          id?: string
          lead_id?: string | null
          next_action_at?: string | null
          occurred_at?: string
          opportunity_id?: string | null
          supplier_lead_id?: string | null
          type?: Database["public"]["Enums"]["activity_type"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_activities_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["opportunity_id"]
          },
          {
            foreignKeyName: "crm_activities_supplier_lead_id_fkey"
            columns: ["supplier_lead_id"]
            isOneToOne: false
            referencedRelation: "supplier_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_supplier_lead_id_fkey"
            columns: ["supplier_lead_id"]
            isOneToOne: false
            referencedRelation: "v_supplier_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_addresses: {
        Row: {
          city: string
          complement: string | null
          created_at: string
          customer_id: string
          district: string
          id: string
          is_billing: boolean
          is_default_shipping: boolean
          label: string
          number: string
          recipient: string
          state: string
          street: string
          updated_at: string
          zip_code: string
        }
        ComputedFields: never
        Insert: {
          city: string
          complement?: string | null
          created_at?: string
          customer_id: string
          district: string
          id?: string
          is_billing?: boolean
          is_default_shipping?: boolean
          label?: string
          number: string
          recipient: string
          state: string
          street: string
          updated_at?: string
          zip_code: string
        }
        Update: {
          city?: string
          complement?: string | null
          created_at?: string
          customer_id?: string
          district?: string
          id?: string
          is_billing?: boolean
          is_default_shipping?: boolean
          label?: string
          number?: string
          recipient?: string
          state?: string
          street?: string
          updated_at?: string
          zip_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_addresses_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_notes: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          note: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          note: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_notes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_tiers: {
        Row: {
          active: boolean
          code: string
          created_at: string
          description: string | null
          discount_percent: number
          free_shipping_threshold: number | null
          id: string
          min_order_amount: number | null
          name: string
          payment_terms_days: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          description?: string | null
          discount_percent?: number
          free_shipping_threshold?: number | null
          id?: string
          min_order_amount?: number | null
          name: string
          payment_terms_days?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          description?: string | null
          discount_percent?: number
          free_shipping_threshold?: number | null
          id?: string
          min_order_amount?: number | null
          name?: string
          payment_terms_days?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      customer_users: {
        Row: {
          created_at: string
          customer_id: string
          is_owner: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          is_owner?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          is_owner?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_users_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assigned_seller_id: string | null
          business_segment: string | null
          contact_name: string
          created_at: string
          credit_limit: number
          customer_type: Database["public"]["Enums"]["customer_type"]
          document: string
          email: string
          id: string
          last_order_at: string | null
          legal_name: string
          monthly_volume_estimate: number | null
          person_type: Database["public"]["Enums"]["person_type"]
          phone: string
          price_list_id: string | null
          segment_id: string | null
          state_registration: string | null
          status: Database["public"]["Enums"]["customer_status"]
          status_reason: string | null
          tier_id: string | null
          trade_name: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assigned_seller_id?: string | null
          business_segment?: string | null
          contact_name: string
          created_at?: string
          credit_limit?: number
          customer_type: Database["public"]["Enums"]["customer_type"]
          document: string
          email: string
          id?: string
          last_order_at?: string | null
          legal_name: string
          monthly_volume_estimate?: number | null
          person_type: Database["public"]["Enums"]["person_type"]
          phone: string
          price_list_id?: string | null
          segment_id?: string | null
          state_registration?: string | null
          status?: Database["public"]["Enums"]["customer_status"]
          status_reason?: string | null
          tier_id?: string | null
          trade_name?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assigned_seller_id?: string | null
          business_segment?: string | null
          contact_name?: string
          created_at?: string
          credit_limit?: number
          customer_type?: Database["public"]["Enums"]["customer_type"]
          document?: string
          email?: string
          id?: string
          last_order_at?: string | null
          legal_name?: string
          monthly_volume_estimate?: number | null
          person_type?: Database["public"]["Enums"]["person_type"]
          phone?: string
          price_list_id?: string | null
          segment_id?: string | null
          state_registration?: string | null
          status?: Database["public"]["Enums"]["customer_status"]
          status_reason?: string | null
          tier_id?: string | null
          trade_name?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_assigned_seller_id_fkey"
            columns: ["assigned_seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_price_list_fk"
            columns: ["price_list_id"]
            isOneToOne: false
            referencedRelation: "price_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "customer_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      data_exports: {
        Row: {
          audience: string
          created_at: string
          created_by: string
          filters: NonNullable<Json>
          id: string
          reason: string
          rows: number
        }
        ComputedFields: never
        Insert: {
          audience: string
          created_at?: string
          created_by?: string
          filters?: NonNullable<Json>
          id?: string
          reason: string
          rows: number
        }
        Update: {
          audience?: string
          created_at?: string
          created_by?: string
          filters?: NonNullable<Json>
          id?: string
          reason?: string
          rows?: number
        }
        Relationships: [
          {
            foreignKeyName: "data_exports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      discount_rules: {
        Row: {
          active: boolean
          brand_id: string | null
          category_id: string | null
          created_at: string
          customer_id: string | null
          description: string | null
          discount_percent: number
          ends_at: string | null
          id: string
          is_promotion: boolean
          min_quantity: number
          name: string
          product_id: string | null
          scope: Database["public"]["Enums"]["discount_scope"]
          starts_at: string | null
          target: Database["public"]["Enums"]["discount_target"]
          tier_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          customer_id?: string | null
          description?: string | null
          discount_percent: number
          ends_at?: string | null
          id?: string
          is_promotion?: boolean
          min_quantity?: number
          name: string
          product_id?: string | null
          scope?: Database["public"]["Enums"]["discount_scope"]
          starts_at?: string | null
          target?: Database["public"]["Enums"]["discount_target"]
          tier_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          customer_id?: string | null
          description?: string | null
          discount_percent?: number
          ends_at?: string | null
          id?: string
          is_promotion?: boolean
          min_quantity?: number
          name?: string
          product_id?: string | null
          scope?: Database["public"]["Enums"]["discount_scope"]
          starts_at?: string | null
          target?: Database["public"]["Enums"]["discount_target"]
          tier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "discount_rules_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_rules_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_rules_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "customer_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          customer_id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          product_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_categories: {
        Row: {
          active: boolean
          dre_group: string
          id: string
          kind: Database["public"]["Enums"]["finance_kind"]
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          dre_group?: string
          id?: string
          kind: Database["public"]["Enums"]["finance_kind"]
          name: string
        }
        Update: {
          active?: boolean
          dre_group?: string
          id?: string
          kind?: Database["public"]["Enums"]["finance_kind"]
          name?: string
        }
        Relationships: []
      }
      import_runs: {
        Row: {
          audience: string
          created_at: string
          created_by: string
          file_hash: string
          file_name: string
          id: string
          imported: number
          issues: NonNullable<Json>
          source: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          audience: string
          created_at?: string
          created_by?: string
          file_hash: string
          file_name: string
          id: string
          imported: number
          issues?: NonNullable<Json>
          source?: string | null
          total: number
        }
        Update: {
          audience?: string
          created_at?: string
          created_by?: string
          file_hash?: string
          file_name?: string
          id?: string
          imported?: number
          issues?: NonNullable<Json>
          source?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "import_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_count_items: {
        Row: {
          counted_at: string | null
          counted_by: string | null
          counted_qty: number | null
          expected_qty: number
          inventory_id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          counted_at?: string | null
          counted_by?: string | null
          counted_qty?: number | null
          expected_qty: number
          inventory_id: string
          product_id: string
        }
        Update: {
          counted_at?: string | null
          counted_by?: string | null
          counted_qty?: number | null
          expected_qty?: number
          inventory_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_count_items_counted_by_fkey"
            columns: ["counted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventory_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_count_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_counts: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          description: string
          id: string
          started_at: string
          started_by: string | null
          status: Database["public"]["Enums"]["inventory_status"]
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          description: string
          id?: string
          started_at?: string
          started_by?: string | null
          status?: Database["public"]["Enums"]["inventory_status"]
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          description?: string
          id?: string
          started_at?: string
          started_by?: string | null
          status?: Database["public"]["Enums"]["inventory_status"]
        }
        Relationships: [
          {
            foreignKeyName: "inventory_counts_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_counts_started_by_fkey"
            columns: ["started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          alerts_at: string | null
          blocked_at: string | null
          blocked_reason: string | null
          city: string | null
          company_name: string
          contact_kind: string | null
          contact_name: string | null
          converted_at: string | null
          converted_customer_id: string | null
          created_at: string
          discard_reason: string | null
          document: string | null
          email: string | null
          id: string
          last_contact_at: string | null
          legal_basis: string | null
          next_contact_at: string | null
          notes: string | null
          obtained_on: string | null
          owner_id: string | null
          phone: string | null
          products_sold: string | null
          purchase_potential: number | null
          rating: Database["public"]["Enums"]["lead_rating"] | null
          segment_id: string | null
          side_checked_at: string | null
          source: string | null
          state: string | null
          status: Database["public"]["Enums"]["lead_status"]
          tags: string[]
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          alerts_at?: string | null
          blocked_at?: string | null
          blocked_reason?: string | null
          city?: string | null
          company_name: string
          contact_kind?: string | null
          contact_name?: string | null
          converted_at?: string | null
          converted_customer_id?: string | null
          created_at?: string
          discard_reason?: string | null
          document?: string | null
          email?: string | null
          id?: string
          last_contact_at?: string | null
          legal_basis?: string | null
          next_contact_at?: string | null
          notes?: string | null
          obtained_on?: string | null
          owner_id?: string | null
          phone?: string | null
          products_sold?: string | null
          purchase_potential?: number | null
          rating?: Database["public"]["Enums"]["lead_rating"] | null
          segment_id?: string | null
          side_checked_at?: string | null
          source?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          tags?: string[]
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          alerts_at?: string | null
          blocked_at?: string | null
          blocked_reason?: string | null
          city?: string | null
          company_name?: string
          contact_kind?: string | null
          contact_name?: string | null
          converted_at?: string | null
          converted_customer_id?: string | null
          created_at?: string
          discard_reason?: string | null
          document?: string | null
          email?: string | null
          id?: string
          last_contact_at?: string | null
          legal_basis?: string | null
          next_contact_at?: string | null
          notes?: string | null
          obtained_on?: string | null
          owner_id?: string | null
          phone?: string | null
          products_sold?: string | null
          purchase_potential?: number | null
          rating?: Database["public"]["Enums"]["lead_rating"] | null
          segment_id?: string | null
          side_checked_at?: string | null
          source?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          tags?: string[]
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_converted_customer_id_fkey"
            columns: ["converted_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_events: {
        Row: {
          changes: Json | null
          created_at: string
          created_by: string | null
          id: number
          kind: string
          lot_id: string
          note: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          changes?: Json | null
          created_at?: string
          created_by?: string | null
          id?: never
          kind: string
          lot_id: string
          note?: string | null
          status?: string | null
        }
        Update: {
          changes?: Json | null
          created_at?: string
          created_by?: string | null
          id?: never
          kind?: string
          lot_id?: string
          note?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lot_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_lot_offers"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_events_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_lots"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_files: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          lot_id: string
          name: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          lot_id: string
          name: string
          storage_path: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          lot_id?: string
          name?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "lot_files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_files_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_files_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_lot_offers"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_files_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_lots"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_offers: {
        Row: {
          answer_note: string | null
          answer_price: number | null
          answer_quantity: number | null
          answered_at: string | null
          answered_by: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          expires_at: string | null
          id: string
          list_price: number
          note: string | null
          order_id: string | null
          product_id: string
          product_name: string
          quantity: number
          status: string
          unit: string
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_note?: string | null
          answer_price?: number | null
          answer_quantity?: number | null
          answered_at?: string | null
          answered_by?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          expires_at?: string | null
          id?: string
          list_price: number
          note?: string | null
          order_id?: string | null
          product_id: string
          product_name: string
          quantity: number
          status?: string
          unit: string
          unit_price: number
          updated_at?: string
        }
        Update: {
          answer_note?: string | null
          answer_price?: number | null
          answer_quantity?: number | null
          answered_at?: string | null
          answered_by?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          expires_at?: string | null
          id?: string
          list_price?: number
          note?: string | null
          order_id?: string | null
          product_id?: string
          product_name?: string
          quantity?: number
          status?: string
          unit?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lot_offers_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_simulations: {
        Row: {
          created_at: string
          created_by: string
          id: string
          inputs: NonNullable<Json>
          lot_id: string | null
          results: NonNullable<Json>
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          inputs: NonNullable<Json>
          lot_id?: string | null
          results: NonNullable<Json>
          title: string
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          inputs?: NonNullable<Json>
          lot_id?: string | null
          results?: NonNullable<Json>
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "lot_simulations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_simulations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_simulations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_lot_offers"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "lot_simulations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_lots"
            referencedColumns: ["id"]
          },
        ]
      }
      lots: {
        Row: {
          asking_price: number | null
          available_until: string | null
          batch_code: string | null
          blocked_channels: string[]
          blocked_cities: string[]
          blocked_states: string[]
          brand: string | null
          category_id: string | null
          certification: string | null
          city: string | null
          condition: string | null
          created_at: string
          created_by: string | null
          description: string | null
          evidence: string
          expires_on: string | null
          freight: string | null
          freight_notes: string | null
          gtin: string | null
          id: string
          legal_issue: string | null
          manufactured_on: string | null
          min_order_qty: number | null
          min_price: number | null
          notes: string | null
          number: string
          payment_terms: string | null
          quantity: number | null
          restrictions: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sku: string | null
          state: string | null
          status: string
          status_at: string
          status_note: string | null
          stock_since: string | null
          supplier_id: string
          title: string
          unit: string
          updated_at: string
          warranty: string | null
          lot_blockers: string[] | null
          lot_missing: string[] | null
          lot_specs: Json | null
          resale_text: string | null
          supplier_lot_json: Json | null
          supplier_stage: string | null
        }
        ComputedFields:
          | "lot_blockers"
          | "lot_missing"
          | "lot_specs"
          | "resale_text"
          | "supplier_lot_json"
          | "supplier_stage"
        Insert: {
          asking_price?: number | null
          available_until?: string | null
          batch_code?: string | null
          blocked_channels?: string[]
          blocked_cities?: string[]
          blocked_states?: string[]
          brand?: string | null
          category_id?: string | null
          certification?: string | null
          city?: string | null
          condition?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          evidence?: string
          expires_on?: string | null
          freight?: string | null
          freight_notes?: string | null
          gtin?: string | null
          id?: string
          legal_issue?: string | null
          manufactured_on?: string | null
          min_order_qty?: number | null
          min_price?: number | null
          notes?: string | null
          number?: string
          payment_terms?: string | null
          quantity?: number | null
          restrictions?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sku?: string | null
          state?: string | null
          status?: string
          status_at?: string
          status_note?: string | null
          stock_since?: string | null
          supplier_id: string
          title: string
          unit?: string
          updated_at?: string
          warranty?: string | null
        }
        Update: {
          asking_price?: number | null
          available_until?: string | null
          batch_code?: string | null
          blocked_channels?: string[]
          blocked_cities?: string[]
          blocked_states?: string[]
          brand?: string | null
          category_id?: string | null
          certification?: string | null
          city?: string | null
          condition?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          evidence?: string
          expires_on?: string | null
          freight?: string | null
          freight_notes?: string | null
          gtin?: string | null
          id?: string
          legal_issue?: string | null
          manufactured_on?: string | null
          min_order_qty?: number | null
          min_price?: number | null
          notes?: string | null
          number?: string
          payment_terms?: string | null
          quantity?: number | null
          restrictions?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sku?: string | null
          state?: string | null
          status?: string
          status_at?: string
          status_note?: string | null
          stock_since?: string | null
          supplier_id?: string
          title?: string
          unit?: string
          updated_at?: string
          warranty?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lots_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      market_prices: {
        Row: {
          audience: string
          condition: string
          created_at: string
          created_by: string
          equivalent: boolean
          freight: number | null
          id: string
          lot_id: string
          note: string | null
          observed_on: string
          pack_qty: number
          price: number
          seller: string
          url: string | null
          variant: string | null
        }
        ComputedFields: never
        Insert: {
          audience: string
          condition: string
          created_at?: string
          created_by?: string
          equivalent: boolean
          freight?: number | null
          id?: string
          lot_id: string
          note?: string | null
          observed_on: string
          pack_qty?: number
          price: number
          seller: string
          url?: string | null
          variant?: string | null
        }
        Update: {
          audience?: string
          condition?: string
          created_at?: string
          created_by?: string
          equivalent?: boolean
          freight?: number | null
          id?: string
          lot_id?: string
          note?: string | null
          observed_on?: string
          pack_qty?: number
          price?: number
          seller?: string
          url?: string | null
          variant?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "market_prices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_prices_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_prices_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_lot_offers"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "market_prices_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "v_lots"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_spend: {
        Row: {
          amount: number
          created_at: string
          created_by: string
          id: string
          month: string
          note: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string
          id?: string
          month: string
          note?: string | null
          source: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string
          id?: string
          month?: string
          note?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_spend_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_scripts: {
        Row: {
          active: boolean
          audience: string | null
          body: string
          created_at: string
          created_by: string | null
          field: string | null
          id: string
          kind: string
          position: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          audience?: string | null
          body: string
          created_at?: string
          created_by?: string | null
          field?: string | null
          id?: string
          kind: string
          position?: number
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          audience?: string | null
          body?: string
          created_at?: string
          created_by?: string | null
          field?: string | null
          id?: string
          kind?: string
          position?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_scripts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_deliveries: {
        Row: {
          attempts: number
          channel: Database["public"]["Enums"]["delivery_channel"]
          created_at: string
          id: string
          last_error: string | null
          notification_id: string | null
          payload: NonNullable<Json>
          recipient: string
          sent_at: string | null
          status: Database["public"]["Enums"]["delivery_status"]
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel: Database["public"]["Enums"]["delivery_channel"]
          created_at?: string
          id?: string
          last_error?: string | null
          notification_id?: string | null
          payload?: NonNullable<Json>
          recipient: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["delivery_status"]
          subject?: string | null
        }
        Update: {
          attempts?: number
          channel?: Database["public"]["Enums"]["delivery_channel"]
          created_at?: string
          id?: string
          last_error?: string | null
          notification_id?: string | null
          payload?: NonNullable<Json>
          recipient?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["delivery_status"]
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          data: Json | null
          id: string
          link: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          data?: Json | null
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: Json | null
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunities: {
        Row: {
          closed_at: string | null
          closing: boolean
          created_at: string
          customer_id: string | null
          estimated_value: number | null
          expected_close_date: string | null
          handed_at: string | null
          handoff_note: string | null
          id: string
          lead_id: string | null
          lost: boolean
          lost_reason: string | null
          order_id: string | null
          owner_id: string | null
          sdr_id: string | null
          stage_changed_at: string
          stage_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closing?: boolean
          created_at?: string
          customer_id?: string | null
          estimated_value?: number | null
          expected_close_date?: string | null
          handed_at?: string | null
          handoff_note?: string | null
          id?: string
          lead_id?: string | null
          lost?: boolean
          lost_reason?: string | null
          order_id?: string | null
          owner_id?: string | null
          sdr_id?: string | null
          stage_changed_at?: string
          stage_id: string
          title: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closing?: boolean
          created_at?: string
          customer_id?: string | null
          estimated_value?: number | null
          expected_close_date?: string | null
          handed_at?: string | null
          handoff_note?: string | null
          id?: string
          lead_id?: string | null
          lost?: boolean
          lost_reason?: string | null
          order_id?: string | null
          owner_id?: string | null
          sdr_id?: string | null
          stage_changed_at?: string
          stage_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_sdr_id_fkey"
            columns: ["sdr_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_handoffs: {
        Row: {
          closer_id: string | null
          created_at: string
          created_by: string | null
          id: number
          kind: string
          note: string
          opportunity_id: string
          sdr_id: string | null
        }
        ComputedFields: never
        Insert: {
          closer_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          kind: string
          note: string
          opportunity_id: string
          sdr_id?: string | null
        }
        Update: {
          closer_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          kind?: string
          note?: string
          opportunity_id?: string
          sdr_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_handoffs_closer_id_fkey"
            columns: ["closer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_handoffs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_handoffs_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_handoffs_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["opportunity_id"]
          },
          {
            foreignKeyName: "opportunity_handoffs_sdr_id_fkey"
            columns: ["sdr_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_stage_history: {
        Row: {
          changed_by: string | null
          created_at: string
          from_stage_id: string | null
          id: number
          opportunity_id: string
          to_stage_id: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_stage_id?: string | null
          id?: never
          opportunity_id: string
          to_stage_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_stage_id?: string | null
          id?: never
          opportunity_id?: string
          to_stage_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_stage_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_stage_history_from_stage_id_fkey"
            columns: ["from_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_stage_history_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_stage_history_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["opportunity_id"]
          },
          {
            foreignKeyName: "opportunity_stage_history_to_stage_id_fkey"
            columns: ["to_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      order_item_costs: {
        Row: {
          order_item_id: string
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          order_item_id: string
          unit_cost: number
        }
        Update: {
          order_item_id?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          applied_rule: string | null
          discount_percent: number
          id: string
          line_total: number
          order_id: string
          product_id: string
          product_name: string
          quantity: number
          resale_rule: string | null
          sku: string
          unit_list_price: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          applied_rule?: string | null
          discount_percent?: number
          id?: string
          line_total: number
          order_id: string
          product_id: string
          product_name: string
          quantity: number
          resale_rule?: string | null
          sku: string
          unit_list_price: number
          unit_price: number
        }
        Update: {
          applied_rule?: string | null
          discount_percent?: number
          id?: string
          line_total?: number
          order_id?: string
          product_id?: string
          product_name?: string
          quantity?: number
          resale_rule?: string | null
          sku?: string
          unit_list_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      order_notes: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          note: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          note: string
          order_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          note?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_by: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["order_status"] | null
          id: number
          note: string | null
          order_id: string
          to_status: Database["public"]["Enums"]["order_status"]
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          note?: string | null
          order_id: string
          to_status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          note?: string | null
          order_id?: string
          to_status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_transitions: {
        Row: {
          from_status: Database["public"]["Enums"]["order_status"]
          to_status: Database["public"]["Enums"]["order_status"]
        }
        ComputedFields: never
        Insert: {
          from_status: Database["public"]["Enums"]["order_status"]
          to_status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          from_status?: Database["public"]["Enums"]["order_status"]
          to_status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: []
      }
      orders: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          carrier: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          contact_name: string | null
          created_at: string
          customer_id: string
          customer_name: string
          customer_notes: string | null
          customer_phone: string | null
          delivered_at: string | null
          delivery_terms: string | null
          discount_total: number
          id: string
          issue_at: string | null
          number: string
          opportunity_id: string | null
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          payment_terms: string | null
          pickup: boolean
          placed_by: string | null
          proposal_id: string | null
          resale_accepted_at: string | null
          seller_id: string | null
          shipped_at: string | null
          shipping_address: NonNullable<Json>
          shipping_method: string | null
          shipping_total: number
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          tracking_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          carrier?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          contact_name?: string | null
          created_at?: string
          customer_id: string
          customer_name?: string
          customer_notes?: string | null
          customer_phone?: string | null
          delivered_at?: string | null
          delivery_terms?: string | null
          discount_total?: number
          id?: string
          issue_at?: string | null
          number?: string
          opportunity_id?: string | null
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_terms?: string | null
          pickup?: boolean
          placed_by?: string | null
          proposal_id?: string | null
          resale_accepted_at?: string | null
          seller_id?: string | null
          shipped_at?: string | null
          shipping_address?: NonNullable<Json>
          shipping_method?: string | null
          shipping_total?: number
          status?: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          tracking_code?: string | null
          updated_at?: string
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          carrier?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          contact_name?: string | null
          created_at?: string
          customer_id?: string
          customer_name?: string
          customer_notes?: string | null
          customer_phone?: string | null
          delivered_at?: string | null
          delivery_terms?: string | null
          discount_total?: number
          id?: string
          issue_at?: string | null
          number?: string
          opportunity_id?: string | null
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_terms?: string | null
          pickup?: boolean
          placed_by?: string | null
          proposal_id?: string | null
          resale_accepted_at?: string | null
          seller_id?: string | null
          shipped_at?: string | null
          shipping_address?: NonNullable<Json>
          shipping_method?: string | null
          shipping_total?: number
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number
          total?: number
          tracking_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["opportunity_id"]
          },
          {
            foreignKeyName: "orders_placed_by_fkey"
            columns: ["placed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "v_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payables: {
        Row: {
          amount: number
          category_id: string | null
          created_at: string
          created_by: string | null
          description: string
          document_ref: string | null
          due_date: string
          id: string
          installment: number
          installments: number
          paid_amount: number
          paid_at: string | null
          purchase_order_id: string | null
          status: Database["public"]["Enums"]["bill_status"]
          supplier_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          document_ref?: string | null
          due_date: string
          id?: string
          installment?: number
          installments?: number
          paid_amount?: number
          paid_at?: string | null
          purchase_order_id?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          document_ref?: string | null
          due_date?: string
          id?: string
          installment?: number
          installments?: number
          paid_amount?: number
          paid_at?: string | null
          purchase_order_id?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payables_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "finance_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payables_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payables_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payables_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payables_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_webhook_events: {
        Row: {
          error: string | null
          event_id: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          provider: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          event_id: string
          id?: string
          payload: NonNullable<Json>
          processed_at?: string | null
          provider: string
          received_at?: string
        }
        Update: {
          error?: string | null
          event_id?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          provider?: string
          received_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          boleto_barcode: string | null
          boleto_url: string | null
          created_at: string
          expires_at: string | null
          id: string
          installments: number
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          paid_at: string | null
          pix_copy_paste: string | null
          pix_qr_code: string | null
          provider: string | null
          provider_ref: string | null
          raw_response: Json | null
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          boleto_barcode?: string | null
          boleto_url?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          installments?: number
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          paid_at?: string | null
          pix_copy_paste?: string | null
          pix_qr_code?: string | null
          provider?: string | null
          provider_ref?: string | null
          raw_response?: Json | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          boleto_barcode?: string | null
          boleto_url?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          installments?: number
          method?: Database["public"]["Enums"]["payment_method"]
          order_id?: string
          paid_at?: string | null
          pix_copy_paste?: string | null
          pix_qr_code?: string | null
          provider?: string | null
          provider_ref?: string | null
          raw_response?: Json | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          code: string
          description: string
          module: string
        }
        ComputedFields: never
        Insert: {
          code: string
          description: string
          module: string
        }
        Update: {
          code?: string
          description?: string
          module?: string
        }
        Relationships: []
      }
      pipeline_stages: {
        Row: {
          closing: boolean
          code: string
          id: string
          is_lost: boolean
          is_won: boolean
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          closing?: boolean
          code: string
          id?: string
          is_lost?: boolean
          is_won?: boolean
          name: string
          sort_order: number
        }
        Update: {
          closing?: boolean
          code?: string
          id?: string
          is_lost?: boolean
          is_won?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      price_list_items: {
        Row: {
          price: number
          price_list_id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          price: number
          price_list_id: string
          product_id: string
        }
        Update: {
          price?: number
          price_list_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_list_items_price_list_id_fkey"
            columns: ["price_list_id"]
            isOneToOne: false
            referencedRelation: "price_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_list_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_list_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_list_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_list_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      price_lists: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: []
      }
      privacy_requests: {
        Row: {
          answer: string | null
          contact: string | null
          created_at: string
          due_on: string
          handled_at: string | null
          handled_by: string | null
          id: string
          kind: string
          message: string | null
          name: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          contact?: string | null
          created_at?: string
          due_on: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind: string
          message?: string | null
          name?: string | null
          status?: string
        }
        Update: {
          answer?: string | null
          contact?: string | null
          created_at?: string
          due_on?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind?: string
          message?: string | null
          name?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_requests_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      product_costs: {
        Row: {
          average_cost: number
          last_cost: number | null
          product_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          average_cost?: number
          last_cost?: number | null
          product_id: string
          updated_at?: string
        }
        Update: {
          average_cost?: number
          last_cost?: number | null
          product_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_costs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_costs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_costs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_costs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt: string | null
          created_at: string
          id: string
          product_id: string
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          alt?: string | null
          created_at?: string
          id?: string
          product_id: string
          sort_order?: number
          storage_path: string
        }
        Update: {
          alt?: string | null
          created_at?: string
          id?: string
          product_id?: string
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          accepts_offers: boolean
          active: boolean
          allow_fraction: boolean
          base_price: number
          brand_id: string | null
          category_id: string | null
          created_at: string
          description: string | null
          ean: string | null
          height_cm: number | null
          id: string
          is_featured: boolean
          launched_at: string | null
          length_cm: number | null
          lot_id: string | null
          min_order_qty: number
          min_stock: number
          name: string
          ncm: string | null
          order_multiple: number
          reserved_quantity: number
          search: unknown
          short_description: string | null
          sku: string
          slug: string
          specs: NonNullable<Json>
          stock_quantity: number
          suggested_retail_price: number | null
          unit: string
          updated_at: string
          weight_grams: number | null
          width_cm: number | null
        }
        ComputedFields: never
        Insert: {
          accepts_offers?: boolean
          active?: boolean
          allow_fraction?: boolean
          base_price: number
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          ean?: string | null
          height_cm?: number | null
          id?: string
          is_featured?: boolean
          launched_at?: string | null
          length_cm?: number | null
          lot_id?: string | null
          min_order_qty?: number
          min_stock?: number
          name: string
          ncm?: string | null
          order_multiple?: number
          reserved_quantity?: number
          search?: never
          short_description?: string | null
          sku: string
          slug: string
          specs?: NonNullable<Json>
          stock_quantity?: number
          suggested_retail_price?: number | null
          unit?: string
          updated_at?: string
          weight_grams?: number | null
          width_cm?: number | null
        }
        Update: {
          accepts_offers?: boolean
          active?: boolean
          allow_fraction?: boolean
          base_price?: number
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          ean?: string | null
          height_cm?: number | null
          id?: string
          is_featured?: boolean
          launched_at?: string | null
          length_cm?: number | null
          lot_id?: string | null
          min_order_qty?: number
          min_stock?: number
          name?: string
          ncm?: string | null
          order_multiple?: number
          reserved_quantity?: number
          search?: never
          short_description?: string | null
          sku?: string
          slug?: string
          specs?: NonNullable<Json>
          stock_quantity?: number
          suggested_retail_price?: number | null
          unit?: string
          updated_at?: string
          weight_grams?: number | null
          width_cm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "v_lot_offers"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "products_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "v_lots"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["user_kind"]
          last_seen_at: string | null
          phone: string | null
          staff_role: Database["public"]["Enums"]["staff_role"] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string
          id: string
          is_active?: boolean
          kind: Database["public"]["Enums"]["user_kind"]
          last_seen_at?: string | null
          phone?: string | null
          staff_role?: Database["public"]["Enums"]["staff_role"] | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["user_kind"]
          last_seen_at?: string | null
          phone?: string | null
          staff_role?: Database["public"]["Enums"]["staff_role"] | null
          updated_at?: string
        }
        Relationships: []
      }
      proposal_items: {
        Row: {
          id: string
          list_price: number
          position: number
          product_id: string
          proposal_id: string
          quantity: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          list_price?: number
          position?: number
          product_id: string
          proposal_id: string
          quantity: number
          unit_price: number
        }
        Update: {
          id?: string
          list_price?: number
          position?: number
          product_id?: string
          proposal_id?: string
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposal_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_items_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_items_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "v_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          approval: string | null
          approval_at: string | null
          approval_by: string | null
          approval_note: string | null
          closed_at: string | null
          closed_reason: string | null
          conditions: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          delivery_terms: string | null
          id: string
          lead_id: string | null
          number: string
          opportunity_id: string | null
          payment_terms: string | null
          replaces_id: string | null
          sent_at: string | null
          shipping_amount: number
          status: Database["public"]["Enums"]["proposal_status"]
          total: number
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          approval?: string | null
          approval_at?: string | null
          approval_by?: string | null
          approval_note?: string | null
          closed_at?: string | null
          closed_reason?: string | null
          conditions?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          delivery_terms?: string | null
          id?: string
          lead_id?: string | null
          number?: string
          opportunity_id?: string | null
          payment_terms?: string | null
          replaces_id?: string | null
          sent_at?: string | null
          shipping_amount?: number
          status?: Database["public"]["Enums"]["proposal_status"]
          total?: number
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          approval?: string | null
          approval_at?: string | null
          approval_by?: string | null
          approval_note?: string | null
          closed_at?: string | null
          closed_reason?: string | null
          conditions?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          delivery_terms?: string | null
          id?: string
          lead_id?: string | null
          number?: string
          opportunity_id?: string | null
          payment_terms?: string | null
          replaces_id?: string | null
          sent_at?: string | null
          shipping_amount?: number
          status?: Database["public"]["Enums"]["proposal_status"]
          total?: number
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proposals_approval_by_fkey"
            columns: ["approval_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["opportunity_id"]
          },
          {
            foreignKeyName: "proposals_replaces_id_fkey"
            columns: ["replaces_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_replaces_id_fkey"
            columns: ["replaces_id"]
            isOneToOne: false
            referencedRelation: "v_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      public_attempts: {
        Row: {
          created_at: string
          id: number
          visitor: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          visitor: string
        }
        Update: {
          created_at?: string
          id?: never
          visitor?: string
        }
        Relationships: []
      }
      purchase_order_items: {
        Row: {
          id: string
          product_id: string
          purchase_order_id: string
          quantity: number
          received_qty: number
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          product_id: string
          purchase_order_id: string
          quantity: number
          received_qty?: number
          unit_cost: number
        }
        Update: {
          id?: string
          product_id?: string
          purchase_order_id?: string
          quantity?: number
          received_qty?: number
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string | null
          expected_at: string | null
          freight_cost: number
          id: string
          notes: string | null
          number: string
          status: Database["public"]["Enums"]["purchase_status"]
          supplier_id: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expected_at?: string | null
          freight_cost?: number
          id?: string
          notes?: string | null
          number?: string
          status?: Database["public"]["Enums"]["purchase_status"]
          supplier_id: string
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expected_at?: string | null
          freight_cost?: number
          id?: string
          notes?: string | null
          number?: string
          status?: Database["public"]["Enums"]["purchase_status"]
          supplier_id?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      quantity_breaks: {
        Row: {
          active: boolean
          category_id: string | null
          created_at: string
          discount_percent: number
          id: string
          min_quantity: number
          product_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category_id?: string | null
          created_at?: string
          discount_percent: number
          id?: string
          min_quantity: number
          product_id?: string | null
        }
        Update: {
          active?: boolean
          category_id?: string | null
          created_at?: string
          discount_percent?: number
          id?: string
          min_quantity?: number
          product_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quantity_breaks_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quantity_breaks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quantity_breaks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quantity_breaks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quantity_breaks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      receivables: {
        Row: {
          amount: number
          category_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          description: string
          document_ref: string | null
          due_date: string
          id: string
          installment: number
          installments: number
          order_id: string | null
          paid_amount: number
          paid_at: string | null
          status: Database["public"]["Enums"]["bill_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          description: string
          document_ref?: string | null
          due_date: string
          id?: string
          installment?: number
          installments?: number
          order_id?: string | null
          paid_amount?: number
          paid_at?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          description?: string
          document_ref?: string | null
          due_date?: string
          id?: string
          installment?: number
          installments?: number
          order_id?: string | null
          paid_amount?: number
          paid_at?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "receivables_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "finance_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receivables_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receivables_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receivables_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receivables_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_log: {
        Row: {
          created_at: string
          entity_id: string
          kind: string
          occurrence: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          kind: string
          occurrence: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          kind?: string
          occurrence?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_runs: {
        Row: {
          id: number
          manual: boolean
          ran_at: string
          sent: number
        }
        ComputedFields: never
        Insert: {
          id?: never
          manual?: boolean
          ran_at?: string
          sent: number
        }
        Update: {
          id?: never
          manual?: boolean
          ran_at?: string
          sent?: number
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          permission_code: string
          role: Database["public"]["Enums"]["staff_role"]
        }
        ComputedFields: never
        Insert: {
          permission_code: string
          role: Database["public"]["Enums"]["staff_role"]
        }
        Update: {
          permission_code?: string
          role?: Database["public"]["Enums"]["staff_role"]
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_code_fkey"
            columns: ["permission_code"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["code"]
          },
        ]
      }
      sales_goals: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          period_end: string
          period_start: string
          reached_notified_at: string | null
          target_amount: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          period_end: string
          period_start: string
          reached_notified_at?: string | null
          target_amount: number
          user_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          period_end?: string
          period_start?: string
          reached_notified_at?: string | null
          target_amount?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      segments: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          description: string | null
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          is_public?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          is_public?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          average_cost_before: number | null
          balance_after: number
          created_at: string
          created_by: string | null
          id: number
          last_cost_before: number | null
          note: string | null
          product_id: string
          quantity: number
          reason: string | null
          reference_id: string | null
          reference_type: string | null
          request_id: string | null
          reversal_of: number | null
          supplier_id: string | null
          type: Database["public"]["Enums"]["stock_movement_type"]
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          average_cost_before?: number | null
          balance_after?: number
          created_at?: string
          created_by?: string | null
          id?: never
          last_cost_before?: number | null
          note?: string | null
          product_id: string
          quantity: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          request_id?: string | null
          reversal_of?: number | null
          supplier_id?: string | null
          type: Database["public"]["Enums"]["stock_movement_type"]
          unit_cost?: number | null
        }
        Update: {
          average_cost_before?: number | null
          balance_after?: number
          created_at?: string
          created_by?: string | null
          id?: never
          last_cost_before?: number | null
          note?: string | null
          product_id?: string
          quantity?: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          request_id?: string | null
          reversal_of?: number | null
          supplier_id?: string | null
          type?: Database["public"]["Enums"]["stock_movement_type"]
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reversal_of_fkey"
            columns: ["reversal_of"]
            isOneToOne: true
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_reservations: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          id: string
          note: string | null
          order_id: string | null
          product_id: string
          quantity: number
          status: string
          until: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          id?: string
          note?: string | null
          order_id?: string | null
          product_id: string
          quantity: number
          status?: string
          until?: string | null
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          id?: string
          note?: string | null
          order_id?: string | null
          product_id?: string
          quantity?: number
          status?: string
          until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_reservations_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_evaluations: {
        Row: {
          comment: string | null
          created_at: string
          delivery: number
          evaluated_by: string | null
          id: string
          price: number
          quality: number
          service: number
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          delivery: number
          evaluated_by?: string | null
          id?: string
          price: number
          quality: number
          service: number
          supplier_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          delivery?: number
          evaluated_by?: string | null
          id?: string
          price?: number
          quality?: number
          service?: number
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_evaluations_evaluated_by_fkey"
            columns: ["evaluated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_evaluations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_evaluations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_lead_history: {
        Row: {
          changed_by: string | null
          created_at: string
          from_stage: string | null
          id: number
          note: string | null
          supplier_lead_id: string
          to_stage: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_stage?: string | null
          id?: never
          note?: string | null
          supplier_lead_id: string
          to_stage: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_stage?: string | null
          id?: never
          note?: string | null
          supplier_lead_id?: string
          to_stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_lead_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_lead_history_supplier_lead_id_fkey"
            columns: ["supplier_lead_id"]
            isOneToOne: false
            referencedRelation: "supplier_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_lead_history_supplier_lead_id_fkey"
            columns: ["supplier_lead_id"]
            isOneToOne: false
            referencedRelation: "v_supplier_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_leads: {
        Row: {
          asked_value: number | null
          blocked_at: string | null
          blocked_reason: string | null
          category_id: string | null
          city: string | null
          company_name: string
          condition: string | null
          contact_kind: string | null
          contact_name: string | null
          converted_at: string | null
          created_at: string
          document: string | null
          email: string | null
          evidence: string
          evidence_note: string | null
          id: string
          idle_time: string | null
          last_contact_at: string | null
          legal_basis: string | null
          lost_reason: string | null
          next_contact_at: string | null
          notes: string | null
          obtained_on: string | null
          owner_id: string | null
          phone: string | null
          products: string | null
          quantity: number | null
          resale_note: string | null
          side_checked_at: string | null
          source: string | null
          stage: string
          stage_at: string
          state: string | null
          supplier_id: string | null
          tags: string[]
          unit: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          asked_value?: number | null
          blocked_at?: string | null
          blocked_reason?: string | null
          category_id?: string | null
          city?: string | null
          company_name: string
          condition?: string | null
          contact_kind?: string | null
          contact_name?: string | null
          converted_at?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          evidence?: string
          evidence_note?: string | null
          id?: string
          idle_time?: string | null
          last_contact_at?: string | null
          legal_basis?: string | null
          lost_reason?: string | null
          next_contact_at?: string | null
          notes?: string | null
          obtained_on?: string | null
          owner_id?: string | null
          phone?: string | null
          products?: string | null
          quantity?: number | null
          resale_note?: string | null
          side_checked_at?: string | null
          source?: string | null
          stage?: string
          stage_at?: string
          state?: string | null
          supplier_id?: string | null
          tags?: string[]
          unit?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          asked_value?: number | null
          blocked_at?: string | null
          blocked_reason?: string | null
          category_id?: string | null
          city?: string | null
          company_name?: string
          condition?: string | null
          contact_kind?: string | null
          contact_name?: string | null
          converted_at?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          evidence?: string
          evidence_note?: string | null
          id?: string
          idle_time?: string | null
          last_contact_at?: string | null
          legal_basis?: string | null
          lost_reason?: string | null
          next_contact_at?: string | null
          notes?: string | null
          obtained_on?: string | null
          owner_id?: string | null
          phone?: string | null
          products?: string | null
          quantity?: number | null
          resale_note?: string | null
          side_checked_at?: string | null
          source?: string | null
          stage?: string
          stage_at?: string
          state?: string | null
          supplier_id?: string | null
          tags?: string[]
          unit?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_leads_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_leads_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_leads_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_leads_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_negotiations: {
        Row: {
          created_at: string
          created_by: string | null
          estimated_value: number | null
          id: string
          next_action_at: string | null
          status: Database["public"]["Enums"]["supplier_negotiation_status"]
          subject: string
          supplier_id: string
          terms: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          estimated_value?: number | null
          id?: string
          next_action_at?: string | null
          status?: Database["public"]["Enums"]["supplier_negotiation_status"]
          subject: string
          supplier_id: string
          terms?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          estimated_value?: number | null
          id?: string
          next_action_at?: string | null
          status?: Database["public"]["Enums"]["supplier_negotiation_status"]
          subject?: string
          supplier_id?: string
          terms?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_negotiations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_negotiations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_negotiations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_products: {
        Row: {
          cost_price: number | null
          is_preferred: boolean
          lead_time_days: number | null
          min_quantity: number
          product_id: string
          supplier_id: string
          supplier_sku: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cost_price?: number | null
          is_preferred?: boolean
          lead_time_days?: number | null
          min_quantity?: number
          product_id: string
          supplier_id: string
          supplier_sku?: string | null
          updated_at?: string
        }
        Update: {
          cost_price?: number | null
          is_preferred?: boolean
          lead_time_days?: number | null
          min_quantity?: number
          product_id?: string
          supplier_id?: string
          supplier_sku?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_segments: {
        Row: {
          segment_id: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          segment_id: string
          supplier_id: string
        }
        Update: {
          segment_id?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_segments_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_segments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_segments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_users: {
        Row: {
          created_at: string
          supplier_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          supplier_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          supplier_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_users_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_users_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          active: boolean
          address: Json | null
          city: string | null
          commercial_conditions: string | null
          contact_name: string | null
          created_at: string
          document: string | null
          email: string | null
          id: string
          lead_time_days: number | null
          legal_name: string
          notes: string | null
          payment_terms: string | null
          phone: string | null
          products_available: string | null
          state: string | null
          trade_name: string | null
          updated_at: string
          website: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: Json | null
          city?: string | null
          commercial_conditions?: string | null
          contact_name?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          lead_time_days?: number | null
          legal_name: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          products_available?: string | null
          state?: string | null
          trade_name?: string | null
          updated_at?: string
          website?: string | null
          whatsapp?: string | null
        }
        Update: {
          active?: boolean
          address?: Json | null
          city?: string | null
          commercial_conditions?: string | null
          contact_name?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          lead_time_days?: number | null
          legal_name?: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          products_available?: string | null
          state?: string | null
          trade_name?: string | null
          updated_at?: string
          website?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assignee_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          id: string
          priority: Database["public"]["Enums"]["task_priority"]
          related_id: string | null
          related_type: string | null
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["task_priority"]
          related_id?: string | null
          related_type?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["task_priority"]
          related_id?: string | null
          related_type?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          created_at: string
          created_by: string | null
          granted: boolean
          permission_code: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          granted: boolean
          permission_code: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          granted?: boolean
          permission_code?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_permissions_permission_code_fkey"
            columns: ["permission_code"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "user_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_both_sides: {
        Row: {
          checked: boolean | null
          lead_id: string | null
          lead_name: string
          supplier_lead_id: string | null
          supplier_name: string
        }
        ComputedFields: never
        Relationships: []
      }
      v_buyers: {
        Row: {
          alerts: boolean | null
          available: boolean | null
          budget: number | null
          category_ids: string[]
          channels: string[]
          city: string | null
          conditions: string[]
          created_at: string
          customer_id: string | null
          freight: string | null
          id: string
          lead_id: string | null
          looking: boolean
          max_turnover_days: number | null
          min_quantity: number | null
          name: string | null
          notes: string | null
          owner_id: string | null
          payment_terms: string | null
          state: string | null
          states: string[]
          target_margin_pct: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "buyer_profiles_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_profiles_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_profiles_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "v_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_profiles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_catalog: {
        Row: {
          accepts_offers: boolean | null
          allow_fraction: boolean
          availability: string | null
          brand_id: string | null
          brand_name: string | null
          brand_slug: string | null
          category_id: string | null
          category_name: string | null
          category_slug: string | null
          cover_image: string | null
          created_at: string
          description: string | null
          id: string
          images: string[] | null
          is_featured: boolean
          launched_at: string | null
          min_order_qty: number
          name: string
          order_multiple: number
          public_price: number | null
          public_suggested_retail_price: number | null
          search: unknown
          search_text: string | null
          short_description: string | null
          sku: string
          slug: string
          specs: NonNullable<Json>
          unit: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      v_handoffs: {
        Row: {
          closer_id: string | null
          created_at: string
          created_by: string | null
          id: number
          kind: string
          note: string
          opportunity_id: string
          sdr_id: string | null
        }
        ComputedFields: never
        Insert: {
          closer_id?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: number | null
          kind?: string | null
          note?: string | null
          opportunity_id?: string | null
          sdr_id?: string | null
        }
        Update: {
          closer_id?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: number | null
          kind?: string | null
          note?: string | null
          opportunity_id?: string | null
          sdr_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_handoffs_closer_id_fkey"
            columns: ["closer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_handoffs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_handoffs_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_handoffs_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["opportunity_id"]
          },
          {
            foreignKeyName: "opportunity_handoffs_sdr_id_fkey"
            columns: ["sdr_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_leads: {
        Row: {
          alerts_at: string | null
          blocked_at: string | null
          blocked_reason: string | null
          city: string | null
          closing: boolean | null
          company_name: string
          contact_kind: string | null
          contact_name: string | null
          converted_customer_id: string | null
          created_at: string
          discard_reason: string | null
          document: string | null
          email: string | null
          handed_at: string | null
          handoff_note: string | null
          id: string
          last_contact_at: string | null
          legal_basis: string | null
          next_contact_at: string | null
          notes: string | null
          obtained_on: string | null
          opportunity_id: string | null
          owner_id: string | null
          owner_name: string | null
          phone: string | null
          products_sold: string | null
          purchase_potential: number | null
          rating: Database["public"]["Enums"]["lead_rating"] | null
          sdr_id: string | null
          sdr_name: string | null
          search: string | null
          segment_id: string | null
          segment_name: string | null
          source: string | null
          stage_changed_at: string | null
          stage_code: string | null
          stage_name: string | null
          stage_order: number | null
          state: string | null
          status: Database["public"]["Enums"]["lead_status"]
          tags: string[]
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "leads_converted_customer_id_fkey"
            columns: ["converted_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_sdr_id_fkey"
            columns: ["sdr_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_lot_offers: {
        Row: {
          allow_fraction: boolean | null
          answer_note: string | null
          answer_price: number | null
          answer_quantity: number | null
          answer_total: number | null
          answered_at: string | null
          answered_by: string | null
          available: number | null
          contact_name: string
          cost: number | null
          created_at: string
          customer_id: string
          customer_name: string
          customer_phone: string
          expires_at: string | null
          id: string
          list_price: number
          lot_id: string | null
          lot_number: string | null
          min_order_qty: number | null
          note: string | null
          order_id: string | null
          order_multiple: number | null
          product_id: string
          product_name: string
          quantity: number
          situation: string | null
          supplier_min: number | null
          total: number | null
          unit: string
          unit_price: number
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lot_offers_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "v_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lot_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "v_stock"
            referencedColumns: ["id"]
          },
        ]
      }
      v_lots: {
        Row: {
          asking_price: number | null
          available_until: string | null
          batch_code: string | null
          blocked_channels: string[]
          blocked_cities: string[]
          blocked_states: string[]
          blockers: string[] | null
          brand: string | null
          category_id: string | null
          category_name: string | null
          certification: string | null
          city: string | null
          condition: string | null
          cover: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          description: string | null
          evidence: string
          expires_on: string | null
          freight: string | null
          freight_notes: string | null
          gtin: string | null
          id: string
          legal_issue: string | null
          manufactured_on: string | null
          min_order_qty: number | null
          min_price: number | null
          missing: string[] | null
          notes: string | null
          number: string
          payment_terms: string | null
          quantity: number | null
          resale_rule: string | null
          restrictions: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          search: string | null
          sku: string | null
          state: string | null
          status: string
          status_at: string
          status_note: string | null
          stock_since: string | null
          supplier_id: string
          supplier_name: string | null
          title: string
          total_value: number | null
          unit: string
          updated_at: string
          warranty: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lots_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      v_orders: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          carrier: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          contact_name: string | null
          created_at: string
          customer_id: string
          customer_name: string
          customer_notes: string | null
          customer_phone: string | null
          delivered_at: string | null
          delivery_terms: string | null
          discount_total: number
          id: string
          issue_at: string | null
          issue_reason: string | null
          items_count: number
          missing_count: number
          next_due: string | null
          number: string
          open_total: number | null
          opportunity_id: string | null
          overdue_total: number
          paid_total: number
          payment: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          payment_terms: string | null
          pickup: boolean
          placed_by: string | null
          proposal_id: string | null
          proposal_number: string | null
          resale_accepted_at: string | null
          search: string | null
          seller_id: string | null
          shipped_at: string | null
          shipping_address: NonNullable<Json>
          shipping_total: number
          situation: string | null
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          tracking_code: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "orders_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["opportunity_id"]
          },
          {
            foreignKeyName: "orders_placed_by_fkey"
            columns: ["placed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "v_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_products: {
        Row: {
          active: boolean
          allow_fraction: boolean
          available_quantity: number | null
          base_price: number
          category_id: string | null
          category_name: string | null
          cost: number | null
          cost_from_purchases: boolean | null
          cover: string | null
          created_at: string
          description: string | null
          ean: string | null
          id: string
          lot_id: string | null
          margin: number | null
          min_order_qty: number
          min_stock: number
          name: string
          ncm: string | null
          parent_category_name: string | null
          reserved_quantity: number
          search: string | null
          short_description: string | null
          sku: string
          stock_quantity: number
          suggested_retail_price: number | null
          supplier_id: string | null
          supplier_name: string | null
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "v_lot_offers"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "products_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "v_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      v_proposals: {
        Row: {
          approval: string | null
          approval_at: string | null
          approval_by: string | null
          approval_note: string | null
          closed_at: string | null
          closed_reason: string | null
          conditions: string | null
          contact_name: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          delivery_terms: string | null
          discount: number | null
          document: string | null
          id: string
          items_count: number
          items_total: number
          lead_id: string | null
          list_total: number
          max_discount: number
          needs_approval: boolean | null
          number: string
          opportunity_id: string | null
          opportunity_title: string | null
          party_name: string | null
          payment_terms: string | null
          phone: string | null
          replaces_id: string | null
          search: string | null
          sent_at: string | null
          shipping_amount: number
          situation: string | null
          status: Database["public"]["Enums"]["proposal_status"]
          total: number
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "proposals_approval_by_fkey"
            columns: ["approval_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "v_leads"
            referencedColumns: ["opportunity_id"]
          },
          {
            foreignKeyName: "proposals_replaces_id_fkey"
            columns: ["replaces_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_replaces_id_fkey"
            columns: ["replaces_id"]
            isOneToOne: false
            referencedRelation: "v_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      v_stock: {
        Row: {
          active: boolean
          allow_fraction: boolean
          available_quantity: number | null
          category_id: string | null
          category_name: string | null
          cost: number | null
          cost_from_purchases: boolean | null
          cover: string | null
          id: string
          idle_since: string | null
          last_out_at: string | null
          lot_id: string | null
          min_stock: number
          name: string
          reserved_quantity: number
          search: string | null
          situation: string | null
          sku: string
          stock_quantity: number
          stock_value: number | null
          unit: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "v_lot_offers"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "products_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: true
            referencedRelation: "v_lots"
            referencedColumns: ["id"]
          },
        ]
      }
      v_supplier_leads: {
        Row: {
          asked_value: number | null
          blocked_at: string | null
          blocked_reason: string | null
          category_id: string | null
          category_name: string | null
          city: string | null
          company_name: string
          condition: string | null
          contact_kind: string | null
          contact_name: string | null
          converted_at: string | null
          created_at: string
          document: string | null
          email: string | null
          evidence: string
          evidence_note: string | null
          id: string
          idle_time: string | null
          last_contact_at: string | null
          legal_basis: string | null
          lost_reason: string | null
          next_contact_at: string | null
          notes: string | null
          obtained_on: string | null
          owner_id: string | null
          owner_name: string | null
          phone: string | null
          products: string | null
          quantity: number | null
          resale_note: string | null
          search: string | null
          source: string | null
          stage: string
          stage_at: string
          state: string | null
          supplier_id: string | null
          tags: string[]
          unit: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "supplier_leads_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_leads_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_leads_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_leads_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      v_suppliers: {
        Row: {
          active: boolean
          city: string | null
          commercial_conditions: string | null
          contact_name: string | null
          created_at: string
          document: string | null
          email: string | null
          evaluations: number | null
          id: string
          lead_time_days: number | null
          legal_name: string
          name: string
          next_action_at: string | null
          notes: string | null
          open_negotiations: number | null
          payment_terms: string | null
          phone: string | null
          products_available: string | null
          score: number | null
          search: string | null
          segment_ids: string[]
          segment_names: string[]
          state: string | null
          trade_name: string | null
          updated_at: string
          website: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          city?: string | null
          commercial_conditions?: string | null
          contact_name?: string | null
          created_at?: string | null
          document?: string | null
          email?: never
          evaluations?: never
          id?: string | null
          lead_time_days?: number | null
          legal_name?: string | null
          name?: never
          next_action_at?: never
          notes?: string | null
          open_negotiations?: never
          payment_terms?: string | null
          phone?: string | null
          products_available?: string | null
          score?: never
          search?: never
          segment_ids?: never
          segment_names?: never
          state?: string | null
          trade_name?: string | null
          updated_at?: string | null
          website?: string | null
          whatsapp?: string | null
        }
        Update: {
          active?: boolean | null
          city?: string | null
          commercial_conditions?: string | null
          contact_name?: string | null
          created_at?: string | null
          document?: string | null
          email?: never
          evaluations?: never
          id?: string | null
          lead_time_days?: number | null
          legal_name?: string | null
          name?: never
          next_action_at?: never
          notes?: string | null
          open_negotiations?: never
          payment_terms?: string | null
          phone?: string | null
          products_available?: string | null
          score?: never
          search?: never
          segment_ids?: never
          segment_names?: never
          state?: string | null
          trade_name?: string | null
          updated_at?: string | null
          website?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_resale: {
        Args: { p_order: string; p_rules: string[] }
        Returns: undefined
      }
      add_order_note: {
        Args: { p_id: string; p_note: string }
        Returns: undefined
      }
      advance_order: {
        Args: {
          p_carrier?: string
          p_from: Database["public"]["Enums"]["order_status"]
          p_id: string
          p_to: Database["public"]["Enums"]["order_status"]
          p_tracking?: string
        }
        Returns: undefined
      }
      ai_ask: {
        Args: { p_conversation: string; p_question: string }
        Returns: Json
      }
      ai_finish: {
        Args: {
          p_answer: string
          p_cost: number
          p_id: string
          p_in: number
          p_model: string
          p_out: number
          p_sources: Json
          p_status: string
          p_ticket: string
        }
        Returns: undefined
      }
      ai_forget: { Args: { p_conversation: string }; Returns: undefined }
      ai_status: { Args: Record<PropertyKey, never>; Returns: Json }
      ai_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      answer_offer: {
        Args: {
          p_days: number
          p_from: string
          p_id: string
          p_note?: string
          p_price: number
          p_quantity: number
        }
        Returns: undefined
      }
      answer_privacy_request: {
        Args: { p_answer: string; p_id: string; p_status: string }
        Returns: undefined
      }
      apply_contact_block: {
        Args: {
          p_hashes: string[]
          p_on: boolean
          p_origin: string
          p_reason: string
        }
        Returns: number
      }
      brand_by_name: { Args: { p_name: string }; Returns: string }
      buyer_demand: {
        Args: Record<PropertyKey, never>
        Returns: {
          budget: number
          category_ids: string[]
          channels: string[]
          city: string
          conditions: string[]
          min_quantity: number
          state: string
          states: string[]
        }[]
      }
      campaign_report: { Args: { p_from: string; p_to: string }; Returns: Json }
      can_assign_role: {
        Args: { p_role: Database["public"]["Enums"]["staff_role"] }
        Returns: boolean
      }
      cancel_my_order: { Args: { p_id: string }; Returns: undefined }
      cancel_order: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      category_ancestors: { Args: { p_category: string }; Returns: string[] }
      check_reminders_now: { Args: Record<PropertyKey, never>; Returns: number }
      close_offer: {
        Args: {
          p_address?: string
          p_id: string
          p_notes?: string
          p_pickup: boolean
          p_price: number
          p_quantity: number
          p_rules?: string[]
        }
        Returns: string
      }
      close_proposal: {
        Args: { p_accepted: boolean; p_id: string; p_reason?: string }
        Returns: undefined
      }
      closers: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
          role: Database["public"]["Enums"]["staff_role"]
        }[]
      }
      company_key: { Args: { p_name: string }; Returns: string }
      company_side: { Args: { p_name: string }; Returns: string }
      compute_price: {
        Args: { p_customer: string; p_product: string; p_qty?: number }
        Returns: Database["public"]["CompositeTypes"]["price_quote"]
        SetofOptions: {
          from: "*"
          to: "price_quote"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_order: {
        Args: {
          p_id: string
          p_installments: Json
          p_method: Database["public"]["Enums"]["payment_method"]
        }
        Returns: undefined
      }
      contact_hash: { Args: { p_value: string }; Returns: string }
      contact_hashes: {
        Args: { p_email: string; p_phone: string; p_whatsapp: string }
        Returns: string[]
      }
      convert_lead: {
        Args: {
          p_contact_name: string
          p_customer_type: Database["public"]["Enums"]["customer_type"]
          p_document: string
          p_email: string
          p_lead: string
          p_legal_name: string
          p_person_type: Database["public"]["Enums"]["person_type"]
          p_phone: string
          p_state_registration?: string
          p_trade_name: string
        }
        Returns: {
          already_existed: boolean
          customer_id: string
          customer_status: Database["public"]["Enums"]["customer_status"]
        }[]
      }
      convert_supplier_lead: {
        Args: {
          p_document: string
          p_id: string
          p_legal_name: string
          p_lot: boolean
        }
        Returns: Json
      }
      create_order: { Args: { p_proposal: string }; Returns: string }
      current_customer_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_customer_is_approved: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      current_supplier_id: { Args: Record<PropertyKey, never>; Returns: string }
      dashboard_commercial: {
        Args: { p_owner?: string; p_period?: string; p_segment?: string }
        Returns: Json
      }
      dashboard_sales: {
        Args: { p_owner?: string; p_period?: string; p_segment?: string }
        Returns: Json
      }
      delete_lot: { Args: { p_id: string }; Returns: string[] }
      delete_proposal: { Args: { p_id: string }; Returns: undefined }
      erase_contact: {
        Args: { p_entity: string; p_id: string; p_reason: string }
        Returns: undefined
      }
      f_unaccent: { Args: { "": string }; Returns: string }
      fill_order_stock: { Args: { p_id: string }; Returns: number }
      finish_order: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      format_brl: { Args: { p: number }; Returns: string }
      format_qty: { Args: { p: number }; Returns: string }
      goals_overview: { Args: { p_month?: string }; Returns: Json }
      has_permission: { Args: { p_code: string }; Returns: boolean }
      has_permission_for: {
        Args: { p_code: string; p_user: string }
        Returns: boolean
      }
      import_contacts: { Args: { p_rows: Json; p_run: Json }; Returns: number }
      import_lots: { Args: { p_rows: Json }; Returns: number }
      import_products: {
        Args: { p_rows: Json; p_supplier?: string }
        Returns: number
      }
      intel_customers: {
        Args: {
          p_days?: number
          p_limit?: number
          p_offset?: number
          p_owner?: string
          p_show?: string
        }
        Returns: Json
      }
      intel_products: {
        Args: {
          p_days?: number
          p_limit?: number
          p_offset?: number
          p_show?: string
        }
        Returns: Json
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_full_access_role: {
        Args: { p_role: Database["public"]["Enums"]["staff_role"] }
        Returns: boolean
      }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_valid_cnpj: { Args: { doc: string }; Returns: boolean }
      is_valid_cpf: { Args: { doc: string }; Returns: boolean }
      kpi_leads: { Args: { p_from: string; p_to: string }; Returns: Json }
      kpi_products: { Args: { p_from: string; p_to: string }; Returns: Json }
      kpi_target: { Args: { p_key: string }; Returns: number }
      lock_order: {
        Args: { p_id: string }
        Returns: {
          cancel_reason: string | null
          cancelled_at: string | null
          carrier: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          contact_name: string | null
          created_at: string
          customer_id: string
          customer_name: string
          customer_notes: string | null
          customer_phone: string | null
          delivered_at: string | null
          delivery_terms: string | null
          discount_total: number
          id: string
          issue_at: string | null
          number: string
          opportunity_id: string | null
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          payment_terms: string | null
          pickup: boolean
          placed_by: string | null
          proposal_id: string | null
          resale_accepted_at: string | null
          seller_id: string | null
          shipped_at: string | null
          shipping_address: NonNullable<Json>
          shipping_method: string | null
          shipping_total: number
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          tracking_code: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      log_action: {
        Args: {
          p_action: string
          p_entity: string
          p_entity_id: string
          p_metadata?: Json
        }
        Returns: undefined
      }
      log_order: { Args: { p_id: string; p_text: string }; Returns: undefined }
      log_proposal: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["proposals"]["Row"],
            Database["public"]["Tables"]["proposals"]["ComputedFields"]
          >
          p_text: string
        }
        Returns: undefined
      }
      lot_blockers: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["lots"]["Row"],
            Database["public"]["Tables"]["lots"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      lot_missing: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["lots"]["Row"],
            Database["public"]["Tables"]["lots"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      lot_on_sale: { Args: { p_lot: string }; Returns: boolean }
      lot_specs: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["lots"]["Row"],
            Database["public"]["Tables"]["lots"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      lot_to: {
        Args: { p_id: string; p_note: string; p_to: string }
        Returns: undefined
      }
      lot_to_store: { Args: { p_data: Json; p_lot: string }; Returns: string }
      lots_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      make_offer: {
        Args: {
          p_note?: string
          p_price: number
          p_product: string
          p_quantity: number
        }
        Returns: string
      }
      min_order_amount_for: { Args: { p_customer: string }; Returns: number }
      my_cart: { Args: Record<PropertyKey, never>; Returns: Json }
      my_min_order_amount: { Args: Record<PropertyKey, never>; Returns: number }
      my_permissions: { Args: Record<PropertyKey, never>; Returns: string[] }
      my_price: {
        Args: { p_product: string; p_qty?: number }
        Returns: Database["public"]["CompositeTypes"]["price_quote"]
        SetofOptions: {
          from: "*"
          to: "price_quote"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      my_prices: {
        Args: { p_products: string[] }
        Returns: Database["public"]["CompositeTypes"]["price_quote"][]
        SetofOptions: {
          from: "*"
          to: "price_quote"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      my_supplier: { Args: Record<PropertyKey, never>; Returns: Json }
      next_product_sku: { Args: Record<PropertyKey, never>; Returns: string }
      normalize_document: { Args: { doc: string }; Returns: string }
      notify_staff: {
        Args: {
          p_body?: string
          p_data?: Json
          p_link?: string
          p_permission: string
          p_title: string
          p_type: string
        }
        Returns: number
      }
      notify_user: {
        Args: {
          p_body?: string
          p_data?: Json
          p_link?: string
          p_title: string
          p_type: string
          p_user: string
        }
        Returns: undefined
      }
      open_order_issue: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      orders_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      pass_to_closer: {
        Args: { p_closer: string; p_note: string; p_opportunity: string }
        Returns: undefined
      }
      pipeline_board: {
        Args: {
          p_limit?: number
          p_owner?: string
          p_search?: string
          p_segment?: string
        }
        Returns: {
          city: string
          closing: boolean
          company_name: string
          contact_name: string
          customer_id: string
          estimated_value: number
          handoff_note: string
          id: string
          lead_id: string
          lost_reason: string
          next_contact_at: string
          owner_id: string
          owner_name: string
          owner_sells: boolean
          rating: Database["public"]["Enums"]["lead_rating"]
          sdr_name: string
          segment_name: string
          stage_changed_at: string
          stage_count: number
          stage_id: string
          stage_value: number
          state: string
          title: string
        }[]
      }
      place_order: {
        Args: {
          p_address?: string
          p_expected: number
          p_notes?: string
          p_pickup: boolean
          p_rules?: string[]
        }
        Returns: string
      }
      privacy_matches: {
        Args: { p_request: string }
        Returns: {
          blocked: boolean
          contact: string
          converted: boolean
          entity: string
          id: string
          name: string
          since: string
        }[]
      }
      proposal_discount_limit: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      proposals_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      public_allow: { Args: { p_visitor: string }; Returns: boolean }
      public_capture: {
        Args: {
          p_audience: string
          p_data: Json
          p_track: Json
          p_visitor: string
        }
        Returns: string
      }
      public_categories: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      public_privacy_request: {
        Args: { p_data: Json; p_visitor: string }
        Returns: string
      }
      public_setting: { Args: { p_key: string }; Returns: Json }
      public_text: {
        Args: { p: Json; p_key: string; p_max: number }
        Returns: string
      }
      quote_for_customer: {
        Args: { p_customer: string; p_product: string; p_qty?: number }
        Returns: Database["public"]["CompositeTypes"]["price_quote"]
        SetofOptions: {
          from: "*"
          to: "price_quote"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      quote_items: {
        Args: { p_customer: string; p_items: Json; p_opportunity: string }
        Returns: {
          price: number
          product_id: string
        }[]
      }
      recalc_proposal: { Args: { p_id: string }; Returns: undefined }
      receive_payment: {
        Args: { p_amount: number; p_date?: string; p_receivable: string }
        Returns: undefined
      }
      refuse_offer: {
        Args: { p_from: string; p_id: string; p_note?: string }
        Returns: undefined
      }
      register_stock: {
        Args: {
          p_kind: string
          p_note?: string
          p_product: string
          p_quantity: number
          p_reason?: string
          p_request?: string
          p_supplier?: string
          p_unit_cost?: number
        }
        Returns: number
      }
      release_order_stock: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      release_reservation: { Args: { p_id: string }; Returns: undefined }
      reminder_items: {
        Args: { p_today: string }
        Returns: {
          body: string
          entity_id: string
          fallback: string
          kind: string
          link: string
          name: string
          need: string
          occurrence: string
          owner_id: string
          title: string
        }[]
      }
      reopen_proposal: { Args: { p_id: string }; Returns: undefined }
      repeat_order: { Args: { p_id: string }; Returns: Json }
      report_finance: {
        Args: {
          p_from: string
          p_limit?: number
          p_show?: string
          p_to: string
        }
        Returns: Json
      }
      report_guard: {
        Args: { p_from: string; p_needs: string[]; p_to: string }
        Returns: undefined
      }
      report_sales: {
        Args: {
          p_from: string
          p_group?: string
          p_limit?: number
          p_owner?: string
          p_to: string
        }
        Returns: Json
      }
      report_stock: {
        Args: {
          p_from: string
          p_limit?: number
          p_show?: string
          p_to: string
        }
        Returns: Json
      }
      report_team: { Args: { p_from: string; p_to: string }; Returns: Json }
      resale_block: {
        Args: { p_address?: Json; p_customer: string; p_lot: string }
        Returns: string
      }
      resale_place_blocked: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["lots"]["Row"],
            Database["public"]["Tables"]["lots"]["ComputedFields"]
          >
          p_city: string
          p_state: string
        }
        Returns: boolean
      }
      resale_rules: {
        Args: { p_customer?: string; p_products: string[] }
        Returns: {
          blocked: string
          product_id: string
          rule: string
        }[]
      }
      resale_text: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["lots"]["Row"],
            Database["public"]["Tables"]["lots"]["ComputedFields"]
          >
        }
        Returns: string
      }
      reserve_order: { Args: { p_id: string }; Returns: number }
      reserve_stock: {
        Args: {
          p_customer?: string
          p_note?: string
          p_product: string
          p_quantity: number
          p_until?: string
        }
        Returns: string
      }
      resolve_order_issue: {
        Args: { p_id: string; p_note: string; p_returned?: boolean }
        Returns: undefined
      }
      return_to_sdr: {
        Args: { p_opportunity: string; p_reason: string }
        Returns: undefined
      }
      review_proposal: {
        Args: { p_approve: boolean; p_id: string; p_note?: string }
        Returns: undefined
      }
      revise_proposal: { Args: { p_id: string }; Returns: string }
      run_reminders: { Args: { p_manual?: boolean }; Returns: number }
      save_goals: {
        Args: { p_goals: Json; p_month: string }
        Returns: undefined
      }
      save_lot: { Args: { p_data: Json; p_id: string }; Returns: string }
      save_product: {
        Args: { p_data: Json; p_id: string; p_supplier?: string }
        Returns: string
      }
      save_product_supplier: {
        Args: { p_data: Json; p_product: string; p_supplier: string }
        Returns: undefined
      }
      save_proposal: { Args: { p_data: Json; p_id: string }; Returns: string }
      save_supplier: {
        Args: { p_data: Json; p_id: string; p_segments: string[] }
        Returns: string
      }
      sells: { Args: { p_user: string }; Returns: boolean }
      send_proposal: { Args: { p_id: string }; Returns: string }
      set_cart_item: {
        Args: { p_product: string; p_quantity: number }
        Returns: undefined
      }
      set_contact_block: {
        Args: {
          p_entity: string
          p_id: string
          p_on: boolean
          p_reason: string
        }
        Returns: number
      }
      set_customer_status: {
        Args: {
          p_customer: string
          p_reason?: string
          p_status: Database["public"]["Enums"]["customer_status"]
          p_tier?: string
        }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          assigned_seller_id: string | null
          business_segment: string | null
          contact_name: string
          created_at: string
          credit_limit: number
          customer_type: Database["public"]["Enums"]["customer_type"]
          document: string
          email: string
          id: string
          last_order_at: string | null
          legal_name: string
          monthly_volume_estimate: number | null
          person_type: Database["public"]["Enums"]["person_type"]
          phone: string
          price_list_id: string | null
          segment_id: string | null
          state_registration: string | null
          status: Database["public"]["Enums"]["customer_status"]
          status_reason: string | null
          tier_id: string | null
          trade_name: string | null
          updated_at: string
          website: string | null
        }
        SetofOptions: {
          from: "*"
          to: "customers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_lot_status: {
        Args: { p_from: string; p_id: string; p_note?: string; p_to: string }
        Returns: undefined
      }
      set_order_delivery: {
        Args: { p_address?: Json; p_id: string; p_pickup: boolean }
        Returns: undefined
      }
      set_order_shipping: {
        Args: { p_amount: number; p_id: string }
        Returns: undefined
      }
      set_product_brand: {
        Args: { p_name: string; p_product: string }
        Returns: undefined
      }
      set_product_cost: {
        Args: { p_cost: number; p_product: string }
        Returns: undefined
      }
      setting: { Args: { p_key: string }; Returns: Json }
      ship_order_stock: { Args: { p_id: string }; Returns: undefined }
      side_suspects: {
        Args: { p_side: string }
        Returns: {
          city: string
          id: string
          name: string
          other_id: string
          other_name: string
          state: string
        }[]
      }
      slugify: { Args: { txt: string }; Returns: string }
      sold_in_month: {
        Args: { p_month: string; p_user: string }
        Returns: number
      }
      stock_summary: { Args: { p_idle_days?: number }; Returns: Json }
      store_categories: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
          parent_id: string
          products: number
          slug: string
        }[]
      }
      store_customer: { Args: Record<PropertyKey, never>; Returns: string }
      store_is_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      store_problem: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["products"]["Row"],
            Database["public"]["Tables"]["products"]["ComputedFields"]
          >
          p_price: number
          p_quantity: number
        }
        Returns: string
      }
      supplier_can_edit_photos: { Args: { p_lot: string }; Returns: boolean }
      supplier_funnel: { Args: Record<PropertyKey, never>; Returns: Json }
      supplier_lot: { Args: { p_id: string }; Returns: Json }
      supplier_lot_json: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["lots"]["Row"],
            Database["public"]["Tables"]["lots"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      supplier_lots: { Args: Record<PropertyKey, never>; Returns: Json }
      supplier_offer_lot: { Args: { p_data: Json }; Returns: string }
      supplier_photo_room: { Args: { p_lot: string }; Returns: boolean }
      supplier_sees_photo: { Args: { p_path: string }; Returns: boolean }
      supplier_stage: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["lots"]["Row"],
            Database["public"]["Tables"]["lots"]["ComputedFields"]
          >
        }
        Returns: string
      }
      switch_side: { Args: { p_entity: string; p_id: string }; Returns: Json }
      today_br: { Args: Record<PropertyKey, never>; Returns: string }
      undo_payment: { Args: { p_receivable: string }; Returns: undefined }
      undo_stock_movement: { Args: { p_id: number }; Returns: number }
      withdraw_offer: { Args: { p_id: string }; Returns: undefined }
    }
    Enums: {
      activity_type:
        | "call"
        | "whatsapp"
        | "email"
        | "visit"
        | "meeting"
        | "note"
        | "stage_change"
      bill_status: "open" | "partial" | "paid" | "cancelled"
      customer_status: "pending" | "approved" | "blocked" | "rejected"
      customer_type: "company" | "retailer" | "reseller"
      delivery_channel: "email" | "whatsapp"
      delivery_status: "queued" | "sent" | "failed" | "skipped"
      discount_scope: "all" | "category" | "brand" | "product"
      discount_target: "all" | "tier" | "customer"
      finance_kind: "income" | "expense"
      inventory_status: "open" | "closed" | "cancelled"
      lead_rating: "A" | "B" | "C"
      lead_status: "open" | "converted" | "discarded"
      order_status:
        | "pending"
        | "confirmed"
        | "picking"
        | "ready"
        | "shipped"
        | "delivered"
        | "cancelled"
      payment_method:
        | "pix"
        | "credit_card"
        | "boleto"
        | "bank_transfer"
        | "cash"
      payment_status:
        | "pending"
        | "authorized"
        | "paid"
        | "failed"
        | "refunded"
        | "cancelled"
        | "expired"
      person_type: "PF" | "PJ"
      proposal_status: "draft" | "sent" | "accepted" | "rejected" | "expired"
      purchase_status:
        | "draft"
        | "sent"
        | "partially_received"
        | "received"
        | "cancelled"
      staff_role:
        | "admin"
        | "manager"
        | "sales"
        | "inventory"
        | "finance"
        | "ceo"
        | "coo"
        | "cco"
        | "sdr"
        | "closer"
      stock_movement_type:
        | "purchase_in"
        | "return_in"
        | "adjustment_in"
        | "adjustment_out"
        | "sale_out"
        | "cancel_in"
        | "inventory"
      supplier_negotiation_status: "open" | "agreed" | "lost"
      task_priority: "low" | "medium" | "high" | "urgent"
      task_status: "todo" | "in_progress" | "done" | "cancelled"
      user_kind: "staff" | "customer" | "supplier"
    }
    CompositeTypes: {
      price_quote: {
        product_id: string | null
        quantity: number | null
        list_price: number | null
        tier_discount: number | null
        rule_discount: number | null
        rule_id: string | null
        rule_name: string | null
        is_promotion: boolean | null
        quantity_discount: number | null
        total_discount: number | null
        unit_price: number | null
        line_total: number | null
      }
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      activity_type: [
        "call",
        "whatsapp",
        "email",
        "visit",
        "meeting",
        "note",
        "stage_change",
      ],
      bill_status: ["open", "partial", "paid", "cancelled"],
      customer_status: ["pending", "approved", "blocked", "rejected"],
      customer_type: ["company", "retailer", "reseller"],
      delivery_channel: ["email", "whatsapp"],
      delivery_status: ["queued", "sent", "failed", "skipped"],
      discount_scope: ["all", "category", "brand", "product"],
      discount_target: ["all", "tier", "customer"],
      finance_kind: ["income", "expense"],
      inventory_status: ["open", "closed", "cancelled"],
      lead_rating: ["A", "B", "C"],
      lead_status: ["open", "converted", "discarded"],
      order_status: [
        "pending",
        "confirmed",
        "picking",
        "ready",
        "shipped",
        "delivered",
        "cancelled",
      ],
      payment_method: ["pix", "credit_card", "boleto", "bank_transfer", "cash"],
      payment_status: [
        "pending",
        "authorized",
        "paid",
        "failed",
        "refunded",
        "cancelled",
        "expired",
      ],
      person_type: ["PF", "PJ"],
      proposal_status: ["draft", "sent", "accepted", "rejected", "expired"],
      purchase_status: [
        "draft",
        "sent",
        "partially_received",
        "received",
        "cancelled",
      ],
      staff_role: [
        "admin",
        "manager",
        "sales",
        "inventory",
        "finance",
        "ceo",
        "coo",
        "cco",
        "sdr",
        "closer",
      ],
      stock_movement_type: [
        "purchase_in",
        "return_in",
        "adjustment_in",
        "adjustment_out",
        "sale_out",
        "cancel_in",
        "inventory",
      ],
      supplier_negotiation_status: ["open", "agreed", "lost"],
      task_priority: ["low", "medium", "high", "urgent"],
      task_status: ["todo", "in_progress", "done", "cancelled"],
      user_kind: ["staff", "customer", "supplier"],
    },
  },
} as const

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      accounting_exports: {
        Row: {
          clinic_id: string;
          content: string | null;
          exported_at: string;
          exported_by: string | null;
          file_name: string;
          format: Database["public"]["Enums"]["accounting_export_format"];
          id: string;
          notes: string | null;
          period_end: string;
          period_start: string;
          rows_count: number;
          status: string;
          total_amount: number;
        };
        Insert: {
          clinic_id: string;
          content?: string | null;
          exported_at?: string;
          exported_by?: string | null;
          file_name: string;
          format: Database["public"]["Enums"]["accounting_export_format"];
          id?: string;
          notes?: string | null;
          period_end: string;
          period_start: string;
          rows_count?: number;
          status?: string;
          total_amount?: number;
        };
        Update: {
          clinic_id?: string;
          content?: string | null;
          exported_at?: string;
          exported_by?: string | null;
          file_name?: string;
          format?: Database["public"]["Enums"]["accounting_export_format"];
          id?: string;
          notes?: string | null;
          period_end?: string;
          period_start?: string;
          rows_count?: number;
          status?: string;
          total_amount?: number;
        };
        Relationships: [
          {
            foreignKeyName: "accounting_exports_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      accounting_settings: {
        Row: {
          account_bank: string;
          account_cash: string;
          account_customer: string;
          account_sales: string;
          account_vat: string;
          clinic_id: string;
          created_at: string;
          currency: string;
          fiscal_year_start_month: number;
          id: string;
          journal_code_cash: string;
          journal_code_sales: string;
          notes: string | null;
          updated_at: string;
          vat_rate_default: number;
        };
        Insert: {
          account_bank?: string;
          account_cash?: string;
          account_customer?: string;
          account_sales?: string;
          account_vat?: string;
          clinic_id: string;
          created_at?: string;
          currency?: string;
          fiscal_year_start_month?: number;
          id?: string;
          journal_code_cash?: string;
          journal_code_sales?: string;
          notes?: string | null;
          updated_at?: string;
          vat_rate_default?: number;
        };
        Update: {
          account_bank?: string;
          account_cash?: string;
          account_customer?: string;
          account_sales?: string;
          account_vat?: string;
          clinic_id?: string;
          created_at?: string;
          currency?: string;
          fiscal_year_start_month?: number;
          id?: string;
          journal_code_cash?: string;
          journal_code_sales?: string;
          notes?: string | null;
          updated_at?: string;
          vat_rate_default?: number;
        };
        Relationships: [
          {
            foreignKeyName: "accounting_settings_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: true;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_clicks: {
        Row: {
          ad_id: string;
          clicked_at: string;
          id: string;
          impression_id: string | null;
          link_url: string | null;
          user_id: string | null;
        };
        Insert: {
          ad_id: string;
          clicked_at?: string;
          id?: string;
          impression_id?: string | null;
          link_url?: string | null;
          user_id?: string | null;
        };
        Update: {
          ad_id?: string;
          clicked_at?: string;
          id?: string;
          impression_id?: string | null;
          link_url?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ad_clicks_impression_id_fkey";
            columns: ["impression_id"];
            isOneToOne: false;
            referencedRelation: "ad_impressions";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_events: {
        Row: {
          ad_id: string;
          created_at: string;
          event_type: string;
          id: string;
          metadata: Json | null;
          user_id: string | null;
        };
        Insert: {
          ad_id: string;
          created_at?: string;
          event_type: string;
          id?: string;
          metadata?: Json | null;
          user_id?: string | null;
        };
        Update: {
          ad_id?: string;
          created_at?: string;
          event_type?: string;
          id?: string;
          metadata?: Json | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ad_events_ad_id_fkey";
            columns: ["ad_id"];
            isOneToOne: false;
            referencedRelation: "platform_ads";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_impressions: {
        Row: {
          ad_id: string;
          ad_kind: string;
          click_at: string | null;
          id: string;
          session_id: string | null;
          shown_at: string;
          surface: string;
          user_id: string | null;
          was_clicked: boolean;
        };
        Insert: {
          ad_id: string;
          ad_kind?: string;
          click_at?: string | null;
          id?: string;
          session_id?: string | null;
          shown_at?: string;
          surface?: string;
          user_id?: string | null;
          was_clicked?: boolean;
        };
        Update: {
          ad_id?: string;
          ad_kind?: string;
          click_at?: string | null;
          id?: string;
          session_id?: string | null;
          shown_at?: string;
          surface?: string;
          user_id?: string | null;
          was_clicked?: boolean;
        };
        Relationships: [];
      };
      ad_orders: {
        Row: {
          amount: number;
          created_at: string;
          currency: string;
          id: string;
          package_id: string | null;
          paid_at: string | null;
          payment_proof_path: string | null;
          platform_ad_id: string | null;
          provider: string;
          provider_ref: string | null;
          reviewer_id: string | null;
          reviewer_notes: string | null;
          sponsored_post_id: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          package_id?: string | null;
          paid_at?: string | null;
          payment_proof_path?: string | null;
          platform_ad_id?: string | null;
          provider?: string;
          provider_ref?: string | null;
          reviewer_id?: string | null;
          reviewer_notes?: string | null;
          sponsored_post_id?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          package_id?: string | null;
          paid_at?: string | null;
          payment_proof_path?: string | null;
          platform_ad_id?: string | null;
          provider?: string;
          provider_ref?: string | null;
          reviewer_id?: string | null;
          reviewer_notes?: string | null;
          sponsored_post_id?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ad_orders_package_id_fkey";
            columns: ["package_id"];
            isOneToOne: false;
            referencedRelation: "ad_packages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ad_orders_platform_ad_id_fkey";
            columns: ["platform_ad_id"];
            isOneToOne: false;
            referencedRelation: "platform_ads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ad_orders_sponsored_post_id_fkey";
            columns: ["sponsored_post_id"];
            isOneToOne: false;
            referencedRelation: "sponsored_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_packages: {
        Row: {
          active: boolean;
          created_at: string;
          currency: string;
          description: string | null;
          duration_days: number;
          id: string;
          impressions: number;
          name: string;
          price: number;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          currency?: string;
          description?: string | null;
          duration_days?: number;
          id?: string;
          impressions?: number;
          name: string;
          price?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          currency?: string;
          description?: string | null;
          duration_days?: number;
          id?: string;
          impressions?: number;
          name?: string;
          price?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      admin_actions: {
        Row: {
          action: string;
          actor_id: string;
          created_at: string;
          details: Json | null;
          id: string;
          target_user_id: string | null;
        };
        Insert: {
          action: string;
          actor_id: string;
          created_at?: string;
          details?: Json | null;
          id?: string;
          target_user_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string;
          created_at?: string;
          details?: Json | null;
          id?: string;
          target_user_id?: string | null;
        };
        Relationships: [];
      };
      ai_prescription_checks: {
        Row: {
          created_at: string;
          doctor_id: string;
          id: string;
          medication: string;
          patient_id: string;
          raw_response: Json | null;
          recommendations: string | null;
          severity: string;
          warnings: Json | null;
        };
        Insert: {
          created_at?: string;
          doctor_id: string;
          id?: string;
          medication: string;
          patient_id: string;
          raw_response?: Json | null;
          recommendations?: string | null;
          severity: string;
          warnings?: Json | null;
        };
        Update: {
          created_at?: string;
          doctor_id?: string;
          id?: string;
          medication?: string;
          patient_id?: string;
          raw_response?: Json | null;
          recommendations?: string | null;
          severity?: string;
          warnings?: Json | null;
        };
        Relationships: [];
      };
      ai_usage_counters: {
        Row: {
          image_count_used: number;
          period_end: string;
          period_start: string;
          text_tokens_used: number;
          updated_at: string;
          user_id: string;
          video_seconds_used: number;
        };
        Insert: {
          image_count_used?: number;
          period_end: string;
          period_start: string;
          text_tokens_used?: number;
          updated_at?: string;
          user_id: string;
          video_seconds_used?: number;
        };
        Update: {
          image_count_used?: number;
          period_end?: string;
          period_start?: string;
          text_tokens_used?: number;
          updated_at?: string;
          user_id?: string;
          video_seconds_used?: number;
        };
        Relationships: [];
      };
      ai_usage_logs: {
        Row: {
          cost_estimate_cents: number;
          created_at: string;
          feature: string;
          id: string;
          image_count: number;
          metadata: Json;
          model: string | null;
          tokens_in: number;
          tokens_out: number;
          user_id: string;
          video_seconds: number;
        };
        Insert: {
          cost_estimate_cents?: number;
          created_at?: string;
          feature: string;
          id?: string;
          image_count?: number;
          metadata?: Json;
          model?: string | null;
          tokens_in?: number;
          tokens_out?: number;
          user_id: string;
          video_seconds?: number;
        };
        Update: {
          cost_estimate_cents?: number;
          created_at?: string;
          feature?: string;
          id?: string;
          image_count?: number;
          metadata?: Json;
          model?: string | null;
          tokens_in?: number;
          tokens_out?: number;
          user_id?: string;
          video_seconds?: number;
        };
        Relationships: [];
      };
      api_key_usage: {
        Row: {
          api_key_id: string;
          count: number;
          minute_bucket: string;
        };
        Insert: {
          api_key_id: string;
          count?: number;
          minute_bucket: string;
        };
        Update: {
          api_key_id?: string;
          count?: number;
          minute_bucket?: string;
        };
        Relationships: [
          {
            foreignKeyName: "api_key_usage_api_key_id_fkey";
            columns: ["api_key_id"];
            isOneToOne: false;
            referencedRelation: "api_keys";
            referencedColumns: ["id"];
          },
        ];
      };
      api_keys: {
        Row: {
          created_at: string;
          id: string;
          key_hash: string;
          key_prefix: string;
          last_used_at: string | null;
          name: string;
          owner_user_id: string;
          rate_limit_per_min: number;
          revoked_at: string | null;
          scopes: string[];
        };
        Insert: {
          created_at?: string;
          id?: string;
          key_hash: string;
          key_prefix: string;
          last_used_at?: string | null;
          name: string;
          owner_user_id: string;
          rate_limit_per_min?: number;
          revoked_at?: string | null;
          scopes?: string[];
        };
        Update: {
          created_at?: string;
          id?: string;
          key_hash?: string;
          key_prefix?: string;
          last_used_at?: string | null;
          name?: string;
          owner_user_id?: string;
          rate_limit_per_min?: number;
          revoked_at?: string | null;
          scopes?: string[];
        };
        Relationships: [];
      };
      appointment_reminders: {
        Row: {
          appointment_id: string;
          attempts: number;
          created_at: string;
          id: string;
          kind: string;
          last_error: string | null;
          scheduled_at: string;
          sms_message_id: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          appointment_id: string;
          attempts?: number;
          created_at?: string;
          id?: string;
          kind: string;
          last_error?: string | null;
          scheduled_at: string;
          sms_message_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          appointment_id?: string;
          attempts?: number;
          created_at?: string;
          id?: string;
          kind?: string;
          last_error?: string | null;
          scheduled_at?: string;
          sms_message_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appointment_reminders_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointment_reminders_sms_message_id_fkey";
            columns: ["sms_message_id"];
            isOneToOne: false;
            referencedRelation: "sms_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      appointments: {
        Row: {
          consultation_reason_id: string | null;
          duration_minutes: number | null;
          created_at: string;
          currency: string | null;
          disease_id: string | null;
          distance_km: number | null;
          doctor_id: string;
          estimated_minutes: number | null;
          estimated_price: number | null;
          id: string;
          notes: string | null;
          patient_address: string | null;
          patient_email: string | null;
          patient_id: string | null;
          patient_lat: number | null;
          patient_lng: number | null;
          patient_name: string;
          patient_phone: string;
          reason: string | null;
          requested_at: string;
          service_type: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          consultation_reason_id?: string | null;
          duration_minutes?: number | null;
          created_at?: string;
          currency?: string | null;
          disease_id?: string | null;
          distance_km?: number | null;
          doctor_id: string;
          estimated_minutes?: number | null;
          estimated_price?: number | null;
          id?: string;
          notes?: string | null;
          patient_address?: string | null;
          patient_email?: string | null;
          patient_id?: string | null;
          patient_lat?: number | null;
          patient_lng?: number | null;
          patient_name: string;
          patient_phone: string;
          reason?: string | null;
          requested_at: string;
          service_type?: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          consultation_reason_id?: string | null;
          duration_minutes?: number | null;
          created_at?: string;
          currency?: string | null;
          disease_id?: string | null;
          distance_km?: number | null;
          doctor_id?: string;
          estimated_minutes?: number | null;
          estimated_price?: number | null;
          id?: string;
          notes?: string | null;
          patient_address?: string | null;
          patient_email?: string | null;
          patient_id?: string | null;
          patient_lat?: number | null;
          patient_lng?: number | null;
          patient_name?: string;
          patient_phone?: string;
          reason?: string | null;
          requested_at?: string;
          service_type?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appointments_disease_id_fkey";
            columns: ["disease_id"];
            isOneToOne: false;
            referencedRelation: "diseases";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          created_at: string;
          id: string;
          ip_address: string | null;
          payload: Json | null;
          target_id: string | null;
          target_table: string | null;
          user_agent: string | null;
          user_id: string | null;
        };
        Insert: {
          action: string;
          created_at?: string;
          id?: string;
          ip_address?: string | null;
          payload?: Json | null;
          target_id?: string | null;
          target_table?: string | null;
          user_agent?: string | null;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          created_at?: string;
          id?: string;
          ip_address?: string | null;
          payload?: Json | null;
          target_id?: string | null;
          target_table?: string | null;
          user_agent?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      billing_codes: {
        Row: {
          active: boolean;
          category: string | null;
          code: string;
          created_at: string;
          currency: string;
          id: string;
          label_ar: string | null;
          label_fr: string;
          unit_price: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          category?: string | null;
          code: string;
          created_at?: string;
          currency?: string;
          id?: string;
          label_ar?: string | null;
          label_fr: string;
          unit_price?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          category?: string | null;
          code?: string;
          created_at?: string;
          currency?: string;
          id?: string;
          label_ar?: string | null;
          label_fr?: string;
          unit_price?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      blog_comment_reactions: {
        Row: {
          comment_id: string;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["blog_reaction_kind"];
          user_id: string;
        };
        Insert: {
          comment_id: string;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["blog_reaction_kind"];
          user_id: string;
        };
        Update: {
          comment_id?: string;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["blog_reaction_kind"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blog_comment_reactions_comment_id_fkey";
            columns: ["comment_id"];
            isOneToOne: false;
            referencedRelation: "blog_comments";
            referencedColumns: ["id"];
          },
        ];
      };
      blog_comments: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          id: string;
          parent_id: string | null;
          post_id: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          id?: string;
          parent_id?: string | null;
          post_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          id?: string;
          parent_id?: string | null;
          post_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blog_comments_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "blog_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blog_comments_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "blog_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      blog_posts: {
        Row: {
          author_id: string | null;
          author_role: string | null;
          clinic_id: string | null;
          comment_count: number;
          content_md: string;
          cover_alt: string | null;
          cover_url: string | null;
          created_at: string;
          excerpt: string | null;
          featured_rank: number | null;
          id: string;
          published_at: string | null;
          reading_minutes: number;
          seo_description: string | null;
          seo_title: string | null;
          slug: string;
          status: string;
          tags: string[];
          title: string;
          updated_at: string;
          view_count: number;
          vote_score: number;
        };
        Insert: {
          author_id?: string | null;
          author_role?: string | null;
          clinic_id?: string | null;
          comment_count?: number;
          content_md?: string;
          cover_alt?: string | null;
          cover_url?: string | null;
          created_at?: string;
          excerpt?: string | null;
          featured_rank?: number | null;
          id?: string;
          published_at?: string | null;
          reading_minutes?: number;
          seo_description?: string | null;
          seo_title?: string | null;
          slug: string;
          status?: string;
          tags?: string[];
          title: string;
          updated_at?: string;
          view_count?: number;
          vote_score?: number;
        };
        Update: {
          author_id?: string | null;
          author_role?: string | null;
          clinic_id?: string | null;
          comment_count?: number;
          content_md?: string;
          cover_alt?: string | null;
          cover_url?: string | null;
          created_at?: string;
          excerpt?: string | null;
          featured_rank?: number | null;
          id?: string;
          published_at?: string | null;
          reading_minutes?: number;
          seo_description?: string | null;
          seo_title?: string | null;
          slug?: string;
          status?: string;
          tags?: string[];
          title?: string;
          updated_at?: string;
          view_count?: number;
          vote_score?: number;
        };
        Relationships: [
          {
            foreignKeyName: "blog_posts_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      blog_views: {
        Row: {
          id: string;
          post_id: string;
          view_day: string;
          viewed_at: string;
          viewer_hash: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          view_day?: string;
          viewed_at?: string;
          viewer_hash: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          view_day?: string;
          viewed_at?: string;
          viewer_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blog_views_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "blog_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      blog_votes: {
        Row: {
          created_at: string;
          post_id: string;
          user_id: string;
          value: number;
        };
        Insert: {
          created_at?: string;
          post_id: string;
          user_id: string;
          value: number;
        };
        Update: {
          created_at?: string;
          post_id?: string;
          user_id?: string;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "blog_votes_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "blog_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      booked_slots: {
        Row: {
          doctor_id: string;
          ends_at: string;
          source: string;
          source_id: string;
          starts_at: string;
        };
        Insert: {
          doctor_id: string;
          ends_at: string;
          source: string;
          source_id: string;
          starts_at: string;
        };
        Update: {
          doctor_id?: string;
          ends_at?: string;
          source?: string;
          source_id?: string;
          starts_at?: string;
        };
        Relationships: [];
      };
      calendar_links: {
        Row: {
          access_token_encrypted: string | null;
          account_email: string | null;
          active: boolean;
          calendar_id: string | null;
          created_at: string;
          expires_at: string | null;
          id: string;
          last_synced_at: string | null;
          provider: string;
          refresh_token_encrypted: string | null;
          sync_token: string | null;
          updated_at: string;
          user_id: string;
          webhook_channel_id: string | null;
          webhook_resource_id: string | null;
        };
        Insert: {
          access_token_encrypted?: string | null;
          account_email?: string | null;
          active?: boolean;
          calendar_id?: string | null;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          last_synced_at?: string | null;
          provider: string;
          refresh_token_encrypted?: string | null;
          sync_token?: string | null;
          updated_at?: string;
          user_id: string;
          webhook_channel_id?: string | null;
          webhook_resource_id?: string | null;
        };
        Update: {
          access_token_encrypted?: string | null;
          account_email?: string | null;
          active?: boolean;
          calendar_id?: string | null;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          last_synced_at?: string | null;
          provider?: string;
          refresh_token_encrypted?: string | null;
          sync_token?: string | null;
          updated_at?: string;
          user_id?: string;
          webhook_channel_id?: string | null;
          webhook_resource_id?: string | null;
        };
        Relationships: [];
      };
      cart_items: {
        Row: {
          created_at: string;
          id: string;
          product_id: string;
          quantity: number;
          supplier_id: string;
          updated_at: string;
          user_id: string;
          variant_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          product_id: string;
          quantity?: number;
          supplier_id: string;
          updated_at?: string;
          user_id: string;
          variant_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          product_id?: string;
          quantity?: number;
          supplier_id?: string;
          updated_at?: string;
          user_id?: string;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "cart_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "supplier_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cart_items_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      clinic_api_tokens: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          expires_at: string | null;
          id: string;
          label: string;
          last_used_at: string | null;
          revoked_at: string | null;
          scopes: string[];
          token_hash: string;
          token_prefix: string;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          id?: string;
          label: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          scopes?: string[];
          token_hash: string;
          token_prefix: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          id?: string;
          label?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          scopes?: string[];
          token_hash?: string;
          token_prefix?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clinic_api_tokens_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      clinic_doctors: {
        Row: {
          clinic_id: string;
          created_at: string;
          doctor_id: string;
          id: string;
          is_owner: boolean;
          specialty: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          doctor_id: string;
          id?: string;
          is_owner?: boolean;
          specialty?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          doctor_id?: string;
          id?: string;
          is_owner?: boolean;
          specialty?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clinic_doctors_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      clinic_expenses: {
        Row: {
          amount: number;
          category: string;
          clinic_id: string;
          created_at: string;
          created_by: string;
          currency: string;
          expense_date: string;
          id: string;
          label: string;
          notes: string | null;
          payment_method: string;
          reference: string | null;
          supplier_name: string | null;
          updated_at: string;
        };
        Insert: {
          amount?: number;
          category?: string;
          clinic_id: string;
          created_at?: string;
          created_by: string;
          currency?: string;
          expense_date?: string;
          id?: string;
          label: string;
          notes?: string | null;
          payment_method?: string;
          reference?: string | null;
          supplier_name?: string | null;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          category?: string;
          clinic_id?: string;
          created_at?: string;
          created_by?: string;
          currency?: string;
          expense_date?: string;
          id?: string;
          label?: string;
          notes?: string | null;
          payment_method?: string;
          reference?: string | null;
          supplier_name?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      clinic_inventory: {
        Row: {
          active: boolean;
          batch_number: string | null;
          category: string | null;
          clinic_id: string;
          created_at: string;
          currency: string;
          expiry_date: string | null;
          id: string;
          min_quantity: number;
          name: string;
          notes: string | null;
          purchase_price: number;
          quantity: number;
          sale_price: number;
          sku: string | null;
          supplier_name: string | null;
          unit: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          batch_number?: string | null;
          category?: string | null;
          clinic_id: string;
          created_at?: string;
          currency?: string;
          expiry_date?: string | null;
          id?: string;
          min_quantity?: number;
          name: string;
          notes?: string | null;
          purchase_price?: number;
          quantity?: number;
          sale_price?: number;
          sku?: string | null;
          supplier_name?: string | null;
          unit?: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          batch_number?: string | null;
          category?: string | null;
          clinic_id?: string;
          created_at?: string;
          currency?: string;
          expiry_date?: string | null;
          id?: string;
          min_quantity?: number;
          name?: string;
          notes?: string | null;
          purchase_price?: number;
          quantity?: number;
          sale_price?: number;
          sku?: string | null;
          supplier_name?: string | null;
          unit?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clinic_inventory_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      clinic_members: {
        Row: {
          clinic_id: string;
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["clinic_member_role"];
          user_id: string;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["clinic_member_role"];
          user_id: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["clinic_member_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clinic_members_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      clinic_resources: {
        Row: {
          active: boolean;
          capacity: number;
          clinic_id: string;
          code: string | null;
          color: string | null;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["clinic_resource_kind"];
          metadata: Json;
          name: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          capacity?: number;
          clinic_id: string;
          code?: string | null;
          color?: string | null;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["clinic_resource_kind"];
          metadata?: Json;
          name: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          capacity?: number;
          clinic_id?: string;
          code?: string | null;
          color?: string | null;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["clinic_resource_kind"];
          metadata?: Json;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clinic_resources_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      clinic_revenues: {
        Row: {
          amount: number;
          category: string;
          clinic_id: string;
          created_at: string;
          created_by: string;
          currency: string;
          id: string;
          label: string;
          notes: string | null;
          patient_name: string | null;
          payment_method: string;
          reference: string | null;
          revenue_date: string;
          updated_at: string;
        };
        Insert: {
          amount?: number;
          category?: string;
          clinic_id: string;
          created_at?: string;
          created_by: string;
          currency?: string;
          id?: string;
          label: string;
          notes?: string | null;
          patient_name?: string | null;
          payment_method?: string;
          reference?: string | null;
          revenue_date?: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          category?: string;
          clinic_id?: string;
          created_at?: string;
          created_by?: string;
          currency?: string;
          id?: string;
          label?: string;
          notes?: string | null;
          patient_name?: string | null;
          payment_method?: string;
          reference?: string | null;
          revenue_date?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      clinic_rooms: {
        Row: {
          active: boolean;
          capacity: number;
          clinic_id: string;
          created_at: string;
          id: string;
          name: string;
          type: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          capacity?: number;
          clinic_id: string;
          created_at?: string;
          id?: string;
          name: string;
          type?: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          capacity?: number;
          clinic_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      clinic_services: {
        Row: {
          active: boolean;
          clinic_id: string;
          created_at: string;
          currency: string;
          description: string | null;
          duration_minutes: number | null;
          id: string;
          name: string;
          price: number;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          clinic_id: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          duration_minutes?: number | null;
          id?: string;
          name: string;
          price?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          clinic_id?: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          duration_minutes?: number | null;
          id?: string;
          name?: string;
          price?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clinic_services_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      clinic_sms_settings: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          billing_mode: string;
          clinic_id: string;
          created_at: string;
          currency: string;
          id: string;
          monthly_quota: number;
          notes: string | null;
          requested_at: string;
          requested_by: string | null;
          sender_name: string | null;
          status: string;
          unit_cost: number;
          updated_at: string;
          used_this_month: number;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          billing_mode?: string;
          clinic_id: string;
          created_at?: string;
          currency?: string;
          id?: string;
          monthly_quota?: number;
          notes?: string | null;
          requested_at?: string;
          requested_by?: string | null;
          sender_name?: string | null;
          status?: string;
          unit_cost?: number;
          updated_at?: string;
          used_this_month?: number;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          billing_mode?: string;
          clinic_id?: string;
          created_at?: string;
          currency?: string;
          id?: string;
          monthly_quota?: number;
          notes?: string | null;
          requested_at?: string;
          requested_by?: string | null;
          sender_name?: string | null;
          status?: string;
          unit_cost?: number;
          updated_at?: string;
          used_this_month?: number;
        };
        Relationships: [];
      };
      clinic_tasks: {
        Row: {
          assigned_to: string | null;
          clinic_id: string;
          completed_at: string | null;
          created_at: string;
          created_by: string;
          description: string | null;
          due_at: string | null;
          id: string;
          patient_id: string | null;
          priority: string;
          recurrence: string;
          status: string;
          title: string;
          type: string;
          updated_at: string;
        };
        Insert: {
          assigned_to?: string | null;
          clinic_id: string;
          completed_at?: string | null;
          created_at?: string;
          created_by: string;
          description?: string | null;
          due_at?: string | null;
          id?: string;
          patient_id?: string | null;
          priority?: string;
          recurrence?: string;
          status?: string;
          title: string;
          type?: string;
          updated_at?: string;
        };
        Update: {
          assigned_to?: string | null;
          clinic_id?: string;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          due_at?: string | null;
          id?: string;
          patient_id?: string | null;
          priority?: string;
          recurrence?: string;
          status?: string;
          title?: string;
          type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      clinics: {
        Row: {
          commune_id: number | null;
          ai_enabled: boolean;
          ai_updated_at: string | null;
          ai_updated_by: string | null;
          wilaya_code: string | null;
          active: boolean;
          address: string | null;
          bio: string | null;
          city: string | null;
          country: string | null;
          cover_image: string | null;
          created_at: string;
          email: string | null;
          equipment: string[];
          hours: Json;
          id: string;
          images: string[];
          lat: number | null;
          lng: number | null;
          logo_url: string | null;
          name: string;
          owner_id: string;
          phone: string | null;
          phone_country_code: string | null;
          slug: string;
          specialties: string[];
          updated_at: string;
          website: string | null;
        };
        Insert: {
          commune_id?: number | null;
          ai_enabled?: boolean;
          ai_updated_at?: string | null;
          ai_updated_by?: string | null;
          wilaya_code?: string | null;
          active?: boolean;
          address?: string | null;
          bio?: string | null;
          city?: string | null;
          country?: string | null;
          cover_image?: string | null;
          created_at?: string;
          email?: string | null;
          equipment?: string[];
          hours?: Json;
          id?: string;
          images?: string[];
          lat?: number | null;
          lng?: number | null;
          logo_url?: string | null;
          name: string;
          owner_id: string;
          phone?: string | null;
          phone_country_code?: string | null;
          slug: string;
          specialties?: string[];
          updated_at?: string;
          website?: string | null;
        };
        Update: {
          commune_id?: number | null;
          ai_enabled?: boolean;
          ai_updated_at?: string | null;
          ai_updated_by?: string | null;
          wilaya_code?: string | null;
          active?: boolean;
          address?: string | null;
          bio?: string | null;
          city?: string | null;
          country?: string | null;
          cover_image?: string | null;
          created_at?: string;
          email?: string | null;
          equipment?: string[];
          hours?: Json;
          id?: string;
          images?: string[];
          lat?: number | null;
          lng?: number | null;
          logo_url?: string | null;
          name?: string;
          owner_id?: string;
          phone?: string | null;
          phone_country_code?: string | null;
          slug?: string;
          specialties?: string[];
          updated_at?: string;
          website?: string | null;
        };
        Relationships: [];
      };
      communes: {
        Row: {
          daira: string | null;
          id: number;
          lat: number | null;
          lng: number | null;
          name: string;
          name_ar: string;
          official_code: string | null;
          postal_code: string | null;
          wilaya_code: string;
        };
        Insert: {
          daira?: string | null;
          id?: number;
          lat?: number | null;
          lng?: number | null;
          name: string;
          name_ar: string;
          official_code?: string | null;
          postal_code?: string | null;
          wilaya_code: string;
        };
        Update: {
          daira?: string | null;
          id?: number;
          lat?: number | null;
          lng?: number | null;
          name?: string;
          name_ar?: string;
          official_code?: string | null;
          postal_code?: string | null;
          wilaya_code?: string;
        };
        Relationships: [];
      };
      consent_events: {
        Row: {
          created_at: string;
          granted: boolean;
          id: string;
          purpose: string;
          source: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          granted: boolean;
          id?: string;
          purpose: string;
          source?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          granted?: boolean;
          id?: string;
          purpose?: string;
          source?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      consultation_reasons: {
        Row: {
          active: boolean;
          created_at: string;
          doctor_id: string;
          duration_minutes: number;
          id: string;
          label: string;
          label_ar: string | null;
          sort_order: number;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          doctor_id: string;
          duration_minutes?: number;
          id?: string;
          label: string;
          label_ar?: string | null;
          sort_order?: number;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          doctor_id?: string;
          duration_minutes?: number;
          id?: string;
          label?: string;
          label_ar?: string | null;
          sort_order?: number;
        };
        Relationships: [];
      };
      consultation_templates: {
        Row: {
          created_at: string;
          doctor_id: string;
          id: string;
          name: string;
          notes: string;
          symptoms: string;
        };
        Insert: {
          created_at?: string;
          doctor_id?: string;
          id?: string;
          name: string;
          notes?: string;
          symptoms?: string;
        };
        Update: {
          created_at?: string;
          doctor_id?: string;
          id?: string;
          name?: string;
          notes?: string;
          symptoms?: string;
        };
        Relationships: [];
      };
      conversation_participants: {
        Row: {
          conversation_id: string;
          last_read_at: string | null;
          user_id: string;
        };
        Insert: {
          conversation_id: string;
          last_read_at?: string | null;
          user_id: string;
        };
        Update: {
          conversation_id?: string;
          last_read_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          clinic_id: string | null;
          created_at: string;
          created_by: string;
          id: string;
          kind: string;
          last_message_at: string;
        };
        Insert: {
          clinic_id?: string | null;
          created_at?: string;
          created_by: string;
          id?: string;
          kind: string;
          last_message_at?: string;
        };
        Update: {
          clinic_id?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          kind?: string;
          last_message_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversations_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      corpus_sources: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          language: string;
          license: string | null;
          name: string;
          publisher: string | null;
          url: string | null;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          language?: string;
          license?: string | null;
          name: string;
          publisher?: string | null;
          url?: string | null;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          language?: string;
          license?: string | null;
          name?: string;
          publisher?: string | null;
          url?: string | null;
        };
        Relationships: [];
      };
      cps_credentials: {
        Row: {
          certificate_pem: string | null;
          cps_serial: string;
          created_at: string;
          document_path: string | null;
          expires_at: string | null;
          id: string;
          issuer: string | null;
          last_renewal_notified_at: string | null;
          ocr_extracted: Json | null;
          rpps: string;
          status: string;
          updated_at: string;
          user_id: string;
          valid_from: string | null;
          valid_to: string | null;
          verification_notes: string | null;
          verified_at: string | null;
          verified_by: string | null;
        };
        Insert: {
          certificate_pem?: string | null;
          cps_serial: string;
          created_at?: string;
          document_path?: string | null;
          expires_at?: string | null;
          id?: string;
          issuer?: string | null;
          last_renewal_notified_at?: string | null;
          ocr_extracted?: Json | null;
          rpps: string;
          status?: string;
          updated_at?: string;
          user_id: string;
          valid_from?: string | null;
          valid_to?: string | null;
          verification_notes?: string | null;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Update: {
          certificate_pem?: string | null;
          cps_serial?: string;
          created_at?: string;
          document_path?: string | null;
          expires_at?: string | null;
          id?: string;
          issuer?: string | null;
          last_renewal_notified_at?: string | null;
          ocr_extracted?: Json | null;
          rpps?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
          valid_from?: string | null;
          valid_to?: string | null;
          verification_notes?: string | null;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Relationships: [];
      };
      diagnoses: {
        Row: {
          certainty: string;
          created_at: string;
          disease_id: string;
          doctor_id: string;
          id: string;
          is_primary: boolean;
          notes: string | null;
          patient_id: string;
          visit_id: string;
        };
        Insert: {
          certainty?: string;
          created_at?: string;
          disease_id: string;
          doctor_id: string;
          id?: string;
          is_primary?: boolean;
          notes?: string | null;
          patient_id: string;
          visit_id: string;
        };
        Update: {
          certainty?: string;
          created_at?: string;
          disease_id?: string;
          doctor_id?: string;
          id?: string;
          is_primary?: boolean;
          notes?: string | null;
          patient_id?: string;
          visit_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "diagnoses_disease_id_fkey";
            columns: ["disease_id"];
            isOneToOne: false;
            referencedRelation: "standard_diseases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "diagnoses_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "diagnoses_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      dicom_instances: {
        Row: {
          created_at: string;
          frame_count: number;
          id: string;
          series_uid: string;
          size_bytes: number | null;
          sop_instance_uid: string;
          storage_path: string;
          study_id: string;
        };
        Insert: {
          created_at?: string;
          frame_count?: number;
          id?: string;
          series_uid: string;
          size_bytes?: number | null;
          sop_instance_uid: string;
          storage_path: string;
          study_id: string;
        };
        Update: {
          created_at?: string;
          frame_count?: number;
          id?: string;
          series_uid?: string;
          size_bytes?: number | null;
          sop_instance_uid?: string;
          storage_path?: string;
          study_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "dicom_instances_study_id_fkey";
            columns: ["study_id"];
            isOneToOne: false;
            referencedRelation: "dicom_studies";
            referencedColumns: ["id"];
          },
        ];
      };
      dicom_studies: {
        Row: {
          clinic_id: string | null;
          created_at: string;
          description: string | null;
          doctor_id: string;
          id: string;
          instances_count: number;
          modality: string | null;
          patient_id: string;
          study_date: string | null;
          study_uid: string;
          updated_at: string;
        };
        Insert: {
          clinic_id?: string | null;
          created_at?: string;
          description?: string | null;
          doctor_id: string;
          id?: string;
          instances_count?: number;
          modality?: string | null;
          patient_id: string;
          study_date?: string | null;
          study_uid: string;
          updated_at?: string;
        };
        Update: {
          clinic_id?: string | null;
          created_at?: string;
          description?: string | null;
          doctor_id?: string;
          id?: string;
          instances_count?: number;
          modality?: string | null;
          patient_id?: string;
          study_date?: string | null;
          study_uid?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "dicom_studies_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dicom_studies_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
        ];
      };
      diseases: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          name_ar: string;
          name_fr: string;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          name_ar: string;
          name_fr: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          name_ar?: string;
          name_fr?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      doctor_assistants: {
        Row: {
          added_clinic_member_ids: string[];
          assistant_id: string;
          created_at: string;
          doctor_id: string;
        };
        Insert: {
          added_clinic_member_ids?: string[];
          assistant_id: string;
          created_at?: string;
          doctor_id: string;
        };
        Update: {
          added_clinic_member_ids?: string[];
          assistant_id?: string;
          created_at?: string;
          doctor_id?: string;
        };
        Relationships: [];
      };
      document_letterheads: {
        Row: {
          id: string;
          clinic_id: string | null;
          user_id: string | null;
          kind: "prescription" | "lab" | "pharmacy";
          org_name: string | null;
          subtitle: string | null;
          logo_url: string | null;
          logo_position: "start" | "center" | "end";
          address: string | null;
          phone: string | null;
          email: string | null;
          website: string | null;
          registration: string | null;
          header_text: string | null;
          footer_text: string | null;
          accent: "ink" | "lapis" | "emerald" | "terracotta";
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          clinic_id?: string | null;
          user_id?: string | null;
          kind: "prescription" | "lab" | "pharmacy";
          org_name?: string | null;
          subtitle?: string | null;
          logo_url?: string | null;
          logo_position?: "start" | "center" | "end";
          address?: string | null;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          registration?: string | null;
          header_text?: string | null;
          footer_text?: string | null;
          accent?: "ink" | "lapis" | "emerald" | "terracotta";
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          clinic_id?: string | null;
          user_id?: string | null;
          kind?: "prescription" | "lab" | "pharmacy";
          org_name?: string | null;
          subtitle?: string | null;
          logo_url?: string | null;
          logo_position?: "start" | "center" | "end";
          address?: string | null;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          registration?: string | null;
          header_text?: string | null;
          footer_text?: string | null;
          accent?: "ink" | "lapis" | "emerald" | "terracotta";
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      doctor_availability: {
        Row: {
          active: boolean;
          created_at: string;
          doctor_id: string;
          end_time: string;
          id: string;
          slot_minutes: number;
          start_time: string;
          weekday: number;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          doctor_id: string;
          end_time: string;
          id?: string;
          slot_minutes?: number;
          start_time: string;
          weekday: number;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          doctor_id?: string;
          end_time?: string;
          id?: string;
          slot_minutes?: number;
          start_time?: string;
          weekday?: number;
        };
        Relationships: [];
      };
      doctor_reviews: {
        Row: {
          approved: boolean;
          comment: string | null;
          created_at: string;
          doctor_id: string;
          id: string;
          rating: number;
          reviewer_id: string;
          updated_at: string;
        };
        Insert: {
          approved?: boolean;
          comment?: string | null;
          created_at?: string;
          doctor_id: string;
          id?: string;
          rating: number;
          reviewer_id: string;
          updated_at?: string;
        };
        Update: {
          approved?: boolean;
          comment?: string | null;
          created_at?: string;
          doctor_id?: string;
          id?: string;
          rating?: number;
          reviewer_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      doctor_time_off: {
        Row: {
          created_at: string;
          doctor_id: string;
          ends_at: string;
          id: string;
          reason: string | null;
          starts_at: string;
        };
        Insert: {
          created_at?: string;
          doctor_id: string;
          ends_at: string;
          id?: string;
          reason?: string | null;
          starts_at: string;
        };
        Update: {
          created_at?: string;
          doctor_id?: string;
          ends_at?: string;
          id?: string;
          reason?: string | null;
          starts_at?: string;
        };
        Relationships: [];
      };
      drug_interaction_rules: {
        Row: {
          active: boolean;
          advice: string | null;
          created_at: string;
          drug_a: string;
          drug_b: string;
          id: string;
          mechanism: string | null;
          severity: string;
          source: string | null;
        };
        Insert: {
          active?: boolean;
          advice?: string | null;
          created_at?: string;
          drug_a: string;
          drug_b: string;
          id?: string;
          mechanism?: string | null;
          severity: string;
          source?: string | null;
        };
        Update: {
          active?: boolean;
          advice?: string | null;
          created_at?: string;
          drug_a?: string;
          drug_b?: string;
          id?: string;
          mechanism?: string | null;
          severity?: string;
          source?: string | null;
        };
        Relationships: [];
      };
      epi_alert_rules: {
        Row: {
          active: boolean;
          created_at: string;
          created_by: string | null;
          disease_id: string;
          id: string;
          min_cases: number;
          notify_authority: boolean;
          pct_spike: number;
          scope: string;
          updated_at: string;
          window_days: number;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
          disease_id: string;
          id?: string;
          min_cases?: number;
          notify_authority?: boolean;
          pct_spike?: number;
          scope?: string;
          updated_at?: string;
          window_days?: number;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
          disease_id?: string;
          id?: string;
          min_cases?: number;
          notify_authority?: boolean;
          pct_spike?: number;
          scope?: string;
          updated_at?: string;
          window_days?: number;
        };
        Relationships: [
          {
            foreignKeyName: "epi_alert_rules_disease_id_fkey";
            columns: ["disease_id"];
            isOneToOne: false;
            referencedRelation: "standard_diseases";
            referencedColumns: ["id"];
          },
        ];
      };
      epi_alerts: {
        Row: {
          baseline: number | null;
          case_count: number;
          created_at: string;
          demographic: Json | null;
          detected_at: string;
          disease_id: string;
          id: string;
          pct_change: number | null;
          report_payload: Json | null;
          reported_at: string | null;
          rule_id: string | null;
          status: string;
        };
        Insert: {
          baseline?: number | null;
          case_count: number;
          created_at?: string;
          demographic?: Json | null;
          detected_at?: string;
          disease_id: string;
          id?: string;
          pct_change?: number | null;
          report_payload?: Json | null;
          reported_at?: string | null;
          rule_id?: string | null;
          status?: string;
        };
        Update: {
          baseline?: number | null;
          case_count?: number;
          created_at?: string;
          demographic?: Json | null;
          detected_at?: string;
          disease_id?: string;
          id?: string;
          pct_change?: number | null;
          report_payload?: Json | null;
          reported_at?: string | null;
          rule_id?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "epi_alerts_disease_id_fkey";
            columns: ["disease_id"];
            isOneToOne: false;
            referencedRelation: "standard_diseases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "epi_alerts_rule_id_fkey";
            columns: ["rule_id"];
            isOneToOne: false;
            referencedRelation: "epi_alert_rules";
            referencedColumns: ["id"];
          },
        ];
      };
      faq_entries: {
        Row: {
          answer_md: string;
          category: string | null;
          created_at: string;
          id: string;
          position: number;
          published: boolean;
          question: string;
          updated_at: string;
        };
        Insert: {
          answer_md: string;
          category?: string | null;
          created_at?: string;
          id?: string;
          position?: number;
          published?: boolean;
          question: string;
          updated_at?: string;
        };
        Update: {
          answer_md?: string;
          category?: string | null;
          created_at?: string;
          id?: string;
          position?: number;
          published?: boolean;
          question?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fhir_patient_grants: {
        Row: {
          created_at: string;
          expires_at: string | null;
          id: string;
          partner_id: string;
          patient_user_id: string;
          revoked_at: string | null;
          scopes: string[];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          partner_id: string;
          patient_user_id: string;
          revoked_at?: string | null;
          scopes?: string[];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          partner_id?: string;
          patient_user_id?: string;
          revoked_at?: string | null;
          scopes?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fhir_patient_grants_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "fhir_partners";
            referencedColumns: ["id"];
          },
        ];
      };
      fhir_partners: {
        Row: {
          active: boolean;
          api_key_hash: string;
          api_key_prefix: string;
          created_at: string;
          created_by: string | null;
          id: string;
          last_used_at: string | null;
          name: string;
          scopes: string[];
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          api_key_hash: string;
          api_key_prefix: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          last_used_at?: string | null;
          name: string;
          scopes?: string[];
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          api_key_hash?: string;
          api_key_prefix?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          last_used_at?: string | null;
          name?: string;
          scopes?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      follows: {
        Row: {
          created_at: string;
          followee_id: string;
          follower_id: string;
        };
        Insert: {
          created_at?: string;
          followee_id: string;
          follower_id: string;
        };
        Update: {
          created_at?: string;
          followee_id?: string;
          follower_id?: string;
        };
        Relationships: [];
      };
      gift_catalog: {
        Row: {
          animation_type: string;
          category: string;
          code: string;
          coin_cost: number;
          created_at: string;
          icon: string;
          id: string;
          is_active: boolean;
          label_ar: string;
          label_fr: string;
          sort_order: number;
        };
        Insert: {
          animation_type?: string;
          category?: string;
          code: string;
          coin_cost: number;
          created_at?: string;
          icon: string;
          id?: string;
          is_active?: boolean;
          label_ar: string;
          label_fr: string;
          sort_order?: number;
        };
        Update: {
          animation_type?: string;
          category?: string;
          code?: string;
          coin_cost?: number;
          created_at?: string;
          icon?: string;
          id?: string;
          is_active?: boolean;
          label_ar?: string;
          label_fr?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      identity_verifications: {
        Row: {
          ai_reasoning: string | null;
          ai_recommendation: string | null;
          created_at: string;
          expires_at: string | null;
          face_match_score: number | null;
          id: string;
          id_document_back_path: string | null;
          id_document_front_path: string | null;
          id_document_type: string;
          last_renewal_notified_at: string | null;
          liveness_video_path: string | null;
          next_review_due: string | null;
          ocr_confidence: number | null;
          ocr_extracted: Json | null;
          ordre_match_score: number | null;
          ordre_match_status: string | null;
          rejection_reason: string | null;
          reviewed_at: string | null;
          reviewer_id: string | null;
          reviewer_notes: string | null;
          role_at_submission: string;
          selfie_path: string | null;
          status: string;
          submitted_at: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          ai_reasoning?: string | null;
          ai_recommendation?: string | null;
          created_at?: string;
          expires_at?: string | null;
          face_match_score?: number | null;
          id?: string;
          id_document_back_path?: string | null;
          id_document_front_path?: string | null;
          id_document_type: string;
          last_renewal_notified_at?: string | null;
          liveness_video_path?: string | null;
          next_review_due?: string | null;
          ocr_confidence?: number | null;
          ocr_extracted?: Json | null;
          ordre_match_score?: number | null;
          ordre_match_status?: string | null;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewer_id?: string | null;
          reviewer_notes?: string | null;
          role_at_submission: string;
          selfie_path?: string | null;
          status?: string;
          submitted_at?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          ai_reasoning?: string | null;
          ai_recommendation?: string | null;
          created_at?: string;
          expires_at?: string | null;
          face_match_score?: number | null;
          id?: string;
          id_document_back_path?: string | null;
          id_document_front_path?: string | null;
          id_document_type?: string;
          last_renewal_notified_at?: string | null;
          liveness_video_path?: string | null;
          next_review_due?: string | null;
          ocr_confidence?: number | null;
          ocr_extracted?: Json | null;
          ordre_match_score?: number | null;
          ordre_match_status?: string | null;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewer_id?: string | null;
          reviewer_notes?: string | null;
          role_at_submission?: string;
          selfie_path?: string | null;
          status?: string;
          submitted_at?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      inventory_alerts: {
        Row: {
          acknowledged: boolean;
          acknowledged_at: string | null;
          acknowledged_by: string | null;
          alert_type: string;
          clinic_id: string;
          created_at: string;
          id: string;
          inventory_id: string;
          message: string;
          severity: string;
        };
        Insert: {
          acknowledged?: boolean;
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          alert_type: string;
          clinic_id: string;
          created_at?: string;
          id?: string;
          inventory_id: string;
          message: string;
          severity?: string;
        };
        Update: {
          acknowledged?: boolean;
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          alert_type?: string;
          clinic_id?: string;
          created_at?: string;
          id?: string;
          inventory_id?: string;
          message?: string;
          severity?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_alerts_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_alerts_inventory_id_fkey";
            columns: ["inventory_id"];
            isOneToOne: false;
            referencedRelation: "clinic_inventory";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_lots: {
        Row: {
          clinic_id: string;
          created_at: string;
          currency: string;
          expiry_date: string | null;
          id: string;
          inventory_id: string;
          lot_number: string;
          notes: string | null;
          purchase_order_id: string | null;
          quantity: number;
          received_at: string;
          supplier_id: string | null;
          unit_cost: number;
          updated_at: string;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          currency?: string;
          expiry_date?: string | null;
          id?: string;
          inventory_id: string;
          lot_number: string;
          notes?: string | null;
          purchase_order_id?: string | null;
          quantity?: number;
          received_at?: string;
          supplier_id?: string | null;
          unit_cost?: number;
          updated_at?: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          currency?: string;
          expiry_date?: string | null;
          id?: string;
          inventory_id?: string;
          lot_number?: string;
          notes?: string | null;
          purchase_order_id?: string | null;
          quantity?: number;
          received_at?: string;
          supplier_id?: string | null;
          unit_cost?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_lots_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_lots_inventory_id_fkey";
            columns: ["inventory_id"];
            isOneToOne: false;
            referencedRelation: "clinic_inventory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_lots_purchase_order_id_fkey";
            columns: ["purchase_order_id"];
            isOneToOne: false;
            referencedRelation: "purchase_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_lots_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_movements: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          inventory_id: string;
          lot_id: string | null;
          movement_type: string;
          quantity: number;
          reason: string | null;
          ref_id: string | null;
          ref_type: string | null;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          inventory_id: string;
          lot_id?: string | null;
          movement_type: string;
          quantity: number;
          reason?: string | null;
          ref_id?: string | null;
          ref_type?: string | null;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          inventory_id?: string;
          lot_id?: string | null;
          movement_type?: string;
          quantity?: number;
          reason?: string | null;
          ref_id?: string | null;
          ref_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_movements_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movements_inventory_id_fkey";
            columns: ["inventory_id"];
            isOneToOne: false;
            referencedRelation: "clinic_inventory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movements_lot_id_fkey";
            columns: ["lot_id"];
            isOneToOne: false;
            referencedRelation: "inventory_lots";
            referencedColumns: ["id"];
          },
        ];
      };
      invoice_items: {
        Row: {
          billing_code_id: string | null;
          code: string;
          created_at: string;
          id: string;
          invoice_id: string;
          label: string;
          line_total: number;
          quantity: number;
          unit_price: number;
        };
        Insert: {
          billing_code_id?: string | null;
          code: string;
          created_at?: string;
          id?: string;
          invoice_id: string;
          label: string;
          line_total?: number;
          quantity?: number;
          unit_price?: number;
        };
        Update: {
          billing_code_id?: string | null;
          code?: string;
          created_at?: string;
          id?: string;
          invoice_id?: string;
          label?: string;
          line_total?: number;
          quantity?: number;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_items_billing_code_id_fkey";
            columns: ["billing_code_id"];
            isOneToOne: false;
            referencedRelation: "billing_codes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_items_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      invoices: {
        Row: {
          created_at: string;
          created_by: string | null;
          currency: string;
          id: string;
          invoice_number: string;
          notes: string | null;
          patient_id: string | null;
          patient_name: string;
          patient_phone: string | null;
          sample_id: string | null;
          status: string;
          subtotal: number;
          tax: number;
          total: number;
          updated_at: string;
          payer: string;
          payer_name: string | null;
          insured_number: string | null;
          coverage_percent: number;
          payer_amount: number;
          patient_amount: number | null;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          id?: string;
          invoice_number: string;
          notes?: string | null;
          patient_id?: string | null;
          patient_name: string;
          patient_phone?: string | null;
          sample_id?: string | null;
          status?: string;
          subtotal?: number;
          tax?: number;
          total?: number;
          updated_at?: string;
          payer?: string;
          payer_name?: string | null;
          insured_number?: string | null;
          coverage_percent?: number;
          payer_amount?: number;
          patient_amount?: number | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          id?: string;
          invoice_number?: string;
          notes?: string | null;
          patient_id?: string | null;
          patient_name?: string;
          patient_phone?: string | null;
          sample_id?: string | null;
          status?: string;
          subtotal?: number;
          tax?: number;
          total?: number;
          updated_at?: string;
          payer?: string;
          payer_name?: string | null;
          insured_number?: string | null;
          coverage_percent?: number;
          payer_amount?: number;
          patient_amount?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "invoices_sample_id_fkey";
            columns: ["sample_id"];
            isOneToOne: false;
            referencedRelation: "lab_samples";
            referencedColumns: ["id"];
          },
        ];
      };
      kpi_daily: {
        Row: {
          arr_cents: number;
          churn_rate: number;
          computed_at: string;
          dau: number;
          day: string;
          ltv_cents: number;
          mau: number;
          mrr_cents: number;
          new_signups: number;
          wau: number;
        };
        Insert: {
          arr_cents?: number;
          churn_rate?: number;
          computed_at?: string;
          dau?: number;
          day: string;
          ltv_cents?: number;
          mau?: number;
          mrr_cents?: number;
          new_signups?: number;
          wau?: number;
        };
        Update: {
          arr_cents?: number;
          churn_rate?: number;
          computed_at?: string;
          dau?: number;
          day?: string;
          ltv_cents?: number;
          mau?: number;
          mrr_cents?: number;
          new_signups?: number;
          wau?: number;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          clinic_id: string | null;
          created_at: string;
          email: string;
          id: string;
          invited_by: string;
          role: string;
          status: string;
          user_id: string | null;
        };
        Insert: {
          clinic_id?: string | null;
          created_at?: string;
          email: string;
          id?: string;
          invited_by: string;
          role: string;
          status?: string;
          user_id?: string | null;
        };
        Update: {
          clinic_id?: string | null;
          created_at?: string;
          email?: string;
          id?: string;
          invited_by?: string;
          role?: string;
          status?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      lab_analyzer_messages: {
        Row: {
          analyzer_id: string | null;
          created_at: string;
          error: string | null;
          id: string;
          ip: string | null;
          matched_sample_id: string | null;
          parsed: Json | null;
          protocol: string;
          raw_payload: string;
          status: string;
          direction: string;
          kind: string;
        };
        Insert: {
          analyzer_id?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          ip?: string | null;
          matched_sample_id?: string | null;
          parsed?: Json | null;
          protocol: string;
          raw_payload: string;
          status?: string;
          direction?: string;
          kind?: string;
        };
        Update: {
          analyzer_id?: string | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          ip?: string | null;
          matched_sample_id?: string | null;
          parsed?: Json | null;
          protocol?: string;
          raw_payload?: string;
          status?: string;
          direction?: string;
          kind?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lab_analyzer_messages_analyzer_id_fkey";
            columns: ["analyzer_id"];
            isOneToOne: false;
            referencedRelation: "lab_analyzers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lab_analyzer_messages_matched_sample_id_fkey";
            columns: ["matched_sample_id"];
            isOneToOne: false;
            referencedRelation: "lab_samples";
            referencedColumns: ["id"];
          },
        ];
      };
      lab_analyzers: {
        Row: {
          active: boolean;
          allowed_ip: unknown;
          api_key_hash: string;
          clinic_id: string;
          created_at: string;
          created_by: string;
          id: string;
          last_seen_at: string | null;
          model: string | null;
          name: string;
          protocol: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          allowed_ip?: unknown;
          api_key_hash: string;
          clinic_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          last_seen_at?: string | null;
          model?: string | null;
          name: string;
          protocol: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          allowed_ip?: unknown;
          api_key_hash?: string;
          clinic_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          last_seen_at?: string | null;
          model?: string | null;
          name?: string;
          protocol?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      lab_result_access: {
        Row: {
          access_token: string;
          created_at: string;
          expires_at: string;
          id: string;
          last_viewed_at: string | null;
          locked_until: string | null;
          pin_attempts: number;
          pin_hash: string;
          revoked_at: string | null;
          sample_id: string;
          view_count: number;
        };
        Insert: {
          access_token: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          last_viewed_at?: string | null;
          locked_until?: string | null;
          pin_attempts?: number;
          pin_hash: string;
          revoked_at?: string | null;
          sample_id: string;
          view_count?: number;
        };
        Update: {
          access_token?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          last_viewed_at?: string | null;
          locked_until?: string | null;
          pin_attempts?: number;
          pin_hash?: string;
          revoked_at?: string | null;
          sample_id?: string;
          view_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "lab_result_access_sample_id_fkey";
            columns: ["sample_id"];
            isOneToOne: false;
            referencedRelation: "lab_samples";
            referencedColumns: ["id"];
          },
        ];
      };
      lab_result_history: {
        Row: {
          action: string;
          analyte: string;
          changed_at: string;
          changed_by: string | null;
          id: string;
          new_flag: string | null;
          new_unit: string | null;
          new_value: string | null;
          old_flag: string | null;
          old_unit: string | null;
          old_value: string | null;
          reason: string | null;
          result_id: string;
          sample_id: string;
        };
        Insert: {
          action: string;
          analyte: string;
          changed_at?: string;
          changed_by?: string | null;
          id?: string;
          new_flag?: string | null;
          new_unit?: string | null;
          new_value?: string | null;
          old_flag?: string | null;
          old_unit?: string | null;
          old_value?: string | null;
          reason?: string | null;
          result_id: string;
          sample_id: string;
        };
        Update: {
          action?: string;
          analyte?: string;
          changed_at?: string;
          changed_by?: string | null;
          id?: string;
          new_flag?: string | null;
          new_unit?: string | null;
          new_value?: string | null;
          old_flag?: string | null;
          old_unit?: string | null;
          old_value?: string | null;
          reason?: string | null;
          result_id?: string;
          sample_id?: string;
        };
        Relationships: [];
      };
      lab_tests: {
        Row: {
          active: boolean;
          clinic_id: string;
          code: string;
          created_at: string;
          critical_high: number | null;
          critical_low: number | null;
          decimals: number;
          id: string;
          loinc_code: string | null;
          name_ar: string | null;
          name_en: string | null;
          name_fr: string;
          price: number;
          ref_high: number | null;
          ref_low: number | null;
          ref_text: string | null;
          section: string;
          tube_type: string;
          turnaround_hours: number | null;
          unit: string | null;
          updated_at: string;
          delta_percent: number | null;
          delta_days: number | null;
          autoverify: boolean;
          result_type: string;
          choices: string[];
          normal_choices: string[];
          position: number;
        };
        Insert: {
          active?: boolean;
          clinic_id: string;
          code: string;
          created_at?: string;
          critical_high?: number | null;
          critical_low?: number | null;
          decimals?: number;
          id?: string;
          loinc_code?: string | null;
          name_ar?: string | null;
          name_en?: string | null;
          name_fr: string;
          price?: number;
          ref_high?: number | null;
          ref_low?: number | null;
          ref_text?: string | null;
          section?: string;
          tube_type?: string;
          turnaround_hours?: number | null;
          unit?: string | null;
          updated_at?: string;
          delta_percent?: number | null;
          delta_days?: number | null;
          autoverify?: boolean;
          result_type?: string;
          choices?: string[];
          normal_choices?: string[];
          position?: number;
        };
        Update: {
          active?: boolean;
          clinic_id?: string;
          code?: string;
          created_at?: string;
          critical_high?: number | null;
          critical_low?: number | null;
          decimals?: number;
          id?: string;
          loinc_code?: string | null;
          name_ar?: string | null;
          name_en?: string | null;
          name_fr?: string;
          price?: number;
          ref_high?: number | null;
          ref_low?: number | null;
          ref_text?: string | null;
          section?: string;
          tube_type?: string;
          turnaround_hours?: number | null;
          unit?: string | null;
          updated_at?: string;
          delta_percent?: number | null;
          delta_days?: number | null;
          autoverify?: boolean;
          result_type?: string;
          choices?: string[];
          normal_choices?: string[];
          position?: number;
        };
        Relationships: [];
      };
      lab_sample_tests: {
        Row: {
          created_at: string;
          id: string;
          sample_id: string;
          status: string;
          test_id: string;
          panel_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          sample_id: string;
          status?: string;
          test_id: string;
          panel_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          sample_id?: string;
          status?: string;
          test_id?: string;
          panel_id?: string | null;
        };
        Relationships: [];
      };
      lab_analyzer_tests: {
        Row: {
          analyzer_code: string;
          analyzer_id: string;
          created_at: string;
          factor: number;
          id: string;
          send_orders: boolean;
          test_id: string;
        };
        Insert: {
          analyzer_code: string;
          analyzer_id: string;
          created_at?: string;
          factor?: number;
          id?: string;
          send_orders?: boolean;
          test_id: string;
        };
        Update: {
          analyzer_code?: string;
          analyzer_id?: string;
          created_at?: string;
          factor?: number;
          id?: string;
          send_orders?: boolean;
          test_id?: string;
        };
        Relationships: [];
      };
      lab_print_agents: {
        Row: {
          active: boolean;
          allowed_ip: string | null;
          clinic_id: string;
          created_at: string;
          created_by: string;
          id: string;
          key_hash: string;
          last_seen_at: string | null;
          name: string;
        };
        Insert: {
          active?: boolean;
          allowed_ip?: string | null;
          clinic_id: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          key_hash: string;
          last_seen_at?: string | null;
          name: string;
        };
        Update: {
          active?: boolean;
          allowed_ip?: string | null;
          clinic_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          key_hash?: string;
          last_seen_at?: string | null;
          name?: string;
        };
        Relationships: [];
      };
      lab_printers: {
        Row: {
          active: boolean;
          agent_id: string | null;
          clinic_id: string;
          connection: string;
          created_at: string;
          device: string | null;
          dpi: number;
          host: string | null;
          id: string;
          is_default: boolean;
          kind: string;
          label_height_mm: number;
          label_width_mm: number;
          language: string;
          name: string;
          port: number;
          system_name: string | null;
        };
        Insert: {
          active?: boolean;
          agent_id?: string | null;
          clinic_id: string;
          connection: string;
          created_at?: string;
          device?: string | null;
          dpi?: number;
          host?: string | null;
          id?: string;
          is_default?: boolean;
          kind: string;
          label_height_mm?: number;
          label_width_mm?: number;
          language: string;
          name: string;
          port?: number;
          system_name?: string | null;
        };
        Update: {
          active?: boolean;
          agent_id?: string | null;
          clinic_id?: string;
          connection?: string;
          created_at?: string;
          device?: string | null;
          dpi?: number;
          host?: string | null;
          id?: string;
          is_default?: boolean;
          kind?: string;
          label_height_mm?: number;
          label_width_mm?: number;
          language?: string;
          name?: string;
          port?: number;
          system_name?: string | null;
        };
        Relationships: [];
      };
      lab_print_jobs: {
        Row: {
          agent_id: string | null;
          claimed_at: string | null;
          clinic_id: string;
          copies: number;
          created_at: string;
          created_by: string;
          done_at: string | null;
          error: string | null;
          id: string;
          kind: string;
          payload: string;
          printer_id: string;
          status: string;
        };
        Insert: {
          agent_id?: string | null;
          claimed_at?: string | null;
          clinic_id: string;
          copies?: number;
          created_at?: string;
          created_by?: string;
          done_at?: string | null;
          error?: string | null;
          id?: string;
          kind: string;
          payload: string;
          printer_id: string;
          status?: string;
        };
        Update: {
          agent_id?: string | null;
          claimed_at?: string | null;
          clinic_id?: string;
          copies?: number;
          created_at?: string;
          created_by?: string;
          done_at?: string | null;
          error?: string | null;
          id?: string;
          kind?: string;
          payload?: string;
          printer_id?: string;
          status?: string;
        };
        Relationships: [];
      };
      lab_ticket_counters: {
        Row: {
          clinic_id: string;
          day: string;
          last_number: number;
        };
        Insert: {
          clinic_id: string;
          day: string;
          last_number?: number;
        };
        Update: {
          clinic_id?: string;
          day?: string;
          last_number?: number;
        };
        Relationships: [];
      };
      lab_blood_group_determinations: {
        Row: {
          abo: string;
          antibody_identity: string | null;
          antibody_screen: string | null;
          clinic_id: string;
          created_at: string;
          id: string;
          kel1: string | null;
          notes: string | null;
          patient_id: string;
          performed_at: string;
          performed_by: string;
          reagent_lot: string | null;
          rh_c: string | null;
          rh_c_upper: string | null;
          rh_e: string | null;
          rh_e_upper: string | null;
          rhd: string;
          sample_id: string;
          second_reader_name: string | null;
          status: string;
          technique: string;
          validated_at: string | null;
          validated_by: string | null;
        };
        Insert: {
          abo: string;
          antibody_identity?: string | null;
          antibody_screen?: string | null;
          clinic_id: string;
          created_at?: string;
          id?: string;
          kel1?: string | null;
          notes?: string | null;
          patient_id: string;
          performed_at?: string;
          performed_by?: string;
          reagent_lot?: string | null;
          rh_c?: string | null;
          rh_c_upper?: string | null;
          rh_e?: string | null;
          rh_e_upper?: string | null;
          rhd: string;
          sample_id: string;
          second_reader_name?: string | null;
          status?: string;
          technique: string;
          validated_at?: string | null;
          validated_by?: string | null;
        };
        Update: {
          abo?: string;
          antibody_identity?: string | null;
          antibody_screen?: string | null;
          clinic_id?: string;
          created_at?: string;
          id?: string;
          kel1?: string | null;
          notes?: string | null;
          patient_id?: string;
          performed_at?: string;
          performed_by?: string;
          reagent_lot?: string | null;
          rh_c?: string | null;
          rh_c_upper?: string | null;
          rh_e?: string | null;
          rh_e_upper?: string | null;
          rhd?: string;
          sample_id?: string;
          second_reader_name?: string | null;
          status?: string;
          technique?: string;
          validated_at?: string | null;
          validated_by?: string | null;
        };
        Relationships: [];
      };
      lab_blood_group_cards: {
        Row: {
          abo: string;
          antibody_identity: string | null;
          antibody_screen: string | null;
          antibody_screen_at: string | null;
          card_number: string;
          clinic_id: string;
          determination_ids: string[];
          id: string;
          issued_at: string;
          issued_by: string;
          kel1: string | null;
          patient_birth_date: string | null;
          patient_id: string;
          patient_name: string;
          patient_sex: string | null;
          revoke_reason: string | null;
          revoked_at: string | null;
          rh_c: string | null;
          rh_c_upper: string | null;
          rh_e: string | null;
          rh_e_upper: string | null;
          rhd: string;
          status: string;
        };
        Insert: {
          abo: string;
          antibody_identity?: string | null;
          antibody_screen?: string | null;
          antibody_screen_at?: string | null;
          card_number: string;
          clinic_id: string;
          determination_ids: string[];
          id?: string;
          issued_at?: string;
          issued_by: string;
          kel1?: string | null;
          patient_birth_date?: string | null;
          patient_id: string;
          patient_name: string;
          patient_sex?: string | null;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          rh_c?: string | null;
          rh_c_upper?: string | null;
          rh_e?: string | null;
          rh_e_upper?: string | null;
          rhd: string;
          status: string;
        };
        Update: {
          abo?: string;
          antibody_identity?: string | null;
          antibody_screen?: string | null;
          antibody_screen_at?: string | null;
          card_number?: string;
          clinic_id?: string;
          determination_ids?: string[];
          id?: string;
          issued_at?: string;
          issued_by?: string;
          kel1?: string | null;
          patient_birth_date?: string | null;
          patient_id?: string;
          patient_name?: string;
          patient_sex?: string | null;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          rh_c?: string | null;
          rh_c_upper?: string | null;
          rh_e?: string | null;
          rh_e_upper?: string | null;
          rhd?: string;
          status?: string;
        };
        Relationships: [];
      };
      lab_test_ranges: {
        Row: {
          age_max_days: number | null;
          age_min_days: number | null;
          created_at: string;
          critical_high: number | null;
          critical_low: number | null;
          id: string;
          ref_high: number | null;
          ref_low: number | null;
          sex: string | null;
          test_id: string;
        };
        Insert: {
          age_max_days?: number | null;
          age_min_days?: number | null;
          created_at?: string;
          critical_high?: number | null;
          critical_low?: number | null;
          id?: string;
          ref_high?: number | null;
          ref_low?: number | null;
          sex?: string | null;
          test_id: string;
        };
        Update: {
          age_max_days?: number | null;
          age_min_days?: number | null;
          created_at?: string;
          critical_high?: number | null;
          critical_low?: number | null;
          id?: string;
          ref_high?: number | null;
          ref_low?: number | null;
          sex?: string | null;
          test_id?: string;
        };
        Relationships: [];
      };
      lab_critical_alerts: {
        Row: {
          analyte: string;
          call_note: string | null;
          called_at: string | null;
          called_by: string | null;
          called_to: string | null;
          clinic_id: string;
          created_at: string;
          doctor_id: string | null;
          doctor_notified_at: string | null;
          flag: string;
          id: string;
          patient_id: string | null;
          result_id: string | null;
          sample_id: string;
          unit: string | null;
          value: string;
        };
        Insert: {
          analyte: string;
          call_note?: string | null;
          called_at?: string | null;
          called_by?: string | null;
          called_to?: string | null;
          clinic_id: string;
          created_at?: string;
          doctor_id?: string | null;
          doctor_notified_at?: string | null;
          flag: string;
          id?: string;
          patient_id?: string | null;
          result_id?: string | null;
          sample_id: string;
          unit?: string | null;
          value: string;
        };
        Update: {
          analyte?: string;
          call_note?: string | null;
          called_at?: string | null;
          called_by?: string | null;
          called_to?: string | null;
          clinic_id?: string;
          created_at?: string;
          doctor_id?: string | null;
          doctor_notified_at?: string | null;
          flag?: string;
          id?: string;
          patient_id?: string | null;
          result_id?: string | null;
          sample_id?: string;
          unit?: string | null;
          value?: string;
        };
        Relationships: [];
      };
      lab_qc_materials: {
        Row: {
          active: boolean;
          analyzer_id: string | null;
          clinic_id: string;
          created_at: string;
          expires_on: string | null;
          id: string;
          level: string;
          lot: string;
          name: string;
          qc_code: string | null;
          target_mean: number;
          target_sd: number;
          test_id: string;
          unit: string | null;
        };
        Insert: {
          active?: boolean;
          analyzer_id?: string | null;
          clinic_id: string;
          created_at?: string;
          expires_on?: string | null;
          id?: string;
          level: string;
          lot: string;
          name: string;
          qc_code?: string | null;
          target_mean: number;
          target_sd: number;
          test_id: string;
          unit?: string | null;
        };
        Update: {
          active?: boolean;
          analyzer_id?: string | null;
          clinic_id?: string;
          created_at?: string;
          expires_on?: string | null;
          id?: string;
          level?: string;
          lot?: string;
          name?: string;
          qc_code?: string | null;
          target_mean?: number;
          target_sd?: number;
          test_id?: string;
          unit?: string | null;
        };
        Relationships: [];
      };
      lab_qc_results: {
        Row: {
          analyzer_id: string | null;
          clinic_id: string;
          comment: string | null;
          created_at: string;
          entered_by: string | null;
          id: string;
          material_id: string;
          measured_at: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          rules: string[];
          source: string;
          status: string;
          value: number;
          z: number;
        };
        Insert: {
          analyzer_id?: string | null;
          clinic_id: string;
          comment?: string | null;
          created_at?: string;
          entered_by?: string | null;
          id?: string;
          material_id: string;
          measured_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          rules?: string[];
          source: string;
          status: string;
          value: number;
          z: number;
        };
        Update: {
          analyzer_id?: string | null;
          clinic_id?: string;
          comment?: string | null;
          created_at?: string;
          entered_by?: string | null;
          id?: string;
          material_id?: string;
          measured_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          rules?: string[];
          source?: string;
          status?: string;
          value?: number;
          z?: number;
        };
        Relationships: [];
      };
      lab_micro_reports: {
        Row: {
          conclusion: string | null;
          created_at: string;
          culture: string | null;
          culture_status: string;
          id: string;
          macroscopy: string | null;
          microscopy: string | null;
          sample_id: string;
          specimen: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          conclusion?: string | null;
          created_at?: string;
          culture?: string | null;
          culture_status?: string;
          id?: string;
          macroscopy?: string | null;
          microscopy?: string | null;
          sample_id: string;
          specimen?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          conclusion?: string | null;
          created_at?: string;
          culture?: string | null;
          culture_status?: string;
          id?: string;
          macroscopy?: string | null;
          microscopy?: string | null;
          sample_id?: string;
          specimen?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      lab_micro_isolates: {
        Row: {
          comment: string | null;
          created_at: string;
          id: string;
          organism: string;
          position: number;
          quantity: string | null;
          report_id: string;
          sample_id: string;
        };
        Insert: {
          comment?: string | null;
          created_at?: string;
          id?: string;
          organism: string;
          position?: number;
          quantity?: string | null;
          report_id: string;
          sample_id: string;
        };
        Update: {
          comment?: string | null;
          created_at?: string;
          id?: string;
          organism?: string;
          position?: number;
          quantity?: string | null;
          report_id?: string;
          sample_id?: string;
        };
        Relationships: [];
      };
      lab_micro_susceptibilities: {
        Row: {
          antibiotic: string;
          created_at: string;
          id: string;
          interpretation: string;
          isolate_id: string;
          measure: number | null;
          method: string;
          sample_id: string;
        };
        Insert: {
          antibiotic: string;
          created_at?: string;
          id?: string;
          interpretation: string;
          isolate_id: string;
          measure?: number | null;
          method?: string;
          sample_id: string;
        };
        Update: {
          antibiotic?: string;
          created_at?: string;
          id?: string;
          interpretation?: string;
          isolate_id?: string;
          measure?: number | null;
          method?: string;
          sample_id?: string;
        };
        Relationships: [];
      };
      lab_micro_breakpoints: {
        Row: {
          antibiotic: string;
          clinic_id: string;
          created_at: string;
          id: string;
          method: string;
          organism_group: string;
          r_breakpoint: number;
          s_breakpoint: number;
          source: string | null;
        };
        Insert: {
          antibiotic: string;
          clinic_id: string;
          created_at?: string;
          id?: string;
          method: string;
          organism_group: string;
          r_breakpoint: number;
          s_breakpoint: number;
          source?: string | null;
        };
        Update: {
          antibiotic?: string;
          clinic_id?: string;
          created_at?: string;
          id?: string;
          method?: string;
          organism_group?: string;
          r_breakpoint?: number;
          s_breakpoint?: number;
          source?: string | null;
        };
        Relationships: [];
      };
      lab_referrals: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          external_ref: string | null;
          id: string;
          notes: string | null;
          partner_contact: string | null;
          partner_name: string;
          received_at: string | null;
          sample_id: string;
          sent_at: string | null;
          status: string;
          test_ids: string[];
          updated_at: string;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          external_ref?: string | null;
          id?: string;
          notes?: string | null;
          partner_contact?: string | null;
          partner_name: string;
          received_at?: string | null;
          sample_id: string;
          sent_at?: string | null;
          status?: string;
          test_ids: string[];
          updated_at?: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          external_ref?: string | null;
          id?: string;
          notes?: string | null;
          partner_contact?: string | null;
          partner_name?: string;
          received_at?: string | null;
          sample_id?: string;
          sent_at?: string | null;
          status?: string;
          test_ids?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      lab_reagents: {
        Row: {
          active: boolean;
          clinic_id: string;
          created_at: string;
          id: string;
          min_stock: number;
          name: string;
          reference: string | null;
          storage: string | null;
          supplier: string | null;
          unit: string;
        };
        Insert: {
          active?: boolean;
          clinic_id: string;
          created_at?: string;
          id?: string;
          min_stock?: number;
          name: string;
          reference?: string | null;
          storage?: string | null;
          supplier?: string | null;
          unit?: string;
        };
        Update: {
          active?: boolean;
          clinic_id?: string;
          created_at?: string;
          id?: string;
          min_stock?: number;
          name?: string;
          reference?: string | null;
          storage?: string | null;
          supplier?: string | null;
          unit?: string;
        };
        Relationships: [];
      };
      lab_reagent_lots: {
        Row: {
          clinic_id: string;
          created_at: string;
          expires_on: string | null;
          id: string;
          lot: string;
          opened_on: string | null;
          quantity: number;
          reagent_id: string;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          expires_on?: string | null;
          id?: string;
          lot: string;
          opened_on?: string | null;
          quantity?: number;
          reagent_id: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          expires_on?: string | null;
          id?: string;
          lot?: string;
          opened_on?: string | null;
          quantity?: number;
          reagent_id?: string;
        };
        Relationships: [];
      };
      lab_reagent_movements: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: string;
          lot_id: string;
          quantity: number;
          reason: string | null;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: string;
          lot_id: string;
          quantity: number;
          reason?: string | null;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          lot_id?: string;
          quantity?: number;
          reason?: string | null;
        };
        Relationships: [];
      };
      lab_panels: {
        Row: {
          active: boolean;
          clinic_id: string;
          code: string;
          created_at: string;
          id: string;
          name_ar: string | null;
          name_en: string | null;
          name_fr: string;
          price: number;
          section: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          clinic_id: string;
          code: string;
          created_at?: string;
          id?: string;
          name_ar?: string | null;
          name_en?: string | null;
          name_fr: string;
          price?: number;
          section?: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          clinic_id?: string;
          code?: string;
          created_at?: string;
          id?: string;
          name_ar?: string | null;
          name_en?: string | null;
          name_fr?: string;
          price?: number;
          section?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      lab_panel_tests: {
        Row: {
          panel_id: string;
          position: number;
          test_id: string;
        };
        Insert: {
          panel_id: string;
          position?: number;
          test_id: string;
        };
        Update: {
          panel_id?: string;
          position?: number;
          test_id?: string;
        };
        Relationships: [];
      };
      lab_results: {
        Row: {
          analyte: string;
          analyzer_id: string | null;
          created_at: string;
          flag: string | null;
          id: string;
          loinc_code: string | null;
          observed_at: string | null;
          ref_high: number | null;
          ref_low: number | null;
          ref_text: string | null;
          sample_id: string;
          status: string;
          unit: string | null;
          value: string;
          correction_reason: string | null;
          corrected_by: string | null;
          corrected_at: string | null;
          test_id: string | null;
          analyzer_flag: string | null;
          comment: string | null;
          entered_by: string | null;
          critical: boolean;
          delta_failed: boolean;
          delta_change_percent: number | null;
          hold_reasons: string[];
          autoverified: boolean;
          technical_validated_by: string | null;
          technical_validated_at: string | null;
          referral_id: string | null;
        };
        Insert: {
          analyte: string;
          analyzer_id?: string | null;
          created_at?: string;
          flag?: string | null;
          id?: string;
          loinc_code?: string | null;
          observed_at?: string | null;
          ref_high?: number | null;
          ref_low?: number | null;
          ref_text?: string | null;
          sample_id: string;
          status?: string;
          unit?: string | null;
          value: string;
          correction_reason?: string | null;
          corrected_by?: string | null;
          corrected_at?: string | null;
          test_id?: string | null;
          analyzer_flag?: string | null;
          comment?: string | null;
          entered_by?: string | null;
          critical?: boolean;
          delta_failed?: boolean;
          delta_change_percent?: number | null;
          hold_reasons?: string[];
          autoverified?: boolean;
          technical_validated_by?: string | null;
          technical_validated_at?: string | null;
          referral_id?: string | null;
        };
        Update: {
          analyte?: string;
          analyzer_id?: string | null;
          created_at?: string;
          flag?: string | null;
          id?: string;
          loinc_code?: string | null;
          observed_at?: string | null;
          ref_high?: number | null;
          ref_low?: number | null;
          ref_text?: string | null;
          sample_id?: string;
          status?: string;
          unit?: string | null;
          value?: string;
          correction_reason?: string | null;
          corrected_by?: string | null;
          corrected_at?: string | null;
          test_id?: string | null;
          analyzer_flag?: string | null;
          comment?: string | null;
          entered_by?: string | null;
          critical?: boolean;
          delta_failed?: boolean;
          delta_change_percent?: number | null;
          hold_reasons?: string[];
          autoverified?: boolean;
          technical_validated_by?: string | null;
          technical_validated_at?: string | null;
          referral_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "lab_results_analyzer_id_fkey";
            columns: ["analyzer_id"];
            isOneToOne: false;
            referencedRelation: "lab_analyzers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lab_results_sample_id_fkey";
            columns: ["sample_id"];
            isOneToOne: false;
            referencedRelation: "lab_samples";
            referencedColumns: ["id"];
          },
        ];
      };
      lab_samples: {
        Row: {
          clinic_id: string | null;
          collected_at: string;
          created_at: string;
          id: string;
          notes: string | null;
          patient_id: string | null;
          patient_name: string;
          sample_code: string;
          status: string;
          technician_id: string | null;
          test_type: string;
          tube_color: string | null;
          updated_at: string;
          urgency: string;
          validated_at: string | null;
          validated_by: string | null;
          received_at: string | null;
        };
        Insert: {
          clinic_id?: string | null;
          collected_at?: string;
          created_at?: string;
          id?: string;
          notes?: string | null;
          patient_id?: string | null;
          patient_name: string;
          sample_code: string;
          status?: string;
          technician_id?: string | null;
          test_type: string;
          tube_color?: string | null;
          updated_at?: string;
          urgency?: string;
          validated_at?: string | null;
          validated_by?: string | null;
          received_at?: string | null;
        };
        Update: {
          clinic_id?: string | null;
          collected_at?: string;
          created_at?: string;
          id?: string;
          notes?: string | null;
          patient_id?: string | null;
          patient_name?: string;
          sample_code?: string;
          status?: string;
          technician_id?: string | null;
          test_type?: string;
          tube_color?: string | null;
          updated_at?: string;
          urgency?: string;
          validated_at?: string | null;
          validated_by?: string | null;
          received_at?: string | null;
        };
        Relationships: [];
      };
      lab_signatures: {
        Row: {
          biologist_id: string;
          cps_card_serial: string | null;
          id: string;
          revoke_reason: string | null;
          revoked_at: string | null;
          sample_id: string;
          signature_hash: string;
          signed_at: string;
        };
        Insert: {
          biologist_id: string;
          cps_card_serial?: string | null;
          id?: string;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          sample_id: string;
          signature_hash: string;
          signed_at?: string;
        };
        Update: {
          biologist_id?: string;
          cps_card_serial?: string | null;
          id?: string;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          sample_id?: string;
          signature_hash?: string;
          signed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lab_signatures_sample_id_fkey";
            columns: ["sample_id"];
            isOneToOne: false;
            referencedRelation: "lab_samples";
            referencedColumns: ["id"];
          },
        ];
      };
      label_templates: {
        Row: {
          active: boolean;
          created_at: string;
          fields: Json;
          height_mm: number;
          id: string;
          is_default: boolean;
          name: string;
          updated_at: string;
          width_mm: number;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          fields?: Json;
          height_mm?: number;
          id?: string;
          is_default?: boolean;
          name: string;
          updated_at?: string;
          width_mm?: number;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          fields?: Json;
          height_mm?: number;
          id?: string;
          is_default?: boolean;
          name?: string;
          updated_at?: string;
          width_mm?: number;
        };
        Relationships: [];
      };
      live_chat_messages: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          is_hidden: boolean;
          stream_id: string;
          user_id: string;
        };
        Insert: {
          content: string;
          created_at?: string;
          id?: string;
          is_hidden?: boolean;
          stream_id: string;
          user_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: string;
          is_hidden?: boolean;
          stream_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "live_chat_messages_stream_id_fkey";
            columns: ["stream_id"];
            isOneToOne: false;
            referencedRelation: "live_streams";
            referencedColumns: ["id"];
          },
        ];
      };
      live_gifts_sent: {
        Row: {
          coin_cost: number;
          created_at: string;
          gift_id: string;
          id: string;
          qty: number;
          sender_id: string;
          stream_id: string;
        };
        Insert: {
          coin_cost: number;
          created_at?: string;
          gift_id: string;
          id?: string;
          qty?: number;
          sender_id: string;
          stream_id: string;
        };
        Update: {
          coin_cost?: number;
          created_at?: string;
          gift_id?: string;
          id?: string;
          qty?: number;
          sender_id?: string;
          stream_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "live_gifts_sent_gift_id_fkey";
            columns: ["gift_id"];
            isOneToOne: false;
            referencedRelation: "gift_catalog";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "live_gifts_sent_stream_id_fkey";
            columns: ["stream_id"];
            isOneToOne: false;
            referencedRelation: "live_streams";
            referencedColumns: ["id"];
          },
        ];
      };
      live_streams: {
        Row: {
          category: string;
          cover_url: string | null;
          created_at: string;
          description: string | null;
          ended_at: string | null;
          host_id: string;
          id: string;
          livekit_room: string;
          replay_video_id: string | null;
          scheduled_at: string | null;
          started_at: string | null;
          status: string;
          title: string;
          total_gifts_coins: number;
          updated_at: string;
          viewer_count: number;
          viewer_count_peak: number;
          visibility: string;
        };
        Insert: {
          category?: string;
          cover_url?: string | null;
          created_at?: string;
          description?: string | null;
          ended_at?: string | null;
          host_id: string;
          id?: string;
          livekit_room: string;
          replay_video_id?: string | null;
          scheduled_at?: string | null;
          started_at?: string | null;
          status?: string;
          title: string;
          total_gifts_coins?: number;
          updated_at?: string;
          viewer_count?: number;
          viewer_count_peak?: number;
          visibility?: string;
        };
        Update: {
          category?: string;
          cover_url?: string | null;
          created_at?: string;
          description?: string | null;
          ended_at?: string | null;
          host_id?: string;
          id?: string;
          livekit_room?: string;
          replay_video_id?: string | null;
          scheduled_at?: string | null;
          started_at?: string | null;
          status?: string;
          title?: string;
          total_gifts_coins?: number;
          updated_at?: string;
          viewer_count?: number;
          viewer_count_peak?: number;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "live_streams_replay_video_id_fkey";
            columns: ["replay_video_id"];
            isOneToOne: false;
            referencedRelation: "short_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      live_viewers: {
        Row: {
          joined_at: string;
          left_at: string | null;
          stream_id: string;
          user_id: string;
        };
        Insert: {
          joined_at?: string;
          left_at?: string | null;
          stream_id: string;
          user_id: string;
        };
        Update: {
          joined_at?: string;
          left_at?: string | null;
          stream_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "live_viewers_stream_id_fkey";
            columns: ["stream_id"];
            isOneToOne: false;
            referencedRelation: "live_streams";
            referencedColumns: ["id"];
          },
        ];
      };
      medical_audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_role: string | null;
          after: Json | null;
          before: Json | null;
          clinic_id: string | null;
          created_at: string;
          id: string;
          ip: string | null;
          patient_id: string | null;
          reason: string | null;
          resource_id: string | null;
          resource_type: string | null;
          user_agent: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          actor_role?: string | null;
          after?: Json | null;
          before?: Json | null;
          clinic_id?: string | null;
          created_at?: string;
          id?: string;
          ip?: string | null;
          patient_id?: string | null;
          reason?: string | null;
          resource_id?: string | null;
          resource_type?: string | null;
          user_agent?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_role?: string | null;
          after?: Json | null;
          before?: Json | null;
          clinic_id?: string | null;
          created_at?: string;
          id?: string;
          ip?: string | null;
          patient_id?: string | null;
          reason?: string | null;
          resource_id?: string | null;
          resource_type?: string | null;
          user_agent?: string | null;
        };
        Relationships: [];
      };
      medical_codes: {
        Row: {
          active: boolean;
          chapter: string | null;
          code: string;
          created_at: string;
          id: string;
          label_ar: string | null;
          label_fr: string;
          parent_code: string | null;
          system: string;
        };
        Insert: {
          active?: boolean;
          chapter?: string | null;
          code: string;
          created_at?: string;
          id?: string;
          label_ar?: string | null;
          label_fr: string;
          parent_code?: string | null;
          system: string;
        };
        Update: {
          active?: boolean;
          chapter?: string | null;
          code?: string;
          created_at?: string;
          id?: string;
          label_ar?: string | null;
          label_fr?: string;
          parent_code?: string | null;
          system?: string;
        };
        Relationships: [];
      };
      medical_corpus_chunks: {
        Row: {
          citation: string | null;
          content: string;
          created_at: string;
          embedding: string | null;
          id: string;
          metadata: Json | null;
          source_id: string;
        };
        Insert: {
          citation?: string | null;
          content: string;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          metadata?: Json | null;
          source_id: string;
        };
        Update: {
          citation?: string | null;
          content?: string;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          metadata?: Json | null;
          source_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "medical_corpus_chunks_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "corpus_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      mail_accounts: {
        Row: {
          user_id: string;
          address: string;
          display_name: string;
          quota_bytes: number;
          status: "active" | "read_only" | "suspended";
          created_at: string;
        };
        Insert: {
          user_id: string;
          address: string;
          display_name: string;
          quota_bytes?: number;
          status?: "active" | "read_only" | "suspended";
          created_at?: string;
        };
        Update: {
          user_id?: string;
          address?: string;
          display_name?: string;
          quota_bytes?: number;
          status?: "active" | "read_only" | "suspended";
          created_at?: string;
        };
        Relationships: [];
      };
      medical_files: {
        Row: {
          category: string | null;
          created_at: string;
          doctor_id: string;
          file_name: string;
          id: string;
          mime_type: string | null;
          patient_id: string;
          size_bytes: number | null;
          storage_path: string;
          visit_id: string | null;
        };
        Insert: {
          category?: string | null;
          created_at?: string;
          doctor_id: string;
          file_name: string;
          id?: string;
          mime_type?: string | null;
          patient_id: string;
          size_bytes?: number | null;
          storage_path: string;
          visit_id?: string | null;
        };
        Update: {
          category?: string | null;
          created_at?: string;
          doctor_id?: string;
          file_name?: string;
          id?: string;
          mime_type?: string | null;
          patient_id?: string;
          size_bytes?: number | null;
          storage_path?: string;
          visit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "medical_files_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "medical_files_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      medical_history: {
        Row: {
          created_at: string;
          description: string;
          doctor_id: string;
          id: string;
          occurred_at: string | null;
          patient_id: string;
          type: string;
        };
        Insert: {
          created_at?: string;
          description: string;
          doctor_id: string;
          id?: string;
          occurred_at?: string | null;
          patient_id: string;
          type: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          doctor_id?: string;
          id?: string;
          occurred_at?: string | null;
          patient_id?: string;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "medical_history_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
        ];
      };
      message_attachments: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          message_id: string;
          mime: string;
          name: string;
          size_bytes: number;
          url: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          kind?: string;
          message_id: string;
          mime: string;
          name: string;
          size_bytes?: number;
          url: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          message_id?: string;
          mime?: string;
          name?: string;
          size_bytes?: number;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_attachments_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          attachments: Json;
          body: string;
          conversation_id: string;
          created_at: string;
          encrypted_payload: Json | null;
          id: string;
          sender_id: string;
        };
        Insert: {
          attachments?: Json;
          body: string;
          conversation_id: string;
          created_at?: string;
          encrypted_payload?: Json | null;
          id?: string;
          sender_id: string;
        };
        Update: {
          attachments?: Json;
          body?: string;
          conversation_id?: string;
          created_at?: string;
          encrypted_payload?: Json | null;
          id?: string;
          sender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_decisions: {
        Row: {
          action: string;
          automated: boolean;
          categories: Json | null;
          created_at: string;
          decided_by: string | null;
          id: string;
          target_id: string;
          target_type: string;
          toxicity_score: number | null;
        };
        Insert: {
          action?: string;
          automated?: boolean;
          categories?: Json | null;
          created_at?: string;
          decided_by?: string | null;
          id?: string;
          target_id: string;
          target_type: string;
          toxicity_score?: number | null;
        };
        Update: {
          action?: string;
          automated?: boolean;
          categories?: Json | null;
          created_at?: string;
          decided_by?: string | null;
          id?: string;
          target_id?: string;
          target_type?: string;
          toxicity_score?: number | null;
        };
        Relationships: [];
      };
      notification_preferences: {
        Row: {
          muted: string[];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          muted?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          muted?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          id: string;
          kind: string;
          link: string | null;
          params: Json;
          read_at: string | null;
          title: string;
          title_key: string | null;
          body_key: string | null;
          user_id: string;
        };
        Insert: {
          body?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          link?: string | null;
          params?: Json;
          read_at?: string | null;
          title: string;
          title_key?: string | null;
          body_key?: string | null;
          user_id: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          link?: string | null;
          params?: Json;
          read_at?: string | null;
          title?: string;
          title_key?: string | null;
          body_key?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      ordre_medecins_directory: {
        Row: {
          active: boolean;
          first_name: string;
          id: string;
          imported_at: string;
          last_name: string;
          ordinal_number: string;
          registration_date: string | null;
          source: string | null;
          speciality: string | null;
          wilaya: string | null;
        };
        Insert: {
          active?: boolean;
          first_name: string;
          id?: string;
          imported_at?: string;
          last_name: string;
          ordinal_number: string;
          registration_date?: string | null;
          source?: string | null;
          speciality?: string | null;
          wilaya?: string | null;
        };
        Update: {
          active?: boolean;
          first_name?: string;
          id?: string;
          imported_at?: string;
          last_name?: string;
          ordinal_number?: string;
          registration_date?: string | null;
          source?: string | null;
          speciality?: string | null;
          wilaya?: string | null;
        };
        Relationships: [];
      };
      patient_record_links: {
        Row: {
          id: string;
          user_id: string;
          token_hash: string;
          pin_hash: string;
          label: string | null;
          sections: string[];
          expires_at: string;
          revoked_at: string | null;
          failed_attempts: number;
          view_count: number;
          last_viewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          token_hash: string;
          pin_hash: string;
          label?: string | null;
          sections: string[];
          expires_at: string;
          revoked_at?: string | null;
          failed_attempts?: number;
          view_count?: number;
          last_viewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          token_hash?: string;
          pin_hash?: string;
          label?: string | null;
          sections?: string[];
          expires_at?: string;
          revoked_at?: string | null;
          failed_attempts?: number;
          view_count?: number;
          last_viewed_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      patient_record_shares: {
        Row: {
          created_at: string;
          expires_at: string | null;
          granted_by: string;
          id: string;
          note: string | null;
          patient_id: string;
          revoked_at: string | null;
          shared_with: string;
        };
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          granted_by: string;
          id?: string;
          note?: string | null;
          patient_id: string;
          revoked_at?: string | null;
          shared_with: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          granted_by?: string;
          id?: string;
          note?: string | null;
          patient_id?: string;
          revoked_at?: string | null;
          shared_with?: string;
        };
        Relationships: [];
      };
      patients: {
        Row: {
          commune_id: number | null;
          wilaya_code: string | null;
          address: string | null;
          allergies: string | null;
          blood_type: string | null;
          created_at: string;
          date_of_birth: string | null;
          doctor_id: string;
          full_name: string;
          gender: string | null;
          id: string;
          notes: string | null;
          phone: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          commune_id?: number | null;
          wilaya_code?: string | null;
          address?: string | null;
          allergies?: string | null;
          blood_type?: string | null;
          created_at?: string;
          date_of_birth?: string | null;
          doctor_id: string;
          full_name: string;
          gender?: string | null;
          id?: string;
          notes?: string | null;
          phone?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          commune_id?: number | null;
          wilaya_code?: string | null;
          address?: string | null;
          allergies?: string | null;
          blood_type?: string | null;
          created_at?: string;
          date_of_birth?: string | null;
          doctor_id?: string;
          full_name?: string;
          gender?: string | null;
          id?: string;
          notes?: string | null;
          phone?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      payment_provider_secrets: {
        Row: {
          created_at: string;
          id: string;
          key_name: string;
          last_rotated_at: string;
          provider_code: string;
          value_encrypted: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          key_name: string;
          last_rotated_at?: string;
          provider_code: string;
          value_encrypted: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          key_name?: string;
          last_rotated_at?: string;
          provider_code?: string;
          value_encrypted?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_provider_secrets_provider_code_fkey";
            columns: ["provider_code"];
            isOneToOne: false;
            referencedRelation: "payment_providers";
            referencedColumns: ["code"];
          },
        ];
      };
      payment_providers: {
        Row: {
          code: string;
          config: Json;
          created_at: string;
          currency: string;
          enabled: boolean;
          id: string;
          label: string;
          mode: string;
          updated_at: string;
        };
        Insert: {
          code: string;
          config?: Json;
          created_at?: string;
          currency?: string;
          enabled?: boolean;
          id?: string;
          label: string;
          mode?: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          config?: Json;
          created_at?: string;
          currency?: string;
          enabled?: boolean;
          id?: string;
          label?: string;
          mode?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payment_transactions: {
        Row: {
          amount_cents: number;
          created_at: string;
          currency: string;
          id: string;
          invoice_id: string | null;
          order_id: string | null;
          payer_meta: Json;
          payment_method: string | null;
          provider_code: string;
          provider_txn_id: string | null;
          raw_response: Json;
          status: string;
          subscription_payment_id: string | null;
          teleconsultation_id: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          amount_cents: number;
          created_at?: string;
          currency?: string;
          id?: string;
          invoice_id?: string | null;
          order_id?: string | null;
          payer_meta?: Json;
          payment_method?: string | null;
          provider_code: string;
          provider_txn_id?: string | null;
          raw_response?: Json;
          status?: string;
          subscription_payment_id?: string | null;
          teleconsultation_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          invoice_id?: string | null;
          order_id?: string | null;
          payer_meta?: Json;
          payment_method?: string | null;
          provider_code?: string;
          provider_txn_id?: string | null;
          raw_response?: Json;
          status?: string;
          subscription_payment_id?: string | null;
          teleconsultation_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_transactions_provider_code_fkey";
            columns: ["provider_code"];
            isOneToOne: false;
            referencedRelation: "payment_providers";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "payment_transactions_teleconsultation_id_fkey";
            columns: ["teleconsultation_id"];
            isOneToOne: false;
            referencedRelation: "teleconsultations";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_webhooks_log: {
        Row: {
          error: string | null;
          event_type: string | null;
          id: string;
          payload: Json;
          processed_at: string;
          provider_code: string;
          signature_valid: boolean;
        };
        Insert: {
          error?: string | null;
          event_type?: string | null;
          id?: string;
          payload?: Json;
          processed_at?: string;
          provider_code: string;
          signature_valid?: boolean;
        };
        Update: {
          error?: string | null;
          event_type?: string | null;
          id?: string;
          payload?: Json;
          processed_at?: string;
          provider_code?: string;
          signature_valid?: boolean;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          amount: number;
          created_at: string;
          currency: string;
          id: string;
          invoice_id: string;
          method: string;
          notes: string | null;
          paid_at: string;
          recorded_by: string | null;
          reference: string | null;
          status: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          currency?: string;
          id?: string;
          invoice_id: string;
          method?: string;
          notes?: string | null;
          paid_at?: string;
          recorded_by?: string | null;
          reference?: string | null;
          status?: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          invoice_id?: string;
          method?: string;
          notes?: string | null;
          paid_at?: string;
          recorded_by?: string | null;
          reference?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_ads: {
        Row: {
          active: boolean;
          ad_type: string;
          cost_per_click: number;
          cost_per_view: number;
          created_at: string;
          created_by: string;
          daily_budget: number | null;
          description: string | null;
          display_seconds: number;
          ends_at: string | null;
          id: string;
          link_url: string | null;
          media_type: string;
          media_url: string;
          priority: number;
          sponsored_post_id: string | null;
          starts_at: string | null;
          status: string;
          target_cities: string[];
          target_interests: string[];
          target_keywords: string[];
          target_roles: string[];
          target_specialties: string[];
          title: string;
          total_budget: number | null;
          updated_at: string;
          weight: number;
        };
        Insert: {
          active?: boolean;
          ad_type?: string;
          cost_per_click?: number;
          cost_per_view?: number;
          created_at?: string;
          created_by: string;
          daily_budget?: number | null;
          description?: string | null;
          display_seconds?: number;
          ends_at?: string | null;
          id?: string;
          link_url?: string | null;
          media_type?: string;
          media_url: string;
          priority?: number;
          sponsored_post_id?: string | null;
          starts_at?: string | null;
          status?: string;
          target_cities?: string[];
          target_interests?: string[];
          target_keywords?: string[];
          target_roles?: string[];
          target_specialties?: string[];
          title: string;
          total_budget?: number | null;
          updated_at?: string;
          weight?: number;
        };
        Update: {
          active?: boolean;
          ad_type?: string;
          cost_per_click?: number;
          cost_per_view?: number;
          created_at?: string;
          created_by?: string;
          daily_budget?: number | null;
          description?: string | null;
          display_seconds?: number;
          ends_at?: string | null;
          id?: string;
          link_url?: string | null;
          media_type?: string;
          media_url?: string;
          priority?: number;
          sponsored_post_id?: string | null;
          starts_at?: string | null;
          status?: string;
          target_cities?: string[];
          target_interests?: string[];
          target_keywords?: string[];
          target_roles?: string[];
          target_specialties?: string[];
          title?: string;
          total_budget?: number | null;
          updated_at?: string;
          weight?: number;
        };
        Relationships: [];
      };
      platform_ai_settings: {
        Row: {
          active: boolean;
          created_at: string;
          default_for_plan: string | null;
          display_name: string | null;
          id: string;
          image_cost_cents: number | null;
          input_cost_per_1k_cents: number | null;
          kind: string;
          model_code: string;
          output_cost_per_1k_cents: number | null;
          provider: string;
          sort_order: number;
          updated_at: string;
          video_cost_per_sec_cents: number | null;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          default_for_plan?: string | null;
          display_name?: string | null;
          id?: string;
          image_cost_cents?: number | null;
          input_cost_per_1k_cents?: number | null;
          kind?: string;
          model_code: string;
          output_cost_per_1k_cents?: number | null;
          provider: string;
          sort_order?: number;
          updated_at?: string;
          video_cost_per_sec_cents?: number | null;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          default_for_plan?: string | null;
          display_name?: string | null;
          id?: string;
          image_cost_cents?: number | null;
          input_cost_per_1k_cents?: number | null;
          kind?: string;
          model_code?: string;
          output_cost_per_1k_cents?: number | null;
          provider?: string;
          sort_order?: number;
          updated_at?: string;
          video_cost_per_sec_cents?: number | null;
        };
        Relationships: [];
      };
      platform_invoices: {
        Row: {
          created_at: string;
          currency: string;
          id: string;
          issued_at: string | null;
          issued_to_user_id: string | null;
          lines: Json;
          number: string;
          paid_at: string | null;
          payment_transaction_id: string | null;
          pdf_storage_path: string | null;
          proration_meta: Json;
          status: string;
          subtotal_cents: number;
          tax_cents: number;
          total_cents: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          currency?: string;
          id?: string;
          issued_at?: string | null;
          issued_to_user_id?: string | null;
          lines?: Json;
          number: string;
          paid_at?: string | null;
          payment_transaction_id?: string | null;
          pdf_storage_path?: string | null;
          proration_meta?: Json;
          status?: string;
          subtotal_cents?: number;
          tax_cents?: number;
          total_cents?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          currency?: string;
          id?: string;
          issued_at?: string | null;
          issued_to_user_id?: string | null;
          lines?: Json;
          number?: string;
          paid_at?: string | null;
          payment_transaction_id?: string | null;
          pdf_storage_path?: string | null;
          proration_meta?: Json;
          status?: string;
          subtotal_cents?: number;
          tax_cents?: number;
          total_cents?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "platform_invoices_payment_transaction_id_fkey";
            columns: ["payment_transaction_id"];
            isOneToOne: false;
            referencedRelation: "payment_transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      post_reactions: {
        Row: {
          created_at: string;
          id: string;
          post_id: string;
          reaction: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          post_id: string;
          reaction: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          post_id?: string;
          reaction?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "post_reactions_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "social_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      post_reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          post_id: string;
          reason: string;
          reporter_id: string;
          status: string;
        };
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          post_id: string;
          reason: string;
          reporter_id: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          post_id?: string;
          reason?: string;
          reporter_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "post_reports_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "social_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      prescription_alerts: {
        Row: {
          acknowledged_at: string | null;
          acknowledged_by: string | null;
          created_at: string;
          doctor_id: string;
          drug_a: string;
          drug_b: string;
          id: string;
          message: string;
          override_reason: string | null;
          patient_id: string;
          prescription_id: string;
          severity: string;
        };
        Insert: {
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          created_at?: string;
          doctor_id: string;
          drug_a: string;
          drug_b: string;
          id?: string;
          message: string;
          override_reason?: string | null;
          patient_id: string;
          prescription_id: string;
          severity: string;
        };
        Update: {
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          created_at?: string;
          doctor_id?: string;
          drug_a?: string;
          drug_b?: string;
          id?: string;
          message?: string;
          override_reason?: string | null;
          patient_id?: string;
          prescription_id?: string;
          severity?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prescription_alerts_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescription_alerts_prescription_id_fkey";
            columns: ["prescription_id"];
            isOneToOne: false;
            referencedRelation: "prescriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      prescription_dispensations: {
        Row: {
          dispensed_at: string;
          id: string;
          note: string | null;
          pharmacist_id: string;
          prescription_id: string;
          status: string;
        };
        Insert: {
          dispensed_at?: string;
          id?: string;
          note?: string | null;
          pharmacist_id: string;
          prescription_id: string;
          status: string;
        };
        Update: {
          dispensed_at?: string;
          id?: string;
          note?: string | null;
          pharmacist_id?: string;
          prescription_id?: string;
          status?: string;
        };
        Relationships: [];
      };
      prescription_items: {
        Row: {
          created_at: string;
          doctor_id: string;
          dosage: string | null;
          duration_days: number | null;
          frequency: string | null;
          id: string;
          medication_id: string;
          notes: string | null;
          patient_id: string;
          prescription_id: string | null;
          quantity: number | null;
          visit_id: string;
        };
        Insert: {
          created_at?: string;
          doctor_id: string;
          dosage?: string | null;
          duration_days?: number | null;
          frequency?: string | null;
          id?: string;
          medication_id: string;
          notes?: string | null;
          patient_id: string;
          prescription_id?: string | null;
          quantity?: number | null;
          visit_id: string;
        };
        Update: {
          created_at?: string;
          doctor_id?: string;
          dosage?: string | null;
          duration_days?: number | null;
          frequency?: string | null;
          id?: string;
          medication_id?: string;
          notes?: string | null;
          patient_id?: string;
          prescription_id?: string | null;
          quantity?: number | null;
          visit_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prescription_items_medication_id_fkey";
            columns: ["medication_id"];
            isOneToOne: false;
            referencedRelation: "standard_medications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescription_items_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescription_items_prescription_id_fkey";
            columns: ["prescription_id"];
            isOneToOne: false;
            referencedRelation: "prescriptions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescription_items_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      prescriptions: {
        Row: {
          created_at: string;
          doctor_id: string;
          dosage: string | null;
          duration: string | null;
          frequency: string | null;
          id: string;
          medication: string;
          notes: string | null;
          patient_id: string;
          qr_token: string | null;
          revoked_at: string | null;
          revoked_reason: string | null;
          signature_hash: string | null;
          signed_at: string | null;
          visit_id: string;
        };
        Insert: {
          created_at?: string;
          doctor_id: string;
          dosage?: string | null;
          duration?: string | null;
          frequency?: string | null;
          id?: string;
          medication: string;
          notes?: string | null;
          patient_id: string;
          qr_token?: string | null;
          revoked_at?: string | null;
          revoked_reason?: string | null;
          signature_hash?: string | null;
          signed_at?: string | null;
          visit_id: string;
        };
        Update: {
          created_at?: string;
          doctor_id?: string;
          dosage?: string | null;
          duration?: string | null;
          frequency?: string | null;
          id?: string;
          medication?: string;
          notes?: string | null;
          patient_id?: string;
          qr_token?: string | null;
          revoked_at?: string | null;
          revoked_reason?: string | null;
          signature_hash?: string | null;
          signed_at?: string | null;
          visit_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prescriptions_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescriptions_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      pricing_rules: {
        Row: {
          active: boolean;
          base_fee: number;
          created_at: string;
          currency: string;
          emergency_multiplier: number;
          fee_per_km: number;
          fee_per_minute: number;
          id: string;
          service_type: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          base_fee?: number;
          created_at?: string;
          currency?: string;
          emergency_multiplier?: number;
          fee_per_km?: number;
          fee_per_minute?: number;
          id?: string;
          service_type: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          base_fee?: number;
          created_at?: string;
          currency?: string;
          emergency_multiplier?: number;
          fee_per_km?: number;
          fee_per_minute?: number;
          id?: string;
          service_type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      processing_register: {
        Row: {
          code: string;
          created_at: string;
          data_categories: string;
          data_subjects: string;
          id: string;
          legal_basis: string;
          name: string;
          purpose: string;
          recipients: string;
          retention: string;
          security_measures: string;
          sort_order: number;
          transfers_abroad: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          code: string;
          created_at?: string;
          data_categories: string;
          data_subjects: string;
          id?: string;
          legal_basis: string;
          name: string;
          purpose: string;
          recipients?: string;
          retention: string;
          security_measures?: string;
          sort_order?: number;
          transfers_abroad?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          data_categories?: string;
          data_subjects?: string;
          id?: string;
          legal_basis?: string;
          name?: string;
          purpose?: string;
          recipients?: string;
          retention?: string;
          security_measures?: string;
          sort_order?: number;
          transfers_abroad?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      product_variants: {
        Row: {
          active: boolean;
          attributes: Json;
          created_at: string;
          id: string;
          name: string;
          price: number;
          product_id: string;
          sku: string | null;
          stock: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          attributes?: Json;
          created_at?: string;
          id?: string;
          name: string;
          price?: number;
          product_id: string;
          sku?: string | null;
          stock?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          attributes?: Json;
          created_at?: string;
          id?: string;
          name?: string;
          price?: number;
          product_id?: string;
          sku?: string | null;
          stock?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      phone_verification_codes: {
        Row: {
          attempts: number;
          code_hash: string;
          created_at: string;
          expires_at: string;
          phone: string;
          user_id: string;
        };
        Insert: {
          attempts?: number;
          code_hash: string;
          created_at?: string;
          expires_at: string;
          phone: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          code_hash?: string;
          created_at?: string;
          expires_at?: string;
          phone?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: { bucket: string; hits: number; window_start: string };
        Insert: { bucket: string; hits?: number; window_start: string };
        Update: { bucket?: string; hits?: number; window_start?: string };
        Relationships: [];
      };
      profiles: {
        Row: {
          commune_id: number | null;
          wilaya_code: string | null;
          accept_messages: boolean;
          account_status: Database["public"]["Enums"]["account_status_t"];
          avatar_url: string | null;
          bio: string | null;
          certifications: string[];
          city: string | null;
          clinic_address: string | null;
          clinic_lat: number | null;
          clinic_lng: number | null;
          clinic_name: string | null;
          country: string | null;
          created_at: string;
          deletion_requested_at: string | null;
          equipment: string[];
          full_name: string | null;
          id: string;
          language: string;
          languages: string[];
          must_change_password: boolean;
          phone: string | null;
          phone_country_code: string | null;
          phone_verified: string | null;
          phone_verified_at: string | null;
          prescription_footer: string | null;
          prescription_header: string | null;
          products: string[];
          region: string | null;
          services: string[];
          specialties: string[];
          specialty: string | null;
          trial_ends_at: string | null;
          trial_started_at: string | null;
          ui_language: string | null;
          updated_at: string;
          verification_status: string;
          verified_at: string | null;
          verified_badge: boolean;
          website: string | null;
          years_experience: number | null;
        };
        Insert: {
          commune_id?: number | null;
          wilaya_code?: string | null;
          accept_messages?: boolean;
          account_status?: Database["public"]["Enums"]["account_status_t"];
          avatar_url?: string | null;
          bio?: string | null;
          certifications?: string[];
          city?: string | null;
          clinic_address?: string | null;
          clinic_lat?: number | null;
          clinic_lng?: number | null;
          clinic_name?: string | null;
          country?: string | null;
          created_at?: string;
          deletion_requested_at?: string | null;
          equipment?: string[];
          full_name?: string | null;
          id: string;
          language?: string;
          languages?: string[];
          must_change_password?: boolean;
          phone?: string | null;
          phone_country_code?: string | null;
          phone_verified?: string | null;
          phone_verified_at?: string | null;
          prescription_footer?: string | null;
          prescription_header?: string | null;
          products?: string[];
          region?: string | null;
          services?: string[];
          specialties?: string[];
          specialty?: string | null;
          trial_ends_at?: string | null;
          trial_started_at?: string | null;
          ui_language?: string | null;
          updated_at?: string;
          verification_status?: string;
          verified_at?: string | null;
          verified_badge?: boolean;
          website?: string | null;
          years_experience?: number | null;
        };
        Update: {
          commune_id?: number | null;
          wilaya_code?: string | null;
          accept_messages?: boolean;
          account_status?: Database["public"]["Enums"]["account_status_t"];
          avatar_url?: string | null;
          bio?: string | null;
          certifications?: string[];
          city?: string | null;
          clinic_address?: string | null;
          clinic_lat?: number | null;
          clinic_lng?: number | null;
          clinic_name?: string | null;
          country?: string | null;
          created_at?: string;
          deletion_requested_at?: string | null;
          equipment?: string[];
          full_name?: string | null;
          id?: string;
          language?: string;
          languages?: string[];
          must_change_password?: boolean;
          phone?: string | null;
          phone_country_code?: string | null;
          phone_verified?: string | null;
          phone_verified_at?: string | null;
          prescription_footer?: string | null;
          prescription_header?: string | null;
          products?: string[];
          region?: string | null;
          services?: string[];
          specialties?: string[];
          specialty?: string | null;
          trial_ends_at?: string | null;
          trial_started_at?: string | null;
          ui_language?: string | null;
          updated_at?: string;
          verification_status?: string;
          verified_at?: string | null;
          verified_badge?: boolean;
          website?: string | null;
          years_experience?: number | null;
        };
        Relationships: [];
      };
      promo_codes: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          currency: string | null;
          description: string | null;
          discount_type: Database["public"]["Enums"]["promo_discount_type"];
          discount_value: number;
          id: string;
          max_discount_cents: number | null;
          min_subtotal_cents: number;
          owner_id: string;
          product_ids: string[];
          scope: Database["public"]["Enums"]["promo_scope"];
          stackable: boolean;
          storefront_id: string | null;
          supplier_id: string | null;
          times_used: number;
          updated_at: string;
          usage_limit_per_user: number;
          usage_limit_total: number | null;
          valid_from: string | null;
          valid_until: string | null;
        };
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          currency?: string | null;
          description?: string | null;
          discount_type: Database["public"]["Enums"]["promo_discount_type"];
          discount_value: number;
          id?: string;
          max_discount_cents?: number | null;
          min_subtotal_cents?: number;
          owner_id: string;
          product_ids?: string[];
          scope?: Database["public"]["Enums"]["promo_scope"];
          stackable?: boolean;
          storefront_id?: string | null;
          supplier_id?: string | null;
          times_used?: number;
          updated_at?: string;
          usage_limit_per_user?: number;
          usage_limit_total?: number | null;
          valid_from?: string | null;
          valid_until?: string | null;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          currency?: string | null;
          description?: string | null;
          discount_type?: Database["public"]["Enums"]["promo_discount_type"];
          discount_value?: number;
          id?: string;
          max_discount_cents?: number | null;
          min_subtotal_cents?: number;
          owner_id?: string;
          product_ids?: string[];
          scope?: Database["public"]["Enums"]["promo_scope"];
          stackable?: boolean;
          storefront_id?: string | null;
          supplier_id?: string | null;
          times_used?: number;
          updated_at?: string;
          usage_limit_per_user?: number;
          usage_limit_total?: number | null;
          valid_from?: string | null;
          valid_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "promo_codes_storefront_id_fkey";
            columns: ["storefront_id"];
            isOneToOne: false;
            referencedRelation: "storefronts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "promo_codes_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      promo_redemptions: {
        Row: {
          created_at: string;
          discount_cents: number;
          id: string;
          order_id: string;
          order_kind: Database["public"]["Enums"]["promo_order_kind"];
          promo_code_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          discount_cents: number;
          id?: string;
          order_id: string;
          order_kind: Database["public"]["Enums"]["promo_order_kind"];
          promo_code_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          discount_cents?: number;
          id?: string;
          order_id?: string;
          order_kind?: Database["public"]["Enums"]["promo_order_kind"];
          promo_code_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "promo_redemptions_promo_code_id_fkey";
            columns: ["promo_code_id"];
            isOneToOne: false;
            referencedRelation: "promo_codes";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_order_items: {
        Row: {
          created_at: string;
          id: string;
          line_total: number;
          order_id: string;
          product_id: string | null;
          product_name: string;
          quantity: number;
          unit_price: number;
        };
        Insert: {
          created_at?: string;
          id?: string;
          line_total?: number;
          order_id: string;
          product_id?: string | null;
          product_name: string;
          quantity?: number;
          unit_price?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          line_total?: number;
          order_id?: string;
          product_id?: string | null;
          product_name?: string;
          quantity?: number;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "purchase_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "supplier_products";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_orders: {
        Row: {
          created_at: string;
          currency: string;
          expected_at: string | null;
          id: string;
          notes: string | null;
          order_number: string;
          requested_by: string;
          status: string;
          subtotal: number;
          supplier_id: string;
          tax: number;
          total: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          currency?: string;
          expected_at?: string | null;
          id?: string;
          notes?: string | null;
          order_number: string;
          requested_by: string;
          status?: string;
          subtotal?: number;
          supplier_id: string;
          tax?: number;
          total?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          currency?: string;
          expected_at?: string | null;
          id?: string;
          notes?: string | null;
          order_number?: string;
          requested_by?: string;
          status?: string;
          subtotal?: number;
          supplier_id?: string;
          tax?: number;
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      resource_bookings: {
        Row: {
          appointment_id: string | null;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          doctor_id: string | null;
          ends_at: string;
          id: string;
          notes: string | null;
          purpose: string | null;
          resource_id: string;
          starts_at: string;
          updated_at: string;
        };
        Insert: {
          appointment_id?: string | null;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          doctor_id?: string | null;
          ends_at: string;
          id?: string;
          notes?: string | null;
          purpose?: string | null;
          resource_id: string;
          starts_at: string;
          updated_at?: string;
        };
        Update: {
          appointment_id?: string | null;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          doctor_id?: string | null;
          ends_at?: string;
          id?: string;
          notes?: string | null;
          purpose?: string | null;
          resource_id?: string;
          starts_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resource_bookings_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resource_bookings_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resource_bookings_resource_id_fkey";
            columns: ["resource_id"];
            isOneToOne: false;
            referencedRelation: "clinic_resources";
            referencedColumns: ["id"];
          },
        ];
      };
      rfq_invitations: {
        Row: {
          access_token: string;
          id: string;
          responded_at: string | null;
          rfq_id: string;
          sent_at: string;
          status: string;
          supplier_id: string;
          viewed_at: string | null;
        };
        Insert: {
          access_token?: string;
          id?: string;
          responded_at?: string | null;
          rfq_id: string;
          sent_at?: string;
          status?: string;
          supplier_id: string;
          viewed_at?: string | null;
        };
        Update: {
          access_token?: string;
          id?: string;
          responded_at?: string | null;
          rfq_id?: string;
          sent_at?: string;
          status?: string;
          supplier_id?: string;
          viewed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "rfq_invitations_rfq_id_fkey";
            columns: ["rfq_id"];
            isOneToOne: false;
            referencedRelation: "rfq_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rfq_invitations_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      rfq_items: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          notes: string | null;
          quantity: number;
          rfq_id: string;
          sku: string | null;
          unit: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          notes?: string | null;
          quantity?: number;
          rfq_id: string;
          sku?: string | null;
          unit?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          notes?: string | null;
          quantity?: number;
          rfq_id?: string;
          sku?: string | null;
          unit?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rfq_items_rfq_id_fkey";
            columns: ["rfq_id"];
            isOneToOne: false;
            referencedRelation: "rfq_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      rfq_quote_items: {
        Row: {
          id: string;
          lead_time_days: number | null;
          line_total: number;
          notes: string | null;
          quote_id: string;
          rfq_item_id: string;
          unit_price: number;
        };
        Insert: {
          id?: string;
          lead_time_days?: number | null;
          line_total?: number;
          notes?: string | null;
          quote_id: string;
          rfq_item_id: string;
          unit_price?: number;
        };
        Update: {
          id?: string;
          lead_time_days?: number | null;
          line_total?: number;
          notes?: string | null;
          quote_id?: string;
          rfq_item_id?: string;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: "rfq_quote_items_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "rfq_quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rfq_quote_items_rfq_item_id_fkey";
            columns: ["rfq_item_id"];
            isOneToOne: false;
            referencedRelation: "rfq_items";
            referencedColumns: ["id"];
          },
        ];
      };
      rfq_quotes: {
        Row: {
          currency: string;
          delivery_days: number | null;
          id: string;
          invitation_id: string | null;
          notes: string | null;
          rfq_id: string;
          status: string;
          submitted_at: string;
          supplier_id: string;
          total: number;
          valid_until: string | null;
        };
        Insert: {
          currency?: string;
          delivery_days?: number | null;
          id?: string;
          invitation_id?: string | null;
          notes?: string | null;
          rfq_id: string;
          status?: string;
          submitted_at?: string;
          supplier_id: string;
          total?: number;
          valid_until?: string | null;
        };
        Update: {
          currency?: string;
          delivery_days?: number | null;
          id?: string;
          invitation_id?: string | null;
          notes?: string | null;
          rfq_id?: string;
          status?: string;
          submitted_at?: string;
          supplier_id?: string;
          total?: number;
          valid_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "rfq_quotes_invitation_id_fkey";
            columns: ["invitation_id"];
            isOneToOne: false;
            referencedRelation: "rfq_invitations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rfq_quotes_rfq_id_fkey";
            columns: ["rfq_id"];
            isOneToOne: false;
            referencedRelation: "rfq_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rfq_quotes_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      rfq_requests: {
        Row: {
          awarded_quote_id: string | null;
          clinic_id: string;
          created_at: string;
          currency: string;
          deadline: string | null;
          id: string;
          notes: string | null;
          requested_by: string;
          rfq_number: string;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          awarded_quote_id?: string | null;
          clinic_id: string;
          created_at?: string;
          currency?: string;
          deadline?: string | null;
          id?: string;
          notes?: string | null;
          requested_by: string;
          rfq_number: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          awarded_quote_id?: string | null;
          clinic_id?: string;
          created_at?: string;
          currency?: string;
          deadline?: string | null;
          id?: string;
          notes?: string | null;
          requested_by?: string;
          rfq_number?: string;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rfq_awarded_quote_fk";
            columns: ["awarded_quote_id"];
            isOneToOne: false;
            referencedRelation: "rfq_quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rfq_requests_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      room_bookings: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string;
          doctor_id: string | null;
          ends_at: string;
          id: string;
          notes: string | null;
          patient_id: string | null;
          patient_name: string | null;
          purpose: string | null;
          room_id: string;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by: string;
          doctor_id?: string | null;
          ends_at: string;
          id?: string;
          notes?: string | null;
          patient_id?: string | null;
          patient_name?: string | null;
          purpose?: string | null;
          room_id: string;
          starts_at: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string;
          doctor_id?: string | null;
          ends_at?: string;
          id?: string;
          notes?: string | null;
          patient_id?: string | null;
          patient_name?: string | null;
          purpose?: string | null;
          room_id?: string;
          starts_at?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "room_bookings_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "clinic_rooms";
            referencedColumns: ["id"];
          },
        ];
      };
      scribe_sessions: {
        Row: {
          consent_obtained_at: string | null;
          applied_to_visit: boolean;
          audio_path: string | null;
          created_at: string;
          doctor_id: string;
          duration_seconds: number | null;
          error_message: string | null;
          icd10_codes: Json | null;
          id: string;
          patient_id: string;
          soap_assessment: string | null;
          soap_objective: string | null;
          soap_plan: string | null;
          soap_subjective: string | null;
          status: string;
          transcript: string | null;
          updated_at: string;
          visit_id: string | null;
        };
        Insert: {
          consent_obtained_at?: string | null;
          applied_to_visit?: boolean;
          audio_path?: string | null;
          created_at?: string;
          doctor_id: string;
          duration_seconds?: number | null;
          error_message?: string | null;
          icd10_codes?: Json | null;
          id?: string;
          patient_id: string;
          soap_assessment?: string | null;
          soap_objective?: string | null;
          soap_plan?: string | null;
          soap_subjective?: string | null;
          status?: string;
          transcript?: string | null;
          updated_at?: string;
          visit_id?: string | null;
        };
        Update: {
          consent_obtained_at?: string | null;
          applied_to_visit?: boolean;
          audio_path?: string | null;
          created_at?: string;
          doctor_id?: string;
          duration_seconds?: number | null;
          error_message?: string | null;
          icd10_codes?: Json | null;
          id?: string;
          patient_id?: string;
          soap_assessment?: string | null;
          soap_objective?: string | null;
          soap_plan?: string | null;
          soap_subjective?: string | null;
          status?: string;
          transcript?: string | null;
          updated_at?: string;
          visit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "scribe_sessions_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scribe_sessions_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      service_requests: {
        Row: {
          created_at: string;
          currency: string | null;
          disease_id: string | null;
          distance_km: number | null;
          doctor_id: string;
          estimated_minutes: number | null;
          estimated_price: number | null;
          id: string;
          notes: string | null;
          patient_address: string | null;
          patient_id: string | null;
          patient_lat: number | null;
          patient_lng: number | null;
          patient_name: string;
          patient_phone: string;
          patient_user_id: string | null;
          reason: string | null;
          scheduled_at: string | null;
          service_type: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          currency?: string | null;
          disease_id?: string | null;
          distance_km?: number | null;
          doctor_id: string;
          estimated_minutes?: number | null;
          estimated_price?: number | null;
          id?: string;
          notes?: string | null;
          patient_address?: string | null;
          patient_id?: string | null;
          patient_lat?: number | null;
          patient_lng?: number | null;
          patient_name: string;
          patient_phone: string;
          patient_user_id?: string | null;
          reason?: string | null;
          scheduled_at?: string | null;
          service_type: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          currency?: string | null;
          disease_id?: string | null;
          distance_km?: number | null;
          doctor_id?: string;
          estimated_minutes?: number | null;
          estimated_price?: number | null;
          id?: string;
          notes?: string | null;
          patient_address?: string | null;
          patient_id?: string | null;
          patient_lat?: number | null;
          patient_lng?: number | null;
          patient_name?: string;
          patient_phone?: string;
          patient_user_id?: string | null;
          reason?: string | null;
          scheduled_at?: string | null;
          service_type?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_requests_disease_id_fkey";
            columns: ["disease_id"];
            isOneToOne: false;
            referencedRelation: "diseases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_requests_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
        ];
      };
      short_video_comments: {
        Row: {
          author_id: string;
          content: string;
          created_at: string;
          id: string;
          is_hidden: boolean;
          video_id: string;
        };
        Insert: {
          author_id: string;
          content: string;
          created_at?: string;
          id?: string;
          is_hidden?: boolean;
          video_id: string;
        };
        Update: {
          author_id?: string;
          content?: string;
          created_at?: string;
          id?: string;
          is_hidden?: boolean;
          video_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "short_video_comments_video_id_fkey";
            columns: ["video_id"];
            isOneToOne: false;
            referencedRelation: "short_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      short_video_likes: {
        Row: {
          created_at: string;
          user_id: string;
          video_id: string;
        };
        Insert: {
          created_at?: string;
          user_id: string;
          video_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
          video_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "short_video_likes_video_id_fkey";
            columns: ["video_id"];
            isOneToOne: false;
            referencedRelation: "short_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      short_video_views: {
        Row: {
          created_at: string;
          video_id: string;
          view_date: string;
          viewer_id: string;
        };
        Insert: {
          created_at?: string;
          video_id: string;
          view_date?: string;
          viewer_id: string;
        };
        Update: {
          created_at?: string;
          video_id?: string;
          view_date?: string;
          viewer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "short_video_views_video_id_fkey";
            columns: ["video_id"];
            isOneToOne: false;
            referencedRelation: "short_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      short_videos: {
        Row: {
          author_id: string;
          caption: string | null;
          category: string;
          comments_count: number;
          created_at: string;
          duration_seconds: number;
          id: string;
          is_pinned: boolean;
          likes_count: number;
          moderation_status: string;
          shares_count: number;
          source_live_id: string | null;
          source_type: string;
          thumbnail_url: string | null;
          updated_at: string;
          video_url: string;
          views_count: number;
          visibility: string;
        };
        Insert: {
          author_id: string;
          caption?: string | null;
          category?: string;
          comments_count?: number;
          created_at?: string;
          duration_seconds: number;
          id?: string;
          is_pinned?: boolean;
          likes_count?: number;
          moderation_status?: string;
          shares_count?: number;
          source_live_id?: string | null;
          source_type?: string;
          thumbnail_url?: string | null;
          updated_at?: string;
          video_url: string;
          views_count?: number;
          visibility?: string;
        };
        Update: {
          author_id?: string;
          caption?: string | null;
          category?: string;
          comments_count?: number;
          created_at?: string;
          duration_seconds?: number;
          id?: string;
          is_pinned?: boolean;
          likes_count?: number;
          moderation_status?: string;
          shares_count?: number;
          source_live_id?: string | null;
          source_type?: string;
          thumbnail_url?: string | null;
          updated_at?: string;
          video_url?: string;
          views_count?: number;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "short_videos_source_live_fk";
            columns: ["source_live_id"];
            isOneToOne: false;
            referencedRelation: "live_streams";
            referencedColumns: ["id"];
          },
        ];
      };
      sms_messages: {
        Row: {
          body: string;
          clinic_id: string;
          cost_estimate: number;
          created_at: string;
          created_by: string;
          currency: string;
          error: string | null;
          id: string;
          kind: string;
          related_id: string | null;
          related_type: string | null;
          sent_at: string | null;
          status: string;
          to_name: string | null;
          to_phone: string;
        };
        Insert: {
          body: string;
          clinic_id: string;
          cost_estimate?: number;
          created_at?: string;
          created_by: string;
          currency?: string;
          error?: string | null;
          id?: string;
          kind?: string;
          related_id?: string | null;
          related_type?: string | null;
          sent_at?: string | null;
          status?: string;
          to_name?: string | null;
          to_phone: string;
        };
        Update: {
          body?: string;
          clinic_id?: string;
          cost_estimate?: number;
          created_at?: string;
          created_by?: string;
          currency?: string;
          error?: string | null;
          id?: string;
          kind?: string;
          related_id?: string | null;
          related_type?: string | null;
          sent_at?: string | null;
          status?: string;
          to_name?: string | null;
          to_phone?: string;
        };
        Relationships: [];
      };
      sms_templates: {
        Row: {
          active: boolean;
          body: string;
          clinic_id: string;
          created_at: string;
          id: string;
          kind: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          body: string;
          clinic_id: string;
          created_at?: string;
          id?: string;
          kind: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          body?: string;
          clinic_id?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      social_group_invites: {
        Row: {
          created_at: string;
          group_id: string;
          id: string;
          invited_by: string;
          invited_user_id: string;
          responded_at: string | null;
          status: Database["public"]["Enums"]["group_invite_status"];
        };
        Insert: {
          created_at?: string;
          group_id: string;
          id?: string;
          invited_by: string;
          invited_user_id: string;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["group_invite_status"];
        };
        Update: {
          created_at?: string;
          group_id?: string;
          id?: string;
          invited_by?: string;
          invited_user_id?: string;
          responded_at?: string | null;
          status?: Database["public"]["Enums"]["group_invite_status"];
        };
        Relationships: [
          {
            foreignKeyName: "social_group_invites_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "social_groups";
            referencedColumns: ["id"];
          },
        ];
      };
      social_group_join_requests: {
        Row: {
          created_at: string;
          group_id: string;
          id: string;
          message: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          group_id: string;
          id?: string;
          message?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          group_id?: string;
          id?: string;
          message?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_group_join_requests_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "social_groups";
            referencedColumns: ["id"];
          },
        ];
      };
      social_group_members: {
        Row: {
          group_id: string;
          joined_at: string;
          role: Database["public"]["Enums"]["group_role"];
          status: Database["public"]["Enums"]["group_membership_status"];
          user_id: string;
        };
        Insert: {
          group_id: string;
          joined_at?: string;
          role?: Database["public"]["Enums"]["group_role"];
          status?: Database["public"]["Enums"]["group_membership_status"];
          user_id: string;
        };
        Update: {
          group_id?: string;
          joined_at?: string;
          role?: Database["public"]["Enums"]["group_role"];
          status?: Database["public"]["Enums"]["group_membership_status"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_group_members_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "social_groups";
            referencedColumns: ["id"];
          },
        ];
      };
      social_group_posts: {
        Row: {
          created_at: string;
          group_id: string;
          post_id: string;
          status: Database["public"]["Enums"]["group_post_status"];
        };
        Insert: {
          created_at?: string;
          group_id: string;
          post_id: string;
          status?: Database["public"]["Enums"]["group_post_status"];
        };
        Update: {
          created_at?: string;
          group_id?: string;
          post_id?: string;
          status?: Database["public"]["Enums"]["group_post_status"];
        };
        Relationships: [
          {
            foreignKeyName: "social_group_posts_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "social_groups";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_group_posts_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: true;
            referencedRelation: "social_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      social_groups: {
        Row: {
          avatar_url: string | null;
          cover_url: string | null;
          created_at: string;
          created_by: string;
          description: string | null;
          id: string;
          members_count: number;
          name: string;
          post_approval: boolean;
          privacy: Database["public"]["Enums"]["group_privacy"];
          slug: string;
          updated_at: string;
        };
        Insert: {
          avatar_url?: string | null;
          cover_url?: string | null;
          created_at?: string;
          created_by: string;
          description?: string | null;
          id?: string;
          members_count?: number;
          name: string;
          post_approval?: boolean;
          privacy?: Database["public"]["Enums"]["group_privacy"];
          slug: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          cover_url?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          id?: string;
          members_count?: number;
          name?: string;
          post_approval?: boolean;
          privacy?: Database["public"]["Enums"]["group_privacy"];
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      social_post_poll_options: {
        Row: {
          id: string;
          label: string;
          option_position: number;
          post_id: string;
        };
        Insert: {
          id?: string;
          label: string;
          option_position: number;
          post_id: string;
        };
        Update: {
          id?: string;
          label?: string;
          option_position?: number;
          post_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_post_poll_options_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "social_post_polls";
            referencedColumns: ["post_id"];
          },
        ];
      };
      social_post_poll_votes: {
        Row: {
          created_at: string;
          id: string;
          option_id: string;
          post_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          option_id: string;
          post_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          option_id?: string;
          post_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_post_poll_votes_option_id_fkey";
            columns: ["option_id"];
            isOneToOne: false;
            referencedRelation: "social_post_poll_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_post_poll_votes_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "social_post_polls";
            referencedColumns: ["post_id"];
          },
        ];
      };
      social_post_polls: {
        Row: {
          allow_multiple: boolean;
          closes_at: string;
          created_at: string;
          post_id: string;
          question: string;
        };
        Insert: {
          allow_multiple?: boolean;
          closes_at: string;
          created_at?: string;
          post_id: string;
          question: string;
        };
        Update: {
          allow_multiple?: boolean;
          closes_at?: string;
          created_at?: string;
          post_id?: string;
          question?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_post_polls_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: true;
            referencedRelation: "social_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      social_posts: {
        Row: {
          audience: string;
          author_id: string;
          content: string;
          created_at: string;
          hashtags: string[] | null;
          id: string;
          image_url: string | null;
          is_anonymous: boolean;
          parent_id: string | null;
          sick_severity: number | null;
          tags: string[];
          treated: boolean;
          treated_at: string | null;
          treated_by: string | null;
          updated_at: string;
        };
        Insert: {
          audience?: string;
          author_id: string;
          content: string;
          created_at?: string;
          hashtags?: string[] | null;
          id?: string;
          image_url?: string | null;
          is_anonymous?: boolean;
          parent_id?: string | null;
          sick_severity?: number | null;
          tags?: string[];
          treated?: boolean;
          treated_at?: string | null;
          treated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          audience?: string;
          author_id?: string;
          content?: string;
          created_at?: string;
          hashtags?: string[] | null;
          id?: string;
          image_url?: string | null;
          is_anonymous?: boolean;
          parent_id?: string | null;
          sick_severity?: number | null;
          tags?: string[];
          treated?: boolean;
          treated_at?: string | null;
          treated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_posts_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "social_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      sponsored_posts: {
        Row: {
          budget_amount: number;
          clicks: number;
          created_at: string;
          currency: string;
          ends_at: string | null;
          id: string;
          impressions_paid: number;
          impressions_served: number;
          owner_id: string;
          package_id: string | null;
          post_id: string;
          rejection_reason: string | null;
          reviewed_at: string | null;
          reviewer_id: string | null;
          starts_at: string | null;
          status: string;
          target_cities: string[];
          target_keywords: string[];
          target_roles: string[];
          updated_at: string;
        };
        Insert: {
          budget_amount?: number;
          clicks?: number;
          created_at?: string;
          currency?: string;
          ends_at?: string | null;
          id?: string;
          impressions_paid?: number;
          impressions_served?: number;
          owner_id: string;
          package_id?: string | null;
          post_id: string;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewer_id?: string | null;
          starts_at?: string | null;
          status?: string;
          target_cities?: string[];
          target_keywords?: string[];
          target_roles?: string[];
          updated_at?: string;
        };
        Update: {
          budget_amount?: number;
          clicks?: number;
          created_at?: string;
          currency?: string;
          ends_at?: string | null;
          id?: string;
          impressions_paid?: number;
          impressions_served?: number;
          owner_id?: string;
          package_id?: string | null;
          post_id?: string;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewer_id?: string | null;
          starts_at?: string | null;
          status?: string;
          target_cities?: string[];
          target_keywords?: string[];
          target_roles?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sponsored_posts_package_id_fkey";
            columns: ["package_id"];
            isOneToOne: false;
            referencedRelation: "ad_packages";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_leave_requests: {
        Row: {
          clinic_id: string;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          ends_at: string;
          id: string;
          kind: Database["public"]["Enums"]["staff_leave_kind"];
          reason: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["staff_leave_status"];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          ends_at: string;
          id?: string;
          kind?: Database["public"]["Enums"]["staff_leave_kind"];
          reason?: string | null;
          starts_at: string;
          status?: Database["public"]["Enums"]["staff_leave_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          ends_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["staff_leave_kind"];
          reason?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["staff_leave_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_leave_requests_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_shifts: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          ends_at: string;
          id: string;
          notes: string | null;
          role: string | null;
          starts_at: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          ends_at: string;
          id?: string;
          notes?: string | null;
          role?: string | null;
          starts_at: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string;
          id?: string;
          notes?: string | null;
          role?: string | null;
          starts_at?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_shifts_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_time_entries: {
        Row: {
          break_minutes: number;
          clinic_id: string;
          clock_in: string;
          clock_out: string | null;
          created_at: string;
          geo: Json | null;
          id: string;
          ip: string | null;
          note: string | null;
          shift_id: string | null;
          source: Database["public"]["Enums"]["staff_clock_source"];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          break_minutes?: number;
          clinic_id: string;
          clock_in?: string;
          clock_out?: string | null;
          created_at?: string;
          geo?: Json | null;
          id?: string;
          ip?: string | null;
          note?: string | null;
          shift_id?: string | null;
          source?: Database["public"]["Enums"]["staff_clock_source"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          break_minutes?: number;
          clinic_id?: string;
          clock_in?: string;
          clock_out?: string | null;
          created_at?: string;
          geo?: Json | null;
          id?: string;
          ip?: string | null;
          note?: string | null;
          shift_id?: string | null;
          source?: Database["public"]["Enums"]["staff_clock_source"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_time_entries_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_time_entries_shift_id_fkey";
            columns: ["shift_id"];
            isOneToOne: false;
            referencedRelation: "staff_shifts";
            referencedColumns: ["id"];
          },
        ];
      };
      standard_diseases: {
        Row: {
          active: boolean;
          category: string;
          created_at: string;
          icd10_code: string;
          id: string;
          is_notifiable: boolean;
          name_ar: string;
          name_fr: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          category?: string;
          created_at?: string;
          icd10_code: string;
          id?: string;
          is_notifiable?: boolean;
          name_ar: string;
          name_fr: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          category?: string;
          created_at?: string;
          icd10_code?: string;
          id?: string;
          is_notifiable?: boolean;
          name_ar?: string;
          name_fr?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      standard_medications: {
        Row: {
          active: boolean;
          atc_class: string | null;
          brand_name: string | null;
          code: string;
          created_at: string;
          form: string | null;
          generic_name: string;
          id: string;
          requires_prescription: boolean;
          strength: string | null;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          atc_class?: string | null;
          brand_name?: string | null;
          code: string;
          created_at?: string;
          form?: string | null;
          generic_name: string;
          id?: string;
          requires_prescription?: boolean;
          strength?: string | null;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          atc_class?: string | null;
          brand_name?: string | null;
          code?: string;
          created_at?: string;
          form?: string | null;
          generic_name?: string;
          id?: string;
          requires_prescription?: boolean;
          strength?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      storefront_ai_logs: {
        Row: {
          created_at: string;
          duration_ms: number | null;
          id: string;
          kind: string;
          model: string | null;
          owner_id: string;
          prompt: Json | null;
          response: Json | null;
          storefront_id: string | null;
        };
        Insert: {
          created_at?: string;
          duration_ms?: number | null;
          id?: string;
          kind: string;
          model?: string | null;
          owner_id: string;
          prompt?: Json | null;
          response?: Json | null;
          storefront_id?: string | null;
        };
        Update: {
          created_at?: string;
          duration_ms?: number | null;
          id?: string;
          kind?: string;
          model?: string | null;
          owner_id?: string;
          prompt?: Json | null;
          response?: Json | null;
          storefront_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "storefront_ai_logs_storefront_id_fkey";
            columns: ["storefront_id"];
            isOneToOne: false;
            referencedRelation: "storefronts";
            referencedColumns: ["id"];
          },
        ];
      };
      storefront_events: {
        Row: {
          amount_cents: number | null;
          created_at: string;
          event_type: Database["public"]["Enums"]["storefront_event_type"];
          id: string;
          order_id: string | null;
          referrer: string | null;
          session_id: string;
          storefront_id: string;
          user_agent_hash: string | null;
          utm_campaign: string | null;
          utm_content: string | null;
          utm_medium: string | null;
          utm_source: string | null;
          utm_term: string | null;
          variant_id: string | null;
          visitor_id: string | null;
        };
        Insert: {
          amount_cents?: number | null;
          created_at?: string;
          event_type: Database["public"]["Enums"]["storefront_event_type"];
          id?: string;
          order_id?: string | null;
          referrer?: string | null;
          session_id: string;
          storefront_id: string;
          user_agent_hash?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          utm_term?: string | null;
          variant_id?: string | null;
          visitor_id?: string | null;
        };
        Update: {
          amount_cents?: number | null;
          created_at?: string;
          event_type?: Database["public"]["Enums"]["storefront_event_type"];
          id?: string;
          order_id?: string | null;
          referrer?: string | null;
          session_id?: string;
          storefront_id?: string;
          user_agent_hash?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
          utm_term?: string | null;
          variant_id?: string | null;
          visitor_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "storefront_events_storefront_id_fkey";
            columns: ["storefront_id"];
            isOneToOne: false;
            referencedRelation: "storefronts";
            referencedColumns: ["id"];
          },
        ];
      };
      storefront_experiment_variants: {
        Row: {
          created_at: string;
          experiment_id: string;
          id: string;
          is_control: boolean;
          key: string;
          overrides: Json;
          traffic_weight: number;
        };
        Insert: {
          created_at?: string;
          experiment_id: string;
          id?: string;
          is_control?: boolean;
          key: string;
          overrides?: Json;
          traffic_weight?: number;
        };
        Update: {
          created_at?: string;
          experiment_id?: string;
          id?: string;
          is_control?: boolean;
          key?: string;
          overrides?: Json;
          traffic_weight?: number;
        };
        Relationships: [
          {
            foreignKeyName: "storefront_experiment_variants_experiment_id_fkey";
            columns: ["experiment_id"];
            isOneToOne: false;
            referencedRelation: "storefront_experiments";
            referencedColumns: ["id"];
          },
        ];
      };
      storefront_experiments: {
        Row: {
          created_at: string;
          ended_at: string | null;
          hypothesis: string | null;
          id: string;
          name: string;
          started_at: string | null;
          status: Database["public"]["Enums"]["storefront_experiment_status"];
          storefront_id: string;
          updated_at: string;
          winner_variant_id: string | null;
        };
        Insert: {
          created_at?: string;
          ended_at?: string | null;
          hypothesis?: string | null;
          id?: string;
          name: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["storefront_experiment_status"];
          storefront_id: string;
          updated_at?: string;
          winner_variant_id?: string | null;
        };
        Update: {
          created_at?: string;
          ended_at?: string | null;
          hypothesis?: string | null;
          id?: string;
          name?: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["storefront_experiment_status"];
          storefront_id?: string;
          updated_at?: string;
          winner_variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "storefront_experiments_storefront_id_fkey";
            columns: ["storefront_id"];
            isOneToOne: false;
            referencedRelation: "storefronts";
            referencedColumns: ["id"];
          },
        ];
      };
      storefront_orders: {
        Row: {
          buyer_email: string | null;
          buyer_id: string | null;
          buyer_name: string;
          buyer_phone: string;
          buyer_role: string | null;
          created_at: string;
          currency: string;
          decision_reason: string | null;
          delivery_address: string | null;
          discount_cents: number;
          id: string;
          notes: string | null;
          owner_id: string;
          payment_method: Database["public"]["Enums"]["storefront_payment_method"];
          payment_proof_path: string | null;
          promo_code: string | null;
          promo_code_id: string | null;
          quantity: number;
          scheduled_at: string | null;
          service_location: string | null;
          status: Database["public"]["Enums"]["storefront_order_status"];
          storefront_id: string;
          stripe_payment_intent: string | null;
          stripe_session_id: string | null;
          subtotal_cents: number | null;
          total_cents: number;
          unit_price_cents: number;
          updated_at: string;
        };
        Insert: {
          buyer_email?: string | null;
          buyer_id?: string | null;
          buyer_name: string;
          buyer_phone: string;
          buyer_role?: string | null;
          created_at?: string;
          currency?: string;
          decision_reason?: string | null;
          delivery_address?: string | null;
          discount_cents?: number;
          id?: string;
          notes?: string | null;
          owner_id: string;
          payment_method?: Database["public"]["Enums"]["storefront_payment_method"];
          payment_proof_path?: string | null;
          promo_code?: string | null;
          promo_code_id?: string | null;
          quantity?: number;
          scheduled_at?: string | null;
          service_location?: string | null;
          status?: Database["public"]["Enums"]["storefront_order_status"];
          storefront_id: string;
          stripe_payment_intent?: string | null;
          stripe_session_id?: string | null;
          subtotal_cents?: number | null;
          total_cents: number;
          unit_price_cents: number;
          updated_at?: string;
        };
        Update: {
          buyer_email?: string | null;
          buyer_id?: string | null;
          buyer_name?: string;
          buyer_phone?: string;
          buyer_role?: string | null;
          created_at?: string;
          currency?: string;
          decision_reason?: string | null;
          delivery_address?: string | null;
          discount_cents?: number;
          id?: string;
          notes?: string | null;
          owner_id?: string;
          payment_method?: Database["public"]["Enums"]["storefront_payment_method"];
          payment_proof_path?: string | null;
          promo_code?: string | null;
          promo_code_id?: string | null;
          quantity?: number;
          scheduled_at?: string | null;
          service_location?: string | null;
          status?: Database["public"]["Enums"]["storefront_order_status"];
          storefront_id?: string;
          stripe_payment_intent?: string | null;
          stripe_session_id?: string | null;
          subtotal_cents?: number | null;
          total_cents?: number;
          unit_price_cents?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "storefront_orders_promo_code_id_fkey";
            columns: ["promo_code_id"];
            isOneToOne: false;
            referencedRelation: "promo_codes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "storefront_orders_storefront_id_fkey";
            columns: ["storefront_id"];
            isOneToOne: false;
            referencedRelation: "storefronts";
            referencedColumns: ["id"];
          },
        ];
      };
      storefront_reviews: {
        Row: {
          approved: boolean;
          comment: string | null;
          created_at: string;
          id: string;
          rating: number;
          reviewer_id: string;
          storefront_id: string;
        };
        Insert: {
          approved?: boolean;
          comment?: string | null;
          created_at?: string;
          id?: string;
          rating: number;
          reviewer_id: string;
          storefront_id: string;
        };
        Update: {
          approved?: boolean;
          comment?: string | null;
          created_at?: string;
          id?: string;
          rating?: number;
          reviewer_id?: string;
          storefront_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "storefront_reviews_storefront_id_fkey";
            columns: ["storefront_id"];
            isOneToOne: false;
            referencedRelation: "storefronts";
            referencedColumns: ["id"];
          },
        ];
      };
      storefront_templates: {
        Row: {
          category: string;
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          layout: Json;
          name: string;
          preview_image_url: string | null;
          slug: string;
          sort_order: number;
          theme: Json;
          updated_at: string;
        };
        Insert: {
          category?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          layout?: Json;
          name: string;
          preview_image_url?: string | null;
          slug: string;
          sort_order?: number;
          theme?: Json;
          updated_at?: string;
        };
        Update: {
          category?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          layout?: Json;
          name?: string;
          preview_image_url?: string | null;
          slug?: string;
          sort_order?: number;
          theme?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      storefronts: {
        Row: {
          ai_brief: Json;
          audience: string[];
          availability: string;
          bank_details: Json | null;
          benefits: Json;
          compare_at_cents: number | null;
          created_at: string;
          currency: string;
          description_md: string | null;
          faq: Json;
          featured: boolean;
          ga4_measurement_id: string | null;
          gallery: Json;
          google_ads_conversion_label: string | null;
          google_ads_id: string | null;
          hero_image_url: string | null;
          id: string;
          kind: Database["public"]["Enums"]["storefront_kind"];
          meta_capi_token: string | null;
          meta_pixel_id: string | null;
          orders_count: number;
          owner_id: string;
          owner_role: string;
          payment_methods: Database["public"]["Enums"]["storefront_payment_method"][];
          price_cents: number;
          seo: Json;
          service_duration_minutes: number | null;
          service_location: string | null;
          slug: string;
          status: Database["public"]["Enums"]["storefront_status"];
          stock: number | null;
          subtitle: string | null;
          template: string;
          template_slug: string | null;
          theme: Json;
          title: string;
          tracking_consent_mode: string;
          updated_at: string;
          video_url: string | null;
          views_count: number;
        };
        Insert: {
          ai_brief?: Json;
          audience?: string[];
          availability?: string;
          bank_details?: Json | null;
          benefits?: Json;
          compare_at_cents?: number | null;
          created_at?: string;
          currency?: string;
          description_md?: string | null;
          faq?: Json;
          featured?: boolean;
          ga4_measurement_id?: string | null;
          gallery?: Json;
          google_ads_conversion_label?: string | null;
          google_ads_id?: string | null;
          hero_image_url?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["storefront_kind"];
          meta_capi_token?: string | null;
          meta_pixel_id?: string | null;
          orders_count?: number;
          owner_id: string;
          owner_role: string;
          payment_methods?: Database["public"]["Enums"]["storefront_payment_method"][];
          price_cents?: number;
          seo?: Json;
          service_duration_minutes?: number | null;
          service_location?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["storefront_status"];
          stock?: number | null;
          subtitle?: string | null;
          template?: string;
          template_slug?: string | null;
          theme?: Json;
          title: string;
          tracking_consent_mode?: string;
          updated_at?: string;
          video_url?: string | null;
          views_count?: number;
        };
        Update: {
          ai_brief?: Json;
          audience?: string[];
          availability?: string;
          bank_details?: Json | null;
          benefits?: Json;
          compare_at_cents?: number | null;
          created_at?: string;
          currency?: string;
          description_md?: string | null;
          faq?: Json;
          featured?: boolean;
          ga4_measurement_id?: string | null;
          gallery?: Json;
          google_ads_conversion_label?: string | null;
          google_ads_id?: string | null;
          hero_image_url?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["storefront_kind"];
          meta_capi_token?: string | null;
          meta_pixel_id?: string | null;
          orders_count?: number;
          owner_id?: string;
          owner_role?: string;
          payment_methods?: Database["public"]["Enums"]["storefront_payment_method"][];
          price_cents?: number;
          seo?: Json;
          service_duration_minutes?: number | null;
          service_location?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["storefront_status"];
          stock?: number | null;
          subtitle?: string | null;
          template?: string;
          template_slug?: string | null;
          theme?: Json;
          title?: string;
          tracking_consent_mode?: string;
          updated_at?: string;
          video_url?: string | null;
          views_count?: number;
        };
        Relationships: [];
      };
      subscription_payments: {
        Row: {
          amount_cents: number;
          created_at: string;
          currency: string;
          error_message: string | null;
          id: string;
          metadata: Json;
          notes: string | null;
          paid_at: string | null;
          payment_method: string;
          period_granted_end: string | null;
          period_granted_start: string | null;
          plan_code: string;
          proof_url: string | null;
          provider: string;
          provider_payment_intent_id: string | null;
          provider_session_id: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount_cents: number;
          created_at?: string;
          currency?: string;
          error_message?: string | null;
          id?: string;
          metadata?: Json;
          notes?: string | null;
          paid_at?: string | null;
          payment_method: string;
          period_granted_end?: string | null;
          period_granted_start?: string | null;
          plan_code: string;
          proof_url?: string | null;
          provider?: string;
          provider_payment_intent_id?: string | null;
          provider_session_id?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          currency?: string;
          error_message?: string | null;
          id?: string;
          metadata?: Json;
          notes?: string | null;
          paid_at?: string | null;
          payment_method?: string;
          period_granted_end?: string | null;
          period_granted_start?: string | null;
          plan_code?: string;
          proof_url?: string | null;
          provider?: string;
          provider_payment_intent_id?: string | null;
          provider_session_id?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_payments_plan_code_fkey";
            columns: ["plan_code"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["code"];
          },
        ];
      };
      subscription_plans: {
        Row: {
          active: boolean;
          allowed_models: string[];
          code: string;
          created_at: string;
          currency: string;
          description: string | null;
          description_ar: string | null;
          features: Json;
          id: string;
          image_count_monthly: number | null;
          max_storefronts: number | null;
          name: string;
          name_ar: string | null;
          price_cents: number;
          sort_order: number;
          text_tokens_monthly: number | null;
          updated_at: string;
          video_seconds_monthly: number | null;
        };
        Insert: {
          active?: boolean;
          allowed_models?: string[];
          code: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          description_ar?: string | null;
          features?: Json;
          id?: string;
          image_count_monthly?: number | null;
          max_storefronts?: number | null;
          name: string;
          name_ar?: string | null;
          price_cents?: number;
          sort_order?: number;
          text_tokens_monthly?: number | null;
          updated_at?: string;
          video_seconds_monthly?: number | null;
        };
        Update: {
          active?: boolean;
          allowed_models?: string[];
          code?: string;
          created_at?: string;
          currency?: string;
          description?: string | null;
          description_ar?: string | null;
          features?: Json;
          id?: string;
          image_count_monthly?: number | null;
          max_storefronts?: number | null;
          name?: string;
          name_ar?: string | null;
          price_cents?: number;
          sort_order?: number;
          text_tokens_monthly?: number | null;
          updated_at?: string;
          video_seconds_monthly?: number | null;
        };
        Relationships: [];
      };
      supplier_order_items: {
        Row: {
          created_at: string;
          id: string;
          line_total: number;
          order_id: string;
          product_id: string | null;
          product_name: string;
          quantity: number;
          unit_price: number;
          variant_id: string | null;
          variant_name: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          line_total?: number;
          order_id: string;
          product_id?: string | null;
          product_name: string;
          quantity?: number;
          unit_price?: number;
          variant_id?: string | null;
          variant_name?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          line_total?: number;
          order_id?: string;
          product_id?: string | null;
          product_name?: string;
          quantity?: number;
          unit_price?: number;
          variant_id?: string | null;
          variant_name?: string | null;
        };
        Relationships: [];
      };
      supplier_orders: {
        Row: {
          buyer_email: string | null;
          buyer_id: string;
          buyer_name: string;
          buyer_phone: string;
          created_at: string;
          currency: string;
          discount: number;
          id: string;
          notes: string | null;
          order_number: string;
          payment_method: string;
          promo_code: string | null;
          promo_code_id: string | null;
          shipping_address: string;
          shipping_city: string | null;
          shipping_country: string | null;
          shipping_fee: number;
          status: string;
          subtotal: number;
          supplier_id: string;
          total: number;
          updated_at: string;
        };
        Insert: {
          buyer_email?: string | null;
          buyer_id: string;
          buyer_name: string;
          buyer_phone: string;
          created_at?: string;
          currency?: string;
          discount?: number;
          id?: string;
          notes?: string | null;
          order_number: string;
          payment_method?: string;
          promo_code?: string | null;
          promo_code_id?: string | null;
          shipping_address: string;
          shipping_city?: string | null;
          shipping_country?: string | null;
          shipping_fee?: number;
          status?: string;
          subtotal?: number;
          supplier_id: string;
          total?: number;
          updated_at?: string;
        };
        Update: {
          buyer_email?: string | null;
          buyer_id?: string;
          buyer_name?: string;
          buyer_phone?: string;
          created_at?: string;
          currency?: string;
          discount?: number;
          id?: string;
          notes?: string | null;
          order_number?: string;
          payment_method?: string;
          promo_code?: string | null;
          promo_code_id?: string | null;
          shipping_address?: string;
          shipping_city?: string | null;
          shipping_country?: string | null;
          shipping_fee?: number;
          status?: string;
          subtotal?: number;
          supplier_id?: string;
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_orders_promo_code_id_fkey";
            columns: ["promo_code_id"];
            isOneToOne: false;
            referencedRelation: "promo_codes";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_products: {
        Row: {
          active: boolean;
          category: string | null;
          created_at: string;
          currency: string;
          description: string | null;
          featured: boolean;
          id: string;
          images: string[];
          name: string;
          shop_category: string | null;
          sku: string | null;
          stock: number;
          supplier_id: string;
          unit: string;
          unit_price: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          category?: string | null;
          created_at?: string;
          currency?: string;
          description?: string | null;
          featured?: boolean;
          id?: string;
          images?: string[];
          name: string;
          shop_category?: string | null;
          sku?: string | null;
          stock?: number;
          supplier_id: string;
          unit?: string;
          unit_price?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          category?: string | null;
          created_at?: string;
          currency?: string;
          description?: string | null;
          featured?: boolean;
          id?: string;
          images?: string[];
          name?: string;
          shop_category?: string | null;
          sku?: string | null;
          stock?: number;
          supplier_id?: string;
          unit?: string;
          unit_price?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_products_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_storefronts: {
        Row: {
          active: boolean;
          banner_url: string | null;
          bio: string | null;
          created_at: string;
          currency: string;
          id: string;
          logo_url: string | null;
          owner_id: string;
          shop_name: string;
          slug: string;
          supplier_id: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          banner_url?: string | null;
          bio?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          logo_url?: string | null;
          owner_id: string;
          shop_name: string;
          slug: string;
          supplier_id: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          banner_url?: string | null;
          bio?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          logo_url?: string | null;
          owner_id?: string;
          shop_name?: string;
          slug?: string;
          supplier_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      suppliers: {
        Row: {
          active: boolean;
          address: string | null;
          category: string | null;
          city: string | null;
          contact_name: string | null;
          country: string | null;
          created_at: string;
          email: string | null;
          id: string;
          name: string;
          notes: string | null;
          owner_id: string | null;
          phone: string | null;
          updated_at: string;
          website: string | null;
        };
        Insert: {
          active?: boolean;
          address?: string | null;
          category?: string | null;
          city?: string | null;
          contact_name?: string | null;
          country?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          owner_id?: string | null;
          phone?: string | null;
          updated_at?: string;
          website?: string | null;
        };
        Update: {
          active?: boolean;
          address?: string | null;
          category?: string | null;
          city?: string | null;
          contact_name?: string | null;
          country?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          owner_id?: string | null;
          phone?: string | null;
          updated_at?: string;
          website?: string | null;
        };
        Relationships: [];
      };
      support_tickets: {
        Row: {
          assigned_to: string | null;
          category: string;
          created_at: string;
          id: string;
          priority: string;
          status: string;
          subject: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          assigned_to?: string | null;
          category?: string;
          created_at?: string;
          id?: string;
          priority?: string;
          status?: string;
          subject: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          assigned_to?: string | null;
          category?: string;
          created_at?: string;
          id?: string;
          priority?: string;
          status?: string;
          subject?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      teleconsultation_guest_invites: {
        Row: {
          created_at: string;
          created_by: string;
          expires_at: string;
          guest_name: string;
          guest_role: string;
          id: string;
          revoked_at: string | null;
          teleconsultation_id: string;
          token: string;
          used_at: string | null;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          expires_at: string;
          guest_name: string;
          guest_role?: string;
          id?: string;
          revoked_at?: string | null;
          teleconsultation_id: string;
          token: string;
          used_at?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          expires_at?: string;
          guest_name?: string;
          guest_role?: string;
          id?: string;
          revoked_at?: string | null;
          teleconsultation_id?: string;
          token?: string;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "teleconsultation_guest_invites_teleconsultation_id_fkey";
            columns: ["teleconsultation_id"];
            isOneToOne: false;
            referencedRelation: "teleconsultations";
            referencedColumns: ["id"];
          },
        ];
      };
      teleconsultation_participants: {
        Row: {
          admitted: boolean;
          admitted_at: string | null;
          id: string;
          requested_at: string;
          role: string;
          teleconsultation_id: string;
          user_id: string;
        };
        Insert: {
          admitted?: boolean;
          admitted_at?: string | null;
          id?: string;
          requested_at?: string;
          role?: string;
          teleconsultation_id: string;
          user_id: string;
        };
        Update: {
          admitted?: boolean;
          admitted_at?: string | null;
          id?: string;
          requested_at?: string;
          role?: string;
          teleconsultation_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "teleconsultation_participants_teleconsultation_id_fkey";
            columns: ["teleconsultation_id"];
            isOneToOne: false;
            referencedRelation: "teleconsultations";
            referencedColumns: ["id"];
          },
        ];
      };
      teleconsultation_reschedule_requests: {
        Row: {
          created_at: string;
          id: string;
          note: string | null;
          patient_id: string;
          proposed_at: string;
          responded_at: string | null;
          responded_by: string | null;
          status: string;
          teleconsultation_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          note?: string | null;
          patient_id: string;
          proposed_at: string;
          responded_at?: string | null;
          responded_by?: string | null;
          status?: string;
          teleconsultation_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          note?: string | null;
          patient_id?: string;
          proposed_at?: string;
          responded_at?: string | null;
          responded_by?: string | null;
          status?: string;
          teleconsultation_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "teleconsultation_reschedule_requests_teleconsultation_id_fkey";
            columns: ["teleconsultation_id"];
            isOneToOne: false;
            referencedRelation: "teleconsultations";
            referencedColumns: ["id"];
          },
        ];
      };
      teleconsultation_snapshots: {
        Row: {
          caption: string | null;
          created_at: string;
          id: string;
          patient_id: string | null;
          storage_path: string;
          taken_by: string;
          teleconsultation_id: string;
        };
        Insert: {
          caption?: string | null;
          created_at?: string;
          id?: string;
          patient_id?: string | null;
          storage_path: string;
          taken_by: string;
          teleconsultation_id: string;
        };
        Update: {
          caption?: string | null;
          created_at?: string;
          id?: string;
          patient_id?: string | null;
          storage_path?: string;
          taken_by?: string;
          teleconsultation_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "teleconsultation_snapshots_teleconsultation_id_fkey";
            columns: ["teleconsultation_id"];
            isOneToOne: false;
            referencedRelation: "teleconsultations";
            referencedColumns: ["id"];
          },
        ];
      };
      teleconsultations: {
        Row: {
          appointment_id: string | null;
          cancelled_at: string | null;
          consent_given_at: string | null;
          created_at: string;
          currency: string | null;
          doctor_id: string;
          duration_minutes: number;
          ended_at: string | null;
          id: string;
          notes: string | null;
          notes_live: string | null;
          patient_email: string | null;
          patient_id: string | null;
          patient_name: string | null;
          payment_status: string | null;
          price: number | null;
          recording_started_at: string | null;
          recording_url: string | null;
          reminder_sent_15m: boolean;
          reminder_sent_24h: boolean;
          room_name: string;
          scheduled_at: string | null;
          share_token: string | null;
          started_at: string | null;
          status: string;
          title: string | null;
          updated_at: string;
          waiting_room_enabled: boolean;
        };
        Insert: {
          appointment_id?: string | null;
          cancelled_at?: string | null;
          consent_given_at?: string | null;
          created_at?: string;
          currency?: string | null;
          doctor_id: string;
          duration_minutes?: number;
          ended_at?: string | null;
          id?: string;
          notes?: string | null;
          notes_live?: string | null;
          patient_email?: string | null;
          patient_id?: string | null;
          patient_name?: string | null;
          payment_status?: string | null;
          price?: number | null;
          recording_started_at?: string | null;
          recording_url?: string | null;
          reminder_sent_15m?: boolean;
          reminder_sent_24h?: boolean;
          room_name: string;
          scheduled_at?: string | null;
          share_token?: string | null;
          started_at?: string | null;
          status?: string;
          title?: string | null;
          updated_at?: string;
          waiting_room_enabled?: boolean;
        };
        Update: {
          appointment_id?: string | null;
          cancelled_at?: string | null;
          consent_given_at?: string | null;
          created_at?: string;
          currency?: string | null;
          doctor_id?: string;
          duration_minutes?: number;
          ended_at?: string | null;
          id?: string;
          notes?: string | null;
          notes_live?: string | null;
          patient_email?: string | null;
          patient_id?: string | null;
          patient_name?: string | null;
          payment_status?: string | null;
          price?: number | null;
          recording_started_at?: string | null;
          recording_url?: string | null;
          reminder_sent_15m?: boolean;
          reminder_sent_24h?: boolean;
          room_name?: string;
          scheduled_at?: string | null;
          share_token?: string | null;
          started_at?: string | null;
          status?: string;
          title?: string | null;
          updated_at?: string;
          waiting_room_enabled?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "teleconsultations_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
        ];
      };
      tenant_sso_links: {
        Row: {
          active: boolean;
          created_at: string;
          domain: string;
          id: string;
          metadata_url: string;
          provider_name: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          domain: string;
          id?: string;
          metadata_url: string;
          provider_name?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          domain?: string;
          id?: string;
          metadata_url?: string;
          provider_name?: string;
        };
        Relationships: [];
      };
      ticket_messages: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          id: string;
          internal: boolean;
          ticket_id: string;
        };
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          id?: string;
          internal?: boolean;
          ticket_id: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          id?: string;
          internal?: boolean;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_messages_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "support_tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      translation_cache: {
        Row: {
          created_at: string;
          id: string;
          model: string;
          source_hash: string;
          source_lang: string;
          source_text: string;
          target_lang: string;
          translated_text: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          model?: string;
          source_hash: string;
          source_lang: string;
          source_text: string;
          target_lang: string;
          translated_text: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          model?: string;
          source_hash?: string;
          source_lang?: string;
          source_text?: string;
          target_lang?: string;
          translated_text?: string;
        };
        Relationships: [];
      };
      user_coins: {
        Row: {
          balance: number;
          daily_last_reset: string | null;
          total_earned: number;
          total_spent: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          balance?: number;
          daily_last_reset?: string | null;
          total_earned?: number;
          total_spent?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          balance?: number;
          daily_last_reset?: string | null;
          total_earned?: number;
          total_spent?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_consents: {
        Row: {
          granted: boolean;
          purpose: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          granted: boolean;
          purpose: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          granted?: boolean;
          purpose?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_e2e_keys: {
        Row: {
          algorithm: string;
          created_at: string;
          public_key: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          algorithm?: string;
          created_at?: string;
          public_key: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          algorithm?: string;
          created_at?: string;
          public_key?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_interest_profile: {
        Row: {
          interests: Json;
          last_searches: string[];
          last_viewed_posts: string[];
          personalization_enabled: boolean;
          top_specialties: string[];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          interests?: Json;
          last_searches?: string[];
          last_viewed_posts?: string[];
          personalization_enabled?: boolean;
          top_specialties?: string[];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          interests?: Json;
          last_searches?: string[];
          last_viewed_posts?: string[];
          personalization_enabled?: boolean;
          top_specialties?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      user_subscriptions: {
        Row: {
          cancel_at_period_end: boolean;
          created_at: string;
          current_period_end: string;
          current_period_start: string;
          id: string;
          last_payment_proof_url: string | null;
          payment_method: string | null;
          plan_code: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          cancel_at_period_end?: boolean;
          created_at?: string;
          current_period_end?: string;
          current_period_start?: string;
          id?: string;
          last_payment_proof_url?: string | null;
          payment_method?: string | null;
          plan_code?: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          cancel_at_period_end?: boolean;
          created_at?: string;
          current_period_end?: string;
          current_period_start?: string;
          id?: string;
          last_payment_proof_url?: string | null;
          payment_method?: string | null;
          plan_code?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_subscriptions_plan_code_fkey";
            columns: ["plan_code"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["code"];
          },
        ];
      };
      verification_audit_log: {
        Row: {
          action: string;
          actor_id: string;
          created_at: string;
          details: Json | null;
          id: string;
          verification_id: string;
        };
        Insert: {
          action: string;
          actor_id: string;
          created_at?: string;
          details?: Json | null;
          id?: string;
          verification_id: string;
        };
        Update: {
          action?: string;
          actor_id?: string;
          created_at?: string;
          details?: Json | null;
          id?: string;
          verification_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "verification_audit_log_verification_id_fkey";
            columns: ["verification_id"];
            isOneToOne: false;
            referencedRelation: "identity_verifications";
            referencedColumns: ["id"];
          },
        ];
      };
      visit_codes: {
        Row: {
          code: string;
          code_system: string;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: string;
          label: string | null;
          notes: string | null;
          visit_id: string;
        };
        Insert: {
          code: string;
          code_system: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: string;
          label?: string | null;
          notes?: string | null;
          visit_id: string;
        };
        Update: {
          code?: string;
          code_system?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string;
          label?: string | null;
          notes?: string | null;
          visit_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visit_codes_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      vaccinations: {
        Row: {
          administered_on: string;
          calendar_code: string | null;
          created_at: string;
          id: string;
          lot_number: string | null;
          notes: string | null;
          patient_id: string;
          recorded_by: string;
          vaccine: string;
        };
        Insert: {
          administered_on: string;
          calendar_code?: string | null;
          created_at?: string;
          id?: string;
          lot_number?: string | null;
          notes?: string | null;
          patient_id: string;
          recorded_by?: string;
          vaccine: string;
        };
        Update: {
          administered_on?: string;
          calendar_code?: string | null;
          created_at?: string;
          id?: string;
          lot_number?: string | null;
          notes?: string | null;
          patient_id?: string;
          recorded_by?: string;
          vaccine?: string;
        };
        Relationships: [];
      };
      vaccine_calendar: {
        Row: {
          age_months: number;
          code: string;
          name_ar: string;
          name_en: string;
          name_fr: string;
          repeat_months: number | null;
          sort: number;
          source: string;
          vaccine: string;
        };
        Insert: {
          age_months: number;
          code: string;
          name_ar: string;
          name_en: string;
          name_fr: string;
          repeat_months?: number | null;
          sort: number;
          source: string;
          vaccine: string;
        };
        Update: {
          age_months?: number;
          code?: string;
          name_ar?: string;
          name_en?: string;
          name_fr?: string;
          repeat_months?: number | null;
          sort?: number;
          source?: string;
          vaccine?: string;
        };
        Relationships: [];
      };
      visit_private_notes: {
        Row: {
          visit_id: string;
          doctor_id: string;
          note: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          visit_id: string;
          doctor_id: string;
          note: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          visit_id?: string;
          doctor_id?: string;
          note?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      visits: {
        Row: {
          confidential_note: string | null;
          created_at: string;
          diagnosis: string | null;
          doctor_id: string;
          id: string;
          notes: string | null;
          patient_id: string;
          symptoms: string | null;
          visit_date: string;
        };
        Insert: {
          confidential_note?: string | null;
          created_at?: string;
          diagnosis?: string | null;
          doctor_id: string;
          id?: string;
          notes?: string | null;
          patient_id: string;
          symptoms?: string | null;
          visit_date?: string;
        };
        Update: {
          confidential_note?: string | null;
          created_at?: string;
          diagnosis?: string | null;
          doctor_id?: string;
          id?: string;
          notes?: string | null;
          patient_id?: string;
          symptoms?: string | null;
          visit_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visits_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
        ];
      };
      waiting_room_playlist_items: {
        Row: {
          ad_id: string;
          created_at: string;
          duration_seconds: number;
          id: string;
          playlist_id: string;
          position: number;
        };
        Insert: {
          ad_id: string;
          created_at?: string;
          duration_seconds?: number;
          id?: string;
          playlist_id: string;
          position?: number;
        };
        Update: {
          ad_id?: string;
          created_at?: string;
          duration_seconds?: number;
          id?: string;
          playlist_id?: string;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: "waiting_room_playlist_items_ad_id_fkey";
            columns: ["ad_id"];
            isOneToOne: false;
            referencedRelation: "platform_ads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waiting_room_playlist_items_playlist_id_fkey";
            columns: ["playlist_id"];
            isOneToOne: false;
            referencedRelation: "waiting_room_playlists";
            referencedColumns: ["id"];
          },
        ];
      };
      waiting_room_playlists: {
        Row: {
          active: boolean;
          clinic_id: string | null;
          created_at: string;
          created_by: string;
          id: string;
          loop: boolean;
          name: string;
          slug: string | null;
          transition: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          clinic_id?: string | null;
          created_at?: string;
          created_by: string;
          id?: string;
          loop?: boolean;
          name: string;
          slug?: string | null;
          transition?: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          clinic_id?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          loop?: boolean;
          name?: string;
          slug?: string | null;
          transition?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      waiting_room_queue: {
        Row: {
          appointment_id: string | null;
          called_at: string | null;
          clinic_id: string;
          created_at: string;
          done_at: string | null;
          id: string;
          notes: string | null;
          patient_name: string;
          patient_phone: string | null;
          priority: number;
          served_at: string | null;
          status: string;
          ticket_date: string;
          ticket_number: number;
          updated_at: string;
        };
        Insert: {
          appointment_id?: string | null;
          called_at?: string | null;
          clinic_id: string;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          notes?: string | null;
          patient_name: string;
          patient_phone?: string | null;
          priority?: number;
          served_at?: string | null;
          status?: string;
          ticket_date?: string;
          ticket_number: number;
          updated_at?: string;
        };
        Update: {
          appointment_id?: string | null;
          called_at?: string | null;
          clinic_id?: string;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          notes?: string | null;
          patient_name?: string;
          patient_phone?: string | null;
          priority?: number;
          served_at?: string | null;
          status?: string;
          ticket_date?: string;
          ticket_number?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      waitlist_entries: {
        Row: {
          created_at: string;
          disease_id: string | null;
          doctor_id: string;
          earliest_date: string | null;
          expires_at: string | null;
          id: string;
          latest_date: string | null;
          notified_at: string | null;
          patient_email: string | null;
          patient_id: string | null;
          patient_name: string;
          patient_phone: string;
          preferred_slots: Json;
          priority_score: number;
          reason: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          disease_id?: string | null;
          doctor_id: string;
          earliest_date?: string | null;
          expires_at?: string | null;
          id?: string;
          latest_date?: string | null;
          notified_at?: string | null;
          patient_email?: string | null;
          patient_id?: string | null;
          patient_name: string;
          patient_phone: string;
          preferred_slots?: Json;
          priority_score?: number;
          reason?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          disease_id?: string | null;
          doctor_id?: string;
          earliest_date?: string | null;
          expires_at?: string | null;
          id?: string;
          latest_date?: string | null;
          notified_at?: string | null;
          patient_email?: string | null;
          patient_id?: string | null;
          patient_name?: string;
          patient_phone?: string;
          preferred_slots?: Json;
          priority_score?: number;
          reason?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "waitlist_entries_disease_id_fkey";
            columns: ["disease_id"];
            isOneToOne: false;
            referencedRelation: "diseases";
            referencedColumns: ["id"];
          },
        ];
      };
      waitlist_offers: {
        Row: {
          accepted_appointment_id: string | null;
          created_at: string;
          doctor_id: string;
          expires_at: string;
          freed_appointment_id: string | null;
          id: string;
          slot_at: string;
          sms_message_id: string | null;
          status: string;
          token: string;
          waitlist_entry_id: string;
        };
        Insert: {
          accepted_appointment_id?: string | null;
          created_at?: string;
          doctor_id: string;
          expires_at?: string;
          freed_appointment_id?: string | null;
          id?: string;
          slot_at: string;
          sms_message_id?: string | null;
          status?: string;
          token?: string;
          waitlist_entry_id: string;
        };
        Update: {
          accepted_appointment_id?: string | null;
          created_at?: string;
          doctor_id?: string;
          expires_at?: string;
          freed_appointment_id?: string | null;
          id?: string;
          slot_at?: string;
          sms_message_id?: string | null;
          status?: string;
          token?: string;
          waitlist_entry_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "waitlist_offers_accepted_appointment_id_fkey";
            columns: ["accepted_appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waitlist_offers_freed_appointment_id_fkey";
            columns: ["freed_appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waitlist_offers_sms_message_id_fkey";
            columns: ["sms_message_id"];
            isOneToOne: false;
            referencedRelation: "sms_messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waitlist_offers_waitlist_entry_id_fkey";
            columns: ["waitlist_entry_id"];
            isOneToOne: false;
            referencedRelation: "waitlist_entries";
            referencedColumns: ["id"];
          },
        ];
      };
      webhook_deliveries: {
        Row: {
          attempt: number;
          created_at: string;
          delivered_at: string | null;
          endpoint_id: string;
          event_type: string;
          id: string;
          next_retry_at: string | null;
          payload: Json;
          response_body: string | null;
          status_code: number | null;
        };
        Insert: {
          attempt?: number;
          created_at?: string;
          delivered_at?: string | null;
          endpoint_id: string;
          event_type: string;
          id?: string;
          next_retry_at?: string | null;
          payload: Json;
          response_body?: string | null;
          status_code?: number | null;
        };
        Update: {
          attempt?: number;
          created_at?: string;
          delivered_at?: string | null;
          endpoint_id?: string;
          event_type?: string;
          id?: string;
          next_retry_at?: string | null;
          payload?: Json;
          response_body?: string | null;
          status_code?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_endpoint_id_fkey";
            columns: ["endpoint_id"];
            isOneToOne: false;
            referencedRelation: "webhook_endpoints";
            referencedColumns: ["id"];
          },
        ];
      };
      webhook_endpoints: {
        Row: {
          active: boolean;
          created_at: string;
          events: string[];
          failure_count: number;
          id: string;
          last_failure_at: string | null;
          last_success_at: string | null;
          owner_user_id: string;
          secret: string;
          updated_at: string;
          url: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          events?: string[];
          failure_count?: number;
          id?: string;
          last_failure_at?: string | null;
          last_success_at?: string | null;
          owner_user_id: string;
          secret: string;
          updated_at?: string;
          url: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          events?: string[];
          failure_count?: number;
          id?: string;
          last_failure_at?: string | null;
          last_success_at?: string | null;
          owner_user_id?: string;
          secret?: string;
          updated_at?: string;
          url?: string;
        };
        Relationships: [];
      };
      wishlist_items: {
        Row: {
          created_at: string;
          id: string;
          item_type: string;
          note: string | null;
          product_id: string | null;
          storefront_id: string | null;
          user_id: string;
          variant_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          item_type: string;
          note?: string | null;
          product_id?: string | null;
          storefront_id?: string | null;
          user_id: string;
          variant_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          item_type?: string;
          note?: string | null;
          product_id?: string | null;
          storefront_id?: string | null;
          user_id?: string;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "wishlist_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "supplier_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wishlist_items_storefront_id_fkey";
            columns: ["storefront_id"];
            isOneToOne: false;
            referencedRelation: "storefronts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wishlist_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      wilayas: {
        Row: {
          code: string;
          name: string;
          name_ar: string;
          parent_code: string | null;
        };
        Insert: {
          code: string;
          name: string;
          name_ar: string;
          parent_code?: string | null;
        };
        Update: {
          code?: string;
          name?: string;
          name_ar?: string;
          parent_code?: string | null;
        };
        Relationships: [];
      };
      user_devices: {
        Row: {
          app_version: string | null;
          created_at: string;
          id: string;
          last_seen_at: string;
          name: string;
          platform: string | null;
          revoked_at: string | null;
          user_id: string;
        };
        Insert: {
          app_version?: string | null;
          created_at?: string;
          id: string;
          last_seen_at?: string;
          name: string;
          platform?: string | null;
          revoked_at?: string | null;
          user_id: string;
        };
        Update: {
          app_version?: string | null;
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          name?: string;
          platform?: string | null;
          revoked_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      help_articles: {
        Row: {
          audience: string;
          body_ar: string | null;
          body_en: string | null;
          body_fr: string;
          category: string;
          created_at: string;
          id: string;
          position: number;
          route: string | null;
          slug: string;
          status: string;
          summary_ar: string | null;
          summary_en: string | null;
          summary_fr: string | null;
          title_ar: string | null;
          title_en: string | null;
          title_fr: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          audience?: string;
          body_ar?: string | null;
          body_en?: string | null;
          body_fr?: string;
          category?: string;
          created_at?: string;
          id?: string;
          position?: number;
          route?: string | null;
          slug: string;
          status?: string;
          summary_ar?: string | null;
          summary_en?: string | null;
          summary_fr?: string | null;
          title_ar?: string | null;
          title_en?: string | null;
          title_fr: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          audience?: string;
          body_ar?: string | null;
          body_en?: string | null;
          body_fr?: string;
          category?: string;
          created_at?: string;
          id?: string;
          position?: number;
          route?: string | null;
          slug?: string;
          status?: string;
          summary_ar?: string | null;
          summary_en?: string | null;
          summary_fr?: string | null;
          title_ar?: string | null;
          title_en?: string | null;
          title_fr?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      help_tour_progress: {
        Row: {
          completed: boolean;
          tour_id: string;
          updated_at: string;
          user_id: string;
          version: number;
        };
        Insert: {
          completed?: boolean;
          tour_id: string;
          updated_at?: string;
          user_id: string;
          version?: number;
        };
        Update: {
          completed?: boolean;
          tour_id?: string;
          updated_at?: string;
          user_id?: string;
          version?: number;
        };
        Relationships: [];
      };
      desktop_releases: {
        Row: {
          blockmap_path: string | null;
          created_at: string;
          created_by: string | null;
          file_name: string;
          id: string;
          min_version: string | null;
          platform: string;
          published_at: string | null;
          release_notes_ar: string | null;
          release_notes_fr: string | null;
          rollout_percent: number;
          sha512: string;
          size: number;
          status: string;
          storage_path: string;
          version: string;
        };
        Insert: {
          blockmap_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_name: string;
          id?: string;
          min_version?: string | null;
          platform: string;
          published_at?: string | null;
          release_notes_ar?: string | null;
          release_notes_fr?: string | null;
          rollout_percent?: number;
          sha512: string;
          size: number;
          status?: string;
          storage_path: string;
          version: string;
        };
        Update: {
          blockmap_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_name?: string;
          id?: string;
          min_version?: string | null;
          platform?: string;
          published_at?: string | null;
          release_notes_ar?: string | null;
          release_notes_fr?: string | null;
          rollout_percent?: number;
          sha512?: string;
          size?: number;
          status?: string;
          storage_path?: string;
          version?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      my_dispensations: {
        Row: {
          dispensed_at: string | null;
          doctor_name: string | null;
          dosage: string | null;
          id: string | null;
          medication: string | null;
          note: string | null;
          patient_name: string | null;
          qr_token: string | null;
          status: string | null;
        };
        Relationships: [];
      };
      staff_prescriptions: {
        Row: {
          created_at: string | null;
          doctor_id: string | null;
          doctor_name: string | null;
          dosage: string | null;
          duration: string | null;
          frequency: string | null;
          id: string | null;
          medication: string | null;
          notes: string | null;
          patient_date_of_birth: string | null;
          patient_id: string | null;
          patient_name: string | null;
          qr_token: string | null;
          revoked_at: string | null;
          signed_at: string | null;
          visit_id: string | null;
        };
        Relationships: [];
      };
      lab_patients: {
        Row: {
          date_of_birth: string | null;
          full_name: string | null;
          gender: string | null;
          id: string | null;
          phone: string | null;
        };
        Relationships: [];
      };
      doctor_review_stats: {
        Row: {
          avg_rating: number | null;
          doctor_id: string | null;
          review_count: number | null;
        };
        Relationships: [];
      };
      public_profiles: {
        Row: {
          accept_messages: boolean | null;
          avatar_url: string | null;
          bio: string | null;
          certifications: string[] | null;
          city: string | null;
          clinic_address: string | null;
          clinic_lat: number | null;
          clinic_lng: number | null;
          clinic_name: string | null;
          country: string | null;
          created_at: string | null;
          equipment: string[] | null;
          full_name: string | null;
          id: string | null;
          languages: string[] | null;
          products: string[] | null;
          region: string | null;
          services: string[] | null;
          specialties: string[] | null;
          specialty: string | null;
          verification_status: string | null;
          verified_badge: boolean | null;
          website: string | null;
          years_experience: number | null;
        };
        Insert: {
          accept_messages?: boolean | null;
          avatar_url?: string | null;
          bio?: string | null;
          certifications?: string[] | null;
          city?: string | null;
          clinic_address?: string | null;
          clinic_lat?: number | null;
          clinic_lng?: number | null;
          clinic_name?: string | null;
          country?: string | null;
          created_at?: string | null;
          equipment?: string[] | null;
          full_name?: string | null;
          id?: string | null;
          languages?: string[] | null;
          products?: string[] | null;
          region?: string | null;
          services?: string[] | null;
          specialties?: string[] | null;
          specialty?: string | null;
          verification_status?: string | null;
          verified_badge?: boolean | null;
          website?: string | null;
          years_experience?: number | null;
        };
        Update: {
          accept_messages?: boolean | null;
          avatar_url?: string | null;
          bio?: string | null;
          certifications?: string[] | null;
          city?: string | null;
          clinic_address?: string | null;
          clinic_lat?: number | null;
          clinic_lng?: number | null;
          clinic_name?: string | null;
          country?: string | null;
          created_at?: string | null;
          equipment?: string[] | null;
          full_name?: string | null;
          id?: string | null;
          languages?: string[] | null;
          products?: string[] | null;
          region?: string | null;
          services?: string[] | null;
          specialties?: string[] | null;
          specialty?: string | null;
          verification_status?: string | null;
          verified_badge?: boolean | null;
          website?: string | null;
          years_experience?: number | null;
        };
        Relationships: [];
      };
      storefront_conversion_daily: {
        Row: {
          add_to_carts: number | null;
          checkouts: number | null;
          day: string | null;
          product_views: number | null;
          purchases: number | null;
          revenue_cents: number | null;
          storefront_id: string | null;
          views: number | null;
          visitors: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "storefront_events_storefront_id_fkey";
            columns: ["storefront_id"];
            isOneToOne: false;
            referencedRelation: "storefronts";
            referencedColumns: ["id"];
          },
        ];
      };
      v_staff_hours_monthly: {
        Row: {
          clinic_id: string | null;
          entries_count: number | null;
          hours_break: number | null;
          hours_worked: number | null;
          month: string | null;
          user_id: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "staff_time_entries_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      waiting_room_queue_public: {
        Row: {
          called_at: string | null;
          clinic_id: string | null;
          id: string | null;
          status: string | null;
          ticket_number: number | null;
        };
        Insert: {
          called_at?: string | null;
          clinic_id?: string | null;
          id?: string | null;
          status?: string | null;
          ticket_number?: number | null;
        };
        Update: {
          called_at?: string | null;
          clinic_id?: string | null;
          id?: string | null;
          status?: string | null;
          ticket_number?: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      hit_rate_limit: {
        Args: { _bucket: string; _max: number; _window_seconds: number };
        Returns: boolean;
      };
      list_fhir_partners_for_consent: {
        Args: Record<PropertyKey, never>;
        Returns: { id: string; name: string; scopes: string[] }[];
      };
      start_clinic_conversation: { Args: { _clinic_id: string }; Returns: string };
      notification_category: { Args: { _kind: string }; Returns: string };
      user_id_by_email: { Args: { _email: string }; Returns: string };
      start_direct_conversation: { Args: { _other_user_id: string }; Returns: string };
      prescription_print_header: {
        Args: { _doctor_id: string };
        Returns: {
          clinic_address: string | null;
          clinic_name: string | null;
          full_name: string | null;
          phone: string | null;
          prescription_footer: string | null;
          prescription_header: string | null;
          specialty: string | null;
        }[];
      };
      is_verified_pharmacist: { Args: { _user_id: string }; Returns: boolean };
      nurse_sees_doctor: { Args: { _doctor_id: string; _user_id: string }; Returns: boolean };
      pharmacist_dispense: {
        Args: { _note?: string; _prescription_ids: string[]; _status: string; _token: string };
        Returns: number;
      };
      pharmacist_open_prescription: {
        Args: { _token: string };
        Returns: {
          dispensed_at: string | null;
          dispensed_status: string | null;
          doctor_id: string;
          doctor_name: string | null;
          dosage: string | null;
          duration: string | null;
          frequency: string | null;
          id: string;
          medication: string;
          notes: string | null;
          patient_date_of_birth: string | null;
          patient_name: string;
          revoked_at: string | null;
          revoked_reason: string | null;
          signed_at: string | null;
        }[];
      };
      has_record_share: { Args: { _patient_id: string; _user_id: string }; Returns: boolean };
      revoke_patient_record_share: { Args: { _share_id: string }; Returns: undefined };
      share_patient_record: {
        Args: { _email: string; _expires_at?: string; _note?: string; _patient_id: string };
        Returns: string;
      };
      is_lab_staff: { Args: { _user_id: string }; Returns: boolean };
      lab_panel_test_in_scope: {
        Args: { _panel_id: string; _test_id: string; _user_id: string };
        Returns: boolean;
      };
      lab_sample_doctor_reads: { Args: { _sample_id: string; _user_id: string }; Returns: boolean };
      lab_sample_signed: { Args: { _sample_id: string }; Returns: boolean };
      review_qc_result: { Args: { _id: string; _comment: string }; Returns: undefined };
      lab_test_in_scope: { Args: { _test_id: string; _user_id: string }; Returns: boolean };
      record_critical_call: {
        Args: { _alert_id: string; _called_to: string; _note?: string | null };
        Returns: undefined;
      };
      technical_validate_results: {
        Args: { _sample_id: string; _result_ids?: string[] | null };
        Returns: number;
      };
      lab_sample_matches: {
        Args: { _clinic_id: string; _patient_id: string; _sample_id: string };
        Returns: boolean;
      };
      revoke_blood_group_card: { Args: { _card_id: string; _reason: string }; Returns: undefined };
      issue_blood_group_card: {
        Args: { _clinic_id: string; _patient_id: string };
        Returns: string;
      };
      cancel_blood_group_determination: {
        Args: { _id: string; _reason: string };
        Returns: undefined;
      };
      validate_blood_group_determination: { Args: { _id: string }; Returns: undefined };
      maintain_lab_print_jobs: { Args: never; Returns: undefined };
      lab_printer_accepts_job: {
        Args: { _clinic_id: string; _printer_id: string };
        Returns: boolean;
      };
      lab_agent_in_clinic: { Args: { _agent_id: string; _clinic_id: string }; Returns: boolean };
      claim_lab_print_jobs: {
        Args: { _agent_id: string; _limit?: number };
        Returns: Database["public"]["Tables"]["lab_print_jobs"]["Row"][];
      };
      next_lab_ticket_number: { Args: { _clinic_id: string }; Returns: number };
      set_lab_print_job_status: { Args: { _job_id: string; _status: string }; Returns: undefined };
      lab_analyzer_test_in_scope: {
        Args: { _analyzer_id: string; _test_id: string; _user_id: string };
        Returns: boolean;
      };
      lab_test_matches_sample: { Args: { _sample_id: string; _test_id: string }; Returns: boolean };
      is_lab_staff_of: { Args: { _clinic_id: string; _user_id: string }; Returns: boolean };
      can_edit_letterhead: {
        Args: { _actor: string; _clinic_id: string | null; _user_id: string | null };
        Returns: boolean;
      };
      doctor_letterhead: {
        Args: { _doctor_id: string };
        Returns: Database["public"]["Tables"]["document_letterheads"]["Row"][];
      };
      is_treating_doctor: { Args: { _patient_id: string; _user_id: string }; Returns: boolean };
      mark_social_post_treated: {
        Args: { _post_id: string; _treated?: boolean };
        Returns: undefined;
      };
      add_assistant_by_email: { Args: { _email: string }; Returns: string };
      is_assistant_of: { Args: { _doctor_id: string; _user_id: string }; Returns: boolean };
      my_secretariat_links: {
        Args: Record<PropertyKey, never>;
        Returns: {
          assistant_email: string | null;
          assistant_id: string;
          assistant_name: string | null;
          doctor_id: string;
          doctor_name: string | null;
        }[];
      };
      remove_assistant: { Args: { _assistant_id: string }; Returns: undefined };
      consent_withdrawn: { Args: { _purpose: string; _user_id: string }; Returns: boolean };
      patient_ai_allowed: { Args: { _patient_id: string }; Returns: boolean };
      clinical_ai_allowed: { Args: { _user_id: string }; Returns: boolean };
      add_clinic_member_by_email: {
        Args: {
          _clinic_id: string;
          _email: string;
          _role: Database["public"]["Enums"]["clinic_member_role"];
        };
        Returns: string;
      };
      claim_daily_coins: { Args: never; Returns: Json };
      clinic_member_has_role: {
        Args: {
          _clinic_id: string;
          _roles: Database["public"]["Enums"]["clinic_member_role"][];
          _user_id: string;
        };
        Returns: boolean;
      };
      compute_waitlist_priority: {
        Args: { _entry_id: string };
        Returns: number;
      };
      epi_detect_anomalies: { Args: never; Returns: number };
      epi_diagnoses_by_demographic: {
        Args: { _from: string; _to: string };
        Returns: {
          age_bucket: string;
          case_count: number;
          disease_id: string;
          disease_name: string;
          sex: string;
        }[];
      };
      epi_seasonal_trend: {
        Args: { _disease_id: string; _weeks?: number };
        Returns: {
          current_year_count: number;
          last_year_count: number;
          week_start: string;
        }[];
      };
      epi_top_medications: {
        Args: { _from: string; _limit?: number; _to: string };
        Returns: {
          brand_name: string;
          case_count: number;
          generic_name: string;
          medication_id: string;
        }[];
      };
      epi_treatment_failure: {
        Args: { _window_days?: number };
        Returns: {
          disease_id: string;
          disease_name: string;
          failure_pct: number;
          recurrent_cases: number;
          total_cases: number;
        }[];
      };
      find_user_id_by_email: { Args: { _email: string }; Returns: string };
      freeze_expired_trials: { Args: never; Returns: number };
      generate_inventory_alerts: { Args: never; Returns: number };
      generate_rfq_number: { Args: never; Returns: string };
      get_poll_results: {
        Args: { _post_id: string };
        Returns: {
          label: string;
          option_id: string;
          option_position: number;
          votes: number;
        }[];
      };
      has_group_role: {
        Args: {
          _group_id: string;
          _role: Database["public"]["Enums"]["group_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_clinic_member:
        | { Args: { _clinic_id: string; _user_id: string }; Returns: boolean }
        | {
            Args: {
              _clinic_id: string;
              _min_role?: Database["public"]["Enums"]["clinic_member_role"];
              _user_id: string;
            };
            Returns: boolean;
          };
      is_conversation_participant: {
        Args: { _conv: string; _user: string };
        Returns: boolean;
      };
      is_group_admin_or_mod: {
        Args: { _group_id: string; _user_id: string };
        Returns: boolean;
      };
      is_group_member: {
        Args: { _group_id: string; _user_id: string };
        Returns: boolean;
      };
      is_own_patient: { Args: { _patient_id: string }; Returns: boolean };
      is_patient_owner: { Args: { _patient_id: string }; Returns: boolean };
      log_audit_event: {
        Args: {
          _action: string;
          _ip?: string;
          _payload?: Json;
          _target_id?: string;
          _target_table?: string;
          _user_agent?: string;
        };
        Returns: string;
      };
      log_medical_audit: {
        Args: {
          _action: string;
          _after?: Json;
          _before?: Json;
          _clinic_id?: string;
          _ip?: string;
          _patient_id?: string;
          _reason?: string;
          _resource_id?: string;
          _resource_type?: string;
          _user_agent?: string;
        };
        Returns: string;
      };
      match_medical_chunks: {
        Args: {
          match_count?: number;
          match_threshold?: number;
          query_embedding: string;
        };
        Returns: {
          citation: string;
          content: string;
          id: string;
          similarity: number;
          source_id: string;
        }[];
      };
      notify_user: {
        Args: {
          _body: string;
          _kind: string;
          _link: string;
          _title: string;
          _user_id: string;
        };
        Returns: undefined;
      };
      realtime_topic_clinic_id: { Args: never; Returns: string };
      realtime_topic_conversation_id: { Args: never; Returns: string };
      recompute_inventory_quantity: {
        Args: { _inv: string };
        Returns: undefined;
      };
      refresh_trending_posts: { Args: never; Returns: undefined };
      scan_inventory_expiry: { Args: never; Returns: number };
      send_live_gift: {
        Args: { _gift_code: string; _qty: number; _stream_id: string };
        Returns: Json;
      };
      show_limit: { Args: never; Returns: number };
      show_trgm: { Args: { "": string }; Returns: string[] };
      verify_prescription_by_token: {
        Args: { _token: string };
        Returns: {
          doctor_name: string;
          dosage: string;
          duration: string;
          frequency: string;
          is_valid: boolean;
          medication: string;
          notes: string;
          patient_initials: string;
          prescription_id: string;
          revoked_at: string;
          revoked_reason: string;
          signed_at: string;
        }[];
      };
    };
    Enums: {
      account_status_t: "trialing" | "active" | "frozen" | "pending_deletion";
      accounting_export_format: "sage_pnm" | "ciel_ximport" | "fec" | "csv_generic" | "json";
      app_role:
        | "clinic_admin"
        | "doctor"
        | "assistant"
        | "patient"
        | "lab_technician"
        | "supplier"
        | "platform_admin"
        | "lab_biologist"
        | "nurse"
        | "pharmacist";
      blog_reaction_kind: "like" | "love" | "haha" | "wow" | "sad" | "angry";
      clinic_member_role: "super_admin" | "admin" | "manager" | "staff";
      clinic_resource_kind: "room" | "equipment";
      group_invite_status: "pending" | "accepted" | "declined" | "cancelled";
      group_membership_status: "pending" | "active" | "banned";
      group_post_status: "approved" | "pending" | "rejected";
      group_privacy: "public" | "private" | "secret";
      group_role: "admin" | "moderator" | "member";
      promo_discount_type: "percent" | "fixed";
      promo_order_kind: "supplier" | "storefront";
      promo_scope: "global" | "supplier" | "storefront" | "product";
      staff_clock_source: "web" | "kiosk" | "manual";
      staff_leave_kind: "vacation" | "sick" | "unpaid" | "other";
      staff_leave_status: "pending" | "approved" | "rejected" | "cancelled";
      storefront_event_type:
        "view" | "product_view" | "add_to_cart" | "checkout_start" | "purchase";
      storefront_experiment_status: "draft" | "running" | "paused" | "ended";
      storefront_kind: "product" | "service";
      storefront_order_status:
        "pending" | "confirmed" | "paid" | "fulfilled" | "cancelled" | "refunded";
      storefront_payment_method:
        | "on_site"
        | "bank_transfer"
        | "stripe"
        | "chargily"
        | "satim_cib"
        | "edahabia"
        | "baridimob";
      storefront_status: "draft" | "published" | "archived" | "suspended";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      account_status_t: ["trialing", "active", "frozen", "pending_deletion"],
      accounting_export_format: ["sage_pnm", "ciel_ximport", "fec", "csv_generic", "json"],
      app_role: [
        "clinic_admin",
        "doctor",
        "assistant",
        "patient",
        "lab_technician",
        "supplier",
        "platform_admin",
        "lab_biologist",
        "nurse",
        "pharmacist",
      ],
      blog_reaction_kind: ["like", "love", "haha", "wow", "sad", "angry"],
      clinic_member_role: ["super_admin", "admin", "manager", "staff"],
      clinic_resource_kind: ["room", "equipment"],
      group_invite_status: ["pending", "accepted", "declined", "cancelled"],
      group_membership_status: ["pending", "active", "banned"],
      group_post_status: ["approved", "pending", "rejected"],
      group_privacy: ["public", "private", "secret"],
      group_role: ["admin", "moderator", "member"],
      promo_discount_type: ["percent", "fixed"],
      promo_order_kind: ["supplier", "storefront"],
      promo_scope: ["global", "supplier", "storefront", "product"],
      staff_clock_source: ["web", "kiosk", "manual"],
      staff_leave_kind: ["vacation", "sick", "unpaid", "other"],
      staff_leave_status: ["pending", "approved", "rejected", "cancelled"],
      storefront_event_type: ["view", "product_view", "add_to_cart", "checkout_start", "purchase"],
      storefront_experiment_status: ["draft", "running", "paused", "ended"],
      storefront_kind: ["product", "service"],
      storefront_order_status: [
        "pending",
        "confirmed",
        "paid",
        "fulfilled",
        "cancelled",
        "refunded",
      ],
      storefront_payment_method: [
        "on_site",
        "bank_transfer",
        "stripe",
        "chargily",
        "satim_cib",
        "edahabia",
        "baridimob",
      ],
      storefront_status: ["draft", "published", "archived", "suspended"],
    },
  },
} as const;

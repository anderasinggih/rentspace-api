# Entity Relationship Diagram (ERD) — RentalPlus

Dokumen ini mendokumentasikan arsitektur relational database MySQL **RentalPlus** secara menyeluruh: **38 tabel** dalam **6 domain modular**, **45 Foreign Key**, aturan **Referential Integrity (`ON DELETE` / `ON UPDATE`)**, serta seluruh **Unique & Composite Indexes**.

> Sumber skema: [src/db/schema/index.ts](../src/db/schema/index.ts) (migrasi `0000` s/d `0014_fearless_scarlet_witch.sql`).

---

## 1. Ringkasan 6 Domain Tabel

| Domain | File Skema | Jumlah Tabel | Daftar Tabel |
| --- | --- | :---: | --- |
| **System & Access Control (RBAC)** | `src/db/schema/system.ts` | 5 | `roles`, `role_permissions`, `admin_users`, `app_settings`, `activity_logs` |
| **Inventory & Cabang** | `src/db/schema/inventory.ts` | 7 | `branches`, `branch_locations`, `unit_categories`, `unit_models`, `unit_pricing_tiers`, `units`, `unit_maintenances` |
| **CRM & Promo** | `src/db/schema/crm.ts` | 6 | `crm_statuses`, `crm_levels`, `rental_purposes`, `customers`, `promos`, `promo_scopes` |
| **Orders, Payment & Agreement** | `src/db/schema/orders.ts` | 9 | `order_statuses`, `payment_methods`, `orders`, `order_items`, `order_histories`, `promo_usages`, `payments`, `order_inspections`, `order_agreements` |
| **Keuangan (Finance)** | `src/db/schema/finance.ts` | 2 | `financial_categories`, `financial_transactions` |
| **WhatsApp & Gemini AI** | `src/db/schema/messaging.ts` | 9 | `wa_conversations`, `wa_messages`, `wa_labels`, `wa_conversation_labels`, `wa_quick_replies`, `wa_scheduled_reminders`, `ai_knowledge_docs`, `ai_api_keys`, `ai_logs` |
| **Total** | **6 modul skema** | **38** | **45 Foreign Keys** |

---

## 2. Full System ERD (Overview Relasi Lintas Domain)

```mermaid
erDiagram
    roles ||--o{ role_permissions : "has permissions (CASCADE)"
    roles ||--o{ admin_users : "assigned to (RESTRICT)"
    branches ||--o{ admin_users : "default branch (SET NULL)"
    admin_users ||--o{ activity_logs : "performs (SET NULL)"

    branches ||--|| branch_locations : "has 1-to-1 location (CASCADE)"
    branches ||--o{ units : "owns stock (RESTRICT)"
    branches ||--o{ unit_pricing_tiers : "branch pricing (CASCADE)"
    unit_categories ||--o{ unit_models : "classifies (RESTRICT)"
    unit_models ||--o{ unit_pricing_tiers : "has pricing (CASCADE)"
    unit_models ||--o{ units : "instantiates (RESTRICT)"
    units ||--o{ unit_maintenances : "scheduled maintenance (CASCADE)"

    crm_statuses ||--o{ customers : "categorizes (RESTRICT)"
    rental_purposes ||--o{ customers : "primary purpose (SET NULL)"
    promos ||--o{ promo_scopes : "scoped by (CASCADE)"
    branches ||--o{ promo_scopes : "branch scope (CASCADE)"
    unit_models ||--o{ promo_scopes : "model scope (CASCADE)"

    customers ||--o{ orders : "places (RESTRICT)"
    branches ||--o{ orders : "serves (RESTRICT)"
    order_statuses ||--o{ orders : "tracks state (RESTRICT)"
    promos ||--o{ orders : "discounts (RESTRICT)"
    rental_purposes ||--o{ orders : "purpose tag (SET NULL)"

    orders ||--o{ order_items : "contains (CASCADE)"
    units ||--o{ order_items : "booked unit (RESTRICT)"
    unit_pricing_tiers ||--o{ order_items : "pricing ref (SET NULL)"
    orders ||--o{ order_histories : "audit trail (CASCADE)"
    orders ||--o{ order_inspections : "handover/return check (CASCADE)"
    orders ||--o| order_agreements : "signed MoU PDF 1-to-1 (CASCADE)"
    orders ||--o{ payments : "receives (CASCADE)"
    payment_methods ||--o{ payments : "paid via (RESTRICT)"
    orders ||--o{ promo_usages : "uses promo (CASCADE)"
    promos ||--o{ promo_usages : "redeemed in (RESTRICT)"
    customers ||--o{ promo_usages : "redeemed by (CASCADE)"

    branches ||--o{ financial_transactions : "ledger branch (RESTRICT)"
    financial_categories ||--o{ financial_transactions : "ledger category (RESTRICT)"
    orders ||--o{ financial_transactions : "linked order (SET NULL)"
    payments ||--o{ financial_transactions : "linked payment (SET NULL)"

    customers ||--o{ wa_conversations : "chats via WA (SET NULL)"
    wa_conversations ||--o{ wa_messages : "contains messages (CASCADE)"
    wa_messages ||--o{ wa_messages : "reply_to self-FK (SET NULL)"
    wa_conversations ||--o{ wa_conversation_labels : "tagged (CASCADE)"
    wa_labels ||--o{ wa_conversation_labels : "applied to (CASCADE)"
    orders ||--o{ wa_scheduled_reminders : "schedules (CASCADE)"
    wa_conversations ||--o{ wa_scheduled_reminders : "targets chat (SET NULL)"
    wa_conversations ||--o{ ai_logs : "context chat (SET NULL)"
    ai_api_keys ||--o{ ai_logs : "used key (SET NULL)"
```

---

## 3. Detail ERD per Domain (Kolom, Tipe Data, PK/UK/FK)

### 3.1 Domain System, RBAC & Audit Activity

```mermaid
erDiagram
    roles {
        int id PK
        varchar_48 code UK
        varchar_100 name
        text description
        boolean is_system
        datetime created_at
        datetime updated_at
    }

    role_permissions {
        int id PK
        int role_id FK
        varchar_80 permission_key
    }

    admin_users {
        int id PK
        varchar_64 username UK
        varchar_120 display_name
        varchar_255 password_hash
        int role_id FK
        boolean is_active
        enum chat_font_size
        enum theme_preference
        enum default_dashboard_timeframe
        int default_branch_id FK
        varchar_40 default_landing_path
        enum table_density
        datetime created_at
        datetime updated_at
    }

    activity_logs {
        int id PK
        enum actor_type
        int actor_user_id FK
        varchar_120 actor_name
        varchar_48 module
        varchar_80 action
        varchar_60 entity_type
        varchar_80 entity_id
        varchar_180 entity_label
        varchar_240 entity_href
        varchar_255 summary
        longtext changes_json
        datetime created_at
    }

    app_settings {
        int id PK
        varchar_120 setting_key UK
        varchar_60 setting_group
        varchar_160 label
        text value
        enum value_type
        boolean is_encrypted
        datetime updated_at
    }

    roles ||--o{ role_permissions : "role_id"
    roles ||--o{ admin_users : "role_id"
    admin_users ||--o{ activity_logs : "actor_user_id"
```

---

### 3.2 Domain Inventory, Cabang & Maintenance

```mermaid
erDiagram
    branches {
        int id PK
        varchar_32 code UK
        varchar_120 name
        varchar_24 phone
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    branch_locations {
        int id PK
        int branch_id FK,UK
        text address
        varchar_100 city
        text maps_url
        decimal_10_7 latitude
        decimal_10_7 longitude
        text operating_hours_json
        text pickup_notes
        datetime updated_at
    }

    unit_categories {
        int id PK
        varchar_100 name
        varchar_100 slug UK
        int sort_order
        datetime created_at
    }

    unit_models {
        int id PK
        int category_id FK
        varchar_80 brand
        varchar_140 name
        varchar_40 storage_spec
        varchar_60 color_default
        text photo_url
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    unit_pricing_tiers {
        int id PK
        int unit_model_id FK
        int branch_id FK
        varchar_80 label
        int duration_hours
        int price
        boolean is_active
        datetime created_at
    }

    units {
        int id PK
        int branch_id FK
        int unit_model_id FK
        varchar_64 unit_code UK
        varchar_64 imei UK
        varchar_80 serial_number
        varchar_60 color
        int battery_health
        text condition_notes
        enum operational_status
        datetime created_at
        datetime updated_at
    }

    unit_maintenances {
        int id PK
        int unit_id FK
        varchar_160 title
        text notes
        datetime start_at
        datetime end_at
        boolean is_resolved
        datetime created_at
    }

    branches ||--|| branch_locations : "branch_id (1:1)"
    branches ||--o{ units : "branch_id"
    branches ||--o{ unit_pricing_tiers : "branch_id (nullable)"
    unit_categories ||--o{ unit_models : "category_id"
    unit_models ||--o{ unit_pricing_tiers : "unit_model_id"
    unit_models ||--o{ units : "unit_model_id"
    units ||--o{ unit_maintenances : "unit_id"
```

---

### 3.3 Domain CRM, Personalisasi & Promo

```mermaid
erDiagram
    crm_statuses {
        int id PK
        varchar_40 code UK
        varchar_80 label
        varchar_24 color_tone
        boolean blocks_booking
        boolean is_default
        int sort_order
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    crm_levels {
        int id PK
        int level_number UK
        varchar_80 name
        int min_spent
        int max_spent
        boolean is_active
        datetime updated_at
    }

    rental_purposes {
        int id PK
        varchar_40 code UK
        varchar_80 label
        varchar_24 color_tone
        text ai_hint
        int sort_order
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    customers {
        int id PK
        varchar_160 full_name_ktp
        text address
        varchar_160 email
        varchar_20 phone UK
        text notes
        varchar_40 status FK
        varchar_40 primary_purpose_code FK
        varchar_40 preferred_communication_style
        varchar_140 preferred_model_hint
        text personalization_summary
        text marketing_angle
        datetime last_personalized_at
        datetime created_at
        datetime updated_at
    }

    promos {
        int id PK
        varchar_64 code UK
        varchar_140 name
        enum discount_type
        int discount_value
        int min_order_amount
        int min_duration_hours
        int max_discount_amount
        int usage_limit
        int usage_count
        datetime starts_at
        datetime ends_at
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    promo_scopes {
        int id PK
        int promo_id FK
        int branch_id FK
        int unit_model_id FK
    }

    crm_statuses ||--o{ customers : "status -> code"
    rental_purposes ||--o{ customers : "primary_purpose_code -> code"
    promos ||--o{ promo_scopes : "promo_id"
```

---

### 3.4 Domain Transaksi, Pembayaran, Inspeksi, Surat Perjanjian & Keuangan

```mermaid
erDiagram
    order_statuses {
        int id PK
        varchar_40 code UK
        varchar_80 label
        int sort_order
        boolean is_final
        boolean blocks_schedule
        datetime created_at
    }

    payment_methods {
        int id PK
        varchar_40 code UK
        varchar_100 name
        text account_info
        boolean is_active
        int sort_order
    }

    orders {
        int id PK
        varchar_40 booking_code UK
        int customer_id FK
        int branch_id FK
        int status_id FK
        int promo_id FK
        varchar_40 rental_purpose_code FK
        varchar_200 rental_purpose_detail
        enum source
        datetime start_at
        datetime end_at
        int subtotal_amount
        int discount_amount
        int penalty_amount
        int extra_fee_amount
        int total_amount
        int paid_amount
        text notes
        datetime handed_over_at
        datetime returned_at
        datetime invoice_due_at
        datetime invoice_sent_at
        datetime created_at
        datetime updated_at
    }

    order_items {
        int id PK
        int order_id FK
        int unit_id FK
        int pricing_tier_id FK
        int unit_price
        int quantity_hours
        int subtotal
        datetime created_at
    }

    order_histories {
        int id PK
        int order_id FK
        enum actor_type
        varchar_120 actor_name
        varchar_80 action
        text diff_json
        datetime created_at
    }

    order_inspections {
        int id PK
        int order_id FK
        enum phase
        int battery_health
        text accessories_json
        text physical_notes
        text photo_urls_json
        boolean sent_to_whatsapp
        varchar_120 actor_name
        datetime created_at
    }

    order_agreements {
        int id PK
        int order_id FK,UK
        varchar_64 document_number UK
        varchar_160 signer_name
        varchar_255 signature_file_name
        varchar_255 pdf_file_name
        longtext clauses_snapshot
        varchar_64 verification_hash
        varchar_64 signer_ip
        varchar_255 signer_user_agent
        datetime signed_at
        datetime wa_sent_at
        text wa_send_error
        datetime created_at
    }

    payments {
        int id PK
        int order_id FK
        int payment_method_id FK
        enum payment_type
        int amount
        varchar_120 reference_number
        varchar_32 proof_image_hash
        int fraud_risk_score
        text notes
        datetime paid_at
        datetime created_at
    }

    promo_usages {
        int id PK
        int promo_id FK
        int customer_id FK
        int order_id FK
        varchar_64 promo_code_snapshot
        varchar_140 promo_name_snapshot
        enum discount_type_snapshot
        int discount_value_snapshot
        int discount_amount
        datetime used_at
    }

    financial_categories {
        int id PK
        varchar_48 code UK
        varchar_120 name
        enum direction
        boolean is_system
        boolean is_active
    }

    financial_transactions {
        int id PK
        int branch_id FK
        int category_id FK
        int order_id FK
        int payment_id FK
        enum direction
        int amount
        text description
        datetime transaction_date
        datetime created_at
    }

    order_statuses ||--o{ orders : "status_id"
    orders ||--o{ order_items : "order_id"
    orders ||--o{ order_histories : "order_id"
    orders ||--o{ order_inspections : "order_id"
    orders ||--o| order_agreements : "order_id (1:1)"
    orders ||--o{ payments : "order_id"
    payment_methods ||--o{ payments : "payment_method_id"
    orders ||--o{ promo_usages : "order_id"
    financial_categories ||--o{ financial_transactions : "category_id"
    orders ||--o{ financial_transactions : "order_id (nullable)"
    payments ||--o{ financial_transactions : "payment_id (nullable)"
```

---

### 3.5 Domain WhatsApp Live Chat, Reminder & Gemini AI

```mermaid
erDiagram
    wa_conversations {
        int id PK
        int customer_id FK
        varchar_120 wa_jid UK
        varchar_24 phone
        varchar_160 display_name
        text avatar_url
        enum mode
        datetime human_takeover_until
        boolean is_pinned
        boolean is_marked_unread
        text admin_notes
        datetime last_message_at
        int unread_count
        datetime created_at
        datetime updated_at
    }

    wa_messages {
        int id PK
        int conversation_id FK
        varchar_160 external_id
        int reply_to_message_id FK
        enum direction
        enum sender_type
        enum message_type
        longtext body
        text media_url
        varchar_120 media_mime_type
        varchar_255 media_file_name
        boolean is_starred
        enum delivery_status
        text error_message
        datetime created_at
    }

    wa_labels {
        int id PK
        varchar_64 name UK
        varchar_64 slug UK
        varchar_24 color_tone
        datetime created_at
    }

    wa_conversation_labels {
        int id PK
        int conversation_id FK
        int label_id FK
        datetime created_at
    }

    wa_quick_replies {
        int id PK
        varchar_48 shortcut UK
        varchar_120 title
        text content
        datetime created_at
        datetime updated_at
    }

    wa_scheduled_reminders {
        int id PK
        int order_id FK
        int conversation_id FK
        enum reminder_type
        datetime scheduled_for
        enum status
        int attempts
        text last_error
        datetime sent_at
        datetime created_at
    }

    ai_knowledge_docs {
        int id PK
        varchar_120 slug UK
        varchar_180 title
        longtext content_md
        int version
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    ai_api_keys {
        int id PK
        int slot_order UK
        varchar_80 label
        text encrypted_key
        boolean is_active
        datetime cooldown_until
        text last_error
        datetime last_used_at
        int success_count
        int error_count
        datetime updated_at
    }

    ai_logs {
        int id PK
        int conversation_id FK
        int api_key_id FK
        varchar_120 model_name
        int prompt_tokens
        int completion_tokens
        int latency_ms
        enum status
        text error_message
        datetime created_at
    }

    wa_conversations ||--o{ wa_messages : "conversation_id"
    wa_messages ||--o{ wa_messages : "reply_to_message_id (self)"
    wa_conversations ||--o{ wa_conversation_labels : "conversation_id"
    wa_labels ||--o{ wa_conversation_labels : "label_id"
    wa_conversations ||--o{ wa_scheduled_reminders : "conversation_id"
    wa_conversations ||--o{ ai_logs : "conversation_id"
    ai_api_keys ||--o{ ai_logs : "api_key_id"
```

---

## 4. Daftar Lengkap 45 Foreign Keys & Kebijakan Integritas

### Kebijakan `ON DELETE RESTRICT` (Pelindung Data Master & Histori)
Data parent **tidak boleh dihapus** selama masih dirujuk oleh data transaksi/operasional. Seluruh endpoint delete memiliki **pre-check eksplisit** yang melaporkan jumlah relasi penghalang secara jelas (dan menyarankan nonaktifkan/pensiunkan data).

| Tabel Anak | Kolom FK | Tabel Induk | `ON DELETE` | `ON UPDATE` |
| --- | --- | --- | --- | --- |
| `admin_users` | `role_id` | `roles.id` | `RESTRICT` | `NO ACTION` |
| `customers` | `status` | `crm_statuses.code` | `RESTRICT` | `CASCADE` |
| `financial_transactions` | `branch_id` | `branches.id` | `RESTRICT` | `NO ACTION` |
| `financial_transactions` | `category_id` | `financial_categories.id` | `RESTRICT` | `NO ACTION` |
| `order_items` | `unit_id` | `units.id` | `RESTRICT` | `NO ACTION` |
| `orders` | `branch_id` | `branches.id` | `RESTRICT` | `NO ACTION` |
| `orders` | `customer_id` | `customers.id` | `RESTRICT` | `NO ACTION` |
| `orders` | `promo_id` | `promos.id` | `RESTRICT` | `NO ACTION` |
| `orders` | `status_id` | `order_statuses.id` | `RESTRICT` | `NO ACTION` |
| `payments` | `payment_method_id` | `payment_methods.id` | `RESTRICT` | `NO ACTION` |
| `promo_usages` | `promo_id` | `promos.id` | `RESTRICT` | `NO ACTION` |
| `unit_models` | `category_id` | `unit_categories.id` | `RESTRICT` | `NO ACTION` |
| `units` | `branch_id` | `branches.id` | `RESTRICT` | `NO ACTION` |
| `units` | `unit_model_id` | `unit_models.id` | `RESTRICT` | `NO ACTION` |

### Kebijakan `ON DELETE CASCADE` (Komposisi & Tabel Join)
Data anak otomatis ikut terhapus jika parent dihapus.

| Tabel Anak | Kolom FK | Tabel Induk | `ON DELETE` |
| --- | --- | --- | --- |
| `branch_locations` | `branch_id` | `branches.id` | `CASCADE` |
| `order_agreements` | `order_id` | `orders.id` | `CASCADE` |
| `order_histories` | `order_id` | `orders.id` | `CASCADE` |
| `order_inspections` | `order_id` | `orders.id` | `CASCADE` |
| `order_items` | `order_id` | `orders.id` | `CASCADE` |
| `payments` | `order_id` | `orders.id` | `CASCADE` |
| `promo_scopes` | `branch_id` | `branches.id` | `CASCADE` |
| `promo_scopes` | `promo_id` | `promos.id` | `CASCADE` |
| `promo_scopes` | `unit_model_id` | `unit_models.id` | `CASCADE` |
| `promo_usages` | `customer_id` | `customers.id` | `CASCADE` |
| `promo_usages` | `order_id` | `orders.id` | `CASCADE` |
| `role_permissions` | `role_id` | `roles.id` | `CASCADE` |
| `unit_maintenances` | `unit_id` | `units.id` | `CASCADE` |
| `unit_pricing_tiers` | `branch_id` | `branches.id` | `CASCADE` |
| `unit_pricing_tiers` | `unit_model_id` | `unit_models.id` | `CASCADE` |
| `wa_conversation_labels` | `conversation_id` | `wa_conversations.id` | `CASCADE` |
| `wa_conversation_labels` | `label_id` | `wa_labels.id` | `CASCADE` |
| `wa_messages` | `conversation_id` | `wa_conversations.id` | `CASCADE` |
| `wa_scheduled_reminders` | `order_id` | `orders.id` | `CASCADE` |

### Kebijakan `ON DELETE SET NULL` (Referensi Opsional / Audit & Log)
Referensi dikosongkan (`NULL`) agar histori log/pembukuan tetap utuh meski data opsional dihapus.

| Tabel Anak | Kolom FK | Tabel Induk | `ON DELETE` | `ON UPDATE` |
| --- | --- | --- | --- | --- |
| `activity_logs` | `actor_user_id` | `admin_users.id` | `SET NULL` | `NO ACTION` |
| `admin_users` | `default_branch_id` | `branches.id` | `SET NULL` | `NO ACTION` |
| `ai_logs` | `api_key_id` | `ai_api_keys.id` | `SET NULL` | `NO ACTION` |
| `ai_logs` | `conversation_id` | `wa_conversations.id` | `SET NULL` | `NO ACTION` |
| `customers` | `primary_purpose_code` | `rental_purposes.code` | `SET NULL` | `CASCADE` |
| `financial_transactions` | `order_id` | `orders.id` | `SET NULL` | `NO ACTION` |
| `financial_transactions` | `payment_id` | `payments.id` | `SET NULL` | `NO ACTION` |
| `order_items` | `pricing_tier_id` | `unit_pricing_tiers.id` | `SET NULL` | `NO ACTION` |
| `orders` | `rental_purpose_code` | `rental_purposes.code` | `SET NULL` | `CASCADE` |
| `wa_conversations` | `customer_id` | `customers.id` | `SET NULL` | `NO ACTION` |
| `wa_messages` | `reply_to_message_id` | `wa_messages.id` | `SET NULL` | `NO ACTION` |
| `wa_scheduled_reminders` | `conversation_id` | `wa_conversations.id` | `SET NULL` | `NO ACTION` |

---

## 5. Composite & Performance Indexes

Selain seluruh Primary Key, Unique Constraint, dan index FK otomatis MySQL, sistem memakai index berikut untuk mempercepat query panas:

| Tabel | Nama Index | Tipe | Kolom | Kegunaan Utama |
| --- | --- | --- | --- | --- |
| `orders` | `orders_branch_schedule_idx` | INDEX | `(branch_id, start_at, end_at)` | Cek bentrok jadwal & timeline `/monitoring` per cabang |
| `orders` | `orders_status_start_idx` | INDEX | `(status_id, start_at)` | Filter status & countdown pengambilan/pengembalian |
| `orders` | `orders_customer_created_idx` | INDEX | `(customer_id, created_at)` | Riwayat sewa pada profil CRM & konteks AI |
| `payments` | `payments_proof_hash_idx` | INDEX | `(proof_image_hash)` | Deteksi duplikasi bukti transfer (anti-fraud dHash) |
| `financial_transactions` | `fin_tx_branch_date_idx` | INDEX | `(branch_id, transaction_date)` | Laporan keuangan & grafik dashboard per cabang |
| `financial_transactions` | `fin_tx_dir_date_idx` | INDEX | `(direction, transaction_date)` | Agregasi pemasukan vs pengeluaran |
| `unit_maintenances` | `unit_maint_unit_window_idx` | INDEX | `(unit_id, is_resolved, start_at, end_at)` | Cek ketersediaan unit real-time terhadap jadwal servis |
| `wa_conversations` | `wa_conversations_phone_idx` | INDEX | `(phone)` | Lookup percakapan via nomor HP & clean URL `/chat/[contact]` |
| `wa_messages` | `wa_messages_conv_ext_unique` | UNIQUE | `(conversation_id, external_id)` | Deduplikasi pesan webhook & WhatsApp Full History Sync |
| `wa_messages` | `wa_messages_conv_created_idx` | INDEX | `(conversation_id, created_at)` | Urutan kronologis thread chat & ambil konteks AI |
| `wa_conversation_labels` | `wa_conv_label_unique` | UNIQUE | `(conversation_id, label_id)` | Cegah duplikasi label pada satu percakapan |
| `wa_scheduled_reminders` | `wa_reminders_status_sched_idx` | INDEX | `(status, scheduled_for)` | Query cron job reminder setiap menit |
| `ai_logs` | `ai_logs_created_idx` | INDEX | `(created_at)` | Audit & grafik latency/failover Gemini AI |
| `role_permissions` | `role_permission_unique` | UNIQUE | `(role_id, permission_key)` | Cegah duplikasi permission per role |
| `activity_logs` | `activity_logs_created_idx` | INDEX | `(created_at)` | Feed aktivitas terbaru `/activity` |
| `activity_logs` | `activity_logs_module_created_idx` | INDEX | `(module, created_at)` | Filter aktivitas per modul |
| `activity_logs` | `activity_logs_actor_created_idx` | INDEX | `(actor_type, created_at)` | Filter aktivitas per tipe aktor (`admin`/`ai`/`system`) |

---

## 6. Tabel Master Mandiri (Tanpa FK Keluar)

4 tabel berikut sengaja berdiri sendiri sebagai master konfigurasi/referensi global:
1. `app_settings` — seluruh konfigurasi dinamis aplikasi (branding, denda, DP minimal, model AI, jam pengingat, nama/jabatan Pihak Pertama, klausul perjanjian).
2. `crm_levels` — aturan rentang total belanja untuk peringkat level penyewa (`Lv. 1` s/d `Lv. 100`).
3. `ai_knowledge_docs` — dokumen pengetahuan & SOP Markdown (`.md`) untuk Gemini AI.
4. `wa_quick_replies` — template balasan cepat (`/shortcut`) di Live Chat WA.

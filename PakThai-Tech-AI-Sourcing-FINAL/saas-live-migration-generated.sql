CREATE TABLE IF NOT EXISTS saas_tenants (
      id TEXT PRIMARY KEY, display_name TEXT NOT NULL,
      tenant_type TEXT NOT NULL CHECK(tenant_type IN ('owner_internal','customer')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','deleting','deleted')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS saas_users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE, password_hash TEXT NOT NULL,
      email_verified_at TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','locked','deleted')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_login_at TEXT
    );
CREATE TABLE IF NOT EXISTS saas_memberships (
      tenant_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('owner','admin','editor','viewer')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(tenant_id,user_id),
      FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id), FOREIGN KEY(user_id) REFERENCES saas_users(id)
    );
CREATE TABLE IF NOT EXISTS saas_plan_catalog (
      plan_key TEXT PRIMARY KEY, display_name TEXT NOT NULL, plan_type TEXT NOT NULL CHECK(plan_type IN ('internal','public')),
      price_minor INTEGER NOT NULL DEFAULT 0 CHECK(price_minor>=0), currency TEXT NOT NULL DEFAULT 'PKR',
      interval_unit TEXT CHECK(interval_unit IN ('month','year') OR interval_unit IS NULL),
      limits_json TEXT NOT NULL, features_json TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS saas_subscriptions (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL UNIQUE, plan_key TEXT NOT NULL,
      provider TEXT, provider_customer_id TEXT, provider_subscription_id TEXT UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('internal','trialing','active','past_due','cancelled','expired','incomplete')),
      current_period_start TEXT, current_period_end TEXT, cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id), FOREIGN KEY(plan_key) REFERENCES saas_plan_catalog(plan_key)
    );
CREATE TABLE IF NOT EXISTS saas_usage_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id TEXT NOT NULL, metric_key TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity>0), period_key TEXT NOT NULL, idempotency_key TEXT NOT NULL,
      metadata_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(tenant_id,metric_key,period_key,idempotency_key), FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id)
    );
CREATE TABLE IF NOT EXISTS saas_payment_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, provider TEXT NOT NULL, provider_event_id TEXT NOT NULL,
      tenant_id TEXT, event_type TEXT NOT NULL, verified_at TEXT NOT NULL, processed_at TEXT,
      processing_status TEXT NOT NULL DEFAULT 'received' CHECK(processing_status IN ('received','processed','ignored','failed')),
      payload_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(provider,provider_event_id), FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id)
    );
CREATE TABLE IF NOT EXISTS saas_platform_connections (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL,
      platform TEXT NOT NULL CHECK(platform IN ('facebook','instagram','tiktok','youtube','threads','google_business','linkedin','pinterest','bluesky','mastodon','telegram','reddit','x')),
      external_account_id TEXT NOT NULL, external_account_label TEXT, token_ciphertext TEXT NOT NULL,
      token_key_version INTEGER NOT NULL DEFAULT 1, granted_scopes TEXT NOT NULL DEFAULT '',
      token_expires_at TEXT, connection_status TEXT NOT NULL DEFAULT 'connected'
        CHECK(connection_status IN ('connected','expired','revoked','needs_review','error')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(tenant_id,platform,external_account_id), FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id)
    );
CREATE TABLE IF NOT EXISTS saas_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id TEXT, actor_user_id TEXT,
      action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT,
      outcome TEXT NOT NULL CHECK(outcome IN ('success','denied','failure')),
      metadata_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id), FOREIGN KEY(actor_user_id) REFERENCES saas_users(id)
    );
CREATE TABLE IF NOT EXISTS saas_email_tokens (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, purpose TEXT NOT NULL CHECK(purpose IN ('verify_email','password_reset')),
      expires_at INTEGER NOT NULL, used_at INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES saas_users(id)
    );
CREATE TABLE IF NOT EXISTS saas_auth_rate_limits (
      rate_key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
    );
CREATE TABLE IF NOT EXISTS saas_oauth_states (
      state_hash TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, platform TEXT NOT NULL, redirect_uri TEXT NOT NULL,
      pkce_verifier_ciphertext TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id)
    );
CREATE TABLE IF NOT EXISTS saas_social_posts (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, platform TEXT NOT NULL,
      content TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','scheduled','queued','published','failed','cancelled')),
      scheduled_at TEXT, published_at TEXT, provider_post_id TEXT, error_code TEXT,
      created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(tenant_id) REFERENCES saas_tenants(id), FOREIGN KEY(created_by) REFERENCES saas_users(id)
    );
CREATE INDEX IF NOT EXISTS idx_saas_memberships_user ON saas_memberships(user_id,status);
CREATE INDEX IF NOT EXISTS idx_saas_usage_period ON saas_usage_ledger(tenant_id,metric_key,period_key);
CREATE INDEX IF NOT EXISTS idx_saas_connections_tenant ON saas_platform_connections(tenant_id,platform,connection_status);
CREATE INDEX IF NOT EXISTS idx_saas_posts_tenant_date ON saas_social_posts(tenant_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_saas_tokens_expiry ON saas_email_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_saas_oauth_expiry ON saas_oauth_states(expires_at);
INSERT INTO saas_plan_catalog(plan_key,display_name,plan_type,price_minor,currency,interval_unit,limits_json,features_json,active)
      VALUES('owner_internal','PakThai Tech Internal','internal',0,'PKR',NULL,'{"accounts":999999,"posts":999999,"drafts":999999,"users":1,"workspaces":1,"scheduled_days":365}','{"checkout":false,"analytics_days":365,"bulk_upload":true,"team_roles":true,"client_workspaces":false,"ai_credits":0,"sponsored_placements":false,"ad_free":true}',1) ON CONFLICT(plan_key) DO NOTHING;
INSERT INTO saas_plan_catalog(plan_key,display_name,plan_type,price_minor,currency,interval_unit,limits_json,features_json,active)
      VALUES('free','Free','public',0,'PKR','month','{"accounts":5,"posts":60,"drafts":30,"users":1,"workspaces":1,"scheduled_days":30,"daily_posts":5,"media_storage_mb":500}','{"checkout":false,"analytics_days":7,"bulk_upload":false,"team_roles":false,"client_workspaces":false,"ai_credits":0,"sponsored_placements":true,"ad_free":false}',1) ON CONFLICT(plan_key) DO NOTHING;
INSERT INTO saas_plan_catalog(plan_key,display_name,plan_type,price_minor,currency,interval_unit,limits_json,features_json,active)
      VALUES('starter','Starter','public',99900,'PKR','month','{"accounts":10,"posts":300,"drafts":200,"users":2,"workspaces":2,"scheduled_days":90,"daily_posts":30,"media_storage_mb":5000}','{"checkout":true,"analytics_days":30,"bulk_upload":true,"team_roles":true,"client_workspaces":false,"ai_credits":100,"sponsored_placements":false,"ad_free":true}',1) ON CONFLICT(plan_key) DO NOTHING;
INSERT INTO saas_plan_catalog(plan_key,display_name,plan_type,price_minor,currency,interval_unit,limits_json,features_json,active)
      VALUES('growth','Growth','public',249900,'PKR','month','{"accounts":25,"posts":1000,"drafts":1000,"users":5,"workspaces":5,"scheduled_days":180,"daily_posts":100,"media_storage_mb":25000}','{"checkout":true,"analytics_days":90,"bulk_upload":true,"team_roles":true,"client_workspaces":true,"ai_credits":500,"sponsored_placements":false,"ad_free":true}',1) ON CONFLICT(plan_key) DO NOTHING;
INSERT INTO saas_plan_catalog(plan_key,display_name,plan_type,price_minor,currency,interval_unit,limits_json,features_json,active)
      VALUES('agency','Agency','public',699900,'PKR','month','{"accounts":100,"posts":5000,"drafts":5000,"users":10,"workspaces":20,"scheduled_days":365,"daily_posts":250,"media_storage_mb":100000}','{"checkout":true,"analytics_days":365,"bulk_upload":true,"team_roles":true,"client_workspaces":true,"ai_credits":2000,"sponsored_placements":false,"ad_free":true}',1) ON CONFLICT(plan_key) DO NOTHING;

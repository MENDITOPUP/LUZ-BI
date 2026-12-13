CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
 id text PRIMARY KEY,
 name text, email text UNIQUE, password_hash text, "emailVerified" timestamptz, image text,
 role text NOT NULL DEFAULT 'customer',
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash text;
CREATE TABLE IF NOT EXISTS accounts (
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 type text NOT NULL, provider text NOT NULL, provider_account_id text NOT NULL,
 refresh_token text, access_token text, expires_at bigint, token_type text,
 scope text, id_token text, session_state text,
 PRIMARY KEY(provider, provider_account_id)
);
CREATE TABLE IF NOT EXISTS sessions (
 session_token text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS verification_token (
 identifier text NOT NULL, token text NOT NULL, expires timestamptz NOT NULL,
 PRIMARY KEY(identifier, token)
);
CREATE TABLE IF NOT EXISTS products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slug text UNIQUE NOT NULL, name text NOT NULL, description text DEFAULT '',
 category text NOT NULL DEFAULT 'Recharge', price_htg integer NOT NULL CHECK(price_htg >= 0),
 image_url text, active boolean NOT NULL DEFAULT true,
 digital_delivery text NOT NULL DEFAULT 'manual',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text REFERENCES users(id),
 customer_email text NOT NULL,
 total_htg integer NOT NULL CHECK(total_htg > 0),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','failed','cancelled','fulfilled')),
 payment_reference text UNIQUE,
 payment_method text,
 created_at timestamptz NOT NULL DEFAULT now(),
 paid_at timestamptz
);
CREATE TABLE IF NOT EXISTS order_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 product_id uuid REFERENCES products(id),
 product_name text NOT NULL,
 quantity integer NOT NULL CHECK(quantity > 0),
 unit_price_htg integer NOT NULL CHECK(unit_price_htg >= 0)
);
CREATE TABLE IF NOT EXISTS wallet_ledger (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL REFERENCES users(id),
 order_id uuid REFERENCES orders(id),
 amount_htg integer NOT NULL,
 kind text NOT NULL CHECK(kind IN ('credit','debit','refund','adjustment')),
 description text NOT NULL,
 idempotency_key text UNIQUE NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS webhook_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 delivery_id text UNIQUE NOT NULL,
 event_type text NOT NULL,
 payload jsonb NOT NULL,
 processed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS products_active_idx ON products(active, category);

CREATE INDEX IF NOT EXISTS sessions_user_expiry_idx ON sessions(user_id, expires);


-- Wallet funding transactions (all credits are posted only after provider verification).
CREATE TABLE IF NOT EXISTS wallet_topups (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 amount_htg integer NOT NULL CHECK(amount_htg >= 20),
 payment_reference text UNIQUE,
 payment_method text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','succeeded','failed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS wallet_topups_user_idx ON wallet_topups(user_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS wallet_ledger_idempotency_idx ON wallet_ledger(idempotency_key);

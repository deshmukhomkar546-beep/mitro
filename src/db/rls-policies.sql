-- mitro Row Level Security (RLS) Policies for PostgreSQL
-- Apply with the migration/admin role. App runtime role must NOT be superuser or BYPASSRLS.
-- Per-request transaction sets:
--   SET LOCAL app.current_user_id = '<users.id>';
--   SET LOCAL app.current_user_role = 'user' | 'admin';

-- Enable RLS on user-owned tables
ALTER TABLE addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

-- Public read-only catalog tables
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;

-- Helper expression for current user ID and admin check
-- current_setting('app.current_user_id', true)::int
-- current_setting('app.current_user_role', true) = 'admin'

DROP POLICY IF EXISTS categories_public_read ON categories;
CREATE POLICY categories_public_read ON categories FOR SELECT USING (true);
DROP POLICY IF EXISTS categories_admin_write ON categories;
CREATE POLICY categories_admin_write ON categories FOR ALL
  USING (current_setting('app.current_user_role', true) = 'admin')
  WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

DROP POLICY IF EXISTS products_public_read ON products;
CREATE POLICY products_public_read ON products FOR SELECT
  USING (is_active = true OR current_setting('app.current_user_role', true) = 'admin');
DROP POLICY IF EXISTS products_admin_write ON products;
CREATE POLICY products_admin_write ON products FOR ALL
  USING (current_setting('app.current_user_role', true) = 'admin')
  WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

DROP POLICY IF EXISTS addresses_owner_policy ON addresses;
CREATE POLICY addresses_owner_policy ON addresses FOR ALL
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::int
    OR current_setting('app.current_user_role', true) = 'admin'
  )
  WITH CHECK (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::int
    OR current_setting('app.current_user_role', true) = 'admin'
  );

DROP POLICY IF EXISTS cart_owner_policy ON cart_items;
CREATE POLICY cart_owner_policy ON cart_items FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::int)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::int);

DROP POLICY IF EXISTS wishlist_owner_policy ON wishlist_items;
CREATE POLICY wishlist_owner_policy ON wishlist_items FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::int)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::int);

DROP POLICY IF EXISTS orders_owner_read ON orders;
CREATE POLICY orders_owner_read ON orders FOR SELECT
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::int
    OR current_setting('app.current_user_role', true) = 'admin'
  );
DROP POLICY IF EXISTS orders_owner_insert ON orders;
CREATE POLICY orders_owner_insert ON orders FOR INSERT
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::int);
DROP POLICY IF EXISTS orders_admin_update ON orders;
CREATE POLICY orders_admin_update ON orders FOR UPDATE
  USING (current_setting('app.current_user_role', true) = 'admin')
  WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

DROP POLICY IF EXISTS order_items_inherit_order ON order_items;
CREATE POLICY order_items_inherit_order ON order_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_items.order_id
        AND (
          o.user_id = NULLIF(current_setting('app.current_user_id', true), '')::int
          OR current_setting('app.current_user_role', true) = 'admin'
        )
    )
  );

DROP POLICY IF EXISTS reviews_public_approved ON reviews;
CREATE POLICY reviews_public_approved ON reviews FOR SELECT
  USING (
    approved = true
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::int
    OR current_setting('app.current_user_role', true) = 'admin'
  );
DROP POLICY IF EXISTS reviews_owner_write ON reviews;
CREATE POLICY reviews_owner_write ON reviews FOR INSERT
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::int);

DROP POLICY IF EXISTS feedback_owner_admin ON feedback;
CREATE POLICY feedback_owner_admin ON feedback FOR SELECT
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::int
    OR current_setting('app.current_user_role', true) = 'admin'
  );
DROP POLICY IF EXISTS feedback_insert_any ON feedback;
CREATE POLICY feedback_insert_any ON feedback FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS sessions_owner_policy ON sessions;
CREATE POLICY sessions_owner_policy ON sessions FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::int)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::int);

DROP POLICY IF EXISTS coupons_admin_write ON coupons;
CREATE POLICY coupons_admin_write ON coupons FOR ALL
  USING (current_setting('app.current_user_role', true) = 'admin')
  WITH CHECK (current_setting('app.current_user_role', true) = 'admin');

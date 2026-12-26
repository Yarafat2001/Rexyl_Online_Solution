-- 0020_performance_indexes.sql
-- Composite & partial indexes for low-latency Admin console, sessions, audit trail,
-- and public/admin catalogue queries under concurrent read/write load.

-- Fast active staff & customer session lookups (hot path on every authenticated request)
CREATE INDEX IF NOT EXISTS idx_staff_sessions_active_hash
  ON staff_sessions (token_hash, expires_at)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_customer_sessions_active_hash
  ON customer_sessions (token_hash, expires_at)
  WHERE revoked_at IS NULL;

-- Fast working queue, dashboard aggregation, pipeline and owner-filtered brief lists
CREATE INDEX IF NOT EXISTS idx_briefs_active_queue
  ON briefs (stage, owner_id, sla_due_at, last_activity_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_briefs_active_company
  ON briefs (company_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- Fast overdue task counter (Admin layout sidebar badge).
-- `tasks` has no soft-delete column. `ix_tasks_assignee_open` (0005) already
-- indexes (assignee_id, due_at) for OPEN/IN_PROGRESS tasks, so no duplicate
-- index is needed here.

-- Fast unread notifications counter
CREATE INDEX IF NOT EXISTS idx_notifications_unread_staff
  ON notifications (staff_user_id, created_at DESC)
  WHERE read_at IS NULL;

-- Fast catalogue & security audit log queries
CREATE INDEX IF NOT EXISTS idx_audit_log_entity_created
  ON audit_log (entity_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_action_created
  ON audit_log (action, created_at DESC);

-- Catalogue composite & partial indexes for 3-level tree, storefront filtering & approvals
CREATE INDEX IF NOT EXISTS idx_catalogue_categories_active_tree
  ON catalogue_categories (parent_id, sort_order, name)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_catalogue_categories_visible
  ON catalogue_categories (is_visible, depth, sort_order)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_catalogue_products_public_grid
  ON catalogue_products (status, is_visible, category_id, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_catalogue_products_brand
  ON catalogue_products (brand_id, status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_catalogue_variants_product_stock
  ON catalogue_product_variants (product_id, stock_status);

CREATE INDEX IF NOT EXISTS idx_catalogue_requests_status_created
  ON catalogue_category_requests (status, created_at DESC);

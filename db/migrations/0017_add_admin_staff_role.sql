-- ============================================================================
-- Rexyl Sourcing Desk - 0017 Add ADMIN staff role
-- Two-role desk model: Super Admin (MD/CEO) and Admin.
-- Forward-only. Must be its own migration so the new enum label is committed
-- before 0018 references it to update existing rows.
-- ============================================================================

alter type staff_role add value if not exists 'ADMIN';

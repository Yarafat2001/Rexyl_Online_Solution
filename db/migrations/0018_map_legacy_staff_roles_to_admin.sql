-- ============================================================================
-- Rexyl Sourcing Desk - 0018 Map legacy staff roles to ADMIN
-- Retires LEAD / COORDINATOR / FINANCE / VIEWER as assignable roles. Existing
-- staff rows and open invitations keep working as Admin (operational access).
-- Super Admin (MD) rows are untouched. Finance operations are Super Admin only.
-- ============================================================================

update staff_users
set role = 'ADMIN'
where role in ('LEAD', 'COORDINATOR', 'FINANCE', 'VIEWER');

update staff_invitations
set role = 'ADMIN'
where role in ('LEAD', 'COORDINATOR', 'FINANCE', 'VIEWER');

alter table staff_users alter column role set default 'ADMIN';

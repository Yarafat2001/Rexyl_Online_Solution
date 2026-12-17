create type customer_status as enum ('PENDING_APPROVAL', 'APPROVED', 'REJECTED');

alter table customer_users
  add column if not exists status customer_status not null default 'APPROVED',
  add column if not exists approved_by_staff_id uuid references staff_users (id) on delete set null,
  add column if not exists approved_at timestamptz;

create index if not exists ix_customer_users_status on customer_users (status, created_at desc);

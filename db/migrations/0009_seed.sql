-- ============================================================================
-- Rexyl Sourcing Desk — 0009 · Reference data
-- Idempotent seed. Safe to re-run in development; production runs once.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Commercial pipeline (projection of the 16-stage brief state machine)
-- ---------------------------------------------------------------------------
insert into pipeline_stages (code, label, sort_order, probability, is_won, is_lost, is_pipeline_active, description)
values
  ('NEW',        'New',            10,  10, false, false, true,  'Draft, submitted or awaiting triage.'),
  ('QUALIFYING', 'Qualifying',     20,  30, false, false, true,  'Information being completed or reviewed.'),
  ('QUALIFIED',  'Qualified',      30,  50, false, false, true,  'Rexyl recorded PROCEED.'),
  ('SAMPLING',   'Sampling',       40,  65, false, false, true,  'Sample plan agreed and in progress.'),
  ('COSTING',    'Costing',        50,  80, false, false, true,  'Sample approved; commercial terms discussed.'),
  ('COMMITTED',  'Committed',      60,  90, false, false, true,  'Terms accepted; preparing production.'),
  ('PRODUCTION', 'In production',  70,  95, false, false, true,  'Production started at the partner factory.'),
  ('WON',        'Won / completed',80, 100, true,  false, true,  'Shipped with final QC and documents.'),
  ('LOST',       'Lost',           90,   0, false, true,  true,  'Declined, withdrawn or rejected.'),
  ('DORMANT',    'Dormant',       100,   0, false, false, false, 'Abandoned draft; eligible for reactivation.'),
  ('ARCHIVED',   'Archived',      110,   0, false, false, false, 'Retention elapsed; excluded from the board.')
on conflict (code) do nothing;

insert into brief_stage_map (brief_stage, commercial_code, notes)
values
  ('DRAFT',        'NEW',        'Draft exists but is not yet a pipeline opportunity.'),
  ('SUBMITTED',    'NEW',        'Awaiting automatic triage.'),
  ('TRIAGE',       'NEW',        'Automatic completeness and spam assessment.'),
  ('NEEDS_INFO',   'QUALIFYING', 'Waiting on buyer or owner input.'),
  ('UNDER_REVIEW', 'QUALIFYING', 'Complete brief being qualified.'),
  ('QUALIFIED',    'QUALIFIED',  'PROCEED recorded.'),
  ('SAMPLING',     'SAMPLING',   'Sample cycle active.'),
  ('COSTING',      'COSTING',    'Costing basis being agreed.'),
  ('COMMITTED',    'COMMITTED',  'Terms accepted.'),
  ('IN_PRODUCTION','PRODUCTION', 'Production running.'),
  ('COMPLETED',    'WON',        'Delivered and documented.'),
  ('DECLINED',     'LOST',       'Rexyl declined with a reason.'),
  ('WITHDRAWN',    'LOST',       'Buyer withdrew.'),
  ('SPAM_REJECTED','LOST',       'Rejected as spam.'),
  ('ABANDONED',    'DORMANT',    'No activity for 30 days.'),
  ('ARCHIVED',     'ARCHIVED',   'Retention elapsed.')
on conflict (brief_stage) do nothing;

-- ---------------------------------------------------------------------------
-- Decline / loss reasons
-- ---------------------------------------------------------------------------
insert into decline_reasons (code, label, category, sort_order)
values
  ('CAPABILITY_MISMATCH', 'Category or construction outside capability', 'CAPABILITY', 10),
  ('QUANTITY_TOO_LOW',    'Quantity below minimum viable run',          'QUANTITY',   20),
  ('QUANTITY_TOO_HIGH',   'Quantity beyond available capacity',         'QUANTITY',   30),
  ('MARKET_NOT_SERVED',   'Destination market not served',              'MARKET',     40),
  ('TIMELINE_INFEASIBLE', 'Requested timeline cannot be met',           'TIMING',     50),
  ('COMPLIANCE_GAP',      'Compliance or certification requirement not met', 'COMPLIANCE', 60),
  ('COMMERCIAL_DISAGREEMENT', 'Terms could not be agreed',              'COMMERCIAL', 70),
  ('BUYER_UNRESPONSIVE',  'Buyer stopped responding',                   'BUYER',      80),
  ('BUYER_WITHDREW',      'Buyer withdrew the requirement',             'BUYER',      90),
  ('SPAM',                'Automated or manual spam rejection',         'OTHER',     100),
  ('OTHER',               'Other (note required)',                      'OTHER',     110)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- Operating calendar and response targets (doc 03 §3, spec/domain/stages.ts)
-- Sun–Thu, 09:00–18:00 Dhaka. Holidays are maintained by the desk lead.
-- ---------------------------------------------------------------------------
insert into business_calendars (id, name, timezone, workdays, day_start, day_end)
values (
  '11111111-1111-4111-8111-111111111111',
  'Dhaka Business Hours',
  'Asia/Dhaka',
  '{0,1,2,3,4}'::smallint[],
  '09:00',
  '18:00'
)
on conflict (id) do nothing;

insert into sla_policies (stage, calendar_id, target_hours, warn_at_percent, version, is_active)
values
  ('SUBMITTED',    '11111111-1111-4111-8111-111111111111', 8,  80, 1, true),
  ('NEEDS_INFO',   '11111111-1111-4111-8111-111111111111', 8,  80, 1, true),
  ('UNDER_REVIEW', '11111111-1111-4111-8111-111111111111', 16, 80, 1, true)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Default tags used for segmentation and saved views.
-- ---------------------------------------------------------------------------
insert into tags (name, color, description)
values
  ('Knits',        'blue',   'Knitwear interest'),
  ('Woven',        'indigo', 'Woven interest'),
  ('Denim',        'cyan',   'Denim interest'),
  ('Sweaters',     'violet', 'Sweater interest'),
  ('Nordic',       'emerald','Nordic Europe market'),
  ('USA',          'amber',  'United States market'),
  ('Middle East',  'orange', 'Middle East market'),
  ('High value',   'rose',   'Account with significant forecast value'),
  ('Repeat buyer', 'teal',   'Has more than one qualified brief')
on conflict (lower(name)) do nothing;

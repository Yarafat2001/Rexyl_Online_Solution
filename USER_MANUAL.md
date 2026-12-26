# Rexyl Sourcing Desk — Simple User Manual

## 1. Open the app

Start at: **http://localhost:3000**

Main public pages:

- **Home** — overview and a hero gallery that shows four sourcing categories at a time and scrolls through every category automatically
- **Products** — all sourcing categories; open any category for its own detail page
- **How We Work** — our process
- **Materials** — imported materials
- **About** — about Rexyl
- **Start an Inquiry** — send a sourcing request without an account

Each product category also has its own page, for example `/capabilities/denim`. The page lists what the category covers, what Rexyl confirms before sampling, and what to include in a brief. Below those details is **Ask Rexyl**, a chat that answers from approved Rexyl knowledge and shows its sources. Use the suggestion chips or type a question. The chat box can be resized by dragging its bottom handle (or with the arrow keys when the handle is focused), and the expand button opens it to the full window height. The chat also has voice controls: click the microphone button next to the message box to dictate a question (in browsers that support speech recognition), and click **Say** on any assistant message to hear it read aloud — click **Stop** to finish. Prices, MOQs, lead times and factory capability are never quoted in chat — start a brief for those.

Use the **search box in the top bar** to find products. Start typing to see matching category suggestions, then press Enter to open the full results (or open a suggestion directly). Press **Ctrl+K** (or **⌘K**) as a shortcut to focus search; on smaller screens the search icon opens a search dialog. In the experiment header, **About** follows **Insights**.

Use the **round red up-arrow button** (bottom-right) to jump back to the top after scrolling.

---

## 2. For Buyers (Customers)

### Send a request (no account needed)

1. Click **Start an Inquiry** or open `/brief`.
2. Fill in the 4 short steps.
3. Tick the consent box and click **Submit sourcing brief**.
4. Save your **reference number** (looks like `RX-2026-001023`) and the **status link**.

You can check your brief anytime with the status link.

### Get portal access

New buyer accounts need approval from the Rexyl desk.

1. After submitting, wait for the approval email.
2. If you try to sign in too early, you will see:
   *"Your account is pending review by the Rexyl desk. Portal access will be emailed once approved."*
3. When approved, open the email and click the sign-in link.
4. The link works **once** and expires in **20 minutes**.

### Sign in to the Buyer Portal

Open `/customer/login` (linked from the public footer as **Buyer Portal**, or open the activation link emailed after admin approval).

1. Enter your email.
2. Click **Email me a sign-in link**.
3. Open the email and click the link.
4. You are taken to your Buyer Dashboard.

### What you can do in the Buyer Portal

| Menu | What it is for |
|---|---|
| **Dashboard** | Quick overview of your activity |
| **Briefs** | Your sourcing requests and their status |
| **Quotations** | Quotes from Rexyl; approved quotes are locked |
| **Orders** | Order progress and milestones |
| **Messages** | Talk with the Rexyl desk |
| **Profile** | Update your full name and phone number |

You only see your own company's records. Internal notes, supplier details and other buyers' data are never shown.

---

## 3. For Rexyl Staff

### Staff login

Open `/admin` (or `/admin/login`) and sign in with your staff email and password. The admin console is separated from the public website.

Local demo accounts (testing only):

- `md@rexyl.net` — Super Admin (MD/CEO)
- `admin@rexyl.net` — Admin

Password for all local demo accounts: **`ChangeMe!2026`**

### Who can do what

| Role | Main access |
|---|---|
| **Super Admin (MD/CEO)** | Full access: all desk operations, buyer approval, finance, value/analytics, staff/user roles, knowledge approval, audit logs and settings |
| **Admin** | Operational desk work: briefs, replies, assignments, tasks, documents, buyer approval. Finance is coming soon and restricted to Super Admin; confidential areas remain Super Admin only |

Finance and interconnected commercial billing (quotations, commercial orders, invoicing, payments, and weighted value forecasting) are currently **inactive** (`FINANCE_ENABLED=false`) and staged for future activation. Finance appears with an **Inactive** badge for Super Admin only; Admin does not see it.

### Main desk pages

- **Dashboard** — workload, alerts and pending items
- **Queue** — new briefs to triage and assign
- **Briefs** — open a brief to:
  - assign an owner
  - move it through stages
  - add internal notes
  - reply to the buyer
  - create tasks
  - create quotations, orders and invoices
  - attach documents
- **Companies & Contacts** — customer and contact records
- **Activities & Tasks** — follow-ups and reminders
- **Finance** — inactive/staged for future activation (`FINANCE_ENABLED=true`); visible to Super Admin (MD/CEO) only
- **DPP** — create Digital Product Passports, publish or revoke them, and show the public passport page/QR code
- **Settings / Staff Administration** — manage users and roles (Super Admin only)

### Approve or reject a new buyer

1. Open the buyer's brief from **Queue** or **Briefs**.
2. Find the **Buyer portal access** box.
3. Click:
   - **Approve Buyer Access** — activates the account and sends a one-time sign-in email.
   - **Reject access** — blocks access and sends no email.

Only **Super Admin (MD/CEO)** or **Admin** can see these buttons. A buyer must be in **Pending approval** status to approve or reject.

---

## 4. Common Questions

- **No sign-in email?** Check spam. Links are single-use and expire in 20 minutes. Request a new link.
- **Buyer cannot log in?** Their account may still be pending or was rejected. Check the brief's Buyer portal access box.
- **Cannot mark an invoice paid?** Only the Super Admin (MD/CEO) can do that.
- **Admin login or buyer login?** Internal staff use `/admin` (or `/admin/login`). Buyers use `/customer/login`. They are completely separate accounts and sessions.
- **Forgot staff password?** Ask the Super Admin (MD/CEO); staff accounts are invitation-only.

---

## 5. Local Setup (for the person running the app)

```bash
export PATH=/tmp/opencode/node/bin:$PATH
bash scripts/local-pg.sh start
npm run db:migrate
npm run db:seed
NEXT_PUBLIC_EXPERIMENT=1 npm run dev
```

Feature flag:

- `NEXT_PUBLIC_EXPERIMENT=1` — turns on buyer approval, buyer profile editing, navbar search, Insights/DPP and the buyer login link.
- `NEXT_PUBLIC_EXPERIMENT=0` — keeps the older public behavior.

Checks:

```bash
npm run lint
npm test
npm run test:e2e
NEXT_PUBLIC_EXPERIMENT=1 npm run build
NEXT_PUBLIC_EXPERIMENT=0 npm run build
```

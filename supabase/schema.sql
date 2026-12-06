-- Sakith Harvan Technologies Supabase Database Schema
-- Copy and run this script in your Supabase Dashboard SQL Editor (https://supabase.com/dashboard/project/zqrnyfjtqalakredbfqr/sql)

-- 1. CONSULTATIONS TABLE
CREATE TABLE IF NOT EXISTS public.consultations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    location TEXT,
    "knownSource" TEXT,
    "mainNeed" TEXT,
    type TEXT,
    "preferredDate" TEXT,
    "preferredTime" TEXT,
    message TEXT,
    "assignedMember" TEXT,
    status TEXT DEFAULT 'New',
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- 2. REQUIREMENTS TABLE
CREATE TABLE IF NOT EXISTS public.requirements (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    organization TEXT,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    category TEXT,
    budget TEXT,
    timeframe TEXT,
    scope TEXT,
    status TEXT DEFAULT 'New',
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- 3. QUOTATIONS TABLE
CREATE TABLE IF NOT EXISTS public.quotations (
    id TEXT PRIMARY KEY,
    domain TEXT,
    "clientName" TEXT,
    "clientOrganization" TEXT,
    "clientEmail" TEXT,
    "clientPhone" TEXT,
    "appName" TEXT,
    "projectType" TEXT,
    "rawProjectType" TEXT,
    description TEXT,
    "approxScreens" TEXT,
    "hasLogins" TEXT,
    "loginsCount" TEXT,
    "erpRatePerLogin" TEXT,
    "workshopCandidates" TEXT,
    "workshopDays" TEXT,
    "workshopPricePerCandidate" TEXT,
    "basePrice" NUMERIC,
    "cloudHostingFee" NUMERIC,
    "applyDiscount" TEXT,
    "discountAmount" NUMERIC,
    "discountReason" TEXT,
    "validityDays" TEXT,
    "advancePaymentPercent" TEXT,
    "deliveryTimeline" TEXT,
    "revisionsCount" TEXT,
    "includeSourceCode" TEXT,
    "supportPeriod" TEXT,
    "taxGstPercent" NUMERIC,
    "totalAmount" NUMERIC,
    date TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. WORKSHOPS TABLE
CREATE TABLE IF NOT EXISTS public.workshops (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT,
    description TEXT,
    learn TEXT,
    "whoShouldAttend" TEXT,
    "minDays" TEXT,
    mode TEXT,
    "upcomingDates" TEXT,
    seats TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. TEAM MEMBERS TABLE (Employees & Interns)
CREATE TABLE IF NOT EXISTS public.team_members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    type TEXT NOT NULL, -- 'Employee' or 'Intern'
    email TEXT,
    phone TEXT,
    "joinedDate" TEXT,
    status TEXT DEFAULT 'Active',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. ASSIGNED TASKS TABLE (Work Assignment & Progress Updation)
CREATE TABLE IF NOT EXISTS public.assigned_tasks (
    id TEXT PRIMARY KEY,
    "memberId" TEXT NOT NULL,
    "memberName" TEXT NOT NULL,
    "memberRole" TEXT,
    "memberType" TEXT,
    title TEXT NOT NULL,
    description TEXT,
    "assignedDate" TEXT NOT NULL,
    "dueDate" TEXT,
    priority TEXT DEFAULT 'Medium',
    status TEXT DEFAULT 'Assigned', -- 'Assigned', 'In Progress', 'Completed', 'Review'
    progress NUMERIC DEFAULT 0,
    "completedWorkNotes" TEXT,
    "completedDate" TEXT,
    "deliverableUrl" TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ENABLE ROW LEVEL SECURITY (RLS) & ALLOW ANON ACCESS
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assigned_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon read/write consultations" ON public.consultations FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon read/write requirements" ON public.requirements FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon read/write quotations" ON public.quotations FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon read/write workshops" ON public.workshops FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon read/write team_members" ON public.team_members FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon read/write assigned_tasks" ON public.assigned_tasks FOR ALL USING (true) WITH CHECK (true);


-- ===================================================================
-- WORKSHOP SESSIONS MODULE (student registration + locked details + UPI payment)
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.workshop_sessions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    duration TEXT NOT NULL,
    cost NUMERIC NOT NULL DEFAULT 0,
    session_date TEXT,
    mode TEXT,
    venue TEXT,
    seats INTEGER,
    status TEXT DEFAULT 'Open', -- 'Open' | 'Closed'
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.workshop_registrations (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    session_name TEXT,
    session_duration TEXT,
    amount NUMERIC NOT NULL DEFAULT 0, -- snapshot of session cost at the time of locking
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    mobile TEXT NOT NULL,
    college TEXT NOT NULL,
    section TEXT NOT NULL,
    roll_number TEXT NOT NULL,
    locked BOOLEAN DEFAULT TRUE,
    locked_at TIMESTAMPTZ,
    status TEXT DEFAULT 'Payment Pending', -- 'Payment Pending' | 'Payment Submitted' | 'Paid' | 'Payment Rejected'
    utr TEXT,
    payment_submitted_at TIMESTAMPTZ,
    verified_at TIMESTAMPTZ,
    admin_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS workshop_registrations_session_idx ON public.workshop_registrations (session_id);

CREATE TABLE IF NOT EXISTS public.workshop_payment_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    upi_id TEXT,
    payee_name TEXT,
    instructions TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.workshop_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshop_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshop_payment_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon read/write workshop_sessions" ON public.workshop_sessions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon read/write workshop_registrations" ON public.workshop_registrations FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon read/write workshop_payment_settings" ON public.workshop_payment_settings FOR ALL USING (true) WITH CHECK (true);

// Orbit — on-site knowledge engine.
// Builds a searchable index from the website's own content (static data + live
// listings kept in localStorage / Supabase sync) and answers questions from it.
// Anything that cannot be answered from the website falls back to contact details.

import {
  COMPANY_DETAILS,
  SERVICES_DATA,
  INITIAL_PRODUCTS,
  INITIAL_WORKSHOPS,
  VALUE_PILLARS,
  INDUSTRIES_LIST,
  WORKFLOW_STEPS,
} from '../../data/defaultData';
import { FAQS } from '../../data/faqs';
import { getStoredInternships } from '../../lib/internshipStore';
import { getStoredHackathons } from '../../lib/hackathonStore';
import { getStoredCOCCourses } from '../../lib/cocStore';

/* ------------------------------------------------------------------ */
/* Contacts                                                            */
/* ------------------------------------------------------------------ */

export const ORBIT_CONTACTS = COMPANY_DETAILS.founders.map((f) => ({
  id: f.id,
  name: f.name,
  role: f.role,
  phone: f.phone,
  phoneClean: f.phoneClean,
  email: f.email,
}));

const unansweredMessage = (query) =>
  `Hi, I was on the ${COMPANY_DETAILS.name} website and couldn't find an answer to my query:\n\n"${query}"\n\nCould you please help me with more information?`;

export const whatsappLink = (phoneClean, query) =>
  `https://wa.me/${phoneClean}?text=${encodeURIComponent(unansweredMessage(query))}`;

export const gmailLink = (email, query) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}` +
  `&su=${encodeURIComponent(`Website query: ${query.slice(0, 80)}`)}` +
  `&body=${encodeURIComponent(unansweredMessage(query))}`;

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set(
  ('a an the is are was were be been am i me my you your we our us it its this that these those of to in on for ' +
    'with and or but if then so do does did can could would should will shall may might what which who whom whose ' +
    'how when where why there here about into from by at as please tell know want need any some give show get ' +
    'have has had any much many more most also just like let lets ok okay hey hi hello orbit sakith harvan technologies ' +
    'company page provide offer available').split(' ')
);

// Light synonym expansion so casual wording still matches site content.
const SYNONYMS = {
  price: ['fee', 'fees', 'cost', 'pricing', 'charges', 'amount', 'rs', 'rupees'],
  fee: ['price', 'cost', 'fees'],
  cost: ['price', 'fee', 'pricing'],
  internship: ['intern', 'internships', 'stipend'],
  intern: ['internship', 'internships'],
  course: ['courses', 'coc', 'career', 'program', 'training'],
  training: ['course', 'workshop', 'bootcamp'],
  workshop: ['workshops', 'bootcamp', 'training', 'session'],
  hackathon: ['hackathons', 'codesprint', 'squad', 'team'],
  app: ['application', 'mobile', 'android', 'ios'],
  website: ['websites', 'web', 'site'],
  ai: ['artificial', 'intelligence', 'agentic', 'ml', 'llm'],
  erp: ['campus', 'enterprise', 'saas'],
  contact: ['phone', 'email', 'call', 'reach', 'whatsapp', 'number'],
  founder: ['founders', 'ceo', 'md', 'director', 'owner'],
  time: ['timeline', 'duration', 'days', 'weeks', 'long'],
  long: ['timeline', 'duration', 'time', 'days', 'weeks'],
  take: ['timeline', 'duration'],
  build: ['development', 'develop'],
  make: ['development', 'develop'],
  hospital: ['healthcare', 'hospitals'],
  support: ['maintenance', 'hosting', 'sla'],
  apply: ['application', 'register', 'enroll', 'join'],
  register: ['registration', 'apply', 'enroll', 'signup'],
  enroll: ['enrollment', 'register', 'join', 'trial'],
};

const stem = (w) => {
  if (w.length <= 3) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
  if (/(ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (/[^su]s$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
  return w;
};

export const tokenize = (text) =>
  (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9₹\s+.-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));

const expand = (tokens) =>
  [...new Set(tokens)].map((t) => ({
    word: stem(t),
    syns: (SYNONYMS[t] || SYNONYMS[stem(t)] || []).map(stem),
  }));

const flatten = (v) => {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(flatten).join(' ');
  if (typeof v === 'object') return Object.values(v).map(flatten).join(' ');
  return '';
};

const fmtINR = (n) => (typeof n === 'number' ? `₹${n.toLocaleString('en-IN')}` : n);
const fmtDate = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/* ------------------------------------------------------------------ */
/* Knowledge base                                                      */
/* ------------------------------------------------------------------ */
// Each entry: { title, keywords, body, answer, tab?, steps? }
// `title` and `keywords` weigh more than `body` when scoring.

const staticEntries = () => {
  const c = COMPANY_DETAILS;
  const entries = [
    {
      title: 'About the company',
      keywords: 'about company who are you what do you do overview mission vision',
      body: `${c.positioning} ${c.mission} ${c.vision}`,
      answer: `${c.positioning}\n\nMission: ${c.mission}\nVision: ${c.vision}`,
      tab: 'about',
    },
    {
      title: 'Founders and leadership',
      keywords: 'founder founders ceo md director owner leadership team thoka sai krishna maddi harshavardhan',
      body: c.founders.map((f) => `${f.name} ${f.role} ${f.bio}`).join(' '),
      answer: c.founders.map((f) => `• ${f.name} (${f.role}): ${f.bio}`).join('\n'),
      tab: 'about',
    },
    {
      title: 'Contact details',
      keywords: 'contact phone number email call reach whatsapp mail address talk',
      body: c.founders.map((f) => `${f.name} ${f.phone} ${f.email}`).join(' '),
      answer: 'You can reach our founders directly. Tap a number to chat on WhatsApp, or an email to write on Gmail.',
      showContacts: true,
    },
    {
      title: 'Book a free consultation',
      keywords: 'consultation book meeting session call free 30 minute appointment schedule discuss',
      body: 'Book a free 30-minute technical session with the founders to discuss scope, requirements, cloud and cost.',
      answer:
        'You can book a free 30-minute technical session directly with our founders.',
      steps: [
        'Click "Book a Consultation" in the top bar (or the Calendar icon on mobile).',
        'Fill in your name, email, phone and city.',
        'Pick your main need, preferred date and time.',
        'Submit — you will get a reference number and the team will confirm.',
      ],
      tab: 'home',
    },
    {
      title: 'Submit a project requirement',
      keywords: 'requirement project quote quotation estimate build develop hire budget proposal',
      body: 'Submit your project requirement with category, budget and timeframe to receive a quotation.',
      answer: 'Share your project requirement and the team will get back with an estimate.',
      steps: [
        'Click the blue "Submit Requirement" button (bottom-right).',
        'Choose the category of what you need built.',
        'Enter your budget, timeframe and a short scope.',
        'Add your contact details and submit — you will get a reference number.',
      ],
    },
    {
      title: 'Install this website as an app',
      keywords: 'install pwa download home screen add shortcut',
      body: 'The website can be installed as an app on your phone or desktop.',
      answer: 'This website works as an installable app (PWA).',
      steps: [
        'On Android/Chrome: open the browser menu ⋮ and tap "Install app" / "Add to Home screen".',
        'On iPhone/Safari: tap the Share icon, then "Add to Home Screen".',
        'On desktop Chrome/Edge: click the install icon in the address bar.',
      ],
    },
  ];

  FAQS.forEach((f) =>
    entries.push({ title: f.question, keywords: f.question, body: f.answer, answer: f.answer, tab: 'faqs' })
  );

  entries.push({
    title: 'Our services',
    keywords: 'services service all list what do you do work build offerings',
    body: SERVICES_DATA.map((s) => s.title).join(' '),
    answer: `We provide:\n${SERVICES_DATA.map((s) => `• ${s.title}${s.subtitle ? ` — ${s.subtitle}` : ''}`).join('\n')}\n\nAsk me about any of these for details.`,
    tab: 'services',
  });

  SERVICES_DATA.forEach((s) =>
    entries.push({
      title: s.title,
      keywords: `${s.title} ${s.subtitle || ''}`,
      body: `${s.description || ''} ${flatten(s.items)}`,
      answer: `${s.title}${s.subtitle ? ` — ${s.subtitle}` : ''}\n${s.description || ''}${
        s.items?.length ? `\n\nIncludes: ${s.items.slice(0, 12).join(', ')}${s.items.length > 12 ? ', and more' : ''}.` : ''
      }`,
      tab: 'services',
    })
  );

  INITIAL_PRODUCTS.forEach((p) =>
    entries.push({
      title: p.name,
      keywords: `${p.name} ${p.category} ${p.tag || ''} product solution platform`,
      body: `${p.shortDescription} ${p.problem || ''} ${flatten(p.keyFeatures)} ${p.targetUsers || ''} ${p.benefits || ''}`,
      answer: `${p.name} (${p.category})\n${p.shortDescription}${
        p.keyFeatures?.length ? `\n\nKey features:\n${p.keyFeatures.map((k) => `• ${k}`).join('\n')}` : ''
      }${p.targetUsers ? `\n\nFor: ${p.targetUsers}` : ''}`,
      tab: 'solutions',
    })
  );

  INITIAL_WORKSHOPS.forEach((w) =>
    entries.push({
      title: w.title,
      keywords: `${w.title} ${w.category} workshop bootcamp training`,
      body: `${w.description} ${w.learn} ${w.whoShouldAttend}`,
      answer: `${w.title}\n${w.description}\n\nYou'll learn: ${w.learn}\nWho should attend: ${w.whoShouldAttend}\nDuration: ${w.minDays} · Mode: ${w.mode}`,
      steps: ['Open the Services page.', 'Scroll to "Campus Workshops".', `Click "Book a Slot" on "${w.title}" and submit the form.`],
      tab: 'services',
    })
  );

  if (Array.isArray(VALUE_PILLARS))
    entries.push({
      title: 'Why choose us',
      keywords: 'why choose you different better advantage benefits quality trust',
      body: flatten(VALUE_PILLARS),
      answer: VALUE_PILLARS.map((v) => `• ${v.title || flatten(v).slice(0, 80)}${v.description ? ` — ${v.description}` : ''}`).join('\n'),
    });
  if (Array.isArray(INDUSTRIES_LIST))
    entries.push({
      title: 'Industries we serve',
      keywords: 'industries sectors domains clients serve work with',
      body: flatten(INDUSTRIES_LIST),
      answer: `We work across: ${INDUSTRIES_LIST.map((i) => (typeof i === 'string' ? i : i.name || i.title)).filter(Boolean).join(', ')}.`,
    });
  if (Array.isArray(WORKFLOW_STEPS))
    entries.push({
      title: 'Our delivery process',
      keywords: 'process workflow how you work steps methodology delivery stages',
      body: flatten(WORKFLOW_STEPS),
      answer: 'Our delivery process:',
      steps: WORKFLOW_STEPS.map((s) => (typeof s === 'string' ? s : `${s.title || s.step}${s.desc ? ` — ${s.desc}` : ''}`)),
    });

  return entries;
};

const safe = (fn) => {
  try {
    const v = fn();
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

// Live listings change from the admin panel, so they are read at question time.
const liveEntries = () => {
  const entries = [];

  const internships = safe(getStoredInternships).filter((i) => (i.status || 'Open') !== 'Closed');
  entries.push({
    title: 'Internships',
    keywords: 'internship internships openings intern stipend apply domains vacancies',
    body: internships.map((i) => flatten(i)).join(' '),
    answer: internships.length
      ? `There are ${internships.length} internship opening(s) right now:\n${internships
          .slice(0, 8)
          .map((i) => `• ${i.title}${i.domain ? ` (${i.domain})` : ''}${i.stipend ? ` — Stipend: ${i.stipend}` : ''}${i.mode ? ` · ${i.mode}` : ''}`)
          .join('\n')}`
      : 'There are no internship openings listed at the moment. Check back soon, or contact us below to ask about upcoming batches.',
    steps: [
      'Open the "Internships" tab.',
      'Filter by domain and click "Explore Details" to see the role.',
      'Click "Apply Now", fill the Candidate Application and "Submit Application".',
      'Use "Track Your Application" later with your details to see the status.',
    ],
    showContacts: internships.length === 0,
    tab: 'internships',
  });
  internships.forEach((i) =>
    entries.push({
      title: i.title,
      keywords: `${i.title} ${i.domain || ''} internship`,
      body: flatten(i),
      answer: `${i.title}${i.domain ? ` — ${i.domain}` : ''}\n${[
        i.stipend && `Stipend: ${i.stipend}`,
        i.duration && `Duration: ${i.duration}`,
        i.mode && `Mode: ${i.mode}`,
        i.description,
      ]
        .filter(Boolean)
        .join('\n')}`,
      steps: ['Open the "Internships" tab.', `Find "${i.title}" and click "Apply Now".`, 'Fill the form and click "Submit Application".'],
      tab: 'internships',
    })
  );

  const courses = safe(getStoredCOCCourses);
  entries.push({
    title: 'Course of Career programs',
    keywords: 'course courses coc career program programs training learn trial enroll fee fees price pricing',
    body: courses.map((c) => `${c.title} ${c.shortTitle} ${c.category} ${c.description}`).join(' '),
    answer: courses.length
      ? `Course of Career programs:\n${courses
          .map((c) => `• ${c.shortTitle || c.title} — ${fmtINR(c.price)}${c.originalPrice ? ` (was ${fmtINR(c.originalPrice)})` : ''}, ${c.duration}`)
          .join('\n')}\n\nEvery program starts with a free ${courses[0]?.trialDays || 3}-day trial.`
      : 'Course of Career programs are being updated. Please contact us for details.',
    steps: [
      'Open the "Course of Career" tab.',
      'Take the 2-minute career diagnostic (optional) to get a recommendation.',
      'Pick a program under "Available Programs" and start the free trial.',
      'Complete enrollment payment to unlock full access.',
    ],
    tab: 'coc',
  });
  courses.forEach((c) =>
    entries.push({
      title: c.title,
      keywords: `${c.title} ${c.shortTitle || ''} ${c.code || ''} ${c.category || ''} course fee price`,
      body: `${c.description} ${flatten(c.modules)} ${flatten(c.projects)} ${flatten(c.targetRoles)}`,
      answer: `${c.title}\n${c.description}\n\nFee: ${fmtINR(c.price)}${c.originalPrice ? ` (was ${fmtINR(c.originalPrice)})` : ''}\nDuration: ${c.duration}${
        c.hoursPerWeek ? ` · ${c.hoursPerWeek}/week` : ''
      }${c.trialDays ? `\nFree trial: ${c.trialDays} days` : ''}${
        c.modules?.length ? `\n\nModules:\n${c.modules.map((m) => `• ${m.title}`).join('\n')}` : ''
      }`,
      steps: ['Open the "Course of Career" tab.', `Select "${c.shortTitle || c.title}".`, 'Start the free trial, then complete enrollment.'],
      tab: 'coc',
    })
  );

  const hackathons = safe(getStoredHackathons);
  const active = hackathons.filter((h) => h.status !== 'completed');
  entries.push({
    title: 'Hackathons',
    keywords: 'hackathon hackathons codesprint event competition squad team register problem statement prize',
    body: hackathons.map((h) => `${h.title} ${h.theme} ${h.description}`).join(' '),
    answer: active.length
      ? `Upcoming / live hackathons:\n${active
          .map(
            (h) =>
              `• ${h.title} — Entry ${fmtINR(h.entryFee)} per team, ${h.minTeamSize}-${h.maxTeamSize} members${
                h.registrationDeadline ? `, register by ${fmtDate(h.registrationDeadline)}` : ''
              }`
          )
          .join('\n')}`
      : 'No hackathons are open right now. Past events are listed in the Hall of Fame on the Hackathons tab.',
    steps: [
      'Open the "Hackathons" tab and pick an event.',
      'Review the problem statement tracks and rules.',
      'Click "Register Squad", add your team members and pay the entry fee.',
      'Use "Participant Squad Login" with your Team ID and password to lock a statement and submit.',
    ],
    tab: 'hackathons',
  });
  hackathons.forEach((h) =>
    entries.push({
      title: h.title,
      keywords: `${h.title} ${h.theme || ''} hackathon`,
      body: `${h.description} ${flatten(h.problemStatements?.map((p) => `${p.title} ${p.track} ${p.summary}`))}`,
      answer: `${h.title}\n${h.tagline || ''}\n\n${h.description || ''}\n\nEntry fee: ${fmtINR(h.entryFee)} per team · Team size: ${h.minTeamSize}-${h.maxTeamSize}${
        h.registrationDeadline ? `\nRegistration closes: ${fmtDate(h.registrationDeadline)}` : ''
      }${h.problemStatements?.length ? `\n\nTracks:\n${h.problemStatements.map((p) => `• ${p.title} (${p.track})`).join('\n')}` : ''}`,
      tab: 'hackathons',
    })
  );

  return entries;
};

/* ------------------------------------------------------------------ */
/* Screen awareness                                                    */
/* ------------------------------------------------------------------ */

const TAB_LABELS = {
  home: 'Home',
  services: 'Services',
  solutions: 'Solutions',
  about: 'About',
  faqs: 'FAQs',
  internships: 'Internships',
  coc: 'Course of Career',
  hackathons: 'Hackathons',
};

const SCREEN_GUIDES = {
  home: {
    summary: "You're on the Home page — an overview of what we build and a direct way to book a session with the founders.",
    steps: [
      'Read the hero banner for a quick overview of our services.',
      'Click "Explore Our Services" to see everything we build.',
      'Scroll down to "Book a Free 30-Minute Technical Session" to book with the founders.',
      'Use the blue "Submit Requirement" button anytime to request a quote.',
    ],
  },
  services: {
    summary: "You're on the Services page — every type of website, app, SaaS and AI service we provide, plus campus workshops.",
    steps: [
      'Browse the service categories and their items.',
      'Click a service to request it — the requirement form opens pre-filled.',
      'Scroll to "Campus Workshops" and click "Book a Slot" to schedule a workshop.',
    ],
  },
  solutions: {
    summary: "You're on the Solutions page — our ready-made enterprise platforms and products.",
    steps: [
      'Scroll through the products to see the problem each one solves and its key features.',
      'Click a product to request a demo or customised version.',
      'Book a consultation if you want the founders to walk you through it.',
    ],
  },
  about: {
    summary: "You're on the About page — our mission, vision and the founders.",
    steps: ['Read our mission and vision.', 'Tap a founder\'s phone or email to contact them directly.', 'Book a consultation to talk with them.'],
  },
  faqs: {
    summary: "You're on the FAQs page — common questions about our process, timelines and support.",
    steps: ['Tap a question to expand its answer.', 'Still unsure? Ask me here or book a consultation.'],
  },
  internships: {
    summary: "You're on the Internships page — real industry internships you can apply to.",
    steps: [
      'Use the domain filters to narrow down openings.',
      'Click "Explore Details" to read the role overview and prerequisites.',
      'Click "Apply Now", fill the Candidate Application and submit.',
      'Already applied? Use "Track Your Application" to see your status.',
    ],
  },
  coc: {
    summary: "You're on the Course of Career page — career programs for college students with a free trial.",
    steps: [
      'Take the interactive 2-minute career diagnostic to get a recommended path.',
      'Browse "Available Programs" to compare fees, duration and modules.',
      'Start the free trial on the program you like.',
      'Complete enrollment payment to unlock the full program.',
    ],
  },
  hackathons: {
    summary: "You're on the Hackathons page — live coding events where squads solve industry problem statements.",
    steps: [
      'Pick a live or upcoming hackathon and open its details.',
      'Review the problem statement tracks, rules and team size limits.',
      'Click "Register Squad" to register your team and pay the entry fee.',
      'Already registered? Use "Participant Squad Login" to access your team workspace.',
    ],
  },
};

const MODAL_GUIDES = {
  consultation: {
    summary: 'You have the consultation booking form open.',
    steps: [
      'Enter your name, email, phone number and city.',
      'Choose how you found us and your main need.',
      'Pick a preferred date and time slot.',
      'Submit — you will receive a reference number.',
    ],
  },
  requirement: {
    summary: 'You have the project requirement form open.',
    steps: [
      'Select the category of solution you need.',
      'Enter your budget range and timeframe.',
      'Describe the scope in a few lines.',
      'Fill in your contact details and click "Submit Requirement".',
    ],
  },
  workshop: {
    summary: 'You have the workshop booking form open.',
    steps: ['Confirm the workshop you selected.', 'Enter your institution and contact details.', 'Add the number of candidates and preferred dates.', 'Submit the booking.'],
  },
};

// Reads what the user can actually see right now: active tab, open form,
// and the section headings currently in the viewport.
export const analyzeScreen = ({ activeTab, openModal }) => {
  const visible = [];
  try {
    const vh = window.innerHeight;
    document.querySelectorAll('main h1, main h2, main h3, [role="dialog"] h2, [role="dialog"] h3').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom > 60 && r.top < vh - 60 && r.height > 0) {
        const t = el.textContent.replace(/\s+/g, ' ').trim();
        if (t && t.length < 90 && !visible.includes(t)) visible.push(t);
      }
    });
  } catch {
    /* non-browser */
  }

  const guide = (openModal && MODAL_GUIDES[openModal]) || SCREEN_GUIDES[activeTab] || SCREEN_GUIDES.home;
  return {
    tabLabel: TAB_LABELS[activeTab] || 'Home',
    summary: guide.summary,
    steps: guide.steps,
    visible: visible.slice(0, 4),
  };
};

/* ------------------------------------------------------------------ */
/* Answering                                                           */
/* ------------------------------------------------------------------ */

const NAV_WORDS = /\b(go to|open|take me to|navigate to|show me the|switch to)\b/i;
const NAV_TARGETS = [
  ['internships', /intern/],
  ['coc', /course|career|coc/],
  ['hackathons', /hackathon/],
  ['services', /service|workshop/],
  ['solutions', /solution|product/],
  ['about', /about|founder/],
  ['faqs', /faq/],
  ['home', /home|main page/],
];

// Each word the user typed scores once: exact match beats synonym, title beats body.
// Only the question is synonym-expanded; expanding entries too makes weak matches look strong.
const scoreEntry = (entry, qGroups) => {
  const titleTokens = new Set(tokenize(`${entry.title} ${entry.keywords || ''}`).map(stem));
  const bodyTokens = new Set(tokenize(entry.body).map(stem));
  let score = 0;
  let hits = 0;
  qGroups.forEach(({ word, syns }) => {
    const s = titleTokens.has(word) ? 3
      : syns.some((x) => titleTokens.has(x)) ? 2
      : bodyTokens.has(word) ? 1
      : syns.some((x) => bodyTokens.has(x)) ? 0.6
      : 0;
    if (s) {
      score += s;
      hits++;
    }
  });
  // Reward covering more of the question, not just one repeated word.
  return hits ? score * (hits / qGroups.length) : 0;
};

/**
 * Answer a user question.
 * Returns { text, steps?, contacts?, navigateTo?, related? }
 */
export const answerQuestion = (question, ctx) => {
  const q = question.trim();
  const lower = q.toLowerCase();

  if (/^(hi|hello|hey|hai|namaste|good (morning|afternoon|evening))\b/.test(lower) && lower.split(/\s+/).length <= 4) {
    return {
      text: `Hi! I'm Orbit, your guide to ${COMPANY_DETAILS.name}. Ask me about our services, internships, courses, hackathons or pricing — or tap "What's on my screen?" and I'll walk you through this page.`,
    };
  }
  if (/\b(thank|thanks|thx)\b/.test(lower)) return { text: "You're welcome! Anything else I can help with?" };
  if (/\b(who are you|your name|what are you)\b/.test(lower))
    return { text: `I'm Orbit — the ${COMPANY_DETAILS.name} assistant. I answer from this website and guide you step by step. You can type or talk to me.` };

  // Screen help: "what is this page", "how do I use this", "steps", "help"
  const explicitScreen = /\b(this (page|screen|form)|on (my|the) screen|where am i|what (can|should) i do( here)?|guide me( through)?)\b/.test(lower);
  const bareHelp =
    /\b(help|steps?|guide|how to use)\b/.test(lower) &&
    tokenize(lower.replace(/\b(help|steps?|guide|how|to|use|me|with|the|please)\b/g, '')).length === 0;
  if (explicitScreen || bareHelp) {
    const s = analyzeScreen(ctx);
    return {
      text: `${s.summary}${s.visible.length ? `\n\nRight now you can see: ${s.visible.join(' · ')}.` : ''}\n\nHere's what to do:`,
      steps: s.steps,
    };
  }

  // Navigation
  if (NAV_WORDS.test(lower)) {
    const hit = NAV_TARGETS.find(([, re]) => re.test(lower));
    if (hit) {
      const guide = SCREEN_GUIDES[hit[0]];
      return { text: `Taking you to ${TAB_LABELS[hit[0]]}. ${guide.summary.replace("You're on", 'This is')}`, steps: guide.steps, navigateTo: hit[0] };
    }
  }

  const qTokens = expand(tokenize(q));
  if (!qTokens.length) return { text: "Could you tell me a bit more about what you're looking for?" };

  const kb = [...liveEntries(), ...staticEntries()];
  const ranked = kb
    .map((e) => ({ e, s: scoreEntry(e, qTokens) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);

  const best = ranked[0];
  // Threshold: needs at least one strong (title/keyword) match or two body matches.
  if (!best || best.s < 1.5) {
    return {
      text: "I couldn't find an answer to that on our website. Want more info? Contact our team and they'll get back to you — your question is pre-filled in the message.",
      contacts: true,
      unanswered: q,
    };
  }

  const e = best.e;
  return {
    text: e.answer,
    steps: e.steps,
    contacts: !!e.showContacts,
    unanswered: e.showContacts ? q : undefined,
    navigateTo: e.tab && e.tab !== ctx.activeTab ? e.tab : undefined,
    navigateLabel: e.tab ? TAB_LABELS[e.tab] : undefined,
    related: ranked
      .slice(1, 4)
      .filter((r) => r.s >= best.s * 0.6 && r.e.title !== e.title)
      .map((r) => r.e.title),
  };
};

export const SUGGESTIONS = [
  "What's on my screen?",
  'What services do you offer?',
  'Internship openings',
  'Course fees',
  'Upcoming hackathons',
  'How to book a consultation',
];

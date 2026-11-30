// Orbit — on-site knowledge engine.
// Builds a searchable index from the website's own content and answers questions from it.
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
  training: ['course', 'workshop', 'bootcamp'],
  workshop: ['workshops', 'bootcamp', 'training', 'session'],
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
  demo: ['product', 'solution', 'platform'],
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

/* ------------------------------------------------------------------ */
/* Page sections (this site is a single scrolling page)                */
/* ------------------------------------------------------------------ */

const SECTION_LABELS = {
  home: 'Home',
  'saas-space': 'SaaS Space',
  saas: 'SaaS Products',
  services: 'Services',
  solutions: 'Solutions',
  'workshop-space': 'Workshops Space',
  workshops: 'Workshops',
  'founders-space': 'Meet the Founders',
  about: 'About',
  'consultation-section': 'Book a Consultation',
  'install-app-card': 'Install the App',
  contact: 'Contact',
};

const SECTION_GUIDES = {
  home: {
    summary: "You're at the top of the site — an overview of what we build.",
    steps: [
      'Click "Explore Our Services" to jump to our SaaS and services.',
      'Click "Book a Consultation" to talk directly with the founders.',
      'Use the "Submit Requirement" button (bottom-right) anytime to request a quote.',
    ],
  },
  'saas-space': {
    summary: "You're in the SaaS Space — our enterprise SaaS platforms and custom software.",
    steps: ['Scroll through the platforms and their key features.', 'Click "Request a Demo" on a product you like.', 'Or click "Talk to Our Team" to discuss a custom build.'],
  },
  saas: {
    summary: "You're looking at our SaaS products.",
    steps: ['Read each product\'s features and who it is for.', 'Click "Request a Demo" to see it in action.', 'Click "Talk to Our Team" for a customised version.'],
  },
  services: {
    summary: "You're on our Services — every kind of website, app, SaaS and AI service we provide.",
    steps: ['Browse the service categories.', 'Click "Request Requirement Quote" to get an estimate.', 'Or "Book Consultation" to discuss it with the founders.'],
  },
  solutions: {
    summary: "You're on Solutions — tailored digital engineering for your business.",
    steps: ['Read the solution areas.', 'Submit a requirement or book a consultation to get started.'],
  },
  'workshop-space': {
    summary: "You're in the Workshops Space — hands-on technology workshops for colleges and companies.",
    steps: ['Browse the workshops and open "Details" on one you like.', 'Click "Schedule This Workshop" and fill the booking form.', 'For a custom program, click "Request Institutional Session".'],
  },
  workshops: {
    summary: "You're looking at our workshops.",
    steps: ['Open "Details" to see what you will learn and who should attend.', 'Click "Schedule This Workshop" to book a slot.'],
  },
  'founders-space': {
    summary: "You're in Meet the Founders — the leadership behind the company.",
    steps: ["Read about each founder.", "Tap a founder's phone or email to contact them directly.", 'Or book a free consultation with them below.'],
  },
  about: {
    summary: "You're on About — our mission, vision and founders.",
    steps: ['Read our mission and vision.', "Tap a founder's phone or email to contact them.", 'Book a consultation to talk with them.'],
  },
  'consultation-section': {
    summary: "You're at the consultation booking form — a free 30-minute session with the founders.",
    steps: ['Enter your name, email, phone number and city.', 'Choose your main need and a preferred date and time.', 'Submit — you will receive a reference number.'],
  },
  'install-app-card': {
    summary: "You're on the Install App card — this website can be installed like an app.",
    steps: ['Click "Install App Now".', 'Or use the install icon in your browser address bar.', 'On iPhone: Share → "Add to Home Screen".'],
  },
  contact: {
    summary: "You're at the bottom of the site — contact details and quick links.",
    steps: ['Tap a phone number or email to contact the founders.', 'Use the quick links to jump to any section.'],
  },
};

const MODAL_GUIDES = {
  consultation: {
    summary: 'You have the consultation booking form open.',
    steps: ['Enter your name, email, phone number and city.', 'Choose how you found us and your main need.', 'Pick a preferred date and time slot.', 'Submit — you will receive a reference number.'],
  },
  requirement: {
    summary: 'You have the project requirement form open.',
    steps: ['Select the category of solution you need.', 'Enter your budget range and timeframe.', 'Describe the scope in a few lines.', 'Fill in your contact details and submit.'],
  },
  workshop: {
    summary: 'You have the workshop booking form open.',
    steps: ['Confirm the workshop you selected.', 'Enter your institution and contact details.', 'Add the number of candidates and preferred dates.', 'Submit the booking.'],
  },
};

const currentSection = () => {
  try {
    if (window.scrollY < 250) return 'home';
    const line = window.innerHeight * 0.4;
    let best = null;
    Object.keys(SECTION_GUIDES).forEach((id) => {
      if (id === 'home') return;
      const el = document.getElementById(id);
      if (!el) return;
      const r = el.getBoundingClientRect();
      // Prefer the innermost (shortest) section that covers the reading line.
      if (r.top <= line && r.bottom >= line && (!best || r.height < best.h)) best = { id, h: r.height };
    });
    return best ? best.id : 'home';
  } catch {
    return 'home';
  }
};

export const scrollToSection = (id) => {
  if (id === 'home') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
};

// Reads what the user can actually see right now: section in view, open form,
// and the headings currently on screen.
export const analyzeScreen = ({ openModal }) => {
  const visible = [];
  try {
    const vh = window.innerHeight;
    document.querySelectorAll('main h1, main h2, main h3').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom > 60 && r.top < vh - 60 && r.height > 0) {
        const t = el.textContent.replace(/\s+/g, ' ').trim();
        if (t && t.length < 90 && !visible.includes(t)) visible.push(t);
      }
    });
  } catch {
    /* non-browser */
  }
  const section = currentSection();
  const guide = (openModal && MODAL_GUIDES[openModal]) || SECTION_GUIDES[section];
  return { summary: guide.summary, steps: guide.steps, visible: visible.slice(0, 4) };
};

/* ------------------------------------------------------------------ */
/* Knowledge base                                                      */
/* ------------------------------------------------------------------ */

const buildEntries = () => {
  const c = COMPANY_DETAILS;
  const entries = [
    {
      title: 'About the company',
      keywords: 'about company who are you what do you do overview mission vision',
      body: `${c.positioning || ''} ${c.mission || ''} ${c.vision || ''}`,
      answer: [c.positioning, c.mission && `Mission: ${c.mission}`, c.vision && `Vision: ${c.vision}`].filter(Boolean).join('\n\n'),
      section: 'founders-space',
    },
    {
      title: 'Founders and leadership',
      keywords: 'founder founders ceo md director owner leadership team thoka sai krishna maddi harshavardhan',
      body: c.founders.map((f) => `${f.name} ${f.role} ${f.bio || ''}`).join(' '),
      answer: c.founders.map((f) => `• ${f.name} (${f.role})${f.bio ? `: ${f.bio}` : ''}`).join('\n'),
      section: 'founders-space',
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
      answer: 'You can book a free 30-minute technical session directly with our founders.',
      steps: SECTION_GUIDES['consultation-section'].steps,
      section: 'consultation-section',
    },
    {
      title: 'Submit a project requirement',
      keywords: 'requirement project quote quotation estimate develop hire budget proposal',
      body: 'Submit your project requirement with category, budget and timeframe to receive a quotation.',
      answer: 'Share your project requirement and the team will get back with an estimate.',
      steps: [
        'Click the "Submit Requirement" button (bottom-right).',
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
      steps: SECTION_GUIDES['install-app-card'].steps,
      section: 'install-app-card',
    },
    {
      title: 'Our services',
      keywords: 'services service all list what do you do work build offerings',
      body: SERVICES_DATA.map((s) => s.title).join(' '),
      answer: `We provide:\n${SERVICES_DATA.map((s) => `• ${s.title}${s.subtitle ? ` — ${s.subtitle}` : ''}`).join('\n')}\n\nAsk me about any of these for details.`,
      section: 'services',
    },
  ];

  SERVICES_DATA.forEach((s) =>
    entries.push({
      title: s.title,
      keywords: `${s.title} ${s.subtitle || ''}`,
      body: `${s.description || ''} ${flatten(s.items)}`,
      answer: `${s.title}${s.subtitle ? ` — ${s.subtitle}` : ''}\n${s.description || ''}${
        s.items?.length ? `\n\nIncludes: ${s.items.slice(0, 12).join(', ')}${s.items.length > 12 ? ', and more' : ''}.` : ''
      }`,
      section: 'services',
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
      steps: ['Go to the SaaS Space.', `Find "${p.name}" and click "Request a Demo".`],
      section: 'saas-space',
    })
  );

  entries.push({
    title: 'Workshops',
    keywords: 'workshop workshops bootcamp training session college institution',
    body: INITIAL_WORKSHOPS.map((w) => `${w.title} ${w.category}`).join(' '),
    answer: `Our hands-on workshops:\n${INITIAL_WORKSHOPS.map((w) => `• ${w.title} (${w.minDays})`).join('\n')}`,
    steps: SECTION_GUIDES['workshop-space'].steps,
    section: 'workshop-space',
  });
  INITIAL_WORKSHOPS.forEach((w) =>
    entries.push({
      title: w.title,
      keywords: `${w.title} ${w.category} workshop`,
      body: `${w.description} ${w.learn} ${w.whoShouldAttend}`,
      answer: `${w.title}\n${w.description}\n\nYou'll learn: ${w.learn}\nWho should attend: ${w.whoShouldAttend}\nDuration: ${w.minDays} · Mode: ${w.mode}`,
      steps: ['Go to the Workshops Space.', `Find "${w.title}" and click "Schedule This Workshop".`, 'Fill in the booking form and submit.'],
      section: 'workshop-space',
    })
  );

  if (Array.isArray(VALUE_PILLARS))
    entries.push({
      title: 'Why choose us',
      keywords: 'why choose you different better advantage benefits quality trust',
      body: flatten(VALUE_PILLARS),
      answer: VALUE_PILLARS.map((v) => `• ${v.title}${v.description ? ` — ${v.description}` : ''}`).join('\n'),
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

let KB = null;

/* ------------------------------------------------------------------ */
/* Answering                                                           */
/* ------------------------------------------------------------------ */

const NAV_WORDS = /\b(go to|open|take me to|navigate to|show me the|switch to|scroll to)\b/i;
const NAV_TARGETS = [
  ['consultation-section', /consult|book/],
  ['workshop-space', /workshop/],
  ['founders-space', /founder|about|team/],
  ['saas-space', /saas|product|demo/],
  ['services', /service/],
  ['solutions', /solution/],
  ['install-app-card', /install|app/],
  ['contact', /contact|footer/],
  ['home', /home|top|main page/],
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
 * Returns { text, steps?, contacts?, unanswered?, navigateTo?, navigateLabel?, related? }
 */
export const answerQuestion = (question, ctx) => {
  const q = question.trim();
  const lower = q.toLowerCase();

  if (/^(hi|hello|hey|hai|namaste|good (morning|afternoon|evening))\b/.test(lower) && lower.split(/\s+/).length <= 4) {
    return {
      text: `Hi! I'm Orbit, your guide to ${COMPANY_DETAILS.name}. Ask me about our services, SaaS products, workshops or the founders — or tap "Guide me through this screen" and I'll walk you through what you're looking at.`,
    };
  }
  if (/\b(thank|thanks|thx)\b/.test(lower)) return { text: "You're welcome! Anything else I can help with?" };
  if (/\b(who are you|your name|what are you)\b/.test(lower))
    return { text: `I'm Orbit — the ${COMPANY_DETAILS.name} assistant. I answer from this website and guide you step by step. You can type or talk to me.` };

  // Screen help
  const explicitScreen = /\b(this (page|screen|form|section)|on (my|the) screen|where am i|what (can|should) i do( here)?|guide me( through)?)\b/.test(lower);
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
      const guide = SECTION_GUIDES[hit[0]];
      return {
        text: `Taking you to ${SECTION_LABELS[hit[0]]}. ${guide.summary.replace(/^You're (in|on|at|looking at)/, 'This is')}`,
        steps: guide.steps,
        navigateTo: hit[0],
        navigateLabel: SECTION_LABELS[hit[0]],
        autoNavigate: true,
      };
    }
  }

  const qGroups = expand(tokenize(q));
  if (!qGroups.length) return { text: "Could you tell me a bit more about what you're looking for?" };

  if (!KB) KB = buildEntries();
  const ranked = KB.map((e) => ({ e, s: scoreEntry(e, qGroups) }))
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
    navigateTo: e.section,
    navigateLabel: e.section ? SECTION_LABELS[e.section] : undefined,
    related: ranked
      .slice(1, 4)
      .filter((r) => r.s >= best.s * 0.6 && r.e.title !== e.title)
      .map((r) => r.e.title),
  };
};

export const SUGGESTIONS = [
  "What's on my screen?",
  'What services do you offer?',
  'SaaS products',
  'Workshops for colleges',
  'Who are the founders?',
  'How to book a consultation',
];

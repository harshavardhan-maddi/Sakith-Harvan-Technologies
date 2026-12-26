// Builds a personal career path from the Course of Career questionnaire answers.
// Pure function: same answers always give the same path.

const DOMAINS = {
  FSD: {
    label: 'Full Stack Web Development',
    role: 'Full Stack Developer',
    courseId: 'coc-fsd',
    language: 'JavaScript',
    foundation: ['JavaScript fundamentals', 'HTML & CSS', 'Git & GitHub'],
    core: ['React', 'Node.js & Express APIs', 'SQL & PostgreSQL', 'Authentication'],
    advanced: ['Next.js', 'Testing', 'Docker basics', 'Deploying to the cloud'],
    projects: {
      starter: 'A personal portfolio website',
      mid: 'A task manager with login and a database',
      advanced: 'A multi-user web app with payments, deployed live'
    }
  },
  'AI&ML': {
    label: 'AI & Machine Learning',
    role: 'Machine Learning Engineer',
    courseId: 'coc-aiml',
    language: 'Python',
    foundation: ['Python fundamentals', 'NumPy & Pandas', 'Git & GitHub'],
    core: ['Statistics for ML', 'scikit-learn models', 'Neural networks with PyTorch', 'Model evaluation'],
    advanced: ['LLM apps & RAG', 'Serving models with APIs', 'MLOps basics'],
    projects: {
      starter: 'A data analysis notebook on a real dataset',
      mid: 'A prediction model with a simple web demo',
      advanced: 'A document question-answering app using an LLM'
    }
  },
  'Cyber Security': {
    label: 'Cyber Security',
    role: 'Security Analyst',
    courseId: 'coc-cyber',
    language: 'Python',
    foundation: ['Networking basics', 'Linux command line', 'Python scripting'],
    core: ['Web application security (OWASP Top 10)', 'Vulnerability assessment', 'Security tools (Burp, Nmap, Wireshark)'],
    advanced: ['Penetration testing practice labs', 'SOC monitoring & incident response', 'Writing security reports'],
    projects: {
      starter: 'A home lab with a vulnerable practice VM',
      mid: 'A security audit report of a test web app',
      advanced: 'An automated vulnerability scanner script'
    }
  },
  DSA: {
    label: 'Data Structures & Algorithms',
    role: 'Software Development Engineer',
    courseId: 'coc-dsa',
    language: 'Java, C++ or Python',
    foundation: ['One language in depth', 'Complexity (Big-O)', 'Git & GitHub'],
    core: ['Arrays, strings & hashing', 'Trees & graphs', 'Recursion & dynamic programming'],
    advanced: ['Timed problem solving', 'System design basics', 'Mock interviews'],
    projects: {
      starter: 'A solved-problems repository with notes',
      mid: 'A visual algorithm simulator',
      advanced: 'A small search engine or cache built from scratch'
    }
  },
  DevOps: {
    label: 'DevOps & Cloud',
    role: 'DevOps / Cloud Engineer',
    courseId: 'coc-devops',
    language: 'Python & Bash',
    foundation: ['Linux command line', 'Networking basics', 'Git & GitHub'],
    core: ['Docker', 'CI/CD with GitHub Actions', 'AWS fundamentals'],
    advanced: ['Kubernetes', 'Terraform', 'Monitoring with Prometheus & Grafana'],
    projects: {
      starter: 'Containerise a simple web app with Docker',
      mid: 'A CI/CD pipeline that tests and deploys on every push',
      advanced: 'A Kubernetes deployment with monitoring dashboards'
    }
  }
};

const GOAL_DOMAIN = {
  'Product SDE': 'DSA',
  'AI Engineer': 'AI&ML',
  'Cyber Specialist': 'Cyber Security',
  'SaaS Founder': 'FSD'
};

const GOAL_ROLE = {
  'Product SDE': 'Software Development Engineer',
  'AI Engineer': 'Machine Learning Engineer',
  'Cyber Specialist': 'Security Analyst',
  'SaaS Founder': 'Full Stack Product Builder'
};

const YEAR_MONTHS_LEFT = { '1st Year': 36, '2nd Year': 30, '3rd Year': 18, '4th Year': 9, Graduate: 12 };

const OBSTACLE_FOCUS = {
  'No Roadmap': 'You said the biggest problem is not knowing what to learn first. Follow the stages below in order and finish each one before starting the next.',
  'Theoretical College': 'You said college feels too theoretical. Every stage below ends with something you build, so you learn by doing.',
  'Empty Portfolio': 'You said your GitHub is empty. Push code every week and finish each stage with a project on GitHub.',
  'Placement Fear': 'You said placements worry you. Your path includes regular problem solving and mock interviews well before placement season.'
};

const STYLE_TIP = {
  'Project First': 'Start each topic by building something small, then read the theory behind it.',
  'Mentor Guided': 'Learn in weekly sessions and get your code reviewed by a mentor each week.',
  'Internship Driven': 'Move to real tasks early — the internship stage starts as soon as your core skills are ready.'
};

const HOURS = {
  '4-6 Hours': { perWeek: 5, plan: '2 sessions a week: one to learn, one to build.' },
  '8-10 Hours': { perWeek: 9, plan: '3 sessions a week: one to learn, two to build.' },
  '12+ Hours': { perWeek: 13, plan: '4–5 sessions a week, with a longer build session at the weekend.' }
};

const LEVEL_TEXT = {
  Beginner: 'You are starting from zero — that is fine. The first stage covers the basics step by step.',
  'Syntax Basics': 'You know basic syntax, so the foundation stage is shorter and focuses on writing real programs.',
  'Lab Level': 'You have written lab programs, so you will move quickly through the basics.',
  Intermediate: 'You can already write logic, so you skip the basics and start with core skills.'
};

const monthLabel = (a, b) => (a === b ? `Month ${a}` : `Months ${a}–${b}`);

export const buildCareerPath = (answers = {}, courses = []) => {
  const flagship = answers.passionDomain === '1Year Flagship';
  const domainKey = flagship ? 'FSD' : DOMAINS[answers.passionDomain] ? answers.passionDomain : GOAL_DOMAIN[answers.dreamGoal] || 'FSD';
  const domain = DOMAINS[domainKey];
  const goalDomainKey = GOAL_DOMAIN[answers.dreamGoal];
  const role = flagship ? 'Software Developer' : (goalDomainKey === domainKey && GOAL_ROLE[answers.dreamGoal]) || domain.role;

  // How many months to plan for
  const yearLeft = YEAR_MONTHS_LEFT[answers.year] || 12;
  let months =
    answers.targetTimeline === '3-6 Months' ? 6 : answers.targetTimeline === '1 Year' ? 12 : yearLeft;
  months = Math.max(4, Math.min(months, yearLeft));
  const hours = HOURS[answers.weeklyHours] || HOURS['8-10 Hours'];

  const level = answers.codingLevel || 'Beginner';
  const experience = answers.projectExperience || 'None';
  const lateYear = ['3rd Year', '4th Year', 'Graduate'].includes(answers.year);
  const longPlan = months >= 24;
  const needsPlacement =
    longPlan || lateYear || answers.dreamGoal === 'Product SDE' || answers.biggestObstacle === 'Placement Fear';

  // Stages with relative weights
  const stages = [];
  if (level !== 'Intermediate') {
    stages.push({
      key: 'foundation',
      title: `Foundations in ${domain.language}`,
      weight: level === 'Beginner' ? 3 : level === 'Syntax Basics' ? 2 : 1,
      skills: domain.foundation,
      outcome: `Write small programs on your own and keep all your code on GitHub.`
    });
  }
  stages.push({
    key: 'core',
    title: `Core ${domain.label} skills`,
    weight: 3,
    skills: domain.core,
    outcome: `Build: ${experience === 'Deployed Apps' ? domain.projects.mid : domain.projects.starter}.`
  });
  stages.push({
    key: 'projects',
    title: 'Real projects',
    weight: experience === 'Deployed Apps' ? 2 : 3,
    skills: domain.advanced,
    outcome: `Build and deploy: ${experience === 'None' || experience === 'Tutorial Clones' ? domain.projects.mid : domain.projects.advanced}.`
  });
  if (longPlan || answers.year !== '1st Year' || answers.learningStyle === 'Internship Driven') {
    stages.push({
      key: 'internship',
      title: 'Internship experience',
      weight: 2,
      skills: ['Working on a real codebase', 'Code reviews & pull requests', 'Working in a team'],
      outcome: 'Complete an internship with Sakith Harvan Technologies and get an internship certificate.'
    });
  }
  if (needsPlacement) {
    stages.push({
      key: 'placement',
      title: 'Placement preparation',
      weight: 2,
      skills: ['Daily problem solving', 'Resume & GitHub profile', 'Mock technical interviews'],
      outcome: 'Be ready for campus and off-campus interviews.'
    });
  }

  // Spread the months across the stages: every stage gets at least one month,
  // the rest is shared by weight (largest remainder), so ranges never overlap.
  months = Math.max(months, stages.length);
  const totalWeight = stages.reduce((n, s) => n + s.weight, 0);
  const spare = months - stages.length;
  const exact = stages.map((s) => (s.weight / totalWeight) * spare);
  const spans = exact.map((x) => 1 + Math.floor(x));
  let left = months - spans.reduce((a, b) => a + b, 0);
  exact
    .map((x, i) => [x - Math.floor(x), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left > 0) {
        spans[i] += 1;
        left -= 1;
      }
    });
  let cursor = 1;
  stages.forEach((s, i) => {
    s.when = monthLabel(cursor, cursor + spans[i] - 1);
    cursor += spans[i];
  });

  // Notes
  const notes = [];
  if (OBSTACLE_FOCUS[answers.biggestObstacle]) notes.push(OBSTACLE_FOCUS[answers.biggestObstacle]);
  if (goalDomainKey && goalDomainKey !== domainKey && !flagship) {
    notes.push(
      `Your interest is ${domain.label}, but your goal points to ${DOMAINS[goalDomainKey].label}. Start with ${domain.label}; we have also suggested a ${DOMAINS[goalDomainKey].label} course for later.`
    );
  }
  if (months <= 6 && hours.perWeek < 8) {
    notes.push('Six months with 4–6 hours a week is tight. If you can, give 8–10 hours a week or allow more time.');
  }

  // Course recommendations (only courses that exist)
  const byId = Object.fromEntries(courses.map((c) => [c.id, c]));
  const picks = [];
  const add = (id, reason) => {
    if (byId[id] && !picks.some((p) => p.course.id === id)) picks.push({ course: byId[id], reason });
  };
  if (flagship) add('coc-1year-flagship', 'You chose the complete one-year program.');
  add(domain.courseId, `Matches your interest in ${domain.label}.`);
  if (goalDomainKey && goalDomainKey !== domainKey) add(DOMAINS[goalDomainKey].courseId, `Matches your goal: ${GOAL_ROLE[answers.dreamGoal]}.`);
  if (needsPlacement && domainKey !== 'DSA') add('coc-dsa', 'Helps you prepare for coding interviews.');
  if (!flagship && ['1st Year', '2nd Year'].includes(answers.year) && answers.targetTimeline === 'Full College') {
    add('coc-1year-flagship', 'Covers programming, DSA and full stack in one year.');
  }

  return {
    role,
    domain: domain.label,
    months,
    hoursPerWeek: answers.weeklyHours || '8-10 Hours',
    startingPoint: LEVEL_TEXT[level],
    weeklyPlan: hours.plan,
    styleTip: STYLE_TIP[answers.learningStyle] || STYLE_TIP['Project First'],
    stages,
    skills: [...new Set([...domain.foundation, ...domain.core, ...domain.advanced])],
    projects: [domain.projects.starter, domain.projects.mid, domain.projects.advanced],
    notes,
    recommendations: picks.slice(0, 3)
  };
};

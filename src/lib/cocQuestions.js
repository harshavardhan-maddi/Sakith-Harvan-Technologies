// Course of Career career-path questions (shared by the public page and admin).

export const QUESTIONS = [
  {
    id: 'branch',
    question: 'What are you studying?',
    options: [
      { label: 'CSE', value: 'CSE' },
      { label: 'AI & ML', value: 'AIML' },
      { label: 'Data Science / AI & DS', value: 'Data Science' },
      { label: 'Cyber Security', value: 'Cyber Security' },
      { label: 'IoT', value: 'IOT' },
      { label: 'ECE, EEE, Mech, Civil or other engineering', value: 'Other Engineering' },
      { label: 'BCA, B.Sc, MCA or another degree', value: 'BCA / Degree' }
    ]
  },
  {
    id: 'year',
    question: 'Which year are you in?',
    options: [
      { label: '1st year', value: '1st Year' },
      { label: '2nd year', value: '2nd Year' },
      { label: '3rd year', value: '3rd Year' },
      { label: '4th year', value: '4th Year' },
      { label: 'Graduated', value: 'Graduate' }
    ]
  },
  {
    id: 'codingLevel',
    question: 'How comfortable are you with coding?',
    options: [
      { label: 'I have never written code', value: 'Beginner' },
      { label: 'I know basic syntax (C, Java or Python)', value: 'Syntax Basics' },
      { label: 'I have written college lab programs', value: 'Lab Level' },
      { label: 'I can write logic on my own', value: 'Intermediate' }
    ]
  },
  {
    id: 'passionDomain',
    question: 'Which area interests you most?',
    options: [
      { label: 'Web development (full stack)', value: 'FSD' },
      { label: 'AI & machine learning', value: 'AI&ML' },
      { label: 'Cyber security', value: 'Cyber Security' },
      { label: 'Data structures & algorithms', value: 'DSA' },
      { label: 'Cloud & DevOps', value: 'DevOps' },
      { label: 'A complete one-year program', value: '1Year Flagship' }
    ]
  },
  {
    id: 'biggestObstacle',
    question: 'What is holding you back right now?',
    options: [
      { label: 'I do not know what to learn first', value: 'No Roadmap' },
      { label: 'College is too theoretical', value: 'Theoretical College' },
      { label: 'I have no projects to show', value: 'Empty Portfolio' },
      { label: 'I am worried about placements', value: 'Placement Fear' }
    ]
  },
  {
    id: 'weeklyHours',
    question: 'How many hours a week can you give alongside college?',
    options: [
      { label: '4–6 hours', value: '4-6 Hours' },
      { label: '8–10 hours', value: '8-10 Hours' },
      { label: '12 hours or more', value: '12+ Hours' }
    ]
  },
  {
    id: 'projectExperience',
    question: 'What have you built so far?',
    options: [
      { label: 'Nothing yet', value: 'None' },
      { label: 'Projects by following tutorials', value: 'Tutorial Clones' },
      { label: 'A mini project of my own', value: 'Mini Project' },
      { label: 'An app that is live on the internet', value: 'Deployed Apps' }
    ]
  },
  {
    id: 'targetTimeline',
    question: 'When do you want to be job-ready?',
    options: [
      { label: 'In 3–6 months', value: '3-6 Months' },
      { label: 'In about a year', value: '1 Year' },
      { label: 'By the end of college', value: 'Full College' }
    ]
  },
  {
    id: 'learningStyle',
    question: 'How do you learn best?',
    options: [
      { label: 'Building first, theory after', value: 'Project First' },
      { label: 'Step by step with a mentor', value: 'Mentor Guided' },
      { label: 'Working on real tasks', value: 'Internship Driven' }
    ]
  },
  {
    id: 'dreamGoal',
    question: 'What would you like to become?',
    options: [
      { label: 'Software developer at a product company', value: 'Product SDE' },
      { label: 'AI / ML engineer', value: 'AI Engineer' },
      { label: 'Cyber security analyst', value: 'Cyber Specialist' },
      { label: 'Founder of my own product', value: 'SaaS Founder' }
    ]
  }
];

// Readable text for a stored answer value, e.g. ('dreamGoal', 'Product SDE') -> 'Software developer at a product company'.
export const answerLabel = (id, value) =>
  QUESTIONS.find((q) => q.id === id)?.options.find((o) => o.value === value)?.label || value || '';

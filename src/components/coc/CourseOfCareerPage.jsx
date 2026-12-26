import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, RotateCcw, Loader2, CheckCircle2, Info } from 'lucide-react';
import {
  getStoredCOCCourses,
  submitCourseInterest,
  isValidInterestEmail,
  isValidInterestMobile
} from '../../lib/cocStore';
import { buildCareerPath } from '../../lib/careerPath';
import { CocLanding, CourseCard, courseName } from './CocLanding';
import { useReveal } from './coc3d';
import { SuccessTick } from '../hackathons/SuccessTick';
import { MarqueeAnnouncement } from '../common/MarqueeAnnouncement';

const QUESTIONS = [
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

const YEAR_OPTIONS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Graduate'];
const CALL_TIMES = ['Any time', 'Morning (9 AM – 12 PM)', 'Afternoon (12 – 4 PM)', 'Evening (4 – 8 PM)'];

export const CourseOfCareerPage = () => {
  const [courses] = useState(() => {
    try {
      return getStoredCOCCourses();
    } catch {
      return [];
    }
  });
  // 'landing' | 'quiz' | 'path' | 'interest' | 'done'
  const [view, setView] = useState('landing');
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [interestCourse, setInterestCourse] = useState(null);
  const [backTo, setBackTo] = useState('landing');
  const [submitted, setSubmitted] = useState(null);

  const quizDone = QUESTIONS.every((q) => answers[q.id]);
  const path = useMemo(() => (quizDone ? buildCareerPath(answers, courses) : null), [answers, courses, quizDone]);
  const pageRef = useReveal([view]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view, qIndex]);

  const startQuiz = () => {
    setAnswers({});
    setQIndex(0);
    setView('quiz');
  };

  const answer = (id, value) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    if (qIndex < QUESTIONS.length - 1) setQIndex(qIndex + 1);
    else setView('path');
  };

  const openInterest = (course, from) => {
    setInterestCourse(course);
    setBackTo(from);
    setView('interest');
  };

  return (
    <div ref={pageRef} className="min-h-screen bg-slate-50 text-slate-800 pt-20 w-full max-w-full overflow-x-hidden">
      <MarqueeAnnouncement page="coc" />

      {view === 'landing' && (
        <div key="landing" className="coc-view">
          <CocLanding courses={courses} onStartQuiz={startQuiz} onInterested={(c) => openInterest(c, 'landing')} />
        </div>
      )}

      {view === 'quiz' && (
        <QuizView
          index={qIndex}
          answers={answers}
          onAnswer={answer}
          onBack={() => (qIndex > 0 ? setQIndex(qIndex - 1) : setView('landing'))}
          onExit={() => setView('landing')}
        />
      )}

      {view === 'path' && path && (
        <PathView
          path={path}
          answers={answers}
          onRetake={startQuiz}
          onInterested={(c) => openInterest(c, 'path')}
          onHome={() => setView('landing')}
        />
      )}

      {view === 'interest' && (
        <InterestView
          courses={courses}
          initialCourse={interestCourse}
          answers={answers}
          careerRole={path?.role || ''}
          onBack={() => setView(backTo)}
          onDone={(result) => {
            setSubmitted(result);
            setView('done');
          }}
        />
      )}

      {view === 'done' && submitted && (
        <DoneView submitted={submitted} onHome={() => setView('landing')} />
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Quiz                                                                */
/* ------------------------------------------------------------------ */
const QuizView = ({ index, answers, onAnswer, onBack, onExit }) => {
  const q = QUESTIONS[index];
  const chosen = answers[q.id];
  return (
    <div className="coc-view coc-dark coc-quiz-bg min-h-screen pt-12 pb-20 px-4 sm:px-6">
      <div className="max-w-3xl w-full mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button type="button" onClick={onBack} className="text-sm text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-300">
              Question <strong className="text-white">{index + 1}</strong> of {QUESTIONS.length}
            </span>
            <button type="button" onClick={onExit} className="text-sm text-slate-400 hover:text-white cursor-pointer">Exit</button>
          </div>
        </div>
        <div className="coc-progress" role="progressbar" aria-valuemin={0} aria-valuemax={QUESTIONS.length} aria-valuenow={index + 1}>
          <span style={{ width: `${((index + 1) / QUESTIONS.length) * 100}%` }} />
        </div>
        <div key={q.id} className="coc-q coc-q-card space-y-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-white leading-snug">{q.question}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {q.options.map((o, i) => (
              <button
                key={o.value}
                type="button"
                onClick={() => onAnswer(q.id, o.value)}
                className={`coc-opt ${chosen === o.value ? 'is-chosen' : ''}`}
                style={{ '--i': i }}
              >
                <span>{o.label}</span>
                <ChevronRight className="w-4 h-4 coc-opt-arrow" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Career path                                                         */
/* ------------------------------------------------------------------ */
const PathView = ({ path, answers, onRetake, onInterested, onHome }) => {
  const profile = [answers.branch, answers.year === 'Graduate' ? 'Graduated' : answers.year, `${path.hoursPerWeek.replace(' Hours', ' hrs')} a week`]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="coc-view pt-10 pb-20 px-4 sm:px-6">
      <div className="max-w-5xl w-full mx-auto space-y-8">
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={onHome} className="text-sm text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Course of Career
          </button>
          <button type="button" onClick={onRetake} className="text-sm font-semibold text-blue-700 hover:text-blue-800 flex items-center gap-1.5 cursor-pointer">
            <RotateCcw className="w-4 h-4" /> Answer again
          </button>
        </div>

        <div className="coc-dark coc-score" data-reveal>
          <p className="text-sm font-semibold text-blue-300">Your career path</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white mt-1">{path.role}</h1>
          <p className="text-sm text-slate-300 mt-2">{profile}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6">
            {[
              ['Focus', path.domain],
              ['Plan length', `${path.months} months`],
              ['Stages', path.stages.length]
            ].map(([k, v]) => (
              <div key={k} className="coc-score-panel">
                <span className="block text-xs text-slate-300">{k}</span>
                <span className="block text-sm font-bold text-white mt-0.5">{v}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="coc-card p-6 space-y-3" data-reveal>
          <h2 className="text-lg font-bold text-slate-900">Where you start</h2>
          <p className="text-sm text-slate-700 leading-relaxed">{path.startingPoint}</p>
          {path.notes.map((n) => (
            <p key={n} className="flex gap-2 text-sm text-slate-700 leading-relaxed">
              <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" /> <span>{n}</span>
            </p>
          ))}
        </div>

        <div className="coc-card p-6 sm:p-8" data-reveal>
          <h2 className="text-lg font-bold text-slate-900 mb-6">Your plan, stage by stage</h2>
          <ol className="coc-path">
            {path.stages.map((s, i) => (
              <li key={s.key} className="coc-path-step" data-reveal style={{ '--d': `${i * 90}ms` }}>
                <span className="coc-path-dot">{i + 1}</span>
                <div className="space-y-2">
                  <p className="text-xs font-bold text-blue-700 uppercase tracking-wide">{s.when}</p>
                  <h3 className="text-base font-bold text-slate-900">{s.title}</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {s.skills.map((k) => <span key={k} className="coc-tag">{k}</span>)}
                  </div>
                  <p className="text-sm text-slate-600 flex gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /> <span>{s.outcome}</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="coc-card p-6 space-y-3" data-reveal>
            <h2 className="text-lg font-bold text-slate-900">Your weekly routine</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{path.weeklyPlan}</p>
            <p className="text-sm text-slate-700 leading-relaxed">{path.styleTip}</p>
          </div>
          <div className="coc-card p-6 space-y-3" data-reveal style={{ '--d': '90ms' }}>
            <h2 className="text-lg font-bold text-slate-900">Projects you will build</h2>
            <ol className="space-y-2.5">
              {path.projects.map((p, i) => (
                <li key={p} className="flex gap-3 text-sm text-slate-700">
                  <span className="coc-step-num coc-step-num-sm">{i + 1}</span>
                  <span className="pt-0.5">{p}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {path.recommendations.length > 0 && (
          <div className="space-y-6 pt-4">
            <header className="coc-head" data-reveal>
              <h2>Courses for your path</h2>
              <p>Pick a course and tell us you are interested — our team will call you.</p>
            </header>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {path.recommendations.map(({ course, reason }, i) => (
                <CourseCard key={course.id} course={course} reason={reason} onInterested={onInterested} delay={i * 90} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Interest form                                                       */
/* ------------------------------------------------------------------ */
const Field = ({ label, error, children }) => (
  <label className="block space-y-1.5">
    <span className="text-sm font-semibold text-slate-800">{label}</span>
    {children}
    {error && <span className="block text-xs font-semibold text-red-700">{error}</span>}
  </label>
);

const InterestView = ({ courses, initialCourse, answers, careerRole, onBack, onDone }) => {
  const [form, setForm] = useState({
    name: '',
    mobile: '',
    email: '',
    college: '',
    branch: answers.branch || '',
    year: answers.year || '',
    courseId: initialCourse?.id || '',
    callTime: 'Any time',
    message: ''
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };
  const cls = (k) => `coc-input ${errors[k] ? 'has-error' : ''}`;

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Please enter your full name.';
    if (!isValidInterestMobile(form.mobile)) next.mobile = 'Enter a valid 10-digit mobile number.';
    if (!isValidInterestEmail(form.email)) next.email = 'Enter a valid email address.';
    if (!form.college.trim()) next.college = 'Please enter your college.';
    if (!form.year) next.year = 'Please choose your year.';
    if (!form.courseId) next.courseId = 'Please choose a course.';
    setErrors(next);
    if (Object.keys(next).length) return;
    const course = courses.find((c) => c.id === form.courseId);
    setSaving(true);
    setSaveError('');
    try {
      const saved = await submitCourseInterest({ ...form, courseTitle: course ? courseName(course) : '', careerRole });
      onDone(saved);
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="coc-view pt-10 pb-20 px-4 sm:px-6">
      <div className="max-w-2xl w-full mx-auto space-y-6">
        <button type="button" onClick={onBack} className="text-sm text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <form onSubmit={submit} noValidate className="coc-card p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">I'm interested</h1>
            <p className="text-sm text-slate-600 mt-1">Share your details and our team will call you about the course.</p>
          </div>

          <Field label="Course" error={errors.courseId}>
            <select value={form.courseId} onChange={(e) => set('courseId', e.target.value)} className={cls('courseId')}>
              <option value="">Choose a course</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{courseName(c)}</option>)}
            </select>
          </Field>
          <Field label="Full name" error={errors.name}>
            <input value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" className={cls('name')} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Mobile number" error={errors.mobile}>
              <input value={form.mobile} onChange={(e) => set('mobile', e.target.value)} inputMode="tel" autoComplete="tel" placeholder="10-digit number" className={cls('mobile')} />
            </Field>
            <Field label="Email" error={errors.email}>
              <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" className={cls('email')} />
            </Field>
          </div>
          <Field label="College" error={errors.college}>
            <input value={form.college} onChange={(e) => set('college', e.target.value)} className={cls('college')} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Branch / course of study">
              <input value={form.branch} onChange={(e) => set('branch', e.target.value)} placeholder="e.g. CSE" className="coc-input" />
            </Field>
            <Field label="Year" error={errors.year}>
              <select value={form.year} onChange={(e) => set('year', e.target.value)} className={cls('year')}>
                <option value="">Choose</option>
                {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y === 'Graduate' ? 'Graduated' : y}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Best time to call">
            <select value={form.callTime} onChange={(e) => set('callTime', e.target.value)} className="coc-input">
              {CALL_TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Anything you want to ask? (optional)">
            <textarea value={form.message} onChange={(e) => set('message', e.target.value.slice(0, 500))} rows={3} className="coc-input resize-none" />
          </Field>

          {saveError && <p className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{saveError}</p>}

          <button type="submit" disabled={saving} className="coc-btn-solid w-full disabled:opacity-60">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving ? 'Sending…' : 'Submit'}
            {!saving && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* All the best                                                        */
/* ------------------------------------------------------------------ */
const DoneView = ({ submitted, onHome }) => {
  const when = submitted.callTime && submitted.callTime !== 'Any time' ? ` in the ${submitted.callTime.split(' ')[0].toLowerCase()}` : '';
  return (
    <div className="coc-view min-h-[75vh] flex items-center justify-center px-4 py-16 bg-white">
      <div className="max-w-md w-full text-center space-y-5" role="status" aria-live="polite">
        <SuccessTick />
        <h1 className="text-3xl font-extrabold text-slate-900">All the best, {submitted.name.split(' ')[0]}!</h1>
        <p className="text-base text-slate-600 leading-relaxed">
          Thank you for your interest{submitted.courseTitle ? ' in ' : ''}
          {submitted.courseTitle && <strong className="text-slate-900">{submitted.courseTitle}</strong>}. Our team will call you on{' '}
          <strong className="text-slate-900">{submitted.mobile}</strong>{when}. Please wait for our call.
        </p>
        <button type="button" onClick={onHome} className="coc-btn-solid mx-auto">
          Back to Course of Career
        </button>
      </div>
    </div>
  );
};

export default CourseOfCareerPage;

import React from 'react';
import { ArrowRight, ListChecks, Route, PhoneCall, GraduationCap, Layers, Rocket, Briefcase, Clock, CalendarDays } from 'lucide-react';
import { useReveal, TiltCard, CareerStack3D } from './coc3d';

// Plain one-line summaries for each course (shown instead of marketing copy).
export const COURSE_SUMMARY = {
  'coc-fsd': 'Build and deploy web applications with React, Node.js and SQL databases.',
  'coc-aiml': 'Learn Python, machine learning and deep learning, and build AI applications.',
  'coc-cyber': 'Learn networking, web security and security testing through hands-on labs.',
  'coc-dsa': 'Practise data structures and algorithms for coding interviews.',
  'coc-devops': 'Learn Linux, Docker, CI/CD pipelines, cloud and Kubernetes.',
  'coc-1year-flagship': 'One year covering Python, DSA, full stack development and an internship.'
};
export const courseSummary = (c) => COURSE_SUMMARY[c.id] || c.tagline || '';
const COURSE_NAME = {
  'coc-dsa': 'Data Structures & Algorithms',
  'coc-1year-flagship': 'One-Year Career Program'
};
export const courseName = (c) => COURSE_NAME[c.id] || (c.shortTitle || c.title || '').replace(/\s*\([^)]*\)\s*$/, '');
const plain = (v) => (v || '').replace(/\s*\([^)]*\)/g, '').trim();

const STEPS = [
  { icon: ListChecks, title: 'Answer 10 questions', text: 'Your branch, year, current level, interests and the time you have.' },
  { icon: Route, title: 'Get your career path', text: 'A month-by-month plan with the skills, projects and courses that fit you.' },
  { icon: PhoneCall, title: 'Talk to our team', text: 'Pick a course and fill a short form. We call you to plan the next steps.' }
];

const YEARS = [
  { title: '1st Year', icon: GraduationCap, focus: 'Foundations', text: 'Learn your first programming language, problem solving and Git.' },
  { title: '2nd Year', icon: Layers, focus: 'Domain skills', text: 'Choose a domain — web, AI, security or cloud — and build small projects.' },
  { title: '3rd Year', icon: Rocket, focus: 'Projects & internship', text: 'Build larger projects and work on a real codebase during an internship.' },
  { title: '4th Year', icon: Briefcase, focus: 'Placement ready', text: 'Polish your portfolio and resume, and practise technical interviews.' }
];

export const CourseCard = ({ course, reason, onInterested, delay = 0 }) => (
  <TiltCard className="coc-card flex flex-col" data-reveal style={{ '--d': `${delay}ms` }} max={5}>
    <div className="p-6 space-y-4 flex-1">
      <div>
        <h3 className="text-lg font-bold text-slate-900">{courseName(course)}</h3>
        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{courseSummary(course)}</p>
      </div>
      {reason && <p className="coc-reason">{reason}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
        {course.duration && (
          <span className="flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5 text-slate-500" />{plain(course.duration)}</span>
        )}
        {course.hoursPerWeek && (
          <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-slate-500" />{plain(course.hoursPerWeek).replace(/hours?/i, 'hrs')} a week</span>
        )}
      </div>
      {course.tools?.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {course.tools.slice(0, 6).map((t) => (
            <span key={t} className="coc-tag">{t}</span>
          ))}
        </div>
      )}
    </div>
    <div className="px-6 pb-6">
      <button type="button" onClick={() => onInterested(course)} className="coc-btn-solid w-full">
        I'm interested <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  </TiltCard>
);

export const CocLanding = ({ courses, onStartQuiz, onInterested }) => {
  const rootRef = useReveal([courses.length]);

  return (
    <div ref={rootRef}>
      {/* Hero */}
      <section id="hero" className="coc-dark coc-hero relative overflow-hidden px-4 sm:px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
        <div className="coc-hero-grid" aria-hidden="true" />
        <div className="container-custom max-w-6xl mx-auto relative z-10 grid lg:grid-cols-[1.1fr_0.9fr] gap-10 lg:gap-8 items-center">
          <div className="space-y-6 text-center lg:text-left">
            <p className="coc-rise text-sm font-semibold text-blue-300" style={{ '--d': '0ms' }}>Course of Career</p>
            <h1 className="coc-rise text-4xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight leading-[1.08] text-white" style={{ '--d': '80ms' }}>
              Plan your career while you are still in college.
            </h1>
            <p className="coc-rise text-base sm:text-lg text-slate-300 max-w-xl mx-auto lg:mx-0 leading-relaxed" style={{ '--d': '160ms' }}>
              Answer 10 short questions and get a career path made for your branch, year and goals — with the
              skills to learn, projects to build and the course that fits you.
            </p>
            <div className="coc-rise flex flex-col sm:flex-row gap-3 justify-center lg:justify-start" style={{ '--d': '240ms' }}>
              <button type="button" onClick={onStartQuiz} className="coc-btn-primary">
                Get my career path <ArrowRight className="w-5 h-5 coc-btn-arrow" />
              </button>
              <button
                type="button"
                onClick={() => document.getElementById('coc-courses')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="coc-btn-ghost"
              >
                View courses
              </button>
            </div>
            <p className="coc-rise text-xs text-slate-400" style={{ '--d': '300ms' }}>Takes about 2 minutes. No sign-up needed.</p>
          </div>
          <div className="coc-rise" style={{ '--d': '200ms' }}>
            <CareerStack3D />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="coc-section bg-white px-4 sm:px-6">
        <div className="container-custom max-w-6xl mx-auto space-y-10">
          <header className="coc-head" data-reveal>
            <h2>How it works</h2>
          </header>
          <div className="grid gap-5 md:grid-cols-3">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <TiltCard key={s.title} className="coc-card p-6 space-y-3" data-reveal style={{ '--d': `${i * 100}ms` }} max={5}>
                  <div className="flex items-center gap-3">
                    <span className="coc-step-num">{i + 1}</span>
                    <Icon className="w-5 h-5 text-blue-700" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{s.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{s.text}</p>
                </TiltCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* Four years */}
      <section className="coc-section bg-slate-50 px-4 sm:px-6">
        <div className="container-custom max-w-6xl mx-auto space-y-10">
          <header className="coc-head" data-reveal>
            <h2>One plan across your college years</h2>
            <p>Join in any year — 1st to 4th, or after graduating. Your path starts from where you are today.</p>
          </header>
          <div className="coc-timeline">
            <div className="coc-timeline-line" data-reveal aria-hidden="true" />
            {YEARS.map((y, i) => {
              const Icon = y.icon;
              return (
                <TiltCard key={y.title} className="coc-card coc-year p-6 space-y-3" data-reveal style={{ '--d': `${i * 100}ms` }} max={5}>
                  <div className="coc-year-icon"><Icon className="w-5 h-5" /></div>
                  <h3 className="text-lg font-bold text-slate-900">{y.title}</h3>
                  <p className="text-sm font-semibold text-blue-700">{y.focus}</p>
                  <p className="text-sm text-slate-600 leading-relaxed">{y.text}</p>
                </TiltCard>
              );
            })}
          </div>
          <p className="text-center text-sm text-slate-600" data-reveal>
            Open to B.Tech (all branches), B.Sc, BCA, B.Com, diploma and other degree students.
          </p>
        </div>
      </section>

      {/* Courses */}
      <section id="coc-courses" className="coc-section bg-white px-4 sm:px-6 scroll-mt-24">
        <div className="container-custom max-w-6xl mx-auto space-y-10">
          <header className="coc-head" data-reveal>
            <h2>Courses</h2>
            <p>Not sure which one? Get your career path first and we will suggest the right course.</p>
          </header>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course, i) => (
              <CourseCard key={course.id} course={course} onInterested={onInterested} delay={(i % 3) * 90} />
            ))}
          </div>
          <div className="text-center" data-reveal>
            <button type="button" onClick={onStartQuiz} className="coc-btn-outline">
              Get my career path <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default CocLanding;

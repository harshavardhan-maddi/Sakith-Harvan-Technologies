import React, { useState } from 'react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { TrustIntro } from './components/TrustIntro';
import { ServicesGrid } from './components/ServicesGrid';
import { SaaSShowcase } from './components/SaaSShowcase';
import { WorkshopsSection } from './components/WorkshopsSection';
import { SolutionsSection } from './components/SolutionsSection';
import { FoundersSection } from './components/FoundersSection';
import { FAQSection } from './components/FAQSection';
import { ConsultationBooking } from './components/ConsultationBooking';
import { IntroSplash } from './components/IntroSplash';
import { PWAInstallCard } from './components/PWAInstallCard';
import { Footer } from './components/Footer';
import { Calendar, X, CheckCircle2, PhoneCall } from 'lucide-react';
import { InternshipsPage } from './components/internships/InternshipsPage';
import { CourseOfCareerPage } from './components/coc/CourseOfCareerPage';
import { HackathonsPage } from './components/hackathons/HackathonsPage';
import { WorkshopSessionsPage } from './components/workshop/WorkshopSessionsPage';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DialogHost } from './components/DialogHost';
import { OrbitAssistant } from './components/orbit/OrbitAssistant';

// Lazy load large modals for instant page loading
const RequirementFormModal = React.lazy(() =>
  import('./components/RequirementFormModal').then((m) => ({ default: m.RequirementFormModal }))
);
const WorkshopBookingModal = React.lazy(() =>
  import('./components/WorkshopBookingModal').then((m) => ({ default: m.WorkshopBookingModal }))
);
const AdminPortalModal = React.lazy(() =>
  import('./components/AdminPortalModal').then((m) => ({ default: m.AdminPortalModal }))
);
const StaffPortalModal = React.lazy(() =>
  import('./components/StaffPortalModal').then((m) => ({ default: m.StaffPortalModal }))
);

const TAB_PATHS = {
  home: '/',
  internships: '/internships',
  coc: '/course-of-career',
  hackathons: '/hackathons',
  workshop: '/workshops',
  services: '/services',
  solutions: '/solutions',
  about: '/about',
  faqs: '/faqs'
};
const TAB_TITLES = {
  internships: 'Internships',
  coc: 'Course of Career',
  hackathons: 'Hackathons',
  workshop: 'Workshops',
  services: 'Services',
  solutions: 'Solutions',
  about: 'About',
  faqs: 'FAQs'
};
const DEFAULT_TITLE = 'Sakith Harvan Technologies | Enterprise Software & Digital Solutions';

const tabFromPath = (pathname) => {
  const clean = (pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  const match = Object.entries(TAB_PATHS).find(([, path]) => path === clean);
  if (!match && clean.startsWith('/hackathons/')) return 'hackathons'; // e.g. /hackathons/register/:id (QR link)
  return match ? match[0] : 'home';
};
// Deep links that belong to a page and must stay in the address bar.
const isDeepLink = (tab, pathname) => tab === 'hackathons' && /^\/hackathons\/register\/[^/]+\/?$/i.test(pathname);

export default function App() {
  const [showSplash, setShowSplash] = useState(() => {
    return !sessionStorage.getItem('sh_intro_seen');
  });
  const [activeTab, setActiveTab] = useState(() => tabFromPath(window.location.pathname));

  const isFirstUrlSync = React.useRef(true);

  // Keep the URL in sync with the open page, e.g. /workshops, /internships.
  React.useEffect(() => {
    const path = TAB_PATHS[activeTab] || '/';
    if (window.location.pathname !== path && !isDeepLink(activeTab, window.location.pathname)) {
      // First render (e.g. an unknown link) replaces the entry instead of adding a history step.
      const method = isFirstUrlSync.current ? 'replaceState' : 'pushState';
      window.history[method]({ tab: activeTab }, '', path + window.location.search);
    }
    isFirstUrlSync.current = false;
    document.title = activeTab === 'home' ? DEFAULT_TITLE : `${TAB_TITLES[activeTab]} | Sakith Harvan Technologies`;
  }, [activeTab]);

  React.useEffect(() => {
    const onPopState = () => setActiveTab(tabFromPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [isConsultationModalOpen, setIsConsultationModalOpen] = useState(false);
  const [isRequirementModalOpen, setIsRequirementModalOpen] = useState(false);
  const [requirementInitialProduct, setRequirementInitialProduct] = useState('');

  // Staff Portal (Employee & Intern Login) State
  const [isStaffPortalOpen, setIsStaffPortalOpen] = useState(false);
  const [staffPortalRole, setStaffPortalRole] = useState('employee'); // 'employee' or 'intern'
  const [staffInitialUser, setStaffInitialUser] = useState(null);

  const handleOpenEmpLogin = (user) => {
    setIsAdminPortalOpen(false);
    setStaffPortalRole('employee');
    setStaffInitialUser(user);
    setIsStaffPortalOpen(true);
  };

  const handleOpenInternLogin = (user) => {
    setIsAdminPortalOpen(false);
    setStaffPortalRole('intern');
    setStaffInitialUser(user);
    setIsStaffPortalOpen(true);
  };

  // Website Theme (Light / Dark Mode Toggle)
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('sh_theme') || 'light';
  });

  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('sh_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Dedicated Workshop Scheduling Modal State
  const [isWorkshopModalOpen, setIsWorkshopModalOpen] = useState(false);
  const [selectedWorkshopTitle, setSelectedWorkshopTitle] = useState('');

  const [isAdminPortalOpen, setIsAdminPortalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const handleOpenRequirement = (options = {}) => {
    if (options.prefillCategory) {
      setRequirementInitialProduct(options.prefillCategory);
    } else if (options.productName) {
      setRequirementInitialProduct(options.productName);
    } else {
      setRequirementInitialProduct('');
    }
    setIsRequirementModalOpen(true);
  };

  const handleBookWorkshop = (workshop) => {
    const title = typeof workshop === 'string' ? workshop : (workshop?.title || 'Technology Session');
    setSelectedWorkshopTitle(title);
    setIsWorkshopModalOpen(true);
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-slate-50 text-slate-800 selection:bg-blue-600 selection:text-white flex flex-col font-sans">
      <DialogHost />

      {/* Brand Intro Splash Animation */}
      {showSplash && <IntroSplash onFinish={() => setShowSplash(false)} />}

      {/* Fixed Header Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenConsultation={() => setIsConsultationModalOpen(true)}
        onOpenRequirement={() => handleOpenRequirement({})}
        onOpenAdmin={() => setIsAdminPortalOpen(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {/* Main Page Layout Sections */}
      <main className="flex-1 pb-20 lg:pb-0 w-full max-w-full overflow-x-hidden">
        {/* VIEW: HOME (Landing Page - strictly Home page only without services, solutions, or about) */}
        {activeTab === 'home' && (
          <>
            {/* Hero Banner Section */}
            <HeroSection
              onOpenConsultation={() => setIsConsultationModalOpen(true)}
              onNavigateServices={() => {
                setActiveTab('services');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenRequirement={handleOpenRequirement}
            />


            {/* Direct Consultation Section */}
            <section id="consultation-section" className="py-20 bg-white/80 relative border-t border-b border-slate-200/80 overflow-hidden">
              <div className="container-custom">
                <div className="max-w-4xl mx-auto text-center space-y-4 mb-10">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Direct Executive Consultation</span>
                  </div>
                  <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                    Book a Free <span className="text-gradient">30-Minute Technical Session</span>
                  </h2>
                  <p className="text-slate-600 text-sm max-w-2xl mx-auto">
                    Discuss your software scope, technical requirements, cloud deployment options, or campus software directly with Thoka Sai Krishna (Founder &amp; MD) or Maddi Harshavardhan (CEO &amp; Co-Founder).
                  </p>
                </div>

                <ConsultationBooking
                  onBookingComplete={(details) => {
                    showToast(`Consultation successfully booked! Reference: ${details.id}`);
                  }}
                />
              </div>
            </section>
          </>
        )}

        {/* VIEW: SERVICES */}
        {activeTab === 'services' && (
          <div className="pt-24 pb-16">
            <ServicesGrid
              onOpenRequirement={handleOpenRequirement}
              onOpenConsultation={() => setIsConsultationModalOpen(true)}
              onBookWorkshop={handleBookWorkshop}
              onNavigateSolutions={() => {
                setActiveTab('solutions');
                setTimeout(() => {
                  const el = document.getElementById('saas-platforms');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth' });
                  }
                }, 100);
              }}
            />
          </div>
        )}

        {/* VIEW: SOLUTIONS */}
        {activeTab === 'solutions' && (
          <div className="pt-24 pb-16">
            <SolutionsSection
              onOpenRequirement={handleOpenRequirement}
              onOpenConsultation={() => setIsConsultationModalOpen(true)}
            />
          </div>
        )}

        {/* VIEW: ABOUT */}
        {activeTab === 'about' && (
          <div className="pt-24 pb-16">
            <FoundersSection
              onOpenConsultation={() => setIsConsultationModalOpen(true)}
              onOpenRequirement={handleOpenRequirement}
            />
          </div>
        )}

        {/* VIEW: FAQS */}
        {activeTab === 'faqs' && (
          <div className="pt-24 pb-16">
            <FAQSection
              onOpenConsultation={() => setIsConsultationModalOpen(true)}
              onOpenRequirement={handleOpenRequirement}
            />
          </div>
        )}

        {/* VIEW: INTERNSHIPS */}
        {activeTab === 'internships' && (
          <InternshipsPage
            onOpenRequirement={handleOpenRequirement}
            onOpenConsultation={() => setIsConsultationModalOpen(true)}
          />
        )}

        {/* VIEW: COURSE OF CAREER (COC) */}
        {activeTab === 'coc' && (
          <ErrorBoundary>
            <CourseOfCareerPage
              onOpenRequirement={handleOpenRequirement}
              onOpenConsultation={() => setIsConsultationModalOpen(true)}
            />
          </ErrorBoundary>
        )}

        {/* VIEW: HACKATHONS */}
        {activeTab === 'hackathons' && (
          <ErrorBoundary>
            <HackathonsPage
              onOpenRequirement={handleOpenRequirement}
              onOpenConsultation={() => setIsConsultationModalOpen(true)}
            />
          </ErrorBoundary>
        )}

        {/* VIEW: WORKSHOP SESSIONS (student registration + payment) */}
        {activeTab === 'workshop' && (
          <ErrorBoundary>
            <WorkshopSessionsPage />
          </ErrorBoundary>
        )}
      </main>

      {/* Floating Requirement Button */}
      <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-30 flex items-center gap-3">
        <button
          onClick={() => handleOpenRequirement({})}
          className="btn-primary text-xs py-3 px-5 rounded-full shadow-xl shadow-blue-600/30 glow-blue border border-white/40 flex items-center gap-2"
        >
          <PhoneCall className="w-4 h-4 text-white animate-pulse" />
          <span className="hidden sm:inline font-bold">Submit Requirement</span>
        </button>
      </div>

      {/* MODALS */}
      {/* 1. Modal Consultation Booking */}
      {isConsultationModalOpen && (
        <div className="sheet-overlay z-50">
          <div className="sheet-panel glass-card p-6 sm:p-8 border border-blue-200 relative space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Schedule Technical Consultation</h3>
                <p className="text-xs text-slate-500">Direct booking session with engineering leadership.</p>
              </div>
              <button
                onClick={() => setIsConsultationModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ConsultationBooking
              onBookingComplete={(details) => {
                setIsConsultationModalOpen(false);
                showToast(`Consultation confirmed! Reference: ${details.id}`);
              }}
            />
          </div>
        </div>
      )}

      {/* 2. Modal Workshop Scheduling (Dedicated Clean Form) - Lazy loaded */}
      {isWorkshopModalOpen && (
        <React.Suspense fallback={null}>
          <WorkshopBookingModal
            isOpen={isWorkshopModalOpen}
            onClose={() => setIsWorkshopModalOpen(false)}
            workshopTitle={selectedWorkshopTitle}
            onSubmitSuccess={(data) => {
              showToast(`Workshop booking submitted! Reference Number: ${data.id}`);
            }}
          />
        </React.Suspense>
      )}

      {/* 3. Modal General Requirement Form - Lazy loaded */}
      {isRequirementModalOpen && (
        <React.Suspense fallback={null}>
          <RequirementFormModal
            isOpen={isRequirementModalOpen}
            onClose={() => setIsRequirementModalOpen(false)}
            initialProduct={requirementInitialProduct}
            onSubmitSuccess={(data) => {
              setIsRequirementModalOpen(false);
              showToast(`Requirement successfully submitted! Reference: ${data.id}`);
            }}
          />
        </React.Suspense>
      )}

      {/* 4. Modal Admin Lead Portal - Lazy loaded */}
      {isAdminPortalOpen && (
        <React.Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm">
              <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          <AdminPortalModal
            isOpen={isAdminPortalOpen}
            onClose={() => setIsAdminPortalOpen(false)}
            onOpenEmpLogin={handleOpenEmpLogin}
            onOpenInternLogin={handleOpenInternLogin}
          />
        </React.Suspense>
      )}

      {/* 5. Modal Employee & Intern Work Portal - Lazy loaded */}
      {isStaffPortalOpen && (
        <React.Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm">
              <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          <StaffPortalModal
            isOpen={isStaffPortalOpen}
            onClose={() => {
              setIsStaffPortalOpen(false);
              setStaffInitialUser(null);
            }}
            initialRole={staffPortalRole}
            initialUser={staffInitialUser}
            onOpenAdmin={() => setIsAdminPortalOpen(true)}
          />
        </React.Suspense>
      )}

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-white border border-blue-200 text-slate-800 text-xs px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 animate-in slide-in-from-right duration-300">
          <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-slate-400 hover:text-slate-700 ml-2">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Site Footer */}
      <Footer
        setActiveTab={setActiveTab}
        onOpenConsultation={() => setIsConsultationModalOpen(true)}
        onOpenRequirement={handleOpenRequirement}
        onOpenAdmin={() => setIsAdminPortalOpen(true)}
      />

      {/* Orbit — floating site assistant (text + voice), hidden inside internal portals */}
      <OrbitAssistant
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        openModal={
          isConsultationModalOpen ? 'consultation'
            : isRequirementModalOpen ? 'requirement'
            : isWorkshopModalOpen ? 'workshop'
            : null
        }
        hidden={showSplash || isAdminPortalOpen || isStaffPortalOpen}
      />

      {/* Native Mobile App Bottom Navigation Bar (Active on Mobile Screens & PWA) */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenConsultation={() => setIsConsultationModalOpen(true)}
        onOpenRequirement={() => handleOpenRequirement({})}
        onOpenAdmin={() => setIsAdminPortalOpen(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    </div>
  );
}

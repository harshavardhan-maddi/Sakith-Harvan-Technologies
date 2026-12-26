import React, { useEffect, useRef } from 'react';

// Shared 3D helpers for the Course of Career page.

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Reveals every [data-reveal] element inside `ref` with a 3D fold-up when it scrolls into view.
export const useReveal = (deps = []) => {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const items = [...root.querySelectorAll('[data-reveal]')];
    if (reducedMotion() || typeof IntersectionObserver === 'undefined') {
      items.forEach((el) => el.classList.add('is-visible'));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
};

// Card that tilts toward the pointer in 3D, with a soft light glare.
export const TiltCard = ({ as: Tag = 'div', className = '', max = 8, children, style, ...rest }) => {
  const ref = useRef(null);
  const frame = useRef(0);

  const onMove = (e) => {
    if (reducedMotion() || e.pointerType === 'touch') return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty('--rx', `${(0.5 - py) * max}deg`);
      el.style.setProperty('--ry', `${(px - 0.5) * max}deg`);
      el.style.setProperty('--gx', `${px * 100}%`);
      el.style.setProperty('--gy', `${py * 100}%`);
    });
  };
  const onLeave = () => {
    cancelAnimationFrame(frame.current);
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  // The wrapper does the scroll reveal; the inner element does the pointer tilt,
  // so the two transforms never fight each other.
  const { 'data-reveal': reveal, ...innerProps } = rest;
  return (
    <div className="coc-tilt-wrap" data-reveal={reveal === undefined ? undefined : ''} style={style}>
      <Tag ref={ref} className={`coc-tilt ${className}`} onPointerMove={onMove} onPointerLeave={onLeave} {...innerProps}>
        {children}
        <span className="coc-tilt-glare" aria-hidden="true" />
      </Tag>
    </div>
  );
};

const LAYERS = [
  { year: 'Year 1', title: 'Foundations', sub: 'Logic · Python · Git', tone: 'amber' },
  { year: 'Year 2', title: 'Domain Skills', sub: 'Full Stack · AI · Cloud', tone: 'blue' },
  { year: 'Year 3', title: 'Live Projects', sub: 'SaaS builds · Internship', tone: 'violet' },
  { year: 'Year 4', title: 'Career Ready', sub: 'Portfolio · Interviews · Offer', tone: 'emerald' }
];

// Isometric stack of the four college years that floats and follows the pointer.
export const CareerStack3D = () => {
  const sceneRef = useRef(null);

  useEffect(() => {
    if (reducedMotion()) return undefined;
    const scene = sceneRef.current;
    if (!scene) return undefined;
    let raf = 0;
    const onMove = (e) => {
      const x = e.clientX / window.innerWidth - 0.5;
      const y = e.clientY / window.innerHeight - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        scene.style.setProperty('--px', `${x * 14}deg`);
        scene.style.setProperty('--py', `${y * -10}deg`);
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return (
    <div className="coc-stack-wrap" aria-hidden="true">
      <div className="coc-stack-scene" ref={sceneRef}>
        <div className="coc-stack">
          {LAYERS.map((l, i) => (
            <div key={l.year} className={`coc-layer coc-layer-${l.tone}`} style={{ '--i': i }}>
              <span className="coc-layer-line">
                <span className="coc-layer-year">{l.year}</span>
                <span className="coc-layer-title">{l.title}</span>
              </span>
              {i === LAYERS.length - 1 && <span className="coc-layer-sub">{l.sub}</span>}
            </div>
          ))}
        </div>
      </div>
      <div className="coc-stack-shadow" />
    </div>
  );
};

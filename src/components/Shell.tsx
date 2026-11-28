import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChartNoAxesCombined, GraduationCap, LayoutGrid, Menu, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { coursePath, courseTitle } from '../data/catalog';
import { useMaterials } from '../data/materials';
import { CourseIcon } from './common';
import { useProgress } from '../data/progress';

export function Shell() {
  const { pathname, hash } = useLocation();
  const [menu, setMenu] = useState(false);
  const main = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const previousPath = useRef(pathname);
  const { sampleCourse, canvasCourses, canvasConfigured, canvasLoading, canvasError, refreshCanvas } = useMaterials();
  const { storageAvailable } = useProgress();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      target?.scrollIntoView();
      target?.focus({ preventScroll: true });
    } else if (previousPath.current !== pathname) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
    previousPath.current = pathname;
  }, [pathname, hash]);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (menu && event.key === 'Escape') {
        setMenu(false);
        menuButton.current?.focus();
      }
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [menu]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="topbar">
        <div className="topbar-brand">
          <button ref={menuButton} className="icon-button mobile-toggle" type="button" onClick={() => setMenu(!menu)}
            aria-label={menu ? 'Close navigation' : 'Open navigation'} aria-controls="sidebar" aria-expanded={menu}>
            {menu ? <X size={22} /> : <Menu size={22} />}
          </button>
          <Link to="/" className="brand" onClick={() => setMenu(false)}>
            <span className="brand-icon"><BookOpen size={21} aria-hidden="true" /></span>
            <span className="brand-word"><strong>Path</strong>ify</span>
          </Link>
        </div>
        <div className="topbar-end">
          <span className="profile-icon" aria-hidden="true"><GraduationCap size={21} /></span>
        </div>
      </header>
      <aside id="sidebar" className={`sidebar ${menu ? 'sidebar-open' : ''}`}>
        <nav aria-label="Workspace">
          <p className="nav-label">Workspace</p>
          <NavLink onClick={() => setMenu(false)} className="nav-item" end to="/"><LayoutGrid size={19} aria-hidden="true" />My Semester</NavLink>
          <NavLink onClick={() => setMenu(false)} className="nav-item" to="/progress"><ChartNoAxesCombined size={19} aria-hidden="true" />My Progress</NavLink>
          {sampleCourse && <>
            <p className="nav-label courses-label">Sample course</p>
            <NavLink onClick={() => setMenu(false)} className="nav-item course-nav" to={coursePath(sampleCourse)}>
              <CourseIcon course={sampleCourse} compact />
              <span className="course-nav-label">{courseTitle(sampleCourse)}</span>
            </NavLink>
          </>}
          <p className="nav-label courses-label">SJTU Canvas</p>
          {canvasLoading && canvasCourses.length === 0 && <p className="sidebar-state" role="status">Loading Canvas courses…</p>}
          {canvasError && <div className="sidebar-state"><p>Canvas courses unavailable</p>
            <button type="button" className="sidebar-retry" onClick={() => void refreshCanvas()}>Retry Canvas</button>
          </div>}
          {!canvasLoading && !canvasError && !canvasConfigured &&
            <p className="sidebar-state"><Link to="/#enrolled" onClick={() => setMenu(false)}>Canvas setup</Link></p>}
          {!canvasLoading && !canvasError && canvasConfigured && canvasCourses.length === 0 && <p className="sidebar-state">No enrolled courses</p>}
          {canvasCourses.map((course) => (
            <NavLink onClick={() => setMenu(false)} className="nav-item course-nav" key={course.id} to={coursePath(course)} title={courseTitle(course)}>
              <CourseIcon course={course} compact />
              <span className="course-nav-label">{courseTitle(course)}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <main id="main-content" ref={main} tabIndex={-1} className="main">
        <div className="main-inner">
          {!storageAvailable && <p role="status" className="notice">Browser storage is unavailable. Progress is kept until you close or reload this page.</p>}
          <Outlet />
        </div>
      </main>
    </div>
  );
}

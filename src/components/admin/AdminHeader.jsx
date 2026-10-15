import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, DollarSign, Bot, LayoutGrid, LogOut, CarFront, CircleCheck, Trash2, Plus, Menu, X, House, Sun, Moon } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import SearchBar from '../SearchBar.jsx';
import './admin.css';

const VIEWS = [
  { value: 'home', label: 'Inicio', icon: House },
  { value: 'catalog', label: 'Publicados', icon: CarFront },
  { value: 'sold', label: 'Vendidos', icon: CircleCheck },
  { value: 'trash', label: 'Papelera', icon: Trash2 },
];

export default function AdminHeader({
  welcomeName = 'Administrador', onOpenReport, onOpenRateConfig, onOpenAgentConfig,
  onOpenCarouselConfig, onLogout, onHome, adminView = 'catalog', onViewChange, onNewVehicle,
  saving = false, sectionTotal, searchValue = '', onSearch, showSearch = true, formExpanded = false,
  title = 'Administración', mobileTitle, description, headerActions, activeTool, showInventoryViews = true, showThemeToggle = false,
}) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const navRef = useRef(null);
  const drawerRef = useRef(null);
  const drawerCloseRef = useRef(null);
  const shortcuts = [
    { value: 'home', label: 'Inicio', title: 'Inicio', icon: House, onClick: () => onHome ? onHome() : navigate('/admin') },
    { value: 'carousel', label: 'Carrusel', title: 'Configurar Carrusel', icon: LayoutGrid, onClick: () => onOpenCarouselConfig ? onOpenCarouselConfig() : navigate('/admin/carrusel') },
    { value: 'agent', label: 'CentroAI', title: 'CentroAI (Asesor IA)', icon: Bot, onClick: () => onOpenAgentConfig ? onOpenAgentConfig() : navigate('/admin/asesor') },
    { value: 'report', label: 'Informes', title: 'Ver Informe', icon: FileText, onClick: () => onOpenReport ? onOpenReport() : navigate('/admin/report') },
    { label: 'Cotización', title: 'Cotización del Dólar', icon: DollarSign, onClick: () => onOpenRateConfig?.() },
  ];
  useEffect(() => {
    if (!menuOpen) return;
    const closeMenu = event => {
      if (event.type === 'keydown') {
        if (event.key === 'Tab') {
          const buttons = drawerRef.current?.querySelectorAll('button:not(:disabled)');
          if (!buttons?.length) return;
          const first = buttons[0];
          const last = buttons[buttons.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus({ preventScroll: true }); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus({ preventScroll: true }); }
          return;
        }
        if (event.key !== 'Escape') return;
        menuRef.current?.focus({ preventScroll: true });
      } else if (navRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      setMenuOpen(false);
    };
    window.addEventListener('keydown', closeMenu);
    document.addEventListener('pointerdown', closeMenu);
    return () => {
      window.removeEventListener('keydown', closeMenu);
      document.removeEventListener('pointerdown', closeMenu);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const media = window.matchMedia('(max-width: 1099px)');
    if (!media.matches) return;
    const previousOverflow = document.body.style.overflow;
    const trigger = menuRef.current;
    document.body.style.overflow = 'hidden';
    drawerCloseRef.current?.focus({ preventScroll: true });
    const closeOnDesktop = event => { if (!event.matches) setMenuOpen(false); };
    media.addEventListener('change', closeOnDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      media.removeEventListener('change', closeOnDesktop);
      if (trigger?.isConnected && (drawerRef.current?.contains(document.activeElement) || document.activeElement === document.body)) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [menuOpen]);

  const toolsToggle = <button ref={menuRef} type="button" onClick={() => setMenuOpen(open => !open)} className="admin-tools-toggle" aria-label="Abrir herramientas" title="Herramientas" aria-controls="admin-tools-menu" aria-expanded={menuOpen}>{menuOpen ? <X /> : <Menu />}</button>;
  const newVehicleAction = onNewVehicle && <button type="button" className="admin-sidebar-new admin-header-new" onClick={onNewVehicle} disabled={saving} aria-label="Nuevo vehículo" title="Nuevo vehículo" aria-controls="admin-new-car-form" aria-expanded={formExpanded}><Plus /><span>Nuevo vehículo</span></button>;

  return (
    <>
      {menuOpen && <div className="admin-tools-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />}
      <aside className="admin-sidebar" ref={navRef}>
        <div className="admin-sidebar-brand"><span className="admin-brand-icon"><CarFront /></span><span>Centronea<small>Automotores</small></span></div>
        {showInventoryViews && <><p className="admin-sidebar-label">Inventario</p>
        <nav className="admin-sidebar-views" aria-label="Secciones de vehículos">
          {VIEWS.map(({ value, label, icon: Icon }) => (
            <button key={value} className={value === 'home' ? 'admin-home-nav' : undefined} type="button" aria-label={value === 'home' ? 'Inicio del panel' : label} aria-pressed={adminView === value} disabled={saving} onClick={() => { if (value === 'home') onHome?.(); else onViewChange?.(value); setMenuOpen(false); }}>
              <Icon className="admin-view-icon" /><span>{label}</span>
              {adminView === value && Number.isFinite(sectionTotal) && <span className="admin-nav-count" aria-hidden="true">{sectionTotal}</span>}
            </button>
          ))}
        </nav></>}
        <div ref={drawerRef} id="admin-tools-menu" className={'admin-sidebar-tools' + (menuOpen ? ' is-open' : '')} role={menuOpen ? 'dialog' : undefined} aria-modal={menuOpen ? true : undefined} aria-labelledby={menuOpen ? 'admin-drawer-title' : undefined}>
          <div className="admin-drawer-heading"><h2 id="admin-drawer-title">Herramientas</h2><button ref={drawerCloseRef} type="button" onClick={() => setMenuOpen(false)} aria-label="Cerrar herramientas"><X /></button></div>
          <p className="admin-sidebar-label admin-tools-desktop-label">Herramientas</p>
          <nav aria-label="Herramientas de administración">
            {shortcuts.map(({ value, label, title, icon: Icon, onClick }) => (
              <button key={label} className={value === 'home' ? 'admin-tool-home' : undefined} type="button" onClick={() => { setMenuOpen(false); if (!value || value !== activeTool) onClick(); }} aria-current={value && value === activeTool ? 'page' : undefined} aria-label={title} title={title}><Icon /><span>{label}</span></button>
            ))}
          </nav>
          {onLogout && <div className="admin-sidebar-footer"><button type="button" onClick={() => { setMenuOpen(false); onLogout(); }} disabled={saving} className="admin-sidebar-logout" aria-label="Cerrar sesión"><LogOut /><span>Cerrar sesión</span></button></div>}
        </div>
      </aside>
      <header className={'admin-dashboard-topbar' + (headerActions ? ' admin-page-heading' : '')}>
        <div className="admin-dashboard-heading">
          {toolsToggle}
          <div className="admin-dashboard-intro">
            <h1 className="text-slate-950 dark:text-white" aria-label={title}>{mobileTitle ? <><span className="sm:hidden">{mobileTitle}</span><span className="hidden sm:inline">{title}</span></> : title}</h1>
            <p className="text-xs text-slate-500 dark:text-dm-400">{description || 'Bienvenido, ' + welcomeName}</p>
          </div>
          {(headerActions || newVehicleAction || showThemeToggle) && <div className="admin-page-toolbar admin-dashboard-page-actions"><div className="admin-heading-actions">{headerActions}
          {showThemeToggle && <button type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} className="admin-theme-toggle rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-dm-300 dark:hover:bg-dm-800 dark:hover:text-white transition-[background-color,color,transform,opacity] active:scale-95 touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400">
            {theme === 'dark' ? <Sun className="h-4 w-4 sm:h-5 sm:w-5 text-accent-400" /> : <Moon className="h-4 w-4 sm:h-5 sm:w-5" />}
          </button>}
          {newVehicleAction}</div></div>}
        </div>
        {showSearch && onSearch && <div className="admin-header-search"><SearchBar id="admin-auto-search" value={searchValue} onSearch={onSearch} label="Buscar autos" placeholder="Buscar por marca, modelo, año..." variant="admin" /></div>}
      </header>
    </>
  );
}

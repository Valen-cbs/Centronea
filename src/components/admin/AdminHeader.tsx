import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, DollarSign, Bot, LayoutGrid, LogOut, CarFront, Plus, Menu, X, House, Sun, Moon, ChartNoAxesCombined, ArrowUpRight } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import { prepareAdminPage } from '../../lib/adminPages.js';
import './admin.css';
import './admin-navigation.css';

export default function AdminHeader({
  onOpenReport, onOpenRateConfig, onOpenAgentConfig, onOpenCarouselConfig,
  onLogout, onHome, onOpenActivity, adminView = 'catalog', onViewChange, onNewVehicle,
  saving = false, formExpanded = false, title = 'Centronea', mobileTitle, description,
  headerActions, activeTool, showInventoryViews = true, showThemeToggle = true,
}: {
  onOpenReport?: () => void; onOpenRateConfig?: () => void; onOpenAgentConfig?: () => void; onOpenCarouselConfig?: () => void;
  onLogout?: () => void; onHome?: () => void; onOpenActivity?: () => void; adminView?: string | null;
  onViewChange?: (view: string) => void; onNewVehicle?: () => void; saving?: boolean; formExpanded?: boolean;
  title?: string; mobileTitle?: string; description?: string; headerActions?: ReactNode; activeTool?: string | null;
  showInventoryViews?: boolean; showThemeToggle?: boolean;
}) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerSwipe = useRef<number | null | undefined>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const goHome = () => onHome ? onHome() : navigate('/admin');
  const goInventory = () => onViewChange ? onViewChange('catalog') : navigate('/admin/vehiculos');
  const goActivity = () => onOpenActivity ? onOpenActivity() : navigate('/admin/actividad');
  const newVehicle = () => onNewVehicle ? onNewVehicle() : navigate('/admin/vehiculos', { state: { newVehicle: true } });
  const shortcuts = [
    { value: 'home', path: '/admin', label: 'Inicio', title: 'Inicio', icon: House, onClick: goHome },
    { value: 'carousel', path: '/admin/carrusel', label: 'Carrusel de portada', title: 'Configurar Carrusel', icon: LayoutGrid, onClick: () => onOpenCarouselConfig ? onOpenCarouselConfig() : navigate('/admin/carrusel') },
    { value: 'agent', path: '/admin/asesor', label: 'CentroAI', title: 'CentroAI (Asesor IA)', icon: Bot, onClick: () => onOpenAgentConfig ? onOpenAgentConfig() : navigate('/admin/asesor') },
    { value: 'report', path: '/admin/report', label: 'Informes', title: 'Ver Informe', icon: FileText, onClick: () => onOpenReport ? onOpenReport() : navigate('/admin/report') },
    { label: 'Cotización', title: 'Cotización del Dólar', icon: DollarSign, onClick: () => onOpenRateConfig?.() },
  ];
  useEffect(() => {
    if (!menuOpen) return;
    const closeMenu = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === 'Tab') {
          const buttons = drawerRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]');
          if (!buttons?.length) return;
          const first = buttons[0];
          const last = buttons[buttons.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus({ preventScroll: true }); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus({ preventScroll: true }); }
          return;
        }
        if (event.key !== 'Escape') return;
        menuRef.current?.focus({ preventScroll: true });
      } else if (event.target instanceof Node && (navRef.current?.contains(event.target) || menuRef.current?.contains(event.target))) return;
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
    const drawer = drawerRef.current;
    document.body.style.overflow = 'hidden';
    drawerCloseRef.current?.focus({ preventScroll: true });
    const closeOnDesktop = (event: MediaQueryListEvent) => { if (!event.matches) setMenuOpen(false); };
    media.addEventListener('change', closeOnDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      media.removeEventListener('change', closeOnDesktop);
      if (trigger?.isConnected && (drawer?.contains(document.activeElement) || document.activeElement === document.body)) trigger.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  const isHome = adminView === 'home' && !formExpanded;
  const isInventory = ['catalog', 'sold', 'trash'].includes(adminView ?? '') && !formExpanded;
  return <>
    {menuOpen && <div className="admin-tools-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />}
    <aside className="admin-sidebar" ref={navRef}>
      <div className="admin-sidebar-brand"><span className="admin-brand-icon"><CarFront /></span><span>Centronea<small>Automotores</small></span></div>
      {showInventoryViews && <><p className="admin-sidebar-label">Tu espacio</p><nav className="admin-sidebar-views" aria-label="Navegación principal">
        <button type="button" className="admin-home-nav" aria-label="Inicio del panel" aria-pressed={isHome} disabled={saving} onClick={goHome}><House className="admin-view-icon" /><span>Inicio</span></button>
        <button type="button" aria-label="Abrir inventario" aria-pressed={isInventory} disabled={saving} onClick={goInventory}><CarFront className="admin-view-icon" /><span>Autos</span></button>
        <button type="button" aria-label="Abrir actividad del sitio" aria-pressed={activeTool === 'activity'} disabled={saving} onClick={goActivity}><ChartNoAxesCombined className="admin-view-icon" /><span>Actividad</span></button>
      </nav></>}
      <div ref={drawerRef} id="admin-tools-menu" className={'admin-sidebar-tools' + (menuOpen ? ' is-open' : '')} role={menuOpen ? 'dialog' : undefined} aria-modal={menuOpen ? true : undefined} aria-labelledby={menuOpen ? 'admin-drawer-title' : undefined}>
        <div className="admin-drawer-heading" onTouchStart={event => { drawerSwipe.current = event.touches[0]?.clientX; }} onTouchEnd={event => { if (drawerSwipe.current != null && (event.changedTouches[0]?.clientX ?? NaN) - drawerSwipe.current > 65) setMenuOpen(false); drawerSwipe.current = null; }}><h2 id="admin-drawer-title">Accesos rápidos</h2><button ref={drawerCloseRef} type="button" onClick={() => setMenuOpen(false)} aria-label="Cerrar herramientas"><X /></button></div>
        <p className="admin-sidebar-label admin-tools-desktop-label">Herramientas</p>
        <nav aria-label="Herramientas de administración">
          {shortcuts.map(({ value, path, label, title: shortcutTitle, icon: Icon, onClick }) => <button key={label} className={value === 'home' ? 'admin-tool-home' : undefined} type="button" disabled={saving} onPointerEnter={() => { if (path) prepareAdminPage(path); }} onFocus={() => { if (path) prepareAdminPage(path); }} onPointerDown={() => { if (path) prepareAdminPage(path); }} onClick={() => { setMenuOpen(false); if (!value || value !== activeTool) onClick(); }} aria-current={value && value === activeTool ? 'page' : undefined} aria-label={shortcutTitle} title={shortcutTitle}><Icon /><span>{label}</span></button>)}
        </nav>
        <a className="admin-public-link" href="/" target="_blank" rel="noopener noreferrer"><ArrowUpRight /><span>Ver sitio web</span></a>
        {onLogout && <div className="admin-sidebar-footer"><button type="button" onClick={() => { setMenuOpen(false); onLogout(); }} disabled={saving} className="admin-sidebar-logout" aria-label="Cerrar sesión"><LogOut /><span>Cerrar sesión</span></button></div>}
      </div>
    </aside>
    <header className={'admin-dashboard-topbar' + (headerActions ? ' admin-page-heading' : '') + (isHome ? ' admin-home-topbar' : '') + (isInventory ? ' admin-inventory-topbar' : '')}>
      <div className="admin-dashboard-heading">
        <div className="admin-dashboard-intro">
          {isHome && <span className="admin-mobile-brand-icon" aria-hidden="true"><CarFront /></span>}
          <div><h1 className="text-slate-950 dark:text-white" aria-label={title}>{mobileTitle ? <><span className="sm:hidden">{mobileTitle}</span><span className="hidden sm:inline">{title}</span></> : title}</h1>
          {description && <p className="text-xs text-slate-500 dark:text-dm-400">{description}</p>}
          {isHome && <span className="admin-brand-caption">Automotores</span>}</div>
        </div>
        <div className="admin-page-toolbar admin-dashboard-page-actions"><div className="admin-heading-actions">
          {headerActions}
          {showThemeToggle && isHome && <button type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} className="admin-theme-toggle rounded-xl touch-manipulation">
            {theme === 'dark' ? <Sun /> : <Moon />}
          </button>}
          {!formExpanded && onNewVehicle && <button type="button" className="admin-sidebar-new admin-header-new" onClick={newVehicle} disabled={saving} aria-label="Nuevo vehículo" aria-controls="admin-new-car-form" aria-expanded={formExpanded}><Plus /><span>Nuevo vehículo</span></button>}
        </div></div>
      </div>
    </header>
    <nav className="admin-bottom-nav" aria-label="Navegación móvil">
      <button type="button" onClick={goHome} disabled={saving} aria-label="Ir al inicio" aria-current={isHome ? 'page' : undefined}><House /><span>Inicio</span></button>
      <button type="button" onClick={goInventory} disabled={saving} aria-label="Ir a autos" aria-current={isInventory ? 'page' : undefined}><CarFront /><span>Autos</span></button>
      <button type="button" className="admin-bottom-publish" onClick={newVehicle} disabled={saving || formExpanded} aria-label="Publicar vehículo" aria-current={formExpanded ? 'page' : undefined}><span className="admin-publish-orb"><Plus /></span><span>Publicar</span></button>
      <button type="button" onClick={goActivity} disabled={saving} aria-label="Ver actividad" aria-current={activeTool === 'activity' ? 'page' : undefined}><ChartNoAxesCombined /><span>Actividad</span></button>
      <button ref={menuRef} type="button" onClick={() => setMenuOpen(open => !open)} disabled={saving} className="admin-tools-toggle" aria-label="Abrir herramientas" title="Herramientas" aria-controls="admin-tools-menu" aria-expanded={menuOpen}><Menu /><span>Más</span></button>
    </nav>
  </>;
}

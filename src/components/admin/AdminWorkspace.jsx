import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AdminHeader from './AdminHeader.jsx';
import RateConfigModal from './RateConfigModal.jsx';
import { useAdminAuth } from '../../hooks/useAdminAuth.js';
import UnsavedChangesModal from './UnsavedChangesModal.jsx';
import './admin-tools.css';
import { inventoryUrl } from '../../lib/adminInventoryNavigation.js';

export default function AdminWorkspace({ title, mobileTitle, description = '', activeTool = null, onNavigate = null, onBack = null, onRequestAction = null, onDiscardChanges = null, isDirty = false, showDirtyIndicator = true, saving = false, actions = null, children }) {
  const navigate = useNavigate();
  const { logout } = useAdminAuth();
  const [rateOpen, setRateOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const go = (path, options) => onNavigate ? onNavigate(path, options) : options ? navigate(path, options) : navigate(path);
  const goToInventory = (view) => go(inventoryUrl({ view }));
  const headerActions = <>
    <button type="button" onClick={onBack || (() => go('/admin'))} disabled={saving} className="btn-secondary admin-tool-back gap-1.5" aria-label="Volver al panel"><ArrowLeft className="h-4 w-4" /><span>Volver</span></button>
    {actions}
  </>;
  return (
    <main className="admin-ui admin-dashboard admin-tool-workspace admin-desktop-wide">
      <AdminHeader title={title} mobileTitle={mobileTitle} description={description} activeTool={activeTool} adminView={null} onViewChange={goToInventory} saving={saving} showInventoryViews showThemeToggle headerActions={headerActions}
        onHome={() => go('/admin')}
        onOpenActivity={() => go('/admin/actividad')}
        onNewVehicle={() => go('/admin/vehiculos', { state: { newVehicle: true } })}
        onLogout={() => onRequestAction ? onRequestAction(() => logout('/')) : isDirty ? setLogoutOpen(true) : logout('/')}
        onOpenCarouselConfig={() => go('/admin/carrusel')}
        onOpenAgentConfig={() => go('/admin/asesor')}
        onOpenReport={() => go('/admin/report')}
        onOpenRateConfig={() => isDirty ? go('/admin', { state: { openRateConfig: true } }) : setRateOpen(true)} />
      <div className="admin-dashboard-content">
        {isDirty && showDirtyIndicator && <p className="admin-workspace-dirty"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Cambios sin guardar</p>}
        {children}
      </div>
      {rateOpen && <RateConfigModal onClose={() => setRateOpen(false)} />}
      <UnsavedChangesModal isOpen={logoutOpen} isSaving={saving} onClose={() => setLogoutOpen(false)} onDiscard={() => { onDiscardChanges?.(); logout('/'); }} />
    </main>
  );
}

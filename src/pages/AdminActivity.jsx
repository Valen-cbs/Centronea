import AdminWorkspace from '../components/admin/AdminWorkspace.jsx';
import AdminActivityContent from '../components/admin/AdminActivityContent.jsx';

export default function AdminActivity() {
  return <AdminWorkspace title="Actividad del sitio" mobileTitle="Actividad" activeTool="activity">
    <AdminActivityContent />
  </AdminWorkspace>;
}

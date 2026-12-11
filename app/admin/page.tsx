import '@puckeditor/core/puck.css';
import AdminGate from '../../src/components/admin/AdminGate.tsx';

export const dynamic = 'force-dynamic';

export default function AdminPage() {
  return <AdminGate />;
}

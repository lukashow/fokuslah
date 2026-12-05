import { type ReactNode } from 'react';
import { AdminAccess } from '@/components/catalog/admin-access';
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminAccess>{children}</AdminAccess>;
}

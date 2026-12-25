import React from 'react';
import type { User } from 'firebase/auth';
import { motion } from 'motion/react';
import { Bike, Shield, Store } from 'lucide-react';
import type {
  DriverRecord,
  MerchantRecord,
  PortalRoleTab,
  ProductRecord,
  ReviewRecord,
} from '../types/payuin';
import { DriverPortal } from './DriverPortal';
import { MerchantPortal } from './MerchantPortal';
import { SuperadminPanel } from './SuperadminPanel';

interface PartnerWorkspaceProps {
  activeRoleTab: PortalRoleTab;
  onChangeRoleTab: (tab: PortalRoleTab) => void;
  user: User | null;
  isSuperAdmin: boolean;
  myMerchants: MerchantRecord[];
  myProducts: ProductRecord[];
  myDriverProfile: DriverRecord | null;
  reviews: ReviewRecord[];
  onRequireSignIn: () => void;
  onDataChanged: () => void;
}

const ROLE_TABS: {
  id: PortalRoleTab;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'pelapak',
    label: 'Mitra Pelapak',
    subtitle: 'Kelola lapak UMKM, warung, bengkel & pesanan masuk',
    icon: Store,
  },
  {
    id: 'driver',
    label: 'Mitra Driver',
    subtitle: 'Terima orderan ojek desa, kurir & antar makanan',
    icon: Bike,
  },
  {
    id: 'superadmin',
    label: 'Superadmin PAYUIN',
    subtitle: 'Panel pengelola platform, verifikasi & moderasi',
    icon: Shield,
  },
];

export const PartnerWorkspace: React.FC<PartnerWorkspaceProps> = ({
  activeRoleTab,
  onChangeRoleTab,
  user,
  isSuperAdmin,
  myMerchants,
  myProducts,
  myDriverProfile,
  reviews,
  onRequireSignIn,
  onDataChanged,
}) => {
  return (
    <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Workspace Header & Role Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#135E3A] mb-1.5">
            Portal Mitra &amp; Pengelola Ekosistem PAYUIN
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#15221B] leading-[1.12]">
            Kelola lapak usaha, armada driver, dan operasional desa
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Pilih panel peran PAYUIN"
          className="inline-flex flex-wrap items-center gap-1 p-1.5 bg-[#ECF1EA] rounded-xl self-start lg:self-end"
        >
          {ROLE_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeRoleTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeRoleTab(id)}
                className={`relative px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[#135E3A]'
                    : 'text-[#526058] hover:text-[#15221B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="partner-role-active"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute inset-0 bg-white rounded-lg shadow-[0_2px_8px_rgba(21,34,27,0.08)]"
                  />
                )}
                <Icon className="w-4 h-4 relative z-10 shrink-0" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Panel */}
      {activeRoleTab === 'pelapak' && (
        <MerchantPortal
          user={user}
          onRequireSignIn={onRequireSignIn}
          myMerchants={myMerchants}
          myProducts={myProducts}
          reviews={reviews}
          onDataChanged={onDataChanged}
          embedded
        />
      )}

      {activeRoleTab === 'driver' && (
        <DriverPortal
          user={user}
          myDriverProfile={myDriverProfile}
          reviews={reviews}
          onRequireSignIn={onRequireSignIn}
          onDriverChanged={onDataChanged}
        />
      )}

      {activeRoleTab === 'superadmin' && (
        <SuperadminPanel
          user={user}
          isSuperAdmin={isSuperAdmin}
          onRequireSignIn={onRequireSignIn}
          onGlobalDataChanged={onDataChanged}
        />
      )}
    </section>
  );
};

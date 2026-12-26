import { useState } from 'react';
import {
  Banknote,
  Columns3,
  FileBarChart2,
  Settings2,
  Truck,
} from 'lucide-react';
import { useAuth } from '../../../app/AuthContext';
import { useLanguage } from '../../../app/LanguageContext';
import { DeliveryCodAndSettlementPanel } from './DeliveryCodAndSettlementPanel';
import { DeliveryCouriersAndConfigPanel } from './DeliveryCouriersAndConfigPanel';
import { DeliveryKanbanCalendarPanel } from './DeliveryKanbanCalendarPanel';
import { DeliveryOverviewAndShipmentsPanel } from './DeliveryOverviewAndShipmentsPanel';
import { DeliveryReturnsReportsPanel } from './DeliveryReturnsReportsPanel';

type DeliveryTabKey = 'shipments' | 'board' | 'config' | 'cod' | 'reports';

export function DeliveryManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { databaseStatus, hasAnyPermission } = useAuth();
  const [activeTab, setActiveTab] = useState<DeliveryTabKey>('shipments');

  const allTabs: Array<{
    key: DeliveryTabKey;
    labelEn: string;
    labelBn: string;
    icon: typeof Truck;
    visible: boolean;
  }> = [
    {
      key: 'shipments',
      labelEn: 'Overview & Shipments',
      labelBn: 'ওভারভিউ ও শিপমেন্ট',
      icon: Truck,
      visible: true,
    },
    {
      key: 'board',
      labelEn: 'Kanban & Calendar',
      labelBn: 'কানবান ও ক্যালেন্ডার',
      icon: Columns3,
      visible: true,
    },
    {
      key: 'config',
      labelEn: 'Couriers & Zones',
      labelBn: 'কুরিয়ার ও জোন',
      icon: Settings2,
      visible: hasAnyPermission(
        'delivery.view_all',
        'delivery.manage_couriers',
        'delivery.manage_zones',
        'delivery.manage_methods',
        'delivery.manage',
      ),
    },
    {
      key: 'cod',
      labelEn: 'COD & Settlements',
      labelBn: 'COD ও সেটেলমেন্ট',
      icon: Banknote,
      visible: hasAnyPermission(
        'delivery.view_all',
        'delivery.verify_cod',
        'delivery.manage_handovers',
        'delivery.manage_settlements',
        'delivery.reconcile_cod',
        'delivery.manage',
      ),
    },
    {
      key: 'reports',
      labelEn: 'Returns & Reports',
      labelBn: 'রিটার্ন ও রিপোর্ট',
      icon: FileBarChart2,
      visible: hasAnyPermission(
        'delivery.view_all',
        'delivery.manage_returns',
        'delivery.manage_incidents',
        'delivery.view_reports',
        'delivery.manage',
      ),
    },
  ];
  const tabs = allTabs.filter((t) => t.visible);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#142B4A]">
            {isBn ? 'ডেলিভারি, কুরিয়ার ও COD ব্যবস্থাপনা' : 'Delivery, Courier & COD Management'}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            {isBn
              ? 'শিপমেন্ট তৈরি, ৭-স্টেজ ট্র্যাকিং, বাংলাদেশ কুরিয়ার কনফিগারেশন, COD হ্যান্ডওভার ও সেটেলমেন্ট রিকনসিলিয়েশন।'
              : 'Manage shipments, 7-stage fulfillment board, Bangladesh courier providers, delivery challans, and COD reconciliation.'}
          </p>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-slate-200 flex gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'border-[#F28C28] text-[#142B4A]'
                  : 'border-transparent text-slate-500 hover:text-[#142B4A]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{isBn ? tab.labelBn : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {databaseStatus !== 'ready' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
          <Truck className="w-8 h-8 text-[#F28C28] mx-auto" />
          <div className="text-sm font-bold text-[#142B4A]">
            {isBn ? 'লাইভ MySQL সংযোগ প্রয়োজন' : 'Live MySQL Database Required'}
          </div>
          <p className="text-xs text-slate-600 max-w-lg mx-auto">
            {isBn
              ? 'ডেলিভারি শিপমেন্ট, কুরিয়ার কনফিগারেশন এবং COD সেটেলমেন্ট শুধুমাত্র লাইভ MySQL টেবিল থেকে পরিচালিত হয়। কোনো নকল বা ডেমো ডেটা প্রদর্শন করা হচ্ছে না।'
              : 'Delivery shipments, courier integrations, and COD settlements operate exclusively against live MySQL tables. No synthetic operational or financial data is displayed.'}
          </p>
        </div>
      ) : activeTab === 'shipments' ? (
        <DeliveryOverviewAndShipmentsPanel />
      ) : activeTab === 'board' ? (
        <DeliveryKanbanCalendarPanel />
      ) : activeTab === 'config' ? (
        <DeliveryCouriersAndConfigPanel />
      ) : activeTab === 'cod' ? (
        <DeliveryCodAndSettlementPanel />
      ) : (
        <DeliveryReturnsReportsPanel />
      )}
    </div>
  );
}

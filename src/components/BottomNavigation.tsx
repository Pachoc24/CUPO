import React from 'react';
import { ScreenId, TabId } from '../types';
import { AppIcon } from './DesignSystem';

interface BottomNavigationProps {
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  hasActiveReservation: boolean;
  /** Con la sesión ya iniciada, «Mis reservas» lleva a «En uso» (liberar) y no a la cuenta regresiva de check-in. */
  isCheckedIn?: boolean;
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({
  currentScreen,
  onNavigate,
  hasActiveReservation,
  isCheckedIn = false,
}) => {
  const getActiveTab = (screen: ScreenId): TabId => {
    if (['01', '02', '03', '04', '15', '16'].includes(screen)) return 'buscar';
    if (['05', '08', '09', '10', '18', '19'].includes(screen)) return 'mis-reservas';
    if (['06', '07', '13', '14', '17'].includes(screen)) return 'escanear';
    if (['11', '12'].includes(screen)) return 'mi-uso';
    return 'buscar';
  };

  const activeTab = getActiveTab(currentScreen);

  const tabs: { id: TabId; label: string; icon: string; targetScreen: ScreenId }[] = [
    { id: 'buscar', label: 'Buscar', icon: 'location_on', targetScreen: '01' },
    {
      id: 'mis-reservas',
      label: 'Mis reservas',
      icon: 'calendar_today',
      targetScreen: hasActiveReservation && isCheckedIn ? '08' : '05',
    },
    { id: 'escanear', label: 'Escanear', icon: 'qr_code_scanner', targetScreen: '06' },
    { id: 'mi-uso', label: 'Mi uso', icon: 'schedule', targetScreen: '11' },
  ];

  return (
    <nav
      aria-label="Navegación principal"
      className="absolute bottom-0 left-0 right-0 z-40 bg-white border-t border-[#D3DFEE]"
    >
      <div className="grid grid-cols-4 items-center min-h-[64px] px-1">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onNavigate(tab.targetScreen)}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[56px] min-w-[48px] py-1.5 gap-1 rounded-[10px] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] ${
                isActive
                  ? 'text-[#1557A0] font-semibold bg-[#E8F2FF]'
                  : 'text-[#475569] hover:text-[#0A1E38] hover:bg-[#F3F6FA] font-normal'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[3px] rounded-b bg-[#1557A0]"
                />
              )}
              <div className="relative flex items-center justify-center">
                <AppIcon name={tab.icon} />
                {tab.id === 'mis-reservas' && hasActiveReservation && !isActive && (
                  <span className="sr-only">Tienes una reserva activa</span>
                )}
              </div>
              <span className="text-[12px] leading-[16px] whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

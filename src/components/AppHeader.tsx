import React from 'react';
import { AppIcon } from './DesignSystem';

interface AppHeaderProps {
  title: string;
  onBack?: () => void;
  onOpenProfile: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({ title, onBack, onOpenProfile }) => {
  return (
    <header className="bg-white border-b border-[#D3DFEE] min-h-[56px] px-[20px] flex items-center justify-between gap-2 shrink-0 z-20">
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Regresar a la pantalla anterior"
            className="min-w-[48px] min-h-[48px] -ml-3 rounded-[10px] flex items-center justify-center text-[#1557A0] hover:bg-[#E8F2FF] active:bg-[#D4E6FF] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
          >
            <AppIcon name="arrow_back" />
          </button>
        )}
        <div className="bg-[#1557A0] text-white px-2.5 py-1 rounded-[10px] text-[12px] leading-[16px] font-semibold tracking-wide">
          CUPO
        </div>
      </div>

      <div className="flex-1 min-w-0 px-1 text-left">
        <h1 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38] truncate">
          {title}
        </h1>
      </div>

      <button
        type="button"
        onClick={onOpenProfile}
        aria-label="Abrir perfil y tus horas"
        className="min-w-[48px] min-h-[48px] -mr-2 rounded-[10px] flex items-center justify-center text-[#1557A0] hover:bg-[#E8F2FF] active:bg-[#D4E6FF] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] shrink-0"
      >
        <AppIcon name="person" />
      </button>
    </header>
  );
};

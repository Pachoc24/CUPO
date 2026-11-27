import React, { useState, useEffect } from 'react';
import { FlowState, HelpTopicId, ScreenId } from '../types';
import {
  AppIcon,
  HelpIconButton,
  PrimaryButton,
  SecondaryButton,
  StateBadge,
  TextButton,
} from './DesignSystem';
import { getUsuarioMe, getUsuarioSanciones, PerfilUsuarioResponse, SancionesResponse } from '../lib/supabase';

interface ProfileSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (screen: ScreenId) => void;
  onResetFlow: () => void;
  onOpenHelp: (topic: HelpTopicId) => void;
  onOpenFaq: () => void;
  flowState: FlowState;
}

export const ProfileSheet: React.FC<ProfileSheetProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onResetFlow,
  onOpenHelp,
  onOpenFaq,
  flowState,
}) => {
  const [perfil, setPerfil] = useState<PerfilUsuarioResponse | null>(null);
  const [sanciones, setSanciones] = useState<SancionesResponse | null>(null);

  useEffect(() => {
    if (isOpen) {
      getUsuarioMe().then((p) => setPerfil(p)).catch(() => {});
      getUsuarioSanciones().then((s) => setSanciones(s)).catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const goTo = (screen: ScreenId) => {
    onClose();
    onNavigate(screen);
  };

  // Cuotas y faltas calculadas
  // Mientras cargan los datos reales se muestra «…»: no se inventan correo, saldos ni faltas
  const fmt = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };
  const correoPucp = perfil?.correoPucp || 'Cargando tu cuenta…';
  const cuotaHoyTexto = perfil ? `${fmt(perfil.cuotas.disponibleHoyMinutos)} de ${fmt(perfil.cuotas.maxHoyMinutos)}` : '…';
  const cuotaSemanaTexto = perfil ? `${fmt(perfil.cuotas.disponibleSemanaMinutos)} de ${fmt(perfil.cuotas.maxSemanaMinutos)}` : '…';
  const faltasLabel = sanciones ? `${sanciones.faltasAcumuladas} de 3 en el ciclo` : '… de 3 en el ciclo';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tu cuenta PUCP"
      className="absolute inset-0 z-50 flex flex-col justify-end bg-[#0A1E38]/50 backdrop-blur-xs animate-fadeIn"
    >
      <div className="flex-1" onClick={onClose} />
      <div className="bg-white rounded-t-[12px] p-[20px] shadow-[0_-4px_20px_rgba(10,30,56,0.12)] border-t border-[#D3DFEE] animate-slideUp space-y-5 max-h-[85vh] overflow-y-auto no-scrollbar">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
              Tu cuenta PUCP
            </h2>
            <p className="text-[14px] leading-[20px] font-normal text-[#475569] truncate">
              {correoPucp}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar tu cuenta"
            className="min-w-[48px] min-h-[48px] -mr-2 -mt-2 rounded-[10px] flex items-center justify-center text-[#475569] hover:bg-[#F3F6FA] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
          >
            <AppIcon name="close" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-[#F3F6FA] rounded-[12px] p-3 border border-[#D3DFEE] space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[12px] leading-[16px] font-normal text-[#475569]">
                Cuota de hoy
              </span>
              <HelpIconButton label="Cuota de hoy" onClick={() => onOpenHelp('cuota')} />
            </div>
            <span className="block text-[16px] leading-[24px] font-semibold text-[#0A1E38] tabular-nums">
              {cuotaHoyTexto}
            </span>
          </div>
          <div className="bg-[#F3F6FA] rounded-[12px] p-3 border border-[#D3DFEE] space-y-2">
            <span className="block text-[12px] leading-[16px] font-normal text-[#475569]">
              Cuota semanal
            </span>
            <span className="block text-[16px] leading-[24px] font-semibold text-[#1557A0] tabular-nums">
              {cuotaSemanaTexto}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 bg-[#F3F6FA] rounded-[12px] p-3 border border-[#D3DFEE]">
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-[14px] leading-[20px] font-normal text-[#475569]">
              Faltas
            </span>
            <HelpIconButton
              label="Faltas por no hacer check-in"
              onClick={() => onOpenHelp('faltas')}
            />
          </div>
          <StateBadge tone="warning" label={faltasLabel} />
        </div>

        <div className="space-y-2 pt-1 text-left">
          <SecondaryButton icon="schedule" onClick={() => goTo('11')}>
            Ver mi uso y cuota
          </SecondaryButton>
          <SecondaryButton
            icon="door_front"
            onClick={() => goTo(flowState.hasActiveReservation && flowState.isCheckedIn ? '08' : '05')}
          >
            Ver mi reserva
          </SecondaryButton>
          <SecondaryButton icon="group_add" onClick={() => goTo('13')}>
            Unirme con código del grupo
          </SecondaryButton>
          <SecondaryButton icon="help" onClick={onOpenFaq}>
            Ayuda y preguntas frecuentes
          </SecondaryButton>
        </div>

        <div className="pt-2 border-t border-[#D3DFEE]">
          <TextButton
            tone="brand"
            icon="restart_alt"
            onClick={() => {
              onClose();
              onResetFlow();
            }}
          >
            Volver al inicio del recorrido
          </TextButton>
        </div>
      </div>
    </div>
  );
};

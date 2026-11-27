import React, { useState, useEffect } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  ActiveReservationCard,
  PrimaryButton,
  ResultSummaryCard,
  SecondaryButton,
  StateBanner,
  TextButton,
} from '../components/DesignSystem';
import { getHistorialReservas, getUsuarioMe, HistorialItem, UsuarioPerfil } from '../lib/supabase';

export const Screen10_EspacioLiberado: React.FC<ScreenProps> = ({
  onNavigate,
  onOpenProfile,
  flowState,
}) => {
  const [liberada, setLiberada] = useState<HistorialItem | null>(null);
  const [usuario, setUsuario] = useState<UsuarioPerfil | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [historial, user] = await Promise.all([
        getHistorialReservas(),
        getUsuarioMe(),
      ]);
      const lastLiberada = (historial.reservas || []).find((h: any) => h.estado?.toLowerCase() === 'liberada');
      setLiberada(lastLiberada || null);
      setUsuario(user);
    } catch (err: any) {
      setError(err.message || 'No pudimos cargar el detalle de tu devolución. Inténtalo de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Datos de la reserva liberada tal como quedaron registrados en Supabase
  const minutosReintegrados = liberada?.minutos_devueltos ?? 0;
  const fmtMin = (min: number) =>
    min >= 60 ? `${Math.floor(min / 60)} h${min % 60 > 0 ? ` ${min % 60} min` : ''}` : `${min} min`;
  const recoveredTimeStr = fmtMin(minutosReintegrados);

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Cubículo liberado"
        onBack={() => onNavigate('01')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={5} name="Liberar cubículo" />

        {error && (
          <StateBanner tone="error" title="Error de sincronización">
            <div className="space-y-2">
              <p>{error}</p>
              <SecondaryButton icon="refresh" onClick={loadData}>
                Reintentar
              </SecondaryButton>
            </div>
          </StateBanner>
        )}

        {/* Compact Active Reservation Card with uniform Liberada badge */}
        <ActiveReservationCard
          cubicle={liberada?.cubiculoNumero ?? flowState.selectedCubicle}
          block={liberada ? liberada.bloqueTexto : flowState.selectedBlock}
          status="Liberada"
        />

        {isLoading ? (
          <div className="p-8 text-center bg-white rounded-[16px] border border-[#D3DFEE] space-y-3 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-[#E8F2FF] mx-auto flex items-center justify-center">
              <span className="material-symbols-outlined text-[#1557A0] animate-spin">sync</span>
            </div>
            <p className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
              Calculando tu devolución de cuota...
            </p>
          </div>
        ) : (
          <ResultSummaryCard
            tone="success"
            icon="check_circle"
            badgeLabel={`+${recoveredTimeStr} devueltos a tu cuota`}
            title="Cubículo liberado"
            description="El cubículo quedó libre para otros grupos y ya recuperaste tu cuota restante."
            rows={[
              {
                icon: 'door_front',
                label: 'Puerta',
                value: `Cubículo ${liberada?.cubiculoNumero ?? flowState.selectedCubicle}`,
              },
              {
                icon: 'schedule',
                label: 'Hora de liberación',
                value: liberada?.horaLiberacion ?? '—',
              },
              {
                icon: 'schedule',
                label: 'Tiempo usado',
                value: liberada?.minutosUsados != null ? `${liberada.minutosUsados} min` : '—',
              },
              // Confirmación visible de que la devolución ya está acreditada (H1): saldo real después de liberar
              {
                icon: 'check_circle',
                label: 'Cuota libre hoy',
                value: usuario ? `${fmtMin(usuario.cuotas.disponibleHoyMinutos)} de ${fmtMin(usuario.cuotas.maxHoyMinutos)}` : '…',
              },
              {
                icon: 'calendar_today',
                label: 'Cuota libre esta semana',
                value: usuario ? `${fmtMin(usuario.cuotas.disponibleSemanaMinutos)} de ${fmtMin(usuario.cuotas.maxSemanaMinutos)}` : '…',
              },
            ]}
          />
        )}

        <div className="space-y-3">
          <PrimaryButton icon="schedule" onClick={() => onNavigate('11')}>
            Ver mi uso y cuota
          </PrimaryButton>
          <TextButton icon="door_front" onClick={() => onNavigate('01')}>
            Buscar otro cubículo
          </TextButton>
        </div>

        <DemoFooter />
      </div>
    </div>
  );
};

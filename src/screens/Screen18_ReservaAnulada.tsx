import React, { useState, useEffect } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  ActiveReservationCard,
  InfoBanner,
  PrimaryButton,
  ResultSummaryCard,
  SecondaryButton,
  StateBanner,
  TextButton,
} from '../components/DesignSystem';
import { getUsuarioMe, getUsuarioSanciones, UsuarioPerfil, UsuarioSanciones } from '../lib/supabase';

export const Screen18_ReservaAnulada: React.FC<ScreenProps> = ({
  onNavigate,
  onOpenProfile,
  onOpenHelp,
  flowState,
}) => {
  const [showRule, setShowRule] = useState(false);
  const [usuario, setUsuario] = useState<UsuarioPerfil | null>(null);
  const [sanciones, setSanciones] = useState<UsuarioSanciones | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const [userData, sancionesData] = await Promise.all([
        getUsuarioMe(),
        getUsuarioSanciones(),
      ]);
      setUsuario(userData);
      setSanciones(sancionesData);
    } catch (err: any) {
      setError(err.message || 'No pudimos cargar tus faltas del ciclo. Inténtalo de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const faltasCiclo = sanciones?.inasistencias_ciclo ?? 0;
  const fmtHoras = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };
  const cuotaIntacta = usuario ? `${fmtHoras(usuario.horas_restantes_hoy_minutos)} intactas` : '…';
  // Límite de check-in = inicio del bloque + 10 min
  const limiteCheckIn = (() => {
    const [h, m] = flowState.selectedBlock.split(' a ')[0].split(':').map(Number);
    const total = h * 60 + m + 10;
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  })();

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Reserva anulada"
        onBack={() => onNavigate('05')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={4} name="Check-in" />

        {error && (
          <StateBanner tone="error" title="No pudimos cargar tus faltas">
            <div className="space-y-2">
              <p>{error}</p>
              <SecondaryButton icon="refresh" onClick={loadData}>
                Reintentar
              </SecondaryButton>
            </div>
          </StateBanner>
        )}

        {/* Compact Active Reservation Card with uniform Anulada badge */}
        <ActiveReservationCard
          cubicle={flowState.selectedCubicle}
          block={flowState.selectedBlock}
          status="Anulada"
        />

        {isLoading ? (
          <div className="p-8 text-center bg-white rounded-[16px] border border-[#D3DFEE] space-y-3 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-[#E8F2FF] mx-auto flex items-center justify-center">
              <span className="material-symbols-outlined text-[#1557A0] animate-spin">sync</span>
            </div>
            <p className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
              Consultando tus faltas del ciclo...
            </p>
          </div>
        ) : (
          /* Unified Error ResultSummaryCard */
          <ResultSummaryCard
            tone="error"
            icon="cancel"
            badgeLabel={`Faltas del ciclo: ${faltasCiclo} de 3`}
            title={`Tu reserva se anuló a las ${limiteCheckIn}`}
            description="Pasaron los 10 minutos para hacer check-in y liberamos el cubículo."
            rows={[
              {
                icon: 'cancel',
                label: 'Motivo',
                value: `Sin check-in hasta las ${limiteCheckIn}`,
              },
              {
                icon: 'door_front',
                label: 'Cubículo',
                value: `Cubículo ${flowState.selectedCubicle}`,
              },
              {
                icon: 'schedule',
                label: 'Cuota de hoy',
                value: cuotaIntacta,
                onHelpClick: () => onOpenHelp('cuota'),
                helpLabel: 'Cuota de hoy',
              },
              {
                icon: 'info',
                label: 'Faltas',
                value: `${faltasCiclo} de 3 en el ciclo`,
                onHelpClick: () => onOpenHelp('faltas'),
                helpLabel: 'Faltas por no hacer check-in',
              },
            ]}
          />
        )}

        <InfoBanner title="Sin descuento de cuota">
          <div className="space-y-2">
            <p>No descontamos tu cuota de hoy por esta anulación.</p>
            <button
              type="button"
              onClick={() => setShowRule(!showRule)}
              aria-expanded={showRule}
              className="text-[14px] leading-[20px] font-semibold text-[#1557A0] underline underline-offset-2 min-h-[48px] inline-flex items-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] rounded-[8px]"
            >
              {showRule ? 'Ocultar regla de faltas' : 'Ver regla de faltas'}
            </button>
            {showRule && (
              <p className="text-[14px] leading-[20px] text-[#0A1E38] pt-1 border-t border-[#D3DFEE]">
                Si acumulas 3 faltas por no hacer check-in en el ciclo, se bloquean las reservas
                por 7 días.
              </p>
            )}
          </div>
        </InfoBanner>

        {/* Actions */}
        <div className="space-y-3">
          <PrimaryButton icon="door_front" onClick={() => onNavigate('01')}>
            Buscar otro cubículo
          </PrimaryButton>
          <TextButton icon="calendar_today" onClick={() => onNavigate('05')}>
            Ver Mis reservas
          </TextButton>
        </div>

        <DemoFooter />
      </div>
    </div>
  );
};

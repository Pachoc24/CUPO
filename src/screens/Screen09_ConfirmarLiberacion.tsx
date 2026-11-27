import React, { useState, useEffect } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  ActiveReservationCard,
  AppIcon,
  Card,
  DangerButton,
  FieldRow,
  InfoBanner,
  SecondaryButton,
  StateBadge,
  StateBanner,
} from '../components/DesignSystem';
import {
  getReservaActiva,
  horaLima,
  preLiberarCalculo,
  liberarReserva,
  ForbiddenError,
  PreLiberarCalculoResponse,
  ReservaDetalle,
} from '../lib/supabase';

export const Screen09_ConfirmarLiberacion: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
}) => {
  const [isReleasing, setIsReleasing] = useState(false);
  const [calculo, setCalculo] = useState<PreLiberarCalculoResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [reserva, setReserva] = useState<ReservaDetalle | null>(null);
  const doorCode = reserva?.codigoPuerta ?? '—';

  // Reserva en uso y cálculo proyectado, ambos desde Supabase (sin ID fijo)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await getReservaActiva({ preferirEstado: 'EN_USO' });
        if (!res.tieneReservaActiva || !res.reserva) throw new Error('No tienes un cubículo en uso para liberar.');
        if (mounted) setReserva(res.reserva);
        const calc = await preLiberarCalculo(res.reserva.id);
        if (mounted) setCalculo(calc);
      } catch (err: any) {
        if (mounted) setErrorMsg(err?.message || 'No pudimos calcular cuánta cuota te devolvemos. Inténtalo de nuevo.');
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleConfirmRelease = async () => {
    if (isReleasing) return;
    if (!reserva) {
      setErrorMsg('Todavía no cargamos tu reserva. Espera un momento e inténtalo de nuevo.');
      return;
    }
    setIsReleasing(true);
    setErrorMsg(null);

    try {
      const res = await liberarReserva(reserva.id);

      onUpdateFlowState({
        isReleased: true,
        hasActiveReservation: false,
        isCheckedIn: false,
      });
      const m = res.minutosReintegrados;
      onShowToast(
        `Cubículo liberado. Se devolvieron ${m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`} a tu cuota.`,
        'success'
      );
      onNavigate('10');
    } catch (err: any) {
      if (err instanceof ForbiddenError || err?.statusCode === 403) {
        onNavigate('19'); // Screen 19: Solo la responsable libera
        return;
      }

      // Cualquier otro fallo se informa; la reserva no se da por liberada si el servidor no lo confirmó
      setErrorMsg(err?.message || 'No pudimos liberar el cubículo. Inténtalo de nuevo.');
    } finally {
      setIsReleasing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Confirmar liberación"
        onBack={() => onNavigate('08')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <div className="space-y-2 text-left">
          <StageChip step={5} name="Liberar cubículo" />
          <h2 className="text-[22px] leading-[28px] font-semibold text-[#0A1E38]">
            ¿Seguro que deseas liberar?
          </h2>
          <p className="text-[14px] leading-[20px] font-normal text-[#475569]">
            El cubículo quedará libre de inmediato para que otros estudiantes puedan usarlo.
          </p>
        </div>

        {errorMsg && (
          <StateBanner tone="error" title="No se pudo liberar" message={errorMsg} />
        )}

        {/* Compact Active Reservation Card */}
        <ActiveReservationCard
          cubicle={reserva?.numeroCubiculo ?? flowState.selectedCubicle}
          block={reserva ? `${reserva.hora_inicio} a ${reserva.hora_fin}` : flowState.selectedBlock}
          status="En uso"
        />

        {/* Group 2: Release Summary Card */}
        <Card highlighted>
          <div className="space-y-4 text-left">
            <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
              Resumen de liberación
            </h3>

            <div className="space-y-1">
              <FieldRow
                icon="door_front"
                label="Puerta"
                value={doorCode}
                onHelpClick={() => onOpenHelp('codigo_puerta')}
                helpLabel="Código de la puerta"
              />
              <FieldRow icon="schedule" label="Hora de salida" value={horaLima(new Date())} />
              <FieldRow icon="timer" label="Tiempo usado" value={calculo ? `${calculo.tiempoUsadoMinutos} min` : '…'} />
            </div>

            <div className="pt-2 border-t border-[#D3DFEE] flex items-center justify-between gap-2">
              <span className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
                Cuota devuelta
              </span>
              <StateBadge
                tone="success"
                label={calculo ? calculo.textoHumano : 'Calculando…'}
              />
            </div>
          </div>
        </Card>

        {/* Group 3: Positive Feedback Banner (No penalty, immediate credit) */}
        <InfoBanner title="Sin falta en tu historial">
          Liberar a tiempo no genera falta y devuelve tu cuota al instante.
        </InfoBanner>

        {/* Group 4: Confirm Action */}
        <DangerButton
          icon={isReleasing ? 'hourglass_empty' : 'logout'}
          onClick={handleConfirmRelease}
          disabled={isReleasing || !reserva}
        >
          {isReleasing ? 'Liberando cubículo...' : 'Sí, liberar cubículo'}
        </DangerButton>

        {/* Cancel Action */}
        <SecondaryButton onClick={() => onNavigate('08')}>
          Seguir usando el cubículo
        </SecondaryButton>

        <DemoFooter />
      </div>
    </div>
  );
};

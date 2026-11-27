import React, { useEffect, useState } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  ActiveReservationCard,
  AppIcon,
  Card,
  PrimaryButton,
  ResultSummaryCard,
  SecondaryButton,
  StateBadge,
  StateBanner,
} from '../components/DesignSystem';
import { getReservaActiva, horaLima, notificarResponsable, ReservaDetalle } from '../lib/supabase';

export const Screen19_SoloResponsableLibera: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
}) => {
  const [notified, setNotified] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reserva, setReserva] = useState<ReservaDetalle | null>(null);

  useEffect(() => {
    let mounted = true;
    getReservaActiva({ preferirEstado: 'EN_USO' })
      .then((r) => {
        if (mounted && r.tieneReservaActiva && r.reserva) setReserva(r.reserva);
      })
      .catch((err: any) => {
        if (mounted) setErrorMsg(err?.message || 'No pudimos cargar la reserva de tu grupo. Inténtalo de nuevo.');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const fmtMin = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };
  const totalMin = reserva ? reserva.tiempoUsadoMinutos + reserva.tiempoRecuperableMinutos : 0;
  const usadoPct = totalMin > 0 ? Math.round((reserva!.tiempoUsadoMinutos / totalMin) * 100) : 0;

  const handleNotify = async () => {
    if (notified || isSending) return;
    setIsSending(true);
    setErrorMsg(null);

    try {
      // La reserva sale de Supabase (la del grupo al que pertenece el usuario), no de un ID fijo
      const activa = await getReservaActiva({ preferirEstado: 'EN_USO' });
      if (!activa.tieneReservaActiva || !activa.reserva) {
        throw new Error('No encontramos la reserva de tu grupo.');
      }
      await notificarResponsable({
        reservaId: activa.reserva.id,
        tipo: 'SOLICITUD_LIBERACION',
        mensaje: 'Un integrante solicita que liberes el cubículo para recuperar horas de cuota.',
      });
      setNotified(true);
      onShowToast('Enviaste un aviso a la responsable del grupo', 'info');
    } catch (err: any) {
      // Solo se marca como enviado si la notificación quedó registrada en la base de datos
      setErrorMsg(err?.message || 'No pudimos enviar el aviso a la responsable. Inténtalo de nuevo.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Permiso para liberar"
        onBack={() => onNavigate('08')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={5} name="Liberar cubículo" />

        {errorMsg && (
          <StateBanner tone="error" message={errorMsg} />
        )}

        {/* Compact Active Reservation Card */}
        <ActiveReservationCard
          cubicle={reserva?.numeroCubiculo ?? flowState.selectedCubicle}
          block={reserva ? `${reserva.hora_inicio} a ${reserva.hora_fin}` : flowState.selectedBlock}
          status="En uso"
        />

        {/* Time Progress Card */}
        <Card>
          <div className="space-y-2 text-left">
            <div className="flex items-center justify-between text-[14px] leading-[20px] font-normal text-[#475569] tabular-nums">
              <span>Usado ({horaLima(new Date())}): {reserva ? reserva.tiempoUsadoMinutos : '…'} min</span>
              <span className="font-semibold text-[#1557A0]">
                Quedan {reserva ? fmtMin(reserva.tiempoRecuperableMinutos) : '…'}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#E8F2FF] overflow-hidden">
              <div className="h-full bg-[#1557A0] rounded-full" style={{ width: `${usadoPct}%` }} />
            </div>
          </div>
        </Card>

        {/* Group 2: Unified Error ResultSummaryCard */}
        <ResultSummaryCard
          tone="error"
          icon="cancel"
          title="No puedes liberar este cubículo"
          description="Solo la responsable que hizo la reserva con su cuota puede liberarlo."
          rows={[
            {
              icon: 'door_front',
              label: 'Puerta',
              value: reserva?.codigoPuerta ?? `Cubículo ${flowState.selectedCubicle}`,
              onHelpClick: () => onOpenHelp('codigo_puerta'),
              helpLabel: 'Código de la puerta',
            },
            {
              icon: 'groups',
              label: 'Grupo',
              value: `${reserva?.totalIntegrantesProgramados ?? flowState.personas} integrantes`,
            },
            { icon: 'schedule', label: 'Tu cuota', value: 'Intacta (sin cambios)' },
          ]}
        >
          <div className="w-full pt-2 space-y-3 text-left">
            {notified && (
              <div className="flex items-center justify-between">
                <span className="text-[14px] leading-[20px] font-normal text-[#475569]">
                  Estado del aviso
                </span>
                <StateBadge tone="info" label="Responsable avisada" />
              </div>
            )}
            <SecondaryButton
              icon={notified ? 'check_circle' : 'chat'}
              onClick={handleNotify}
              disabled={notified || isSending}
            >
              {isSending
                ? 'Enviando aviso...'
                : notified
                ? 'Aviso enviado a la responsable'
                : 'Enviar aviso a la responsable'}
            </SecondaryButton>
          </div>
        </ResultSummaryCard>

        {/* Navigation Action */}
        <PrimaryButton icon="door_front" onClick={() => onNavigate('08')}>
          Volver a mi cubículo
        </PrimaryButton>

        <DemoFooter />
      </div>
    </div>
  );
};

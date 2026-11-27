import React, { useState, useEffect, useCallback } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  ActiveReservationCard,
  AppIcon,
  Card,
  CheckInCountdownCard,
  DangerButton,
  FieldRow,
  HelpIconButton,
  InfoBanner,
  PrimaryButton,
  SecondaryButton,
  TextButton,
  StateBanner,
} from '../components/DesignSystem';
import {
  getReservaActiva,
  cancelarReserva,
  crearReserva,
  fechaHoyLima,
  horaLima,
  ReservaActivaResponse,
} from '../lib/supabase';

export const Screen05_MiReserva: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
  checkInSecondsLeft,
}) => {
  const [showGroupCode, setShowGroupCode] = useState(false);
  const [showFloorModal, setShowFloorModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showRuleDetail, setShowRuleDetail] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeData, setActiveData] = useState<ReservaActivaResponse['reserva'] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const durationMin = activeData
    ? Math.round((new Date(activeData.horaFin).getTime() - new Date(activeData.horaInicio).getTime()) / 60000)
    : null;
  const durationLabel = durationMin === null ? '…' : durationMin % 60 === 0 ? `${durationMin / 60} h` : `${durationMin} min`;
  const doorCode = activeData?.codigoPuerta ?? '—';
  const groupCode = activeData?.codigoGrupo ?? '----';
  const registrados = activeData?.integrantesRegistrados ?? 0;
  const totalIntegrantes = activeData?.totalIntegrantesProgramados ?? flowState.personas;
  const subtitulo = activeData
    ? `Son las ${horaLima(new Date())}. Haz check-in con QR antes de las ${horaLima(activeData.toleranciaLimiteCheckIn)}.`
    : undefined;

  // Sincronizar reserva activa desde Supabase
  const fetchActive = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await getReservaActiva({ preferirEstado: 'CONFIRMADA' });
      if (res.tieneReservaActiva && res.reserva) {
        if (res.reserva.estado === 'EN_USO') {
          // Ya hizo check-in: «Mis reservas» muestra la sesión en curso, no la cuenta regresiva ni «Cancelar»
          onUpdateFlowState({ hasActiveReservation: true, isCheckedIn: true, isReleased: false });
          onNavigate('08');
          return;
        }
        setActiveData(res.reserva);
      } else {
        setActiveData(null);
        onUpdateFlowState({ hasActiveReservation: false, isCheckedIn: false });
      }
    } catch (err: any) {
      setActiveData(null);
      setErrorMsg(err?.message || 'No pudimos cargar tu reserva. Inténtalo de nuevo.');
    } finally {
      setIsLoading(false);
    }
    // onNavigate / onUpdateFlowState cambian de identidad en cada render de App; no deben re-disparar la carga
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchActive();
  }, [fetchActive]);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(groupCode);
    setCopied(true);
    onShowToast(`Copiaste el código del grupo ${groupCode}`, 'info');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleConfirmCancel = async () => {
    if (isCancelling) return;
    setIsCancelling(true);
    setErrorMsg(null);

    try {
      if (!activeData?.id) {
        throw new Error('No hay una reserva cargada para cancelar. Reintenta en unos segundos.');
      }
      const reserva = activeData;
      const res = await cancelarReserva(reserva.id, 'Cancelación voluntaria por el estudiante');

      onUpdateFlowState({
        hasActiveReservation: false,
        isCheckedIn: false,
        isReleased: false,
      });
      setShowCancelModal(false);
      onNavigate('01');

      const horas = res.cuotaReintegradaMinutos;
      const texto = horas % 60 === 0 ? `${horas / 60} h` : `${horas} min`;
      // "Deshacer" (spec Pantalla 05): vuelve a crear la misma reserva durante 5 s si el cubículo sigue libre
      onShowToast(`Cancelaste tu reserva. Se reintegraron ${texto} a tu cuota.`, 'info', {
        label: 'Deshacer',
        onClick: async () => {
          try {
            await crearReserva({
              cubiculoId: reserva.cubiculoId,
              fecha: fechaHoyLima(),
              horaInicio: horaLima(reserva.horaInicio),
              horaFin: horaLima(reserva.horaFin),
              cantidadPersonas: reserva.totalIntegrantesProgramados,
            });
            onUpdateFlowState({ hasActiveReservation: true, isCheckedIn: false, isReleased: false });
            onNavigate('05');
            onShowToast('Reserva restaurada.', 'success');
          } catch (e: any) {
            onShowToast(e?.message || 'No se pudo restaurar la reserva.', 'warning');
          }
        },
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'No pudimos cancelar tu reserva. Inténtalo de nuevo.');
      setShowCancelModal(false);
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38] relative">
      <AppHeader title="Mi reserva" onOpenProfile={onOpenProfile} />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={4} name="Check-in" />

        {errorMsg && (
          <StateBanner
            tone="error"
            title="No pudimos cargar tu reserva"
            message={errorMsg}
            actionLabel="Reintentar"
            onAction={fetchActive}
          />
        )}

        {isLoading && !activeData && (
          <div className="p-8 text-center bg-white rounded-[16px] border border-[#D3DFEE] space-y-3 animate-pulse">
            <p className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">Cargando tu reserva...</p>
          </div>
        )}

        {/* Sin reserva activa: salida clara en lugar de una pantalla vacía o con datos de otra reserva */}
        {!isLoading && !activeData && !errorMsg && (
          <Card>
            <div className="space-y-4 text-left">
              <h2 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
                No tienes una reserva activa
              </h2>
              <p className="text-[14px] leading-[20px] text-[#475569]">
                Cuando reserves un cubículo, aquí verás tu cuenta regresiva de check-in, la puerta y el código del grupo.
              </p>
              <PrimaryButton icon="door_front" onClick={() => onNavigate('01')}>
                Buscar un cubículo
              </PrimaryButton>
            </div>
          </Card>
        )}

        {activeData && (
        <>
        {/* Compact Active Reservation Card */}
        <ActiveReservationCard
          cubicle={activeData.numeroCubiculo}
          block={`${activeData.hora_inicio} a ${activeData.hora_fin}`}
          status="Confirmada"
        />

        {/* Shared Live Countdown */}
        <CheckInCountdownCard
          secondsLeft={checkInSecondsLeft}
          subtitle={subtitulo}
          limite={horaLima(activeData.toleranciaLimiteCheckIn)}
        />

        {/* Group 2: Active Reservation Details */}
        <Card>
          <div className="space-y-4 text-left">
            <h2 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
              Detalles de la reserva
            </h2>

            <div className="space-y-1">
              <FieldRow
                icon="door_front"
                label="Puerta"
                value={doorCode}
                onHelpClick={() => onOpenHelp('codigo_puerta')}
                helpLabel="Código de la puerta"
              />
              <FieldRow
                icon="groups"
                label="Integrantes"
                value={`${registrados} de ${totalIntegrantes} en el cubículo`}
              />
              <FieldRow icon="schedule" label="Cuota reservada" value={durationLabel} />
            </div>

            <SecondaryButton icon="location_on" onClick={() => setShowFloorModal(true)}>
              Ubicación del cubículo
            </SecondaryButton>
          </div>
        </Card>

        {/* Group Code Reveal */}
        {showGroupCode && (
          <Card highlighted>
            <div className="space-y-4 text-left animate-fadeIn">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
                    Código del grupo
                  </span>
                  <HelpIconButton
                    label="Código del grupo"
                    onClick={() => onOpenHelp('codigo_grupo')}
                  />
                </div>
                <div className="text-[48px] leading-[52px] font-bold text-[#1557A0] tracking-[0.15em] tabular-nums">
                  {groupCode}
                </div>
                <p className="text-[12px] leading-[16px] font-normal text-[#475569]">
                  Comparte este código con tus compañeros para que confirmen su llegada sin consumir cuota personal.
                </p>
              </div>

              <SecondaryButton icon={copied ? 'check' : 'content_copy'} onClick={handleCopyCode}>
                {copied ? '¡Código copiado!' : 'Copiar código del grupo'}
              </SecondaryButton>
            </div>
          </Card>
        )}

        {/* Group 3: Toggle Action */}
        {!showGroupCode && (
          <SecondaryButton icon="key" onClick={() => setShowGroupCode(true)} disabled={!activeData}>
            Ver código del grupo ({groupCode})
          </SecondaryButton>
        )}

        {/* Group 4: Strict Rule Breakdown */}
        <Card>
          <div className="space-y-3 text-left">
            <button
              type="button"
              onClick={() => setShowRuleDetail((prev) => !prev)}
              aria-expanded={showRuleDetail}
              className="w-full flex items-center justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] rounded-[6px]"
            >
              <div className="flex items-center gap-2">
                <AppIcon name="info" className="text-[#1557A0]" />
                <span className="text-[16px] leading-[24px] font-semibold text-[#0A1E38]">
                  Regla de check-in (10 min)
                </span>
              </div>
              <AppIcon name={showRuleDetail ? 'expand_less' : 'expand_more'} className="text-[#475569]" />
            </button>

            {showRuleDetail && (
              <div className="pt-2 border-t border-[#D3DFEE] space-y-2 text-[14px] leading-[20px] text-[#475569] animate-fadeIn">
                <p>
                  1. Tienes hasta las <strong className="text-[#0A1E38]">{horaLima(activeData.toleranciaLimiteCheckIn)}</strong> para escanear el QR en la puerta.
                </p>
                <p>
                  2. Si no haces check-in a tiempo, la reserva se anulará automáticamente y sumará una falta.
                </p>
              </div>
            )}
          </div>
        </Card>

        {/* Group 5: Primary Action (solo la responsable hace check-in y puede cancelar: BR-04) */}
        {activeData.esTitularResponsable ? (
          <>
            <PrimaryButton icon="qr_code_scanner" onClick={() => onNavigate('06')}>
              Hacer check-in con QR
            </PrimaryButton>

            {/* Cancel Button */}
            <div className="pt-2">
              <TextButton tone="danger" onClick={() => setShowCancelModal(true)}>
                Cancelar reserva
              </TextButton>
            </div>
          </>
        ) : (
          <>
            <InfoBanner title="Reserva de otra responsable">
              Esta reserva la hizo otra persona de tu grupo. Solo ella puede hacer el check-in o cancelarla; tú confirmas tu llegada con el código del grupo.
            </InfoBanner>
            <PrimaryButton icon="group_add" onClick={() => onNavigate('13')}>
              Unirme con código del grupo
            </PrimaryButton>
          </>
        )}
        </>
        )}

        <DemoFooter />
      </div>

      {/* Modal: Confirmar Cancelación */}
      {showCancelModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1E38]/60 backdrop-blur-xs animate-fadeIn"
        >
          <div className="bg-white rounded-[12px] p-6 max-w-sm w-full space-y-4 shadow-xl text-left animate-scaleUp">
            <h3 className="text-[18px] leading-[24px] font-bold text-[#0A1E38]">
              ¿Cancelar reserva?
            </h3>
            <p className="text-[14px] leading-[20px] text-[#475569]">
              Se liberará el Cubículo {activeData?.numeroCubiculo ?? flowState.selectedCubicle} de inmediato. Al cancelar antes del check-in, tus horas de cuota se reintegran al 100% sin generar ninguna falta.
            </p>
            <div className="flex gap-3 pt-2">
              <SecondaryButton onClick={() => setShowCancelModal(false)}>
                Volver
              </SecondaryButton>
              <DangerButton onClick={handleConfirmCancel} disabled={isCancelling}>
                {isCancelling ? 'Cancelando...' : 'Sí, cancelar'}
              </DangerButton>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Plano del Piso */}
      {showFloorModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1E38]/60 backdrop-blur-xs animate-fadeIn"
        >
          <div className="bg-white rounded-[12px] p-6 max-w-sm w-full space-y-4 shadow-xl text-left animate-scaleUp">
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] leading-[24px] font-bold text-[#0A1E38]">
                Plano CIA · Piso 2
              </h3>
              <button
                type="button"
                onClick={() => setShowFloorModal(false)}
                className="text-[#475569] p-1"
              >
                <AppIcon name="close" />
              </button>
            </div>
            <p className="text-[14px] leading-[20px] text-[#475569]">
              Tu Cubículo {activeData?.numeroCubiculo ?? flowState.selectedCubicle} (puerta {doorCode}) está subiendo las escaleras hacia la derecha.
            </p>
            <PrimaryButton onClick={() => setShowFloorModal(false)}>
              Entendido
            </PrimaryButton>
          </div>
        </div>
      )}
    </div>
  );
};

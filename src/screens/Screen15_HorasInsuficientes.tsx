import React, { useEffect, useState } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  AppIcon,
  Card,
  InfoBanner,
  PrimaryButton,
  ResultSummaryCard,
  SecondaryButton,
  StateBanner,
  TextButton,
} from '../components/DesignSystem';
import {
  crearReserva,
  fechaHoyLima,
  inicioBloque,
  bloqueDesde,
  bloqueDesdeAhora,
  minutosDesdeInicioBloque,
  getUsuarioMe,
  ConflictError,
  PerfilUsuarioResponse,
  QuotaExceededError,
} from '../lib/supabase';

const fmtHoras = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
};

export const Screen15_HorasInsuficientes: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
}) => {
  const [showRuleInfo, setShowRuleInfo] = useState(false);
  const [isReserving, setIsReserving] = useState(false);
  const [perfil, setPerfil] = useState<PerfilUsuarioResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    getUsuarioMe()
      .then((p) => {
        if (mounted) setPerfil(p);
      })
      .catch((err: any) => onShowToast(err?.message || 'No se pudo leer tu saldo de cuota.', 'warning'));
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const libreMin = perfil?.cuotas.disponibleHoyMinutos ?? null;
  const usadoMin = perfil?.cuotas.usadoHoyMinutos ?? null;
  const totalMin = libreMin !== null && usadoMin !== null ? libreMin + usadoMin : null;
  const pctUsado = totalMin ? Math.round(((usadoMin ?? 0) / totalMin) * 100) : 0;
  const libreSemanaMin = perfil?.cuotas.disponibleSemanaMinutos ?? null;
  // Para poder reservar 1 h hace falta saldo de hoy Y de la semana
  const puedeUnaHora = libreMin !== null && libreMin >= 60 && (libreSemanaMin === null || libreSemanaMin >= 60);
  const faltaSemana = libreMin !== null && libreMin >= 60 && libreSemanaMin !== null && libreSemanaMin < 60;

  const handleAdjustToOneHour = async () => {
    if (isReserving) return;
    setIsReserving(true);
    setErrorMsg(null);

    try {
      const cubiculoId = flowState.selectedCubiculoId;
      if (!cubiculoId) {
        onShowToast('Elige un cubículo libre en el plano antes de reservar.', 'warning');
        onNavigate('02');
        return;
      }

      // El bloque de 1 h parte del inicio vigente (si el elegido ya quedó viejo, desde este minuto)
      const fechaSel = flowState.fecha && flowState.fecha > fechaHoyLima() ? flowState.fecha : fechaHoyLima();
      const bloque1h =
        fechaSel === fechaHoyLima() && minutosDesdeInicioBloque(flowState.selectedBlock) > 3
          ? bloqueDesdeAhora(60)
          : bloqueDesde(inicioBloque(flowState.selectedBlock), 60);
      await crearReserva({
        cubiculoId,
        fecha: fechaSel,
        horaInicio: `${inicioBloque(bloque1h)}:00`,
        horaFin: `${bloque1h.split(' a ')[1]}:00`,
        cantidadPersonas: flowState.personas,
      });

      onUpdateFlowState({
        selectedBlock: bloque1h,
        hasActiveReservation: true,
        isCheckedIn: false,
        isReleased: false,
      });
      onShowToast(`Reserva confirmada: ${bloque1h}`, 'success');
      onNavigate('04');
    } catch (err: any) {
      // Se informa el motivo real (sin cuota, cubículo tomado, sin sesión...) en lugar de simular éxito
      if (err instanceof ConflictError) {
        onShowToast('El cubículo acaba de ser reservado por otro grupo.', 'warning');
        onNavigate('16');
      } else if (err instanceof QuotaExceededError) {
        setErrorMsg('Tu cuota no alcanza ni para 1 hora. Prueba con otro día.');
      } else {
        setErrorMsg(err?.message || 'No pudimos confirmar tu reserva. Inténtalo de nuevo.');
      }
    } finally {
      setIsReserving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Cuota insuficiente"
        onBack={() => onNavigate('03')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={3} name="Integrantes y reserva" />

        {/* Group 1: Context Card (Chosen options summary) */}
        <Card>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0 text-left">
              <AppIcon name="door_front" className="text-[#1557A0]" />
              <div className="min-w-0 space-y-1">
                <h3 className="text-[16px] leading-[22px] font-semibold text-[#0A1E38] truncate">
                  Cubículo {flowState.selectedCubicle} · CIA Piso 2
                </h3>
                <p className="text-[14px] leading-[20px] font-normal text-[#475569] tabular-nums">
                  {flowState.selectedBlock} · {flowState.personas} personas
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowRuleInfo(!showRuleInfo)}
              aria-label="Ver regla de cuota diaria"
              aria-expanded={showRuleInfo}
              className="min-w-[48px] min-h-[48px] -mr-2 rounded-[10px] flex items-center justify-center text-[#1557A0] hover:bg-[#E8F2FF] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
            >
              <AppIcon name={showRuleInfo ? 'expand_less' : 'info'} />
            </button>
          </div>

          {showRuleInfo && (
            <div className="mt-3 pt-3 border-t border-[#D3DFEE] text-[14px] leading-[20px] font-normal text-[#0A1E38] text-left animate-fadeIn">
              {`La cuota asigna ${totalMin !== null ? fmtHoras(totalMin) : '30 h'} máximas por estudiante (límite semanal: ${perfil ? fmtHoras(perfil.cuotas.maxSemanaMinutos) : '30 h'}).`}
            </div>
          )}
        </Card>

        {/* Group 2: Unified Error ResultSummaryCard (Heuristic 9.2) */}
        <ResultSummaryCard
          tone="error"
          icon="cancel"
          title={libreMin === null ? 'Consultando tu cuota…' : libreMin > 0 ? `Te queda ${fmtHoras(libreMin)} libre hoy` : 'Ya no te queda cuota hoy'}
          description={
            puedeUnaHora
              ? 'Este bloque requiere 2 h. Puedes reservar 1 h o elegir otro día.'
              : faltaSemana
              ? `Te quedan ${fmtHoras(libreSemanaMin ?? 0)} de cuota esta semana, que no alcanzan para 1 h. Prueba la próxima semana.`
              : 'Este bloque requiere más cuota de la que tienes disponible. Elige otro día.'
          }
          rows={[
            {
              icon: 'schedule',
              label: 'Cuota libre hoy',
              value: libreMin === null ? '…' : `${fmtHoras(libreMin)} libre`,
              onHelpClick: () => onOpenHelp('cuota'),
              helpLabel: 'Cuota libre hoy',
            },
            {
              icon: 'schedule',
              label: 'Cuota usada hoy',
              value: usadoMin === null || totalMin === null ? '…' : `${fmtHoras(usadoMin)} usada de ${fmtHoras(totalMin)}`,
            },
            { icon: 'timelapse', label: 'Bloque deseado', value: `2 h (${flowState.selectedBlock})` },
          ]}
        >
          {/* Barra de cuota con datos reales */}
          <div className="w-full space-y-2 pt-2 text-left">
            <div className="flex items-center justify-between text-[12px] leading-[16px] text-[#475569] tabular-nums">
              <span className="font-semibold text-[#1557A0]">
                Usada: {usadoMin === null ? '…' : `${fmtHoras(usadoMin)} (${pctUsado}%)`}
              </span>
              <span className="font-semibold text-[#0C6B40]">
                Disponible: {libreMin === null ? '…' : `${fmtHoras(libreMin)} (${100 - pctUsado}%)`}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#E8F2FF] overflow-hidden flex">
              <div className="bg-[#1557A0] h-full" style={{ width: `${pctUsado}%` }} />
              <div className="bg-[#0C6B40] h-full" style={{ width: `${100 - pctUsado}%` }} />
            </div>
          </div>
        </ResultSummaryCard>

        {/* Group 3: Positive Suggestion InfoBanner */}
        <InfoBanner
          title="Solución rápida"
          onHelpClick={() => onOpenHelp('cuota')}
          helpLabel="Solución de cuota"
        >
          Puedes reservar 1 h desde las {inicioBloque(flowState.selectedBlock)} con tu cuota restante y sin penalización.
        </InfoBanner>

        {errorMsg && <StateBanner tone="error" title="No pudimos confirmar tu reserva" message={errorMsg} />}

        {/* Group 4: 1-Tap Solution Action */}
        <div className="space-y-3">
          <PrimaryButton
            icon={isReserving ? 'hourglass_empty' : 'schedule'}
            onClick={handleAdjustToOneHour}
            disabled={isReserving || !puedeUnaHora}
          >
            {isReserving ? 'Confirmando tu reserva...' : `Reservar 1 h desde las ${inicioBloque(flowState.selectedBlock)}`}
          </PrimaryButton>

          <SecondaryButton icon="schedule" onClick={() => onNavigate('01')}>
            Elegir otro bloque horario
          </SecondaryButton>

          <TextButton icon="arrow_back" onClick={() => onNavigate('03')}>
            Volver a mi reserva
          </TextButton>
        </div>

        <DemoFooter />
      </div>
    </div>
  );
};

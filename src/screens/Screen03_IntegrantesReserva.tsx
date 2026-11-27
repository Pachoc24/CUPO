import React, { useState, useEffect } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  AppIcon,
  Card,
  FieldRow,
  HelpIconButton,
  InfoBanner,
  PrimaryButton,
  SecondaryButton,
  StateBadge,
  StateBanner,
} from '../components/DesignSystem';
import {
  crearReserva,
  fechaHoyLima,
  duracionBloque,
  inicioBloque,
  limiteCheckInBloque,
  bloqueDesdeAhora,
  minutosDesdeInicioBloque,
  getUsuarioMe,
  PerfilUsuarioResponse,
  ConflictError,
  QuotaExceededError,
  ForbiddenError,
} from '../lib/supabase';

export const Screen03_IntegrantesReserva: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
}) => {
  const [isConfirming, setIsConfirming] = useState(false);
  const [showRuleDetail, setShowRuleDetail] = useState(false);
  const [perfil, setPerfil] = useState<PerfilUsuarioResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<'ver_reserva' | null>(null);
  const [avisoBloque, setAvisoBloque] = useState<string | null>(null);

  // Si el bloque ya empezó hace varios minutos (el usuario tardó en decidir), se actualiza a "desde ahora"
  // para no perder la tolerancia de 10 min ni chocar con el rechazo "horario pasado" del servidor.
  const hoyLima = fechaHoyLima();
  const fechaSel = flowState.fecha && flowState.fecha > hoyLima ? flowState.fecha : hoyLima;
  const actualizarBloqueSiVencido = (): boolean => {
    // Solo aplica a bloques de hoy; un bloque de mañana no puede estar vencido
    if (fechaSel !== hoyLima) return false;
    if (minutosDesdeInicioBloque(flowState.selectedBlock) <= 3) return false;
    const nuevo = bloqueDesdeAhora(duracionBloque(flowState.selectedBlock));
    onUpdateFlowState({ selectedBlock: nuevo });
    setAvisoBloque(
      `El horario que habías elegido ya empezó. Lo actualizamos a ${nuevo} para que tengas tus 10 minutos completos de check-in. Revisa los datos y confirma.`
    );
    return true;
  };

  useEffect(() => {
    actualizarBloqueSiVencido();
    // Solo al entrar a la pantalla
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isOneHour = duracionBloque(flowState.selectedBlock) <= 60;
  const blockMinutes = isOneHour ? 60 : 120;
  const hoursUsed = isOneHour ? '1 h' : '2 h';
  const formatHours = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };
  // Saldo real (Supabase). Mientras carga, no se muestra un número inventado.
  const availableToday = perfil?.cuotas.disponibleHoyMinutos ?? null;
  const remainingToday = availableToday === null ? '…' : formatHours(Math.max(0, availableToday - blockMinutes));
  const isFormComplete = Boolean(
    flowState.selectedCubiculoId && flowState.selectedBlock && flowState.personas >= 2
  );

  // Cargar perfil y saldo real del usuario antes de confirmar
  useEffect(() => {
    let mounted = true;
    getUsuarioMe()
      .then((data) => {
        if (mounted) setPerfil(data);
      })
      .catch((err: any) => {
        if (mounted) setErrorMsg(err?.message || 'No se pudo cargar tu saldo de cuota.');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleConfirm = async () => {
    if (isConfirming || !isFormComplete) return;
    setErrorMsg(null);
    setErrorAccion(null);

    // El usuario tardó en confirmar: se actualiza el horario y se le pide revisar antes de enviar
    if (actualizarBloqueSiVencido()) return;

    setIsConfirming(true);

    try {
      // 1. Parsear horas del bloque seleccionado
      const [start, end] = flowState.selectedBlock.split(' a ');
      const horaInicio = start ? `${start}:00` : '15:00:00';
      const horaFin = end ? `${end}:00` : '17:00:00';
      const cubiculoId = flowState.selectedCubiculoId;
      if (!cubiculoId) {
        setErrorMsg('Elige un cubículo libre en el plano antes de confirmar.');
        return;
      }

      // 2. Validación preventiva de saldo (antes de pedir nada al servidor)
      if (perfil) {
        const { disponibleHoyMinutos: hoy, disponibleSemanaMinutos: semana } = perfil.cuotas;
        if (semana < blockMinutes) {
          setErrorMsg(
            `Esta semana te quedan ${formatHours(semana)} de cuota y este bloque necesita ${hoursUsed}. Elige un bloque más corto o espera al lunes.`
          );
          return;
        }
        if (hoy < blockMinutes) {
          onNavigate('15'); // Screen 15: Horas insuficientes (ofrece ajustar a 1 h o elegir otro día)
          return;
        }
      }

      // 3. Mutación real transaccional en Supabase (valida cuota, sanción y concurrencia en el servidor)
      await crearReserva({
        cubiculoId,
        fecha: fechaSel,
        horaInicio,
        horaFin,
        cantidadPersonas: flowState.personas,
      });

      // 4. Actualizar estado de la app en caso de éxito
      onUpdateFlowState({
        hasActiveReservation: true,
        isCheckedIn: false,
        isReleased: false,
      });
      onShowToast('Reserva confirmada para tu grupo', 'success');
      onNavigate('04');
    } catch (err: any) {
      if (err instanceof ConflictError || err?.statusCode === 409) {
        onShowToast('Otro grupo reservó ese cubículo justo antes que tú. No se descontó tu cuota.', 'warning');
        onNavigate('16'); // Screen 16: Espacio ya reservado
        return;
      }
      if (err instanceof QuotaExceededError || err?.statusCode === 422) {
        onNavigate('15'); // Screen 15: Horas insuficientes
        return;
      }
      if (err instanceof ForbiddenError || err?.statusCode === 403) {
        setErrorMsg(err?.message || 'Tu cuenta está suspendida temporalmente por acumular 3 faltas en el ciclo.');
        return;
      }
      if (err?.errorCode === 'HORARIO_PASADO') {
        // El servidor (hora oficial) considera vencido el bloque: se actualiza y se pide confirmar de nuevo
        const nuevo = bloqueDesdeAhora(duracionBloque(flowState.selectedBlock));
        onUpdateFlowState({ selectedBlock: nuevo });
        setAvisoBloque(`Actualizamos tu horario a ${nuevo} porque el anterior ya empezó. Revisa los datos y confirma.`);
        return;
      }
      if (err?.errorCode === 'RESERVA_ACTIVA_EXISTENTE') {
        setErrorAccion('ver_reserva');
      }

      // Cualquier otro error (sin sesión, red...) se muestra en lenguaje claro: no se confirma ninguna
      // reserva que no exista en la base de datos.
      setErrorMsg(err?.message || 'No pudimos confirmar tu reserva. Inténtalo de nuevo.');
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Integrantes y reserva"
        onBack={() => onNavigate('02')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <div className="space-y-2 text-left">
          <StageChip step={3} name="Integrantes y reserva" />
          <h2 className="text-[22px] leading-[28px] font-semibold text-[#0A1E38]">
            Revisa tu reserva
          </h2>
          <p className="text-[14px] leading-[20px] font-normal text-[#475569]">
            Verifica el cubículo, las horas que usarás y la regla de check-in.
          </p>
        </div>

        {avisoBloque && (
          <StateBanner tone="warning" title="Actualizamos tu horario" message={avisoBloque} />
        )}

        {errorMsg && (
          <StateBanner tone="error" title="No pudimos confirmar tu reserva" message={errorMsg}>
            {errorAccion === 'ver_reserva' && (
              <div className="pt-2">
                <SecondaryButton icon="calendar_today" onClick={() => onNavigate('05')}>
                  Ver mi reserva activa
                </SecondaryButton>
              </div>
            )}
          </StateBanner>
        )}

        {!flowState.selectedCubiculoId && (
          <StateBanner tone="warning" title="Falta elegir un cubículo" message="Elige un cubículo libre en el plano para poder confirmar.">
            <div className="pt-2">
              <SecondaryButton icon="map" onClick={() => onNavigate('02')}>
                Elegir cubículo en el plano
              </SecondaryButton>
            </div>
          </StateBanner>
        )}

        {/* Group 1: Complete Reservation Summary */}
        <Card>
          <div className="space-y-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-2">
                <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
                  Cubículo {flowState.selectedCubicle} · CIA Piso 2
                </h3>
                <p className="text-[14px] leading-[20px] font-normal text-[#475569]">
                  Puerta del Cubículo {flowState.selectedCubicle}
                </p>
              </div>
              <StateBadge tone="success" label="Disponible" />
            </div>

            <div className="space-y-1">
              <FieldRow icon="door_front" label="Tipo" value="Cubículo" />
              <FieldRow icon="calendar_today" label="Día" value={fechaSel === hoyLima ? 'Hoy' : `Mañana (${fechaSel})`} />
              <FieldRow icon="schedule" label="Bloque horario" value={flowState.selectedBlock} />
              <FieldRow
                icon="groups"
                label="Integrantes"
                value={`Grupal (${flowState.personas} personas)`}
              />
              <FieldRow
                icon="schedule"
                label="Tolerancia de check-in"
                value={`De ${inicioBloque(flowState.selectedBlock)} a ${limiteCheckInBloque(flowState.selectedBlock)}`}
                onHelpClick={() => onOpenHelp('tolerancia')}
                helpLabel="Tolerancia de check-in"
              />
            </div>
          </div>
        </Card>

        {/* Group 2: Informative Group Members */}
        <Card>
          <div className="space-y-4 text-left">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
                Integrantes del grupo
              </h3>
              <span className="text-[14px] leading-[20px] font-semibold text-[#1557A0] tabular-nums">
                1 de {flowState.personas} en lista
              </span>
            </div>

            <div className="space-y-3">
              <div className="p-3 rounded-[10px] bg-[#E8F2FF] border border-[#1557A0]/30 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="block text-[16px] leading-[24px] font-semibold text-[#0A1E38]">
                    Tú (responsable)
                  </span>
                  <span className="block text-[12px] leading-[16px] font-normal text-[#475569]">
                    Aporta {hoursUsed} de cuota hoy
                  </span>
                </div>
                <StateBadge tone="info" label="Responsable" />
              </div>

              {Array.from({ length: flowState.personas - 1 }).map((_, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-[10px] bg-[#F3F6FA] border border-[#D3DFEE] flex items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <span className="block text-[16px] leading-[24px] font-normal text-[#0A1E38]">
                      Integrante {idx + 2}
                    </span>
                    <span className="block text-[12px] leading-[16px] font-normal text-[#475569]">
                      Se une al hacer check-in con el código del grupo
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[12px] leading-[16px] font-semibold text-[#475569]">
                    <AppIcon name="schedule" />
                    <span>Pendiente</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {/* Group 3: Explicit Quota Deduction Summary */}
        <Card>
          <div className="space-y-3 text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
                  Cuota diaria
                </h3>
                <HelpIconButton label="Cuota de hoy" onClick={() => onOpenHelp('cuota')} />
              </div>
              <StateBadge tone="info" label={`${perfil ? formatHours(perfil.cuotas.maxHoyMinutos) : '…'} al día`} />
            </div>

            <div className="space-y-2">
              <div className="w-full h-2.5 rounded-full bg-[#E8F2FF] overflow-hidden">
                <div
                  className="h-full bg-[#1557A0] rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.round((blockMinutes / (perfil?.cuotas.maxHoyMinutos || 1800)) * 100))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[12px] leading-[16px] text-[#475569] tabular-nums">
                <span>
                  Antes de reservar: {availableToday === null ? '…' : formatHours(availableToday)} de {perfil ? formatHours(perfil.cuotas.maxHoyMinutos) : '…'} libres
                </span>
                <span className="font-semibold text-[#1557A0]">Descuenta {hoursUsed}</span>
              </div>
            </div>

            <div className="p-3 rounded-[10px] bg-[#E8F2FF] border border-[#1557A0]/20 flex items-center justify-between gap-3">
              <span className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
                Te quedarán hoy
              </span>
              <span className="text-[16px] leading-[24px] font-bold text-[#1557A0] tabular-nums">
                {remainingToday}
              </span>
            </div>
          </div>
        </Card>

        {/* Group 4: Strict Rule Breakdown with Expandable Accordion */}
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
                  1. Tienes hasta las <strong className="text-[#0A1E38]">{limiteCheckInBloque(flowState.selectedBlock)}</strong> para escanear el QR en la puerta del cubículo.
                </p>
                <p>
                  2. Si no haces check-in a tiempo, la reserva se anulará automáticamente y sumará una falta a tu historial.
                </p>
                <p>
                  3. Tus acompañantes podrán ingresar con el código que recibirás tras confirmar.
                </p>
              </div>
            )}
          </div>
        </Card>

        {/* Group 5: Primary Action */}
        <PrimaryButton
          icon={isConfirming ? 'hourglass_empty' : 'check'}
          onClick={handleConfirm}
          disabled={isConfirming || !isFormComplete}
        >
          {isConfirming ? 'Confirmando tu reserva...' : 'Confirmar reserva'}
        </PrimaryButton>

        <SecondaryButton icon="arrow_back" onClick={() => onNavigate('02')} disabled={isConfirming}>
          Cambiar cubículo u horario
        </SecondaryButton>

        <DemoFooter />
      </div>
    </div>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  ActiveReservationCard,
  AppIcon,
  Card,
  CheckInCountdownCard,
  HelpIconButton,
  InfoBanner,
  PrimaryButton,
  SecondaryButton,
  StateBanner,
  TextButton,
} from '../components/DesignSystem';
import {
  checkInQR,
  checkInCodigoPuerta,
  ejecutarVerificacionToleranciaCheckin,
  getReservaActiva,
  horaLima,
  obtenerQrTokenCubiculo,
  GoneError,
  limiteCheckInBloque,
  ReservaDetalle,
} from '../lib/supabase';

export const Screen06_EscanearQR: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
  checkInSecondsLeft,
}) => {
  const [reserva, setReserva] = useState<ReservaDetalle | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [yaEnUso, setYaEnUso] = useState(false);
  const expectedDoorCode = reserva?.codigoPuerta ?? '';
  const [torchOn, setTorchOn] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [useDoorCode, setUseDoorCode] = useState(false);
  const [doorCodeInput, setDoorCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const doorInputRef = useRef<HTMLInputElement>(null);

  // La reserva y su puerta salen de Supabase (no se asume el Cubículo 4 ni un ID fijo)
  useEffect(() => {
    let mounted = true;
    getReservaActiva({ preferirEstado: 'CONFIRMADA' })
      .then((res) => {
        if (!mounted) return;
        if (res.tieneReservaActiva && res.reserva?.estado === 'EN_USO') {
          setYaEnUso(true);
          setLoadError('Ya hiciste check-in en tu reserva actual: tu cubículo está en uso.');
        } else if (res.tieneReservaActiva && res.reserva) setReserva(res.reserva);
        else setLoadError('No tienes una reserva pendiente de check-in. Reserva un cubículo para poder escanear su QR.');
      })
      .catch((err: any) => {
        if (mounted) setLoadError(err?.message || 'No pudimos cargar tu reserva. Inténtalo de nuevo.');
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Ventana vencida: el servidor es quien anula la reserva, devuelve la cuota y registra la falta
  const handleToleranciaVencida = async () => {
    try {
      await ejecutarVerificacionToleranciaCheckin();
    } catch {
      // Si el cron no se pudo invocar desde el cliente, la anulación la hará el worker programado
    }
    onUpdateFlowState({ hasActiveReservation: false, isCheckedIn: false });
    onNavigate('18'); // Screen 18: Reserva anulada por tolerancia
  };

  const handleCheckInError = async (err: any) => {
    if (err instanceof GoneError || err?.statusCode === 410) {
      await handleToleranciaVencida();
      return;
    }
    if (err?.errorCode === 'QR_OTRO_AMBIENTE') {
      onNavigate('17'); // Screen 17: QR de otro cubículo
      return;
    }
    // Cualquier otro rechazo (aún no inicia el bloque, código incorrecto, sin sesión...) se explica en pantalla
    const msg = err?.message || 'No pudimos registrar tu check-in. Inténtalo de nuevo.';
    setCodeError(msg);
    onShowToast(msg, 'warning');
  };

  const onCheckInOk = () => {
    onUpdateFlowState({ hasActiveReservation: true, isCheckedIn: true, isReleased: false });
    onShowToast(`Check-in confirmado a las ${horaLima(new Date())}`, 'success');
    onNavigate('07');
  };

  // Check-in por escaneo de QR (el prototipo no tiene cámara: se "escanea" el token real del cubículo reservado)
  const handleSimulateScan = async () => {
    if (isScanning || !reserva) return;
    setIsScanning(true);
    setCodeError(null);

    try {
      const qrToken = await obtenerQrTokenCubiculo(reserva.cubiculoId);
      await checkInQR(reserva.id, qrToken);
      onCheckInOk();
    } catch (err: any) {
      await handleCheckInError(err);
    } finally {
      setIsScanning(false);
    }
  };

  // Check-in por digitación manual de código de puerta (Heurística 7.3)
  const handleConfirmDoorCode = async () => {
    if (isScanning || !reserva) return;
    const clean = doorCodeInput.trim().toUpperCase();

    if (clean !== expectedDoorCode.toUpperCase()) {
      setCodeError(`El código no coincide con la puerta ${expectedDoorCode}. Revisa la placa junto al QR.`);
      return;
    }

    setCodeError(null);
    setIsScanning(true);

    try {
      await checkInCodigoPuerta(reserva.id, clean);
      onCheckInOk();
    } catch (err: any) {
      await handleCheckInError(err);
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Check-in con QR"
        onBack={() => onNavigate('05')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <div className="space-y-2 text-left">
          <StageChip step={4} name="Check-in" />
          <h2 className="text-[22px] leading-[28px] font-semibold text-[#0A1E38]">
            {useDoorCode ? 'Escribe el código de la puerta' : 'Escanea el QR de la puerta'}
          </h2>
        </div>

        {loadError && (
          <StateBanner tone={yaEnUso ? 'warning' : 'error'} title={yaEnUso ? 'Tu check-in ya está hecho' : 'No hay check-in pendiente'} message={loadError}>
            <div className="pt-2">
              {yaEnUso ? (
                <SecondaryButton icon="door_front" onClick={() => onNavigate('08')}>
                  Ir a mi cubículo en uso
                </SecondaryButton>
              ) : (
                <SecondaryButton icon="door_front" onClick={() => onNavigate('01')}>
                  Buscar un cubículo
                </SecondaryButton>
              )}
            </div>
          </StateBanner>
        )}

        {/* Compact Active Reservation Card */}
        <ActiveReservationCard
          cubicle={reserva?.numeroCubiculo ?? flowState.selectedCubicle}
          block={reserva ? `${reserva.hora_inicio} a ${reserva.hora_fin}` : flowState.selectedBlock}
          status="Confirmada"
        />

        {/* Shared Live Countdown */}
        <CheckInCountdownCard
          secondsLeft={checkInSecondsLeft}
          limite={reserva ? horaLima(reserva.toleranciaLimiteCheckIn) : limiteCheckInBloque(flowState.selectedBlock)}
        />

        {/* El check-in lo hace solo la responsable; quien llega como acompañante usa el código del grupo (H5) */}
        {reserva && !reserva.esTitularResponsable && (
          <StateBanner tone="warning" title="El check-in lo hace la responsable">
            <div className="space-y-2">
              <p>Esta reserva la hizo otra persona de tu grupo. Tú confirmas tu llegada con el código de 4 dígitos que ella te comparta.</p>
              <SecondaryButton icon="group_add" onClick={() => onNavigate('13')}>
                Unirme con código del grupo
              </SecondaryButton>
            </div>
          </StateBanner>
        )}

        {/* Mensaje del último intento fallido, visible también en modo cámara (antes solo salía un aviso de 2 s) */}
        {!useDoorCode && codeError && <StateBanner tone="error" title="No se pudo hacer el check-in" message={codeError} />}

        {/* Alternative Check-in Paths: QR Scan OR Door Code Input (Heuristic 7.3) */}
        {useDoorCode ? (
          <Card highlighted>
            <div className="space-y-4 text-left animate-fadeIn">
              <div className="space-y-2">
                <label
                  htmlFor="qr-door-code-input"
                  className="block text-[14px] leading-[20px] font-semibold text-[#0A1E38]"
                >
                  Código impreso bajo el QR
                </label>
                <input
                  ref={doorInputRef}
                  id="qr-door-code-input"
                  type="text"
                  value={doorCodeInput}
                  onChange={(e) => {
                    setDoorCodeInput(e.target.value);
                    if (codeError) setCodeError(null);
                  }}
                  aria-invalid={Boolean(codeError)}
                  placeholder={`Ejemplo: ${expectedDoorCode}`}
                  className={`w-full min-h-[48px] px-4 rounded-[10px] bg-white text-[16px] leading-[24px] font-semibold tracking-wider uppercase focus:outline-none focus:ring-2 ${
                    codeError
                      ? 'border-2 border-[#B91C1C] focus:ring-[#B91C1C]'
                      : 'border border-[#D3DFEE] focus:ring-[#1557A0]'
                  }`}
                />
              </div>

              {codeError && (
                <StateBanner tone="error" message={codeError} />
              )}

              <PrimaryButton
                icon={isScanning ? 'hourglass_empty' : 'check'}
                onClick={handleConfirmDoorCode}
                disabled={isScanning || !doorCodeInput.trim() || !reserva}
              >
                {isScanning ? 'Validando tu código...' : `Confirmar código ${expectedDoorCode}`}
              </PrimaryButton>

              <SecondaryButton
                icon="qr_code_scanner"
                onClick={() => {
                  setUseDoorCode(false);
                  setCodeError(null);
                }}
              >
                Volver a la cámara QR
              </SecondaryButton>
            </div>
          </Card>
        ) : (
          <Card>
            <div className="space-y-4 text-center">
              <div className="relative aspect-square max-w-[260px] mx-auto rounded-[16px] bg-[#0A1E38] overflow-hidden flex items-center justify-center border-2 border-[#1557A0]/40 shadow-inner">
                {/* Simulated Camera Viewfinder Grid */}
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#1557A0]/10 to-transparent animate-pulse" />
                <div className="relative w-[180px] h-[180px] border-2 border-dashed border-white/60 rounded-[12px] flex items-center justify-center">
                  <AppIcon name="qr_code_2" className="text-white/80 text-[64px]" />
                </div>

                {/* Torch button overlay */}
                <button
                  type="button"
                  onClick={() => {
                    setTorchOn(!torchOn);
                    onShowToast(torchOn ? 'Linterna apagada' : 'Linterna encendida', 'info');
                  }}
                  className="absolute bottom-3 right-3 p-2.5 rounded-full bg-white/20 text-white hover:bg-white/30 backdrop-blur-sm transition"
                  aria-label="Encender linterna"
                >
                  <AppIcon name={torchOn ? 'flash_on' : 'flash_off'} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-[14px] leading-[20px] text-[#475569]">
                  Apunta la cámara al código QR ubicado en la placa de la puerta {expectedDoorCode}.
                </p>
                <HelpIconButton label="Código de la puerta" onClick={() => onOpenHelp('codigo_puerta')} />
              </div>

              <PrimaryButton
                icon={isScanning ? 'hourglass_empty' : 'qr_code_scanner'}
                onClick={handleSimulateScan}
                disabled={isScanning || !reserva}
              >
                {isScanning ? 'Verificando tu QR...' : 'Hacer check-in con QR'}
              </PrimaryButton>

              <SecondaryButton
                icon="keyboard"
                onClick={() => {
                  setUseDoorCode(true);
                  setTimeout(() => doorInputRef.current?.focus(), 100);
                }}
              >
                Escribir código de la puerta
              </SecondaryButton>
            </div>
          </Card>
        )}

        {/* Link for companions to join instead */}
        <button
          type="button"
          onClick={() => onNavigate('13')}
          className="w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-white hover:bg-[#E8F2FF] active:bg-[#D4E6FF] border border-[#1557A0] text-[#1557A0] text-[16px] leading-[20px] font-semibold flex items-center justify-center gap-2 text-center transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] focus-visible:ring-offset-2"
        >
          <AppIcon name="group" />
          <span>¿Eres acompañante? Unirme con código del grupo</span>
        </button>

        <DemoFooter />
      </div>
    </div>
  );
};

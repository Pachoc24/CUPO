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
  ResultSummaryCard,
  SecondaryButton,
  StateBanner,
  TextButton,
} from '../components/DesignSystem';
import {
  checkInCodigoPuerta,
  ejecutarVerificacionToleranciaCheckin,
  getReservaActiva,
  horaLima,
  GoneError,
  limiteCheckInBloque,
  ReservaDetalle,
} from '../lib/supabase';

export const Screen17_QROtroAmbiente: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
  checkInSecondsLeft,
}) => {
  const [showManualBox, setShowManualBox] = useState(false);
  const [reserva, setReserva] = useState<ReservaDetalle | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const doorInputRef = useRef<HTMLInputElement>(null);
  const expectedCode = reserva?.codigoPuerta ?? '';
  const expectedNum = reserva?.numeroCubiculo ?? flowState.selectedCubicle;

  useEffect(() => {
    let mounted = true;
    getReservaActiva({ preferirEstado: 'CONFIRMADA' })
      .then((res) => {
        if (mounted && res.tieneReservaActiva && res.reserva) setReserva(res.reserva);
      })
      .catch((err: any) => {
        if (mounted) setCodeError(err?.message || 'No pudimos cargar tu reserva. Inténtalo de nuevo.');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleValidateManualCode = async () => {
    if (isValidating || !reserva) return;
    const clean = manualCode.trim().toUpperCase();

    // Validación inmediata en pantalla; el servidor vuelve a validar el código y la ventana de 10 min
    if (clean !== expectedCode.toUpperCase()) {
      setCodeError(`Este código no coincide con la puerta ${expectedCode}. Revisa la placa junto al QR.`);
      return;
    }

    setCodeError(null);
    setIsValidating(true);

    try {
      // Llamada real al RPC de check-in por código de puerta en Supabase
      await checkInCodigoPuerta(reserva.id, clean);

      onUpdateFlowState({ hasActiveReservation: true, isCheckedIn: true, isReleased: false });
      onShowToast(`Check-in confirmado a las ${horaLima(new Date())} en el Cubículo ${expectedNum}`, 'success');
      onNavigate('07');
    } catch (err: any) {
      if (err instanceof GoneError || err?.statusCode === 410) {
        try {
          await ejecutarVerificacionToleranciaCheckin();
        } catch {
          /* la anulación la completa el worker programado */
        }
        onUpdateFlowState({ hasActiveReservation: false, isCheckedIn: false });
        onNavigate('18');
        return;
      }
      setCodeError(err.message || 'No pudimos validar el código. Inténtalo de nuevo.');
    } finally {
      setIsValidating(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="QR de otro cubículo"
        onBack={() => onNavigate('06')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={4} name="Check-in" />

        {/* Compact Active Reservation Card (Heuristic 6.1) */}
        <ActiveReservationCard
          cubicle={reserva?.numeroCubiculo ?? flowState.selectedCubicle}
          block={reserva ? `${reserva.hora_inicio} a ${reserva.hora_fin}` : flowState.selectedBlock}
          status="Confirmada"
        />

        {/* Shared Live Countdown (Heuristic 1.1) */}
        <CheckInCountdownCard
          secondsLeft={checkInSecondsLeft}
          limite={reserva ? horaLima(reserva.toleranciaLimiteCheckIn) : limiteCheckInBloque(flowState.selectedBlock)}
        />

        {/* Group 2: Unified ResultSummaryCard + Non-clickable Schematic Hallway Plan */}
        <ResultSummaryCard
          tone="error"
          icon="cancel"
          title="Este QR es de otro cubículo"
          description={`Tu reserva está en el Cubículo ${expectedNum} (puerta ${expectedCode || '—'}).`}
        >
          <div className="w-full bg-[#F3F6FA] rounded-[12px] p-4 border border-[#D3DFEE] text-left space-y-3">
            <div className="flex items-center justify-between text-[12px] leading-[16px] font-semibold text-[#0A1E38]">
              <span>Plano del pasillo</span>
              <span className="flex items-center font-normal text-[#475569]">
                Puerta {expectedCode || '—'}
                <HelpIconButton label="Código de la puerta" onClick={() => onOpenHelp('codigo_puerta')} />
              </span>
            </div>

            <div className="flex items-center justify-between text-[12px] leading-[16px] font-normal text-[#475569]">
              <span>← Escaleras</span>
              <span>Ventanal norte →</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {/* Esquema derivado de TU cubículo real: sus puertas vecinas no son la tuya (no se inventan estados) */}
              {(() => {
                const n = parseInt(String(expectedNum), 10);
                const vecino = (k: number) => (Number.isFinite(n) && k >= 1 ? `C-${String(k).padStart(2, '0')}` : '···');
                return [
                  { id: vecino(n - 1), label: 'Otra puerta', icon: 'cancel', kind: 'wrong' as const },
                  { id: vecino(n), label: 'Tu cubículo', icon: 'check_circle', kind: 'target' as const },
                  { id: vecino(n + 1), label: 'Otra puerta', icon: 'cancel', kind: 'wrong' as const },
                ];
              })().map((room, idx) => (
                <div
                  key={`${room.id}-${idx}`}
                  className={`min-h-[72px] min-w-[48px] px-1 py-2 rounded-[10px] flex flex-col items-center justify-between ${
                    room.kind === 'target'
                      ? 'bg-[#1557A0] text-white border-2 border-[#1557A0]'
                      : room.kind === 'wrong'
                      ? 'bg-white text-[#991B1B] border-2 border-[#991B1B]'
                      : 'bg-white text-[#475569] border border-[#D3DFEE]'
                  }`}
                >
                  <span className="text-[12px] leading-[16px] font-semibold tabular-nums">
                    {room.id}
                  </span>
                  <AppIcon name={room.icon} />
                  <span className="text-[12px] leading-[16px] font-normal">{room.label}</span>
                </div>
              ))}
            </div>

            <InfoBanner>
              Dirígete al Cubículo {expectedNum} (puerta {expectedCode || '—'}) y escanea el QR de esa puerta.
            </InfoBanner>
          </div>
        </ResultSummaryCard>

        {/* Manual Code Input with visible label (if toggled open) */}
        {showManualBox && (
          <Card highlighted>
            <div className="space-y-4 text-left animate-fadeIn">
              <div className="space-y-2">
                <label
                  htmlFor="door-code-input"
                  className="block text-[14px] leading-[20px] font-semibold text-[#0A1E38]"
                >
                  Código de puerta del Cubículo {expectedNum}
                </label>
                <input
                  ref={doorInputRef}
                  id="door-code-input"
                  type="text"
                  value={manualCode}
                  onChange={(e) => {
                    setManualCode(e.target.value);
                    if (codeError) setCodeError(null);
                  }}
                  aria-invalid={Boolean(codeError)}
                  placeholder={`Ejemplo: ${expectedCode}`}
                  className={`w-full min-h-[48px] px-4 rounded-[10px] bg-white text-[16px] leading-[24px] font-semibold tracking-wider uppercase focus:outline-none focus:ring-2 ${
                    codeError
                      ? 'border-2 border-[#991B1B] text-[#991B1B] focus:ring-[#991B1B]'
                      : 'border border-[#1557A0] text-[#0A1E38] focus:ring-[#1557A0]'
                  }`}
                />
                <p className="text-[14px] leading-[20px] font-normal text-[#475569]">
                  Escribe el código impreso en el marco de la puerta del Cubículo {expectedNum}.
                </p>
              </div>

              {codeError && (
                <StateBanner tone="error" title="No reconocimos ese código">
                  <div className="space-y-3">
                    <p>{codeError}</p>
                    <SecondaryButton
                      icon="refresh"
                      onClick={() => {
                        setManualCode('');
                        setCodeError(null);
                        doorInputRef.current?.focus();
                      }}
                    >
                      Volver a intentar
                    </SecondaryButton>
                  </div>
                </StateBanner>
              )}
            </div>
          </Card>
        )}

        {/* Group 3: Single Primary Button in thumb zone */}
        <div className="space-y-3">
          {showManualBox ? (
            <>
              <PrimaryButton
                icon="check_circle"
                loading={isValidating}
                disabled={manualCode.trim().length === 0 || !reserva}
                onClick={handleValidateManualCode}
              >
                Confirmar código {expectedCode}
              </PrimaryButton>
              <SecondaryButton
                icon="qr_code_scanner"
                disabled={isValidating}
                onClick={() => onNavigate('06')}
              >
                Volver a escanear Cubículo {expectedNum}
              </SecondaryButton>
              <TextButton
                icon="close"
                disabled={isValidating}
                onClick={() => setShowManualBox(false)}
              >
                Ocultar código de puerta
              </TextButton>
            </>
          ) : (
            <>
              <PrimaryButton icon="qr_code_scanner" onClick={() => onNavigate('06')}>
                Volver a escanear Cubículo {expectedNum}
              </PrimaryButton>
              <SecondaryButton icon="dialpad" onClick={() => setShowManualBox(true)}>
                ¿El QR no se lee? Usar código de puerta
              </SecondaryButton>
            </>
          )}
        </div>

        <DemoFooter />
      </div>
    </div>
  );
};

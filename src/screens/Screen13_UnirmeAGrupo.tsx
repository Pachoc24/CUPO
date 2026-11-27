import React, { useState, useRef } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  Card,
  HelpIconButton,
  InfoBanner,
  PrimaryButton,
  SecondaryButton,
  StateBanner,
} from '../components/DesignSystem';
import { unirmeAGrupo, horaLima, NotFoundError, ConflictError } from '../lib/supabase';

export const Screen13_UnirmeAGrupo: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
}) => {
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const pinInputRef = useRef<HTMLInputElement>(null);

  const handleJoin = async () => {
    if (isJoining) return;
    setPinError(null);

    if (pin.trim().length !== 4) {
      setPinError('El código debe tener exactamente 4 dígitos.');
      return;
    }

    setIsJoining(true);

    try {
      // Se valida el código en el servidor (aforo, reserva activa) y se registra tu llegada
      const res = await unirmeAGrupo(pin);

      // H5: quien reservó ya es la responsable; no tiene sentido «unirse» a su propia reserva
      if (res.rol === 'RESPONSABLE') {
        setPin('');
        setPinError('Ese es el código de tu propia reserva: tú ya eres la responsable. Compártelo con tus compañeros; ellos lo ingresan aquí.');
        return;
      }

      // El acompañante queda vinculado a la reserva del grupo (sin tocar su cuota personal).
      // Se guarda la reserva del grupo para mostrarla en la Pantalla 14 y en «En uso»: puede ser distinta
      // de cualquier reserva propia que el usuario también tenga.
      onUpdateFlowState({
        companionJoined: true,
        hasActiveReservation: true,
        isCheckedIn: true,
        isReleased: false,
        selectedCubicle: res.cubiculoNumero,
        selectedBlock: `${horaLima(res.horaInicio)} a ${horaLima(res.horaFin)}`,
        grupoUnido: {
          reservaId: res.reservaId,
          codigo: pin,
          cubiculoNumero: res.cubiculoNumero,
          puerta: res.puerta,
          horaInicio: res.horaInicio,
          horaFin: res.horaFin,
          integrantesActuales: res.integrantesActuales,
          aforoMaximo: res.aforoMaximo,
          horaUnion: new Date().toISOString(),
        },
      });
      onShowToast(res.mensaje || `Te uniste al grupo del Cubículo ${res.cubiculoNumero}`, 'success');
      onNavigate('14');
    } catch (err: any) {
      if (err instanceof NotFoundError || err?.statusCode === 404) {
        setPin('');
        setPinError('No reconocimos ese código. Revisa los 4 dígitos o pídele de nuevo el código a la responsable del grupo.');
        return;
      }
      if (err instanceof ConflictError || err?.statusCode === 409) {
        setPinError('El cubículo ya alcanzó el aforo máximo permitido de 4 personas.');
        return;
      }

      // Cualquier otro error (sin sesión, red...) se explica en pantalla; no se acepta ningún código «de prueba»
      setPinError(err?.message || 'No pudimos validar el código. Inténtalo de nuevo.');
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Unirme a un grupo"
        onBack={() => onNavigate('06')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <div className="space-y-2 text-left">
          <StageChip step={4} name="Check-in" />
          <h2 className="text-[22px] leading-[28px] font-semibold text-[#0A1E38]">
            Ingresa el código del grupo
          </h2>
          <p className="text-[14px] leading-[20px] font-normal text-[#475569]">
            Pídele el código del grupo a quien reservó el cubículo para confirmar tu check-in.
          </p>
        </div>

        {/* Ayuda contextual (H10): aún no se conoce el grupo, así que no se muestra una reserva ajena a este paso */}
        <InfoBanner title="¿Dónde veo el código?">
          La responsable lo ve en su pantalla «Check-in confirmado» y en «Mi reserva». Al unirte no se descuenta tu cuota.
        </InfoBanner>

        {/* Group 2: 4-Column Visible Labelled Code Field */}
        <Card>
          <div className="space-y-4 text-left">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="group-pin-input"
                  className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]"
                >
                  Código del grupo (4 dígitos)
                </label>
                <HelpIconButton
                  label="Código del grupo"
                  onClick={() => onOpenHelp('codigo_grupo')}
                />
              </div>

              <div className="relative">
                <input
                  ref={pinInputRef}
                  id="group-pin-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setPin(val);
                    if (pinError) setPinError(null);
                  }}
                  aria-invalid={Boolean(pinError)}
                  aria-label="Código del grupo de 4 dígitos"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && pin.length === 4) handleJoin();
                  }}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-text z-10"
                />
                <div className="grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((idx) => {
                    const digit = pin[idx] ?? '';
                    return (
                      <div
                        key={idx}
                        className={`h-[64px] rounded-[10px] bg-white border-2 flex items-center justify-center text-[36px] font-bold text-[#1557A0] tabular-nums transition ${
                          pinError
                            ? 'border-[#B91C1C] text-[#B91C1C]'
                            : digit
                            ? 'border-[#1557A0]'
                            : 'border-[#D3DFEE]'
                        }`}
                      >
                        {digit}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {pinError && (
              <StateBanner tone="error" message={pinError} />
            )}

            <PrimaryButton
              icon={isJoining ? 'hourglass_empty' : 'login'}
              onClick={handleJoin}
              disabled={isJoining || pin.length < 4}
            >
              {isJoining ? 'Validando el código...' : 'Unirme al grupo ahora'}
            </PrimaryButton>

            <SecondaryButton icon="qr_code_scanner" onClick={() => onNavigate('06')}>
              Volver a escanear QR
            </SecondaryButton>
          </div>
        </Card>

        <DemoFooter />
      </div>
    </div>
  );
};

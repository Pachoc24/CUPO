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
  HelpIconButton,
  InfoBanner,
  SecondaryButton,
  StateBadge,
  StateBanner,
  TextButton,
} from '../components/DesignSystem';
import { getReservaActiva, horaLima, preLiberarCalculo, ReservaDetalle } from '../lib/supabase';

export const Screen08_EnUsoYLiberar: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
}) => {
  const [copied, setCopied] = useState(false);
  const [reserva, setReserva] = useState<ReservaDetalle | null>(null);
  const [calculo, setCalculo] = useState<{ minutosConsumidos: number; minutosReintegrables: number } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // `silencioso`: refresco periódico sin pantalla de carga (el tiempo usado/recuperable avanza minuto a minuto)
  const loadData = async (silencioso = false) => {
    try {
      if (!silencioso) setIsLoading(true);
      setError(null);
      const res = await getReservaActiva({ preferirEstado: 'EN_USO' });
      if (!res.tieneReservaActiva || !res.reserva) {
        throw new Error('No tienes un cubículo en uso en este momento.');
      }
      const detalle = res.reserva;
      setReserva(detalle);

      if (detalle.estado === 'EN_USO') {
        const calc = await preLiberarCalculo(detalle.id);
        setCalculo({
          minutosConsumidos: calc.minutosConsumidos,
          minutosReintegrables: calc.minutosReintegrables,
        });
      }
    } catch (err: any) {
      if (!silencioso) setError(err.message || 'No pudimos cargar tu cubículo en uso. Inténtalo de nuevo.');
    } finally {
      if (!silencioso) setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(() => loadData(true), 30000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const endTime = reserva?.hora_fin ? reserva.hora_fin.slice(0, 5) : '--:--';
  const bloque = reserva ? `${reserva.hora_inicio} a ${reserva.hora_fin}` : flowState.selectedBlock;
  // Solo la responsable puede liberar (BR-04): a quien llegó con el código del grupo no se le ofrece una acción que fallaría
  const puedeLiberar = reserva?.esTitularResponsable ?? true;
  const cubiculoNum = reserva?.numeroCubiculo ?? flowState.selectedCubicle;
  const pinGrupo = reserva?.pin_grupo ?? '----';

  // Valores calculados por el servidor (preLiberarCalculo); sin cifras inventadas mientras cargan
  const minutosUsados = calculo ? calculo.minutosConsumidos : 0;
  const minutosRecuperables = calculo ? calculo.minutosReintegrables : 0;
  const timeRecoverableStr = minutosRecuperables >= 60
    ? `${Math.floor(minutosRecuperables / 60)} h ${minutosRecuperables % 60 > 0 ? `${minutosRecuperables % 60} min ` : ''}recuperables`
    : `${minutosRecuperables} min recuperables`;

  const totalMinutes = minutosUsados + minutosRecuperables;
  const usedPercent = totalMinutes > 0 ? Math.min(100, Math.round((minutosUsados / totalMinutes) * 100)) : 0;
  const recoverablePercent = totalMinutes > 0 ? Math.max(0, 100 - usedPercent) : 0;
  const horaAhora = horaLima(new Date());

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(pinGrupo);
    setCopied(true);
    onShowToast(`Copiaste el código del grupo ${pinGrupo}`, 'info');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader title="Cubículo en uso" onOpenProfile={onOpenProfile} />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={5} name="Liberar cubículo" />

        {error && (
          <StateBanner tone="error" title="No pudimos cargar tu cubículo en uso">
            <div className="space-y-2">
              <p>{error}</p>
              <SecondaryButton icon="refresh" onClick={() => loadData()}>
                Reintentar
              </SecondaryButton>
              <TextButton icon="door_front" onClick={() => onNavigate('01')}>
                Buscar un cubículo
              </TextButton>
            </div>
          </StateBanner>
        )}

        {/* Compact Active Reservation Card */}
        <ActiveReservationCard
          cubicle={cubiculoNum}
          block={bloque}
          status="En uso"
        />

        {isLoading ? (
          <div className="p-8 text-center bg-white rounded-[16px] border border-[#D3DFEE] space-y-3 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-[#E8F2FF] mx-auto flex items-center justify-center">
              <span className="material-symbols-outlined text-[#1557A0] animate-spin">sync</span>
            </div>
            <p className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
              Consultando tu cubículo y tu cuota...
            </p>
          </div>
        ) : (
          <>
            {/* Group 2: Large Visual Clock Anchor (Heuristic 6.1) */}
            <Card>
              <div className="space-y-4 text-center">
                <div className="space-y-1">
                  <span className="text-[14px] leading-[20px] font-normal text-[#475569]">
                    Hora de fin de la reserva
                  </span>
                  <div className="text-[48px] leading-[52px] font-bold text-[#0A1E38] tracking-tight tabular-nums">
                    {endTime}
                  </div>
                  <p className="text-[12px] leading-[16px] font-normal text-[#475569] tabular-nums">
                    Bloque de {bloque} · Hoy
                  </p>
                </div>

                {/* Dual Time Progress Bar (Blue used vs Green recoverable) */}
                <div className="space-y-2 text-left pt-2">
                  <div className="flex items-center justify-between text-[12px] leading-[16px] text-[#475569] tabular-nums">
                    <span className="flex items-center gap-1 font-medium text-[#1557A0]">
                      <AppIcon name="schedule" />
                      <span>Usado ({horaAhora}): {minutosUsados} min</span>
                    </span>
                    <span className="flex items-center gap-1 font-semibold text-[#0C6B40]">
                      <AppIcon name="replay" />
                      <span>{timeRecoverableStr}</span>
                    </span>
                  </div>
                  <div className="w-full h-3 bg-[#E8F2FF] rounded-full overflow-hidden flex">
                    <div
                      className="bg-[#1557A0] h-full transition-all"
                      style={{ width: `${usedPercent}%` }}
                    />
                    <div
                      className="bg-[#0C6B40] h-full transition-all"
                      style={{ width: `${recoverablePercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </Card>

            {/* Group 3: Group Code Display for Late Arrivals */}
            <Card highlighted>
              <div className="space-y-3 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-1">
                    <span className="text-[12px] leading-[16px] font-normal text-[#475569]">
                      Código para compañeros tardíos
                    </span>
                    <div className="text-[28px] leading-[32px] font-bold text-[#1557A0] tracking-[0.1em] tabular-nums">
                      {pinGrupo}
                    </div>
                  </div>
                  <SecondaryButton
                    icon={copied ? 'check' : 'content_copy'}
                    onClick={handleCopyCode}
                    className="min-h-[44px]"
                  >
                    {copied ? 'Copiado' : 'Copiar'}
                  </SecondaryButton>
                </div>
              </div>
            </Card>
          </>
        )}

        {/* Group 4: Incentivized Early Release Banner */}
        <InfoBanner
          title={puedeLiberar ? 'Incentivo de devolución' : 'Solo la responsable puede liberar'}
          onHelpClick={() => onOpenHelp('cuota')}
          helpLabel="Devolución de cuota"
        >
          {puedeLiberar
            ? 'Si terminan antes, libera el cubículo. El tiempo restante regresa a tu cuota al instante.'
            : 'Esta reserva usa la cuota de otra persona de tu grupo. Si terminan antes, puedes avisarle para que libere el cubículo.'}
        </InfoBanner>

        {/* Group 5: Destructive Early Release Action */}
        {puedeLiberar ? (
          <DangerButton icon="logout" onClick={() => onNavigate('09')} disabled={!reserva}>
            Liberar cubículo ahora
          </DangerButton>
        ) : (
          <SecondaryButton icon="chat" onClick={() => onNavigate('19')}>
            Avisar a la responsable para liberar
          </SecondaryButton>
        )}

        <DemoFooter />
      </div>
    </div>
  );
};

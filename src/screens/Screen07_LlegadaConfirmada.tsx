import React, { useState, useEffect } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  ActiveReservationCard,
  Card,
  HelpIconButton,
  PrimaryButton,
  ResultSummaryCard,
  SecondaryButton,
  StateBadge,
  StateBanner,
} from '../components/DesignSystem';
import { getReservaActiva, horaLima, ReservaDetalle } from '../lib/supabase';

export const Screen07_LlegadaConfirmada: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
}) => {
  const [copied, setCopied] = useState(false);
  const [reserva, setReserva] = useState<ReservaDetalle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await getReservaActiva({ preferirEstado: 'EN_USO' });
      setReserva(data.reserva ?? null);
    } catch (err: any) {
      setError(err.message || 'No pudimos cargar los datos de tu check-in. Inténtalo de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // El avance «1 de N» debe reflejar a quienes se van uniendo con el código: se actualiza cada 15 s sin parpadeo
  useEffect(() => {
    const timer = setInterval(() => {
      getReservaActiva({ preferirEstado: 'EN_USO' })
        .then((data) => {
          if (data.reserva) setReserva(data.reserva);
        })
        .catch(() => {
          /* si falla un refresco silencioso, se conserva lo que ya se muestra */
        });
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  // El código lo genera la base de datos al crear la reserva; mientras carga no se muestra uno inventado
  const pinGrupo = reserva?.pin_grupo ?? '----';
  const endTime = reserva?.hora_fin
    ? reserva.hora_fin.slice(0, 5)
    : flowState.selectedBlock.split(' a ')[1] ?? '--:--';
  const totalPersonas = reserva?.integrantes_total || flowState.personas;
  const registeredCount = reserva?.integrantes_registrados ?? 1;
  const checkInTime = reserva?.check_in_at ? horaLima(reserva.check_in_at) : '—';
  const cubiculoNum = reserva?.numeroCubiculo || flowState.selectedCubicle;
  const cubiculoCodigo = reserva?.cubiculo_codigo || '—';
  const bloque = reserva ? `${reserva.hora_inicio} a ${reserva.hora_fin}` : flowState.selectedBlock;

  const handleCopy = () => {
    navigator.clipboard?.writeText(pinGrupo);
    setCopied(true);
    onShowToast(`Copiaste el código del grupo ${pinGrupo}`, 'info');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Check-in confirmado"
        onBack={() => onNavigate('06')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={4} name="Check-in" />

        {error && (
          <StateBanner tone="error" title="Error de sincronización">
            <div className="space-y-2">
              <p>{error}</p>
              <SecondaryButton icon="refresh" onClick={loadData}>
                Reintentar
              </SecondaryButton>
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
              Cargando el código de tu grupo...
            </p>
          </div>
        ) : (
          <>
            <ResultSummaryCard
              tone="success"
              icon="check_circle"
              title="Check-in confirmado"
              description="Tu cubículo ya está en uso. Comparte el código del grupo con tus compañeros."
              rows={[
                {
                  icon: 'qr_code_scanner',
                  label: 'Check-in',
                  value: `${checkInTime} (a tiempo)`,
                },
                {
                  icon: 'door_front',
                  label: 'Puerta',
                  value: cubiculoCodigo,
                  onHelpClick: () => onOpenHelp('codigo_puerta'),
                  helpLabel: 'Código de la puerta',
                },
              ]}
            />

            {/* Group Code Card (48px bold tabular-nums) */}
            <Card highlighted>
              <div className="space-y-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <span className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
                      Código del grupo
                    </span>
                    <HelpIconButton
                      label="Código del grupo"
                      onClick={() => onOpenHelp('codigo_grupo')}
                    />
                  </div>
                  <StateBadge tone="info" label={`Válido hasta las ${endTime}`} />
                </div>

                <div className="bg-white rounded-[12px] p-4 border border-[#1557A0]/30 space-y-2">
                  <span className="block text-[12px] leading-[16px] font-normal text-[#475569]">
                    Dicta este código del grupo a tus compañeros
                  </span>
                  <div className="text-[48px] leading-[52px] font-bold text-[#1557A0] tracking-[0.2em] tabular-nums">
                    {pinGrupo}
                  </div>
                </div>

                <SecondaryButton icon="content_copy" onClick={handleCopy}>
                  {copied ? 'Código copiado' : 'Copiar código'}
                </SecondaryButton>
              </div>
            </Card>

            {/* Informative Roster List */}
            <Card>
              <div className="space-y-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
                    Integrantes en el cubículo
                  </h3>
                  <span className="text-[14px] leading-[20px] font-semibold text-[#1557A0] tabular-nums">
                    {registeredCount} de {totalPersonas}
                  </span>
                </div>

                <div className="w-full h-3 bg-[#E8F2FF] rounded-full overflow-hidden">
                  <div
                    className="bg-[#0C6B40] h-full rounded-full transition-all duration-300"
                    style={{ width: `${(registeredCount / totalPersonas) * 100}%` }}
                  />
                </div>

                <div className="space-y-3">
                  <div className="p-3 rounded-[10px] bg-[#F3F6FA] border border-[#D3DFEE] flex items-center justify-between gap-3">
                    <div className="space-y-1">
                      <span className="block text-[16px] leading-[24px] font-semibold text-[#0A1E38]">
                        Tú (responsable)
                      </span>
                      <span className="block text-[12px] leading-[16px] font-normal text-[#475569]">
                        Check-in a las {checkInTime}
                      </span>
                    </div>
                    <StateBadge tone="success" label="En el cubículo" />
                  </div>

                  {Array.from({ length: Math.max(0, totalPersonas - 1) }).map((_, idx) => {
                    // La responsable ocupa el primer lugar; cada acompañante registrado ocupa los siguientes
                    const isJoined = idx < registeredCount - 1;
                    return (
                      <div
                        key={idx}
                        className="p-3 rounded-[10px] bg-white border border-[#D3DFEE] flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <span className="block text-[16px] leading-[24px] font-normal text-[#0A1E38]">
                            Integrante {idx + 2}
                          </span>
                          <span className="block text-[12px] leading-[16px] font-normal text-[#475569]">
                            {isJoined ? 'Check-in confirmado' : 'Pendiente de check-in'}
                          </span>
                        </div>
                        <StateBadge
                          tone={isJoined ? 'success' : 'info'}
                          label={isJoined ? 'En el cubículo' : 'Pendiente'}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          </>
        )}

        {/* Single Primary CTA in thumb zone */}
        <PrimaryButton icon="door_front" onClick={() => onNavigate('08')}>
          Ir a mi cubículo
        </PrimaryButton>

        <DemoFooter />
      </div>
    </div>
  );
};

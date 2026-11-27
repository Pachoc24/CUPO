import React from 'react';
import { ReservationStatus, TimeBlock, CubicleNumber } from '../types';

export type SemanticTone = 'success' | 'warning' | 'error' | 'info' | 'locked';

const TONE_MAP: Record<
  SemanticTone,
  {
    icon: string;
    border: string;
    text: string;
    bg: string;
  }
> = {
  success: {
    icon: 'check_circle',
    border: 'border-[#0C6B40]',
    text: 'text-[#0C6B40]',
    bg: 'bg-white',
  },
  warning: {
    icon: 'warning',
    border: 'border-[#92400E]',
    text: 'text-[#92400E]',
    bg: 'bg-white',
  },
  error: {
    icon: 'cancel',
    border: 'border-[#991B1B]',
    text: 'text-[#991B1B]',
    bg: 'bg-white',
  },
  info: {
    icon: 'info',
    border: 'border-[#1557A0]/30',
    text: 'text-[#1557A0]',
    bg: 'bg-[#E8F2FF]',
  },
  locked: {
    icon: 'lock',
    border: 'border-[#1557A0]',
    text: 'text-[#1557A0]',
    bg: 'bg-white',
  },
};

export const AppIcon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = '',
}) => (
  <span aria-hidden="true" className={`material-symbols-rounded shrink-0 ${className}`}>
    {name}
  </span>
);

export const HelpIconButton: React.FC<{
  label: string;
  onClick: () => void;
}> = ({ label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={`Más información sobre ${label}`}
    className="min-w-[48px] min-h-[48px] -my-2 -mr-2 rounded-[10px] inline-flex items-center justify-center text-[#1557A0] hover:bg-[#E8F2FF] active:bg-[#D4E6FF] transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
  >
    <AppIcon name="info" />
  </button>
);

export const ResultPictogram: React.FC<{
  tone: SemanticTone;
  icon?: string;
}> = ({ tone, icon }) => {
  const style = TONE_MAP[tone];
  const resolvedIcon = icon ?? style.icon;
  return (
    <div
      className={`w-[72px] h-[72px] rounded-full border-2 ${style.border} ${
        tone === 'info' ? 'bg-[#E8F2FF]' : 'bg-[#F3F6FA]'
      } flex items-center justify-center ${style.text}`}
    >
      <AppIcon name={resolvedIcon} />
    </div>
  );
};

export const StateBadge: React.FC<{
  tone: SemanticTone;
  label: string;
  icon?: string;
}> = ({ tone, label, icon }) => {
  const style = TONE_MAP[tone];
  return (
    <span
      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border ${style.border} ${style.bg} ${style.text} text-[12px] leading-[16px] font-semibold whitespace-nowrap shrink-0`}
    >
      <AppIcon name={icon ?? style.icon} />
      <span>{label}</span>
    </span>
  );
};

const RESERVATION_STATUS_MAP: Record<
  ReservationStatus,
  { tone: SemanticTone; icon: string }
> = {
  Confirmada: { tone: 'info', icon: 'info' },
  'En uso': { tone: 'success', icon: 'check_circle' },
  Liberada: { tone: 'success', icon: 'check_circle' },
  Anulada: { tone: 'error', icon: 'cancel' },
};

export const ReservationStatusBadge: React.FC<{ status: ReservationStatus }> = ({ status }) => {
  const cfg = RESERVATION_STATUS_MAP[status];
  return <StateBadge tone={cfg.tone} icon={cfg.icon} label={status} />;
};

export const ActiveReservationCard: React.FC<{
  cubicle: CubicleNumber;
  block: TimeBlock;
  status: ReservationStatus;
}> = ({ cubicle, block, status }) => (
  <Card>
    <div className="flex items-center justify-between gap-2 text-left">
      <div className="flex items-center gap-2 min-w-0">
        <AppIcon name="door_front" className="text-[#1557A0]" />
        <span className="text-[14px] leading-[20px] font-semibold text-[#0A1E38] truncate tabular-nums">
          {`Cubículo ${cubicle} · CIA Piso 2 · ${block}`}
        </span>
      </div>
      <ReservationStatusBadge status={status} />
    </div>
  </Card>
);

export function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const CheckInCountdownCard: React.FC<{
  secondsLeft: number;
  subtitle?: string;
  limite?: string;
}> = ({ secondsLeft, subtitle, limite }) => {
  const isUrgent = secondsLeft < 120;
  const formatted = formatCountdown(secondsLeft);

  return (
    <section
      className={`w-full rounded-[12px] p-4 shadow-[0_2px_8px_rgba(10,30,56,0.05)] bg-white border-2 ${
        isUrgent ? 'border-[#92400E]' : 'border-[#1557A0]/30'
      }`}
    >
      <div className="space-y-3 text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-2">
            <span className="block text-[14px] leading-[20px] font-normal text-[#475569]">
              Tiempo restante para check-in
            </span>
            <div
              className={`text-[48px] leading-[52px] font-bold tabular-nums ${
                isUrgent ? 'text-[#92400E]' : 'text-[#1557A0]'
              }`}
            >
              {formatted}
            </div>
          </div>
          <StateBadge
            tone={isUrgent ? 'warning' : 'info'}
            icon="schedule"
            label={
              isUrgent
                ? `Menos de 2 min${limite ? ` · hasta las ${limite}` : ''}`
                : limite
                ? `Hasta las ${limite}`
                : 'Check-in pendiente'
            }
          />
        </div>

        {subtitle && (
          <p className="text-[14px] leading-[20px] font-normal text-[#0A1E38]">{subtitle}</p>
        )}
      </div>
    </section>
  );
};

export const InfoBanner: React.FC<{
  title?: string;
  onHelpClick?: () => void;
  helpLabel?: string;
  children: React.ReactNode;
}> = ({ title, onHelpClick, helpLabel, children }) => (
  <div className="w-full rounded-[12px] bg-[#E8F2FF] border border-[#1557A0]/25 p-4 flex items-start gap-3 text-left">
    <AppIcon name="info" className="text-[#1557A0] mt-0.5" />
    <div className="flex-1 min-w-0 space-y-1">
      {title && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">{title}</p>
          {onHelpClick && (
            <HelpIconButton label={helpLabel ?? title} onClick={onHelpClick} />
          )}
        </div>
      )}
      <div className="text-[14px] leading-[20px] font-normal text-[#0A1E38]">{children}</div>
    </div>
  </div>
);

export const StateBanner: React.FC<{
  tone: 'success' | 'warning' | 'error' | 'locked';
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: React.ReactNode;
}> = ({ tone, title, message, actionLabel, onAction, children }) => {
  const style = TONE_MAP[tone];
  const displayTitle = title || (tone === 'error' ? 'Algo no salió bien' : tone === 'warning' ? 'Ten en cuenta' : 'Aviso');
  return (
    <div
      className={`w-full rounded-[12px] bg-white border ${style.border} p-4 flex items-start gap-3 text-left shadow-[0_2px_8px_rgba(10,30,56,0.05)]`}
    >
      <AppIcon name={style.icon} className={`${style.text} mt-0.5`} />
      <div className="flex-1 min-w-0 space-y-1">
        <p
          className={`text-[14px] leading-[20px] ${
            tone === 'error' ? 'font-bold' : 'font-semibold'
          } ${style.text}`}
        >
          {displayTitle}
        </p>
        {message && (
          <div className="text-[14px] leading-[20px] font-normal text-[#0A1E38]">{message}</div>
        )}
        {children && (
          <div className="text-[14px] leading-[20px] font-normal text-[#0A1E38]">{children}</div>
        )}
        {actionLabel && onAction && (
          <div className="pt-2">
            <SecondaryButton icon="refresh" onClick={onAction}>
              {actionLabel}
            </SecondaryButton>
          </div>
        )}
      </div>
    </div>
  );
};

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: string;
  loading?: boolean;
  tone?: string;
  children: React.ReactNode;
}

export const PrimaryButton: React.FC<ActionButtonProps> = ({
  icon,
  loading = false,
  tone: _tone,
  disabled,
  children,
  className = '',
  ...props
}) => (
  <button
    type="button"
    {...props}
    disabled={loading || disabled}
    aria-busy={loading}
    className={`w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-[#1557A0] hover:bg-[#0E3D73] active:bg-[#0E3D73] disabled:bg-[#E2E8F0] disabled:text-[#475569] disabled:cursor-not-allowed text-white text-[16px] leading-[20px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] focus-visible:ring-offset-2 ${className}`}
  >
    {loading ? <AppIcon name="hourglass_top" /> : icon && <AppIcon name={icon} />}
    <span className="truncate">{loading ? 'Por favor, espera' : children}</span>
  </button>
);

export const SecondaryButton: React.FC<ActionButtonProps> = ({
  icon,
  loading = false,
  tone: _tone,
  disabled,
  children,
  className = '',
  ...props
}) => (
  <button
    type="button"
    {...props}
    disabled={loading || disabled}
    aria-busy={loading}
    className={`w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-white hover:bg-[#E8F2FF] active:bg-[#D4E6FF] disabled:bg-[#F3F6FA] disabled:text-[#475569] disabled:border-[#94A3B8] disabled:cursor-not-allowed border border-[#1557A0] text-[#1557A0] text-[16px] leading-[20px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] focus-visible:ring-offset-2 ${className}`}
  >
    {loading ? <AppIcon name="hourglass_top" /> : icon && <AppIcon name={icon} />}
    <span className="truncate">{loading ? 'Por favor, espera' : children}</span>
  </button>
);

export const TextButton: React.FC<ActionButtonProps> = ({
  icon,
  loading = false,
  tone: _tone,
  disabled,
  children,
  className = '',
  ...props
}) => (
  <button
    type="button"
    {...props}
    disabled={loading || disabled}
    aria-busy={loading}
    className={`w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-transparent hover:bg-[#E8F2FF] active:bg-[#D4E6FF] disabled:text-[#475569] disabled:cursor-not-allowed text-[#1557A0] text-[16px] leading-[20px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] focus-visible:ring-offset-2 ${className}`}
  >
    {loading ? <AppIcon name="hourglass_top" /> : icon && <AppIcon name={icon} />}
    <span className="truncate">{loading ? 'Por favor, espera' : children}</span>
  </button>
);

export const DangerButton: React.FC<ActionButtonProps> = ({
  icon,
  loading = false,
  tone: _tone,
  disabled,
  children,
  className = '',
  ...props
}) => (
  <button
    type="button"
    {...props}
    disabled={loading || disabled}
    aria-busy={loading}
    className={`w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-white hover:bg-[#FEF2F2] active:bg-[#FEE2E2] disabled:bg-[#F3F6FA] disabled:text-[#475569] disabled:border-[#94A3B8] disabled:cursor-not-allowed border border-[#991B1B] text-[#991B1B] text-[16px] leading-[20px] font-semibold flex items-center justify-center gap-2 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B] focus-visible:ring-offset-2 ${className}`}
  >
    {loading ? <AppIcon name="hourglass_top" /> : icon && <AppIcon name={icon} />}
    <span className="truncate">{loading ? 'Por favor, espera' : children}</span>
  </button>
);

export const Card: React.FC<{
  children: React.ReactNode;
  highlighted?: boolean;
  className?: string;
  onClick?: () => void;
}> = ({ children, highlighted = false, className = '', onClick }) => (
  <section
    onClick={onClick}
    className={`w-full rounded-[12px] p-4 shadow-[0_2px_8px_rgba(10,30,56,0.05)] ${
      highlighted
        ? 'bg-[#E8F2FF] border-2 border-[#1557A0]'
        : 'bg-white border border-[#D3DFEE]'
    } ${className}`}
  >
    {children}
  </section>
);

export const FieldRow: React.FC<{
  label: string;
  value: string;
  icon?: string;
  onHelpClick?: () => void;
  helpLabel?: string;
}> = ({ label, value, icon, onHelpClick, helpLabel }) => (
  <div className="flex items-center justify-between gap-3 py-2 border-b border-[#F3F6FA] last:border-b-0">
    <div className="flex items-center gap-2 text-[#475569] min-w-0">
      {icon && <AppIcon name={icon} className="text-[#1557A0]" />}
      <span className="text-[14px] leading-[20px] font-normal">{label}</span>
      {onHelpClick && <HelpIconButton label={helpLabel ?? label} onClick={onHelpClick} />}
    </div>
    <span className="text-[14px] leading-[20px] font-semibold text-[#0A1E38] text-right tabular-nums shrink-0">
      {value}
    </span>
  </div>
);

export interface ResultRowItem {
  icon?: string;
  label: string;
  value: string;
  onHelpClick?: () => void;
  helpLabel?: string;
}

export const ResultSummaryCard: React.FC<{
  tone: SemanticTone;
  icon?: string;
  badgeLabel?: string;
  statusBadge?: ReservationStatus;
  title: string;
  description: string;
  rows?: ResultRowItem[];
  children?: React.ReactNode;
}> = ({ tone, icon, badgeLabel, statusBadge, title, description, rows, children }) => (
  <Card>
    <div className="flex flex-col items-center text-center space-y-4">
      <ResultPictogram tone={tone} icon={icon} />

      {statusBadge ? (
        <ReservationStatusBadge status={statusBadge} />
      ) : (
        badgeLabel && <StateBadge tone={tone} label={badgeLabel} />
      )}

      <div className="space-y-2">
        <h2
          className={`text-[22px] leading-[28px] ${
            tone === 'error' ? 'font-bold text-[#991B1B]' : 'font-semibold text-[#0A1E38]'
          }`}
        >
          {title}
        </h2>
        <p className="text-[16px] leading-[24px] font-normal text-[#475569]">{description}</p>
      </div>

      {rows && rows.length > 0 && (
        <div className="w-full pt-2 text-left">
          {rows.map((row) => (
            <FieldRow
              key={row.label}
              icon={row.icon}
              label={row.label}
              value={row.value}
              onHelpClick={row.onHelpClick}
              helpLabel={row.helpLabel}
            />
          ))}
        </div>
      )}

      {children}
    </div>
  </Card>
);

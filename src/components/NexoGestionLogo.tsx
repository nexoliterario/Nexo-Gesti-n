interface NexoGestionLogoProps {
  inverted?: boolean;
  compact?: boolean;
}

export function NexoGestionLogo({ inverted = false, compact = false }: NexoGestionLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`w-9 h-9 rounded-[8px] border-2 flex items-center justify-center shrink-0 overflow-hidden ${
          inverted
            ? 'bg-[#F5D000] border-white shadow-[2px_2px_0_#901D78]'
            : 'bg-[#901D78] border-[#0D0D0F] shadow-[2px_2px_0_#0D0D0F]'
        }`}
      >
        <img
          src="https://nexoliterario.com/assets/img/brand/iso-nexo.png"
          alt="Nexo"
          className={`w-6 h-6 object-contain ${inverted ? 'brightness-0' : 'brightness-0 invert'}`}
        />
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-bold tracking-tight ${
            compact ? 'text-[17px]' : 'text-[20px]'
          } ${inverted ? 'text-white' : 'text-[#0D0D0F]'}`}
        >
          Nexo <span className={inverted ? 'text-[#F5D000]' : 'text-[#901D78]'}>Gestión</span>
        </span>
        {!compact && (
          <span
            className={`font-mono-nexo text-[9px] uppercase tracking-[0.2em] mt-[3px] ${
              inverted ? 'text-white/70' : 'text-[#5A5A66]'
            }`}
          >
            Editorial · Consignación · Stock
          </span>
        )}
      </div>
    </div>
  );
}

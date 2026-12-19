import { services } from '@/content/services';

export function ServiceTicker() {
  const names = services.map((service) => service.name);
  const group = (
    <div className="flex shrink-0 items-center">
      {names.map((name) => (
        <span key={name} className="flex items-center">
          <span className="px-5 font-display text-lg font-semibold tracking-[-0.02em] sm:px-7 sm:text-2xl">
            {name}
          </span>
          <span aria-hidden="true" className="text-white/60">
            +
          </span>
        </span>
      ))}
    </div>
  );

  return (
    <div className="ticker-viewport overflow-hidden border-y border-brand-700 bg-brand-600 py-3.5 text-white">
      <p className="sr-only">Servicios: {names.join(', ')}</p>
      <div aria-hidden="true" className="ticker-track">
        {group}
        <div className="ticker-clone flex shrink-0 items-center">{group}</div>
      </div>
    </div>
  );
}

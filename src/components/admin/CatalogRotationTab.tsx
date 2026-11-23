import { Clock, LayoutGrid, Shuffle } from 'lucide-react';
import { DEFAULT_PAGE_SIZE } from '../../../shared/constants.js';
import { ECONOMY_SLOTS, MIX_HOURS, SAMPLE_MAX_ARS, isEconomyPosition, type readCatalogMix } from '../../../shared/catalogMix.js';
import './catalog-rotation-tab.css';

type Settings = ReturnType<typeof readCatalogMix>;

const fields = [
  {
    key: 'hours', label: 'Frecuencia', icon: Clock, options: MIX_HOURS,
    optionLabel: (hours: number) => hours === 1 ? '1 hora' : `${hours} horas`,
  },
  {
    key: 'economySlots', label: 'Lugares para autos económicos', icon: LayoutGrid, options: ECONOMY_SLOTS,
    optionLabel: (slots: number) => `${slots} de ${DEFAULT_PAGE_SIZE}`,
  },
] as const;

const positions = Array.from({ length: DEFAULT_PAGE_SIZE }, (_, index) => index + 1);

export default function CatalogRotationTab({ settings, onChange, ready }: {
  settings: Settings;
  onChange: (settings: Settings) => void;
  ready: boolean;
}) {
  const { hours, economySlots } = settings;
  return (
    <div className="admin-panel-body admin-catalog-rotation">
      <div className="admin-catalog-rotation-grid">
        <section className="admin-catalog-rotation-panel" aria-labelledby="catalog-rotation-heading">
          <h2 id="catalog-rotation-heading">Ajustes de rotación</h2>
          <p className="admin-catalog-hint">Elegí cada cuánto mezclar el catálogo y cuántos lugares reservar.</p>
          <fieldset disabled={!ready} aria-busy={!ready} className="admin-catalog-fields">
            <legend className="sr-only">Parámetros del orden automático</legend>
            {fields.map(({ key, label, icon: Icon, options, optionLabel }) => (
              <div key={key}>
                <h3 id={`catalog-setting-${key}`}><Icon aria-hidden="true" />{label}</h3>
                <div role="group" aria-labelledby={`catalog-setting-${key}`} className="admin-catalog-options">
                  {options.map(value => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={settings[key] === value}
                      className="touch-manipulation"
                      onClick={() => onChange({ ...settings, [key]: value })}
                    >
                      {optionLabel(value)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </fieldset>
        </section>
        <section className="admin-catalog-rotation-panel" aria-labelledby="catalog-preview-heading">
          <h2 id="catalog-preview-heading">Primera página</h2>
          <p className="admin-catalog-hint">Distribución prevista cuando hay stock suficiente.</p>
          <ol className="admin-catalog-slots" aria-label="Posiciones en la primera página">
            {positions.map(position => {
              const economy = isEconomyPosition(position, economySlots);
              return <li key={position} className={economy ? 'is-economy' : undefined}>
                {position}<span className="sr-only">{economy ? ' · Económico' : ' · Precio más alto'}</span>
              </li>;
            })}
          </ol>
          <div className="admin-catalog-legend">
            <span><i aria-hidden="true" />{DEFAULT_PAGE_SIZE - economySlots} de precio más alto</span>
            <span className="is-economy"><i aria-hidden="true" />{economySlots} económicos</span>
          </div>
          <p className="admin-catalog-interval"><Shuffle aria-hidden="true" />La selección cambia cada {hours === 1 ? 'hora' : `${hours} horas`}.</p>
        </section>
      </div>
      <p className="admin-catalog-note">
        Las publicaciones de hasta {SAMPLE_MAX_ARS.toLocaleString('es-AR')} ARS y las que están sin precio quedan al final.
      </p>
    </div>
  );
}

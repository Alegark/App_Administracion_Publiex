import { useState } from "react";

import { Input, Switch } from "@publiex/ui";

import "./settings.css";

export function SettingsPage() {
  const [backupEnabled, setBackupEnabled] = useState(true);
  const [lanEnabled, setLanEnabled] = useState(false);
  const [syncEnabled, setSyncEnabled] = useState(false);

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Configuración</h1>
          <p>Empresa, preferencias, web y sistema</p>
        </div>
      </header>

      <section className="page__panel">
        <div className="page__panel-head">
          <h2>Empresa</h2>
        </div>
        <div className="settings-grid">
          <label className="publiex-field">
            <span className="publiex-field__label">Nombre comercial</span>
            <Input defaultValue="Publiex Maracaibo" aria-label="Nombre comercial" />
          </label>
        </div>
      </section>

      <section className="page__panel">
        <div className="page__panel-head">
          <h2>Preferencias</h2>
        </div>
        <div className="settings-list">
          <div className="settings-list__row">
            <div className="data-row__main">
              <strong>Backup automático diario</strong>
              <span className="data-row__hint">Última copia: sin registros</span>
            </div>
            <Switch
              checked={backupEnabled}
              label="Backup automático diario"
              onCheckedChange={setBackupEnabled}
            />
          </div>
          <div className="settings-list__row">
            <div className="data-row__main">
              <strong>Servidor LAN</strong>
              <span className="data-row__hint">Acceso móvil en la misma red</span>
            </div>
            <Switch checked={lanEnabled} label="Servidor LAN" onCheckedChange={setLanEnabled} />
          </div>
          <div className="settings-list__row">
            <div className="data-row__main">
              <strong>Sincronización web</strong>
              <span className="data-row__hint">Publicación selectiva del catálogo</span>
            </div>
            <Switch
              checked={syncEnabled}
              label="Sincronización web"
              onCheckedChange={setSyncEnabled}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

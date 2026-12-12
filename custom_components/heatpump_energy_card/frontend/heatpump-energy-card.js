/*
 * Heat pump energy card for Home Assistant.
 * Energy-flow diagram: electricity and ambient heat into the heat pump, heat out to the
 * buffer tank or the hot-water tank, with detail tiles below.
 *
 *   type: custom:heatpump-energy-card
 *   title: Heat pump          # optional
 *   scale: 1.1                # optional size factor (default 1.1)
 *   details: true             # optional, false hides the detail tiles
 *   language: en              # optional: en or pl (default: Home Assistant's language)
 *   buffer: { name: Buffer, min_temp: 20 }   # optional
 *   dhw: { name: Hot water, min_temp: 20 }   # optional
 *   entities:                 # which entity is what; every key is optional
 *     power: sensor.heat_pump_electric_power
 *     thermal_power: sensor.heat_pump_thermal_power
 *     ...                     # full list: see ENTITY_KEYS below or the README
 *
 * Part of ha-heatpump-energy-card, GPL-3.0.
 */
const COLORS = {
  elec: "var(--warning-color, #ffa600)",
  air: "var(--cyan-color, #00bcd4)",
  heat: "var(--deep-orange-color, #ff5722)",
  supply: "var(--error-color, #db4437)",
  return: "var(--info-color, #039be5)", // water circuit: tile and 3-way valve
  returnTemp: "#4fc3f7", // return-water temperature: a lighter blue, distinct from the water-circuit colour
  bad: "var(--error-color, #db4437)",
  ok: "var(--success-color, #43a047)",
  neutral: "var(--primary-text-color)",
};
const SOURCE_COLORS = { elec: COLORS.elec, air: COLORS.air };
const IDLE_W = 30; // below this a flow is drawn as idle
const MIX_SLOTS = 12; // dots in the repeating colour pattern of the heat flow
const BAD_STATES = new Set(["unavailable", "unknown", "none", ""]);

// Keys accepted under `entities:`.
const ENTITY_KEYS = [
  "power", "thermal_power", "cop", "energy", "thermal_energy",
  "outlet_temp", "inlet_temp", "flow_rate", "ambient_temp",
  "compressor_frequency", "fan_frequency", "compressor_running", "defrost", "flow_ok", "dhw_valve", "power_switch",
  "heating_target", "dhw_target", "buffer_temp", "dhw_temp",
  "discharge_temp", "condensing_temp", "evaporating_temp", "suction_temp", "coil_temp", "plate_temp", "eev",
  "function", "mode", "heating_curve", "dhw_curve",
];

const I18N = {
  en: {
    title: "Heat pump", electricity: "Electricity", air: "Air", buffer: "Buffer", dhw: "Hot water",
    off: "Off", standby: "Standby", heating: "Heating", dhw_state: "Hot water", defrost: "Defrosting",
    ok: "No problems", no_flow: "No water flow", supply: "supply", ret: "return",
    t_pump: "Heat pump", t_water: "Water circuit", t_state: "Status", t_refr: "Refrigerant circuit", t_tanks: "Tanks", t_curves: "Heating curves",
    el_power: "Electric power", th_power: "Heat output", from_air: "From the air", cop: "COP", energy: "Electricity used", th_energy: "Heat delivered",
    outlet: "Supply", inlet: "Return", delta: "Difference", flow: "Flow", ambient: "Outdoor", target_heat: "Heating target", target_dhw: "Hot water target",
    power_sw: "Power", compressor: "Compressor", fan: "Fan", defrost_row: "Defrost", valve: "3-way valve", valve_dhw: "hot water", valve_heat: "heating",
    eev: "Expansion valve", func: "Function", mode: "Mode", flow_ok: "Water flow",
    discharge: "Compressor discharge", condensing: "Condensing", evaporating: "Evaporating", suction: "Suction", coil: "Outdoor coil", plate: "Plate exchanger",
    curve_heat: "Heating curve", curve_dhw: "Hot water curve", on: "on", is_off: "off", running: "running", stopped: "stopped", yes_ok: "OK", fault: "none",
    steps: "steps", target: "target", missing: "No entities configured. Add an <code>entities:</code> section to the card.",
  },
  pl: {
    title: "Pompa ciepła", electricity: "Prąd", air: "Powietrze", buffer: "Bufor", dhw: "CWU",
    off: "Wyłączona", standby: "Czuwanie", heating: "Ogrzewanie", dhw_state: "CWU", defrost: "Odszranianie",
    ok: "Bez problemów", no_flow: "Brak przepływu wody", supply: "zasilanie", ret: "powrót",
    t_pump: "Pompa ciepła", t_water: "Obieg wodny", t_state: "Stan", t_refr: "Obieg chłodniczy", t_tanks: "Zasobniki", t_curves: "Krzywe grzewcze",
    el_power: "Moc elektryczna", th_power: "Moc cieplna", from_air: "Z powietrza", cop: "COP", energy: "Energia pobrana", th_energy: "Ciepło oddane",
    outlet: "Zasilanie", inlet: "Powrót", delta: "Różnica", flow: "Przepływ", ambient: "Na zewnątrz", target_heat: "Zadana ogrzewania", target_dhw: "Zadana CWU",
    power_sw: "Zasilanie", compressor: "Sprężarka", fan: "Wentylator", defrost_row: "Odszranianie", valve: "Zawór 3D", valve_dhw: "CWU", valve_heat: "ogrzewanie",
    eev: "Zawór rozprężny", func: "Funkcja", mode: "Tryb pracy", flow_ok: "Przepływ wody",
    discharge: "Tłoczenie sprężarki", condensing: "Skraplanie", evaporating: "Parowanie", suction: "Ssanie", coil: "Parownik (jedn. zewn.)", plate: "Wymiennik płytowy",
    curve_heat: "Krzywa grzewcza", curve_dhw: "Krzywa CWU", on: "włączone", is_off: "wyłączone", running: "pracuje", stopped: "stoi", yes_ok: "OK", fault: "brak",
    steps: "kroków", target: "zadana", missing: "Nie skonfigurowano encji. Dodaj sekcję <code>entities:</code> w karcie.",
  },
};

const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const fix = (v, d) => Number(v).toFixed(d);
const power = (w) => (w === null ? "–" : Math.abs(w) >= 1000 ? `${fix(w / 1000, 2)} kW` : `${fix(w, 0)} W`);
const join = (parts) => {
  const p = parts.filter((x) => x !== null && x !== undefined);
  return p.length ? p.join(" · ") : null;
};

const STYLE = `
  :host { display: block; }
  ha-card { font-size: calc(100% * var(--k)); padding: calc(16px * var(--k)); }
  /* optional minimum width: below it the card scrolls sideways instead of squeezing its contents */
  :host([data-minw]) ha-card { overflow-x: auto; }
  /* optional maximum width: the card stops growing there and is centred in the space it was given */
  :host([data-maxw]) ha-card { box-sizing: border-box; max-width: var(--maxw); margin-left: auto; margin-right: auto; }
  .inner { min-width: var(--minw, 0); }
  .head { display: flex; align-items: center; gap: calc(8px * var(--k)); flex-wrap: wrap; margin-bottom: calc(8px * var(--k)); }
  .title { font-size: 1.25em; font-weight: 500; flex: 1 1 auto; min-width: 0; }
  .chip { display: inline-flex; align-items: center; gap: calc(4px * var(--k)); padding: 2px calc(10px * var(--k));
          border-radius: 999px; font-size: 0.85em; line-height: 1.8; white-space: nowrap;
          background: var(--secondary-background-color); color: var(--primary-text-color); }
  .chip ha-icon { --mdc-icon-size: calc(16px * var(--k)); }
  .chip.alarm { color: #fff; font-weight: 500; background: ${COLORS.bad}; }
  .chip[hidden] { display: none; }

  .flow { position: relative; height: calc(390px * var(--k)); max-width: calc(680px * var(--k));
          margin: 0 auto calc(24px * var(--k)); }
  .flow svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .line { fill: none; stroke-width: calc(4px * var(--k)); stroke-linecap: round; stroke-linejoin: round;
          vector-effect: non-scaling-stroke; stroke-dasharray: 0.1 calc(13px * var(--k)); opacity: 0.95; }
  .line.idle { stroke: var(--divider-color) !important; stroke-dasharray: none; stroke-width: 2px; opacity: 1; }
  .line.fwd { animation: flow-fwd var(--dur, 2s) linear infinite; }
  @keyframes flow-fwd { from { stroke-dashoffset: calc(13.1px * var(--k)); } to { stroke-dashoffset: 0; } }
  /* heat flows: one path per source (electricity / air), each drawing only its own dots */
  .line.off { display: none; }
  .line.mix { stroke-dashoffset: var(--shift, 0px); }
  .line.mix.fwd { animation: flow-mix var(--dur, 12s) linear infinite; }
  @keyframes flow-mix { from { stroke-dashoffset: calc(var(--period) + var(--shift)); } to { stroke-dashoffset: var(--shift); } }
  @media (prefers-reduced-motion: reduce) { .line.fwd, .line.mix.fwd { animation: none; } }

  .node { position: absolute; transform: translate(-50%, -50%); width: calc(92px * var(--k)); height: calc(92px * var(--k));
          box-sizing: border-box; border: calc(3px * var(--k)) solid var(--c); border-radius: 50%;
          background: var(--card-background-color, var(--ha-card-background, #fff));
          display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
          line-height: 1.2; }
  .node ha-icon { --mdc-icon-size: calc(22px * var(--k)); color: var(--c); }
  .node .v { font-size: 1.05em; font-weight: 600; white-space: nowrap; }
  .node .s { font-size: 0.72em; color: var(--secondary-text-color); white-space: nowrap; max-width: 92%;
             overflow: hidden; text-overflow: ellipsis; }
  .node.hp { border-radius: calc(18px * var(--k)); --c: var(--primary-text-color);
             width: calc(102px * var(--k)); height: calc(128px * var(--k)); }
  /* the heat pump's fan turns while the unit runs */
  .node.hp ha-icon { --mdc-icon-size: calc(42px * var(--k)); }
  .fanring { width: calc(60px * var(--k)); height: calc(60px * var(--k)); box-sizing: border-box; flex: none;
             border: calc(2px * var(--k)) solid var(--c); border-radius: 50%; margin-bottom: calc(2px * var(--k));
             display: flex; align-items: center; justify-content: center; }
  .node.hp ha-icon.spin { animation: fan-spin var(--spin, 1.5s) linear infinite; }
  @keyframes fan-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .node.hp ha-icon.spin { animation: none; } }
  .node.off { opacity: 0.55; }
  /* tanks: the ring fills with the tank's temperature between its minimum and its target */
  .node.tank { border-width: calc(5px * var(--k)); border-color: transparent;
               background: linear-gradient(var(--card-background-color, var(--ha-card-background, #fff)), var(--card-background-color, var(--ha-card-background, #fff))) padding-box,
                           var(--ring, linear-gradient(var(--divider-color), var(--divider-color))) border-box; }
  .valve { position: absolute; transform: translate(-50%, -50%); width: calc(26px * var(--k)); height: calc(26px * var(--k));
           border-radius: 50%; box-sizing: border-box; border: calc(2px * var(--k)) solid ${COLORS.return};
           background: var(--card-background-color, var(--ha-card-background, #fff));
           display: flex; align-items: center; justify-content: center; color: ${COLORS.return}; } /* water-circuit colour */
  .tag.side { transform: translate(0, -50%); }
  .valve ha-icon { --mdc-icon-size: calc(16px * var(--k)); transition: transform 0.4s; }
  .cap { position: absolute; transform: translate(-50%, 0); margin-top: calc(50px * var(--k)); font-size: 0.8em;
         color: var(--secondary-text-color); white-space: nowrap; }
  .tag { position: absolute; transform: translate(-50%, -50%); font-size: 0.8em; font-weight: 600; white-space: nowrap;
         padding: 0 calc(4px * var(--k)); background: var(--card-background-color, var(--ha-card-background, #fff)); border-radius: 4px; }
  .tag small { font-weight: 400; color: var(--secondary-text-color); }
  .tag[hidden] { display: none; }

  .tiles { margin-top: calc(14px * var(--k)); display: grid; gap: calc(8px * var(--k));
           grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); }
  .tile { border: 1px solid var(--divider-color); border-left: calc(4px * var(--k)) solid var(--c); border-radius: calc(8px * var(--k));
          padding: calc(8px * var(--k)) calc(10px * var(--k)); }
  .tile[hidden] { display: none; }
  .tile h4 { margin: 0 0 calc(4px * var(--k)); font-size: 1em; font-weight: 600; display: flex; align-items: center; gap: calc(6px * var(--k)); }
  .tile h4 ha-icon { --mdc-icon-size: calc(18px * var(--k)); color: var(--c); }
  .row { display: flex; justify-content: space-between; gap: calc(10px * var(--k)); font-size: 0.88em; padding: 1px 0; }
  .row[hidden] { display: none; }
  /* labels are never cut; a value that is too long is shortened (full text in its tooltip) */
  .row .k { color: var(--secondary-text-color); white-space: nowrap; flex: none; }
  .row .val { font-weight: 500; text-align: right; white-space: nowrap; flex: 1 1 auto; min-width: 0;
              overflow: hidden; text-overflow: ellipsis; }
  .row .bad { color: ${COLORS.bad}; }
  .row[data-entity] { cursor: pointer; border-radius: 3px; }
  .row[data-entity]:hover { background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }
  .row[data-entity]:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
  .flow [data-entity] { cursor: pointer; }
  .flow [data-entity]:hover { filter: brightness(1.15); }
  .flow [data-entity]:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .missing { padding: calc(8px * var(--k)); color: var(--secondary-text-color); }
  .missing[hidden] { display: none; }
`;

// Detail tiles. A row is [label key, fn(card) -> text | {text, bad} | null, history keys]; null
// hides the row, and a tile with no visible rows is hidden. Clicking a row opens the more-info
// dialog (history) of the first of its keys that has an entity; computed rows have no keys.
const TILES = [
  {
    // heat pump figures, status and curves in one tile, in the heat pump's colour from the diagram
    title: "t_state", icon: "mdi:list-status", color: COLORS.neutral,
    rows: [
      ["el_power", (c) => c.pfmt("power"), ["power"]],
      ["th_power", (c) => c.pfmt("thermal_power"), ["thermal_power"]],
      ["from_air", (c) => (c.airPower() === null ? null : power(c.airPower()))],
      ["cop", (c) => c.fmt("cop", 2), ["cop"]],
      ["energy", (c) => c.fmt("energy", 0, " kWh"), ["energy"]],
      ["th_energy", (c) => c.fmt("thermal_energy", 0, " kWh"), ["thermal_energy"]],
      ["power_sw", (c) => c.onoff("power_switch", "on", "is_off"), ["power_switch"]],
      ["compressor", (c) => join([c.onoff("compressor_running", "running", "stopped"), c.fmt("compressor_frequency", 0, " Hz")]), ["compressor_frequency", "compressor_running"]],
      ["fan", (c) => c.fmt("fan_frequency", 0, " Hz"), ["fan_frequency"]],
      ["defrost_row", (c) => c.onoff("defrost", "on", "is_off"), ["defrost"]],
      ["eev", (c) => (c.num("eev") === null ? null : `${fix(c.num("eev"), 0)} ${c.t("steps")}`), ["eev"]],
      ["func", (c) => c.text("function"), ["function"]],
      ["mode", (c) => c.text("mode"), ["mode"]],
      ["curve_heat", (c) => c.text("heating_curve"), ["heating_curve"]],
      ["curve_dhw", (c) => c.text("dhw_curve"), ["dhw_curve"]],
    ],
  },
  {
    title: "t_refr", icon: "mdi:snowflake-thermometer", color: COLORS.air,
    rows: [
      ["discharge", (c) => c.fmt("discharge_temp", 0, " °C"), ["discharge_temp"]],
      ["condensing", (c) => c.fmt("condensing_temp", 0, " °C"), ["condensing_temp"]],
      ["evaporating", (c) => c.fmt("evaporating_temp", 0, " °C"), ["evaporating_temp"]],
      ["suction", (c) => c.fmt("suction_temp", 0, " °C"), ["suction_temp"]],
      ["coil", (c) => c.fmt("coil_temp", 0, " °C"), ["coil_temp"]],
      ["plate", (c) => c.fmt("plate_temp", 0, " °C"), ["plate_temp"]],
      ["ambient", (c) => c.fmt("ambient_temp", 1, " °C"), ["ambient_temp"]],
    ],
  },
  {
    title: "t_water", icon: "mdi:water-thermometer", color: COLORS.return,
    rows: [
      ["outlet", (c) => c.fmt("outlet_temp", 1, " °C"), ["outlet_temp"]],
      ["inlet", (c) => c.fmt("inlet_temp", 1, " °C"), ["inlet_temp"]],
      ["delta", (c) => (c.num("outlet_temp") === null || c.num("inlet_temp") === null ? null : `${fix(c.num("outlet_temp") - c.num("inlet_temp"), 1)} K`)],
      ["flow", (c) => c.fmt("flow_rate", 1, " L/min"), ["flow_rate"]],
      ["flow_ok", (c) => c.onoff("flow_ok", "yes_ok", "fault", true), ["flow_ok"]],
      ["valve", (c) => c.onoff("dhw_valve", "valve_dhw", "valve_heat"), ["dhw_valve"]],
    ],
  },
  {
    title: "t_tanks", icon: "mdi:water-boiler", color: COLORS.heat, // same orange as the tank rings
    rows: [
      [(c) => c.tankName("buffer"), (c) => c.tankRow("buffer"), ["buffer_temp"]],
      ["target_heat", (c) => c.fmt("heating_target", 0, " °C"), ["heating_target"]],
      [(c) => c.tankName("dhw"), (c) => c.tankRow("dhw"), ["dhw_temp"]],
      ["target_dhw", (c) => c.fmt("dhw_target", 0, " °C"), ["dhw_target"]],
    ],
  },
];


// Diagram items that open the history of an entity when clicked: [element, history keys].
// "Air" shows the heat taken from the air, which is computed; it opens the outdoor temperature.
const GRAPH = [
  [(el) => el.node.elec, ["power"]], [(el) => el.f["elec.cap"], ["power"]],
  [(el) => el.node.air, ["ambient_temp"]], [(el) => el.f["air.cap"], ["ambient_temp"]],
  [(el) => el.node.hp, ["thermal_power", "power", "compressor_running"]],
  [(el) => el.node.buffer, ["buffer_temp"]], [(el) => el.f["buffer.cap"], ["buffer_temp"]],
  [(el) => el.node.dhw, ["dhw_temp"]], [(el) => el.f["dhw.cap"], ["dhw_temp"]],
  [(el) => el.valve, ["dhw_valve"]],
  [(el) => el.f["tag.out"], ["outlet_temp"]], [(el) => el.f["tag.in"], ["inlet_temp"]], [(el) => el.f["tag.flow"], ["flow_rate"]],
];

// `min_width` / `max_width` card options: a number of pixels or any CSS length (e.g. "60%").
function applyWidths(card, min, max) {
  const css = (value) => (value === undefined || value === null || value === "" ? "" : /^[0-9.]+$/.test(String(value)) ? `${value}px` : String(value));
  for (const [name, attr, value] of [["--minw", "data-minw", css(min)], ["--maxw", "data-maxw", css(max)]]) {
    if (value) {
      card.style.setProperty(name, value);
      card.setAttribute(attr, "");
    } else {
      card.style.removeProperty(name);
      card.removeAttribute(attr);
    }
  }
}

class HeatPumpEnergyCard extends HTMLElement {
  static getStubConfig() {
    return { entities: {} };
  }

  setConfig(config) {
    this._config = config || {};
    this._ids = this._config.entities || {};
    this._used = new Set(Object.values(this._ids).filter((v) => typeof v === "string"));
    this._seen = new Map();
    this._built = false;
    if (this._hass) this._update();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    let changed = first || !this._built;
    for (const id of this._used) {
      if (this._seen.get(id) !== hass.states[id]) {
        this._seen.set(id, hass.states[id]);
        changed = true;
      }
    }
    if (changed) this._update();
  }

  getCardSize() {
    return this._config && this._config.details === false ? 6 : 11;
  }

  // ---- values -----------------------------------------------------------
  t(key) {
    return (I18N[this._lang] || I18N.en)[key] || I18N.en[key] || key;
  }

  _state(key) {
    const id = this._ids[key];
    return id && this._hass ? this._hass.states[id] : undefined;
  }

  num(key) {
    const st = this._state(key);
    if (!st || BAD_STATES.has(String(st.state).toLowerCase())) return null;
    const v = Number(st.state);
    return Number.isFinite(v) ? v : null;
  }

  // power in watts, whatever unit the entity uses
  watts(key) {
    const v = this.num(key);
    if (v === null) return null;
    const unit = String((this._state(key).attributes || {}).unit_of_measurement || "W").toLowerCase();
    return unit === "kw" ? v * 1000 : unit === "mw" ? v * 1e6 : v;
  }

  text(key) {
    const st = this._state(key);
    return !st || BAD_STATES.has(String(st.state).toLowerCase()) ? null : String(st.state);
  }

  bool(key) {
    const s = this.text(key);
    return s === null ? null : ["on", "true", "1", "open", "heat", "heating"].includes(s.toLowerCase());
  }

  fmt(key, digits, unit = "") {
    const v = this.num(key);
    return v === null ? null : `${fix(v, digits)}${unit}`;
  }

  pfmt(key) {
    const w = this.watts(key);
    return w === null ? null : power(w);
  }

  // on/off wording; `badWhenOff` marks the off state as a problem
  onoff(key, onKey, offKey, badWhenOff = false) {
    const b = this.bool(key);
    if (b === null) return null;
    return !b && badWhenOff ? { text: this.t(offKey), bad: true } : this.t(b ? onKey : offKey);
  }

  // heat taken from the air = heat output - electricity
  airPower() {
    const th = this.watts("thermal_power");
    const el = this.watts("power");
    return th === null || el === null ? null : Math.max(0, th - el);
  }

  running() {
    const c = this.bool("compressor_running");
    if (c !== null) return c;
    const f = this.num("compressor_frequency");
    if (f !== null) return f > 0;
    const w = this.watts("thermal_power");
    return w !== null && w >= IDLE_W;
  }

  // off | defrost | dhw | heating | standby
  status() {
    if (this.bool("power_switch") === false) return "off";
    if (this.bool("defrost")) return "defrost";
    if (this.running()) return this.bool("dhw_valve") ? "dhw" : "heating";
    return "standby";
  }

  tankName(which) {
    const cfg = (this._config && this._config[which]) || {};
    return cfg.name || this.t(which);
  }

  // how far the tank is between its minimum and its target temperature, 0..1
  tankFill(which) {
    const cfg = (this._config && this._config[which]) || {};
    const temp = this.num(which === "buffer" ? "buffer_temp" : "dhw_temp");
    const target = this.num(which === "buffer" ? "heating_target" : "dhw_target");
    const min = Number.isFinite(Number(cfg.min_temp)) ? Number(cfg.min_temp) : 20;
    if (temp === null || target === null || target <= min) return null;
    return clamp((temp - min) / (target - min), 0, 1);
  }

  tankRow(which) {
    const temp = this.fmt(which === "buffer" ? "buffer_temp" : "dhw_temp", 1, " °C");
    const fill = this.tankFill(which);
    return join([temp, fill === null ? null : `${fix(fill * 100, 0)} %`]);
  }

  // shares of electricity and ambient heat in the heat output
  _mix() {
    const el = this.watts("power");
    const air = this.airPower();
    if (el === null || air === null || el + air <= 0) return [];
    return [
      { name: "elec", color: SOURCE_COLORS.elec, share: el / (el + air) },
      { name: "air", color: SOURCE_COLORS.air, share: air / (el + air) },
    ].filter((p) => p.share > 0);
  }

  // ---- rendering --------------------------------------------------------
  _build() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.addEventListener("click", (ev) => this._openHistory(ev));
      this.shadowRoot.addEventListener("keydown", (ev) => this._openHistory(ev));
    }
    const cfg = this._config || {};
    const node = (cls, extra, x, y, icon, color) =>
      `<div class="node ${cls} ${extra}" data-node="${cls}" style="left:${x}%;top:${y}%;--c:${color}">
         <ha-icon icon="${icon}"></ha-icon><div class="v" data-f="${cls}.v"></div><div class="s" data-f="${cls}.s"></div></div>`;
    const mixPaths = (line, d) =>
      Object.entries(SOURCE_COLORS)
        .map(([name, color]) => `<path class="line mix off" data-mix="${line}:${name}" d="${d}" stroke="${color}"></path>`)
        .join("");
    const PATHS = {
      elec: "M13 86 L36 86 L36 50",
      air: "M13 14 L36 14 L36 50",
      supply: "M36 50 L66 50",
      buffer: "M66 50 L66 14 L87 14",
      dhw: "M66 50 L66 86 L87 86",
    };
    const tiles = cfg.details === false ? "" : `<div class="tiles">${TILES.map(
      (t, ti) => `<div class="tile" data-tile="${ti}" style="--c:${t.color}"><h4><ha-icon icon="${t.icon}"></ha-icon>${esc(this.t(t.title))}</h4>${t.rows
        .map((r, ri) => `<div class="row" data-row="${ti}.${ri}"><span class="k">${typeof r[0] === "string" ? esc(this.t(r[0])) : ""}</span><span class="val"></span></div>`)
        .join("")}</div>`
    ).join("")}</div>`;
    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
      <ha-card><div class="inner">
        <div class="head">
          <div class="title">${esc(cfg.title || this.t("title"))}</div>
          <span class="chip" data-chip="state"><ha-icon icon="mdi:heat-pump"></ha-icon><span></span></span>
          <span class="chip" data-chip="func"><ha-icon icon="mdi:cog-outline"></ha-icon><span></span></span>
          <span class="chip" data-chip="alarm"><ha-icon icon="mdi:check-circle"></ha-icon><span></span></span>
        </div>
        <div class="flow">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path class="line idle" data-line="elec" d="${PATHS.elec}" stroke="${COLORS.elec}"></path>
            <path class="line idle" data-line="air" d="${PATHS.air}" stroke="${COLORS.air}"></path>
            ${["supply", "buffer", "dhw"].map((l) => `<path class="line idle" data-line="${l}" d="${PATHS[l]}" stroke="${COLORS.heat}"></path>${mixPaths(l, PATHS[l])}`).join("")}
          </svg>
          ${node("elec", "", 13, 86, "mdi:lightning-bolt", COLORS.elec)}
          ${node("air", "", 13, 14, "mdi:weather-windy", COLORS.air)}
          ${node("hp", "", 36, 50, "mdi:fan", "var(--primary-text-color)")}
          ${node("buffer", "tank", 87, 14, "mdi:storage-tank", COLORS.heat)}
          ${node("dhw", "tank", 87, 86, "mdi:water-boiler", COLORS.heat)}
          <div class="valve" data-valve style="left:66%;top:50%"><ha-icon icon="mdi:arrow-up-bold"></ha-icon></div>
          <div class="tag" data-f="tag.out" style="left:calc(51% + 28px * var(--k));top:50%;margin-top:calc(-15px * var(--k));color:${COLORS.supply}"></div>
          <div class="tag" data-f="tag.in" style="left:calc(51% + 28px * var(--k));top:50%;margin-top:calc(15px * var(--k));color:${COLORS.returnTemp}"></div>
          <div class="tag side" data-f="tag.flow" style="left:calc(66% + 18px * var(--k));top:50%;color:var(--primary-text-color)"></div>
          <div class="cap" data-f="elec.cap" style="left:13%;top:86%"></div>
          <div class="cap" data-f="air.cap" style="left:13%;top:14%"></div>
          <div class="cap" data-f="buffer.cap" style="left:87%;top:14%"></div>
          <div class="cap" data-f="dhw.cap" style="left:87%;top:86%"></div>
        </div>
        ${tiles}
        <div class="missing" data-missing hidden></div>
      </div></ha-card>`;
    const root = this.shadowRoot;
    const map = (sel, key) => Object.fromEntries([...root.querySelectorAll(sel)].map((e) => [e.dataset[key], e]));
    this._el = {
      f: map("[data-f]", "f"), line: map("[data-line]", "line"), node: map("[data-node]", "node"),
      chip: map("[data-chip]", "chip"), row: map("[data-row]", "row"), tile: map("[data-tile]", "tile"),
      missing: root.querySelector("[data-missing]"), flow: root.querySelector(".flow"),
      valve: root.querySelector("[data-valve]"), mix: {},
      fan: root.querySelector('[data-node="hp"] ha-icon'),
    };
    for (const e of root.querySelectorAll("[data-mix]")) {
      const [line, name] = e.dataset.mix.split(":");
      (this._el.mix[line] = this._el.mix[line] || {})[name] = e;
    }
    // the fan sits in a round housing
    const ring = document.createElement("div");
    ring.className = "fanring";
    this._el.fan.replaceWith(ring);
    ring.appendChild(this._el.fan);
    this._mixSig = {};
    this._built = true;
  }

  _set(el, text) {
    const t = text === null || text === undefined ? "" : String(text);
    if (el.textContent !== t) el.textContent = t;
  }

  // seconds a dot needs to advance one step; faster for more power: 50 W -> 3.5 s, 5 kW -> 1.3 s
  _stepSeconds(watts) {
    return Number(clamp(3.5 - 1.1 * Math.log10(Math.max(Math.abs(watts), 50) / 50), 0.6, 3.5).toFixed(1));
  }

  _line(name, watts, active) {
    const el = this._el.line[name];
    const on = active && watts !== null && Math.abs(watts) >= IDLE_W;
    const cls = on ? "line fwd" : "line idle";
    if (el.getAttribute("class") !== cls) el.setAttribute("class", cls);
    if (on) {
      const dur = this._stepSeconds(watts) + "s";
      if (el.style.getPropertyValue("--dur") !== dur) el.style.setProperty("--dur", dur);
    }
  }

  // Dots coloured by source: a repeating pattern of MIX_SLOTS dots shared out between the
  // sources in proportion to their share and interleaved. Returns false if not shown this way.
  _mixDots(line, watts, src, active) {
    const paths = this._el.mix[line];
    if (!active || watts === null || Math.abs(watts) < IDLE_W || !src.length) {
      if (this._mixSig[line]) {
        Object.values(paths).forEach((p) => p.setAttribute("class", "line mix off"));
        this._mixSig[line] = "";
      }
      return false;
    }
    const P = MIX_SLOTS;
    const step = 13 * this._k;
    const exact = src.map((p) => p.share * P);
    const counts = exact.map(Math.floor);
    let left = P - counts.reduce((a, b) => a + b, 0);
    exact.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { counts[i]++; left--; } });
    const given = src.map(() => 0);
    const order = [];
    for (let i = 0; i < P; i++) {
      let best = -1;
      let need = -Infinity;
      src.forEach((_, j) => {
        const n = (counts[j] * (i + 1)) / P - given[j];
        if (given[j] < counts[j] && n > need) { need = n; best = j; }
      });
      order.push(best);
      given[best]++;
    }
    const seconds = this._stepSeconds(watts);
    const sig = order.map((j) => src[j].name[0]).join("") + "|" + seconds + "|" + step;
    if (sig === this._mixSig[line]) return true;
    this._mixSig[line] = sig;
    Object.values(paths).forEach((p) => p.setAttribute("class", "line mix off"));
    const used = [];
    src.forEach((source, j) => {
      const slots = order.map((o, i) => (o === j ? i : -1)).filter((i) => i >= 0);
      if (!slots.length) return;
      const path = paths[source.name];
      const dash = [];
      slots.forEach((slot, n) => {
        const gap = (slots[(n + 1) % slots.length] - slot + P) % P || P;
        dash.push("0.1", (gap * step - 0.1).toFixed(2));
      });
      path.style.strokeDasharray = dash.join(" ");
      path.style.setProperty("--period", `${P * step}px`);
      path.style.setProperty("--shift", `${-slots[0] * step}px`);
      path.style.setProperty("--dur", `${(seconds * P).toFixed(1)}s`);
      used.push(path);
    });
    void this._el.flow.offsetWidth; // restart the animations together so the colours stay in step
    used.forEach((p) => p.setAttribute("class", "line mix fwd"));
    return true;
  }

  // a heat flow: coloured by source when the shares are known, plain otherwise
  _heat(line, watts, active, src) {
    if (this._mixDots(line, watts, src, active)) {
      const base = this._el.line[line];
      if (base.getAttribute("class") !== "line off") base.setAttribute("class", "line off");
    } else {
      this._line(line, watts, active);
    }
  }

  _tank(which, tempKey) {
    const el = this._el;
    const temp = this.num(tempKey);
    const fill = this.tankFill(which);
    this._set(el.f[`${which}.v`], temp === null ? "–" : `${fix(temp, 1)} °C`);
    this._set(el.f[`${which}.s`], fill === null ? "" : `${fix(fill * 100, 0)} %`);
    this._set(el.f[`${which}.cap`], this.tankName(which));
    const ring = fill === null ? "" : `conic-gradient(${COLORS.heat} 0% ${(fill * 100).toFixed(1)}%, var(--divider-color) ${(fill * 100).toFixed(1)}% 100%)`;
    const n = el.node[which];
    if (n.style.getPropertyValue("--ring") !== ring) {
      if (ring) n.style.setProperty("--ring", ring);
      else n.style.removeProperty("--ring");
    }
    n.classList.toggle("off", temp === null);
    const target = this.fmt(which === "buffer" ? "heating_target" : "dhw_target", 0, " °C");
    n.title = target ? `${this.t("target")}: ${target}` : "";
  }

  // make a detail row or diagram item open the history of its entity (the first key with an entity that has a state)
  _link(row, keys) {
    const id = (keys || []).map((k) => this._ids[k]).find((e) => typeof e === "string" && this._hass.states[e]) || "";
    if ((row.dataset.entity || "") === id) return;
    if (id) {
      row.dataset.entity = id;
      row.tabIndex = 0;
      row.setAttribute("role", "button");
    } else {
      delete row.dataset.entity;
      row.removeAttribute("tabindex");
      row.removeAttribute("role");
    }
  }

  _openHistory(ev) {
    const row = ev.target.closest && ev.target.closest("[data-entity]");
    if (!row || (ev.type === "keydown" && ev.key !== "Enter" && ev.key !== " ")) return;
    ev.preventDefault();
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: row.dataset.entity }, bubbles: true, composed: true }));
  }

  _update() {
    if (!this._hass || !this._config) return;
    const cfg = this._config;
    const lang = String(cfg.language || (this._hass.locale && this._hass.locale.language) || this._hass.language || "en").slice(0, 2);
    if (lang !== this._lang) {
      this._lang = lang; // labels are part of the skeleton: rebuild when the language changes
      this._built = false;
    }
    if (!this._built) this._build();
    this._k = clamp(Number(cfg.scale || 1.1) || 1.1, 0.5, 3);
    this.style.setProperty("--k", String(this._k));
    applyWidths(this, cfg.min_width, cfg.max_width);
    const el = this._el;

    const none = !this._used.size;
    if (el.missing.hidden !== !none) el.missing.hidden = !none;
    if (none && !el.missing.innerHTML) el.missing.innerHTML = this.t("missing");

    const elW = this.watts("power");
    const thW = this.watts("thermal_power");
    const airW = this.airPower();
    const status = this.status();
    const running = status === "heating" || status === "dhw" || (status === "defrost" && this.running());
    const toDhw = !!this.bool("dhw_valve");

    // nodes
    this._set(el.f["elec.v"], power(elW));
    this._set(el.f["elec.s"], "");
    this._set(el.f["elec.cap"], this.t("electricity"));
    this._set(el.f["air.v"], airW === null ? "–" : power(airW));
    this._set(el.f["air.s"], this.fmt("ambient_temp", 0, " °C") || "");
    this._set(el.f["air.cap"], this.t("air"));
    // while running: heat output and COP; otherwise just the state
    const showPower = running && thW !== null;
    this._set(el.f["hp.v"], showPower ? power(thW) : this.t(status === "dhw" ? "dhw_state" : status));
    this._set(el.f["hp.s"], showPower && this.num("cop") !== null && this.num("cop") > 0 ? `COP ${fix(this.num("cop"), 2)}` : "");
    el.node.elec.classList.toggle("off", elW === null || elW < IDLE_W);
    el.node.air.classList.toggle("off", airW === null || airW < IDLE_W);
    el.node.hp.classList.toggle("off", status === "off");
    // fan: spins while the fan (or, without a fan entity, the compressor) runs; faster at higher speed
    const fanHz = this.num("fan_frequency");
    const spinning = status !== "off" && (fanHz !== null ? fanHz > 0 : this.running());
    el.fan.classList.toggle("spin", spinning);
    if (spinning) {
      const spin = (fanHz ? clamp(60 / fanHz, 0.5, 4) : 1.5).toFixed(1) + "s"; // 50 Hz -> 1.2 s per turn
      if (el.fan.style.getPropertyValue("--spin") !== spin) el.fan.style.setProperty("--spin", spin);
    }
    this._tank("buffer", "buffer_temp");
    this._tank("dhw", "dhw_temp");

    // supply / return temperatures on the pipe
    const out = this.num("outlet_temp");
    const inl = this.num("inlet_temp");
    el.f["tag.out"].hidden = out === null;
    el.f["tag.in"].hidden = inl === null;
    this._set(el.f["tag.out"], out === null ? "" : `${fix(out, 1)} °C`);
    this._set(el.f["tag.in"], inl === null ? "" : `${fix(inl, 1)} °C`);
    el.f["tag.out"].title = this.t("supply");
    el.f["tag.in"].title = this.t("ret");

    // 3-way valve: the arrow points at the tank being heated
    const arrow = el.valve.firstElementChild;
    const turn = `rotate(${toDhw ? 180 : 0}deg)`;
    if (arrow.style.transform !== turn) arrow.style.transform = turn;
    el.valve.title = `${this.t("valve")}: ${this.t(toDhw ? "valve_dhw" : "valve_heat")}`;
    // water flow, next to the valve
    const flow = this.num("flow_rate");
    el.f["tag.flow"].hidden = flow === null;
    this._set(el.f["tag.flow"], flow === null ? "" : `${fix(flow, flow < 10 ? 1 : 0)} L/min`);
    el.f["tag.flow"].title = this.t("flow");

    for (const [pick, keys] of GRAPH) this._link(pick(el), keys);

    // flows
    this._line("elec", elW, elW !== null && elW >= IDLE_W);
    this._line("air", airW, running && airW !== null && airW >= IDLE_W);
    const heat = thW !== null ? thW : elW;
    const mix = this._mix();
    this._heat("supply", heat, running, mix);
    this._heat("buffer", heat, running && !toDhw, mix);
    this._heat("dhw", heat, running && toDhw, mix);

    // chips
    this._set(el.chip.state.lastElementChild, this.t(status === "dhw" ? "dhw_state" : status));
    const func = this.text("function");
    el.chip.func.hidden = !func;
    this._set(el.chip.func.lastElementChild, func);
    const problems = [];
    if (this.bool("flow_ok") === false && running) problems.push(this.t("no_flow"));
    el.chip.alarm.classList.toggle("alarm", problems.length > 0);
    const icon = el.chip.alarm.firstElementChild;
    const wanted = problems.length ? "mdi:alert" : "mdi:check-circle";
    if (icon.getAttribute("icon") !== wanted) icon.setAttribute("icon", wanted);
    icon.style.color = problems.length ? "" : COLORS.ok;
    this._set(el.chip.alarm.lastElementChild, problems.length ? problems.join(", ") : this.t("ok"));

    // detail tiles
    if (cfg.details !== false) {
      TILES.forEach((t, ti) => {
        let shown = 0;
        t.rows.forEach((r, ri) => {
          const row = el.row[`${ti}.${ri}`];
          const res = r[1](this);
          const hide = res === null || res === undefined;
          if (row.hidden !== hide) row.hidden = hide;
          if (hide) return;
          shown++;
          if (typeof r[0] === "function") this._set(row.firstElementChild, r[0](this));
          this._link(row, r[2]);
          const val = row.lastElementChild;
          const txt = typeof res === "object" ? res.text : res;
          this._set(val, txt);
          if (val.title !== txt) val.title = txt; // full text when it is cut off
          val.classList.toggle("bad", typeof res === "object" && !!res.bad);
        });
        const tile = el.tile[ti];
        if (tile.hidden !== (shown === 0)) tile.hidden = shown === 0;
      });
    }
  }
}

// Light version: the flow diagram only, without the detail tiles.
class HeatPumpEnergyCardLight extends HeatPumpEnergyCard {
  setConfig(config) {
    super.setConfig({ ...(config || {}), details: false });
  }
}

if (!customElements.get("heatpump-energy-card")) {
  customElements.define("heatpump-energy-card", HeatPumpEnergyCard);
  customElements.define("heatpump-energy-card-light", HeatPumpEnergyCardLight);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "heatpump-energy-card",
    name: "Heat pump energy",
    description: "Energy flow of a heat pump: electricity and ambient heat in, heat out to buffer and hot-water tanks.",
    preview: false,
  });
  window.customCards.push({
    type: "heatpump-energy-card-light",
    name: "Heat pump energy (light)",
    description: "Heat pump flow diagram only, without the detail tiles.",
    preview: false,
  });
}

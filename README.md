# Heat Pump Energy Card for Home Assistant

A dashboard card that shows the energy flow of an air-to-water heat pump:
electricity and heat from the air going in, heat going out to the buffer tank
or the hot-water tank, with the details below.

![Heat pump card](docs/card.png)

The card has no data source of its own and is not tied to one heat pump
integration: you tell it which of your entities is what. Anything you leave
out is simply not shown.

This repository is a small Home Assistant integration whose only job is to
serve the card and register it as a dashboard resource itself, so nothing has
to be added by hand.

## Install

1. Copy `custom_components/heatpump_energy_card` into your Home Assistant
   `config/custom_components/` folder (or add this repository to HACS as a
   custom repository) and restart Home Assistant.
2. *Settings → Devices & services → Add integration → Heat Pump Energy Card*.
   There is nothing to configure. Alternatively add this line to
   `configuration.yaml` and restart:

   ```yaml
   heatpump_energy_card:
   ```

3. Reload the browser page (Ctrl+Shift+R), then add the card as a *Manual*
   card with a configuration like the one below.

## Card configuration

```yaml
type: custom:heatpump-energy-card
title: Heat pump            # optional
scale: 1.1                  # optional, size of text and graphics
details: true               # optional, false shows only the diagram
min_width: 520              # optional, pixels; narrower than this the card scrolls sideways
max_width: 800              # optional, pixels or e.g. "60%"; the card stops growing and is centred
language: en                # optional: en or pl; default is Home Assistant's language
buffer:
  name: Buffer              # optional
  min_temp: 20              # optional, temperature that counts as 0 %
dhw:
  name: Hot water
  min_temp: 20
entities:
  power: sensor.heat_pump_electric_power
  thermal_power: sensor.heat_pump_heat_output
  cop: sensor.heat_pump_cop
  outlet_temp: sensor.heat_pump_outlet_temperature
  inlet_temp: sensor.heat_pump_inlet_temperature
  ambient_temp: sensor.heat_pump_outdoor_temperature
  compressor_running: binary_sensor.heat_pump_compressor
  dhw_valve: binary_sensor.heat_pump_dhw_valve
  buffer_temp: sensor.buffer_temperature
  dhw_temp: sensor.hot_water_tank_temperature
  heating_target: number.heat_pump_heating_setpoint
  dhw_target: number.heat_pump_hot_water_setpoint
```

**Light version:** `type: custom:heatpump-energy-card-light` shows only the
flow diagram, without the detail tiles. It takes the same configuration;
`details: false` on the normal card does the same.

Every key under `entities` is optional:

| Key | What it is |
|---|---|
| `power`, `thermal_power` | Electric power drawn and heat output (W or kW) |
| `cop` | Coefficient of performance |
| `energy`, `thermal_energy` | Electricity used and heat delivered, in kWh |
| `outlet_temp`, `inlet_temp` | Supply and return water temperature |
| `flow_rate` | Water flow, L/min |
| `ambient_temp` | Outdoor temperature |
| `compressor_running`, `compressor_frequency` | Compressor state and speed |
| `fan_frequency` | Fan speed |
| `defrost` | Defrosting (on/off) |
| `flow_ok` | Water flow detected (on/off); off while running raises the alarm badge |
| `dhw_valve` | 3-way valve: on = heating the hot-water tank, off = heating |
| `power_switch` | Heat pump switched on |
| `heating_target`, `dhw_target` | Set temperatures |
| `buffer_temp`, `dhw_temp` | Tank temperatures |
| `discharge_temp`, `condensing_temp`, `evaporating_temp`, `suction_temp`, `coil_temp`, `plate_temp` | Refrigerant-circuit temperatures |
| `eev` | Expansion valve position (steps) |
| `function`, `mode`, `heating_curve`, `dhw_curve` | Text settings shown as they are |

## What it shows

* **Flow diagram** – air (top) and electricity (bottom) on the left, the heat pump in the
  middle, the buffer and hot-water tanks on the right. Moving dots show where
  energy is going; they move faster with more power.
  * The fan in the heat pump symbol spins while the fan runs (or the
    compressor, if no fan entity is set), faster at higher fan speed.
  * The heat taken from the air is calculated as heat output minus
    electricity.
  * The dots leaving the heat pump are coloured by where the heat comes from:
    yellow for electricity and cyan for the air, in proportion. At a COP of 4,
    one dot in four is yellow.
  * The 3-way valve decides which tank the heat flows to; the other branch is
    drawn as a thin idle line.
  * Supply and return temperatures are shown on the pipe, and the water flow
    next to the 3-way valve.
  * Each tank's ring fills with its temperature between `min_temp` and its
    target, and shows the temperature and the percentage.
* **Header** – state (off, standby, heating, hot water, defrosting), the
  function text and a badge that turns red when the compressor runs without
  water flow.
* **Detail tiles** – status (heat pump figures, state and heating curves),
  refrigerant circuit, water circuit and tanks. Rows and tiles without data are hidden.
* **History** – clicking a node, tank, the 3-way valve, a temperature or flow
  tag on the pipe, or a detail row opens the more-info dialog of its entity,
  with its history. Computed figures (heat from the air, the supply/return
  difference) have no entity; the air node opens the outdoor temperature.

![Wide layout, dark theme, heating hot water](docs/card-wide-dark.png)

The screenshots are rendered from made-up demo values.

## License

Copyright (C) 2026 Mateusz Ryczko

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU General Public License version 3 as published by the Free
Software Foundation. It is distributed without any warranty; see
[LICENSE](LICENSE).

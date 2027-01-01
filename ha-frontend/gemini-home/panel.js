/**
 * Adaptive Dual-System Dashboard for Home Assistant (`panel_custom`)
 * - Desktop (>= 900px): `oyvhov/Tunet`-inspired obsidian/light Bento dashboard with spaced header,
 *   status strip, frosted pill navigation, interactive sliders, and sparklines.
 * - Mobile (< 900px): `hazymorning/origami`-inspired warm tactile dashboard with greeting header,
 *   weather/solar hero, favorites tiles, 2-col room cards, floating glass bottom navbar, and bottom sheets.
 */

const OWNER_USER_ID = ""; // Optional lock to a specific HA user UUID

const TAB_ITEMS = [
  { id: "home", label: "Home", mobLabel: "Home", icon: "home" },
  { id: "solar", label: "Solar", mobLabel: "Solar", icon: "solar" },
  { id: "analysis", label: "Analytics", mobLabel: "Analytics", icon: "chart", desktopOnly: true },
  { id: "devices", label: "Devices", mobLabel: "Rooms", icon: "grid" },
  { id: "network", label: "Network & PS5", mobLabel: "Net / PS5", icon: "router" },
  { id: "phone", label: "Phone", mobLabel: "Phone", icon: "smartphone", ownerOnly: true },
];
const BEDROOM_4GANG_SWITCHES = [
  {
    entity: "switch.bedroom_upstairs_4_gang_switch_switch_1",
    name: "Tubelight",
    channel: "Switch 1",
    room: "Bedroom Upstairs",
    kind: "light",
    wattEntity: "input_number.bedroom_switch_1_watts",
    hoursEntity: "sensor.tubelight_on_today",
    defaultWatts: 20,
    isBaseline: true,
  },
  {
    entity: "switch.bedroom_upstairs_4_gang_switch_switch_2",
    name: "Bulb",
    channel: "Switch 2",
    room: "Bedroom Upstairs",
    kind: "light",
    wattEntity: "input_number.bedroom_switch_2_watts",
    hoursEntity: "sensor.bulb_on_today",
    defaultWatts: 9,
  },
  {
    entity: "switch.bedroom_upstairs_4_gang_switch_switch_3",
    name: "Mosquito Repellent",
    channel: "Switch 3",
    room: "Bedroom Upstairs",
    kind: "power",
    wattEntity: "input_number.bedroom_switch_3_watts",
    hoursEntity: "sensor.mosquito_repellent_on_today",
    defaultWatts: 5,
  },
  {
    entity: "switch.bedroom_upstairs_4_gang_switch_switch_4",
    name: "Bedroom Fan",
    channel: "Switch 4",
    room: "Bedroom Upstairs",
    kind: "fan",
    wattEntity: "input_number.bedroom_switch_4_watts",
    hoursEntity: "sensor.bedroom_fan_on_today",
    defaultWatts: 70,
  },
];

const BEDROOM_4GANG_META = {
  backlight: "light.bedroom_upstairs_4_gang_switch_backlight",
  initialState: "select.bedroom_upstairs_4_gang_switch_initial_state",
};

const BEDROOM_SMART_ALERTS = [
  {
    id: "bedroom_switch_over_1h_alert",
    fallback: "automation.alert_bedroom_switch_running_1_hour",
    title: "Switch ON > 1 Hour Alert",
    short: "Phone + Persistent Alert · >1h continuous runtime",
    desc: "Sends phone push notification + persistent alert whenever any Bedroom switch stays ON continuously for 1 hour.",
  },
  {
    id: "solar_safe_to_run_heavy_loads",
    fallback: "automation.solar_alert_safe_to_run_water_motor_geyser_1_5_kw",
    title: "Solar High (>1,500 W) — Safe for Water Motor & Geyser",
    short: "Alexa + Phone (08:30–16:00) · PV >1.5 kW · 3h cooldown",
    desc: "Announces on Alexa + phone notification between 08:30–16:00 when rooftop PV sustains >1,500 W so heavy loads run on free solar (3h cooldown).",
  },
  {
    id: "solar_heavy_load_pause_alert",
    fallback: "automation.solar_alert_solar_dropped_600_w_pause_heavy_loads",
    title: "Low Solar (<600 W) — Pause Heavy Loads",
    short: "Phone + Alexa (11:00–17:30) · PV <600 W for 10 min",
    desc: "Alerts on phone + Alexa if generation dips below 600 W for 10 min after productive midday sun to avoid BESCOM grid import.",
  },
  {
    id: "bedroom_morning_forget_off_alert",
    fallback: "automation.alert_morning_left_on_check_07_30_am",
    title: "07:30 AM Morning Left-On Check",
    short: "Phone + Persistent Alert @ 07:30 IST · Overnight check",
    desc: "Reminds via phone push + persistent alert at 7:30 AM if the Tubelight, Bulb, or Mosquito Repellent were left ON overnight.",
  },
];

const MAIN_FAN_META = {
  fan: "fan.main_fan",
  light: "light.main_fan",
  timer: "select.main_fan_timer",
  speeds: [20, 40, 60, 80, 100],
  modes: ["Normal", "Breeze", "Sleep", "Turbo", "Reverse"],
  lightLevels: [
    { label: "Off", brightness: 0 },
    { label: "50%", brightness: 85 },
    { label: "75%", brightness: 170 },
    { label: "100%", brightness: 255 },
  ],
  timerOptions: [
    { value: "cancel", label: "Off" },
    { value: "2h", label: "2h" },
    { value: "4h", label: "4h" },
    { value: "6h", label: "6h" },
    { value: "8h", label: "8h" },
  ],
};

const COREDY_VACUUM_META = {
  vacuum: "vacuum.coredy_r400",
  battery: "sensor.coredy_r400_battery",
  cleanTime: "sensor.coredy_r400_clean_time",
  edgeBrush: "sensor.coredy_r400_edge_brush",
  rollBrush: "sensor.coredy_r400_roll_brush",
  filter: "sensor.coredy_r400_filter",
  suctions: ["Low", "Normal", "Strong"],
  modes: [
    { cmd: "random", label: "Auto" },
    { cmd: "wall_follow", label: "Edge" },
    { cmd: "clean_spot", label: "Spot" },
    { cmd: "partial_bow", label: "Area" },
  ],
};

const DREAME_F9_META = {
  vacuum: "vacuum.dreamebot_f9_pro",
  mapCam: "camera.dreamebot_f9_pro_map",
  mapDataCam: "camera.dreamebot_f9_pro_map_data",
  battery: "sensor.dreamebot_f9_pro_battery_level",
  status: "sensor.dreamebot_f9_pro_status",
  cleanedArea: "sensor.dreamebot_f9_pro_cleaned_area",
  cleaningTime: "sensor.dreamebot_f9_pro_cleaning_time",
  currentRoom: "sensor.dreamebot_f9_pro_current_room",
  suction: "select.dreamebot_f9_pro_suction_level",
  waterTank: "sensor.dreamebot_f9_pro_water_tank",
  waterVol: "select.dreamebot_f9_pro_water_volume",
  mainBrush: "sensor.dreamebot_f9_pro_main_brush_left",
  sideBrush: "sensor.dreamebot_f9_pro_side_brush_left",
  filter: "sensor.dreamebot_f9_pro_filter_left",
  maintenance: "binary_sensor.dreamebot_f9_pro_maintenance",
  resetFilter: "button.dreamebot_f9_pro_reset_filter",
  resetSideBrush: "button.dreamebot_f9_pro_reset_side_brush",
  resetMainBrush: "button.dreamebot_f9_pro_reset_main_brush",
  totalArea: "sensor.dreamebot_f9_pro_total_cleaned_area",
  cleanCount: "sensor.dreamebot_f9_pro_cleaning_count",
  cleaningHistory: "sensor.dreamebot_f9_pro_cleaning_history",
};

const ALL_DEVICE_ENTITIES = [
  ...BEDROOM_4GANG_SWITCHES.map((s) => s.entity),
  ...BEDROOM_4GANG_SWITCHES.map((s) => s.wattEntity),
  ...BEDROOM_4GANG_SWITCHES.map((s) => s.hoursEntity),
  BEDROOM_4GANG_META.backlight,
  BEDROOM_4GANG_META.initialState,
  MAIN_FAN_META.fan,
  MAIN_FAN_META.light,
  MAIN_FAN_META.timer,
  COREDY_VACUUM_META.vacuum,
  COREDY_VACUUM_META.battery,
  COREDY_VACUUM_META.cleanTime,
  COREDY_VACUUM_META.edgeBrush,
  COREDY_VACUUM_META.rollBrush,
  COREDY_VACUUM_META.filter,
  DREAME_F9_META.vacuum,
  DREAME_F9_META.mapCam,
  DREAME_F9_META.mapDataCam,
  DREAME_F9_META.cleaningHistory,
  DREAME_F9_META.battery,
  DREAME_F9_META.status,
  DREAME_F9_META.cleanedArea,
  DREAME_F9_META.cleaningTime,
  DREAME_F9_META.currentRoom,
  DREAME_F9_META.suction,
  DREAME_F9_META.waterTank,
  DREAME_F9_META.waterVol,
  DREAME_F9_META.mainBrush,
  DREAME_F9_META.sideBrush,
  DREAME_F9_META.filter,
  DREAME_F9_META.maintenance,
  "sensor.bedroom_switches_power",
  "sensor.bedroom_switches_energy_today_est",
  "sensor.bedroom_switches_energy_daily",
  "sensor.bedroom_switches_energy_monthly",
  "sensor.bedroom_switches_cost_today",
  "binary_sensor.solar_safe_for_heavy_loads",
  "sensor.solar_power_watts",
  "input_number.bescom_import_tariff",
];
const STYLES = `
:host {
  display: block;
  min-height: 100vh;
  box-sizing: border-box;
  font-family: "Inter", "Montserrat", "Google Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
  font-variant-numeric: tabular-nums;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-exit: cubic-bezier(0.4, 0, 1, 1);
}

*, *::before, *::after { box-sizing: border-box; }

/* ==========================================================================
   1. DESIGN TOKENS — TUNET (DESKTOP) & ORIGAMI (MOBILE) IN DARK & LIGHT
   ========================================================================== */
.app-root {
  min-height: 100vh;
  width: 100%;
  overflow-x: clip;
  transition: background-color 220ms ease, color 180ms ease;
}

/* --- Tunet Dark (default desktop) --- */
.app-root[data-ui-mode="tunet"][data-theme="dark"] {
  --bg-canvas: #02040a;
  --bg-ambient:
    radial-gradient(ellipse 68% 54% at 14% 6%, rgba(59, 130, 246, 0.14) 0%, transparent 62%),
    radial-gradient(ellipse 56% 50% at 88% 92%, rgba(96, 165, 250, 0.09) 0%, transparent 62%),
    linear-gradient(180deg, #0b1120 0%, #02040a 60%, #020307 100%);
  --surface-card: rgba(15, 23, 42, 0.62);
  --surface-card-solid: #0f172a;
  --surface-soft: rgba(255, 255, 255, 0.045);
  --surface-soft-hover: rgba(255, 255, 255, 0.09);
  --surface-pill: rgba(255, 255, 255, 0.06);
  --line: rgba(255, 255, 255, 0.065);
  --line-strong: rgba(255, 255, 255, 0.15);
  --card-shadow: 0 12px 32px rgba(0, 0, 0, 0.36);
  --ink: #f8fafc;
  --ink-2: #cbd5e1;
  --ink-muted: #94a3b8;
  --ink-dim: rgba(148, 163, 184, 0.62);
  --accent: #60a5fa;
  --accent-contrast: #0b1220;
  --accent-bg: rgba(96, 165, 250, 0.14);
  --accent-border: rgba(96, 165, 250, 0.38);
  --ice: #7ab0e0;
  --solar: #fbbf24;
  --solar-bg: rgba(245, 158, 11, 0.15);
  --solar-border: rgba(251, 191, 36, 0.36);
  --money: #4ade80;
  --money-bg: rgba(34, 197, 94, 0.14);
  --money-border: rgba(34, 197, 94, 0.32);
  --warn: #fbbf24;
  --warn-bg: rgba(245, 158, 11, 0.15);
  --warn-border: rgba(245, 158, 11, 0.35);
  --bad: #f87171;
  --bad-bg: rgba(239, 68, 68, 0.16);
  --bad-border: rgba(239, 68, 68, 0.35);
  --purple: #c4b5fd;
  --sky: #7dd3fc;
  --nav-active-bg: #f8fafc;
  --nav-active-ink: #0b1220;
  --stage-bg: rgba(7, 11, 20, 0.88);
  --sheet-bg: #0f172a;
  --scrim: rgba(2, 4, 10, 0.72);
  --hero-weather-bg: linear-gradient(155deg, rgba(16, 42, 68, 0.85) 0%, rgba(12, 23, 42, 0.88) 100%);
  --card-radius: 22px;
  --inner-radius: 14px;
}

/* --- Tunet Light --- */
.app-root[data-ui-mode="tunet"][data-theme="light"] {
  --bg-canvas: #f1f5f9;
  --bg-ambient:
    radial-gradient(ellipse 65% 50% at 15% 5%, rgba(37, 99, 235, 0.08) 0%, transparent 60%),
    linear-gradient(180deg, #f1f5f9 0%, #f8fafc 55%, #ffffff 100%);
  --surface-card: rgba(255, 255, 255, 0.94);
  --surface-card-solid: #ffffff;
  --surface-soft: #f1f5f9;
  --surface-soft-hover: #e2e8f0;
  --surface-pill: #e2e8f0;
  --line: #e2e8f0;
  --line-strong: #cbd5e1;
  --card-shadow: 0 10px 28px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.05);
  --ink: #0f172a;
  --ink-2: #334155;
  --ink-muted: #475569;
  --ink-dim: #64748b;
  --accent: #2563eb;
  --accent-contrast: #ffffff;
  --accent-bg: rgba(37, 99, 235, 0.1);
  --accent-border: rgba(37, 99, 235, 0.28);
  --ice: #0284c7;
  --solar: #d97706;
  --solar-bg: rgba(217, 119, 6, 0.11);
  --solar-border: rgba(217, 119, 6, 0.3);
  --money: #15803d;
  --money-bg: rgba(22, 163, 74, 0.11);
  --money-border: rgba(22, 163, 74, 0.28);
  --warn: #b45309;
  --warn-bg: rgba(217, 119, 6, 0.12);
  --warn-border: rgba(217, 119, 6, 0.28);
  --bad: #b91c1c;
  --bad-bg: rgba(220, 38, 38, 0.11);
  --bad-border: rgba(220, 38, 38, 0.26);
  --purple: #6d28d9;
  --sky: #0369a1;
  --nav-active-bg: #0f172a;
  --nav-active-ink: #ffffff;
  --stage-bg: #f8fafc;
  --sheet-bg: #ffffff;
  --scrim: rgba(15, 23, 42, 0.38);
  --hero-weather-bg: linear-gradient(155deg, #e0f2fe 0%, #f0f9ff 100%);
  --card-radius: 22px;
  --inner-radius: 14px;
}

/* --- Origami Dark (#181715 / #2F2D2A tactile warm stone) --- */
.app-root[data-ui-mode="origami"][data-theme="dark"] {
  --bg-canvas: #181715;
  --bg-ambient: linear-gradient(180deg, #1d1c19 0%, #181715 45%, #141311 100%);
  --surface-card: #2f2d2a;
  --surface-card-solid: #2f2d2a;
  --surface-soft: rgba(229, 227, 221, 0.065);
  --surface-soft-hover: rgba(229, 227, 221, 0.12);
  --surface-pill: rgba(229, 227, 221, 0.09);
  --line: rgba(229, 227, 221, 0.08);
  --line-strong: rgba(229, 227, 221, 0.18);
  --card-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.06), 0 1px 2px rgba(0, 0, 0, 0.3), 0 6px 14px -6px rgba(0, 0, 0, 0.5);
  --chip-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.06), 0 1px 2px rgba(0, 0, 0, 0.28), 0 3px 7px -3px rgba(0, 0, 0, 0.42);
  --ink: #e5e3dd;
  --ink-2: rgba(229, 227, 221, 0.8);
  --ink-muted: rgba(229, 227, 221, 0.62);
  --ink-dim: #888682;
  --accent: #83a794;
  --accent-contrast: #131f18;
  --accent-bg: rgba(131, 167, 148, 0.18);
  --accent-border: rgba(131, 167, 148, 0.38);
  --ice: #a5c6da;
  --solar: #e6c68a;
  --solar-bg: rgba(230, 198, 138, 0.16);
  --solar-border: rgba(230, 198, 138, 0.36);
  --money: #afc0ac;
  --money-bg: rgba(175, 192, 172, 0.16);
  --money-border: rgba(175, 192, 172, 0.34);
  --warn: #eaba89;
  --warn-bg: rgba(234, 186, 137, 0.18);
  --warn-border: rgba(234, 186, 137, 0.36);
  --bad: #da8282;
  --bad-bg: rgba(218, 130, 130, 0.18);
  --bad-border: rgba(218, 130, 130, 0.38);
  --purple: #c6abbf;
  --sky: #a1c6c7;
  --nav-active-bg: rgba(229, 227, 221, 0.16);
  --nav-active-ink: #e5e3dd;
  --stage-bg: #22201d;
  --sheet-bg: #1e1c1a;
  --scrim: rgba(0, 0, 0, 0.62);
  --hero-weather-bg: linear-gradient(160deg, #272d3a 0%, #1c222d 100%);
  --card-radius: 22px;
  --inner-radius: 15px;
}

/* --- Origami Light (#F6F4F1 / #FFFFFF warm stone) --- */
.app-root[data-ui-mode="origami"][data-theme="light"] {
  --bg-canvas: #f6f4f1;
  --bg-ambient: linear-gradient(180deg, #f3f1ed 0%, #f6f4f1 55%, #f6f5f3 100%);
  --surface-card: #ffffff;
  --surface-card-solid: #ffffff;
  --surface-soft: rgba(138, 122, 100, 0.075);
  --surface-soft-hover: rgba(138, 122, 100, 0.13);
  --surface-pill: rgba(138, 122, 100, 0.11);
  --line: rgba(79, 76, 73, 0.08);
  --line-strong: rgba(79, 76, 73, 0.16);
  --card-shadow: 0 0 0 0.5px rgba(60, 50, 40, 0.08), 0 1px 2px rgba(60, 50, 40, 0.05), 0 4px 10px -4px rgba(60, 50, 40, 0.1);
  --chip-shadow: 0 0 0 0.5px rgba(60, 50, 40, 0.07), 0 1px 2px rgba(60, 50, 40, 0.06), 0 2px 6px -2px rgba(60, 50, 40, 0.1);
  --ink: #4f4c49;
  --ink-2: rgba(79, 76, 73, 0.84);
  --ink-muted: rgba(79, 76, 73, 0.66);
  --ink-dim: #94928e;
  --accent: #5a9480;
  --accent-contrast: #ffffff;
  --accent-bg: rgba(141, 163, 153, 0.22);
  --accent-border: rgba(90, 148, 128, 0.4);
  --ice: #587397;
  --solar: #b27c43;
  --solar-bg: rgba(230, 198, 138, 0.28);
  --solar-border: rgba(178, 124, 67, 0.34);
  --money: #527b71;
  --money-bg: rgba(117, 134, 113, 0.2);
  --money-border: rgba(82, 123, 113, 0.36);
  --warn: #b27c43;
  --warn-bg: rgba(230, 198, 138, 0.26);
  --warn-border: rgba(178, 124, 67, 0.36);
  --bad: #a75050;
  --bad-bg: rgba(167, 80, 80, 0.14);
  --bad-border: rgba(167, 80, 80, 0.32);
  --purple: #766481;
  --sky: #587397;
  --nav-active-bg: #ffffff;
  --nav-active-ink: #4f4c49;
  --stage-bg: #f6f5f3;
  --sheet-bg: #f0eeea;
  --scrim: rgba(0, 0, 0, 0.38);
  --hero-weather-bg: linear-gradient(155deg, #dce6ea 0%, #eaf0ed 100%);
  --card-radius: 22px;
  --inner-radius: 15px;
}

.app-root {
  background-color: var(--bg-canvas);
  background-image: var(--bg-ambient);
  color: var(--ink);
}

.shell {
  max-width: 1520px;
  margin: 0 auto;
  padding: 24px clamp(18px, 3vw, 40px) 48px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.app-root[data-ui-mode="origami"] .shell {
  max-width: 680px;
  padding: 16px 16px 104px;
  gap: 16px;
}

/* ==========================================================================
   2. HEADER & NAVIGATION — TUNET DESKTOP vs ORIGAMI MOBILE
   ========================================================================== */
.tunet-header {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.app-root[data-ui-mode="origami"] .tunet-header { display: none; }

.tunet-top-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.tunet-title {
  margin: 0;
  font-size: clamp(1.35rem, 2.3vw, 2.15rem);
  font-weight: 300;
  letter-spacing: 0.34em;
  text-transform: uppercase;
  color: var(--ink);
  line-height: 1.15;
}
.tunet-sub {
  margin-top: 5px;
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--ink-dim);
}
.tunet-right-cluster {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}
.tunet-clock {
  font-size: clamp(1.8rem, 2.8vw, 2.6rem);
  font-weight: 300;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
  line-height: 1;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface-pill);
  color: var(--ink-2);
  cursor: pointer;
  transition: background 150ms ease, border-color 150ms ease, transform 120ms ease;
}
.icon-btn:hover { background: var(--surface-soft-hover); border-color: var(--line-strong); color: var(--ink); }
.icon-btn:active { transform: scale(0.95); }
.icon-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.tunet-presence-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.tunet-presence-pill {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 7px 14px 7px 9px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface-card);
  color: var(--ink);
  font-size: 0.8rem;
  cursor: pointer;
  transition: border-color 150ms ease, background 150ms ease;
}
.tunet-presence-pill:hover { border-color: var(--line-strong); background: var(--surface-soft-hover); }
.tunet-presence-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-soft);
  color: var(--accent);
  position: relative;
}
.tunet-presence-dot {
  position: absolute;
  right: -1px;
  bottom: -1px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1.5px solid var(--bg-canvas);
}

.tunet-nav-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.tunet-nav-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.nav-btn {
  appearance: none;
  border: 1px solid var(--line);
  background: var(--surface-pill);
  color: var(--ink-muted);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 9px 17px;
  border-radius: 999px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
  transition: background 150ms ease, color 150ms ease, border-color 150ms ease, transform 120ms ease;
}
.nav-btn:hover { background: var(--surface-soft-hover); color: var(--ink); }
.nav-btn.active {
  background: var(--nav-active-bg);
  color: var(--nav-active-ink);
  border-color: transparent;
}
.nav-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.mode-chip {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface-card);
  color: var(--ink-muted);
  font: inherit;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 150ms ease, color 150ms ease;
}
.mode-chip:hover { color: var(--ink); background: var(--surface-soft-hover); }

/* --- Origami Mobile Header & Floating Bottom Navbar --- */
.origami-header {
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 4px 2px 2px;
}
.app-root[data-ui-mode="origami"] .origami-header { display: flex; }

.org-greet-ctx {
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--ink-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.org-greet-title {
  margin: 2px 0 0;
  font-size: 1.32rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--ink);
  line-height: 1.15;
}
.org-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.org-status-tile {
  appearance: none;
  border: 0;
  background: var(--surface-card);
  box-shadow: var(--card-shadow);
  color: var(--ink);
  border-radius: 18px;
  padding: 8px 12px 8px 9px;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition: transform 140ms var(--ease-out);
}
.org-status-tile:active { transform: scale(0.96); }
.org-tile-badge-ico {
  width: 34px;
  height: 34px;
  border-radius: 12px;
  background: var(--surface-soft);
  box-shadow: var(--chip-shadow);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  color: var(--ink);
  flex-shrink: 0;
}
.org-badge-count {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--solar);
  color: #181715;
  font-size: 0.65rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.origami-bottom-nav {
  display: none;
}
.app-root[data-ui-mode="origami"] .origami-bottom-nav {
  display: flex;
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 60;
  width: calc(100% - 24px);
  max-width: 440px;
  padding: 6px;
  border-radius: 26px;
  background: color-mix(in srgb, var(--surface-card) 86%, transparent);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: var(--card-shadow), 0 12px 32px rgba(0, 0, 0, 0.25);
  justify-content: space-between;
  align-items: center;
  gap: 4px;
}
.org-nav-item {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ink-muted);
  flex: 1 1 0;
  min-width: 0;
  height: 48px;
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  cursor: pointer;
  font: inherit;
  font-size: 0.66rem;
  font-weight: 600;
  position: relative;
  transition: background 180ms ease, color 180ms ease, transform 120ms ease;
}
.org-nav-item:active { transform: scale(0.95); }
.org-nav-item.active {
  background: var(--nav-active-bg);
  color: var(--nav-active-ink);
  box-shadow: var(--chip-shadow);
}
.org-nav-pip {
  position: absolute;
  top: 5px;
  right: calc(50% - 16px);
  min-width: 14px;
  height: 14px;
  padding: 0 3px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 0.6rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* ==========================================================================
   3. SHARED BENTO GRID, CARDS & TUNET HOME CARDS
   ========================================================================== */
.tab-panel { display: none; flex-direction: column; gap: 18px; }
.tab-panel.active { display: flex; }
.tab-panel.active.tab-entered { animation: panelEnter 150ms var(--ease-out); }
@keyframes panelEnter { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: translateY(0); } }

.grid-main {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 16px;
}
.grid-main > * { min-width: 0; }
.span-12 { grid-column: span 12; }
.span-8 { grid-column: span 8; }
.span-7 { grid-column: span 7; }
.span-6 { grid-column: span 6; }
.span-5 { grid-column: span 5; }
.span-4 { grid-column: span 4; }
.span-3 { grid-column: span 3; }

@media (max-width: 1180px) {
  .span-3 { grid-column: span 6; }
  .span-4 { grid-column: span 6; }
  .span-5, .span-7, .span-8 { grid-column: span 12; }
}
.app-root[data-ui-mode="origami"] .grid-main { gap: 12px; }
.app-root[data-ui-mode="origami"] .span-12,
.app-root[data-ui-mode="origami"] .span-8,
.app-root[data-ui-mode="origami"] .span-7,
.app-root[data-ui-mode="origami"] .span-6,
.app-root[data-ui-mode="origami"] .span-5,
.app-root[data-ui-mode="origami"] .span-4,
.app-root[data-ui-mode="origami"] .span-3 {
  grid-column: span 12;
}

.card {
  background: var(--surface-card);
  border: 1px solid var(--line);
  border-radius: var(--card-radius);
  padding: 20px 22px;
  box-shadow: var(--card-shadow);
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  max-width: 100%;
  position: relative;
}
.app-root[data-ui-mode="origami"] .card {
  border-width: 0;
  padding: 16px;
  gap: 13px;
}

.card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}
.card-head > * { min-width: 0; }
.card-title {
  margin: 0;
  font-size: 0.84rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-muted);
}
.app-root[data-ui-mode="origami"] .card-title {
  text-transform: none;
  letter-spacing: -0.01em;
  font-size: 1rem;
  color: var(--ink);
}
.card-sub {
  font-size: 0.8rem;
  color: var(--ink-dim);
  line-height: 1.35;
}

/* Tunet Bento Hero Tile */
.t-card {
  background: var(--surface-card);
  border: 1px solid var(--line);
  border-radius: var(--card-radius);
  padding: 18px 20px;
  box-shadow: var(--card-shadow);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  min-height: 196px;
  position: relative;
  overflow: hidden;
  transition: border-color 160ms ease, transform 160ms var(--ease-out);
}
.t-card:hover { border-color: var(--line-strong); }
.t-card.weather-card { background: var(--hero-weather-bg); }
.t-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.t-ico-box {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-soft);
  color: var(--ink-2);
  flex-shrink: 0;
}
.t-ico-box.amber { background: var(--solar-bg); color: var(--solar); }
.t-ico-box.green { background: var(--money-bg); color: var(--money); }
.t-ico-box.blue { background: var(--accent-bg); color: var(--accent); }
.t-ico-box.warn { background: var(--warn-bg); color: var(--warn); }
.t-ico-box.bad { background: var(--bad-bg); color: var(--bad); }

.t-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface-soft);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-muted);
}
.t-pill.ok { color: var(--money); border-color: var(--money-border); background: var(--money-bg); }
.t-pill.warn { color: var(--warn); border-color: var(--warn-border); background: var(--warn-bg); }
.t-pill.bad { color: var(--bad); border-color: var(--bad-border); background: var(--bad-bg); }
.t-pill.blue { color: var(--accent); border-color: var(--accent-border); background: var(--accent-bg); }

.t-kicker {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink-dim);
}
.t-big-val {
  font-size: clamp(1.65rem, 2.3vw, 2.25rem);
  font-weight: 400;
  letter-spacing: -0.025em;
  color: var(--ink);
  line-height: 1.08;
}
.t-big-unit {
  font-size: 0.9rem;
  color: var(--ink-muted);
  font-weight: 500;
  margin-left: 3px;
}

/* Interactive Slider Track (Tunet Fan / Switch Bar & Origami Slider) */
.slider-track {
  position: relative;
  width: 100%;
  height: 12px;
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: visible;
  display: flex;
  align-items: center;
}
.slider-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--ice);
  transition: width 160ms var(--ease-out);
}
.slider-fill.amber { background: var(--solar); }
.slider-fill.green { background: var(--money); }
.slider-range {
  position: absolute;
  inset: -8px 0;
  width: 100%;
  opacity: 0;
  cursor: pointer;
  margin: 0;
}

.t-stack-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.t-mini-card {
  background: var(--surface-card);
  border: 1px solid var(--line);
  border-radius: var(--card-radius);
  padding: 15px 18px;
  box-shadow: var(--card-shadow);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  flex: 1 1 0;
}

/* Tunet compact 4-chip switch grid inside Bedroom bento */
.t-mini-sw-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.t-mini-sw {
  appearance: none;
  border: 1px solid var(--line);
  background: var(--surface-soft);
  color: var(--ink-2);
  border-radius: 11px;
  padding: 7px 10px;
  font: inherit;
  font-size: 0.76rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  cursor: pointer;
  min-width: 0;
  transition: background 140ms ease, border-color 140ms ease;
}
.t-mini-sw span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.t-mini-sw.on {
  background: var(--solar-bg);
  border-color: var(--solar-border);
  color: var(--ink);
}
.t-mini-sw:disabled { opacity: 0.45; cursor: not-allowed; }

/* ==========================================================================
   4. ORIGAMI MOBILE HOME CARDS, FAVORITES, ROOMS & SHEETS
   ========================================================================== */
.org-hero {
  border-radius: 22px;
  background: var(--hero-weather-bg);
  box-shadow: var(--card-shadow);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  position: relative;
  overflow: hidden;
}
.org-hero-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.org-hero-temp {
  font-size: 2.35rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1;
  color: var(--ink);
}
.org-fc-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--line);
}
.org-fc-slot {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  font-size: 0.72rem;
  color: var(--ink-muted);
}

.org-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 2px 0;
}
.org-sec-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--ink);
}
.org-link-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ink-muted);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 6px;
}

.org-fav-rail {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.org-fav-tile {
  appearance: none;
  border: 0;
  background: var(--surface-card);
  box-shadow: var(--card-shadow);
  border-radius: 18px;
  padding: 10px 12px;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition: transform 140ms var(--ease-out), background 160ms ease;
}
.org-fav-tile:active { transform: scale(0.97); }
.org-fav-tile.on { background: color-mix(in srgb, var(--accent) 16%, var(--surface-card)); }
.org-fav-tile.solar-on { background: color-mix(in srgb, var(--solar) 18%, var(--surface-card)); }
.org-fav-tile:disabled { opacity: 0.45; cursor: not-allowed; }
.org-tile-icon {
  width: 42px;
  height: 42px;
  border-radius: 14px;
  background: var(--surface-soft);
  box-shadow: var(--chip-shadow);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-muted);
  flex-shrink: 0;
}
.org-fav-tile.on .org-tile-icon { background: var(--accent-bg); color: var(--accent); }
.org-fav-tile.solar-on .org-tile-icon { background: var(--solar-bg); color: var(--solar); }
.org-tile-name {
  font-size: 0.86rem;
  font-weight: 700;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.org-tile-sub {
  font-size: 0.74rem;
  color: var(--ink-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.org-rooms-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.org-room-card {
  appearance: none;
  border: 0;
  background: var(--surface-card);
  box-shadow: var(--card-shadow);
  border-radius: 20px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  min-height: 118px;
  text-align: left;
  cursor: pointer;
  font: inherit;
  min-width: 0;
  transition: transform 140ms var(--ease-out);
}
.org-room-card:active { transform: scale(0.975); }
.org-room-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}
.org-room-title {
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--ink);
  margin: 0;
}
.org-room-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.76rem;
  color: var(--ink-muted);
  margin-top: 3px;
}
.org-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

/* --- Origami Bottom Sheet Popup --- */
.sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: var(--scrim);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  display: none;
  align-items: flex-end;
  justify-content: center;
}
.sheet-backdrop.open { display: flex; }
.sheet-panel {
  width: 100%;
  max-width: 560px;
  max-height: 88vh;
  overflow-y: auto;
  background: var(--sheet-bg);
  color: var(--ink);
  border-radius: 26px 26px 0 0;
  padding: 12px 18px max(24px, env(safe-area-inset-bottom));
  box-shadow: 0 -10px 36px rgba(0, 0, 0, 0.42);
  display: flex;
  flex-direction: column;
  gap: 14px;
  animation: sheetSlideUp 220ms var(--ease-out);
}
@media (min-width: 720px) {
  .sheet-backdrop { align-items: center; padding: 24px; }
  .sheet-panel { border-radius: 24px; max-width: 620px; padding: 20px 24px 24px; }
}
@keyframes sheetSlideUp {
  from { opacity: 0; transform: translateY(28px); }
  to { opacity: 1; transform: translateY(0); }
}
.sheet-handle {
  width: 40px;
  height: 4px;
  border-radius: 999px;
  background: var(--line-strong);
  margin: 0 auto 2px;
}
.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.sheet-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--ink);
}
.sheet-inner-card {
  background: var(--surface-card);
  border: 1px solid var(--line);
  box-shadow: var(--card-shadow);
  border-radius: 20px;
  padding: 15px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.app-root[data-ui-mode="origami"] .sheet-inner-card { border-width: 0; }

/* ==========================================================================
   5. PRESERVED WIDGETS ADAPTED CLEANLY TO TOKENS
   ========================================================================== */
.chip-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.sa-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.73rem;
  font-weight: 600;
  max-width: 100%;
  white-space: normal;
  word-break: break-word;
}
.sa-badge.ok { background: var(--money-bg); color: var(--money); border: 1px solid var(--money-border); }
.sa-badge.warn { background: var(--warn-bg); color: var(--warn); border: 1px solid var(--warn-border); }
.sa-badge.bad { background: var(--bad-bg); color: var(--bad); border: 1px solid var(--bad-border); }
.sa-badge.info { background: var(--accent-bg); color: var(--accent); border: 1px solid var(--accent-border); }
.sa-badge.muted { background: var(--surface-soft); color: var(--ink-muted); border: 1px solid var(--line); }

.kpi-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
  gap: 12px;
}
.kpi-box { display: flex; flex-direction: column; gap: 3px; }
.kpi-val {
  font-size: clamp(1.35rem, 2vw, 1.9rem);
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--ink);
  line-height: 1.15;
}
.kpi-label { font-size: 0.78rem; color: var(--ink-muted); }

.switch-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 10px;
}
.app-root[data-ui-mode="origami"] .switch-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }

.tile-btn {
  appearance: none;
  text-align: left;
  border: 1px solid var(--line);
  background: var(--surface-soft);
  border-radius: 16px;
  padding: 14px 15px;
  color: var(--ink);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  min-height: 92px;
  font: inherit;
  min-width: 0;
  transition: background 150ms ease, border-color 150ms ease, transform 120ms ease;
}
.tile-btn:hover { background: var(--surface-soft-hover); border-color: var(--line-strong); }
.tile-btn:active { transform: scale(0.98); }
.tile-btn.on { background: var(--accent-bg); border-color: var(--accent-border); }
.tile-btn.over1h { background: var(--warn-bg); border-color: var(--warn-border); }
.tile-btn.unavail { opacity: 0.45; cursor: not-allowed; }
.tile-top { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 6px; }
.tile-name { font-size: 0.94rem; font-weight: 600; color: var(--ink); line-height: 1.25; }
.tile-state { font-size: 0.78rem; color: var(--ink-muted); }
.tile-btn.on .tile-state { color: var(--accent); font-weight: 600; }

.quick-switch-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 820px) { .quick-switch-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.quick-tile {
  appearance: none;
  text-align: left;
  border: 1px solid var(--line);
  background: var(--surface-soft);
  border-radius: 14px;
  padding: 11px 12px;
  color: var(--ink);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font: inherit;
  min-width: 0;
}
.quick-tile.on { background: var(--accent-bg); border-color: var(--accent-border); }
.quick-tile.over1h { background: var(--warn-bg); border-color: var(--warn-border); }
.quick-tile-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.quick-tile-name { font-size: 0.86rem; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.quick-tile-sub { font-size: 0.74rem; color: var(--ink-muted); }

.btn-row { display: flex; flex-wrap: wrap; gap: 8px; }
.btn {
  appearance: none;
  border: 1px solid var(--line);
  background: var(--surface-soft);
  color: var(--ink);
  font: inherit;
  font-size: 0.84rem;
  font-weight: 600;
  padding: 9px 14px;
  border-radius: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  text-decoration: none;
  transition: background 140ms ease, border-color 140ms ease, transform 120ms ease;
}
.btn:hover { background: var(--surface-soft-hover); border-color: var(--line-strong); }
.btn:active { transform: scale(0.975); }
.btn.primary { background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent); }
.btn.danger { background: var(--bad-bg); border-color: var(--bad-border); color: var(--bad); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }

.seg-group { display: flex; flex-wrap: wrap; gap: 6px; }
.seg-btn {
  appearance: none;
  border: 1px solid var(--line);
  background: var(--surface-soft);
  color: var(--ink-2);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 7px 11px;
  border-radius: 11px;
  cursor: pointer;
  transition: background 140ms ease, border-color 140ms ease, color 140ms ease;
}
.seg-btn:hover { background: var(--surface-soft-hover); border-color: var(--line-strong); }
.seg-btn.active { background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent); }
.seg-btn.warn-active { background: var(--warn-bg); border-color: var(--warn-border); color: var(--warn); }
.seg-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.dev-section-label { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-dim); margin-bottom: 6px; }

.control-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 12px 14px;
  border-radius: var(--inner-radius);
  background: var(--surface-soft);
  border: 1px solid var(--line);
  min-width: 0;
}
.num-input, .clean-select {
  background: var(--surface-card-solid);
  border: 1px solid var(--line-strong);
  color: var(--ink);
  font: inherit;
  font-size: 0.88rem;
  padding: 7px 10px;
  border-radius: 10px;
  max-width: 100%;
}
.num-input { width: 88px; text-align: right; }

.frame-box {
  width: 100%;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid var(--line);
  background: #06080d;
  position: relative;
}
.map-img { width: 100%; max-height: 440px; display: block; object-fit: contain; background: #090c14; }
.opl-frame { width: 100%; height: min(70vh, 660px); border: 0; display: block; background: #0a0d14; }

.presence-grid { display: flex; flex-wrap: wrap; gap: 8px; }
.presence-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 11px;
  border-radius: 999px;
  font-size: 0.78rem;
  border: 1px solid var(--line);
  background: var(--surface-soft);
  color: var(--ink-2);
}

/* Charts, Flow, KPI & Tables */
.sg-subbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.sg-periods { display: inline-flex; align-items: center; gap: 4px; padding: 4px; border-radius: 12px; background: var(--surface-soft); border: 1px solid var(--line); flex-wrap: wrap; }
.sg-period-btn {
  appearance: none; border: 0; background: transparent; color: var(--ink-muted); font: inherit;
  font-size: 0.8rem; font-weight: 600; padding: 7px 12px; border-radius: 9px; cursor: pointer;
}
.sg-period-btn.active { background: var(--surface-card-solid); color: var(--ink); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22); }
.sg-flow-stage, .sg-chart-wrap, .lidar-stage {
  --ink: #f8fafc;
  --ink-2: #cbd5e1;
  --ink-muted: #94a3b8;
  --ink-dim: rgba(248, 250, 252, 0.56);
  --solar: #fbbf24;
  --money: #34d399;
  --sky: #7dd3fc;
  --purple: #c4b5fd;
}
.sg-flow-stage { border-radius: 16px; overflow: hidden; padding: 10px 8px 6px; border: 1px solid var(--line); background: #0b1120; color: #f8fafc; }
.sg-flow-svg { display: block; width: 100%; height: auto; }
.sg-edge-base { fill: none; stroke: rgba(148, 163, 184, 0.22); stroke-width: 4; stroke-linecap: round; }
.sg-edge-active { fill: none; stroke-linecap: round; opacity: 0.95; }
.sg-node-btn { cursor: pointer; }
.sg-node-fill { fill: rgba(15, 23, 42, 0.86); }
.sg-node-ring { fill: none; stroke-width: 2.3; }
.sg-node-label { fill: rgba(248, 250, 252, 0.8); font-size: 12px; font-weight: 500; text-anchor: middle; }
.sg-chip-text { font-size: 12px; font-weight: 700; text-anchor: middle; dominant-baseline: middle; }
.sg-pill-text { font-size: 10px; font-weight: 700; text-anchor: middle; dominant-baseline: middle; }

.sg-tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
@media (max-width: 520px) { .sg-tiles { grid-template-columns: 1fr; } }
.sg-tile { display: flex; align-items: center; gap: 11px; padding: 12px 13px; border-radius: var(--inner-radius); background: var(--surface-soft); border: 1px solid var(--line); min-width: 0; }
.sg-tile-ico { width: 34px; height: 34px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.sg-tile-label { font-size: 0.76rem; color: var(--ink-dim); font-weight: 500; }
.sg-tile-val { font-size: 1rem; font-weight: 700; color: var(--ink); margin-top: 2px; }

.sg-eq-strip { display: flex; flex-wrap: wrap; align-items: stretch; gap: 8px; }
.sg-eq-box { flex: 1 1 110px; min-width: 105px; padding: 12px; border-radius: var(--inner-radius); background: var(--surface-soft); border: 1px solid var(--line); display: flex; flex-direction: column; gap: 4px; }
.sg-eq-op { display: flex; align-items: center; justify-content: center; font-size: 1rem; font-weight: 700; color: var(--ink-dim); padding: 0 2px; }
.sg-payback-banner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 15px 16px; border-radius: 16px; border: 1px solid var(--money-border); background: var(--money-bg); }
.sg-payback-banner.deficit { border-color: var(--warn-border); background: var(--warn-bg); }

.sg-chart-wrap { position: relative; padding: 12px 10px 10px; border-radius: var(--inner-radius); background: #0b1120; border: 1px solid var(--line); color: #f8fafc; }
.sg-chart-svg { display: block; width: 100%; height: auto; min-height: 180px; }
.sg-axis { fill: rgba(248, 250, 252, 0.56); font-size: 11px; font-weight: 500; }
.sg-gridline { stroke: rgba(148, 163, 184, 0.16); stroke-width: 1; }
.sg-legend { display: flex; flex-wrap: wrap; gap: 8px 14px; margin-top: 8px; }
.sg-legend-item { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: rgba(248, 250, 252, 0.8); font-weight: 500; }
.sg-tip { position: absolute; z-index: 5; pointer-events: none; padding: 8px 11px; border-radius: 10px; background: rgba(12, 16, 26, 0.96); border: 1px solid rgba(255, 255, 255, 0.2); font-size: 0.78rem; color: #f8fafc; }
.sg-tip.hidden { display: none; }
.sg-meter-inline { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

.sa-kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
@media (max-width: 1100px) { .sa-kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 640px) { .sa-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } }
.app-root[data-ui-mode="origami"] .sa-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
.sa-kpi-card { padding: 14px; border-radius: var(--inner-radius); background: var(--surface-soft); border: 1px solid var(--line); display: flex; flex-direction: column; gap: 4px; }
.sa-sim-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 10px; }
.sa-table-wrap { overflow-x: auto; border-radius: 12px; border: 1px solid var(--line); max-width: 100%; }
.sa-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
.sa-table th { text-align: left; padding: 9px 10px; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-dim); background: var(--surface-soft); border-bottom: 1px solid var(--line); }
.sa-table td { padding: 8px 10px; border-bottom: 1px solid var(--line); color: var(--ink-2); white-space: nowrap; }
.sa-table tr.active-row td { background: var(--accent-bg); font-weight: 600; color: var(--ink); }
.sa-insight { padding: 12px 14px; border-radius: 13px; background: var(--accent-bg); border: 1px solid var(--accent-border); font-size: 0.84rem; line-height: 1.48; color: var(--ink-2); }
.sa-eco-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; }
@media (max-width: 1100px) { .sa-eco-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 560px) { .sa-eco-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } }
.app-root[data-ui-mode="origami"] .sa-eco-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
.app-root[data-ui-mode="origami"] [data-dreame-hist-select] { max-width: 100% !important; width: 100%; }

.lidar-stage { position: relative; border-radius: 16px; overflow: hidden; border: 1px solid rgba(56, 189, 248, 0.22); background: radial-gradient(circle at 50% 50%, #0f172a, #050810); }
.lidar-canvas { display: block; width: 100%; height: 390px; cursor: crosshair; touch-action: manipulation; }
@media (max-width: 760px) { .lidar-canvas { height: 290px; } }
.lidar-hud-top { position: absolute; top: 10px; left: 10px; right: 10px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; pointer-events: none; }
.lidar-hud-pill { padding: 4px 10px; border-radius: 999px; background: rgba(6, 10, 20, 0.84); border: 1px solid rgba(56, 189, 248, 0.28); color: #e0f2fe; font-size: 0.72rem; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.toast-pill {
  position: fixed; right: 18px; bottom: 20px; z-index: 120; max-width: min(92vw, 380px);
  display: inline-flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 14px;
  background: var(--sheet-bg); border: 1px solid var(--line-strong); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42);
  color: var(--ink); font-size: 0.84rem; font-weight: 500;
  opacity: 0; visibility: hidden; transform: translateY(6px);
  transition: opacity 150ms var(--ease-out), transform 150ms var(--ease-out), visibility 150ms;
}
.app-root[data-ui-mode="origami"] .toast-pill { bottom: 80px; right: 50%; transform: translate(50%, 6px); }
.toast-pill.open { opacity: 1; visibility: visible; transform: translateY(0); }
.app-root[data-ui-mode="origami"] .toast-pill.open { transform: translate(50%, 0); }
.toast-pill.ok { border-color: var(--money-border); color: var(--money); }
.toast-pill.bad { border-color: var(--bad-border); color: var(--bad); }
.toast-close { appearance: none; border: 0; background: transparent; color: var(--ink-muted); cursor: pointer; font: inherit; font-size: 1rem; padding: 0 3px; }

.dpad { display: grid; grid-template-columns: repeat(3, 52px); gap: 8px; justify-content: start; }
.spacer { visibility: hidden; }
.progress-wrap { display: flex; flex-direction: column; gap: 6px; }
.progress-head { display: flex; justify-content: space-between; font-size: 0.82rem; color: var(--ink-2); }
.progress-bar { height: 7px; border-radius: 999px; background: var(--surface-soft); overflow: hidden; }
.progress-fill { height: 100%; border-radius: 999px; background: var(--accent); }

@media (prefers-reduced-motion: reduce) {
  .tab-panel.active.tab-entered, .sheet-panel { animation: none; }
  *, *::before, *::after { transition-duration: 0.01ms !important; }
}
`;
function niceChartScale(rawMax, tickCount = 4) {
  const safeMax = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 10;
  const roughStep = (safeMax * 1.08) / tickCount;
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;
  const axisMax = Math.max(step * tickCount, safeMax);
  const ticks = [];
  for (let i = 0; i <= tickCount; i++) {
    ticks.push(+(step * i).toFixed(6));
  }
  return { axisMax: step * tickCount >= axisMax ? step * tickCount : axisMax, step, ticks };
}

function fmtAxisTick(val) {
  if (val === 0) return "0";
  const abs = Math.abs(val);
  if (abs >= 1000) {
    const k = val / 1000;
    return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
  }
  if (abs >= 10) return Math.round(val).toString();
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtSpeed(kibStr) {
  const kib = parseFloat(kibStr);
  if (!Number.isFinite(kib)) return "0 KB/s";
  if (kib >= 1024) return `${(kib / 1024).toFixed(2)} MB/s`;
  return `${kib.toFixed(0)} KB/s`;
}

function fmtUptime(secsRaw) {
  const s = parseInt(secsRaw, 10);
  if (!Number.isFinite(s) || s <= 0) return "--";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  return `${h}h ${m}m`;
}

function fmtDurationMins(mins) {
  const mTot = Math.max(0, Math.floor(mins || 0));
  const h = Math.floor(mTot / 60);
  const m = mTot % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function switchIconSvg(kind, active) {
  const stroke = active ? "#60a5fa" : "rgba(255,255,255,0.48)";
  if (kind === "fan") {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12c0-3 2.5-5.5 5-4.5s2.5 4-1 5c2.5 1 2 4.5-.5 5.5s-4-1-3.5-3.5c-1 2.5-4.5 2-5.5-.5s1-4 3.5-3.5c-2.5-1-2-4.5.5-5.5s4 1 3.5 3.5"/><circle cx="12" cy="12" r="1.5"/></svg>`;
  }
  if (kind === "vacuum") {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2"/><path d="M12 4v2M17.6 17.6l-1.4-1.4M6.4 17.6l1.4-1.4"/></svg>`;
  }
  if (kind === "solar") {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
  }
  if (kind === "power") {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg>`;
  }
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`;
}
const NETWORK_META = {
  ps5Tracker: "device_tracker.playstation5",
  fc27Readiness: "sensor.fc27_gaming_readiness",
  fc27Loss: "sensor.fc27_packet_loss",
  fc27Ping: "sensor.fc27_ping_latency",
  fc27Jitter: "sensor.fc27_jitter",
  fc27HighLoss: "binary_sensor.fc27_high_packet_loss",
  totalClients: "sensor.living_room_tp_link_router_total_clients",
  mainClients: "sensor.living_room_tp_link_router_total_main_wifi_clients",
  iotClients: "sensor.living_room_tp_link_router_total_iot_clients",
  wiredClients: "sensor.living_room_tp_link_router_total_wired_clients",
  guestClients: "sensor.living_room_tp_link_router_total_guest_wifi_clients",
  wanIp: "sensor.living_room_tp_link_router_wan_ipv4_address",
  lanIp: "sensor.living_room_tp_link_router_lan_ipv4_address",
  wanUptime: "sensor.living_room_tp_link_router_wan_uptime",
  dlSpeed: "sensor.living_room_archer_c64_ac1200_mu_mimo_wi_fi_router_download_speed",
  ulSpeed: "sensor.living_room_archer_c64_ac1200_mu_mimo_wi_fi_router_upload_speed",
  dataRx: "sensor.living_room_archer_c64_ac1200_mu_mimo_wi_fi_router_data_received",
  dataTx: "sensor.living_room_archer_c64_ac1200_mu_mimo_wi_fi_router_data_sent",
  rebootBtn: "button.living_room_tp_link_router_reboot",
  switches: [
    { entity: "switch.living_room_tp_link_router_wifi_2_4g", label: "Main Wi-Fi 2.4G", band: "2.4 GHz" },
    { entity: "switch.living_room_tp_link_router_wifi_5g", label: "Main Wi-Fi 5G", band: "5 GHz" },
    { entity: "switch.living_room_tp_link_router_iot_wifi_2_4g", label: "IoT Wi-Fi 2.4G", band: "2.4 GHz" },
    { entity: "switch.living_room_tp_link_router_iot_wifi_5g", label: "IoT Wi-Fi 5G", band: "5 GHz" },
    { entity: "switch.living_room_tp_link_router_guest_wifi_2_4g", label: "Guest 2.4G", band: "Guest" },
    { entity: "switch.living_room_tp_link_router_guest_wifi_5g", label: "Guest 5G", band: "Guest" },
    { entity: "switch.living_room_tp_link_router_router_data_fetching", label: "Router Metrics Polling", band: "Sync" },
  ],
};

const SYSTEM_META = {
  nordBatt: "sensor.nord_battery_level",
  nordBattState: "sensor.nord_battery_state",
  nordBattTemp: "sensor.nord_battery_temperature",
  nordCpu: "sensor.nord_cpu_usage",
  nordCpuTemp: "sensor.nord_cpu_temperature",
  nordGpu: "sensor.nord_gpu_usage",
  nordGpuTemp: "sensor.nord_gpu_temperature",
  nordStoragePct: "sensor.nord_storage_used_percent",
  nordStorageFree: "sensor.nord_storage_free_gb",
  nordRamPct: "sensor.nord_ram_used_percent",
  backupState: "sensor.backup_backup_manager_state",
  backupLastOk: "sensor.backup_last_successful_automatic_backup",
  backupSizeMb: "sensor.backup_last_successful_automatic_backup_size",
  backupNext: "sensor.backup_next_scheduled_automatic_backup",
};

const DZIRE_OBD_META = {
  connected: "binary_sensor.dzire_obd_connected",
  status: "sensor.dzire_status",
  odometer: "sensor.dzire_odometer",
  todayKm: "sensor.dzire_today_distance",
  monthKm: "sensor.dzire_month_distance",
  lastTripKm: "sensor.dzire_last_trip_distance",
  battery: "sensor.dzire_battery_voltage",
  rpm: "sensor.dzire_engine_rpm",
  speed: "sensor.dzire_speed",
  coolant: "sensor.dzire_coolant_temperature",
  load: "sensor.dzire_engine_load",
  throttle: "sensor.dzire_throttle_position",
  intakeAir: "sensor.dzire_intake_air_temperature",
  runtime: "sensor.dzire_engine_runtime",
  dtcCount: "sensor.dzire_dtc_count",
  fuel: "sensor.dzire_fuel_level",
};

const CCTV_META = {
  camera: "camera.front_gate_cctv",
  status: "sensor.cctv_vision_status",
  humansToday: "sensor.cctv_humans_today",
  animalsToday: "sensor.cctv_animals_today",
  humansNow: "sensor.cctv_humans_now",
  animalsNow: "sensor.cctv_animals_now",
  rainScore: "sensor.cctv_rain_score",
  rainDetected: "binary_sensor.cctv_rain_detected",
  loitering: "binary_sensor.cctv_loitering_alert",
};

const EXTRA_OBSERVED_ENTITIES = [
  ...Object.values(NETWORK_META).filter((v) => typeof v === "string"),
  ...NETWORK_META.switches.map((s) => s.entity),
  ...Object.values(SYSTEM_META),
  ...Object.values(DZIRE_OBD_META),
  ...Object.values(CCTV_META),
  "camera.127_0_0_1",
];

function uiIcon(name, size = 18) {
  const paths = {
    home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    solar: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    fan: '<path d="M12 12c0-3 2.5-5.5 5-4.5s2.5 4-1 5c2.5 1 2 4.5-.5 5.5s-4-1-3.5-3.5c-1 2.5-4.5 2-5.5-.5s1-4 3.5-3.5c-2.5-1-2-4.5.5-5.5s4 1 3.5 3.5"/><circle cx="12" cy="12" r="1.4"/>',
    bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
    power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
    vacuum: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2"/><path d="M12 4v2M17.6 17.6l-1.4-1.4M6.4 17.6l1.4-1.4"/>',
    router: '<rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 14v-3M17 14v-3M14.5 8.5a4 4 0 0 1 5 0M4.5 8.5a4 4 0 0 1 5 0M7 17h.01M11 17h.01"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
    gamepad: '<line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><line x1="15" y1="13" x2="15.01" y2="13"/><line x1="18" y1="11" x2="18.01" y2="11"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.618 5.2A3 3 0 0 0 5.063 17a3 3 0 0 0 2.546-1.41l.657-1.05A2 2 0 0 1 9.96 13.5h4.08a2 2 0 0 1 1.694 1.04l.657 1.05A3 3 0 0 0 18.937 17a3 3 0 0 0 2.98-3.21l-.618-5.2A4 4 0 0 0 17.32 5Z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
    bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
    sofa: '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 11v5a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-4 0Z"/><path d="M4 18v2M20 18v2"/>',
    smartphone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
    server: '<rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><line x1="6" y1="6.5" x2="6.01" y2="6.5"/><line x1="6" y1="17.5" x2="6.01" y2="17.5"/>',
    car: '<path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M9 17h6M5 12h14"/>',
    cctv: '<path d="M2 10l12-5 4 8-12 5-4-8z"/><path d="M18 9l4 2-2 4-3-1"/><path d="M6 16v4h5"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    more: '<circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/><circle cx="5" cy="12" r="1.2"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4"/>',
    pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
    dock: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 17h6"/>',
    locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    chevron: '<polyline points="9 18 15 12 9 6"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  };
  const body = paths[name] || paths.grid;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function buildSparklineSvg(values, strokeColor, fillOpacity = 0.2, idPrefix = "spk") {
  const nums = (values || []).map((v) => Number(v)).filter((v) => Number.isFinite(v));
  const pts = nums.length >= 2 ? nums : [0, 0, 0, 0, 0, 0];
  const w = 240;
  const h = 56;
  const padT = 6;
  const padB = 4;
  const minV = Math.min(...pts);
  const maxV = Math.max(...pts);
  const span = Math.max(1e-6, maxV - minV);
  const coords = pts.map((v, i) => {
    const x = (i / Math.max(1, pts.length - 1)) * w;
    const y = maxV === minV ? h - 10 : padT + (1 - (v - minV) / span) * (h - padT - padB);
    return [x, y];
  });
  const dLine = coords.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const dArea = `${dLine} L${w},${h} L0,${h} Z`;
  const gradId = `${idPrefix}_${Math.abs(strokeColor.split("").reduce((a, c) => a + c.charCodeAt(0), 0))}`;
  return `
    <svg viewBox="0 0 ${w} ${h}" style="display:block;width:100%;height:54px;overflow:visible;" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${strokeColor}" stop-opacity="${fillOpacity}"/>
          <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="${dArea}" fill="url(#${gradId})"/>
      <path d="${dLine}" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}
class GeminiSmartHome extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this._panel = null;
    this._activeTab = "home";
    this._activeSheet = null;
    this._scrcpyLoaded = false;
    this._showOplFrame = false;
    this._solarSubTab = "overview";
    this._solarSummaryPeriod = "day";
    this._solarHistoryCache = null;
    this._solarFetching = false;
    this._futureSim = {
      acCount: 2,
      acKw: 1.1,
      acDayHrs: 2.0,
      acNightHrs: 8.0,
      acMonthsYr: 8,
    };
    this._lastSig = {};
    this._dreameViewMode = "lidar3d";
    this._dreameLaserSweep = true;
    this._dreameSelectedRooms = new Set();
    this._dreameMapCache = null;
    this._dreameMapFetching = false;
    this._dreameProbePos = null;
    this._dreame3d = { yawDeg: -38, pitchDeg: 46, zoom: 1.05 };
    this._dreameHistoryIdx = null;
    this._dreameHistoryCache = {};
    this._dreameHistoryFetching = false;
    this._dreameBodyClearance = 3.0;
    this._pendingConfirmEid = null;
    this._pendingConfirmTimer = null;
    this._toastTimer = null;
    this._built = false;

    try {
      this._uiModePref = localStorage.getItem("hd_ui_mode") || "auto";
      this._themeMode = localStorage.getItem("hd_theme_mode") || "dark";
    } catch {
      this._uiModePref = "auto";
      this._themeMode = "dark";
    }
    if (!["auto", "tunet", "origami"].includes(this._uiModePref)) this._uiModePref = "auto";
    if (!["dark", "light"].includes(this._themeMode)) this._themeMode = "dark";
    this._lastComputedMode = null;
  }

  _viewportWidth() {
    const w = this.getBoundingClientRect?.().width || window.innerWidth || 1280;
    return w > 0 ? w : 1280;
  }

  _effectiveMode() {
    if (this._uiModePref === "tunet" || this._uiModePref === "origami") return this._uiModePref;
    return this._viewportWidth() < 900 ? "origami" : "tunet";
  }

  _applyVisualAttributes() {
    const rootEl = this.shadowRoot?.getElementById("appRoot");
    if (!rootEl) return false;
    const mode = this._effectiveMode();
    rootEl.setAttribute("data-ui-mode", mode);
    rootEl.setAttribute("data-theme", this._themeMode);
    const changed = this._lastComputedMode !== null && this._lastComputedMode !== mode;
    this._lastComputedMode = mode;

    const modeBadge = this.shadowRoot.getElementById("uiModeLabel");
    if (modeBadge) {
      modeBadge.textContent = this._uiModePref === "auto" ? `Auto · ${mode === "tunet" ? "Tunet" : "Origami"}` : mode === "tunet" ? "Tunet" : "Origami";
    }
    const themeBtn = this.shadowRoot.getElementById("themeToggleBtn");
    if (themeBtn) {
      themeBtn.innerHTML = uiIcon(this._themeMode === "dark" ? "solar" : "moon", 16);
      themeBtn.title = this._themeMode === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme";
    }
    return changed;
  }

  set hass(hass) {
    this._hass = hass;
    if (this._built) this._update();
  }

  set narrow(narrow) {
    this._narrow = narrow;
    if (this._built) {
      const changed = this._applyVisualAttributes();
      if (changed) {
        this._lastSig[this._activeTab] = "";
        this._update();
      }
    }
  }

  set panel(panel) {
    this._panel = panel;
  }

  connectedCallback() {
    if (!this._built) {
      this._buildShell();
      this._built = true;
    }
    this._clockTimer = setInterval(() => this._updateClock(), 15000);
    if (typeof ResizeObserver !== "undefined") {
      this._ro = new ResizeObserver(() => {
        if (!this._built) return;
        const changed = this._applyVisualAttributes();
        if (changed) {
          this._lastSig[this._activeTab] = "";
          this._update();
        }
      });
      this._ro.observe(this);
    }
    this._onWinResize = () => {
      if (!this._built) return;
      const changed = this._applyVisualAttributes();
      if (changed) {
        this._lastSig[this._activeTab] = "";
        this._update();
      }
    };
    this._onWinOnline = () => {
      if (!this._built) return;
      this._ensureSolarData(true);
      this._lastSig[this._activeTab] = "";
      this._update();
    };
    window.addEventListener("resize", this._onWinResize, { passive: true });
    window.addEventListener("online", this._onWinOnline, { passive: true });
    this._applyVisualAttributes();
    if (this._hass) this._update();
  }

  disconnectedCallback() {
    clearInterval(this._clockTimer);
    if (this._ro) {
      this._ro.disconnect();
      this._ro = null;
    }
    if (this._onWinResize) {
      window.removeEventListener("resize", this._onWinResize);
      this._onWinResize = null;
    }
    if (this._onWinOnline) {
      window.removeEventListener("online", this._onWinOnline);
      this._onWinOnline = null;
    }
  }

  _hostIp() {
    return window.location.hostname || "homeassistant.local";
  }

  _isOwnerUser() {
    const u = this._hass?.user;
    const cfgOwner = this._config?.owner_user_id || OWNER_USER_ID;
    return Boolean(u && u.is_owner === true && (!cfgOwner || u.id === cfgOwner));
  }

  async _getOwnerScrcpyUrl(bust = false) {
    if (!this._isOwnerUser()) return "";
    let tok = this._hass?.auth?.data?.access_token || "";
    if (this._hass?.auth?.expired && typeof this._hass.auth.refreshAccessToken === "function") {
      try {
        await this._hass.auth.refreshAccessToken();
        tok = this._hass?.auth?.data?.access_token || tok;
      } catch {}
    }
    const base = `http://${this._hostIp()}:8128/`;
    const params = new URLSearchParams();
    if (tok) params.set("ha_token", tok);
    if (bust) params.set("t", String(Date.now()));
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }

  async _loadScrcpyFrame(bust = false) {
    const host = this.shadowRoot?.getElementById("scrcpyFrameHost");
    if (!host) return;
    if (!this._isOwnerUser()) {
      host.innerHTML = `<div style="padding:36px;text-align:center;color:var(--bad);">Remote phone access is restricted to the owner account (My Smart Home).</div>`;
      this._scrcpyLoaded = false;
      return;
    }
    const url = await this._getOwnerScrcpyUrl(bust);
    host.innerHTML = `<iframe id="scrcpyIframe" class="opl-frame" src="${esc(url)}" allow="clipboard-read; clipboard-write; fullscreen"></iframe>`;
    this._scrcpyLoaded = true;
  }

  _syncOwnerAccess() {
    const root = this.shadowRoot;
    if (!root) return;
    const allow = this._isOwnerUser();
    const phoneBtn = root.querySelector('.nav-btn[data-tab="phone"]');
    if (phoneBtn) phoneBtn.style.display = allow ? "" : "none";
    const hostChip = root.getElementById("hostHeaderChip");
    if (hostChip) {
      hostChip.style.cursor = "pointer";
      hostChip.title = allow ? "Open Server Phone Remote Screen (Owner Only)" : "Host Server & Backups";
    }
    if (!allow) {
      const host = root.getElementById("scrcpyFrameHost");
      if (host && host.innerHTML) host.innerHTML = "";
      this._scrcpyLoaded = false;
      if (this._activeTab === "phone") this._switchTab("home");
    }
  }

  _st(entityId) {
    return this._hass?.states?.[entityId];
  }

  _val(entityId, fallback = "--") {
    const s = this._st(entityId);
    if (!s || s.state === "unavailable" || s.state === "unknown") return fallback;
    return s.state;
  }

  _num(entityId, fallback = 0) {
    const v = parseFloat(this._val(entityId, ""));
    return Number.isFinite(v) ? v : fallback;
  }

  _showToast(msg, kind = "ok") {
    const root = this.shadowRoot;
    const toast = root?.getElementById("actionToast");
    const txt = root?.getElementById("actionToastMsg");
    if (!toast || !txt) return;
    if (this._toastTimer) {
      clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
    txt.textContent = msg;
    toast.classList.remove("ok", "bad", "open");
    if (kind === "ok" || kind === "bad") toast.classList.add(kind);
    void toast.offsetWidth;
    toast.classList.add("open");
    this._toastTimer = setTimeout(() => {
      toast.classList.remove("open");
      this._toastTimer = null;
    }, kind === "bad" ? 4500 : 2400);
  }

  _hideToast() {
    if (this._toastTimer) {
      clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
    this.shadowRoot?.getElementById("actionToast")?.classList.remove("open");
  }

  async _call(domain, service, data) {
    if (!this._hass) return;
    const targetName =
      this._st(data?.entity_id)?.attributes?.friendly_name ||
      String(data?.entity_id || domain).split(".").pop().replace(/_/g, " ");
    try {
      await this._hass.callService(domain, service, data);
      this._showToast(`✓ ${targetName}: ${service.replace(/_/g, " ")}`, "ok");
    } catch (err) {
      const msg = err?.message || "Service call failed";
      this._showToast(`✗ ${targetName}: ${msg}`, "bad");
    }
  }

  _openMoreInfo(entityId) {
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        bubbles: true,
        composed: true,
        detail: { entityId },
      })
    );
  }

  _buildShell() {
    const root = this.shadowRoot;
    const desktopTabs = TAB_ITEMS;
    const mobTabs = TAB_ITEMS.filter((t) => !t.desktopOnly && !t.ownerOnly);

    root.innerHTML = `
      <style>${STYLES}</style>
      <div class="app-root" id="appRoot" data-ui-mode="tunet" data-theme="dark">
        <div class="shell">
          <!-- TUNET DESKTOP HEADER (Main.png look) -->
          <header class="tunet-header">
            <div class="tunet-top-row">
              <div style="display:flex;align-items:flex-start;gap:14px;">
                <button class="icon-btn" id="menuBtn" title="Toggle Home Assistant Sidebar" aria-label="Sidebar">${uiIcon("menu", 18)}</button>
                <div>
                  <h1 class="tunet-title">M A H A L A S A &nbsp; K R U P A</h1>
                  <div class="tunet-sub" id="tunetSubDate">BENGALURU · LOCAL SMART HOME</div>
                </div>
              </div>
              <div class="tunet-right-cluster">
                <div class="tunet-clock" id="clockText">--:--</div>
                <button class="mode-chip" id="modeCycleBtn" title="Cycle Layout: Auto / Tunet Desktop / Origami Mobile">${uiIcon("grid", 14)} <span id="uiModeLabel">Auto</span></button>
                <button class="icon-btn" id="themeToggleBtn" title="Toggle Light/Dark Theme" aria-label="Theme">${uiIcon("solar", 16)}</button>
              </div>
            </div>

            <div class="tunet-presence-row" id="tunetPresenceRow">
              <button class="tunet-presence-pill" data-jump-tab="network">
                <span class="tunet-presence-avatar">${uiIcon("router", 14)}<span class="tunet-presence-dot" style="background:var(--money);"></span></span>
                <span><strong>Archer C64</strong><br><span class="card-sub" id="pPillNet">--</span></span>
              </button>
              <button class="tunet-presence-pill" data-jump-tab="solar">
                <span class="tunet-presence-avatar" style="color:var(--solar);">${uiIcon("solar", 14)}<span class="tunet-presence-dot" id="pDotSolar" style="background:var(--ink-dim);"></span></span>
                <span><strong>Solar PV</strong><br><span class="card-sub" id="pPillSolar">--</span></span>
              </button>
              <button class="tunet-presence-pill" data-jump-tab="network">
                <span class="tunet-presence-avatar">${uiIcon("gamepad", 14)}<span class="tunet-presence-dot" id="pDotPs5" style="background:var(--ink-dim);"></span></span>
                <span><strong>PS5 FC27</strong><br><span class="card-sub" id="pPillPs5">--</span></span>
              </button>
              <button class="tunet-presence-pill" data-jump-tab="devices">
                <span class="tunet-presence-avatar">${uiIcon("bulb", 14)}<span class="tunet-presence-dot" id="pDotSw" style="background:var(--ink-dim);"></span></span>
                <span><strong>Bedroom</strong><br><span class="card-sub" id="pPillSw">--</span></span>
              </button>
              <button class="tunet-presence-pill" id="hostHeaderChip">
                <span class="tunet-presence-avatar">${uiIcon("server", 14)}<span class="tunet-presence-dot" style="background:var(--accent);"></span></span>
                <span><strong>Host</strong><br><span class="card-sub" id="hostHeaderText">--</span></span>
              </button>
            </div>

            <div class="tunet-nav-bar">
              <nav class="tunet-nav-pills" id="navPills">
                ${desktopTabs
                  .map(
                    (t) =>
                      `<button class="nav-btn ${t.id === this._activeTab ? "active" : ""}" data-tab="${t.id}" ${
                        t.ownerOnly ? 'style="display:none;"' : ""
                      }>${uiIcon(t.icon, 14)} ${esc(t.label)}</button>`
                  )
                  .join("")}
              </nav>
            </div>
          </header>

          <!-- ORIGAMI MOBILE HEADER (home-view.webp look) -->
          <header class="origami-header">
            <div style="min-width:0;">
              <div class="org-greet-ctx" id="orgGreetCtx">Bengaluru · My Smart Home</div>
              <h1 class="org-greet-title" id="orgGreetTitle">Good evening</h1>
            </div>
            <div class="org-header-actions">
              <button class="org-status-tile" data-open-sheet="bedroom" title="Quick Bedroom Status">
                <div class="org-tile-badge-ico">
                  ${uiIcon("bulb", 17)}
                  <span class="org-badge-count" id="orgSwCountBadge" style="display:none;">0</span>
                </div>
                <div style="min-width:0;">
                  <div style="font-size:0.78rem;font-weight:700;" id="orgHeaderChipTop">Bedroom</div>
                  <div class="card-sub" style="font-size:0.7rem;" id="orgHeaderChipSub">0 W</div>
                </div>
              </button>
              <button class="icon-btn" id="orgMenuBtn" title="Toggle Home Assistant Sidebar" aria-label="Menu">${uiIcon("menu", 17)}</button>
            </div>
          </header>

          <section class="tab-panel active" data-panel="home"></section>
          <section class="tab-panel" data-panel="solar"></section>
          <section class="tab-panel" data-panel="analysis"></section>
          <section class="tab-panel" data-panel="devices"></section>
          <section class="tab-panel" data-panel="network"></section>
          <section class="tab-panel" data-panel="phone"></section>
        </div>

        <!-- ORIGAMI FLOATING BOTTOM GLASS BAR -->
        <nav class="origami-bottom-nav" id="origamiNav" aria-label="Mobile Navigation">
          ${mobTabs
            .map(
              (t) =>
                `<button class="org-nav-item ${t.id === this._activeTab ? "active" : ""}" data-tab="${t.id}">
                  ${uiIcon(t.icon, 19)}
                  <span>${esc(t.mobLabel)}</span>
                  ${t.id === "devices" ? `<span class="org-nav-pip" id="orgNavDevPip" style="display:none;">0</span>` : ""}
                </button>`
            )
            .join("")}
          <button class="org-nav-item" data-open-sheet="more">
            ${uiIcon("more", 19)}
            <span>More</span>
          </button>
        </nav>

        <!-- ORIGAMI TACTILE BOTTOM SHEET POP-UP -->
        <div class="sheet-backdrop" id="sheetBackdrop">
          <div class="sheet-panel" id="sheetPanel" role="dialog" aria-modal="true"></div>
        </div>

        <div class="toast-pill" id="actionToast" role="status" aria-live="polite">
          <span id="actionToastMsg"></span>
          <button class="toast-close" id="actionToastClose" aria-label="Dismiss">&times;</button>
        </div>
      </div>
    `;

    const bindClick = (id, fn) => root.getElementById(id)?.addEventListener("click", fn);
    bindClick("actionToastClose", () => this._hideToast());
    bindClick("menuBtn", () => this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true })));
    bindClick("orgMenuBtn", () => this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true })));
    bindClick("themeToggleBtn", () => {
      this._themeMode = this._themeMode === "dark" ? "light" : "dark";
      try { localStorage.setItem("hd_theme_mode", this._themeMode); } catch {}
      this._applyVisualAttributes();
      this._lastSig[this._activeTab] = "";
      this._update();
    });
    bindClick("modeCycleBtn", () => {
      const order = ["auto", "tunet", "origami"];
      this._uiModePref = order[(order.indexOf(this._uiModePref) + 1) % order.length];
      try { localStorage.setItem("hd_ui_mode", this._uiModePref); } catch {}
      this._applyVisualAttributes();
      this._lastSig[this._activeTab] = "";
      this._update();
    });
    bindClick("hostHeaderChip", () => {
      if (this._isOwnerUser()) this._switchTab("phone");
      else this._openSheet("system");
    });

    root.getElementById("navPills")?.addEventListener("click", (ev) => {
      const btn = ev.target.closest(".nav-btn");
      if (btn) this._switchTab(btn.dataset.tab);
    });
    root.getElementById("origamiNav")?.addEventListener("click", (ev) => {
      const sheetBtn = ev.target.closest("[data-open-sheet]");
      if (sheetBtn) {
        this._openSheet(sheetBtn.dataset.openSheet);
        return;
      }
      const btn = ev.target.closest("[data-tab]");
      if (btn) this._switchTab(btn.dataset.tab);
    });
    root.querySelector(".origami-header")?.addEventListener("click", (ev) => {
      const sheetBtn = ev.target.closest("[data-open-sheet]");
      if (sheetBtn) this._openSheet(sheetBtn.dataset.openSheet);
    });
    root.getElementById("tunetPresenceRow")?.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-jump-tab]");
      if (btn) this._switchTab(btn.dataset.jumpTab);
    });
    root.getElementById("sheetBackdrop")?.addEventListener("click", (ev) => {
      if (ev.target.id === "sheetBackdrop") this._closeSheet();
    });

    this.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        this._hideToast();
        this._closeSheet();
        if (this._pendingConfirmEid) {
          this._pendingConfirmEid = null;
          clearTimeout(this._pendingConfirmTimer);
          this._lastSig[this._activeTab] = "";
          this._update();
        }
      }
    });

    this._applyVisualAttributes();
    this._updateClock();
  }

  _switchTab(tabId) {
    if (tabId === "phone" && !this._isOwnerUser()) tabId = "home";
    if (!TAB_ITEMS.some((t) => t.id === tabId)) tabId = "home";
    this._activeTab = tabId;
    const root = this.shadowRoot;
    root.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
    root.querySelectorAll(".org-nav-item").forEach((b) => {
      const targetTab = tabId === "analysis" ? "solar" : tabId;
      b.classList.toggle("active", b.dataset.tab === targetTab);
    });
    root.querySelectorAll(".tab-panel").forEach((p) => {
      const active = p.dataset.panel === tabId;
      p.classList.toggle("active", active);
      p.classList.remove("tab-entered");
      if (active) {
        void p.offsetWidth;
        p.classList.add("tab-entered");
      }
    });
    if (tabId === "phone" && !this._scrcpyLoaded) {
      this._renderPhone();
    } else {
      this._update();
    }
  }

  _updateClock() {
    const now = new Date();
    const tStr = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
    const dStr = now.toLocaleDateString("en-IN", { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
    const el = this.shadowRoot?.getElementById("clockText");
    if (el) el.textContent = tStr;
    this._clockDateLabel = dStr;
    const gt = this.shadowRoot?.getElementById("orgGreetTitle");
    if (gt) gt.textContent = this._greetingText();
  }

  _bindInteractive(container) {
    if (!container) return;

    container.querySelectorAll("[data-toggle-entity]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const eid = btn.dataset.toggleEntity;
        this._call(eid.split(".")[0], "toggle", { entity_id: eid });
      });
    });
    container.querySelectorAll("[data-more-info]").forEach((el) => {
      el.addEventListener("click", () => this._openMoreInfo(el.dataset.moreInfo));
    });
    container.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.hasAttribute("data-close-sheet")) this._closeSheet();
        this._switchTab(btn.dataset.jumpTab);
      });
    });
    container.querySelectorAll("[data-open-sheet]").forEach((btn) => {
      btn.addEventListener("click", () => this._openSheet(btn.dataset.openSheet));
    });
    container.querySelectorAll("[data-close-sheet]").forEach((btn) => {
      if (btn.hasAttribute("data-jump-tab")) return;
      btn.addEventListener("click", () => this._closeSheet());
    });
    container.querySelectorAll("[data-toggle-theme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._themeMode = this._themeMode === "dark" ? "light" : "dark";
        try { localStorage.setItem("hd_theme_mode", this._themeMode); } catch {}
        this._applyVisualAttributes();
        this._lastSig[this._activeTab] = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-cycle-ui-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const order = ["auto", "tunet", "origami"];
        this._uiModePref = order[(order.indexOf(this._uiModePref) + 1) % order.length];
        try { localStorage.setItem("hd_ui_mode", this._uiModePref); } catch {}
        this._applyVisualAttributes();
        this._lastSig[this._activeTab] = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-fan-slider]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const track = inp.closest(".slider-track");
        const fill = track?.querySelector(".slider-fill");
        if (fill) fill.style.width = `${inp.value}%`;
      });
      inp.addEventListener("change", () => {
        const pct = Number(inp.value);
        const eid = inp.dataset.fanSlider;
        if (!Number.isFinite(pct)) return;
        if (pct <= 0) this._call("fan", "turn_off", { entity_id: eid });
        else this._call("fan", "set_percentage", { entity_id: eid, percentage: pct });
      });
    });
    container.querySelectorAll("[data-fc27-check]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await fetch(`http://${this._hostIp()}:8125/check`, { method: "POST" });
          this._showToast("✓ FC27 PS5 probe check triggered", "ok");
        } catch (err) {
          this._showToast(`✗ FC27 probe failed: ${err?.message || "offline"}`, "bad");
        } finally {
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll("[data-dzire-check]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const resp = await fetch(`http://${this._hostIp()}:8132/check`, { method: "POST" });
          const data = await resp.json();
          const odoStr = data.odometer_km != null ? `${Number(data.odometer_km).toLocaleString("en-IN")} km` : "";
          this._showToast(
            data.connected ? `✓ Dzire synced${odoStr ? ` · ${odoStr}` : ""}` : `OBD2: ${data.last_error || data.status}`,
            data.connected ? "ok" : "bad"
          );
        } catch (err) {
          this._showToast(`✗ Dzire OBD2 unreachable: ${err?.message || "offline"}`, "bad");
        } finally {
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll("[data-dzire-cal-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._dzireCalOpen = !this._dzireCalOpen;
        this._lastSig.devices = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-dzire-cal-save]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const inp = container.querySelector("[data-dzire-cal-input]");
        const val = parseFloat(inp?.value || "");
        if (!Number.isFinite(val) || val < 0 || val > 999999) {
          this._showToast("Enter valid odometer reading in km", "bad");
          return;
        }
        btn.disabled = true;
        try {
          const resp = await fetch(`http://${this._hostIp()}:8132/calibrate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ odometer_km: val }),
          });
          const data = await resp.json();
          if (!resp.ok || data.error) throw new Error(data.error || "failed");
          this._dzireCalOpen = false;
          this._lastSig.devices = "";
          this._showToast(`✓ Odometer set to ${Number(data.odometer_km).toLocaleString("en-IN")} km`, "ok");
        } catch (err) {
          this._showToast(`✗ Failed to calibrate: ${err?.message || "error"}`, "bad");
        } finally {
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll("[data-cctv-overlay]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._cctvOverlay = !(this._cctvOverlay !== false);
        this._lastSig.home = "";
        this._lastSig.devices = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-cctv-pause]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._cctvPaused = !this._cctvPaused;
        this._lastSig.home = "";
        this._lastSig.devices = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-cctv-hd]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const url = `http://${this._hostIp()}:8133/snapshot.jpg?hd=1&ts=${Date.now()}`;
        window.open(url, "_blank", "noopener");
      });
    });
    container.querySelectorAll("[data-cctv-reset]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const resp = await fetch(`http://${this._hostIp()}:8133/reset-counts`, { method: "POST" });
          if (!resp.ok) throw new Error("reset failed");
          this._showToast("✓ Daily CCTV passthrough counts reset", "ok");
        } catch (err) {
          this._showToast(`✗ CCTV reset failed: ${err?.message || "offline"}`, "bad");
        } finally {
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll("[data-cctv-test-rain]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const resp = await fetch(`http://${this._hostIp()}:8133/test-rain-alexa`, { method: "POST" });
          const data = await resp.json();
          this._showToast(data.ok ? "✓ Rain alert announced on Alexa" : `✗ Alexa failed: ${data.message || "error"}`, data.ok ? "ok" : "bad");
        } catch (err) {
          this._showToast(`✗ CCTV unreachable: ${err?.message || "offline"}`, "bad");
        } finally {
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll("[data-cctv-test-loiter]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const resp = await fetch(`http://${this._hostIp()}:8133/test-loiter-notify`, { method: "POST" });
          const data = await resp.json();
          this._showToast(data.ok ? "✓ Mobile loiter notification sent (no Alexa)" : `✗ Notify failed: ${data.message || "error"}`, data.ok ? "ok" : "bad");
        } catch (err) {
          this._showToast(`✗ CCTV unreachable: ${err?.message || "offline"}`, "bad");
        } finally {
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll("[data-cctv-save-cfg]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const loitVal = Number(container.querySelector("[data-cctv-loiter-sec]")?.value || 45);
        const rainVal = Number(container.querySelector("[data-cctv-rain-sens]")?.value || 55);
        const alexaEn = Boolean(container.querySelector("[data-cctv-alexa-en]")?.checked);
        const loitEn = Boolean(container.querySelector("[data-cctv-loiter-en]")?.checked);
        btn.disabled = true;
        try {
          const resp = await fetch(`http://${this._hostIp()}:8133/config`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              loiter_seconds: loitVal,
              rain_sensitivity: rainVal,
              alexa_rain_enabled: alexaEn,
              loiter_notify_enabled: loitEn,
            }),
          });
          if (!resp.ok) throw new Error("save failed");
          this._showToast(`✓ CCTV rules saved (${loitVal}s loiter · ${rainVal}% rain)`, "ok");
        } catch (err) {
          this._showToast(`✗ Save failed: ${err?.message || "offline"}`, "bad");
        } finally {
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll("[data-cctv-shot-open]").forEach((el) => {
      el.addEventListener("click", (ev) => {
        if (ev.target?.closest?.("[data-cctv-del-shot]")) return;
        const fname = el.dataset.cctvShotOpen;
        if (fname) window.open(`http://${this._hostIp()}:8133/snapshots/${encodeURIComponent(fname)}`, "_blank", "noopener");
      });
    });
    container.querySelectorAll("[data-cctv-del-shot]").forEach((btn) => {
      btn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const fname = btn.dataset.cctvDelShot;
        if (!fname) return;
        btn.disabled = true;
        try {
          const resp = await fetch(`http://${this._hostIp()}:8133/delete-loiter-shot`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ file: fname }),
          });
          if (!resp.ok) throw new Error("delete failed");
          this._showToast("✓ Snapshot removed", "ok");
        } catch (err) {
          this._showToast(`✗ Failed: ${err?.message || "error"}`, "bad");
        } finally {
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll("[data-cctv-clear-shots]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const resp = await fetch(`http://${this._hostIp()}:8133/clear-loiter-shots`, { method: "POST" });
          if (!resp.ok) throw new Error("clear failed");
          this._showToast("✓ All saved snapshots cleared", "ok");
        } catch (err) {
          this._showToast(`✗ Clear failed: ${err?.message || "error"}`, "bad");
        } finally {
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll("[data-toggle-opl]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._showOplFrame = !this._showOplFrame;
        this._lastSig.network = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-select-entity]").forEach((sel) => {
      sel.addEventListener("change", () => {
        this._call("select", "select_option", { entity_id: sel.dataset.selectEntity, option: sel.value });
      });
    });
    container.querySelectorAll("[data-fan-pct]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._call("fan", "set_percentage", { entity_id: btn.dataset.entity, percentage: Number(btn.dataset.fanPct) });
      });
    });
    container.querySelectorAll("[data-fan-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._call("fan", "set_preset_mode", { entity_id: btn.dataset.entity, preset_mode: btn.dataset.fanMode });
      });
    });
    container.querySelectorAll("[data-light-level]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bri = Number(btn.dataset.lightLevel);
        if (bri <= 0) this._call("light", "turn_off", { entity_id: btn.dataset.entity });
        else this._call("light", "turn_on", { entity_id: btn.dataset.entity, brightness: bri });
      });
    });
    container.querySelectorAll("[data-select-option]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._call("select", "select_option", { entity_id: btn.dataset.entity, option: btn.dataset.selectOption });
      });
    });
    container.querySelectorAll("[data-vac-svc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._call("vacuum", btn.dataset.vacSvc, { entity_id: btn.dataset.entity });
      });
    });
    container.querySelectorAll("[data-vac-cmd]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._call("vacuum", "send_command", { entity_id: btn.dataset.entity, command: btn.dataset.vacCmd });
      });
    });
    container.querySelectorAll("[data-vac-suction]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._call("vacuum", "set_fan_speed", { entity_id: btn.dataset.entity, fan_speed: btn.dataset.vacSuction });
      });
    });
    container.querySelectorAll("[data-dreame-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._dreameViewMode = btn.dataset.dreameView;
        this._lastSig.devices = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-dreame-sweep]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._dreameLaserSweep = !this._dreameLaserSweep;
        this._lastSig.devices = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-dreame-refresh-map]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._call("dreame_vacuum", "vacuum_request_map", { entity_id: DREAME_F9_META.vacuum });
        this._ensureDreameMapData(true);
      });
    });
    container.querySelectorAll("[data-dreame-room]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rid = btn.dataset.dreameRoom;
        if (this._dreameSelectedRooms.has(rid)) this._dreameSelectedRooms.delete(rid);
        else this._dreameSelectedRooms.add(rid);
        this._lastSig.devices = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-dreame-clean-rooms]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const segs = [...this._dreameSelectedRooms].map(Number).filter(Number.isFinite);
        if (segs.length) this._call("dreame_vacuum", "vacuum_clean_segment", { entity_id: DREAME_F9_META.vacuum, segments: segs });
      });
    });
    container.querySelectorAll("[data-dreame-3d-act]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.dreame3dAct;
        const c = this._dreame3d;
        if (act === "yaw-left") c.yawDeg -= 25;
        else if (act === "yaw-right") c.yawDeg += 25;
        else if (act === "pitch-up") c.pitchDeg = Math.min(82, c.pitchDeg + 10);
        else if (act === "pitch-down") c.pitchDeg = Math.max(18, c.pitchDeg - 10);
        else if (act === "zoom-in") c.zoom = Math.min(2.6, +(c.zoom * 1.2).toFixed(2));
        else if (act === "zoom-out") c.zoom = Math.max(0.55, +(c.zoom / 1.2).toFixed(2));
        else if (act === "reset") this._dreame3d = { yawDeg: -38, pitchDeg: 46, zoom: 1.05 };
        this._drawDreameLidar3dCanvas();
      });
    });
    container.querySelectorAll("[data-dreame-hist-select]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const idx = parseInt(sel.value, 10);
        if (!Number.isFinite(idx)) return;
        this._dreameHistoryIdx = idx;
        this._lastSig.devices = "";
        this._ensureDreameHistoryData(false);
        this._update();
      });
    });
    container.querySelectorAll("[data-dreame-clearance]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const r = parseFloat(btn.dataset.dreameClearance);
        if (!Number.isFinite(r)) return;
        this._dreameBodyClearance = r;
        const cur = this._dreameHistoryCache[this._dreameHistoryIdx];
        if (cur) cur.missed = null;
        this._lastSig.devices = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-dreame-clean-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.dataset.dreameCleanZone || "").split(",").map(Number);
        if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return;
        this._call("dreame_vacuum", "vacuum_clean_zone", { entity_id: DREAME_F9_META.vacuum, zone: parts });
      });
    });
    container.querySelectorAll("[data-dreame-press]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const eid = btn.dataset.dreamePress;
        if (!eid) return;
        if (this._pendingConfirmEid === eid) {
          clearTimeout(this._pendingConfirmTimer);
          this._pendingConfirmEid = null;
          this._pendingConfirmTimer = null;
          this._call("button", "press", { entity_id: eid });
        } else {
          clearTimeout(this._pendingConfirmTimer);
          this._pendingConfirmEid = eid;
          this._pendingConfirmTimer = setTimeout(() => {
            this._pendingConfirmEid = null;
            this._lastSig[this._activeTab] = "";
            this._update();
          }, 6000);
        }
        this._lastSig[this._activeTab] = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-dreame-cancel-confirm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        clearTimeout(this._pendingConfirmTimer);
        this._pendingConfirmEid = null;
        this._lastSig[this._activeTab] = "";
        this._update();
      });
    });
    container.querySelectorAll("[data-number-entity]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const val = parseFloat(inp.value);
        if (!Number.isFinite(val)) return;
        this._call(inp.dataset.numberEntity.split(".")[0], "set_value", {
          entity_id: inp.dataset.numberEntity,
          value: val,
        });
      });
    });
  }

  _update() {
    if (!this._hass) return;
    const root = this.shadowRoot;
    this._applyVisualAttributes();

    // Sync shared Desktop + Mobile headers cleanly
    const w = this._st("weather.forecast_home");
    const temp = w?.attributes?.temperature;
    const cond = w ? w.state.replace(/[-_]/g, " ").toUpperCase() : "";
    const datePrefix = this._clockDateLabel || "LOCAL";
    const subEl = root.getElementById("tunetSubDate");
    if (subEl) {
      subEl.textContent = temp !== undefined ? `${datePrefix} · BENGALURU · ${temp}°C ${cond}` : `${datePrefix} · BENGALURU`;
    }
    const orgCtx = root.getElementById("orgGreetCtx");
    if (orgCtx) {
      const dKwh = this._num("sensor.solar_production_daily", 0);
      orgCtx.textContent = temp !== undefined ? `Bengaluru ${temp}° · Solar ${dKwh.toFixed(1)} kWh` : `Solar ${dKwh.toFixed(1)} kWh today`;
    }

    const sw = this._switchMetrics();
    const net = this._networkMetrics();
    const sys = this._systemMetrics();
    const solarW = this._num("sensor.solar_power_watts", 0);
    const dailyKwh = this._num("sensor.solar_production_daily", 0);

    const setText = (id, txt) => {
      const e = root.getElementById(id);
      if (e) e.textContent = txt;
    };
    const setDot = (id, col) => {
      const e = root.getElementById(id);
      if (e) e.style.background = col;
    };

    setText("pPillNet", `${net.totalClients} Online`);
    setText("pPillSolar", `${solarW.toFixed(0)}W · ${dailyKwh.toFixed(1)} kWh`);
    setDot("pDotSolar", solarW >= 1500 ? "var(--money)" : solarW > 20 ? "var(--solar)" : "var(--ink-dim)");
    setText("pPillPs5", net.ps5Connected ? `${net.fcLoss.toFixed(1)}% · ${net.fcPing.toFixed(0)}ms` : "Standby");
    setDot("pDotPs5", net.fcHigh ? "var(--bad)" : net.ps5Connected ? "var(--money)" : "var(--ink-dim)");
    setText("pPillSw", `${sw.activeCount}/4 · ${sw.totalLiveW.toFixed(0)}W`);
    setDot("pDotSw", sw.over1hItems.length ? "var(--warn)" : sw.activeCount > 0 ? "var(--solar)" : "var(--ink-dim)");
    setText("hostHeaderText", `${sys.nordBatt}% · CPU ${sys.cpuTempText} · ${sys.backupSizeText}`);

    setText("orgHeaderChipTop", `${sw.activeCount} On`);
    setText("orgHeaderChipSub", `${sw.totalLiveW.toFixed(0)} W`);
    const badge = root.getElementById("orgSwCountBadge");
    if (badge) {
      badge.style.display = sw.activeCount > 0 ? "inline-flex" : "none";
      badge.textContent = String(sw.activeCount);
    }
    const devPip = root.getElementById("orgNavDevPip");
    if (devPip) {
      devPip.style.display = sw.activeCount > 0 ? "inline-flex" : "none";
      devPip.textContent = String(sw.activeCount);
    }

    this._syncOwnerAccess();

    if (["home", "solar", "analysis"].includes(this._activeTab)) this._ensureSolarData();
    if (this._activeTab === "devices") {
      this._ensureDreameMapData();
      this._ensureDreameHistoryData();
    }

    if (this._activeSheet) {
      this._renderSheetContent();
    }

    const sig = this._tabSignature(this._activeTab);
    if (this._lastSig[this._activeTab] === sig) return;
    this._lastSig[this._activeTab] = sig;

    if (this._activeTab === "home") this._renderHome();
    else if (this._activeTab === "solar") this._renderSolar();
    else if (this._activeTab === "analysis") this._renderSolarAnalysis();
    else if (this._activeTab === "devices") this._renderDevices();
    else if (this._activeTab === "network") this._renderNetwork();
    else if (this._activeTab === "phone") this._renderPhone();
  }

  _findAutomation(autoId, fallbackEntityId) {
    const states = this._hass?.states;
    if (!states) return fallbackEntityId;
    if (states[fallbackEntityId]) return fallbackEntityId;
    for (const [eid, st] of Object.entries(states)) {
      if (eid.startsWith("automation.") && st?.attributes?.id === autoId) return eid;
    }
    return fallbackEntityId;
  }

  _automationEntityIds() {
    return BEDROOM_SMART_ALERTS.map((a) => this._findAutomation(a.id, a.fallback));
  }

  _deviceAttrSig() {
    const f = this._st(MAIN_FAN_META.fan)?.attributes || {};
    const l = this._st(MAIN_FAN_META.light)?.attributes || {};
    const v = this._st(COREDY_VACUUM_META.vacuum)?.attributes || {};
    const dv = this._st(DREAME_F9_META.vacuum)?.attributes || {};
    const dm = this._st(DREAME_F9_META.mapCam)?.attributes || {};
    const dmd = this._st(DREAME_F9_META.mapDataCam)?.attributes || {};
    const dvp = dm.vacuum_position ? `${dm.vacuum_position.x},${dm.vacuum_position.y},${dm.vacuum_position.a}` : "";
    return [
      f.percentage ?? "",
      f.preset_mode ?? "",
      l.brightness ?? "",
      v.fan_speed ?? "",
      v.status ?? "",
      v.command ?? "",
      v.locate ?? "",
      dv.fan_speed ?? "",
      dv.status ?? "",
      dm.updated_at ?? "",
      dvp,
      dmd.access_token ?? "",
    ].join(":");
  }

  _tabSignature(tabId) {
    const pick = (ids) => ids.map((id) => `${id}:${this._val(id, "_")}`).join("|");
    const anySwOn = BEDROOM_4GANG_SWITCHES.some((s) => this._val(s.entity) === "on");
    const minBucket = anySwOn ? Math.floor(Date.now() / 60000) : 0;
    const devAttrs = this._deviceAttrSig();
    const uiKey = `${this._effectiveMode()}:${this._themeMode}`;

    if (tabId === "home") {
      const ps5A = this._st(NETWORK_META.ps5Tracker)?.attributes || {};
      const fcA = this._st(NETWORK_META.fc27Readiness)?.attributes || {};
      const wx = this._st("weather.forecast_home");
      return (
        pick([
          ...ALL_DEVICE_ENTITIES,
          ...EXTRA_OBSERVED_ENTITIES,
          "sensor.solar_power_watts",
          "sensor.home_power_watts",
          "sensor.grid_export_power_watts",
          "sensor.solar_production_daily",
          "sensor.solar_monthly_generated",
          "sensor.solar_self_consumed_units_today",
          "sensor.solar_cost_saved_today",
          "sensor.solar_morning_used_this_month",
          "sensor.solar_export_units_this_month",
          "sensor.solar_monthly_payback_inr",
          "sensor.solar_bridge_status",
          "input_number.bescom_night_import_kwh",
          "weather.forecast_home",
        ]) +
        `|${uiKey}|wx:${wx?.attributes?.temperature}|${ps5A.ip}|${fcA.monitoring_active}|a:${devAttrs}|c:${this._solarHistoryCache?.fetchedAt || 0}|m:${minBucket}|cc:${this._cctvOverlay !== false ? 1 : 0}:${this._cctvPaused ? 1 : 0}`
      );
    }
    if (tabId === "network") {
      const trackers = Object.values(this._hass?.states || {})
        .filter((s) => s.entity_id?.startsWith("device_tracker."))
        .map((s) => `${s.entity_id}:${s.state}`)
        .sort()
        .join(",");
      const fcA = this._st(NETWORK_META.fc27Readiness)?.attributes || {};
      return `${pick(EXTRA_OBSERVED_ENTITIES)}|t:${trackers}|fc:${fcA.last_tested}:${fcA.monitoring_active}|cf:${this._pendingConfirmEid || ""}|opl:${this._showOplFrame ? 1 : 0}|${uiKey}`;
    }
    if (tabId === "phone") {
      return `${pick(Object.values(SYSTEM_META))}|own:${this._isOwnerUser()}|scr:${this._scrcpyLoaded}|${uiKey}`;
    }
    if (tabId === "devices") {
      const selRooms = [...this._dreameSelectedRooms].sort().join(",");
      const hIdx = this._dreameHistoryIdx ?? "";
      const hKey = this._dreameHistoryCache[hIdx]?.key || "";
      const mapSig = `${this._dreameViewMode}:${this._dreameLaserSweep ? 1 : 0}:${selRooms}:${this._dreameMapCache?.key || ""}:${this._dreameMapFetching ? 1 : 0}:${hIdx}:${this._dreameBodyClearance}:${this._dreameHistoryFetching ? 1 : 0}:${hKey}:${this._pendingConfirmEid || ""}:${this._dzireCalOpen ? 1 : 0}:${this._cctvOverlay !== false ? 1 : 0}:${this._cctvPaused ? 1 : 0}`;
      return `${pick([...ALL_DEVICE_ENTITIES, ...Object.values(DZIRE_OBD_META), ...Object.values(CCTV_META), ...this._automationEntityIds()])}|a:${devAttrs}|dm:${mapSig}|m:${minBucket}|${uiKey}`;
    }
    if (tabId === "solar" || tabId === "analysis") {
      const bridgeUpd = this._st("sensor.solar_cache_bridge")?.last_updated || "";
      const bridgeStatusUpd = this._st("sensor.solar_bridge_status")?.last_updated || "";
      const billsUpd = this._st("sensor.bescom_bills_ledger")?.last_updated || "";
      const excelUpd = this._st("sensor.solar_excel_alexa_bridge")?.last_updated || "";
      return (
        pick([
          "sensor.solar_cache_bridge",
          "sensor.solar_bridge_status",
          "sensor.bescom_bills_ledger",
          "sensor.solar_excel_alexa_bridge",
          "weather.forecast_home",
          "sensor.host_phone_cpu_temperature",
          "sensor.solar_power_watts",
          "sensor.home_power_watts",
          "sensor.grid_export_power_watts",
          "sensor.solar_production_daily",
          "sensor.solar_monthly_generated",
          "sensor.solar_yearly_generated",
          "sensor.solar_production_total",
          "sensor.solar_self_consumed_units_today",
          "sensor.solar_export_units_today",
          "sensor.solar_cached_day_eq_hours",
          "sensor.solar_cached_month_eq_hours",
          "sensor.solar_cached_co2_reduced",
          "sensor.solar_cached_trees_planted",
          "sensor.solar_cached_last_update",
          "sensor.solar_morning_used_this_month",
          "sensor.solar_export_units_this_month",
          "sensor.solar_gross_export_this_month",
          "sensor.solar_monthly_payback_inr",
          "sensor.solar_monthly_net_import_kwh",
          "sensor.solar_monthly_import_payable_inr",
          "sensor.solar_cost_saved_today",
          "sensor.solar_cost_saved_this_week",
          "sensor.solar_cost_saved_this_month",
          "input_number.bescom_import_tariff",
          "input_number.bescom_export_tariff",
          "input_number.morning_baseline_usage_percent",
          "input_number.bescom_night_import_kwh",
          "input_number.bescom_meter_import_prev",
          "input_number.bescom_meter_import_curr",
          "input_number.bescom_meter_export_kwh",
          "input_number.bescom_meter_export_prev",
          "input_number.bescom_meter_export_curr",
        ]) +
        `|${bridgeUpd}|${bridgeStatusUpd}|${billsUpd}|${excelUpd}|a:${devAttrs}|${this._solarSubTab}|${this._solarSummaryPeriod}|${this._solarHistoryCache?.fetchedAt || 0}|${this._solarFetching ? 1 : 0}|m:${minBucket}|${uiKey}`
      );
    }
    return `static|${uiKey}`;
  }
  _networkMetrics() {
    const ps5Obj = this._st(NETWORK_META.ps5Tracker);
    const ps5State = ps5Obj?.state || "unavailable";
    const ps5Connected = ps5State === "home";
    const ps5Attr = ps5Obj?.attributes || {};

    const fcRdObj = this._st(NETWORK_META.fc27Readiness);
    const fcReady = fcRdObj?.state || "Standby";
    const fcAttrs = fcRdObj?.attributes || {};
    const fcActive = Boolean(fcAttrs.monitoring_active);
    const fcLoss = this._num(NETWORK_META.fc27Loss, 0);
    const fcPing = this._num(NETWORK_META.fc27Ping, 0);
    const fcJitter = this._num(NETWORK_META.fc27Jitter, 0);
    const fcHigh = this._val(NETWORK_META.fc27HighLoss, "off") === "on";

    const dlKib = this._num(NETWORK_META.dlSpeed, NaN);
    const ulKib = this._num(NETWORK_META.ulSpeed, NaN);
    const dlText = Number.isFinite(dlKib) ? fmtSpeed(dlKib) : "--";
    const ulText = Number.isFinite(ulKib) ? fmtSpeed(ulKib) : "--";
    const rxGb = this._num(NETWORK_META.dataRx, NaN);
    const txGb = this._num(NETWORK_META.dataTx, NaN);
    const wanUpSecs = this._num(NETWORK_META.wanUptime, 0);

    const allStates = Object.values(this._hass?.states || {});
    const trackers = allStates
      .filter((s) => s.entity_id?.startsWith("device_tracker.") && s.entity_id !== "device_tracker.fc27_test_ps5")
      .sort((a, b) => {
        const ah = a.state === "home" ? 0 : 1;
        const bh = b.state === "home" ? 0 : 1;
        if (ah !== bh) return ah - bh;
        return String(a.attributes?.friendly_name || a.entity_id).localeCompare(String(b.attributes?.friendly_name || b.entity_id));
      });

    return {
      ps5Connected,
      ps5State,
      ps5Ip: ps5Attr.ip || ps5Attr.ip_address || fcAttrs.ps5_ip || "192.168.1.69",
      ps5Mac: ps5Attr.mac || fcAttrs.ps5_mac || "AA-BB-CC-DD-EE-FF",
      ps5Band: ps5Attr.band || "--",
      fcReady,
      fcActive,
      fcLoss,
      fcPing,
      fcJitter,
      fcHigh,
      fcLastTested: fcAttrs.last_tested || "--",
      totalClients: this._val(NETWORK_META.totalClients, "--"),
      mainClients: this._val(NETWORK_META.mainClients, "--"),
      iotClients: this._val(NETWORK_META.iotClients, "--"),
      wiredClients: this._val(NETWORK_META.wiredClients, "--"),
      guestClients: this._val(NETWORK_META.guestClients, "0"),
      wanIp: this._val(NETWORK_META.wanIp, "--"),
      lanIp: this._val(NETWORK_META.lanIp, "192.168.1.1"),
      wanUptime: fmtUptime(wanUpSecs),
      dlText,
      ulText,
      rxGb: Number.isFinite(rxGb) ? rxGb.toFixed(2) : "--",
      txGb: Number.isFinite(txGb) ? txGb.toFixed(2) : "--",
      trackers,
      onlineTrackers: trackers.filter((t) => t.state === "home").length,
    };
  }

  _systemMetrics() {
    const attrs = this._hass?.states?.[SYSTEM_META.nordBatt]?.attributes || {};
    const nordBatt = this._val(SYSTEM_META.nordBatt, "--");
    const nordBattState = this._val(SYSTEM_META.nordBattState, "--");
    const battTempN = this._num(SYSTEM_META.nordBattTemp, NaN);
    const cpuN = this._num(SYSTEM_META.nordCpu, NaN);
    const cpuTempN = this._num(SYSTEM_META.nordCpuTemp, NaN);
    const gpuN = this._num(SYSTEM_META.nordGpu, NaN);
    const gpuTempN = this._num(SYSTEM_META.nordGpuTemp, NaN);
    const storagePctN = this._num(SYSTEM_META.nordStoragePct, NaN);
    const storageFreeN = this._num(SYSTEM_META.nordStorageFree, NaN);
    const ramPctN = this._num(SYSTEM_META.nordRamPct, NaN);
    const storageTotGb = Number(attrs.storage_total_gb);
    const storageUsedGb = Number(attrs.storage_used_gb);
    const ramUsedGb = Number(attrs.ram_used_gb);
    const ramTotGb = Number(attrs.ram_total_gb);
    const uptimeS = Number(attrs.uptime_s);
    const fmtUptime = (sec) => {
      if (!Number.isFinite(sec) || sec <= 0) return "--";
      const d = Math.floor(sec / 86400);
      const h = Math.floor((sec % 86400) / 3600);
      return d > 0 ? `${d}d ${h}h` : `${h}h ${Math.floor((sec % 3600) / 60)}m`;
    };
    const backupState = this._val(SYSTEM_META.backupState, "--");
    const backupSize = this._num(SYSTEM_META.backupSizeMb, NaN);
    const backupLast = this._val(SYSTEM_META.backupLastOk, "");
    const backupNext = this._val(SYSTEM_META.backupNext, "");
    const fmtIsoShort = (iso) => {
      if (!iso || iso === "--") return "--";
      const dt = new Date(iso);
      return Number.isNaN(dt.getTime())
        ? iso
        : dt.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
    };
    const cpuTempText = Number.isFinite(cpuTempN) ? `${cpuTempN.toFixed(1)}°C` : "--";
    const gpuTempText = Number.isFinite(gpuTempN) ? `${gpuTempN.toFixed(1)}°C` : "--";
    const battTempText = Number.isFinite(battTempN) ? `${battTempN.toFixed(1)}°C` : "--";
    return {
      model: attrs.model || "OnePlus AC2001",
      hostTemp: Number.isFinite(cpuTempN) ? cpuTempN.toFixed(1) : "--",
      nordBatt,
      nordBattState,
      battTempText,
      cpuText: Number.isFinite(cpuN) ? `${cpuN.toFixed(1)}%` : "--",
      cpuPctShort: Number.isFinite(cpuN) ? `${Math.round(cpuN)}%` : "--",
      cpuTempText,
      gpuText: Number.isFinite(gpuN) ? `${gpuN.toFixed(1)}%` : "--",
      gpuPctShort: Number.isFinite(gpuN) ? `${Math.round(gpuN)}%` : "--",
      gpuTempText,
      storagePctText: Number.isFinite(storagePctN) ? `${storagePctN.toFixed(1)}%` : "--",
      storagePctShort: Number.isFinite(storagePctN) ? `${Math.round(storagePctN)}%` : "--",
      storageFreeText: Number.isFinite(storageFreeN) ? `${storageFreeN.toFixed(1)} GB` : "--",
      storageTotalText: Number.isFinite(storageTotGb) && storageTotGb > 0 ? `${storageTotGb.toFixed(0)} GB` : "--",
      storageUsedText: Number.isFinite(storageUsedGb) ? `${storageUsedGb.toFixed(1)} GB` : "--",
      ramPctText: Number.isFinite(ramPctN) ? `${ramPctN.toFixed(1)}%` : "--",
      ramDetailText:
        Number.isFinite(ramUsedGb) && Number.isFinite(ramTotGb) && ramTotGb > 0
          ? `${ramUsedGb.toFixed(1)}/${ramTotGb.toFixed(0)} GB`
          : "--",
      uptimeText: fmtUptime(uptimeS),
      loadavg: attrs.loadavg || "--",
      backupState,
      backupSizeText: Number.isFinite(backupSize) ? `${backupSize.toFixed(1)} MB` : "--",
      backupLastText: fmtIsoShort(backupLast),
      backupNextText: fmtIsoShort(backupNext),
      alexaBridgeRows: this._val("sensor.solar_excel_alexa_bridge", "--"),
      billsLedgerCount: this._val("sensor.bescom_bills_ledger", "--"),
    };
  }

  _renderNordHostKpis(sys, extraBoxesHtml = "") {
    return `
      <div class="kpi-row">
        <div class="kpi-box" style="cursor:pointer;" data-more-info="${SYSTEM_META.nordBatt}" title="Click for Nord battery history">
          <div class="kpi-val">${esc(sys.nordBatt)}%</div>
          <div class="kpi-label">Batt · ${esc(sys.nordBattState)} (${esc(sys.battTempText)})</div>
        </div>
        <div class="kpi-box" style="cursor:pointer;" data-more-info="${SYSTEM_META.nordCpu}" title="Click for Nord CPU history">
          <div class="kpi-val">${esc(sys.cpuText)}</div>
          <div class="kpi-label">CPU · Temp ${esc(sys.cpuTempText)}</div>
        </div>
        <div class="kpi-box" style="cursor:pointer;" data-more-info="${SYSTEM_META.nordGpu}" title="Click for Adreno GPU busy history">
          <div class="kpi-val">${esc(sys.gpuText)}</div>
          <div class="kpi-label">GPU · Temp ${esc(sys.gpuTempText)}</div>
        </div>
        <div class="kpi-box" style="cursor:pointer;" data-more-info="${SYSTEM_META.nordStorageFree}" title="Click for Nord storage history">
          <div class="kpi-val">${esc(sys.storageFreeText)}</div>
          <div class="kpi-label">Free · ${esc(sys.storagePctShort)} of ${esc(sys.storageTotalText)}</div>
        </div>
        <div class="kpi-box" style="cursor:pointer;" data-more-info="${SYSTEM_META.nordRamPct}" title="Click for Nord RAM history">
          <div class="kpi-val">${esc(sys.ramPctText)}</div>
          <div class="kpi-label">RAM · ${esc(sys.ramDetailText)}</div>
        </div>
        ${extraBoxesHtml}
      </div>
    `;
  }

  _homeSnapshot() {
    const solarW = this._num("sensor.solar_power_watts", 0);
    const dailyKwh = this._num("sensor.solar_production_daily", 0);
    const monthGen = this._num("sensor.solar_monthly_generated", 0);
    const yearGen = this._num("sensor.solar_yearly_generated", 0);
    const totalKwh = this._num("sensor.solar_production_total", 0);
    const bridgeAttrs = this._st("sensor.solar_cache_bridge")?.attributes || {};
    const dayEqHours = this._num("sensor.solar_cached_day_eq_hours", Number(bridgeAttrs.day_eq_hours || 0));
    const todayIncomeInr = Number.isFinite(Number(bridgeAttrs.today_income_inr)) ? Number(bridgeAttrs.today_income_inr) : 0;
    const totalIncomeInr = Number.isFinite(Number(bridgeAttrs.total_income_inr)) ? Number(bridgeAttrs.total_income_inr) : 0;
    const latestBill = this._st("sensor.bescom_bills_ledger")?.attributes?.latest_bill || null;
    const bridgeStatus = this._val("sensor.solar_bridge_status", "idle");

    const wx = this._st("weather.forecast_home");
    const temp = wx?.attributes?.temperature;
    const condRaw = wx?.state || "clear-night";
    const condLabel = String(condRaw).replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

    return {
      solarW,
      dailyKwh,
      monthGen,
      yearGen,
      totalKwh,
      dayEqHours,
      todayIncomeInr,
      totalIncomeInr,
      latestBill,
      bridgeStatus,
      temp,
      condRaw,
      condLabel,
      wxHumidity: wx?.attributes?.humidity,
      wxWind: wx?.attributes?.wind_speed,
      sw: this._switchMetrics(),
      fan: this._mainFanState(),
      dreame: this._dreameState(),
      coredy: this._coredyVacuumState(),
      net: this._networkMetrics(),
      sys: this._systemMetrics(),
      cache: this._solarHistoryCache,
    };
  }

  _greetingText() {
    const hr = new Date().getHours();
    if (hr < 12) return "Good morning";
    if (hr < 17) return "Good afternoon";
    if (hr < 22) return "Good evening";
    return "Good night";
  }

  _mountHtmlPreservingStream(panel, html) {
    const prevMap = new Map();
    panel.querySelectorAll("img[data-cctv-src]").forEach((img) => {
      const k = img.getAttribute("data-cctv-src");
      if (k) prevMap.set(k, img);
    });
    panel.innerHTML = html;
    panel.querySelectorAll("img[data-cctv-src]").forEach((fresh) => {
      const k = fresh.getAttribute("data-cctv-src");
      const prev = k ? prevMap.get(k) : null;
      if (prev) {
        fresh.replaceWith(prev);
      }
    });
  }

  _renderHome() {
    const panel = this.shadowRoot.querySelector('[data-panel="home"]');
    if (!panel || panel.querySelector("input[type='number']:focus, input[type='text']:focus, input[type='url']:focus, select:focus")) return;
    const h = this._homeSnapshot();
    const bannerHtml = this._renderSolarStatusBanner();
    const mode = this._effectiveMode();

    const html = mode === "origami"
      ? this._renderOrigamiHomeHtml(h, bannerHtml)
      : this._renderTunetHomeHtml(h, bannerHtml);
    this._mountHtmlPreservingStream(panel, html);
    this._bindInteractive(panel);
    this._bindSolarInteractions(panel);
  }

  _renderTunetHomeHtml(h, bannerHtml) {
    const powerPts = (h.cache?.powerBins || []).map((b) => b.pv);
    const fcList = (h.cache?.weatherForecast || []).slice(0, 10);
    const fcTemps = fcList.map((f) => f.temperature).filter((n) => Number.isFinite(Number(n)));
    const pvSpark = buildSparklineSvg(powerPts.length >= 2 ? powerPts : [0, h.solarW * 0.4, h.solarW, h.solarW * 0.7, 0], "var(--solar)", 0.24, "pv_h");
    const wxSpark = buildSparklineSvg(fcTemps.length >= 2 ? fcTemps : [Number(h.temp ?? 22), Number(h.temp ?? 22) - 1, Number(h.temp ?? 22) - 2, Number(h.temp ?? 22)], "var(--sky)", 0.22, "wx_h");

    const swPct = h.sw.anyAvail ? Math.min(100, Math.round((h.sw.totalLiveW / 104) * 100)) : 0;
    const fanPct = h.fan.isOn ? h.fan.pct : 0;
    const yieldPct = Math.min(100, Math.round((h.dailyKwh / 14.5) * 100));

    const fcPillCls = h.net.fcHigh ? "bad" : h.net.fcActive ? "ok" : "";
    const fcPillTxt = h.net.fcHigh ? "High Loss" : h.net.fcActive ? `${h.net.fcLoss.toFixed(1)}% · ${h.net.fcPing.toFixed(0)}ms` : "Standby";

    const dIdle = h.dreame.st === "docked" || h.dreame.st === "idle";
    const dCls = h.dreame.unavail ? "warn" : dIdle ? "" : "ok";

    return `
      ${bannerHtml ? `<div class="grid-main">${bannerHtml}</div>` : ""}
      <div class="grid-main">
        <!-- Row 1: 4 Tunet Hero Bento Cards (Main.png rhythm) -->
        <div class="t-card weather-card span-3">
          <div class="t-card-top">
            <div class="t-ico-box blue">${uiIcon(h.condRaw.includes("sun") ? "solar" : "cloud", 18)}</div>
            <span class="t-pill blue">${esc(h.condLabel)}</span>
          </div>
          <div>
            <div class="t-kicker">Bengaluru · Forecast</div>
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-top:4px;">
              <div class="t-big-val">${h.temp !== undefined ? `${h.temp}` : "--"}<span class="t-big-unit">°C</span></div>
              <span class="card-sub">${h.wxHumidity != null ? `${h.wxHumidity}% RH` : ""}</span>
            </div>
          </div>
          ${wxSpark}
        </div>

        <div class="t-card span-3">
          <div class="t-card-top">
            <div class="t-ico-box amber">${uiIcon("bolt", 18)}</div>
            <span class="t-pill ${h.solarW > 20 ? "ok" : ""}">${h.solarW >= 1500 ? "Heavy Safe" : h.solarW > 20 ? "Generating" : "Night"}</span>
          </div>
          <div>
            <div class="t-kicker">Solar · ${h.dailyKwh.toFixed(1)} kWh Today</div>
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-top:4px;">
              <div class="t-big-val">${h.solarW.toFixed(0)}<span class="t-big-unit">W</span></div>
              <button class="org-link-btn" style="padding:0;font-size:0.74rem;" data-jump-tab="solar">Flow →</button>
            </div>
          </div>
          ${pvSpark}
        </div>

        <div class="t-card span-3">
          <div class="t-card-top">
            <div class="t-ico-box">${uiIcon("vacuum", 18)}</div>
            <span class="t-pill ${dCls}">${h.dreame.batt === "--" ? "--" : `${esc(h.dreame.batt)}%`}</span>
          </div>
          <div>
            <div class="t-kicker">Dreame F9 · Coredy ${h.coredy.batt === "--" ? "--" : `${esc(h.coredy.batt)}%`}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:6px;">
              <div>
                <div class="t-big-val" style="font-size:1.55rem;">${esc(h.dreame.label)}</div>
                <div class="card-sub" style="margin-top:2px;">${esc(h.dreame.room)} · ${esc(h.dreame.area)} m²</div>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="icon-btn" data-vac-svc="${dIdle ? "start" : "pause"}" data-entity="${DREAME_F9_META.vacuum}" title="${dIdle ? "Start DreameBot" : "Pause DreameBot"}">${uiIcon(dIdle ? "play" : "pause", 16)}</button>
                <button class="icon-btn" data-vac-svc="return_to_base" data-entity="${DREAME_F9_META.vacuum}" title="Return to Dock">${uiIcon("dock", 16)}</button>
              </div>
            </div>
          </div>
          <button class="btn" style="width:100%;justify-content:space-between;padding:7px 12px;font-size:0.76rem;" data-jump-tab="devices">
            <span>3D LiDAR &amp; Rooms</span>${uiIcon("chevron", 15)}
          </button>
        </div>

        <div class="t-card span-3">
          <div class="t-card-top">
            <div class="t-ico-box ${h.net.ps5Connected ? "green" : "blue"}">${uiIcon("gamepad", 18)}</div>
            <span class="t-pill ${fcPillCls}">${esc(fcPillTxt)}</span>
          </div>
          <div>
            <div class="t-kicker">PS5 &amp; Archer C64 · ${esc(h.net.totalClients)} Clients</div>
            <div class="t-big-val" style="font-size:1.45rem;margin-top:6px;">${h.net.ps5Connected ? "PS5 Online" : "PS5 Standby"}</div>
            <div class="card-sub" style="margin-top:3px;">↓ ${esc(h.net.dlText)} · ↑ ${esc(h.net.ulText)}</div>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn primary" style="flex:1;padding:7px 10px;font-size:0.76rem;" data-fc27-check>Check PS5</button>
            <button class="btn" style="padding:7px 11px;font-size:0.76rem;" data-jump-tab="network">Wi-Fi →</button>
          </div>
        </div>

        <!-- Row 2: Bedroom 4-Gang + Main Fan + BESCOM Net Balance + Stacked Right Column -->
        <div class="t-card span-3">
          <div class="t-card-top">
            <div class="t-ico-box ${h.sw.activeCount > 0 ? "amber" : ""}">${uiIcon("bulb", 18)}</div>
            <span class="t-pill ${h.sw.over1hItems.length ? "warn" : h.sw.activeCount > 0 ? "ok" : ""}">${h.sw.activeCount}/4 On</span>
          </div>
          <div>
            <div class="t-kicker">Bedroom Upstairs · ${h.sw.todayKwh.toFixed(2)} kWh</div>
            <div class="t-big-val" style="margin-top:3px;">${h.sw.totalLiveW.toFixed(0)}<span class="t-big-unit">W</span></div>
            <div class="slider-track" style="margin:10px 0 8px;">
              <div class="slider-fill amber" style="width:${swPct}%;"></div>
            </div>
            <div class="t-mini-sw-grid">
              ${h.sw.items
                .map(
                  (sw) => `
                  <button class="t-mini-sw ${sw.isOn ? "on" : ""}" data-toggle-entity="${sw.entity}" ${sw.unavail ? "disabled" : ""}>
                    <span>${esc(sw.name.replace("Mosquito ", "").replace("Bedroom ", ""))}</span>
                    <span style="color:var(--ink-dim);font-size:0.7rem;">${sw.isOn ? `${sw.watts}W` : "Off"}</span>
                  </button>`
                )
                .join("")}
            </div>
          </div>
        </div>

        <div class="t-card span-3">
          <div class="t-card-top">
            <div class="t-ico-box blue">${uiIcon("fan", 18)}</div>
            <div style="display:flex;gap:6px;">
              <button class="icon-btn ${h.fan.lightOn ? "btn primary" : ""}" style="width:32px;height:32px;" data-toggle-entity="${MAIN_FAN_META.light}" title="Fan Light">${uiIcon("bulb", 15)}</button>
              <button class="icon-btn" style="width:32px;height:32px;" data-toggle-entity="${MAIN_FAN_META.fan}" title="Power Fan">${uiIcon("power", 15)}</button>
            </div>
          </div>
          <div>
            <div class="t-kicker">Main Fan · ${esc(h.fan.isOn ? h.fan.mode : "Off")}</div>
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-top:3px;">
              <div class="t-big-val">${fanPct}<span class="t-big-unit">%</span></div>
              <span class="card-sub">Light ${esc(h.fan.lightLabel)} · ${esc(h.fan.timerVal === "cancel" ? "No Timer" : h.fan.timerVal)}</span>
            </div>
          </div>
          <div>
            <div class="slider-track" style="margin-bottom:10px;">
              <div class="slider-fill" style="width:${fanPct}%;"></div>
              <input class="slider-range" type="range" min="0" max="100" step="20" value="${fanPct}" data-fan-slider="${MAIN_FAN_META.fan}" aria-label="Main Fan Speed" />
            </div>
            <div class="seg-group" style="gap:4px;">
              ${MAIN_FAN_META.speeds
                .map((p, i) => `<button class="seg-btn ${h.fan.isOn && h.fan.speedIdx === i + 1 ? "active" : ""}" style="flex:1;padding:5px 0;font-size:0.74rem;" data-fan-pct="${p}" data-entity="${MAIN_FAN_META.fan}">${i + 1}</button>`)
                .join("")}
            </div>
          </div>
        </div>

        <div class="t-card span-3">
          ${(() => {
            const lb = h.latestBill;
            const hasBill = Boolean(lb);
            const cred = Number(lb?.srtpv_credit_balance_inr ?? 0);
            const due = Number(lb?.net_payable_inr ?? 0);
            const isCred = hasBill && (cred < 0 || (due === 0 && (lb?.net_export_kwh ?? 0) > 0));
            const bigStr = !hasBill
              ? `${h.monthGen.toFixed(1)}<span class="t-big-unit">kWh</span>`
              : isCred
              ? `₹${Math.abs(cred).toFixed(0)}<span class="t-big-unit">credit</span>`
              : `₹${due.toFixed(0)}<span class="t-big-unit">due</span>`;
            const subStr = hasBill
              ? `Exp ${lb.export_kwh ?? "--"} · Imp ${lb.import_kwh ?? "--"} · Net +${lb.net_export_kwh ?? 0} kWh`
              : `Upload BESCOM PDF · Live Gen ${h.monthGen.toFixed(1)} kWh`;
            return `
              <div class="t-card-top">
                <div class="t-ico-box green">${uiIcon("chart", 18)}</div>
                <span class="t-pill ${hasBill ? (isCred ? "ok" : "warn") : ""}">${hasBill ? esc(lb.bill_month || "Latest Bill") : "No Bill"}</span>
              </div>
              <div>
                <div class="t-kicker">BESCOM Bill · Month Gen ${h.monthGen.toFixed(1)} kWh</div>
                <div class="t-big-val" style="color:${!hasBill ? "var(--ink)" : isCred ? "var(--money)" : "var(--warn)"};margin-top:4px;">
                  ${bigStr}
                </div>
                <div class="card-sub" style="margin-top:4px;">${esc(subStr)}</div>
              </div>
              <button class="btn" style="width:100%;justify-content:space-between;padding:7px 12px;font-size:0.76rem;" data-jump-tab="analysis">
                <span>OCR Bills &amp; AC Sim</span>${uiIcon("chevron", 15)}
              </button>
            `;
          })()}
        </div>

        <div class="t-stack-col span-3">
          <div class="t-mini-card" style="cursor:pointer;" data-more-info="sensor.solar_production_daily" title="Live iSolarCloud API solar yield">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div style="display:flex;align-items:center;gap:9px;">
                <div class="t-ico-box amber" style="width:30px;height:30px;border-radius:9px;">${uiIcon("solar", 15)}</div>
                <span class="t-kicker">Today Yield (API)</span>
              </div>
              <strong style="color:var(--money);font-size:1rem;">₹${h.todayIncomeInr.toFixed(2)}</strong>
            </div>
            <div class="slider-track" style="height:8px;">
              <div class="slider-fill amber" style="width:${yieldPct}%;"></div>
            </div>
            <div class="card-sub">Today ${h.dailyKwh.toFixed(2)} kWh (${h.dayEqHours.toFixed(2)}h) · Month ${h.monthGen.toFixed(1)} kWh</div>
          </div>

          <div class="t-mini-card" style="cursor:pointer;" data-open-sheet="system">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div style="display:flex;align-items:center;gap:9px;">
                <div class="t-ico-box blue" style="width:30px;height:30px;border-radius:9px;">${uiIcon("server", 15)}</div>
                <span class="t-kicker">OnePlus Nord Server</span>
              </div>
              <span class="t-pill ok">${esc(h.sys.nordBatt)}% ${esc(h.sys.nordBattState)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:1.0rem;color:var(--ink);">CPU ${esc(h.sys.cpuPctShort)} (${esc(h.sys.cpuTempText)}) · GPU ${esc(h.sys.gpuPctShort)} (${esc(h.sys.gpuTempText)})</strong>
            </div>
            <div class="card-sub">Batt ${esc(h.sys.battTempText)} · Storage ${esc(h.sys.storageFreeText)} free (${esc(h.sys.storagePctShort)} used) · Backup ${esc(h.sys.backupSizeText)}</div>
          </div>
        </div>

        ${this._renderCctvCard({ compact: true })}
        ${this._renderDzireHomeSummaryCard()}
      </div>
    `;
  }

  _renderOrigamiHomeHtml(h, bannerHtml) {
    const fcSlots = (h.cache?.weatherForecast || []).slice(0, 5).map((f) => {
      const dt = new Date(f.datetime);
      const hr = Number.isNaN(dt.getTime()) ? "--" : dt.toLocaleTimeString("en-IN", { hour: "2-digit", hour12: false });
      return `
        <div class="org-fc-slot">
          <span>${hr}h</span>
          <span style="color:var(--ink);font-weight:700;">${Math.round(Number(f.temperature ?? h.temp ?? 22))}°</span>
          <span>${Math.round(Number(f.cloud_coverage ?? 0))}%</span>
        </div>
      `;
    });

    const swIcons = { light: "bulb", fan: "fan", power: "power" };
    const favTilesHtml = [
      ...h.sw.items.map((sw) => {
        const sub = sw.unavail ? "Offline" : sw.isOn ? `${fmtDurationMins(sw.onMins)} · ${sw.watts}W` : "Off";
        return `
          <button class="org-fav-tile ${sw.isOn ? "solar-on" : ""}" data-toggle-entity="${sw.entity}" ${sw.unavail ? "disabled" : ""}>
            <div class="org-tile-icon">${uiIcon(swIcons[sw.kind] || "bulb", 18)}</div>
            <div style="min-width:0;">
              <div class="org-tile-name">${esc(sw.name.replace("Mosquito ", "").replace("Bedroom Fan", "Bed Fan"))}</div>
              <div class="org-tile-sub">${esc(sub)}</div>
            </div>
          </button>
        `;
      }),
      `
        <button class="org-fav-tile ${h.fan.isOn ? "on" : ""}" data-open-sheet="fan">
          <div class="org-tile-icon">${uiIcon("fan", 18)}</div>
          <div style="min-width:0;">
            <div class="org-tile-name">Main Fan</div>
            <div class="org-tile-sub">${h.fan.isOn ? `${h.fan.pct}% · ${esc(h.fan.mode)}` : "Off"}</div>
          </div>
        </button>
      `,
      `
        <button class="org-fav-tile ${h.net.ps5Connected ? "on" : ""}" data-open-sheet="network">
          <div class="org-tile-icon">${uiIcon("gamepad", 18)}</div>
          <div style="min-width:0;">
            <div class="org-tile-name">FC27 · PS5</div>
            <div class="org-tile-sub">${h.net.ps5Connected ? `${h.net.fcLoss.toFixed(1)}% · ${h.net.fcPing.toFixed(0)}ms` : "PS5 Standby"}</div>
          </div>
        </button>
      `,
    ].join("");

    const dActive = h.dreame.st === "cleaning" || h.dreame.st === "returning";
    const cActive = h.coredy.isCleaning || h.coredy.isReturning;

    return `
      ${bannerHtml ? `<div class="grid-main">${bannerHtml}</div>` : ""}

      <div class="org-hero">
        <div class="org-hero-top">
          <div>
            <div class="card-sub" style="color:var(--ink-2);font-weight:600;">${esc(h.condLabel)} · Bengaluru</div>
            <div class="org-hero-temp" style="margin-top:4px;">${h.temp !== undefined ? `${h.temp}°` : "--"}</div>
          </div>
          <div style="text-align:right;cursor:pointer;" data-jump-tab="solar">
            <div style="display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:14px;background:var(--surface-soft);box-shadow:var(--chip-shadow);">
              <span style="color:var(--solar);display:inline-flex;">${uiIcon("solar", 16)}</span>
              <strong style="font-size:0.9rem;">${h.solarW.toFixed(0)} W</strong>
            </div>
            <div class="card-sub" style="margin-top:6px;">${h.dailyKwh.toFixed(1)} kWh · ₹${h.todayIncomeInr.toFixed(0)} API</div>
          </div>
        </div>
        ${
          fcSlots.length
            ? `<div class="org-fc-strip">${fcSlots.join("")}</div>`
            : `<div class="org-fc-strip"><div class="org-fc-slot"><span>Today</span><strong>${h.dailyKwh.toFixed(1)} kWh</strong></div><div class="org-fc-slot"><span>Month</span><strong>${h.monthGen.toFixed(1)} kWh</strong></div><div class="org-fc-slot"><span>Life</span><strong>${h.totalKwh.toFixed(0)} kWh</strong></div><div class="org-fc-slot"><span>Eq Hrs</span><strong>${h.dayEqHours.toFixed(2)}h</strong></div><div class="org-fc-slot"><span>Bill</span><strong>${h.latestBill ? esc(h.latestBill.bill_month || "--") : "--"}</strong></div></div>`
        }
      </div>

      <div class="org-sec-head">
        <h2 class="org-sec-title">Favorites</h2>
        <button class="org-link-btn" data-open-sheet="bedroom">All ›</button>
      </div>
      <div class="org-fav-rail">${favTilesHtml}</div>

      <div class="org-sec-head">
        <h2 class="org-sec-title">Rooms &amp; Systems</h2>
        <div class="chip-row" style="gap:6px;">
          <span class="sa-badge muted">${h.sw.totalLiveW.toFixed(0)} W</span>
          <span class="sa-badge muted">${esc(h.net.totalClients)} online</span>
        </div>
      </div>

      <div class="org-rooms-grid">
        <button class="org-room-card" data-open-sheet="bedroom">
          <div class="org-room-top">
            <div class="org-tile-icon" style="${h.sw.activeCount ? "background:var(--solar-bg);color:var(--solar);" : ""}">${uiIcon("bed", 20)}</div>
            ${uiIcon("chevron", 16)}
          </div>
          <div>
            <div class="org-room-title">Bedroom</div>
            <div class="org-room-meta">
              <span class="org-status-dot" style="background:${h.sw.over1hItems.length ? "var(--warn)" : h.sw.activeCount ? "var(--solar)" : "var(--ink-dim)"};"></span>
              <span>${h.sw.activeCount}/4 on · ${h.sw.totalLiveW.toFixed(0)}W</span>
            </div>
          </div>
        </button>

        <button class="org-room-card" data-open-sheet="fan">
          <div class="org-room-top">
            <div class="org-tile-icon" style="${h.fan.isOn ? "background:var(--accent-bg);color:var(--accent);" : ""}">${uiIcon("sofa", 20)}</div>
            ${uiIcon("chevron", 16)}
          </div>
          <div>
            <div class="org-room-title">Living Room</div>
            <div class="org-room-meta">
              <span class="org-status-dot" style="background:${h.fan.isOn ? "var(--accent)" : "var(--ink-dim)"};"></span>
              <span>Fan ${h.fan.isOn ? `${h.fan.pct}%` : "Off"} · Light ${esc(h.fan.lightLabel)}</span>
            </div>
          </div>
        </button>

        <button class="org-room-card" data-open-sheet="vacuum">
          <div class="org-room-top">
            <div class="org-tile-icon" style="${dActive || cActive ? "background:var(--money-bg);color:var(--money);" : ""}">${uiIcon("vacuum", 20)}</div>
            ${uiIcon("chevron", 16)}
          </div>
          <div>
            <div class="org-room-title">Cleaners</div>
            <div class="org-room-meta">
              <span class="org-status-dot" style="background:${dActive || cActive ? "var(--money)" : "var(--ink-dim)"};"></span>
              <span>F9 ${esc(h.dreame.label)} · R400 ${esc(h.coredy.batt)}%</span>
            </div>
          </div>
        </button>

        <button class="org-room-card" data-open-sheet="network">
          <div class="org-room-top">
            <div class="org-tile-icon" style="${h.net.ps5Connected ? "background:var(--money-bg);color:var(--money);" : ""}">${uiIcon("router", 20)}</div>
            ${uiIcon("chevron", 16)}
          </div>
          <div>
            <div class="org-room-title">Wi-Fi &amp; PS5</div>
            <div class="org-room-meta">
              <span class="org-status-dot" style="background:${h.net.fcHigh ? "var(--bad)" : h.net.ps5Connected ? "var(--money)" : "var(--ink-dim)"};"></span>
              <span>${h.net.ps5Connected ? "PS5 On" : "Standby"} · ${esc(h.net.totalClients)} devs</span>
            </div>
          </div>
        </button>

        <button class="org-room-card" data-jump-tab="devices">
          <div class="org-room-top">
            <div class="org-tile-icon" style="${this._st(CCTV_META.rainDetected)?.state === "on" ? "background:rgba(56,189,248,0.16);color:var(--sky);" : ""}">${uiIcon("cctv", 20)}</div>
            ${uiIcon("chevron", 16)}
          </div>
          <div>
            <div class="org-room-title">Front Gate CCTV</div>
            <div class="org-room-meta">
              <span class="org-status-dot" style="background:${this._st(CCTV_META.rainDetected)?.state === "on" ? "var(--sky)" : "var(--money)"};"></span>
              <span>${esc(this._num(CCTV_META.humansToday, 0))} humans · ${esc(this._num(CCTV_META.animalsToday, 0))} animals</span>
            </div>
          </div>
        </button>

        <button class="org-room-card" data-jump-tab="devices">
          <div class="org-room-top">
            <div class="org-tile-icon" style="${this._st(DZIRE_OBD_META.connected)?.state === "on" ? "background:var(--solar-bg);color:var(--solar);" : ""}">${uiIcon("car", 20)}</div>
            ${uiIcon("chevron", 16)}
          </div>
          <div>
            <div class="org-room-title">Dzire (2018)</div>
            <div class="org-room-meta">
              <span class="org-status-dot" style="background:${this._st(DZIRE_OBD_META.connected)?.state === "on" ? "var(--money)" : "var(--ink-dim)"};"></span>
              <span>${Number(this._num(DZIRE_OBD_META.odometer, 38616)).toLocaleString("en-IN")} km · Today ${esc(this._num(DZIRE_OBD_META.todayKm, 0))} km</span>
            </div>
          </div>
        </button>
      </div>
    `;
  }

  _renderNetwork() {
    const panel = this.shadowRoot.querySelector('[data-panel="network"]');
    if (!panel || panel.querySelector("input[type='number']:focus, input[type='text']:focus")) return;
    const n = this._networkMetrics();
    const rebootPending = this._pendingConfirmEid === NETWORK_META.rebootBtn;

    panel.innerHTML = `
      <div class="grid-main">
        <div class="card span-6">
          <div class="card-head">
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="t-ico-box ${n.fcHigh ? "bad" : n.ps5Connected ? "green" : ""}">${uiIcon("gamepad", 18)}</div>
              <div>
                <h2 class="card-title">FC27 Packet Loss &amp; PS5 Watch</h2>
                <div class="card-sub">MAC ${esc(n.ps5Mac)} · Auto 5m TP-Link check · Port :8125</div>
              </div>
            </div>
            <span class="sa-badge ${n.fcHigh ? "bad" : n.fcActive ? "ok" : "muted"}">${esc(n.fcReady)}</span>
          </div>

          <div class="kpi-row">
            <div class="kpi-box">
              <div class="kpi-val" style="color:${n.ps5Connected ? "var(--money)" : "var(--ink-muted)"};">${n.ps5Connected ? "Online" : "Standby"}</div>
              <div class="kpi-label">PS5 Wi-Fi (${esc(n.ps5Ip)})</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-val" style="color:${n.fcLoss >= 1.5 ? "var(--bad)" : n.fcLoss > 0 ? "var(--warn)" : "var(--ink)"};">${n.fcLoss.toFixed(1)}%</div>
              <div class="kpi-label">Packet Loss</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-val">${n.fcPing.toFixed(1)} ms</div>
              <div class="kpi-label">Latency · Jitter ${n.fcJitter.toFixed(1)}ms</div>
            </div>
          </div>

          <div class="btn-row">
            <button class="btn primary" data-fc27-check>${uiIcon("refresh", 15)} Check PS5 &amp; Run Probe</button>
            <button class="btn" data-toggle-opl>${this._showOplFrame ? "Hide Live Proxy Frame" : "Open OpenPacketLoss Frame (:8125)"}</button>
            <a class="btn" href="http://${esc(this._hostIp())}:8125/" target="_blank" rel="noopener">Open in New Tab ↗</a>
          </div>
          <div class="card-sub">Last test: ${esc(n.fcLastTested)} · Runs UDP/ICMP FC27 test only when PlayStation 5 connects to Archer C64</div>
          ${
            this._showOplFrame
              ? `<div class="frame-box" style="margin-top:4px;"><iframe class="opl-frame" style="height:460px;" src="http://${esc(this._hostIp())}:8125/"></iframe></div>`
              : ""
          }
        </div>

        <div class="card span-6">
          <div class="card-head">
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="t-ico-box blue">${uiIcon("router", 18)}</div>
              <div>
                <h2 class="card-title">Living Room · TP-Link Archer C64</h2>
                <div class="card-sub">LAN ${esc(n.lanIp)} · WAN ${esc(n.wanIp)} · Uptime ${esc(n.wanUptime)}</div>
              </div>
            </div>
            <span class="sa-badge ok">${esc(n.totalClients)} Connected</span>
          </div>

          <div class="kpi-row">
            <div class="kpi-box">
              <div class="kpi-val" style="color:var(--sky);">↓ ${esc(n.dlText)}</div>
              <div class="kpi-label">RX ${esc(n.rxGb)} GB</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-val" style="color:var(--purple);">↑ ${esc(n.ulText)}</div>
              <div class="kpi-label">TX ${esc(n.txGb)} GB</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-val">${esc(n.mainClients)} / ${esc(n.iotClients)} / ${esc(n.wiredClients)}</div>
              <div class="kpi-label">Main / IoT / Wired</div>
            </div>
          </div>

          <div class="grid-main" style="gap:8px;">
            ${NETWORK_META.switches
              .map((sw) => {
                const st = this._val(sw.entity, "unavailable");
                const on = st === "on";
                const dis = st === "unavailable" || st === "unknown";
                return `
                  <div class="control-row span-6" style="padding:10px 12px;">
                    <div>
                      <div style="font-weight:600;font-size:0.86rem;">${esc(sw.label)}</div>
                      <div class="card-sub">${esc(sw.band)}</div>
                    </div>
                    <button class="btn ${on ? "primary" : ""}" style="padding:6px 12px;font-size:0.78rem;" data-toggle-entity="${sw.entity}" ${dis ? "disabled" : ""}>
                      ${dis ? "Offline" : on ? "ON" : "OFF"}
                    </button>
                  </div>
                `;
              })
              .join("")}
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span class="card-sub">Guest Wi-Fi clients: ${esc(n.guestClients)}</span>
            <div class="btn-row">
              ${
                rebootPending
                  ? `<button class="btn danger" data-dreame-press="${NETWORK_META.rebootBtn}">Confirm Router Reboot</button>
                     <button class="btn" data-dreame-cancel-confirm>Cancel</button>`
                  : `<button class="btn danger" data-dreame-press="${NETWORK_META.rebootBtn}">Reboot Archer C64</button>`
              }
            </div>
          </div>
        </div>

        <div class="card span-12">
          <div class="card-head">
            <div>
              <h2 class="card-title">Connected LAN &amp; Wi-Fi Clients</h2>
              <div class="card-sub">${n.onlineTrackers} Online · ${Math.max(0, n.trackers.length - n.onlineTrackers)} Offline</div>
            </div>
          </div>
          <div class="presence-grid">
            ${n.trackers
              .map((t) => {
                const online = t.state === "home";
                const name = t.attributes?.friendly_name || t.entity_id.replace("device_tracker.", "");
                const ip = t.attributes?.ip || t.attributes?.ip_address || "";
                return `
                  <div class="presence-pill" style="${online ? "border-color:var(--money-border);color:var(--ink);" : "opacity:0.55;"}">
                    <span class="org-status-dot" style="background:${online ? "var(--money)" : "var(--ink-dim)"};"></span>
                    <strong>${esc(name)}</strong>
                    ${ip ? `<span class="card-sub">${esc(ip)}</span>` : ""}
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      </div>
    `;
    this._bindInteractive(panel);
  }

  _renderPhone() {
    const panel = this.shadowRoot.querySelector('[data-panel="phone"]');
    if (!panel) return;
    const sys = this._systemMetrics();
    panel.innerHTML = `
      <div class="grid-main">
        <div class="card span-4">
          <div class="card-head">
            <h2 class="card-title">OnePlus Nord Server (AC2001)</h2>
            <span class="sa-badge ok">${esc(sys.cpuTempText)} · Up ${esc(sys.uptimeText)}</span>
          </div>
          ${this._renderNordHostKpis(sys, `
            <div class="kpi-box" style="cursor:pointer;" data-more-info="${SYSTEM_META.backupState}">
              <div class="kpi-val">${esc(sys.backupSizeText)}</div>
              <div class="kpi-label">Backup · ${esc(sys.backupState)}</div>
            </div>
          `)}
          <div class="card-sub" style="margin-top:8px;">Load ${esc(sys.loadavg)} · Last Backup: ${esc(sys.backupLastText)}</div>
          <div class="card-sub">Next Auto: ${esc(sys.backupNextText)}</div>
        </div>
        <div class="card span-8">
          <div class="card-head">
            <div>
              <h2 class="card-title">OnePlus Nord — Remote Scrcpy (Owner Only)</h2>
              <div class="card-sub">Live Android screen mirror &amp; control (:8128 · Locked to Owner)</div>
            </div>
            <div class="btn-row">
              <button class="btn" id="scrcpyReloadBtn">Reload</button>
              <button class="btn" id="scrcpyDisconnectBtn">Stop Stream</button>
              <button class="btn primary" id="scrcpyPopoutBtn">Open Full ↗</button>
            </div>
          </div>
          <div class="frame-box" id="scrcpyFrameHost"></div>
        </div>
      </div>
    `;
    panel.querySelector("#scrcpyPopoutBtn")?.addEventListener("click", async () => {
      const url = await this._getOwnerScrcpyUrl();
      if (url) window.open(url, "_blank", "noopener");
    });
    panel.querySelector("#scrcpyReloadBtn")?.addEventListener("click", () => this._loadScrcpyFrame(true));
    panel.querySelector("#scrcpyDisconnectBtn")?.addEventListener("click", () => {
      const fh = panel.querySelector("#scrcpyFrameHost");
      if (fh) fh.innerHTML = `<div style="padding:32px;text-align:center;color:var(--ink-muted);">Stream paused. Click Reload to resume.</div>`;
      this._scrcpyLoaded = false;
    });
    if (this._activeTab === "phone" && !this._scrcpyLoaded) {
      this._loadScrcpyFrame(false);
    }
  }

  _openSheet(sheetId) {
    this._activeSheet = sheetId;
    this._renderSheetContent();
    this.shadowRoot.getElementById("sheetBackdrop")?.classList.add("open");
  }

  _closeSheet() {
    this._activeSheet = null;
    this.shadowRoot.getElementById("sheetBackdrop")?.classList.remove("open");
  }

  _renderSheetContent() {
    const backdrop = this.shadowRoot.getElementById("sheetBackdrop");
    const panel = this.shadowRoot.getElementById("sheetPanel");
    if (!backdrop || !panel || !this._activeSheet) return;
    if (panel.querySelector("input[type='number']:focus, input[type='text']:focus, input[type='url']:focus, select:focus")) return;

    const id = this._activeSheet;
    let title = "";
    let body = "";

    if (id === "bedroom") {
      const m = this._switchMetrics();
      const bkSt = this._val(BEDROOM_4GANG_META.backlight, "unavailable");
      const initObj = this._st(BEDROOM_4GANG_META.initialState);
      const initVal = initObj?.state || "memory";
      const initOpts = initObj?.attributes?.options || ["off", "on", "memory"];
      title = "Bedroom Upstairs";
      body = `
        <div class="sheet-inner-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>${m.activeCount}/4 Active · ${m.totalLiveW.toFixed(0)} W</strong>
            <span class="sa-badge muted">${m.todayKwh.toFixed(2)} kWh · ₹${m.todayCost.toFixed(2)}</span>
          </div>
          <div class="switch-grid">
            ${m.items
              .map(
                (sw) => `
              <button class="tile-btn ${sw.isOn ? "on" : ""} ${sw.over1h ? "over1h" : ""}" data-toggle-entity="${sw.entity}" ${sw.unavail ? "disabled" : ""}>
                <div class="tile-top">${uiIcon(sw.kind === "fan" ? "fan" : sw.kind === "power" ? "power" : "bulb", 18)}<span class="sa-badge ${sw.isOn ? "ok" : "muted"}">${sw.watts}W</span></div>
                <div><div class="tile-name">${esc(sw.name)}</div><div class="tile-state">${sw.isOn ? `On · ${fmtDurationMins(sw.onMins)}` : "Off"}</div></div>
              </button>`
              )
              .join("")}
          </div>
          <div class="control-row">
            <span>Switch Plate Backlight</span>
            <button class="btn ${bkSt === "on" ? "primary" : ""}" data-toggle-entity="${BEDROOM_4GANG_META.backlight}">${bkSt === "on" ? "LED On" : "LED Off"}</button>
          </div>
          <div class="control-row">
            <span>Power-On Restore</span>
            <select class="clean-select" data-select-entity="${BEDROOM_4GANG_META.initialState}">
              ${initOpts.map((o) => `<option value="${esc(o)}" ${o === initVal ? "selected" : ""}>${esc(o)}</option>`).join("")}
            </select>
          </div>
        </div>
        <button class="btn primary" style="width:100%;" data-jump-tab="devices" data-close-sheet>Open Full Calibration &amp; Alerts →</button>
      `;
    } else if (id === "fan") {
      const f = this._mainFanState();
      const fanPct = f.isOn ? f.pct : 0;
      title = "Main Fan & Light";
      body = `
        <div class="sheet-inner-card">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:12px;">
              <div class="org-tile-icon" style="${f.isOn ? "background:var(--accent-bg);color:var(--accent);" : ""}">${uiIcon("fan", 20)}</div>
              <div>
                <div style="font-size:1.35rem;font-weight:700;">${fanPct}%</div>
                <div class="card-sub">${f.isOn ? esc(f.mode) : "Off"} · Light ${esc(f.lightLabel)}</div>
              </div>
            </div>
            <button class="btn ${f.isOn ? "primary" : ""}" data-toggle-entity="${MAIN_FAN_META.fan}">${f.isOn ? "Power On" : "Turn On"}</button>
          </div>
          <div class="slider-track" style="height:16px;">
            <div class="slider-fill" style="width:${fanPct}%;"></div>
            <input class="slider-range" type="range" min="0" max="100" step="20" value="${fanPct}" data-fan-slider="${MAIN_FAN_META.fan}" />
          </div>
          <div class="dev-section-label">Speed Levels</div>
          <div class="seg-group">
            ${MAIN_FAN_META.speeds.map((p, i) => `<button class="seg-btn ${f.isOn && f.speedIdx === i + 1 ? "active" : ""}" style="flex:1;" data-fan-pct="${p}" data-entity="${MAIN_FAN_META.fan}">${i + 1}</button>`).join("")}
          </div>
          <div class="dev-section-label">Preset Mode</div>
          <div class="seg-group">
            ${f.modes.map((m) => `<button class="seg-btn ${f.isOn && f.mode === m ? "active" : ""}" data-fan-mode="${esc(m)}" data-entity="${MAIN_FAN_META.fan}">${esc(m)}</button>`).join("")}
          </div>
          <div class="dev-section-label">Fan Light &amp; Timer</div>
          <div class="seg-group">
            ${MAIN_FAN_META.lightLevels.map((l) => `<button class="seg-btn ${f.activeBri === l.brightness ? "active" : ""}" data-light-level="${l.brightness}" data-entity="${MAIN_FAN_META.light}">${esc(l.label)}</button>`).join("")}
          </div>
          <div class="seg-group">
            ${MAIN_FAN_META.timerOptions.map((t) => `<button class="seg-btn ${f.timerVal === t.value ? "active" : ""}" data-select-option="${t.value}" data-entity="${MAIN_FAN_META.timer}">${esc(t.label)}</button>`).join("")}
          </div>
        </div>
      `;
    } else if (id === "vacuum") {
      const d = this._dreameState();
      const c = this._coredyVacuumState();
      const dis = d.unavail ? "disabled" : "";
      title = "Vacuum Cleaners";
      body = `
        <div class="sheet-inner-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="org-tile-icon">${uiIcon("vacuum", 20)}</div>
              <div>
                <div style="font-weight:700;">DreameBot F9 Pro</div>
                <div class="card-sub">${esc(d.label)} · ${esc(d.room)} · ${esc(d.area)} m²</div>
              </div>
            </div>
            <div style="text-align:right;">
              <strong style="font-size:1.1rem;">${esc(d.batt)}%</strong>
              <div class="card-sub">Battery</div>
            </div>
          </div>
          <div class="btn-row">
            <button class="btn primary" style="flex:1;" data-vac-svc="${d.st === "cleaning" ? "pause" : "start"}" data-entity="${DREAME_F9_META.vacuum}" ${dis}>${d.st === "cleaning" ? "Pause" : "Start Clean"}</button>
            <button class="btn" data-vac-svc="return_to_base" data-entity="${DREAME_F9_META.vacuum}" ${dis}>${uiIcon("dock", 16)}</button>
            <button class="btn" data-vac-svc="locate" data-entity="${DREAME_F9_META.vacuum}" ${dis}>${uiIcon("locate", 16)}</button>
          </div>
          <div class="dev-section-label">Suction Level</div>
          <div class="seg-group">
            ${d.suctionOpts.map((s) => `<button class="seg-btn ${d.suction === s ? "active" : ""}" style="flex:1;" data-select-option="${esc(s)}" data-entity="${DREAME_F9_META.suction}" ${dis}>${esc(s)}</button>`).join("")}
          </div>
          ${
            d.rooms.length
              ? `<div class="dev-section-label">Quick Room Clean</div>
                 <div class="seg-group">${d.rooms.map((r) => `<button class="seg-btn ${this._dreameSelectedRooms.has(String(r.room_id)) ? "active" : ""}" data-dreame-room="${esc(String(r.room_id))}">${esc(r.name || `Room ${r.room_id}`)}</button>`).join("")}</div>
                 ${this._dreameSelectedRooms.size ? `<button class="btn primary" data-dreame-clean-rooms>Clean Selected (${this._dreameSelectedRooms.size})</button>` : ""}`
              : ""
          }
        </div>
        <div class="sheet-inner-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-weight:700;">Coredy R400 (Bedroom)</div>
              <div class="card-sub">${esc(c.statusLabel)} · Battery ${esc(c.batt)}%</div>
            </div>
            <div class="btn-row">
              <button class="btn primary" data-vac-svc="${c.isCleaning ? "pause" : "start"}" data-entity="${COREDY_VACUUM_META.vacuum}">${c.isCleaning ? "Pause" : "Start"}</button>
              <button class="btn" data-vac-svc="return_to_base" data-entity="${COREDY_VACUUM_META.vacuum}">Dock</button>
            </div>
          </div>
        </div>
        <button class="btn primary" style="width:100%;" data-jump-tab="devices" data-close-sheet>Open Live 3D LiDAR Map &amp; History →</button>
      `;
    } else if (id === "network") {
      const n = this._networkMetrics();
      title = "Archer C64 & FC27 PS5";
      body = `
        <div class="sheet-inner-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-weight:700;">PS5 FC27 Monitor</div>
              <div class="card-sub">${esc(n.ps5Mac)} · ${n.ps5Connected ? esc(n.ps5Ip) : "Standby (5m watch)"}</div>
            </div>
            <span class="sa-badge ${n.fcHigh ? "bad" : n.fcActive ? "ok" : "muted"}">${esc(n.fcReady)}</span>
          </div>
          <div class="kpi-row">
            <div class="kpi-box"><div class="kpi-val">${n.fcLoss.toFixed(1)}%</div><div class="kpi-label">Loss</div></div>
            <div class="kpi-box"><div class="kpi-val">${n.fcPing.toFixed(1)} ms</div><div class="kpi-label">Latency</div></div>
            <div class="kpi-box"><div class="kpi-val">${n.fcJitter.toFixed(1)} ms</div><div class="kpi-label">Jitter</div></div>
          </div>
          <button class="btn primary" style="width:100%;" data-fc27-check>${uiIcon("refresh", 15)} Check PS5 &amp; Probe Now</button>
        </div>
        <div class="sheet-inner-card">
          <div style="font-weight:700;">Wi-Fi Radios (${esc(n.totalClients)} clients)</div>
          ${NETWORK_META.switches.slice(0, 4).map((sw) => {
            const on = this._val(sw.entity) === "on";
            return `<div class="control-row" style="padding:9px 12px;"><span>${esc(sw.label)}</span><button class="btn ${on ? "primary" : ""}" style="padding:5px 12px;" data-toggle-entity="${sw.entity}">${on ? "ON" : "OFF"}</button></div>`;
          }).join("")}
        </div>
        <button class="btn" style="width:100%;" data-jump-tab="network" data-close-sheet>Open Full Network &amp; Proxy View →</button>
      `;
    } else {
      const sys = this._systemMetrics();
      const modeLbl = this._uiModePref === "auto" ? "Auto (Tunet Desktop / Origami Mobile)" : this._uiModePref === "tunet" ? "Forced Tunet Desktop" : "Forced Origami Mobile";
      title = id === "system" ? "OnePlus Nord Server & Backups" : "Dashboard & All Views";
      body = `
        <div class="sheet-inner-card">
          ${this._renderNordHostKpis(sys, `
            <div class="kpi-box" style="cursor:pointer;" data-more-info="${SYSTEM_META.backupState}">
              <div class="kpi-val">${esc(sys.backupSizeText)}</div>
              <div class="kpi-label">Backup (${esc(sys.backupState)})</div>
            </div>
          `)}
          <div class="card-sub" style="margin-top:8px;">${esc(sys.model)} · Uptime ${esc(sys.uptimeText)} · Load ${esc(sys.loadavg)}</div>
          <div class="card-sub">Last Backup: ${esc(sys.backupLastText)} · Next: ${esc(sys.backupNextText)}</div>
        </div>
        <div class="sheet-inner-card">
          <div class="dev-section-label">Navigate Sections</div>
          <div class="btn-row">
            <button class="btn" style="flex:1;" data-jump-tab="analysis" data-close-sheet>BESCOM, OCR &amp; AC Sim</button>
            <button class="btn" style="flex:1;" data-jump-tab="network" data-close-sheet>Router &amp; FC27</button>
            ${this._isOwnerUser() ? `<button class="btn primary" style="width:100%;" data-jump-tab="phone" data-close-sheet>Owner: Open Live Phone Scrcpy</button>` : ""}
          </div>
        </div>
        <div class="sheet-inner-card">
          <div class="control-row" style="padding:10px 12px;">
            <div>
              <div style="font-weight:600;">Appearance Theme</div>
              <div class="card-sub">${this._themeMode === "dark" ? "Dark mode" : "Light mode"}</div>
            </div>
            <button class="btn" data-toggle-theme>${uiIcon(this._themeMode === "dark" ? "solar" : "moon", 15)} Switch to ${this._themeMode === "dark" ? "Light" : "Dark"}</button>
          </div>
          <div class="control-row" style="padding:10px 12px;">
            <div>
              <div style="font-weight:600;">Layout Profile</div>
              <div class="card-sub">${esc(modeLbl)}</div>
            </div>
            <button class="btn" data-cycle-ui-mode>${uiIcon("grid", 15)} Cycle Mode</button>
          </div>
        </div>
      `;
    }

    panel.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="sheet-head">
        <h3 class="sheet-title">${esc(title)}</h3>
        <button class="icon-btn" data-close-sheet aria-label="Close">${uiIcon("close", 18)}</button>
      </div>
      ${body}
    `;
    this._bindInteractive(panel);
    this._bindSolarInteractions(panel);
  }
  async _ensureSolarData(force = false) {
    if (!this._hass || this._solarFetching) return;
    const now = Date.now();
    if (!force && this._solarHistoryCache && now - this._solarHistoryCache.fetchedAt < 120000) {
      return;
    }
    this._solarFetching = true;
    try {
      const dNow = new Date();
      const start24h = new Date(dNow.getTime() - 24 * 3600 * 1000).toISOString();
      const todayStart = new Date(dNow.getFullYear(), dNow.getMonth(), dNow.getDate(), 5, 0, 0);
      if (dNow < todayStart) todayStart.setDate(todayStart.getDate() - 1);
      const startTodayIso = todayStart.toISOString();
      const start14d = new Date(dNow.getTime() - 14 * 86400000).toISOString();
      const start60d = new Date(dNow.getTime() - 60 * 86400000).toISOString();
      const start12m = new Date(dNow.getFullYear(), dNow.getMonth() - 11, 1).toISOString();

      const histEntities = [
        "sensor.solar_power_watts",
        "sensor.home_power_watts",
        "sensor.grid_export_power_watts",
      ].join(",");
      const dayEnergyEntities = [
        "sensor.solar_production_daily",
        "sensor.solar_self_consumed_units_today",
        "sensor.solar_export_units_today",
      ].join(",");

      const [histRes, dayEnergyRes, dailyStatsRes, stats60dRes, hourlyStatsRes, monthlyStatsRes, weatherFcRes] = await Promise.allSettled([
        this._hass.callApi(
          "GET",
          `history/period/${encodeURIComponent(start24h)}?filter_entity_id=${histEntities}&minimal_response&no_attributes`
        ),
        this._hass.callApi(
          "GET",
          `history/period/${encodeURIComponent(startTodayIso)}?filter_entity_id=${dayEnergyEntities}&minimal_response&no_attributes`
        ),
        this._hass.callWS({
          type: "recorder/statistics_during_period",
          start_time: start14d,
          period: "day",
          statistic_ids: [
            "sensor.solar_production_daily",
            "sensor.roof_gosungrow_getpslist_gosungrow_getpslist_gosungrow_today_energy",
            "sensor.roof_gosungrow_YOUR_PLANT_ID_sungrow_gosungrow_today_energy",
            "sensor.solar_power_watts",
            "sensor.solar_cached_day_eq_hours",
          ],
          types: ["max", "state", "mean"],
        }),
        this._hass.callWS({
          type: "recorder/statistics_during_period",
          start_time: start60d,
          period: "day",
          statistic_ids: [
            "sensor.solar_production_daily",
            "sensor.roof_gosungrow_getpslist_gosungrow_getpslist_gosungrow_today_energy",
            "sensor.roof_gosungrow_YOUR_PLANT_ID_sungrow_gosungrow_today_energy",
            "sensor.solar_power_watts",
            "sensor.roof_gosungrow_YOUR_PLANT_ID_sungrow_gosungrow_day_eq_hours",
          ],
          types: ["max", "state", "mean"],
        }),
        this._hass.callWS({
          type: "recorder/statistics_during_period",
          start_time: start60d,
          period: "hour",
          statistic_ids: ["sensor.solar_power_watts"],
          types: ["max", "mean"],
        }),
        this._hass.callWS({
          type: "recorder/statistics_during_period",
          start_time: start12m,
          period: "month",
          statistic_ids: [
            "sensor.solar_monthly_generated",
            "sensor.roof_gosungrow_YOUR_PLANT_ID_sungrow_gosungrow_month_energy",
            "sensor.solar_yearly_generated",
          ],
          types: ["max", "state"],
        }),
        this._hass.callWS({
          type: "call_service",
          domain: "weather",
          service: "get_forecasts",
          service_data: { type: "hourly" },
          target: { entity_id: "weather.forecast_home" },
          return_response: true,
        }),
      ]);

      const histMap = {};
      if (histRes.status === "fulfilled" && Array.isArray(histRes.value)) {
        for (const arr of histRes.value) {
          if (Array.isArray(arr) && arr[0]?.entity_id) histMap[arr[0].entity_id] = arr;
        }
      }
      const dayMap = {};
      if (dayEnergyRes.status === "fulfilled" && Array.isArray(dayEnergyRes.value)) {
        for (const arr of dayEnergyRes.value) {
          if (Array.isArray(arr) && arr[0]?.entity_id) dayMap[arr[0].entity_id] = arr;
        }
      }

      this._solarHistoryCache = {
        fetchedAt: Date.now(),
        powerBins: this._bucketSeries(
          [
            { key: "pv", rows: histMap["sensor.solar_power_watts"] || [], fallback: this._num("sensor.solar_power_watts", 0) },
            { key: "home", rows: histMap["sensor.home_power_watts"] || [], fallback: this._num("sensor.home_power_watts", 0) },
            { key: "grid", rows: histMap["sensor.grid_export_power_watts"] || [], fallback: this._num("sensor.grid_export_power_watts", 0) },
          ],
          Date.parse(start24h),
          dNow.getTime(),
          32
        ),
        todayBins: this._bucketSeries(
          [
            { key: "gen", rows: dayMap["sensor.solar_production_daily"] || [], fallback: this._num("sensor.solar_production_daily", 0) },
            { key: "self", rows: dayMap["sensor.solar_self_consumed_units_today"] || [], fallback: this._num("sensor.solar_self_consumed_units_today", 0) },
            { key: "exp", rows: dayMap["sensor.solar_export_units_today"] || [], fallback: this._num("sensor.solar_export_units_today", 0) },
          ],
          todayStart.getTime(),
          dNow.getTime(),
          24
        ),
        dailyStats: dailyStatsRes.status === "fulfilled" ? dailyStatsRes.value || {} : {},
        stats60d: stats60dRes.status === "fulfilled" ? stats60dRes.value || {} : {},
        hourlyPowerStats: hourlyStatsRes.status === "fulfilled" ? (hourlyStatsRes.value?.["sensor.solar_power_watts"] || []) : [],
        monthlyStats: monthlyStatsRes.status === "fulfilled" ? monthlyStatsRes.value || {} : {},
        weatherForecast: weatherFcRes.status === "fulfilled" ? (weatherFcRes.value?.response?.["weather.forecast_home"]?.forecast || []) : [],
      };
    } catch (_e) {
      // Keep previous cache on transient error
    } finally {
      this._solarFetching = false;
      if (this._activeTab === "solar" || this._activeTab === "analysis") {
        this._lastSig[this._activeTab] = "";
        this._update();
      }
    }
  }

  _bucketSeries(seriesList, startMs, endMs, count) {
    const span = Math.max(60000, endMs - startMs);
    const step = span / count;
    const parsed = seriesList.map((s) => {
      const pts = [];
      for (const r of s.rows || []) {
        const ts = Date.parse(r.last_changed || r.last_updated || "");
        const v = parseFloat(r.state);
        if (Number.isFinite(ts) && Number.isFinite(v)) pts.push({ ts, v });
        else if (Number.isFinite(ts)) pts.push({ ts, v: 0 });
      }
      pts.sort((a, b) => a.ts - b.ts);
      return { key: s.key, pts, fallback: s.fallback || 0 };
    });

    const out = [];
    for (let i = 0; i <= count; i++) {
      const t = startMs + i * step;
      const d = new Date(t);
      const label = d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
      const row = { t, label };
      for (const s of parsed) {
        let val = 0;
        if (s.pts.length > 0) {
          for (let j = s.pts.length - 1; j >= 0; j--) {
            if (s.pts[j].ts <= t) {
              val = s.pts[j].v;
              break;
            }
          }
        } else if (i === count) {
          val = s.fallback;
        }
        row[s.key] = val;
      }
      out.push(row);
    }
    return out;
  }

  _fmtPower(w) {
    const n = Math.max(0, Number(w) || 0);
    return n >= 1000 ? `${(n / 1000).toFixed(2)} kW` : `${n.toFixed(0)} W`;
  }

  _solarFlowSvg({ solarW, dailyKwh, monthGen, latestBill }) {
    const pvActive = solarW > 5;
    const pvStroke = pvActive ? "#f59e0b" : "rgba(148,163,184,0.45)";
    const swLiveW = this._num("sensor.bedroom_switches_power", 0);
    const hasBill = Boolean(latestBill && latestBill.export_kwh != null);
    const billLabel = hasBill ? `${latestBill.bill_month || "Bill"}: ${latestBill.export_kwh} kWh` : "Bill Ledger";
    const billSub = hasBill ? `Imp ${latestBill.import_kwh ?? "--"} · Net +${latestBill.net_export_kwh ?? 0} kWh` : "No live export meter";
    const reduceMotion = typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

    return `
      <div class="sg-flow-stage">
        <svg class="sg-flow-svg" viewBox="0 0 640 315" role="img" aria-label="On-grid Solar Inverter Real Telemetry">
          <defs>
            <filter id="sgGlowAmber" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <path id="pathPvBus" d="M 320 116 L 320 184" />
            <path id="pathBusGrid" d="M 320 184 Q 210 198 166 226" />
            <path id="pathBusHome" d="M 320 184 Q 430 198 474 226" />
          </defs>

          <!-- Base tracks -->
          <use href="#pathPvBus" class="sg-edge-base" />
          <use href="#pathBusGrid" class="sg-edge-base" stroke-dasharray="5 5" />
          <use href="#pathBusHome" class="sg-edge-base" stroke-dasharray="5 5" />

          <!-- Active PV generation feed -->
          ${pvActive ? `<use href="#pathPvBus" class="sg-edge-active" stroke="#f59e0b" stroke-width="3.8" />` : ""}
          ${!reduceMotion && pvActive ? `<circle r="4.2" fill="#fbbf24"><animateMotion dur="1.4s" repeatCount="indefinite"><mpath href="#pathPvBus" /></animateMotion></circle>` : ""}

          <!-- Real Inverter AC Output Badge -->
          <g transform="translate(320, 178)">
            <rect x="-92" y="-13" width="184" height="26" rx="13" fill="rgba(12,16,26,0.94)" stroke="${pvActive ? "rgba(245,158,11,0.6)" : "rgba(148,163,184,0.28)"}" />
            <text class="sg-pill-text" fill="#fde68a">AC Inverter Output · ${esc(this._fmtPower(solarW))}</text>
          </g>

          <g transform="translate(320, 266)">
            <rect x="-132" y="-12" width="264" height="24" rx="12" fill="rgba(12,16,26,0.92)" stroke="rgba(148,163,184,0.28)" />
            <text class="sg-pill-text" fill="#cbd5e1">No CT Clamp (has_ammeter=0) · Live Split N/A</text>
          </g>

          <!-- PV Node (Top Center) -->
          <g class="sg-node-btn" transform="translate(320, 76)" data-more-info="sensor.solar_power_watts">
            <text y="-51" class="sg-node-label">Roof PV (Sungrow SG3.0RS) · ${dailyKwh.toFixed(2)} kWh today</text>
            <circle r="40" class="sg-node-fill" />
            <circle r="40" class="sg-node-ring" stroke="${pvStroke}" ${pvActive ? 'filter="url(#sgGlowAmber)"' : ""} />
            <g transform="translate(0, -13)" fill="none" stroke="#fbbf24" stroke-width="1.9" stroke-linecap="round">
              <circle cx="0" cy="0" r="5.5" />
              <path d="M0-10V-8M0 8V10M-10 0H-8M8 0H10M-7-7l1.5 1.5M5.5 5.5L7 7M7-7L5.5-5.5M-5.5 5.5L-7 7" />
            </g>
            <text y="10" class="sg-chip-text" fill="#f9fafb">${esc(this._fmtPower(solarW))}</text>
          </g>

          <!-- BESCOM Bi-Directional Bill Node (Bottom Left) -->
          <g class="sg-node-btn" transform="translate(132, 232)" data-more-info="sensor.bescom_bills_ledger">
            <circle r="38" class="sg-node-fill" />
            <circle r="38" class="sg-node-ring" stroke="rgba(96,165,250,0.65)" />
            <g transform="translate(0, -11)" fill="none" stroke="#93c5fd" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M-7 10L0-10L7 10M-9 -2H9M-5 4H5M-4 -7H4" />
            </g>
            <text y="13" class="sg-chip-text" fill="#f9fafb">${hasBill ? `${latestBill.export_kwh} kWh` : `${monthGen.toFixed(1)} kWh`}</text>
            <text y="53" class="sg-node-label">${esc(billLabel)}</text>
            <text y="67" class="sg-axis" text-anchor="middle">${esc(billSub)}</text>
          </g>

          <!-- Home Load Node (Bottom Right) -->
          <g class="sg-node-btn" transform="translate(508, 232)" data-more-info="sensor.bedroom_switches_power">
            <circle r="38" class="sg-node-fill" />
            <circle r="38" class="sg-node-ring" stroke="rgba(148,163,184,0.45)" />
            <g transform="translate(0, -11)" fill="none" stroke="#7dd3fc" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M-9 1L0-8L9 1M-6 -1V9H6V-1" />
            </g>
            <text y="13" class="sg-chip-text" fill="#f9fafb">No CT</text>
            <text y="53" class="sg-node-label">Home Self-Use N/A</text>
            <text y="67" class="sg-axis" text-anchor="middle">Bedroom Sw: ${swLiveW.toFixed(0)} W</text>
          </g>
        </svg>
      </div>
    `;
  }

  _buildLineChartSvg(chartId, bins, series, unit) {
    if (!bins || bins.length === 0) {
      return `<div class="card-sub" style="padding:28px;text-align:center;">Waiting for Home Assistant history data...</div>`;
    }
    const W = 680;
    const H = 205;
    const padL = 44;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    let rawMax = 0;
    for (const b of bins) {
      for (const s of series) {
        if ((b[s.key] || 0) > rawMax) rawMax = b[s.key];
      }
    }
    const { axisMax: maxVal, ticks: yTicks } = niceChartScale(rawMax, 4);

    const xAt = (idx) => padL + (idx / Math.max(1, bins.length - 1)) * plotW;
    const yAt = (v) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;

    let gridSvg = "";
    for (const val of yTicks) {
      const y = yAt(val);
      gridSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="sg-gridline" />`;
      gridSvg += `<text x="${padL - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="sg-axis">${fmtAxisTick(val)}</text>`;
    }

    const stepX = Math.max(1, Math.floor(bins.length / 6));
    let xLabels = "";
    for (let i = 0; i < bins.length; i += stepX) {
      xLabels += `<text x="${xAt(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" class="sg-axis">${esc(bins[i].label)}</text>`;
    }

    let pathsSvg = "";
    series.forEach((s, si) => {
      const pts = bins.map((b, i) => `${xAt(i).toFixed(1)},${yAt(b[s.key] || 0).toFixed(1)}`).join(" ");
      if (si === 0) {
        const areaPts = `${padL},${padT + plotH} ${pts} ${xAt(bins.length - 1).toFixed(1)},${padT + plotH}`;
        pathsSvg += `<polygon points="${areaPts}" fill="${s.color}" fill-opacity="0.11" />`;
      }
      pathsSvg += `<polyline fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${pts}" />`;
    });

    const hoverPayload = esc(
      JSON.stringify(
        bins.map((b) => ({
          label: b.label,
          vals: series.map((s) => ({ name: s.name, color: s.color, v: Number(b[s.key] || 0) })),
        }))
      )
    );

    const legend = series
      .map(
        (s) =>
          `<span class="sg-legend-item"><span style="width:9px;height:9px;border-radius:3px;background:${s.color};display:inline-block;"></span>${esc(s.name)}</span>`
      )
      .join("");

    return `
      <div class="sg-chart-wrap" tabindex="0" role="group" aria-label="${esc(chartId)} chart — use arrow keys or touch to inspect points" data-sg-chart="${esc(chartId)}" data-sg-unit="${esc(unit)}" data-sg-points="${hoverPayload}">
        <svg class="sg-chart-svg" viewBox="0 0 ${W} ${H}">
          ${gridSvg}
          ${xLabels}
          ${pathsSvg}
          <line class="sg-hover-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="rgba(255,255,255,0.28)" stroke-dasharray="3 3" style="display:none;" />
        </svg>
        <div class="sg-tip hidden"></div>
        <div class="sg-legend">${legend}</div>
      </div>
    `;
  }

  _getSummaryBars(period, basePct) {
    const cache = this._solarHistoryCache || {};
    const ratio = Math.min(1, Math.max(0, basePct / 100));
    const liveDaily = this._num("sensor.solar_production_daily", 0);
    const liveMonth = this._num("sensor.solar_monthly_generated", 0);
    const liveYear = this._num("sensor.solar_yearly_generated", 0);

    const parseDate = (v) => (typeof v === "number" && v < 1e11 ? new Date(v * 1000) : new Date(v));

    if (period === "day") {
      const dailyMap = new Map();
      const sids = [
        "sensor.solar_production_daily",
        "sensor.roof_gosungrow_getpslist_gosungrow_getpslist_gosungrow_today_energy",
        "sensor.roof_gosungrow_YOUR_PLANT_ID_sungrow_gosungrow_today_energy",
      ];
      for (const sid of sids) {
        for (const r of cache.dailyStats?.[sid] || []) {
          const d = parseDate(r.start);
          if (Number.isNaN(d.getTime())) continue;
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          const val = Math.max(0, Number(r.max ?? r.state ?? 0) || 0);
          dailyMap.set(key, Math.max(dailyMap.get(key) || 0, val));
        }
      }
      const todayKey = (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      })();
      dailyMap.set(todayKey, Math.max(dailyMap.get(todayKey) || 0, liveDaily));

      return Array.from(dailyMap.entries())
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .slice(-14)
        .map(([k, gen]) => {
          const d = new Date(`${k}T00:00:00`);
          const label = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
          const morning = +(gen * ratio).toFixed(2);
          const exp = +Math.max(0, gen - morning).toFixed(2);
          return { label, gen: +gen.toFixed(2), morning, exp };
        });
    }

    if (period === "month") {
      const monMap = new Map();
      const sids = [
        "sensor.solar_monthly_generated",
        "sensor.roof_gosungrow_YOUR_PLANT_ID_sungrow_gosungrow_month_energy",
      ];
      for (const sid of sids) {
        for (const r of cache.monthlyStats?.[sid] || []) {
          const d = parseDate(r.start);
          if (Number.isNaN(d.getTime())) continue;
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
          const val = Math.max(0, Number(r.max ?? r.state ?? 0) || 0);
          monMap.set(key, Math.max(monMap.get(key) || 0, val));
        }
      }
      const now = new Date();
      const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      monMap.set(curKey, Math.max(monMap.get(curKey) || 0, liveMonth));

      return Array.from(monMap.entries())
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .slice(-12)
        .map(([k, gen]) => {
          const d = new Date(`${k}-01T00:00:00`);
          const label = d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
          const morning = +(gen * ratio).toFixed(1);
          const exp = +Math.max(0, gen - morning).toFixed(1);
          return { label, gen: +gen.toFixed(1), morning, exp };
        });
    }

    // Year view
    const yrMap = new Map();
    for (const r of cache.monthlyStats?.["sensor.solar_yearly_generated"] || []) {
      const d = parseDate(r.start);
      if (Number.isNaN(d.getTime())) continue;
      const key = String(d.getFullYear());
      const val = Math.max(0, Number(r.max ?? r.state ?? 0) || 0);
      yrMap.set(key, Math.max(yrMap.get(key) || 0, val));
    }
    const curYear = String(new Date().getFullYear());
    yrMap.set(curYear, Math.max(yrMap.get(curYear) || 0, liveYear));

    return Array.from(yrMap.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([label, gen]) => {
        const morning = +(gen * ratio).toFixed(1);
        const exp = +Math.max(0, gen - morning).toFixed(1);
        return { label, gen: +gen.toFixed(1), morning, exp };
      });
  }

  _buildSummaryBarChart(chartId, bars) {
    if (!bars || bars.length === 0) {
      return `<div class="card-sub" style="padding:28px;text-align:center;">No recorder history available for this period yet.</div>`;
    }
    const W = 680;
    const H = 225;
    const padL = 46;
    const padR = 14;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    let rawMax = 0;
    for (const b of bars) rawMax = Math.max(rawMax, b.gen);
    const { axisMax: maxVal, ticks: yTicks } = niceChartScale(rawMax, 4);

    const yAt = (v) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;
    let gridSvg = "";
    for (const val of yTicks) {
      const y = yAt(val);
      gridSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="sg-gridline" />`;
      gridSvg += `<text x="${padL - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="sg-axis">${fmtAxisTick(val)}</text>`;
    }

    const groupW = plotW / bars.length;
    const barW = Math.min(28, Math.max(8, groupW * 0.56));

    let barsSvg = "";
    bars.forEach((b, i) => {
      const cx = padL + groupW * (i + 0.5);
      const y = yAt(b.gen);
      const h = Math.max(1, padT + plotH - y);
      const x = cx - barW / 2;
      barsSvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="#f59e0b" />`;
      if (bars.length <= 10 || i % 2 === 0 || i === bars.length - 1) {
        barsSvg += `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" class="sg-axis">${esc(b.label)}</text>`;
      }
    });

    const hoverPayload = esc(
      JSON.stringify(
        bars.map((b) => ({
          label: b.label,
          vals: [{ name: "Generated (API)", color: "#f59e0b", v: b.gen }],
        }))
      )
    );

    return `
      <div class="sg-chart-wrap" tabindex="0" role="group" aria-label="${esc(chartId)} bar chart — use arrow keys or touch to inspect periods" data-sg-chart="${esc(chartId)}" data-sg-mode="bar" data-sg-unit="kWh" data-sg-points="${hoverPayload}">
        <svg class="sg-chart-svg" viewBox="0 0 ${W} ${H}">
          ${gridSvg}
          ${barsSvg}
          <line class="sg-hover-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="rgba(255,255,255,0.28)" stroke-dasharray="3 3" style="display:none;" />
        </svg>
        <div class="sg-tip hidden"></div>
        <div class="sg-legend">
          <span class="sg-legend-item"><span style="width:9px;height:9px;border-radius:3px;background:#f59e0b;display:inline-block;"></span>Generated (Sungrow API)</span>
        </div>
      </div>
    `;
  }

  _buildBescomUploadBoxHtml(prefix = "sg") {
    const inpId = prefix === "sg" ? "bescomBillFileInput" : "saBillFileInput";
    return `
      <div class="control-row" data-bescom-upload="${esc(prefix)}" style="flex-wrap:wrap;gap:12px;border-color:rgba(96,165,250,0.28);background:rgba(59,130,246,0.06);" title="Automatically extracts Import, Export, SRTPV Generation, Fixed Charge & Credit Balance to the HA BESCOM Ledger">
        <div>
          <div style="font-weight:600;">Upload BESCOM Bill PDF / Photo</div>
          <div class="card-sub">PDF-Text / OCR · Ledger :8129</div>
        </div>
        <div class="sg-meter-inline">
          <input id="${inpId}" data-bescom-file type="file" accept=".pdf,image/*" style="max-width:225px;font-size:0.8rem;color:#cbd5e1;" />
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.8rem;color:#cbd5e1;cursor:pointer;">
            <input data-bescom-apply type="checkbox" checked />
            Apply to Calculator
          </label>
          <button class="btn primary" data-bescom-btn>Upload &amp; OCR Bill</button>
        </div>
        <div data-bescom-status class="card-sub" style="width:100%;"></div>
      </div>
    `;
  }
  _renderSolarBescomCard(d) {
    const prevRdg = this._num("input_number.bescom_meter_import_prev", 403);
    const currRdg = this._num("input_number.bescom_meter_import_curr", 569);
    const meterDiff = Math.max(0, +(currRdg - prevRdg).toFixed(2));
    const expPrevRdg = this._num("input_number.bescom_meter_export_prev", 724);
    const expCurrRdg = this._num("input_number.bescom_meter_export_curr", 1002);
    const expMeterDiff = Math.max(0, +(expCurrRdg - expPrevRdg).toFixed(2));
    const hasStaleMeterExp = d.meterExport > 0 && d.meterExport > d.monthGen;
    const hasRealExport = d.meterExport > 0 && d.monthGen > 0 && d.meterExport <= d.monthGen;
    const derivedMorningPct = hasRealExport ? Math.max(0, ((d.monthGen - d.meterExport) / d.monthGen) * 100) : d.basePct;
    const isSurplus = d.exportMonth > d.nightImport;
    const grossExport = +(d.exportMonth - d.nightImport).toFixed(2);
    const paybackInr = isSurplus ? +(grossExport * d.expRate).toFixed(2) : 0;
    const netImport = !isSurplus ? +(d.nightImport - d.exportMonth).toFixed(2) : 0;
    const importCharge = +(netImport * d.impRate).toFixed(2);

    return `
      <div class="card span-12">
        <div class="card-head">
          <div title="Energy Generated − Morning Used = Export Units · Export Units − Night Import = Total Gross Export">
            <h2 class="card-title">BESCOM Monthly Net-Metering Estimator (3.0 kW)</h2>
            <div class="card-sub">Tariff 1LT1 · Bi-directional U6959940</div>
          </div>
          <span class="sa-badge ${hasRealExport ? "ok" : "warn"}" title="${hasRealExport ? "BESCOM Export meter active — Morning Used derived from Gen − Export" : hasStaleMeterExp ? "Saved Meter Export exceeds this month's PV generation (prior cycle); falling back to Morning Self-Consumption %" : "Sungrow inverter lacks CT ammeter (has_ammeter=0); set Export Units or upload bill"}">
            ${hasRealExport ? "Real Export Meter Active" : hasStaleMeterExp ? `Prior Cycle (${d.meterExport.toFixed(0)} > ${d.monthGen.toFixed(1)}) · Using ${d.basePct.toFixed(0)}% Est.` : "Est. Morning Split (No CT Meter)"}
          </span>
        </div>

        <div class="sg-eq-strip">
          <div class="sg-eq-box">
            <span class="kpi-label">Energy Generated</span>
            <strong style="font-size:1.15rem;color:var(--solar);">${d.monthGen.toFixed(1)} kWh</strong>
            <span class="card-sub">100% Real (Sungrow)</span>
          </div>
          <div class="sg-eq-op">−</div>
          <div class="sg-eq-box">
            <span class="kpi-label">Used in Morning (${derivedMorningPct.toFixed(0)}%)</span>
            <strong style="font-size:1.15rem;color:var(--sky);">${d.morningMonth.toFixed(1)} kWh</strong>
            <span class="card-sub">${hasRealExport ? "Derived: Sungrow − Export" : "Est. % (upload bill or set Export)"}</span>
          </div>
          <div class="sg-eq-op">=</div>
          <div class="sg-eq-box">
            <span class="kpi-label">Export Units</span>
            <strong style="font-size:1.15rem;color:var(--purple);">${d.exportMonth.toFixed(1)} kWh</strong>
            <span class="card-sub">${hasRealExport ? "BESCOM Export Meter" : "Est. to BESCOM grid"}</span>
          </div>
          <div class="sg-eq-op">−</div>
          <div class="sg-eq-box" style="border-color:rgba(96,165,250,0.34);">
            <span class="kpi-label">Import Units (Night)</span>
            <strong style="font-size:1.15rem;color:var(--sky);">${d.nightImport.toFixed(1)} kWh</strong>
            <span class="card-sub">Physical meter input</span>
          </div>
          <div class="sg-eq-op">=</div>
          <div class="sg-eq-box" style="border-color:${isSurplus ? "rgba(52,211,153,0.4)" : "rgba(251,191,36,0.35)"};">
            <span class="kpi-label">Total Gross Export</span>
            <strong style="font-size:1.15rem;color:${isSurplus ? "var(--money)" : "var(--solar)"};">${grossExport.toFixed(1)} kWh</strong>
            <span class="card-sub">${isSurplus ? "Net Export Surplus" : "Net Import Deficit"}</span>
          </div>
        </div>

        <div class="sg-payback-banner ${isSurplus ? "" : "deficit"}">
          <div>
            <div style="font-size:0.84rem;color:var(--ink-muted);font-weight:500;">
              ${isSurplus ? "Payback Credit (Export > Import)" : "Net Grid Import Payable (Import ≥ Export)"}
            </div>
            <div style="font-size:1.7rem;font-weight:700;letter-spacing:-0.02em;color:${isSurplus ? "var(--money)" : "var(--solar)"};">
              ${isSurplus ? `₹${paybackInr.toFixed(2)}` : `₹${importCharge.toFixed(2)}`}
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:0.9rem;font-weight:600;color:var(--ink);">
              ${isSurplus
                ? `${grossExport.toFixed(2)} kWh × ₹${d.expRate.toFixed(2)} / kWh`
                : `${netImport.toFixed(2)} kWh × ₹${d.impRate.toFixed(2)} / kWh`}
            </div>
            <div class="card-sub">Gross Self+Export Month Value: ₹${d.savedMonth.toFixed(2)}</div>
          </div>
        </div>

        <div class="grid-main" style="gap:12px;">
          <div class="control-row span-6" style="flex:1;">
            <div>
              <div style="font-weight:600;">Night Import Units (Physical Meter)</div>
              <div class="card-sub">kWh consumed at night from bi-directional meter</div>
            </div>
            <input class="num-input" id="bescomNightImpInput" type="number" step="0.1" min="0" value="${d.nightImport}" data-number-entity="input_number.bescom_night_import_kwh" />
          </div>

          <div class="control-row span-6" style="flex:1;">
            <div>
              <div style="font-weight:600;">Night Import Meter Diff (kWh)</div>
              <div class="card-sub">Prev → Present on Meter U6959940 Col A</div>
            </div>
            <div class="sg-meter-inline">
              <input class="num-input" id="bescomPrevRdg" type="number" step="1" min="0" style="width:76px;" value="${prevRdg}" title="Previous Reading" />
              <span class="card-sub">→</span>
              <input class="num-input" id="bescomCurrRdg" type="number" step="1" min="0" style="width:76px;" value="${currRdg}" title="Present Reading" />
              <button class="btn primary" id="bescomApplyDiffBtn">Apply ${meterDiff} kWh</button>
            </div>
          </div>

          <div class="control-row span-6" style="flex:1;">
            <div>
              <div style="font-weight:600;">Meter Export Units (0 = Use Est. %)</div>
              <div class="card-sub">Enter U6959940 Export kWh for real Morning Used = Gen − Export</div>
            </div>
            <input class="num-input" id="bescomExpMeterInput" type="number" step="0.1" min="0" value="${d.meterExport}" data-number-entity="input_number.bescom_meter_export_kwh" />
          </div>

          <div class="control-row span-6" style="flex:1;">
            <div>
              <div style="font-weight:600;">Meter Export Diff (kWh)</div>
              <div class="card-sub">Prev → Present on Meter U6959940 Col B</div>
            </div>
            <div class="sg-meter-inline">
              <input class="num-input" id="bescomExpPrevRdg" type="number" step="1" min="0" style="width:76px;" value="${expPrevRdg}" title="Export Prev" />
              <span class="card-sub">→</span>
              <input class="num-input" id="bescomExpCurrRdg" type="number" step="1" min="0" style="width:76px;" value="${expCurrRdg}" title="Export Curr" />
              <button class="btn" id="bescomApplyExpDiffBtn">Apply ${expMeterDiff} kWh</button>
            </div>
          </div>

          <div class="control-row span-4">
            <div>
              <div style="font-weight:500;">Fallback Morning Est. %</div>
              <div class="card-sub">Used only when Meter Export = 0</div>
            </div>
            <input class="num-input" type="number" step="5" min="0" max="100" value="${d.basePct}" data-number-entity="input_number.morning_baseline_usage_percent" />
          </div>

          <div class="control-row span-4">
            <div>
              <div style="font-weight:500;">BESCOM Payback Rate</div>
              <div class="card-sub">₹ / kWh for Total Gross Export</div>
            </div>
            <input class="num-input" type="number" step="0.01" min="0.5" max="10" value="${d.expRate}" data-number-entity="input_number.bescom_export_tariff" />
          </div>

          <div class="control-row span-4">
            <div>
              <div style="font-weight:500;">BESCOM Import Tariff</div>
              <div class="card-sub">₹ / kWh (BESCOM 1LT1 slab)</div>
            </div>
            <input class="num-input" type="number" step="0.1" min="1" max="15" value="${d.impRate}" data-number-entity="input_number.bescom_import_tariff" />
          </div>
        </div>

        ${this._buildBescomUploadBoxHtml("sg")}
      </div>
    `;
  }

  _switchMetrics() {
    const tbBase = this._num("input_number.bedroom_switch_1_watts", 0) || 20;
    const impRate = this._num("input_number.bescom_import_tariff", 5.8) || 5.8;
    const nowMs = Date.now();

    const items = BEDROOM_4GANG_SWITCHES.map((sw) => {
      const stateObj = this._st(sw.entity);
      const st = stateObj?.state || "unavailable";
      const isOn = st === "on";
      const unavail = st === "unavailable" || st === "unknown";
      const watts = this._num(sw.wattEntity, 0) || sw.defaultWatts;
      const tbEq = tbBase > 0 ? watts / tbBase : 1;
      const changedMs = stateObj?.last_changed ? Date.parse(stateObj.last_changed) : NaN;
      const onMins = isOn && Number.isFinite(changedMs) ? Math.max(0, Math.floor((nowMs - changedMs) / 60000)) : 0;
      const over1h = isOn && onMins >= 60;
      const hoursToday = this._num(sw.hoursEntity, 0);
      const kwhToday = (hoursToday * watts) / 1000;
      const costToday = kwhToday * impRate;
      return {
        ...sw,
        st,
        isOn,
        unavail,
        watts,
        tbEq,
        onMins,
        over1h,
        hoursToday,
        kwhToday,
        costToday,
      };
    });

    const activeCount = items.filter((i) => i.isOn).length;
    const anyAvail = items.some((i) => !i.unavail);
    const over1hItems = items.filter((i) => i.over1h);
    const liveSensorW = this._num("sensor.bedroom_switches_power", NaN);
    const liveSumW = items.reduce((a, i) => a + (i.isOn ? i.watts : 0), 0);
    const totalLiveW = Number.isFinite(liveSensorW) ? liveSensorW : liveSumW;
    const totalLiveTbEq = tbBase > 0 ? totalLiveW / tbBase : 0;
    const sumTodayKwh = items.reduce((a, i) => a + i.kwhToday, 0);
    const estTodayKwh = this._num("sensor.bedroom_switches_energy_today_est", 0);
    const umDailyKwh = this._num("sensor.bedroom_switches_energy_daily", 0);
    const todayKwh = Math.max(sumTodayKwh, estTodayKwh, umDailyKwh);
    const monthlyKwh = Math.max(this._num("sensor.bedroom_switches_energy_monthly", 0), todayKwh);
    const costSensor = this._num("sensor.bedroom_switches_cost_today", NaN);
    const todayCost = Number.isFinite(costSensor) && costSensor > 0 ? costSensor : todayKwh * impRate;

    const solarW = this._num("sensor.solar_power_watts", 0);
    const safeHeavy = this._val("binary_sensor.solar_safe_for_heavy_loads", "off") === "on" || solarW >= 1500;
    const hr = new Date().getHours();
    const isDay = solarW >= 30 || (hr >= 7 && hr < 18);

    return {
      tbBase,
      impRate,
      items,
      activeCount,
      anyAvail,
      over1hItems,
      totalLiveW,
      totalLiveTbEq,
      todayKwh,
      monthlyKwh,
      todayCost,
      solarW,
      safeHeavy,
      isDay,
    };
  }

  _renderBedroom4GangCard({ compact = false } = {}) {
    const m = this._switchMetrics();
    const solarBadgeClass = m.safeHeavy ? "ok" : m.isDay ? "warn" : "info";
    const solarBadgeText = m.safeHeavy
      ? `☀️ Solar ${m.solarW.toFixed(0)}W · Safe: Motor & Geyser`
      : m.isDay
      ? `🌥️ Solar ${m.solarW.toFixed(0)}W · Wait >1.5kW for Heavy Loads`
      : `🌙 Night · Heavy Loads Use Grid`;

    if (compact) {
      return `
        <div class="card span-12" style="padding:14px 20px;">
          <div class="card-head" style="margin-bottom:6px;">
            <div class="chip-row">
              <h2 class="card-title">Bedroom Upstairs · 4-Gang Switch</h2>
              <span class="sa-badge ${m.anyAvail ? (m.activeCount > 0 ? "ok" : "muted") : "warn"}">${
        m.anyAvail ? `${m.activeCount}/4 On · ${m.totalLiveW.toFixed(0)}W (${m.totalLiveTbEq.toFixed(1)}× TB)` : "Offline"
      }</span>
              <span class="sa-badge muted">Today ${m.todayKwh.toFixed(2)} kWh · ₹${m.todayCost.toFixed(2)}</span>
              <span class="sa-badge ${m.safeHeavy ? "ok" : m.isDay ? "warn" : "muted"}">${m.safeHeavy ? solarBadgeText : m.isDay ? `☀️ Solar ${m.solarW.toFixed(0)}W (<1.5kW)` : `🌙 Night · Grid`}</span>
              ${
                m.over1hItems.length
                  ? `<span class="sa-badge bad">⏱️ ${m.over1hItems.map((i) => esc(i.name)).join(", ")} &gt; 1h</span>`
                  : ""
              }
            </div>
            <button class="btn" style="padding:6px 12px;font-size:0.82rem;" data-jump-tab="devices">Energy &amp; Alerts →</button>
          </div>
          <div class="quick-switch-grid">
            ${m.items
              .map((sw) => {
                const subText = sw.unavail
                  ? "Unavailable"
                  : sw.isOn
                  ? `${sw.over1h ? "⏱️ >1h · " : ""}${fmtDurationMins(sw.onMins)} · ${sw.watts}W (${sw.tbEq.toFixed(1)}× TB)`
                  : `Off · ${sw.watts}W · ${sw.hoursToday.toFixed(1)}h today`;
                return `
                  <button class="quick-tile ${sw.isOn ? "on" : ""} ${sw.over1h ? "over1h" : ""} ${sw.unavail ? "unavail" : ""}" data-toggle-entity="${sw.entity}" ${sw.unavail ? "disabled" : ""} title="${esc(sw.name)} (${esc(sw.channel)})">
                    <div class="quick-tile-meta">
                      <div class="quick-tile-name">${esc(sw.name)}</div>
                      <div class="quick-tile-sub" ${sw.over1h ? 'style="color:var(--warn);"' : ""}>${subText}</div>
                    </div>
                    ${switchIconSvg(sw.kind, sw.isOn)}
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
    }

    const bkSt = this._val(BEDROOM_4GANG_META.backlight, "unavailable");
    const bkOn = bkSt === "on";
    const initObj = this._st(BEDROOM_4GANG_META.initialState);
    const initVal = initObj?.state || "memory";
    const initOpts = initObj?.attributes?.options || ["off", "on", "memory"];

    const alertsHtml = BEDROOM_SMART_ALERTS.map((al) => {
      const eid = this._findAutomation(al.id, al.fallback);
      const st = this._val(eid, "unavailable");
      const isOn = st === "on";
      const unavail = st === "unavailable" || st === "unknown";
      const isSolarSafeRow = al.id === "solar_safe_to_run_heavy_loads";
      return `
        <div class="control-row span-6" title="${esc(al.desc)}">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-weight:600;">${esc(al.title)}</span>
              ${
                isSolarSafeRow
                  ? `<span class="sa-badge ${m.safeHeavy ? "ok" : "muted"}">${m.safeHeavy ? "Safe Now" : `${m.solarW.toFixed(0)} W`}</span>`
                  : ""
              }
            </div>
            <div class="card-sub" style="margin-top:2px;">${esc(al.short || al.desc)}</div>
          </div>
          <button class="btn ${isOn ? "primary" : ""}" data-toggle-entity="${esc(eid)}" ${unavail ? "disabled" : ""}>
            ${unavail ? "Unavailable" : isOn ? "Enabled" : "Paused"}
          </button>
        </div>
      `;
    }).join("");

    return `
      <div class="card span-12">
        <div class="card-head">
          <div>
            <h2 class="card-title">Bedroom Upstairs — 4-Gang Smart Switch</h2>
            <div class="card-sub">Tuya Local · 192.168.1.226 · Protocol 3.5 · Calibrated vs ${m.tbBase.toFixed(0)}W Tubelight</div>
          </div>
          <div class="chip-row">
            <span class="sa-badge ${m.anyAvail ? (m.activeCount > 0 ? "ok" : "muted") : "warn"}">${m.anyAvail ? `${m.activeCount} / 4 Active · ${m.totalLiveW.toFixed(0)} W` : "Unavailable"}</span>
            <span class="sa-badge ${m.safeHeavy ? "ok" : m.isDay ? "warn" : "muted"}">${solarBadgeText}</span>
          </div>
        </div>

        <div class="switch-grid">
          ${m.items
            .map((sw) => {
              const stateLine = sw.unavail
                ? "Unavailable"
                : sw.isOn
                ? `On · ${fmtDurationMins(sw.onMins)}${sw.over1h ? " (⏱️ >1h!)" : ""} · ${sw.watts}W`
                : `Off · ${sw.watts}W (${sw.tbEq.toFixed(2)}× TB)`;
              const subLine = `${sw.hoursToday.toFixed(1)}h today · ${(sw.kwhToday * 1000).toFixed(0)} Wh · ₹${sw.costToday.toFixed(2)}`;
              return `
                <button class="tile-btn ${sw.isOn ? "on" : ""} ${sw.over1h ? "over1h" : ""} ${sw.unavail ? "unavail" : ""}" data-toggle-entity="${sw.entity}" ${sw.unavail ? "disabled" : ""}>
                  <div class="tile-top">
                    ${switchIconSvg(sw.kind, sw.isOn)}
                    <span class="sa-badge ${sw.over1h ? "warn" : sw.isOn ? "ok" : "info"}" style="font-size:0.7rem;">${esc(sw.channel)}</span>
                  </div>
                  <div>
                    <div class="tile-name">${esc(sw.name)}</div>
                    <div class="tile-state" ${sw.over1h ? 'style="color:var(--warn);"' : ""}>${stateLine}</div>
                    <div class="card-sub" style="margin-top:3px;">${subLine}</div>
                  </div>
                </button>
              `;
            })
            .join("")}
        </div>

        <div class="grid-main" style="margin-top:6px;">
          <div class="control-row span-6" title="LED indicator ring on wall switch plate">
            <div>
              <div style="font-weight:500;">Switch Plate Backlight LED</div>
              <div class="card-sub">Wall plate ring</div>
            </div>
            <button class="btn ${bkOn ? "primary" : ""}" data-toggle-entity="${BEDROOM_4GANG_META.backlight}" ${bkSt === "unavailable" ? "disabled" : ""}>
              ${bkOn ? "Backlight: On" : "Backlight: Off"}
            </button>
          </div>
          <div class="control-row span-6" title="Relay behavior after power cut">
            <div>
              <div style="font-weight:500;">Power-Outage Restore State</div>
              <div class="card-sub">Power-cut memory</div>
            </div>
            <select class="clean-select" data-select-entity="${BEDROOM_4GANG_META.initialState}">
              ${initOpts
                .map((opt) => `<option value="${esc(opt)}" ${opt === initVal ? "selected" : ""}>${esc(opt)}</option>`)
                .join("")}
            </select>
          </div>
        </div>
      </div>

      <div class="card span-12">
        <div class="card-head">
          <div title="Real-time load calibrated to Switch 1 (${m.tbBase.toFixed(0)}W Tubelight baseline) with BESCOM ₹${m.impRate.toFixed(2)}/kWh import slab">
            <h2 class="card-title">Energy &amp; Consumption (vs ${m.tbBase.toFixed(0)}W Tubelight)</h2>
            <div class="card-sub">20W Tubelight Eq · BESCOM ₹${m.impRate.toFixed(2)}/kWh</div>
          </div>
          <span class="sa-badge muted">Baseline: Switch 1 = ${m.tbBase.toFixed(0)}W (1.00×)</span>
        </div>

        <div class="sa-kpi-grid">
          <div class="sa-kpi-card">
            <div class="metric-label">Live Switch Load</div>
            <div class="metric-val" style="font-size:1.65rem;">${m.totalLiveW.toFixed(0)} W</div>
            <div class="card-sub">${m.totalLiveTbEq.toFixed(2)}× ${m.tbBase.toFixed(0)}W Tubelight</div>
          </div>
          <div class="sa-kpi-card">
            <div class="metric-label">Running &gt; 1 Hour</div>
            <div class="metric-val" style="font-size:1.65rem;${m.over1hItems.length ? "color:var(--warn);" : ""}">${m.over1hItems.length}</div>
            <div class="card-sub">${m.over1hItems.length ? m.over1hItems.map((i) => esc(i.name)).join(", ") : "No switches overdue"}</div>
          </div>
          <div class="sa-kpi-card">
            <div class="metric-label">Energy Today</div>
            <div class="metric-val" style="font-size:1.65rem;">${m.todayKwh.toFixed(3)} kWh</div>
            <div class="card-sub">${(m.todayKwh * 1000).toFixed(0)} Wh across 4 channels</div>
          </div>
          <div class="sa-kpi-card">
            <div class="metric-label">Cost Today (Est.)</div>
            <div class="metric-val" style="font-size:1.65rem;">₹${m.todayCost.toFixed(2)}</div>
            <div class="card-sub">@ ₹${m.impRate.toFixed(2)} / kWh</div>
          </div>
          <div class="sa-kpi-card">
            <div class="metric-label">Tracked Month</div>
            <div class="metric-val" style="font-size:1.65rem;">${m.monthlyKwh.toFixed(2)} kWh</div>
            <div class="card-sub">Utility meter cumulative</div>
          </div>
        </div>

        <div class="grid-main" style="margin-top:8px;">
          ${m.items
            .map(
              (sw) => `
                <div class="control-row span-6">
                  <div>
                    <div style="font-weight:600;">${esc(sw.name)} (${esc(sw.channel)})</div>
                    <div class="card-sub">${
                      sw.isBaseline
                        ? `Known baseline = ${sw.watts}W · Today ${sw.hoursToday.toFixed(2)}h (${(sw.kwhToday * 1000).toFixed(0)} Wh)`
                        : `${sw.tbEq.toFixed(2)}× ${m.tbBase.toFixed(0)}W Tubelight · Today ${sw.hoursToday.toFixed(2)}h (${(sw.kwhToday * 1000).toFixed(0)} Wh)`
                    }</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;">
                    <input class="num-input" type="number" min="1" max="500" step="1" value="${sw.watts}" data-number-entity="${sw.wattEntity}" />
                    <span class="card-sub">W</span>
                  </div>
                </div>
              `
            )
            .join("")}
        </div>
      </div>

      <div class="card span-12">
        <div class="card-head">
          <div title="Automatic phone push notifications (Alexa voice announcements are reserved for Solar alerts)">
            <h2 class="card-title">Smart Runtime &amp; Solar Heavy-Load Alerts</h2>
            <div class="card-sub">Phone Notifications (Alexa for Solar Alerts Only)</div>
          </div>
          <span class="sa-badge ${m.safeHeavy ? "ok" : m.isDay ? "warn" : "muted"}">${solarBadgeText}</span>
        </div>
        <div class="grid-main">${alertsHtml}</div>
      </div>
    `;
  }

  _mainFanState() {
    const fanObj = this._st(MAIN_FAN_META.fan);
    const st = fanObj?.state || "unavailable";
    const isOn = st === "on";
    const unavail = st === "unavailable" || st === "unknown";
    const pct = Number(fanObj?.attributes?.percentage ?? 0);
    const speedIdx = isOn && pct > 0 ? Math.min(5, Math.max(1, Math.round(pct / 20))) : 0;
    const mode = fanObj?.attributes?.preset_mode || "Normal";
    const modes = fanObj?.attributes?.preset_modes || MAIN_FAN_META.modes;

    const lightObj = this._st(MAIN_FAN_META.light);
    const lightSt = lightObj?.state || "unavailable";
    const lightOn = lightSt === "on";
    const lightUnavail = lightSt === "unavailable" || lightSt === "unknown";
    const bri = Number(lightObj?.attributes?.brightness ?? 0);
    const activeBri = !lightOn ? 0 : bri <= 127 ? 85 : bri <= 212 ? 170 : 255;
    const lightLabel = lightUnavail ? "Offline" : !lightOn ? "Off" : activeBri === 85 ? "50%" : activeBri === 170 ? "75%" : "100%";

    const timerObj = this._st(MAIN_FAN_META.timer);
    const timerSt = timerObj?.state || "cancel";
    const timerUnavail = !timerObj || timerSt === "unavailable" || timerSt === "unknown";

    return {
      isOn,
      unavail,
      pct,
      speedIdx,
      mode,
      modes,
      lightOn,
      lightUnavail,
      activeBri,
      lightLabel,
      timerVal: timerSt,
      timerUnavail,
      badgeClass: unavail ? "warn" : isOn ? "ok" : "muted",
      badgeText: unavail ? "Offline" : isOn ? `Speed ${speedIdx}/5 · ${esc(mode)}` : "Off",
    };
  }

  _coredyVacuumState() {
    const vacObj = this._st(COREDY_VACUUM_META.vacuum);
    const st = vacObj?.state || "unavailable";
    const unavail = st === "unavailable" || st === "unknown";
    const attrs = vacObj?.attributes || {};
    const rawStatus = String(attrs.status || st || "unavailable");
    const statusMap = {
      standby: "Standby",
      smart_cleaning: "Smart Clean",
      random_cleaning: "Auto Clean",
      edge_cleaning: "Edge Clean",
      spot_cleaning: "Spot Clean",
      room_cleaning: "Room Clean",
      mopping: "Mopping",
      returning: "Returning",
      charging: "Charging",
      charged: "Charged",
      fault: "Fault",
    };
    const statusLabel = unavail
      ? "Offline"
      : statusMap[rawStatus] || rawStatus.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const suction = attrs.fan_speed || "Normal";
    const suctions = attrs.fan_speed_list || COREDY_VACUUM_META.suctions;
    const cmd = attrs.command || "";
    const isCleaning = st === "cleaning";
    const isReturning = st === "returning";
    const isDocked = st === "docked";
    const isFault = st === "error" || rawStatus === "fault";
    const batt = this._val(COREDY_VACUUM_META.battery, "--");
    const cleanTime = this._val(COREDY_VACUUM_META.cleanTime, "0");
    const edgeBrush = this._val(COREDY_VACUUM_META.edgeBrush, "--");
    const rollBrush = this._val(COREDY_VACUUM_META.rollBrush, "--");
    const filterPct = this._val(COREDY_VACUUM_META.filter, "--");
    const badgeClass = unavail ? "warn" : isFault ? "bad" : isCleaning || isReturning ? "ok" : "muted";
    return {
      st,
      unavail,
      statusLabel,
      suction,
      suctions,
      cmd,
      isCleaning,
      isReturning,
      isDocked,
      batt,
      cleanTime,
      edgeBrush,
      rollBrush,
      filterPct,
      badgeClass,
    };
  }

  _renderMainFanCard({ compact = false } = {}) {
    const f = this._mainFanState();
    const speedBtns = MAIN_FAN_META.speeds
      .map((pct, i) => {
        const idx = i + 1;
        const active = f.isOn && f.speedIdx === idx;
        return `<button class="seg-btn ${active ? "active" : ""}" data-fan-pct="${pct}" data-entity="${MAIN_FAN_META.fan}" ${f.unavail ? "disabled" : ""}>${compact ? idx : `${idx} (${pct}%)`}</button>`;
      })
      .join("");
    const modeBtns = f.modes
      .map((m) => `<button class="seg-btn ${f.isOn && f.mode === m ? "active" : ""}" data-fan-mode="${esc(m)}" data-entity="${MAIN_FAN_META.fan}" ${f.unavail ? "disabled" : ""}>${esc(m)}</button>`)
      .join("");
    const lightBtns = MAIN_FAN_META.lightLevels
      .map((lvl) => `<button class="seg-btn ${!f.lightUnavail && f.activeBri === lvl.brightness ? "active" : ""}" data-light-level="${lvl.brightness}" data-entity="${MAIN_FAN_META.light}" ${f.lightUnavail ? "disabled" : ""}>${esc(lvl.label)}</button>`)
      .join("");

    if (compact) {
      return `
        <div class="card span-6" style="padding:14px 20px;gap:12px;">
          <div class="card-head" style="margin-bottom:0;">
            <div class="chip-row">
              ${switchIconSvg("fan", f.isOn)}
              <h2 class="card-title">Living Room · Main Fan</h2>
              <span class="sa-badge ${f.badgeClass}">${f.badgeText}</span>
              <span class="sa-badge ${f.lightUnavail ? "warn" : f.lightOn ? "warn" : "muted"}">💡 ${esc(f.lightLabel)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <button class="seg-btn ${f.isOn ? "active" : ""}" data-toggle-entity="${MAIN_FAN_META.fan}" ${f.unavail ? "disabled" : ""}>${f.isOn ? "Turn Off" : "Turn On"}</button>
              <button class="btn" style="padding:5px 10px;font-size:0.78rem;" data-jump-tab="devices">More →</button>
            </div>
          </div>
          <div>
            <div class="dev-section-label">Speed (1–5) &amp; Wind Mode</div>
            <div class="seg-group" style="margin-bottom:6px;">${speedBtns}</div>
            <div class="seg-group">${modeBtns}</div>
          </div>
        </div>
      `;
    }

    const timerBtns = MAIN_FAN_META.timerOptions
      .map((t) => `<button class="seg-btn ${!f.timerUnavail && f.timerVal === t.value ? "active" : ""}" data-select-option="${esc(t.value)}" data-entity="${MAIN_FAN_META.timer}" ${f.timerUnavail ? "disabled" : ""}>${esc(t.label)}</button>`)
      .join("");

    return `
      <div class="card span-6">
        <div class="card-head">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            ${switchIconSvg("fan", f.isOn)}
            <div>
              <h2 class="card-title">Living Room — Orient AeroSlim Fan</h2>
              <div class="card-sub">Tuya Local · 192.168.1.113 · Protocol 3.1</div>
            </div>
          </div>
          <div class="chip-row" style="justify-content:flex-end;">
            <span class="sa-badge ${f.badgeClass}">${f.badgeText}</span>
            <button class="btn ${f.isOn ? "primary" : ""}" style="padding:7px 13px;font-size:0.84rem;" data-toggle-entity="${MAIN_FAN_META.fan}" ${f.unavail ? "disabled" : ""}>
              ${f.unavail ? "Unavailable" : f.isOn ? "Turn Off" : "Turn On"}
            </button>
          </div>
        </div>

        <div>
          <div class="dev-section-label">Speed (5 Levels)</div>
          <div class="seg-group">${speedBtns}</div>
        </div>

        <div>
          <div class="dev-section-label">Wind Mode</div>
          <div class="seg-group">${modeBtns}</div>
        </div>

        <div class="grid-main" style="gap:12px;">
          <div class="span-6">
            <div class="dev-section-label">LED Underlight</div>
            <div class="seg-group">${lightBtns}</div>
          </div>
          <div class="span-6">
            <div class="dev-section-label">Auto-Off Timer</div>
            <div class="seg-group">${timerBtns}</div>
          </div>
        </div>
      </div>
    `;
  }

  _renderCoredyVacuumCard({ compact = false } = {}) {
    const v = this._coredyVacuumState();
    const dis = v.unavail ? "disabled" : "";
    const suctionBtns = v.suctions
      .map((s) => `<button class="seg-btn ${!v.unavail && v.suction === s ? "active" : ""}" data-vac-suction="${esc(s)}" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>${esc(s)}</button>`)
      .join("");
    const modeBtns = COREDY_VACUUM_META.modes
      .map((m) => `<button class="seg-btn ${v.isCleaning && v.cmd === m.cmd ? "active" : ""}" data-vac-cmd="${esc(m.cmd)}" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>${esc(m.label)}</button>`)
      .join("");

    if (compact) {
      return `
        <div class="card span-6" style="padding:14px 20px;gap:12px;">
          <div class="card-head" style="margin-bottom:0;">
            <div class="chip-row">
              ${switchIconSvg("vacuum", v.isCleaning || v.isReturning)}
              <h2 class="card-title">Bedroom · Coredy R400</h2>
              <span class="sa-badge ${v.badgeClass}">${esc(v.statusLabel)}</span>
              <span class="sa-badge muted">🔋 ${v.batt === "--" ? "--" : `${esc(v.batt)}%`}</span>
            </div>
            <button class="btn" style="padding:5px 10px;font-size:0.78rem;" data-jump-tab="devices">More →</button>
          </div>
          <div>
            <div class="dev-section-label">Controls &amp; Suction</div>
            <div class="seg-group" style="margin-bottom:6px;">
              <button class="seg-btn ${v.isCleaning ? "active" : ""}" data-vac-svc="start" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Start</button>
              <button class="seg-btn" data-vac-svc="pause" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Pause</button>
              <button class="seg-btn" data-vac-svc="clean_spot" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Spot</button>
              <button class="seg-btn ${v.isReturning ? "active" : ""}" data-vac-svc="return_to_base" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Dock</button>
              <button class="seg-btn" data-vac-svc="locate" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Locate</button>
            </div>
            <div class="seg-group">${suctionBtns}</div>
          </div>
        </div>
      `;
    }

    return `
      <div class="card span-6">
        <div class="card-head">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            ${switchIconSvg("vacuum", v.isCleaning || v.isReturning)}
            <div>
              <h2 class="card-title">Bedroom — Coredy R400 Vacuum</h2>
              <div class="card-sub">Tuya Local · 192.168.1.203 · Protocol 3.3</div>
            </div>
          </div>
          <div class="chip-row" style="justify-content:flex-end;">
            <span class="sa-badge ${v.badgeClass}">${esc(v.statusLabel)}</span>
            <span class="sa-badge muted">🔋 ${v.batt === "--" ? "--" : `${esc(v.batt)}%`}</span>
          </div>
        </div>

        <div>
          <div class="dev-section-label">Actions</div>
          <div class="seg-group">
            <button class="seg-btn ${v.isCleaning ? "active" : ""}" data-vac-svc="start" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Start</button>
            <button class="seg-btn" data-vac-svc="pause" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Pause</button>
            <button class="seg-btn" data-vac-svc="stop" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Stop</button>
            <button class="seg-btn ${v.isReturning ? "active" : ""}" data-vac-svc="return_to_base" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Return to Base</button>
            <button class="seg-btn" data-vac-svc="locate" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis}>Locate Beep</button>
          </div>
        </div>

        <div class="grid-main" style="gap:12px;">
          <div class="span-6">
            <div class="dev-section-label">Clean Mode</div>
            <div class="seg-group">${modeBtns}</div>
          </div>
          <div class="span-6">
            <div class="dev-section-label">Suction Power</div>
            <div class="seg-group">${suctionBtns}</div>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.06);">
          <div class="chip-row">
            <span class="sa-badge muted">⏱ ${esc(v.cleanTime)} min</span>
            <span class="sa-badge muted">Edge ${v.edgeBrush === "--" ? "--" : `${esc(v.edgeBrush)}%`}</span>
            <span class="sa-badge muted">Roll ${v.rollBrush === "--" ? "--" : `${esc(v.rollBrush)}%`}</span>
            <span class="sa-badge muted">Filter ${v.filterPct === "--" ? "--" : `${esc(v.filterPct)}%`}</span>
          </div>
          <div class="seg-group">
            <button class="seg-btn" data-vac-cmd="forward" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis} title="Drive Forward">↑</button>
            <button class="seg-btn" data-vac-cmd="left" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis} title="Turn Left">←</button>
            <button class="seg-btn" data-vac-cmd="stop" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis} title="Stop">■</button>
            <button class="seg-btn" data-vac-cmd="right" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis} title="Turn Right">→</button>
            <button class="seg-btn" data-vac-cmd="reverse" data-entity="${COREDY_VACUUM_META.vacuum}" ${dis} title="Reverse">↓</button>
          </div>
        </div>
      </div>
    `;
  }
  async _ensureDreameMapData(force = false) {
    if (!this._hass || this._dreameMapFetching) return;
    const mapDataObj = this._st(DREAME_F9_META.mapDataCam);
    if (!mapDataObj || mapDataObj.state === "unavailable" || mapDataObj.state === "unknown") return;
    const tok = mapDataObj.attributes?.access_token;
    if (!tok) return;
    const key = `${mapDataObj.state}:${tok}`;
    if (!force && this._dreameMapCache?.key === key) return;

    this._dreameMapFetching = true;
    try {
      const resp = await fetch(
        `/api/camera_map_data_proxy/${DREAME_F9_META.mapDataCam}?token=${encodeURIComponent(tok)}`
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const decoded = this._decodeDreameMap(json);
      this._dreameMapCache = { key, fetchedAt: Date.now(), json, decoded };
      this._lastSig.devices = "";
      if (this._activeTab === "devices") this._update();
    } catch (e) {
      this._dreameMapCache = {
        key: `err:${key}`,
        fetchedAt: Date.now(),
        error: String(e?.message || e),
      };
    } finally {
      this._dreameMapFetching = false;
    }
  }

  _pointInPoly(x, y, poly) {
    let inside = false;
    const pts = [];
    for (let i = 0; i + 1 < poly.length; i += 2) {
      if (poly[i] != null && poly[i + 1] != null) pts.push([poly[i], poly[i + 1]]);
    }
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }

  _getDreameHistoryRuns() {
    const mapObj = this._st(DREAME_F9_META.mapCam);
    const histPics = mapObj?.attributes?.cleaning_history_picture || {};
    const histAttrs = this._st(DREAME_F9_META.cleaningHistory)?.attributes || {};
    const histList = Object.entries(histAttrs)
      .filter(([, v]) => v && typeof v === "object" && "timestamp" in v)
      .map(([k, v]) => ({ key: k, ...v }));

    const runs = [];
    for (const [label, url] of Object.entries(histPics)) {
      const m = label.match(/^(\d+):\s*(.+)$/);
      if (!m) continue;
      const idx = Number(m[1]);
      const rawDesc = m[2];
      const vMatch = String(url).match(/[?&]v=(\d+)/);
      const tsMs = vMatch ? Number(vMatch[1]) * 1000 : 0;
      const meta = histList.find((h) => Math.abs((h.timestamp || 0) * 1000 - tsMs) < 120000);
      const dt = tsMs ? new Date(tsMs) : null;
      const dateKey = dt
        ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`
        : "";
      const timeStr = dt
        ? dt.toLocaleString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })
        : rawDesc;
      const statusTxt = meta?.status || rawDesc.replace(/^\d{2}\/\d{2}\s+\d{2}:\d{2}\s*-\s*/, "");
      const extra = [meta?.cleaned_area, meta?.cleaning_time].filter(Boolean).join(" · ");
      runs.push({
        idx,
        url,
        tsMs,
        dateKey,
        label: `#${idx} · ${timeStr} · ${statusTxt}${extra ? ` (${extra})` : ""}`,
        shortDate: timeStr,
        areaReported: meta?.cleaned_area || "--",
        timeReported: meta?.cleaning_time || "--",
        completed: meta?.completed,
      });
    }
    runs.sort((a, b) => a.idx - b.idx);
    return runs;
  }

  _pickDefaultHistoryIdx(runs) {
    if (!runs.length) return null;
    if (this._dreameHistoryIdx != null && runs.some((r) => r.idx === this._dreameHistoryIdx)) {
      return this._dreameHistoryIdx;
    }
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const prevDay = runs.find((r) => r.dateKey && r.dateKey < todayKey);
    return prevDay ? prevDay.idx : (runs[1]?.idx ?? runs[0].idx);
  }

  async _ensureDreameHistoryData(force = false) {
    if (!this._hass || this._dreameHistoryFetching) return;
    const runs = this._getDreameHistoryRuns();
    const idx = this._pickDefaultHistoryIdx(runs);
    if (idx == null) return;
    this._dreameHistoryIdx = idx;
    const run = runs.find((r) => r.idx === idx);
    if (!run) return;
    const key = `${idx}:${run.url}`;
    const existing = this._dreameHistoryCache[idx];
    if (!force && existing && existing.key === key) return;

    this._dreameHistoryFetching = true;
    try {
      const resp = await fetch(`${run.url}&data=true`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const decoded = this._decodeDreameMap(json);
      this._dreameHistoryCache[idx] = { key, run, decoded, missed: null };
      this._lastSig.devices = "";
      if (this._activeTab === "devices") this._update();
    } catch (e) {
      this._dreameHistoryCache[idx] = { key: `err:${key}`, run, error: String(e?.message || e) };
    } finally {
      this._dreameHistoryFetching = false;
    }
  }

  _computeMissedCoverage(dec, bodyR = 3.0) {
    if (!dec) return null;
    const { w, h, left, top, grid, wallGrid, floorGrid, noGo, virtualWalls, charger, robot, paths } = dec;
    const total = w * h;
    const blocked = new Uint8Array(total);
    let totalFloorCells = 0;
    let noGoCells = 0;

    for (let gy = 0; gy < h; gy++) {
      const ym = top + (gy + 0.5) * grid;
      for (let gx = 0; gx < w; gx++) {
        const idx = gy * w + gx;
        const fl = floorGrid[idx];
        if (fl > 0) totalFloorCells++;
        if (wallGrid[idx] || fl === 0) {
          blocked[idx] = 1;
          continue;
        }
        const xm = left + (gx + 0.5) * grid;
        let inNg = false;
        for (let p = 0; p < noGo.length; p++) {
          if (this._pointInPoly(xm, ym, noGo[p])) {
            inNg = true;
            break;
          }
        }
        if (inNg) {
          blocked[idx] = 1;
          noGoCells++;
        }
      }
    }

    for (const vw of virtualWalls || []) {
      if (!Array.isArray(vw) || vw.length < 4) continue;
      const x0 = (vw[0] - left) / grid;
      const y0 = (vw[1] - top) / grid;
      const x1 = (vw[2] - left) / grid;
      const y1 = (vw[3] - top) / grid;
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const gx = Math.round(x0 + (x1 - x0) * t);
        const gy = Math.round(y0 + (y1 - y0) * t);
        if (gx >= 0 && gx < w && gy >= 0 && gy < h) blocked[gy * w + gx] = 1;
      }
    }

    // 1. Robot body clearance erosion
    const centerOk = new Uint8Array(total);
    centerOk.fill(1);
    const rb = Math.ceil(bodyR);
    const br2 = bodyR * bodyR;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        if (!blocked[gy * w + gx]) continue;
        for (let dy = -rb; dy <= rb; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -rb; dx <= rb; dx++) {
            const nx = gx + dx;
            if (nx >= 0 && nx < w && dx * dx + dy * dy <= br2) {
              centerOk[ny * w + nx] = 0;
            }
          }
        }
      }
    }

    // 2. BFS reachable centers starting from dock / robot / path start
    const reachCenter = new Uint8Array(total);
    const q = new Int32Array(total);
    let qh = 0;
    let qt = 0;
    const seedAround = (pxMm, pyMm, radCells = 8) => {
      const cx = Math.max(0, Math.min(w - 1, Math.round((pxMm - left) / grid)));
      const cy = Math.max(0, Math.min(h - 1, Math.round((pyMm - top) / grid)));
      for (let dy = -radCells; dy <= radCells; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -radCells; dx <= radCells; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= w) continue;
          const idx = ny * w + nx;
          if (centerOk[idx] && !reachCenter[idx]) {
            reachCenter[idx] = 1;
            q[qt++] = idx;
          }
        }
      }
    };
    if (charger) seedAround(charger[0], charger[1], 8);
    if (qt === 0 && robot) seedAround(robot[0], robot[1], 8);
    if (qt === 0 && paths.length && paths[0].length >= 3) seedAround(paths[0][1], paths[0][2], 6);

    while (qh < qt) {
      const idx = q[qh++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x + 1 < w && centerOk[idx + 1] && !reachCenter[idx + 1]) {
        reachCenter[idx + 1] = 1;
        q[qt++] = idx + 1;
      }
      if (x - 1 >= 0 && centerOk[idx - 1] && !reachCenter[idx - 1]) {
        reachCenter[idx - 1] = 1;
        q[qt++] = idx - 1;
      }
      if (y + 1 < h && centerOk[idx + w] && !reachCenter[idx + w]) {
        reachCenter[idx + w] = 1;
        q[qt++] = idx + w;
      }
      if (y - 1 >= 0 && centerOk[idx - w] && !reachCenter[idx - w]) {
        reachCenter[idx - w] = 1;
        q[qt++] = idx - w;
      }
    }

    // 3. Dilate reachable robot centers to robot brush reach (175mm = 3.5 cells) -> places robot COULD clean
    const couldClean = new Uint8Array(total);
    const sweepR = 3.5;
    const rs = Math.ceil(sweepR);
    const sr2 = sweepR * sweepR;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        if (!reachCenter[gy * w + gx]) continue;
        for (let dy = -rs; dy <= rs; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -rs; dx <= rs; dx++) {
            const nx = gx + dx;
            if (nx >= 0 && nx < w && dx * dx + dy * dy <= sr2) {
              const nIdx = ny * w + nx;
              if (!blocked[nIdx]) couldClean[nIdx] = 1;
            }
          }
        }
      }
    }

    // 4. Rasterize swept path footprint (180mm = 3.6 cells)
    const swept = new Uint8Array(total);
    const pathR = 3.6;
    const rp = Math.ceil(pathR);
    const pr2 = pathR * pathR;
    for (const seg of paths) {
      if (!Array.isArray(seg) || seg.length < 5) continue;
      for (let i = 1; i + 3 < seg.length; i += 2) {
        const x0 = (seg[i] - left) / grid;
        const y0 = (seg[i + 1] - top) / grid;
        const x1 = (seg[i + 2] - left) / grid;
        const y1 = (seg[i + 3] - top) / grid;
        const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const px = x0 + (x1 - x0) * t;
          const py = y0 + (y1 - y0) * t;
          const ix = Math.floor(px);
          const iy = Math.floor(py);
          for (let dy = -rp; dy <= rp; dy++) {
            const ny = iy + dy;
            if (ny < 0 || ny >= h) continue;
            for (let dx = -rp; dx <= rp; dx++) {
              const nx = ix + dx;
              if (nx >= 0 && nx < w) {
                const ddx = nx + 0.5 - px;
                const ddy = ny + 0.5 - py;
                if (ddx * ddx + ddy * ddy <= pr2) swept[ny * w + nx] = 1;
              }
            }
          }
        }
      }
    }

    // 5. Missed navigable cells & summary counts
    const missed = new Uint8Array(total);
    let couldCount = 0;
    let cleanedCount = 0;
    let missedCount = 0;
    for (let idx = 0; idx < total; idx++) {
      if (couldClean[idx]) {
        couldCount++;
        if (swept[idx]) cleanedCount++;
        else {
          missed[idx] = 1;
          missedCount++;
        }
      }
    }

    // 6. Connected missed pocket clusters (>= 8 cells = 0.02 m2)
    const seen = new Uint8Array(total);
    const cq = new Int32Array(total);
    const clusters = [];
    for (let start = 0; start < total; start++) {
      if (!missed[start] || seen[start]) continue;
      let ch = 0;
      let ct = 0;
      cq[ct++] = start;
      seen[start] = 1;
      let cnt = 0;
      let sx = 0;
      let sy = 0;
      let bMinX = w;
      let bMaxX = 0;
      let bMinY = h;
      let bMaxY = 0;
      const roomVotes = {};
      while (ch < ct) {
        const idx = cq[ch++];
        const x = idx % w;
        const y = (idx - x) / w;
        cnt++;
        sx += x;
        sy += y;
        if (x < bMinX) bMinX = x;
        if (x > bMaxX) bMaxX = x;
        if (y < bMinY) bMinY = y;
        if (y > bMaxY) bMaxY = y;
        const rm = floorGrid[idx];
        roomVotes[rm] = (roomVotes[rm] || 0) + 1;

        if (x + 1 < w && missed[idx + 1] && !seen[idx + 1]) { seen[idx + 1] = 1; cq[ct++] = idx + 1; }
        if (x - 1 >= 0 && missed[idx - 1] && !seen[idx - 1]) { seen[idx - 1] = 1; cq[ct++] = idx - 1; }
        if (y + 1 < h && missed[idx + w] && !seen[idx + w]) { seen[idx + w] = 1; cq[ct++] = idx + w; }
        if (y - 1 >= 0 && missed[idx - w] && !seen[idx - w]) { seen[idx - w] = 1; cq[ct++] = idx - w; }
      }
      if (cnt >= 8) {
        const roomId = Number(Object.keys(roomVotes).sort((a, b) => roomVotes[b] - roomVotes[a])[0] || 0);
        const cxMm = Math.round(left + ((sx / cnt) + 0.5) * grid);
        const cyMm = Math.round(top + ((sy / cnt) + 0.5) * grid);
        const halfW = Math.max(400, Math.ceil(((bMaxX - bMinX + 1) * grid) / 2) + 150);
        const halfH = Math.max(400, Math.ceil(((bMaxY - bMinY + 1) * grid) / 2) + 150);
        clusters.push({
          cells: cnt,
          areaM2: cnt * 0.0025,
          roomId,
          cxMm,
          cyMm,
          zone: [cxMm - halfW, cyMm - halfH, cxMm + halfW, cyMm + halfH],
        });
      }
    }
    clusters.sort((a, b) => b.cells - a.cells);

    return {
      bodyR,
      couldClean,
      swept,
      missed,
      blocked,
      couldM2: couldCount * 0.0025,
      cleanedM2: cleanedCount * 0.0025,
      missedM2: missedCount * 0.0025,
      excludedM2: Math.max(0, totalFloorCells - couldCount) * 0.0025,
      noGoM2: noGoCells * 0.0025,
      coveragePct: couldCount ? (cleanedCount / couldCount) * 100 : 100,
      clusters,
    };
  }

  _decodeDreameMap(m) {
    const size = m?.size || [];
    const left = Number(size[0] ?? 0);
    const top = Number(size[1] ?? 0);
    const w = Math.max(1, Number(size[4] ?? 1));
    const h = Math.max(1, Number(size[5] ?? 1));
    const grid = Math.max(1, Number(size[6] ?? 50));
    const wallGrid = new Uint8Array(w * h);
    const floorGrid = new Uint8Array(w * h);
    const walls = [];
    const segments = [];
    let minGx = w - 1;
    let maxGx = 0;
    let minGy = h - 1;
    let maxGy = 0;
    let floorCount = 0;

    for (const [k, arr] of Object.entries(m?.data || {})) {
      const layerId = parseInt(k, 10);
      if (!Array.isArray(arr) || !Number.isFinite(layerId)) continue;
      if (layerId === 255 || layerId === 251) {
        for (let i = 0; i + 2 < arr.length; i += 3) {
          const x0 = arr[i];
          const gy = arr[i + 1];
          const cnt = arr[i + 2];
          if (gy < 0 || gy >= h) continue;
          minGy = Math.min(minGy, gy);
          maxGy = Math.max(maxGy, gy);
          minGx = Math.min(minGx, x0);
          maxGx = Math.max(maxGx, x0 + cnt - 1);
          for (let dx = 0; dx < cnt; dx++) {
            const gx = x0 + dx;
            if (gx >= 0 && gx < w) {
              wallGrid[gy * w + gx] = 1;
              walls.push(gx, gy);
            }
          }
        }
      } else if (layerId !== 252) {
        if (layerId >= 1 && layerId <= 100) segments.push({ id: layerId, triples: arr });
        for (let i = 0; i + 2 < arr.length; i += 3) {
          const x0 = arr[i];
          const gy = arr[i + 1];
          const cnt = arr[i + 2];
          if (gy < 0 || gy >= h) continue;
          minGy = Math.min(minGy, gy);
          maxGy = Math.max(maxGy, gy);
          minGx = Math.min(minGx, x0);
          maxGx = Math.max(maxGx, x0 + cnt - 1);
          floorCount += cnt;
          if (layerId >= 1 && layerId <= 100) {
            for (let dx = 0; dx < cnt; dx++) {
              const gx = x0 + dx;
              if (gx >= 0 && gx < w) floorGrid[gy * w + gx] = layerId;
            }
          }
        }
      }
    }

    const robot = m?.robot_position || null;
    const charger = m?.charger_position || null;
    for (const pt of [robot, charger]) {
      if (!pt) continue;
      const gx = (pt[0] - left) / grid;
      const gy = (pt[1] - top) / grid;
      minGx = Math.min(minGx, gx);
      maxGx = Math.max(maxGx, gx);
      minGy = Math.min(minGy, gy);
      maxGy = Math.max(maxGy, gy);
    }
    if (minGx > maxGx) {
      minGx = 0;
      maxGx = w - 1;
      minGy = 0;
      maxGy = h - 1;
    }

    return {
      left,
      top,
      w,
      h,
      grid,
      wallGrid,
      floorGrid,
      walls,
      wallCount: walls.length / 2,
      floorCount,
      segments,
      paths: m?.path || [],
      noGo: m?.no_go || [],
      virtualWalls: m?.virtual_walls || [],
      robot,
      charger,
      viewX0: Math.max(0, Math.floor(minGx) - 6),
      viewX1: Math.min(w, Math.ceil(maxGx) + 7),
      viewY0: Math.max(0, Math.floor(minGy) - 6),
      viewY1: Math.min(h, Math.ceil(maxGy) + 7),
    };
  }

  _castLidarFan(dec, stepDeg = 2) {
    if (!dec?.robot) return { hits: [], clearances: null };
    const { w, h, left, top, grid, wallGrid, robot } = dec;
    const rgx = (robot[0] - left) / grid;
    const rgy = (robot[1] - top) / grid;
    const hits = [];

    const trace = (deg) => {
      const rad = (deg * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      for (let s = 0.5; s <= 240; s += 0.35) {
        const gx = Math.floor(rgx + dx * s);
        const gy = Math.floor(rgy + dy * s);
        if (gx < 0 || gx >= w || gy < 0 || gy >= h) break;
        if (wallGrid[gy * w + gx] === 1) {
          return { gx: rgx + dx * s, gy: rgy + dy * s, distM: (s * grid) / 1000 };
        }
      }
      return { gx: rgx + dx * 120, gy: rgy + dy * 120, distM: null };
    };

    for (let deg = 0; deg < 360; deg += stepDeg) {
      hits.push(trace(deg));
    }
    const base = Number(robot[2] ?? 0);
    return {
      hits,
      clearances: {
        front: trace(base).distM,
        left: trace(base + 90).distM,
        back: trace(base + 180).distM,
        right: trace(base + 270).distM,
      },
    };
  }

  _drawDreameLidarCanvas() {
    const canvas = this.shadowRoot?.getElementById("dreameLidarCanvas");
    const dec = this._dreameMapCache?.decoded;
    if (!canvas || !dec) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(320, Math.round(rect.width || 640));
    const ch = Math.max(240, Math.round(rect.height || 380));
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const spanX = Math.max(10, dec.viewX1 - dec.viewX0);
    const spanY = Math.max(10, dec.viewY1 - dec.viewY0);
    const margin = 22;
    const cellPx = Math.min((cw - margin * 2) / spanX, (ch - margin * 2) / spanY);
    const padX = (cw - spanX * cellPx) / 2;
    const padY = (ch - spanY * cellPx) / 2;

    const toScreen = (gx, gy) => [
      padX + (gx - dec.viewX0) * cellPx,
      padY + (dec.viewY1 - gy) * cellPx,
    ];
    const mmToScreen = (xMm, yMm) =>
      toScreen((xMm - dec.left) / dec.grid, (yMm - dec.top) / dec.grid);

    canvas._lidarTransform = { dec, padX, padY, cellPx };

    // 1. 1-meter metric coordinate grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.1)";
    ctx.lineWidth = 1;
    const minXm = Math.floor((dec.left + dec.viewX0 * dec.grid) / 1000);
    const maxXm = Math.ceil((dec.left + dec.viewX1 * dec.grid) / 1000);
    const minYm = Math.floor((dec.top + dec.viewY0 * dec.grid) / 1000);
    const maxYm = Math.ceil((dec.top + dec.viewY1 * dec.grid) / 1000);
    ctx.beginPath();
    for (let xm = minXm; xm <= maxXm; xm++) {
      const [sx] = mmToScreen(xm * 1000, 0);
      ctx.moveTo(sx, padY);
      ctx.lineTo(sx, padY + spanY * cellPx);
    }
    for (let ym = minYm; ym <= maxYm; ym++) {
      const [, sy] = mmToScreen(0, ym * 1000);
      ctx.moveTo(padX, sy);
      ctx.lineTo(padX + spanX * cellPx, sy);
    }
    ctx.stroke();

    // 2. Scanned room floors (subtle SLAM occupancy)
    const segTints = [
      "rgba(56, 189, 248, 0.08)",
      "rgba(168, 85, 247, 0.08)",
      "rgba(52, 211, 153, 0.08)",
      "rgba(251, 191, 36, 0.08)",
    ];
    for (let s = 0; s < dec.segments.length; s++) {
      const seg = dec.segments[s];
      ctx.fillStyle = segTints[s % segTints.length];
      const arr = seg.triples;
      for (let i = 0; i + 2 < arr.length; i += 3) {
        const [sx, sy] = toScreen(arr[i], arr[i + 1] + 1);
        ctx.fillRect(sx, sy, arr[i + 2] * cellPx, cellPx);
      }
    }

    // 3. No-go zones & virtual walls
    if (dec.noGo.length) {
      ctx.strokeStyle = "rgba(248, 113, 113, 0.72)";
      ctx.fillStyle = "rgba(239, 68, 68, 0.1)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      for (const poly of dec.noGo) {
        if (!Array.isArray(poly) || poly.length < 8) continue;
        ctx.beginPath();
        for (let i = 0; i + 1 < poly.length; i += 2) {
          if (poly[i] == null || poly[i + 1] == null) continue;
          const [sx, sy] = mmToScreen(poly[i], poly[i + 1]);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // 4. Cleaning path polyline
    if (dec.paths.length) {
      ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
      ctx.lineWidth = Math.max(1.1, cellPx * 0.28);
      ctx.beginPath();
      for (const seg of dec.paths) {
        if (!Array.isArray(seg) || seg.length < 5) continue;
        for (let i = 1; i + 1 < seg.length; i += 2) {
          const [sx, sy] = mmToScreen(seg[i], seg[i + 1]);
          if (i === 1) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
      }
      ctx.stroke();
    }

    // 5. Simulated 360° LiDAR raycast against 50mm wall grid
    if (this._dreameLaserSweep && dec.robot) {
      const fan = this._castLidarFan(dec, 2);
      const [rsx, rsy] = mmToScreen(dec.robot[0], dec.robot[1]);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const hit of fan.hits) {
        const [hsx, hsy] = toScreen(hit.gx, hit.gy);
        ctx.moveTo(rsx, rsy);
        ctx.lineTo(hsx, hsy);
      }
      ctx.stroke();

      ctx.fillStyle = "#34d399";
      for (const hit of fan.hits) {
        if (hit.distM === null) continue;
        const [hsx, hsy] = toScreen(hit.gx, hit.gy);
        ctx.fillRect(hsx - 1.5, hsy - 1.5, 3, 3);
      }
    }

    // 6. Actual 50mm LiDAR wall point cloud (layer 255 / 251)
    ctx.fillStyle = "#7dd3fc";
    const ptSize = Math.max(1.8, cellPx * 0.92);
    for (let i = 0; i < dec.walls.length; i += 2) {
      const [sx, sy] = toScreen(dec.walls[i], dec.walls[i + 1] + 1);
      ctx.fillRect(sx, sy, ptSize, ptSize);
    }

    // 7. Room labels
    const rooms = this._st(DREAME_F9_META.mapCam)?.attributes?.rooms || {};
    ctx.font = "600 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const r of Object.values(rooms)) {
      if (r?.x == null || r?.y == null) continue;
      const [sx, sy] = mmToScreen(r.x, r.y);
      ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
      ctx.fillText(String(r.name || `Room ${r.room_id}`), sx, sy);
    }

    // 8. Charger dock & robot pose marker
    if (dec.charger) {
      const [cx, cy] = mmToScreen(dec.charger[0], dec.charger[1]);
      ctx.fillStyle = "#a78bfa";
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4.5, cellPx * 1.4), 0, Math.PI * 2);
      ctx.fill();
    }
    if (dec.robot) {
      const [rx, ry] = mmToScreen(dec.robot[0], dec.robot[1]);
      const rad = (Number(dec.robot[2] ?? 0) * Math.PI) / 180;
      const rPx = Math.max(6.5, cellPx * 3.4);
      ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, rPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + Math.cos(rad) * (rPx + 7), ry - Math.sin(rad) * (rPx + 7));
      ctx.stroke();
    }

    // 9. Hover cursor marker
    if (this._dreameProbePos) {
      const [px, py] = mmToScreen(this._dreameProbePos.xMm, this._dreameProbePos.yMm);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bindProbe = (ev) => {
      const tf = canvas._lidarTransform;
      if (!tf) return;
      const r = canvas.getBoundingClientRect();
      const mx = ev.clientX - r.left;
      const my = ev.clientY - r.top;
      const gx = tf.dec.viewX0 + (mx - tf.padX) / tf.cellPx;
      const gy = tf.dec.viewY1 - (my - tf.padY) / tf.cellPx;
      const xMm = Math.round(tf.dec.left + gx * tf.dec.grid);
      const yMm = Math.round(tf.dec.top + gy * tf.dec.grid);
      const distM = tf.dec.robot
        ? Math.hypot(xMm - tf.dec.robot[0], yMm - tf.dec.robot[1]) / 1000
        : null;
      this._dreameProbePos = { xMm, yMm, distM };
      const hud = this.shadowRoot?.getElementById("dreameLidarCursorHud");
      if (hud) {
        hud.textContent = `Cursor: ${(xMm / 1000).toFixed(2)}m, ${(yMm / 1000).toFixed(2)}m${
          distM !== null ? ` · ${distM.toFixed(2)}m from robot` : ""
        }`;
      }
      this._drawDreameLidarCanvas();
    };
    if (!canvas._boundProbe) {
      canvas._boundProbe = true;
      canvas.addEventListener("mousemove", bindProbe);
      canvas.addEventListener("click", bindProbe);
    }
  }

  _dreameState() {
    const vacObj = this._st(DREAME_F9_META.vacuum);
    const st = vacObj?.state || "unavailable";
    const unavail = st === "unavailable" || st === "unknown";
    const attrs = vacObj?.attributes || {};
    const status = this._val(DREAME_F9_META.status, st);
    const batt = this._val(DREAME_F9_META.battery, "--");
    const area = this._val(DREAME_F9_META.cleanedArea, "0");
    const time = this._val(DREAME_F9_META.cleaningTime, "0");
    const room = this._val(DREAME_F9_META.currentRoom, "--");
    const suctionObj = this._st(DREAME_F9_META.suction);
    const suction = suctionObj?.state || "standard";
    const suctionOpts = (suctionObj?.attributes?.options || ["quiet", "standard", "strong", "turbo"]).filter(
      (o) => o && o !== "unavailable"
    );
    const waterTank = this._val(DREAME_F9_META.waterTank, "not_installed");
    const mainBrush = this._val(DREAME_F9_META.mainBrush, "--");
    const sideBrush = this._val(DREAME_F9_META.sideBrush, "--");
    const filter = this._val(DREAME_F9_META.filter, "--");
    const maint = this._val(DREAME_F9_META.maintenance, "off") === "on";
    const totalArea = this._val(DREAME_F9_META.totalArea, "--");
    const cleanCount = this._val(DREAME_F9_META.cleanCount, "--");

    const mapObj = this._st(DREAME_F9_META.mapCam);
    const mapUrl = mapObj?.attributes?.entity_picture || "";
    const roomsObj = mapObj?.attributes?.rooms || {};
    const rooms = Object.values(roomsObj)
      .filter((r) => r && r.room_id != null)
      .sort((a, b) => Number(a.room_id) - Number(b.room_id));

    const label = unavail
      ? "Offline"
      : String(status).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const badgeClass = unavail
      ? "warn"
      : st === "error"
      ? "bad"
      : st === "cleaning" || st === "returning"
      ? "ok"
      : "muted";

    return {
      st,
      unavail,
      label,
      badgeClass,
      batt,
      area,
      time,
      room,
      suction,
      suctionOpts,
      waterTank,
      mainBrush,
      sideBrush,
      filter,
      maint,
      totalArea,
      cleanCount,
      mapUrl,
      rooms,
      vpos: mapObj?.attributes?.vacuum_position || attrs.vacuum_position || null,
    };
  }

  _drawDreameLidar3dCanvas() {
    const canvas = this.shadowRoot?.getElementById("dreameLidar3dCanvas");
    const dec = this._dreameMapCache?.decoded;
    if (!canvas || !dec) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(320, Math.round(rect.width || 600));
    const ch = Math.max(240, Math.round(rect.height || 390));
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const midGx = (dec.viewX0 + dec.viewX1) / 2;
    const midGy = (dec.viewY0 + dec.viewY1) / 2;
    const mPerCell = dec.grid / 1000;
    const spanM = Math.max(4, Math.max(dec.viewX1 - dec.viewX0, dec.viewY1 - dec.viewY0) * mPerCell);
    const baseScale = (Math.min(cw, ch) * 0.86) / spanM;
    const camDist = spanM * 2.15;

    const yawRad = (this._dreame3d.yawDeg * Math.PI) / 180;
    const pitchRad = (this._dreame3d.pitchDeg * Math.PI) / 180;
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const cosP = Math.cos(pitchRad);
    const sinP = Math.sin(pitchRad);
    const zoom = this._dreame3d.zoom;

    const projectGrid = (gx, gy, zM = 0) => {
      const xM = (gx - midGx) * mPerCell;
      const yM = (gy - midGy) * mPerCell;
      const rx = xM * cosY - yM * sinY;
      const ry = xM * sinY + yM * cosY;
      const depth = ry * cosP - zM * sinP;
      const scrY = -ry * sinP - zM * cosP;
      const persp = camDist / Math.max(1.5, camDist + depth);
      const scale = baseScale * zoom * persp;
      return [cw / 2 + rx * scale, ch * 0.56 + scrY * scale, depth, scale];
    };
    const projectMm = (xMm, yMm, zM = 0) =>
      projectGrid((xMm - dec.left) / dec.grid, (yMm - dec.top) / dec.grid, zM);

    // 1. Floor metric grid (z = 0)
    const minXm = Math.floor((dec.left + dec.viewX0 * dec.grid) / 1000);
    const maxXm = Math.ceil((dec.left + dec.viewX1 * dec.grid) / 1000);
    const minYm = Math.floor((dec.top + dec.viewY0 * dec.grid) / 1000);
    const maxYm = Math.ceil((dec.top + dec.viewY1 * dec.grid) / 1000);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let xm = minXm; xm <= maxXm; xm++) {
      const a = projectMm(xm * 1000, minYm * 1000, 0);
      const b = projectMm(xm * 1000, maxYm * 1000, 0);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
    for (let ym = minYm; ym <= maxYm; ym++) {
      const a = projectMm(minXm * 1000, ym * 1000, 0);
      const b = projectMm(maxXm * 1000, ym * 1000, 0);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();

    // 2. Room floor segments on z = 0 plane
    const segTints = [
      "rgba(56, 189, 248, 0.12)",
      "rgba(168, 85, 247, 0.12)",
      "rgba(52, 211, 153, 0.12)",
      "rgba(251, 191, 36, 0.12)",
    ];
    for (let s = 0; s < dec.segments.length; s++) {
      ctx.fillStyle = segTints[s % segTints.length];
      const arr = dec.segments[s].triples;
      for (let i = 0; i + 2 < arr.length; i += 3) {
        const x0 = arr[i];
        const gy = arr[i + 1];
        const cnt = arr[i + 2];
        const p0 = projectGrid(x0, gy, 0);
        const p1 = projectGrid(x0 + cnt, gy, 0);
        const p2 = projectGrid(x0 + cnt, gy + 1, 0);
        const p3 = projectGrid(x0, gy + 1, 0);
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.lineTo(p3[0], p3[1]);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 3. No-Go zones on floor
    if (dec.noGo.length) {
      ctx.strokeStyle = "rgba(248, 113, 113, 0.72)";
      ctx.fillStyle = "rgba(239, 68, 68, 0.12)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      for (const poly of dec.noGo) {
        if (!Array.isArray(poly) || poly.length < 8) continue;
        ctx.beginPath();
        for (let i = 0; i + 1 < poly.length; i += 2) {
          if (poly[i] == null || poly[i + 1] == null) continue;
          const p = projectMm(poly[i], poly[i + 1], 0.02);
          if (i === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // 4. Cleaning trajectory ribbon (z = 0.03m)
    if (dec.paths.length) {
      ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (const seg of dec.paths) {
        if (!Array.isArray(seg) || seg.length < 5) continue;
        for (let i = 1; i + 1 < seg.length; i += 2) {
          const p = projectMm(seg[i], seg[i + 1], 0.03);
          if (i === 1) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        }
      }
      ctx.stroke();
    }

    // 5. 3D LiDAR laser fan from turret (z = 0.18m)
    if (this._dreameLaserSweep && dec.robot) {
      const fan = this._castLidarFan(dec, 3);
      const rp = projectMm(dec.robot[0], dec.robot[1], 0.18);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.2)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const hit of fan.hits) {
        const hp = projectGrid(hit.gx, hit.gy, 0.18);
        ctx.moveTo(rp[0], rp[1]);
        ctx.lineTo(hp[0], hp[1]);
      }
      ctx.stroke();
      ctx.fillStyle = "#34d399";
      for (const hit of fan.hits) {
        if (hit.distM === null) continue;
        const hp = projectGrid(hit.gx, hit.gy, 0.18);
        ctx.fillRect(hp[0] - 1.5, hp[1] - 1.5, 3, 3);
      }
    }

    // 6. Depth-sorted 3D wall pillars + dock + robot puck
    const items = [];
    for (let i = 0; i < dec.walls.length; i += 2) {
      const gx = dec.walls[i] + 0.5;
      const gy = dec.walls[i + 1] + 0.5;
      const bot = projectGrid(gx, gy, 0);
      const top = projectGrid(gx, gy, 0.62);
      items.push({ kind: "wall", depth: bot[2], bot, top });
    }
    if (dec.charger) {
      const cp = projectMm(dec.charger[0], dec.charger[1], 0.08);
      items.push({ kind: "dock", depth: cp[2], p: cp });
    }
    if (dec.robot) {
      const rb = projectMm(dec.robot[0], dec.robot[1], 0);
      const rt = projectMm(dec.robot[0], dec.robot[1], 0.18);
      const radDeg = Number(dec.robot[2] ?? 0);
      const rad = (radDeg * Math.PI) / 180;
      const nose = projectMm(
        dec.robot[0] + Math.cos(rad) * 280,
        dec.robot[1] + Math.sin(rad) * 280,
        0.18
      );
      items.push({ kind: "robot", depth: rb[2], rb, rt, nose });
    }
    items.sort((a, b) => b.depth - a.depth);

    for (const it of items) {
      if (it.kind === "wall") {
        const wPx = Math.max(1.4, 0.048 * it.bot[3]);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.34)";
        ctx.lineWidth = wPx;
        ctx.beginPath();
        ctx.moveTo(it.bot[0], it.bot[1]);
        ctx.lineTo(it.top[0], it.top[1]);
        ctx.stroke();
        ctx.fillStyle = "#bae6fd";
        ctx.fillRect(it.top[0] - wPx * 0.5, it.top[1] - wPx * 0.5, wPx, wPx);
      } else if (it.kind === "dock") {
        const r = Math.max(4.5, 0.14 * it.p[3]);
        ctx.fillStyle = "#a78bfa";
        ctx.fillRect(it.p[0] - r * 0.7, it.p[1] - r * 0.7, r * 1.4, r * 1.4);
      } else if (it.kind === "robot") {
        const rPx = Math.max(6, 0.175 * it.rb[3]);
        ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(it.rb[0], it.rb[1], rPx, Math.max(3, rPx * Math.max(0.28, sinP)), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#0ea5e9";
        ctx.beginPath();
        ctx.arc(it.rt[0], it.rt[1], Math.max(3, rPx * 0.35), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(it.rt[0], it.rt[1]);
        ctx.lineTo(it.nose[0], it.nose[1]);
        ctx.stroke();
      }
    }

    // 7. Floating room labels above floor
    const rooms = this._st(DREAME_F9_META.mapCam)?.attributes?.rooms || {};
    ctx.font = "600 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const r of Object.values(rooms)) {
      if (r?.x == null || r?.y == null) continue;
      const lp = projectMm(r.x, r.y, 0.72);
      ctx.fillStyle = "rgba(241, 245, 249, 0.85)";
      ctx.fillText(String(r.name || `Room ${r.room_id}`), lp[0], lp[1]);
    }

    if (!canvas._boundOrbit) {
      canvas._boundOrbit = true;
      let dragging = false;
      let lx = 0;
      let ly = 0;
      canvas.addEventListener("pointerdown", (ev) => {
        dragging = true;
        lx = ev.clientX;
        ly = ev.clientY;
        try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      canvas.addEventListener("pointermove", (ev) => {
        if (!dragging) return;
        const dx = ev.clientX - lx;
        const dy = ev.clientY - ly;
        lx = ev.clientX;
        ly = ev.clientY;
        this._dreame3d.yawDeg += dx * 0.55;
        this._dreame3d.pitchDeg = Math.min(84, Math.max(16, this._dreame3d.pitchDeg + dy * 0.45));
        this._drawDreameLidar3dCanvas();
      });
      const stopDrag = () => { dragging = false; };
      canvas.addEventListener("pointerup", stopDrag);
      canvas.addEventListener("pointercancel", stopDrag);
      canvas.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 1.1 : 0.91;
        this._dreame3d.zoom = Math.min(2.6, Math.max(0.55, this._dreame3d.zoom * factor));
        this._drawDreameLidar3dCanvas();
      }, { passive: false });
    }
  }

  _drawDreameMissedCanvas() {
    const canvas = this.shadowRoot?.getElementById("dreameMissedCanvas");
    const hEntry = this._dreameHistoryCache[this._dreameHistoryIdx];
    const dec = hEntry?.decoded;
    const cov = hEntry?.missed;
    if (!canvas || !dec || !cov) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(320, Math.round(rect.width || 600));
    const ch = Math.max(240, Math.round(rect.height || 390));
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const spanX = Math.max(10, dec.viewX1 - dec.viewX0);
    const spanY = Math.max(10, dec.viewY1 - dec.viewY0);
    const margin = 20;
    const cellPx = Math.min((cw - margin * 2) / spanX, (ch - margin * 2) / spanY);
    const padX = (cw - spanX * cellPx) / 2;
    const padY = (ch - spanY * cellPx) / 2;

    const toScreen = (gx, gy) => [
      padX + (gx - dec.viewX0) * cellPx,
      padY + (dec.viewY1 - gy) * cellPx,
    ];
    const mmToScreen = (xMm, yMm) =>
      toScreen((xMm - dec.left) / dec.grid, (yMm - dec.top) / dec.grid);

    // 1. Excluded / Unreachable floor cells (under furniture, walled pockets, No-Go zones) in dim slate
    ctx.fillStyle = "rgba(100, 116, 139, 0.14)";
    for (let gy = dec.viewY0; gy < dec.viewY1; gy++) {
      for (let gx = dec.viewX0; gx < dec.viewX1; gx++) {
        const idx = gy * dec.w + gx;
        if (dec.floorGrid[idx] > 0 && !cov.couldClean[idx]) {
          const [sx, sy] = toScreen(gx, gy + 1);
          ctx.fillRect(sx, sy, cellPx + 0.3, cellPx + 0.3);
        }
      }
    }

    // 2. Navigable Cleaned floor cells in calm teal
    ctx.fillStyle = "rgba(45, 212, 191, 0.17)";
    for (let gy = dec.viewY0; gy < dec.viewY1; gy++) {
      for (let gx = dec.viewX0; gx < dec.viewX1; gx++) {
        const idx = gy * dec.w + gx;
        if (cov.couldClean[idx] && cov.swept[idx]) {
          const [sx, sy] = toScreen(gx, gy + 1);
          ctx.fillRect(sx, sy, cellPx + 0.3, cellPx + 0.3);
        }
      }
    }

    // 3. MISSED Navigable cells (Robot COULD go & clean, but DID NOT) in vivid coral/amber
    ctx.fillStyle = "rgba(251, 146, 60, 0.88)";
    for (let gy = dec.viewY0; gy < dec.viewY1; gy++) {
      for (let gx = dec.viewX0; gx < dec.viewX1; gx++) {
        const idx = gy * dec.w + gx;
        if (cov.missed[idx]) {
          const [sx, sy] = toScreen(gx, gy + 1);
          ctx.fillRect(sx, sy, cellPx + 0.4, cellPx + 0.4);
        }
      }
    }

    // 4. Swept path hairline
    if (dec.paths.length) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.34)";
      ctx.lineWidth = Math.max(1, cellPx * 0.25);
      ctx.beginPath();
      for (const seg of dec.paths) {
        if (!Array.isArray(seg) || seg.length < 5) continue;
        for (let i = 1; i + 1 < seg.length; i += 2) {
          const [sx, sy] = mmToScreen(seg[i], seg[i + 1]);
          if (i === 1) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
      }
      ctx.stroke();
    }

    // 5. No-Go zones
    if (dec.noGo.length) {
      ctx.strokeStyle = "rgba(248, 113, 113, 0.72)";
      ctx.fillStyle = "rgba(239, 68, 68, 0.1)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      for (const poly of dec.noGo) {
        if (!Array.isArray(poly) || poly.length < 8) continue;
        ctx.beginPath();
        for (let i = 0; i + 1 < poly.length; i += 2) {
          if (poly[i] == null || poly[i + 1] == null) continue;
          const [sx, sy] = mmToScreen(poly[i], poly[i + 1]);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // 6. LiDAR walls
    ctx.fillStyle = "#bae6fd";
    const ptSize = Math.max(1.5, cellPx * 0.85);
    for (let i = 0; i < dec.walls.length; i += 2) {
      const [sx, sy] = toScreen(dec.walls[i], dec.walls[i + 1] + 1);
      ctx.fillRect(sx, sy, ptSize, ptSize);
    }

    // 7. Numbered callouts on top missed pockets (>= 0.03 m2)
    ctx.font = "700 10px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let badgeNum = 0;
    for (const c of cov.clusters) {
      if (c.areaM2 < 0.03 || badgeNum >= 6) break;
      badgeNum++;
      const [sx, sy] = mmToScreen(c.cxMm, c.cyMm);
      ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
      ctx.strokeStyle = "#fb923c";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fed7aa";
      ctx.fillText(String(badgeNum), sx, sy + 0.5);
    }

    if (dec.charger) {
      const [cx, cy] = mmToScreen(dec.charger[0], dec.charger[1]);
      ctx.fillStyle = "#a78bfa";
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, cellPx * 1.3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  _renderDreameF9Card({ compact = false } = {}) {
    const d = this._dreameState();
    const dis = d.unavail ? "disabled" : "";
    const suctionBtns = d.suctionOpts
      .map(
        (s) =>
          `<button class="seg-btn ${!d.unavail && d.suction === s ? "active" : ""}" data-select-option="${esc(s)}" data-entity="${DREAME_F9_META.suction}" ${dis}>${esc(
            s.charAt(0).toUpperCase() + s.slice(1)
          )}</button>`
      )
      .join("");

    if (compact) {
      return `
        <div class="card span-12" style="padding:14px 20px;gap:12px;">
          <div class="card-head" style="margin-bottom:0;flex-wrap:wrap;">
            <div class="chip-row">
              ${switchIconSvg("vacuum", d.st === "cleaning" || d.st === "returning")}
              <h2 class="card-title">Living Room · DreameBot F9 Pro (LiDAR)</h2>
              <span class="sa-badge ${d.badgeClass}">${esc(d.label)}</span>
              <span class="sa-badge muted">🔋 ${d.batt === "--" ? "--" : `${esc(d.batt)}%`}</span>
              <span class="sa-badge muted">${esc(d.room)} · ${esc(d.area)} m² · ${esc(d.time)}m</span>
              ${d.maint || Number(d.filter) <= 10 ? `<span class="sa-badge warn">⚠️ Filter ${d.filter === "--" ? "--" : `${esc(d.filter)}%`}</span>` : ""}
            </div>
            <button class="btn" style="padding:5px 10px;font-size:0.78rem;" data-jump-tab="devices">3D LiDAR &amp; Missed →</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <div class="seg-group">
              <button class="seg-btn ${d.st === "cleaning" ? "active" : ""}" data-vac-svc="start" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Start</button>
              <button class="seg-btn" data-vac-svc="pause" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Pause</button>
              <button class="seg-btn" data-vac-svc="stop" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Stop</button>
              <button class="seg-btn ${d.st === "returning" ? "active" : ""}" data-vac-svc="return_to_base" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Dock</button>
              <button class="seg-btn" data-vac-svc="locate" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Locate</button>
            </div>
            <div class="seg-group">${suctionBtns}</div>
          </div>
        </div>
      `;
    }

    const dec = this._dreameMapCache?.decoded;
    const fan = dec ? this._castLidarFan(dec, 6) : null;
    const fmtClear = (m) => (m == null ? "--" : `${m.toFixed(2)}m`);
    const poseStr = d.vpos ? `(${d.vpos.x} mm, ${d.vpos.y} mm) · ${d.vpos.a}°` : "--";
    const roomNameById = Object.fromEntries(d.rooms.map((r) => [Number(r.room_id), r.name || `Room ${r.room_id}`]));
    const roomBtns = d.rooms
      .map((r) => {
        const rid = String(r.room_id);
        const sel = this._dreameSelectedRooms.has(rid);
        return `<button class="seg-btn ${sel ? "active" : ""}" data-dreame-room="${esc(rid)}">${esc(r.name || `Room ${rid}`)}</button>`;
      })
      .join("");

    // Left Panel: 3D LiDAR / 2D LiDAR / Floorplan Map
    let leftVisualHtml = "";
    if (this._dreameViewMode === "map" && d.mapUrl) {
      leftVisualHtml = `
        <div class="frame-box" style="background:#070b14;">
          <img class="map-img" src="${esc(d.mapUrl)}" alt="DreameBot F9 Pro Map" />
        </div>
      `;
    } else if (dec && this._dreameViewMode === "lidar3d") {
      leftVisualHtml = `
        <div class="lidar-stage">
          <canvas id="dreameLidar3dCanvas" class="lidar-canvas" style="touch-action:none;cursor:grab;"></canvas>
          <div class="lidar-hud-top">
            <span class="lidar-hud-pill">3D SLAM · Pose ${esc(poseStr)}</span>
            <span class="lidar-hud-pill">${dec.wallCount} LiDAR Walls · Drag to Orbit / Wheel Zoom</span>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;">
          <div class="chip-row">
            <span class="sa-badge ${fan?.clearances?.front != null && fan.clearances.front < 0.25 ? "warn" : "muted"}">F: ${fmtClear(fan?.clearances?.front)}</span>
            <span class="sa-badge ${fan?.clearances?.left != null && fan.clearances.left < 0.25 ? "warn" : "muted"}">L: ${fmtClear(fan?.clearances?.left)}</span>
            <span class="sa-badge ${fan?.clearances?.right != null && fan.clearances.right < 0.25 ? "warn" : "muted"}">R: ${fmtClear(fan?.clearances?.right)}</span>
            <span class="sa-badge ${fan?.clearances?.back != null && fan.clearances.back < 0.25 ? "warn" : "muted"}">B: ${fmtClear(fan?.clearances?.back)}</span>
          </div>
          <div class="seg-group">
            <button class="seg-btn" data-dreame-3d-act="yaw-left" title="Rotate Left">⟲</button>
            <button class="seg-btn" data-dreame-3d-act="yaw-right" title="Rotate Right">⟳</button>
            <button class="seg-btn" data-dreame-3d-act="pitch-down" title="Lower Tilt">Tilt −</button>
            <button class="seg-btn" data-dreame-3d-act="pitch-up" title="Higher Tilt">Tilt +</button>
            <button class="seg-btn" data-dreame-3d-act="zoom-in" title="Zoom In">＋</button>
            <button class="seg-btn" data-dreame-3d-act="zoom-out" title="Zoom Out">－</button>
            <button class="seg-btn" data-dreame-3d-act="reset" title="Reset Camera">Reset</button>
          </div>
        </div>
      `;
    } else if (dec) {
      leftVisualHtml = `
        <div class="lidar-stage">
          <canvas id="dreameLidarCanvas" class="lidar-canvas"></canvas>
          <div class="lidar-hud-top">
            <span class="lidar-hud-pill">Pose: ${esc(poseStr)}</span>
            <span class="lidar-hud-pill">50 mm Walls: ${dec.wallCount} pts · Path: ${dec.paths.length} seg</span>
            <span class="lidar-hud-pill" id="dreameLidarCursorHud">${
              this._dreameProbePos
                ? `Cursor: ${(this._dreameProbePos.xMm / 1000).toFixed(2)}m, ${(this._dreameProbePos.yMm / 1000).toFixed(2)}m`
                : "Hover / tap canvas to measure"
            }</span>
          </div>
        </div>
        <div class="chip-row" style="margin-top:8px;">
          <span class="sa-badge ${fan?.clearances?.front != null && fan.clearances.front < 0.25 ? "warn" : "muted"}">Front: ${fmtClear(fan?.clearances?.front)}</span>
          <span class="sa-badge ${fan?.clearances?.left != null && fan.clearances.left < 0.25 ? "warn" : "muted"}">Left: ${fmtClear(fan?.clearances?.left)}</span>
          <span class="sa-badge ${fan?.clearances?.right != null && fan.clearances.right < 0.25 ? "warn" : "muted"}">Right: ${fmtClear(fan?.clearances?.right)}</span>
          <span class="sa-badge ${fan?.clearances?.back != null && fan.clearances.back < 0.25 ? "warn" : "muted"}">Back: ${fmtClear(fan?.clearances?.back)}</span>
        </div>
      `;
    } else {
      leftVisualHtml = `
        <div class="sa-insight">
          ${this._dreameMapCache?.error ? `Map data fetch note: ${esc(this._dreameMapCache.error)}` : "Loading 50 mm LiDAR SLAM point-cloud data…"}
        </div>
      `;
    }

    // Right Panel: History Run Missed Navigable Coverage Map
    const runs = this._getDreameHistoryRuns();
    const selIdx = this._pickDefaultHistoryIdx(runs);
    const hEntry = selIdx != null ? this._dreameHistoryCache[selIdx] : null;
    if (hEntry?.decoded && !hEntry.missed) {
      hEntry.missed = this._computeMissedCoverage(hEntry.decoded, this._dreameBodyClearance);
    }
    const cov = hEntry?.missed;
    const runSelectHtml = runs.length
      ? `<select class="clean-select" style="padding:5px 10px;font-size:0.78rem;max-width:260px;" data-dreame-hist-select="1">${runs
          .slice(0, 15)
          .map((r) => `<option value="${r.idx}" ${r.idx === selIdx ? "selected" : ""}>${esc(r.label)}</option>`)
          .join("")}</select>`
      : "";

    let missedVisualHtml = "";
    if (cov) {
      const topPockets = cov.clusters.filter((c) => c.areaM2 >= 0.03).slice(0, 5);
      missedVisualHtml = `
        <div class="lidar-stage">
          <canvas id="dreameMissedCanvas" class="lidar-canvas"></canvas>
          <div class="lidar-hud-top">
            <span class="lidar-hud-pill" style="border-color:rgba(251,146,60,0.45);color:#fed7aa;">Missed (Navigable): ${cov.missedM2.toFixed(2)} m²</span>
            <span class="lidar-hud-pill">Cleaned: ${cov.cleanedM2.toFixed(2)} / ${cov.couldM2.toFixed(2)} m² (${cov.coveragePct.toFixed(1)}%)</span>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;">
          <div class="chip-row">
            <span class="sa-badge" style="background:rgba(251,146,60,0.2);color:var(--warn);border:1px solid rgba(251,146,60,0.45);">■ Missed</span>
            <span class="sa-badge ok">■ Cleaned</span>
            <span class="sa-badge muted">■ Unreachable / No-Go (${cov.excludedM2.toFixed(1)} m²)</span>
          </div>
          <div class="seg-group">
            <button class="seg-btn ${this._dreameBodyClearance === 3.0 ? "active" : ""}" data-dreame-clearance="3.0" title="Require full 300mm+ passage width">Clearance: 300mm</button>
            <button class="seg-btn ${this._dreameBodyClearance === 2.6 ? "active" : ""}" data-dreame-clearance="2.6" title="Allow tighter 260mm chair-leg gaps">Tight: 260mm</button>
          </div>
        </div>
        ${
          topPockets.length
            ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">${topPockets
                .map((p, idx) => {
                  const rName = roomNameById[p.roomId] || (p.roomId ? `Room ${p.roomId}` : "Floor");
                  return `<button class="seg-btn" data-dreame-clean-zone="${p.zone.join(",")}" ${dis} title="Send Dreame F9 Pro to clean this missed zone">#${idx + 1} ${esc(rName)} · ${p.areaM2.toFixed(2)} m² → Clean</button>`;
                })
                .join("")}</div>`
            : `<div class="card-sub" style="margin-top:6px;">All navigable areas were reached in this run (no missed pockets ≥ 0.03 m²).</div>`
        }
      `;
    } else {
      missedVisualHtml = `
        <div class="sa-insight">
          ${hEntry?.error ? `History map error: ${esc(hEntry.error)}` : "Loading previous-day history map & computing navigable uncleaned areas…"}
        </div>
      `;
    }

    const roomLabel = /^room\s/i.test(String(d.room || "").trim()) || d.room === "--" ? d.room : `Room ${d.room}`;

    return `
      <div class="card span-12">
        <div class="card-head" style="flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            ${switchIconSvg("vacuum", d.st === "cleaning" || d.st === "returning")}
            <div>
              <h2 class="card-title">Living Room — DreameBot F9 Pro · 3D LiDAR &amp; Coverage Audit</h2>
              <div class="card-sub">Dreame Cloud · dreame.vacuum.r2328 · ${esc(roomLabel)} · Last ${esc(d.area)} m² in ${esc(d.time)} min</div>
            </div>
          </div>
          <div class="chip-row" style="flex-wrap:wrap;">
            <span class="sa-badge ${d.badgeClass}">${esc(d.label)}</span>
            <span class="sa-badge muted">🔋 ${d.batt === "--" ? "--" : `${esc(d.batt)}%`}</span>
            ${d.maint || Number(d.filter) <= 10 ? `<span class="sa-badge warn">⚠️ Filter ${d.filter === "--" ? "--" : `${esc(d.filter)}%`}</span>${
              this._pendingConfirmEid === DREAME_F9_META.resetFilter
                ? `<button class="seg-btn warn-active" data-dreame-press="${DREAME_F9_META.resetFilter}" ${dis}>Confirm Reset Filter?</button><button class="seg-btn" data-dreame-cancel-confirm="1">Cancel</button>`
                : `<button class="seg-btn warn-active" data-dreame-press="${DREAME_F9_META.resetFilter}" title="Tap twice to confirm resetting filter life counter to 100%" ${dis}>Reset Filter</button>`
            }` : ""}
            <div class="seg-group">
              <button class="seg-btn ${this._dreameViewMode === "lidar3d" ? "active" : ""}" data-dreame-view="lidar3d">3D LiDAR</button>
              <button class="seg-btn ${this._dreameViewMode === "lidar" ? "active" : ""}" data-dreame-view="lidar">2D LiDAR</button>
              <button class="seg-btn ${this._dreameViewMode === "map" ? "active" : ""}" data-dreame-view="map">Floorplan</button>
              ${
                this._dreameViewMode !== "map"
                  ? `<button class="seg-btn ${this._dreameLaserSweep ? "active" : ""}" data-dreame-sweep="1">360° Laser: ${this._dreameLaserSweep ? "On" : "Off"}</button>`
                  : ""
              }
              <button class="seg-btn" data-dreame-refresh-map="1" ${dis}>↻ Sync Map</button>
            </div>
          </div>
        </div>

        <div class="grid-main" style="gap:16px;">
          <div class="span-6">
            <div class="dev-section-label">Live 3D / 2D LiDAR SLAM View</div>
            ${leftVisualHtml}
          </div>
          <div class="span-6">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
              <span class="dev-section-label" style="margin:0;">Uncleaned Navigable Areas (History)</span>
              ${runSelectHtml}
            </div>
            ${missedVisualHtml}
          </div>
        </div>

        <div class="grid-main" style="gap:12px;">
          <div class="span-6">
            <div class="dev-section-label">Actions</div>
            <div class="seg-group">
              <button class="seg-btn ${d.st === "cleaning" ? "active" : ""}" data-vac-svc="start" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Start All</button>
              <button class="seg-btn" data-vac-svc="pause" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Pause</button>
              <button class="seg-btn" data-vac-svc="stop" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Stop</button>
              <button class="seg-btn ${d.st === "returning" ? "active" : ""}" data-vac-svc="return_to_base" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Return to Base</button>
              <button class="seg-btn" data-vac-svc="locate" data-entity="${DREAME_F9_META.vacuum}" ${dis}>Locate</button>
            </div>
          </div>
          <div class="span-6">
            <div class="dev-section-label">Suction Power (${esc(d.waterTank === "installed" ? "Mop Tank Installed" : "Dry Sweep Mode")})</div>
            <div class="seg-group">${suctionBtns}</div>
          </div>
        </div>

        ${
          d.rooms.length
            ? `
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.06);">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
              <span class="dev-section-label" style="margin:0;">Rooms:</span>
              <div class="seg-group">${roomBtns}</div>
              <button class="btn primary" style="padding:6px 12px;font-size:0.82rem;" data-dreame-clean-rooms="1" ${!this._dreameSelectedRooms.size || d.unavail ? "disabled" : ""}>Clean Selected (${this._dreameSelectedRooms.size})</button>
            </div>
            <div class="chip-row">
              <span class="sa-badge ${Number(d.mainBrush) <= 15 ? "warn" : "muted"}">Main Brush ${d.mainBrush === "--" ? "--" : `${esc(d.mainBrush)}%`}</span>
              <span class="sa-badge ${Number(d.sideBrush) <= 15 ? "warn" : "muted"}">Side Brush ${d.sideBrush === "--" ? "--" : `${esc(d.sideBrush)}%`}</span>
              <span class="sa-badge ${Number(d.filter) <= 10 ? "warn" : "muted"}">Filter ${d.filter === "--" ? "--" : `${esc(d.filter)}%`}</span>
              <span class="sa-badge muted">Lifetime ${esc(d.totalArea)} m² · ${esc(d.cleanCount)} runs</span>
            </div>
          </div>
        `
            : ""
        }
      </div>
    `;
  }

  _renderDzireObdCard() {
    const connObj = this._st(DZIRE_OBD_META.connected);
    const stObj = this._st(DZIRE_OBD_META.status);
    const odoObj = this._st(DZIRE_OBD_META.odometer);
    const attrs = odoObj?.attributes || stObj?.attributes || connObj?.attributes || {};
    const isConn = connObj?.state === "on" || Boolean(attrs.connected);
    const stLabel = stObj?.state && stObj.state !== "unavailable" ? stObj.state : "Waiting for Car";

    const odoNum = this._num(DZIRE_OBD_META.odometer, attrs.odometer_km != null ? Number(attrs.odometer_km) : 38616);
    const todayNum = this._num(DZIRE_OBD_META.todayKm, attrs.today_km != null ? Number(attrs.today_km) : 0);
    const monthNum = this._num(DZIRE_OBD_META.monthKm, attrs.month_km != null ? Number(attrs.month_km) : 0);
    const lastTripNum = this._num(DZIRE_OBD_META.lastTripKm, attrs.last_trip_km != null ? Number(attrs.last_trip_km) : 0);
    const weekNum = attrs.week_km != null ? Number(attrs.week_km) : 0;

    const battV = this._val(DZIRE_OBD_META.battery, "--");
    const dtcCount = this._num(DZIRE_OBD_META.dtcCount, 0);
    const ecuDist = attrs.dist_since_clear_km;
    const lastSeen = attrs.last_seen || "--";
    const lastTripAt = attrs.last_trip_at || "";
    const trips = Array.isArray(attrs.trips) ? attrs.trips : [];

    const badgeCls = isConn ? "ok" : "muted";
    const fmtKm = (n) => (Number.isFinite(n) ? Number(n).toLocaleString("en-IN") : "--");

    return `
      <div class="card span-12">
        <div class="card-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="t-ico-box ${isConn ? "blue" : ""}">${uiIcon("car", 18)}</div>
            <div>
              <h2 class="card-title">Maruti Suzuki Dzire (2018) · Driving Distance</h2>
              <div class="card-sub">Auto-syncs when car reaches home (${esc(attrs.mac || "00:00:00:00:00:00")}) · Last seen: ${esc(lastSeen)}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="sa-badge ${badgeCls}">${esc(isConn ? stLabel : "Parked · Home Auto-Sync Ready")}</span>
            <button class="btn" style="padding:6px 10px;font-size:0.78rem;" data-dzire-cal-toggle>Set Odo</button>
            <button class="btn primary" style="padding:6px 12px;font-size:0.8rem;" data-dzire-check>${uiIcon("refresh", 14)} Pull Data</button>
          </div>
        </div>

        ${
          this._dzireCalOpen
            ? `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:rgba(148,163,184,0.08);margin-bottom:8px;">
                <span style="font-size:0.8rem;color:var(--muted);">Cluster Odometer (km):</span>
                <input type="number" step="1" min="0" max="999999" value="${esc(String(odoNum))}" data-dzire-cal-input style="width:120px;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--ink);font-size:0.85rem;" />
                <button class="btn primary" style="padding:6px 12px;font-size:0.8rem;" data-dzire-cal-save>Save Baseline</button>
              </div>`
            : ""
        }

        <div class="kpi-row">
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${DZIRE_OBD_META.odometer}">
            <div class="kpi-val" style="color:var(--solar);">${fmtKm(odoNum)} <span style="font-size:0.75rem;font-weight:500;">km</span></div>
            <div class="kpi-label">Odometer</div>
          </div>
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${DZIRE_OBD_META.lastTripKm}">
            <div class="kpi-val" style="color:var(--sky);">+${fmtKm(lastTripNum)} <span style="font-size:0.75rem;font-weight:500;">km</span></div>
            <div class="kpi-label">${lastTripAt ? `Last Arrival · ${esc(lastTripAt)}` : "Last Trip"}</div>
          </div>
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${DZIRE_OBD_META.todayKm}">
            <div class="kpi-val" style="color:var(--money);">${fmtKm(todayNum)} <span style="font-size:0.75rem;font-weight:500;">km</span></div>
            <div class="kpi-label">Driven Today</div>
          </div>
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${DZIRE_OBD_META.monthKm}">
            <div class="kpi-val">${fmtKm(monthNum)} <span style="font-size:0.75rem;font-weight:500;">km</span></div>
            <div class="kpi-label">This Month (7d: ${fmtKm(weekNum)} km)</div>
          </div>
        </div>

        <div style="margin-top:8px;">
          <div style="font-size:0.76rem;font-weight:600;color:var(--muted);margin-bottom:6px;text-transform:uppercase;letter-spacing:0.04em;">Trip &amp; Odometer History</div>
          ${
            trips.length > 0
              ? `<div style="display:flex;flex-direction:column;gap:5px;max-height:170px;overflow-y:auto;">
                  ${trips
                    .slice(0, 8)
                    .map(
                      (t) => `<div style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;border-radius:8px;background:rgba(148,163,184,0.08);font-size:0.8rem;">
                        <span>${esc(t.ts || t.date || "--")}</span>
                        <span style="display:flex;align-items:center;gap:10px;">
                          <span style="color:var(--money);font-weight:600;">+${fmtKm(Number(t.delta_km || 0))} km</span>
                          <span style="color:var(--muted);">${fmtKm(Number(t.odometer_km || 0))} km</span>
                        </span>
                      </div>`
                    )
                    .join("")}
                </div>`
              : `<div class="card-sub">Baseline synced at <b>${fmtKm(odoNum)} km</b>${ecuDist != null ? ` (ECU counter: ${fmtKm(Number(ecuDist))} km)` : ""}. Next drive will log automatically when the Dzire reaches home.</div>`
          }
        </div>

        <div class="chip-row" style="margin-top:8px;">
          <span class="sa-badge muted" style="cursor:pointer;" data-more-info="${DZIRE_OBD_META.battery}">Battery: ${battV === "--" ? "--" : `${esc(battV)} V`}</span>
          <span class="sa-badge ${dtcCount > 0 ? "bad" : "muted"}" style="cursor:pointer;" data-more-info="${DZIRE_OBD_META.dtcCount}">Fault Codes: ${dtcCount}</span>
          ${ecuDist != null ? `<span class="sa-badge muted">ECU Dist (PID 0131): ${fmtKm(Number(ecuDist))} km</span>` : ""}
        </div>
      </div>
    `;
  }

  _renderDzireHomeSummaryCard() {
    const connObj = this._st(DZIRE_OBD_META.connected);
    const stObj = this._st(DZIRE_OBD_META.status);
    const odoObj = this._st(DZIRE_OBD_META.odometer);
    const attrs = odoObj?.attributes || stObj?.attributes || connObj?.attributes || {};
    const isConn = connObj?.state === "on" || Boolean(attrs.connected);
    const odoNum = this._num(DZIRE_OBD_META.odometer, attrs.odometer_km != null ? Number(attrs.odometer_km) : 38616);
    const todayNum = this._num(DZIRE_OBD_META.todayKm, attrs.today_km != null ? Number(attrs.today_km) : 0);
    const monthNum = this._num(DZIRE_OBD_META.monthKm, attrs.month_km != null ? Number(attrs.month_km) : 0);
    const lastTripNum = this._num(DZIRE_OBD_META.lastTripKm, attrs.last_trip_km != null ? Number(attrs.last_trip_km) : 0);
    const fmtKm = (n) => (Number.isFinite(n) ? Number(n).toLocaleString("en-IN") : "--");

    return `
      <div class="card span-6">
        <div class="card-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="t-ico-box ${isConn ? "blue" : ""}">${uiIcon("car", 18)}</div>
            <div>
              <h2 class="card-title">Dzire (2018) · Driving Distance</h2>
              <div class="card-sub">Last synced: ${esc(attrs.last_seen || "--")}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="sa-badge ${isConn ? "ok" : "muted"}">${esc(isConn ? "Synced" : "Home Sync")}</span>
            <button class="btn primary" style="padding:5px 10px;font-size:0.76rem;" data-dzire-check>${uiIcon("refresh", 13)} Pull</button>
            <button class="btn" style="padding:5px 10px;font-size:0.76rem;" data-jump-tab="devices">Details →</button>
          </div>
        </div>
        <div class="kpi-row">
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${DZIRE_OBD_META.odometer}">
            <div class="kpi-val" style="color:var(--solar);">${fmtKm(odoNum)} <span style="font-size:0.72rem;">km</span></div>
            <div class="kpi-label">Odometer</div>
          </div>
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${DZIRE_OBD_META.lastTripKm}">
            <div class="kpi-val" style="color:var(--sky);">+${fmtKm(lastTripNum)} <span style="font-size:0.72rem;">km</span></div>
            <div class="kpi-label">Last Trip</div>
          </div>
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${DZIRE_OBD_META.todayKm}">
            <div class="kpi-val" style="color:var(--money);">${fmtKm(todayNum)} <span style="font-size:0.72rem;">km</span></div>
            <div class="kpi-label">Today (Month ${fmtKm(monthNum)})</div>
          </div>
        </div>
      </div>
    `;
  }

  _renderCctvCard({ compact = false } = {}) {
    const stObj = this._st(CCTV_META.status);
    const attrs = stObj?.attributes || {};
    const online = attrs.online !== false && stObj?.state && !["unavailable", "Camera Offline", "Starting..."].includes(stObj.state);
    const stLabel = stObj?.state && stObj.state !== "unavailable" ? stObj.state : "Connecting...";
    const humansToday = this._num(CCTV_META.humansToday, attrs.humans_today ?? 0);
    const animalsToday = this._num(CCTV_META.animalsToday, attrs.animals_today ?? 0);
    const humansNow = this._num(CCTV_META.humansNow, attrs.humans_now ?? 0);
    const animalsNow = this._num(CCTV_META.animalsNow, attrs.animals_now ?? 0);
    const rainOn = this._st(CCTV_META.rainDetected)?.state === "on" || Boolean(attrs.rain_detected);
    const loiterOn = this._st(CCTV_META.loitering)?.state === "on" || Boolean(attrs.loitering_active);
    const rainScore = this._num(CCTV_META.rainScore, attrs.rain_score ?? 0);
    const dwellS = Number(attrs.max_person_dwell_s || 0);
    const breakdown = attrs.animal_breakdown || {};
    const breakdownTxt = Object.entries(breakdown).map(([k, v]) => `${k}: ${v}`).join(" · ");
    const events = Array.isArray(attrs.events) ? attrs.events : [];
    const shots = Array.isArray(attrs.loiter_shots) ? attrs.loiter_shots : [];
    const cfg = attrs.cfg || {};
    const loitSec = cfg.loiter_seconds ?? 45;
    const rainSens = cfg.rain_sensitivity ?? 55;
    const alexaEn = cfg.alexa_rain_enabled !== false;
    const loitEn = cfg.loiter_notify_enabled !== false;

    const showOverlay = this._cctvOverlay !== false;
    const paused = Boolean(this._cctvPaused);
    const base = `http://${this._hostIp()}:8133`;
    const mediaSrc = paused
      ? `${base}/snapshot.jpg?overlay=${showOverlay ? 1 : 0}`
      : `${base}/stream.mjpg?overlay=${showOverlay ? 1 : 0}`;
    const haCamEid = this._st(CCTV_META.camera) ? CCTV_META.camera : "camera.127_0_0_1";
    const spanCls = compact ? "span-6" : "span-12";
    const statusCls = rainOn ? "warn" : loiterOn ? "bad" : online ? "ok" : "muted";

    return `
      <div class="card ${spanCls}">
        <div class="card-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="t-ico-box ${rainOn ? "blue" : loiterOn ? "amber" : online ? "green" : ""}">${uiIcon("cctv", 18)}</div>
            <div>
              <h2 class="card-title">Front Gate CCTV · Live &amp; AI Monitor</h2>
              <div class="card-sub">${esc(attrs.camera_ip || "192.168.1.120")} · ${attrs.fps ? `${esc(attrs.fps)} fps` : "RTSP"} · ${attrs.infer_ms ? `AI ${esc(attrs.infer_ms)}ms` : "YOLOv8n"} · Rain ${Math.round(rainScore)}% (${esc(attrs.rain_zones ?? 0)}/9)</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="sa-badge ${statusCls}">${esc(stLabel)}</span>
            <button class="btn" style="padding:5px 9px;font-size:0.75rem;" data-cctv-overlay>${showOverlay ? "AI Boxes: ON" : "AI Boxes: OFF"}</button>
            <button class="btn" style="padding:5px 9px;font-size:0.75rem;" data-cctv-pause>${paused ? "Resume Live" : "Pause"}</button>
            ${compact ? `<button class="btn" style="padding:5px 9px;font-size:0.75rem;" data-jump-tab="devices">Controls →</button>` : `<button class="btn" style="padding:5px 9px;font-size:0.75rem;" data-cctv-hd>HD Snap</button>`}
          </div>
        </div>

        <div style="position:relative;border-radius:12px;overflow:hidden;background:#0a0f18;border:1px solid var(--border);margin-bottom:10px;">
          <img src="${esc(mediaSrc)}" data-cctv-src="${esc(mediaSrc)}" alt="Front Gate CCTV Live" style="width:100%;display:block;max-height:${compact ? "240px" : "420px"};object-fit:contain;background:#0a0f18;cursor:pointer;" data-more-info="${esc(haCamEid)}" />
          <div style="position:absolute;top:8px;left:8px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none;">
            <span style="padding:3px 8px;border-radius:999px;font-size:0.7rem;font-weight:700;background:rgba(15,23,42,0.78);color:#fff;">${paused ? "SNAPSHOT" : "● LIVE"}</span>
            ${rainOn ? `<span style="padding:3px 8px;border-radius:999px;font-size:0.7rem;font-weight:700;background:rgba(2,132,199,0.9);color:#fff;">RAIN · ALEXA ALERT</span>` : ""}
            ${loiterOn ? `<span style="padding:3px 8px;border-radius:999px;font-size:0.7rem;font-weight:700;background:rgba(220,38,38,0.9);color:#fff;">PERSON LONG STAY ${dwellS}s</span>` : ""}
          </div>
        </div>

        <div class="kpi-row">
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${CCTV_META.humansToday}">
            <div class="kpi-val" style="color:var(--money);">${humansToday}</div>
            <div class="kpi-label">Humans Passed (${humansNow} now)</div>
          </div>
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${CCTV_META.animalsToday}">
            <div class="kpi-val" style="color:var(--solar);">${animalsToday}</div>
            <div class="kpi-label">${breakdownTxt ? esc(breakdownTxt) : `Animals Passed (${animalsNow} now)`}</div>
          </div>
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${CCTV_META.rainDetected}">
            <div class="kpi-val" style="color:${rainOn ? "var(--sky)" : "var(--ink)"};">${rainOn ? "RAIN" : "Dry"}</div>
            <div class="kpi-label">Alexa Auto-Announce · ${Math.round(rainScore)}%</div>
          </div>
          <div class="kpi-box" style="cursor:pointer;" data-more-info="${CCTV_META.loitering}">
            <div class="kpi-val" style="color:${loiterOn ? "var(--bad)" : "var(--ink)"};">${dwellS}s</div>
            <div class="kpi-label">Person Dwell (Notify ≥${loitSec}s)</div>
          </div>
        </div>

        ${
          compact
            ? ""
            : `
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;padding:10px 12px;border-radius:10px;background:rgba(148,163,184,0.08);">
            <label style="font-size:0.76rem;color:var(--muted);display:flex;align-items:center;gap:5px;">
              Loiter (s):
              <input type="number" min="10" max="600" value="${esc(String(loitSec))}" data-cctv-loiter-sec style="width:62px;padding:4px 6px;border-radius:7px;border:1px solid var(--border);background:var(--card);color:var(--ink);font-size:0.78rem;" />
            </label>
            <label style="font-size:0.76rem;color:var(--muted);display:flex;align-items:center;gap:5px;">
              Rain Sens (%):
              <input type="number" min="10" max="100" value="${esc(String(rainSens))}" data-cctv-rain-sens style="width:58px;padding:4px 6px;border-radius:7px;border:1px solid var(--border);background:var(--card);color:var(--ink);font-size:0.78rem;" />
            </label>
            <label style="font-size:0.76rem;color:var(--muted);display:flex;align-items:center;gap:4px;">
              <input type="checkbox" ${alexaEn ? "checked" : ""} data-cctv-alexa-en /> Alexa Rain
            </label>
            <label style="font-size:0.76rem;color:var(--muted);display:flex;align-items:center;gap:4px;">
              <input type="checkbox" ${loitEn ? "checked" : ""} data-cctv-loiter-en /> Loiter Notify Only
            </label>
            <button class="btn primary" style="padding:5px 10px;font-size:0.75rem;" data-cctv-save-cfg>Save Rules</button>
            <button class="btn" style="padding:5px 10px;font-size:0.75rem;" data-cctv-test-rain>Test Alexa Rain</button>
            <button class="btn" style="padding:5px 10px;font-size:0.75rem;" data-cctv-test-loiter>Test Loiter Notify</button>
            <button class="btn" style="padding:5px 10px;font-size:0.75rem;" data-cctv-reset>Reset Today</button>
          </div>
          <div style="margin-top:10px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <span style="font-size:0.74rem;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:0.04em;">Saved Gate Snapshots · Animals &amp; Loitering (${shots.length})</span>
              ${shots.length > 0 ? `<button class="btn" style="padding:3px 8px;font-size:0.72rem;" data-cctv-clear-shots>Clear Photos</button>` : ""}
            </div>
            ${
              shots.length > 0
                ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:8px;">
                    ${shots
                      .slice(0, 12)
                      .map((sh) => {
                        const kind = sh.kind || (sh.is_test ? "test" : String(sh.file || "").startsWith("animal_") ? "animal" : "loiter");
                        const badgeTxt =
                          kind === "animal"
                            ? `${String(sh.label || "animal").toUpperCase()}${sh.conf ? ` · ${Math.round(Number(sh.conf) * 100)}%` : ""}`
                            : sh.is_test
                              ? "TEST"
                              : `LOITER · ${sh.dwell_s || 0}s`;
                        const badgeCol = kind === "animal" ? "#38bdf8" : "#f87171";
                        return `<div data-cctv-shot-open="${esc(sh.file)}" style="position:relative;border-radius:10px;overflow:hidden;border:1px solid var(--border);background:#0a0f18;cursor:pointer;">
                          <img src="${esc(`${base}/snapshots/${encodeURIComponent(sh.file)}`)}" alt="${esc(badgeTxt)}" style="width:100%;height:105px;object-fit:cover;display:block;" />
                          <button type="button" data-cctv-del-shot="${esc(sh.file)}" title="Delete screenshot" style="position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:999px;border:none;background:rgba(15,23,42,0.82);color:#fff;font-size:0.78rem;line-height:1;cursor:pointer;">×</button>
                          <div style="padding:4px 7px;font-size:0.7rem;display:flex;justify-content:space-between;gap:6px;background:rgba(15,23,42,0.78);color:#e2e8f0;">
                            <span style="font-weight:700;color:${badgeCol};">${esc(badgeTxt)}</span>
                            <span>${esc(String(sh.ts || "").replace(/ IST$/, "").slice(5))}</span>
                          </div>
                        </div>`;
                      })
                      .join("")}
                  </div>`
                : `<div class="card-sub">No animal or loiter snapshots saved yet. Any detected animal or a person dwelling ≥${loitSec}s automatically saves a timestamped photo here.</div>`
            }
          </div>
          ${
            events.length > 0
              ? `<div style="margin-top:10px;">
                  <div style="font-size:0.74rem;font-weight:600;color:var(--muted);margin-bottom:5px;text-transform:uppercase;letter-spacing:0.04em;">Recent CCTV Detections &amp; Alerts</div>
                  <div style="display:flex;flex-direction:column;gap:4px;max-height:150px;overflow-y:auto;">
                    ${events
                      .slice(0, 8)
                      .map(
                        (ev) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 9px;border-radius:8px;background:rgba(148,163,184,0.07);font-size:0.77rem;">
                          <span>${esc(ev.text || ev.kind || "")}</span>
                          <span style="color:var(--muted);white-space:nowrap;">${esc(ev.ts || "")}</span>
                        </div>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
        `
        }
      </div>
    `;
  }

  _renderDevices() {
    const panel = this.shadowRoot.querySelector('[data-panel="devices"]');
    if (panel.querySelector("input[type='number']:focus, input[type='text']:focus, input[type='url']:focus, select:focus")) return;
    const html = `
      <div class="grid-main">
        ${this._renderCctvCard({ compact: false })}
        ${this._renderDreameF9Card({ compact: false })}
        ${this._renderMainFanCard({ compact: false })}
        ${this._renderCoredyVacuumCard({ compact: false })}
        ${this._renderBedroom4GangCard({ compact: false })}
        ${this._renderDzireObdCard()}
      </div>
    `;
    this._mountHtmlPreservingStream(panel, html);
    this._bindInteractive(panel);
    requestAnimationFrame(() => {
      if (this._dreameViewMode === "lidar3d") this._drawDreameLidar3dCanvas();
      else if (this._dreameViewMode === "lidar") this._drawDreameLidarCanvas();
      this._drawDreameMissedCanvas();
    });
  }

  _renderSolarStatusBanner() {
    const stObj = this._st("sensor.solar_bridge_status");
    if (!stObj) return "";
    const attrs = stObj.attributes || {};
    const stateVal = String(attrs.state || stObj.state || "");
    const verifReq = Boolean(attrs.verification_required) || stateVal === "verification_required_e903";
    const authBlk = Boolean(attrs.auth_blocked) || stateVal === "auth_blocked";
    if (!verifReq && !authBlk) return "";
    const vUrl = String(attrs.verification_url || "https://web3.isolarcloud.in/");
    const title = verifReq
      ? "iSolarCloud Verification Required (E903)"
      : "iSolarCloud Login / Access Paused";
    const desc = verifReq
      ? "Sungrow flagged the IP/account with an Abnormal network environment security check. Sign in at web3.isolarcloud.in and complete the captcha, then click Retry Solar Sync."
      : "GoSungrow paused retries after an account authentication error. After resolving login access, click Retry Solar Sync.";
    return `
      <div class="card span-12" style="padding:14px 18px;border:1px solid rgba(251,191,36,0.45);background:rgba(245,158,11,0.10);">
        <div class="sg-subbar" style="gap:14px;">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <span class="sa-badge warn">Action Needed</span>
              <strong style="color:var(--warn);font-size:0.95rem;">${esc(title)}</strong>
            </div>
            <div class="card-sub" style="color:var(--ink-muted);line-height:1.4;">${esc(desc)}</div>
          </div>
          <div class="sg-meter-inline" style="gap:8px;flex-wrap:wrap;">
            <a class="btn" href="${esc(vUrl)}" target="_blank" rel="noopener noreferrer">Open iSolarCloud ↗</a>
            <button class="btn primary" data-solar-retry-btn>Retry Solar Sync</button>
          </div>
        </div>
      </div>
    `;
  }

  _renderSolar() {
    const panel = this.shadowRoot.querySelector('[data-panel="solar"]');
    if (panel.querySelector("input[type='number']:focus, input[type='text']:focus, input[type='url']:focus, select:focus")) return;

    const bridgeAttrs = this._st("sensor.solar_cache_bridge")?.attributes || {};
    const latestBill = this._st("sensor.bescom_bills_ledger")?.attributes?.latest_bill || null;
    const d = {
      solarW: this._num("sensor.solar_power_watts", 0),
      dailyKwh: this._num("sensor.solar_production_daily", 0),
      monthGen: this._num("sensor.solar_monthly_generated", 0),
      yearGen: this._num("sensor.solar_yearly_generated", 0),
      totalKwh: this._num("sensor.solar_production_total", 0),
      dayEqHours: this._num("sensor.solar_cached_day_eq_hours", 0),
      monthEqHours: this._num("sensor.solar_cached_month_eq_hours", 0),
      co2Kg: this._num("sensor.solar_cached_co2_reduced", 0),
      trees: this._num("sensor.solar_cached_trees_planted", 0),
      lastSync: this._val("sensor.solar_cached_last_update", "--"),
      todayIncomeInr: Number.isFinite(Number(bridgeAttrs.today_income_inr)) ? Number(bridgeAttrs.today_income_inr) : 0,
      totalIncomeInr: Number.isFinite(Number(bridgeAttrs.total_income_inr)) ? Number(bridgeAttrs.total_income_inr) : 0,
      morningMonth: this._num("sensor.solar_morning_used_this_month", 0),
      exportMonth: this._num("sensor.solar_export_units_this_month", 0),
      savedMonth: this._num("sensor.solar_cost_saved_this_month", 0),
      impRate: this._num("input_number.bescom_import_tariff", 5.8),
      expRate: this._num("input_number.bescom_export_tariff", 2.7),
      basePct: this._num("input_number.morning_baseline_usage_percent", 30),
      nightImport: this._num("input_number.bescom_night_import_kwh", 166),
      meterExport: this._num("input_number.bescom_meter_export_kwh", 0),
      latestBill,
    };

    const cache = this._solarHistoryCache;

    let bodyHtml = "";
    if (this._solarSubTab === "overview") {
      bodyHtml = `
        <div class="card span-7">
          <div class="card-head">
            <div>
              <h2 class="card-title">Sungrow Telemetry &amp; Grid Status</h2>
              <div class="card-sub">SG3.0RS-L2-S (No CT Meter) · 100% Real iSolarCloud &amp; BESCOM Data</div>
            </div>
            <span class="sa-badge ok">Real API Only</span>
          </div>
          ${this._solarFlowSvg({
            solarW: d.solarW,
            dailyKwh: d.dailyKwh,
            monthGen: d.monthGen,
            latestBill: d.latestBill,
          })}
        </div>

        <div class="card span-5">
          <div class="card-head">
            <div>
              <h2 class="card-title">Today &amp; System Yield (API)</h2>
              <div class="card-sub">Last inverter sync: ${esc(d.lastSync)}</div>
            </div>
          </div>
          <div class="sg-tiles">
            <div class="sg-tile" style="cursor:pointer;" data-more-info="sensor.solar_power_watts">
              <div class="sg-tile-ico" style="background:rgba(245,158,11,0.16);color:var(--solar);">⚡</div>
              <div>
                <div class="sg-tile-label">Live AC Power</div>
                <div class="sg-tile-val">${d.solarW.toFixed(0)} W</div>
              </div>
            </div>
            <div class="sg-tile" style="cursor:pointer;" data-more-info="sensor.solar_production_daily">
              <div class="sg-tile-ico" style="background:rgba(245,158,11,0.14);color:var(--solar);">☀</div>
              <div>
                <div class="sg-tile-label">PV Production Today</div>
                <div class="sg-tile-val">${d.dailyKwh.toFixed(2)} kWh</div>
              </div>
            </div>
            <div class="sg-tile" style="cursor:pointer;" data-more-info="sensor.solar_cached_day_eq_hours">
              <div class="sg-tile-ico" style="background:rgba(96,165,250,0.14);color:var(--sky);">⏱</div>
              <div>
                <div class="sg-tile-label">Day / Month Eq Hours</div>
                <div class="sg-tile-val">${d.dayEqHours.toFixed(2)}h · ${d.monthEqHours.toFixed(1)}h</div>
              </div>
            </div>
            <div class="sg-tile" style="cursor:pointer;" data-more-info="sensor.solar_monthly_generated">
              <div class="sg-tile-ico" style="background:rgba(16,185,129,0.14);color:var(--money);">∑</div>
              <div>
                <div class="sg-tile-label">Month / Year Yield</div>
                <div class="sg-tile-val">${d.monthGen.toFixed(1)} · ${d.yearGen.toFixed(0)} kWh</div>
              </div>
            </div>
            <div class="sg-tile" style="cursor:pointer;" data-more-info="sensor.solar_production_total">
              <div class="sg-tile-ico" style="background:rgba(34,197,94,0.14);color:var(--money);">🌿</div>
              <div>
                <div class="sg-tile-label">CO₂ Saved &amp; Lifetime</div>
                <div class="sg-tile-val">${d.co2Kg.toFixed(0)} kg · ${d.totalKwh.toFixed(0)} kWh</div>
              </div>
            </div>
            <div class="sg-tile" style="cursor:pointer;" data-more-info="sensor.solar_cached_trees_planted">
              <div class="sg-tile-ico" style="background:rgba(56,189,248,0.14);color:var(--sky);">🌳</div>
              <div>
                <div class="sg-tile-label">Trees Equivalent</div>
                <div class="sg-tile-val">${d.trees.toFixed(1)} trees</div>
              </div>
            </div>
          </div>
          <div class="kpi-row" style="margin-top:4px;">
            <div class="kpi-box" style="cursor:pointer;" data-more-info="sensor.solar_cache_bridge">
              <div class="kpi-val" style="font-size:1.35rem;">₹${d.todayIncomeInr.toFixed(2)}</div>
              <div class="kpi-label">iSolarCloud Today Income</div>
            </div>
            <div class="kpi-box" style="cursor:pointer;" data-more-info="sensor.solar_production_total">
              <div class="kpi-val" style="font-size:1.35rem;">₹${d.totalIncomeInr.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</div>
              <div class="kpi-label">Lifetime Income (API)</div>
            </div>
          </div>
        </div>

        <div class="card span-6">
          <div class="card-head">
            <div>
              <h2 class="card-title">Solar PV Output (24h)</h2>
              <div class="card-sub">Real inverter AC generation (Watts)</div>
            </div>
          </div>
          ${this._buildLineChartSvg(
            "sgPower24",
            cache?.powerBins || [],
            [{ key: "pv", name: "Solar PV (API)", color: "#f59e0b" }],
            "W"
          )}
        </div>

        <div class="card span-6">
          <div class="card-head">
            <div>
              <h2 class="card-title">Daily Yield (Today)</h2>
              <div class="card-sub">Cumulative inverter kWh since 05:00 IST</div>
            </div>
          </div>
          ${this._buildLineChartSvg(
            "sgEnergyToday",
            cache?.todayBins || [],
            [{ key: "gen", name: "Generated (API)", color: "#f59e0b" }],
            "kWh"
          )}
        </div>

        ${this._renderSolarBescomCard(d)}
      `;
    } else if (this._solarSubTab === "summary") {
      const bars = this._getSummaryBars(this._solarSummaryPeriod, d.basePct);
      const sumGen = bars.reduce((a, b) => a + b.gen, 0);
      const avgGen = bars.length > 0 ? sumGen / bars.length : 0;
      const maxBar = bars.reduce((mx, b) => Math.max(mx, b.gen), 0);
      bodyHtml = `
        <div class="card span-12">
          <div class="card-head">
            <div>
              <h2 class="card-title">Solar Generation Summary</h2>
              <div class="card-sub">Verified Sungrow recorder yield (${this._solarSummaryPeriod})</div>
            </div>
            <div class="sg-periods">
              <button class="sg-period-btn ${this._solarSummaryPeriod === "day" ? "active" : ""}" data-solar-period="day">Day</button>
              <button class="sg-period-btn ${this._solarSummaryPeriod === "month" ? "active" : ""}" data-solar-period="month">Month</button>
              <button class="sg-period-btn ${this._solarSummaryPeriod === "year" ? "active" : ""}" data-solar-period="year">Year</button>
            </div>
          </div>
          <div class="kpi-row">
            <div class="kpi-box">
              <div class="kpi-val" style="color:var(--solar);">${sumGen.toFixed(1)} kWh</div>
              <div class="kpi-label">Total Generated</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-val" style="color:var(--sky);">${avgGen.toFixed(1)} kWh</div>
              <div class="kpi-label">Average per Period</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-val" style="color:var(--money);">${maxBar.toFixed(1)} kWh</div>
              <div class="kpi-label">Best Period Yield</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-val" style="color:var(--ink);">${d.totalKwh.toFixed(0)} kWh</div>
              <div class="kpi-label">Lifetime Total</div>
            </div>
          </div>
          ${this._buildSummaryBarChart("sgSummaryBars", bars)}
        </div>
        ${this._renderSolarBescomCard(d)}
      `;
    } else {
      const trendBars = this._getSummaryBars("day", d.basePct);
      const parseDate = (v) => (typeof v === "number" && v < 1e11 ? new Date(v * 1000) : new Date(v));
      const peakBins = (cache?.dailyStats?.["sensor.solar_power_watts"] || []).map((r) => {
        const dt = parseDate(r.start);
        return {
          label: Number.isNaN(dt.getTime()) ? "--" : dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
          peakW: Math.max(0, Number(r.max ?? 0) || 0),
          meanW: Math.max(0, Number(r.mean ?? 0) || 0),
        };
      });
      if (peakBins.length === 0) {
        peakBins.push({
          label: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
          peakW: d.solarW,
          meanW: d.solarW,
        });
      }

      bodyHtml = `
        <div class="card span-6">
          <div class="card-head">
            <div>
              <h2 class="card-title">14-Day PV Generation Trend</h2>
              <div class="card-sub">Daily real Sungrow yield (kWh)</div>
            </div>
          </div>
          ${this._buildLineChartSvg(
            "sgTrendYield",
            trendBars,
            [{ key: "gen", name: "Generated (kWh)", color: "#f59e0b" }],
            "kWh"
          )}
        </div>

        <div class="card span-6">
          <div class="card-head">
            <div>
              <h2 class="card-title">Daily Peak & Mean PV Output</h2>
              <div class="card-sub">Recorded inverter wattage headroom (3.0 kW plant)</div>
            </div>
          </div>
          ${this._buildLineChartSvg(
            "sgTrendPeak",
            peakBins,
            [
              { key: "peakW", name: "Peak PV (W)", color: "#f59e0b" },
              { key: "meanW", name: "Day Mean (W)", color: "var(--money)" },
            ],
            "W"
          )}
        </div>

        ${this._renderSolarBescomCard(d)}
      `;
    }

    panel.innerHTML = `
      <div class="grid-main">
        <div class="card span-12" style="padding:14px 20px;">
          <div class="sg-subbar">
            <div class="sg-periods">
              <button class="sg-period-btn ${this._solarSubTab === "overview" ? "active" : ""}" data-solar-sub="overview">Overview</button>
              <button class="sg-period-btn ${this._solarSubTab === "summary" ? "active" : ""}" data-solar-sub="summary">Energy Summary</button>
              <button class="sg-period-btn ${this._solarSubTab === "trends" ? "active" : ""}" data-solar-sub="trends">Trends</button>
            </div>
            <div class="sg-meter-inline">
              <span class="card-sub">${this._solarFetching ? "Syncing history..." : `Total Lifetime: ${d.totalKwh.toFixed(0)} kWh`}</span>
              <button class="btn" id="sgRefreshHistoryBtn">Refresh Charts</button>
              <button class="btn primary" data-jump-tab="analysis">Deep Analysis →</button>
            </div>
          </div>
        </div>
        ${this._renderSolarStatusBanner()}
        ${bodyHtml}
      </div>
    `;

    this._bindInteractive(panel);
    this._bindSolarInteractions(panel);
  }

  _bindSolarInteractions(panel) {
    panel.querySelectorAll("[data-solar-retry-btn]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await this._call("rest_command", "solar_retry_sync", {});
        } finally {
          btn.disabled = false;
        }
      });
    });
    panel.querySelectorAll("[data-solar-sub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._solarSubTab = btn.dataset.solarSub;
        this._lastSig.solar = "";
        this._update();
      });
    });

    panel.querySelectorAll("[data-solar-period]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._solarSummaryPeriod = btn.dataset.solarPeriod;
        this._lastSig.solar = "";
        this._update();
      });
    });

    const refBtn = panel.querySelector("#sgRefreshHistoryBtn");
    if (refBtn) {
      refBtn.addEventListener("click", () => this._ensureSolarData(true));
    }

    const bindMeterDiff = (prevId, currId, btnId, prevEnt, currEnt, diffEnt, syncInpId) => {
      const pEl = panel.querySelector(prevId);
      const cEl = panel.querySelector(currId);
      const bEl = panel.querySelector(btnId);
      if (!pEl || !cEl || !bEl) return;
      const updateTxt = () => {
        const p = parseFloat(pEl.value);
        const c = parseFloat(cEl.value);
        const diff = Number.isFinite(p) && Number.isFinite(c) ? Math.max(0, +(c - p).toFixed(2)) : 0;
        bEl.textContent = `Apply ${diff} kWh`;
      };
      pEl.addEventListener("input", updateTxt);
      cEl.addEventListener("input", updateTxt);
      bEl.addEventListener("click", () => {
        const p = parseFloat(pEl.value);
        const c = parseFloat(cEl.value);
        if (!Number.isFinite(p) || !Number.isFinite(c)) return;
        const diff = Math.max(0, +(c - p).toFixed(2));
        this._call("input_number", "set_value", { entity_id: prevEnt, value: p });
        this._call("input_number", "set_value", { entity_id: currEnt, value: c });
        this._call("input_number", "set_value", { entity_id: diffEnt, value: diff });
        const targetEl = panel.querySelector(syncInpId);
        if (targetEl) targetEl.value = String(diff);
      });
    };

    bindMeterDiff(
      "#bescomPrevRdg",
      "#bescomCurrRdg",
      "#bescomApplyDiffBtn",
      "input_number.bescom_meter_import_prev",
      "input_number.bescom_meter_import_curr",
      "input_number.bescom_night_import_kwh",
      "#bescomNightImpInput"
    );
    bindMeterDiff(
      "#bescomExpPrevRdg",
      "#bescomExpCurrRdg",
      "#bescomApplyExpDiffBtn",
      "input_number.bescom_meter_export_prev",
      "input_number.bescom_meter_export_curr",
      "input_number.bescom_meter_export_kwh",
      "#bescomExpMeterInput"
    );

    const fileToB64 = (file) =>
      new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => {
          const s = String(fr.result || "");
          resolve(s.includes(",") ? s.split(",")[1] : s);
        };
        fr.onerror = () => reject(fr.error || new Error("File read failed"));
        fr.readAsDataURL(file);
      });

    const bescomUrl = (p) => `http://${this._hostIp()}:8129${p}`;
    const postBescom = async (path, method = "POST", bodyObj = null) => {
      const opts = { method };
      if (bodyObj !== null) {
        opts.headers = { "Content-Type": "application/json" };
        opts.body = JSON.stringify(bodyObj);
      }
      const resp = await fetch(bescomUrl(path), opts);
      const data = await resp.json();
      if (!resp.ok || data.ok === false) throw new Error(data.error || `HTTP ${resp.status}`);
      return data;
    };

    panel.querySelectorAll("[data-bescom-upload]").forEach((box) => {
      const uploadBtn = box.querySelector("[data-bescom-btn]");
      const fInp = box.querySelector("[data-bescom-file]");
      const stEl = box.querySelector("[data-bescom-status]");
      const applyChk = box.querySelector("[data-bescom-apply]");
      if (!uploadBtn) return;
      uploadBtn.addEventListener("click", async () => {
        const file = fInp?.files?.[0];
        if (!file) {
          if (stEl) stEl.textContent = "Please choose a BESCOM PDF or bill image first.";
          return;
        }
        uploadBtn.disabled = true;
        if (stEl) stEl.textContent = `Uploading & running PDF/OCR extraction on ${file.name}...`;
        try {
          const data_b64 = await fileToB64(file);
          const res = await postBescom("/api/bills/upload", "POST", {
            filename: file.name,
            data_b64,
            apply_to_ha: Boolean(applyChk?.checked),
          });
          const b = res.bill || {};
          if (stEl) {
            stEl.innerHTML =
              `<span style="color:var(--money);">✓ Extracted (${esc(b.method || "pdf")})</span> · ` +
              `<strong>${esc(b.bill_month || b.billing_period || b.filename)}</strong> · ` +
              `Import: <strong>${b.import_kwh ?? "--"} kWh</strong> · ` +
              `Export: <strong>${b.export_kwh ?? "--"} kWh</strong> · ` +
              `SRTPV: <strong>${b.srtpv_kwh ?? "--"} kWh</strong> · ` +
              `Credit/Pay: <strong>₹${b.srtpv_credit_balance_inr || b.net_payable_inr || 0}</strong>`;
          }
        } catch (err) {
          if (stEl) stEl.textContent = `Upload failed: ${err.message}`;
        } finally {
          uploadBtn.disabled = false;
        }
      });
    });

    const billSt = panel.querySelector("#saBillActionStatus");
    panel.querySelectorAll("[data-bill-apply]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const res = await postBescom(`/api/bills/${encodeURIComponent(btn.dataset.billApply)}/apply`, "POST", {});
          if (billSt) billSt.textContent = `Applied bill to ${(res.applied_entities || []).length} HA helper(s).`;
        } catch (err) {
          if (billSt) billSt.textContent = `Apply error: ${err.message}`;
        } finally {
          btn.disabled = false;
        }
      });
    });

    panel.querySelectorAll("[data-bill-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await postBescom(`/api/bills/${encodeURIComponent(btn.dataset.billDel)}`, "DELETE");
          if (billSt) billSt.textContent = "Removed bill from BESCOM ledger.";
        } catch (err) {
          if (billSt) billSt.textContent = `Delete error: ${err.message}`;
          btn.disabled = false;
        }
      });
    });

    const alexaSt = panel.querySelector("#saAlexaStatus");
    const copyHdrBtn = panel.querySelector("#saCopySheetHdrBtn");
    if (copyHdrBtn) {
      copyHdrBtn.addEventListener("click", async () => {
        const hdr = "Timestamp\tDate\tTotal Solar Gen Today (kWh)\tAmount Saved Today (INR)\tTotal Yield (kWh)\tCurrent Est Payback or Bill (INR)\tNotes";
        try {
          await navigator.clipboard.writeText(hdr);
          if (alexaSt) alexaSt.innerHTML = `<span style="color:var(--money);">✓ Copied Google Sheet header row — paste into cell A1 in Google Sheets.</span>`;
        } catch {
          if (alexaSt) alexaSt.textContent = `Headers: ${hdr}`;
        }
      });
    }

    const saveCfgBtn = panel.querySelector("#saSaveAlexaCfgBtn");
    if (saveCfgBtn) {
      saveCfgBtn.addEventListener("click", async () => {
        saveCfgBtn.disabled = true;
        try {
          const res = await postBescom("/api/alexa/config", "POST", {
            alexa_webhook_url: (panel.querySelector("#saAlexaWebhookInp")?.value || "").trim(),
            sheet_csv_url: (panel.querySelector("#saSheetCsvUrlInp")?.value || "").trim(),
            auto_log_enabled: Boolean(panel.querySelector("#saAutoLogChk")?.checked),
          });
          const extSt = res?.status?.ext_sheet_status || "";
          if (alexaSt) alexaSt.innerHTML = `<span style="color:var(--money);">✓ Saved Alexa &amp; Google Sheet bridge config${extSt ? ` (${esc(extSt)})` : ""}.</span>`;
        } catch (err) {
          if (alexaSt) alexaSt.textContent = `Save failed: ${err.message}`;
        } finally {
          saveCfgBtn.disabled = false;
        }
      });
    }

    const appBtn = panel.querySelector("#saExcelAppendBtn");
    if (appBtn) {
      appBtn.addEventListener("click", async () => {
        appBtn.disabled = true;
        if (alexaSt) alexaSt.textContent = "Appending live HA solar row to Excel & triggering Alexa...";
        try {
          const res = await postBescom("/api/excel/append", "POST", { note: "Dashboard Log" });
          if (alexaSt) {
            alexaSt.innerHTML = `<span style="color:var(--money);">✓ Row logged (${esc(res.dispatch)})</span>: "${esc(res.speech)}"`;
          }
        } catch (err) {
          if (alexaSt) alexaSt.textContent = `Append failed: ${err.message}`;
        } finally {
          appBtn.disabled = false;
        }
      });
    }

    const spkBtn = panel.querySelector("#saAlexaSpeakBtn");
    if (spkBtn) {
      spkBtn.addEventListener("click", async () => {
        spkBtn.disabled = true;
        if (alexaSt) alexaSt.textContent = "Sending live Alexa announcement...";
        try {
          const res = await postBescom("/api/alexa/speak", "POST", {});
          if (alexaSt) {
            alexaSt.innerHTML = `<span style="color:var(--money);">✓ Spoken (${esc(res.dispatch)})</span>: "${esc(res.speech)}"`;
          }
        } catch (err) {
          if (alexaSt) alexaSt.textContent = `Speak failed: ${err.message}`;
        } finally {
          spkBtn.disabled = false;
        }
      });
    }

    const xlUpBtn = panel.querySelector("#saExcelUploadBtn");
    if (xlUpBtn) {
      xlUpBtn.addEventListener("click", async () => {
        const f = panel.querySelector("#saExcelFileInp")?.files?.[0];
        if (!f) {
          if (alexaSt) alexaSt.textContent = "Select an edited .xlsx file first.";
          return;
        }
        xlUpBtn.disabled = true;
        try {
          const data_b64 = await fileToB64(f);
          const res = await postBescom("/api/excel/upload", "POST", { data_b64 });
          if (alexaSt) {
            alexaSt.innerHTML = `<span style="color:var(--money);">✓ Uploaded ${res.rows} rows &amp; spoke latest row</span>`;
          }
        } catch (err) {
          if (alexaSt) alexaSt.textContent = `Excel upload failed: ${err.message}`;
        } finally {
          xlUpBtn.disabled = false;
        }
      });
    }

    this._bindChartTooltips(panel);
  }
  _bindChartTooltips(container) {
    container.querySelectorAll("[data-sg-chart]").forEach((wrap) => {
      const svg = wrap.querySelector("svg");
      const tip = wrap.querySelector(".sg-tip");
      const hline = wrap.querySelector(".sg-hover-line");
      let pts = [];
      try {
        pts = JSON.parse(wrap.dataset.sgPoints || "[]");
      } catch (_e) {
        pts = [];
      }
      if (!svg || !tip || pts.length === 0) return;
      const unit = wrap.dataset.sgUnit || "";
      const isBar = wrap.dataset.sgMode === "bar";
      let activeIdx = -1;

      const showIdx = (idx, pointerX = null) => {
        activeIdx = Math.min(pts.length - 1, Math.max(0, idx));
        const item = pts[activeIdx];
        const svgX = isBar
          ? 44 + ((activeIdx + 0.5) / Math.max(1, pts.length)) * (680 - 44 - 14)
          : 44 + (activeIdx / Math.max(1, pts.length - 1)) * (680 - 44 - 14);
        if (hline) {
          hline.setAttribute("x1", svgX.toFixed(1));
          hline.setAttribute("x2", svgX.toFixed(1));
          hline.style.display = "block";
        }
        tip.innerHTML =
          `<div style="font-weight:700;margin-bottom:4px;">${esc(item.label)}</div>` +
          item.vals
            .map(
              (v) =>
                `<div style="display:flex;justify-content:space-between;gap:12px;">` +
                `<span style="color:${esc(v.color)};">● ${esc(v.name)}</span>` +
                `<strong>${Number(v.v).toFixed(unit === "W" ? 0 : 2)} ${esc(unit)}</strong></div>`
            )
            .join("");
        tip.classList.remove("hidden");
        const wrapRect = wrap.getBoundingClientRect();
        const anchorX =
          pointerX !== null
            ? pointerX - wrapRect.left
            : (svgX / 680) * Math.max(1, wrapRect.width);
        const left = Math.min(wrapRect.width - 175, Math.max(8, anchorX + 12));
        tip.style.left = `${left}px`;
        tip.style.top = "10px";
      };

      const hideTip = () => {
        activeIdx = -1;
        tip.classList.add("hidden");
        if (hline) hline.style.display = "none";
      };

      const scrubClientX = (clientX) => {
        const rect = svg.getBoundingClientRect();
        const plotLeftFrac = 44 / 680;
        const plotWidthFrac = (680 - 44 - 14) / 680;
        const relX = Math.max(
          0,
          Math.min(1, ((clientX - rect.left) / Math.max(1, rect.width) - plotLeftFrac) / plotWidthFrac)
        );
        const idx = isBar
          ? Math.floor(relX * pts.length)
          : Math.round(relX * (pts.length - 1));
        showIdx(idx, clientX);
      };

      svg.addEventListener("mousemove", (ev) => scrubClientX(ev.clientX));
      svg.addEventListener("touchstart", (ev) => {
        if (ev.touches?.[0]) scrubClientX(ev.touches[0].clientX);
      }, { passive: true });
      svg.addEventListener("touchmove", (ev) => {
        if (ev.touches?.[0]) scrubClientX(ev.touches[0].clientX);
      }, { passive: true });
      svg.addEventListener("mouseleave", hideTip);
      wrap.addEventListener("blur", hideTip);
      wrap.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowRight") {
          ev.preventDefault();
          showIdx(activeIdx < 0 ? 0 : activeIdx + 1);
        } else if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          showIdx(activeIdx <= 0 ? pts.length - 1 : activeIdx - 1);
        } else if (ev.key === "Escape") {
          hideTip();
        }
      });
    });
  }

  _computeSolarAnalysisModel() {
    const bridge = this._st("sensor.solar_cache_bridge")?.attributes || {};
    const numAttr = (k, fb) => {
      const v = Number(bridge[k]);
      return Number.isFinite(v) && v >= 0 ? v : fb;
    };

    const capacityKw = numAttr("capacity_kwp", 3.0) || 3.0;
    const installDate = String(bridge.install_date || "2026-08-19");
    const runDays = Math.max(1, numAttr("run_days", 130));
    const invModel = String(bridge.inverter_model || "SG3.0RS-L2-S");
    const invSn = String(bridge.inverter_sn || "I2660405242");

    const todayKwh = this._num("sensor.solar_production_daily", 0);
    const monthGen = this._num("sensor.solar_monthly_generated", 0);
    const yearGen = this._num("sensor.solar_yearly_generated", 0);
    const totalKwh = this._num("sensor.solar_production_total", 0);
    const dayEqHours = this._num("sensor.solar_cached_day_eq_hours", 0);
    const monthEqHours = this._num("sensor.solar_cached_month_eq_hours", 0);
    const co2Kg = this._num("sensor.solar_cached_co2_reduced", 0);
    const trees = this._num("sensor.solar_cached_trees_planted", 0);
    const coalKg = numAttr("coal_reduce_kg", +(totalKwh * 0.404).toFixed(1));
    const so2Kg = numAttr("so2_reduce_kg", +(totalKwh * 0.03).toFixed(2));
    const kmReduce = numAttr("km_reduce", Math.round(totalKwh * 8.6956));
    const noxKg = +(totalKwh * 0.015).toFixed(1);

    const impRate = this._num("input_number.bescom_import_tariff", 5.8);
    const expRate = this._num("input_number.bescom_export_tariff", 2.7);
    const basePct = this._num("input_number.morning_baseline_usage_percent", 30);
    const nightImport = this._num("input_number.bescom_night_import_kwh", 166);
    const meterExport = Math.max(0, this._num("input_number.bescom_meter_export_kwh", 0));
    const hasRealExport = meterExport > 0 && monthGen > 0 && meterExport <= monthGen;

    const now = new Date();
    const dayOfMonth = Math.max(1, now.getDate());
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthName = now.toLocaleDateString("en-IN", { month: "short", year: "numeric" });

    const decDailyAvg = monthGen / dayOfMonth;
    const monthProjGen = +(decDailyAvg * daysInMonth).toFixed(1);
    const lifeDailyAvg = totalKwh / runDays;
    const annualProjKwh = Math.round(lifeDailyAvg * 365);

    const specificToday = todayKwh / capacityKw;
    const specificDecAvg = decDailyAvg / capacityKw;
    const specificLifeAvg = lifeDailyAvg / capacityKw;

    const exportMtd = hasRealExport ? +meterExport.toFixed(2) : +Math.max(0, monthGen * (1 - basePct / 100)).toFixed(2);
    const morningMtd = hasRealExport ? +Math.max(0, monthGen - exportMtd).toFixed(2) : +(monthGen * (basePct / 100)).toFixed(2);
    const effectiveMorningPct = hasRealExport && monthGen > 0 ? +Math.max(0, (morningMtd / monthGen) * 100).toFixed(1) : basePct;
    const grossExpMtd = +(exportMtd - nightImport).toFixed(2);
    const paybackMtd = grossExpMtd > 0 ? +(grossExpMtd * expRate).toFixed(2) : 0;
    const netImportMtd = grossExpMtd < 0 ? +(-grossExpMtd).toFixed(2) : 0;
    const importCostMtd = +(netImportMtd * impRate).toFixed(2);

    const selfUseSavedMtd = +(morningMtd * impRate).toFixed(2);
    const nightOffsetSavedMtd = +(Math.min(exportMtd, nightImport) * impRate).toFixed(2);
    const totalEconomicValueMtd = +(selfUseSavedMtd + nightOffsetSavedMtd + paybackMtd).toFixed(2);

    const projExport = +Math.max(0, monthProjGen * (1 - effectiveMorningPct / 100)).toFixed(1);
    const projGrossExp = +(projExport - nightImport).toFixed(1);
    const projPayback = projGrossExp > 0 ? +(projGrossExp * expRate).toFixed(2) : 0;
    const projImportCost = projGrossExp < 0 ? +(Math.abs(projGrossExp) * impRate).toFixed(2) : 0;
    const breakEvenMargin = +(exportMtd - nightImport).toFixed(1);

    // 60-day Recorder analysis
    const cache = this._solarHistoryCache || {};
    const parseDate = (v) => (typeof v === "number" && v < 1e11 ? new Date(v * 1000) : new Date(v));

    const hourBuckets = new Map();
    for (let h = 6; h <= 18; h++) hourBuckets.set(h, { sumMean: 0, n: 0, maxPeak: 0 });
    let allTimePeakW = 0;
    let allTimePeakDate = "--";
    for (const r of cache.hourlyPowerStats || []) {
      const dt = parseDate(r.start);
      if (Number.isNaN(dt.getTime())) continue;
      const mx = Math.max(0, Number(r.max ?? 0) || 0);
      const mn = Math.max(0, Number(r.mean ?? 0) || 0);
      if (mx > allTimePeakW) {
        allTimePeakW = mx;
        allTimePeakDate = dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      }
      const h = dt.getHours();
      if (h >= 6 && h <= 18 && (mn > 5 || mx > 5)) {
        const b = hourBuckets.get(h);
        b.sumMean += mn > 0 ? mn : mx;
        b.n += 1;
        b.maxPeak = Math.max(b.maxPeak, mx);
      }
    }
    const hourlyCurve = [];
    let bestHour = null;
    for (let h = 6; h <= 18; h++) {
      const b = hourBuckets.get(h);
      const avgW = b.n > 0 ? Math.round(b.sumMean / b.n) : 0;
      const peakW = Math.round(b.maxPeak);
      const row = { label: `${String(h).padStart(2, "0")}:00`, avgW, peakW };
      hourlyCurve.push(row);
      if (!bestHour || row.avgW > bestHour.avgW) bestHour = row;
    }

    // Verified active generation days in 60d recorder
    const dayMap = new Map();
    const ensureDay = (k) => {
      if (!dayMap.has(k)) dayMap.set(k, { key: k, gen: 0, peakW: 0, eqH: 0 });
      return dayMap.get(k);
    };
    const keyOf = (dt) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

    for (const sid of [
      "sensor.solar_production_daily",
      "sensor.roof_gosungrow_YOUR_PLANT_ID_sungrow_gosungrow_today_energy",
      "sensor.roof_gosungrow_getpslist_gosungrow_getpslist_gosungrow_today_energy",
    ]) {
      for (const r of cache.stats60d?.[sid] || []) {
        const dt = parseDate(r.start);
        if (Number.isNaN(dt.getTime())) continue;
        const dRec = ensureDay(keyOf(dt));
        dRec.gen = Math.max(dRec.gen, Math.max(0, Number(r.max ?? r.state ?? 0) || 0));
      }
    }
    for (const r of cache.stats60d?.["sensor.solar_power_watts"] || []) {
      const dt = parseDate(r.start);
      if (Number.isNaN(dt.getTime())) continue;
      const dRec = ensureDay(keyOf(dt));
      const mx = Math.max(0, Number(r.max ?? 0) || 0);
      dRec.peakW = Math.max(dRec.peakW, mx);
    }
    for (const r of cache.stats60d?.["sensor.roof_gosungrow_YOUR_PLANT_ID_sungrow_gosungrow_day_eq_hours"] || []) {
      const dt = parseDate(r.start);
      if (Number.isNaN(dt.getTime())) continue;
      const dRec = ensureDay(keyOf(dt));
      dRec.eqH = Math.max(dRec.eqH, Math.max(0, Number(r.max ?? r.state ?? 0) || 0));
    }
    const todayKey = keyOf(now);
    const todayRec = ensureDay(todayKey);
    todayRec.gen = Math.max(todayRec.gen, todayKwh);
    todayRec.eqH = Math.max(todayRec.eqH, dayEqHours);

    const verifiedDays = Array.from(dayMap.values())
      .filter((x) => x.gen > 0 && (x.peakW > 10 || x.key === todayKey))
      .sort((a, b) => (a.key > b.key ? -1 : 1));

    // Morning self-consumption % sensitivity table (actual Dec MTD + Projected 31d)
    const pctRows = [15, 20, 25, 30, 35, 40, 50].map((pct) => {
      const morn = +(monthGen * (pct / 100)).toFixed(1);
      const exp = +Math.max(0, monthGen - morn).toFixed(1);
      const gross = +(exp - nightImport).toFixed(1);
      const payback = gross > 0 ? +(gross * expRate).toFixed(2) : 0;
      const deficitCharge = gross < 0 ? +(Math.abs(gross) * impRate).toFixed(2) : 0;
      const totalVal = +(morn * impRate + Math.min(exp, nightImport) * impRate + payback).toFixed(0);
      return {
        pct,
        isCurrent: Math.abs(pct - basePct) < 2.5,
        morn,
        exp,
        gross,
        payback,
        deficitCharge,
        totalVal,
      };
    });

    // Night Import sensitivity curve (0 .. 340 kWh in steps of 20 kWh)
    const importCurve = [];
    for (let ni = 0; ni <= 340; ni += 20) {
      const gExp = exportMtd - ni;
      importCurve.push({
        label: `${ni}kWh`,
        payback: gExp > 0 ? +(gExp * expRate).toFixed(2) : 0,
        payable: gExp < 0 ? +(Math.abs(gExp) * impRate).toFixed(2) : 0,
      });
    }

    return {
      capacityKw,
      installDate,
      runDays,
      invModel,
      invSn,
      todayKwh,
      monthGen,
      yearGen,
      totalKwh,
      dayEqHours,
      monthEqHours,
      co2Kg,
      trees,
      coalKg,
      so2Kg,
      kmReduce,
      noxKg,
      impRate,
      expRate,
      basePct,
      effectiveMorningPct,
      meterExport,
      hasRealExport,
      nightImport,
      dayOfMonth,
      daysInMonth,
      monthName,
      decDailyAvg,
      monthProjGen,
      lifeDailyAvg,
      annualProjKwh,
      specificToday,
      specificDecAvg,
      specificLifeAvg,
      morningMtd,
      exportMtd,
      grossExpMtd,
      paybackMtd,
      netImportMtd,
      importCostMtd,
      selfUseSavedMtd,
      nightOffsetSavedMtd,
      totalEconomicValueMtd,
      projExport,
      projGrossExp,
      projPayback,
      projImportCost,
      breakEvenMargin,
      allTimePeakW,
      allTimePeakDate,
      hourlyCurve,
      bestHour,
      todayKey,
      verifiedDays,
      pctRows,
      importCurve,
    };
  }

  _calcNetMeteringMonth({ solarGen, dayLoad, nightLoad, impRate, expRate, withSolarFixed = 375, noSolarFixed = 450 }) {
    const totalLoad = dayLoad + nightLoad;
    const noSolarBill = +(totalLoad * impRate + noSolarFixed).toFixed(0);
    if (solarGen <= 0) return { totalLoad, noSolarBill, withSolarBill: noSolarBill, netGridUnits: totalLoad, savings: 0, exportKwh: 0 };

    const dayGridShortfall = Math.max(0, dayLoad - solarGen);
    const exportKwh = Math.max(0, solarGen - dayLoad);
    const totalImportUnits = nightLoad + dayGridShortfall;
    const netUnits = totalImportUnits - exportKwh; // >0 net import, <=0 net export surplus
    const energyCostOrCredit = netUnits > 0 ? netUnits * impRate : netUnits * expRate;
    const withSolarBill = Math.round(energyCostOrCredit + withSolarFixed);
    return {
      totalLoad: +totalLoad.toFixed(0),
      exportKwh: +exportKwh.toFixed(0),
      totalImportUnits: +totalImportUnits.toFixed(0),
      netGridUnits: +netUnits.toFixed(0),
      noSolarBill,
      withSolarBill,
      savings: noSolarBill - withSolarBill,
    };
  }

  _computeFutureAcProjection(m) {
    const sim = this._futureSim || { acCount: 2, acKw: 1.1, acDayHrs: 2.0, acNightHrs: 8.0, acMonthsYr: 8 };
    const acCount = Math.max(1, Math.min(6, Number(sim.acCount) || 2));
    const acKw = Math.max(0.4, Math.min(3.5, Number(sim.acKw) || 1.1));
    const acDayHrs = Math.max(0, Math.min(12, Number(sim.acDayHrs) || 0));
    const acNightHrs = Math.max(0, Math.min(24, Number(sim.acNightHrs) || 0));
    const acMonthsYr = Math.max(1, Math.min(12, Number(sim.acMonthsYr) || 8));

    // Verified baseline consumption derived from both BESCOM PDFs:
    // Pre-solar meter: 510.3 kWh / 2 mo = 255 kWh/mo; Current DEC-2026: 166 kWh night + ~30% daytime (~119 kWh) = ~285 kWh/mo.
    const baseMonthGen = Math.max(150, +(m.lifeDailyAvg * 30.4).toFixed(0));
    const baseDayLoad = +(baseMonthGen * (m.basePct / 100)).toFixed(0);
    const baseNightLoad = Math.max(0, m.nightImport);
    const baseTotalLoad = +(baseDayLoad + baseNightLoad).toFixed(0);

    const acDayKwh = +(acDayHrs * acKw * 30.4).toFixed(0);
    const acNightKwh = +(acNightHrs * acKw * 30.4).toFixed(0);
    const acTotalMonthlyKwh = acDayKwh + acNightKwh;

    const currentNoAc = this._calcNetMeteringMonth({
      solarGen: baseMonthGen,
      dayLoad: baseDayLoad,
      nightLoad: baseNightLoad,
      impRate: m.impRate,
      expRate: m.expRate,
    });

    const activeAcMonth = this._calcNetMeteringMonth({
      solarGen: baseMonthGen,
      dayLoad: baseDayLoad + acDayKwh,
      nightLoad: baseNightLoad + acNightKwh,
      impRate: m.impRate,
      expRate: m.expRate,
    });

    // 12-Month Bengaluru seasonal model calibrated cleanly so avg solar equals annualProjKwh (~4,777 kWh/yr)
    const monthsMeta = [
      { label: "Jan", solFactor: 1.02, season: "Winter", hotRank: 11 },
      { label: "Feb", solFactor: 1.08, season: "Winter", hotRank: 8 },
      { label: "Mar", solFactor: 1.14, season: "Summer", hotRank: 2 },
      { label: "Apr", solFactor: 1.11, season: "Summer", hotRank: 1 },
      { label: "May", solFactor: 1.05, season: "Summer", hotRank: 3 },
      { label: "Jun", solFactor: 0.86, season: "Monsoon", hotRank: 5 },
      { label: "Jul", solFactor: 0.78, season: "Monsoon", hotRank: 7 },
      { label: "Aug", solFactor: 0.84, season: "Monsoon", hotRank: 9 },
      { label: "Sep", solFactor: 0.92, season: "Monsoon", hotRank: 6 },
      { label: "Oct", solFactor: 1.04, season: "Post-Monsoon", hotRank: 4 },
      { label: "Nov", solFactor: 1.06, season: "Post-Monsoon", hotRank: 10 },
      { label: "Dec", solFactor: 1.10, season: "Winter", hotRank: 12 },
    ];
    const monthlySeries = monthsMeta.map((mt) => {
      const solarGen = +(baseMonthGen * mt.solFactor).toFixed(0);
      const isAcActive = mt.hotRank <= acMonthsYr;
      const acScale = !isAcActive ? 0 : mt.hotRank <= 3 ? 1.15 : 0.95;
      const dayLoad = baseDayLoad + Math.round(acDayKwh * acScale);
      const nightLoad = baseNightLoad + Math.round(acNightKwh * acScale);
      const calc = this._calcNetMeteringMonth({
        solarGen,
        dayLoad,
        nightLoad,
        impRate: m.impRate,
        expRate: m.expRate,
      });
      return {
        label: mt.label,
        season: mt.season,
        isAcActive,
        solarGen,
        load: calc.totalLoad,
        noSolar: calc.noSolarBill,
        withSolar: Math.max(0, calc.withSolarBill),
        rawWithSolar: calc.withSolarBill,
        netUnits: calc.netGridUnits,
        savings: calc.savings,
      };
    });

    const annualNoSolar = monthlySeries.reduce((a, b) => a + b.noSolar, 0);
    const annualWithSolar = monthlySeries.reduce((a, b) => a + b.rawWithSolar, 0);
    const annualSavings = annualNoSolar - annualWithSolar;
    const avgMonthlySolarGen = +(monthlySeries.reduce((a, b) => a + b.solarGen, 0) / 12).toFixed(0);
    const avgMonthlyLoad = +(monthlySeries.reduce((a, b) => a + b.load, 0) / 12).toFixed(0);
    const zeroBillExtraKwp = Math.max(0, +((avgMonthlyLoad - avgMonthlySolarGen) / (avgMonthlySolarGen / m.capacityKw)).toFixed(1));
    const estPeakNightKw = +(1.0 + acCount * acKw).toFixed(2); // ~1.0kW home night base + simultaneous ACs

    return {
      sim: { acCount, acKw, acDayHrs, acNightHrs, acMonthsYr },
      baseMonthGen,
      baseDayLoad,
      baseNightLoad,
      baseTotalLoad,
      acDayKwh,
      acNightKwh,
      acTotalMonthlyKwh,
      currentNoAc,
      activeAcMonth,
      monthlySeries,
      annualNoSolar,
      annualWithSolar,
      annualSavings,
      savings3Yr: annualSavings * 3,
      savings5Yr: annualSavings * 5,
      savings10Yr: annualSavings * 10,
      zeroBillExtraKwp,
      estPeakNightKw,
    };
  }

  _buildHourlyDispatchSection(m) {
    const activeHours = m.hourlyCurve.filter((h) => h.label >= "07:00" && h.label <= "17:00");
    const hasHourly = m.hourlyCurve.some((x) => x.avgW > 0);
    const peakHr = m.bestHour?.label || "12:00";
    const h09 = m.hourlyCurve.find((x) => x.label === "09:00")?.avgW || 0;
    const h11 = m.hourlyCurve.find((x) => x.label === "11:00")?.avgW || 0;
    const h12 = m.hourlyCurve.find((x) => x.label === "12:00")?.avgW || 0;
    const h13 = m.hourlyCurve.find((x) => x.label === "13:00")?.avgW || 0;
    const h14 = m.hourlyCurve.find((x) => x.label === "14:00")?.avgW || 0;
    const dropPct = h13 > 0 && h14 < h13 ? Math.round(((h13 - h14) / h13) * 100) : 0;
    const peakMaxW = Math.max(0, ...m.hourlyCurve.map((x) => x.peakW || 0));
    const mornLo = Math.min(h09, h11);
    const mornHi = Math.max(h09, h11);

    const hourRows = activeHours.map((h) => {
      const w = h.avgW;
      const pk = h.peakW;
      const headroom = Math.max(0, w - 250);
      let tierCls = "warn";
      let tierTxt = "IMPORT RISK";
      let advice = "Avoid heavy loads; mostly grid import";
      if (w >= 1750) {
        tierCls = "ok";
        tierTxt = "PRIME SOLAR";
        advice = "Best hour: Run Geyser (2kW) or 1 AC (1.1kW) + Washer";
      } else if (w >= 1250) {
        tierCls = "info";
        tierTxt = "STRONG WINDOW";
        advice = "Run 1 heavy load at a time (AC / Washer / Iron / Vacuum)";
      } else if (w >= 650) {
        tierCls = "warn";
        tierTxt = "LIGHT ONLY";
        advice = "Lights, fans, TV, laptop only — stop heating cycles";
      }
      return { label: h.label, w, pk, headroom, tierCls, tierTxt, advice };
    });

    return `
      <div class="card span-12">
        <div class="card-head">
          <div title="Derived directly from 60-day Home Assistant recorder hourly wattage on your roof">
            <h2 class="card-title">Best Hours to Run Appliances Without Grid Import</h2>
            <div class="card-sub">60-day recorder hourly curve · ${m.hourlyCurve.some((x) => x.avgW > 0) ? "actual PV output" : "awaiting samples"}</div>
          </div>
          <span class="sa-badge ok">#1 Golden Hour: ${esc(peakHr)} IST (${h12 > 0 ? `${h12} W` : `${m.bestHour?.avgW || 0} W`} avg)</span>
        </div>

        <div class="sa-kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
          <div class="sa-insight" style="background:rgba(16,185,129,0.08);border-color:rgba(52,211,153,0.28);" title="Schedule 1.5–2 kW loads (Geyser, Hot Laundry, Iron, AC pre-cool) between 12:00–14:00 IST">
            <span class="kpi-label">1. Golden Peak (${h12 > 0 ? "12:00–14:00" : "Midday"} IST)</span>
            <div style="font-size:1.15rem;font-weight:700;color:var(--money);margin:2px 0;">${hasHourly ? `${h12}–${h13} W avg · ${(peakMaxW / 1000).toFixed(1)} kW peak` : "Awaiting 60d samples"}</div>
            <div class="card-sub">Heavy: Geyser · Laundry · Iron · AC</div>
          </div>
          <div class="sa-insight" title="Run one heavy appliance (Washer or 1 Eco AC) plus robot vacuum charging; avoid stacking 2 kW Geyser + AC">
            <span class="kpi-label">2. Morning Safe (09:00–12:00 IST)</span>
            <div style="font-size:1.15rem;font-weight:700;color:var(--sky);margin:2px 0;">${hasHourly ? `${mornLo}–${mornHi} W recorded` : "Awaiting 60d samples"}</div>
            <div class="card-sub">Single Load: 1× Heavy + Vacuum</div>
          </div>
          <div class="sa-insight" style="background:rgba(245,158,11,0.08);border-color:rgba(251,191,36,0.28);" title="Finish all heavy chores before 14:00 IST as afternoon yield tapers sharply">
            <span class="kpi-label">3. Afternoon Cutoff (14:00 IST)</span>
            <div style="font-size:1.15rem;font-weight:700;color:var(--warn);margin:2px 0;">${hasHourly ? `${h13} → ${h14} W ${dropPct > 0 ? `(−${dropPct}%)` : ""}` : "Awaiting 60d samples"}</div>
            <div class="card-sub">Afternoon · Lights/Fans only</div>
          </div>
        </div>

        <div class="sa-table-wrap">
          <table class="sa-table">
            <thead>
              <tr>
                <th>Hour (IST)</th>
                <th>Avg Solar</th>
                <th>Recorded Peak</th>
                <th>Free Headroom*</th>
                <th>Tier</th>
                <th>Recommended Appliances to Run</th>
              </tr>
            </thead>
            <tbody>
              ${hourRows
                .map(
                  (r) => `
                  <tr class="${r.w >= 1750 ? "active-row" : ""}">
                    <td>${esc(r.label)}</td>
                    <td style="color:var(--solar);">${r.w} W</td>
                    <td>${r.pk} W</td>
                    <td style="color:var(--sky);">~${r.headroom} W</td>
                    <td><span class="sa-badge ${r.tierCls}">${esc(r.tierTxt)}</span></td>
                    <td style="white-space:normal;">${esc(r.advice)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
        <div class="card-sub">*Headroom excludes ~250 W daytime base load (fridge, router, lights, server phone)</div>
      </div>
    `;
  }

  _buildFutureResultsHtml(m) {
    const f = this._computeFutureAcProjection(m);
    const mdOver = f.estPeakNightKw > 3.0;

    return `
      <div class="sa-kpi-grid" style="margin-top:12px;">
        <div class="sa-kpi-card">
          <span class="kpi-label">Current Usage (No ACs)</span>
          <strong style="font-size:1.35rem;color:var(--money);">${f.currentNoAc.withSolarBill < 0 ? `−₹${Math.abs(f.currentNoAc.withSolarBill)}` : `₹${f.currentNoAc.withSolarBill}`} <span style="font-size:0.78rem;color:rgba(255,255,255,0.55);">/mo net</span></strong>
          <span class="card-sub">vs ₹${f.currentNoAc.noSolarBill}/mo grid-only (Saves ₹${f.currentNoAc.savings}/mo)</span>
        </div>
        <div class="sa-kpi-card">
          <span class="kpi-label">Peak AC Month WITHOUT Solar</span>
          <strong style="font-size:1.35rem;color:var(--bad);">₹${f.activeAcMonth.noSolarBill.toLocaleString("en-IN")} <span style="font-size:0.78rem;color:rgba(255,255,255,0.55);">/mo</span></strong>
          <span class="card-sub">${f.activeAcMonth.totalLoad} kWh (${f.baseTotalLoad} base + ${f.acTotalMonthlyKwh} AC)</span>
        </div>
        <div class="sa-kpi-card">
          <span class="kpi-label">Peak AC Month WITH 3kW Solar</span>
          <strong style="font-size:1.35rem;color:var(--sky);">₹${f.activeAcMonth.withSolarBill.toLocaleString("en-IN")} <span style="font-size:0.78rem;color:rgba(255,255,255,0.55);">/mo</span></strong>
          <span class="card-sub">Net grid cut from ${f.activeAcMonth.totalLoad} → ${Math.max(0, f.activeAcMonth.netGridUnits)} kWh</span>
        </div>
        <div class="sa-kpi-card" style="border-color:rgba(52,211,153,0.34);">
          <span class="kpi-label">Year-1 Savings (${f.sim.acCount} ACs Added)</span>
          <strong style="font-size:1.35rem;color:var(--money);">₹${f.annualSavings.toLocaleString("en-IN")} <span style="font-size:0.78rem;color:rgba(255,255,255,0.55);">/yr</span></strong>
          <span class="card-sub">₹${Math.round(f.annualSavings / 12).toLocaleString("en-IN")}/mo avg saved across 12m</span>
        </div>
        <div class="sa-kpi-card" style="border-color:rgba(167,139,250,0.34);">
          <span class="kpi-label">5-Year & 10-Year Savings</span>
          <strong style="font-size:1.35rem;color:var(--purple);">₹${(f.savings5Yr / 100000).toFixed(2)} L</strong>
          <span class="card-sub">3-Yr: ₹${(f.savings3Yr / 1000).toFixed(0)}k · 10-Yr: ₹${(f.savings10Yr / 100000).toFixed(2)} L</span>
        </div>
      </div>

      <div class="grid-main" style="margin-top:14px;">
        <div class="span-7">
          <div style="font-weight:600;margin-bottom:6px;">12-Month Seasonal Bill Projection (No Solar vs With Solar)</div>
          ${this._buildLineChartSvg(
            "saFutureYearChart",
            f.monthlySeries,
            [
              { key: "noSolar", name: "No Solar Bill (₹)", color: "var(--bad)" },
              { key: "withSolar", name: "With Solar Bill (₹)", color: "var(--money)" },
            ],
            "₹"
          )}
        </div>

        <div class="span-5">
          <div class="sa-table-wrap">
            <table class="sa-table">
              <thead>
                <tr>
                  <th>Season</th>
                  <th>Solar / Load</th>
                  <th>No Solar</th>
                  <th>With Solar</th>
                  <th>Saved</th>
                </tr>
              </thead>
              <tbody>
                ${[
                  { name: "Summer (Mar–May)", rows: f.monthlySeries.filter((x) => x.season === "Summer") },
                  { name: "Monsoon (Jun–Sep)", rows: f.monthlySeries.filter((x) => x.season === "Monsoon") },
                  { name: "Post-Monsoon (Oct–Nov)", rows: f.monthlySeries.filter((x) => x.season === "Post-Monsoon") },
                  { name: "Winter (Dec–Feb)", rows: f.monthlySeries.filter((x) => x.season === "Winter") },
                ]
                  .map((g) => {
                    const n = Math.max(1, g.rows.length);
                    const avgSol = Math.round(g.rows.reduce((a, b) => a + b.solarGen, 0) / n);
                    const avgLoad = Math.round(g.rows.reduce((a, b) => a + b.load, 0) / n);
                    const avgNo = Math.round(g.rows.reduce((a, b) => a + b.noSolar, 0) / n);
                    const avgWith = Math.round(g.rows.reduce((a, b) => a + b.rawWithSolar, 0) / n);
                    const avgSav = Math.round(g.rows.reduce((a, b) => a + b.savings, 0) / n);
                    return `
                      <tr>
                        <td>${g.name}</td>
                        <td>${avgSol} / ${avgLoad}</td>
                        <td style="color:var(--bad);">₹${avgNo}</td>
                        <td style="color:${avgWith <= 150 ? "var(--money)" : "var(--sky)"};">${avgWith < 0 ? `-₹${Math.abs(avgWith)}` : `₹${avgWith}`}</td>
                        <td style="color:var(--money);">₹${avgSav}/mo</td>
                      </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
          <div class="sa-insight" style="margin-top:10px;background:${mdOver ? "rgba(245,158,11,0.09)" : "rgba(59,130,246,0.08)"};border-color:${mdOver ? "rgba(251,191,36,0.3)" : "rgba(96,165,250,0.24)"};" title="DEC-2026 bill recorded 2.39 kW MD against 3.00 kW sanctioned load; upgrade adds ₹150/kW/mo">
            <strong>Sanctioned Load:</strong> Recorded 2.39 / 3.00 kW · ${f.sim.acCount} AC est. <strong>${f.estPeakNightKw} kW</strong> (${mdOver ? "Stagger compressors / 26°C Eco or +4–5 kW load" : "Within 3.00 kW limit"}) · Shield ~<strong>${Math.round((f.annualSavings / f.annualNoSolar) * 100)}%</strong>${f.zeroBillExtraKwp > 0 ? ` · Zero-bill delta: +${f.zeroBillExtraKwp} kWp` : ""}
          </div>
        </div>
      </div>
    `;
  }

  _buildFutureForecastSection(m) {
    const f = this._computeFutureAcProjection(m);
    return `
      <div class="card span-12">
        <div class="card-head">
          <div title="Calibrated from your 2 BESCOM bills (Pre-solar ~255 kWh/mo · Current ${f.baseTotalLoad} kWh/mo vs ${f.baseMonthGen} kWh/mo solar average)">
            <h2 class="card-title">Future Savings Analyst — ${f.sim.acCount} Future ACs</h2>
            <div class="card-sub">2 BESCOM bills baseline · ${f.baseTotalLoad} vs ${f.baseMonthGen} kWh/mo PV</div>
          </div>
          <span class="sa-badge ok">${f.annualSavings >= 0 ? `Est. Annual Shield: ₹${f.annualSavings.toLocaleString("en-IN")}/yr` : "--"}</span>
        </div>

        <div class="sa-sim-row" id="saFutureSimControls">
          <div class="control-row">
            <div><div style="font-weight:500;">Future ACs</div><div class="card-sub">Units added</div></div>
            <input class="num-input" type="number" step="1" min="1" max="6" value="${f.sim.acCount}" data-sim-key="acCount" />
          </div>
          <div class="control-row">
            <div><div style="font-weight:500;">kW / AC</div><div class="card-sub">Avg draw</div></div>
            <input class="num-input" type="number" step="0.1" min="0.5" max="3.0" value="${f.sim.acKw}" data-sim-key="acKw" />
          </div>
          <div class="control-row">
            <div><div style="font-weight:500;">Day AC Hrs</div><div class="card-sub">10–14h combined</div></div>
            <input class="num-input" type="number" step="0.5" min="0" max="12" value="${f.sim.acDayHrs}" data-sim-key="acDayHrs" />
          </div>
          <div class="control-row">
            <div><div style="font-weight:500;">Night AC Hrs</div><div class="card-sub">Combined/night</div></div>
            <input class="num-input" type="number" step="0.5" min="0" max="24" value="${f.sim.acNightHrs}" data-sim-key="acNightHrs" />
          </div>
          <div class="control-row">
            <div><div style="font-weight:500;">AC Mos/Yr</div><div class="card-sub">Active cooling</div></div>
            <input class="num-input" type="number" step="1" min="1" max="12" value="${f.sim.acMonthsYr}" data-sim-key="acMonthsYr" />
          </div>
        </div>

        <div id="saFutureResults">${this._buildFutureResultsHtml(m)}</div>
      </div>
    `;
  }

  _buildTempAndWeatherSection(m) {
    const wx = this._st("weather.forecast_home");
    const wxAttr = wx?.attributes || {};
    const ambTemp = Number.isFinite(Number(wxAttr.temperature)) ? Number(wxAttr.temperature) : null;
    const humidity = Number.isFinite(Number(wxAttr.humidity)) ? Number(wxAttr.humidity) : null;
    const windKmh = Number.isFinite(Number(wxAttr.wind_speed)) ? Number(wxAttr.wind_speed) : 10;
    const cloudPct = Number.isFinite(Number(wxAttr.cloud_coverage)) ? Number(wxAttr.cloud_coverage) : null;
    const uvIdx = Number.isFinite(Number(wxAttr.uv_index)) ? Number(wxAttr.uv_index) : null;
    const phoneCpuTemp = this._num(SYSTEM_META.nordCpuTemp, 0);

    const hasRoofTempProbe = false;
    const effectiveAmb = ambTemp;
    const effectiveCloud = cloudPct ?? 35;
    const estDeltaT = +(Math.max(12, 26 - windKmh * 0.35) * (1 - effectiveCloud / 160)).toFixed(1);
    const estCellTemp = effectiveAmb !== null ? +(effectiveAmb + estDeltaT).toFixed(1) : null;
    const thermalLossPct = estCellTemp !== null ? +Math.max(0, (estCellTemp - 25) * 0.38).toFixed(1) : null;
    const thermalCeilingW = thermalLossPct !== null ? Math.round(m.capacityKw * 1000 * (1 - thermalLossPct / 100)) : null;

    // Next 24h Met.no hourly forecast curve + best solar / AC window
    const fcList = (this._solarHistoryCache?.weatherForecast || []).slice(0, 24);
    const fcSeries = fcList.map((f) => {
      const dt = new Date(f.datetime);
      const hrStr = Number.isNaN(dt.getTime())
        ? "--"
        : dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
      return {
        label: hrStr,
        hour: dt.getHours(),
        tempC: Number(f.temperature ?? 0) || 0,
        cloud: Number(f.cloud_coverage ?? 0) || 0,
      };
    });
    const daySlots = fcSeries.filter((x) => x.hour >= 8 && x.hour <= 16);
    const bestSunSlot = daySlots.length
      ? daySlots.reduce((best, cur) => (cur.cloud < best.cloud ? cur : best), daySlots[0])
      : null;
    const hottestSlot = fcSeries.length
      ? fcSeries.reduce((hot, cur) => (cur.tempC > hot.tempC ? cur : hot), fcSeries[0])
      : null;

    // Compare recent 3 days vs 14d max to flag panel dust/wash recommendation during dry spells
    const recent3 = m.verifiedDays.slice(0, 3);
    const recentAvg = recent3.length ? recent3.reduce((s, d) => s + d.gen, 0) / recent3.length : m.decDailyAvg;
    const cleanWashNeeded =
      effectiveCloud < 45 && humidity !== null && humidity < 60 && m.decDailyAvg > 0 && recentAvg < m.decDailyAvg * 0.85;

    return `
      <div class="card span-12">
        <div class="card-head">
          <div title="${hasRoofTempProbe ? "Using live Sungrow ambient & module temperature probes" : "SG3.0RS-L2-S lacks external roof temp probes (ambient/module unavailable); using live Met.no weather + NOCT cell physics"}">
            <h2 class="card-title">Temperature Physics &amp; 24h Weather Forecast</h2>
            <div class="card-sub">${hasRoofTempProbe ? "Sungrow Ambient &amp; Module Probes" : `Met.no (${esc(wx?.state || "--")}) + NOCT Physics`}</div>
          </div>
          <span class="sa-badge ${thermalLossPct !== null && thermalLossPct > 9 ? "warn" : "muted"}">
            ${estCellTemp !== null ? `Est. Cell Temp ~${estCellTemp.toFixed(1)}°C` : "Weather Pending"}
          </span>
        </div>

        <div class="sa-kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:14px;">
          <div class="sa-kpi-card">
            <span class="kpi-label">Ambient / Wind / Cloud</span>
            <strong style="font-size:1.35rem;color:var(--sky);">${ambTemp !== null ? `${ambTemp.toFixed(1)}°C` : "--"}</strong>
            <span class="card-sub">Hum ${humidity ?? "--"}% · Wind ${windKmh.toFixed(0)} km/h · Cloud ${cloudPct ?? "--"}%</span>
          </div>
          <div class="sa-kpi-card">
            <span class="kpi-label">PV Cell Thermal Derating</span>
            <strong style="font-size:1.35rem;color:var(--solar);">${thermalLossPct !== null ? `−${thermalLossPct.toFixed(1)}%` : "--"}</strong>
            <span class="card-sub">${thermalCeilingW ? `Max AC cap ~${thermalCeilingW.toLocaleString("en-IN")} W (-0.38%/°C &gt;25°C)` : "--"}</span>
          </div>
          <div class="sa-kpi-card">
            <span class="kpi-label">Next 24h Best Sun / Hot Peak</span>
            <strong style="font-size:1.25rem;color:var(--money);">${bestSunSlot ? `${bestSunSlot.label} IST (${bestSunSlot.cloud}% cld)` : "--"}</strong>
            <span class="card-sub">${hottestSlot ? `Hot peak ${hottestSlot.tempC.toFixed(1)}°C @ ${hottestSlot.label} · Pre-cool AC on solar` : "Forecast loading..."}</span>
          </div>
          <div class="sa-kpi-card">
            <span class="kpi-label">Dust &amp; Phone Server Thermal</span>
            <strong style="font-size:1.25rem;color:${phoneCpuTemp > 52 ? "var(--bad)" : "var(--money)"};">CPU ${phoneCpuTemp.toFixed(1)}°C</strong>
            <span class="card-sub">${cleanWashNeeded ? "Dry dust dip seen — rinse panels before 08:00" : `UV ${uvIdx ?? "--"} · Panels &amp; AC2001 server normal`}</span>
          </div>
        </div>

        ${
          fcSeries.length > 0
            ? this._buildLineChartSvg(
                "saWeatherTempChart",
                fcSeries,
                [
                  { key: "tempC", name: "Ambient Temp (°C)", color: "var(--solar)" },
                  { key: "cloud", name: "Cloud Cover (%)", color: "#38bdf8" },
                ],
                ""
              )
            : `<div class="card-sub">Click "Refresh Analytics" to load next 24h hourly temperature &amp; cloud forecast.</div>`
        }
      </div>
    `;
  }

  _buildExcelAlexaSection() {
    const ax = this._st("sensor.solar_excel_alexa_bridge")?.attributes || {};
    const rowCount = ax.excel_rows ?? 0;
    const autoOn = Boolean(ax.auto_log_enabled);
    const restCmd = ax.alexa_rest_command || "";
    const webhookCfg = Boolean(ax.alexa_webhook_configured);
    const hasNotify = Boolean(ax.alexa_notify_entity);
    const sheetStatus = ax.ext_sheet_status || (ax.sheet_csv_url ? "Checking..." : "Not configured");
    const host = this._hostIp();

    return `
      <div class="card span-12">
        <div class="card-head">
          <div title="Watches your shared Google Sheet & local Excel log every 20s; new rows trigger Alexa via Voice Monkey">
            <h2 class="card-title">Shared Excel / Google Sheet → Alexa Bridge (:8129)</h2>
            <div class="card-sub">20s Poller · <code>rest_command.${esc(restCmd || "vm_announce_living_room_echo")}</code></div>
          </div>
          <span class="sa-badge ${webhookCfg || hasNotify ? "ok" : "warn"}">
            ${restCmd ? `HA rest_command.${esc(restCmd)}` : webhookCfg ? "Voice Monkey Linked" : hasNotify ? `alexa_media (${esc(ax.alexa_notify_entity)})` : "Needs Alexa Webhook"}
          </span>
        </div>

        <div class="sa-kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:14px;">
          <div class="sa-kpi-card">
            <span class="kpi-label">Excel / Sheet Rows</span>
            <strong style="font-size:1.35rem;color:var(--solar);">${rowCount} <span style="font-size:0.85rem;color:var(--sky);">· ${ax.ext_sheet_rows ?? 0} Sheet</span></strong>
            <span class="card-sub">${esc(sheetStatus)}</span>
          </div>
          <div class="sa-kpi-card">
            <span class="kpi-label">Daily Auto-Row &amp; Watcher</span>
            <strong style="font-size:1.15rem;color:var(--money);">${autoOn ? `ON @ ${esc(ax.auto_log_time_ist || "18:30")} IST` : "Watcher Active"}</strong>
            <span class="card-sub">Polls Excel &amp; Google Sheet CSV every 20s</span>
          </div>
          <div class="sa-kpi-card">
            <span class="kpi-label">Last Spoken Timestamp</span>
            <strong style="font-size:1.05rem;color:var(--sky);">${esc(ax.last_spoken_at || "Never")}</strong>
            <span class="card-sub">${esc(ax.last_spoken_status || "Awaiting new Excel row")}</span>
          </div>
          <div class="sa-kpi-card">
            <span class="kpi-label">Live Sheet &amp; Google Docs</span>
            <div class="sg-meter-inline" style="margin-top:4px;flex-wrap:wrap;">
              <a class="btn" href="http://${esc(host)}:8129/api/excel/download" target="_blank" rel="noopener">Excel .xlsx</a>
              <a class="btn" href="http://${esc(host)}:8129/api/excel/summary.csv" target="_blank" rel="noopener">Live .csv</a>
              ${ax.sheet_csv_url ? `<a class="btn" href="${esc(ax.sheet_csv_url)}" target="_blank" rel="noopener">Open Google Sheet</a>` : ""}
            </div>
            <span class="card-sub">Share/import in Excel or Google Sheets</span>
          </div>
        </div>

        ${
          ax.last_spoken_text
            ? `<div class="sa-insight" style="margin-bottom:12px;background:rgba(139,92,246,0.1);border-color:rgba(167,139,250,0.32);">
                 <strong>Last Spoken Phrase:</strong> "${esc(ax.last_spoken_text)}"
               </div>`
            : ""
        }

        <div class="grid-main" style="gap:12px;">
          <div class="control-row span-6" style="flex-wrap:wrap;gap:8px;" title="Primary path uses HA rest_command (POST JSON speech); this webhook acts as direct fallback">
            <div style="width:100%;">
              <div style="font-weight:600;">Voice Monkey v3 Webhook (Fallback)</div>
              <div class="card-sub">Fallback URL · Primary: <code>rest_command.${esc(restCmd || "vm_announce_living_room_echo")}</code></div>
            </div>
            <input id="saAlexaWebhookInp" type="url" class="num-input" style="width:100%;text-align:left;" placeholder="https://api-v3.voicemonkey.io/announce?token=...&device=..." value="${esc(ax.alexa_webhook_url || "")}" />
          </div>

          <div class="control-row span-6" style="flex-wrap:wrap;gap:8px;" title="Paste any Google Sheets /edit or /export?format=csv link — any new row triggers Alexa within 20s">
            <div style="width:100%;">
              <div style="font-weight:600;">Shared Google Sheet CSV URL</div>
              <div class="card-sub">Google Sheets <code>/edit</code> or CSV · 20s poll</div>
            </div>
            <div style="display:flex;gap:8px;width:100%;">
              <input id="saSheetCsvUrlInp" type="url" class="num-input" style="flex:1;text-align:left;" placeholder="https://docs.google.com/spreadsheets/d/.../edit?usp=drivesdk" value="${esc(ax.sheet_csv_url || "")}" />
              <button class="btn" id="saCopySheetHdrBtn" type="button" title="Copy header columns for cell A1">Copy Headers</button>
            </div>
          </div>

          <div class="control-row span-12" style="flex-wrap:wrap;gap:10px;">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.84rem;color:var(--ink-muted);cursor:pointer;">
              <input id="saAutoLogChk" type="checkbox" ${autoOn ? "checked" : ""} />
              Auto-append daily Excel row at 18:30 IST
            </label>
            <div class="sg-meter-inline" style="flex-wrap:wrap;margin-left:auto;">
              <button class="btn" id="saSaveAlexaCfgBtn">Save Bridge Config</button>
              <button class="btn primary" id="saExcelAppendBtn">Append Row &amp; Speak</button>
              <button class="btn" id="saAlexaSpeakBtn">Test Speak Now</button>
            </div>
            <div style="width:100%;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.08);">
              <span class="card-sub">Upload edited <code>.xlsx</code> (adding rows immediately speaks the newest line):</span>
              <div class="sg-meter-inline">
                <input id="saExcelFileInp" type="file" accept=".xlsx" style="max-width:210px;font-size:0.78rem;color:var(--ink-muted);" />
                <button class="btn" id="saExcelUploadBtn">Upload .xlsx</button>
              </div>
            </div>
            <div id="saAlexaStatus" class="card-sub" style="width:100%;"></div>
          </div>
        </div>
      </div>
    `;
  }

  _renderSolarAnalysis() {
    const panel = this.shadowRoot.querySelector('[data-panel="analysis"]');
    if (panel.querySelector("input[type='number']:focus, input[type='text']:focus, input[type='url']:focus, select:focus")) return;

    const m = this._computeSolarAnalysisModel();
    const isSurplus = m.grossExpMtd > 0;
    const preSolarMonthly = 4946 / 4; // Jun 15 - Oct 15 BESCOM bill avg (₹1,236.50/mo)
    const ledgerAttr = this._st("sensor.bescom_bills_ledger")?.attributes || {};
    const ledgerBills = Array.isArray(ledgerAttr.bills) ? ledgerAttr.bills : [];
    const ledgerHtml = ledgerBills.length
      ? ledgerBills
          .map((b) => {
            const label = b.bill_month || b.billing_period || b.filename || "Bill";
            const sub = `${(b.bill_type || "bill").toUpperCase()} · ${b.method || "pdf"}${b.ppa_rate ? ` · PPA ₹${b.ppa_rate}` : ""}`;
            const genStr = b.srtpv_kwh != null ? `${b.srtpv_kwh} kWh` : "--";
            const impStr = b.import_kwh != null ? `${b.import_kwh} kWh` : "--";
            const expNetStr =
              b.export_kwh != null ? `${b.export_kwh} / +${b.net_export_kwh ?? 0}` : `${b.net_import_kwh ?? 0} imp`;
            const isCred = (b.srtpv_credit_balance_inr ?? 0) < 0;
            const moneyHtml = isCred
              ? `<span style="color:var(--money);">₹0 due<div class="card-sub">Credit ₹${b.srtpv_credit_balance_inr}</div></span>`
              : `<span style="color:var(--bad);">₹${Number(b.net_payable_inr || 0).toLocaleString("en-IN")}<div class="card-sub">${b.billing_period ? esc(b.billing_period) : esc(b.bill_id || "")}</div></span>`;
            return `
              <tr>
                <td>${esc(label)}<div class="card-sub">${esc(sub)}</div></td>
                <td>${genStr}</td>
                <td>${impStr}</td>
                <td>${expNetStr}</td>
                <td>
                  ${moneyHtml}
                  <div class="sg-meter-inline" style="margin-top:4px;gap:4px;">
                    <button class="btn" data-bill-apply="${esc(b.sha256)}" style="padding:2px 7px;font-size:0.7rem;" title="Apply readings to live calculator">Apply</button>
                    <button class="btn" data-bill-del="${esc(b.sha256)}" style="padding:2px 6px;font-size:0.7rem;" title="Delete from ledger">×</button>
                  </div>
                </td>
              </tr>`;
          })
          .join("")
      : `
        <tr>
          <td>Jun–Oct '26<div class="card-sub">Pre-Solar (4mo)</div></td>
          <td>--</td><td>510.3 kWh</td><td>0 kWh</td>
          <td style="color:var(--bad);">₹4,946.00<div class="card-sub">~₹${preSolarMonthly.toFixed(0)}/mo</div></td>
        </tr>
        <tr>
          <td>Nov '26 (DEC Bill)<div class="card-sub">PPA ₹2.58 · U6959939</div></td>
          <td>212 kWh</td><td>166 kWh</td><td>278 / +112</td>
          <td style="color:var(--money);">₹0 due<div class="card-sub">Credit -₹530.00</div></td>
        </tr>`;

    panel.innerHTML = `
      <div class="grid-main">
        <!-- Header Bar -->
        <div class="card span-12" style="padding:14px 20px;">
          <div class="sg-subbar">
            <div class="sg-meter-inline" style="gap:10px;">
              <button class="btn" data-jump-tab="solar">← Live Flow</button>
              <div>
                <div style="font-weight:700;font-size:1.05rem;">Solar Performance & BESCOM Net-Metering Analysis</div>
                <div class="card-sub">${esc(m.invModel)} (${esc(m.invSn)}) · ${m.capacityKw.toFixed(1)} kWp On-Grid · Commissioned ${esc(m.installDate)} (${m.runDays} run days)</div>
              </div>
            </div>
            <div class="sg-meter-inline">
              <span class="sa-badge info">${this._solarFetching ? "Querying Recorder..." : `60d Recorder + ${ledgerBills.length || 2} BESCOM Bills`}</span>
              <button class="btn" id="saRefreshBtn">Refresh Analytics</button>
            </div>
          </div>
        </div>
        ${this._renderSolarStatusBanner()}

        <!-- 5 Key Engineering & Financial Metrics -->
        <div class="span-12 sa-kpi-grid">
          <div class="sa-kpi-card">
            <span class="kpi-label">Specific Yield (${esc(m.monthName)})</span>
            <strong style="font-size:1.45rem;color:var(--solar);">${m.specificDecAvg.toFixed(2)} <span style="font-size:0.8rem;color:rgba(255,255,255,0.55);">kWh/kWp/d</span></strong>
            <span class="card-sub">Life avg ${m.specificLifeAvg.toFixed(2)} · Today ${m.specificToday.toFixed(2)} kWh/kWp</span>
          </div>

          <div class="sa-kpi-card">
            <span class="kpi-label">${esc(m.monthName)} Full-Month Projection</span>
            <strong style="font-size:1.45rem;color:var(--sky);">${m.monthProjGen.toFixed(0)} <span style="font-size:0.8rem;color:rgba(255,255,255,0.55);">kWh est</span></strong>
            <span class="card-sub">${m.decDailyAvg.toFixed(2)} kWh/d × ${m.daysInMonth}d · ~${m.annualProjKwh.toLocaleString("en-IN")} kWh/yr</span>
          </div>

          <div class="sa-kpi-card">
            <span class="kpi-label">Lifetime Yield &amp; Income (API)</span>
            <strong style="font-size:1.45rem;color:var(--money);">${m.totalKwh.toFixed(0)} <span style="font-size:0.8rem;color:rgba(255,255,255,0.55);">kWh</span></strong>
            <span class="card-sub">iSolarCloud income ₹${Number(this._st("sensor.solar_cache_bridge")?.attributes?.total_income_inr || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })} · ${m.runDays} days</span>
          </div>

          <div class="sa-kpi-card">
            <span class="kpi-label">Latest BESCOM Bill (${esc(ledgerBills[0]?.bill_month || "--")})</span>
            <strong style="font-size:1.45rem;color:var(--purple);">${ledgerBills[0]?.export_kwh ?? "--"} <span style="font-size:0.8rem;color:rgba(255,255,255,0.55);">kWh exp</span></strong>
            <span class="card-sub">Imp ${ledgerBills[0]?.import_kwh ?? "--"} kWh · Net +${ledgerBills[0]?.net_export_kwh ?? 0} kWh · Credit ₹${ledgerBills[0]?.srtpv_credit_balance_inr ?? 0}</span>
          </div>

          <div class="sa-kpi-card">
            <span class="kpi-label">Recorded Peak AC Output</span>
            <strong style="font-size:1.45rem;color:var(--ink);">${m.allTimePeakW > 0 ? `${(m.allTimePeakW / 1000).toFixed(2)} kW` : "--"}</strong>
            <span class="card-sub">${m.allTimePeakW > 0 ? `${((m.allTimePeakW / (m.capacityKw * 1000)) * 100).toFixed(0)}% of ${m.capacityKw.toFixed(1)}kW · ${esc(m.allTimePeakDate)}` : "Awaiting daytime sync history"}</span>
          </div>
        </div>

        ${this._buildFutureForecastSection(m)}

        ${this._buildHourlyDispatchSection(m)}

        <!-- Scenario Assumptions Quick Editor -->
        <div class="card span-12" style="padding:16px 20px;">
          <div class="card-head" style="margin-bottom:0;">
            <div>
              <h2 class="card-title">Live Scenario Parameters</h2>
              <div class="card-sub">Adjust physical meter night import or morning load share to simulate BESCOM payback live</div>
            </div>
            <span class="sa-badge ${isSurplus ? "ok" : "warn"}">
              ${isSurplus ? `MTD Payback: ₹${m.paybackMtd.toFixed(2)} (${m.grossExpMtd.toFixed(1)} kWh) · Month-End Est: ₹${m.projPayback.toFixed(2)}` : `MTD Deficit: ${m.netImportMtd.toFixed(1)} kWh (₹${m.importCostMtd.toFixed(2)})`}
            </span>
          </div>
          <div class="grid-main" style="gap:10px;">
            <div class="control-row span-3">
              <div><div style="font-weight:500;">Night Import</div><div class="card-sub">kWh (Meter)</div></div>
              <input class="num-input" type="number" step="0.1" min="0" value="${m.nightImport}" data-number-entity="input_number.bescom_night_import_kwh" />
            </div>
            <div class="control-row span-3">
              <div><div style="font-weight:500;">Morning Use</div><div class="card-sub">% of Gen</div></div>
              <input class="num-input" type="number" step="5" min="0" max="100" value="${m.basePct}" data-number-entity="input_number.morning_baseline_usage_percent" />
            </div>
            <div class="control-row span-3">
              <div><div style="font-weight:500;">Payback Rate</div><div class="card-sub">₹ / kWh Export</div></div>
              <input class="num-input" type="number" step="0.01" min="0.5" max="10" value="${m.expRate}" data-number-entity="input_number.bescom_export_tariff" />
            </div>
            <div class="control-row span-3">
              <div><div style="font-weight:500;">Grid Slab</div><div class="card-sub">₹ / kWh Import</div></div>
              <input class="num-input" type="number" step="0.1" min="1" max="15" value="${m.impRate}" data-number-entity="input_number.bescom_import_tariff" />
            </div>
          </div>
        </div>

        <!-- Morning Usage % Sensitivity Matrix -->
        <div class="card span-7">
          <div class="card-head">
            <div>
              <h2 class="card-title">Morning Self-Use % Sensitivity Analysis</h2>
              <div class="card-sub">Impact of daytime self-consumption on ${m.monthGen.toFixed(1)} kWh MTD generation (with ${m.nightImport.toFixed(0)} kWh night import)</div>
            </div>
          </div>
          <div class="sa-table-wrap">
            <table class="sa-table">
              <thead>
                <tr>
                  <th>Morning %</th>
                  <th>Morning kWh</th>
                  <th>Export kWh</th>
                  <th>Gross Export</th>
                  <th>Payback / Charge</th>
                  <th>Total Value*</th>
                </tr>
              </thead>
              <tbody>
                ${m.pctRows
                  .map(
                    (r) => `
                    <tr class="${r.isCurrent ? "active-row" : ""}">
                      <td>${r.pct}% ${r.isCurrent ? '<span class="sa-badge info">Current</span>' : ""}</td>
                      <td style="color:var(--sky);">${r.morn.toFixed(1)}</td>
                      <td style="color:var(--purple);">${r.exp.toFixed(1)}</td>
                      <td style="color:${r.gross >= 0 ? "var(--money)" : "var(--solar)"};">${r.gross >= 0 ? "+" : ""}${r.gross.toFixed(1)} kWh</td>
                      <td>${
                        r.gross > 0
                          ? `<span style="color:var(--money);">+₹${r.payback.toFixed(2)} payback</span>`
                          : `<span style="color:var(--solar);">-₹${r.deficitCharge.toFixed(2)} bill</span>`
                      }</td>
                      <td>₹${r.totalVal}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
          <div class="sa-insight" title="Every 1 kWh shifted into daytime home use (09:30–16:00 IST) avoids BESCOM import slab vs lower export payback">
            <strong>Tariff Arbitrage:</strong> +₹${(m.impRate - m.expRate).toFixed(2)}/kWh net gain · Daytime use saves ₹${m.impRate.toFixed(2)}/kWh vs ₹${m.expRate.toFixed(2)}/kWh export
          </div>
        </div>

        <!-- BESCOM Bill Comparison (Uploaded PDFs / OCR + Live Month) -->
        <div class="card span-5">
          <div class="card-head">
            <div>
              <h2 class="card-title">BESCOM Bill Audit (Ingested PDFs / OCR vs Live)</h2>
              <div class="card-sub">RR No W7EH10034 · Tariff 1LT1 · Bi-Directional U6959940</div>
            </div>
            <span class="sa-badge info">${ledgerBills.length} Ingested</span>
          </div>
          <div class="sa-table-wrap">
            <table class="sa-table">
              <thead>
                <tr>
                  <th>Cycle</th>
                  <th>Solar Gen</th>
                  <th>Night Imp</th>
                  <th>Export / Net</th>
                  <th>Bill / Action</th>
                </tr>
              </thead>
              <tbody>
                ${ledgerHtml}
                <tr class="active-row">
                  <td>${esc(m.monthName)} MTD<div class="card-sub">${m.dayOfMonth}d · ${m.hasRealExport ? "Real Exp Meter" : `Est. ${m.effectiveMorningPct.toFixed(0)}% morn`}</div></td>
                  <td style="color:var(--solar);">${m.monthGen.toFixed(1)} kWh</td>
                  <td>${m.nightImport.toFixed(0)} kWh</td>
                  <td>${m.exportMtd.toFixed(0)} / ${m.grossExpMtd >= 0 ? "+" : ""}${m.grossExpMtd.toFixed(0)}</td>
                  <td style="color:${isSurplus ? "var(--money)" : "var(--solar)"};">${isSurplus ? `+₹${m.paybackMtd.toFixed(0)} exp` : `-₹${m.importCostMtd.toFixed(0)} due`}</td>
                </tr>
                <tr>
                  <td>${esc(m.monthName)} Est.<div class="card-sub">${m.daysInMonth}d Run Rate</div></td>
                  <td>~${m.monthProjGen.toFixed(0)} kWh</td>
                  <td>${m.nightImport.toFixed(0)} kWh</td>
                  <td>${m.projExport.toFixed(0)} / ${m.projGrossExp >= 0 ? "+" : ""}${m.projGrossExp.toFixed(0)}</td>
                  <td style="color:${m.projGrossExp > 0 ? "var(--money)" : "var(--solar)"};">${m.projGrossExp > 0 ? `+₹${m.projPayback.toFixed(0)} exp` : `-₹${m.projImportCost.toFixed(0)} due`}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div id="saBillActionStatus" class="card-sub" style="margin-top:6px;"></div>
          <div style="margin-top:10px;">
            ${this._buildBescomUploadBoxHtml("sa")}
          </div>
        </div>

        <!-- 60-Day Empirical Diurnal Generation Curve -->
        <div class="card span-6">
          <div class="card-head">
            <div>
              <h2 class="card-title">Hourly Roof Generation Bell Curve</h2>
              <div class="card-sub">${
                m.bestHour && m.bestHour.avgW > 0
                  ? `Peak generation hour: ${m.bestHour.label} IST (Avg ${m.bestHour.avgW} W · Max ${m.bestHour.peakW} W)`
                  : `60-day HA Recorder profile (06:00 – 18:00 IST)`
              }</div>
            </div>
          </div>
          ${this._buildLineChartSvg(
            "saHourlyBell",
            m.hourlyCurve,
            [
              { key: "avgW", name: "Avg Output (W)", color: "#f59e0b" },
              { key: "peakW", name: "Recorded Peak (W)", color: "#38bdf8" },
            ],
            "W"
          )}
        </div>

        <!-- Night Import Break-Even Curve -->
        <div class="card span-6">
          <div class="card-head">
            <div>
              <h2 class="card-title">Night Import Break-Even Curve</h2>
              <div class="card-sub">BESCOM Payback vs Import Payable at ${m.monthGen.toFixed(1)} kWh Gen & ${m.basePct.toFixed(0)}% Morning Use</div>
            </div>
          </div>
          ${this._buildLineChartSvg(
            "saImportSensitivity",
            m.importCurve,
            [
              { key: "payback", name: "Payback Credit (₹)", color: "var(--money)" },
              { key: "payable", name: "Import Charge (₹)", color: "#f59e0b" },
            ],
            "₹"
          )}
        </div>

        <!-- Recorded Active Days Log + Lifetime Milestones -->
        <div class="card span-6">
          <div class="card-head">
            <div>
              <h2 class="card-title">Recorder Active Solar Days</h2>
              <div class="card-sub">Days with live daytime telemetry in HA SQLite (continuous capture now enabled via GoSungrow v3.4.3)</div>
            </div>
          </div>
          <div class="sa-table-wrap" style="max-height:240px;">
            <table class="sa-table">
              <thead>
                <tr>
                  <th>Date (IST)</th>
                  <th>Generated</th>
                  <th>Eq Hours</th>
                  <th>Peak AC</th>
                  <th>Specific Yield</th>
                </tr>
              </thead>
              <tbody>
                ${
                  m.verifiedDays.length > 0
                    ? m.verifiedDays
                        .slice(0, 14)
                        .map(
                          (day) => `
                          <tr class="${day.key === m.todayKey ? "active-row" : ""}">
                            <td>${esc(day.key)}</td>
                            <td style="color:var(--solar);">${day.gen.toFixed(1)} kWh</td>
                            <td>${day.eqH > 0 ? `${day.eqH.toFixed(2)} h` : `${(day.gen / m.capacityKw).toFixed(2)} h`}</td>
                            <td>${day.peakW > 0 ? `${day.peakW.toFixed(0)} W` : "--"}</td>
                            <td style="color:var(--sky);">${(day.gen / m.capacityKw).toFixed(2)} kWh/kWp</td>
                          </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="5" class="card-sub">Waiting for daytime samples</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>

        <!-- Lifetime Yield & Environmental Ledger -->
        <div class="card span-6">
          <div class="card-head">
            <div>
              <h2 class="card-title">Lifetime Cumulative Ledger</h2>
              <div class="card-sub">Since ${esc(m.installDate)} · ${m.runDays} operating days · ${m.lifeDailyAvg.toFixed(2)} kWh/day avg</div>
            </div>
            <strong style="font-size:1.2rem;color:var(--solar);">${m.totalKwh.toFixed(1)} kWh</strong>
          </div>
          <div class="sa-eco-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
            <div class="sg-eq-box">
              <span class="kpi-label">CO₂ Avoided</span>
              <strong style="font-size:1.15rem;color:var(--money);">${m.co2Kg.toFixed(0)} kg</strong>
              <span class="card-sub">${(m.co2Kg / 1000).toFixed(2)} tonnes</span>
            </div>
            <div class="sg-eq-box">
              <span class="kpi-label">Trees Equivalent</span>
              <strong style="font-size:1.15rem;color:var(--money);">${m.trees.toFixed(1)}</strong>
              <span class="card-sub">Mature offsets</span>
            </div>
            <div class="sg-eq-box">
              <span class="kpi-label">Coal Saved</span>
              <strong style="font-size:1.15rem;color:var(--ink-muted);">${m.coalKg.toFixed(1)} kg</strong>
              <span class="card-sub">Standard coal</span>
            </div>
            <div class="sg-eq-box">
              <span class="kpi-label">EV Driving Eq.</span>
              <strong style="font-size:1.15rem;color:var(--sky);">${m.kmReduce.toLocaleString("en-IN")} km</strong>
              <span class="card-sub">Road distance eq.</span>
            </div>
            <div class="sg-eq-box">
              <span class="kpi-label">SO₂ Prevented</span>
              <strong style="font-size:1.15rem;color:var(--purple);">${m.so2Kg.toFixed(1)} kg</strong>
              <span class="card-sub">NOₓ ~${m.noxKg.toFixed(1)} kg</span>
            </div>
            <div class="sg-eq-box">
              <span class="kpi-label">Month / Year</span>
              <strong style="font-size:1.15rem;color:var(--solar);">${m.monthEqHours.toFixed(0)} h · ${m.yearGen.toFixed(0)}</strong>
              <span class="card-sub">Mo eq hrs / Yr kWh</span>
            </div>
          </div>
        </div>

        ${this._buildTempAndWeatherSection(m)}
        ${this._buildExcelAlexaSection()}
      </div>
    `;

    this._bindInteractive(panel);
    this._bindSolarInteractions(panel);
    const refBtn = panel.querySelector("#saRefreshBtn");
    if (refBtn) {
      refBtn.addEventListener("click", () => this._ensureSolarData(true));
    }
    panel.querySelectorAll("[data-sim-key]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const val = parseFloat(inp.value);
        if (!Number.isFinite(val)) return;
        this._futureSim[inp.dataset.simKey] = val;
        const latestModel = this._computeSolarAnalysisModel();
        const host = panel.querySelector("#saFutureResults");
        if (host) {
          host.innerHTML = this._buildFutureResultsHtml(latestModel);
          this._bindChartTooltips(host);
        }
      });
    });
  }
}

if (!customElements.get("gemini-smart-home")) {
  customElements.define("gemini-smart-home", GeminiSmartHome);
}

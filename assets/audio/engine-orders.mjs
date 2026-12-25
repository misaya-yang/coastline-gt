// Coefficients for the individual engine circuits. Resonance centres and
// pulse shapes are tuned values. The speed of the pulses follows the crank.
const harmonic = (cycleOrder, harmonics, gain) => Object.freeze({
  cycleOrder, harmonics: Object.freeze([0, ...harmonics]), gain
});
const texture = (center, idle, power, flutter, sweepPulse=0) =>
  Object.freeze({center,idle,power,flutter,sweepPulse});
const profile = (pressure, reflected, reverse, crank, flow, vent, rear, stagedTurboRpm = 0) => Object.freeze({
  pressure, reflected, reverse, crank, flow,
  vent: vent && Object.freeze(vent), rear, stagedTurboRpm
});

export const ENGINE_ORDERS = Object.freeze({
  '930': profile(.82, .22, .82,
    harmonic(2,[1,.36,.15,.23,.09],.83),
    texture(625,.115,.18,3.1), [1780,410,.26,.27], true),
  svj: profile(.94, .14, .67,
    harmonic(4,[1,.26,.18,.08],.82),
    texture(1030,.066,.39,4.8), null, true),
  f40: profile(1.04, .23, .69,
    harmonic(4,[1,.42,.26,.15,.09],.70),
    texture(890,.12,.27,5.4), [2380,655,.20,.35], true),
  gt3: profile(.88, .16, .55,
    harmonic(2,[1,.17,.16,.14,.12],.66),
    texture(1360,.083,.42,4.2), null, true),
  chiron: profile(.74, .08, .83,
    harmonic(2,[1,.27,.26,.10,.14],1.18),
    texture(420,.064,.18,2.6), [1420,470,.13,.22], true, 3800),
  r8: profile(1.11, .20, .62,
    harmonic(4,[1,.30,.21,.23,.06],.85),
    texture(1050,.062,.28,3.9), null, true),
  amggt: profile(.99, .21, .74,
    harmonic(4,[1,.34,.28,.12,.13],.92),
    texture(595,.095,.49,6.1,.30), [1360,385,.14,.23], false),
  gtr: profile(.92, .16, .63,
    harmonic(2,[1,.23,.21,.16,.07],1.23),
    texture(410,.061,.26,5.5), [2670,720,.18,.32], false)
});

// Listening positions. Each camera balances real source families
// separately, preserving the distinct rear/mid and front-engine placement.
const exterior = (exhaust, intake, mechanics, road, focus, pan) =>
  Object.freeze({exhaust,intake,mechanics,road,focus,pan});
export const ENGINE_LISTENERS = Object.freeze({
  chase: exterior(1,.76,.79,1,0,.30),
  quarter: exterior(.92,.96,.95,.91,.20,.46),
  low: exterior(1.10,.68,1.08,1.25,-.19,.36),
  hood: exterior(.57,1.29,1.13,.79,.32,.17),
  cockpit: exterior(.56,.71,.97,.48,-.32,.11)
});

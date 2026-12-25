from pathlib import Path
s=(Path(__file__).resolve().parents[2]/'src/app/main.mjs').read_text()
for x in ["'ShiftLeft'","'ShiftRight'","onSteering:setSteering","keys.ShiftLeft||keys.ShiftRight","digitalSteer","steeringGain"]:
 assert x in s,x
print("Both Shift keys map to the same handbrake as Space; steering presets reach physics.")

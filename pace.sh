export PACE_VARIANTS="old|http://localhost:5202|;new|http://localhost:5201|" PACE_ROUNDS=5
node scripts/_pace.ts "kitchen=seed=7&archetype=throughFlat&view=22.6,18.4,70,-30&quality=high" "dorm=seed=7&archetype=dormitory&view=24,20,180,-8&quality=high" "office=seed=11&zone=office&view=22,22,140,-22&quality=high" "motel=seed=3&zone=hotel&stars=1&view=24,24,120,-14&quality=high"

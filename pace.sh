export PACE_VARIANTS="old|http://localhost:5202|;new|http://localhost:5201|"
node scripts/_pace.ts "dorm=seed=7&archetype=dormitory&view=24,20,180,-8&quality=high" "office=seed=7&archetype=openOffice&view=24,20,180,-8&quality=high" "nave=seed=7&archetype=nave&view=24,20,180,0&quality=high" "dormLow=seed=7&archetype=dormitory&view=24,20,180,-8&quality=low"

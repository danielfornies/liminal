export WALK_SERVERS="new|http://localhost:5201;old|http://localhost:5202" WALK_SECONDS=120
node scripts/_walk.ts "dream=seed=7&quality=high" "mixed=seed=11&quality=high&dream=office,hotel,street,forest,poolrooms,museum"

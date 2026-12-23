import {packages} from '../../src/cars/garage.js';
import {prepareCar,loadTune,saveTune} from '../../src/cars/setup.js';

const keyFor=(car,track)=>car.id+'/'+track.id;

// Driving and the car preview need the saved setup even when the player
// never opens the editor. Keep transient changes across visits to the bay.
export function setupDesk(apply){
  const transient=new Map();
  const values=(car,track)=>transient.get(keyFor(car,track))??loadTune(car,track);
  return {
    values,
    configured:(car,track)=>prepareCar(car,values(car,track)),
    fromLegacy(car,oldId,track){
      const old=packages.find(p=>p.id===oldId&&p.id!=='apex');
      if(old)transient.set(keyFor(car,track),loadTune(old,track));
    },
    save(car,track,value){
      const saved=saveTune(car,track,value);
      const key=keyFor(car,track);
      if(saved)transient.delete(key);
      else transient.set(key,{...value});
      apply(car,saved);
    }
  };
}

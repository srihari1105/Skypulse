export const SENSORS = ['RGB Camera', 'Thermal Camera', 'LiDAR'];
export const drones = [100,85,75,60,90].map((battery,i) => ({id:`D-${String(i+1).padStart(2,'0')}`, name:`Drone ${String(i+1).padStart(2,'0')}`, x:95+i*20, y:500, battery, speed:[12,15,10,12,14][i], range:[3000,3500,2800,3200,3400][i], sensor:SENSORS[[0,1,2,0,1][i]], status:'Available', assignedTasks:[], color:['#00D4FF','#A78BFA','#34D399','#F472B6','#FBBF24'][i]}));
const locations = [[260,110],[410,170],[680,90],[820,220],[550,300],[300,365],[760,410],[480,480],[850,520],[160,270]];
export const tasks = locations.map(([x,y],i) => ({id:`T-${String(i+1).padStart(2,'0')}`, name:['North village','River crossing','Ridge survey','East settlement','Bridge inspection','West homes','Flood perimeter','Supply road','South village','Base approach'][i], x, y, priority:['Urgent','High','Normal','High','Urgent','Normal','High','Normal','Normal','High'][i], sensor:SENSORS[i%3], status:'Pending', assignedDroneId:null}));
export const zones = [{id:'Z-01', x:575, y:180, width:110, height:70}];
export const obstacles = [{x:360,y:250,width:65,height:45},{x:720,y:300,width:65,height:55},{x:225,y:455,width:50,height:55}];

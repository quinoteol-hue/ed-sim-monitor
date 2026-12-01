// ED Sim Monitor: defibrillator state and actions, shared by the monitor tablet and the controller phone.
// The defib state lives at sessions/<code>/dfb so the tablet and the controller can both change it.
(function(){
const JL=[1,2,3,5,7,10,15,20,30,50,70,100,120,150,170,200];
const AFTER=[['none','No change'],['sinus','Sinus'],['rosc','ROSC'],['vf','VF'],['asystole','Asystole'],['pea','PEA']];
const MODES=['off','dmon','defib','pacer'];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const DFB=()=>({mode:'off',j:150,sync:false,chgAt:0,shocks:0,shockAt:0,after:'none',used:'none',ev:null,pace:{on:false,rate:70,ma:30,demand:true},thr:60,mech:true});
function cleanDfb(d){const z=DFB();if(!d||typeof d!=='object')return z;
 const n=(v,a,b,df)=>{v=Number(v);return Number.isFinite(v)?clamp(v,a,b):df},p=d.pace||{},aft=k=>AFTER.some(a=>a[0]===k)?k:'none';
 return{mode:MODES.includes(d.mode)?d.mode:'off',j:JL.includes(Number(d.j))?Number(d.j):150,sync:!!d.sync,chgAt:n(d.chgAt,0,9e15,0),shocks:n(d.shocks,0,999,0),shockAt:n(d.shockAt,0,9e15,0),
  after:aft(d.after),used:aft(d.used),ev:d.ev&&typeof d.ev.text==='string'?{t:n(d.ev.t,0,9e15,0),text:d.ev.text.slice(0,90)}:null,
  pace:{on:!!p.on,rate:n(p.rate,30,180,70),ma:n(p.ma,0,200,30),demand:p.demand!==false},thr:n(d.thr,0,200,60),mech:d.mech!==false}}

/* env: {df() -> state object, save(), log(text), rhythm() -> 'sinus'|'vf'|'asys'|..., hr() -> number} */
function makeDfb(env){
 const d=()=>env.df(),lt={};
 const save=()=>env.save(),log=t=>env.log(t);
 const dur=j=>1500+j*15;
 const later=(k,t)=>{clearTimeout(lt[k]);lt[k]=setTimeout(()=>log(t),1500)};
 const ev=t=>{d().ev=t?{t:Date.now(),text:t}:null};
 const noQRS=()=>['vf','asys','asystole'].includes(env.rhythm());
 function st(){const x=d();if(!x.chgAt)return'idle';const t=Date.now()-x.chgAt,u=dur(x.j);if(t<u)return'charging';if(t<u+30000)return'charged';return'idle'}
 const pacing=()=>{const x=d();return x.mode==='pacer'&&x.pace.on&&x.pace.ma>0};
 const intrinsic=()=>noQRS()?0:env.hr();
 const spiking=()=>pacing()&&(!d().pace.demand||intrinsic()<d().pace.rate);
 const captured=()=>spiking()&&d().pace.ma>=d().thr&&env.rhythm()!=='vf';
 const canSync=()=>!noQRS()&&env.hr()>=5;
 function msg(){const x=d(),now=Date.now();if(x.ev&&now-x.ev.t<6000)return x.ev.text;
  if(x.mode==='dmon')return x.sync?(canSync()?'Sync on. Check the markers sit on the R waves, then turn the knob to an energy.':'Sync on, but no R waves detected.'):'Turn the knob to an energy to defibrillate, or to Pacer.';
  if(x.mode==='pacer')return x.pace.on?`Pacing · ${x.pace.ma} mA · ${x.pace.demand?'Demand':'Fixed'}`:'Pacer ready. Press Start pacing.';
  const s=st();if(s==='charging')return`Charging to ${x.j} J…`;if(s==='charged')return'Charged. Press Shock.';
  if(x.chgAt&&now-x.chgAt<dur(x.j)+36000)return'Disarmed. Not shocked within 30 s.';
  return x.sync?'Sync on. Check the markers sit on the R waves.':`${x.j} J selected`}
 const ML={off:['Monitor','back to the bedside monitor'],dmon:['Monitor','defib screen (monitor)'],defib:['Manual defib','manual defib mode'],pacer:['Pacer','pacer mode']};
 function setMode(m){const x=d();if(!MODES.includes(m)||x.mode===m)return;x.mode=m;x.chgAt=0;if(m!=='pacer')x.pace.on=false;if(m==='off'||m==='pacer')x.sync=false;ev(ML[m][0]);save();log('Defib: '+ML[m][1])}
 function knob(j){const x=d();if(!JL.includes(j))return;const was=x.mode;if(was==='defib'&&x.j===j)return;const armed=st()!=='idle';x.mode='defib';x.pace.on=false;x.j=j;x.chgAt=0;ev(armed?'Energy changed. Disarmed.':j+' J selected');save();log(was!=='defib'?'Defib: manual defib, '+j+' J':'Energy '+j+' J')}
 function setJ(j){const x=d();if(!JL.includes(j)||x.j===j)return;const was=st()!=='idle';x.j=j;if(was){x.chgAt=0;ev('Energy changed. Disarmed.')}else ev(j+' J selected');save();later('j','Energy '+j+' J')}
 function stepJ(s){const i=JL.indexOf(d().j);setJ(JL[clamp((i<0?JL.indexOf(150):i)+s,0,JL.length-1)])}
 function sync(){const x=d();if(x.mode!=='defib'&&x.mode!=='dmon')return;x.sync=!x.sync;ev(x.sync?'Sync on':'Sync off');save();log('Sync '+(x.sync?'on':'off'))}
 function charge(){const x=d();if(x.mode!=='defib'||st()!=='idle')return;x.chgAt=Date.now();ev(null);save();log(`Charging ${x.j} J${x.sync?' (sync)':''}`)}
 function disarm(){const x=d();if(st()==='idle')return;x.chgAt=0;ev('Disarmed');save();log('Disarmed')}
 function shock(rhythmName){const x=d();if(st()!=='charged')return;
  if(x.sync&&!canSync()){ev('Sync: no R waves detected. Shock not delivered.');save();log('Sync shock not delivered (no R waves)');return}
  x.shocks++;x.shockAt=Date.now();x.chgAt=0;x.used=x.after;x.after='none';
  ev(`Shock ${x.shocks} delivered · ${x.j} J${x.sync?' sync':''}`);save();log(`Shock ${x.shocks} delivered, ${x.j} J${x.sync?' synchronised':''}${rhythmName?' (rhythm '+rhythmName+')':''}`)}
 function setAfter(k){if(!AFTER.some(a=>a[0]===k))return;d().after=k;save()}
 function pace(on){const x=d();x.pace.on=!!on;ev(on?'Pacing started':'Pacing stopped');save();log(on?`Pacing started, ${x.pace.rate} ppm, ${x.pace.ma} mA, ${x.pace.demand?'demand':'fixed'}`:'Pacing stopped')}
 function setRate(v){const x=d();x.pace.rate=clamp(Math.round(v/5)*5,30,180);save();later('rate','Pacing rate '+x.pace.rate+' ppm')}
 function setMa(v){const x=d();x.pace.ma=clamp(Math.round(v/5)*5,0,200);save();later('ma','Pacing output '+x.pace.ma+' mA')}
 function demand(v){const x=d();x.pace.demand=v===undefined?!x.pace.demand:!!v;save();log('Pacer '+(x.pace.demand?'demand':'fixed')+' mode')}
 function setThr(v){d().thr=clamp(Math.round(v/5)*5,0,200);save();later('thr','Capture threshold '+d().thr+' mA')}
 function mech(b){d().mech=!!b;save();log(b?'Paced beats now have a pulse':'Paced beats now have no pulse')}
 return{st,dur,msg,pacing,spiking,captured,canSync,setMode,knob,setJ,stepJ,sync,charge,disarm,shock,setAfter,pace,setRate,setMa,
  stepRate:s=>setRate(d().pace.rate+5*s),stepMa:s=>setMa(d().pace.ma+10*s),demand,setThr,mech,resetCount(){d().shocks=0;save()}};
}
window.EDSIM_DFB={JL,AFTER,DFB,cleanDfb,makeDfb};
})();

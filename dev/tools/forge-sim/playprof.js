// Play profile from Forge pod logs: how each seat's deck played, per game. Seats 1-3 are the friend decks (the bar).
// Usage (repo root): node dev/tools/forge-sim/playprof.js <work/long_X.txt> <X.dck> [<log> <deck> ...] (deck names in work/decks)
// Columns: cmdT median own turn the commander is cast; eng-on first own turn (2+) with 2+ triggers (static engines like Iroas
// read as "no"); trig/turn triggers per own turn 3-10; idle own turns 4-10 with no spell cast; dmg median damage to opponents
// (poison x4; a life loss with no Damage line is a drain, credited to whoever last used the stack: an approximation); finisher games where one source dealt 10+; threat games
// where one opponent took 20+; alive share of the game lived; stolen cards cast per game that are not in the deck. Judge by play against the friend decks, wins only coarsely.
const fs=require('fs');const D=require('path').join(__dirname,'work','decks')+'/';
const readDeck=f=>{const t=fs.readFileSync(f,'utf8');const names=new Set(),cmd=[];let sec='';for(const l of t.split('\n')){const s=l.match(/^\[(\w+)\]/);if(s){sec=s[1].toLowerCase();continue}const m=l.match(/^\d+\s+([^|]+)/);if(m){names.add(m[1].trim());if(sec==='commander')cmd.push(m[1].trim())}}return{names,cmd}};
const FR={1:readDeck(D+'Friend_Picard.dck'),2:readDeck(D+'Friend_TMNT.dck'),3:readDeck(D+'Friend_FFX.dck')};
const out={};
const args=process.argv.slice(2);
for(let a=0;a<args.length;a+=2){
 const decks={...FR,4:readDeck(D+args[a+1])};const label4=args[a+1].replace('.dck','');
 const games=fs.readFileSync(args[a],'utf8').split(/(?=^Turn: Turn 1 \()/m).slice(1).filter(g=>/Game Result/.test(g));
 for(const g of games){
  const P={};for(const s of [1,2,3,4])P[s]={own:0,cmdT:null,engT:null,trig:[],casts:[],dmgTo:{},src:{},stolen:0};
  const owner={};let lastStack=0,prevKind="",cur=0,turnTrig={},turnCast={};
  const endTurn=()=>{if(!cur)return;const p=P[cur];const k=p.own;p.trig[k]=turnTrig[cur]||0;p.casts[k]=turnCast[cur]||0;if(p.engT==null&&k>=2&&(turnTrig[cur]||0)>=2)p.engT=k;turnTrig={};turnCast={}};
  for(const l of g.split('\n')){let m;
   // a life loss with no Damage line just before it is a drain: credit the player who last put something on the stack
   if(m=l.match(/^Life: Life: Ai\((\d)\)-.* (-?\d+) > (-?\d+)$/)){const tgt=+m[1],lost=m[2]-m[3];if(lost>0&&prevKind!=="Damage"&&lastStack&&lastStack!==tgt){P[lastStack].dmgTo[tgt]=(P[lastStack].dmgTo[tgt]||0)+lost;P[lastStack].src.drain=(P[lastStack].src.drain||0)+lost}continue}
   prevKind=l.slice(0,l.indexOf(":"));
   if(m=l.match(/^Turn: Turn \d+ \(Ai\((\d)\)/)){endTurn();cur=+m[1];P[cur].own++;continue}
   if(m=l.match(/^Combat: Ai\((\d)\)-.* assigned (.*) to attack/)){for(const x of m[2].matchAll(/\((\d+)\)/g))owner[x[1]]=+m[1];continue}
   if(m=l.match(/^Add To Stack: Ai\((\d)\)-.*? (cast|triggered|activated) (.+?)(?: targeting.*)?$/)){const s=+m[1];lastStack=s;
     if(m[2]==='triggered'){if(s===cur)turnTrig[s]=(turnTrig[s]||0)+1}
     else if(m[2]==="cast"){if(s===cur)turnCast[s]=(turnCast[s]||0)+1;if(!decks[s].names.has(m[3].trim())&&!decks[s].cmd.some(c=>m[3].startsWith(c)))P[s].stolen++;if(P[s].cmdT==null&&decks[s].cmd.some(c=>m[3].startsWith(c)))P[s].cmdT=P[s].own}
     continue}
   // poison: 10 counters kill, so one counter counts as 4 life
   if(m=l.match(/^Damage: Ai\((\d)\)-.* receives (\d+) poison counters? from Ai\((\d)\)/)){const tgt=+m[1],s=+m[3];if(s!==tgt){P[s].dmgTo[tgt]=(P[s].dmgTo[tgt]||0)+4*m[2];P[s].src.poison=(P[s].src.poison||0)+4*m[2]}continue}
   if(m=l.match(/^Damage: (.+?) \((\d+)\) deals (\d+) (?:combat |non-combat )?damage to Ai\((\d)\)/)){const tgt=+m[4];let s=owner[m[2]];
     if(!s)for(const k of [1,2,3,4])if(decks[k].names.has(m[1])){s=k;break}
     if(s&&s!==tgt){P[s].dmgTo[tgt]=(P[s].dmgTo[tgt]||0)+ +m[3];P[s].src[m[1]]=(P[s].src[m[1]]||0)+ +m[3]}}
  }
  endTurn();
  const maxOwn=Math.max(...[1,2,3,4].map(s=>P[s].own));const win=(g.match(/Ai\((\d)\)-[^\n]* has won/)||[])[1];
  for(const s of [1,2,3,4]){const p=P[s];const lab=s===4?label4:['','Picard (friend)','TMNT (friend)','FFX (friend)'][s];
   const o=out[lab]=out[lab]||{n:0,win:0,cmdT:[],cmdNever:0,engT:[],engNever:0,trig:0,trigN:0,idle:0,idleN:0,dmg:[],fin:0,stolen:0,threat:0,alive:0};
   o.n++;if(+win===s)o.win++;
   if(p.cmdT==null)o.cmdNever++;else o.cmdT.push(p.cmdT);
   if(p.engT==null)o.engNever++;else o.engT.push(p.engT);
   for(let k=3;k<=Math.min(10,p.own);k++){o.trig+=p.trig[k]||0;o.trigN++}
   for(let k=4;k<=Math.min(10,p.own);k++){o.idle+=(p.casts[k]||0)===0?1:0;o.idleN++}
   const tot=Object.values(p.dmgTo).reduce((x,y)=>x+y,0);o.dmg.push(tot);
   if(Object.values(p.src).some(v=>v>=10))o.fin++;
   if(Object.values(p.dmgTo).some(v=>v>=20))o.threat++;
   o.alive+=p.own/maxOwn;o.stolen+=p.stolen;}
 }}
const med=a=>{if(!a.length)return '-';a=a.slice().sort((x,y)=>x-y);return a[a.length>>1]};const pc=(x,n)=>Math.round(100*x/n)+'%';
console.log('deck'.padEnd(24),'games  cmdT  eng-on  trig/turn  idle  dmg  finisher  threat  alive  stolen   wins');
for(const [k,o] of Object.entries(out))console.log(k.padEnd(24),String(o.n).padStart(5),String(med(o.cmdT)).padStart(5),(med(o.engT)+(o.engNever?`(${pc(o.engNever,o.n)} no)`:'')).padStart(10),(o.trig/o.trigN).toFixed(1).padStart(8),pc(o.idle,o.idleN).padStart(6),String(med(o.dmg)).padStart(5),pc(o.fin,o.n).padStart(8),pc(o.threat,o.n).padStart(8),pc(o.alive,o.n).padStart(6),(o.stolen/o.n).toFixed(1).padStart(7),pc(o.win,o.n).padStart(6));

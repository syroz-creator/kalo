import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { t } from '../i18n';

type Point = [number, number, number];
const { sin, cos, PI } = Math;
const move = ([x,y,z]: Point, dx:number, dy:number, dz=0): Point => [x+dx,y+dy,z+dz];

// Orthographic views share one pose. X is forward, Y is height, Z is lateral.
function draw(ctx:CanvasRenderingContext2D, name:string, phase:number, endView=false) {
  const press = name === 'Dumbbell floor press';
  const plank = name === 'Planks';
  const prone = plank || name === 'Push-ups';
  const row = name === 'Bent-over dumbbell rows' || name === 'Single-arm dumbbell rows';
  const fly = name === 'Reverse flys';
  const hinge = name === 'Romanian deadlifts';
  const squat = name === 'Goblet squats';
  const walk = name === 'Walking';
  const calf = name === 'Calf raises';
  const stretch = name === 'Gentle stretching';
  const overhead = name === 'Overhead triceps extensions';
  const shoulderPress = name === 'Dumbbell shoulder press';
  const angle = endView ? -1.57 : press ? .32 : prone ? .23 :
    fly || stretch || shoulderPress || name === 'Lateral raises' ? 1.32 : .57;
  const pitch = endView ? .23 : press ? .25 : prone ? .14 : .10;
  const project = ([x,y,z]:Point) => ({
    x:x*cos(angle)-z*sin(angle), y:-y*cos(pitch)+(z*cos(angle)+x*sin(angle))*sin(pitch)
  });
  const u = (1-cos(PI*2*phase))/2;
  const ink = '#101824', cloth = '#335577', shirt = '#28988f', skin = '#de9565', gold = '#ffbf49';
  function segment(a:Point,b:Point,diameter:number,color:string) {
    const p=project(a), q=project(b);
    const dx=q.x-p.x, dy=q.y-p.y, k=diameter/2/(Math.hypot(dx,dy)||1);
    const gradient=ctx.createLinearGradient(p.x-dy*k,p.y+dx*k,p.x+dy*k,p.y-dx*k);
    gradient.addColorStop(0,color); gradient.addColorStop(.38,color); gradient.addColorStop(1,ink);
    ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(q.x,q.y);
    ctx.lineCap='round'; ctx.strokeStyle=ink; ctx.lineWidth=diameter+1.2; ctx.stroke();
    ctx.strokeStyle=dx||dy ? gradient : color; ctx.lineWidth=diameter; ctx.stroke();
  }
  function weight(p:Point,axis:Point) {
    const offset=(d:number)=>move(p,axis[0]*d,axis[1]*d,axis[2]*d);
    segment(offset(-7),offset(7),3,'#cbd5e1');
    for(const s of [-1,1]) {
      segment(offset(s*6),offset(s*8),11,'#778393');
      segment(offset(s*8),offset(s*8.1),7,gold);
    }
  }
  const stride=sin(phase*2*PI);
  const bend = squat ? u : hinge ? .29*u : row || fly ? .32 : 0;
  const hip:Point=[-23*bend-(hinge?10*u:0),73-28*bend+(calf?6*u:0),0];
  const tilt = squat ? .44*u : hinge ? 1.18*u : row || fly ? 1.13 : 0;
  let pelvis:Point=hip, chest=move(hip,43*sin(tilt),43*cos(tilt));
  let head=move(chest,17*sin(tilt)+2,17*cos(tilt));
  if (press) { pelvis=[9,10,0]; chest=[-35,11,0]; head=[-53,10,0]; }
  if (prone) {
    const h=plank ? 29+u : 17+34*u;
    chest=[-43,h,0]; pelvis=[0,6+(h-6)*.62,0]; head=[-60,h+2,0];
  }
  ctx.save();
  const scale=press ? (endView?1.31:1.43) : prone?1.77:overhead ? .81 : shoulderPress ? .84 : calf ? .95 : .98;
  ctx.translate(press ? (endView?251:101):160,press?133:prone?127:150);
  ctx.scale(scale,scale);
  ctx.fillStyle='#080f1c88'; ctx.beginPath();
  ctx.ellipse(0,1,press?(endView?45:57):prone?73:39,4,0,0,PI*2);ctx.fill();
  function leg(s:number) {
    const joint=move(pelvis,0,0,s*6);
    let knee:Point=[9*bend,39-7*bend+ (calf?6*u:0),s*9];
    let foot:Point=[0,5+(calf?6*u:0),s*10];
    if(press){ knee=[34,34,s*9];foot=[53,5,s*10]; }
    if(prone){ knee=move(pelvis,34,(7-pelvis[1])*.5,s*6); foot=[67,11,s*6]; }
    if(walk){
      const swing=s*stride, lift=Math.max(0,s*cos(phase*2*PI));
      knee=[12*swing+8*lift,40+4*lift,s*6]; foot=[23*swing,5+6*lift+4*swing*swing,s*6];
    }
    segment(knee,foot,10,cloth); segment(joint,knee,14,cloth);
    segment(joint,move(joint,(knee[0]-joint[0])*.45,(knee[1]-joint[1])*.45),16,ink);
    segment(foot,move(foot,prone?-4:10,prone?-7:calf?-6*u:-1),7,'#e4ebed');
  }
  function arm(s:number) {
    const shoulder=move(chest,0,name==='Dumbbell shrugs'?5*u:0,13*s);
    let elbow=move(shoulder,0,-23,2*s), hand=move(elbow,0,-23,0);
    let axis:Point=[1,0,0];
    let dumbbell=true;
    if(press) {
      // Rotate the upper arm in a plane angled toward the hips. Keep wrists stacked.
      const a=-.27+1.81*u;
      elbow=move(shoulder,16.26*cos(a),23*sin(a),s*16.26*cos(a));
      hand=move(elbow,0,24); axis=[.85,0,-s*.53];
    } else if(prone) {
      dumbbell=false;
      const reach=plank?0:Math.sqrt(Math.max(0,23**2-((chest[1]-5)/2)**2));
      elbow=plank?[-43,5,s*13]:move(shoulder,reach*.87,-(chest[1]-5)/2,s*reach*.49);
      hand=[plank?-66:-43,5,s*13];
    } else if(row) {
      const a=1.49*u;
      elbow=move(shoulder,-23*sin(a),-23*cos(a));
      hand=move(elbow,0,-23);
      if(name==='Single-arm dumbbell rows' && s<0) {
        elbow=move(shoulder,-16,-17); hand=[5,41,-9]; dumbbell=false;
      }
    } else if(fly || name==='Lateral raises'){
      const a=1.49*u;
      elbow=move(shoulder,0,-23*cos(a),s*23*sin(a));
      hand=move(elbow,5,-22*cos(a-.12),s*22*sin(a-.12));
    } else if(name==='Bicep curls'||name==='Hammer curls'){
      const a=.12+2.25*u;
      hand=move(elbow,23*sin(a),-23*cos(a));
      axis=name==='Bicep curls'?[0,0,1]:[cos(a),sin(a),0];
    } else if(shoulderPress){
      const a=1.56*u;
      elbow=move(shoulder,1,23*sin(a),s*23*cos(a));hand=move(elbow,0,23);axis=[0,0,1];
    } else if(overhead){
      elbow=move(shoulder,-4,22,-s*4);
      hand=move(elbow,-21*sin(2.25*(1-u)),21*cos(2.25*(1-u)),-s*7);
      dumbbell=s===1;axis=[0,1,0];
    } else if(squat){
      elbow=move(shoulder,6,-21,-s*3);hand=move(shoulder,16,-4,-s*10);
      dumbbell=s===1;axis=[0,1,0];
    } else if(hinge){
      elbow=move(shoulder,-3*u,-23);hand=move(elbow,-6*u,-22);axis=[0,0,1];
    } else if(walk){
      dumbbell=false;elbow=move(shoulder,-10*s*stride,-21);hand=move(elbow,6-10*s*stride,-20);
    } else if(stretch){
      dumbbell=false;
      if(s===1){ elbow=move(shoulder,12,-3,-18-u*2);hand=move(elbow,0,2,-22); }
      else { elbow=move(shoulder,15,-16,5);hand=move(elbow,2,21,4); }
    }
    segment(shoulder,elbow,10,skin);
    segment(shoulder,move(shoulder,(elbow[0]-shoulder[0])*.33,(elbow[1]-shoulder[1])*.33,(elbow[2]-shoulder[2])*.33),13,shirt);
    segment(elbow,hand,8,skin);
    if(dumbbell) weight(hand,axis);
    segment(hand,move(hand,.1,0),7,skin);
  }
  leg(-1); if(endView) leg(1); else arm(-1);
  segment(chest,head,10,skin);
  segment(pelvis,chest,19,shirt);
  segment(move(chest,0,0,-9),move(chest,0,0,9),18,shirt);
  segment(move(pelvis,0,0,-6),move(pelvis,0,0,6),17,ink);
  segment(head,move(head,press?-2:0,press?0:3),16,skin);
  const hair=move(head,press?-4:prone?-3:-3,press?-3:6);
  segment(hair,move(hair,press?-1:5,press?7:1),10,'#253248');
  if(!endView) segment(move(head,press?1:prone?0:7,press?7:prone?-7:0),move(head,press?1:prone?0:8,press?8:prone?-8:0),3,skin);
  if(endView) arm(-1); else leg(1);
  arm(1);
  ctx.restore();
}

export function LocalExercise({name}:{name:string}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const elapsed=useRef(0);
  const [paused,setPaused]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d');
    if(!ctx) return;
    let frame=0, last=performance.now();
    function paint(now:number) {
      if(!ctx) return;
      if(!paused) elapsed.current+=Math.min(80,now-last);
      last=now;
      const phase=(elapsed.current/(name==='Walking'?1450:4400))%1;
      ctx.setTransform(3,0,0,3,0,0);ctx.clearRect(0,0,320,160);
      draw(ctx,name,phase);
      if(name==='Dumbbell floor press') draw(ctx,name,phase,true);
      if(!paused) frame=requestAnimationFrame(paint);
    }
    paint(last);
    return ()=>cancelAnimationFrame(frame);
  },[name,paused]);
  return <div className="local-exercise">
    <canvas width="960" height="480" ref={canvas} role="img" aria-label={t(name)} />
    <button type="button" aria-label={t(paused?'Play animation':'Pause animation')} onClick={()=>setPaused(!paused)}>
      {paused?<Play size={16}/>:<Pause size={16}/>}
    </button>
  </div>;
}

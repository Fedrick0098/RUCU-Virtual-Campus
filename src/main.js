import * as THREE from 'three';
import './style.css';

document.querySelector('#year').textContent = new Date().getFullYear();

const host = document.querySelector('#campus-view');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc7e3ed);
scene.fog = new THREE.Fog(0xc7e3ed, 42, 115);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 180);
camera.position.set(0, 5.2, 18);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
host.innerHTML = '';
host.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x758b65, 2.0));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-18, 28, 14); sun.castShadow = true; scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshStandardMaterial({color:0x83a979, roughness:1}));
ground.rotation.x = -Math.PI/2; ground.receiveShadow = true; scene.add(ground);
function box(w,h,d,color,x,y,z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshStandardMaterial({color, roughness:.88}));
  mesh.position.set(x,y,z); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); return mesh;
}
function building(name,x,z,w,d,h,color) {
  box(w,h,d,color,x,h/2,z);
  const roof = box(w+.5,.35,d+.5,0x344b57,x,h+.17,z);
  for(let i=0;i<Math.floor(w/1.5);i++) for(let j=0;j<2;j++) {
    box(.55,.75,.08,0x9fc8d2,x-w/2+1+i*1.35,1.8,z-d/2-.05+j*0);
  }
  box(1.25,2,.15,0x604b38,x,.98,z-d/2-.1);
  const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=128;
  const ctx=canvas.getContext('2d'); ctx.fillStyle='#102a43';ctx.fillRect(0,0,512,128);ctx.fillStyle='#fff';ctx.font='bold 42px Arial';ctx.textAlign='center';ctx.fillText(name,256,82);
  const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w,12),1.5),new THREE.MeshBasicMaterial({map:tex}));
  sign.position.set(x,h+1,z-d/2-.24);scene.add(sign);
}
building('ADMINISTRATION',-13,-8,13,8,6,0xe7dfca);
building('LIBRARY',12,-12,12,9,6.5,0xe9e5d9);
building('COMPUTER LABS',-14,14,11,8,5.5,0xd8e2e5);
building('LECTURE HALLS',11,13,13,9,5.8,0xe4d9c5);
building('CAFETERIA',0,-27,10,7,4.5,0xe5d6b9);
building('STUDENT SERVICES',0,28,11,8,5,0xdde3d2);

const roadMat=new THREE.MeshStandardMaterial({color:0xc7b99b,roughness:1});
function road(x,z,w,d){const m=new THREE.Mesh(new THREE.BoxGeometry(w,.08,d),roadMat);m.position.set(x,.045,z);m.receiveShadow=true;scene.add(m);}
road(0,0,5,75);road(-1,-1,34,4);road(0,-18,34,4);road(0,20,34,4);
for(let i=0;i<24;i++){
 const x=(i%6)*6-15, z=Math.floor(i/6)*13-19;
 if(Math.abs(x)<7 && Math.abs(z)<7) continue;
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.28,2,7),new THREE.MeshStandardMaterial({color:0x70533a}));trunk.position.set(x,1,z);trunk.castShadow=true;scene.add(trunk);
 const crown=new THREE.Mesh(new THREE.SphereGeometry(1.35,9,7),new THREE.MeshStandardMaterial({color:i%2?0x477d4f:0x5b8954}));crown.position.set(x,3,z);crown.castShadow=true;scene.add(crown);
}
box(12,1.1,.5,0x344b57,0,1,-38);box(.5,4,.5,0x344b57,-5.7,2,-38);box(.5,4,.5,0x344b57,5.7,2,-38);
const gateText=document.createElement('canvas');gateText.width=512;gateText.height=128;const gctx=gateText.getContext('2d');gctx.fillStyle='#fff';gctx.font='bold 48px Arial';gctx.textAlign='center';gctx.fillText('RUCU MAIN GATE',256,78);
const gateSign=new THREE.Mesh(new THREE.PlaneGeometry(9,2.25),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(gateText),transparent:true}));gateSign.position.set(0,4.4,-38);scene.add(gateSign);

const destinations={gate:[0,5.2,16],admin:[-13,5,-1],library:[12,5,0],labs:[-14,5,23],lecture:[11,5,23],cafeteria:[0,5,-17]};
const select=document.querySelector('#destination');
document.querySelector('#go-destination').addEventListener('click',()=>{const p=destinations[select.value];camera.position.set(...p);camera.lookAt(p[0],2,p[2]-8);});
let yaw=0,pitch=-.12,drag=false,lastX=0,lastY=0;
renderer.domElement.addEventListener('pointerdown',e=>{drag=true;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);});
renderer.domElement.addEventListener('pointerup',()=>drag=false);
renderer.domElement.addEventListener('pointercancel',()=>drag=false);
renderer.domElement.addEventListener('pointermove',e=>{if(!drag)return; yaw-=(e.clientX-lastX)*.004; pitch=Math.max(-.8,Math.min(.55,pitch-(e.clientY-lastY)*.003));lastX=e.clientX;lastY=e.clientY;});
const keys=new Set();window.addEventListener('keydown',e=>{if(['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){keys.add(e.key.toLowerCase());}});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
function resize(){const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(host);resize();
function animate(){requestAnimationFrame(animate);const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));const speed=.16;
if(keys.has('w')||keys.has('arrowup'))camera.position.addScaledVector(forward,speed);
if(keys.has('s')||keys.has('arrowdown'))camera.position.addScaledVector(forward,-speed);
if(keys.has('a')||keys.has('arrowleft'))camera.position.addScaledVector(right,-speed);
if(keys.has('d')||keys.has('arrowright'))camera.position.addScaledVector(right,speed);
camera.rotation.order='YXZ';camera.rotation.y=yaw;camera.rotation.x=pitch;renderer.render(scene,camera);}
animate();
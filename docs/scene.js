import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';

// Source coordinates are x/y/z-up. This is a right-handed rotation, not a mirror.
const point=([x,y,z])=>new THREE.Vector3(x,z,-y);
export function createScene(container,labelContainer,onSelect){
  const scene=new THREE.Scene();scene.background=new THREE.Color('#ffffff');
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.7));renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;container.append(renderer.domElement);
  const camera=new THREE.OrthographicCamera(-8,8,6,-6,.1,200);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.1;controls.enablePan=true;
  controls.minZoom=.5;controls.maxZoom=3.5;controls.minPolarAngle=.1;controls.maxPolarAngle=Math.PI*.47;controls.rotateSpeed=.6;
  scene.add(new THREE.HemisphereLight('#ffffff','#c0c8b7',2.1));
  const sun=new THREE.DirectionalLight('#fffaf0',2.0);sun.position.set(-4,18,8);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-20,right:20,top:20,bottom:-20,near:.5,far:80});sun.shadow.bias=-.00035;sun.shadow.normalBias=.03;scene.add(sun);scene.add(sun.target);
  let root=new THREE.Group();scene.add(root);
  let world=null,frame=1,language='en',focus=[],hover=null,objects=[],pickables=[],halfHeight=6,center=new THREE.Vector3();
  let agent,heading,trail,prediction,imagined,predictionLabel,predictionData=null;
  let token=0,intersecting=true,dirty=true,damping=0;
  const palette={floors:'#ececdf',walls:'#e8eae0',sofa:'#aab69e',coffee_table:'#c7bca7',painting:'#af7560',picture:'#af7560',top_cabinet:'#91a182',bottom_cabinet:'#a8b49a',bottom_cabinet_no_top:'#b2b9a2',countertop:'#c2c5b5',breakfast_table:'#baaa8d',straight_chair:'#c3b697',taboret:'#c9bda5',fridge:'#b2baab',oven:'#8b9784',microwave:'#a4ac9b',fixed_window:'#bacabd',sliding_door:'#bacabd',wall_mounted_tv:'#64735d',television:'#64735d',grocery_shelf:'#b6baa9',bookcase:'#b5ab91',display_case:'#b4bda5',pillar:'#d5d9ca'};
  const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2();let pointerStart=null;
  function disposeRoot(){
    const geometries=new Set(),materials=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>materials.add(m));});
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());scene.remove(root);root=new THREE.Group();scene.add(root);labelContainer.replaceChildren();
  }
  function wireBox(geometry,color,opacity){return new THREE.LineSegments(new THREE.EdgesGeometry(geometry),new THREE.LineBasicMaterial({color,transparent:true,opacity}));}
  function setWorld(w){
    disposeRoot();world=w;frame=w.start;focus=[];hover=null;objects=[];pickables=[];predictionData=null;
    const box=new THREE.BoxGeometry(1,1,1),bounds=new THREE.Box3(),materials=new Map();
    for(const e of w.entities){
      const c=[...e.center],s=[...e.extent];
      if(w.scene==='house_single_floor'&&e.category==='floors'){
        const minX=Math.max(3.7,c[0]-s[0]/2),maxX=Math.min(17.7,c[0]+s[0]/2),minY=Math.max(-2.7,c[1]-s[1]/2),maxY=Math.min(4.9,c[1]+s[1]/2);
        if(maxX<=minX||maxY<=minY)continue;c[0]=(minX+maxX)/2;c[1]=(minY+maxY)/2;s[0]=maxX-minX;s[1]=maxY-minY;
      }
      const glass=/window|door|railing/.test(e.category),wall=e.category==='walls';
      if(!materials.has(e.category))materials.set(e.category,new THREE.MeshStandardMaterial({color:palette[e.category]||'#b9bba9',roughness:.86,transparent:glass||wall,opacity:glass?.14:wall?.48:1,depthWrite:!glass&&!wall}));
      const mesh=new THREE.Mesh(box,materials.get(e.category));mesh.position.copy(point(c));mesh.scale.set(Math.max(.018,s[0]),Math.max(.018,s[2]),Math.max(.018,s[1]));mesh.castShadow=!glass&&!wall&&e.category!=='floors';mesh.receiveShadow=true;root.add(mesh);
      bounds.expandByObject(mesh);
      if(e.category!=='floors'){
        const edge=wireBox(box,glass?'#a0ad99':'#829077',glass?.45:.14);edge.position.copy(mesh.position);edge.scale.copy(mesh.scale);root.add(edge);
      }
    }
    w.frames.forEach(f=>bounds.expandByPoint(point(f.position)));w.objects.forEach(o=>bounds.expandByPoint(point(o.center)));
    bounds.getCenter(center);center.y=.55;
    const size=bounds.getSize(new THREE.Vector3());halfHeight=Math.max(3.5,Math.max(size.x,size.z)*.47+size.y*.12);
    if(!w.entities.some(e=>e.category==='floors')){
      const ground=new THREE.Mesh(new THREE.PlaneGeometry(size.x+1.3,size.z+1.3),new THREE.MeshStandardMaterial({color:'#f4f5ee',roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.set(center.x,-.06,center.z);ground.receiveShadow=true;root.add(ground);
    }
    // Every segment uses its original camera position. Repeated positions are kept.
    const points=w.frames.map(f=>point([f.position[0],f.position[1],.08]));
    const path=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#b9c3af',transparent:true,opacity:.65}));root.add(path);
    trail=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#bb7859',depthTest:false}));trail.renderOrder=8;root.add(trail);
    const dotGeometry=new THREE.SphereGeometry(.035,10,6),dotMaterial=new THREE.MeshBasicMaterial({color:'#98a58e'});
    points.forEach(p=>{const dot=new THREE.Mesh(dotGeometry,dotMaterial);dot.position.copy(p);root.add(dot);});
    agent=new THREE.Group();const stem=new THREE.Mesh(new THREE.CylinderGeometry(.04,.06,.26,12),new THREE.MeshStandardMaterial({color:'#b56e51'}));stem.position.y=.13;agent.add(stem);
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.105,20,12),new THREE.MeshStandardMaterial({color:'#b5694d'}));eye.position.y=.34;eye.castShadow=true;agent.add(eye);root.add(agent);
    heading=new THREE.ArrowHelper(new THREE.Vector3(0,0,-1),new THREE.Vector3(),.85,'#b56e51',.2,.13);root.add(heading);
    [agent,heading].forEach(group=>group.traverse(o=>{if(o.material){o.material.depthTest=false;o.renderOrder=9;}}));
    objects=w.objects.map(o=>{
      const c=point(o.center),s=new THREE.Vector3(o.extent[0]+.035,o.extent[2]+.035,o.extent[1]+.035);
      const outline=wireBox(box,'#73896a',.9);outline.position.copy(c);outline.scale.copy(s);root.add(outline);
      const hit=new THREE.Mesh(box,new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.position.copy(c);hit.scale.copy(s);hit.userData.objectId=o.id;root.add(hit);pickables.push(hit);
      const dot=new THREE.Mesh(new THREE.SphereGeometry(.057,12,8),new THREE.MeshBasicMaterial({color:'#839673'}));dot.position.copy(c);dot.position.y+=s.y/2+.15;root.add(dot);
      const label=document.createElement('div');label.className='object-label';labelContainer.append(label);
      return {object:o,outline,dot,label,anchor:dot.position};
    });
    prediction=new THREE.Group();prediction.visible=false;root.add(prediction);
    predictionLabel=document.createElement('div');predictionLabel.className='object-label prediction';predictionLabel.hidden=true;labelContainer.append(predictionLabel);
    imagined=new THREE.Group();imagined.visible=false;root.add(imagined);
    if(w.id==='house'){
      const chair=w.objects.find(o=>o.kind==='straight_chair').center,cabinet=w.objects.find(o=>o.kind==='top_cabinet').center,painting=w.objects.find(o=>o.kind==='painting').center;
      const origin=point([chair[0],chair[1],.45]),face=point([cabinet[0]-chair[0],cabinet[1]-chair[1],0]).normalize(),left=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),face).normalize();
      imagined.add(new THREE.ArrowHelper(face,origin,4.2,'#729367',.35,.22));imagined.add(new THREE.ArrowHelper(left,origin,5.6,'#b76c50',.4,.23));
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin,point([painting[0],painting[1],.45])]),new THREE.LineDashedMaterial({color:'#b76c50',dashSize:.16,gapSize:.12}));line.computeLineDistances();imagined.add(line);
      imagined.traverse(o=>{if(o.material){o.material.depthTest=false;o.renderOrder=10;}});
    }
    sun.position.set(center.x-5,19,center.z+8);sun.target.position.copy(center);setLanguage(language);resize();reset();setFrame(frame);
  }
  function reset(){camera.position.copy(center).add(new THREE.Vector3(12,17,-14));camera.zoom=1;controls.target.copy(center);camera.updateProjectionMatrix();controls.update();wake();}
  function resize(){const w=container.clientWidth,h=container.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const fit=halfHeight*Math.max(1,1.28/(w/h));camera.left=-fit*w/h;camera.right=fit*w/h;camera.top=fit;camera.bottom=-fit;camera.updateProjectionMatrix();wake();}
  function setFrame(n){
    if(!world)return;frame=n;const f=world.frames[n-1],p=point([f.position[0],f.position[1],.08]);agent.position.copy(p);
    const forward=new THREE.Vector3(0,1,0).applyQuaternion(new THREE.Quaternion(...f.rotation));heading.position.copy(p);heading.position.y=.43;heading.setDirection(new THREE.Vector3(forward.x,0,-forward.y).normalize());
    trail.geometry.setDrawRange(0,n);updateObjects();wake();
  }
  function updateObjects(){
    if(!world)return;objects.forEach(d=>{const on=focus.includes(d.object.id)||hover===d.object.id;d.outline.visible=on;d.dot.visible=on;d.label.dataset.show=String(on);d.label.classList.toggle('absent',!world.frames[frame-1].visible.includes(d.object.id));});wake();
  }
  function setFocus(ids){focus=ids;updateObjects();}
  function setLanguage(lang){language=lang;objects.forEach(d=>d.label.textContent=`${d.object.marker===null?'':`${d.object.marker} · `}${d.object.name[lang==='en'?0:1]}`);wake();}
  function setImagined(on){if(!imagined)return;imagined.visible=on;agent.visible=!on;heading.visible=!on;wake();}
  function clearPrediction(){
    if(!prediction)return;prediction.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});prediction.clear();prediction.visible=false;predictionLabel.hidden=true;predictionData=null;
  }
  function setPrediction(value){
    clearPrediction();if(!value||!world)return;
    const f=world.frames[frame-1],o=world.objects.find(o=>o.id===value.objectId);if(!o)return;
    const dir=new THREE.Vector3(0,1,0).applyQuaternion(new THREE.Quaternion(...f.rotation));
    const p=value.prediction,dx=dir.x*p.forward_m-dir.y*p.left_m,dy=dir.y*p.forward_m+dir.x*p.left_m;
    const predicted=point([f.position[0]+dx,f.position[1]+dy,.2]),target=point([o.center[0],o.center[1],.2]);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.12,.026,8,28),new THREE.MeshBasicMaterial({color:'#b7664d'}));ring.rotation.x=-Math.PI/2;ring.position.copy(predicted);prediction.add(ring);
    const pole=new THREE.Line(new THREE.BufferGeometry().setFromPoints([predicted,predicted.clone().add(new THREE.Vector3(0,.55,0))]),new THREE.LineBasicMaterial({color:'#b7664d'}));prediction.add(pole);
    const link=new THREE.Line(new THREE.BufferGeometry().setFromPoints([predicted,target]),new THREE.LineDashedMaterial({color:'#b7664d',dashSize:.08,gapSize:.07,transparent:true,opacity:.7}));link.computeLineDistances();prediction.add(link);
    prediction.traverse(o=>{if(o.material){o.material.depthTest=false;o.renderOrder=11;}});
    prediction.visible=true;predictionLabel.textContent=`${value.name} · ${value.error.toFixed(2)} m`;predictionData={anchor:predicted.clone().add(new THREE.Vector3(0,.55,0))};wake();
  }
  function placeLabel(label,anchor,show,occupied){
    if(!show){label.style.display='none';return;}const p=anchor.clone().project(camera),w=container.clientWidth,h=container.clientHeight;
    const inView=p.z>-1&&p.z<1&&Math.abs(p.x)<.94&&p.y<.86&&p.y>-.70;
    label.style.display=inView?'block':'none';if(!inView)return;
    const x=(p.x*.5+.5)*w,width=label.offsetWidth,height=label.offsetHeight;let bottom=(-p.y*.5+.5)*h-7;
    for(let i=0;i<occupied.length+1;i++){const hit=occupied.find(r=>x-width/2<r.right+4&&x+width/2>r.left-4&&bottom-height<r.bottom+4&&bottom>r.top-4);if(!hit)break;bottom=hit.top-7;}
    label.style.left=`${x}px`;label.style.top=`${bottom}px`;occupied.push({left:x-width/2,right:x+width/2,top:bottom-height,bottom});
  }
  function labels(){const occupied=[];objects.forEach(d=>placeLabel(d.label,d.anchor,d.label.dataset.show==='true',occupied));if(predictionData){predictionLabel.hidden=false;placeLabel(predictionLabel,predictionData.anchor,true,occupied);}}
  function pick(e){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);raycaster.setFromCamera(mouse,camera);return raycaster.intersectObjects(pickables)[0]?.object.userData.objectId||null;}
  renderer.domElement.addEventListener('pointerdown',e=>pointerStart=[e.clientX,e.clientY]);
  renderer.domElement.addEventListener('pointerup',e=>{if(pointerStart&&Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1])<5){const id=pick(e);if(id)onSelect(id);}pointerStart=null;});
  renderer.domElement.addEventListener('pointermove',e=>{if(e.buttons)return;const hit=pick(e);if(hit!==hover){hover=hit;renderer.domElement.style.cursor=hover?'pointer':'grab';updateObjects();}});
  renderer.domElement.addEventListener('pointerleave',()=>{hover=null;updateObjects();});
  controls.addEventListener('change',()=>{dirty=true;wake();});controls.addEventListener('start',()=>{damping=25;wake();});controls.addEventListener('end',()=>{damping=25;wake();});
  function draw(){token=0;if(!intersecting||document.hidden)return;const changed=controls.update();if(dirty||changed||damping>0){renderer.render(scene,camera);labels();dirty=false;}if(changed||damping-->0)token=requestAnimationFrame(draw);}
  function wake(){dirty=true;if(!token&&intersecting&&!document.hidden)token=requestAnimationFrame(draw);}
  new IntersectionObserver(entries=>{intersecting=entries[0].isIntersecting;if(intersecting)wake();},{threshold:.01}).observe(container);
  new ResizeObserver(resize).observe(container);document.addEventListener('visibilitychange',wake);
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();container.setAttribute('aria-label','3D context unavailable. The original observations and questions remain usable.');});
  return {setWorld,setFrame,setFocus,setLanguage,setPrediction,setImagined,reset};
}

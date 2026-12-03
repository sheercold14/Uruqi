const data=await fetch('assets/tracking.json').then(r=>{if(!r.ok)throw new Error('Tracking data unavailable');return r.json();});
const root=document.querySelector('#dense-demo');
const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)];
const names=data.modelNames,colors={gt:'#6b7467',base:'#bb795d',trained:'#537d68'};
const modeNames={independent:'No QA history',rollout:'Model history',motion_gt:'GT motion history'};
const realScene=data.sequences.find(s=>s.domain==='Real-scene transfer');
const hotel=data.sequences.find(s=>s.domain==='Paper Dense100');
let domain='real',seq=realScene,frame=seq.start,family='M2',marker=seq.marker,protocol='independent',pair=seq.pairs[0],timer=null,bench=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0'),num=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):'—';
const rad=n=>n*Math.PI/180;
const nice=v=>{if(v<=0)return 1;const k=10**Math.floor(Math.log10(v));return Math.ceil(v/k)*k;};
const query=(at=frame)=>seq.queries.find(q=>q.frame===at&&q.type===family&&(family==='M1'||q.marker===marker));
const output=(q,m)=>q?.outputs[protocol]?.[m];
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function framePreview(scene,n){
 return `<img src="${esc(scene.frames[n-1].image)}" alt="" width="240" height="150">`;
}
function routePreview(scene){
 const x=scene.frames.map(f=>f.position[0]),y=scene.frames.map(f=>f.position[1]);
 const scale=85/Math.max(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y),0.01);
 const mid=v=>(Math.max(...v)+Math.min(...v))/2;
 const points=x.map((v,i)=>[80+(v-mid(x))*scale,56-(y[i]-mid(y))*scale]);
 return `<svg viewBox="0 0 160 112" aria-label="Camera path seen from above"><polyline points="${points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#55785e" stroke-width="2.6"/><circle cx="${points[0][0]}" cy="${points[0][1]}" r="4" fill="#55785e"/></svg>`;
}
root.innerHTML=`<div class="scene-choices">
<button type="button" data-domain="real"><span class="scene-strip">${framePreview(realScene,5)}${framePreview(realScene,7)}</span><strong>Cross-view consistency on ARKitScenes</strong></button>
<button type="button" data-domain="paper"><span class="scene-strip">${framePreview(hotel,hotel.start)}${routePreview(hotel)}</span><strong>Dense evaluation on held-out scenes</strong></button>
</div><div class="tracking-top"><select id="tracking-sequence" aria-label="Evaluation sequence"></select><button id="tracking-source" class="text-button">Source ↗</button></div>
<div class="tracking-settings"><div class="tracking-family"><button data-family="M1">Self-motion</button><button data-family="M2" class="active">Object localization</button></div><select id="tracking-object" aria-label="Tracked object"></select><details class="advanced"><summary>Evaluation settings</summary><div><select id="tracking-pair" aria-label="Matched model comparison"></select><select id="tracking-history" aria-label="Answer history">${Object.entries(modeNames).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></div></details></div>
<div id="metric-replay"><div id="cross-view" hidden></div>
<ul id="shared-models" class="model-legend" aria-label="Models in both plots"></ul><div class="tracking-stage"><figure class="tracking-observation"><img id="tracking-image" alt="Current evaluation input" width="850" height="850"><figcaption><span>Observation</span><b id="tracking-view">02</b></figcaption></figure><figure class="tracking-plot" aria-labelledby="world-plot-title"><h3 id="world-plot-title"></h3><div id="world-plot"></div><figcaption id="world-plot-caption" class="plot-caption"></figcaption></figure><figure class="tracking-plot" aria-labelledby="local-plot-title"><h3 id="local-plot-title"></h3><div id="local-plot"></div><figcaption id="local-plot-caption" class="plot-caption"></figcaption></figure></div>
<div class="tracking-playback"><button id="tracking-play" class="play-button" aria-label="Play dense evaluation">▶</button><input id="tracking-frame" type="range" min="1" max="16" value="2" aria-label="Dense evaluation frame"><span id="tracking-count"></span></div>
<div class="tracking-question"><span id="tracking-question-type">M2</span><p id="tracking-question-text"></p><button id="tracking-original" class="text-button">Full input / output ↗</button></div>
<div class="prediction-pair"><div class="prediction-readout baseline"><div><span id="base-name"></span><strong id="base-error"></strong></div><blockquote id="base-response"></blockquote></div><div class="prediction-readout trained"><div><span id="trained-name"></span><strong id="trained-error"></strong></div><blockquote id="trained-response"></blockquote></div></div>
<div class="trace-header"><h3 id="trace-title">Localization error through the experience</h3><span id="tracking-scope"></span></div><ul id="trace-legend" class="model-legend trace-legend" aria-label="Error curve legend"></ul><div id="error-trace" class="error-trace"></div><p id="error-caption" class="error-caption"></p></div>
<div id="benchmark-replay" hidden><div class="benchmark-images" id="benchmark-images"></div><div class="benchmark-caption"><span id="benchmark-position"></span><div><button id="benchmark-prev" class="icon-button" aria-label="Previous benchmark frame">‹</button><button id="benchmark-next" class="icon-button" aria-label="Next benchmark frame">›</button></div></div><div class="benchmark-question"><span>Original benchmark question</span><p id="benchmark-question"></p></div><div class="prediction-pair"><div class="prediction-readout baseline"><div><span>InternVL3–8B</span><strong id="benchmark-base-mark"></strong></div><blockquote id="benchmark-base"></blockquote></div><div class="prediction-readout trained"><div><span>Uruqi Syn–8B</span><strong id="benchmark-trained-mark"></strong></div><blockquote id="benchmark-trained"></blockquote></div></div><div class="benchmark-bottom"><span id="benchmark-answer"></span><span>Selected example · separate from the dense probes</span></div></div>`;

function options(){
 document.querySelector('#held-results').hidden=domain!=='paper';
 const select=$('#tracking-sequence');select.replaceChildren();
 data.sequences.filter(s=>domain==='paper'?s.domain==='Paper Dense100':s.domain==='Real-scene transfer').forEach(s=>{const o=node('option',s.title);o.value=s.id;select.append(o);});
 if(domain==='real')data.benchmarkCases.forEach(c=>{const o=node('option',`${c.benchmark} · ${c.scene} · QA ${c.id}`);o.value=`benchmark:${c.id}`;select.append(o);});
 select.value=bench?`benchmark:${bench.id}`:seq.id;
 $$('[data-domain]').forEach(b=>{b.classList.toggle('active',b.dataset.domain===domain);b.setAttribute('aria-pressed',String(b.dataset.domain===domain));});
}
function stop(){clearInterval(timer);timer=null;$('#tracking-play').textContent='▶';$('#tracking-play').setAttribute('aria-label','Play dense evaluation');}
function selectSequence(id){
 stop();bench=id.startsWith('benchmark:')?data.benchmarkCases.find(c=>`benchmark:${c.id}`===id):null;
 $('#metric-replay').hidden=!!bench;$('#benchmark-replay').hidden=!bench;$('.tracking-settings').hidden=!!bench;
 if(bench){frame=bench.images.length;$('#benchmark-prev').hidden=bench.images.length<=2;$('#benchmark-next').hidden=bench.images.length<=2;renderBenchmark();return;}
 seq=data.sequences.find(s=>s.id===id);frame=seq.start;marker=seq.marker;pair=seq.pairs[0];protocol='independent';family='M2';
 $('#tracking-object').replaceChildren(...seq.objects.map(o=>{const n=node('option',`${o.marker} · ${o.name}`);n.value=o.marker;return n;}));$('#tracking-object').value=marker;
 $('#tracking-pair').replaceChildren(...seq.pairs.map((p,i)=>{const n=node('option',p.label);n.value=i;return n;}));$('#tracking-history').value=protocol;
 $('#tracking-frame').max=seq.frames.length;render();
}
function toInitial(p){const origin=seq.frames[0],a=rad(origin.yaw),x=p[0]-origin.position[0],y=p[1]-origin.position[1];return [Math.cos(a)*x+Math.sin(a)*y,-Math.sin(a)*x+Math.cos(a)*y];}
function worldMeasurement(q,m){const r=output(q,m);if(!r?.valid||!r.prediction)return null;const f=seq.frames[q.frame-1],a=rad(f.yaw),p=r.prediction;return toInitial([f.position[0]-Math.sin(a)*p.forward_m-Math.cos(a)*p.left_m,f.position[1]+Math.cos(a)*p.forward_m-Math.sin(a)*p.left_m]);}
function integrated(model){const track=[[0,0]];let x=0,y=0,a=0,broken=false;for(let i=2;i<=seq.frames.length;i++){const q=seq.queries.find(q=>q.type==='M1'&&q.frame===i),r=output(q,model);if(broken||!r?.valid||!Number.isFinite(r.prediction?.yaw_deg)){broken=true;track.push(null);continue;}const p=r.prediction;x+=-Math.sin(a)*p.forward_m-Math.cos(a)*p.left_m;y+=Math.cos(a)*p.forward_m-Math.sin(a)*p.left_m;a+=rad(p.yaw_deg);track.push([x,y]);}return track;}
function chart(points,padding=1){const pts=points.filter(Boolean);if(!pts.length)pts.push([0,0]);let minX=Math.min(0,...pts.map(p=>p[0])),maxX=Math.max(0,...pts.map(p=>p[0])),minY=Math.min(0,...pts.map(p=>p[1])),maxY=Math.max(0,...pts.map(p=>p[1]));const span=nice(Math.max(maxX-minX,maxY-minY)+padding*2),cx=(maxX+minX)/2,cy=(maxY+minY)/2,x0=cx-span/2,y0=cy-span/2;return {span,x0,y0,X:x=>42+(x-x0)/span*250,Y:y=>282-(y-y0)/span*250};}
function grid(c,xLabel='Right of initial camera (m)',yLabel='Forward (m)'){
 let s='<svg viewBox="0 0 330 320" role="img" aria-label="Equal-scale spatial comparison">';
 for(let i=0;i<=4;i++){const x=c.x0+c.span*i/4,y=c.y0+c.span*i/4;s+=`<path d="M${c.X(x)} 32V282M42 ${c.Y(y)}H292" stroke="#e9ede5" stroke-width=".7"/><text x="${c.X(x)}" y="299" text-anchor="middle" class="axis-number">${num(x,Math.abs(x)<10?1:0)}</text><text x="34" y="${c.Y(y)+3}" text-anchor="end" class="axis-number">${num(y,Math.abs(y)<10?1:0)}</text>`;}
 s+=`<text x="166" y="316" text-anchor="middle" class="axis-title">${xLabel}</text><text x="42" y="18" class="axis-title">${yLabel}</text>`;return s;
}
function path(points,c,color,width=1.7,opacity=1,dash=''){let d='',pen=false;for(const p of points){if(!p){pen=false;continue;}d+=`${pen?'L':'M'}${c.X(p[0]).toFixed(2)},${c.Y(p[1]).toFixed(2)} `;pen=true;}return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"${dash?` stroke-dasharray="${dash}"`:''}/>`;}
function dot(p,c,color,shape='circle',size=4){if(!p)return '';const x=c.X(p[0]),y=c.Y(p[1]);if(shape==='cross')return `<path d="M${x-size},${y-size}l${size*2},${size*2}m0,${-size*2}l${-size*2},${size*2}" stroke="${color}" stroke-width="2"/>`;if(shape==='diamond')return `<path d="M${x},${y-size-1}l${size+1},${size+1}l${-size-1},${size+1}l${-size-1},${-size-1}Z" fill="${color}"/>`;return `<circle cx="${x}" cy="${y}" r="${size}" fill="white" stroke="${color}" stroke-width="1.8"/>`;}
function arrow(p,yaw,c,color,len=.5,originMark=true){if(!p)return '';const a=rad(yaw),end=[p[0]-Math.sin(a)*len,p[1]+Math.cos(a)*len],head=len*.27;const wing=t=>[end[0]+Math.sin(a+t)*head,end[1]-Math.cos(a+t)*head];return path([p,end],c,color,1.7)+path([wing(.5),end,wing(-.5)],c,color,1.7)+(originMark?dot(p,c,color,'circle',3):'');}
function legendSymbol(kind,color=colors.gt,withLine=true){
 const line=`<path d="M2 12H46" fill="none" stroke="${color}" stroke-width="2"${kind==='base'?' stroke-dasharray="5 3"':''}/>`;
 const arrowAt=(x,col,origin=false)=>`<path d="M${x} 19V4m-4 4l4-4 4 4" fill="none" stroke="${col}" stroke-width="1.8"/>${origin?`<circle cx="${x}" cy="19" r="3" fill="white" stroke="${col}" stroke-width="1.8"/>`:''}`;
 const shapes={
  base:`${withLine?line:''}<path d="M19 7l10 10m0-10L19 17" stroke="${color}" stroke-width="2.2"/>`,
  trained:`${withLine?line:''}<circle cx="24" cy="12" r="5" fill="white" stroke="${color}" stroke-width="2"/>`,
  target:`<path d="M24 5l7 7-7 7-7-7Z" fill="${color}"/>`,
  camera:arrowAt(24,color,true),
  heading:arrowAt(12,colors.base)+arrowAt(24,colors.gt)+arrowAt(36,colors.trained),
  path:line,
  future:`<path d="M2 12H46" stroke="${color}" opacity=".4" stroke-width="2" stroke-dasharray="3 3"/>`,
  radius:`<circle cx="24" cy="12" r="9" fill="none" stroke="#b9c5b0" stroke-width="1.7" stroke-dasharray="3 3"/>`,
  layout:'<path d="M12 4H36V20H12Z" fill="#f1f4ed" stroke="#dbe2d4" stroke-width="1.3"/>',
  selected:'<path d="M24 2V22" stroke="#a7b09e" stroke-width="1.7" stroke-dasharray="3 3"/>',
  gap:'<path d="M2 12H17M31 12H46" stroke="#6b7467" stroke-width="2"/>'
 };
 return `<svg viewBox="0 0 48 24" aria-hidden="true">${shapes[kind]||''}</svg>`;
}
function legendItem(kind,label,color=colors.gt,withLine=true){return `<li>${legendSymbol(kind,color,withLine)}<span>${esc(label)}</span></li>`;}
function modelKeys(withLine=true){return [['base',pair.base],['trained',pair.trained]].map(([key,m])=>legendItem(key,names[m],colors[key],withLine)).join('');}
function renderAnnotations(){
 const motion=family==='M1';
 const worldReferences=legendItem('path','Ground-truth camera path')+(motion?'':legendItem('target','Ground-truth object position'))+legendItem('camera','Current camera + heading')+legendItem('future','Remaining camera path')+legendItem('layout','Scene layout');
 const localReferences=legendItem('target',motion?'Ground-truth motion target':'Ground-truth object position')+legendItem('camera',motion?'Previous camera origin':'Current camera origin')+(motion?legendItem('heading','Heading change'):legendItem('radius','0.5 m accuracy radius'));
 $('#shared-models').innerHTML=modelKeys();
 $('#world-plot-caption').innerHTML=`<ul class="reference-legend">${worldReferences}</ul><span class="plot-note">${motion?'Integrated from a common start':'Projected with ground-truth camera poses'}</span>`;
 $('#local-plot-caption').innerHTML=`<ul class="reference-legend">${localReferences}</ul>`;
 $('#trace-legend').innerHTML=modelKeys()+legendItem('selected','Selected frame')+legendItem('gap','Unparsed output');
 $('#error-caption').textContent=motion?'Single-step horizontal translation error · lower is better':'Per-query horizontal localization error · lower is better';
}
function worldPlot(){
 const gt=seq.frames.map(f=>toInitial(f.position)),target=seq.objects.find(o=>o.marker===marker),targetP=toInitial(target.center);
 let base,trained,points=gt.concat([targetP]),footprints=[];
 for(const e of seq.entities){const [x,y]=e.center,[w,h]=e.extent;const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>toInitial([x+a*w/2,y+b*h/2]));footprints.push({points:corners,name:e.name});points.push(...corners);}
 if(family==='M1'){base=integrated(pair.base);trained=integrated(pair.trained);points.push(...base.filter(Boolean),...trained.filter(Boolean));}
 else{const list=seq.queries.filter(q=>q.type==='M2'&&q.marker===marker);base=list.map(q=>worldMeasurement(q,pair.base));trained=list.map(q=>worldMeasurement(q,pair.trained));points.push(...base.filter(Boolean),...trained.filter(Boolean));}
 const c=chart(points,.35);let s=grid(c);
 for(const f of footprints)s+=`<polygon points="${f.points.map(p=>`${c.X(p[0])},${c.Y(p[1])}`).join(' ')}" fill="#f1f4ed" stroke="#dbe2d4" stroke-width=".7"/>`;
 s+=path(gt,c,colors.gt,1,.35,'3 3')+path(gt.slice(0,frame),c,colors.gt,1.8);
 const current=seq.frames[frame-1];s+=arrow(gt[frame-1],current.yaw-seq.frames[0].yaw,c,colors.gt,c.span*.085);
 if(family==='M1'){
  s+=path(base.slice(0,frame),c,colors.base,1.8,1,'5 3')+path(trained.slice(0,frame),c,colors.trained,2);s+=dot(base[frame-1],c,colors.base,'cross')+dot(trained[frame-1],c,colors.trained,'circle');
 }else{
  const qs=seq.queries.filter(q=>q.type==='M2'&&q.marker===marker&&q.frame<=frame),bp=qs.map(q=>worldMeasurement(q,pair.base)),tp=qs.map(q=>worldMeasurement(q,pair.trained));
  s+=path(bp,c,colors.base,1.4,.6,'5 3')+path(tp,c,colors.trained,1.4,.65);s+=dot(targetP,c,colors.gt,'diamond',5);s+=dot(bp.at(-1),c,colors.base,'cross')+dot(tp.at(-1),c,colors.trained,'circle',5);
 }
 $('#world-plot').innerHTML=s+'</svg>';
 $('#world-plot-title').textContent=family==='M1'?'Accumulated camera paths':'Object estimate history · scene frame';
 $('#world-plot svg').setAttribute('aria-labelledby','world-plot-title');$('#world-plot svg').setAttribute('aria-describedby','world-plot-caption');
}
function localPlot(q){
 const records=seq.queries.filter(x=>x.type===family&&(family==='M1'||x.marker===marker));const points=[[0,0]];
 for(const r of records)for(const m of [pair.base,pair.trained]){const o=output(r,m);if(o?.valid)points.push([-o.prediction.left_m,o.prediction.forward_m]);if(o?.target)points.push([-o.target.left_m,o.target.forward_m]);}
 const c=chart(points,family==='M1'?.25:.6);let s=grid(c,'Right (m)','Forward (m)');s+=arrow([0,0],0,c,colors.gt,c.span*.06);
 const ref=output(q,pair.trained)?.target||output(q,pair.base)?.target;
 if(ref){const p=[-ref.left_m,ref.forward_m];if(family==='M2')s+=`<circle cx="${c.X(p[0])}" cy="${c.Y(p[1])}" r="${.5/c.span*250}" fill="none" stroke="#b9c5b0" stroke-dasharray="3 3"/>`;s+=dot(p,c,colors.gt,'diamond',5);if(family==='M1')s+=arrow(p,ref.yaw_deg,c,colors.gt,c.span*.1,false);}
 for(const [m,color,shape] of [[pair.base,colors.base,'cross'],[pair.trained,colors.trained,'circle']]){const r=output(q,m);if(!r?.valid)continue;const p=[-r.prediction.left_m,r.prediction.forward_m];s+=dot(p,c,color,shape,5);if(family==='M1')s+=arrow(p,r.prediction.yaw_deg,c,color,c.span*.1,false);}
 if(!q)s+='<text x="165" y="155" text-anchor="middle" class="plot-empty">No query at this frame</text>';
 $('#local-plot').innerHTML=s+'</svg>';$('#local-plot-title').textContent=family==='M1'?'Single-step motion · previous camera':'Object position · current camera';
 $('#local-plot svg').setAttribute('aria-labelledby','local-plot-title');$('#local-plot svg').setAttribute('aria-describedby','local-plot-caption');
}
function errorPlot(){
 const N=seq.frames.length,qs=seq.queries.filter(q=>q.type===family&&(family==='M1'||q.marker===marker)),errors=qs.flatMap(q=>[pair.base,pair.trained].map(m=>output(q,m)?.error)).filter(Number.isFinite),max=nice(Math.max(.5,...errors)),X=n=>42+(n-1)/(N-1)*920,Y=e=>122-e/max*94;
 let s='<svg viewBox="0 0 990 157" role="img" aria-labelledby="trace-title" aria-describedby="error-caption">';
 for(const y of [0,max/2,max])s+=`<path d="M42 ${Y(y)}H962" stroke="#e8ede3"/><text x="33" y="${Y(y)+3}" class="axis-number" text-anchor="end">${num(y,1)}</text>`;
 for(const x of [1,Math.round(N/2),N])s+=`<text x="${X(x)}" y="143" text-anchor="middle" class="axis-number">${x}</text>`;
 for(const [m,col] of [[pair.base,colors.base],[pair.trained,colors.trained]]){let d='',pen=false;for(const q of qs){const r=output(q,m);if(!r?.valid||!Number.isFinite(r.error)){pen=false;continue;}d+=`${pen?'L':'M'}${X(q.frame)},${Y(r.error)} `;pen=true;}s+=`<path d="${d}" fill="none" stroke="${col}" stroke-width="1.8"${m===pair.base?' stroke-dasharray="5 3"':''}/>`;const cur=output(query(),m);if(cur?.valid)s+=dot([frame,cur.error],{X,Y},col,m===pair.base?'cross':'circle',4);}
 s+=`<path d="M${X(frame)} 22V126" stroke="#a7b09e" stroke-dasharray="3 3"/><text x="42" y="14" class="axis-title">Error (m)</text><text x="962" y="155" text-anchor="end" class="axis-title">Observation</text></svg>`;
 $('#error-trace').innerHTML=s;$('#trace-title').textContent=family==='M1'?'Motion error through the experience':'Localization error through the experience';
}
function renderConsistency(){
 const panel=$('#cross-view');
 panel.hidden=domain!=='real'||family!=='M2';
 if(panel.hidden)return;
 const previous=seq.queries.find(q=>q.frame===frame-1&&q.type==='M2'&&q.marker===marker);
 const motion=seq.queries.find(q=>q.frame===frame&&q.type==='M1');
 const read=q=>{const r=output(q,pair.trained);return r?.valid?r.prediction:null;};
 const earlier=read(previous),step=read(motion),direct=read(query());
 panel.replaceChildren();
 if(!earlier||!Number.isFinite(step?.yaw_deg)||!direct){panel.hidden=true;return;}
 // Rotate the previous object offset into the later camera's forward/left axes.
 const f=earlier.forward_m-step.forward_m,l=earlier.left_m-step.left_m,a=rad(step.yaw_deg);
 const forward=f*Math.cos(a)+l*Math.sin(a),left=-f*Math.sin(a)+l*Math.cos(a);
 const detail=node('details');
 detail.append(node('summary','Coordinates'),node('p',`${names[pair.trained]} · Forward, left (m) · Motion-updated (${num(forward)}, ${num(left)}) · Direct (${num(direct.forward_m)}, ${num(direct.left_m)})`));
 panel.append(node('strong',`Views ${pad(frame-1)}–${pad(frame)} · Cross-view disagreement ${num(Math.hypot(forward-direct.forward_m,left-direct.left_m))} m`),detail);
}
function render(){
 renderConsistency();
 const q=query(),r=output(q,pair.trained),b=output(q,pair.base);$('#tracking-image').src=seq.frames[frame-1].image;$('#tracking-image').alt=`${seq.title}, observation ${frame}`;$('#tracking-view').textContent=pad(frame);$('#tracking-frame').value=frame;$('#tracking-count').textContent=`${pad(frame)} / ${pad(seq.frames.length)}`;
 $$('[data-family]').forEach(n=>{n.classList.toggle('active',n.dataset.family===family);n.setAttribute('aria-pressed',String(n.dataset.family===family));});$('#tracking-object').hidden=family==='M1';
 $('#tracking-question-type').textContent=q?`${family} · ${r?.stage==='absent'?'Out of view':r?.stage==='initial'?'Initial observation':`View ${pad(frame)}`}`:family;
 $('#tracking-question-text').textContent=r?.question||b?.question||(family==='M2'?'This object has not been registered yet.':'The first observation has no relative-motion query.');$('#tracking-original').disabled=!q;
 for(const [prefix,m,out] of [['base',pair.base,b],['trained',pair.trained,r]]){$(`#${prefix}-name`).textContent=names[m];$(`#${prefix}-response`).textContent=out?.response||'—';$(`#${prefix}-error`).textContent=out?.valid?`${num(out.error,3)} m${family==='M1'?` / ${num(out.yawError,2)}°`:''}`:out?'Unparsed':'—';}
 $('#tracking-scope').textContent=seq.domain==='Paper Dense100'?`${modeNames[protocol]} · ${seq.frames.length} views`:`External adaptation · 31 views · ${modeNames[protocol]}`;
 renderAnnotations();worldPlot();localPlot(q);errorPlot();
}
function renderBenchmark(){
 const images=$('#benchmark-images');images.replaceChildren();const indices=bench.images.length===2?[0,1]:[0,frame-1];
 indices.forEach((idx,j)=>{const fig=node('figure'),im=node('img');im.src=bench.images[idx];im.alt=`${bench.scene}, original benchmark input ${idx+1}`;fig.append(im,node('figcaption',`${j===0?'Reference':'Selected'} input · ${pad(idx+1)}`));images.append(fig);});
 $('#benchmark-position').textContent=`${bench.benchmark} · ${bench.scene} · ${bench.images.length} input frames`;
 $('#benchmark-prev').disabled=frame<=1;$('#benchmark-next').disabled=frame>=bench.images.length;
 $('#benchmark-question').textContent=bench.prompt;$('#benchmark-answer').textContent=`Benchmark answer: ${bench.target}`;
 for(const [p,k] of [['base','base'],['trained','syn']]){const r=bench.results[k];$(`#benchmark-${p}`).textContent=r?.response||'No recorded output';$(`#benchmark-${p}-mark`).textContent=r?Number(r.correct)?'Correct':'Incorrect':'—';}
}

const dialog=document.createElement('dialog');dialog.id='tracking-dialog';dialog.innerHTML='<div class="dialog-top"><span class="eyebrow">SOURCE RECORD</span><button class="icon-button" id="tracking-dialog-close" aria-label="Close tracking details">×</button></div><div class="tracking-dialog-content"></div>';document.body.append(dialog);
const body=dialog.querySelector('.tracking-dialog-content');dialog.querySelector('button').addEventListener('click',()=>dialog.close());
function conversationInput(q,m){
 const prefix=protocol==='independent'?[q]:seq.queries.slice(0,seq.queries.indexOf(q)+1);let last=0;
 return prefix.map(p=>{const r=output(p,m),images=seq.frames.slice(last,p.frame).map(f=>`[Image ${f.number}]`).join(' ');last=p.frame;return `USER\n${images?images+'\n':''}${r?.question||''}${p===q?'':`\n\nASSISTANT${protocol==='motion_gt'&&p.type==='M1'?' · GT motion history':''}\n${r?.historyAnswer||''}`}`;}).join('\n\n');
}
function openSource(full=false){stop();body.replaceChildren(node('h2',bench?bench.scene:seq.title));
 if(bench){body.append(node('p',bench.scope),node('h3','Original prompt'),node('pre',bench.prompt),node('h3','Recorded outputs'),node('pre',JSON.stringify(bench.results,null,2)),node('h3','Source frames'),node('pre',bench.sourceImages.join('\n')));}
 else{
  body.append(node('p',seq.selection),node('p','The model sees the causal image prefix. No QA history removes previous questions and answers, not previous images. Baselines retain the paper’s format guide. Uruqi uses the no-hint prompt.'));
  body.append(node('p','The left plot uses source scene footprints and camera poses. M2 estimates are projected with GT poses only for visualization. M1 trajectories integrate each model’s own predicted increments from the same initial pose, without later alignment or correction. Integration stops after an invalid increment. The right plot shows the native prediction in the reference frame required by the question.'));
  body.append(node('p','Spatial axes have equal scale. Bounds are fixed across frames for the selected sequence, object, model pair and history condition. The error trace includes all query frames and breaks at invalid outputs. The diamond is the ground-truth target. Terracotta dashed lines and crosses denote the base model. Green solid lines and circles denote the trained model. In M1, paths accumulate motion predictions. In M2, lines connect successive estimates of one stationary object. Gray shows the reference camera path; faint gray dashes show its remaining segment.'));
  if(seq.domain!=='Paper Dense100')body.append(node('p','ARKitScenes 42445031 was manually registered and previously explored. Official poses and aligned object centers provide metric references. There are no verified instance masks, so this sequence has no mask-verified Absent split. It is an external protocol adaptation, not an independent benchmark aggregate.'));
  const q=query();if(q&&full){for(const m of [pair.base,pair.trained]){const r=output(q,m);body.append(node('h3',names[m]),node('pre',conversationInput(q,m)),node('h3','Current recorded output'),node('pre',r?.response||'No record'),node('pre',JSON.stringify({prediction:r?.prediction,target:r?.target,error_m:r?.error,yaw_error_deg:r?.yawError,input_sha256:r?.inputHash},null,2)));}const grid=node('div',undefined,'detail-images');seq.frames.slice(0,frame).forEach(f=>{const fig=node('figure'),im=node('img');im.src=f.image;im.alt=`Input ${f.number}`;im.loading='lazy';fig.append(im,node('figcaption',`View ${f.number}`));grid.append(fig);});body.append(node('h3',`Actual image prefix · ${frame} frames`),grid);}
  body.append(node('pre',`${seq.id}\n${protocol}\n${q?.id||'No query'}`));
 }
 dialog.showModal();dialog.scrollTop=0;
}
$$('[data-domain]').forEach(b=>b.addEventListener('click',()=>{domain=b.dataset.domain;bench=null;seq=data.sequences.find(s=>domain==='paper'?s.domain==='Paper Dense100':s.domain==='Real-scene transfer');options();selectSequence(seq.id);}));
$('#tracking-sequence').addEventListener('change',e=>selectSequence(e.target.value));
$$('[data-family]').forEach(b=>b.addEventListener('click',()=>{stop();family=b.dataset.family;render();}));
$('#tracking-object').addEventListener('change',e=>{stop();marker=Number(e.target.value);render();});$('#tracking-pair').addEventListener('change',e=>{pair=seq.pairs[Number(e.target.value)];render();});$('#tracking-history').addEventListener('change',e=>{protocol=e.target.value;render();});
$('#tracking-frame').addEventListener('input',e=>{stop();frame=Number(e.target.value);render();});
$('#tracking-play').addEventListener('click',()=>{if(timer){stop();return;}if(frame===seq.frames.length)frame=1;$('#tracking-play').textContent='Ⅱ';$('#tracking-play').setAttribute('aria-label','Pause dense evaluation');timer=setInterval(()=>{if(frame>=seq.frames.length){stop();return;}frame++;render();},950);});
$('#benchmark-prev').addEventListener('click',()=>{frame=Math.max(1,frame-1);renderBenchmark();});$('#benchmark-next').addEventListener('click',()=>{frame=Math.min(bench.images.length,frame+1);renderBenchmark();});
$('#tracking-original').addEventListener('click',()=>openSource(true));$('#tracking-source').addEventListener('click',()=>openSource(false));document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
options();selectSequence(seq.id);

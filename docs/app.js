const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const data = await fetch('assets/worlds.json').then(r => { if (!r.ok) throw new Error('Experience data unavailable'); return r.json(); });
const extra = await fetch('assets/house-experiences.json').then(r=>{if(!r.ok)throw new Error('House trajectories unavailable');return r.json();});
const houseExperiences=[data.worlds[0],...extra.worlds];
const experienceSwitch=document.createElement('div');experienceSwitch.className='experience-switch';experienceSwitch.setAttribute('aria-label','Experiences in the same scene');$('.demo-top').after(experienceSwitch);
let language = 'en', world = data.worlds[0], frame = world.start, filter = 'all', followed = null;
let active = null, model = 'uruqi', scene = null, playing = false, timer = null, quizChoice = null;
const tr = (en,zh) => language === 'en' ? en : zh;
const local = a => Array.isArray(a) ? a[language === 'en' ? 0 : 1] : a;
const pad = n => String(n).padStart(2,'0');
const el = (tag,text,cls) => { const n=document.createElement(tag); if(text!==undefined)n.textContent=text; if(cls)n.className=cls; return n; };
const modelNames = {uruqi:'Uruqi Syn–8B',base:'InternVL3–8B',qwen:'Qwen3.8–27B'};
const choices = [['A','right','右','→'],['B','front','前','↑'],['C','back-right','右后','↘'],['D','back','后','↓'],['E','left','左','←'],['F','back-left','左后','↙'],['G','front-right','右前','↗'],['H','front-left','左前','↖']];
const filtered = () => world.questions.filter(q => (filter==='all'||q.type===filter) && (!followed||q.objects.includes(followed)));
const question = () => world.questions.find(q=>q.id===active);
const isQuiz = q => world.id==='house' && q===world.questions.at(-1);
const questionTitle=q=>q.short?local(q.short):q.question;
function renderExperiences(){
  experienceSwitch.hidden=world.scene!=='house_single_floor';experienceSwitch.replaceChildren();
  if(experienceSwitch.hidden)return;
  experienceSwitch.append(el('span','Same scene'));
  const all=houseExperiences.flatMap(w=>w.frames.map(f=>f.position));
  const minX=Math.min(...all.map(p=>p[0])),minY=Math.min(...all.map(p=>p[1])),span=Math.max(...all.map(p=>p[0]))-minX;
  houseExperiences.forEach(w=>{const b=el('button');b.dataset.experience=w.id;b.classList.toggle('active',w.id===world.id);b.setAttribute('aria-pressed',String(w.id===world.id));
    const points=w.frames.map(f=>[5+(f.position[0]-minX)/span*32,23-(f.position[1]-minY)/span*32]);
    const turning=w.id==='house-turn';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 43 27');svg.setAttribute('aria-hidden','true');
    svg.innerHTML=turning?'<circle cx="21" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M17 3l5 2-2 5" fill="none" stroke="currentColor" stroke-width="1.3"/>':`<polyline points="${points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="${points[0][0]}" cy="${points[0][1]}" r="2" fill="currentColor"/>`;
    const label=el('div',w.variantLabel||'Explore');label.append(el('span',`${w.frames.length} views · ${w.questions.length} QA`));b.append(svg,label);b.addEventListener('click',()=>switchWorld(w));experienceSwitch.append(b);
  });
}

function stop(){playing=false;clearInterval(timer);timer=null;$('#play-icon').textContent='▶';$('#play').setAttribute('aria-label',tr('Play the experience','播放这段经历'));}
function play(){if(frame===world.frames.length)setFrame(1);playing=true;$('#play-icon').textContent='Ⅱ';$('#play').setAttribute('aria-label',tr('Pause the experience','暂停播放'));timer=setInterval(()=>{if(frame>=world.frames.length){stop();return;}setFrame(frame+1);},1100);}
function setFrame(n, explicit){
  frame=Math.max(1,Math.min(world.frames.length,Number(n)));
  const f=world.frames[frame-1];
  $('#observation').src=f.image;$('#observation').alt=tr(`${world.name[0]}, observation ${frame}`,`${world.name[1]}，第 ${frame} 帧`);
  $('#image-number').textContent=pad(frame);$('#frame-count').textContent=`${pad(frame)} / ${pad(world.frames.length)}`;
  $('#timeline').max=world.frames.length;$('#timeline').value=frame;
  $('#timeline').style.setProperty('--progress',`${(frame-1)/(world.frames.length-1)*100}%`);
  $('#timeline').setAttribute('aria-valuetext',tr(`Observation ${frame} of ${world.frames.length}`,`第 ${frame} 帧，共 ${world.frames.length} 帧`));
  active=explicit||filtered().findLast(q=>q.frame===frame)?.id||null;
  scene?.setFrame(frame);renderQuestion();markActive();
}
function selectQuestion(q){stop();setFrame(q.frame,q.id);}
function markActive(){
  $$('.question-card').forEach(b=>{const on=b.dataset.id===active;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  const item=$('.question-card.active'),rail=$('#question-trail');
  if(item&&(item.offsetLeft<rail.scrollLeft||item.offsetLeft+item.offsetWidth>rail.scrollLeft+rail.clientWidth))rail.scrollTo({left:item.offsetLeft-rail.offsetLeft-12,behavior:'smooth'});
}
function renderTrail(){
  const list=filtered();$('#question-trail').replaceChildren();
  list.forEach(q=>{const b=el('button',undefined,'question-card');b.dataset.id=q.id;
    const meta=el('span',undefined,'q-number');meta.append(el('span',`${q.type} · ${pad(q.frame)}`),el('span',pad(world.questions.indexOf(q)+1)));
    b.append(meta,el('span',questionTitle(q),'q-title'));b.addEventListener('click',()=>selectQuestion(q));$('#question-trail').append(b);
  });
  $('#question-count').textContent=tr(`${list.length} questions`,`${list.length} 条问答`);
  $$('[data-filter]').forEach(b=>{const on=b.dataset.filter===filter;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));b.disabled=b.dataset.filter!=='all'&&!world.questions.some(q=>q.type===b.dataset.filter);});
  markActive();
}
function renderObjects(){
  $('#object-pills').replaceChildren();
  world.objects.forEach(o=>{const b=el('button');b.dataset.object=o.id;b.classList.toggle('active',followed===o.id);b.setAttribute('aria-pressed',String(followed===o.id));b.setAttribute('aria-label',tr(`Follow ${o.name[0]}`,`跟踪${o.name[1]}`));b.append(el('b',o.marker===null?'○':o.marker),el('span',local(o.name)));b.addEventListener('click',()=>follow(o.id));$('#object-pills').append(b);});
  if(followed){const clear=el('button','×','clear-follow');clear.setAttribute('aria-label',tr('Show all objects','显示所有物体'));clear.addEventListener('click',()=>follow(null));$('#object-pills').append(clear);}
  $('#visibility-track').replaceChildren();
  if(followed)world.frames.forEach(f=>{const i=el('i');i.classList.toggle('seen',f.visible.includes(followed));$('#visibility-track').append(i);});
}
function follow(id){
  stop();followed=id===followed?null:id;filter='all';renderObjects();renderTrail();
  const list=filtered();const q=list.findLast(q=>q.frame<=frame)||list[0];
  if(q)selectQuestion(q);else{active=null;renderQuestion();}
}
function renderQuestion(){
  const q=question(),evaluation=world.kind==='evaluation';
  $('#model-select').hidden=!evaluation;$('#model-select').value=model;
  $('#answer-label').textContent=evaluation?tr('Recorded output','实测输出'):tr('Training target','训练答案');
  $('#original-open').disabled=!q;$('#qa-error').textContent='';$('#qa-error').classList.remove('poor');$('#visibility-status').textContent='';
  $('#quiz-choices').hidden=true;$('#qa-answer').hidden=false;
  scene?.setImagined(false);scene?.setPrediction(null);scene?.setFocus(followed?[followed]:q?.objects||[]);
  $('.answer-toolbar').hidden = !q;
  $('.qa-bottom').hidden = !q;
  $('#qa-answer').hidden = !q;
  $('#qa-title').hidden = !q;
  if (!q) {
    $('#qa-type').textContent = tr(
      `Observation · ${pad(frame)} / ${pad(world.frames.length)}`,
      `观察 · ${pad(frame)} / ${pad(world.frames.length)}`
    );
    $('#visibility-status').textContent = world.questions.some(item => item.frame === frame)
      ? tr('No matching question', '当前筛选下无匹配问题') : '';
    $('#qa-title').textContent = '';
    $('#qa-answer').textContent = '';
    return;
  }
  $('#qa-type').textContent=`${q.type} · ${tr('VIEW','第')} ${pad(q.frame)}${tr('',' 帧')}`;
  $('#qa-title').textContent=questionTitle(q);$('#qa-title').classList.toggle('verbatim',!q.short);
  const visible=world.frames[q.frame-1].visible;
  if(q.type==='M2'&&q.objects.length)$('#visibility-status').textContent=q.objects.every(id=>visible.includes(id))?tr('In view','视野内'):tr('Out of view','视野外');
  if(evaluation){
    const o=q.outputs[model];$('#qa-answer').textContent=o?.response||tr('No recorded output','无输出记录');
    if(o?.parsed){$('#qa-error').textContent=`${o.error_m.toFixed(3)} m${q.type==='M1'&&o.yaw_error_deg!==null?` · ${o.yaw_error_deg.toFixed(2)}°`:''} ${tr('error','误差')}`;$('#qa-error').classList.toggle('poor',o.error_m>.5);}
    else if(o)$('#qa-error').textContent=tr('Unparsed response','未解析出数值');
    if(q.type==='M2'&&q.frame===frame&&o?.parsed)scene?.setPrediction({prediction:o.prediction,objectId:q.objects[0],name:modelNames[model],error:o.error_m});
  }else{
    $('#qa-answer').textContent=q.answer;
    if(isQuiz(q)){
      $('#quiz-choices').hidden=false;$('#quiz-choices').replaceChildren();$('#qa-answer').hidden=!quizChoice;
      choices.forEach(([letter,en,zh,arrow])=>{const b=el('button');b.dataset.choice=letter;b.setAttribute('aria-label',`${letter}. ${tr(en,zh)}`);b.append(el('span',arrow),document.createTextNode(`${letter} · ${tr(en,zh)}`));b.classList.toggle('correct',!!quizChoice&&letter==='E');b.classList.toggle('wrong',quizChoice===letter&&letter!=='E');b.addEventListener('click',()=>{quizChoice=letter;renderQuestion();});$('#quiz-choices').append(b);});
      if(quizChoice){$('#qa-error').textContent=tr('Chair → cabinet · imagined view','椅子 → 吊柜 · 想象视角');scene?.setImagined(true);}
    }
  }
}
function renderGallery(){
  $('#world-grid').replaceChildren();
  data.worlds.forEach((w,i)=>{const b=el('button',undefined,'world-card');b.dataset.world=w.id;b.classList.toggle('active',w.id===(world.galleryId||world.id));b.setAttribute('aria-label',tr(`Explore ${w.name[0]}`,`探索${w.name[1]}`));
    const imageBox=el('div',undefined,'world-card-image'),im=el('img');im.src=w.thumbnail;im.alt=local(w.name);im.loading='lazy';im.width=850;im.height=650;imageBox.append(im,el('span','↗','card-go'));
    const title=el('div',undefined,'world-card-caption');title.append(el('h3',local(w.name)),el('span',pad(i+1)));
    const meta=el('div',undefined,'card-meta');meta.append(el('span',tr(`${w.frames.length} views · ${w.questions.length} questions`,`${w.frames.length} 帧 · ${w.questions.length} 条问答`)),el('span',w.kind==='training'?tr('Training','训练实例'):tr('Model replay','模型实测')));
    b.append(imageBox,title,meta);b.addEventListener('click',()=>{switchWorld(w);$('#experience').scrollIntoView({behavior:'smooth'});});$('#world-grid').append(b);
  });
}
function switchWorld(w){
  stop();world=w;filter='all';followed=null;quizChoice=null;active=null;
  $('#world-title').textContent=local(w.name);$('#world-index').textContent=pad(data.worlds.findIndex(p=>p.id===(w.galleryId||w.id))+1);
  $('#mode-badge').textContent=w.kind==='training'?tr('Training example','训练实例'):tr('Model replay','模型实测');$('#mode-badge').classList.toggle('evaluation',w.kind==='evaluation');
  $('#try-question').hidden=w.id!=='house';scene?.setWorld(w);scene?.setLanguage(language);
  renderExperiences();renderObjects();renderTrail();renderGallery();
  const initial=w.questions.find(q=>q.frame===w.start&&q.type==='M2'&&q.objects.includes(w.focus));setFrame(w.start,initial?.id);
  // Preload the immediately following observations only. Everything remains local to this site.
  w.frames.slice(w.start,w.start+3).forEach(f=>{const im=new Image();im.src=f.image;});
}

$('#play').addEventListener('click',()=>playing?stop():play());
$('#timeline').addEventListener('input',e=>{stop();setFrame(e.target.value);});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
$$('[data-filter]').forEach(b=>b.addEventListener('click',()=>{stop();filter=b.dataset.filter;if(filter==='M1')followed=null;renderObjects();renderTrail();const q=filtered().findLast(q=>q.frame<=frame)||filtered()[0];if(q)selectQuestion(q);else{active=null;renderQuestion();}}));
$('#model-select').addEventListener('change',e=>{model=e.target.value;renderQuestion();});
$('#try-question').addEventListener('click',()=>{followed=null;filter='M3';renderObjects();renderTrail();selectQuestion(world.questions.at(-1));scene?.reset();});
$('#reset-view').addEventListener('click',()=>scene?.reset());
$('#expand-view').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('.demo-shell').requestFullscreen();}catch{$('#experience').scrollIntoView({behavior:'smooth'});}});

const dialog=$('#detail-dialog'),content=$('#dialog-content');
function openDetails(label,title){stop();$('#dialog-label').textContent=label;content.replaceChildren(el('h2',title));if(!dialog.open)dialog.showModal();dialog.scrollTop=0;}
function addText(title,text){content.append(el('h3',title),el('pre',text));}
function addImages(frames){const grid=el('div',undefined,'detail-images');frames.forEach(n=>{const f=world.frames[n-1],figure=el('figure'),im=el('img');im.src=f.image;im.alt=tr(`Observation ${n}`,`第 ${n} 帧`);im.loading='lazy';figure.append(im,el('figcaption',`${tr('View','帧')} ${pad(n)}`));grid.append(figure);});content.append(grid);}
function sourceDetails(){
  const q=question();if(!q)return;const evalMode=world.kind==='evaluation',o=q.outputs?.[model];
  openDetails(tr('ORIGINAL RECORD','原始记录'),questionTitle(q));
  content.append(el('p',evalMode?tr(`${modelNames[model]} · No QA history. All images from 1 to ${q.frame} were retained.`,`${modelNames[model]} · 无问答历史。保留第 1 至 ${q.frame} 帧全部图像。`):tr(`Frozen v16 training record · images 1–${q.frame}, with earlier dialogue.`,`冻结 v16 训练记录 · 第 1 至 ${q.frame} 帧，以及此前的对话。`)));
  addText(tr('Question · verbatim','原始问题'),evalMode&&model!=='uruqi'?q.baselineQuestion:q.question);
  addText(evalMode?`${modelNames[model]} · ${tr('verbatim output','原始输出')}`:tr('Frozen training answer','冻结训练答案'),evalMode?o?.response||tr('Unavailable','无记录'):q.answer);
  if(evalMode&&o){addText(tr('Reference coordinates','参考真值'),JSON.stringify(o.target,null,2));addText(tr('Parsed prediction and error','解析出的预测与误差'),JSON.stringify({prediction:o.prediction,error_m:o.error_m,yaw_error_deg:o.yaw_error_deg,parsed:o.parsed,visibility:o.stage},null,2));}
  content.append(el('h3',tr('Observed image prefix','已观察的完整图像前缀')));addImages(Array.from({length:q.frame},(_,i)=>i+1));
  if(!evalMode){const history=world.questions.slice(0,world.questions.indexOf(q));if(history.length){addText(tr('Earlier questions and answers','此前问答'),history.map((p,i)=>`${i+1}. [Image ${p.frame}]\n${p.question}\n${p.answer}`).join('\n\n'));}const link=el('a',tr('Download the frozen conversation ↓','下载冻结的完整对话 ↓'),'source-link');link.href=world.transcript||'assets/training-transcript.json';link.download='training-transcript.json';content.append(link);}
  content.append(el('p',`${world.scene}\n${world.record}\n${q.id}${q.input_sha256&&model==='uruqi'?`\nInput SHA256: ${q.input_sha256}`:''}`,'source-meta'));
}
$('#original-open').addEventListener('click',sourceDetails);
$('#enlarge-observation').addEventListener('click',()=>{openDetails(local(world.name),tr(`Observation ${pad(frame)}`,`第 ${pad(frame)} 帧`));const im=el('img',undefined,'detail-single');im.src=world.frames[frame-1].image;im.alt=$('#observation').alt;content.append(im);});
$('#about-demo').addEventListener('click',()=>{
  openDetails(tr('ABOUT THIS EXPERIENCE','关于这段经历'),local(world.name));
  content.append(el('p',tr('Drag the scene to orbit. Select an object to trace its questions, or move through the observations.','拖动场景旋转视角。点击物体追踪它的问题，或沿着时间线观察。')));
  content.append(el('p',tr('The 3D view is a simplified layout from source bounding boxes and camera poses. It is reference geometry, not a model reconstruction. All images are original observations, resized for the web.','3D 视图使用原始包围盒与相机位姿展示简化布局，是参考几何，不是模型重建。图像来自原始观察，仅为网页压缩尺寸。')));
  content.append(el('p',world.kind==='training'?(world.id!=='house'?`Frozen v16 training trajectory · ${world.frames.length} observations and ${world.questions.length} original questions. The answers are supervision, not model predictions.`:tr('This is the paper’s main training example. Its 17 answers are frozen supervision. The final question links a painting seen in views 11–18 with a cabinet seen in views 23–26. They never share a single image.','这是论文主图中的训练实例。17 条答案来自冻结监督。最后的问题联系了第 11–18 帧中的画作与第 23–26 帧中的吊柜，它们从未同时出现在一帧里。')):tr('These are recorded Dense100 predictions, not live inference. Each model receives the full image prefix without previous QA. Baselines receive the original answer-format hint. Uruqi uses the paper’s no-hint question. The original prompt is available for each model.','这是 Dense100 的已记录预测，不是实时推理。每个模型输入完整图像前缀，不包含此前问答。基座模型保留原始格式提示，Uruqi 使用论文中的无格式提示问题。每个模型的原始问题均可查看。')));
  if(world.kind==='evaluation')content.append(el('p',tr('A terracotta dot shows the selected M2 prediction in the reference scene. Ground-truth camera pose is used only to visualize its horizontal coordinates, with no pose-assisted correction. These five examples were selected for qualitative illustration. Their full trajectories and all questions are retained, including errors.','赭色点显示当前 M2 预测。真值相机位姿仅用于把水平坐标显示在参考场景中，没有进行位姿辅助修正。这五个案例用于定性展示，保留完整轨迹及全部问题，包括失败预测。')));
  content.append(el('p',`${world.scene}\n${world.record}`,'source-meta'));
});
$('#protocol-open').addEventListener('click',()=>{
  openDetails('DENSE100',tr('Measure along the experience.','沿着经历，测量空间能力。'));
  content.append(el('p',tr('100 held-out trajectories, 2,312 frames and 231 registered objects. Results below are corpus-wide aggregates, separate from the six demo experiences.','100 条 held-out 轨迹，2,312 帧，231 个注册物体。页面指标是全量汇总，与展示的六个案例分开。')));
  addText(tr('M2 · object localization','M2 · 物体定位'),'Acc@0.5 m = queries with parsed horizontal Euclidean error ≤ 0.5 m / all 4,207 object queries.\nInternVL3–8B: 1.00%\nUruqi Syn–8B: 49.56%\nNo QA history. All preceding images are retained. Unparsed outputs count as incorrect.');
  addText(tr('M1 · self-motion','M1 · 自身运动'),'Uruqi Syn–8B · No QA history\nTranslation: mean horizontal displacement error = 0.154 m\nHeading: mean wrapped yaw error = 2.36°\nComputed over valid parsed motion outputs.');
  content.append(el('p',tr('Uruqi is evaluated without the additional format hint. Baseline models keep the paper’s format instruction. No QA history removes earlier questions and answers, not earlier images. Source poses and object coordinates are scoring references, not input to the language model.','Uruqi 不使用额外格式提示，基座模型保留论文中的格式指令。无问答历史仅移除之前的问答，保留历史图像。位姿与物体坐标用于评分，不输入语言模型。')));
  const a=el('a',tr('Read the paper ↗','阅读论文 ↗'),'source-link');a.href='assets/uruqi-paper.pdf';a.target='_blank';a.rel='noopener';content.append(a);
});
$('#dialog-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
$('#language').addEventListener('click',()=>{language=language==='en'?'zh':'en';document.documentElement.lang=language==='en'?'en':'zh-CN';$$('[data-en][data-zh]').forEach(n=>n.textContent=n.dataset[language]);$('#language').textContent=language==='en'?'中文':'EN';$('#language').setAttribute('aria-label',tr('Switch to Chinese','切换为英文'));$('#world-title').textContent=local(world.name);$('#mode-badge').textContent=world.kind==='training'?tr('Training example','训练实例'):tr('Model replay','模型实测');scene?.setLanguage(language);renderObjects();renderTrail();renderGallery();renderQuestion();});

switchWorld(world);
try{
  const {createScene}=await import('./scene.js');scene=createScene($('#space-canvas'),$('#object-labels'),follow);scene.setWorld(world);scene.setLanguage(language);scene.setFrame(frame);renderQuestion();$('#scene-loading').hidden=true;
}catch(error){
  console.warn('3D view unavailable. Original observation remains available.',error);
  $('#scene-loading').textContent=tr('3D is unavailable on this device. Explore the original observations.','当前设备暂不支持 3D，可查看原始图像与问答。');
}

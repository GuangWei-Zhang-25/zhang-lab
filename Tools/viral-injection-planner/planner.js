'use strict';
(async function () {
  const $ = id => document.getElementById(id);
  async function unpack(encoded){
    const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
  }
  const atlas=window.INJECTION_ATLAS;
  const [buffer,rows]=await Promise.all([
    unpack(atlas.labels).then(response=>response.arrayBuffer()),
    unpack(window.INJECTION_CATALOG_GZIP).then(response=>response.json())
  ]);
  const geo=Geometry.makeAtlas(atlas,new Uint16Array(buffer));
  const regions = new Map(atlas.regions.map(r => [r[0],r]));
  const byId = new Map(rows.map(r => [r.id,r]));
  const region = id => regions.get(id);
  const ancestors = id => {
    const path=[];
    for(let r=region(id);r;r=region(r[4])) path.push(r[0]);
    return path;
  };
  const display = n => (Math.abs(n)<.005 ? 0 : n).toFixed(2);
  const signed = n => (n>=.005 ? '+' : '')+display(n);
  const mm = n => display(n)+' mm';
  const tuple=(point,format)=>[point.ap,point.ml,point.dv].map(format).join(' / ');
  function coordinates(t){
    return {entry:Geometry.coordinateFrames(t.entry),target:Geometry.coordinateFrames(t.target)};
  }
  function renderCoordinates(t){
    const frames=t?coordinates(t):null;
    for(const end of ['entry','target']){
      $('qiu-'+end).textContent=frames?tuple(frames[end].qiu2018_bregma_mm,signed):'—';
      $('flat-'+end).textContent=frames?tuple(frames[end].allen_flat_skull_bregma_mm,signed):'—';
      $('ccf-'+end).textContent=frames?tuple(frames[end].allen_ccfv3_original_um,Math.round):'—';
    }
  }
  const regionText = id => region(id) ? region(id)[1]+' · '+region(id)[2] : 'Outside atlas';
  const canvas = $('section'), ctx = canvas.getContext('2d');
  const plot={left:46,right:758,top:20,bottom:457,minML:-5.9,maxML:5.9,minDV:-.8,maxDV:6.44};
  const xScale=()=>(plot.right-plot.left)/(plot.maxML-plot.minML);
  const px = ml => plot.left+(ml-plot.minML)*xScale();
  const imageCanvas = document.createElement('canvas');
  const colors = atlas.ids.map(id=>{
    const color=region(id)?.[3]||'000000';
    return [0,2,4].map((i,k)=>Math.round(parseInt(color.slice(i,i+2),16)*.64+[53,78,82][k]*.36));
  });
  const initialReference=byId.get(178486024);
  const defaultPoint=Geometry.toStereo(initialReference.ccf);
  let spec={mode:'target',...defaultPoint,...Geometry.tiltFields(0,Math.sign(defaultPoint.ml)||1)};
  const tiltText=plan=>{
    const degrees=Geometry.relativeTilt(plan);
    return degrees===0?'0° vertical':(degrees>0?'+'+degrees:'−'+Math.abs(degrees))+'° '+(degrees>0?'outward':'inward');
  };
  function atML(ml){
    return Geometry.tiltFields(Geometry.relativeTilt(spec),Math.sign(ml)||Geometry.hemisphere(spec));
  }
  let sourceId=initialReference.id, selectedId=initialReference.id, highlighted=initialReference.primary, cachedSlice='', track=null;
  let saved=[], activeSaved=null, storageProblem=false;
  const storageKey='zhanglab.viral-injection-planner.v1';
  let customName=false;
  $('name').addEventListener('input',()=>{customName=Boolean($('name').value.trim());});
  function controls() {
    $('ap').value=display(spec.ap); $('slice').value=spec.ap;
    $('ml').value=display(spec.ml); $('dv').value=display(spec.mode==='entry'?spec.travel:spec.dv);
    $('mlLabel').textContent=spec.mode==='entry'?'Entry ML':'Target ML';
    $('dvLabel').textContent=spec.mode==='entry'?'Needle depth':'Target DV';
    $('dv').min=spec.mode==='entry'?0:-2;
    for(const b of $('hemispheres').children)b.setAttribute('aria-pressed',Number(b.dataset.hemi)===Geometry.hemisphere(spec));
    for(const b of $('angles').children)b.setAttribute('aria-pressed',Number(b.dataset.angle)===Geometry.relativeTilt(spec));
    $('tilt-direction').textContent=tiltText(spec)+(spec.angle?' · tip toward animal’s '+(spec.side===1?'right':'left'):'');
    for(const b of $('modes').children)b.setAttribute('aria-pressed',b.dataset.mode===spec.mode);
  }
  function sliceImage(ap,highlight,width,height,bounds) {
    const bg=document.createElement('canvas'); bg.width=width; bg.height=height;
    const g=bg.getContext('2d'), im=g.createImageData(width,height);
    const lit=highlight ? new Set(atlas.ids.filter(id=>ancestors(id).includes(highlight))) : null;
    const ids=new Uint16Array(width*height);
    for(let y=0;y<height;y++){
      const dv=bounds.minDV+(y+.5)/height*(bounds.maxDV-bounds.minDV);
      for(let x=0;x<width;x++){
        const ml=bounds.minML+(x+.5)/width*(bounds.maxML-bounds.minML);
        const index=y*width+x, label=geo.label(ap,ml,dv), off=index*4;
        ids[index]=label;
        const edge=label && ((x&&ids[index-1]!==label)||(y&&ids[index-width]!==label));
        const rgb=label?colors[label]:[16,44,49];
        const active=label&&lit?.has(atlas.ids[label]);
        const dim=edge ? .80 : 1;
        for(let k=0;k<3;k++)im.data[off+k]=(active?[245,180,77][k]:rgb[k])*dim;
        im.data[off+3]=255;
      }
    }
    g.putImageData(im,0,0);return bg;
  }
  function draw() {
    // Expand the DV range when an extreme posterior/ventral site needs extra space.
    plot.minDV=Math.min(-.8,(track?.entry.dv??0)-.25);
    plot.maxDV=Math.max(6.44,(track?.target.dv??0)+.3);
    const mlSpan=(plot.maxDV-plot.minDV)*(plot.right-plot.left)/(plot.bottom-plot.top);
    plot.minML=-mlSpan/2;plot.maxML=mlSpan/2;
    const key=[spec.ap,highlighted,plot.minDV,plot.maxDV].join(',');
    if(key!==cachedSlice){
      const bg=sliceImage(spec.ap,highlighted,525,326,plot);
      imageCanvas.width=bg.width;imageCanvas.height=bg.height;
      imageCanvas.getContext('2d').drawImage(bg,0,0);cachedSlice=key;
    }
    ctx.fillStyle='#102c31';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(imageCanvas,plot.left,plot.top,plot.right-plot.left,plot.bottom-plot.top);
    ctx.font='13px system-ui';ctx.fillStyle='#b2c8c7';ctx.textAlign='center';
    for(let x=-5;x<=5;x++) {
      ctx.fillText(x>0?'+'+x:String(x),px(x),475);
      line(px(x),plot.bottom,px(x),plot.bottom+4,'#71918e',1);
    }
    for(let y=Math.ceil(plot.minDV);y<=plot.maxDV;y++) {
      const yp=screenY(y);
      ctx.fillText(String(y),30,yp+4);line(38,yp,43,yp,'#71918e',1);
    }
    ctx.save();ctx.translate(14,canvas.height*.53);ctx.rotate(-Math.PI/2);ctx.fillText('DV (mm)',0,0);ctx.restore();
    ctx.textAlign='left';ctx.fillText('L',51,28);ctx.textAlign='right';ctx.fillText('R',751,28);
    ctx.textAlign='center';ctx.fillText('ML (mm)',(plot.left+plot.right)/2,497);
    ctx.setLineDash([3,6]);line(px(0),plot.top,px(0),plot.bottom,'rgba(230,244,237,.36)',1);ctx.setLineDash([]);
    if(!track) return;
    const a=track.entry,b=track.target, ax=px(a.ml),ay=screenY(a.dv),bx=px(b.ml),by=screenY(b.dv);
    line(ax,ay,bx,by,'rgba(15,40,44,.9)',5);
    line(ax,ay,bx,by,'#fff1c7',2.4);
    dot(ax,ay,'#34c0af');dot(bx,by,'#ffa830');
    markerLabel(ax,ay,'Entry',-12);markerLabel(bx,by,region(track.structure)[1],17);
  }
  const screenY = dv => plot.top+(dv-plot.minDV)/(plot.maxDV-plot.minDV)*(plot.bottom-plot.top);
  function line(x,y,u,v,color,width){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
  function dot(x,y,fill){ctx.beginPath();ctx.arc(x,y,6.3,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#102c31';ctx.lineWidth=2;ctx.stroke();}
  function markerLabel(x,y,text,dy){
    ctx.font='600 13px system-ui';const w=ctx.measureText(text).width+12;
    const left=Math.min(765-w,Math.max(44,x+10)),top=Math.max(1,Math.min(439,y+dy-9));
    ctx.fillStyle='rgba(13,37,39,.9)';ctx.fillRect(left,top,w,21);
    ctx.fillStyle='#f3f7f2';ctx.textAlign='left';ctx.fillText(text,left+6,top+15);
  }
  function refresh(sync=true,message=''){
    track=geo.trajectory(spec);
    syncReferences();
    renderCoordinates(track);
    if(track&&!activeSaved&&!customName)$('name').value=region(track.structure)[1]+' · '+(Geometry.hemisphere(spec)>0?'right':'left');
    highlighted=track?.structure??0;
    if(sync)controls();
    $('slice-label').textContent='AP '+signed(spec.ap)+' mm · Qiu 2018 · posterior view';
    $('out-ap').textContent=track?signed(track.entry.ap)+' mm':'—';
    $('out-ml').textContent=track?signed(track.entry.ml)+' mm':'—';
    $('out-travel').textContent=track?mm(track.travel):'—';
    $('out-vertical').textContent=track?mm(track.vertical):'—';
    $('target-label').textContent=track?regionText(track.structure)+' · Target AP '+signed(track.target.ap)+' / ML '+signed(track.target.ml)+' / DV '+signed(track.target.dv)+' mm':'Target outside annotated tissue';
    $('plan-note').textContent=message || (!track?'No valid entry-to-target path. Adjust the plane, position or depth.':track.gap?'The path crosses an unlabelled interval. Review the section before using the estimate.':sourceId?'Started from Allen experiment '+sourceId+'.':'Entry uses the atlas brain surface as a skull-surface estimate.');
    $('plan-note').classList.toggle('invalid',!track||Boolean(track?.gap));
    $('save').disabled=$('snapshot').disabled=!track; draw();
  }
  function setPoint(p,id=null){
    spec={mode:'target',ap:p.ap,ml:p.ml,dv:p.dv,...atML(p.ml)};
    sourceId=id;refresh();
  }
  function anchor(mode){
    if(mode===spec.mode)return;
    if(!track){refresh(true,'Place a target in tissue before changing the fixed point.');return;}
    const orientation=Geometry.tiltFields(Geometry.relativeTilt(spec),Geometry.hemisphere(spec));
    spec=mode==='entry'?{mode,ap:spec.ap,ml:track.entry.ml,travel:track.travel,...orientation,
      surfaceRay:{ml:track.target.ml,dv:track.target.dv,tilt:spec.angle*spec.side}}:
      {mode,...track.target,...orientation};
    refresh();
  }
  for(const b of $('angles').children)b.onclick=()=>{Object.assign(spec,Geometry.tiltFields(Number(b.dataset.angle),Geometry.hemisphere(spec)));refresh();};
  for(const b of $('modes').children)b.onclick=()=>anchor(b.dataset.mode);
  for(const button of $('hemispheres').children)button.onclick=()=>{
    if(Number(button.dataset.hemi)===Geometry.hemisphere(spec))return;
    spec=Geometry.mirror(spec);
    // The opposite surface can differ near folds. Keep fixed entry ML and depth.
    if(spec.surfaceRay&&!geo.trajectory(spec))delete spec.surfaceRay;
    refresh();
  };
  $('slice').oninput=()=>{delete spec.surfaceRay;spec.ap=Number($('slice').value);refresh();};
  for(const id of ['ap','ml','dv']) $(id).onchange=()=>{
    const el=$(id),n=el.valueAsNumber;
    if(!Number.isFinite(n)||el.validity.rangeUnderflow||el.validity.rangeOverflow){refresh(true,'Enter a value within the coordinate range.');return;}
    if(id==='ap'||id==='ml')delete spec.surfaceRay;
    if(id==='ml')Object.assign(spec,atML(n));
    spec[id==='dv'&&spec.mode==='entry'?'travel':id]=n;refresh();
  };
  let dragging=null;
  function plotPoint(e) {
    const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*canvas.width/rect.width,y=(e.clientY-rect.top)*canvas.height/rect.height;
    return {x,y,ml:plot.minML+(x-plot.left)/xScale(),dv:plot.minDV+(y-plot.top)/(plot.bottom-plot.top)*(plot.maxDV-plot.minDV)};
  }
  function movePoint(e){
    const p=plotPoint(e);
    if(dragging.mode==='entry'){
      const proposal={mode:'entry',ap:spec.ap,ml:p.ml,travel:dragging.travel,...atML(p.ml)};
      if(geo.trajectory(proposal)){spec=proposal;refresh();}
    } else if(geo.label(spec.ap,p.ml,p.dv)){setPoint({ap:spec.ap,ml:p.ml,dv:p.dv},sourceId);}
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    const p=plotPoint(e),atEntry=track&&Math.hypot(p.x-px(track.entry.ml),p.y-screenY(track.entry.dv))<12;
    if(!atEntry&&!geo.label(spec.ap,p.ml,p.dv))return;
    dragging={mode:atEntry?'entry':'target',travel:track?.travel};canvas.setPointerCapture(e.pointerId);
    if(!atEntry)movePoint(e);
  };
  canvas.onpointermove=e=>{if(dragging)movePoint(e);};
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{dragging=null;};
  const choices=atlas.regions.filter(r=>r[5]).sort((a,b)=>a[2].localeCompare(b[2]));
  $('structure').addEventListener('focus',()=>{
    const options=document.createDocumentFragment();
    for(const r of choices){const opt=document.createElement('option');opt.value=r[1]+' · '+r[2];options.append(opt);}
    $('structures').append(options);
  },{once:true});
  function locate(){
    const term=$('structure').value.trim().toLowerCase();if(!term)return;
    const r=choices.find(r=>[r[1],r[2],r[1]+' · '+r[2]].some(x=>x.toLowerCase()===term));
    if(!r){refresh(true,'Choose a matching structure from the atlas list.');return;}
    const point=Geometry.toStereo(r[5]);
    point.ml=Math.abs(point.ml)*Geometry.hemisphere(spec);
    activeSaved=null;customName=false;lastTargetKey=null;$('name').value=r[1]+' plan';$('notes').value='';setPoint(point);renderSaved();
    refresh(true,'Located a representative labelled voxel in '+r[2]+'.');
  }
  $('locate').onclick=locate;$('structure').onkeydown=e=>{if(e.key==='Enter')locate();};
  const eligible = r=>region(r.primary)?.[1]?.toLowerCase()!=='retina';
  const ancestorPaths=new Map(atlas.regions.map(r=>[r[0],ancestors(r[0])]));
  const searchText=new Map(atlas.regions.map(r=>[r[0],(r[1]+' '+r[2]).toLowerCase()]));
  const coverage=new Map();
  for(const r of rows) {
    for(const id of new Set([r.primary,...r.sites]))coverage.set(id,(coverage.get(id)??0)+1);
  }
  for(const [id,n] of [...coverage].sort(([a],[b])=>region(a)[1].localeCompare(region(b)[1]))) {
    const opt=document.createElement('option');opt.value=id;opt.textContent=regionText(id)+' ('+n+')';$('structure-filter').append(opt);
  }
  const pageSize=50;
  let filtered=[],page=0,referenceView='photo',referenceMode='follow';
  let lastTargetKey=null,preferredReference=initialReference.id,shownReference='';
  const directSites=new Map(),childSites=new Map(),stereoSites=new Map();
  function addSite(index,id,row){
    if(!index.has(id))index.set(id,new Set());
    index.get(id).add(row);
  }
  for(const row of rows){
    if(!eligible(row))continue;
    stereoSites.set(row.id,Geometry.toStereo(row.ccf));
    for(const site of new Set([row.primary,...row.sites])){
      addSite(directSites,site,row);
      for(const parent of (ancestorPaths.get(site)||[]).slice(1))addSite(childSites,parent,row);
    }
  }
  const broad=new Set(['root','grey','CH','CTX','CTXpl','Isocortex','OLF','HPF','CTXsp','CNU','STR','PAL','BS','IB','MB','HB','CB','fiber tracts','VS']);
  function matchingSite(id){
    if(directSites.has(id))return {id,rows:directSites.get(id),kind:'direct'};
    if(childSites.has(id)&&!broad.has(region(id)[1]))return {id,rows:childSites.get(id),kind:'subregions'};
    for(const ancestor of ancestorPaths.get(id).slice(1)){
      if(broad.has(region(ancestor)[1]))break;
      if(directSites.has(ancestor))return {id:ancestor,rows:directSites.get(ancestor),kind:'parent'};
    }
    return null;
  }
  function syncReferences(){
    const t=track?.target;
    const key=t?[track.structure,t.ap,t.ml,t.dv].join('/'):'outside';
    if(key===lastTargetKey)return;
    lastTargetKey=key;
    const wasBrowsing=referenceMode==='browse';
    referenceMode='follow';
    if(wasBrowsing){$('structure-filter').value='';$('refquery').value='';}
    const group=t?matchingSite(track.structure):null;
    const match=group?region(group.id)[1]:'';
    $('ref-match').textContent=!t?'Place the target in annotated tissue.':!group?'No Allen injection reference for '+region(track.structure)[1]+'.':
      group.kind==='parent'?'Target '+region(track.structure)[1]+' · parent reference '+match:
      group.kind==='subregions'?'Target '+match+' · references in its subdivisions':'Following target · '+match;
    const ranked=group?[...group.rows].map(row=>{
      const p=stereoSites.get(row.id);
      const primary=group.kind==='subregions'?ancestorPaths.get(row.primary).includes(group.id):row.primary===group.id;
      // Compare homologous sites across the two hemispheres; keep source images in their original orientation.
      const d=(t.ap-p.ap)**2+(t.dv-p.dv)**2+(Math.abs(t.ml)-Math.abs(p.ml))**2;
      return {row,primary,d};
    }).sort((a,b)=>Number(b.primary)-Number(a.primary)||a.d-b.d||a.row.id-b.row.id).map(x=>x.row):[];
    const previous=selectedId;
    selectedId=(preferredReference&&ranked.some(r=>r.id===preferredReference))?preferredReference:ranked[0]?.id??null;
    preferredReference=null;
    if(!wasBrowsing&&previous===selectedId&&ranked.length===filtered.length&&ranked.every((r,i)=>r===filtered[i]))return;
    filtered=ranked;page=Math.max(0,Math.floor(filtered.findIndex(r=>r.id===selectedId)/pageSize));renderPage();
  }
  function searchRefs(){
    referenceMode='browse';$('ref-match').textContent='Browsing catalogue · moving the target resumes matching.';
    const q=$('refquery').value.trim().toLowerCase(), extra=$('related').checked;
    const exact=atlas.regions.find(r=>r[1].toLowerCase()===q);
    const matching=new Set(q?atlas.regions.filter(r=>exact ? ancestorPaths.get(r[0]).includes(exact[0]) : searchText.get(r[0]).includes(q)).map(r=>r[0]):[]);
    const filter=Number($('structure-filter').value);
    filtered=rows.filter(r=>{
      if(filter && r.primary!==filter && !(extra&&r.sites.includes(filter)))return false;
      return !q||matching.has(r.primary)||(extra&&r.sites.some(id=>matching.has(id)))||
        (!exact&&(String(r.id).includes(q)||(r.line+' '+r.strain).toLowerCase().includes(q)));
    });
    let index=filtered.findIndex(r=>r.id===selectedId);
    if(index<0){index=0;selectedId=filtered[0]?.id??null;}
    page=Math.floor(index/pageSize);renderPage();
  }
  function renderPage(){
    const first=page*pageSize, visible=filtered.slice(first,first+pageSize);
    const options=document.createDocumentFragment();
    for(const r of visible){const o=document.createElement('option');o.value=r.id;o.textContent=region(r.primary)[1]+' · '+r.id+(r.line?' · '+r.line:'');options.append(o);}
    $('results').replaceChildren(options);
    $('matches').textContent=filtered.length.toLocaleString()+' matching experiment'+(filtered.length===1?'':'s');
    $('page-info').textContent=visible.length?(first+1)+'–'+(first+visible.length)+' of '+filtered.length.toLocaleString():'No matches';
    $('prev-page').disabled=!page;$('next-page').disabled=first+pageSize>=filtered.length;
    if(selectedId)$('results').value=String(selectedId);
    showReference();
  }
  function mini(r){
    const p=Geometry.toStereo(r.ccf),bounds={minML:-5.9,maxML:5.9,minDV:-.8,maxDV:7.3};
    const c=sliceImage(p.ap,0,360,247,bounds),g=c.getContext('2d');
    const x=(p.ml-bounds.minML)/(bounds.maxML-bounds.minML)*c.width,y=(p.dv-bounds.minDV)/(bounds.maxDV-bounds.minDV)*c.height;
    g.beginPath();g.arc(x,y,6,0,2*Math.PI);g.strokeStyle='#fff';g.lineWidth=2;g.stroke();
    g.beginPath();g.arc(x,y,2.5,0,2*Math.PI);g.fillStyle='#ffa830';g.fill();
    c.setAttribute('role','img');c.setAttribute('aria-label','Registered injection location on the coronal atlas, experiment '+r.id);
    return c;
  }
  function showPhoto(r){
    const img=new Image(),url='data/tracer-green/'+r.section+'.webp';
    img.alt='Green tracer fluorescence, Allen section '+r.section+', experiment '+r.id;
    img.onload=()=>{
      if(selectedId!==r.id||referenceView!=='photo')return;
      $('ref-image').replaceChildren(img);
      $('img-caption').textContent='Green tracer channel · section '+r.section;
      $('photo-links').hidden=false;
      $('full-image').href='https://api.brain-map.org/api/v2/projection_image_download/'+r.section+'?downsample=3&range=65534,65535,'+r.greenRange.join(',')+',65534,65535&rgb=0,1,0';
      $('download-image').href=url;$('download-image').download='Allen-'+r.id+'-section-'+r.section+'-green.webp';
    };
    img.onerror=()=>{
      if(selectedId!==r.id||referenceView!=='photo')return;
      $('ref-image').replaceChildren();
      $('img-caption').textContent='The green tracer image is unavailable for section '+r.section+'.';
    };
    img.src=url;
  }
  function sourceLink(label,url){
    const link=document.createElement('a');
    link.textContent=label;link.href=url;link.target='_blank';link.rel='noopener';
    return link;
  }
  function recordComparison(r,registeredAP){
    // A multi-site or angled specimen record cannot identify one corresponding AP entry.
    if(!eligible(r)||r.settings.length!==1)return '';
    const [landmark,ap,,,angle,site]=r.settings[0];
    if(landmark!=='Bregma'||angle!==0||site!==region(r.primary)[1])return '';
    const difference=ap-registeredAP;
    if(Math.abs(difference)<.005)return 'The recorded AP and the image-based Qiu AP agree to 0.01 mm.';
    return 'Recorded AP is '+display(Math.abs(difference))+' mm '+(difference<0?'posterior':'anterior')+
      ' to the registered site’s Qiu estimate ('+signed(registeredAP)+' mm).';
  }
  function showReference(){
    const r=byId.get(selectedId),index=filtered.findIndex(record=>record.id===selectedId);
    $('ref-position').textContent=r?(index+1)+' of '+filtered.length.toLocaleString():'No matching sections';
    $('ref-back').disabled=index<=0;$('ref-forward').disabled=index<0||index>=filtered.length-1;
    document.querySelector('.refdetail').hidden=!r;document.querySelector('.histology').hidden=!r;
    if(!r){shownReference='';$('ref-image').replaceChildren();return;}
    const viewKey=r.id+'/'+referenceView;
    if(shownReference===viewKey)return;
    shownReference=viewKey;
    $('ref-title').textContent=region(r.primary)[1]+' · '+r.id;
    $('allen-link').replaceChildren(sourceLink('Allen experiment ↗','https://connectivity.brain-map.org/projection/experiment/'+r.id));
    const refML=r.ccf[2]-5700;
    $('ref-line').textContent=[region(r.primary)[2],refML>0?'Right hemisphere':refML<0?'Left hemisphere':'Midline',r.line,r.strain].filter(Boolean).join(' · ');
    const more=r.sites.filter(id=>id!==r.primary).map(id=>region(id)[1]);
    const refFrames=Geometry.coordinateFrames(Geometry.toStereo(r.ccf));
    const registered=document.createDocumentFragment();
    for(const [label,point,format] of [
      ['Qiu 2018 · mm',refFrames.qiu2018_bregma_mm,signed],
      ['Allen flat-skull · mm',refFrames.allen_flat_skull_bregma_mm,signed],
      ['Native CCF · µm',refFrames.allen_ccfv3_original_um,Math.round]
    ]){
      const row=document.createElement('tr'),heading=document.createElement('th');
      heading.scope='row';heading.textContent=label;row.append(heading);
      for(const axis of ['ap','ml','dv']){
        const cell=document.createElement('td');cell.textContent=format(point[axis]);row.append(cell);
      }
      registered.append(row);
    }
    $('ref-xyz').replaceChildren(registered);
    $('ref-other-sites').textContent=more.length?'Also labelled '+more.join(', '):'';
    $('ref-other-sites').hidden=!more.length;
    const table=document.createDocumentFragment();
    for(const [landmark,ap,ml,dv,angle,structure,groupId,recordId] of r.settings) {
      const tr=document.createElement('tr');
      tr.title='Allen stereotaxic injection '+groupId+', coordinate row '+recordId;
      for(const x of [structure,landmark,ap,ml,dv,angle+'°']){const td=document.createElement('td');td.textContent=x;tr.append(td);}
      const td=document.createElement('td');
      const link=sourceLink('Source ↗','https://api.brain-map.org/api/v2/data/StereotaxicInjectionCoordinate/'+recordId+'.json');
      link.setAttribute('aria-label','Allen coordinate record '+recordId);td.append(link);tr.append(td);
      table.append(tr);
    }
    $('settings').replaceChildren(table);
    $('record-origin').textContent=eligible(r)?
      'Specimen settings in mm. Allen measures brain injection depth from the local brain surface. The two registered-site estimates above use bregma for DV.':
      'Original specimen settings in mm, with Allen’s recorded landmark and angle.';
    const comparison=recordComparison(r,refFrames.qiu2018_bregma_mm.ap);
    $('record-comparison').textContent=comparison;
    $('record-comparison').hidden=!comparison;
    const p=Geometry.toStereo(r.ccf),inside=eligible(r)&&Boolean(geo.label(p.ap,p.ml,p.dv));
    $('use-ref').disabled=!inside;
    $('use-ref').textContent=inside?'Use registered site as target':(!eligible(r)?'Retinal reference only':'Site outside atlas tissue');
    $('photo-links').hidden=true;
    $('atlas-tab').setAttribute('aria-pressed',referenceView==='atlas');$('photo-tab').setAttribute('aria-pressed',referenceView==='photo');
    if(referenceView==='atlas'){
      $('ref-image').replaceChildren(mini(r));
      $('img-caption').textContent=eligible(r)?'Registered injection site · Allen CCFv3 atlas':'Allen mapping point · retinal experiment';
    }else{
      $('ref-image').replaceChildren();$('img-caption').textContent='Loading section '+r.section+'…';showPhoto(r);
    }
  }
  $('photo-tab').onclick=()=>{referenceView='photo';showReference();};
  $('atlas-tab').onclick=()=>{referenceView='atlas';showReference();};
  function goPage(offset){page+=offset;selectedId=filtered[page*pageSize].id;renderPage();}
  $('prev-page').onclick=()=>goPage(-1);$('next-page').onclick=()=>goPage(1);
  function stepReference(delta){
    const row=filtered[filtered.findIndex(r=>r.id===selectedId)+delta];if(!row)return;
    selectedId=row.id;page=Math.floor(filtered.indexOf(row)/pageSize);renderPage();
  }
  $('ref-back').onclick=()=>stepReference(-1);$('ref-forward').onclick=()=>stepReference(1);
  $('follow-target').onclick=()=>{lastTargetKey=null;syncReferences();};
  $('structure-filter').onchange=searchRefs;
  $('refquery').oninput=searchRefs;$('related').onchange=searchRefs;
  $('results').onchange=()=>{selectedId=Number($('results').value);showReference();};
  $('use-ref').onclick=()=>{
    const r=byId.get(selectedId);if(!r||$('use-ref').disabled)return;
    activeSaved=null;customName=false;highlighted=r.primary;$('structure').value='';$('name').value=region(r.primary)[1]+' · '+r.id;$('notes').value='';
    lastTargetKey=null;preferredReference=r.id;setPoint(Geometry.toStereo(r.ccf),r.id);renderSaved();document.querySelector('.workspace').scrollIntoView({block:'start'});
  };
  $('coverage').textContent=rows.length.toLocaleString()+' experiments · '+new Set(rows.map(r=>r.primary)).size+' primary structures · '+new Set(rows.flatMap(r=>[r.primary,...r.sites])).size+' including associated sites';
  function file(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  function csv(lines,name){
    const cell=v=>{let str=String(v??'');if(typeof v==='string'&&/^[=+@\-\t\r]/.test(str))str="'"+str;return '"'+str.replaceAll('"','""')+'"';};
    file(new Blob(['\ufeff'+lines.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),name);
  }
  $('snapshot').onclick=()=>{
    if(!track)return;
    const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height+168;
    const g=c.getContext('2d');g.fillStyle='#102c31';g.fillRect(0,0,c.width,c.height);g.drawImage(canvas,0,0);
    g.fillStyle='#f3f8f4';g.font='600 18px system-ui';g.fillText(($('name').value.trim()||region(track.structure)[2]).slice(0,68),22,canvas.height+24);
    g.font='14px system-ui';g.fillText('Entry AP '+signed(track.entry.ap)+' / ML '+signed(track.entry.ml)+' mm   ·   Needle depth '+mm(track.travel)+'   ·   AP 0°   ·   ML '+tiltText(spec),22,canvas.height+49);
    g.fillText('Target '+region(track.structure)[1]+'   ·   Allen CCFv3 / lab flat-skull estimate'+(referenceMode==='follow'&&selectedId?'   ·   Matched experiment '+selectedId:''),22,canvas.height+73);
    const f=coordinates(track);
    g.fillText('Qiu 2018, mm (AP / ML / DV) · Entry '+tuple(f.entry.qiu2018_bregma_mm,signed)+' · Target '+tuple(f.target.qiu2018_bregma_mm,signed),22,canvas.height+97);
    g.fillText('Allen flat-skull, mm (AP / ML / DV) · Entry '+tuple(f.entry.allen_flat_skull_bregma_mm,signed)+' · Target '+tuple(f.target.allen_flat_skull_bregma_mm,signed),22,canvas.height+121);
    g.fillText('Original Allen CCF, µm (AP / ML / DV) · Entry '+tuple(f.entry.allen_ccfv3_original_um,Math.round)+' · Target '+tuple(f.target.allen_ccfv3_original_um,Math.round),22,canvas.height+145);
    c.toBlob(blob=>{if(blob)file(blob,'Injection-plan-section.png');});
  };
  const format='zhang-lab-injection-plans',version=1;
  const transform='Qiu 2018 / lab flat-skull v1 (5° pitch; AP 1.031, ML 0.952, DV 0.885; bregma CCF 5400/440/5700 µm)';
  const numeric=v=>typeof v==='number'&&Number.isFinite(v);
  function valid(p){
    const s=p?.spec;if(typeof p?.id!=='string'||!p.id||typeof p.name!=='string'||!p.name.trim()||typeof p.notes!=='string'||!s)return false;
    if(!['entry','target'].includes(s.mode)||!numeric(s.ap)||!numeric(s.ml)||![0,5,10,15].includes(s.angle)||![-1,1].includes(s.side))return false;
    if(s.hemisphere!=null&&![-1,1].includes(s.hemisphere))return false;
    if(!numeric(s.mode==='entry'?s.travel:s.dv)||!(p.referenceId==null||byId.has(p.referenceId)))return false;
    return Boolean(geo.trajectory(s));
  }
  function readSaved(){
    const raw=localStorage.getItem(storageKey);if(!raw)return [];
    const data=JSON.parse(raw);if(data.format!==format||data.version!==version||!Array.isArray(data.plans)||!data.plans.every(valid))throw Error();
    return data.plans;
  }
  async function changeSaved(update){
    const apply=()=>{
      let current=saved;
      try{if(!storageProblem)current=readSaved();}catch{}
      return persist(update(current));
    };
    return navigator.locks?.request ? navigator.locks.request(storageKey,apply) : apply();
  }
  function persist(next){
    const wrapped={format,version,plans:next};
    try{localStorage.setItem(storageKey,JSON.stringify(wrapped));storageProblem=false;}
    catch{storageProblem=true;}
    saved=next;renderSaved();
    return storageProblem?' Browser storage is unavailable. Export JSON to keep a copy.':'';
  }
  function makePlan(){
    return {id:activeSaved||globalThis.crypto?.randomUUID?.()||('plan-'+Date.now()+'-'+Math.random().toString(36).slice(2)),name:$('name').value.trim()||region(track.structure)[1]+' plan',notes:$('notes').value.trim(),spec:{...spec},referenceId:sourceId,matchedReferenceId:referenceMode==='follow'?selectedId:null,modified:new Date().toISOString(),atlas:'Allen CCFv3 2017 · 50 µm',transform,
      coordinateFrames:coordinates(track),units:'mm',entrySurface:'dorsal atlas brain surface',entry:track.entry,target:track.target,entryCCF_um:Geometry.toCCF(track.entry),targetCCF_um:Geometry.toCCF(track.target),targetStructure:track.structure,
      needleDepth:track.travel,verticalDepth:track.vertical,apTilt:0,mlTilt:spec.side*spec.angle,mlTiltPositiveOutward:Geometry.relativeTilt(spec),injectionHemisphere:Geometry.hemisphere(spec)>0?'right':'left',pathContainsUnlabelledSpace:track.gap};
  }
  function renderSaved(){
    $('count').textContent=saved.length;$('csv').disabled=$('json').disabled=!saved.length;
    $('save').textContent=activeSaved?'Update plan':'Save plan';
    $('save-new').hidden=!activeSaved;
    const list=document.createDocumentFragment();
    for(const plan of saved){
      const tr=geo.trajectory(plan.spec),row=document.createElement('div'),detail=document.createElement('div'),name=document.createElement('strong'),info=document.createElement('small'),open=document.createElement('button');
      row.className='savedrow';name.textContent=plan.name;
      info.textContent=region(tr.structure)[1]+' · Entry AP '+signed(tr.entry.ap)+' / ML '+signed(tr.entry.ml)+' mm · Depth '+mm(tr.travel)+' · '+(Geometry.hemisphere(plan.spec)>0?'Right':'Left')+' · '+tiltText(plan.spec);
      open.textContent='Open';open.onclick=()=>{activeSaved=plan.id;customName=true;spec={...plan.spec};sourceId=plan.referenceId;highlighted=tr.structure;$('name').value=plan.name;$('notes').value=plan.notes||'';lastTargetKey=null;preferredReference=plan.matchedReferenceId??null;refresh();renderSaved();$('save-status').textContent='Editing '+plan.name+'.';document.querySelector('.workspace').scrollIntoView({block:'start'});};
      const actions=document.createElement('div'),remove=document.createElement('button');
      actions.className='actions';remove.textContent='Remove';
      remove.onclick=async()=>{
        if(activeSaved===plan.id)activeSaved=null;
        const issue=await changeSaved(list=>list.filter(p=>p.id!==plan.id));
        $('save-status').textContent='Removed '+plan.name+'. '+issue;
        const undo=document.createElement('button');undo.textContent='Undo';
        undo.onclick=async()=>{const warning=await changeSaved(list=>list.some(p=>p.id===plan.id)?list:[plan,...list]);$('save-status').textContent='Restored '+plan.name+'.'+warning;};
        $('save-status').append(undo);
      };
      actions.append(open,remove);detail.append(name,info);row.append(detail,actions);list.append(row);
    }
    $('saved-list').replaceChildren(list);
  }
  $('save').onclick=async()=>{
    if(!track)return;
    const p=makePlan();activeSaved=p.id;$('name').value=p.name;
    const warning=await changeSaved(list=>[p,...list.filter(old=>old.id!==p.id)]);
    $('save-status').textContent='Saved '+p.name+'.'+warning;
  };
  $('save-new').onclick=()=>{activeSaved=null;renderSaved();$('save').click();};
  $('json').onclick=()=>file(new Blob([JSON.stringify({format,version,plans:saved.map(p=>({...p,coordinateFrames:coordinates(geo.trajectory(p.spec)),mlTiltPositiveOutward:Geometry.relativeTilt(p.spec),injectionHemisphere:Geometry.hemisphere(p.spec)>0?'right':'left'}))},null,2)],{type:'application/json'}),'Zhang-Lab-injection-plans.json');
  $('csv').onclick=()=>{
    const data=[['plan','notes','entry_AP_mm','entry_ML_mm','surface_DV_mm','target_AP_mm','target_ML_mm','target_DV_mm','needle_depth_mm','vertical_depth_mm','AP_angle_deg','ML_angle_deg_positive_right','injection_hemisphere','ML_tilt_deg_positive_outward','matched_Allen_experiment','target_acronym','Allen_experiment','coordinate_frame','crosses_unlabelled_interval','Allen_original_entry_AP_um','Allen_original_entry_ML_um','Allen_original_entry_DV_um','Allen_original_target_AP_um','Allen_original_target_ML_um','Allen_original_target_DV_um','Allen_flat_skull_entry_AP_mm','Allen_flat_skull_entry_ML_mm','Allen_flat_skull_entry_DV_mm','Allen_flat_skull_target_AP_mm','Allen_flat_skull_target_ML_mm','Allen_flat_skull_target_DV_mm']];
    for(const p of saved){const t=geo.trajectory(p.spec),f=coordinates(t);data.push([p.name,p.notes,t.entry.ap,t.entry.ml,t.entry.dv,t.target.ap,t.target.ml,t.target.dv,t.travel,t.vertical,0,p.spec.angle*p.spec.side,Geometry.hemisphere(p.spec)>0?'right':'left',Geometry.relativeTilt(p.spec),p.matchedReferenceId??'',region(t.structure)[1],p.referenceId??'',transform,t.gap,...Object.values(f.entry.allen_ccfv3_original_um),...Object.values(f.target.allen_ccfv3_original_um),...Object.values(f.entry.allen_flat_skull_bregma_mm),...Object.values(f.target.allen_flat_skull_bregma_mm)]);}
    csv(data,'Zhang-Lab-injection-plans.csv');
  };
  $('import').onclick=()=>$('import-file').click();
  $('import-file').onchange=async e=>{
    try{
      const f=e.target.files[0];if(!f)return;const data=JSON.parse(await f.text());
      if(data.format!==format||data.version!==version||!Array.isArray(data.plans)||!data.plans.every(valid))throw Error();
      let added=0;
      const warning=await changeSaved(current=>{
        const merged=new Map(current.map(p=>[p.id,p]));
        for(const p of data.plans){const old=merged.get(p.id);if(!old||(p.modified||'')>(old.modified||'')){merged.set(p.id,p);added++;}}
        return [...merged.values()];
      });
      $('save-status').textContent='Imported '+added+' new or updated plan'+(added===1?'':'s')+'.'+warning;
    }catch{$('save-status').textContent='Import failed. Choose a valid injection planner JSON export.';}finally{e.target.value='';}
  };
  try{saved=readSaved();}catch{$('save-status').textContent='Saved plans could not be read in this browser.';}
  window.addEventListener('storage',e=>{if(e.key===storageKey){try{saved=readSaved();if(!saved.some(p=>p.id===activeSaved))activeSaved=null;renderSaved();}catch{}}});
  if(location.protocol==='file:')$('lab-link').href='https://guangweizhang.com/tools.html';
  $('name').value=region(initialReference.primary)[1]+' · '+initialReference.id;
  renderSaved();refresh();$('workspace').hidden=false;$('loading').hidden=true;
  if(location.protocol==='https:' && 'serviceWorker' in navigator){
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
})().catch(e=>{
  document.getElementById('loading').textContent='The atlas could not load. Open the complete planner folder in a current browser. '+e.message;
});

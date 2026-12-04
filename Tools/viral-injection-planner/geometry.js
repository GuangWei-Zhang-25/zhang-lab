/* Stereotaxic mm: +AP anterior, +ML animal right, +DV ventral.
   Atlas array axes are AP, DV, ML (µm, posterior/inferior/right). */
const Geometry = (() => {
  const pitch = 5 * Math.PI / 180;
  const c = Math.cos(pitch), s = Math.sin(pitch);
  const scale = [1.031, 0.952, 0.885];
  function toStereo([x,y,z]) {
    const a = (x - 5400) / 1000, d = (y - 440) / 1000;
    return {ap: -(a*c-d*s)*scale[0], ml: (z-5700)/1000*scale[1], dv: (a*s+d*c)*scale[2]};
  }
  function toCCF({ap,ml,dv}) {
    const a = -ap/scale[0], d = dv/scale[2];
    return [5400+1000*(a*c+d*s), 440+1000*(-a*s+d*c), 5700+1000*ml/scale[1]];
  }
  function coordinateFrames(p) {
    const [ap,dv,ml]=toCCF(p);
    return {
      qiu2018_bregma_mm:{ap:p.ap,ml:p.ml,dv:p.dv},
      allen_ccfv3_original_um:{ap,ml,dv},
      allen_flat_skull_bregma_mm:{ap:p.ap/scale[0],ml:p.ml/scale[1],dv:p.dv/scale[2]*0.9434}
    };
  }
  // Keep the original magnitude and absolute direction in saved geometry.
  // Older plans infer their injection hemisphere from their fixed point.
  function hemisphere(plan) {
    return plan.hemisphere ?? (Math.sign(plan.ml) || 1);
  }
  function relativeTilt(plan) {
    return plan.angle * plan.side * hemisphere(plan) || 0;
  }
  function tiltFields(degrees, hemi) {
    return {hemisphere:hemi,angle:Math.abs(degrees),side:(Math.sign(degrees)||1)*hemi};
  }
  function mirror(plan) {
    const copy={...plan,ml:-plan.ml,...tiltFields(relativeTilt(plan),-hemisphere(plan))};
    if(plan.surfaceRay)copy.surfaceRay={...plan.surfaceRay,ml:-plan.surfaceRay.ml,tilt:-plan.surfaceRay.tilt};
    return copy;
  }
  function makeAtlas(meta, labels) {
    const [nx,ny,nz] = meta.size, step = meta.spacing;
    if (labels.length !== nx*ny*nz) throw Error('Atlas volume size mismatch');
    function label(ap,ml,dv) {
      const a=-ap/scale[0], d=dv/scale[2];
      const x=Math.round((5400+1000*(a*c+d*s))/step);
      const y=Math.round((440+1000*(-a*s+d*c))/step);
      const z=Math.round((5700+1000*ml/scale[1])/step);
      return x>=0 && y>=0 && z>=0 && x<nx && y<ny && z<nz ? labels[x+nx*(y+ny*z)] : 0;
    }
    // Enter from dorsal free space to avoid selecting an internal boundary as pia.
    function firstSurface(ap, mlAt, maxDV) {
      const top=-2, spacing=0.015;
      for(let d=top; d<maxDV+spacing; d+=spacing) {
        const hi=Math.min(d,maxDV);
        if (!label(ap,mlAt(hi),hi)) continue;
        let lo=hi-spacing, up=hi;
        for(let k=0;k<9;k++) {
          const mid=(lo+up)/2;
          if(label(ap,mlAt(mid),mid)) up=mid; else lo=mid;
        }
        return {ap,ml:mlAt(up),dv:up};
      }
      return null;
    }
    function trajectory(spec) {
      const {ap,angle,side}=spec;
      if (![0,5,10,15].includes(angle)||![-1,1].includes(side)||!Number.isFinite(ap)) return null;
      const theta=side*angle*Math.PI/180, slope=Math.tan(theta);
      let entry,target,travel;
      if(spec.mode==='target') {
        target={ap,ml:spec.ml,dv:spec.dv};
        if(!label(ap,target.ml,target.dv)) return null;
        entry=firstSurface(ap,d=>target.ml+(d-target.dv)*slope,target.dv);
        if(!entry) return null;
        travel=(target.dv-entry.dv)/Math.cos(theta);
      } else if(spec.mode==='entry' && Number.isFinite(spec.travel) && spec.travel>=0) {
        // An oblique ray can reach the side of a fold below its dorsal crest.
        // Retain the original surface intersection when switching fixed points.
        if(spec.surfaceRay){
          const ray=spec.surfaceRay;
          if(!Number.isFinite(ray.ml)||!Number.isFinite(ray.dv)||ray.dv < -2||ray.dv>10||
             ![-15,-10,-5,0,5,10,15].includes(ray.tilt))return null;
          const initialSlope=Math.tan(ray.tilt*Math.PI/180);
          entry=firstSurface(ap,d=>ray.ml+(d-ray.dv)*initialSlope,ray.dv);
          if(!entry||Math.abs(entry.ml-spec.ml)>.001)return null;
        }else{
          entry=firstSurface(ap,()=>spec.ml,9);
          if(!entry)return null;
        }
        travel=spec.travel;
        target={ap,ml:entry.ml+travel*Math.sin(theta),dv:entry.dv+travel*Math.cos(theta)};
        if(!label(ap,target.ml,target.dv)) return null;
      } else return null;
      // A single penetration should remain in the atlas envelope. Internal zero-label
      // spans are flagged for review, never silently treated as continuous tissue.
      let gap=false;
      for(let t=0.035;t<travel;t+=0.035) {
        if(!label(ap,entry.ml+t*Math.sin(theta),entry.dv+t*Math.cos(theta))) {gap=true;break;}
      }
      return {entry,target,travel,vertical:target.dv-entry.dv,gap,
        structure:meta.ids[label(ap,target.ml,target.dv)]};
    }
    return {label,trajectory};
  }
  return {toCCF,toStereo,coordinateFrames,makeAtlas,hemisphere,relativeTilt,tiltFields,mirror};
})();

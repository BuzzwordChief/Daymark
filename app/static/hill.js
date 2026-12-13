// The chart uses pixel coordinates so labels and handles keep their size as the hill grows.
const Hill = (() => {
  const palette=['#8c58db','#ff9815','#f15b53','#18a573','#3782ed','#d35087','#7b7651','#138fa1'];
  const ink='#242c26';
  const cloud=`<path d="M1 22q4-8 13-7C16 1 36-2 42 13q10-2 13 7 11 0 11 5-30 2-65 0z" fill="#e1f3fc" stroke="none"/>
      <path d="M1 22q4-8 13-7C16 1 36-2 42 13q10-2 13 7 11 0 11 5-9 1-19 .6M3 25q12 1 25 0M36 29h5" fill="none" stroke="#688799" stroke-width="1.55"/>`;
  const sun=`<path d="M4 23C3 10 12 3 22 3c13 0 20 9 20 21S31 44 20 43 3 35 4 23Z" fill="#ffce46" stroke="#352d1d" stroke-width="2.1"/>
    <path d="m22-4 .4-7M3 5l-5-6m-2 23-8-.6M41 3l5-6M49 21l8-2M11-2 9-6M-1 12l-4-1m39-13 2-5m10 17 4-2M-2 33l-6 3M43 40l6 3m-16 5 1 5" stroke="var(--sun-ray, #352d1d)" stroke-width="2"/>`;
  const birds=`<path d="M0 10q6-1 10 4 1-7 9-9m14 19q5 0 8 4 3-6 8-7m1-19q5 0 7 3 2-4 6-5" fill="none" stroke="var(--bird, #414641)" stroke-width="1.8"/>`;
  const pennant=`<path class="flag" d="M0 1q-2-26 0-44" fill="none" stroke="#252921" stroke-width="2.7"/>
    <path d="M0-41C11-48 18-34 34-41L26-30l7 6C15-18 15-31 0-23Z" stroke="#252921" stroke-width="2" fill="#ff704d"/>
    <path d="M20-32q0 4-2 6" fill="none" stroke="#bf452d" stroke-width="1.7"/>`;
  const flowers=`<g stroke="#366c44" stroke-width="1.7" fill="none">
    <path d="M1 2q-1-8-5-12M6 3Q4-6 8-12m10 12q-1-14 3-18m10 19q2-9 0-16M23 2l6-6m10 3 3-4"/>
    <path d="M17 0q-8-2-7-8 7 0 7 8m16-2q0-9 7-10 0 8-7 10" fill="#49a85e"/>
    <path d="M21-17c-9 1-8-6-4-6-2-6 6-6 6-2 6-4 9 3 4 5 3 6-4 7-6 3Z" fill="#fffdf4" stroke-width="1.2"/>
    <circle cx="22" cy="-21" r="2.3" fill="#ffc33a" stroke="none"/>
    <path d="M31-14c-4-1-6-5-3-7l2 2 2-3 1 3 2-2q1 6-4 7" fill="#ffb535" stroke-width="1.2"/>
    </g>`;

  function layout(width,height){
    const inset=width<500?15:19;
    const floor=height-6, top=width<500?50:58;
    const X=p=>inset+(width-2*inset)*p/100;
    const Y=p=>floor-(floor-top)*Math.sin(Math.PI*p/100)**2.12;
    const position=x=>Math.round(Math.max(0,Math.min(100,(x-inset)*100/(width-2*inset))));
    return {width,height,X,Y,position,floor,top};
  }
  function landscape(box,id,compact=false,theme=0){
    const {width:w,X,Y,floor,top}=box;
    const line=Array.from({length:201},(_,n)=>X(n/2).toFixed(2)+','+Y(n/2).toFixed(2)).join(' ');
    const put=(drawing,x,y,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})">${drawing}</g>`;
    const details=w>680&&!compact;
    const sky=[
      put(cloud,w*.09,top-12,.68)+put(sun,w*.84,top-21,.64),
      put(sun,w*.104,top-22,.66)+put(cloud,w*.12,top-6,.66)+put(birds,w*.75,top-10,.75),
      put(birds,w*.13,top-15,.72)+put(cloud,w*.72,top-8,.78)+put(cloud,w*.87,top-25,.46)
    ];
    const smallSky=compact?'':sky[theme];
    const [high,low]=[['#c1ebca','#eff9e6'],['#c2e0f7','#eff6ff'],['#f5d69c','#fff6da']][theme];
    const grass=[[24,7],[31,5],[42,8],[57,8],[69,6],[76,8]].map(([p,d],i)=>{
      const x=X(p), y=Y(p)+(floor-Y(p))*(i%2 ? .38 : .66);
      return `<path d="M${x} ${y}q-1 -4 -4 -5m7 4q0 -6 2 -${d}m1 ${d}l4 -3" fill="none" stroke="#72b076" stroke-width="1.6"/>`;
    }).join('');
    return `<defs>
      <linearGradient id="meadow-${id}" x2="0" y2="1">
        <stop stop-color="var(--hill-high-${theme}, ${high})"/><stop offset="1" stop-color="var(--hill-low-${theme}, ${low})"/>
      </linearGradient>
      <pattern id="grain-${id}" width="43" height="37" patternUnits="userSpaceOnUse">
        <path d="M3 6l1-1m17 16h1m11-8h1m5 21h1M11 27h.5M23 2h.5" stroke="#4ea774" stroke-width="1.35" opacity=".21"/>
      </pattern>
    </defs>
    <g stroke-linecap="round" stroke-linejoin="round" fill="none">
      ${details?put(cloud,w*.093,top-10,1.15)+put(cloud,w*.193,top-29,.66)+put(birds,w*.292,top-21,.84)+
      put(sun,w*.863,top-30,1.02)+put(cloud,w*.81,top-9,1.12):smallSky}
      <polygon points="${line}" fill="url(#meadow-${id})"/>
      <polygon points="${line}" fill="url(#grain-${id})"/>
      ${details?grass+put(flowers,X(37),floor-14,.87)+put(flowers,X(62),floor-27,.66):''}
      <path d="M0 ${floor}H${w}" stroke="#c7cec4" stroke-width="1.4"/>
      <path d="M${w/2} ${top}V${floor}" stroke="#759e80" stroke-dasharray="4 5" stroke-width="1.6"/>
      <polyline points="${line}" stroke="var(--hill-edge, #254a31)" stroke-width="${compact?2.1:2.9}"/>
      ${put(pennant,w/2,top,compact||w<500 ? .8 : 1)}
    </g>`;
  }
  function markers(box,scopes,interactive=true){
    const {width:w,X,Y}=box;
    const small=w<680, size=small?13:15;
    const used=[];
    const points=scopes.map(({pos})=>({x:X(pos),y:Y(pos)}));
    return scopes.map((scope,i)=>{
      const {x,y}=points[i],left=scope.pos<50;
      const color=palette[scope.color%palette.length];
      // Prefer the outside of the curve. Use a numbered key if the chart gets crowded.
      const estimate=Math.max(28,scope.name.length*size*.57);
      const nearEdge=(left?x:w-x)<estimate+26;
      let tx=nearEdge?Math.max(estimate/2+3,Math.min(w-estimate/2-3,x)):x+(left?-19:19);
      let ty=y-(nearEdge?Math.max(28, Math.abs(y-Y(scope.pos+(left?1:-1)*estimate*50/w))+14):5);
      const anchor=nearEdge?'middle':(left?'end':'start');
      const l=tx-(nearEdge?estimate/2:left?estimate:0),r=l+estimate;
      const crowded=()=>used.some(v=>Math.abs(v.y-ty)<size+9 && l<v.r+10 && r>v.l-10)||
        points.some((p,j)=>j!==i&&p.x>l-16&&p.x<r+16&&Math.abs(p.y-ty+5)<24);
      while(ty>=size+4&&crowded())ty-=size+11;
      if(ty<size+4||estimate>w*.32||small||scopes.length>7)ty=-1;
      else used.push({l,r,y:ty});
      const style=interactive?`class="marker" data-hill="${i}" role="button" tabindex="0" aria-label="${esc(scope.name)}. ${scope.pos<50?'Uphill':'Downhill'}. Open scope or move with arrow keys."`:'';
      return `<g ${style} fill="${color}">
        <title>${esc(scope.name)}</title>
        <circle cx="${x}" cy="${y}" r="19" fill="transparent"/>
        <circle class="ring" cx="${x}" cy="${y}" r="14" opacity=".12"/>
        <circle cx="${x}" cy="${y+.8}" r="11.6" fill="#17291e" opacity=".25"/>
        <circle cx="${x}" cy="${y}" r="10.6" stroke="white" stroke-width="2.6"/>
        ${ty<0?`<text x="${x}" y="${y+4}" text-anchor="middle" fill="white" font-size="11" font-weight="800">${i+1}</text>`:
        `<text x="${tx}" y="${ty}" fill="var(--ink, ${ink})" font-size="${size}" font-weight="650" stroke="var(--surface, white)" stroke-width="5" stroke-linejoin="round" paint-order="stroke" text-anchor="${anchor}">${esc(scope.name)}</text>`}
      </g>`;
    }).join('');
  }
  function draw(el,scopes,interactive=true){
    const box=layout(el.clientWidth||980,el.clientHeight||230);
    const id=el.dataset.graph;
    const svg=el.querySelector('svg');
    svg.setAttribute('viewBox',`0 0 ${box.width} ${box.height}`);
    const labels=markers(box,scopes,interactive);
    svg.innerHTML=landscape(box,id,!interactive)+`<g class="points">${labels}</g>`;
    return box;
  }
  return {palette,layout,landscape,markers,draw};
})();

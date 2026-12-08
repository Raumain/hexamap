/* ═══════════════════════════════════════════════════════════════════
   HEXAMAP — Campagne « Ta place sur la carte »
   Quatre films verticaux 1080×1920. Chaque film expose DURATION et
   seek(t). Tout est fonction de t : le rendu image par image est exact.
   ═══════════════════════════════════════════════════════════════════ */
const FILMS={};

/* ── utilitaires de mise en scène ────────────────────────────────── */
function box(node,{x=0,y=0,s=1,r=0,op=1,blur=0}={}){
  node.style.transform=`translate(${x}px,${y}px) scale(${s}) rotate(${r}deg)`;
  node.style.opacity=op;
  node.style.filter=blur?`blur(${blur}px)`: 'none';
}
function show(node,op){node.style.opacity=op}
const win=(t,a,b,c,d)=> Math.min(seg(t,a,b),1-seg(t,c,d));
function lineReveal(spans,t){
  spans.forEach((sp,i)=>{
    const k=outExpo(seg(t,i*0.09,i*0.09+0.5));
    sp.style.transform=`translateY(${(1-k)*112}%)`;
    sp.style.opacity=k;
  });
}
function lineExit(spans,t,a,b){
  const k=seg(t,a,b);
  spans.forEach((sp,i)=>{sp.style.transform=`translateY(${-k*70}%)`;sp.style.opacity=1-k});
}
function makeLines(container,lines,cls){
  const out=[];
  lines.forEach((txt,i)=>{
    const l=el('div','line '+cls);const s=el('span');s.innerHTML=txt;l.appendChild(s);container.appendChild(l);out.push(s);
  });
  return out;
}
function endCard(){
  const n=el('div','layer');n.id='endcard';n.style.opacity=0;
  n.innerHTML=`
    <svg class="hex" viewBox="0 0 100 100"><path d="M50 4 L90 27 L90 73 L50 96 L10 73 L10 27 Z"/><path d="M50 16 L79 33 L79 67 L50 84 L21 67 L21 33 Z" opacity=".42"/></svg>
    <div class="word">HEXAMAP</div>
    <div class="tag">Collectionnez la France,<br>un lieu à la fois.</div>
    <div class="url">hexamap.fr</div>
    <div class="free">Gratuit · sans téléchargement · sans publicité</div>
    <div class="bio">Lien dans la bio</div>`;
  $('#scene').appendChild(n);
  return n;
}
function endSeek(n,t,start,dur){
  const k=outExpo(seg(t,start,start+0.9));
  n.style.opacity=seg(t,start,start+0.6)*(1-seg(t,dur-0.7,dur));
  n.style.transform=`translateY(${(1-k)*50}px) scale(${0.96+0.04*k})`;
  const hex=n.querySelector('.hex'),word=n.querySelector('.word'),tag=n.querySelector('.tag'),url=n.querySelector('.url'),free=n.querySelector('.free'),bio=n.querySelector('.bio');
  const hexK=outExpo(seg(t,start+0.1,start+0.8));
  hex.style.transform=`scale(${0.9+0.1*hexK})`;hex.style.opacity=hexK;
  word.style.opacity=outExpo(seg(t,start+0.35,start+1.0));
  tag.style.opacity=outExpo(seg(t,start+0.6,start+1.2));
  url.style.opacity=outExpo(seg(t,start+0.85,start+1.4));
  free.style.opacity=0.6*outExpo(seg(t,start+1.0,start+1.5));
  bio.style.opacity=0.6*outExpo(seg(t,start+1.1,start+1.6));
}

/* ═══════════════════════════════════════════════════════════════════
   FILM 1 — « Ta rue »  (Yvette, chaleureuse)
   ═══════════════════════════════════════════════════════════════════ */
FILMS['1']=function(){
  const D=28.0;
  const scene=$('#scene');

  /* ─ Accroche ─ */
  const hook=el('div','layer');hook.style.cssText='padding:0 96px;top:600px;';
  hook.innerHTML=`<div class="center" style="position:static">
     <div class="kicker kick-brass" id="h0" style="margin-bottom:38px">Le Cabinet de cartographie</div>
     <div class="h1" id="hooklines" style="font-size:118px"></div>
     <div class="brass-line" id="hrule" style="width:0;margin:46px auto 0"></div>
   </div>`;
  scene.appendChild(hook);
  const [hl1,hl2]=makeLines(hook.querySelector('#hooklines'),['Ta rue existe','<em>depuis 1823.</em>']);
  const h0=hook.querySelector('#h0'),hrule=hook.querySelector('#hrule');

  /* ─ Mémoire : la rue traversée (pose longue) ─ */
  const mem=el('div','layer');mem.style.top='1080px';mem.innerHTML=`<div class="center" style="position:static">
     <svg width="900" height="400" viewBox="0 0 900 400" style="display:block;margin:0 auto">
        <defs>
          <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#1c2620"/><stop offset="1" stop-color="#080c0a"/>
          </linearGradient>
          <radialGradient id="lamp" cx="50%" cy="0%" r="80%">
            <stop offset="0" stop-color="rgba(230,211,163,.30)"/><stop offset="1" stop-color="rgba(230,211,163,0)"/>
          </radialGradient>
        </defs>
        <ellipse cx="450" cy="252" rx="360" ry="120" fill="url(#lamp)"/>
        <g fill="#141c17">
          <rect x="30" y="150" width="60" height="104"/><rect x="96" y="176" width="44" height="78"/>
          <rect x="150" y="132" width="70" height="122"/><rect x="228" y="190" width="40" height="64"/>
          <rect x="690" y="140" width="66" height="114"/><rect x="762" y="178" width="48" height="76"/>
          <rect x="816" y="156" width="54" height="98"/>
        </g>
        <g fill="rgba(230,211,163,.16)">
          <rect x="44" y="164" width="6" height="8"/><rect x="58" y="164" width="6" height="8"/><rect x="44" y="184" width="6" height="8"/>
          <rect x="168" y="150" width="6" height="8"/><rect x="188" y="150" width="6" height="8"/><rect x="168" y="172" width="6" height="8"/>
          <rect x="706" y="158" width="6" height="8"/><rect x="726" y="158" width="6" height="8"/><rect x="830" y="174" width="6" height="8"/>
        </g>
        <rect x="0" y="252" width="900" height="148" fill="url(#road)"/>
        <line x1="0" y1="252" x2="900" y2="252" stroke="rgba(230,211,163,.22)" stroke-width="1.6"/>
        <g stroke="rgba(239,231,215,.22)" stroke-width="3" stroke-dasharray="26 30">
          <line x1="450" y1="270" x2="450" y2="392"/>
        </g>
        <g id="trails"></g>
     </svg>
     <div class="sub" id="memt" style="font-size:42px;margin-top:2px;opacity:0"></div>
   </div>`;
  scene.appendChild(mem);
  const trails=mem.querySelector('#trails');const memt=mem.querySelector('#memt');

  /* ─ Fantôme de carte + héros ─ */
  const ghost=el('div','layer');ghost.style.top='330px';ghost.innerHTML=`<div class="center" style="position:static">
     <div id="ghosttxt" class="h1" style="font-size:58px;opacity:0">À quel point <em>elle est rare ?</em></div></div>`;
  scene.appendChild(ghost);
  const ghosttxt=ghost.querySelector('#ghosttxt');

  const hero=el('div','layer');
  hero.innerHTML=`<div id="herocard" class="plate-wrap" style="width:620px;height:868px;left:230px;top:492px"></div>`;
  scene.appendChild(hero);
  const herocard=hero.querySelector('#herocard');
  herocard.innerHTML=plateHTML({category:'RUE',name:'Rue des Remparts',ref:'ODON-3307',rarity:'INHABITUELLE',
    score:'1 000',seed:'rue-des-remparts',sealSize:52,scoreSize:'46px',nameSize:'74px',tag:'Spécimen',halo:true});
  const heroPlate=herocard.querySelector('.plate');
  const heroVal=herocard.querySelector('.val');

  /* Le support métallique */
  const foilWrap=el('div');foilWrap.style.cssText='position:absolute;inset:5px;border-radius:2px;overflow:hidden;z-index:4';
  const foil=document.createElement('canvas');foil.width=620;foil.height=868;foil.style.cssText='width:100%;height:100%;display:block';
  foilWrap.appendChild(foil);herocard.appendChild(foilWrap);
  paintFoil(foil);

  /* ─ Promesse ─ */
  const promise=el('div','layer');promise.style.cssText='top:250px;left:0;right:0;text-align:center';
  promise.innerHTML=`<div class="h1" id="prom" style="font-size:76px;opacity:0">Gratte un ticket.<br><em>Découvre ta rue.</em></div>`;
  scene.appendChild(promise);
  const prom=promise.querySelector('#prom');

  /* ─ Écran final ─ */
  const end=endCard();

  const voStarts={l1:0.9,l2:4.7,l3:8.0,l4:11.8,l5:18.0,sig:22.4};

  function seek(t){
    $('#spot').style.transform=`rotate(${-6+Math.sin(t*0.25)*4}deg)`;
    drawDust(t,1);
    $('#grain').style.backgroundPosition=`${(t*40)%180}px ${(t*55)%180}px`;

    /* -- accroche : 0 → 5.0 -- */
    const hookOp=win(t,0.15,0.9,4.4,5.0);
    show(hook,hookOp);
    h0.style.opacity=outExpo(seg(t,0.2,0.9));
    lineReveal([hl1,hl2],Math.max(0,t-0.35));
    hrule.style.width=`${outExpo(seg(t,1.8,2.8))*360}px`;
    hrule.style.opacity=hookOp;

    /* -- mémoire : 4.6 → 8.4 -- */
    const memOp=win(t,4.6,5.2,7.9,8.5);
    show(mem,memOp);
    memt.innerHTML=t<6.4?'Des millions de personnes<br>y sont passées.':'Et toi… tu ne l’as<br>jamais vue en carte.';
    memt.style.opacity=outExpo(seg(t,4.9,5.6))*(1-seg(t,7.6,8.2));
    if(t>4.6){
      let g='';
      for(let i=0;i<26;i++){
        const y=266+((i*37)%118)+ (i%3)*3;
        const depth=(y-252)/148;
        const ph=((t*(0.30+depth*0.55)+i*0.173)%1);
        const x=-320+ph*1560;
        const len=70+ (i%5)*26 +depth*120;
        const op=(0.14+depth*0.46)*(0.5+0.5*Math.sin(ph*6.28));
        const w=1.2+depth*2.2;
        g+=`<line x1="${x-len}" y1="${y}" x2="${x}" y2="${y}" stroke="#e6d3a3" stroke-width="${w}" opacity="${op.toFixed(3)}" stroke-linecap="round"/>`;
        if(i%4===0)g+=`<line x1="${x-len*0.5}" y1="${y}" x2="${x}" y2="${y}" stroke="#f6efdf" stroke-width="${(w*0.6).toFixed(2)}" opacity="${(op*0.7).toFixed(3)}" stroke-linecap="round"/>`;
      }
      trails.innerHTML=g;
    }

    /* -- fantôme de carte : 7.9 → 12.2 -- */
    ghosttxt.style.opacity=outExpo(seg(t,7.95,8.7))*(1-seg(t,11.2,11.9));

    /* -- héros : 8.1 → 22.0 -- */
    const heroIn=outExpo(seg(t,8.1,9.1));
    const scratchP=seg(t,12.0,15.7);
    const revealed=seg(t,15.4,16.1);
    // position : monte en scène puis se cale
    const heroY=lerp(60,0,heroIn);
    const heroS=lerp(0.92,1,heroIn) * (1 - 0.03*seg(t,17.6,18.4));
    box(hero,{y:heroY,s:heroS,op:seg(t,8.1,8.7)*(1-seg(t,21.8,22.4))});
    // le grattage
    if(t>=12.0&&t<16.2){
      foilWrap.style.opacity=1; eraseFoil(foil,scratchP);
    } else if(t>=16.2){ foilWrap.style.opacity=0; }
    else { foilWrap.style.opacity=0.0; }
    // révélation : la planche prend vie
    heroPlate.style.transform=`scale(${1+0.045*revealed})`;
    heroPlate.style.boxShadow=`${revealed>0?`0 0 0 ${4*revealed}px rgba(198,161,91,${0.5*revealed}),`:''}0 46px 96px -44px rgba(0,0,0,.96)`;
    const foilHint=herocard.querySelector('.plate-tag');
    foilHint.style.opacity=(t<12?'1':String(1-seg(t,11.8,12.3)));

    /* -- promesse : 17.9 → 22.2 -- */
    const promOp=win(t,17.9,18.5,21.5,22.1);
    prom.style.opacity=promOp;
    prom.style.transform=`translateY(${(1-outExpo(seg(t,17.9,18.9)))*30}px)`;

    /* -- écran final -- */
    endSeek(end,t,21.8,D);

    // contours opacité douce
    $('#contours').style.opacity=0.32+0.18*seg(t,0,6);
  }
  return {duration:D,seek,vo:voStarts};
};

/* ═══════════════════════════════════════════════════════════════════
   FILM 2 — « Le village qui bat Paris »  (Yves, mordante)
   ═══════════════════════════════════════════════════════════════════ */
FILMS['2']=function(){
  const D=24.0;const scene=$('#scene');
  const cmp=el('div','layer');scene.appendChild(cmp);
  cmp.innerHTML=`
    <div class="center" style="top:132px"><div class="kicker kick-brass" id="c2kick">La rareté inversée</div></div>
    <div class="center" id="c2title" style="top:180px"><div class="h1" id="c2t" style="font-size:60px;opacity:0">Le village<br><em>qui bat Paris.</em></div></div>
    <div id="colL" style="position:absolute;left:88px;top:378px;width:384px"></div>
    <div id="colR" style="position:absolute;left:608px;top:378px;width:384px"></div>
    <div id="vs" style="position:absolute;left:540px;top:600px;transform:translateX(-50%);font-family:'Mono';font-size:36px;font-weight:700;letter-spacing:.28em;color:var(--brass);opacity:0">VS</div>
    <div id="stamp" style="position:absolute;left:50%;top:1162px;transform:translateX(-50%) rotate(-4deg);border:3px solid var(--brass);border-radius:12px;padding:12px 26px;font-family:'Fraunces';font-weight:600;font-size:46px;letter-spacing:.02em;color:var(--brass-pale);opacity:0;background:rgba(9,13,10,.6);box-shadow:0 20px 50px -20px #000">Rues : rareté inversée</div>
    <div id="eq" class="sub" style="position:absolute;left:0;right:0;top:1252px;text-align:center;font-size:29px;line-height:1.5;opacity:0">Rue dans <b style="color:var(--brass-pale)">1</b> commune : <b style="color:var(--brass-pale)">3 000 pts</b> · dans <b style="color:var(--brass-pale)">10 000</b> : <b style="color:var(--brass-pale)">600 pts</b><br><span style="font-size:22px;letter-spacing:.08em;text-transform:uppercase;color:rgba(239,231,215,.5)">Rareté inversée — les rues uniquement</span></div>
    <div id="c2prom" class="h1" style="position:absolute;left:54px;right:54px;top:1358px;text-align:center;font-size:62px;opacity:0">Plus une rue est unique,<br><em>plus elle vaut cher.</em></div>
  `;
  const colL=cmp.querySelector('#colL'),colR=cmp.querySelector('#colR');
  function colHTML(label,name,sub,score){
    return `<div style="text-align:center;margin-bottom:20px">
        <div class="kicker kick-brass" style="font-size:19px">${label}</div>
        <div class="h1" style="font-size:38px;margin-top:8px">${name}</div>
        <div class="sub" style="font-size:23px;color:rgba(239,231,215,.58);margin-top:4px">${sub}</div>
      </div>
      <div class="cmpcard" style="position:relative;width:384px;height:538px"></div>
      <div class="cscore" style="text-align:center;margin-top:24px;font-family:'Fraunces';font-weight:600;font-size:66px;font-variant-numeric:tabular-nums;opacity:0">${score}<small style="font-family:'Instrument';font-size:22px;letter-spacing:.12em;text-transform:uppercase;color:rgba(239,231,215,.55);margin-left:8px">pts</small></div>`;
  }
  colL.innerHTML=colHTML('Locronan · Bretagne','Le village','800 habitants','3 000');
  colR.innerHTML=colHTML('Paris','La capitale','2 133 111 habitants','670');
  colL.querySelector('.cmpcard').innerHTML=plateHTML({category:'RUE',name:'Rue de la Fontaine',ref:'ODON-1988',rarity:'MYTHIQUE',
    score:'3 000',seed:'rue-fontaine',sealSize:44,scoreSize:'34px',nameSize:'44px',tag:'1 commune',halo:true});
  colR.querySelector('.cmpcard').innerHTML=plateHTML({category:'RUE',name:'Rue de l’Église',ref:'ODON-0042',rarity:'COMMUNE',
    score:'670',seed:'rue-eglise',sealSize:44,scoreSize:'34px',nameSize:'44px',tag:'3 000 communes'});
  const Lcard=colL.querySelector('.cmpcard'),Rcard=colR.querySelector('.cmpcard');
  const Lsc=colL.querySelector('.cscore'),Rsc=colR.querySelector('.cscore');
  const c2t=cmp.querySelector('#c2t'),vs=cmp.querySelector('#vs'),stamp=cmp.querySelector('#stamp'),eq=cmp.querySelector('#eq');
  const c2prom=cmp.querySelector('#c2prom');
  const end=endCard();

  const voStarts={l1:0.8,l2:4.0,l3:6.6,l4:10.6,l5:14.2,sig:18.0};
  function seek(t){
    $('#spot').style.transform=`rotate(${4+Math.sin(t*0.2)*4}deg)`;
    drawDust(t,0.8);
    $('#grain').style.backgroundPosition=`${(t*40)%180}px ${(t*50)%180}px`;

    /* titre d'ouverture */
    c2t.style.opacity=outExpo(seg(t,0.2,0.9))*(1-seg(t,3.4,4.0));
    c2t.style.transform=`translateY(${(1-outExpo(seg(t,0.2,1.0)))*20}px)`;
    cmp.querySelector('#c2kick').style.opacity=(0.5+0.5*outExpo(seg(t,0.2,0.8)))*(1-seg(t,10.0,10.8));

    /* colonne village */
    const inL=outExpo(seg(t,0.85,1.6));
    colL.style.opacity=seg(t,0.85,1.2);
    Lcard.style.opacity=outExpo(seg(t,3.95,4.6));
    Lcard.style.transform=`translateY(${(1-outExpo(seg(t,3.95,4.9)))*70}px) scale(${0.9+0.1*inL}) rotate(${(1-outExpo(seg(t,3.95,4.9)))*-4}deg)`;
    const lsc=backOut(seg(t,4.95,5.5));
    Lsc.style.opacity=seg(t,4.95,5.2);Lsc.style.transform=`scale(${0.6+0.4*lsc})`;

    /* colonne Paris */
    const inR=outExpo(seg(t,6.65,7.4));
    colR.style.opacity=seg(t,6.6,6.95);
    Rcard.style.opacity=outExpo(seg(t,6.65,7.3));
    Rcard.style.transform=`translateY(${(1-inR)*70}px) scale(${0.9+0.1*inR}) rotate(${(1-inR)*4}deg)`;
    const rsc=backOut(seg(t,7.45,8.0));
    Rsc.style.opacity=seg(t,7.45,7.7);Rsc.style.transform=`scale(${0.6+0.4*rsc})`;
    vs.style.opacity=outExpo(seg(t,7.7,8.3))*(1-seg(t,10.4,10.9));

    /* sceau « rareté inversée » */
    const sp=backOut(seg(t,10.6,11.35));
    stamp.style.opacity=seg(t,10.6,11.0)*(1-seg(t,17.3,17.9));
    stamp.style.transform=`translateX(-50%) rotate(-5deg) scale(${1.5-0.5*sp})`;
    eq.style.opacity=outExpo(seg(t,11.3,12.0))*(1-seg(t,14.0,14.6));
    eq.style.transform=`translateY(${(1-outExpo(seg(t,11.3,12.0)))*16}px)`;

    /* promesse */
    const pr=seg(t,14.2,15.2);
    c2prom.style.opacity=win(t,14.2,14.9,17.4,18.0);
    c2prom.style.transform=`translateY(${(1-outExpo(pr))*30}px)`;
    const dim=Math.max(0.62*seg(t,14.0,14.9),seg(t,17.0,17.8));
    colL.style.opacity*=(1-dim);colR.style.opacity*=(1-dim);Lsc.style.opacity*=(1-dim);Rsc.style.opacity*=(1-dim);vs.style.opacity*=(1-dim);

    endSeek(end,t,18.0,D);
    $('#contours').style.opacity=0.3+0.15*seg(t,0,5);
  }
  return {duration:D,seek,vo:voStarts};
};

/* ═══════════════════════════════════════════════════════════════════
   FILM 3 — « Le combo »  (Yves, énergique)
   ═══════════════════════════════════════════════════════════════════ */
FILMS['3']=function(){
  const D=26.0;const scene=$('#scene');
  const wrap=el('div','layer');scene.appendChild(wrap);
  wrap.innerHTML=`
    <div class="center" style="top:126px"><div class="kicker kick-brass" id="c3kick">La Planche · quatre échelles</div></div>
    <div class="center" style="top:176px"><div class="h1" id="c3t" style="font-size:56px;opacity:0">Un tableau,<br><em>quatre échelles.</em></div></div>
    <div id="board" style="position:absolute;left:34px;top:500px;width:1012px;height:436px;border:1px solid rgba(58,74,66,.85);border-radius:4px;background:linear-gradient(160deg,rgba(20,28,23,.88),rgba(9,13,10,.92));box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 34px 70px -34px #000;opacity:0"></div>
    <div id="row" style="position:absolute;left:41px;top:560px;display:flex;gap:18px"></div>
    <svg id="links" viewBox="0 0 1080 1920" style="position:absolute;inset:0;pointer-events:none">
      <line id="lk" x1="120" y1="962" x2="960" y2="962" stroke="var(--brass)" stroke-width="2" stroke-dasharray="900" stroke-dashoffset="900" opacity="0"/>
      <g id="nodes"></g>
    </svg>
    <div id="mult" style="position:absolute;left:0;right:0;top:1002px;text-align:center;font-family:'Fraunces';font-weight:600;font-size:150px;color:var(--brass-pale);opacity:0;text-shadow:0 10px 40px rgba(0,0,0,.6)">×1</div>
    <div id="tot" style="position:absolute;left:0;right:0;top:1168px;text-align:center;font-family:'Fraunces';font-weight:600;font-size:92px;font-variant-numeric:tabular-nums;color:var(--vellum);opacity:0">7 053 <small style="font-family:'Instrument';font-size:30px;letter-spacing:.14em;text-transform:uppercase;color:rgba(239,231,215,.55)">pts</small></div>
    <div id="c3prom" class="h1" style="position:absolute;left:50px;right:50px;top:1296px;text-align:center;font-size:60px;opacity:0">Compose le tableau<br><em>au plus haut score.</em></div>
    <div id="chips" style="position:absolute;left:0;right:0;top:1470px;display:flex;justify-content:center;gap:14px">
      <span class="c3chip" style="opacity:0;font-family:'Mono';text-transform:uppercase;letter-spacing:.16em;font-size:19px;color:var(--brass-pale);border:1px solid rgba(198,161,91,.45);border-radius:999px;padding:11px 20px;background:rgba(11,16,13,.5);white-space:nowrap">Classement</span>
      <span class="c3chip" style="opacity:0;font-family:'Mono';text-transform:uppercase;letter-spacing:.16em;font-size:19px;color:var(--brass-pale);border:1px solid rgba(198,161,91,.45);border-radius:999px;padding:11px 20px;background:rgba(11,16,13,.5);white-space:nowrap">Récompenses</span>
      <span class="c3chip" style="opacity:0;font-family:'Mono';text-transform:uppercase;letter-spacing:.16em;font-size:19px;color:var(--brass-pale);border:1px solid rgba(198,161,91,.45);border-radius:999px;padding:11px 20px;background:rgba(11,16,13,.5);white-space:nowrap">Amis</span>
    </div>
  `;
  const row=wrap.querySelector('#row');
  const defs=[
    {category:'REGION',name:'Bretagne',ref:'BRE',rarity:'LEGENDAIRE',score:'2 000',seed:'bretagne'},
    {category:'DEPARTEMENT',name:'Finistère',ref:'29',rarity:'EPIQUE',score:'1 250',seed:'finistere'},
    {category:'COMMUNE',name:'Quimper',ref:'29232',rarity:'EPIQUE',score:'2 303',seed:'quimper',sub:'63 000 hab.'},
    {category:'RUE',name:'Rue Kéréon',ref:'ODON-2041',rarity:'RARE',score:'1 500',seed:'kereon'},
  ];
  const items=defs.map((c,i)=>{
    const w=el('div');w.style.cssText='position:relative;width:236px;height:330px;transform-origin:50% 100%';
    w.innerHTML=plateHTML({...c,sealSize:28,scoreSize:'24px',nameSize:'26px',halo:c.rarity==='LEGENDAIRE'});
    row.appendChild(w);return w;
  });
  const links=wrap.querySelector('#lk');const nodes=wrap.querySelector('#nodes');
  let nodesSVG='';
  for(let i=0;i<4;i++){const cx=41+118+i*(236+18);nodesSVG+=`<circle cx="${cx}" cy="962" r="6" fill="var(--brass)" opacity="0"/>`}
  nodes.innerHTML=nodesSVG;
  const mult=wrap.querySelector('#mult'),tot=wrap.querySelector('#tot'),c3prom=wrap.querySelector('#c3prom'),c3t=wrap.querySelector('#c3t');
  const end=endCard();

  const voStarts={l1:0.6,l2:6.2,l3:8.4,l4:11.4,l5:14.4,l6:17.4,sig:21.2};
  const SUM=7053;
  function seek(t){
    $('#spot').style.transform=`rotate(${Math.sin(t*0.3)*5}deg)`;
    drawDust(t,0.7);
    $('#grain').style.backgroundPosition=`${(t*45)%180}px ${(t*60)%180}px`;
    c3t.style.opacity=outExpo(seg(t,0.2,0.9))*(1-seg(t,4.6,5.2));
    wrap.querySelector('#c3kick').style.opacity=(0.55+0.45*outExpo(seg(t,0.2,0.8)))*(1-seg(t,13.6,14.2));

    const board=wrap.querySelector('#board');board.style.opacity=outExpo(seg(t,0.5,1.2))*(1-seg(t,14.0,14.8))*0.9;
    const slam=[0.9,2.0,3.2,4.4];
    items.forEach((w,i)=>{
      const k=backOut(seg(t,slam[i],slam[i]+0.5));
      w.style.opacity=seg(t,slam[i],slam[i]+0.15);
      w.style.transform=`translateY(${(1-k)*-90}px) scale(${0.7+0.3*k}) rotate(${(1-k)*(i%2?7:-7)}deg)`;
    });

    /* alignement : la ligne se trace, les nœuds s'allument */
    const lk=inOut(seg(t,6.2,7.4));
    links.setAttribute('stroke-dashoffset',String(900*(1-lk)));
    links.setAttribute('opacity',String(0.85*lk));
    nodes.querySelectorAll('circle').forEach((c,i)=>{
      c.setAttribute('opacity',String(outExpo(seg(t,6.5+i*0.22,6.8+i*0.22))));
    });

    /* multiplicateur 1 → 5 */
    const mp=inOut(seg(t,8.5,10.2));
    let m=1;
    if(mp<0.25)m=1;else if(mp<0.5)m=1.5;else if(mp<0.78)m=2.5;else m=5;
    mult.textContent='×'+String(m).replace('.',',');
    mult.style.opacity=seg(t,8.4,8.9)*(1-seg(t,13.9,14.5));
    const pulse=1+0.12*Math.sin(seg(t,8.5,10.2)*Math.PI*3)*(1-seg(t,10.2,10.6));
    mult.style.transform=`scale(${pulse})`;

    const totalNow=Math.round(SUM*m);
    tot.innerHTML=`${nf(totalNow)} <small style="font-family:'Instrument';font-size:30px;letter-spacing:.14em;text-transform:uppercase;color:rgba(239,231,215,.55)">pts</small>`;
    tot.style.opacity=seg(t,8.6,9.2)*(1-seg(t,13.9,14.5));

    /* promesse */
    c3prom.style.opacity=win(t,14.4,15.1,20.2,20.8);
    c3prom.style.transform=`translateY(${(1-outExpo(seg(t,14.4,15.4)))*26}px)`;
    const chips=[...wrap.querySelectorAll('.c3chip')];
    const ct=[17.5,18.5,19.5];
    chips.forEach((c,i)=>{const k=backOut(seg(t,ct[i],ct[i]+0.5));c.style.opacity=String(seg(t,ct[i],ct[i]+0.2)*(1-seg(t,20.2,20.8)));c.style.transform=`translateY(${(1-k)*14}px) scale(${0.9+0.1*k})`;});
    const dim=(1-0.9*seg(t,14.2,15.0))*(1-seg(t,20.0,20.8));
    items.forEach(w=>{w.style.opacity=String(parseFloat(w.style.opacity||'1')*dim)});
    links.setAttribute('opacity',String(0.85*lk*dim));

    endSeek(end,t,20.8,D);
    $('#contours').style.opacity=0.3;
  }
  return {duration:D,seek,vo:voStarts};
};

/* ═══════════════════════════════════════════════════════════════════
   FILM 4 — « La collection »  (Yvette, ample)
   ═══════════════════════════════════════════════════════════════════ */
FILMS['4']=function(){
  const D=23.5;const scene=$('#scene');
  const wrap=el('div','layer');scene.appendChild(wrap);
  wrap.innerHTML=`
    <div class="center" style="top:142px"><div class="kicker kick-brass" id="c4kick">L’Atlas de France</div></div>
    <div id="c4num" style="position:absolute;left:0;right:0;top:206px;text-align:center;font-family:'Fraunces';font-weight:600;font-size:172px;font-variant-numeric:tabular-nums;color:var(--vellum);opacity:0;line-height:1">34 900</div>
    <div id="c4lab" style="position:absolute;left:0;right:0;top:404px;text-align:center;font-family:'Instrument';font-size:40px;letter-spacing:.03em;color:rgba(239,231,215,.70);opacity:0">communes de France</div>
    <div id="c4one" class="h1" style="position:absolute;left:0;right:0;top:300px;text-align:center;font-size:76px;opacity:0">Une seule <em>France.</em></div>
    <div id="mapglow" style="position:absolute;left:118px;top:500px;width:844px;height:844px;border-radius:50%;background:radial-gradient(circle,rgba(201,162,39,.26),rgba(201,162,39,0) 66%);opacity:0;filter:blur(18px)"></div>
    <svg id="frsvg" viewBox="0 0 1000 1000" style="position:absolute;left:118px;top:520px;width:844px;height:844px">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9a227"/><stop offset="1" stop-color="#e8ce8c"/></linearGradient></defs>
      <g id="depbase"></g><g id="depgold"></g>
    </svg>
    <div id="c4stats" style="position:absolute;left:0;right:0;top:1372px;text-align:center;font-family:'Instrument';font-size:32px;letter-spacing:.02em;color:rgba(239,231,215,.66);opacity:0">18 régions · 101 départements · <b style="color:var(--brass-pale)">34 900 communes</b></div>
    <div id="c4ask" class="h1" style="position:absolute;left:60px;right:60px;top:872px;text-align:center;font-size:78px;opacity:0">Jusqu'où<br><em>iras-tu ?</em></div>
  `;
  const DEP=window.FRANCE_DEPS||[];
  const base=wrap.querySelector('#depbase'),gold=wrap.querySelector('#depgold');
  base.innerHTML=DEP.map(d=>`<path d="${d.d}" fill="#141d18" stroke="rgba(198,161,91,.30)" stroke-width="0.7"/>`).join('');
  const rr=mulberry32(77);
  const owned=DEP.filter(()=>rr()<0.44);
  gold.innerHTML=owned.map((d,i)=>`<path d="${d.d}" fill="url(#g)" stroke="rgba(255,240,200,.30)" stroke-width="0.5" opacity="0" data-i="${i}"/>`).join('');
  const gEls=[...gold.querySelectorAll('path')];
  const c4num=wrap.querySelector('#c4num'),c4lab=wrap.querySelector('#c4lab'),c4one=wrap.querySelector('#c4one');
  const c4stats=wrap.querySelector('#c4stats'),c4ask=wrap.querySelector('#c4ask'),glow=wrap.querySelector('#mapglow');
  const end=endCard();

  const voStarts={l1:0.7,l2:3.7,l3:8.1,l4:10.6,l5:14.6,sig:17.2};
  function seek(t){
    $('#spot').style.transform=`rotate(${Math.sin(t*0.18)*4}deg)`;
    drawDust(t,0.9);
    $('#grain').style.backgroundPosition=`${(t*38)%180}px ${(t*52)%180}px`;
    wrap.querySelector('#c4kick').style.opacity=String(1-seg(t,16.4,17.0));

    /* compteurs : communes, puis régions, puis départements */
    let val,lab,show;
    if(t<3.45){val=lerp(0,34900,outExpo(seg(t,0.7,2.7)));lab='communes de France';show=seg(t,0.7,1.2)}
    else if(t<5.65){val=lerp(0,18,outExpo(seg(t,3.7,4.8)));lab='régions';show=seg(t,3.7,4.0)}
    else if(t<7.9){val=lerp(0,101,outExpo(seg(t,5.8,7.0)));lab='départements';show=seg(t,5.8,6.1)}
    else {val=0;lab='';show=0}
    c4num.textContent=show>0?nf(val):'';
    c4num.style.opacity=show;
    c4lab.textContent=lab;
    c4lab.style.opacity=show;

    /* « une seule France » */
    c4one.style.opacity=win(t,8.1,8.8,10.6,11.2);
    c4one.style.transform=`translateY(${(1-outExpo(seg(t,8.1,9.0)))*20}px)`;

    /* la carte : base + départements qui s'allument */
    const showMap=seg(t,8.0,8.9);
    const dimAsk=1-0.5*seg(t,14.6,15.4);
    const dimOut=1-seg(t,16.6,17.3);
    const dimMap=dimAsk*dimOut;
    base.style.opacity=String(showMap*dimMap);
    gold.style.opacity=String(0.92*dimMap);
    gEls.forEach((g,i)=>{
      const st=10.4+(i/Math.max(1,gEls.length))*3.6;
      const a=outExpo(seg(t,st,st+0.45));
      g.setAttribute('opacity',String(a*(0.9+0.08*Math.sin(t*2+i*0.7))));
    });
    glow.style.opacity=String(seg(t,10.3,11.4)*0.9*dimMap);

    c4stats.style.opacity=outExpo(seg(t,10.8,11.6))*(1-seg(t,14.2,14.8));

    /* question finale */
    const ask=seg(t,14.6,15.6);
    c4ask.style.opacity=win(t,14.6,15.3,16.6,17.2);
    c4ask.style.transform=`translateY(${(1-outExpo(ask))*26}px)`;

    endSeek(end,t,17.2,D);
    $('#contours').style.opacity=0.22+0.14*showMap;
  }
  return {duration:D,seek,vo:voStarts};
};

/* ── sélection + API de capture ──────────────────────────────────── */
const params=new URLSearchParams(location.search);
const filmId=params.get('film')||'1';
const F=FILMS[filmId]();
window.DURATION=F.duration;
window.VO=F.vo||{};
window.seek=(t)=>{F.seek(t)};
document.fonts.ready.then(()=>{ F.seek(0); window.__ready=true; });

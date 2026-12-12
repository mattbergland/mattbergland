import {projects,socials,parseRoute,filteredProjects,togglePin,addRecent} from './collection.js';
import {rubberBand,shouldAdvance,coast} from './motion.js';

const $ = (selector) => document.querySelector(selector);
const view = $('#view');
const screen = $('#screen');
const overlay = $('#overlay');
const device = $('#player');
const navItems = () => [...view.querySelectorAll('[data-nav]')].filter(el=>!el.closest('[inert]'));
function load(key,fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function save(key,value) { try { localStorage.setItem(key,JSON.stringify(value)); } catch { /* Private browsing still works in memory. */ } }
const validIds = value => Array.isArray(value) ? value.filter(id => projects.some(p => p.id === id)) : [];
let pins = validIds(load('mb-zune-pins',[]));
let recent = validIds(load('mb-zune-recent',[]));
save('mb-zune-pins',pins);
save('mb-zune-recent',recent);
let settings = load('mb-zune-settings',{});
if (!settings || typeof settings !== 'object' || Array.isArray(settings)) settings = {};
let category = 'all';
const categories=[...new Set(['all','events','merch',...projects.map(project=>project.category)])];
let route = parseRoute(location.hash);
let locked = false;
let direction = 'enter';
let currentProject = projects.find(p => p.id === recent[0]) || projects[0] || null;
let selectedIndex = 0;
let toastTimer;
let holdTimer;
let suppressClick = false;
let immersive = false;
let nativeFullscreen = false;
const projectParents=['quickplay','projects','nowplaying'];
let projectOrigin = projectParents.includes(history.state?.zuneOrigin) ? history.state.zuneOrigin : 'projects';
let lockScroll = [];
let panorama;
let gesture;
let scrollFrame;
let panoramaNavigation = false;
let playing = false;
let trackElapsed = 0;
let trackUpdated = performance.now();
let volume = typeof settings.volume==='number' ? settings.volume : .35;
let audio;
let poweredOff = false;
let bootTimer;
let powerHold;
let powerHeld = false;
const immersiveControls = $('.immersive-controls');

function setLocked(active) {
  const scrollable = '.content-scroll,.detail-scroll,.quickplay-screen,.home-screen';
  if (active) lockScroll = [...view.querySelectorAll(scrollable)].map(el=>[el.scrollTop,el.scrollLeft]);
  locked = active;
  render();
  if (!active) {
    view.querySelectorAll(scrollable).forEach((el,index)=>{
      if (lockScroll[index]) [el.scrollTop,el.scrollLeft] = lockScroll[index];
    });
    lockScroll = [];
  }
}

function fitPlayer() {
  // Safari's browser chrome changes the visible height without a layout resize.
  // Do not refit while pinch-zoomed: that would counteract accessible zoom.
  if(window.visualViewport && Math.abs(window.visualViewport.scale-1)>.01) return;
  const viewport = document.documentElement;
  const height=window.visualViewport?.height || viewport.clientHeight;
  viewport.style.setProperty('--app-height',`${height}px`);
  const stage=getComputedStyle($('.stage'));
  const verticalPadding=parseFloat(stage.paddingTop)+parseFloat(stage.paddingBottom);
  const scale = Math.min(1.1,(viewport.clientWidth-32)/318,(height-verticalPadding)/606);
  document.documentElement.style.setProperty('--device-scale',Math.max(.2,scale));
}
function setImmersive(active) {
  immersive = active;
  document.body.classList.toggle('immersive',active);
  immersiveControls.hidden = !active;
  $('.immerse-button').hidden = active;
  document.querySelector('meta[name="theme-color"]').content = active ? '#050507' : '#e8e7e4';
  closeOverlay();
  if (active) device.focus({preventScroll:true});
  else $('#immerse').focus({preventScroll:true});
  fitPlayer();
}
async function enterImmersive() {
  setImmersive(true);
  try {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      nativeFullscreen = !!document.fullscreenElement;
    }
  } catch { /* iPhone and embedded previews still get the full-viewport experience. */ }
}
async function exitImmersive() {
  setImmersive(false);
  if (nativeFullscreen && document.fullscreenElement) {
    try { await document.exitFullscreen(); } catch { /* The exit control still restores the page. */ }
  }
  nativeFullscreen = false;
}
document.addEventListener('fullscreenchange',() => {
  if (document.fullscreenElement) nativeFullscreen = true;
  else if (nativeFullscreen) { nativeFullscreen = false; setImmersive(false); }
});
window.addEventListener('resize',fitPlayer);
window.visualViewport?.addEventListener('resize',fitPlayer);
fitPlayer();
const projectImage = project => `/images/${project.image}`;
const eventsUrl = 'https://luma.com/user/mattbergland';
const external = (url,label,classes='screen-action') => `<a class="${classes}" href="${url}" target="${url.startsWith('mailto:') ? '_self' : '_blank'}" rel="noopener noreferrer">${label}</a>`;
const screenName = page => page==='projects' ? 'work' : page==='nowplaying' ? 'now playing' : page;
const backDestination = () => route.id ? projectOrigin : route.page==='nowplaying' ? 'quickplay' : 'home';
const parentLabel = text => `<button class="screen-back" data-action="back" aria-label="Go back to ${screenName(backDestination())}"><span>${screenName(text)}</span></button>`;
const title = text => `<h2 class="screen-title" tabindex="-1">${text}</h2>`;
const header = text => parentLabel(text) + `<h2 class="sr-only" tabindex="-1">${text}</h2>`;
const getProject = id => projects.find(p => p.id === id);
function applySettings() {
  const accents = {orange:'#ed683f',pink:'#e44d9c',blue:'#54c9e7',green:'#a2d367'};
  document.documentElement.style.setProperty('--accent',accents[settings.accent] || accents.orange);
  device.classList.toggle('black',settings.body === 'black');
  device.classList.toggle('reduce-motion',!!settings.motion);
}
applySettings();

function go(page,id) {
  locked = false;
  closeOverlay();
  direction = 'enter';
  const hash = `#/${page}${id ? `/${id}` : ''}`;
  if (location.hash === hash) render(); else location.hash = hash;
}
function back() {
  direction = 'back';
  if (!overlay.hidden) return closeOverlay();
  if (locked) return setLocked(false);
  const next = `#/${backDestination()}`;
  if (location.hash === next) render(); else location.hash = next;
}
function home() {
  if(poweredOff) return;
  if (!overlay.hidden) closeOverlay();
  if (locked) return setLocked(false);
  go('home');
}
function notify(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'),2200);
}
function pin(id) {
  pins = togglePin(pins,id);
  save('mb-zune-pins',pins);
  const pinned = pins.includes(id);
  if (route.page === 'projects' && !route.id) {
    view.querySelectorAll(`[data-project="${id}"]`).forEach(row=>{
      row.querySelector('.row-pin')?.remove();
      if (pinned) row.insertAdjacentHTML('beforeend','<span class="row-pin" aria-label="Pinned">◆</span>');
    });
  }
  if (route.page === 'quickplay' || route.id) render(false);
  notify(pinned ? 'pinned to quickplay' : 'removed from quickplay');
}
function tile(project) { return `<button class="quick-tile" data-project="${project.id}" data-nav aria-label="Open ${project.name}"><img src="${projectImage(project)}" alt=""><span>${project.name}</span></button>`; }
function rootScreen() {
  return `<div class="home-screen"><button class="quick-rail" data-go="quickplay" aria-label="Open quickplay">${[...new Set([...pins,...projects.map(p=>p.id)])].slice(0,5).map(id=>`<img src="${projectImage(getProject(id))}" alt="">`).join('') || '<img src="/zune-mark.svg" alt="">'}</button><div class="home-menu">${['projects','about','socials','events','writing','settings'].map((page,i)=>page==='events' ? `<a class="home-item" href="${eventsUrl}" target="_blank" rel="noopener noreferrer" draggable="false" data-nav>events</a>` : `<button class="home-item ${i===0?'selected':''}" data-go="${page}" data-nav>${screenName(page)}</button>`).join('')}</div></div>`;
}
function projectList() {
  return `${header('work')}<div class="pivots" role="group" aria-label="Work category">${categories.map(tab=>`<button data-tab="${tab}" class="${category===tab?'active':''}" aria-pressed="${category===tab}">${tab}</button>`).join('')}</div><div class="pivot-viewport">${projectPanel()}</div>`;
}
function projectPanel(tab=category) {
  return `<div class="content-scroll project-panel" aria-label="${tab} work">${filteredProjects(tab).map((p,i)=>`<button class="project-row ${i===0?'selected':''}" data-project="${p.id}" data-nav aria-label="Open ${p.name}"><img src="${projectImage(p)}" alt=""><span><strong>${p.name}</strong><small>${p.kind}</small></span>${pins.includes(p.id)?'<span class="row-pin" aria-label="Pinned">◆</span>':''}</button>`).join('') || `<p class="quick-empty">${tab==='merch' ? 'no merch yet' : 'no work yet'}</p>`}</div>`;
}
function updateCategoryLabels(smooth=true) {
  const strip=view.querySelector('.pivots');
  if(!strip) return;
  strip.querySelectorAll('[data-tab]').forEach(button=>{
    const active=button.dataset.tab===category;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
  const active=strip.querySelector('.active').getBoundingClientRect();
  const bounds=strip.getBoundingClientRect();
  const distance=active.right>bounds.right ? active.right-bounds.right+16 : active.left<bounds.left ? active.left-bounds.left-16 : 0;
  if(distance) strip.scrollBy({left:distance,behavior:smooth && !settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant'});
}
function changeCategory(next,delta) {
  if (next === category) return;
  const tabs = categories;
  const sign = delta || Math.sign(tabs.indexOf(next)-tabs.indexOf(category));
  category = next;
  const viewport = view.querySelector('.pivot-viewport');
  if (!viewport) return;
  viewport.querySelectorAll('[data-leaving]').forEach(el=>el.remove());
  const outgoing = viewport.firstElementChild;
  outgoing.getAnimations().forEach(animation=>animation.cancel());
  viewport.insertAdjacentHTML('beforeend',projectPanel());
  const incoming = viewport.lastElementChild;
  const hadFocus = outgoing.contains(document.activeElement);
  outgoing.inert = true;
  outgoing.dataset.leaving = '';
  selectedIndex = 0;
  updateCategoryLabels();
  if (hadFocus) incoming.querySelector('button')?.focus({preventScroll:true});
  const reduced = settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) { outgoing.remove(); return; }
  const timing = {duration:300,easing:'cubic-bezier(.2,.8,.2,1)'};
  incoming.animate([{transform:`translateX(${sign*100}%)`},{transform:'translateX(0)'}],timing);
  outgoing.animate([{transform:'translateX(0)'},{transform:`translateX(${-sign*100}%)`}],timing).finished.then(()=>outgoing.remove()).catch(()=>outgoing.remove());
  view.querySelector('.pivots').animate([{transform:`translateX(${sign*24}px)`},{transform:'translateX(0)'}],timing);
  view.querySelector('.screen-back').animate([{transform:`translateX(${sign*9}px)`},{transform:'translateX(0)'}],timing);
}
function projectDetail(project) {
  const projectLink = project.unavailable ? '<p class="detail-note">Website temporarily unavailable.</p>' : project.url ? external(project.url,'open project') : '';
  return `${parentLabel(projectOrigin)}<div class="detail-scroll"><h2 class="detail-title" tabindex="-1">${project.name.toLowerCase()}</h2><img class="detail-image" src="${projectImage(project)}" alt="${project.name} — ${project.kind}"><div class="detail-copy"><p class="screen-tag">${project.kind}</p><p class="body-copy">${project.description}</p>${project.note ? `<p class="detail-note">${project.note}</p>` : ''}<div class="detail-actions">${projectLink}<button class="screen-action secondary-action" data-pin="${project.id}" aria-pressed="${pins.includes(project.id)}">${pins.includes(project.id)?'− unpin from quickplay':'+ pin to quickplay'}</button></div></div></div>`;
}
function aboutScreen() {
  return `${header('about')}<div class="content-scroll"><img class="portrait-about" src="/bioimage.jpeg" alt="Matt at a café"><h3 class="about-name">Matt Bergland</h3><p class="about-role">marketing at cognition / san francisco</p><div class="body-copy about-body"><p>Good things tend to happen in person.</p><p>I’m a marketer and community builder based in San Francisco. My work brings together people, events, and technology. These days, that’s at Cognition.</p><p>Outside of work: side projects, internet rabbit holes, and ideas that turn into something.</p></div>${external('https://cognition.ai','cognition')}${external('mailto:hello@mattberg.land','say hello')}</div>`;
}
function socialScreen() { return `${header('socials')}<div class="content-scroll">${socials.map(s=>external(s.url,`<span class="social-symbol" aria-hidden="true">${s.symbol}</span><span class="social-text"><strong>${s.name.toLowerCase()}</strong><small>${s.handle}</small></span>`,'social-row')).join('')}</div>`; }
function eventsScreen() {
  return `${header('events')}<div class="content-scroll"><h3 class="event-title">Let’s meet in person.</h3>${external(eventsUrl,'events on luma')}<p class="body-copy">Find my events and gatherings on Luma.</p><div class="event-art" aria-hidden="true"><span>good things.<br>in person.</span></div></div>`;
}
function writingScreen() { return `${header('writing')}<div class="content-scroll"><div class="writing-art">people.<br>places.<br><em>possibilities.</em></div><p class="body-copy">Follow along for future notes on community, people, and possibilities.</p>${external('https://mattbergland.substack.com','follow on substack')}</div>`; }
function quickplayScreen() {
  return `<div class="quickplay-screen"><div class="quickplay-header"><h2 tabindex="-1">quickplay</h2><button data-go="home">home</button></div><button class="now-project" data-go="nowplaying" data-nav>${currentProject ? `<img src="${projectImage(currentProject)}" alt="">` : ''}<span><small>NOW PLAYING</small>${currentProject?.name || 'nothing playing'}</span></button><h3 class="quick-label">pins</h3>${pins.length?`<div class="tile-grid">${pins.map(id=>tile(getProject(id))).join('')}</div>`:'<p class="quick-empty">no pins</p>'}<h3 class="quick-label">history</h3>${recent.length?`<div class="tile-grid">${recent.map(id=>tile(getProject(id))).join('')}</div>`:'<p class="quick-empty">no history</p>'}<h3 class="quick-label">new</h3><div class="tile-grid">${projects.filter(p=>!pins.includes(p.id)&&!recent.includes(p.id)).map(tile).join('') || '<p class="quick-empty">no new work</p>'}</div></div>`;
}
const transportIcon = action => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${action==='pause' ? 'M7 5h3v14H7zM14 5h3v14h-3z' : action==='previous' ? 'M6 5v14M19 5L8 12l11 7z' : action==='next' ? 'M18 5v14M5 5l11 7-11 7z' : 'M8 5v14l11-7z'}"/></svg>`;
function transport(attribute) {
  const disabled=currentProject ? '' : 'disabled';
  return `<div class="media-buttons"><button ${disabled} ${attribute}="previous" aria-label="Previous project">${transportIcon('previous')}</button><button ${disabled} ${attribute}="play" aria-label="${playing?'Pause':'Play'} project slideshow">${transportIcon(playing?'pause':'play')}</button><button ${disabled} ${attribute}="next" aria-label="Next project">${transportIcon('next')}</button></div>`;
}
function nowPlayingScreen() {
  if(!currentProject) return `${parentLabel('quickplay')}<div class="now-playing"><h2 tabindex="-1">nothing<br>playing</h2></div>`;
  return `${parentLabel('quickplay')}<div class="now-playing" style="--art:url('${projectImage(currentProject)}')"><div class="playing-backdrop" aria-hidden="true"></div><h2 tabindex="-1">${currentProject.name.toLowerCase()}</h2><p class="playing-owner">matt bergland</p><button class="playing-cover" data-project="${currentProject.id}" aria-label="Explore ${currentProject.name}"><img src="${projectImage(currentProject)}" alt="${currentProject.name} preview"></button><p class="playing-kind">${currentProject.kind}</p><div class="track-progress" role="progressbar" aria-label="Project slideshow progress" aria-valuemin="0" aria-valuemax="20" aria-valuenow="${Math.floor(trackElapsed)}"><span style="width:${trackElapsed*5}%"></span></div>${transport('data-transport')}<button class="screen-action" data-project="${currentProject.id}">explore project</button><p class="settings-footnote">project slideshow</p></div>`;
}
function changeTrack(delta) {
  if(!projects.length){playing=false;return;}
  const index=projects.indexOf(currentProject);
  currentProject=projects[(index+delta+projects.length)%projects.length];
  trackElapsed=0;
  recent=addRecent(recent,currentProject.id);save('mb-zune-recent',recent);
  const card=view.querySelector('.now-project');
  if(card){card.querySelector('img').src=projectImage(currentProject);card.querySelector('span').innerHTML=`<small>NOW PLAYING</small>${currentProject.name}`;}
  const panel=view.querySelector('.now-playing');
  if(panel) {
    const scroll=panel.scrollTop;
    const focus=document.activeElement?.dataset.transport;
    render(false);
    view.querySelector('.now-playing').scrollTop=scroll;
    if(focus) view.querySelector(`[data-transport="${focus}"]`)?.focus({preventScroll:true});
  }
  if(!overlay.hidden && overlay.classList.contains('media-overlay')) mediaControls();
}
function transportAction(action) {
  if(!currentProject) return;
  if(action==='play') {
    playing=!playing;trackUpdated=performance.now();
    const button=view.querySelector('[data-transport="play"]');
    if(button){button.innerHTML=transportIcon(playing?'pause':'play');button.setAttribute('aria-label',`${playing?'Pause':'Play'} project slideshow`);}
  }
  else changeTrack(action==='next' ? 1 : -1);
  if(!overlay.hidden && overlay.classList.contains('media-overlay')) mediaControls();
}
function settingsScreen() {
  const accent = settings.accent || 'orange';
  return `${header('settings')}<div class="content-scroll">
    <p class="settings-label">highlight color</p><div class="color-options" role="group" aria-label="Highlight color">${Object.entries({orange:'#ed683f',pink:'#e44d9c',blue:'#54c9e7',green:'#a2d367'}).map(([name,color])=>`<button style="--swatch:${color}" data-accent="${name}" aria-label="${name}" aria-pressed="${accent===name}"></button>`).join('')}</div>
    <p class="settings-label">your player</p>
    <button class="setting-toggle" data-setting="body"><span>finish</span><span>${settings.body==='black'?'black':'platinum'}</span></button>
    <button class="setting-toggle" data-setting="motion"><span>reduced motion</span><span>${settings.motion?'on':'off'}</span></button>
    <button class="setting-toggle" data-setting="sounds"><span>interface sounds</span><span>${settings.sounds===false?'off':'on'}</span></button>
    <button class="setting-toggle" data-action="restart"><span>restart player</span><span>restart</span></button>
    <button class="setting-toggle" data-action="shutdown"><span>turn off</span><span>power</span></button>
    <button class="setting-toggle" data-action="clear"><span>clear history</span><span>reset</span></button>
    <p class="settings-label">about this collection</p><p class="body-copy">mattberg.land<br>personal collection · v2.0</p><p class="settings-footnote">Inspired by the Microsoft Zune HD, 2009.<br>Rebuilt for the web. Not affiliated with Microsoft.<br><br>Project slideshow and synthesized interface sounds.<br>Settings and pins stay on this browser.</p><button class="screen-action secondary-action" data-action="help">how to use</button></div>`;
}
function lockScreen() {
  const date = new Date();
  return `<div class="lock-screen"><p class="lock-time">${date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}</p><p class="lock-date">${date.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</p><button class="unlock" data-action="unlock">swipe up or tap to unlock</button></div>`;
}
function render(focus=true) {
  clearPanorama();
  screen.querySelectorAll('.view-outgoing').forEach(el=>el.remove());
  view.getAnimations().forEach(animation=>animation.cancel());
  const animate = focus && !panoramaNavigation && view.firstElementChild && !settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  panoramaNavigation = false;
  const outgoing = animate ? view.cloneNode(true) : null;
  if (outgoing) {
    outgoing.removeAttribute('id');
    outgoing.className = 'view view-outgoing';
    outgoing.setAttribute('aria-hidden','true');
    outgoing.inert = true;
    view.before(outgoing);
  }
  screen.classList.toggle('is-locked',locked);
  const functions = {home:rootScreen,projects:projectList,about:aboutScreen,socials:socialScreen,events:eventsScreen,writing:writingScreen,quickplay:quickplayScreen,settings:settingsScreen,nowplaying:nowPlayingScreen};
  const project = route.id && getProject(route.id);
  view.innerHTML = locked ? lockScreen() : project ? projectDetail(project) : functions[route.page]();
  updateCategoryLabels(false);
  view.classList.remove('enter','back');
  if (animate) {
    const returning=direction==='back';
    view.animate([{opacity:0,transform:`scale(${returning ? .86 : 1.16}) translateX(${returning ? -22 : 22}px)`},{opacity:1,transform:'none'}],{duration:360,easing:'cubic-bezier(.16,1,.3,1)'});
    outgoing.animate([{opacity:1,transform:'none'},{opacity:0,transform:`scale(${returning ? 1.16 : .86}) translateX(${returning ? 25 : -25}px)`}],{duration:240,easing:'cubic-bezier(.3,0,.4,1)'}).finished.then(()=>outgoing.remove()).catch(()=>outgoing.remove());
    view.querySelectorAll('.home-item,.project-row,.screen-back,.pivots').forEach((el,index)=>el.animate([{opacity:0,transform:`translateX(${returning?-20:35}px)`},{opacity:1,transform:'none'}],{duration:330,delay:Math.min(index,6)*24,easing:'cubic-bezier(.16,1,.3,1)',fill:'backwards'}));
  }
  selectedIndex = 0;
  screen.setAttribute('aria-label',locked ? 'Player locked' : `${project ? project.name : screenName(route.page)} screen`);
  document.title = `${project ? project.name : route.page==='home'?'A personal collection':route.page} — Matt Bergland`;
  if (focus) {
    const target = view.querySelector('h2') || view.querySelector('[data-nav]') || view.querySelector('button');
    if (target) target.focus({preventScroll:true});
  }
}
function openProject(id) {
  const project = getProject(id);
  if (!project) return;
  if (route.page === 'quickplay' || route.page==='nowplaying') projectOrigin = route.page;
  else if (!route.id) projectOrigin = 'projects';
  currentProject = project;
  trackElapsed=0;
  recent = addRecent(recent,id);
  save('mb-zune-recent',recent);
  go('projects',id);
}
function closeOverlay() { overlay.hidden = true; overlay.innerHTML = ''; overlay.classList.remove('media-overlay'); view.inert = poweredOff; suppressClick=false; }
function projectOptions(id) {
  gesture=null;
  clearPanorama();
  overlay.classList.remove('media-overlay');
  overlay.dataset.project=id;
  overlay.innerHTML=`<button class="overlay-exit" data-overlay="close">exit</button><h2>${getProject(id).name.toLowerCase()}</h2><button class="context-action" data-overlay="pin">${pins.includes(id)?'remove from':'pin to'} quickplay</button><button class="context-action" data-overlay="explore">explore project</button>`;
  overlay.hidden=false;overlay.setAttribute('aria-label','Project options');view.inert=true;overlay.querySelector('button').focus();
}
function sound(kind) {
  if(settings.sounds===false || volume===0) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume().catch(()=>{});
    const notes=kind==='boot' ? [392,587.33,783.99] : [740];
    notes.forEach((frequency,index)=>{
      const start=audio.currentTime+index*.085;
      const oscillator=audio.createOscillator(),gain=audio.createGain();
      oscillator.type='sine';oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(volume*(kind==='boot' ? .13 : .055),start+.008);gain.gain.exponentialRampToValueAtTime(.0001,start+(kind==='boot' ? .45 : .07));
      oscillator.connect(gain);gain.connect(audio.destination);oscillator.start(start);oscillator.stop(start+.5);
    });
  }catch{/* Silent browsers retain the complete visual experience. */}
}
let audioStarted=false;
document.addEventListener('pointerdown',event=>{
  if(!device.contains(event.target) || !event.target.closest('button,a')) return;
  sound(audioStarted ? 'tap' : 'boot');audioStarted=true;
},true);
function boot() {
  clearTimeout(bootTimer);closeOverlay();poweredOff=false;locked=false;
  screen.classList.remove('is-off');
  const splash=$('#boot');splash.hidden=false;splash.classList.remove('starting');
  void splash.offsetWidth;splash.classList.add('starting');view.inert=true;
  bootTimer=setTimeout(finishBoot,settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches ? 200 : 1500);
}
function finishBoot() {clearTimeout(bootTimer);$('#boot').hidden=true;view.inert=false;render(false);}
$('#boot').addEventListener('click',finishBoot);
function shutdown() {
  clearTimeout(bootTimer);$('#boot').hidden=true;closeOverlay();clearPanorama();playing=false;poweredOff=true;
  screen.classList.add('is-off');view.inert=true;(immersive ? immersiveControls.querySelector('[data-control="show"]') : $('#power')).focus({preventScroll:true});
}
function powerMenu() {
  if(poweredOff) return boot();
  overlay.classList.remove('media-overlay');
  overlay.innerHTML='<button class="overlay-exit" data-overlay="close">exit</button><h2>power</h2><button class="context-action" data-overlay="shutdown">turn off</button>';
  overlay.hidden=false;overlay.setAttribute('aria-label','Power options');view.inert=true;overlay.querySelector('button').focus();
}
function help() {
  overlay.classList.remove('media-overlay');
  overlay.innerHTML = `<button class="overlay-exit" data-overlay="close">exit</button><h2>make<br>yourself<br>at home.</h2><p>Tap a menu item. Tap the cropped title to go back.</p><p>Drag left/right through projects. From home, drag right for quickplay. Flick a list to keep scrolling.</p><p>Home returns to the menu. Power locks the screen; hold it to turn off. The side button opens playback and volume.</p><p>Hold a project for options. Now playing is a slideshow of Matt’s projects.</p><p>In fullscreen, the corner control reveals Home, controls, lock and exit. No persistent toolbar.</p><p>Keyboard: arrows, Enter, Esc to go back, H for home, F for fullscreen.</p>`;
  overlay.hidden = false;
  overlay.setAttribute('aria-label','How to use the player');
  view.inert = true;
  overlay.querySelector('button').focus();
}
function mediaControls() {
  if(poweredOff) return;
  const focused=document.activeElement?.dataset.overlay || (document.activeElement?.type==='range' ? 'volume' : 'close');
  overlay.classList.add('media-overlay');
  overlay.innerHTML = `<button class="overlay-exit" data-overlay="close">exit</button><h2>now playing</h2>${currentProject ? `<button class="media-art-link" data-overlay="playing" aria-label="Show now playing"><img class="media-art" src="${projectImage(currentProject)}" alt="${currentProject.name} preview"></button><p class="control-title">${currentProject.name}</p><p>${currentProject.kind}</p>` : '<p class="control-title">nothing playing</p>'}${transport('data-overlay')}<label class="volume-control">volume <span>${Math.round(volume*30)}</span><input type="range" min="0" max="1" step=".01" value="${volume}" aria-label="Volume"></label>`;
  overlay.hidden = false;
  overlay.setAttribute('aria-label','Quick project controls');
  view.inert = true;
  (focused==='volume' ? overlay.querySelector('input') : overlay.querySelector(`[data-overlay="${focused}"]`) || overlay.querySelector('button')).focus();
}

view.addEventListener('click',event => {
  if (suppressClick) { suppressClick = false; event.preventDefault(); return; }
  const target = event.target.closest('button');
  if (!target) return;
  if (target.dataset.go) return go(target.dataset.go);
  if (target.dataset.project) return openProject(target.dataset.project);
  if (target.dataset.pin) return pin(target.dataset.pin);
  if (target.dataset.tab) { changeCategory(target.dataset.tab); return; }
  if (target.dataset.transport) return transportAction(target.dataset.transport);
  if (target.dataset.accent) { settings.accent = target.dataset.accent; save('mb-zune-settings',settings); applySettings(); render(false); return; }
  if (target.dataset.setting) {
    const key = target.dataset.setting;
    settings[key] = key === 'body' ? (settings.body === 'black' ? 'platinum' : 'black') : key==='sounds' ? settings.sounds===false : !settings[key];
    save('mb-zune-settings',settings); applySettings(); render(false); return;
  }
  if (target.dataset.action === 'back') back();
  if (target.dataset.action === 'help') help();
  if (target.dataset.action === 'unlock') setLocked(false);
  if (target.dataset.action === 'restart') {sound('boot');boot();}
  if (target.dataset.action === 'shutdown') powerMenu();
  if (target.dataset.action === 'clear') { recent = []; save('mb-zune-recent',recent); notify('history cleared'); }
});
overlay.addEventListener('click',event => {
  const action = event.target.closest('[data-overlay]')?.dataset.overlay;
  if (!action) return;
  if (action === 'close') { closeOverlay(); device.focus({preventScroll:true}); }
  else if(action==='playing') go('nowplaying');
  else if(action==='pin') { const id=overlay.dataset.project;closeOverlay();pin(id); }
  else if(action==='explore') { const id=overlay.dataset.project;closeOverlay();openProject(id); }
  else if(action==='shutdown') shutdown();
  else transportAction(action);
});
overlay.addEventListener('input',event=>{
  if(event.target.type!=='range') return;
  volume=Number(event.target.value);settings.volume=volume;save('mb-zune-settings',settings);
  event.target.previousElementSibling.textContent=Math.round(volume*30);
});
overlay.addEventListener('change',event=>{if(event.target.type==='range') sound('tap');});
$('#home').addEventListener('click',home);
function togglePower(){if(poweredOff) return boot();closeOverlay();setLocked(!locked);}
$('#power').addEventListener('click',() => {if(powerHeld){powerHeld=false;return;}togglePower();});
$('#power').addEventListener('pointerdown',()=>{powerHeld=false;powerHold=setTimeout(()=>{powerHeld=true;powerMenu();},850);});
['pointerup','pointercancel','pointerleave'].forEach(event=>$('#power').addEventListener(event,()=>clearTimeout(powerHold)));
$('#media').addEventListener('click',mediaControls);
$('#immerse').addEventListener('click',enterImmersive);
immersiveControls.addEventListener('click',event => {
  const action = event.target.closest('[data-control]')?.dataset.control;
  const reveal=immersiveControls.querySelector('[data-control="show"]');
  if(action==='show'){reveal.setAttribute('aria-expanded',String(reveal.getAttribute('aria-expanded')!=='true'));return;}
  reveal.setAttribute('aria-expanded','false');
  if (action === 'exit') exitImmersive();
  if (action === 'back') back();
  if (action === 'home') home();
  if (action === 'media') mediaControls();
  if (action === 'power') togglePower();
});
$('.skip').addEventListener('click',event => {
  event.preventDefault();
  device.focus({preventScroll:false});
});
function pivot(delta) {
  if (locked || !overlay.hidden) return;
  if ((route.page==='home' && delta<0) || (route.page==='quickplay' && delta>0)) return go(route.page==='home' ? 'quickplay' : 'home');
  if (route.page === 'projects' && !route.id) {
    const tabs = categories;
    changeCategory(tabs[(tabs.indexOf(category)+delta+tabs.length)%tabs.length],delta);
  }
}
function clearPanorama() {
  if (!panorama) return;
  const active = panorama;
  panorama = null;
  active.panels.forEach(({el,neighbor})=>{
    el.getAnimations().forEach(animation=>animation.cancel());
    if(neighbor) el.remove(); else el.style.transform='';
  });
  active.headers.forEach(el=>{el.style.transform='';});
  view.classList.remove('is-dragging');
}
function startPanorama() {
  clearPanorama();
  const tabs=categories;
  const projectsView=route.page==='projects' && !route.id;
  if(projectsView && tabs.length<2) return;
  if(!projectsView && !['home','quickplay'].includes(route.page)) return;
  const host=projectsView ? $('.pivot-viewport') : view;
  const current=projectsView ? host.querySelector('.project-panel') : view.firstElementChild;
  const width=host.clientWidth;
  const panels=[{el:current,offset:0}];
  const choices=projectsView ? [-1,1] : [route.page==='home' ? -1 : 1];
  choices.forEach(offset=>{
    const html=projectsView ? projectPanel(tabs[(tabs.indexOf(category)+offset+tabs.length)%tabs.length]) : route.page==='home' ? quickplayScreen() : rootScreen();
    const template=document.createElement('template');
    template.innerHTML=html;
    const el=template.content.firstElementChild;
    el.classList.add('panorama-neighbor');
    el.inert=true;
    el.setAttribute('aria-hidden','true');
    host.append(el);
    panels.push({el,offset,neighbor:true});
  });
  panorama={panels,width,projectsView,headers:projectsView ? [...view.querySelectorAll('.screen-back,.pivots')] : []};
  view.classList.add('is-dragging');
  return panorama;
}
function movePanorama(dx) {
  const p=panorama;
  if(!p) return;
  const valid=p.panels.some(panel=>panel.offset===-Math.sign(dx));
  p.dx=valid ? dx : rubberBand(dx,p.width);
  p.panels.forEach(({el,offset})=>{el.style.transform=`translate3d(${p.dx+offset*p.width}px,0,0)`;});
  p.headers.forEach((el,i)=>{el.style.transform=`translateX(${p.dx*(i ? .22 : .08)}px)`;});
}
function resumePanorama() {
  const p=panorama;
  if(!p?.settling) return false;
  const current=p.panels.find(panel=>!panel.neighbor).el;
  const transform=getComputedStyle(current).transform;
  const offset=transform==='none' ? 0 : new DOMMatrixReadOnly(transform).m41;
  // Freeze the presented position BEFORE cancelling WAAPI's fill transform.
  p.panels.forEach(({el,offset:slot})=>{
    el.style.transform=`translateX(${offset+slot*p.width}px)`;
    el.getAnimations().forEach(animation=>animation.cancel());
  });
  p.dx=offset;p.settling=false;p.regrab=true;
  gesture.offset=offset;gesture.axis='x';
  suppressClick=true;
  return true;
}
function finishPanorama(velocity) {
  const p=panorama;
  if(!p) return;
  const sign=-Math.sign(p.dx);
  const advance=p.panels.some(panel=>panel.offset===sign) && shouldAdvance(p.dx,velocity,p.width,p.regrab ? .5 : .24);
  p.settling=true;
  const end=advance ? -sign*p.width : 0;
  const duration=settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300;
  const animations=p.panels.map(({el,offset})=>el.animate([
    {transform:`translateX(${p.dx+offset*p.width}px)`},
    {transform:`translateX(${end+offset*p.width}px)`}
  ],{duration,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'}));
  Promise.all(animations.map(animation=>animation.finished)).then(()=>{
    if(panorama!==p) return;
    if(!advance){clearPanorama();return;}
    if(p.projectsView){
      clearPanorama();
      const tabs=categories;
      category=tabs[(tabs.indexOf(category)+sign+tabs.length)%tabs.length];
      $('.pivot-viewport').innerHTML=projectPanel();
      updateCategoryLabels();
      selectedIndex=0;
    }else{
      panoramaNavigation=true;
      // Commit URL, route and DOM in one task. Waiting for hashchange exposed
      // one frame of the old pane after removing its outgoing transform.
      history.pushState(null,'',`#/${route.page==='home' ? 'quickplay' : 'home'}`);
      routeChanged();
    }
  }).catch(()=>{});
}
function coastScroll(el,velocity) {
  cancelAnimationFrame(scrollFrame);
  const start=performance.now();
  let previous=start;
  function frame(now){
    if(!el.isConnected) return;
    const speed=coast(velocity,now-start);
    const position=el.scrollTop;
    el.scrollTop+=speed*(now-previous);
    previous=now;
    if(Math.abs(speed)>.015 && el.scrollTop!==position) scrollFrame=requestAnimationFrame(frame);
  }
  scrollFrame=requestAnimationFrame(frame);
}
// A second finger is zoom, never navigation or a long press.
document.addEventListener('pointerdown',event => {
  if (event.pointerType === 'touch' && !event.isPrimary) {
    gesture = null;
    clearPanorama();
    clearTimeout(holdTimer);
    suppressClick = true;
  }
},true);
screen.addEventListener('pointerdown',event => {
  if (!event.isPrimary || event.button !== 0 || !overlay.hidden || !view.contains(event.target)) return;
  cancelAnimationFrame(scrollFrame);
  const scale=screen.getBoundingClientRect().width/screen.clientWidth;
  const scroller=event.target.closest('.content-scroll,.detail-scroll,.quickplay-screen,.home-screen');
  gesture = {x:event.clientX,y:event.clientY,id:event.pointerId,scale,scroller,scroll:scroller?.scrollTop || 0,lastX:event.clientX,lastY:event.clientY,time:event.timeStamp,vx:0,vy:0,type:event.pointerType};
  if(resumePanorama()){screen.setPointerCapture(event.pointerId);return;}
  clearPanorama();
  const id = event.target.closest('[data-project]')?.dataset.project;
  suppressClick = false;
  if (id) holdTimer = setTimeout(() => { suppressClick = true; projectOptions(id); },650);
});
screen.addEventListener('pointermove',event => {
  const g=gesture;
  if(!g || event.pointerId!==g.id) return;
  const dx=(event.clientX-g.x)/g.scale+(g.offset || 0),dy=(event.clientY-g.y)/g.scale;
  const elapsed=Math.max(1,event.timeStamp-g.time);
  g.vx=(event.clientX-g.lastX)/g.scale/elapsed;
  g.vy=(g.lastY-event.clientY)/g.scale/elapsed;
  g.lastX=event.clientX;g.lastY=event.clientY;g.time=event.timeStamp;
  if(Math.hypot(dx,dy)>8) clearTimeout(holdTimer);
  if(!g.axis && Math.hypot(dx,dy)>8){
    g.axis=Math.abs(dx)>Math.abs(dy)*1.2 ? 'x' : 'y';
    if(g.axis==='x' && !locked) startPanorama();
    if(g.axis==='x' || (g.axis==='y' && (locked || g.type==='mouse'))) screen.setPointerCapture(event.pointerId);
  }
  if(g.axis==='x' && panorama){event.preventDefault();suppressClick=true;movePanorama(dx);}
  else if(g.axis==='y' && locked){event.preventDefault();suppressClick=true;view.firstElementChild.style.transform=`translateY(${Math.min(0,dy)}px)`;}
  else if(g.axis==='y' && g.type==='mouse' && g.scroller){event.preventDefault();suppressClick=true;g.scroller.scrollTop=g.scroll-dy;}
});
screen.addEventListener('pointercancel',() => { gesture = null; clearPanorama();clearTimeout(holdTimer); });
screen.addEventListener('pointerup',event => {
  clearTimeout(holdTimer);
  if (!gesture || event.pointerId !== gesture.id) return;
  const g=gesture;
  const dy=(event.clientY-g.y)/g.scale;
  gesture = null;
  const fresh=event.timeStamp-g.time<100;
  if(locked){
    view.firstElementChild.style.transform='';
    if(dy < -50 || (dy < -15 && g.vy>.45)){suppressClick=true;setLocked(false);}
    return;
  }
  if(panorama) finishPanorama(fresh ? g.vx : 0);
  if(g.axis==='y' && g.type==='mouse' && g.scroller) coastScroll(g.scroller,fresh ? g.vy : 0);
});
view.addEventListener('focusin',event => {
  const items = navItems();
  const index = items.indexOf(event.target);
  if (index < 0) return;
  selectedIndex = index;
  items.forEach((item,i) => item.classList.toggle('selected',i===index));
});
view.addEventListener('contextmenu',event=>{
  const id=event.target.closest('[data-project]')?.dataset.project;
  if(id){event.preventDefault();projectOptions(id);}
});
document.addEventListener('keydown',event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.toLowerCase() === 'f' && overlay.hidden) {
    event.preventDefault();
    if (immersive) exitImmersive(); else enterImmersive();
    return;
  }
  if (!overlay.hidden && event.key === 'Tab') {
    const controls = [...overlay.querySelectorAll('button,a[href],input')];
    const index = controls.indexOf(document.activeElement);
    if (event.shiftKey && index <= 0) { event.preventDefault(); controls.at(-1)?.focus(); }
    else if (!event.shiftKey && (index < 0 || index === controls.length-1)) { event.preventDefault(); controls[0]?.focus(); }
    return;
  }
  if(event.key==='Escape' && !overlay.hidden){event.preventDefault();closeOverlay();device.focus({preventScroll:true});return;}
  if(/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
  if (event.key === 'Escape' && immersive && overlay.hidden && !locked) {
    event.preventDefault(); exitImmersive(); return;
  }
  if(poweredOff) return;
  if (event.key === 'Escape' || event.key === 'Backspace') { event.preventDefault(); return back(); }
  if (event.key.toLowerCase() === 'h') { event.preventDefault(); return home(); }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); return pivot(event.key==='ArrowRight'?1:-1); }
  if (locked || !overlay.hidden) return;
  const items = navItems();
  if (!items.length) return;
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault();
    const focusedIndex = items.indexOf(document.activeElement);
    selectedIndex = focusedIndex < 0 ? (event.key==='ArrowDown' ? 0 : items.length-1) : (focusedIndex + (event.key==='ArrowDown'?1:-1)+items.length)%items.length;
    items[selectedIndex].focus({preventScroll:true});
    items[selectedIndex].scrollIntoView({block:'nearest',behavior:'auto'});
  } else if (event.key === 'Enter' && !event.target.closest('a,button')) {
    event.preventDefault(); items[Math.min(selectedIndex,items.length-1)]?.click();
  }
});
function routeChanged() {
  const previousRoute = route;
  route = parseRoute(location.hash);
  if (route.id) {
    const savedOrigin = history.state?.zuneOrigin;
    if (projectParents.includes(savedOrigin)) projectOrigin = savedOrigin;
    else if (previousRoute.page === 'quickplay' || previousRoute.page==='nowplaying') projectOrigin = previousRoute.page;
    else if (!previousRoute.id) projectOrigin = 'projects';
    history.replaceState({...history.state,zuneOrigin:projectOrigin},'');
    currentProject=getProject(route.id); recent=addRecent(recent,route.id); save('mb-zune-recent',recent);
  }
  closeOverlay(); locked = false; render(); direction = 'enter';
}
window.addEventListener('hashchange',routeChanged);
function clock() {
  const date = new Date();
  const time = date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
  $('#screen-clock').textContent = time;
  if (locked && $('.lock-time')) {
    $('.lock-time').textContent = time;
    $('.lock-date').textContent = date.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
  }
}
if (route.id) {
  currentProject = getProject(route.id);
  recent = addRecent(recent,route.id);
  save('mb-zune-recent',recent);
}
clock(); setInterval(clock,1000);
render(false);
boot();
setInterval(()=>{
  const now=performance.now();
  if(playing && !document.hidden && !poweredOff){
    trackElapsed+=Math.min(.5,(now-trackUpdated)/1000);
    if(trackElapsed>=20) changeTrack(1);
    const progress=view.querySelector('.track-progress');
    if(progress){progress.setAttribute('aria-valuenow',Math.floor(trackElapsed));progress.firstElementChild.style.width=`${trackElapsed*5}%`;}
  }
  trackUpdated=now;
},200);

import {projects,socials,parseRoute,filteredProjects,togglePin,addRecent} from './collection.js';

const $ = (selector) => document.querySelector(selector);
const view = $('#view');
const screen = $('#screen');
const overlay = $('#overlay');
const device = $('#player');
const navItems = () => [...view.querySelectorAll('[data-nav]')].filter(el=>!el.closest('[inert]'));
function load(key,fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function save(key,value) { try { localStorage.setItem(key,JSON.stringify(value)); } catch { /* Private browsing still works in memory. */ } }
const validIds = value => Array.isArray(value) ? value.filter(id => projects.some(p => p.id === id)) : [];
let pins = validIds(load('mb-zune-pins',['earthquake','bufopedia']));
let recent = validIds(load('mb-zune-recent',[]));
let settings = load('mb-zune-settings',{});
if (!settings || typeof settings !== 'object' || Array.isArray(settings)) settings = {};
let category = 'all';
let route = parseRoute(location.hash);
let locked = false;
let direction = 'enter';
let currentProject = projects.find(p => p.id === recent[0]) || projects[0];
let selectedIndex = 0;
let toastTimer;
let holdTimer;
let suppressClick = false;
let immersive = false;
let nativeFullscreen = false;
let projectOrigin = history.state?.zuneOrigin === 'quickplay' ? 'quickplay' : 'projects';
let lockScroll = [];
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
  // Mobile innerWidth/innerHeight can include overflow from the previous size.
  // Root client dimensions stay tied to the actual layout viewport.
  const viewport = document.documentElement;
  const scale = Math.min(1.1,(viewport.clientWidth-32)/318,(viewport.clientHeight-96)/606);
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
fitPlayer();
const projectImage = project => `/images/${project.image}`;
const external = (url,label,classes='screen-action') => `<a class="${classes}" href="${url}" target="${url.startsWith('mailto:') ? '_self' : '_blank'}" rel="noopener noreferrer">${label}</a>`;
const parentLabel = text => `<button class="screen-back" data-action="back" aria-label="Go back to ${route.id ? projectOrigin : 'home'}">${text}</button>`;
const title = text => `<h2 class="screen-title" tabindex="-1">${text}</h2>`;
const header = text => parentLabel('matt bergland') + title(text);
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
  const next = route.id ? `#/${projectOrigin}` : '#/home';
  if (location.hash === next) render(); else location.hash = next;
}
function home() {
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
  return `<div class="home-screen"><button class="quick-rail" data-go="quickplay" aria-label="Open quickplay">${[...new Set([...pins,...projects.map(p=>p.id)])].slice(0,5).map(id=>`<img src="${projectImage(getProject(id))}" alt="">`).join('')}</button><p class="owner-label">matt bergland</p><div class="home-menu">${['projects','about','socials','events','writing','settings'].map((page,i)=>`<button class="home-item ${i===0?'selected':''}" data-go="${page}" data-nav>${page}</button>`).join('')}</div><p class="home-subtitle">a personal collection.</p></div>`;
}
function projectList() {
  return `${header('projects')}<div class="pivots" role="group" aria-label="Project category">${['all','useful','playful'].map(tab=>`<button data-tab="${tab}" class="${category===tab?'active':''}" aria-pressed="${category===tab}">${tab}</button>`).join('')}</div><div class="pivot-viewport">${projectPanel()}</div>`;
}
function projectPanel() {
  return `<div class="content-scroll project-panel" aria-label="${category} projects">${filteredProjects(category).map((p,i)=>`<button class="project-row ${i===0?'selected':''}" data-project="${p.id}" data-nav aria-label="Open ${p.name}"><img src="${projectImage(p)}" alt=""><span><strong>${p.name}</strong><small>${p.kind}</small></span>${pins.includes(p.id)?'<span class="row-pin" aria-label="Pinned">◆</span>':''}</button>`).join('')}<p class="settings-footnote">press and hold a project to pin it.</p></div>`;
}
function changeCategory(next,delta) {
  if (next === category) return;
  const tabs = ['all','useful','playful'];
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
  view.querySelectorAll('[data-tab]').forEach(button=>{
    const active = button.dataset.tab === category;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',active);
  });
  if (hadFocus) incoming.querySelector('button')?.focus({preventScroll:true});
  const reduced = settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) { outgoing.remove(); return; }
  const timing = {duration:300,easing:'cubic-bezier(.2,.8,.2,1)'};
  incoming.animate([{transform:`translateX(${sign*100}%)`},{transform:'translateX(0)'}],timing);
  outgoing.animate([{transform:'translateX(0)'},{transform:`translateX(${-sign*100}%)`}],timing).finished.then(()=>outgoing.remove()).catch(()=>outgoing.remove());
  view.querySelector('.pivots').animate([{transform:`translateX(${sign*24}px)`},{transform:'translateX(0)'}],timing);
  view.querySelector('.screen-title').animate([{transform:`translateX(${sign*9}px)`},{transform:'translateX(0)'}],timing);
}
function projectDetail(project) {
  const projectLink = project.unavailable ? '<p class="detail-note">Website temporarily unavailable.</p>' : external(project.url,'open project');
  return `${parentLabel(projectOrigin)}<div class="detail-scroll"><h2 class="detail-title" tabindex="-1">${project.name.toLowerCase()}</h2><img class="detail-image" src="${projectImage(project)}" alt="${project.name} website preview"><div class="detail-copy"><p class="screen-tag">${project.kind}</p><p class="body-copy">${project.description}</p><p class="detail-note">${project.note}</p><div class="detail-actions">${projectLink}<button class="screen-action secondary-action" data-pin="${project.id}" aria-pressed="${pins.includes(project.id)}">${pins.includes(project.id)?'− unpin from quickplay':'+ pin to quickplay'}</button></div></div></div>`;
}
function aboutScreen() {
  return `${header('about')}<div class="content-scroll"><img class="portrait-about" src="/bioimage.jpeg" alt="Matt at a café"><h3 class="about-name">Matt Bergland</h3><p class="about-role">marketing at cognition / san francisco</p><div class="body-copy about-body"><p>Good things tend to happen in person.</p><p>I’m a marketer and community builder based in San Francisco. My work brings together people, events, and technology. These days, that’s at Cognition.</p><p>Outside of work: side projects, internet rabbit holes, and ideas that turn into something.</p></div>${external('https://cognition.ai','cognition')}${external('mailto:hello@mattberg.land','say hello')}</div>`;
}
function socialScreen() { return `${header('socials')}<div class="content-scroll">${socials.map(s=>external(s.url,`<span class="social-symbol" aria-hidden="true">${s.symbol}</span><span class="social-text"><strong>${s.name.toLowerCase()}</strong><small>${s.handle}</small></span>`,'social-row')).join('')}</div>`; }
function eventsScreen() {
  return `${header('events')}<div class="content-scroll"><p class="empty-label">no public events right now</p><h3 class="event-title">Let’s meet in person.</h3>${external('mailto:hello@mattberg.land?subject=Let%E2%80%99s%20get%20together','get in touch')}<div class="event-art" aria-hidden="true"><span>good things.<br>in person.</span></div><p class="body-copy">Dinners, meetups, and gatherings. More soon.</p></div>`;
}
function writingScreen() { return `${header('writing')}<div class="content-scroll"><div class="writing-art">people.<br>places.<br><em>possibilities.</em></div><p class="body-copy">Follow along for future notes on community, people, and possibilities.</p>${external('https://mattbergland.substack.com','follow on substack')}</div>`; }
function quickplayScreen() {
  return `<div class="quickplay-screen"><div class="quickplay-header"><h2 tabindex="-1">quickplay</h2><button data-go="home">home</button></div><h3 class="quick-label">pins</h3>${pins.length?`<div class="tile-grid">${pins.map(id=>tile(getProject(id))).join('')}</div>`:'<p class="quick-empty">Pin a project to keep it close.</p>'}<h3 class="quick-label">history</h3>${recent.length?`<div class="tile-grid">${recent.map(id=>tile(getProject(id))).join('')}</div>`:'<p class="quick-empty">Recently explored projects appear here.</p>'}<h3 class="quick-label">new</h3><div class="tile-grid">${projects.filter(p=>!pins.includes(p.id)&&!recent.includes(p.id)).map(tile).join('') || '<p class="quick-empty">You’re all caught up.</p>'}</div><button class="now-project" data-project="${currentProject.id}" data-nav><img src="${projectImage(currentProject)}" alt=""><span><small>NOW EXPLORING</small>${currentProject.name}</span></button></div>`;
}
function settingsScreen() {
  const accent = settings.accent || 'orange';
  return `${header('settings')}<div class="content-scroll"><p class="settings-label">highlight color</p><div class="color-options" role="group" aria-label="Highlight color">${Object.entries({orange:'#ed683f',pink:'#e44d9c',blue:'#54c9e7',green:'#a2d367'}).map(([name,color])=>`<button style="--swatch:${color}" data-accent="${name}" aria-label="${name}" aria-pressed="${accent===name}"></button>`).join('')}</div><p class="settings-label">your player</p><button class="setting-toggle" data-setting="body"><span>finish</span><span>${settings.body==='black'?'black':'platinum'}</span></button><button class="setting-toggle" data-setting="motion"><span>reduced motion</span><span>${settings.motion?'on':'off'}</span></button><button class="setting-toggle" data-action="clear"><span>clear history</span><span>reset</span></button><p class="settings-label">about this collection</p><p class="body-copy">mattberg.land<br>personal collection · v1.0</p><p class="settings-footnote">Inspired by the Microsoft Zune HD, 2009.<br>Rebuilt for the web. Not affiliated with Microsoft.<br><br>Settings and pins are saved on this browser. No account needed.</p><button class="screen-action secondary-action" data-action="help">how to use</button></div>`;
}
function lockScreen() {
  const date = new Date();
  return `<div class="lock-screen"><p class="lock-time">${date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}</p><p class="lock-date">${date.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</p><button class="unlock" data-action="unlock">swipe up or tap to unlock</button></div>`;
}
function render(focus=true) {
  screen.querySelectorAll('.view-outgoing').forEach(el=>el.remove());
  view.getAnimations().forEach(animation=>animation.cancel());
  const animate = focus && view.firstElementChild && !settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const outgoing = animate ? view.cloneNode(true) : null;
  if (outgoing) {
    outgoing.removeAttribute('id');
    outgoing.className = 'view view-outgoing';
    outgoing.setAttribute('aria-hidden','true');
    outgoing.inert = true;
    view.before(outgoing);
  }
  screen.classList.toggle('is-locked',locked);
  const functions = {home:rootScreen,projects:projectList,about:aboutScreen,socials:socialScreen,events:eventsScreen,writing:writingScreen,quickplay:quickplayScreen,settings:settingsScreen};
  const project = route.id && getProject(route.id);
  view.innerHTML = locked ? lockScreen() : project ? projectDetail(project) : functions[route.page]();
  view.classList.remove('enter','back');
  if (animate) {
    const sign = direction === 'back' ? -1 : 1;
    view.animate([{opacity:0,transform:`perspective(1000px) rotateY(${sign*7}deg) translateX(${sign*20}px)`},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.16,1,.3,1)'});
    outgoing.animate([{opacity:1,transform:'none'},{opacity:0,transform:`translateX(${-sign*16}px)`}],{duration:160,easing:'ease-out'}).finished.then(()=>outgoing.remove()).catch(()=>outgoing.remove());
  }
  selectedIndex = 0;
  screen.setAttribute('aria-label',locked ? 'Player locked' : `${project ? project.name : route.page} screen`);
  document.title = `${project ? project.name : route.page==='home'?'A personal collection':route.page} — Matt Bergland`;
  if (focus) {
    const target = view.querySelector('h2') || view.querySelector('[data-nav]') || view.querySelector('button');
    if (target) target.focus({preventScroll:true});
  }
}
function openProject(id) {
  const project = getProject(id);
  if (!project) return;
  if (route.page === 'quickplay') projectOrigin = 'quickplay';
  else if (!route.id) projectOrigin = 'projects';
  currentProject = project;
  recent = addRecent(recent,id);
  save('mb-zune-recent',recent);
  go('projects',id);
}
function closeOverlay() { overlay.hidden = true; overlay.innerHTML = ''; overlay.classList.remove('media-overlay'); view.inert = false; }
function help() {
  overlay.classList.remove('media-overlay');
  overlay.innerHTML = `<button class="overlay-exit" data-overlay="close">exit</button><h2>make<br>yourself<br>at home.</h2><p>Tap any menu item to explore. Tap the cropped title at the top to go back.</p><p>Swipe left or right to change project categories. From home, swipe right for quickplay.</p><p>The hardware button below the screen takes you home. The top button locks the screen.</p><p>Hold a project to pin it. The side button opens quick controls.</p><p>Keyboard: up/down to move, Enter to open, Esc to go back, H for home, left/right to switch views, F for fullscreen.</p>`;
  overlay.hidden = false;
  overlay.setAttribute('aria-label','How to use the player');
  view.inert = true;
  overlay.querySelector('button').focus();
}
function mediaControls() {
  overlay.classList.add('media-overlay');
  overlay.innerHTML = `<button class="overlay-exit" data-overlay="close">exit</button><h2>now exploring</h2><img class="media-art" src="${projectImage(currentProject)}" alt="${currentProject.name} preview"><p class="control-title">${currentProject.name}</p><p>${currentProject.kind}</p><div class="media-buttons"><button data-overlay="previous" aria-label="Previous project"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M19 5L8 12l11 7z"/></svg></button><button data-overlay="open" aria-label="Explore ${currentProject.name}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button><button data-overlay="next" aria-label="Next project"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M5 5l11 7-11 7z"/></svg></button></div>`;
  overlay.hidden = false;
  overlay.setAttribute('aria-label','Quick project controls');
  view.inert = true;
  overlay.querySelector('button').focus();
}

view.addEventListener('click',event => {
  if (suppressClick) { suppressClick = false; event.preventDefault(); return; }
  const target = event.target.closest('button');
  if (!target) return;
  if (target.dataset.go) return go(target.dataset.go);
  if (target.dataset.project) return openProject(target.dataset.project);
  if (target.dataset.pin) return pin(target.dataset.pin);
  if (target.dataset.tab) { changeCategory(target.dataset.tab); return; }
  if (target.dataset.accent) { settings.accent = target.dataset.accent; save('mb-zune-settings',settings); applySettings(); render(false); return; }
  if (target.dataset.setting) {
    const key = target.dataset.setting;
    settings[key] = key === 'body' ? (settings.body === 'black' ? 'platinum' : 'black') : !settings[key];
    save('mb-zune-settings',settings); applySettings(); render(false); return;
  }
  if (target.dataset.action === 'back') back();
  if (target.dataset.action === 'help') help();
  if (target.dataset.action === 'unlock') setLocked(false);
  if (target.dataset.action === 'clear') { recent = []; save('mb-zune-recent',recent); notify('history cleared'); }
});
overlay.addEventListener('click',event => {
  const action = event.target.closest('[data-overlay]')?.dataset.overlay;
  if (!action) return;
  if (action === 'close') { closeOverlay(); device.focus({preventScroll:true}); }
  else if (action === 'open') openProject(currentProject.id);
  else {
    const index = projects.findIndex(p => p.id === currentProject.id);
    currentProject = projects[(index+(action==='next'?1:-1)+projects.length)%projects.length];
    mediaControls();
  }
});
$('#home').addEventListener('click',home);
$('#power').addEventListener('click',() => { closeOverlay(); setLocked(!locked); });
$('#media').addEventListener('click',mediaControls);
$('#immerse').addEventListener('click',enterImmersive);
immersiveControls.addEventListener('click',event => {
  const action = event.target.closest('[data-control]')?.dataset.control;
  if (action === 'exit') exitImmersive();
  if (action === 'back') back();
  if (action === 'home') home();
  if (action === 'media') mediaControls();
  if (action === 'power') { closeOverlay(); setLocked(!locked); }
});
$('.skip').addEventListener('click',event => {
  event.preventDefault();
  device.focus({preventScroll:false});
});
function pivot(delta) {
  if (locked || !overlay.hidden) return;
  if (route.page === 'home' || route.page === 'quickplay') return go(route.page === 'home' ? 'quickplay' : 'home');
  if (route.page === 'projects' && !route.id) {
    const tabs = ['all','useful','playful'];
    changeCategory(tabs[(tabs.indexOf(category)+delta+tabs.length)%tabs.length],delta);
  }
}
let gesture;
// A second finger is zoom, never navigation or a long press.
document.addEventListener('pointerdown',event => {
  if (event.pointerType === 'touch' && !event.isPrimary) {
    gesture = null;
    clearTimeout(holdTimer);
    suppressClick = true;
  }
},true);
screen.addEventListener('pointerdown',event => {
  if (!event.isPrimary || event.button !== 0) return;
  gesture = {x:event.clientX,y:event.clientY,id:event.pointerId};
  const id = event.target.closest('[data-project]')?.dataset.project;
  suppressClick = false;
  if (id) holdTimer = setTimeout(() => { suppressClick = true; pin(id); },650);
});
screen.addEventListener('pointermove',event => {
  if (gesture && Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>10) clearTimeout(holdTimer);
});
screen.addEventListener('pointercancel',() => { gesture = null; clearTimeout(holdTimer); });
screen.addEventListener('pointerup',event => {
  clearTimeout(holdTimer);
  if (!gesture || event.pointerId !== gesture.id) return;
  const dx = event.clientX-gesture.x,dy = event.clientY-gesture.y;
  gesture = null;
  if (locked && dy < -50) { suppressClick = true; return setLocked(false); }
  if (Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.5) { suppressClick = true; pivot(dx<0?1:-1); }
});
view.addEventListener('focusin',event => {
  const items = navItems();
  const index = items.indexOf(event.target);
  if (index < 0) return;
  selectedIndex = index;
  items.forEach((item,i) => item.classList.toggle('selected',i===index));
});
document.addEventListener('keydown',event => {
  if (event.ctrlKey || event.metaKey || event.altKey || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
  if (event.key.toLowerCase() === 'f' && overlay.hidden) {
    event.preventDefault();
    if (immersive) exitImmersive(); else enterImmersive();
    return;
  }
  if (!overlay.hidden && event.key === 'Tab') {
    const controls = [...overlay.querySelectorAll('button,a[href]')];
    const index = controls.indexOf(document.activeElement);
    if (event.shiftKey && index <= 0) { event.preventDefault(); controls.at(-1)?.focus(); }
    else if (!event.shiftKey && (index < 0 || index === controls.length-1)) { event.preventDefault(); controls[0]?.focus(); }
    return;
  }
  if (event.key === 'Escape' && immersive && overlay.hidden && !locked) {
    event.preventDefault(); exitImmersive(); return;
  }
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
window.addEventListener('hashchange',() => {
  const previousRoute = route;
  route = parseRoute(location.hash);
  if (route.id) {
    const savedOrigin = history.state?.zuneOrigin;
    if (savedOrigin === 'quickplay' || savedOrigin === 'projects') projectOrigin = savedOrigin;
    else if (previousRoute.page === 'quickplay') projectOrigin = 'quickplay';
    else if (!previousRoute.id) projectOrigin = 'projects';
    history.replaceState({...history.state,zuneOrigin:projectOrigin},'');
    currentProject=getProject(route.id); recent=addRecent(recent,route.id); save('mb-zune-recent',recent);
  }
  closeOverlay(); locked = false; render(); direction = 'enter';
});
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

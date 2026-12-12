export const projects = [
  {id:'devin-lounge-aie-code-summit-2026',name:'Devin Lounge',category:'events',kind:'AIE Code Summit 2026',image:'devin-lounge-aie-code-summit-2026.jpg',color:'#657da8',description:'Devin Lounge at AIE Code Summit 2026.'},
  {id:'pylon-devin-wall-installation-2026',name:'Pylon × Devin',category:'installations',kind:'wall installation · 2026',image:'pylon-devin-wall-installation-2026.jpg',color:'#4e57a5',description:'Pylon × Devin wall installation, 2026.'},
  {id:'ioi-2026',name:'IOI 2026',category:'events',kind:'event · 2026',image:'ioi-2026.jpg',color:'#747b81',description:'IOI 2026.'},
  {id:'nyc-community-meetup-2026',name:'NYC Community Meetup',category:'events',kind:'event · 2026',image:'nyc-community-meetup-2026.jpg',color:'#92724e',description:'NYC Community Meetup 2026.'},
  {id:'executive-dinner-2026',name:'Executive Dinner',category:'events',kind:'event · 2026',image:'executive-dinner-2026.jpg',color:'#a08762',description:'Executive Dinner 2026.'},
];
export const socials = [
  {name:'X / Twitter',handle:'@mattbergland',url:'https://x.com/mattbergland',symbol:'𝕏'},
  {name:'LinkedIn',handle:'mattbergland',url:'https://linkedin.com/in/mattbergland',symbol:'in'},
  {name:'Instagram',handle:'@mattbergland',url:'https://instagram.com/mattbergland',symbol:'◎'},
  {name:'YouTube',handle:'@mattbergland',url:'https://youtube.com/@mattbergland',symbol:'yt'},
  {name:'Email',handle:'hello@mattberg.land',url:'mailto:hello@mattberg.land',symbol:'@'},
];
export const screens = ['projects','about','socials','events','writing','settings','nowplaying'];
export function parseRoute(hash) {
  if (hash === '#blog') return {page:'writing',id:null};
  const path = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (!path.length || path[0] === 'home') return {page:'home',id:null};
  if (path[0] === 'quickplay') return {page:'quickplay',id:null};
  if (!screens.includes(path[0])) return {page:'home',id:null};
  const project = path[0] === 'projects' && projects.find(p => p.id === path[1]);
  return {page:path[0],id:project ? project.id : null};
}
export function filteredProjects(category) { return projects.filter(p => category === 'all' || p.category === category); }
export function togglePin(pins,id) { return projects.some(p => p.id === id) ? (pins.includes(id) ? pins.filter(p => p !== id) : [...pins,id]) : pins; }
export function addRecent(recent,id) { return projects.some(p => p.id === id) ? [id,...recent.filter(p => p !== id)].slice(0,5) : recent; }

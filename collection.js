export const projects = [
  {id:'earthquake',name:'Earthquake WTF',category:'useful',kind:'real-time data',url:'https://earthquake.wtf',image:'earthquake.png',color:'#638899',description:'Wait… was that an earthquake? A real-time look at the ground moving beneath our feet.',note:'A very San Francisco side project.'},
  {id:'bufopedia',name:'Bufopedia',category:'playful',kind:'internet culture',url:'https://bufopedia.com',unavailable:true,image:'bufopedia.png',color:'#8f9c60',description:'A home for the internet’s most expressive little frogs. A community collection of iconic bufos.',note:'A rabbit hole with a lot of frogs.'},
  {id:'signingpics',name:'Signing.pics',category:'useful',kind:'creative tool',url:'https://www.signing.pics',image:'signingpics.png',color:'#c28365',description:'Your next chapter deserves an announcement. Make an image for a new job, internship, or school acceptance.',note:'Big news. Signing-day energy.'},
  {id:'inspireupon',name:'InspireUpon',category:'playful',kind:'side project',url:'https://inspireupon.com',image:'inspireupon.png',color:'#8b83a0',description:'One of my side projects.',note:'The current website is FounderJourney: The SF Dream.'},
  {id:'courtrenter',name:'CourtRenter',category:'useful',kind:'bay area basketball',url:'https://courtrenter.com',image:'courtrenter.png',color:'#58877b',description:'Request a basketball court rental in the Bay Area. Find a court for your next game.',note:'The best part happens offline.'},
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

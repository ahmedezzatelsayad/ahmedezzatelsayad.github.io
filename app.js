(()=>{const q=s=>document.querySelector(s);
const btn=q('#menubtn'),nav=q('#mainnav');
function closeNav(){if(!nav)return;nav.classList.remove('open');btn&&btn.setAttribute('aria-expanded','false')}
btn?.addEventListener('click',()=>{const open=nav.classList.toggle('open');btn.setAttribute('aria-expanded',String(open));if(open)nav.querySelector('a')?.focus()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav?.classList.contains('open')){closeNav();btn?.focus()}});
nav?.addEventListener('click',e=>{if(e.target.closest('a'))closeNav()});
const head=q('#sitehead');
addEventListener('scroll',()=>{head?.classList.toggle('shrunk',scrollY>120)},{passive:true});
})();

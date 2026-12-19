document.querySelectorAll('.filter').forEach(b=>b.onclick=()=>{document.querySelectorAll('.filter').forEach(x=>x.classList.remove('on'));b.classList.add('on');document.querySelectorAll('.work').forEach(w=>w.style.display=b.dataset.f=='الكل'||w.dataset.cat==b.dataset.f?'':'none')});
const f=document.getElementById('lead');if(f)f.onsubmit=e=>{e.preventDefault();let d=new FormData(f);localStorage.setItem('agencyLead',JSON.stringify(Object.fromEntries(d)));document.getElementById('ok').textContent='اتحفظ طلبك على الجهاز، وهنفتح واتساب للتأكيد.';window.open('https://wa.me/201033514479?text='+encodeURIComponent('عايز عرض 1000 جنيه - '+d.get('name')+' - '+d.get('type')),'_blank')};
const login=document.getElementById('login');if(login)login.onsubmit=e=>{e.preventDefault();let d=new FormData(login);if(d.get('u')=='example'&&d.get('p')=='example'){document.getElementById('dash').style.display='block';login.style.display='none'}else alert('بيانات التجربة example / example')};
const q=document.getElementById('q');if(q)q.oninput=()=>document.querySelectorAll('.work,.card').forEach(x=>x.style.display=x.textContent.includes(q.value)?'':'none');
/* 2026 theme: mobile menu, index rows, reveal */
const mb=document.getElementById('menubtn'),mn=document.getElementById('mainnav');
if(mb&&mn)mb.onclick=()=>{const open=mn.classList.toggle('open');mb.setAttribute('aria-expanded',open);mb.textContent=open?'×':'☰'};
document.querySelectorAll('.row-btn').forEach(b=>b.onclick=()=>{const r=b.parentElement,open=r.classList.toggle('open');b.setAttribute('aria-expanded',open)});
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.08});
document.querySelectorAll('.reveal').forEach(el=>io.observe(el));

addEventListener('scroll',()=>document.body.classList.toggle('scrolled',scrollY>520),{passive:true});

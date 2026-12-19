
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
$('#menubtn')?.addEventListener('click',()=>{const n=$('#mainnav');n.classList.toggle('open');$('#menubtn').setAttribute('aria-expanded',n.classList.contains('open'))});
const io=new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting&&e.target.classList.add('in')),{threshold:.12});
$$('.reveal').forEach(el=>io.observe(el));

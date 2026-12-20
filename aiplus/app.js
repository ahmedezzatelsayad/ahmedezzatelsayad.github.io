
document.querySelectorAll('.yt').forEach(el=>el.addEventListener('click',()=>{const id=el.dataset.id;
el.innerHTML='<iframe src="https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&rel=0" allow="autoplay;encrypted-media;picture-in-picture" allowfullscreen title="فيديو يوتيوب"></iframe>';}));
const search=document.getElementById('search');
function applyFilter(){const q=search?search.value.trim():'';const f=document.querySelector('.filters button.on');
const kind=f?f.dataset.kind:'all';
document.querySelectorAll('[data-search]').forEach(c=>{
const okQ=!q||c.dataset.search.includes(q);const okK=kind==='all'||c.dataset.kind===kind;
c.style.display=(okQ&&okK)?'':'none';});
const empty=document.getElementById('empty');if(empty){const any=[...document.querySelectorAll('[data-search]')].some(c=>c.style.display!=='none');empty.style.display=any?'none':'';}}
if(search)search.addEventListener('input',applyFilter);
document.querySelectorAll('.filters button').forEach(b=>b.addEventListener('click',()=>{
document.querySelectorAll('.filters button').forEach(x=>x.classList.remove('on'));b.classList.add('on');applyFilter();}));
const pb=document.getElementById('promptBuilder');
if(pb){const out=document.getElementById('promptOut');
const build=()=>{const p=document.getElementById('pbProduct').value,g=document.getElementById('pbGoal').value,t=document.getElementById('pbTone').value;
out.textContent='انت خبير تسويق عربي. اكتب '+g+' لمنتج «'+p+'» موجه لعميل بيدوّر على حل سريع، بنبرة '+t+'، في أقل من 80 كلمة، واختم بدعوة واضحة للطلب على واتساب. متخترعش أي سعر أو معلومة مش موجودة.';};
pb.addEventListener('change',build);build();
document.getElementById('copyPrompt').addEventListener('click',async e=>{
try{await navigator.clipboard.writeText(out.textContent);e.target.textContent='اتنسخ ✓';}
catch(_){e.target.textContent='انسخه يدويًا';}
setTimeout(()=>e.target.textContent='انسخ البرومبت',1800);});}
const svc=new URLSearchParams(location.search).get('service');
if(svc){const i=document.querySelector('input[name=service]');if(i)i.value=svc;}
document.querySelectorAll('form[data-api]').forEach(f=>f.addEventListener('submit',e=>{e.preventDefault();
const out=f.querySelector('.out');
out.innerHTML='<div class="notice">الباك إند لسه ما اتنشرش على الإنترنت، فالتسجيل والطلبات مش شغالة هنا دلوقتي. المحتوى والفيديوهات شغالين، وهنفعّل العضويات والطلبات أول ما يتنشر. تابعنا على <a href="https://youtube.com/@AIPlusAR" target="_blank" rel="noopener"><strong>يوتيوب @AIPlusAR</strong></a> لحد ما تفتح.</div>';}));
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}}),{threshold:.12});
document.querySelectorAll('.reveal').forEach(el=>io.observe(el));

/* v4 motion */
const bar=document.createElement('div');bar.id='progress';document.body.appendChild(bar);
let ticking=false;
addEventListener('scroll',()=>{if(ticking)return;ticking=true;requestAnimationFrame(()=>{
const h=document.documentElement;const max=h.scrollHeight-h.clientHeight;
bar.style.width=(max>0?(h.scrollTop/max)*100:0)+'%';ticking=false;});},{passive:true});
document.querySelectorAll('.grid,.steps,.social').forEach(g=>[...g.children].forEach((c,i)=>c.style.setProperty('--i',i%6)));
const phone=document.querySelector('.phone');
if(phone&&matchMedia('(hover:hover)').matches){
phone.addEventListener('pointermove',e=>{const r=phone.getBoundingClientRect();
const x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
phone.style.transform='perspective(900px) rotateY('+(x*-10)+'deg) rotateX('+(y*8)+'deg)';});
phone.addEventListener('pointerleave',()=>phone.style.transform='');}
const sio=new IntersectionObserver(es=>es.forEach(e=>{
if(e.isIntersecting){document.querySelectorAll('.show-step').forEach(x=>x.classList.remove('active'));
e.target.classList.add('active');}}),{rootMargin:'-38% 0px -38% 0px'});
document.querySelectorAll('.show-step').forEach(el=>sio.observe(el));

const y=document.getElementById('year');if(y)y.textContent=new Date().getFullYear();

/* HD layer: gentle parallax on hero visual (touch-safe, reduced-motion aware) */
(function(){
  var hv=document.querySelector('.hero-visual img');
  if(!hv||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var ticking2=false;
  addEventListener('scroll',function(){
    if(ticking2)return;ticking2=true;
    requestAnimationFrame(function(){
      var r=hv.getBoundingClientRect();
      if(r.bottom>0&&r.top<innerHeight){
        var p=(r.top+r.height/2-innerHeight/2)/innerHeight;
        hv.style.translate='0 '+(p*-18)+'px';
      }
      ticking2=false;
    });
  },{passive:true});
})();

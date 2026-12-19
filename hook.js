const WA='201033514479';
const ACTS=[
 {id:'dentistry',label:'عيادة أسنان',cat:'طبي · أسنان',tool:'خريطة أسنان تفاعلية: العميل يدوس على السن اللي بيوجعه',pages:['الرئيسية','الخدمات وتفاصيلها','الأسعار','مقالات','حجز موعد','لوحة تحكم'],cta:'احجز كشفك',live:'https://ahmedezzatelsayad.github.io/dentistry/'},
 {id:'dermatology',label:'عيادة جلدية وتجميل',cat:'طبي · جلدية',tool:'سلايدر قبل/بعد يوري النتيجة قبل الحجز',pages:['الرئيسية','الجلسات','الأسعار والعروض','نتائج قبل/بعد','حجز','لوحة تحكم'],cta:'احجزي جلستك',live:'https://ahmedezzatelsayad.github.io/dermatology/'},
 {id:'heart',label:'عيادة قلب',cat:'طبي · قلب',tool:'رسم قلب حي وحاسبة عوامل خطورة توعوية',pages:['الرئيسية','من نحن','الخدمات','الأسعار','مقالات','حجز','لوحة تحكم'],cta:'احجز موعدك',live:'https://ahmedezzatelsayad.github.io/heart/'},
 {id:'realestate',label:'شركة عقارات',cat:'عقارات',tool:'بحث وحدات حقيقية بالسعر والمنطقة وحجز معاينة',pages:['الرئيسية','الوحدات وتفاصيلها','بحث وفلترة','حجز معاينة','مقالات','لوحة تحكم'],cta:'احجز معاينة',live:'https://ahmedezzatelsayad.github.io/nile-residence/'},
 {id:'fashion',label:'متجر أزياء',cat:'متجر',tool:'كتالوج بمقاسات وألوان وسلة ودفع عند الاستلام',pages:['الرئيسية','التصنيفات','المنتجات وتفاصيلها','السلة والدفع','حسابي وطلباتي','لوحة تحكم'],cta:'اطلب دلوقتي',live:'https://ahmedezzatelsayad.github.io/velor/'},
 {id:'dokkan',label:'تاجر / صفحة فيسبوك',cat:'متجرك الخاص',tool:'افتح متجرك مجانًا واستقبل طلباتك بلوحة بسيطة',pages:['الرئيسية','منتجاتك','سلة ودفع','طلباتك','ربط إعلاناتك','لوحة تحكم'],cta:'افتح متجرك مجانًا',live:'https://ahmedezzatelsayad.github.io/dokkan/'},
 {id:'shipping',label:'شركة شحن',cat:'شحن',tool:'إنشاء شحنة وتتبع لحظي وتأكيد تحصيل COD',pages:['الرئيسية','إنشاء شحنة','تتبع شحنة','الأسعار','API','لوحة تحكم'],cta:'اشحن دلوقتي',live:'https://ahmedezzatelsayad.github.io/shipping/'},
 {id:'local',label:'خدمة محلية تانية',cat:'خدمات محلية',tool:'أداة خاصة بمجالك تتبني على طريقته، مش قالب متلون',pages:['الرئيسية','من نحن','الخدمات وتفاصيلها','الأسعار','مقالات','حجز/طلب','لوحة تحكم'],cta:'اطلب خدمتك',live:'https://ahmedezzatelsayad.github.io/portfolio.html'}
];
let cur=null;
const acts=document.getElementById('acts');
ACTS.forEach(a=>{const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=a.label;b.onclick=()=>pick(a,b);acts.appendChild(b)});
function fmt(n){return n.toLocaleString('ar-EG')}
function render(){
 if(!cur)return;
 const name=document.getElementById('bizname').value.trim();
 document.getElementById('pname').textContent=name||('موقع '+cur.label);
 document.getElementById('pcat').textContent=cur.cat;
 document.getElementById('ptool').textContent='أداتك: '+cur.tool;
 document.getElementById('ppages').innerHTML=cur.pages.map(p=>'<span>'+p+'</span>').join('');
 document.getElementById('pcta').textContent=cur.cta;
 const r=document.getElementById('result');r.hidden=false;
 document.getElementById('rtitle').textContent='ده موقع '+(name||cur.label)+' في '+cur.pages.length+' صفحات حقيقية:';
 document.getElementById('rlist').innerHTML='<li>أداة تجيب العميل: '+cur.tool+'</li><li>حجز/طلب واتساب + لوحة تحكم تجربها بنفسك</li><li>كل ده بـ1000 جنيه سنويًا (الدومين على العميل)</li>';
 document.getElementById('rlive').href=cur.live;
 document.getElementById('rwa').href='https://wa.me/'+WA+'?text='+encodeURIComponent('شفت موقعي على موقع الوكالة وعايز زيه: '+(name||cur.label)+' - عرض 1000 جنيه');
 document.getElementById('pbar').style.width=(name?'100%':'66%');
 document.getElementById('pstep').textContent=name?'الخطوة 3 من 3: موقعك جاهز — افتح المثال الحي أو ابعته واتساب':'الخطوة 2 من 3: اكتب اسم نشاطك وشوفه على الموبايل';
}
function pick(a,b){cur=a;document.querySelectorAll('.chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');render()}
document.getElementById('bizname').addEventListener('input',render);
document.getElementById('pcta').onclick=()=>{if(cur)window.open(cur.live,'_blank')};
/* before/after */
const ba=document.getElementById('barange');
ba.addEventListener('input',()=>{document.getElementById('babefore').style.clipPath='inset(0 0 0 '+ba.value+'%)'});
document.getElementById('babefore').style.clipPath='inset(0 0 0 50%)';
/* calculator */
function calc(){
 const leads=+document.getElementById('leads').value,ticket=+document.getElementById('ticket').value,lost=+document.getElementById('lost').value;
 document.getElementById('vleads').textContent=fmt(leads);document.getElementById('vticket').textContent=fmt(ticket);document.getElementById('vlost').textContent=lost+'%';
 const m=Math.round(leads*ticket*lost/100);
 document.getElementById('lossm').textContent=fmt(m)+' جنيه';document.getElementById('lossy').textContent=fmt(m*12)+' جنيه';
 const need=Math.max(1,Math.ceil(1000/ticket));
 document.getElementById('cover').textContent='موقعك بـ1000 جنيه سنويًا يغطي تكلفته لو رجّع لك '+need+' عميل بس في السنة كلها.';
 document.getElementById('calcwa').href='https://wa.me/'+WA+'?text='+encodeURIComponent('حسبت خسارتي على موقع الوكالة: حوالي '+fmt(m)+' جنيه شهريًا وعايز موقع بعرض 1000 جنيه');
}
['leads','ticket','lost'].forEach(id=>document.getElementById(id).addEventListener('input',calc));calc();
/* diagnosis */
const QS=[{q:'عميلك يلاقي أسعارك وخدماتك من غير ما يسألك؟',fix:'صفحة أسعار وخدمات بتفاصيلها'},{q:'يقدر يحجز أو يطلب في أي وقت، حتى وانت نايم؟',fix:'حجز/طلب أونلاين مع تأكيد واتساب'},{q:'عندك مكان واحد تتابع منه الحجوزات والطلبات؟',fix:'لوحة تحكم للطلبات والأسعار والعروض'}];
let ans=[null,null,null];
const quiz=document.getElementById('quiz');
QS.forEach((item,i)=>{const d=document.createElement('div');d.className='qcard';d.innerHTML='<b>'+(i+1)+'. '+item.q+'</b>';['أيوه','لأ'].forEach((t,v)=>{const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=t;b.onclick=()=>{ans[i]=v===0;d.querySelectorAll('.chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');score()};d.appendChild(b)});quiz.appendChild(d)});
function score(){
 if(ans.includes(null))return;
 const yes=ans.filter(Boolean).length,sc=Math.round(yes/3*100);
 const fixes=QS.filter((_,i)=>!ans[i]).map(x=>x.fix);
 const r=document.getElementById('qresult');r.hidden=false;
 document.getElementById('qscore').textContent='نتيجة نشاطك: '+sc+'/100';
 document.getElementById('qadvice').textContent=fixes.length?('اللي ناقصك: '+fixes.join(' + ')+'. كل ده داخل عرض 1000 جنيه سنويًا.'):'نشاطك جاهز أساسيًا — الخطوة الجاية أداة خاصة بمجالك وإعلانات بتودي لموقعك.';
 document.getElementById('qwa').href='https://wa.me/'+WA+'?text='+encodeURIComponent('عملت تشخيص موقع الوكالة ونتيجتي '+sc+'/100 وعايز خطة الإصلاح بعرض 1000 جنيه');
}
/* live works */
const WORKS=[['قلب','طبي','heart/'],['جلدية','طبي','dermatology/'],['أسنان','طبي','dentistry/'],['عيون','طبي','ophthalmology/'],['تغذية','طبي','nutrition/'],['زراعة شعر','طبي','hair/'],['أطفال','طبي','pediatrics/'],['علاج طبيعي','طبي','physiotherapy/'],['عظام','طبي','orthopedics/'],['نيل ريزيدنس','عقارات','nile-residence/'],['سكاي لاين','عقارات','skyline/'],['ڤيلور','متجر أزياء','velor/'],['لينا','متجر أزياء','lina/'],['دكان','متجرك الخاص','dokkan/'],['شحن','شحن','shipping/']];
const works=document.getElementById('works');
works.innerHTML=WORKS.map(w=>'<article class="work" data-cat="'+w[1]+'"><span>'+w[1]+'</span><h3>'+w[0]+'</h3><p>موقع حقيقي متعدد الصفحات بأداة خاصة بمجاله.</p><a target="_blank" rel="noopener" href="https://ahmedezzatelsayad.github.io/'+w[2]+'">افتح المثال الحي ←</a></article>').join('');
/* sticky CTA: appears after hero, dismissible */
const sticky=document.getElementById('sticky');let dismissed=false;
document.getElementById('stickyx').onclick=()=>{dismissed=true;sticky.hidden=true;document.body.classList.remove('sticky-on')};
addEventListener('scroll',()=>{if(!dismissed){sticky.hidden=scrollY<700;document.body.classList.toggle('sticky-on',!sticky.hidden)}},{passive:true});

/* marquee */
const MQ=['موقع حقيقي متعدد الصفحات','1000 جنيه سنويًا','29 مثالًا حيًا','حجز واتساب','لوحة تحكم','كل نوع وطريقته'];
const half=MQ.map(t=>'<span>'+t+' <i>✳</i></span>').join('');
document.getElementById('marquee').innerHTML=half+half;

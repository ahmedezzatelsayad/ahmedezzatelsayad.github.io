
const UNITS=[{"name": "شقة معروضة في ميفيدا", "dev": "إعمار مصر", "area": "التجمع الخامس", "typ": "شقة", "size": 195, "price": 21000000, "down": "16,927,385 جنيه", "inst": "المتبقي 4,072,615 جنيه حتى 2029", "delivery": "2026", "src": "https://www.propertyfinder.eg/ar/plp/%D9%84%D9%84%D8%A8%D9%8A%D8%B9/%D8%B4%D9%82%D8%A9-%D9%84%D9%84%D8%A8%D9%8A%D8%B9-%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9-%D9%85%D8%AF%D9%8A%D9%86%D8%A9-%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9-%D8%A7%D9%84%D8%AC%D8%AF%D9%8A%D8%AF%D8%A9-%D8%A7%D9%84%D8%AA%D8%AC%D9%85%D8%B9-%D8%A7%D9%84%D8%AE%D8%A7%D9%85%D8%B3-%D9%83%D9%85%D8%A8%D9%88%D9%86%D8%AF%D8%A7%D8%AA-%D8%A7%D9%84%D8%AA%D8%AC%D9%85%D8%B9-%D8%A7%D9%84%D8%AE%D8%A7%D9%85%D8%B3-%D9%85%D9%8A%D9%81%D9%8A%D8%AF%D8%A7-8468637.html"}, {"name": "شقة معروضة في ذا سكوير", "dev": "الأهلي صبور", "area": "التجمع الخامس", "typ": "شقة", "size": 178, "price": 8000001, "down": "غير مذكور بالمصدر", "inst": "غير مذكور بالمصدر", "delivery": "استلام فوري", "src": "https://www.propertyfinder.eg/ar/plp/%D9%84%D9%84%D8%A8%D9%8A%D8%B9/%D8%B4%D9%82%D8%A9-%D9%84%D9%84%D8%A8%D9%8A%D8%B9-%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9-%D9%85%D8%AF%D9%8A%D9%86%D8%A9-%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9-%D8%A7%D9%84%D8%AC%D8%AF%D9%8A%D8%AF%D8%A9-%D8%A7%D9%84%D8%AA%D8%AC%D9%85%D8%B9-%D8%A7%D9%84%D8%AE%D8%A7%D9%85%D8%B3-%D9%83%D9%85%D8%A8%D9%88%D9%86%D8%AF%D8%A7%D8%AA-%D8%A7%D9%84%D8%AA%D8%AC%D9%85%D8%B9-%D8%A7%D9%84%D8%AE%D8%A7%D9%85%D8%B3-%D8%B3%D9%83%D9%88%D9%8A%D8%B1-8470775.html"}, {"name": "شقة معروضة في سراي", "dev": "غير مذكور بالمصدر", "area": "مستقبل سيتي", "typ": "شقة", "size": 113, "price": 4323000, "down": "1,900,000 جنيه", "inst": "أقساط على 6 سنوات", "delivery": "استلام فوري", "src": "https://www.propertyfinder.eg/ar/plp/buy/apartment-for-sale-cairo-mostakbal-city-future-city-sarai-sarai-s2-croons-sarai-129225858.html"}], SLUG="dar-alafoq", WA="201033514479";
const fmt=n=>Number(n).toLocaleString("ar-EG");
const $=id=>document.getElementById(id);
/* units filter/sort */
function wireGrid(gridId,chipsId,sortId){const g=$(gridId);if(!g)return;
 const apply=()=>{const area=document.querySelector("#"+chipsId+" .chip.on")?.dataset.area||"";
  let cards=[...g.children];cards.forEach(c=>c.style.display=(!area||c.dataset.area===area)?"":"none");
  const v=$(sortId)?.value;if(v){cards.sort((a,b)=>v==="asc"?a.dataset.price-b.dataset.price:v==="desc"?b.dataset.price-a.dataset.price:b.dataset.size-a.dataset.size);cards.forEach(c=>g.appendChild(c));}};
 document.querySelectorAll("#"+chipsId+" .chip").forEach(ch=>ch.onclick=()=>{document.querySelectorAll("#"+chipsId+" .chip").forEach(x=>x.classList.remove("on"));ch.classList.add("on");apply();});
 if($(sortId))$(sortId).onchange=apply;}
wireGrid("unitsGrid","areaChips","sortSel");
/* search */
(function(){const g=$("searchGrid");if(!g)return;const run=()=>{const q=($("q").value||"").trim(),a=$("qArea").value,mx=+$("qMax").value||Infinity;
 let n=0;[...g.children].forEach(c=>{const ok=(!q||(c.dataset.name+" "+c.dataset.area).includes(q))&&(!a||c.dataset.area===a)&&(+c.dataset.price<=mx);
 c.style.display=ok?"":"none";if(ok)n++;});
 const v=$("qSort").value;if(v){[...g.children].sort((x,y)=>v==="asc"?x.dataset.price-y.dataset.price:v==="desc"?y.dataset.price-x.dataset.price:y.dataset.size-x.dataset.size).forEach(c=>g.appendChild(c));}
 $("searchCount").textContent=n?("لقينا "+n+" وحدة مطابقة"):"لا وحدات مطابقة — جرّب توسّع البحث أو كلمنا واتساب.";};
 ["q","qArea","qMax","qSort"].forEach(id=>$(id).addEventListener("input",run));run();})();
/* articles toggle */
document.querySelectorAll(".art-toggle").forEach(b=>b.onclick=()=>{const p=b.previousElementSibling;const hid=p.classList.toggle("hidden");
 b.textContent=hid?"اقرأ المقال":"إخفاء المقال";b.setAttribute("aria-expanded",String(!hid));});
/* prices calculator */
(function(){if(!$("calcPrice"))return;const run=()=>{const p=+$("calcPrice").value||0,d=+$("calcDown").value,y=+$("calcYears").value;
 $("calcDownV").textContent=d;$("calcYearsV").textContent=y;const down=p*d/100,mon=(p-down)/(y*12);
 $("calcOut").textContent="المقدم: "+fmt(Math.round(down))+" جنيه · القسط الشهري: "+fmt(Math.round(mon))+" جنيه لمدة "+y+" سنة";};
 ["calcPrice","calcDown","calcYears"].forEach(id=>$(id).addEventListener("input",run));run();})();
/* booking */
(function(){const f=$("bookingForm");if(!f)return;const q=new URLSearchParams(location.search).get("unit");
 if(q&&$("bUnit").querySelector('option[value="'+q+'"]'))$("bUnit").value=q;
 f.onsubmit=e=>{e.preventDefault();const u=UNITS[+$("bUnit").value-1];
  const rec={name:$("bName").value,phone:$("bPhone").value,unit:u.name,date:$("bDate").value,note:$("bNote").value};
  const key=SLUG+"-bookings";const arr=JSON.parse(localStorage.getItem(key)||"[]");arr.push(rec);localStorage.setItem(key,JSON.stringify(arr));
  const msg="طلب حجز معاينة\nالاسم: "+rec.name+"\nالموبايل: "+rec.phone+"\nالوحدة: "+u.name+" ("+fmt(u.price)+" جنيه)\nاليوم المفضل: "+(rec.date||"غير محدد")+(rec.note?"\nملحوظة: "+rec.note:"");
  $("bookingMsg").textContent="تم حفظ طلبك محليًا وفتح واتساب لإرساله…";
  window.open("https://wa.me/"+WA+"?text="+encodeURIComponent(msg),"_blank");};})();
/* dashboard */
(function(){const f=$("loginForm");if(!f)return;const key=SLUG+"-units";
 const load=()=>JSON.parse(localStorage.getItem(key)||"null")||structuredClone(UNITS);
 const save=a=>localStorage.setItem(key,JSON.stringify(a));
 function render(){const a=load();const bk=JSON.parse(localStorage.getItem(SLUG+"-bookings")||"[]");
  $("stUnits").textContent=a.length;$("stBookings").textContent=bk.length;
  $("stAvg").textContent=a.length?fmt(Math.round(a.reduce((s,u)=>s+ +u.price,0)/a.length)):0;
  $("stMin").textContent=a.length?fmt(Math.min(...a.map(u=>+u.price))):0;
  $("dashUnits").innerHTML=a.map((u,i)=>"<tr><td>"+u.name+"</td><td>"+u.area+"</td><td>"+u.size+" م²</td><td>"+fmt(u.price)+" جنيه</td>"+
   '<td><button type="button" class="chip" data-edit="'+i+'">تعديل</button> <button type="button" class="chip" data-del="'+i+'">حذف</button></td></tr>').join("");
  document.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{const a2=load();a2.splice(+b.dataset.del,1);save(a2);render();});
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{const u=load()[+b.dataset.edit];
   $("uIdx").value=b.dataset.edit;$("uName").value=u.name;$("uArea").value=u.area;$("uSize").value=u.size;$("uPrice").value=u.price;
   $("unitFormTitle").textContent="تعديل وحدة";$("uName").focus();});
  if(bk.length)$("dashBookings").innerHTML=bk.map(r=>"<tr><td>"+r.name+"</td><td>"+r.phone+"</td><td>"+r.unit+"</td><td>"+(r.date||"—")+"</td></tr>").join("");}
 f.onsubmit=e=>{e.preventDefault();
  if($("dUser").value==="example"&&$("dPass").value==="example"){f.classList.add("hidden");$("dashPanel").classList.remove("hidden");render();}
  else $("loginErr").textContent="بيانات غير صحيحة — جرّب example / example";};
 $("logoutBtn").onclick=()=>{$("dashPanel").classList.add("hidden");f.classList.remove("hidden");};
 $("resetData").onclick=()=>{localStorage.removeItem(key);render();};
 $("exportCsv").onclick=()=>{const a=load();const csv="name,area,size,price\n"+a.map(u=>[u.name,u.area,u.size,u.price].join(",")).join("\n");
  const aEl=document.createElement("a");aEl.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv"}));aEl.download=SLUG+"-units.csv";aEl.click();};
 $("unitForm").onsubmit=e=>{e.preventDefault();const a=load();const rec={name:$("uName").value,area:$("uArea").value,size:+$("uSize").value,price:+$("uPrice").value,dev:"—",typ:"وحدة",down:"—",inst:"—",delivery:"—",src:"#"};
  if($("uIdx").value==="")a.push(rec);else a[+$("uIdx").value]=Object.assign({},a[+$("uIdx").value],rec);
  save(a);e.target.reset();$("uIdx").value="";$("unitFormTitle").textContent="إضافة وحدة";render();};})();
/* unique tools */
(function(){const t=$("siteTool");if(!t)return;const k=t.dataset.tool;
 if(k==="panorama"){const r=$("panoRange");const dirs=[[45,"اتجاه بحري شرقي: أفضل إطلالة صباحية على التجمع."],[135,"اتجاه قبلي: شمس طوال اليوم — راجع تكلفة التكييف."],[225,"اتجاه غربي: غروب مفتوح فوق مستقبل سيتي."],[315,"اتجاه بحري غربي: نسيم مسائي وإطلالة مفتوحة."],[361,"اتجاه بحري شرقي: أفضل إطلالة صباحية على التجمع."]];
  r.oninput=()=>{$("panoDeg").textContent=r.value;$("panoTrack").style.transform="translateX("+(r.value/360*54.5)+"%)";
   $("panoOut").textContent=dirs.find(d=>r.value<d[0])[1];};}
 if(k==="map"){document.querySelectorAll(".map-chip").forEach(ch=>ch.onclick=()=>{
   document.querySelectorAll(".map-chip").forEach(x=>x.classList.remove("on"));ch.classList.add("on");
   const a=ch.dataset.area;let n=0;document.querySelectorAll("#homeGrid .card").forEach(c=>{const ok=!a||c.dataset.area===a;c.style.display=ok?"":"none";if(ok)n++;});
   $("mapOut").textContent=a?("في "+a+": "+n+" وحدة معروضة ظاهرة أسفل الصفحة."):("كل الوحدات المعروضة في زايد ظاهرة أسفل الصفحة.");});}
 if(k==="wave"){const r=$("waveRange");const run=()=>{const km=r.value/10;$("waveKm").textContent=km.toFixed(1);
   const prem=Math.max(0,Math.round(38-km*7));$("waveOut").textContent="على بُعد "+km.toFixed(1)+" كم من الشاطئ: علاوة قرب البحر التقديرية نحو "+prem+"% فوق سعر وحدة داخلية مماثلة.";};
  r.oninput=run;run();}
 if(k==="counter"){const target=new Date("2030-01-01T00:00:00");const tick=()=>{let s=Math.max(0,Math.floor((target-Date.now())/1000));
   $("cdD").textContent=Math.floor(s/86400);$("cdH").textContent=Math.floor(s%86400/3600);$("cdM").textContent=Math.floor(s%3600/60);$("cdS").textContent=s%60;};
  tick();setInterval(tick,1000);
  const run=()=>{const p=+$("instPrice").value||0,y=+$("instYears").value;$("instYearsV").textContent=y;
   $("instOut").textContent="مقدم 5%: "+fmt(Math.round(p*.05))+" جنيه · قسط شهري: "+fmt(Math.round(p*.95/(y*12)))+" جنيه لمدة "+y+" سنة";};
  ["instPrice","instYears"].forEach(id=>$(id).addEventListener("input",run));run();}
 if(k==="oasis"){const r=$("palmRange");const run=()=>{const n=+r.value;$("palmN").textContent=n;
   $("palmOut").textContent=n+" نخلة تظلل نحو "+fmt(n*20)+" م²، وتحتاج نحو "+fmt(n*150)+" لتر ماء أسبوعيًا صيفًا، وتنتج بعد النضج نحو "+fmt(n*60)+" كجم بلح سنويًا.";};
  r.oninput=run;run();}
 if(k==="nile"){const r=$("nileRange");const stops=[[10,"أنت في سرايات المعادي — بداية الممشى الكلاسيكي."],[60,"كورنيش المعادي: فلل ونوادٍ على الضفة الشرقية."],[105,"جاردن سيتي وقصر النيل: قلب القاهرة الخديوية."],[141,"وصلت الزمالك — شارع السيد البكري على بُعد خطوات."]];
  r.oninput=()=>{const km=r.value/10;$("nileKm").textContent=km.toFixed(1);$("nileOut").textContent=stops.find(s=>r.value<s[0])[1];};}
 if(k==="tower"){const r=$("floorRange");const run=()=>{const f=+r.value;$("floorN").textContent=f;
   $("cabin").style.bottom=(8+(f-1)/39*78)+"%";$("cabin").textContent=f;
   $("floorOut").textContent="الدور "+f+": ارتفاع نحو "+fmt(f*3.2)+" متر، علاوة إطلالة تقديرية "+Math.round(f*0.55)+"% فوق سعر الدور الأول.";};
  r.oninput=run;run();}
 if(k==="family"){const run=()=>{const n=+$("famN").value,kid=+$("famKids").value;$("famNV").textContent=n;
   const need=n<=3?85:n<=5?110:n<=7?150:200;
   const rec=UNITS.filter(u=>u.size>=need-15).sort((a,b)=>a.price-b.price)[0]||UNITS[2];
   $("famOut").textContent="عيلة من "+n+" أفراد تحتاج نحو "+need+" م²"+(kid>=8?" وغرفًا منفصلة للأولاد":"")+". ترشيحنا من المعروض: "+rec.name+" ("+rec.size+" م² — "+fmt(rec.price)+" جنيه).";};
  $("famN").oninput=run;$("famKids").onchange=run;run();}
 if(k==="yield"){const run=()=>{const p=+$("yUnit").value,rent=+$("yRent").value;$("yRentV").textContent=fmt(rent);
   const y=rent*12/p*100;$("yOut").textContent="العائد السنوي الإجمالي: "+y.toFixed(1)+"% · استرداد رأس المال في نحو "+(100/y).toFixed(1)+" سنة (قبل المصروفات والشغور).";};
  $("yUnit").onchange=run;$("yRent").oninput=run;run();}
 if(k==="golf"){const par=[4,5,3,4,4,5,3,4,4,4,3,5,4,4,3,5,4,4];
  document.querySelectorAll(".hole-dot").forEach(b=>b.onclick=()=>{document.querySelectorAll(".hole-dot").forEach(x=>x.classList.remove("on"));b.classList.add("on");
   const h=+b.dataset.hole;const u=UNITS[h%3];
   $("golfOut").textContent="الحفرة "+h+" — بار "+par[h-1]+(h<=9?" (النصف الأول)":" (النصف الثاني)")+". أقرب فيلا معروضة لطابعها: "+u.name+" ("+fmt(u.price)+" جنيه).";});}
})();

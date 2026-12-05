import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpLeft, Bell, Building2, CalendarDays, CheckCircle2, ChevronDown, ClipboardList, FileText, Home, Image, LayoutDashboard, LogIn, Menu, Newspaper, Search, Send, Settings, ShieldCheck, Users, X, Plus, Trash2, Edit3, LogOut, ExternalLink, Phone, MapPin, Clock3, Sparkles } from 'lucide-react'
import { PORTAL_CONFIG, isSupabaseConfigured } from './config/portal.config'
import { supabase } from './lib/supabase'

type NewsItem = { id:string; title:string; body:string; date:string; image:string; ticker:boolean }
type Section = { id:string; title:string; description:string; items:string[] }
type RequestItem = { id:string; name:string; phone:string; nationalId:string; service:string; details:string; date:string; status:string }
type ServiceItem = { id:string; title:string; desc:string; icon: typeof Plus }
const initialNews:NewsItem[] = [
 {id:'n1',title:'إطلاق البوابة الإلكترونية لمجموعة المركز',body:'من خلال هذه البوابة يمكن متابعة الأخبار والخدمات وتقديم الطلبات والاستعلام عنها بسهولة.',date:new Date().toISOString().slice(0,10),image:'',ticker:true},
 {id:'n2',title:'بوابة التواصل والخدمات الإلكترونية',body:'نسعى إلى تنظيم استقبال الطلبات وتسهيل وصول المواطنين إلى الخدمات والمعلومات.',date:new Date().toISOString().slice(0,10),image:'',ticker:true}
]
const initialSections:Section[] = [
 {id:'s1',title:'عن مجموعة المركز',description:'منصة إلكترونية موحدة للتواصل وتنظيم الخدمات والأنشطة.',items:['التواصل المؤسسي','متابعة الطلبات','نشر الأخبار والإعلانات']},
 {id:'s2',title:'إرشادات المراجعين',description:'يرجى إدخال المعلومات بصورة دقيقة لضمان متابعة الطلب.',items:['تأكد من صحة رقم الهاتف','احتفظ برقم الطلب','تابع حالة الطلب من صفحة الاستعلام']}
]
const initialServices:ServiceItem[] = [
 {id:'medical-assistance',title:'طلب مساعدة طبية',desc:'تقديم طلب دعم لعلاج أو عملية جراحية أو احتياج صحي.',icon:Plus},
 {id:'humanitarian-assistance',title:'طلب مساعدة إنسانية',desc:'تقديم طلب مساعدة للحالات الإنسانية والمعيشية.',icon:Users},
 {id:'livelihood-support',title:'طلب إعانة معيشية',desc:'تقديم طلب مساعدة معيشية أو دعم للعاطلين عن العمل.',icon:ClipboardList},
 {id:'review',title:'طلبات المراجعة',desc:'تقديم طلب ومتابعة حالته إلكترونياً.',icon:FileText},
 {id:'inquiry',title:'استعلام عن طلب',desc:'معرفة آخر تحديث باستخدام رقم الطلب أو رقم الهاتف.',icon:Search}
]
const readStore = <T,>(key:string, fallback:T):T => { try { const v=localStorage.getItem(key); return v?JSON.parse(v) as T:fallback } catch { return fallback } }
function App(){
 const [tab,setTab]=useState('home'), [mobileOpen,setMobileOpen]=useState(false)
 const [news,setNews]=useState<NewsItem[]>(()=>readStore('sq_news',initialNews))
 const [sections,setSections]=useState<Section[]>(()=>readStore('sq_sections',initialSections))
 const [services,setServices]=useState<ServiceItem[]>(()=>readStore<any[]>('sq_services',initialServices).map(item=>({...item,icon:initialServices.find(x=>x.id===item.id)?.icon||FileText})))
 const [serviceTitle,setServiceTitle]=useState(''),[serviceDesc,setServiceDesc]=useState('')
 const [requests,setRequests]=useState<RequestItem[]>(()=>readStore('sq_requests',[]))
 const [formService,setFormService]=useState('medical-assistance'),[formOpen,setFormOpen]=useState(false)
 const [notice,setNotice]=useState(''),[query,setQuery]=useState(''),[queryPhone,setQueryPhone]=useState(''),[found,setFound]=useState<RequestItem|null>(null),[loadingRequests,setLoadingRequests]=useState(false)
 const [adminEmail,setAdminEmail]=useState(''),[adminPass,setAdminPass]=useState(''),[adminUser,setAdminUser]=useState(false)
 const [adminTab,setAdminTab]=useState('requests'),[editingNews,setEditingNews]=useState<NewsItem|null>(null)
 const [newsTitle,setNewsTitle]=useState(''),[newsBody,setNewsBody]=useState(''),[newsImage,setNewsImage]=useState(''),[newsTicker,setNewsTicker]=useState(true)
 const [sectionTitle,setSectionTitle]=useState(''),[sectionDesc,setSectionDesc]=useState('')
 const [selectedNews,setSelectedNews]=useState<NewsItem|null>(null)
 const [form,setForm]=useState({name:'',phone:'',nationalId:'',area:'',occupation:'',details:''})
 const [consent,setConsent]=useState(false)
 const secretTap=useRef(0)
 const handleSecretTap=()=>{const now=Date.now();if(now-secretTap.current>1600)secretTap.current=0;secretTap.current+=1;if(secretTap.current>=3){secretTap.current=0;setPage('admin');setNotice('تم فتح مدخل الإدارة الخاص. سجّل الدخول بحساب المدير المعتمد.')}}
 useEffect(()=>{localStorage.setItem('sq_news',JSON.stringify(news))},[news])
 useEffect(()=>{localStorage.setItem('sq_sections',JSON.stringify(sections))},[sections])
 useEffect(()=>{localStorage.setItem('sq_services',JSON.stringify(services.map(({icon,...rest})=>rest)))},[services])
 useEffect(()=>{localStorage.setItem('sq_requests',JSON.stringify(requests))},[requests])
 const loadRequests=async()=>{if(!supabase)return;setLoadingRequests(true);const {data,error}=await supabase.from('portal_requests').select('request_code,full_name,phone,national_id,service_type,details,created_at,status').order('created_at',{ascending:false});if(error)setNotice('تعذر تحميل الطلبات. تحقق من صلاحيات حساب المدير.');else if(data)setRequests(data.map(r=>({id:r.request_code,name:r.full_name,phone:r.phone,nationalId:r.national_id||'',service:r.service_type,details:r.details||'',date:r.created_at,status:r.status})));setLoadingRequests(false)};
 useEffect(()=>{if(adminUser)void loadRequests()},[adminUser]);
 const changeRequestStatus=async(id:string,status:string)=>{if(!supabase)return;const {error}=await supabase.from('portal_requests').update({status,updated_at:new Date().toISOString()}).eq('request_code',id);if(error){setNotice('تعذر تحديث حالة الطلب.');return}setRequests(prev=>prev.map(r=>r.id===id?{...r,status}:r));setNotice('تم تحديث حالة الطلب.')}
 const ticker=useMemo(()=>news.filter(n=>n.ticker),[news])
 const setPage=(p:string)=>{setTab(p);setMobileOpen(false);window.scrollTo({top:0,behavior:'smooth'})}
 const openForm=(id:string)=>{setFormService(id);setFormOpen(true);setNotice('')}
 const submitRequest=async(e:React.FormEvent)=>{
  e.preventDefault()
  const id=`${PORTAL_CONFIG.requestPrefix}-${Date.now().toString().slice(-8)}`
  const service=services.find(s=>s.id===formService)?.title||'طلب جديد'
  const extraDetails=[form.area&&`المنطقة: ${form.area}`,form.occupation&&`المهنة: ${form.occupation}`,form.details&&`التفاصيل: ${form.details}`].filter(Boolean).join('\n')
  const item:RequestItem={...form,details:extraDetails,id,service,date:new Date().toISOString(),status:'قيد المراجعة'}
  if(supabase){
   const {error}=await supabase.from('portal_requests').insert({request_code:id,full_name:form.name,phone:form.phone,national_id:form.nationalId,service_type:formService,details:extraDetails,applicant_consent:consent,consent_at:new Date().toISOString(),status:'قيد المراجعة'})
   if(error){setNotice('تعذر إرسال الطلب إلى الخادم. تحقق من إعدادات قاعدة البيانات ثم أعد المحاولة.');return}
  } else if(PORTAL_CONFIG.googleAppsScriptUrl){
   try { const r=await fetch(PORTAL_CONFIG.googleAppsScriptUrl,{method:'POST',mode:'no-cors',headers:{'Content-Type':'application/json'},body:JSON.stringify({...item,action:'submit'})}); void r } catch { setNotice('تعذر الاتصال بخدمة استقبال الطلبات.');return }
  } else { setRequests(prev=>[item,...prev]) }
  setNotice(`تم استلام طلبك بنجاح. رقم الطلب: ${id}`)
  setForm({name:'',phone:'',nationalId:'',area:'',occupation:'',details:''});setConsent(false);setFormOpen(false)
 }
 const lookup=async()=>{
  setFound(null);if(!query.trim()||!queryPhone.trim())return
  if(supabase){const {data,error}=await supabase.rpc('lookup_portal_request',{p_request_code:query.trim(),p_phone:queryPhone.trim()});if(error){setNotice('تعذر الاستعلام حالياً. تأكد من تشغيل تحديث قاعدة البيانات.');return}const r=Array.isArray(data)?data[0]:data;if(r)setFound({id:r.request_code,name:'',phone:'',nationalId:'',service:r.service_type,details:'',date:r.created_at,status:r.status});return}
  setFound(requests.find(r=>r.id===query.trim()&&r.phone===queryPhone.trim())||null)
 }
 const login=async(e:React.FormEvent)=>{
  e.preventDefault()
  if(!supabase){setNotice('فعّل Supabase أولاً ثم سجّل الدخول بحساب إداري أُنشئ من لوحة Supabase Auth.');return}
  const {data,error}=await supabase.auth.signInWithPassword({email:adminEmail,password:adminPass})
  if(error){setNotice('تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.');return}
  if(data.user?.app_metadata?.role!=='admin'){await supabase.auth.signOut();setNotice('هذا الحساب لا يمتلك صلاحية إدارة البوابة.');return}
  setAdminUser(true);setPage('admin');setNotice('')
 }
 const logout=async()=>{await supabase?.auth.signOut();setAdminUser(false);setPage('home')}
 const saveNews=()=>{
  if(!newsTitle.trim())return
  const item:NewsItem={id:editingNews?.id||`n${Date.now()}`,title:newsTitle,body:newsBody,date:new Date().toISOString().slice(0,10),image:newsImage,ticker:newsTicker}
  setNews(prev=>editingNews?prev.map(n=>n.id===item.id?item:n):[item,...prev])
  setEditingNews(null);setNewsTitle('');setNewsBody('');setNewsImage('');setNewsTicker(true)
 }
 const editNews=(n:NewsItem)=>{setEditingNews(n);setNewsTitle(n.title);setNewsBody(n.body);setNewsImage(n.image);setNewsTicker(n.ticker)}
 const adminNav=[['requests','الطلبات',ClipboardList],['services','الخدمات',ClipboardList],['news','الأخبار',Newspaper],['sections','الأقسام',LayoutDashboard],['settings','الإعدادات',Settings]] as const
 return <div className="app-shell">
  <div className="topline"><div className="container topline-inner"><span><MapPin size={14}/> العراق · مجموعة المركز</span><span><Clock3 size={14}/> بوابتكم الإلكترونية الرسمية</span></div></div>
  <header className="header"><div className="container header-inner">
   <button className="brand" onClick={()=>setPage('home')} aria-label="الرئيسية"><div className="brand-mark"><Building2 size={28}/></div><div><strong>{PORTAL_CONFIG.title}</strong><small>{PORTAL_CONFIG.subtitle}</small></div></button>
   <nav className={`nav ${mobileOpen?'nav-open':''}`}>
    <button className={tab==='home'?'active':''} onClick={()=>setPage('home')}><Home size={16}/> الرئيسية</button>
    <button className={tab==='services'?'active':''} onClick={()=>setPage('services')}><ClipboardList size={16}/> الخدمات</button>
    <button className={tab==='news'?'active':''} onClick={()=>setPage('news')}><Newspaper size={16}/> الأخبار</button>
    <button className={tab==='inquiry'?'active':''} onClick={()=>setPage('inquiry')}><Search size={16}/> الاستعلامات</button>
   </nav>
   <button className="mobile-toggle" onClick={()=>setMobileOpen(!mobileOpen)} aria-label="القائمة">{mobileOpen?<X/>:<Menu/>}</button>
  </div></header>
  {ticker.length>0&&<div className="ticker"><div className="ticker-label"><Bell size={15}/> آخر الأخبار</div><div className="ticker-window"><div className="ticker-track">{[...ticker,...ticker].map((n,i)=><button key={`${n.id}-${i}`} onClick={()=>setSelectedNews(n)}>{n.title}<span>◆</span></button>)}</div></div></div>}
  {tab==='home'&&<main>
   <section className="hero"><div className="hero-pattern"></div><div className="container hero-content"><div className="hero-copy"><div className="eyebrow"><Sparkles size={15}/> البوابة الإلكترونية الرسمية</div><h1>حركة الصادقون<br/><em>مجموعة المركز</em></h1><p>منصة موحدة للخدمات الإلكترونية، متابعة الطلبات، والأخبار والإعلانات الرسمية.</p><div className="hero-actions"><button className="btn btn-gold" onClick={()=>setPage('services')}>استعرض الخدمات <ArrowLeft size={17}/></button><button className="btn btn-outline" onClick={()=>setPage('inquiry')}>استعلام عن طلب</button></div></div><div className="hero-seal"><div className="seal-ring"><Building2 size={60}/><span>خدمة · تواصل · متابعة</span></div></div></div><div className="hero-bottom"><div className="container hero-stats"><div><strong>{services.length.toLocaleString('ar-IQ')}</strong><span>خدمات إلكترونية</span></div><div><strong>{news.length.toLocaleString('ar-IQ')}</strong><span>أخبار وإعلانات</span></div><div><strong>{requests.length.toLocaleString('ar-IQ')}</strong><span>طلبات مستلمة محلياً</span></div></div></div></section>
   <section className="section container"><div className="section-heading"><div><span className="kicker">خدماتنا الإلكترونية</span><h2>كيف يمكننا مساعدتك؟</h2><p>اختر الخدمة المناسبة وابدأ بتقديم طلبك إلكترونياً.</p></div><button className="text-link" onClick={()=>setPage('services')}>جميع الخدمات <ArrowLeft size={16}/></button></div><div className="service-grid">{services.slice(0,3).map(s=><ServiceCard key={s.id} item={s} onClick={()=>openForm(s.id)}/>)}</div></section>
   <section className="section section-soft"><div className="container"><div className="section-heading"><div><span className="kicker">المستجدات</span><h2>الأخبار والإعلانات</h2><p>تابع آخر الأخبار والتنويهات المنشورة عبر البوابة.</p></div><button className="text-link" onClick={()=>setPage('news')}>عرض الكل <ArrowLeft size={16}/></button></div><div className="news-grid">{news.slice(0,3).map(n=><NewsCard key={n.id} item={n} onClick={()=>setSelectedNews(n)}/>)}</div></div></section>
   <section className="section container"><div className="section-heading"><div><span className="kicker">معلومات مهمة</span><h2>عن مجموعة المركز</h2><p>مساحة للتعريف بالمجموعة ونشر الإرشادات والخدمات.</p></div></div><div className="info-grid">{sections.map(s=><div className="info-card" key={s.id}><div className="info-icon"><Building2/></div><h3>{s.title}</h3><p>{s.description}</p><ul>{s.items.map((it,i)=><li key={i}><CheckCircle2 size={15}/>{it}</li>)}</ul></div>)}</div></section>
   <section className="cta"><div className="container cta-inner"><div><span className="kicker">بوابتك أقرب</span><h2>ابدأ معاملتك بخطوات بسيطة</h2><p>قدّم طلبك واحتفظ برقم المتابعة لمعرفة آخر التحديثات.</p></div><button className="btn btn-gold" onClick={()=>setPage('services')}>تقديم طلب جديد <ArrowLeft size={17}/></button></div></section>
  </main>}
  {tab==='services'&&<main className="page container"><PageTitle kicker="الخدمات الإلكترونية" title="الخدمات المتاحة" desc="اختر نوع الخدمة لفتح الاستمارة المخصصة وتقديم طلبك."/><div className="service-grid service-grid-page">{services.map(s=><ServiceCard key={s.id} item={s} onClick={()=>s.id==='inquiry'?setPage('inquiry'):openForm(s.id)}/>)}</div></main>}
  {tab==='news'&&<main className="page container"><PageTitle kicker="المركز الإعلامي" title="الأخبار والإعلانات" desc="آخر الأخبار والتنويهات المنشورة عبر البوابة الرسمية."/><div className="news-grid news-grid-page">{news.map(n=><NewsCard key={n.id} item={n} onClick={()=>setSelectedNews(n)}/>)}</div></main>}
  {tab==='inquiry'&&<main className="page container"><PageTitle kicker="متابعة المعاملات" title="استعلام عن طلب" desc="أدخل رقم الطلب أو رقم الهاتف للبحث عن حالة الطلب."/><div className="lookup-card"><div className="lookup-icon"><Search size={26}/></div><h3>ابحث عن معاملتك</h3><div className="lookup-row"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="رقم الطلب"/><input value={queryPhone} onChange={e=>setQueryPhone(e.target.value)} placeholder="رقم الهاتف المسجل" inputMode="tel"/><button className="btn btn-primary" onClick={lookup}>استعلام <Search size={17}/></button></div>{found&&<div className="result-card"><div className="result-head"><strong>نتيجة الاستعلام</strong><span className="status">{found.status}</span></div><div className="result-details"><span>رقم الطلب<strong>{found.id}</strong></span><span>حالة المطابقة<strong>تم التحقق من رقم الطلب والهاتف</strong></span><span>نوع الخدمة<strong>{found.service}</strong></span><span>تاريخ التقديم<strong>{new Date(found.date).toLocaleDateString('ar-IQ')}</strong></span></div></div>}{query&&!found&&<p className="muted lookup-hint">اضغط «استعلام» لعرض النتيجة. إذا لم يظهر الطلب، تحقق من البيانات المدخلة.</p>}</div></main>}
  {tab==='admin'&&<main className="page container">{adminUser?<><PageTitle kicker="إدارة البوابة" title="لوحة التحكم" desc="إدارة الطلبات والأخبار والأقسام وإعدادات البوابة."/><div className="admin-layout"><aside className="admin-side"><div className="admin-user"><ShieldCheck/><div><b>مدير النظام</b><small>إدارة المحتوى والطلبات</small></div></div>{adminNav.map(([id,label,Icon])=><button key={id} className={adminTab===id?'selected':''} onClick={()=>setAdminTab(id)}><Icon size={17}/>{label}</button>)}<button onClick={logout}><LogOut size={17}/> تسجيل الخروج</button></aside><div className="admin-content">
   {adminTab==='requests'&&<><div className="admin-title"><h2>الطلبات الواردة</h2><span>{requests.length} طلب</span><button className="btn btn-light" onClick={()=>void loadRequests()} disabled={loadingRequests}>{loadingRequests?'جارٍ التحديث…':'تحديث القائمة'}</button></div>{requests.length===0?<Empty text="لا توجد طلبات محفوظة في هذا المتصفح. اربط Supabase لعرض الطلبات المركزية."/ >:<div className="table-wrap"><table><thead><tr><th>رقم الطلب</th><th>الاسم</th><th>الخدمة</th><th>الهاتف</th><th>الحالة</th><th>تحديث الحالة</th></tr></thead><tbody>{requests.map(r=><tr key={r.id}><td>{r.id}</td><td>{r.name}</td><td>{r.service}</td><td>{r.phone}</td><td><span className="status">{r.status}</span></td><td><select aria-label="تحديث حالة الطلب" value={r.status} onChange={e=>void changeRequestStatus(r.id,e.target.value)}><option>قيد المراجعة</option><option>قيد التدقيق</option><option>مقبول</option><option>مرفوض</option><option>مكتمل</option></select></td></tr>)}</tbody></table></div>}</>}
   {adminTab==='services'&&<><div className="admin-title"><h2>إدارة الخدمات</h2><span>{services.length} خدمة</span></div><div className="editor-card"><h3>إضافة خدمة جديدة</h3><input value={serviceTitle} onChange={e=>setServiceTitle(e.target.value)} placeholder="اسم الخدمة"/><textarea value={serviceDesc} onChange={e=>setServiceDesc(e.target.value)} placeholder="وصف الخدمة وما تقدمه" rows={3}/><button className="btn btn-primary" onClick={()=>{if(serviceTitle.trim()){const id=serviceTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'service-'+Date.now();setServices(p=>[...p,{id:id+'-'+Date.now(),title:serviceTitle.trim(),desc:serviceDesc.trim()||'خدمة إلكترونية جديدة',icon:FileText}]);setServiceTitle('');setServiceDesc('');setNotice('أضيفت الخدمة إلى قائمة الموقع على هذا المتصفح.')}}}><Plus size={16}/> إضافة الخدمة</button><p className="muted">ملاحظة: تحفظ هذه الإضافات محلياً على هذا المتصفح مؤقتاً، وسيتم ربطها مركزياً عند إعداد Google Sheets.</p></div><div className="admin-list">{services.map(s=><div key={s.id} className="admin-list-item"><div><b>{s.title}</b><small>{s.desc}</small></div><button onClick={()=>setServices(p=>p.filter(x=>x.id!==s.id))} aria-label="حذف الخدمة"><Trash2/></button></div>)}</div></>}
   {adminTab==='news'&&<><div className="admin-title"><h2>إدارة الأخبار</h2><span>{news.length} خبر</span></div><div className="editor-card"><h3>{editingNews?'تعديل خبر':'إضافة خبر جديد'}</h3><input value={newsTitle} onChange={e=>setNewsTitle(e.target.value)} placeholder="عنوان الخبر"/><textarea value={newsBody} onChange={e=>setNewsBody(e.target.value)} placeholder="تفاصيل الخبر..." rows={4}/><input value={newsImage} onChange={e=>setNewsImage(e.target.value)} placeholder="رابط صورة الخبر (اختياري)"/><label className="checkline"><input type="checkbox" checked={newsTicker} onChange={e=>setNewsTicker(e.target.checked)}/> إظهار في الشريط الإخباري</label><div className="editor-actions"><button className="btn btn-primary" onClick={saveNews}><Plus size={16}/> حفظ الخبر</button>{editingNews&&<button className="btn btn-light" onClick={()=>{setEditingNews(null);setNewsTitle('');setNewsBody('');setNewsImage('')}}>إلغاء</button>}</div></div><div className="admin-list">{news.map(n=><div key={n.id} className="admin-list-item"><div><b>{n.title}</b><small>{n.date} · {n.ticker?'في الشريط':'بدون شريط'}</small></div><button onClick={()=>editNews(n)} aria-label="تعديل"><Edit3/></button><button onClick={()=>setNews(prev=>prev.filter(x=>x.id!==n.id))} aria-label="حذف"><Trash2/></button></div>)}</div></>}
   {adminTab==='sections'&&<><div className="admin-title"><h2>إدارة الأقسام</h2><span>{sections.length} قسم</span></div><div className="editor-card"><h3>إضافة قسم جديد</h3><input value={sectionTitle} onChange={e=>setSectionTitle(e.target.value)} placeholder="عنوان القسم"/><textarea value={sectionDesc} onChange={e=>setSectionDesc(e.target.value)} placeholder="وصف القسم" rows={3}/><button className="btn btn-primary" onClick={()=>{if(sectionTitle.trim()){setSections(p=>[...p,{id:`s${Date.now()}`,title:sectionTitle,description:sectionDesc,items:[]}]);setSectionTitle('');setSectionDesc('')}}}><Plus size={16}/> إضافة القسم</button></div><div className="admin-list">{sections.map(s=><div key={s.id} className="admin-list-item"><div><b>{s.title}</b><small>{s.description}</small></div><button onClick={()=>setSections(p=>p.filter(x=>x.id!==s.id))} aria-label="حذف"><Trash2/></button></div>)}</div></>}
   {adminTab==='settings'&&<><div className="admin-title"><h2>إعدادات الربط</h2></div><div className="settings-card"><p><b>حالة Supabase:</b> {isSupabaseConfigured?'تم إدخال الإعدادات':'غير مربوط'}</p><p><b>وضع العرض:</b> {PORTAL_CONFIG.demoMode?'تجريبي':'متصل'}</p><p className="muted">لتفعيل التخزين المركزي، أدخل رابط المشروع وPublishable Key في <code>src/config/portal.config.ts</code> ثم نفّذ ملف SQL الموجود في مجلد supabase/migrations.</p><p className="muted">أنشئ حساب المدير من Supabase Authentication. لا تستخدم service_role في المتصفح.</p></div></>}
  </div></div></>:<div className="lookup-card login-card"><div className="lookup-icon"><ShieldCheck/></div><h2>دخول الإدارة</h2><p className="muted">الدخول مخصص للمخولين بإدارة البوابة.</p><form onSubmit={login} className="login-form"><input type="email" required value={adminEmail} onChange={e=>setAdminEmail(e.target.value)} placeholder="البريد الإلكتروني الإداري"/><input type="password" required value={adminPass} onChange={e=>setAdminPass(e.target.value)} placeholder="كلمة المرور"/><button className="btn btn-primary" type="submit"><LogIn size={17}/> تسجيل الدخول</button></form></div>}</main>}
  <footer className="footer"><div className="container footer-main"><div className="footer-brand"><div className="brand-mark"><Building2/></div><div><b>حركة الصادقون</b><small>مجموعة المركز</small></div></div><p>بوابة إلكترونية لاستقبال طلبات المساعدة الطبية والإنسانية والمعيشية ومتابعتها.</p><div className="footer-links"><button onClick={()=>setPage('home')}>الرئيسية</button><button onClick={()=>setPage('services')}>الخدمات</button><button onClick={()=>setPage('news')}>الأخبار</button><button onClick={()=>setPage('inquiry')}>الاستعلامات</button></div></div><div className="footer-bottom"><div className="container"><button type="button" className="copyright-trigger" onClick={handleSecretTap} aria-label="مدخل الإدارة">© {new Date().getFullYear()} حركة الصادقون - مجموعة المركز. جميع الحقوق محفوظة.</button></div></div></footer>
  {notice&&<div className="toast"><CheckCircle2 size={18}/><span>{notice}</span><button onClick={()=>setNotice('')}><X size={16}/></button></div>}
  {formOpen&&<div className="modal-backdrop" onClick={()=>setFormOpen(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setFormOpen(false)}><X/></button><span className="kicker">استمارة إلكترونية</span><h2>{services.find(s=>s.id===formService)?.title}</h2><p className="muted">يرجى ملء الحقول بدقة. الحقول المشار إليها مطلوبة.</p><form onSubmit={submitRequest} className="request-form"><label>الاسم الكامل *<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="الاسم الرباعي"/></label><label>رقم الهاتف *<input required value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="07xxxxxxxxx" inputMode="tel" pattern="[0-9+() -]{8,18}"/></label><label>المنطقة / محل السكن *<input required value={form.area} onChange={e=>setForm({...form,area:e.target.value})} placeholder="المحافظة، القضاء، المنطقة"/></label><label>المهنة أو الحالة الوظيفية (اختياري)<input value={form.occupation} onChange={e=>setForm({...form,occupation:e.target.value})} placeholder="اختياري"/></label><label>شرح الطلب باختصار *<textarea rows={4} required value={form.details} onChange={e=>setForm({...form,details:e.target.value})} placeholder="اشرح نوع المساعدة المطلوبة دون إدراج معلومات طبية أو شخصية غير ضرورية"/></label><label className="checkline"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/> أوافق على استخدام بيانات الاتصال والطلب بالقدر اللازم لمراجعته والتواصل معي بشأنه.</label><button className="btn btn-primary" type="submit"><Send size={17}/> إرسال الطلب</button></form></div></div>}
  {selectedNews&&<div className="modal-backdrop" onClick={()=>setSelectedNews(null)}><div className="modal news-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setSelectedNews(null)}><X/></button>{selectedNews.image&&<img className="news-modal-img" src={selectedNews.image} alt=""/>}<span className="kicker">خبر وإعلان</span><h2>{selectedNews.title}</h2><small className="muted"><CalendarDays size={14}/> {selectedNews.date}</small><p>{selectedNews.body}</p></div></div>}
 </div>
}
function ServiceCard({item,onClick}:{item:ServiceItem,onClick:()=>void}){const Icon=item.icon;return <button className="service-card" onClick={onClick}><div className="service-icon"><Icon size={25}/></div><h3>{item.title}</h3><p>{item.desc}</p><span className="service-link">ابدأ الآن <ArrowUpLeft size={16}/></span></button>}
function NewsCard({item,onClick}:{item:NewsItem,onClick:()=>void}){return <button className="news-card" onClick={onClick}><div className="news-thumb">{item.image?<img src={item.image} alt=""/>:<div className="news-placeholder"><Newspaper size={35}/></div>}<span>خبر</span></div><div className="news-card-body"><small><CalendarDays size={13}/> {item.date}</small><h3>{item.title}</h3><p>{item.body}</p><b>اقرأ التفاصيل <ArrowLeft size={14}/></b></div></button>}
function PageTitle({kicker,title,desc}:{kicker:string,title:string,desc:string}){return <div className="page-title"><span className="kicker">{kicker}</span><h1>{title}</h1><p>{desc}</p></div>}
function Empty({text}:{text:string}){return <div className="empty-state"><ClipboardList size={32}/><p>{text}</p></div>}

export default App

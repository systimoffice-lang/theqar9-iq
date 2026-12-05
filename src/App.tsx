import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpLeft, Bell, Building2, CalendarDays, CheckCircle2, ChevronDown, ClipboardList, FileText, Home, Image, LayoutDashboard, LogIn, Menu, Newspaper, Search, Send, Settings, ShieldCheck, Users, X, Plus, Trash2, Edit3, LogOut, ExternalLink, Phone, MapPin, Clock3, Sparkles } from 'lucide-react'
import { PORTAL_CONFIG } from './config/portal.config'
import { portalApi, type PortalField } from './lib/portal-api'

type NewsItem = { id:string; title:string; body:string; date:string; image:string; ticker:boolean }
type Section = { id:string; title:string; description:string; items:string[] }
type RequestItem = { id:string; name:string; phone:string; nationalId:string; service:string; serviceId?:string; details:string; date:string; status:string }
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
 {id:'citizen-profile',title:'عمل بروفايل المواطن',desc:'إنشاء ملف تعريفي للمواطن لتسهيل تنظيم بياناته وطلبات الخدمات ومتابعتها.',icon:Users},
 {id:'review',title:'طلبات المراجعة',desc:'تقديم طلب ومتابعة حالته إلكترونياً.',icon:FileText},
 {id:'inquiry',title:'استعلام عن طلب',desc:'معرفة آخر تحديث باستخدام رقم الطلب أو رقم الهاتف.',icon:Search}
]
const readStore = <T,>(key:string, fallback:T):T => { try { const v=localStorage.getItem(key); return v?JSON.parse(v) as T:fallback } catch { return fallback } }
function App(){
 const [tab,setTab]=useState('home'), [mobileOpen,setMobileOpen]=useState(false)
 const [news,setNews]=useState<NewsItem[]>(()=>readStore('sq_news',initialNews))
 const [sections,setSections]=useState<Section[]>(()=>readStore('sq_sections',initialSections))
 const [services,setServices]=useState<ServiceItem[]>(()=>{const saved=readStore<any[]>('sq_services',[]);const merged=[...initialServices.filter(base=>!saved.some(item=>item.id===base.id)),...saved];return merged.map(item=>({...item,icon:initialServices.find(x=>x.id===item.id)?.icon||FileText}))})
 const [serviceTitle,setServiceTitle]=useState(''),[serviceDesc,setServiceDesc]=useState(''),[serviceSheet,setServiceSheet]=useState(''),[serviceFieldsText,setServiceFieldsText]=useState('')
 const [adminToken,setAdminToken]=useState(''),[formFields,setFormFields]=useState<PortalField[]>([]),[formValues,setFormValues]=useState<Record<string,string>>({}),[savingService,setSavingService]=useState(false)
 const [requests,setRequests]=useState<RequestItem[]>([])
 const [formService,setFormService]=useState('medical-assistance'),[formOpen,setFormOpen]=useState(false)
 const [notice,setNotice]=useState(''),[query,setQuery]=useState(''),[queryPhone,setQueryPhone]=useState(''),[found,setFound]=useState<RequestItem|null>(null),[loadingRequests,setLoadingRequests]=useState(false)
 const [adminEmail,setAdminEmail]=useState(''),[adminPass,setAdminPass]=useState(''),[adminUser,setAdminUser]=useState(false),[adminLoginLoading,setAdminLoginLoading]=useState(false)
 const [adminTab,setAdminTab]=useState('requests'),[editingNews,setEditingNews]=useState<NewsItem|null>(null)
 const [newsTitle,setNewsTitle]=useState(''),[newsBody,setNewsBody]=useState(''),[newsImage,setNewsImage]=useState(''),[newsTicker,setNewsTicker]=useState(true)
 const [sectionTitle,setSectionTitle]=useState(''),[sectionDesc,setSectionDesc]=useState('')
 const [selectedNews,setSelectedNews]=useState<NewsItem|null>(null)
 const [form,setForm]=useState({name:'',phone:'',nationalId:'',area:'',occupation:'',details:''})
 const [consent,setConsent]=useState(false)
 useEffect(()=>{localStorage.setItem('sq_news',JSON.stringify(news))},[news])
 useEffect(()=>{localStorage.setItem('sq_sections',JSON.stringify(sections))},[sections])
 useEffect(()=>{localStorage.setItem('sq_services',JSON.stringify(services.map(({icon,...rest})=>rest)))},[services])
 useEffect(()=>{ void portalApi.services().then(result=>{const live=result.services||[];setServices(live.map(item=>({...initialServices.find(x=>x.id===item.id),id:item.id,title:item.title,desc:initialServices.find(x=>x.id===item.id)?.desc||'خدمة إلكترونية',icon:initialServices.find(x=>x.id===item.id)?.icon||FileText} as ServiceItem))) }).catch(()=>setNotice('تعذر تحميل قائمة الخدمات من Google Sheets.')) },[])
 const loadRequests=async()=>{if(!adminToken)return;setLoadingRequests(true);try{const results=await Promise.all(services.map(async service=>{const result=await portalApi.requests(adminToken,service.id);return (result.rows||[]).map((r:any)=>({id:r.requestCode||r.request_code||r['المعرف']||'',name:r.name||'',phone:r.phone||'',nationalId:'',service:service.title,serviceId:service.id,details:'',date:r.created_at||r.createdAt||'',status:r.status||'قيد المراجعة'}))}));setRequests(results.flat().filter(r=>r.id).sort((a,b)=>String(b.date).localeCompare(String(a.date))))}catch{setNotice('تعذر تحميل طلبات الخدمات من Google Sheets.')}finally{setLoadingRequests(false)}};
 useEffect(()=>{if(adminUser&&adminToken&&services.length)void loadRequests()},[adminUser,adminToken,services]);
 const changeRequestStatus=async(id:string,status:string)=>{const item=requests.find(r=>r.id===id);if(!item?.serviceId)return;try{await portalApi.updateStatus(adminToken,item.serviceId,id,status);setRequests(prev=>prev.map(r=>r.id===id?{...r,status}:r));setNotice('تم تحديث حالة الطلب في Google Sheets.')}catch{setNotice('تعذر تحديث حالة الطلب.')}}
 const ticker=useMemo(()=>news.filter(n=>n.ticker),[news])
 const setPage=(p:string)=>{setTab(p);setMobileOpen(false);window.scrollTo({top:0,behavior:'smooth'})}
 const openForm=async(id:string)=>{setFormService(id);setFormOpen(true);setFormFields([]);setFormValues({});setNotice('');try{const schema=await portalApi.schema(id);setFormFields(schema.fields||[]);setFormValues(Object.fromEntries((schema.fields||[]).map(field=>[field.key,''])))}catch{setFormOpen(false);setNotice('هذه الخدمة غير مربوطة بورقة Google Sheets بعد. أضفها من الإدارة أولاً.')}}
 const submitRequest=async(e:React.FormEvent)=>{
  e.preventDefault()
  try{
   const result=await portalApi.submit(formService,formValues)
   setNotice('تم استلام طلبك بنجاح. رقم الطلب: '+result.requestCode)
   setFormValues({});setConsent(false);setFormOpen(false)
  }catch(error){setNotice('تعذر إرسال الطلب إلى Google Sheets: '+(error instanceof Error?error.message:'خطأ غير معروف'))}
 }
 const lookup=async()=>{
  setFound(null);if(!query.trim()||!queryPhone.trim())return
  try{let match:any=null;let serviceTitle='';for(const service of services){const result=await portalApi.lookup(service.id,query.trim(),queryPhone.trim());if(result.request){match=result.request;serviceTitle=service.title;break}}if(match)setFound({id:match.requestCode,name:'',phone:'',nationalId:'',service:serviceTitle,details:'',date:match.createdAt||new Date().toISOString(),status:match.status});else setNotice('لم يتم العثور على طلب مطابق لرقم الطلب والهاتف.')}
  catch{setNotice('تعذر الاستعلام من Google Sheets حالياً.')}
 }
 const login=async(e:React.FormEvent)=>{
  e.preventDefault()
  if(adminLoginLoading)return
  setNotice('جارٍ التحقق من بيانات الإدارة…')
  setAdminLoginLoading(true)
  try{
   const result=await portalApi.login(adminEmail.trim(),adminPass)
   setAdminToken(result.adminToken);setAdminUser(true);setPage('admin');setNotice('تم تسجيل الدخول بنجاح.')
  }catch(error){
   const reason=error instanceof Error?error.message:'UNKNOWN_LOGIN_ERROR'
   const messages:Record<string,string>={
    ADMIN_LOGIN_FAILED:'اسم المستخدم أو كلمة المرور غير مطابقين للقيم المحفوظة في إعدادات Apps Script.',
    ADMIN_LOGIN_TEMPORARILY_LOCKED:'تم إيقاف المحاولات مؤقتاً. انتظر 15 دقيقة ثم أعد المحاولة.',
    ADMIN_CREDENTIALS_NOT_CONFIGURED:'بيانات المدير غير مضبوطة في مشروع Apps Script المستخدم للنشر.',
    UPSTREAM_UNAVAILABLE:'تعذر الاتصال بخدمة Google Apps Script. تحقق من رابط النشر.',
    FAILED_TO_FETCH:'تعذر الوصول إلى خادم الموقع. تحقق من الاتصال ثم أعد المحاولة.'
   }
   setNotice(messages[reason]||('فشل تسجيل الدخول: '+reason))
  }finally{setAdminLoginLoading(false)}
 }
 const logout=()=>{setAdminToken('');setAdminUser(false);setAdminPass('');setPage('home')}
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
   {adminTab==='requests'&&<><div className="admin-title"><h2>الطلبات الواردة</h2><span>{requests.length} طلب</span><button className="btn btn-light" onClick={()=>void loadRequests()} disabled={loadingRequests}>{loadingRequests?'جارٍ التحديث…':'تحديث القائمة'}</button></div>{requests.length===0?<Empty text="لا توجد طلبات مسجلة في ورقة الخدمة حالياً."/ >:<div className="table-wrap"><table><thead><tr><th>رقم الطلب</th><th>الاسم</th><th>الخدمة</th><th>الهاتف</th><th>الحالة</th><th>تحديث الحالة</th></tr></thead><tbody>{requests.map(r=><tr key={r.id}><td>{r.id}</td><td>{r.name}</td><td>{r.service}</td><td>{r.phone}</td><td><span className="status">{r.status}</span></td><td><select aria-label="تحديث حالة الطلب" value={r.status} onChange={e=>void changeRequestStatus(r.id,e.target.value)}><option>قيد المراجعة</option><option>قيد التدقيق</option><option>مقبول</option><option>مرفوض</option><option>مكتمل</option></select></td></tr>)}</tbody></table></div>}</>}
   {adminTab==='services'&&<><div className="admin-title"><h2>إدارة الخدمات</h2><span>{services.length} خدمة</span></div><div className="editor-card"><h3>إضافة خدمة جديدة وربطها بشيت</h3><input value={serviceTitle} onChange={e=>setServiceTitle(e.target.value)} placeholder="اسم الخدمة"/><input value={serviceSheet} onChange={e=>setServiceSheet(e.target.value)} placeholder="اسم ورقة Google Sheets الجديدة"/><textarea value={serviceDesc} onChange={e=>setServiceDesc(e.target.value)} placeholder="وصف الخدمة" rows={2}/><textarea value={serviceFieldsText} onChange={e=>setServiceFieldsText(e.target.value)} placeholder="عناوين الأعمدة — كل عنوان بسطر مستقل. مثال: الاسم الكامل، رقم الهاتف، عنوان السكن" rows={5}/><button className="btn btn-primary" disabled={savingService} onClick={async()=>{const title=serviceTitle.trim(),fields=serviceFieldsText.split('\n').map(x=>x.trim()).filter(Boolean),sheet=serviceSheet.trim()||title;if(!title||!fields.length){setNotice('أدخل اسم الخدمة وعناوين الأعمدة.');return}const slug='service-'+Date.now().toString(36);setSavingService(true);try{const result=await portalApi.addService(adminToken,slug,title,sheet,fields);setServices(p=>[...p,{id:result.service.id,title:result.service.title,desc:serviceDesc.trim()||'خدمة إلكترونية جديدة',icon:FileText}]);setServiceTitle('');setServiceDesc('');setServiceSheet('');setServiceFieldsText('');setNotice('تم إنشاء ورقة الخدمة وربطها بالموقع.')}catch(error){setNotice('تعذرت إضافة الخدمة: '+(error instanceof Error?error.message:'خطأ'))}finally{setSavingService(false)}}}><Plus size={16}/> {savingService?'جارٍ الإنشاء…':'إنشاء الخدمة والشيت'}</button><p className="muted">سيتم إنشاء تبويب جديد داخل ملف Google Sheets، وتتحول عناوين الأعمدة إلى حقول الاستمارة تلقائياً.</p></div><div className="admin-list">{services.map(s=><div key={s.id} className="admin-list-item"><div><b>{s.title}</b><small>{s.desc}</small></div></div>)}</div></>}
   {adminTab==='news'&&<><div className="admin-title"><h2>إدارة الأخبار</h2><span>{news.length} خبر</span></div><div className="editor-card"><h3>{editingNews?'تعديل خبر':'إضافة خبر جديد'}</h3><input value={newsTitle} onChange={e=>setNewsTitle(e.target.value)} placeholder="عنوان الخبر"/><textarea value={newsBody} onChange={e=>setNewsBody(e.target.value)} placeholder="تفاصيل الخبر..." rows={4}/><input value={newsImage} onChange={e=>setNewsImage(e.target.value)} placeholder="رابط صورة الخبر (اختياري)"/><label className="checkline"><input type="checkbox" checked={newsTicker} onChange={e=>setNewsTicker(e.target.checked)}/> إظهار في الشريط الإخباري</label><div className="editor-actions"><button className="btn btn-primary" onClick={saveNews}><Plus size={16}/> حفظ الخبر</button>{editingNews&&<button className="btn btn-light" onClick={()=>{setEditingNews(null);setNewsTitle('');setNewsBody('');setNewsImage('')}}>إلغاء</button>}</div></div><div className="admin-list">{news.map(n=><div key={n.id} className="admin-list-item"><div><b>{n.title}</b><small>{n.date} · {n.ticker?'في الشريط':'بدون شريط'}</small></div><button onClick={()=>editNews(n)} aria-label="تعديل"><Edit3/></button><button onClick={()=>setNews(prev=>prev.filter(x=>x.id!==n.id))} aria-label="حذف"><Trash2/></button></div>)}</div></>}
   {adminTab==='sections'&&<><div className="admin-title"><h2>إدارة الأقسام</h2><span>{sections.length} قسم</span></div><div className="editor-card"><h3>إضافة قسم جديد</h3><input value={sectionTitle} onChange={e=>setSectionTitle(e.target.value)} placeholder="عنوان القسم"/><textarea value={sectionDesc} onChange={e=>setSectionDesc(e.target.value)} placeholder="وصف القسم" rows={3}/><button className="btn btn-primary" onClick={()=>{if(sectionTitle.trim()){setSections(p=>[...p,{id:`s${Date.now()}`,title:sectionTitle,description:sectionDesc,items:[]}]);setSectionTitle('');setSectionDesc('')}}}><Plus size={16}/> إضافة القسم</button></div><div className="admin-list">{sections.map(s=><div key={s.id} className="admin-list-item"><div><b>{s.title}</b><small>{s.description}</small></div><button onClick={()=>setSections(p=>p.filter(x=>x.id!==s.id))} aria-label="حذف"><Trash2/></button></div>)}</div></>}
   {adminTab==='settings'&&<><div className="admin-title"><h2>إعدادات الربط</h2></div><div className="settings-card"><p><b>قاعدة البيانات:</b> Google Sheets</p><p><b>اتصال الموقع:</b> Cloudflare Pages Function → Google Apps Script</p><p className="muted">تُحفظ طلبات الخدمات في تبويبات Google Sheets، وتُقرأ عناوين الأعمدة لتكوين الاستمارات تلقائياً.</p></div></>}
  </div></div></>:<div className="lookup-card login-card"><div className="lookup-icon"><ShieldCheck/></div><h2>دخول الإدارة</h2><p className="muted">أدخل اسم المستخدم وكلمة المرور المخصصين للإدارة.</p><form onSubmit={login} className="login-form"><input type="text" required value={adminEmail} onChange={e=>setAdminEmail(e.target.value)} placeholder="اسم المستخدم الإداري" autoComplete="username"/><input type="password" required value={adminPass} onChange={e=>setAdminPass(e.target.value)} placeholder="كلمة المرور"/><button className="btn btn-primary" type="submit" disabled={adminLoginLoading}>{adminLoginLoading?'جارٍ التحقق…':<><LogIn size={17}/> تسجيل الدخول</>}</button></form></div>}</main>}
  <footer className="footer"><div className="container footer-main"><div className="footer-brand"><div className="brand-mark"><Building2/></div><button type="button" className="footer-admin-trigger" onClick={()=>{setPage('admin');setNotice('تم فتح مدخل الإدارة. سجّل الدخول بحساب المدير المعتمد.')}} aria-label="فتح إدارة البوابة"><b>حركة الصادقون</b><small>مجموعة المركز</small></button></div><p>بوابة إلكترونية لاستقبال طلبات المساعدة الطبية والإنسانية والمعيشية ومتابعتها.</p><div className="footer-links"><button onClick={()=>setPage('home')}>الرئيسية</button><button onClick={()=>setPage('services')}>الخدمات</button><button onClick={()=>setPage('news')}>الأخبار</button><button onClick={()=>setPage('inquiry')}>الاستعلامات</button></div></div><div className="footer-bottom"><div className="container"><button type="button" className="copyright-trigger" onClick={()=>{setPage('admin');setNotice('تم فتح مدخل الإدارة. سجّل الدخول بحساب المدير المعتمد.')}} aria-label="مدخل الإدارة">© {new Date().getFullYear()} حركة الصادقون - مجموعة المركز. جميع الحقوق محفوظة.</button></div></div></footer>
  {notice&&<div className="toast"><CheckCircle2 size={18}/><span>{notice}</span><button onClick={()=>setNotice('')}><X size={16}/></button></div>}
  {formOpen&&<div className="modal-backdrop" onClick={()=>setFormOpen(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setFormOpen(false)}><X/></button><span className="kicker">استمارة إلكترونية</span><h2>{services.find(s=>s.id===formService)?.title}</h2><p className="muted">يرجى ملء الحقول بدقة. الحقول المشار إليها مطلوبة.</p><form onSubmit={submitRequest} className="request-form">{formFields.map(field=><label key={field.key}>{field.name}{field.required?' *':''}<input required={field.required} value={formValues[field.key]||''} onChange={e=>setFormValues(prev=>({...prev,[field.key]:e.target.value}))} placeholder={'أدخل '+field.name}/></label>)}<label className="checkline"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/> أوافق على استخدام بيانات الاتصال والطلب بالقدر اللازم لمراجعته والتواصل معي بشأنه.</label><button className="btn btn-primary" type="submit"><Send size={17}/> إرسال الطلب</button></form></div></div>}
  {selectedNews&&<div className="modal-backdrop" onClick={()=>setSelectedNews(null)}><div className="modal news-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setSelectedNews(null)}><X/></button>{selectedNews.image&&<img className="news-modal-img" src={selectedNews.image} alt=""/>}<span className="kicker">خبر وإعلان</span><h2>{selectedNews.title}</h2><small className="muted"><CalendarDays size={14}/> {selectedNews.date}</small><p>{selectedNews.body}</p></div></div>}
 </div>
}
function ServiceCard({item,onClick}:{item:ServiceItem,onClick:()=>void}){const Icon=item.icon;return <button className="service-card" onClick={onClick}><div className="service-icon"><Icon size={25}/></div><h3>{item.title}</h3><p>{item.desc}</p><span className="service-link">ابدأ الآن <ArrowUpLeft size={16}/></span></button>}
function NewsCard({item,onClick}:{item:NewsItem,onClick:()=>void}){return <button className="news-card" onClick={onClick}><div className="news-thumb">{item.image?<img src={item.image} alt=""/>:<div className="news-placeholder"><Newspaper size={35}/></div>}<span>خبر</span></div><div className="news-card-body"><small><CalendarDays size={13}/> {item.date}</small><h3>{item.title}</h3><p>{item.body}</p><b>اقرأ التفاصيل <ArrowLeft size={14}/></b></div></button>}
function PageTitle({kicker,title,desc}:{kicker:string,title:string,desc:string}){return <div className="page-title"><span className="kicker">{kicker}</span><h1>{title}</h1><p>{desc}</p></div>}
function Empty({text}:{text:string}){return <div className="empty-state"><ClipboardList size={32}/><p>{text}</p></div>}

export default App

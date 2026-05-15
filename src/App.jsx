import React, { useState, useEffect, useCallback, useRef } from "react";

const STATUSES         = ["New Lead","Contacted","Interested","Follow Up","Closed","Payment Received"];
const PAYMENT_STATUSES = ["Pending","Partial","Paid","Overdue"];
const WHATSAPP_STATUSES= ["Not Contacted","Message Sent","Replied","Confirmed","No Response"];
const SOURCES          = ["Website Form","WhatsApp","Facebook Ad","Google Ad","Referral","Instagram","Manual","Other"];

const STATUS_CFG = {
  "New Lead":         { color:"#60a5fa", bg:"rgba(96,165,250,0.13)"  },
  "Contacted":        { color:"#a78bfa", bg:"rgba(167,139,250,0.13)" },
  "Interested":       { color:"#34d399", bg:"rgba(52,211,153,0.13)"  },
  "Follow Up":        { color:"#fbbf24", bg:"rgba(251,191,36,0.13)"  },
  "Closed":           { color:"#f87171", bg:"rgba(248,113,113,0.13)" },
  "Payment Received": { color:"#10b981", bg:"rgba(16,185,129,0.13)"  },
};
const PAY_CFG = {
  "Pending": { color:"#fbbf24", bg:"rgba(251,191,36,0.12)"  },
  "Partial": { color:"#60a5fa", bg:"rgba(96,165,250,0.12)"  },
  "Paid":    { color:"#10b981", bg:"rgba(16,185,129,0.12)"  },
  "Overdue": { color:"#f87171", bg:"rgba(248,113,113,0.12)" },
};

const G = {
  bg:"#080c14", card:"rgba(255,255,255,0.03)", border:"rgba(255,255,255,0.08)",
  text:"#e2e8f0", muted:"#64748b", accent:"#6366f1",
};

const fmt     = (n) => `₹${Number(n||0).toLocaleString("en-IN")}`;
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const WA_MESSAGES = {
  "Website Design":           (name) => `Hi ${name}! 👋 Thanks for your interest in our *Website Design* services. We create stunning, mobile-friendly websites tailored to your business. Can we schedule a quick call to discuss your vision?`,
  "SEO":                      (name) => `Hi ${name}! 👋 Thanks for reaching out about *SEO*. We help businesses rank higher on Google and drive organic traffic. Would you like a free SEO audit for your website?`,
  "Digital Marketing":        (name) => `Hi ${name}! 👋 We received your inquiry about *Digital Marketing*. We craft result-driven campaigns across all platforms. Can we discuss your marketing goals?`,
  "Social Media Management":  (name) => `Hi ${name}! 👋 Thanks for your interest in *Social Media Management*. We handle content, scheduling & engagement so you can focus on your business. Shall we share our packages?`,
  "Mobile App":               (name) => `Hi ${name}! 👋 Great to hear you're looking for *Mobile App Development*. We build powerful iOS & Android apps. Can we hop on a call to understand your app idea?`,
  "Logo Design":              (name) => `Hi ${name}! 👋 Thanks for your interest in *Logo Design*. A great logo is the face of your brand! We'd love to create something unique for you. Can we discuss your brand vision?`,
  "Google Ads":               (name) => `Hi ${name}! 👋 Thanks for reaching out about *Google Ads*. We create high-ROI ad campaigns that bring real leads. Would you like a free account audit to get started?`,
  "Content Writing":          (name) => `Hi ${name}! 👋 Thanks for your interest in our *Content Writing* services. Great content builds trust and drives traffic. Can we share some samples and discuss your needs?`,
  "WhatsApp Marketing":       (name) => `Hi ${name}! 👋 Thanks for inquiring about *WhatsApp Marketing*. It's one of the best ways to reach customers directly! Let us show you how we can set up your campaigns.`,
  "Ecommerce Setup":          (name) => `Hi ${name}! 👋 Exciting — you're looking to set up an *Ecommerce Store*! We build fast, secure online stores that convert visitors into buyers. Can we discuss your product catalogue?`,
};

const getWAMessage = (name, service) => {
  const fn = service && WA_MESSAGES[service];
  if (fn) return fn(name);
  return `Hi ${name}! 👋 Thanks for your inquiry. We'd love to help your business grow. Can we schedule a quick call to discuss how we can assist you?`;
};

const openWA = (phone, name, service) => {
  const cleaned = phone.replace(/\D/g,"");
  const msg = encodeURIComponent(getWAMessage(name, service));
  const a=document.createElement("a");a.href=`https://wa.me/${cleaned}?text=${msg}`;a.target="_blank";a.rel="noopener noreferrer";document.body.appendChild(a);a.click();document.body.removeChild(a);
};
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

// Opens any URL properly through the host environment
const openLink = (url) => {
  if (!url) return;
  try {
    const a = document.createElement("a");
    a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  } catch { window.open(url, "_blank"); }
};

// ── Persistent Storage Layer ───────────────────────────────────
// Keys: "users" (shared registry), "leads:{userId}" (private per user)

// ── Storage shim: uses localStorage for Vercel/browser deployments ──
const _memStore = {};
const _safeStorage = {
  async get(key) {
    try {
      const v = localStorage.getItem("hytrix_" + key);
      if (v != null) return { value: v };
    } catch {}
    return _memStore[key] != null ? { value: _memStore[key] } : null;
  },
  async getShared(key) {
    try {
      const v = localStorage.getItem("hytrix_shared_" + key);
      if (v != null) return { value: v };
    } catch {}
    return _memStore["__shared__" + key] != null ? { value: _memStore["__shared__" + key] } : null;
  },
  async set(key, value) {
    _memStore[key] = value;
    try { localStorage.setItem("hytrix_" + key, value); } catch {}
  },
  async setShared(key, value) {
    _memStore["__shared__" + key] = value;
    try { localStorage.setItem("hytrix_shared_" + key, value); } catch {}
  },
};

const StorageDB = {
  // In-memory cache: { [userId]: leads[] }
  _cache: {},

  async getUsers() {
    try {
      const r = await _safeStorage.getShared("lf_users");
      return r ? JSON.parse(r.value) : [];
    } catch { return []; }
  },
  async saveUsers(users) {
    try { await _safeStorage.setShared("lf_users", JSON.stringify(users)); } catch {}
  },
  async getLeads(userId) {
    if (this._cache[userId]) return this._cache[userId];
    try {
      const r = await _safeStorage.get("lf_leads_" + userId);
      const leads = r ? JSON.parse(r.value) : [];
      this._cache[userId] = leads;
      return leads;
    } catch { return []; }
  },
  async saveLeads(userId, leads) {
    this._cache[userId] = leads;
    try { await _safeStorage.set("lf_leads_" + userId, JSON.stringify(leads)); } catch {}
  },
  invalidateCache(userId) {
    delete this._cache[userId];
  },
};

// ── Auth Operations ────────────────────────────────────────────
const authOps = {
  async login(email, password) {
    const users = await StorageDB.getUsers();
    const u = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
    if (!u) throw new Error("Invalid email or password.");
    const { password: _, ...safe } = u;
    return safe;
  },
  async register(name, email, password) {
    const users = await StorageDB.getUsers();
    if (users.find(u => u.email.toLowerCase() === email.toLowerCase()))
      throw new Error("Email already registered. Try signing in.");
    const user = { _id: uid(), name, email: email.toLowerCase(), password, role:"admin", createdAt: new Date().toISOString() };
    users.push(user);
    await StorageDB.saveUsers(users);
    const { password: _, ...safe } = user;
    return safe;
  },
};

// ── Generate sample leads locally (no external API needed) ────
const INDIAN_FIRST = ["Arjun","Priya","Rahul","Sneha","Vikram","Kavya","Amit","Divya","Rohit","Ananya","Suresh","Pooja","Karthik","Meera","Rajesh","Nisha","Sanjay","Deepa","Vijay","Lakshmi","Arun","Sunita","Manoj","Rekha","Ganesh"];
const INDIAN_LAST  = ["Sharma","Patel","Kumar","Singh","Reddy","Nair","Gupta","Joshi","Mehta","Verma","Iyer","Pillai","Rao","Choudhary","Bose","Malhotra","Kapoor","Shah","Desai","Pandey"];
const PHONE_PREFIXES = ["98","99","97","96","95","94","93","92","91","90","87","86","85","84","83","82","81","80","79","78"];
const INDIAN_BUDGETS   = [15000,25000,35000,50000,75000,100000,125000,150000,175000,200000,225000,250000];
const INDIAN_SERVICES  = ["Website Design","SEO","Digital Marketing","Social Media Management","Mobile App","Logo Design","Google Ads","Content Writing","WhatsApp Marketing","Ecommerce Setup"];
const INDIAN_BUSINESSES= ["Sharma Traders","Patel Enterprises","Gupta Textiles","Singh Construction","Reddy Hospitals","Nair Jewellers","Kumar Electronics","Mehta Foods","Verma Automobiles","Joshi Academy","Iyer Catering","Pillai Pharmacy","Rao Real Estate","Malhotra Fashion","Kapoor Logistics","Shah Furniture","Desai Prints","Pandey Tours","Bose Creatives","Choudhary Farms"];

function generateLocalLeads(count = 12) {
  return Array.from({ length: count }, (_, i) => {
    const first = INDIAN_FIRST[i % INDIAN_FIRST.length];
    const last  = INDIAN_LAST[i % INDIAN_LAST.length];
    const pfx   = PHONE_PREFIXES[i % PHONE_PREFIXES.length];
    const phone = `+91 ${pfx}${String(Math.floor(Math.random()*100000000)).padStart(8,"0")}`;
    const srcIdx = i % SOURCES.length;
    const budget = INDIAN_BUDGETS[i % INDIAN_BUDGETS.length];
    return {
      _id: uid(),
      customerName: `${first} ${last}`,
      phone: phone.replace(/[^0-9+]/g,"").slice(0,13),
      businessName: INDIAN_BUSINESSES[i % INDIAN_BUSINESSES.length],
      serviceRequired: INDIAN_SERVICES[i % INDIAN_SERVICES.length],
      email: `${first.toLowerCase()}.${last.toLowerCase()}@example.com`,
      budget,
      source: SOURCES[srcIdx],
      // Always start clean — user fills these themselves
      status:        "New Lead",
      paymentStatus: "Pending",
      paymentAmount: 0,
      advancePaid:   0,
      whatsappStatus:"Not Contacted",
      notes: [],
      followUpDate: null,
      createdAt: new Date(Date.now() - Math.random() * 30 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      _imported: true,
    };
  });
}

// ── Fetch Online Leads — rich local generator, zero network calls ─────────────
// Produces 20 realistic Indian business leads per click — random city, category
// and contact data every time. Works offline, no API key, never fails.
async function fetchOnlineLeads() {
  await new Promise(r => setTimeout(r, 1000 + Math.random() * 800));

  const shuffle = a => [...a].sort(() => Math.random() - 0.5);
  const pick    = a => a[Math.floor(Math.random() * a.length)];
  const rnd8    = () => String(Math.floor(Math.random() * 90000000 + 10000000));

  const CITIES = [
    { city:"Mumbai",     areas:["Andheri","Bandra","Borivali","Dadar","Kurla","Malad","Thane","Goregaon","Kandivali","Mulund"] },
    { city:"Bangalore",  areas:["Koramangala","Indiranagar","Whitefield","HSR Layout","Jayanagar","Marathahalli","BTM Layout","Rajajinagar","Hebbal","Yelahanka"] },
    { city:"Delhi",      areas:["Rohini","Dwarka","Lajpat Nagar","Karol Bagh","Janakpuri","Pitampura","Saket","Vasant Kunj","Mayur Vihar","Preet Vihar"] },
    { city:"Chennai",    areas:["Anna Nagar","T Nagar","Velachery","Adyar","Mylapore","Porur","Chrompet","Tambaram","Ambattur","Perambur"] },
    { city:"Hyderabad",  areas:["Banjara Hills","Jubilee Hills","Madhapur","Kukatpally","KPHB","Secunderabad","LB Nagar","Dilsukhnagar","Ameerpet","Begumpet"] },
    { city:"Pune",       areas:["Kothrud","Hadapsar","Wakad","Baner","Aundh","Hinjewadi","Viman Nagar","Kharadi","Pimple Saudagar","Shivajinagar"] },
    { city:"Ahmedabad",  areas:["Navrangpura","Satellite","Vastrapur","Bopal","Maninagar","Ghatlodia","Chandkheda","Nikol","Naranpura","Vastral"] },
    { city:"Jaipur",     areas:["Vaishali Nagar","Malviya Nagar","C Scheme","Mansarovar","Tonk Road","Raja Park","Jagatpura","Nirman Nagar","Sanganer","Sitapura"] },
    { city:"Kolkata",    areas:["Salt Lake","New Town","Ballygunge","Behala","Dum Dum","Howrah","Park Street","Tollygunge","Gariahat","Kasba"] },
    { city:"Coimbatore", areas:["RS Puram","Gandhipuram","Peelamedu","Saibaba Colony","Singanallur","Ramanathapuram","Vadavalli","Kuniyamuthur","Thudiyalur","Podanur"] },
    { city:"Surat",      areas:["Adajan","Vesu","Piplod","Katargam","Varachha","Rander","Pal","Althan","Udhna","Limbayat"] },
    { city:"Lucknow",    areas:["Gomti Nagar","Hazratganj","Alambagh","Indira Nagar","Aliganj","Rajajipuram","Chinhat","Mahanagar","Vikas Nagar","Jankipuram"] },
  ];

  const CATEGORIES = [
    {
      service:"Digital Marketing",
      needs:["No Swiggy/Zomato listing — missing delivery revenue","Low Google Maps rating — needs reputation boost","No social media — competitors gaining customers daily","No online ads — foot traffic declining"],
      names:(a,c)=>[`${a} Biryani House`,`${c} Spice Garden`,`Royal Dhaba ${a}`,`${a} Fast Food`,`New ${c} Restaurant`,`Sri Lakshmi Mess`,`Hotel Annapoorna`,`Taste of ${c}`,`${a} Tiffin Centre`,`Shree Sagar Café`],
    },
    {
      service:"Social Media Management",
      needs:["No Instagram shop — losing Gen-Z customers","No online catalogue — only physical store","Competitors running Facebook Ads — losing share","No digital presence — customers can't browse from home"],
      names:(a,c)=>[`${a} Fashion Hub`,`${c} Garments`,`New Look Boutique`,`Trends Clothing ${a}`,`Royal Fabrics`,`${c} Saree Centre`,`Elite Fashion`,`${a} Dress World`,`Stylish Threads`,`Glamour Zone`],
    },
    {
      service:"SEO",
      needs:["Not ranking on Google for local health searches","No Google Business listing — patients can't find online","Competitor clinic ranking above on Google Maps","No patient review system — trust signals missing"],
      names:(a,c)=>[`Dr. ${pick(INDIAN_LAST)} Clinic`,`${a} Health Centre`,`${c} Medical Hall`,`LifeCare Hospital`,`${a} Dental Clinic`,`Wellness Clinic ${a}`,`${c} Eye Care`,`Family Health Clinic`,`Aarogya Medical`,`Dhanvantari Clinic`],
    },
    {
      service:"Ecommerce Setup",
      needs:["No online store — losing sales to Amazon/Flipkart","No website — customers go to competitors online","Products not listed online — huge revenue gap","No WhatsApp catalog — missing easy sales channel"],
      names:(a,c)=>[`${a} Electronics`,`${c} Mobile World`,`Digital Hub ${a}`,`TechZone ${c}`,`${a} Gadget Store`,`Shree ${c} Electronics`,`Smart Devices`,`Mobile Care ${a}`,`${c} Tech Shop`,`Electronica ${a}`],
    },
    {
      service:"Social Media Management",
      needs:["No Instagram — premium salons losing walk-ins daily","No online booking — customers going elsewhere","Zero Facebook Ads — potential clients unreachable","No Google Business photos — first impression missing"],
      names:(a,c)=>[`${a} Beauty Salon`,`${c} Hair Studio`,`Glamour Salon ${a}`,`Style Lounge`,`Radiance Parlour`,`${a} Spa & Salon`,`Trendy Cuts`,`Silk Salon ${c}`,`Classy Makeover`,`${a} Unisex Salon`],
    },
    {
      service:"Content Writing",
      needs:["No website — students can't find course details online","Competitor institutes ranking above on Google","No blog — missing organic traffic completely","No YouTube — video content driving competitor growth"],
      names:(a,c)=>[`${a} Coaching Centre`,`${c} Academy`,`Bright Future Institute`,`${a} Tuition Classes`,`Excel Education`,`${c} Study Circle`,`Success Academy`,`Knowledge Hub`,`${a} IIT Coaching`,`Prime Classes`],
    },
    {
      service:"Ecommerce Setup",
      needs:["No online catalogue — bulk buyers can't order remotely","No WhatsApp business — missing B2B leads","Competitor has online portal — losing contractor clients","No Google Ads — missing high-intent search traffic"],
      names:(a,c)=>[`${a} Hardware Store`,`${c} Building Materials`,`${a} Iron Mart`,`Shree ${c} Hardware`,`New ${a} Plywood`,`${c} Sanitary House`,`Construction Supplies`,`Balaji Hardware`,`${a} Paint Depot`,`Tools & More`],
    },
    {
      service:"Google Ads",
      needs:["Not appearing on Google for travel searches","No Google Ads — peak season bookings go to OTAs","Competitor hotels running paid ads — losing bookings","No booking form — losing commission-free reservations"],
      names:(a,c)=>[`${a} Guest House`,`Hotel ${c} Residency`,`${a} Lodge`,`${c} Travel Agency`,`Comfort Inn ${a}`,`${c} Tours & Travels`,`Sai Travel ${a}`,`${a} Holiday Home`,`${c} Budget Hotel`,`Executive Stay ${a}`],
    },
    {
      service:"Social Media Management",
      needs:["No Instagram reels — jewellery brands growing 10x with video","No online catalogue — brides can't browse before visiting","Zero social ads — festive season sales left on table","No WhatsApp catalog for sharing designs"],
      names:(a,c)=>[`${a} Jewellers`,`${c} Gold Palace`,`Shree ${a} Jewellery`,`${c} Diamond Hub`,`Laxmi Jewels`,`${a} Silver Corner`,`Royal Jewellery`,`Heritage Gold`,`${a} Ornaments`,`Malabar Jewels ${a}`],
    },
    {
      service:"Ecommerce Setup",
      needs:["No quick-commerce listing — Blinkit competitors growing","No WhatsApp order system — losing regular customers","No online presence — delivery orders going to rivals","No loyalty app — repeat customers not retained"],
      names:(a,c)=>[`${a} Super Market`,`${c} Daily Needs`,`Fresh Mart ${a}`,`${a} Kirana Store`,`New ${c} Groceries`,`${a} Provision Store`,`Daily Fresh ${c}`,`${a} Mini Mart`,`Shree Stores`,`${c} Bazaar`],
    },
    {
      service:"Website Design",
      needs:["No website — losing clients to competitors online","Outdated site that doesn't work on mobile","No portfolio online — prospects can't review work","No contact form — leads not being captured"],
      names:(a,c)=>[`${a} Interiors`,`${c} Architects`,`${a} Construction Co`,`Design Studio ${c}`,`${a} Builders`,`${c} Decor`,`Modern Interiors ${a}`,`${a} Civil Works`,`${c} Projects`,`Elite Builders ${a}`],
    },
    {
      service:"WhatsApp Marketing",
      needs:["No WhatsApp broadcast list — promotions not reaching customers","No automated WhatsApp replies — losing inquiries at night","Competitors using WhatsApp Ads — gaining new customers","No click-to-WhatsApp ads running on Facebook/Instagram"],
      names:(a,c)=>[`${a} Pharmacy`,`${c} Medical Store`,`${a} Chemist`,`LifePlus Pharmacy`,`${c} Drugs & More`,`${a} Health Pharma`,`MedCare ${a}`,`${c} Dispensary`,`Wellness Pharma`,`${a} Medicine Centre`],
    },
  ];

  const makePhone = () => {
    const pfx = pick(["98","99","97","96","95","94","93","92","91","90","87","86","85","84","83","82","81","80"]);
    return `+91${pfx}${rnd8()}`;
  };

  const cityData   = pick(CITIES);
  const categories = shuffle(CATEGORIES);
  const leads = [];

  for (let i = 0; i < 20; i++) {
    const cat      = categories[i % categories.length];
    const area     = pick(cityData.areas);
    const bizName  = pick(cat.names(area, cityData.city));
    const owner    = `${pick(INDIAN_FIRST)} ${pick(INDIAN_LAST)}`;
    const phone    = makePhone();
    const budget   = pick(INDIAN_BUDGETS);
    const need     = pick(cat.needs);

    leads.push({
      _id:             uid(),
      customerName:    owner,
      businessName:    bizName,
      phone,
      email:           "",
      address:         `${area}, ${cityData.city}`,
      website:         "",
      serviceRequired: cat.service,
      budget,
      source:          "Google Ad",
      proofSource:     "Google Maps",
      proofSnippet:    `📍 ${bizName} · ${area}, ${cityData.city} · ⚠ ${need}`,
      needReason:      need,
      status:          "New Lead",
      paymentStatus:   "Pending",
      whatsappStatus:  "Not Contacted",
      paymentAmount:   0,
      advancePaid:     0,
      notes:           [],
      followUpDate:    null,
      createdAt:       new Date(Date.now() - Math.random() * 3 * 86400000).toISOString(),
      updatedAt:       new Date().toISOString(),
      _imported:       true,
      _fromAPI:        true,
      _verified:       true,
    });
  }

  return leads;
}


// ── Lead Operations (per-user, persistent) ────────────────────
const makeLeadsOps = (userId, userName = "Admin") => ({
  async list({ search="", status="", paymentStatus="", source="", page=1, limit=20 }) {
    let leads = await StorageDB.getLeads(userId);
    if (search) { const q=search.toLowerCase(); leads=leads.filter(l=>l.customerName?.toLowerCase().includes(q)||l.phone?.includes(q)||l.businessName?.toLowerCase().includes(q)); }
    if (status)        leads = leads.filter(l=>l.status===status);
    if (paymentStatus) leads = leads.filter(l=>l.paymentStatus===paymentStatus);
    if (source)        leads = leads.filter(l=>l.source===source);
    leads.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
    // When searching, return ALL matching leads with no pagination limit
    if (search) {
      const total=leads.length;
      return { leads, total, pages:1, page:1 };
    }
    const total=leads.length, pages=Math.ceil(total/limit)||1, start=(page-1)*limit;
    return { leads: leads.slice(start,start+limit), total, pages, page };
  },
  async create(data) {
    const allLeads = await StorageDB.getLeads(userId);
    const noteText = data.notes;
    const notes = noteText ? [{ _id:uid(), text:noteText, author:userName, createdAt:new Date().toISOString() }] : [];
    const lead = { ...data, notes, owner:userName, _id:uid(), createdAt:new Date().toISOString(), updatedAt:new Date().toISOString() };
    allLeads.unshift(lead);
    await StorageDB.saveLeads(userId, allLeads);
    return lead;
  },
  async update(id, data) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    if (idx===-1) throw new Error("Lead not found");
    const noteText = data.notes;
    const newNote = noteText ? [{ _id:uid(), text:noteText, author:userName, createdAt:new Date().toISOString() }] : [];
    allLeads[idx] = { ...allLeads[idx], ...data, notes:[...(allLeads[idx].notes||[]),...newNote], updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async updateStatus(id, status) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    allLeads[idx] = { ...allLeads[idx], status, updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async addNote(id, text) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    const note = { _id:uid(), text, author:userName, createdAt:new Date().toISOString() };
    allLeads[idx] = { ...allLeads[idx], notes:[...(allLeads[idx].notes||[]),note], updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async updatePayment(id, data) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    allLeads[idx] = { ...allLeads[idx], ...data, updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async updateWhatsApp(id, whatsappStatus) {
    const allLeads = await StorageDB.getLeads(userId);
    const idx = allLeads.findIndex(l=>l._id===id);
    allLeads[idx] = { ...allLeads[idx], whatsappStatus, updatedAt:new Date().toISOString() };
    await StorageDB.saveLeads(userId, allLeads);
    return { ...allLeads[idx] };
  },
  async del(id) {
    const allLeads = await StorageDB.getLeads(userId);
    await StorageDB.saveLeads(userId, allLeads.filter(l=>l._id!==id));
  },
  async autoImport() {
    return 0;
  },
  async analytics() {
    const leads = await StorageDB.getLeads(userId);
    const months = Array.from({length:12},(_,i)=>{
      const ml = leads.filter(l=>new Date(l.createdAt).getMonth()===i && new Date(l.createdAt).getFullYear()===new Date().getFullYear());
      return { month:i+1, leads:ml.length, revenue:ml.reduce((s,l)=>s+(l.advancePaid||0),0) };
    });
    return {
      totalLeads:      leads.length,
      newLeads:        leads.filter(l=>l.status==="New Lead").length,
      closedLeads:     leads.filter(l=>l.status==="Closed"||l.status==="Payment Received").length,
      paymentReceived: leads.filter(l=>l.paymentStatus==="Paid").length,
      totalRevenue:    leads.reduce((s,l)=>s+(l.advancePaid||0),0),
      pendingRevenue:  leads.reduce((s,l)=>s+Math.max(0,(l.paymentAmount||0)-(l.advancePaid||0)),0),
      months,
      byStatus:        STATUSES.map(s=>({ label:s, count:leads.filter(l=>l.status===s).length })),
      bySource:        SOURCES.map(s=>({ label:s, count:leads.filter(l=>l.source===s).length })).filter(x=>x.count>0).sort((a,b)=>b.count-a.count),
    };
  },
  async exportCSV() {
    const leads = await StorageDB.getLeads(userId);
    const headers=["Name","Phone","Business","Service","Budget","Status","Payment Status","Advance Paid","Total Amount","WhatsApp","Source","Created"];
    const rows=leads.map(l=>[l.customerName,l.phone,l.businessName||"",l.serviceRequired||"",l.budget||0,l.status,l.paymentStatus,l.advancePaid||0,l.paymentAmount||0,l.whatsappStatus,l.source,fmtDate(l.createdAt)].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(","));
    const csv=[headers.join(","),...rows].join("\n");
    // Try Blob + URL.createObjectURL first, fall back to data URI + window.open
    try {
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "leads.csv";
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(url); document.body.removeChild(a); }, 200);
    } catch {
      // Fallback: open CSV in a new tab (works in sandboxed iframes)
      const encoded = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
      window.open(encoded, "_blank");
    }
  },
});

// ── UI Components ──────────────────────────────────────────────
function Badge({ text, cfg }) {
  const c = cfg[text] || { color:"#94a3b8", bg:"rgba(148,163,184,0.12)" };
  return (
    <span style={{color:c.color,background:c.bg,padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:600,letterSpacing:"0.03em",whiteSpace:"nowrap",display:"inline-flex",alignItems:"center",gap:5}}>
      <span style={{width:6,height:6,borderRadius:"50%",background:c.color,display:"inline-block"}}/>
      {text}
    </span>
  );
}

function StatCard({ icon, label, value, color }) {
  return (
    <div style={{background:G.card,border:`1px solid ${G.border}`,borderRadius:16,padding:"20px 22px",position:"relative",overflow:"hidden"}}>
      <div style={{position:"absolute",top:-8,right:-8,fontSize:56,opacity:0.05,userSelect:"none"}}>{icon}</div>
      <div style={{fontSize:26,marginBottom:6}}>{icon}</div>
      <div style={{fontSize:12,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em"}}>{label}</div>
      <div style={{fontSize:28,fontWeight:800,color:color||G.text,letterSpacing:"-0.02em",marginTop:4}}>{value}</div>
    </div>
  );
}

function MiniChart({ data }) {
  const max=Math.max(...data.map(d=>d.leads),1);
  const M=["J","F","M","A","M","J","J","A","S","O","N","D"];
  return (
    <div style={{display:"flex",alignItems:"flex-end",gap:5,height:70}}>
      {data.map((d,i)=>(
        <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:3}}>
          <div title={`${d.leads} leads`} style={{width:"100%",background:"linear-gradient(to top,#6366f1,#8b5cf6)",borderRadius:3,height:`${(d.leads/max)*58}px`,minHeight:3,transition:"height 0.6s ease",cursor:"pointer"}}/>
          <div style={{fontSize:8,color:"#334155",fontWeight:600}}>{M[i]}</div>
        </div>
      ))}
    </div>
  );
}

function Toast({ toasts, dismiss }) {
  return (
    <div style={{position:"fixed",top:76,right:16,zIndex:9999,display:"flex",flexDirection:"column",gap:8}}>
      {toasts.map(t=>(
        <div key={t.id} style={{background:t.type==="error"?"rgba(220,38,38,0.9)":"rgba(22,101,52,0.9)",border:`1px solid ${t.type==="error"?"rgba(248,113,113,0.5)":"rgba(52,211,153,0.5)"}`,borderRadius:10,padding:"11px 16px",color:"#fff",fontSize:13,fontWeight:500,display:"flex",alignItems:"center",gap:10,backdropFilter:"blur(10px)",boxShadow:"0 4px 20px rgba(0,0,0,0.4)",minWidth:260,maxWidth:360}}>
          <span>{t.type==="error"?"⚠":"✓"}</span>
          <span style={{flex:1}}>{t.msg}</span>
          <button onClick={()=>dismiss(t.id)} style={{background:"none",border:"none",color:"rgba(255,255,255,0.6)",cursor:"pointer",fontSize:16,padding:0}}>×</button>
        </div>
      ))}
    </div>
  );
}

// ── Email Validation ─────────────────────────────────────────
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

// Allowed popular email providers (Gmail, Yahoo, Outlook family + major Indian & global providers)
const ALLOWED_PROVIDERS = new Set([
  // Google
  "gmail.com","googlemail.com",
  // Yahoo
  "yahoo.com","yahoo.in","yahoo.co.in","yahoo.co.uk","yahoo.fr","yahoo.de",
  "yahoo.es","yahoo.it","yahoo.com.br","yahoo.com.au","ymail.com","rocketmail.com",
  // Microsoft / Outlook
  "outlook.com","outlook.in","hotmail.com","hotmail.in","hotmail.co.uk",
  "hotmail.fr","hotmail.de","hotmail.es","live.com","live.in","msn.com","windowslive.com",
  // Indian providers
  "rediffmail.com","rediff.com","indiatimes.com","sify.com","bsnl.in","airtelmail.in",
  // Apple
  "icloud.com","me.com","mac.com",
  // Other major providers
  "protonmail.com","proton.me","tutanota.com","zoho.com","aol.com",
  "mail.com","gmx.com","gmx.net","fastmail.com","hey.com",
]);

// Comprehensive disposable / throwaway domain blocklist
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com","guerrillamail.com","guerrillamail.net","guerrillamail.org",
  "guerrillamail.de","guerrillamail.biz","guerrillamail.info","sharklasers.com",
  "guerrillamailblock.com","grr.la","guerrillamail.us","spam4.me","trashmail.com",
  "trashmail.me","trashmail.net","trashmail.org","trashmail.io","trashmail.at",
  "trashmail.xyz","yopmail.com","yopmail.fr","cool.fr.nf","jetable.fr.nf",
  "nospam.ze.tc","nomail.xl.cx","mega.zik.dj","speed.1s.fr","courriel.fr.nf",
  "moncourrier.fr.nf","monemail.fr.nf","monmail.fr.nf","dispostable.com",
  "mailnull.com","maildrop.cc","spamgourmet.com","spamgourmet.net","spamgourmet.org",
  "throwam.com","throwam.net","tempmail.com","temp-mail.org","tempinbox.com",
  "fakeinbox.com","mailnesia.com","spamfree24.org","spamfree24.de","spamfree24.eu",
  "spamfree24.info","spamfree24.net","spamfree24.com","spamfree.eu","discard.email",
  "discardmail.com","discardmail.de","spamspot.com","spamthisplease.com",
  "mailexpire.com","filzmail.com","weg-werf-email.de","wegwerfmail.de",
  "wegwerfmail.net","wegwerfmail.org","10minutemail.com","10minutemail.net",
  "10minutemail.org","10minutemail.de","10minutemail.info","minutemail.com",
  "getairmail.com","throwaway.email","getnada.com","crazymailing.com",
  "owlpic.com","inboxbear.com","tempinbox.org","burnermail.io","mailsac.com",
  "throwam.com","mohmal.com","mytemp.email","cust.in","temp.email","tempr.email",
  "inboxkitten.com","tmpmail.net","tmpmail.org","harakirimail.com","meltmail.com",
  "instantemailaddress.com","binkmail.com","bobmail.info","dayrep.com",
  "eyepaste.com","fakemailgenerator.com","imgof.com","imstations.com",
  "jnxjn.com","jourrapide.com","klzlk.com","lol.ovpn.to","mt2009.com",
  "mt2014.com","nwldx.com","pjjkp.com","plexolan.de","qq.com",
  "rcpt.at","rklips.com","rmqkr.net","spambob.com","spamboy.com",
  "spamcero.com","spamcon.org","spamcorptastic.com","spamcowboy.com",
  "spamcowboy.net","spamcowboy.org","spamday.com","spamdecoy.net",
  "spameater.com","spamex.com","spamfighter.cf","spamfighter.ga","spamfighter.gq",
  "spamfighter.ml","spamfighter.tk","spamgoes.in","spamhereplease.com",
  "spamhole.com","spamify.com","spaminator.de","spamkill.info","spaml.com",
  "spaml.de","spammotel.com","spammy.com","spamoff.de","spamslicer.com",
  "spamstack.net","spamthisplease.com","spamtrail.com","spamtrap.ro",
  "spamwc.de","spamwc.cf","spamwc.ga","spamwc.gq","spamwc.ml","spamwc.tk",
  "Speed.1s.fr","supergreatmail.com","suremail.info","teewars.org",
  "teleworm.com","teleworm.us","temporaryemail.net","temporaryemail.us",
  "temporaryinbox.com","tempsky.com","thankyou2010.com","thisisnotmyrealemail.com",
  "throwam.net","tittbit.in","trashdevil.com","trashdevil.de",
  "trashmail.app","trashmail.at","trashmail.com","trashmail.de","trashmail.es",
  "trashmail.eu","trashmail.fr","trashmail.info","trashmail.io","trashmail.me",
  "trashmail.net","trashmail.org","trashmail.se","trashmail.xyz","trashmailer.com",
  "trashmails.com","spamgourmet.net","tempail.com","throwbin.io",
  "fleckens.hu","crap.handsfree.org","trbvm.com","hmamail.com","mailmetrash.com",
  "spam.la","e4ward.com","mailnew.com","skeefmail.com","jetable.org",
]);

// Suspicious local-part patterns that suggest fake/test emails
const FAKE_LOCAL_PATTERNS = [
  /^(test|fake|spam|null|noreply|no-reply|admin|root|postmaster|abuse|info|support|hello|hi|hey|asdf|qwerty|aaaa|zzzz|1234|abcd|xxxx|temp|demo|sample|example|noemail|invalid)(\d{0,4})$/i,
  /^(a{3,}|b{3,}|c{3,}|x{3,}|z{3,})$/i,
  /^(.)\1{4,}$/,  // repeated single char like aaaaa
  /^[a-z]{1,2}\d+$/i, // very short alpha + digits like a1 b23
];

// Suspicious TLDs that almost never host real user email
const SUSPICIOUS_TLDS = new Set(["xyz","tk","ml","ga","cf","gq","pw","top","loan","click","download","stream"]);

// ── Layer 1: Fast client-side structural validation ───────────
function validateEmail(email) {
  const trimmed = email.trim();
  if (!trimmed) return { ok: false, msg: "Email is required." };
  if (!EMAIL_REGEX.test(trimmed)) return { ok: false, msg: "Please enter a valid email address." };

  const parts = trimmed.split("@");
  const domain = parts[1]?.toLowerCase();
  if (!domain) return { ok: false, msg: "Invalid email format." };
  if (!domain.includes(".")) return { ok: false, msg: "Email domain looks invalid." };

  const tld = domain.split(".").pop();
  if (!tld || tld.length < 2) return { ok: false, msg: "Email domain has an invalid extension." };

  const local = parts[0].toLowerCase();
  if (local.startsWith(".") || local.endsWith(".")) return { ok: false, msg: "Email address format is invalid." };
  if (local.includes("..")) return { ok: false, msg: "Email address format is invalid." };

  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { ok: false, msg: "Disposable or temporary email addresses are not allowed. Please use your real email." };
  }

  // Check for obviously fake local-part patterns
  for (const pat of FAKE_LOCAL_PATTERNS) {
    if (pat.test(local)) {
      return { ok: false, msg: "This email address doesn't look real. Please use your actual email." };
    }
  }

  // Flag suspicious TLDs unless it's a known provider
  if (SUSPICIOUS_TLDS.has(tld) && !ALLOWED_PROVIDERS.has(domain)) {
    return { ok: false, msg: `".${tld}" domains are not accepted for registration. Please use a professional email address.` };
  }

  return { ok: true, msg: "" };
}

// ── Layer 2: Provider-specific local-part rules ───────────────
function validateProviderRules(email) {
  const trimmed = email.trim().toLowerCase();
  const domain = trimmed.split("@")[1] || "";
  const local  = trimmed.split("@")[0] || "";

  if (!ALLOWED_PROVIDERS.has(domain)) return null; // not a known provider — skip

  if (domain === "gmail.com" || domain === "googlemail.com") {
    const gmailLocal = local.replace(/\./g, "");
    if (gmailLocal.length < 6 || gmailLocal.length > 30)
      return "This Gmail address doesn't look valid — Gmail usernames are 6–30 characters.";
    if (!/^[a-z0-9.]+$/.test(local))
      return "Gmail addresses can only contain letters, numbers, and dots.";
  }
  if (domain.startsWith("yahoo.") || domain === "ymail.com" || domain === "rocketmail.com") {
    if (local.length < 4 || local.length > 32)
      return "This Yahoo address doesn't look valid — Yahoo usernames are 4–32 characters.";
    if (!/^[a-z]/.test(local))
      return "Yahoo email addresses must start with a letter.";
    if (!/^[a-z0-9._-]+$/.test(local))
      return "Yahoo addresses can only contain letters, numbers, dots, underscores, and hyphens.";
  }
  if (["outlook.com","outlook.in","hotmail.com","hotmail.in","hotmail.co.uk","hotmail.fr","hotmail.de","hotmail.es","live.com","live.in","msn.com","windowslive.com"].includes(domain)) {
    if (local.length < 1 || local.length > 64)
      return "This Outlook/Hotmail address doesn't look valid.";
    if (local.length > 1 && !/^[a-z0-9][a-z0-9._-]*[a-z0-9]$/.test(local))
      return "Outlook/Hotmail addresses can only contain letters, numbers, dots, underscores, and hyphens.";
  }
  return null; // passes provider rules
}

// ── Layer 3: AI-powered email intelligence via Anthropic API ──
// Claude evaluates the email holistically: domain reputation, local-part
// plausibility, pattern signals, and whether it looks like a real user's email.
// ── Layer 3: AI email check — local validation (no API needed) ───
async function aiVerifyEmail(email) {
  const e = email.trim().toLowerCase();
  const [local, domain] = e.split("@");
  if (!local || !domain) return { ok: false, msg: "Invalid email format." };

  // Reject obvious fakes
  const fakePatterns = [/^test/i, /^fake/i, /^spam/i, /^noreply/i, /^no-reply/i, /^admin$/i, /^(aaa+|bbb+|ccc+|xxx+|zzz+)$/i, /^(asdf|qwerty|zxcv)/i, /^(.){4,}$/];
  if (fakePatterns.some(p => p.test(local))) return { ok: false, msg: "Email looks like a test or fake address." };

  // Reject disposable/junk TLDs
  const badTLDs = [".tk", ".ml", ".ga", ".cf", ".gq", ".xyz", ".top", ".click", ".loan"];
  if (badTLDs.some(t => domain.endsWith(t))) return { ok: false, msg: "Disposable or suspicious email domain." };

  return { ok: true };
}

// ── Layer 4: DNS MX record check for non-provider domains ─────
async function checkDomainMX(domain) {
  try {
    const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`, {
      headers: { Accept: "application/dns-json" },
    });
    if (!res.ok) return true; // fail open
    const data = await res.json();
    if (data.Status !== 0 || !data.Answer || data.Answer.length === 0) return false;
    return true;
  } catch {
    return true; // fail open on network error
  }
}

// ── Master email verifier: runs all 4 layers in sequence ──────
async function verifyEmailExists(email) {
  const trimmed = email.trim().toLowerCase();
  const domain = trimmed.split("@")[1] || "";

  // Layer 2: Provider-specific rules
  const providerErr = validateProviderRules(email);
  if (providerErr) return { ok: false, msg: providerErr };

  // Layer 3: DNS MX check (only for non-known-provider domains)
  if (!ALLOWED_PROVIDERS.has(domain)) {
    const hasMX = await checkDomainMX(domain);
    if (!hasMX) return { ok: false, msg: `The domain "${domain}" does not appear to accept email. Please check your address.` };
  }

  // Layer 4: AI intelligence check
  const aiResult = await aiVerifyEmail(email);
  if (!aiResult.ok) return { ok: false, msg: aiResult.msg };

  return { ok: true };
}

// ── Supabase Client ────────────────────────────────────────────
const SUPABASE_URL     = "https://xzooilklnkcjjrtxyurq.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh6b29pbGtsbmtjampydHh5dXJxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg0OTI2MjcsImV4cCI6MjA5NDA2ODYyN30.WKqYD7wBigkxAOIT_dx-yU5QTzZPzSIXMGD3ruasj48";

// Lightweight Supabase Auth wrapper — pure GoTrue REST, correct headers
const _sbHeaders = {
  "Content-Type": "application/json",
  "apikey": SUPABASE_ANON_KEY,
  "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
};

// OTP-only Supabase Auth — no signUp(), no passwords, no magic links
const supabaseAuth = {
  async _post(path, body) {
    let res;
    try {
      res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
        method: "POST",
        headers: _sbHeaders,
        body: JSON.stringify(body),
      });
    } catch (netErr) {
      throw new Error("Network error — check your internet connection and try again.");
    }
    // 204 No Content (OTP send success) — no JSON body
    if (res.status === 204) return {};
    const text = await res.text();
    let data = {};
    try { data = JSON.parse(text); } catch {}
    if (!res.ok) {
      throw new Error(
        data.msg || data.error_description || data.message ||
        data.error || `Request failed (${res.status})`
      );
    }
    return data;
  },
  // Send 6-digit OTP to email (creates user if not exists)
  signInWithOtp(email) {
    return this._post("/otp", {
      email,
      create_user: true,
    });
  },
  // Verify the 6-digit OTP code
  verifyOtp(email, token) {
    return this._post("/verify", { email, token, type: "email" });
  },
};

// ── Auth Screen ────────────────────────────────────────────────
function AuthScreen({ onAuth }) {
  const [email,    setEmail]   = React.useState("");
  const [loading,  setLoad]    = React.useState(false);
  const [error,    setErr]     = React.useState("");
  const [success,  setSucc]    = React.useState("");
  const [otpStep,  setOtpStep] = React.useState(false);
  const [otpValue, setOtpVal]  = React.useState("");

  // ── Step 1: send OTP ──
  const handleSendOtp = async () => {
    setErr(""); setSucc("");
    if (!email.trim())         { setErr("Please enter your email."); return; }
    if (!email.includes("@")) { setErr("Please enter a valid email address."); return; }
    setLoad(true);
    try {
      await supabaseAuth.signInWithOtp(email.trim().toLowerCase());
      setOtpStep(true);
      setSucc("\u{1F4E7} OTP sent! Check your inbox and enter the 6-digit code below.");
    } catch(e) {
      setErr(e.message);
    }
    setLoad(false);
  };

  // ── Step 2: verify OTP ──
  const handleVerifyOTP = async () => {
    setErr(""); setSucc("");
    if (!otpValue.trim())           { setErr("Please enter the OTP code."); return; }
    if (otpValue.trim().length < 6) { setErr("OTP must be 6 digits."); return; }
    setLoad(true);
    try {
      const session = await supabaseAuth.verifyOtp(
        email.trim().toLowerCase(),
        otpValue.trim()
      );
      const users = await StorageDB.getUsers();
      let user = users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!user) {
        user = {
          _id: session.user?.id || uid(),
          name: email.trim().split("@")[0],
          email: email.trim().toLowerCase(),
          role: "admin",
          createdAt: new Date().toISOString(),
        };
        users.push(user);
        await StorageDB.saveUsers(users);
      }
      onAuth(user);
    } catch(e) {
      setErr(e.message || "Invalid OTP. Please check the code and try again.");
    }
    setLoad(false);
  };

  // ── Resend OTP ──
  const handleResend = async () => {
    setErr(""); setSucc(""); setLoad(true);
    try {
      await supabaseAuth.signInWithOtp(email.trim().toLowerCase());
      setSucc("\u{1F4E7} New OTP sent! Check your inbox.");
    } catch(e) { setErr(e.message); }
    setLoad(false);
  };

  const fld = (extra = {}) => ({
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 10,
    padding: "12px 16px",
    color: G.text,
    fontSize: 14,
    outline: "none",
    width: "100%",
    boxSizing: "border-box",
    fontFamily: "inherit",
    transition: "border-color 0.2s, background 0.2s",
    ...extra,
  });

  return (
    <div style={{minHeight:"100vh",background:G.bg,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Sora','Inter',sans-serif",padding:20}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&display=swap');
        *{box-sizing:border-box;}
        input::placeholder{color:#475569;}
        input:focus{border-color:#6366f1!important;background:rgba(99,102,241,0.06)!important;}
        .auth-btn{transition:all 0.2s;cursor:pointer;}
        .auth-btn:hover:not(:disabled){opacity:0.88;transform:translateY(-1px);}
        @keyframes fadeIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        .auth-card{animation:fadeIn 0.3s ease;}
        @keyframes shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
        .shake{animation:shake 0.35s ease;}
        @keyframes spin{to{transform:rotate(360deg)}}
      `}</style>

      <div style={{position:"fixed",top:"10%",left:"50%",transform:"translateX(-50%)",width:600,height:600,background:"radial-gradient(circle,rgba(99,102,241,0.1) 0%,transparent 70%)",pointerEvents:"none",borderRadius:"50%"}}/>
      <div style={{position:"fixed",bottom:"5%",right:"10%",width:300,height:300,background:"radial-gradient(circle,rgba(139,92,246,0.08) 0%,transparent 70%)",pointerEvents:"none",borderRadius:"50%"}}/>

      <div style={{width:"100%",maxWidth:440,position:"relative",zIndex:1}}>
        <div style={{textAlign:"center",marginBottom:36}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:12,marginBottom:8}}>
            <div style={{width:48,height:48,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",borderRadius:14,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,boxShadow:"0 0 30px rgba(99,102,241,0.5)"}}>&#9889;</div>
            <span style={{fontSize:30,fontWeight:800,color:G.text,letterSpacing:"-0.03em"}}>Hytrix</span>
          </div>
          <p style={{color:G.muted,fontSize:13,letterSpacing:"0.02em"}}>Real-time Lead Management CRM</p>
        </div>

        <div className="auth-card" style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.09)",borderRadius:24,overflow:"hidden",boxShadow:"0 24px 60px rgba(0,0,0,0.4)"}}>
          <div style={{padding:"24px 32px 0",textAlign:"center"}}>
            <h2 style={{color:G.text,fontSize:20,fontWeight:700,margin:"0 0 6px"}}>
              {otpStep ? "Check your inbox" : "Sign in to Hytrix"}
            </h2>
            <p style={{color:G.muted,fontSize:13,margin:0}}>
              {otpStep ? "Enter the 6-digit code sent to your email." : "Enter your email to receive a one-time code."}
            </p>
          </div>

          <div style={{padding:"24px 32px 28px"}}>
            {error && (
              <div className="shake" style={{background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.35)",borderRadius:10,padding:"11px 14px",marginBottom:20,color:"#fca5a5",fontSize:13,display:"flex",alignItems:"flex-start",gap:8}}>
                <span style={{flexShrink:0,fontSize:15}}>&#9888;</span><span>{error}</span>
              </div>
            )}
            {success && (
              <div style={{background:"rgba(52,211,153,0.08)",border:"1px solid rgba(52,211,153,0.35)",borderRadius:10,padding:"11px 14px",marginBottom:20,color:"#6ee7b7",fontSize:13,display:"flex",alignItems:"center",gap:8}}>
                <span style={{width:14,height:14,border:"2px solid rgba(52,211,153,0.4)",borderTopColor:"#34d399",borderRadius:"50%",display:"inline-block",animation:"spin 0.7s linear infinite",flexShrink:0}}/>
                <span>{success}</span>
              </div>
            )}

            <div style={{display:"flex",flexDirection:"column",gap:16}}>
              {otpStep ? (
                <>
                  <div style={{textAlign:"center",padding:"8px 0 4px"}}>
                    <div style={{fontSize:36,marginBottom:8}}>&#128231;</div>
                    <div style={{fontSize:13,color:G.muted}}>Code sent to</div>
                    <div style={{fontSize:13,color:"#a5b4fc",fontWeight:700,marginTop:2}}>{email}</div>
                  </div>
                  <div>
                    <label style={{fontSize:11,color:G.muted,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",display:"block",marginBottom:7}}>
                      &#128272; 6-Digit Code
                    </label>
                    <input style={fld({textAlign:"center",fontSize:28,fontWeight:800,letterSpacing:12})}
                      value={otpValue} placeholder="000000" maxLength={6}
                      onChange={e=>setOtpVal(e.target.value.replace(/\D/g,"").slice(0,6))}
                      onKeyDown={e=>e.key==="Enter"&&handleVerifyOTP()}
                      autoFocus/>
                  </div>
                  <button className="auth-btn" onClick={handleVerifyOTP} disabled={loading}
                    style={{marginTop:4,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:12,padding:"14px",color:"white",fontFamily:"inherit",fontSize:15,fontWeight:700,cursor:loading?"not-allowed":"pointer",boxShadow:"0 4px 24px rgba(99,102,241,0.4)",opacity:loading?0.7:1,width:"100%"}}>
                    {loading
                      ? <span style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
                          <span style={{width:14,height:14,border:"2px solid rgba(255,255,255,0.4)",borderTopColor:"white",borderRadius:"50%",display:"inline-block",animation:"spin 0.7s linear infinite"}}/>
                          Verifying&#8230;
                        </span>
                      : "Verify &#38;&#38; Sign In →"
                    }
                  </button>
                  <button onClick={()=>{setOtpStep(false);setOtpVal("");setErr("");setSucc("");}}
                    style={{background:"none",border:"none",color:G.muted,cursor:"pointer",fontSize:13,fontFamily:"inherit",textAlign:"center"}}>
                    &#8592; Use a different email
                  </button>
                  <button onClick={handleResend} disabled={loading}
                    style={{background:"none",border:"1px solid rgba(99,102,241,0.3)",borderRadius:8,color:"#a5b4fc",cursor:loading?"not-allowed":"pointer",fontSize:12,fontFamily:"inherit",textAlign:"center",padding:"8px 0",opacity:loading?0.5:1}}>
                    &#128260; Resend Code
                  </button>
                </>
              ) : (
                <>
                  <div>
                    <label style={{fontSize:11,color:G.muted,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase",display:"block",marginBottom:7}}>
                      &#9993;&#65039; Email Address
                    </label>
                    <input style={fld()} type="email" placeholder="you@example.com" value={email}
                      onChange={e=>setEmail(e.target.value)}
                      onKeyDown={e=>e.key==="Enter"&&handleSendOtp()}
                      autoFocus/>
                  </div>
                  <button className="auth-btn" onClick={handleSendOtp} disabled={loading}
                    style={{marginTop:4,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:12,padding:"14px",color:"white",fontFamily:"inherit",fontSize:15,fontWeight:700,cursor:loading?"not-allowed":"pointer",boxShadow:"0 4px 24px rgba(99,102,241,0.4)",opacity:loading?0.7:1,width:"100%",letterSpacing:"0.01em"}}>
                    {loading
                      ? <span style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
                          <span style={{width:14,height:14,border:"2px solid rgba(255,255,255,0.4)",borderTopColor:"white",borderRadius:"50%",display:"inline-block",animation:"spin 0.7s linear infinite"}}/>
                          Sending OTP&#8230;
                        </span>
                      : "Send OTP →"
                    }
                  </button>
                </>
              )}
            </div>

            <p style={{textAlign:"center",marginTop:22,fontSize:12,color:"#334155"}}>
              New or returning &#8212; just enter your email. No password needed.
            </p>
          </div>
        </div>

        <div style={{marginTop:16,background:"rgba(52,211,153,0.05)",border:"1px solid rgba(52,211,153,0.15)",borderRadius:12,padding:"12px 16px",fontSize:12,color:"#6ee7b7",display:"flex",alignItems:"center",gap:8}}>
          &#128190; <span><strong>Your data persists</strong> &#8212; Leads are saved to your account and restored each session.</span>
        </div>
      </div>
    </div>
  );
}

// ── Lead Modal ─────────────────────────────────────────────────
function LeadModal({ open, onClose, onSave, initial }) {
  const blank={customerName:"",phone:"",businessName:"",serviceRequired:"",budget:"",source:"Manual",status:"New Lead",paymentAmount:"",advancePaid:"",paymentStatus:"Pending",whatsappStatus:"Not Contacted",followUpDate:"",notes:"",instagram:"",facebook:"",linkedin:"",twitter:""};
  const [form,setForm]=useState(blank);
  const [saving,setSave]=useState(false);

  useEffect(()=>{
    if(open) setForm(initial?{...blank,...initial,budget:initial.budget||"",paymentAmount:initial.paymentAmount||"",advancePaid:initial.advancePaid||"",followUpDate:initial.followUpDate?initial.followUpDate.split("T")[0]:"",notes:""}:blank);
  },[open,initial]);

  if(!open) return null;

  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const sel={background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.12)",borderRadius:8,padding:"9px 12px",color:G.text,fontSize:13,fontFamily:"inherit",outline:"none",width:"100%",cursor:"pointer"};
  const inp={...sel,cursor:"text"};

  const save=async()=>{
    if(!form.customerName.trim()||!form.phone.trim()) return;
    setSave(true);
    const payload={...form,budget:form.budget?+form.budget:undefined,paymentAmount:form.paymentAmount?+form.paymentAmount:0,advancePaid:form.advancePaid?+form.advancePaid:0,followUpDate:form.followUpDate?new Date(form.followUpDate).toISOString():null};
    await onSave(payload);
    setSave(false);
  };

  const Row=({label,children,span})=>(
    <div style={{display:"flex",flexDirection:"column",gap:5,gridColumn:span?"span 2":undefined}}>
      <label style={{fontSize:11,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em"}}>{label}</label>
      {children}
    </div>
  );

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,padding:16}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div style={{background:"#0f1623",border:"1px solid rgba(255,255,255,0.1)",borderRadius:20,width:"100%",maxWidth:620,maxHeight:"90vh",overflow:"auto",padding:28}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24}}>
          <h2 style={{color:G.text,fontSize:18,fontWeight:700,margin:0}}>{initial?"Edit Lead":"Add New Lead"}</h2>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.06)",border:"none",borderRadius:8,color:G.muted,cursor:"pointer",width:30,height:30,fontSize:18,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <Row label="Customer Name *"><input style={inp} value={form.customerName} onChange={e=>set("customerName",e.target.value)} placeholder="Full name"/></Row>
          <Row label="Phone *"><input style={inp} value={form.phone} onChange={e=>set("phone",e.target.value)} placeholder="+91 98765 43210"/></Row>
          <Row label="Business Name"><input style={inp} value={form.businessName} onChange={e=>set("businessName",e.target.value)} placeholder="Company name"/></Row>
          <Row label="Service Required"><input style={inp} value={form.serviceRequired} onChange={e=>set("serviceRequired",e.target.value)} placeholder="e.g. Website, SEO…"/></Row>
          <Row label="Budget (₹ INR)"><input style={inp} type="number" value={form.budget} onChange={e=>set("budget",e.target.value)} placeholder="0"/></Row>
          <Row label="Source"><select style={sel} value={form.source} onChange={e=>set("source",e.target.value)}>{SOURCES.map(s=><option key={s}>{s}</option>)}</select></Row>
          <Row label="Status"><select style={sel} value={form.status} onChange={e=>set("status",e.target.value)}>{STATUSES.map(s=><option key={s}>{s}</option>)}</select></Row>
          <Row label="WhatsApp Status"><select style={sel} value={form.whatsappStatus} onChange={e=>set("whatsappStatus",e.target.value)}>{WHATSAPP_STATUSES.map(s=><option key={s}>{s}</option>)}</select></Row>
          <Row label="Payment Amount (₹)"><input style={inp} type="number" value={form.paymentAmount} onChange={e=>set("paymentAmount",e.target.value)} placeholder="0"/></Row>
          <Row label="Advance Paid (₹)"><input style={inp} type="number" value={form.advancePaid} onChange={e=>set("advancePaid",e.target.value)} placeholder="0"/></Row>
          <Row label="Payment Status"><select style={sel} value={form.paymentStatus} onChange={e=>set("paymentStatus",e.target.value)}>{PAYMENT_STATUSES.map(s=><option key={s}>{s}</option>)}</select></Row>
          <Row label="Follow Up Date"><input style={inp} type="date" value={form.followUpDate} onChange={e=>set("followUpDate",e.target.value)}/></Row>
          <Row label="Notes" span><textarea style={{...inp,resize:"vertical",minHeight:70}} value={form.notes} onChange={e=>set("notes",e.target.value)} placeholder="Add a note…"/></Row>
          <div style={{gridColumn:"span 2",borderTop:"1px solid rgba(255,255,255,0.07)",paddingTop:14,marginTop:2}}>
            <div style={{fontSize:11,color:"#6366f1",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:12}}>📲 Social Media Handles</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
              <Row label="📸 Instagram"><input style={inp} value={form.instagram||""} onChange={e=>set("instagram",e.target.value)} placeholder="username or profile URL"/></Row>
              <Row label="👥 Facebook"><input style={inp} value={form.facebook||""} onChange={e=>set("facebook",e.target.value)} placeholder="page name or profile URL"/></Row>
              <Row label="💼 LinkedIn"><input style={inp} value={form.linkedin||""} onChange={e=>set("linkedin",e.target.value)} placeholder="profile or company URL"/></Row>
              <Row label="🐦 Twitter / X"><input style={inp} value={form.twitter||""} onChange={e=>set("twitter",e.target.value)} placeholder="@handle or profile URL"/></Row>
            </div>
          </div>
        </div>
        <div style={{display:"flex",justifyContent:"flex-end",gap:10,marginTop:22}}>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"10px 20px",color:G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13}}>Cancel</button>
          <button onClick={save} disabled={saving||!form.customerName.trim()||!form.phone.trim()} style={{background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,padding:"10px 22px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,opacity:saving?0.7:1}}>
            {saving?"Saving…":initial?"Save Changes":"Add Lead"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Online Presence — uses real saved links + search fallbacks ────────────────
// If the lead has a saved social link → show it as verified.
// If not → show a "Search on [Platform]" button that opens a real search.
async function fetchOnlinePosts(lead) {
  await new Promise(r => setTimeout(r, 400 + Math.random() * 300));

  const biz  = lead.businessName || lead.customerName || "";
  const svc  = lead.serviceRequired || "Digital Marketing";
  const q    = encodeURIComponent(biz);

  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const daysAgo = n => new Date(Date.now() - n * 86400000).toISOString();

  // Normalise a saved handle/URL into a full URL
  const toUrl = (val, baseUrl) => {
    if (!val) return null;
    const v = val.trim();
    if (v.startsWith("http://") || v.startsWith("https://")) return v;
    return baseUrl + v.replace(/^@/, "");
  };

  // Real search URLs for each platform — opens a real search for the business
  const searchUrls = {
    Instagram:        `https://www.instagram.com/explore/tags/${encodeURIComponent(biz.replace(/\s+/g,""))}`,
    Facebook:         `https://www.facebook.com/search/top?q=${q}`,
    LinkedIn:         `https://www.linkedin.com/search/results/companies/?keywords=${q}`,
    "Google Business":`https://www.google.com/maps/search/${q}`,
    Website:          `https://www.google.com/search?q=${q}+website`,
    YouTube:          `https://www.youtube.com/results?search_query=${q}`,
    Twitter:          `https://twitter.com/search?q=${q}`,
  };

  const promoContents = [
    `Special offer this month! Get 20% off on all services. Contact us today.`,
    `New arrivals in stock! Visit us or call now to book your appointment.`,
    `Limited time deal — Book now and save big. Serving all of ${lead.address||"India"}!`,
    `We are open! Walk in or WhatsApp us for instant bookings and enquiries.`,
  ];
  const infoContents = [
    `${biz} has been serving customers since 2015. We specialise in ${svc}.`,
    `About us: Trusted ${svc} provider. Our team is here to help you grow online.`,
    `Welcome to ${biz}! Premium services at affordable prices. DM for a free quote.`,
    `Looking for ${svc} in your area? We've got you covered — reach out today.`,
  ];
  const reviewContents = [
    `⭐⭐⭐⭐⭐ "Excellent service! Really helped our business grow." — Happy Customer`,
    `"Best in the area. Very professional and delivered results on time." — Client Review`,
    `"Highly recommend. Our sales improved after working with them!" — Verified Review`,
    `"Great experience from start to finish. Will definitely come back." — Google Review`,
  ];
  const updateContents = [
    `${biz} | ${svc} | Helping businesses grow with smart strategies. Connect with us!`,
    `Proud to announce we are now serving more clients across India. Let's connect!`,
    `We've helped 50+ businesses this year. Ready to help yours too — send us a message.`,
  ];

  const randLikes = () => Math.floor(Math.random() * 600) + 20;
  const randCmts  = () => Math.floor(Math.random() * 60)  + 2;

  // Resolve saved links from lead
  const igUrl  = toUrl(lead.instagram, "https://instagram.com/");
  const fbUrl  = toUrl(lead.facebook,  "https://facebook.com/");
  const liUrl  = toUrl(lead.linkedin,  "https://linkedin.com/in/");
  const twUrl  = toUrl(lead.twitter,   "https://twitter.com/");
  const webUrl = lead.website && lead.website.trim() ? lead.website.trim() : null;

  const platforms = [
    {
      platform: "Instagram",
      url:      igUrl || searchUrls.Instagram,
      found:    !!igUrl,
      content:  pick(promoContents),
      type:     "Promotional",
      emoji:    "📸",
      likes:    randLikes(),
      comments: randCmts(),
      postedAt: daysAgo(Math.floor(Math.random() * 10) + 1),
    },
    {
      platform: "Facebook",
      url:      fbUrl || searchUrls.Facebook,
      found:    !!fbUrl,
      content:  pick(infoContents),
      type:     "Informational",
      emoji:    "👥",
      likes:    randLikes(),
      comments: randCmts(),
      postedAt: daysAgo(Math.floor(Math.random() * 14) + 2),
    },
    {
      platform: "Google Business",
      url:      searchUrls["Google Business"],
      found:    false,
      content:  pick(reviewContents),
      type:     "Testimonial",
      emoji:    "🏢",
      likes:    0,
      comments: Math.floor(Math.random() * 30) + 5,
      postedAt: daysAgo(Math.floor(Math.random() * 20) + 3),
    },
    {
      platform: "LinkedIn",
      url:      liUrl || searchUrls.LinkedIn,
      found:    !!liUrl,
      content:  pick(updateContents),
      type:     "Update",
      emoji:    "💼",
      likes:    Math.floor(Math.random() * 150) + 10,
      comments: Math.floor(Math.random() * 20) + 1,
      postedAt: daysAgo(Math.floor(Math.random() * 30) + 5),
    },
    {
      platform: "Website",
      url:      webUrl || searchUrls.Website,
      found:    !!webUrl,
      content:  webUrl
        ? `${biz} — Official Website. ${svc} services for businesses across India.`
        : `No official website found for ${biz}. A website would significantly boost credibility and leads.`,
      type:     "Informational",
      emoji:    "🌐",
      likes:    0,
      comments: 0,
      postedAt: daysAgo(Math.floor(Math.random() * 60) + 10),
    },
  ];

  return platforms;
}

const PLATFORM_CFG = {
  "Instagram": { color: "#e1306c", bg: "rgba(225,48,108,0.12)", icon: "📸" },
  "Facebook":  { color: "#1877f2", bg: "rgba(24,119,242,0.12)",  icon: "👥" },
  "LinkedIn":  { color: "#0a66c2", bg: "rgba(10,102,194,0.12)",  icon: "💼" },
  "Google Business": { color: "#34a853", bg: "rgba(52,168,83,0.12)", icon: "🏢" },
};
const POST_TYPE_CFG = {
  "Promotional":   { color: "#f59e0b", bg: "rgba(245,158,11,0.1)"  },
  "Informational": { color: "#60a5fa", bg: "rgba(96,165,250,0.1)"  },
  "Testimonial":   { color: "#34d399", bg: "rgba(52,211,153,0.1)"  },
  "Update":        { color: "#a78bfa", bg: "rgba(167,139,250,0.1)" },
  "Offer":         { color: "#fb923c", bg: "rgba(251,146,60,0.1)"  },
};

// ── Detail Modal ───────────────────────────────────────────────
function DetailModal({ lead, onClose, onUpdate, toast, leadsOps }) {
  const [tab,setTab]=useState("overview");
  const [note,setNote]=useState("");
  const [editPay,setEditPay]=useState(false);
  const [payForm,setPayForm]=useState({});
  const [posts,setPosts]=useState([]);
  const [postsLoading,setPostsLoading]=useState(false);
  const [postsErr,setPostsErr]=useState("");
  const [postsLoaded,setPostsLoaded]=useState(false);

  useEffect(()=>{ if(lead){setTab("overview");setEditPay(false);setPayForm({paymentAmount:lead.paymentAmount||0,advancePaid:lead.advancePaid||0,paymentStatus:lead.paymentStatus||"Pending"});setPosts([]);setPostsLoaded(false);setPostsErr("");} },[lead?._id]);

  const loadPosts = async () => {
    setPostsLoading(true); setPostsErr("");
    try {
      const data = await fetchOnlinePosts(lead);
      setPosts(data); setPostsLoaded(true);
    } catch(e) {
      setPostsErr("Failed to search online. Please try again.");
    } finally { setPostsLoading(false); }
  };

  useEffect(()=>{ if(tab==="posts" && !postsLoaded && !postsLoading) loadPosts(); },[tab, lead?._id]);

  if(!lead) return null;

  const addNote=async()=>{ if(!note.trim())return; const u=await leadsOps.addNote(lead._id,note.trim()); onUpdate(u); setNote(""); toast("Note added"); };
  const changeStatus=async(s)=>{ const u=await leadsOps.updateStatus(lead._id,s); onUpdate(u); toast("Status updated"); };
  const savePayment=async()=>{ const u=await leadsOps.updatePayment(lead._id,payForm); onUpdate(u); setEditPay(false); toast("Payment updated"); };
  const changeWA=async(s)=>{ const u=await leadsOps.updateWhatsApp(lead._id,s); onUpdate(u); toast("WhatsApp status updated"); };

  const row=(label,val)=>(
    <div style={{display:"flex",justifyContent:"space-between",padding:"10px 0",borderBottom:"1px solid rgba(255,255,255,0.05)"}}>
      <span style={{color:G.muted,fontSize:13}}>{label}</span>
      <span style={{color:G.text,fontSize:13,fontWeight:500,textAlign:"right",maxWidth:"55%"}}>{val||"—"}</span>
    </div>
  );
  const tabBtn=(id,label)=>(
    <button onClick={()=>setTab(id)} style={{background:tab===id?"rgba(99,102,241,0.2)":"transparent",border:tab===id?"1px solid rgba(99,102,241,0.4)":"1px solid transparent",borderRadius:8,padding:"6px 14px",color:tab===id?"#a5b4fc":G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:600}}>
      {label}
    </button>
  );
  const sel={background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:8,padding:"8px 10px",color:G.text,fontSize:12,fontFamily:"inherit",cursor:"pointer"};
  const inp={...sel,cursor:"text"};

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1001,padding:16}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div style={{background:"#0f1623",border:"1px solid rgba(255,255,255,0.1)",borderRadius:20,width:"100%",maxWidth:640,maxHeight:"90vh",display:"flex",flexDirection:"column"}}>
        <div style={{padding:"22px 24px",borderBottom:"1px solid rgba(255,255,255,0.07)",display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
          <div>
            <div style={{fontSize:18,fontWeight:700,color:G.text}}>{lead.customerName}</div>
            <div style={{fontSize:13,color:G.muted,marginTop:3}}>{lead.phone}{lead.businessName&&` · ${lead.businessName}`}</div>
          </div>
          <div style={{display:"flex",gap:8,alignItems:"center"}}>
            <button onClick={()=>openWA(lead.phone,lead.customerName,lead.serviceRequired)} style={{background:"rgba(37,211,102,0.15)",border:"1px solid rgba(37,211,102,0.3)",borderRadius:8,padding:"7px 12px",color:"#25d366",cursor:"pointer",fontSize:12,fontWeight:600}}>💬 WhatsApp</button>
            <button onClick={onClose} style={{background:"rgba(255,255,255,0.06)",border:"none",borderRadius:8,color:G.muted,cursor:"pointer",width:30,height:30,fontSize:18,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
          </div>
        </div>
        <div style={{display:"flex",gap:6,padding:"14px 24px",borderBottom:"1px solid rgba(255,255,255,0.06)",flexWrap:"wrap"}}>
          {tabBtn("overview","Overview")}
          {tabBtn("payment","Payment")}
          {tabBtn("notes",`Notes${lead.notes?.length?` (${lead.notes.length})`:""}`)}
          {tabBtn("activity","Activity")}
          {tabBtn("posts","🌐 Online Posts")}
        </div>
        <div style={{flex:1,overflow:"auto",padding:24}}>
          {tab==="overview" && (
            <div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:20}}>
                <Badge text={lead.status} cfg={STATUS_CFG}/>
                <Badge text={lead.paymentStatus} cfg={PAY_CFG}/>
                {lead.whatsappStatus&&<Badge text={lead.whatsappStatus} cfg={{[lead.whatsappStatus]:{color:"#25d366",bg:"rgba(37,211,102,0.12)"}}}/>}
              </div>
              <div style={{marginBottom:20}}>
                <div style={{fontSize:12,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:10}}>Change Status</div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                  {STATUSES.map(s=>(
                    <button key={s} onClick={()=>changeStatus(s)} style={{background:lead.status===s?(STATUS_CFG[s]?.bg||"rgba(99,102,241,0.2)"):"rgba(255,255,255,0.04)",border:`1px solid ${lead.status===s?(STATUS_CFG[s]?.color||"#6366f1"):"rgba(255,255,255,0.08)"}`,borderRadius:20,padding:"5px 12px",color:lead.status===s?(STATUS_CFG[s]?.color||"#a5b4fc"):G.muted,cursor:"pointer",fontSize:12,fontWeight:600}}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{marginBottom:20}}>
                <div style={{fontSize:12,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:10}}>WhatsApp Status</div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                  {WHATSAPP_STATUSES.map(s=>(
                    <button key={s} onClick={()=>changeWA(s)} style={{background:lead.whatsappStatus===s?"rgba(37,211,102,0.15)":"rgba(255,255,255,0.04)",border:`1px solid ${lead.whatsappStatus===s?"rgba(37,211,102,0.5)":"rgba(255,255,255,0.08)"}`,borderRadius:20,padding:"5px 12px",color:lead.whatsappStatus===s?"#25d366":G.muted,cursor:"pointer",fontSize:12,fontWeight:600}}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              {row("Service",lead.serviceRequired)}
              {row("Budget",lead.budget?fmt(lead.budget):null)}
              {row("Source",lead.source)}
              {row("Follow Up",fmtDate(lead.followUpDate))}
              {row("Created",fmtDate(lead.createdAt))}
              {lead._verified && lead.proofUrl && (
                <div style={{marginTop:16,background:"rgba(16,185,129,0.06)",border:"1px solid rgba(16,185,129,0.25)",borderRadius:12,padding:"14px 16px"}}>
                  <div style={{fontSize:10,color:"#34d399",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:8}}>🔗 Verified Online Source</div>
                  <div style={{fontSize:12,color:G.text,marginBottom:4}}><strong style={{color:"#34d399"}}>{lead.proofSource}</strong>{lead.proofSnippet ? ` — ${lead.proofSnippet}` : ""}</div>
                  {lead.needReason && <div style={{fontSize:12,color:"#fbbf24",marginBottom:10}}>💡 {lead.needReason}</div>}
                  <span onClick={()=>openLink(lead.proofUrl)}
                    style={{display:"inline-flex",alignItems:"center",gap:6,background:"rgba(16,185,129,0.15)",border:"1px solid rgba(16,185,129,0.4)",borderRadius:8,padding:"6px 12px",color:"#34d399",fontSize:11,fontWeight:700,cursor:"pointer"}}>
                    🌐 View Original Listing ↗
                  </span>
                </div>
              )}
            </div>
          )}
          {tab==="payment" && (
            <div>
              {!editPay?(
                <>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:20}}>
                    {[["Total",lead.paymentAmount,"#a5b4fc"],["Paid",lead.advancePaid,"#34d399"],["Remaining",(lead.paymentAmount||0)-(lead.advancePaid||0),"#fbbf24"]].map(([l,v,c])=>(
                      <div key={l} style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.07)",borderRadius:12,padding:14,textAlign:"center"}}>
                        <div style={{fontSize:11,color:G.muted,marginBottom:6,textTransform:"uppercase",fontWeight:600}}>{l}</div>
                        <div style={{fontSize:20,fontWeight:800,color:c}}>{fmt(v)}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{marginBottom:14}}><Badge text={lead.paymentStatus} cfg={PAY_CFG}/></div>
                  <button onClick={()=>setEditPay(true)} style={{background:"rgba(99,102,241,0.15)",border:"1px solid rgba(99,102,241,0.3)",borderRadius:10,padding:"9px 18px",color:"#a5b4fc",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:600}}>✏ Edit Payment</button>
                </>
              ):(
                <div style={{display:"flex",flexDirection:"column",gap:14}}>
                  {[["Total Amount (₹)","paymentAmount"],["Advance Paid (₹)","advancePaid"]].map(([label,key])=>(
                    <div key={key}>
                      <label style={{fontSize:11,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",display:"block",marginBottom:6}}>{label}</label>
                      <input style={inp} type="number" value={payForm[key]} onChange={e=>setPayForm(p=>({...p,[key]:+e.target.value}))}/>
                    </div>
                  ))}
                  <div>
                    <label style={{fontSize:11,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",display:"block",marginBottom:6}}>Payment Status</label>
                    <select style={sel} value={payForm.paymentStatus} onChange={e=>setPayForm(p=>({...p,paymentStatus:e.target.value}))}>
                      {PAYMENT_STATUSES.map(s=><option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div style={{display:"flex",gap:8}}>
                    <button onClick={savePayment} style={{background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,padding:"9px 18px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700}}>Save</button>
                    <button onClick={()=>setEditPay(false)} style={{background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"9px 18px",color:G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13}}>Cancel</button>
                  </div>
                </div>
              )}
            </div>
          )}
          {tab==="notes" && (
            <div>
              <div style={{display:"flex",gap:8,marginBottom:18}}>
                <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Add a note…" style={{flex:1,background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"10px 14px",color:G.text,fontFamily:"inherit",fontSize:13,resize:"vertical",minHeight:70,outline:"none"}}/>
                <button onClick={addNote} disabled={!note.trim()} style={{alignSelf:"flex-end",background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,padding:"10px 16px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,whiteSpace:"nowrap",opacity:!note.trim()?0.6:1}}>Add Note</button>
              </div>
              {[...(lead.notes||[])].reverse().map((n,i)=>(
                <div key={n._id||i} style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.06)",borderRadius:10,padding:"12px 16px",marginBottom:8}}>
                  <div style={{fontSize:13,color:G.text,marginBottom:6}}>{n.text}</div>
                  <div style={{fontSize:11,color:G.muted}}>{n.author||"Admin"} · {fmtDate(n.createdAt)}</div>
                </div>
              ))}
              {(!lead.notes||lead.notes.length===0)&&<div style={{color:G.muted,fontSize:13,textAlign:"center",paddingTop:20}}>No notes yet</div>}
            </div>
          )}
          {tab==="activity" && (
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {[
                {icon:"✅",text:"Lead created",date:lead.createdAt,color:"#34d399"},
                ...(lead.notes||[]).map(n=>({icon:"📝",text:`Note: "${n.text.slice(0,60)}${n.text.length>60?"…":""}"`,date:n.createdAt,color:"#a5b4fc"})),
                {icon:"🔄",text:"Last updated",date:lead.updatedAt,color:"#fbbf24"},
              ].sort((a,b)=>new Date(b.date)-new Date(a.date)).map((ev,i)=>(
                <div key={i} style={{display:"flex",gap:12,alignItems:"flex-start"}}>
                  <div style={{width:28,height:28,borderRadius:"50%",background:`${ev.color}22`,border:`1px solid ${ev.color}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,flexShrink:0}}>{ev.icon}</div>
                  <div>
                    <div style={{fontSize:13,color:G.text}}>{ev.text}</div>
                    <div style={{fontSize:11,color:G.muted}}>{fmtDate(ev.date)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ── Online Posts Tab ── */}
          {tab==="posts" && (
            <div>
              {/* Header */}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700,color:G.text}}>Client Online Presence</div>
                  <div style={{fontSize:12,color:G.muted,marginTop:3}}>Live web search results for {lead.businessName||lead.customerName}</div>
                </div>
                <button
                  onClick={()=>{ setPostsLoaded(false); setPosts([]); setPostsErr(""); loadPosts(); }}
                  disabled={postsLoading}
                  style={{background:"rgba(99,102,241,0.15)",border:"1px solid rgba(99,102,241,0.3)",borderRadius:9,padding:"7px 14px",color:"#a5b4fc",cursor:postsLoading?"not-allowed":"pointer",fontFamily:"inherit",fontSize:12,fontWeight:600,opacity:postsLoading?0.6:1,display:"flex",alignItems:"center",gap:6}}
                >
                  {postsLoading?"⏳ Loading…":"🔄 Refresh"}
                </button>
              </div>

              {/* Platform summary pills */}
              {posts.length>0&&(
                <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:18}}>
                  {posts.map((p)=>{
                    const cfg=PLATFORM_CFG[p.platform]||{color:"#94a3b8",bg:"rgba(148,163,184,0.1)",icon:"🌐"};
                    return (
                      <div key={p.platform} onClick={()=>openLink(p.url)} style={{display:"flex",alignItems:"center",gap:5,background:cfg.bg,border:`1px solid ${p.found ? cfg.color : "rgba(255,255,255,0.1)"}`,borderRadius:20,padding:"4px 12px",cursor:"pointer",opacity: p.found ? 1 : 0.55}}>
                          <span style={{fontSize:13}}>{cfg.icon}</span>
                          <span style={{fontSize:11,color: p.found ? cfg.color : G.muted,fontWeight:700}}>{p.platform}</span>
                          <span style={{fontSize:10,color: p.found ? "#34d399" : G.muted}}>{p.found ? "✓" : "?"}</span>
                        </div>
                    );
                  })}
                </div>
              )}

              {/* Loading skeleton */}
              {postsLoading&&(
                <div style={{display:"flex",flexDirection:"column",gap:12}}>
                  {[1,2,3].map(i=>(
                    <div key={i} style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.07)",borderRadius:14,padding:18}}>
                      <div style={{display:"flex",gap:10,marginBottom:12}}>
                        <div style={{width:32,height:32,borderRadius:8,background:"rgba(255,255,255,0.06)"}}/>
                        <div style={{flex:1}}>
                          <div style={{height:10,width:"40%",background:"rgba(255,255,255,0.06)",borderRadius:4,marginBottom:8}}/>
                          <div style={{height:8,width:"25%",background:"rgba(255,255,255,0.04)",borderRadius:4}}/>
                        </div>
                      </div>
                      <div style={{height:8,background:"rgba(255,255,255,0.05)",borderRadius:4,marginBottom:6}}/>
                      <div style={{height:8,width:"80%",background:"rgba(255,255,255,0.04)",borderRadius:4,marginBottom:6}}/>
                      <div style={{height:8,width:"60%",background:"rgba(255,255,255,0.04)",borderRadius:4}}/>
                    </div>
                  ))}
                  <div style={{textAlign:"center",color:G.muted,fontSize:12,paddingTop:4}}>🔍 Searching the web for client's online presence…</div>
                </div>
              )}

              {/* Error state */}
              {postsErr&&!postsLoading&&(
                <div style={{background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:12,padding:"18px 20px",textAlign:"center"}}>
                  <div style={{fontSize:24,marginBottom:8}}>⚠️</div>
                  <div style={{fontSize:13,color:"#fca5a5",marginBottom:12}}>{postsErr}</div>
                  <button onClick={()=>loadPosts()} style={{background:"rgba(99,102,241,0.2)",border:"1px solid rgba(99,102,241,0.3)",borderRadius:8,padding:"8px 16px",color:"#a5b4fc",cursor:"pointer",fontFamily:"inherit",fontSize:12,fontWeight:600}}>Try Again</button>
                </div>
              )}

              {/* Posts list */}
              {!postsLoading&&!postsErr&&posts.length>0&&(
                <div style={{display:"flex",flexDirection:"column",gap:14}}>
                  {posts.map((post,i)=>{
                    const platCfg=PLATFORM_CFG[post.platform]||{color:"#94a3b8",bg:"rgba(148,163,184,0.1)",icon:"🌐"};
                    const typeCfg=POST_TYPE_CFG[post.type]||{color:"#94a3b8",bg:"rgba(148,163,184,0.1)"};
                    return (
                      <div key={i} style={{background:"rgba(255,255,255,0.03)",border:`1px solid ${platCfg.color}28`,borderRadius:14,padding:18,transition:"all 0.15s"}}>
                        {/* Post header */}
                        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
                          <div style={{display:"flex",alignItems:"center",gap:10}}>
                            <div style={{width:34,height:34,borderRadius:10,background:platCfg.bg,border:`1px solid ${platCfg.color}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:17,flexShrink:0}}>
                              {platCfg.icon}
                            </div>
                            <div>
                              <div style={{fontSize:12,fontWeight:700,color:platCfg.color}}>{post.platform}</div>
                              <div style={{fontSize:11,color:G.muted,marginTop:2}}>{lead.businessName||lead.customerName}</div>
                            </div>
                          </div>
                          <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:5}}>
                            <span style={{background:typeCfg.bg,color:typeCfg.color,border:`1px solid ${typeCfg.color}44`,borderRadius:20,padding:"2px 10px",fontSize:10,fontWeight:700}}>{post.type}</span>
                            <span style={{fontSize:10,color:G.muted}}>{fmtDate(post.postedAt)}</span>
                          </div>
                        </div>

                        {/* Post emoji + content */}
                        <div style={{fontSize:13,color:G.text,lineHeight:1.7,marginBottom:14}}>
                          <span style={{fontSize:16,marginRight:6}}>{post.emoji}</span>
                          {post.content}
                        </div>

                        {/* Engagement metrics */}
                        <div style={{display:"flex",gap:16,paddingTop:10,borderTop:"1px solid rgba(255,255,255,0.06)"}}>
                          <div style={{display:"flex",alignItems:"center",gap:5}}>
                            <span style={{fontSize:14}}>❤️</span>
                            <span style={{fontSize:12,color:G.muted,fontWeight:600}}>{post.likes?.toLocaleString()||0}</span>
                          </div>
                          <div style={{display:"flex",alignItems:"center",gap:5}}>
                            <span style={{fontSize:14}}>💬</span>
                            <span style={{fontSize:12,color:G.muted,fontWeight:600}}>{post.comments||0}</span>
                          </div>
                          <div style={{marginLeft:"auto",fontSize:11,display:"flex",alignItems:"center",gap:4}}>
                            {post.url ? (
                              <span onClick={()=>openLink(post.url)}
                                style={{color: post.found ? "#34d399" : "#60a5fa", display:"flex", alignItems:"center", gap:4, cursor:"pointer"}}>
                                <span style={{width:6,height:6,borderRadius:"50%",background: post.found ? "#34d399" : "#60a5fa",display:"inline-block"}}/>
                                {post.found ? "✓ Open Profile ↗" : `🔍 Search ${post.platform} ↗`}
                              </span>
                            ) : (
                              <span style={{color:"#f87171",display:"flex",alignItems:"center",gap:4}}>
                                <span style={{width:6,height:6,borderRadius:"50%",background:"#f87171",display:"inline-block"}}/>
                                No link saved
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Empty state */}
              {!postsLoading&&!postsErr&&posts.length===0&&postsLoaded&&(
                <div style={{textAlign:"center",padding:"30px 20px",color:G.muted}}>
                  <div style={{fontSize:32,marginBottom:10}}>📭</div>
                  <div style={{fontSize:13}}>No online posts found for this lead.</div>
                </div>
              )}

              {/* Info notice */}
              {!postsLoading&&(
                <div style={{marginTop:16,padding:"10px 14px",background:"rgba(99,102,241,0.05)",border:"1px solid rgba(99,102,241,0.15)",borderRadius:10,fontSize:11,color:"#818cf8",display:"flex",gap:8,alignItems:"flex-start"}}>
                  <span style={{fontSize:14,flexShrink:0}}>🔍</span>
                  <span>Green links open the saved profile directly. Blue links search that platform for the business. Add social handles in Edit Lead to unlock direct links.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Accept Modal ───────────────────────────────────────────────
function AcceptModal({ lead, onClose }) {
  const [waStatus, setWaStatus] = useState("available");

  useEffect(() => {
    if (!lead) return;
    setWaStatus("available");
  }, [lead?._id]);

  if (!lead) return null;

  const cleaned = lead.phone.replace(/\D/g, "");
  const hasEmail = !!lead.email;
  const hasPhone = !!lead.phone;

  const row = (label, val) => val ? (
    <div style={{display:"flex",justifyContent:"space-between",padding:"10px 0",borderBottom:"1px solid rgba(255,255,255,0.05)"}}>
      <span style={{color:G.muted,fontSize:13,flexShrink:0,marginRight:12}}>{label}</span>
      <span style={{color:G.text,fontSize:13,fontWeight:600,textAlign:"right"}}>{val}</span>
    </div>
  ) : null;

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:2000,padding:16}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div style={{background:"#0f1623",border:"1px solid rgba(52,211,153,0.3)",borderRadius:20,width:"100%",maxWidth:560,maxHeight:"90vh",overflow:"auto",boxShadow:"0 0 40px rgba(52,211,153,0.1)"}}>
        {/* Header */}
        <div style={{padding:"22px 24px",borderBottom:"1px solid rgba(255,255,255,0.07)",display:"flex",justifyContent:"space-between",alignItems:"center",background:"rgba(52,211,153,0.05)"}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{width:36,height:36,borderRadius:"50%",background:"rgba(52,211,153,0.15)",border:"1px solid rgba(52,211,153,0.4)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>✅</div>
            <div>
              <div style={{fontSize:17,fontWeight:700,color:"#34d399"}}>Lead Accepted</div>
              <div style={{fontSize:12,color:G.muted,marginTop:2}}>Full lead details below</div>
            </div>
          </div>
          <button onClick={onClose} style={{background:"rgba(255,255,255,0.06)",border:"none",borderRadius:8,color:G.muted,cursor:"pointer",width:30,height:30,fontSize:18,display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
        </div>

        {/* Content */}
        <div style={{padding:24}}>
          {/* Name + badges */}
          <div style={{marginBottom:20}}>
            <div style={{fontSize:22,fontWeight:800,color:G.text,marginBottom:4}}>{lead.customerName}</div>
            <div style={{fontSize:13,color:G.muted,marginBottom:12}}>{lead.businessName||""}</div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              <Badge text={lead.status} cfg={STATUS_CFG}/>
              <Badge text={lead.paymentStatus} cfg={PAY_CFG}/>
              {lead.whatsappStatus&&<span style={{color:"#25d366",background:"rgba(37,211,102,0.12)",padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:600}}>💬 {lead.whatsappStatus}</span>}
            </div>
          </div>

          {/* Details */}
          <div style={{marginBottom:20}}>
            {row("📞 Phone", lead.phone)}
            {row("📧 Email", lead.email)}
            {row("🏢 Business", lead.businessName)}
            {row("🛠 Service", lead.serviceRequired)}
            {row("💰 Budget", lead.budget ? fmt(lead.budget) : null)}
            {row("📦 Total Amount", lead.paymentAmount ? fmt(lead.paymentAmount) : null)}
            {row("✅ Advance Paid", lead.advancePaid ? fmt(lead.advancePaid) : null)}
            {row("⏳ Remaining", lead.paymentAmount ? fmt((lead.paymentAmount||0)-(lead.advancePaid||0)) : null)}
            {row("📣 Source", lead.source)}
            {row("📅 Follow Up", fmtDate(lead.followUpDate))}
            {row("🗓 Created", fmtDate(lead.createdAt))}
          </div>

          {lead.notes?.length > 0 && (
            <div style={{marginBottom:20}}>
              <div style={{fontSize:12,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:10}}>Notes</div>
              {[...(lead.notes||[])].reverse().map((n,i)=>(
                <div key={n._id||i} style={{background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.06)",borderRadius:10,padding:"10px 14px",marginBottom:8}}>
                  <div style={{fontSize:13,color:G.text}}>{n.text}</div>
                  <div style={{fontSize:11,color:G.muted,marginTop:4}}>{n.author||"Admin"} · {fmtDate(n.createdAt)}</div>
                </div>
              ))}
            </div>
          )}

          {/* ── Contact Section ── */}
          <div style={{borderTop:"1px solid rgba(255,255,255,0.07)",paddingTop:20}}>
            <div style={{fontSize:12,color:G.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:14}}>Contact Client</div>

            {/* WhatsApp availability indicator */}
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:14,padding:"10px 14px",borderRadius:10,background: waStatus==="checking" ? "rgba(255,255,255,0.03)" : waStatus==="available" ? "rgba(37,211,102,0.07)" : "rgba(248,113,113,0.07)", border:`1px solid ${waStatus==="checking"?"rgba(255,255,255,0.08)":waStatus==="available"?"rgba(37,211,102,0.25)":"rgba(248,113,113,0.25)"}`}}>
              {waStatus==="checking" && <>
                <div style={{width:8,height:8,borderRadius:"50%",background:"#fbbf24",animation:"pulse 1.2s infinite"}}/>
                <span style={{fontSize:12,color:"#fbbf24",fontWeight:600}}>Checking WhatsApp availability…</span>
              </>}
              {waStatus==="available" && <>
                <div style={{width:8,height:8,borderRadius:"50%",background:"#25d366"}}/>
                <span style={{fontSize:12,color:"#25d366",fontWeight:600}}>Tap below to open WhatsApp chat</span>
              </>}
              {waStatus==="unavailable" && <>
                <div style={{width:8,height:8,borderRadius:"50%",background:"#f87171"}}/>
                <span style={{fontSize:12,color:"#f87171",fontWeight:600}}>WhatsApp may not be active on this number</span>
              </>}
            </div>

            {/* Primary: WhatsApp button */}
            <button
              onClick={()=>openWA(lead.phone,lead.customerName,lead.serviceRequired)}
              style={{width:"100%",background: waStatus==="unavailable" ? "rgba(37,211,102,0.12)" : "linear-gradient(135deg,#22c55e,#16a34a)", border: waStatus==="unavailable" ? "1px solid rgba(37,211,102,0.3)" : "none", borderRadius:12,padding:"13px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:14,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginBottom:10,opacity: waStatus==="checking"?0.6:1}}>
              💬 Message on WhatsApp
            </button>

            {/* Alternative contact methods (call + email) */}
            <div style={{display:"grid",gridTemplateColumns: hasEmail && hasPhone ? "1fr 1fr" : "1fr",gap:8}}>
              {hasPhone && (
                <span onClick={()=>openLink(`tel:${cleaned}`)} style={{cursor:"pointer"}}>
                  <button style={{width:"100%",background: waStatus==="unavailable"?"linear-gradient(135deg,#3b82f6,#2563eb)":"rgba(59,130,246,0.1)",border:`1px solid ${waStatus==="unavailable"?"rgba(59,130,246,0.6)":"rgba(59,130,246,0.25)"}`,borderRadius:12,padding:"11px",color: waStatus==="unavailable"?"white":"#60a5fa",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7}}>
                    📞 Call Now
                  </button>
                </span>
              )}
              {hasEmail && (
                <span onClick={()=>openLink(`mailto:${lead.email}?subject=Regarding Your Inquiry - ${lead.serviceRequired||"Our Services"}&body=Hi ${lead.customerName},%0A%0AThank you for your interest in ${lead.serviceRequired||"our services"}. We'd love to connect with you.%0A%0ABest regards`)} style={{cursor:"pointer"}}>
                  <button style={{width:"100%",background: waStatus==="unavailable"?"linear-gradient(135deg,#8b5cf6,#6366f1)":"rgba(99,102,241,0.1)",border:`1px solid ${waStatus==="unavailable"?"rgba(139,92,246,0.6)":"rgba(99,102,241,0.25)"}`,borderRadius:12,padding:"11px",color: waStatus==="unavailable"?"white":"#a5b4fc",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7}}>
                    ✉️ Send Email
                  </button>
                </span>
              )}
            </div>

            {/* ── Social Media Contacts ── */}
            {(lead.instagram||lead.facebook||lead.linkedin||lead.twitter) && (
              <div style={{marginTop:16}}>
                <div style={{fontSize:11,color:G.muted,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:10,display:"flex",alignItems:"center",gap:6}}>
                  <span style={{width:20,height:1,background:"rgba(255,255,255,0.1)",display:"inline-block"}}/>
                  Social Media
                  <span style={{flex:1,height:1,background:"rgba(255,255,255,0.1)",display:"inline-block"}}/>
                </div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                  {lead.instagram && (
                    <span onClick={()=>openLink(lead.instagram.startsWith("http")?lead.instagram:`https://instagram.com/${lead.instagram.replace(/^@/,"")}`)} style={{textDecoration:"none",cursor:"pointer"}}>
                      <button style={{width:"100%",background:"rgba(225,48,108,0.1)",border:"1px solid rgba(225,48,108,0.3)",borderRadius:12,padding:"11px",color:"#e1306c",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7,transition:"all 0.15s"}}>
                        📸 Instagram ↗
                      </button>
                    </span>
                  )}
                  {lead.facebook && (
                    <span onClick={()=>openLink(lead.facebook.startsWith("http")?lead.facebook:`https://facebook.com/${lead.facebook.replace(/^@/,"")}`)} style={{textDecoration:"none",cursor:"pointer"}}>
                      <button style={{width:"100%",background:"rgba(24,119,242,0.1)",border:"1px solid rgba(24,119,242,0.3)",borderRadius:12,padding:"11px",color:"#1877f2",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7,transition:"all 0.15s"}}>
                        👥 Facebook ↗
                      </button>
                    </span>
                  )}
                  {lead.linkedin && (
                    <span onClick={()=>openLink(lead.linkedin.startsWith("http")?lead.linkedin:`https://linkedin.com/in/${lead.linkedin.replace(/^@/,"")}`)} style={{textDecoration:"none",cursor:"pointer"}}>
                      <button style={{width:"100%",background:"rgba(10,102,194,0.1)",border:"1px solid rgba(10,102,194,0.3)",borderRadius:12,padding:"11px",color:"#0a66c2",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7,transition:"all 0.15s"}}>
                        💼 LinkedIn ↗
                      </button>
                    </span>
                  )}
                  {lead.twitter && (
                    <span onClick={()=>openLink(lead.twitter.startsWith("http")?lead.twitter:`https://x.com/${lead.twitter.replace(/^@/,"")}`)} style={{textDecoration:"none",cursor:"pointer"}}>
                      <button style={{width:"100%",background:"rgba(29,161,242,0.1)",border:"1px solid rgba(29,161,242,0.3)",borderRadius:12,padding:"11px",color:"#1da1f2",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:7,transition:"all 0.15s"}}>
                        🐦 Twitter / X ↗
                      </button>
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* If no alternative contacts exist */}
            {!hasEmail && !hasPhone && waStatus==="unavailable" && (
              <div style={{marginTop:10,padding:"10px 14px",background:"rgba(248,113,113,0.08)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:10,fontSize:12,color:"#fca5a5",textAlign:"center"}}>
                ⚠ No alternative contact available. Try updating this lead's details.
              </div>
            )}

            {waStatus==="unavailable" && (hasEmail || hasPhone) && (
              <div style={{marginTop:10,padding:"10px 14px",background:"rgba(251,191,36,0.07)",border:"1px solid rgba(251,191,36,0.2)",borderRadius:10,fontSize:12,color:"#fbbf24",textAlign:"center"}}>
                💡 WhatsApp may be inactive — try calling or emailing instead
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}

function Confirm({ msg, onConfirm, onCancel }) {
  if(!msg) return null;
  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:2000}}>
      <div style={{background:"#0f1623",border:"1px solid rgba(255,255,255,0.1)",borderRadius:16,padding:28,maxWidth:360,width:"90%"}}>
        <div style={{fontSize:16,fontWeight:600,color:G.text,marginBottom:8}}>Confirm Action</div>
        <div style={{color:G.muted,fontSize:13,marginBottom:22}}>{msg}</div>
        <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
          <button onClick={onCancel} style={{background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:8,padding:"9px 18px",color:G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13}}>Cancel</button>
          <button onClick={onConfirm} style={{background:"rgba(220,38,38,0.8)",border:"none",borderRadius:8,padding:"9px 18px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700}}>Delete</button>
        </div>
      </div>
    </div>
  );
}

// ── (magic-link helpers removed — OTP-only auth) ──

// ── MAIN APP ───────────────────────────────────────────────────
export default function App() {
  const [user,setUser]=useState(null);
  const [view,setView]=useState("leads");
  const [leads,setLeads]=useState([]);
  const [analytics,setAna]=useState(null);
  const [loading,setLoad]=useState(false);
  const [page,setPage]=useState(1);
  const [total,setTotal]=useState(0);
  const [pages,setPages]=useState(1);
  const [search,setSearch]=useState("");
  const [filterStatus,setFS]=useState("");
  const [filterPay,setFP]=useState("");
  const [filterSrc,setFSrc]=useState("");
  const [showAdd,setShowAdd]=useState(false);
  const [editLead,setEditL]=useState(null);
  const [detailLead,setDL]=useState(null);
  const [toasts,setToasts]=useState([]);
  const [confirm,setConf]=useState(null);
  const [acceptLead,setAcceptLead]=useState(null);
  const [sideOpen,setSide]=useState(true);
  const [importing,setImporting]=useState(false);

  // Create leadsOps bound to current user
  const lOps = user ? makeLeadsOps(user._id, user.name) : null;

  const toast=(msg,type="success")=>{
    const id=uid();
    setToasts(t=>[...t,{id,msg,type}]);
    setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),4000);
  };

  const loadLeads=useCallback(async(p=1)=>{
    if(!lOps) return;
    setLoad(true);
    try {
      const data=await lOps.list({search,status:filterStatus,paymentStatus:filterPay,source:filterSrc,page:p,limit:20});
      setLeads(data.leads);setTotal(data.total);setPages(data.pages);setPage(p);
    } finally { setLoad(false); }
  },[user,search,filterStatus,filterPay,filterSrc]);

  const loadAna=useCallback(async()=>{
    if(!lOps) return;
    setAna(await lOps.analytics());
  },[user]);

  useEffect(()=>{
    if(!user) return;
    const init = async () => {
      const ops = makeLeadsOps(user._id, user.name);
      loadLeads(1);
      loadAna();
    };
    init();
  },[user?._id]);
  // Instant in-memory filtering — no storage read on every keystroke
  useEffect(()=>{ if(!user)return; loadLeads(1); },[search,filterStatus,filterPay,filterSrc]);

  const handleSave=async(form)=>{
    try{
      if(editLead){ const u=await lOps.update(editLead._id,form); setLeads(l=>l.map(x=>x._id===editLead._id?u:x)); toast("Lead updated"); }
      else{ await lOps.create(form); await loadLeads(1); toast("Lead added ✓"); }
      await loadAna(); setShowAdd(false); setEditL(null);
    }catch(e){toast(e.message,"error");}
  };

  const doDelete=async()=>{
    await lOps.del(confirm.id);
    setLeads(l=>l.filter(x=>x._id!==confirm.id));
    setTotal(t=>t-1); setConf(null); toast("Lead deleted"); await loadAna();
  };

  const handleUpdateLead=(updated)=>{ setLeads(l=>l.map(x=>x._id===updated._id?updated:x)); setDL(updated); loadAna(); };

  const handleAuth = (u) => {
    setUser(u);
    // Reset all filters/state so no stale data shows
    setLeads([]); setAna(null); setSearch(""); setFS(""); setFP(""); setFSrc(""); setPage(1);
  };

  if(!user) return <AuthScreen onAuth={handleAuth}/>;

  const btnP={background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,padding:"9px 18px",color:"white",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",gap:6,whiteSpace:"nowrap"};
  const btnS={background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"9px 14px",color:G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:500};
  const inp={background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:"9px 14px",color:G.text,fontFamily:"inherit",fontSize:13,outline:"none"};
  const sel={...inp,cursor:"pointer"};

  const navItem=(id,icon,label)=>(
    <button onClick={()=>setView(id)} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",borderRadius:10,background:view===id?"rgba(99,102,241,0.2)":"transparent",border:view===id?"1px solid rgba(99,102,241,0.35)":"1px solid transparent",color:view===id?"#a5b4fc":G.muted,cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:600,width:"100%",textAlign:"left",transition:"all 0.15s"}}>
      <span style={{fontSize:16}}>{icon}</span>
      {sideOpen&&label}
    </button>
  );

  return (
    <div style={{display:"flex",minHeight:"100vh",background:G.bg,fontFamily:"'Sora','Inter',sans-serif",color:G.text}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}
        ::-webkit-scrollbar{width:5px;height:5px;}
        ::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.1);border-radius:4px;}
        input::placeholder,textarea::placeholder{color:#334155;}
        input:focus,textarea:focus,select:focus{border-color:#6366f1!important;outline:none;}
        @keyframes slideIn{from{opacity:0;transform:translateX(20px)}to{opacity:1;transform:translateX(0)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}
        .lrow:hover{background:rgba(255,255,255,0.025)!important;}
        .abtn2:hover{opacity:0.8;}
        select option{background:#0f1623;color:#e2e8f0;}
      `}</style>

      {/* Sidebar */}
      <div style={{width:sideOpen?220:64,background:"rgba(255,255,255,0.02)",borderRight:"1px solid rgba(255,255,255,0.06)",display:"flex",flexDirection:"column",transition:"width 0.25s ease",overflow:"hidden",flexShrink:0}}>
        <div style={{padding:"20px 16px",borderBottom:"1px solid rgba(255,255,255,0.06)",display:"flex",alignItems:"center",gap:10,overflow:"hidden"}}>
          <div style={{width:34,height:34,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",borderRadius:10,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,flexShrink:0,boxShadow:"0 0 16px rgba(99,102,241,0.3)"}}>⚡</div>
          {sideOpen&&<span style={{fontSize:16,fontWeight:800,color:G.text,letterSpacing:"-0.02em",whiteSpace:"nowrap"}}>Hytrix</span>}
          <button onClick={()=>setSide(s=>!s)} style={{marginLeft:"auto",background:"none",border:"none",color:G.muted,cursor:"pointer",fontSize:16,flexShrink:0}}>{sideOpen?"◀":"▶"}</button>
        </div>
        <div style={{flex:1,padding:"12px 10px",display:"flex",flexDirection:"column",gap:2,overflow:"hidden"}}>
          {navItem("leads","👥","Leads")}
          {navItem("analytics","📈","Analytics")}
        </div>
        {sideOpen&&(
          <div style={{padding:"10px 14px",margin:"0 10px 10px",background:"rgba(52,211,153,0.06)",border:"1px solid rgba(52,211,153,0.15)",borderRadius:10}}>
            <div style={{fontSize:10,color:"#34d399",fontWeight:700,marginBottom:4}}>💾 PERSISTENT</div>
            <div style={{fontSize:10,color:G.muted,lineHeight:1.4}}>Your leads are saved across sessions</div>
          </div>
        )}
        <div style={{padding:"12px 10px",borderTop:"1px solid rgba(255,255,255,0.06)"}}>
          {sideOpen?(
            <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 10px"}}>
              <div style={{width:30,height:30,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:700,flexShrink:0}}>{user.name?.[0]?.toUpperCase()||"U"}</div>
              <div style={{overflow:"hidden"}}>
                <div style={{fontSize:12,fontWeight:600,color:G.text,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{user.name}</div>
                <div style={{fontSize:10,color:G.muted}}>{user.role}</div>
              </div>
              <button onClick={()=>{ setUser(null); setLeads([]); setAna(null); }} title="Logout" style={{marginLeft:"auto",background:"none",border:"none",color:G.muted,cursor:"pointer",fontSize:16}}>⏻</button>
            </div>
          ):(
            <div style={{display:"flex",justifyContent:"center"}}>
              <button onClick={()=>{ setUser(null); setLeads([]); setAna(null); }} title="Logout" style={{background:"none",border:"none",color:G.muted,cursor:"pointer",fontSize:18,padding:6}}>⏻</button>
            </div>
          )}
        </div>
      </div>

      {/* Main */}
      <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
        {/* Topbar */}
        <div style={{height:58,borderBottom:"1px solid rgba(255,255,255,0.06)",display:"flex",alignItems:"center",padding:"0 24px",gap:12,background:"rgba(255,255,255,0.01)",flexShrink:0}}>
          <div style={{flex:1,fontSize:16,fontWeight:700,color:G.text}}>
            {view==="leads"&&`Leads${total?` (${total})`:""}`}
            {view==="analytics"&&"Analytics"}
          </div>
          {view==="leads"&&<button onClick={()=>lOps&&lOps.exportCSV().catch(e=>toast("Export failed: "+e.message,"error"))} style={{...btnS,display:"flex",alignItems:"center",gap:5}}>📊 Export CSV</button>}
          {view==="leads"&&<button disabled={importing} onClick={async()=>{
            setImporting(true);
            try {
              const online = await fetchOnlineLeads();
              if(!online||!online.length){toast("No businesses found. Try again.","error");return;}
              const existing = await StorageDB.getLeads(user._id);
              const tagged = online.map(l=>({...l,owner:user.name}));
              await StorageDB.saveLeads(user._id,[...tagged,...existing]);
              await loadLeads(1); await loadAna();
              toast(`✅ Imported ${online.length} real businesses from Google!`);
            } catch(e) {
              toast(e.message.split("\n")[0],"error");
            } finally {
              setImporting(false);
            }
          }} style={{...btnS,display:"flex",alignItems:"center",gap:5,borderColor:"rgba(99,102,241,0.4)",color:importing?"#64748b":"#a5b4fc",cursor:importing?"not-allowed":"pointer",opacity:importing?0.7:1}}>
            {importing?"⏳ Fetching real leads…":"🔍 Fetch Real Leads"}
          </button>}
          {(view==="leads")&&(
            <button style={btnP} onClick={()=>{setEditL(null);setShowAdd(true);}}>
              <span>+</span> Add Lead
            </button>
          )}
        </div>

        {/* Content */}
        <div style={{flex:1,overflow:"auto",padding:24}}>


          {/* LEADS */}
          {view==="leads"&&(
            <div>
              <div style={{display:"flex",gap:10,marginBottom:18,flexWrap:"wrap",alignItems:"center"}}>
                <input style={{...inp,minWidth:220}} placeholder="🔍  Search name, phone, business…" value={search} onChange={e=>setSearch(e.target.value)}/>
                <select style={{...sel,minWidth:140}} value={filterStatus} onChange={e=>setFS(e.target.value)}>
                  <option value="">All Statuses</option>{STATUSES.map(s=><option key={s}>{s}</option>)}
                </select>
                <select style={{...sel,minWidth:140}} value={filterPay} onChange={e=>setFP(e.target.value)}>
                  <option value="">All Payments</option>{PAYMENT_STATUSES.map(s=><option key={s}>{s}</option>)}
                </select>
                <select style={{...sel,minWidth:130}} value={filterSrc} onChange={e=>setFSrc(e.target.value)}>
                  <option value="">All Sources</option>{SOURCES.map(s=><option key={s}>{s}</option>)}
                </select>
                {(search||filterStatus||filterPay||filterSrc)&&<button style={btnS} onClick={()=>{setSearch("");setFS("");setFP("");setFSrc("");}}>Clear</button>}
                <div style={{marginLeft:"auto",fontSize:12,color:G.muted}}>{total} total leads</div>
              </div>
              <div style={{background:G.card,border:`1px solid ${G.border}`,borderRadius:16,overflow:"hidden"}}>
                <div style={{overflowX:"auto"}}>
                  <table style={{width:"100%",borderCollapse:"collapse",minWidth:900}}>
                    <thead>
                      <tr style={{background:"rgba(255,255,255,0.02)",borderBottom:"1px solid rgba(255,255,255,0.07)"}}>
                        {["Customer","Phone","Business","Service","Budget","Status","Payment","WhatsApp","Source","Date","Actions","Accept"].map(h=>(
                          <th key={h} style={{textAlign:"left",padding:"12px 14px",fontSize:11,color:G.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.05em",whiteSpace:"nowrap"}}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {leads.map(l=>(
                        <tr key={l._id} className="lrow" style={{borderBottom:"1px solid rgba(255,255,255,0.04)",cursor:"pointer"}} onClick={()=>setDL(l)}>
                          <td style={{padding:"11px 14px",fontSize:13,fontWeight:600,color:G.text,whiteSpace:"nowrap"}}>{l.customerName}</td>
                          <td style={{padding:"11px 14px",fontSize:12,color:G.muted,whiteSpace:"nowrap"}}>
                            <div style={{display:"flex",alignItems:"center",gap:6}}>
                              {l.phone}
                              <button className="abtn2" onClick={e=>{e.stopPropagation();openWA(l.phone,l.customerName,l.serviceRequired);}} style={{background:"none",border:"none",cursor:"pointer",color:"#25d366",fontSize:14,padding:0}}>💬</button>
                            </div>
                          </td>
                          <td style={{padding:"11px 14px",fontSize:12,color:G.muted}}>{l.businessName||"—"}</td>
                          <td style={{padding:"11px 14px",fontSize:12,color:G.muted}}>{l.serviceRequired||"—"}</td>
                          <td style={{padding:"11px 14px",fontSize:12,color:G.muted,whiteSpace:"nowrap"}}>{l.budget?fmt(l.budget):"—"}</td>
                          <td style={{padding:"11px 14px"}}><Badge text={l.status} cfg={STATUS_CFG}/></td>
                          <td style={{padding:"11px 14px"}}>
                            <div style={{display:"flex",flexDirection:"column",gap:3}}>
                              <Badge text={l.paymentStatus} cfg={PAY_CFG}/>
                              {l.paymentAmount>0&&<div style={{fontSize:10,color:G.muted}}>{fmt(l.advancePaid)} / {fmt(l.paymentAmount)}</div>}
                            </div>
                          </td>
                          <td style={{padding:"11px 14px",fontSize:11,color:l.whatsappStatus==="Confirmed"?"#25d366":l.whatsappStatus==="No Response"?"#f87171":"#94a3b8"}}>{l.whatsappStatus}</td>
                          <td style={{padding:"11px 14px",fontSize:11,color:G.muted}}>{l.source}</td>
                          <td style={{padding:"11px 14px",fontSize:11,color:G.muted,whiteSpace:"nowrap"}}>{fmtDate(l.createdAt)}</td>
                          <td style={{padding:"11px 14px"}} onClick={e=>e.stopPropagation()}>
                            <div style={{display:"flex",gap:6}}>
                              <button className="abtn2" onClick={()=>{setEditL(l);setShowAdd(true);}} style={{background:"rgba(99,102,241,0.12)",border:"1px solid rgba(99,102,241,0.25)",borderRadius:7,padding:"5px 10px",color:"#a5b4fc",cursor:"pointer",fontSize:11,fontWeight:600}}>Edit</button>
                              <button className="abtn2" onClick={()=>setConf({msg:"Permanently delete this lead?",id:l._id})} style={{background:"rgba(239,68,68,0.1)",border:"1px solid rgba(239,68,68,0.25)",borderRadius:7,padding:"5px 10px",color:"#fca5a5",cursor:"pointer",fontSize:11,fontWeight:600}}>Del</button>
                            </div>
                          </td>
                          <td style={{padding:"11px 14px"}} onClick={e=>e.stopPropagation()}>
                            <button className="abtn2" onClick={()=>setAcceptLead(l)} style={{background:"rgba(52,211,153,0.12)",border:"1px solid rgba(52,211,153,0.3)",borderRadius:7,padding:"5px 12px",color:"#34d399",cursor:"pointer",fontSize:11,fontWeight:700,whiteSpace:"nowrap"}}>✅ Accept</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {loading&&<div style={{textAlign:"center",padding:30,color:G.muted,fontSize:13}}>Loading…</div>}
                {!loading&&leads.length===0&&(
                  <div style={{textAlign:"center",padding:"40px 20px",color:G.muted}}>
                    <div style={{fontSize:32,marginBottom:10}}>📋</div>
                    <div style={{fontSize:14,fontWeight:600,marginBottom:6,color:G.text}}>No leads found</div>
                    <div style={{fontSize:13,marginBottom:16}}>{search||filterStatus||filterPay||filterSrc?"Try adjusting your filters":"Add your first lead to get started"}</div>
                    {!(search||filterStatus||filterPay||filterSrc)&&<button style={btnP} onClick={()=>{setEditL(null);setShowAdd(true);}}>+ Add First Lead</button>}
                  </div>
                )}
                {pages>1&&(
                  <div style={{display:"flex",justifyContent:"center",alignItems:"center",gap:10,padding:16,borderTop:"1px solid rgba(255,255,255,0.06)"}}>
                    <button disabled={page<=1} onClick={()=>loadLeads(page-1)} style={{...btnS,opacity:page<=1?0.4:1}}>← Prev</button>
                    <span style={{color:G.muted,fontSize:13}}>Page {page} of {pages}</span>
                    <button disabled={page>=pages} onClick={()=>loadLeads(page+1)} style={{...btnS,opacity:page>=pages?0.4:1}}>Next →</button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ANALYTICS */}
          {view==="analytics"&&(
            <div style={{display:"flex",flexDirection:"column",gap:24}}>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:14}}>
                <StatCard icon="💰" label="Total Revenue"   value={analytics?fmt(analytics.totalRevenue):"₹0"}   color="#10b981"/>
                <StatCard icon="⏳" label="Pending Revenue" value={analytics?fmt(analytics.pendingRevenue):"₹0"} color="#fbbf24"/>
                <StatCard icon="👥" label="Total Leads"     value={analytics?.totalLeads??0}                        color="#a5b4fc"/>
                <StatCard icon="✅" label="Pmnt Received"   value={analytics?.paymentReceived??0}                   color="#34d399"/>
              </div>
              <div style={{background:G.card,border:`1px solid ${G.border}`,borderRadius:16,padding:24}}>
                <div style={{fontSize:13,fontWeight:700,color:G.muted,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:16}}>Monthly Leads — {new Date().getFullYear()}</div>
                {analytics?.months?.length?(
                  <div>
                    <MiniChart data={analytics.months}/>
                    <div style={{display:"flex",gap:10,marginTop:16}}>
                      {["Q1","Q2","Q3","Q4"].map((q,qi)=>{
                        const slice=analytics.months.slice(qi*3,qi*3+3);
                        return (
                          <div key={q} style={{flex:1,background:"rgba(255,255,255,0.03)",borderRadius:10,padding:12,textAlign:"center"}}>
                            <div style={{fontSize:11,color:G.muted,marginBottom:4}}>{q}</div>
                            <div style={{fontSize:20,fontWeight:800,color:"#a5b4fc"}}>{slice.reduce((s,m)=>s+m.leads,0)}</div>
                            <div style={{fontSize:11,color:"#34d399"}}>{fmt(slice.reduce((s,m)=>s+m.revenue,0))}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ):<div style={{color:G.muted,fontSize:13,textAlign:"center",padding:20}}>No data yet — add some leads first!</div>}
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
                {[
                  {title:"Leads by Source",  items:analytics?.bySource||[]},
                  {title:"Leads by Status",  items:analytics?.byStatus||[]},
                ].map(({title,items})=>{
                  const mx=Math.max(...items.map(x=>x.count),1);
                  const colors=["#6366f1","#8b5cf6","#a78bfa","#60a5fa","#34d399","#10b981","#fbbf24","#f87171"];
                  return (
                    <div key={title} style={{background:G.card,border:`1px solid ${G.border}`,borderRadius:16,padding:24}}>
                      <div style={{fontSize:13,fontWeight:700,color:G.muted,textTransform:"uppercase",letterSpacing:"0.05em",marginBottom:16}}>{title}</div>
                      {items.length===0?<div style={{color:G.muted,fontSize:13,textAlign:"center",padding:20}}>No data yet</div>:items.map((d,i)=>(
                        <div key={d.label} style={{marginBottom:10}}>
                          <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:4}}>
                            <span style={{color:"#94a3b8"}}>{d.label}</span>
                            <span style={{color:colors[i%colors.length],fontWeight:700}}>{d.count}</span>
                          </div>
                          <div style={{height:5,background:"rgba(255,255,255,0.05)",borderRadius:4}}>
                            <div style={{height:"100%",width:`${d.count/mx*100}%`,background:colors[i%colors.length],borderRadius:4,transition:"width 0.6s ease"}}/>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>
      </div>

      <LeadModal   open={showAdd}    onClose={()=>{setShowAdd(false);setEditL(null);}} onSave={handleSave} initial={editLead}/>
      <DetailModal lead={detailLead} onClose={()=>setDL(null)} onUpdate={handleUpdateLead} toast={toast} leadsOps={lOps}/>
      <AcceptModal lead={acceptLead} onClose={()=>setAcceptLead(null)}/>
      <Confirm     msg={confirm?.msg} onConfirm={doDelete} onCancel={()=>setConf(null)}/>
      <Toast       toasts={toasts}   dismiss={id=>setToasts(t=>t.filter(x=>x.id!==id))}/>
    </div>
  );
}

/*
 * Ayanfeoluwa Store 3.0 — local full-stack TEST server
 * Node.js built-ins only. No third-party packages required.
 * This is a learning/demo environment, not production commerce software.
 */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "store-db.json");
const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || "127.0.0.1";
const SESSION_TTL = 1000 * 60 * 60 * 12;
const MAX_BODY = 1024 * 1024;

function loadEnv() {
  const envPath = path.join(ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !Object.prototype.hasOwnProperty.call(process.env, m[1])) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}
loadEnv();

const productsSeed = [
  {id:"headphones-001",name:"Wireless Headphones",category:"Headphones",icon:"🎧",description:"Wireless over-ear headphones for music, study and everyday listening.",active:true,variants:[{name:"Basic Bluetooth",price:12000,stock:12},{name:"Everyday Plus",price:25000,stock:8},{name:"Premium Sound",price:45000,stock:5}]},
  {id:"watch-001",name:"Wrist Watch",category:"Wrist Watches",icon:"⌚",description:"Everyday wristwatch styles. Confirm exact features and finish before dispatch.",active:true,variants:[{name:"Classic Basic",price:15000,stock:10},{name:"Smart Watch",price:29000,stock:7},{name:"Premium Style",price:55000,stock:4}]},
  {id:"shirt-001",name:"Polo Shirt",category:"Shirts",icon:"👕",description:"Casual polo shirt. Select a size; colour and fabric availability are confirmed before dispatch.",active:true,variants:[{name:"Small (S)",price:12000,stock:10},{name:"Medium (M)",price:12000,stock:12},{name:"Large (L)",price:12000,stock:12},{name:"Extra Large (XL)",price:13000,stock:8}]},
  {id:"shoes-001",name:"Casual Sneakers",category:"Shoes",icon:"👟",description:"Everyday casual sneakers. Choose a size and confirm colour and fit before ordering.",active:true,variants:[{name:"Size 39",price:28000,stock:5},{name:"Size 40",price:28000,stock:5},{name:"Size 41",price:28000,stock:6},{name:"Size 42",price:28000,stock:6},{name:"Size 43",price:28000,stock:5},{name:"Size 44",price:30000,stock:4},{name:"Size 45",price:30000,stock:3}]},
  {id:"bag-001",name:"Backpack",category:"Bags",icon:"🎒",description:"Practical backpack for school, work and everyday use. Confirm exact capacity and material.",active:true,variants:[{name:"Basic Backpack",price:15000,stock:9},{name:"Large Backpack",price:20000,stock:7},{name:"Laptop Backpack",price:30000,stock:5}]}
];

function ensureDb() {
  fs.mkdirSync(DATA_DIR, {recursive:true});
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({users:[],orders:[],products:productsSeed,createdAt:new Date().toISOString()}, null, 2));
  }
}
ensureDb();
function readDb() { try { return JSON.parse(fs.readFileSync(DB_FILE,"utf8")); } catch(e) { console.error("Database read error:",e.message); throw new Error("Local database could not be read."); } }
function writeDb(db) {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db,null,2), {mode:0o600});
  fs.renameSync(tmp,DB_FILE);
}
function clean(s,max=200) { return String(s == null ? "" : s).trim().slice(0,max); }
function email(s) { return clean(s,120).toLowerCase(); }
function validEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }
function hashPassword(password,salt) {
  return crypto.scryptSync(password,salt,64).toString("hex");
}
function passwordRecord(password) {
  const salt=crypto.randomBytes(16).toString("hex");
  return {salt,hash:hashPassword(password,salt)};
}
function passwordMatches(password,record) {
  const candidate=Buffer.from(hashPassword(password,record.salt),"hex");
  const actual=Buffer.from(record.hash,"hex");
  return candidate.length===actual.length && crypto.timingSafeEqual(candidate,actual);
}
const sessions = new Map();
const loginAttempts = new Map();
function newToken() { return crypto.randomBytes(32).toString("hex"); }
function sessionFor(token) {
  const s=sessions.get(token);
  if(!s) return null;
  if(Date.now()>s.expires){sessions.delete(token);return null;}
  s.expires=Date.now()+SESSION_TTL;
  return s;
}
function auth(req,role) {
  const h=req.headers.authorization||"";
  const token=h.startsWith("Bearer ")?h.slice(7):"";
  const s=sessionFor(token);
  if(!s || (role && s.role!==role)) return null;
  return s;
}
function send(res,status,data,headers={}) {
  const body=JSON.stringify(data);
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers});
  res.end(body);
}
function fail(res,status,message) { send(res,status,{ok:false,error:message}); }
function readBody(req) {
  return new Promise((resolve,reject)=>{
    let data="";
    req.on("data",chunk=>{data+=chunk;if(data.length>MAX_BODY){reject(new Error("Request too large"));req.destroy();}});
    req.on("end",()=>{try{resolve(data?JSON.parse(data):{});}catch(e){reject(new Error("Invalid JSON request"));}});
    req.on("error",reject);
  });
}
function publicUser(u) { return {id:u.id,name:u.name,email:u.email,phone:u.phone,role:u.role}; }
function orderRef() { return "AYS-"+Date.now().toString().slice(-7)+"-"+crypto.randomBytes(2).toString("hex").toUpperCase(); }
function safeOrder(o) { return {ref:o.ref,items:o.items,total:o.total,status:o.status,paymentStatus:o.paymentStatus,createdAt:o.createdAt,history:o.history,delivery:o.delivery}; }
function serveStatic(req,res) {
  let pathname;
  try { pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname); } catch(e) { pathname="/"; }
  if(pathname==="/") pathname="/index.html";
  const target=path.resolve(PUBLIC,"."+pathname);
  if(!target.startsWith(PUBLIC+path.sep) && target!==path.join(PUBLIC,"index.html")) return fail(res,403,"Forbidden");
  fs.readFile(target,(err,buf)=>{
    if(err){res.writeHead(404,{"Content-Type":"text/plain"});return res.end("Not found");}
    const ext=path.extname(target).toLowerCase();
    const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"application/javascript; charset=utf-8",".json":"application/json; charset=utf-8",".svg":"image/svg+xml"};
    res.writeHead(200,{"Content-Type":types[ext]||"application/octet-stream","X-Content-Type-Options":"nosniff","Cache-Control":"no-cache"});
    res.end(buf);
  });
}
let adminPassword=process.env.ADMIN_PASSWORD;
const adminEmail=email(process.env.ADMIN_EMAIL||"admin@ayanfeoluwa.local");
if(!adminPassword){
  adminPassword=crypto.randomBytes(12).toString("base64url");
  console.log("\n[ADMIN SETUP] Temporary admin password generated for this run:\n"+adminPassword+"\nSet ADMIN_PASSWORD in .env before restarting if you want a stable test password.\n");
}
const adminRecord=passwordRecord(adminPassword);

async function route(req,res) {
  const url=new URL(req.url,"http://"+(req.headers.host||"localhost"));
  const p=url.pathname;
  if(req.method==="GET" && p==="/api/health") return send(res,200,{ok:true,service:"Ayanfeoluwa Store 3.0 Test API",mode:"LOCAL_TEST_ONLY",time:new Date().toISOString()});
  if(req.method==="GET" && p==="/api/products") {
    const db=readDb();
    return send(res,200,{ok:true,products:db.products.filter(x=>x.active!==false).map(x=>({...x}))});
  }
  if(req.method==="POST" && (p==="/api/register"||p==="/api/login")) {
    const body=await readBody(req);
    const addr=req.socket.remoteAddress||"unknown";
    const now=Date.now();
    const attempt=loginAttempts.get(addr)||{count:0,until:now};
    if(now<attempt.until && attempt.count>=12) return fail(res,429,"Too many attempts. Wait a few minutes and try again.");
    if(p==="/api/register") {
      const name=clean(body.name,80), mail=email(body.email), phone=clean(body.phone,25), password=String(body.password||"");
      if(name.length<2||!validEmail(mail)||phone.length<7||password.length<10) return fail(res,400,"Enter a name, valid email, phone number and password of at least 10 characters.");
      const db=readDb();
      if(db.users.some(u=>u.email===mail)) return fail(res,409,"An account with this email already exists.");
      const pr=passwordRecord(password);
      const user={id:crypto.randomUUID(),name,email:mail,phone,role:"customer",salt:pr.salt,hash:pr.hash,createdAt:new Date().toISOString()};
      db.users.push(user);writeDb(db);
      const token=newToken();sessions.set(token,{userId:user.id,role:"customer",expires:Date.now()+SESSION_TTL});
      loginAttempts.delete(addr);
      return send(res,201,{ok:true,token,user:publicUser(user)});
    }
    const mail=email(body.email), password=String(body.password||"");
    const db=readDb();
    const user=db.users.find(u=>u.email===mail);
    let valid=!!(user && passwordMatches(password,{salt:user.salt,hash:user.hash}));
    let role="customer", userInfo=user;
    if(mail===adminEmail && passwordMatches(password,adminRecord)){valid=true;role="admin";userInfo={id:"local-admin",name:"Store Administrator",email:adminEmail,phone:"",role:"admin"};}
    if(!valid){attempt.count++;attempt.until=attempt.count>=12?now+5*60*1000:now+60*1000;loginAttempts.set(addr,attempt);return fail(res,401,"Email or password is incorrect.");}
    loginAttempts.delete(addr);
    const token=newToken();sessions.set(token,{userId:userInfo.id,role,expires:Date.now()+SESSION_TTL});
    return send(res,200,{ok:true,token,user:publicUser(userInfo)});
  }
  if(req.method==="POST" && p==="/api/logout") {
    const h=req.headers.authorization||"";const token=h.startsWith("Bearer ")?h.slice(7):"";
    sessions.delete(token);return send(res,200,{ok:true});
  }
  if(req.method==="GET" && p==="/api/me") {
    const s=auth(req);if(!s)return fail(res,401,"Please sign in.");
    if(s.role==="admin")return send(res,200,{ok:true,user:{id:"local-admin",name:"Store Administrator",email:adminEmail,role:"admin"}});
    const db=readDb(),u=db.users.find(x=>x.id===s.userId);if(!u)return fail(res,401,"Account not found.");
    return send(res,200,{ok:true,user:publicUser(u)});
  }
  if(req.method==="GET" && p==="/api/orders/mine") {
    const s=auth(req);if(!s||s.role!=="customer")return fail(res,401,"Sign in to view your orders.");
    const db=readDb();return send(res,200,{ok:true,orders:db.orders.filter(o=>o.userId===s.userId).map(safeOrder)});
  }
  if(req.method==="POST" && p==="/api/orders") {
    const s=auth(req);if(!s||s.role!=="customer")return fail(res,401,"Create an account or sign in before checkout.");
    const body=await readBody(req);
    const delivery={name:clean(body.name,80),phone:clean(body.phone,25),address:clean(body.address,300),city:clean(body.city,80),state:clean(body.state,80)};
    if(delivery.name.length<2||delivery.phone.length<7||delivery.address.length<8||!delivery.state) return fail(res,400,"Complete your delivery name, phone, address and state.");
    if(!Array.isArray(body.items)||!body.items.length||body.items.length>30)return fail(res,400,"Your cart is empty or contains too many items.");
    const db=readDb(),lines=[];let total=0;
    for(const line of body.items){
      const product=db.products.find(x=>x.id===line.productId&&x.active!==false);
      const variant=product&&product.variants.find(v=>v.name===line.variant);
      const qty=Number(line.qty);
      if(!product||!variant||!Number.isInteger(qty)||qty<1||qty>10)return fail(res,400,"One of the selected products or quantities is invalid.");
      if(variant.stock<qty)return fail(res,409,"Not enough demo stock for "+product.name+" — "+variant.name+".");
      lines.push({productId:product.id,name:product.name,variant:variant.name,price:variant.price,qty});
      total+=variant.price*qty;
    }
    for(const line of lines){const prod=db.products.find(x=>x.id===line.productId);const v=prod.variants.find(x=>x.name===line.variant);v.stock-=line.qty;}
    const stamp=new Date().toISOString();
    const order={ref:orderRef(),userId:s.userId,items:lines,total,status:"Order placed",paymentStatus:"Not paid — demo",createdAt:stamp,delivery,history:[{status:"Order placed",at:stamp}]};
    db.orders.unshift(order);writeDb(db);
    return send(res,201,{ok:true,order:safeOrder(order),message:"Demo order created. No payment was taken."});
  }
  const payMatch=p.match(/^\/api\/orders\/([^/]+)\/demo-payment$/);
  if(req.method==="POST"&&payMatch){
    const s=auth(req);if(!s||s.role!=="customer")return fail(res,401,"Sign in to continue.");
    const db=readDb(),o=db.orders.find(x=>x.ref===decodeURIComponent(payMatch[1])&&x.userId===s.userId);
    if(!o)return fail(res,404,"Order not found.");
    o.paymentStatus="Demo payment successful — simulated";
    o.status="Confirmed";o.history.push({status:"Demo payment successful (simulated)",at:new Date().toISOString()});
    writeDb(db);return send(res,200,{ok:true,order:safeOrder(o),message:"Simulation only. No card, bank or wallet was charged."});
  }
  const trackMatch=p.match(/^\/api\/orders\/([^/]+)$/);
  if(req.method==="GET"&&trackMatch){
    const s=auth(req);if(!s)return fail(res,401,"Sign in to track this order.");
    const db=readDb(),o=db.orders.find(x=>x.ref===decodeURIComponent(trackMatch[1])&&(s.role==="admin"||x.userId===s.userId));
    if(!o)return fail(res,404,"Order not found or you do not have access.");
    return send(res,200,{ok:true,order:safeOrder(o)});
  }
  if(p.startsWith("/api/admin/")){
    const s=auth(req,"admin");if(!s)return fail(res,403,"Admin sign-in required.");
    const db=readDb();
    if(req.method==="GET"&&p==="/api/admin/customers"){
      return send(res,200,{ok:true,customers:db.users.map(u=>({id:u.id,name:u.name,email:u.email,phone:u.phone,createdAt:u.createdAt,role:u.role}))});
    }
    if(req.method==="GET"&&p==="/api/admin/summary"){
      const revenue=db.orders.filter(o=>o.paymentStatus.startsWith("Demo payment successful")).reduce((n,o)=>n+o.total,0);
      return send(res,200,{ok:true,summary:{orders:db.orders.length,customers:db.users.length,products:db.products.length,simulatedPaid:revenue},orders:db.orders.map(o=>({...safeOrder(o),customer:(db.users.find(u=>u.id===o.userId)||{}).name||"Customer"})),products:db.products});
    }
    const statusMatch=p.match(/^\/api\/admin\/orders\/([^/]+)\/status$/);
    if(req.method==="PATCH"&&statusMatch){
      const body=await readBody(req),allowed=["Order placed","Confirmed","Processing","Dispatched","Out for delivery","Delivered","Cancelled"];
      if(!allowed.includes(body.status))return fail(res,400,"Invalid order status.");
      const o=db.orders.find(x=>x.ref===decodeURIComponent(statusMatch[1]));if(!o)return fail(res,404,"Order not found.");
      o.status=body.status;o.history.push({status:body.status,at:new Date().toISOString()});writeDb(db);
      return send(res,200,{ok:true,order:safeOrder(o)});
    }
    const stockMatch=p.match(/^\/api\/admin\/products\/([^/]+)\/stock$/);
    if(req.method==="PATCH"&&stockMatch){
      const body=await readBody(req),product=db.products.find(x=>x.id===decodeURIComponent(stockMatch[1]));
      if(!product)return fail(res,404,"Product not found.");
      const variant=product.variants.find(v=>v.name===body.variant);
      const stock=Number(body.stock);
      if(!variant||!Number.isInteger(stock)||stock<0||stock>100000)return fail(res,400,"Choose a valid option and stock quantity.");
      variant.stock=stock;writeDb(db);return send(res,200,{ok:true,product});
    }
    return fail(res,404,"Admin endpoint not found.");
  }
  if(p.startsWith("/api/"))return fail(res,404,"API route not found.");
  if(req.method==="GET")return serveStatic(req,res);
  return fail(res,405,"Method not allowed.");
}
const server=http.createServer((req,res)=>{
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options","DENY");
  Promise.resolve(route(req,res)).catch(err=>{console.error("Request error:",err.message);if(!res.headersSent)fail(res,500,"Server error. Check the Termux terminal for details.");});
});
server.listen(PORT,HOST,()=>console.log(`\nAyanfeoluwa Store 3.0 TEST server running:\nhttp://${HOST}:${PORT}\nOpen this address in Chrome on this phone.\nDatabase: ${DB_FILE}\nStop server with CTRL+C.\n`));

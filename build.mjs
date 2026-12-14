// Builds index.html for GitHub Pages from the Leadership View mockup.
// The mockup holds real figures, so only ciphertext is published: AES-256-GCM with a key
// derived from the password by PBKDF2-SHA256. The page decrypts in the browser.
// Run: node build.mjs      version 55 -> index.html     (password: SITE_PASSWORD in .env, made with a random one if missing)
//      node build.mjs v2   new look   -> v2/index.html  (password: V2_PASSWORD in .env)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

const V2 = process.argv[2] === "v2";
const SRC = new URL(`../reference/mockup/${V2 ? "leadership-view-v2" : "leadership-view-mockup"}.html`, import.meta.url);
const OUT = new URL(V2 ? "v2/index.html" : "index.html", import.meta.url);
const PW_KEY = V2 ? "V2_PASSWORD" : "SITE_PASSWORD";
const ENV = new URL(".env", import.meta.url);
const ITER = 600000;

if (!existsSync(ENV)) {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const pw = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => abc[b % abc.length]).join("").match(/.{4}/g).join("-");
  writeFileSync(ENV, `SITE_PASSWORD=${pw}\n`, { mode: 0o600 });
}
const pw = readFileSync(ENV, "utf8").match(new RegExp(`^${PW_KEY}=(.+)$`, "m"))?.[1].trim();
if (!pw) throw new Error(`${PW_KEY} missing from .env`);

const html = readFileSync(SRC, "utf8");
const enc = new TextEncoder();
const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveKey"]);
const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(html)));
if (new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct)) !== html) throw new Error("round trip failed");

const b64 = a => Buffer.from(a).toString("base64");
const page = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fueling Brains BI</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f6f9;color:#161c2a;font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
form{width:min(320px,calc(100vw - 32px));box-sizing:border-box;background:#fff;border:1px solid #e1e5ec;border-radius:12px;padding:24px;display:grid;gap:12px}
h1{margin:0;font-size:20px}p{margin:0;color:#5d6779}label{font-weight:600}
input{font:inherit;font-size:16px;padding:10px 12px;border:1px solid #7c8596;border-radius:8px}
button{font:inherit;font-weight:600;padding:10px;border:0;border-radius:8px;background:#283F79;color:#fff;cursor:pointer}
button:disabled{opacity:.6}#e{color:#b3261e;min-height:1.4em}
</style></head><body>
<form id="f"><h1>Fueling Brains BI</h1><p>Leadership View mockup${V2 ? ", new look" : ""}</p>
<label for="p">Password</label><input id="p" type="password" autocomplete="current-password" required autofocus>
<button id="b">Open</button><p id="e" role="alert"></p></form>
<script>
(()=>{ // no globals: top-level names would outlive document.open() and clash with the mockup's own
const D={salt:"${b64(salt)}",iv:"${b64(iv)}",it:${ITER},ct:"${b64(ct)}"};
const u=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
document.getElementById("f").onsubmit=async ev=>{ev.preventDefault();const b=document.getElementById("b"),e=document.getElementById("e");b.disabled=true;e.textContent="";
try{const base=await crypto.subtle.importKey("raw",new TextEncoder().encode(document.getElementById("p").value),"PBKDF2",false,["deriveKey"]);
const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:u(D.salt),iterations:D.it,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["decrypt"]);
const html=new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:u(D.iv)},key,u(D.ct)));
document.open();document.write(html);document.close();}
catch(x){e.textContent="Wrong password.";b.disabled=false;}};
})();
</script></body></html>
`;
for (const s of ["REAL DATA START", "Beltline", "Saskatoon"]) if (page.includes(s)) throw new Error("plain text leaked: " + s);
mkdirSync(new URL(".", OUT), { recursive: true });
writeFileSync(OUT, page);
console.log(`${V2 ? "v2/" : ""}index.html written (${page.length} bytes), from ${html.length} bytes of mockup`);

import fs from "node:fs";
const file="index.html";
let s=fs.readFileSync(file,"utf8");
const a=s.indexOf("/* ---- account sync ---- */");
const b=s.indexOf("void document.body.offsetWidth;",a);
if(a<0||b<0)throw new Error("Existing account-sync section not found.");
if(s.includes("supabase-auth.js"))throw new Error("Supabase script already linked.");
const replacement=[
"/* Supabase authentication is loaded separately to keep this large page intact. */",
"function queueW(){if(window.supabaseQueueW)window.supabaseQueueW()}",
"const supabaseLoader=document.createElement('script');",
"supabaseLoader.src='supabase-auth.js';",
"supabaseLoader.defer=true;",
"document.head.appendChild(supabaseLoader);"
].join("\n");
s=s.slice(0,a)+replacement+"\n"+s.slice(b);
fs.writeFileSync(file,s);
console.log("Linked Supabase auth and connected the existing local save function.");

// Trigger the one-time integration workflow.

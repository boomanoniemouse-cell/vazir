/* Supabase account and topic-progress sync for IB Revision Hub.
   Load this file after the main inline application script. */
(async function(){
  const SUPABASE_URL = "https://bjpnqjblstcwdskfajou.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_RSR1zXqAnehMIEUMETs4CQ_PaDKzDUL";

  function loadClient(){
    if(window.supabase) return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const tag=document.createElement("script");
      tag.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      tag.onload=resolve;
      tag.onerror=()=>reject(new Error("Could not load the Supabase client."));
      document.head.appendChild(tag);
    });
  }
  function addStyles(){
    const style=document.createElement("style");
    style.textContent=`
      #accountBtn{position:fixed;top:14px;right:16px;z-index:9999;box-shadow:0 2px 12px rgba(0,0,0,.14)}
      #accountModal{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.48);display:flex;align-items:center;justify-content:center;padding:18px}
      #accountModal[hidden]{display:none}
      .account-card{width:min(100%,420px);background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:18px;padding:22px;box-shadow:var(--hov)}
      .account-card h2{margin:0 0 8px;font-size:20px}
      .account-card p{color:var(--mut);font-size:13px;line-height:1.5}
      .account-card label{display:block;font-size:13px;color:var(--mut);margin:12px 0 5px}
      .account-card input{box-sizing:border-box;width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:9px;background:var(--surf);color:var(--text);font:inherit}
      .account-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}
      #accountMessage{min-height:20px;font-size:13px;margin-top:12px}
      #accountModeSwitch{border:0;background:none;color:var(--acc);padding:8px 0;cursor:pointer;font:inherit;font-size:13px}
      @media(max-width:600px){#accountBtn{top:10px;right:10px}}
    `;
    document.head.appendChild(style);
  }
  function addUI(){
    const tools=document.querySelector(".nav .tools");
    if(!tools) throw new Error("Could not find the navigation toolbar.");
    if(!document.getElementById("accountBtn")){
      const btn=document.createElement("button");
      btn.className="btn";btn.id="accountBtn";btn.type="button";btn.textContent="Sign in";
      document.body.appendChild(btn);
    }
    if(document.getElementById("accountModal")) return;
    const wrap=document.createElement("div");
    wrap.innerHTML=`
      <div id="accountModal" hidden>
       <div class="account-card" role="dialog" aria-modal="true" aria-labelledby="accountTitle">
        <h2 id="accountTitle">Sign in</h2>
        <p id="accountIntro">Sign in with your email and password to sync topic progress between devices.</p>
        <div id="accountNameWrap" hidden><label for="accountName">Username</label><input id="accountName" autocomplete="nickname" placeholder="Choose a display name"></div>
        <label for="accountEmail">Email</label><input id="accountEmail" type="email" autocomplete="email" placeholder="you@example.com">
        <label for="accountPassword">Password</label><input id="accountPassword" type="password" autocomplete="current-password" placeholder="At least 8 characters">
        <div class="account-actions">
         <button class="btn" id="accountSubmit" type="button">Sign in</button>
         <button class="btn" id="accountSignOut" type="button" hidden>Sign out</button>
         <button class="btn" id="accountClose" type="button">Close</button>
        </div>
        <button id="accountModeSwitch" type="button">New here? Create an account</button>
        <div id="accountMessage" role="status" aria-live="polite"></div>
       </div>
      </div>`;
    document.body.appendChild(wrap.firstElementChild);
  }
  const status=t=>{const e=document.getElementById("syn");if(e)e.textContent=t};
  const message=(t,bad=false)=>{const e=document.getElementById("accountMessage");if(e){e.textContent=t;e.style.color=bad?"#d45b5b":"var(--mut)"}};

  try{
    await loadClient();
    addStyles();addUI();
    const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
    let activeUser=null,loadingUid=null,connectPromise=null,dirty=false,writing=false,saveTimer=null,mode="signin";
    const btn=document.getElementById("accountBtn");
    const modal=document.getElementById("accountModal");
    const submit=document.getElementById("accountSubmit");
    const stamp=r=>(r&&(r.m||r.t))||0;
    function mergeProgress(a,b){
      const out={};
      for(const id of new Set([...Object.keys(a||{}),...Object.keys(b||{})])){
        if(!byT[id])continue;
        const x=a&&a[id],y=b&&b[id];
        out[id]=!x?y:!y?x:(stamp(y)>stamp(x)?y:x);
      }
      return out;
    }
    function sameProgress(a,b){
      a=a||{};b=b||{};
      const keys=Object.keys(a);
      return keys.length===Object.keys(b).length&&keys.every(k=>b[k]&&b[k].s===a[k].s&&stamp(a[k])===stamp(b[k]));
    }
    async function writeProgress(){
      if(writing||!dirty||!activeUser)return !dirty;
      writing=true;dirty=false;
      const uid=activeUser.id, payload={user_id:uid,progress:S,updated_at:new Date().toISOString()};
      try{
        const {error}=await client.from("user_progress").upsert(payload,{onConflict:"user_id"});
        if(error)throw error;
        if(activeUser?.id!==uid)return;
        status("Synced");
        if(dirty){clearTimeout(saveTimer);saveTimer=setTimeout(writeProgress,700)}
        return true;
      }catch(error){
        if(activeUser?.id===uid){dirty=true;status("Sync issue — will retry");clearTimeout(saveTimer);saveTimer=setTimeout(writeProgress,10000);console.error("Progress sync failed:",error)}
        return false;
      }finally{writing=false}
    }
    window.supabaseQueueW=function(){
      if(!activeUser)return;
      dirty=true;status("Saving…");clearTimeout(saveTimer);saveTimer=setTimeout(writeProgress,700);
    };
    function connectUser(user){
      if(!user)return Promise.resolve(false);
      if(activeUser?.id===user.id&&!loadingUid)return Promise.resolve(true);
      if(loadingUid===user.id&&connectPromise)return connectPromise;
      loadingUid=user.id;
      connectPromise=(async()=>{
        status("Loading cloud progress…");message("Signed in. Loading and syncing your progress…");
        try{
          const local={...S};
          const {data,error}=await client.from("user_progress").select("progress").eq("user_id",user.id).maybeSingle();
          if(error)throw error;
          const remote=data&&data.progress&&typeof data.progress==="object"?data.progress:{};
          S=mergeProgress(local,remote);
          activeUser=user;save(1);paint();
          dirty=!sameProgress(S,remote);
          const saved=dirty?await writeProgress():(status("Synced"),true);
          btn.textContent="Account";
          if(!saved){message("Signed in, but the cloud save did not finish. Your progress is still saved on this device; please try again.",true);return false}
          message("Signed in and synced. Your topic progress is up to date.");
          return true;
        }catch(error){
          activeUser=null;status("Cloud sync unavailable");
          message("You are signed in, but progress could not sync: "+(error.message||"Please try again."),true);
          console.error("Could not load cloud progress:",error);
          return false;
        }finally{loadingUid=null;connectPromise=null}
      })();
      return connectPromise;
    }
    function setMode(next){
      mode=next;
      const signup=mode==="signup";
      document.getElementById("accountTitle").textContent=signup?"Create your account":"Sign in";
      document.getElementById("accountIntro").textContent=signup?"Choose a username, then register with your email and password.":"Sign in with your email and password to sync topic progress between devices.";
      document.getElementById("accountNameWrap").hidden=!signup;
      document.getElementById("accountName").required=signup;
      document.getElementById("accountPassword").autocomplete=signup?"new-password":"current-password";
      submit.textContent=signup?"Create account":"Sign in";
      document.getElementById("accountModeSwitch").textContent=signup?"Already have an account? Sign in":"New here? Create an account";
      message("");
    }
    function openModal(){
      modal.hidden=false;
      document.getElementById("accountSignOut").hidden=!activeUser;
      setMode("signin");
      if(activeUser)document.getElementById("accountEmail").value=activeUser.email||"";
    }
    async function signIn(){
      const email=document.getElementById("accountEmail").value.trim();
      const password=document.getElementById("accountPassword").value;
      if(!email||!password){message("Enter your email and password.",true);return}
      submit.disabled=true;message("Signing in…");
      try{
        const {data,error}=await client.auth.signInWithPassword({email,password});
        if(error)throw error;
        const ok=await connectUser(data.user||data.session?.user);
        if(ok){document.getElementById("accountSignOut").hidden=false;modal.hidden=true}
      }catch(error){console.error("Supabase sign-in request failed:",{status:error.status,code:error.code,name:error.name,message:error.message});const extra=[error.status&&("HTTP "+error.status),error.code&&("code "+error.code)].filter(Boolean).join(", ");message((error.message||"Sign-in failed. Please try again.")+(extra?" ("+extra+")":""),true)}
      finally{submit.disabled=false}
    }
    async function signUp(){
      const email=document.getElementById("accountEmail").value.trim();
      const password=document.getElementById("accountPassword").value;
      const username=document.getElementById("accountName").value.trim();
      if(!username){message("Choose a username.",true);return}
      if(!email||!password){message("Enter your email and password.",true);return}
      if(password.length<8){message("Use a password with at least 8 characters.",true);return}
      submit.disabled=true;message("Creating your account…");
      try{
        const {data,error}=await client.auth.signUp({email,password,options:{data:{username}}});
        if(error)throw error;
        if(data.user&&data.session){
          const {error:profileError}=await client.from("profiles").upsert({id:data.user.id,username},{onConflict:"id"});
          if(profileError)console.warn("Username profile could not be saved:",profileError);
          const ok=await connectUser(data.user);
          if(ok){document.getElementById("accountSignOut").hidden=false;modal.hidden=true}
        }else{
          message("Account created. Check your email to confirm it, then return here and sign in.");
          setMode("signin");
        }
      }catch(error){console.error("Supabase sign-up request failed:",{status:error.status,code:error.code,name:error.name,message:error.message});const extra=[error.status&&("HTTP "+error.status),error.code&&("code "+error.code)].filter(Boolean).join(", ");message((error.message||"Account creation failed. Please try again.")+(extra?" ("+extra+")":""),true)}
      finally{submit.disabled=false}
    }
    async function signOut(){
      const {error}=await client.auth.signOut();
      if(error){message(error.message,true);return}
      activeUser=null;dirty=false;loadingUid=null;connectPromise=null;clearTimeout(saveTimer);
      modal.hidden=true;btn.textContent="Sign in";status("Saved on this device");
    }
    btn.addEventListener("click",openModal);
    document.getElementById("accountClose").addEventListener("click",()=>modal.hidden=true);
    submit.addEventListener("click",()=>mode==="signup"?signUp():signIn());
    document.getElementById("accountModeSwitch").addEventListener("click",()=>setMode(mode==="signup"?"signin":"signup"));
    document.getElementById("accountSignOut").addEventListener("click",signOut);
    client.auth.onAuthStateChange((event,session)=>{
      if(session?.user){
        btn.textContent="Account";
        if(activeUser?.id!==session.user.id&&loadingUid!==session.user.id)connectUser(session.user);
      }else if(event==="SIGNED_OUT"){
        activeUser=null;dirty=false;loadingUid=null;connectPromise=null;clearTimeout(saveTimer);
        btn.textContent="Sign in";status("Saved on this device");
      }
    });
    const {data,error}=await client.auth.getSession();
    if(error)status("Saved on this device");
    else if(data.session?.user)await connectUser(data.session.user);
    else status("Sign in to sync across devices");
  }catch(e){
    console.error("Supabase account setup failed:",e);
    status("Account setup unavailable");
  }
})();


/* Hover near either edge of the subject tabs to scroll automatically. */
(function(){
  const tabs=document.getElementById("tabs");
  if(!tabs)return;
  const style=document.createElement("style");
  style.textContent="#tabs{overflow-x:auto;overflow-y:hidden;scrollbar-width:none;overscroll-behavior-x:contain;touch-action:pan-x;scroll-behavior:auto}#tabs::-webkit-scrollbar{display:none}";
  document.head.appendChild(style);
  let targetVelocity=0,velocity=0,frame=0,last=0;
  function stopTarget(){targetVelocity=0;if(!frame&&Math.abs(velocity)>0.01){last=0;frame=requestAnimationFrame(tick)}}
  function tick(now){
    const elapsed=last?Math.min(32,now-last):16;
    last=now;
    /* Ease into the requested speed and gently coast to a stop. */
    velocity+=(targetVelocity-velocity)*(1-Math.exp(-elapsed/85));
    if(Math.abs(velocity)>0.01){
      tabs.scrollLeft+=velocity*elapsed;
      if((velocity>0&&tabs.scrollLeft+tabs.clientWidth>=tabs.scrollWidth-1)||
         (velocity<0&&tabs.scrollLeft<=0)){
        velocity=0;targetVelocity=0;
      }
    }
    if(Math.abs(velocity)>0.01||Math.abs(targetVelocity)>0.01){
      frame=requestAnimationFrame(tick);
    }else{
      velocity=0;frame=0;last=0;
    }
  }
  function setTarget(value){
    targetVelocity=value;
    if(!frame&&(Math.abs(targetVelocity)>0.01||Math.abs(velocity)>0.01)){
      last=0;frame=requestAnimationFrame(tick);
    }
  }
  tabs.addEventListener("pointermove",e=>{
    if(e.pointerType!=="mouse")return;
    const rect=tabs.getBoundingClientRect();
    const edge=Math.min(54,rect.width*0.2);
    let next=0;
    if(e.clientX<rect.left+edge){
      const depth=Math.max(0,Math.min(1,(rect.left+edge-e.clientX)/edge));
      next=-(0.22+0.98*depth*depth);
    }else if(e.clientX>rect.right-edge){
      const depth=Math.max(0,Math.min(1,(e.clientX-(rect.right-edge))/edge));
      next=0.22+0.98*depth*depth;
    }
    setTarget(next);
  });
  tabs.addEventListener("pointerleave",stopTarget);
  window.addEventListener("blur",stopTarget);
})();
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
      #accountModal{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.48);display:flex;align-items:center;justify-content:center;padding:18px}
      #accountModal[hidden]{display:none}
      .account-card{width:min(100%,420px);background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:18px;padding:22px;box-shadow:var(--hov)}
      .account-card h2{margin:0 0 8px;font-size:20px}
      .account-card p{color:var(--mut);font-size:13px;line-height:1.5}
      .account-card label{display:block;font-size:13px;color:var(--mut);margin:12px 0 5px}
      .account-card input{box-sizing:border-box;width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:9px;background:var(--surf);color:var(--text);font:inherit}
      .account-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}
      #accountMessage{min-height:20px;font-size:13px;margin-top:12px}
    `;
    document.head.appendChild(style);
  }
  function addUI(){
    const tools=document.querySelector(".nav .tools");
    if(!tools) throw new Error("Could not find the navigation toolbar.");
    if(!document.getElementById("accountBtn")){
      const btn=document.createElement("button");
      btn.className="btn";btn.id="accountBtn";btn.type="button";btn.textContent="Sign in";
      tools.insertBefore(btn,tools.children[1]||null);
    }
    if(document.getElementById("accountModal")) return;
    const wrap=document.createElement("div");
    wrap.innerHTML=`
      <div id="accountModal" hidden>
       <div class="account-card" role="dialog" aria-modal="true" aria-labelledby="accountTitle">
        <h2 id="accountTitle">Your revision account</h2>
        <p>Sign in to sync topic progress between your devices. Use your email to sign in; your username is your display name. Your password is managed securely by Supabase.</p>
        <label for="accountName">Username (for new accounts)</label><input id="accountName" autocomplete="nickname" placeholder="Display name">
        <label for="accountEmail">Email</label><input id="accountEmail" type="email" autocomplete="email" placeholder="you@example.com">
        <label for="accountPassword">Password</label><input id="accountPassword" type="password" autocomplete="current-password" placeholder="At least 8 characters">
        <div class="account-actions">
         <button class="btn" id="accountSignIn" type="button">Sign in</button>
         <button class="btn" id="accountSignUp" type="button">Create account</button>
         <button class="btn" id="accountSignOut" type="button">Sign out</button>
         <button class="btn" id="accountClose" type="button">Close</button>
        </div>
        <div id="accountMessage" aria-live="polite"></div>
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
    let activeUser=null,loadingUid=null;
    const btn=document.getElementById("accountBtn");
    const modal=document.getElementById("accountModal");

    // The main app's local save/merge logic is deliberately reused.
    async function connectUser(user){
      if(!user||loadingUid===user.id)return;
      loadingUid=user.id;activeUser=user;status("Loading cloud progress…");
      const local={...S};
      const {data,error}=await client.from("user_progress").select("progress").eq("user_id",user.id).maybeSingle();
      if(error){status("Cloud sync unavailable");loadingUid=null;return}
      const remote=data&&data.progress&&typeof data.progress==="object"?data.progress:{};
      S=merge(local,remote);
      save(1);paint();
      cloud={
        set:async payload=>{
          const {error:writeError}=await client.from("user_progress").upsert({
            user_id:user.id,
            progress:JSON.parse(payload.json),
            updated_at:new Date().toISOString()
          },{onConflict:"user_id"});
          if(writeError)throw writeError;
        }
      };
      synced=true;
      dirty=!same(S,remote);
      loadingUid=null;
      if(dirty)await flush();else status("Synced");
      btn.textContent="Account";
    }
    function openModal(){
      modal.hidden=false;
      if(activeUser){
        document.getElementById("accountEmail").value=activeUser.email||"";
        document.getElementById("accountName").value=(activeUser.user_metadata&&activeUser.user_metadata.username)||"";
      }
    }
    async function signIn(){
      const email=document.getElementById("accountEmail").value.trim();
      const password=document.getElementById("accountPassword").value;
      if(!email||!password){message("Enter your email and password.",true);return}
      message("Signing in…");
      const {error}=await client.auth.signInWithPassword({email,password});
      if(error)message(error.message,true);else message("Signed in. Loading your progress…");
    }
    async function signUp(){
      const email=document.getElementById("accountEmail").value.trim();
      const password=document.getElementById("accountPassword").value;
      const username=document.getElementById("accountName").value.trim();
      if(!email||!password){message("Enter your email and password.",true);return}
      if(password.length<8){message("Use a password with at least 8 characters.",true);return}
      message("Creating account…");
      const {data,error}=await client.auth.signUp({email,password,options:{data:{username}}});
      if(error){message(error.message,true);return}
      if(data.user&&data.session&&username){
        const {error:profileError}=await client.from("profiles").upsert({id:data.user.id,username},{onConflict:"id"});
        if(profileError)message("Account created, but username could not be saved: "+profileError.message,true);
      }
      if(data.session)message("Account created. Your progress is syncing…");
      else message("Account created. Check your email to confirm it, then sign in here.");
    }
    async function signOut(){
      const {error}=await client.auth.signOut();
      if(error){message(error.message,true);return}
      activeUser=null;cloud=null;synced=false;dirty=false;loadingUid=null;
      modal.hidden=true;btn.textContent="Sign in";status("Saved on this device");
    }
    btn.addEventListener("click",openModal);
    document.getElementById("accountClose").addEventListener("click",()=>modal.hidden=true);
    document.getElementById("accountSignIn").addEventListener("click",signIn);
    document.getElementById("accountSignUp").addEventListener("click",signUp);
    document.getElementById("accountSignOut").addEventListener("click",signOut);
    client.auth.onAuthStateChange((event,session)=>{
      if(session&&session.user){btn.textContent="Account";if(activeUser?.id!==session.user.id)connectUser(session.user)}
      else if(event==="SIGNED_OUT"){activeUser=null;cloud=null;synced=false;dirty=false;loadingUid=null;btn.textContent="Sign in";status("Saved on this device")}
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
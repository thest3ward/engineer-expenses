/* Password recovery uses a separate, memory-only session; it never opens claims. */
'use strict';
(()=>{
 const find=id=>document.getElementById(id);
 const request=find('reset-request');
 if(request){
  const login=find('trial-login'),toggle=find('reset-open'),back=find('reset-cancel'),message=find('reset-request-message'),send=find('reset-send');
  let busy=false;
  toggle.onclick=()=>{login.hidden=true;request.hidden=false;toggle.hidden=true;find('reset-email').value=find('trial-email').value;find('reset-email').focus();};
  back.onclick=()=>{if(busy)return;request.hidden=true;login.hidden=false;toggle.hidden=false;find('trial-email').focus();};
  request.onsubmit=async event=>{
   event.preventDefault();if(busy)return;
   const email=find('reset-email').value.trim();if(!email||!find('reset-email').checkValidity())return;
   busy=true;send.disabled=true;back.disabled=true;message.textContent='Requesting reset email…';
   try{
    const {error}=await cloudClient.auth.resetPasswordForEmail(email,{redirectTo:new URL('trial/reset-password.html',document.baseURI).href});
    if(error)throw error;
    message.textContent='If this address has an app account, a reset link has been requested. Check your inbox and junk folder. Use the newest email.';
   }catch(error){
    message.textContent=error.status===429?'Please wait a minute before requesting another reset email.':'Could not request the reset email. Please try again later or contact Ian.';
   }finally{busy=false;send.disabled=false;back.disabled=false;}
  };
  return;
 }
 const form=find('reset-password-form');if(!form)return;
 const message=find('reset-message'),save=find('reset-save'),signin=find('reset-signin');
 let client=null,ready=false,busy=false;
 const invalid=()=>{ready=false;form.hidden=true;message.textContent='This reset link is missing, invalid or expired. Return to sign in and request a new link.';signin.hidden=false;};
 form.onsubmit=async event=>{
  event.preventDefault();if(!ready||busy)return;
  const password=find('reset-password').value,confirmation=find('reset-confirm').value;
  if(password.length<10||password.length>128||password!==confirmation){message.textContent='Use 10–128 characters and enter the same password twice.';return;}
  busy=true;save.disabled=true;message.textContent='Saving your password…';
  try{
   const {error}=await client.auth.updateUser({password});if(error)throw error;
   ready=false;form.reset();form.hidden=true;
   // Scope local revokes only the recovery session, not other devices' sessions.
   try{await client.auth.signOut({scope:'local'});}catch{}
   message.textContent='Your password has been changed. Return to sign in with your new password.';signin.hidden=false;
  }catch(error){
   if([401,403].includes(error.status)||['session_not_found','refresh_token_not_found'].includes(error.code))invalid();
   else message.textContent=error.code==='same_password'?'Choose a different password from your current password.':error.code==='weak_password'?'Choose a stronger password and try again.':'Could not save your password. Check your connection and try again, or request a new reset link.';
  }finally{busy=false;save.disabled=false;}
 };
 (async()=>{
  let params=new URLSearchParams(location.hash.slice(1));
  const recovery=params.get('type')==='recovery';
  let access_token=params.get('access_token'),refresh_token=params.get('refresh_token');
  const linkError=params.has('error')||params.has('error_code')||new URLSearchParams(location.search).has('error');
  // Remove credentials from the address bar before any asynchronous work.
  history.replaceState(null,'',location.pathname);params=null;
  if(!recovery||!access_token||!refresh_token||linkError){invalid();return;}
  try{
   client=supabase.createClient(TrialConfig.url,TrialConfig.publishableKey,{auth:{storageKey:'engineer-expenses-password-recovery',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const result=await client.auth.setSession({access_token,refresh_token});access_token=null;refresh_token=null;
   if(result.error||!result.data?.session)throw Error('Invalid recovery session');
   const verified=await client.auth.getUser();if(verified.error||!verified.data?.user)throw Error('Invalid recovery user');
   ready=true;form.hidden=false;message.textContent='Choose a new password for '+verified.data.user.email+'.';find('reset-password').focus();
  }catch{invalid();}finally{access_token=null;refresh_token=null;}
 })();
})();

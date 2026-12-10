(() => {
  const $ = id => document.getElementById(id);
  let supabase = null, currentUser = null, searchToken = 0;
  const isGoogleUser = user => !!user && !user.is_anonymous && (user.app_metadata?.provider === "google" || user.app_metadata?.providers?.includes("google"));
  const status = (id,msg) => { const el=$(id); if(el)el.textContent=msg; };
  function initialize(client){
    if(supabase)return;supabase=client;
    supabase.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null;});
    supabase.auth.getSession().then(({data})=>{currentUser=data.session?.user||null;});
    $("paperUpload")?.addEventListener("click",upload);
    $("searchPapers")?.addEventListener("click",searchPapers);
  }
  function wait(){if(window.supabaseClient)initialize(window.supabaseClient);else window.addEventListener("supabase-ready",()=>window.supabaseClient&&initialize(window.supabaseClient),{once:true});}
  async function selected(){
    const regulationId=$("paperReg").value, branchId=$("paperBranch").value, semester=$("paperSem").value;
    if(!regulationId||!branchId||!semester)throw new Error("Select regulation, semester and branch.");
    const {data:reg,error}=await supabase.from("academic_regulations").select("regulation_code").eq("id",regulationId).single();if(error)throw error;
    const {data:branch,error:be}=await supabase.from("academic_branches").select("branch_code").eq("id",branchId).single();if(be)throw be;
    const {data:subjects,error:se}=await supabase.from("academic_subjects").select("id,subject_code,subject_name,credits").eq("regulation_id",regulationId).eq("branch_id",branchId).eq("semester_id",semester).eq("is_active",true);if(se)throw se;
    let personalMap=new Map();
    const {data:{user}}=await supabase.auth.getUser();
    if(user && subjects?.length){
      const {data:overrides,error:oe}=await supabase.from("academic_subject_credit_overrides").select("subject_id,credits").eq("user_id",user.id).in("subject_id",subjects.map(x=>x.id));
      if(oe)throw oe;personalMap=new Map((overrides||[]).map(x=>[x.subject_id,Number(x.credits)]));
    }
    const visibleSubjects=(subjects||[]).map(x=>({...x,credits:personalMap.has(x.id)?personalMap.get(x.id):Number(x.credits)}));
    return {regulation:reg.regulation_code,semester,branch:branch.branch_code,subjects:visibleSubjects};
  }
  async function upload(){
    const uploadButton=$("paperUpload");
    if(uploadButton?.disabled)return;
    if(uploadButton)uploadButton.disabled=true;
    try{
      if(!supabase)throw new Error("Supabase is still loading.");
      // Revalidate the session at the point of upload; cached auth state can be stale
      // immediately after page load, sign-out, or token refresh.
      const {data:authData,error:authError}=await supabase.auth.getUser();
      if(authError)throw authError;
      currentUser=authData?.user||null;
      if(!isGoogleUser(currentUser))throw new Error("A Google-authenticated account is required to upload a question paper.");
      const file=$("paperFile")?.files?.[0];if(!file)throw new Error("Choose a question paper first.");
      if(file.size<=0)throw new Error("The selected file is empty.");
      if(file.size>50*1024*1024)throw new Error("Maximum file size is 50 MB.");
      if(!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Only PDF, JPG, PNG and WEBP files are allowed.");
      const s=await selected(), subject=$("paperSubject").value;
      if(!subject)throw new Error("Choose a subject before uploading.");
      const matchedSubject=s.subjects.find(x=>x.subject_name===subject);
      if(!matchedSubject)throw new Error("This subject is not in the published catalogue.");
      status("paperUploadStatus","Uploading paper…");
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=`${currentUser.id}/${crypto.randomUUID()}_${safe}`;
      const {error:up}=await supabase.storage.from("question-papers").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
      if(up)throw up;
      // Reuse the already-loaded subject row; a second .single() query could
      // fail on duplicate names and leave an orphaned Storage object.
      try {
        const {error:ins}=await supabase.from("question_papers").insert({
          regulation:s.regulation,semester:s.semester,branch:s.branch,
          subject_name:subject,subject_code:matchedSubject.subject_code||null,
          file_name:file.name,file_path:path,file_type:file.type,uploaded_by:currentUser.id
        });
        if(ins)throw ins;
      } catch(metadataError) {
        const {error:cleanupError}=await supabase.storage.from("question-papers").remove([path]);
        if(cleanupError)console.error("Could not remove orphaned paper upload:",cleanupError);
        throw metadataError;
      }
      status("paperUploadStatus","Paper uploaded successfully.");$("paperFile").value="";await searchPapers();
    }catch(e){status("paperUploadStatus","Upload failed: "+e.message);}
    finally{if(uploadButton)uploadButton.disabled=false;}
  }
  async function searchPapers(){
    const token=++searchToken;
    try{
      if(!supabase)throw new Error("Supabase is still loading.");
      const s=await selected();status("paperResults","Searching…");
      let q=supabase.from("question_papers").select("*").eq("regulation",s.regulation).eq("semester",s.semester).eq("branch",s.branch).order("created_at",{ascending:false});
      if($("paperSubject").value)q=q.eq("subject_name",$("paperSubject").value);
      const {data,error}=await q;if(error)throw error;
      if(token!==searchToken)return;
      const root=$("paperResults");root.replaceChildren();
      if(!data?.length){root.textContent="No question papers found.";return;}
      data.forEach(p=>{
        const item=document.createElement("div");item.className="record";
        const detail=document.createElement("div"),name=document.createElement("strong"),info=document.createElement("small");
        name.textContent=p.subject_name;info.textContent=`${p.file_name} · ${p.regulation} · ${p.semester} · ${p.branch}`;detail.append(name,info);
        const a=document.createElement("a");a.textContent="View / Download";a.href="#";a.onclick=e=>{e.preventDefault();const {data:u}=supabase.storage.from("question-papers").getPublicUrl(p.file_path);if(u?.publicUrl)window.open(u.publicUrl,"_blank","noopener");};
        item.append(detail,a);root.append(item);
      });
    }catch(e){if(token===searchToken)status("paperResults","Search failed: "+e.message);}
  }
  wait();
})();

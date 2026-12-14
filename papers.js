/* JNTUA Student Hub — question paper library and uploader. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let supabase = null, currentUser = null, searchToken = 0, selectedPaper = null;
  const isGoogleUser = user => !!user && !user.is_anonymous && (user.app_metadata?.provider === "google" || user.app_metadata?.providers?.includes("google"));
  const status = (id,msg) => { const el=$(id); if(el)el.textContent=msg; };
  const showStep = id => ["pqpFilterStep","pqpListStep","pqpDetailStep","pqpUploadStep"].forEach(step=>{if($(step))$(step).hidden=step!==id;});
  const displayDate = value => {
    if(!value)return "Date not provided";
    const d=new Date(value.length===7?value+"-01":value+"T00:00:00");
    return Number.isNaN(d.getTime())?String(value):d.toLocaleDateString("en-IN",{month:"short",year:"numeric"});
  };
  const publicUrl = path => supabase.storage.from("question-papers").getPublicUrl(path)?.data?.publicUrl||"";
  function initialize(client){
    if(supabase)return;
    supabase=client;
    supabase.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null;});
    supabase.auth.getSession().then(({data})=>{currentUser=data.session?.user||null;});
    $("openPaperList")?.addEventListener("click",async()=>{
      try{await selected();showStep("pqpListStep");$("paperListSummary").textContent="Loading papers…";await searchPapers();}
      catch(e){status("paperListSummary",e.message);}
    });
    $("backPaperFilters")?.addEventListener("click",()=>showStep("pqpFilterStep"));
    $("openPaperUpload")?.addEventListener("click",()=>{
      const filter=$("paperSubject"),upload=$("paperSubjectUpload");
      if(filter?.value&&upload)upload.value=filter.value;
      status("paperUploadStatus","");
      showStep("pqpUploadStep");
    });
    $("cancelPaperUpload")?.addEventListener("click",()=>showStep("pqpListStep"));
    $("paperUpload")?.addEventListener("click",upload);
    $("searchPapers")?.addEventListener("click",searchPapers);
    $("backPaperList")?.addEventListener("click",()=>showStep("pqpListStep"));
    $("paperSubject")?.addEventListener("change",()=>searchPapers());
  }
  function wait(){if(window.supabaseClient)initialize(window.supabaseClient);else window.addEventListener("supabase-ready",()=>window.supabaseClient&&initialize(window.supabaseClient),{once:true});}
  async function selected(){
    const regulationId=$("paperReg")?.value, branchId=$("paperBranch")?.value, semester=$("paperSem")?.value;
    if(!regulationId||!branchId||!semester)throw new Error("Select regulation, semester and branch first.");
    const [{data:reg,error},{data:branch,error:be},{data:sem,error:se}]=await Promise.all([
      supabase.from("academic_regulations").select("regulation_code").eq("id",regulationId).single(),
      supabase.from("academic_branches").select("branch_code").eq("id",branchId).single(),
      supabase.from("academic_semesters").select("semester_name,semester_code").eq("id",semester).single()
    ]);
    if(error)throw error;if(be)throw be;if(se)throw se;
    return {regulation:reg.regulation_code,semester,semesterLabel:sem.semester_name||sem.semester_code,branch:branch.branch_code};
  }
  function openPaper(paper){
    selectedPaper=paper;
    const url=publicUrl(paper.file_path),title=paper.paper_title||paper.subject_name||"Question paper";
    $("paperDetailTitle").textContent=title;
    $("paperDetailMeta").textContent=[paper.subject_name,paper.exam_date?displayDate(paper.exam_date):"",paper.exam_session||"",paper.regulation,paper.semester_label||paper.semester,paper.branch].filter(Boolean).join(" · ");
    $("paperDetailOpen").href=url;
    const viewer=$("paperDetailViewer");viewer.replaceChildren();
    if(paper.file_type==="application/pdf"){
      const frame=document.createElement("iframe");frame.src=url+"#toolbar=1&navpanes=0";frame.title=title;viewer.append(frame);
    }else if(/^image\//.test(paper.file_type||"")){
      const img=document.createElement("img");img.src=url;img.alt=title;viewer.append(img);
    }else{
      const link=document.createElement("a");link.href=url;link.target="_blank";link.rel="noopener";link.textContent="Open question paper";viewer.append(link);
    }
    showStep("pqpDetailStep");
  }
  async function upload(){
    const button=$("paperUpload");if(button?.disabled)return;
    if(button)button.disabled=true;
    let uploadedPath="";
    try{
      if(!supabase)throw new Error("Supabase is still loading.");
      const {data:authData,error:authError}=await supabase.auth.getUser();
      if(authError)throw authError;
      currentUser=authData?.user||null;
      if(!isGoogleUser(currentUser))throw new Error("Sign in with Google to upload a question paper.");
      const title=$("paperTitle")?.value.trim(),subject=$("paperSubjectUpload")?.value,month=$("paperExamDate")?.value,examType=$("paperExamType")?.value,file=$("paperFile")?.files?.[0];
      if(!title)throw new Error("Enter the paper name or title.");
      if(!subject)throw new Error("Choose the subject.");
      if(!month)throw new Error("Choose the exam month and year.");
      if(!["Regular","Supply"].includes(examType))throw new Error("Choose Regular or Supply.");
      if(!file)throw new Error("Choose a PDF or image file.");
      if(file.size<=0)throw new Error("The selected file is empty.");
      if(file.size>50*1024*1024)throw new Error("Maximum file size is 50 MB.");
      if(!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Only PDF, JPG, PNG and WEBP files are allowed.");
      const s=await selected();
      const {data:subjects,error:subjectError}=await supabase.from("academic_subjects").select("subject_code,subject_name").eq("regulation_id",$("paperReg").value).eq("branch_id",$("paperBranch").value).eq("semester_id",$("paperSem").value).eq("is_active",true);
      if(subjectError)throw subjectError;
      const matched=(subjects||[]).find(x=>x.subject_name===subject);
      if(!matched)throw new Error("This subject is not in the published catalogue.");
      status("paperUploadStatus","Uploading paper…");
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=currentUser.id+"/"+crypto.randomUUID()+"_"+safe;
      uploadedPath=path;
      const {error:up}=await supabase.storage.from("question-papers").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
      if(up)throw up;
      const {error:ins}=await supabase.from("question_papers").insert({
        regulation:s.regulation,semester:s.semester,branch:s.branch,
        subject_name:subject,subject_code:matched.subject_code||null,
        paper_title:title,exam_date:month+"-01",exam_session:examType,
        file_name:file.name,file_path:path,file_type:file.type,uploaded_by:currentUser.id
      });
      if(ins){
        const {error:cleanupError}=await supabase.storage.from("question-papers").remove([path]);
        if(cleanupError)console.error("Could not clean failed paper upload:",cleanupError);
        uploadedPath="";throw ins;
      }
      uploadedPath="";
      status("paperUploadStatus","Uploaded successfully. Your paper is now in the shared list.");
      $("paperTitle").value="";$("paperExamDate").value="";$("paperExamType").value="";$("paperFile").value="";
      showStep("pqpListStep");await searchPapers();
    }catch(e){
      if(uploadedPath)console.error("Paper upload may have left a storage object:",uploadedPath);
      status("paperUploadStatus","Upload failed: "+e.message);
    }finally{if(button)button.disabled=false;}
  }
  async function searchPapers(){
    const token=++searchToken;
    try{
      if(!supabase)throw new Error("Supabase is still loading.");
      const s=await selected();status("paperListSummary","Loading question papers…");
      let q=supabase.from("question_papers").select("id,regulation,semester,branch,subject_name,subject_code,paper_title,exam_date,exam_session,file_name,file_path,file_type,created_at").eq("regulation",s.regulation).eq("semester",s.semester).eq("branch",s.branch).order("exam_date",{ascending:false,nullsFirst:false}).order("created_at",{ascending:false});
      if($("paperSubject")?.value)q=q.eq("subject_name",$("paperSubject").value);
      const {data,error}=await q;if(error)throw error;if(token!==searchToken)return;
      const root=$("paperResults");root.replaceChildren();
      $("paperListSummary").textContent=s.regulation+" · "+s.branch+" · "+s.semesterLabel+" · "+(data?.length||0)+" papers";
      if(!data?.length){root.textContent="No question papers found for this selection yet. You can upload the first one.";return;}
      data.forEach(p=>{
        p.semester_label=s.semesterLabel;
        const item=document.createElement("article");item.className="record";
        const detail=document.createElement("div"),name=document.createElement("strong"),info=document.createElement("small"),open=document.createElement("button");
        name.textContent=(p.paper_title||p.subject_name||"Question paper")+" · "+(p.exam_session||"Exam type not set");
        info.textContent=[p.subject_name,displayDate(p.exam_date),p.file_type==="application/pdf"?"PDF":"Image"].filter(Boolean).join(" · ");
        open.type="button";open.className="btn secondary";open.textContent="View paper";open.addEventListener("click",()=>openPaper(p));
        detail.append(name,info);item.append(detail,open);root.append(item);
      });
    }catch(e){if(token===searchToken)status("paperListSummary","Could not load papers: "+e.message);}
  }
  wait();
})();

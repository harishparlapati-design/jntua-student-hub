/* Shared academic catalogue for JNTUA Student Hub.
   Requires window.supabaseClient from supabase-config.js.
   Catalogue reads are public; writes require an authenticated UID listed in
   public.academic_catalogue_admins. PDF extraction is client-side and must be reviewed. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const state = { colleges: [], regulations: [], branches: [], semesters: [], subjects: [], extracted: [], pdfText: "" };
  let eventsBound = false;
  let catalogueUserId = null;
  const subjectCache = new Map();
  const cleanSubjectName = value => String(value ?? "").replace(/\s*(?:[-–|,·]\s*)?\(?\s*\d+(?:\.\d+)?\s*(?:credit\s*points?|credits?|cr)\s*\)?\s*$/i, "").trim();
  const client = () => window.supabaseClient || null;
  const val = id => $(id)?.value || (["collegeS","collegeGuide","paperCollege"].includes(id) ? (state.colleges.find(x=>x.college_code==="JNTUACEP")?.id || "") : "");
  const setOptions = (id, rows, label, value, first = "Select") => {
    const el = $(id); if (!el) return;
    const previous = el.value;
    el.replaceChildren(new Option(first, ""));
    rows.forEach(row => el.add(new Option(label(row), value(row))));
    if ([...el.options].some(o => o.value === previous)) el.value = previous;
  };
  const message = (text) => { if ($("catalogueAdminStatus")) $("catalogueAdminStatus").textContent = text; };
  const collegeName = c => c.college_name + (c.college_type === "autonomous" ? " · Autonomous" : c.college_type === "university" ? " · University" : " · Affiliated curriculum");
  const branchLabel = b => `${b.branch_code} — ${b.branch_name}`;

  async function loadBase() {
    const sb = client(); if (!sb) return;
    const {data:authState}=await sb.auth.getSession();
    catalogueUserId=authState?.session?.user?.id||null;
    const [c,r,b,s] = await Promise.all([
      sb.from("academic_colleges").select("id,college_name,college_type,college_code").eq("is_active", true).order("college_name"),
      sb.from("academic_regulations").select("id,college_id,regulation_code,regulation_name,start_year,university_name,submitted_by,submitted_by_label").eq("is_active", true).order("start_year", {ascending:true}),
      sb.from("academic_branches").select("id,branch_code,branch_name").eq("is_active", true).order("branch_name"),
      sb.from("academic_semesters").select("id,semester_name,semester_code,semester_order").eq("is_active", true).order("semester_order")
    ]);
    for (const x of [c,r,b,s]) if (x.error) throw x.error;
    state.colleges=c.data||[]; state.regulations=r.data||[]; state.branches=b.data||[]; state.semesters=s.data||[];
    ["adminCollege"].forEach(id=>setOptions(id,state.colleges.filter(x=>x.college_code==="JNTUACEP"),collegeName,x=>x.id,"Select college"));
    ["adminBranch"].forEach(id=>setOptions(id,state.branches,branchLabel,x=>x.id,"Select branch"));
    refreshBranches();
    ["adminSemester","paperSem","semS"].forEach(id=>setOptions(id,state.semesters,x=>x.semester_name,x=>x.id,"Select semester"));
    refreshRegulations();
    // The SGPA form loads before Supabase catalogue options exist. Re-apply the
    // saved selector values only after regulation/branch/semester options are ready.
    window.restoreSgpaDraft?.();
    loadSubjectsForSgpa().catch(console.error);
    loadPaperSubjects().catch(console.error);
    bind();
    window.dispatchEvent(new Event("jsh-catalogue-ready"));
    message("Catalogue connected. College-specific regulations and branch lists are loaded; only verified subject entries are displayed.");
  }
  function regsForCollege(collegeId) {
    // NULL college_id denotes the common JNTUA affiliated/non-autonomous curriculum.
    // Autonomous-college regulations are scoped to that college.
    const c=state.colleges.find(x=>x.id===collegeId);
    if (!c || c.college_code!=="JNTUACEP") return [];
    return state.regulations.filter(r=>r.college_id===collegeId);
  }
  function branchesForCollege(collegeId) {
    const acepCodes=new Set(["CE","EEE","ECE","ME","CSE"]);
    return state.branches.filter(b=>acepCodes.has(String(b.branch_code||"").toUpperCase()));
  }
  function refreshBranches() {
    const sgpaRows=branchesForCollege(val("collegeS"));
    const paperRows=branchesForCollege(val("paperCollege"));
    setOptions("branchS",sgpaRows,b=>({CE:"Civil Engineering",ECE:"Electronics and Communication Engineering",ME:"Mechanical Engineering",EEE:"Electrical and Electronics Engineering",CSE:"Computer Science and Engineering"}[String(b.branch_code).toUpperCase()]||branchLabel(b)),b=>b.id,"Select branch");
    setOptions("paperBranch",paperRows,branchLabel,b=>b.id,"Select branch");
  }
  function refreshRegulations() {
    refreshBranches();
    const pairs=[["regS","collegeS"],["regGuide","collegeGuide"],["paperReg","paperCollege"]];
    pairs.forEach(([rid,cid])=>{
      const allRows=regsForCollege(val(cid));
      const rows=allRows;
      const previous=$(rid)?.value;
      setOptions(rid,rows,r=>r.regulation_code,r=>r.id,"Select regulation");
      if(rid==="regS") {
        const addOption=new Option("＋ Add Regulation","__add_regulation__");
        $(rid).add(addOption);
        if(previous && previous!=="__add_regulation__" && [...$(rid).options].some(o=>o.value===previous)) $(rid).value=previous;
      }
      const r20=rows.find(r=>r.regulation_code==="R20");
      const r23=rows.find(r=>r.regulation_code==="R23");
      const preferred=r23||r20;
      if (preferred && !val(rid)) $(rid).value=preferred.id;
    });
    updateRegulationDetails();
    if($("guideBranch"))fillGuideBranches();
    if($("guideSubjectTable"))loadRegulationView();
  }
  async function subjectRows(collegeId, regulationId, branchId, semesterId) {
    const sb=client(); if(!sb||!regulationId||!branchId||!semesterId)return [];
    const cacheKey=[catalogueUserId||"public",regulationId,branchId,semesterId].join("|");
    const cached=subjectCache.get(cacheKey);
    if(cached && Date.now()-cached.time<45000)return cached.rows.map(x=>({...x}));
    const q=sb.from("academic_subjects").select("id,subject_code,subject_name,credits,subject_type,regulation_id,branch_id,semester_id").eq("regulation_id",regulationId).eq("branch_id",branchId).eq("semester_id",semesterId).eq("is_active",true).order("subject_code");
    const [result,sessionResult]=await Promise.all([q,sb.auth.getSession()]);
    if(result.error)throw result.error;
    const rows=result.data||[];
    const user=sessionResult.data?.session?.user;
    catalogueUserId=user?.id||null;
    let personalMap=new Map();
    if(user && rows.length){
      const {data:overrides,error:overrideError}=await sb.from("academic_subject_credit_overrides").select("subject_id,credits").eq("user_id",user.id).in("subject_id",rows.map(x=>x.id));
      if(overrideError)throw overrideError;
      personalMap=new Map((overrides||[]).map(x=>[x.subject_id,Number(x.credits)]));
    }
    let communityMap=new Map();
    if(rows.length){
      const {data:community,error:communityError}=await sb.from("academic_subject_community_consensus").select("subject_id,submission_count,average_credits,consensus_ready").in("subject_id",rows.map(x=>x.id));
      if(communityError)console.warn("Community subject averages unavailable; using official credits.",communityError);
      else communityMap=new Map((community||[]).map(x=>[x.subject_id,x]));
    }
    rows.forEach(x=>{
      x.subject_name=cleanSubjectName(x.subject_name);
      x.official_credits=Number(x.credits);
      x.personal_credits=personalMap.has(x.id)?personalMap.get(x.id):null;
      const consensus=communityMap.get(x.id);
      x.community_credits=consensus?.consensus_ready?Number(consensus.average_credits):null;
      // The calculator uses a community average only after 3 distinct student proposals.
      // A student's own private override, if present, remains their personal choice.
      x.credits=personalMap.has(x.id)?personalMap.get(x.id):(x.community_credits??x.official_credits);
    });
    subjectCache.set([user?.id||"public",regulationId,branchId,semesterId].join("|"),{time:Date.now(),rows:rows.map(x=>({...x}))});
    return rows;
  }
  // Ignore older requests when students change regulation / semester / branch quickly.
  let sgpaLoadToken = 0, paperLoadToken = 0, regulationViewToken = 0;
  async function loadSubjectsForSgpa() {
    const token = ++sgpaLoadToken;
    if(!$("subjects"))return;
    if($("sgpaSubjectsStep")?.hidden)return;
    const cid=val("collegeS"), rid=val("regS"), bid=val("branchS"), sid=val("semS");
    // Do not show subject rows until regulation, branch and semester are selected.
    // Clear stale/default rows so subjects from a previous selection cannot remain visible.
    const subjectTable=$("subjects").closest("table");
    const addButton=$("addSubject");
    if(!cid||!rid||!bid||!sid){
      $("subjects").replaceChildren();
      if(subjectTable)subjectTable.hidden=true;
      if(addButton)addButton.hidden=true;
      const note=document.querySelector("#page-sgpa .notice");
      if(note)note.textContent="Select regulation, branch and semester to display the subjects.";
      return;
    }
    if(subjectTable)subjectTable.hidden=true;
    if(addButton)addButton.hidden=true;
    const note=document.querySelector("#page-sgpa .notice");
    if(note)note.textContent="Loading verified subjects for your selected regulation, branch and semester…";
    try{
      const rows=await subjectRows(cid,rid,bid,sid);
      // Display order: Mathematics first, then other 3-credit subjects,
      // then remaining non-lab subjects, and all labs at the end.
      const isLab = s => /lab/i.test(String(s.subject_type||"")) || /\blab\b/i.test(String(s.subject_name||""));
      const isMath = s => /linear algebra|calculus|mathematics|maths/i.test(String(s.subject_name||""));
      const rank = s => isMath(s) ? 0 : isLab(s) ? 3 : Number(s.credits) >= 3 ? 1 : 2;
      rows.sort((a,b) => rank(a)-rank(b) || String(a.subject_code||"").localeCompare(String(b.subject_code||"")));
      // A slower earlier query must never overwrite the latest selection.
      if(token!==sgpaLoadToken || cid!==val("collegeS") || rid!==val("regS") || bid!==val("branchS") || sid!==val("semS"))return;
      if(!rows.length){
        $("subjects").replaceChildren();
        if(subjectTable)subjectTable.hidden=false;
        if(addButton)addButton.hidden=false;
        // Even without a published catalogue, keep any manually entered draft for this semester.
        window.restoreSgpaDraftForCurrentSelection?.();
        const note=document.querySelector("#page-sgpa .notice");
        if(note)note.textContent="No verified subjects are published for this selection yet. You can still enter subjects manually; your draft is saved per semester.";
        return;
      }
      $("subjects").replaceChildren();
      rows.forEach(s=>window.addSubject?.(s.subject_name,s.credits,""));
      if(subjectTable)subjectTable.hidden=false;
      if(addButton)addButton.hidden=false;
      const note=document.querySelector("#page-sgpa .notice");
      if(note){const communityCount=rows.filter(x=>x.community_credits!==null).length;note.textContent=`Loaded all ${rows.length} subjects for this regulation, semester and branch. ${communityCount?communityCount+" subjects use the 3+ student community average; official credits remain available in Regulations.":"Official credits are in use until a subject receives 3 student proposals."} Enter obtained credits and select grades.`;}
      // Restore this selection only; never replace another semester draft with blank catalogue rows.
      window.restoreSgpaDraftForCurrentSelection?.();
    }catch(e){
      if(token===sgpaLoadToken){console.error("Could not load SGPA subjects:",e);if(note)note.textContent="Subjects could not be loaded: "+e.message+". Check your connection and change the selection to retry.";if(addButton)addButton.hidden=false;}
    }
  }
  async function loadPaperSubjects(){
    if(!$("paperSubject"))return;
    const token=++paperLoadToken;
    const cid=val("paperCollege"),rid=val("paperReg"),bid=val("paperBranch"),sid=val("paperSem");
    const rows=await subjectRows(cid,rid,bid,sid);
    if(token!==paperLoadToken||cid!==val("paperCollege")||rid!==val("paperReg")||bid!==val("paperBranch")||sid!==val("paperSem"))return;
    ["paperSubject","paperSubjectUpload"].forEach(id=>{
      const el=$(id);if(!el)return;
      const old=el.value,first=id==="paperSubject"?"All subjects":"Select subject";
      el.replaceChildren(new Option(first,""));
      rows.forEach(subject=>el.add(new Option(subject.subject_name,subject.subject_name)));
      if([...el.options].some(o=>o.value===old))el.value=old;
    });
  }
  function updateRegulationDetails(){
    const guideRows=regsForCollege(val("collegeGuide"));
    const chips=$("regulationChips");
    if(chips){
      chips.replaceChildren();
      guideRows.forEach(reg=>{
        const chip=document.createElement("span");
        chip.className="reg-chip";
        chip.textContent=reg.regulation_code;
        chips.append(chip);
      });
    }
    const r=guideRows.find(x=>x.id===val("regGuide"));
    if($("regulationDetails"))$("regulationDetails").textContent=r?`${r.regulation_code}: ${r.regulation_name}. ${r.start_year ? "Starting year: "+r.start_year+". " : ""}${r.submitted_by_label ? "Published by: "+r.submitted_by_label+". " : "Shared JNTUACEP catalogue. "}Subjects appear here after they are published.`:"Choose a regulation.";
  }
  async function loadRegulationView(){
    const token=++regulationViewToken, table=$("guideSubjectTable"), body=$("guideSubjectRows"), note=$("regulationDetails");
    if(!table||!body)return;
    const cid=val("collegeGuide"),rid=val("regGuide"),bid=val("guideBranch"),sid=val("guideSemester");
    body.replaceChildren();table.hidden=true;
    if(!rid||!bid||!sid){note.textContent="Choose a regulation, branch and semester to view subjects.";return;}
    try{
      const rows=await subjectRows(cid,rid,bid,sid);
      if(token!==regulationViewToken||cid!==val("collegeGuide")||rid!==val("regGuide")||bid!==val("guideBranch")||sid!==val("guideSemester"))return;
      if(!rows.length){note.textContent="No verified subjects are published for this selection yet. Check the official course structure; do not guess credits.";return;}
      const sb=client(), auth=await sb.auth.getUser(), user=auth.data.user, ids=rows.map(x=>x.id);
      const [cons,own,admin]=await Promise.all([
        sb.from("academic_subject_community_consensus").select("subject_id,submission_count,average_credits,top_subject_name,top_name_votes,consensus_ready").in("subject_id",ids),
        user?sb.from("academic_subject_suggestions").select("subject_id,suggested_subject_name,suggested_credits").eq("user_id",user.id).in("subject_id",ids):Promise.resolve({data:[],error:null}),
        user?sb.from("academic_catalogue_admins").select("user_id").eq("user_id",user.id).maybeSingle():Promise.resolve({data:null,error:null})
      ]);
      if(cons.error)throw cons.error;if(own.error)throw own.error;
      if(token!==regulationViewToken)return;
      const cm=new Map((cons.data||[]).map(x=>[x.subject_id,x])), om=new Map((own.data||[]).map(x=>[x.subject_id,x])), isAdmin=!!admin.data;
      rows.forEach(subject=>{
        const tr=document.createElement("tr"), official=Number(subject.official_credits??subject.credits), stats=cm.get(subject.id)||{}, mine=om.get(subject.id), count=Number(stats.submission_count||0);
        const td=(value)=>{const el=document.createElement("td");el.textContent=value;return el;};
        tr.append(td(subject.subject_code||"—"),td(subject.subject_name),td(official.toFixed(2).replace(/\.00$/, "")));
        const community=document.createElement("td");
        community.textContent=count>=3&&stats.average_credits!==null?Number(stats.average_credits).toFixed(2).replace(/\.00$/, "")+" credits · "+count+" proposals":count+" / 3 proposals · average unlocks at 3 students";
        if(stats.top_subject_name){const nm=document.createElement("small");nm.textContent="Name: "+stats.top_subject_name+" ("+stats.top_name_votes+" votes)";community.append(nm);}
        tr.append(community);
        const edit=document.createElement("td");
        if(user){
          const name=document.createElement("input");name.type="text";name.id="proposal-name-"+subject.id;name.name="proposedSubjectName";name.maxLength=180;name.value=mine?.suggested_subject_name||subject.subject_name;name.setAttribute("aria-label","Proposed subject name");
          const nameLabel=document.createElement("label");nameLabel.htmlFor=name.id;nameLabel.className="sr-only";nameLabel.textContent="Proposed subject name";
          const credits=document.createElement("input");credits.type="number";credits.id="proposal-credits-"+subject.id;credits.name="proposedCredits";credits.min="0.5";credits.max="30";credits.step="0.5";credits.value=String(mine?.suggested_credits??official);credits.setAttribute("aria-label","Proposed credits");
          const creditsLabel=document.createElement("label");creditsLabel.htmlFor=credits.id;creditsLabel.className="sr-only";creditsLabel.textContent="Proposed credits";
          const save=document.createElement("button");save.type="button";save.className="btn secondary mini";save.textContent=mine?"Update proposal":"Submit proposal";
          save.addEventListener("click",async()=>{
            const n=name.value.trim(),v=Number(credits.value);
            if(n.length<2||n.length>180||!Number.isFinite(v)||v<0.5||v>30||!Number.isInteger(v*2)){note.textContent="Enter a subject name and credits in 0.5 increments (0.5–30).";return;}
            save.disabled=true;save.textContent="Submitting…";
            try{const result=await sb.from("academic_subject_suggestions").upsert({subject_id:subject.id,user_id:user.id,suggested_subject_name:n,suggested_credits:v,updated_at:new Date().toISOString()},{onConflict:"subject_id,user_id"});if(result.error)throw result.error;subjectCache.clear();note.textContent="Proposal saved. The official catalogue and other students’ calculators are unchanged.";await loadRegulationView();}
            catch(e){note.textContent="Could not submit proposal: "+e.message;save.disabled=false;save.textContent="Retry proposal";}
          });
          edit.append(nameLabel,name,creditsLabel,credits,save);
        }else edit.textContent="Sign in with Google to suggest an edit.";
        if(isAdmin&&count>=3&&stats.average_credits!==null){
          const publish=document.createElement("button");publish.type="button";publish.className="btn mini";publish.textContent="Publish consensus";
          publish.addEventListener("click",async()=>{
            publish.disabled=true;publish.textContent="Publishing…";
            const changes={credits:Number(stats.average_credits),updated_at:new Date().toISOString()};if(stats.top_subject_name)changes.subject_name=stats.top_subject_name;
            try{const result=await sb.from("academic_subjects").update(changes).eq("id",subject.id);if(result.error)throw result.error;subjectCache.clear();note.textContent="Consensus published to the main catalogue. SGPA and PQP will use the new official value.";await loadRegulationView();loadSubjectsForSgpa().catch(console.error);loadPaperSubjects().catch(console.error);}
            catch(e){note.textContent="Could not publish consensus: "+e.message;publish.disabled=false;publish.textContent="Retry publish";}
          });edit.append(document.createElement("br"),publish);
        }
        tr.append(edit);body.append(tr);
      });
      table.hidden=false;
      note.textContent=rows.length+" subjects loaded. Each Google account gets one editable proposal per subject. Community averages appear after 3 students; only a catalogue administrator can publish to the main catalogue.";
      const hint=$("guideEditHint");if(hint)hint.textContent="Your proposal is shared with the student community but never overwrites official subjects automatically. A catalogue administrator can publish consensus after at least 3 students contribute.";
    }catch(e){note.textContent="Could not load subjects or community proposals: "+e.message;}
  }
  function fillGuideBranches(){
    const rows=branchesForCollege(val("collegeGuide"));
    setOptions("guideBranch",rows,branchLabel,x=>x.id,"Select branch");
    setOptions("guideSemester",state.semesters,x=>x.semester_name,x=>x.id,"Select semester");
  }
  function bind(){
    if (eventsBound) return;
    eventsBound = true;
    $("guideAddRegulation")?.addEventListener("click",()=>$("openRegWizard")?.click());
    ["guideBranch","guideSemester","regGuide"].forEach(id=>$(id)?.addEventListener("change",loadRegulationView));
    document.querySelectorAll("[data-reg-code]").forEach(button=>button.addEventListener("click",()=>{
      const reg=regsForCollege(val("collegeGuide")).find(x=>x.regulation_code===button.dataset.regCode);
      if(reg){
        $("regGuide").value=reg.id;
        if($("guideSelection"))$("guideSelection").hidden=false;
        if($("guideBranch"))$("guideBranch").value="";
        if($("guideSemester"))$("guideSemester").value="";
        document.querySelectorAll("[data-reg-code]").forEach(x=>x.classList.toggle("active",x===button));
        updateRegulationDetails();
        loadRegulationView();
      }
    }));
    const resetSgpaStep=()=>{
      if($("sgpaSubjectsStep"))$("sgpaSubjectsStep").hidden=true;
      if($("sgpaSelectionStep"))$("sgpaSelectionStep").hidden=false;
      $("subjects")?.replaceChildren();
      const table=$("subjects")?.closest("table");if(table)table.hidden=true;
      if($("sgpaSelectionStatus"))$("sgpaSelectionStatus").textContent="Selection changed. Continue to load the matching subjects.";
    };
    $("regS")?.addEventListener("change",()=>{
      if($("regS").value==="__add_regulation__") {
        $("regS").value="";
        $("openRegWizard")?.click();
        return;
      }
      resetSgpaStep();
    });
    ["branchS","semS"].forEach(id=>$(id)?.addEventListener("change",resetSgpaStep));
    $("openSgpaSubjects")?.addEventListener("click",async()=>{
      if(!val("regS")||!val("branchS")||!val("semS")){$("sgpaSelectionStatus").textContent="Please select regulation, branch and semester.";return;}
      $("sgpaSelectionStep").hidden=true;$("sgpaSubjectsStep").hidden=false;
      const reg=state.regulations.find(x=>x.id===val("regS"))?.regulation_code||"";
      const branch=state.branches.find(x=>x.id===val("branchS"))?.branch_code||"";
      const sem=state.semesters.find(x=>x.id===val("semS"))?.semester_name||"";
      $("sgpaSelectionSummary").textContent=reg+" · "+branch+" · "+sem;
      await loadSubjectsForSgpa();
    });
    $("backSgpaSelection")?.addEventListener("click",resetSgpaStep);
    ["paperReg","paperBranch","paperSem"].forEach(id=>$(id)?.addEventListener("change",()=>{
      ["pqpListStep","pqpDetailStep","pqpUploadStep"].forEach(step=>{if($(step))$(step).hidden=true;});
      if($("pqpFilterStep"))$("pqpFilterStep").hidden=false;
      loadPaperSubjects().catch(console.error);
    }));
    $("regGuide")?.addEventListener("change",()=>{
      if(val("regGuide") && $("guideSelection"))$("guideSelection").hidden=false;
      updateRegulationDetails();
      loadRegulationView();
    });
  }
  async function ensurePdfJs(){
    if(window.pdfjsLib)return;
    await new Promise((resolve,reject)=>{
      const s=document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      s.onload=resolve;s.onerror=()=>reject(new Error("Could not load PDF reader. Connect to the internet and retry."));document.head.append(s);
    });
    window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }
  async function extractPdf(){
    try{
      const file=$("regulationPdf")?.files?.[0]; if(!file||file.type!=="application/pdf")throw new Error("Choose an official PDF file first.");
      message("Reading PDF text…");
      await ensurePdfJs();
      const doc=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
      let all="";
      for(let p=1;p<=doc.numPages;p++){
        const page=await doc.getPage(p);const content=await page.getTextContent();
        all+="\n"+content.items.map(x=>x.str).join(" ");
      }
      state.pdfText=all;
      const code=val("adminRegCode").trim().toUpperCase();
      const branch=state.branches.find(x=>x.id===val("adminBranch"));
      const sem=state.semesters.find(x=>x.id===val("adminSemester"));
      const rows=[];
      // Conservative heuristic: extract likely code/name/credit rows; scanned PDFs need OCR and manual entry.
      const lines=all.split(/\n|(?<=\s{2,})/).map(x=>x.replace(/\s+/g," ").trim()).filter(Boolean);
      const codeRx=/\b[A-Z]{1,5}[- ]?\d{2,4}[A-Z]?\b/;
      for(const line of lines){
        const m=line.match(codeRx); if(!m)continue;
        const creditMatches=[...line.matchAll(/\b([0-9]+(?:\.[05])?)\s*$/g)];
        if(!creditMatches.length)continue;
        const credits=Number(creditMatches[creditMatches.length-1][1]);
        if(!(credits>0&&credits<=10))continue;
        const subjectName=line.slice(m.index+m[0].length).replace(/^[\s:.-]+/,"").replace(/\s+\d+(?:\.\d+)?\s*$/,"").trim();
        if(subjectName.length<3)continue;
        rows.push({subject_code:m[0].replace(/\s/g,""),subject_name:subjectName,credits,subject_type:"Theory"});
      }
      state.extracted=rows.filter((x,i,a)=>a.findIndex(y=>y.subject_code===x.subject_code)===i);
      const box=$("extractedSubjects");box.replaceChildren();
      if(!state.extracted.length){
        box.textContent="No reliable subject rows were detected. This may be a scanned PDF or a different table layout. Add rows manually after checking the official PDF.";
      }else{
        const table=document.createElement("table");table.innerHTML="<thead><tr><th>Subject code</th><th>Subject name</th><th>Credits</th></tr></thead>";
        const body=document.createElement("tbody");
        state.extracted.forEach((x,i)=>{
          const tr=document.createElement("tr");
          [x.subject_code,x.subject_name,String(x.credits)].forEach((v,j)=>{
            const td=document.createElement("td"),input=document.createElement("input"),fieldKey=["subject_code","subject_name","credits"][j],fieldId="catalogue-extracted-"+i+"-"+fieldKey,label=document.createElement("label");input.id=fieldId;input.name="extracted_"+fieldKey+"[]";input.value=v;label.htmlFor=fieldId;label.className="sr-only";label.textContent=["Subject code","Subject name","Credits"][j];input.addEventListener("input",()=>state.extracted[i][fieldKey]=j===2?Number(input.value):input.value);td.append(label,input);tr.append(td);
          });body.append(tr);
        });table.append(body);box.append(table);
      }
      $("publishRegulation").disabled=!state.extracted.length;
      message(`PDF read: ${doc.numPages} pages. Detected ${state.extracted.length} possible subject rows for ${branch?.branch_code||"selected branch"} / ${sem?.semester_name||"selected semester"}. Review every row before publishing.`);
    }catch(e){message("PDF extraction failed: "+e.message)}
  }
  async function publish(){
    const sb=client();if(!sb)return message("Supabase is not connected.");
    try{
      const {data:{user}}=await sb.auth.getUser();if(!user)throw new Error("Sign in with an authorised administrator account first.");
      const {data:admin,error:adminError}=await sb.from("academic_catalogue_admins").select("user_id").eq("user_id",user.id).maybeSingle();
      if(adminError)throw adminError;if(!admin)throw new Error("This Google/Supabase account is not listed as a catalogue administrator. Add its Supabase Auth UID in the admin table.");
      const collegeId=val("adminCollege"),code=val("adminRegCode").trim().toUpperCase(),name=val("adminRegName").trim();
      const branchId=val("adminBranch"),semesterId=val("adminSemester"),year=Number(val("adminStartYear"))||null;
      if(!collegeId||!code||!name||!branchId||!semesterId||!state.extracted.length)throw new Error("Complete college, regulation, branch, semester and extracted subjects.");
      const college=state.colleges.find(x=>x.id===collegeId);
      const regPayload={college_id:college?.college_type==="autonomous"?collegeId:null,university_name:"JNTUA",regulation_code:code,regulation_name:name,start_year:year,is_active:true};
      // Avoid NULL-composite-key upsert ambiguity for common JNTUA regulations.
      const existingQuery=sb.from("academic_regulations").select("id").eq("regulation_code",code);
      const {data:existingRows,error:lookupError}=regPayload.college_id
        ? await existingQuery.eq("college_id",regPayload.college_id).limit(1)
        : await existingQuery.is("college_id",null).limit(1);
      if(lookupError)throw lookupError;
      let reg;
      if(existingRows?.length){
        const {data,error}=await sb.from("academic_regulations").update({regulation_name:name,start_year:year,is_active:true,university_name:"JNTUA"}).eq("id",existingRows[0].id).select().single();
        if(error)throw error; reg=data;
      }else{
        const {data,error}=await sb.from("academic_regulations").insert(regPayload).select().single();
        if(error)throw error; reg=data;
      }
      const payload=state.extracted.map(x=>({regulation_id:reg.id,branch_id:branchId,semester_id:semesterId,subject_code:String(x.subject_code).trim(),subject_name:String(x.subject_name).trim(),credits:Number(x.credits),subject_type:x.subject_type||"Theory",is_active:true}));
      const {error:subError}=await sb.from("academic_subjects").upsert(payload,{onConflict:"regulation_id,branch_id,semester_id,subject_code"});
      if(subError)throw subError;
      message(`Published ${payload.length} subjects for ${code}. Reloading shared catalogue…`);
      const fresh=await sb.from("academic_regulations").select("*").eq("is_active",true).order("start_year");
      if(!fresh.error)state.regulations=fresh.data||[];
      refreshRegulations();
    }catch(e){message("Publish failed: "+e.message)}
  }

  // Keep long subject names readable in the SGPA table and let them wrap naturally.
  const wrapStyle = document.createElement("style");
  wrapStyle.textContent = `
    #page-sgpa #subjects td:first-child { width:42%; white-space:normal; overflow-wrap:anywhere; word-break:normal; line-height:1.35; }
    #page-sgpa #subjects td:first-child textarea { display:block; box-sizing:border-box; white-space:pre-wrap; overflow-wrap:anywhere; min-width:0; width:100%; height:48px; min-height:48px; max-height:48px; overflow-y:auto; resize:none; font:inherit; line-height:1.35; }
    #page-sgpa #subjects td:nth-child(2) { width:16%; }
    #page-sgpa #subjects td:nth-child(3) { width:30%; }
    #page-sgpa #subjects td:last-child { width:12%; }
    #page-sgpa #subjects input[type=number] { min-width:60px; }
  `;
  document.head.appendChild(wrapStyle);
  // V4 wizard compatibility: retain the original catalogue implementation and expose a safe reload hook.
  window.JSHV4 = {
    reload: () => loadBase(),
    branches: () => state.branches,
    semesters: () => state.semesters,
    regulations: () => state.regulations
  };
  window.addEventListener("supabase-ready",()=>loadBase().catch(e=>message("Catalogue error: "+e.message)));
  window.addEventListener("jsh-auth-changed",e=>{
    catalogueUserId=e.detail?.user?.id||null;subjectCache.clear();
    loadSubjectsForSgpa().catch(console.error);
    loadPaperSubjects().catch(console.error);
    loadRegulationView().catch(console.error);
  });
  if(client())loadBase().catch(e=>message("Catalogue error: "+e.message));
  // A periodic read refreshes published regulation choices; it does not crawl external websites.
  setInterval(()=>{if(client())loadBase().catch(()=>{});},6*60*60*1000);
})();

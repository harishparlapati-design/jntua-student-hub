/* Regulation wizard V4.1 – multi-branch/semester publisher.
   Requires supabase-config.js and academic-catalogue.js. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const sb = () => window.supabaseClient || null;
  let branches = [], semesters = [], colleges = [], batch = [], initialized = false;

  const say = text => { if ($("v4Status")) $("v4Status").textContent = text; };
  const modal = open => $("regWizard")?.classList.toggle("open", open);

  function addRow(name = "", credits = "", subjectCode = "") {
    const tr = document.createElement("tr");
    const rowId = "v4-subject-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
    tr.innerHTML = `<td><label class="sr-only" for="${rowId}-code">Subject code</label><input id="${rowId}-code" name="subjectCode[]" class="v4code" placeholder="Subject code (optional)" aria-label="Subject code"></td><td><label class="sr-only" for="${rowId}-name">Subject name</label><input id="${rowId}-name" name="subjectName[]" class="v4name" placeholder="Subject name" aria-label="Subject name"></td><td><label class="sr-only" for="${rowId}-credits">Credits</label><input id="${rowId}-credits" name="subjectCredits[]" class="v4credits" type="number" min="0.5" step="0.5" placeholder="Credits" aria-label="Credits"></td><td><button type="button" class="btn danger mini" aria-label="Delete subject">×</button></td>`;
    tr.querySelector(".v4code").value = subjectCode;
    tr.querySelector(".v4name").value = name;
    tr.querySelector(".v4credits").value = credits;
    tr.querySelector("button").onclick = () => { tr.remove(); renumber(); };
    $("v4SubjectRows").append(tr);
    renumber();
  }
  function renumber() {
    [...$("v4SubjectRows").children].forEach((row, i) => { row.dataset.row = String(i + 1); });
  }
  function currentRows() {
    return [...$("v4SubjectRows").querySelectorAll("tr")].map(row => ({
      subject_code: row.querySelector(".v4code").value.trim() || null,
      subject_name: row.querySelector(".v4name").value.trim(),
      credits: Number(row.querySelector(".v4credits").value)
    })).filter(row => row.subject_name || row.credits);
  }
  function inferSubjectType(name) {
    const value=String(name||"").toLowerCase();
    if (/\b(lab|laboratory|workshop)\b/.test(value)) return "Lab";
    if (/project work|internship/.test(value)) return "Project";
    if (/elective/.test(value)) return "Elective";
    if (/skill enhancement|skill oriented|skill course/.test(value)) return "Skill";
    if (/nss|ncc|activity|community service/.test(value)) return "Activity";
    return "Theory";
  }
  function saveBatch() {
    const semester = $("v4Semester").value;
    const branch = $("v4Branch").value;
    const rows = currentRows();
    if (!semester || !branch) throw new Error("Select a branch and semester.");
    if (rows.some(row => !row.subject_name || !(row.credits >= 0.5) || row.credits > 30 || !Number.isInteger(row.credits * 2))) throw new Error("Complete every subject name and enter credits from 0.5 to 30 in 0.5 increments.");
    if (!rows.length) throw new Error("Add at least one subject.");
    const names=rows.map(row=>row.subject_name.toLocaleLowerCase());
    if(new Set(names).size!==names.length)throw new Error("Remove duplicate subject names from this semester.");
    const codes=rows.map(row=>row.subject_code?.toUpperCase()).filter(Boolean);
    if(new Set(codes).size!==codes.length)throw new Error("Remove duplicate subject codes from this semester.");
    const key = `${semester}|${branch}`;
    batch = batch.filter(group => group.key !== key);
    batch.push({ key, semester, branch, subjects: rows });
    say(`Saved ${rows.length} subjects for ${$("v4Semester").selectedOptions[0].textContent} · ${$("v4Branch").selectedOptions[0].textContent}. Select another semester or publish.`);
  }
  function resetRows(rows = []) {
    $("v4SubjectRows").replaceChildren();
    (rows.length ? rows : [{subject_name:"",credits:"",subject_code:""}]).forEach(row => addRow(row.subject_name,row.credits,row.subject_code));
  }
  function renderSemesterButtons() {
    const order = ["1-1","2-1","3-1","4-1","1-2","2-2","3-2","4-2"];
    const rows = [...semesters].sort((a,b) => {
      const ai=order.indexOf(a.semester_code), bi=order.indexOf(b.semester_code);
      return (ai<0?99:ai)-(bi<0?99:bi);
    });
    const host=$("v4SemesterButtons");
    host.replaceChildren();
    rows.forEach(semester => {
      const button=document.createElement("button");
      button.type="button";
      button.className="btn secondary v4-semester-button";
      button.textContent=semester.semester_code;
      button.dataset.semesterCode=semester.semester_code;
      button.onclick=()=>openSemester(semester);
      host.append(button);
    });
  }
  function openSemester(semester) {
    if (!$("v4Branch").value) return say("First select a branch.");
    $("v4Semester").value=semester.semester_code;
    $("v4EditorTitle").textContent=semester.semester_name;
    const group=batch.find(item=>item.key===`${semester.semester_code}|${$("v4Branch").value}`);
    resetRows(group?.subjects||[]);
    $("v4SemesterPicker").hidden=true;
    $("v4Editor").hidden=false;
    say(`Editing ${semester.semester_name} · ${$("v4Branch").selectedOptions[0].textContent}`);
  }
  function showSemesterPicker() {
    $("v4Editor").hidden=true;
    $("v4SemesterPicker").hidden=false;
  }
  async function loadPdfJs() {
    if (window.pdfjsLib) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Could not load the PDF reader. Check your internet connection."));
      document.head.append(script);
    });
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }
  async function scanPdf() {
    const file = $("v4Pdf").files?.[0];
    if (!file) return say("Choose a PDF first.");
    try {
      say("Reading PDF text…");
      await loadPdfJs();
      const doc = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      let text = "";
      for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
        const page = await doc.getPage(pageNo);
        const content = await page.getTextContent();
        // Keep PDF text on its visual baseline. Joining every text item into
        // one page-wide string destroys table rows and can pair a subject code
        // with the wrong title or credit.
        const lineMap = new Map();
        for (const item of content.items) {
          const transform = item.transform || [];
          const y = Math.round((Number(transform[5]) || 0) * 2) / 2;
          const x = Number(transform[4]) || 0;
          if (!lineMap.has(y)) lineMap.set(y, []);
          lineMap.get(y).push({ x, text: item.str || "" });
        }
        const pageLines = [...lineMap.entries()]
          .sort((a, b) => b[0] - a[0])
          .map(([, items]) => items.sort((a, b) => a.x - b.x).map(item => item.text).join(" ").replace(/\s+/g, " ").trim())
          .filter(Boolean);
        text += "\n" + pageLines.join("\n");
      }
      const detected = [];
      for (const line of text.split(/\n/).map(value => value.replace(/\s+/g, " ").trim()).filter(Boolean)) {
        const code = line.match(/\b[A-Z]{1,5}[- ]?\d{2,4}[A-Z]?\b/);
        const credit = line.match(/\b(\d+(?:\.\d+)?)\s*$/);
        if (!code || !credit) continue;
        const title = line.slice(code.index + code[0].length).replace(/^[\s:.-]+/, "").replace(/\s+\d+(?:\.\d+)?$/, "").trim();
        const amount = Number(credit[1]);
        if (title.length > 2 && amount > 0 && amount <= 10) detected.push({ subject_code: code[0].replace(/\s/g, ""), subject_name: title, credits: amount });
      }
      const unique = detected.filter((row, i, all) => all.findIndex(item => item.subject_name === row.subject_name) === i);
      if (!unique.length) {
        say(`Read ${doc.numPages} pages but found no reliable subject rows. This may be a scanned PDF or a different table layout. Enter subjects manually.`);
        return;
      }
      $("v4SubjectRows").replaceChildren();
      unique.forEach(row => addRow(row.subject_name, row.credits, row.subject_code));
      say(`Detected ${unique.length} possible subjects from ${doc.numPages} pages. Review and correct every row before publishing.`);
    } catch (error) {
      say("PDF scan failed: " + error.message);
    }
  }
  function fillSelect(id, rows, label, value, firstLabel) {
    const select = $(id);
    select.replaceChildren(new Option(firstLabel, ""));
    rows.forEach(row => select.add(new Option(label(row), value(row))));
  }
  async function loadMasterData() {
    const client = sb();
    if (!client) return;
    try {
      const [b, s, c] = await Promise.all([
        client.from("academic_branches").select("id,branch_name,branch_code").eq("is_active", true).order("branch_name"),
        client.from("academic_semesters").select("id,semester_name,semester_code,semester_order").eq("is_active", true).order("semester_order"),
        client.from("academic_colleges").select("id,college_name,college_type,college_code").eq("college_code","JNTUACEP").eq("is_active", true).limit(1)
      ]);
      for (const result of [b, s, c]) if (result.error) throw result.error;
      const allowed = new Set(["CE","EEE","ECE","ME","CSE"]);
      branches = (b.data || []).filter(row => allowed.has(String(row.branch_code).toUpperCase()));
      semesters = s.data || [];
      colleges = c.data || [];
      fillSelect("v4Branch", branches, row => `${row.branch_name} (${row.branch_code})`, row => row.branch_code, "Select branch");
      fillSelect("v4Semester", semesters, row => row.semester_name, row => row.semester_code, "Select semester");
      renderSemesterButtons();
      say("JNTUACEP catalogue loaded. Select a branch, then choose a semester.");
    } catch (error) {
      say("Could not load branch, semester and college lists: " + error.message);
    }
  }
  async function publish() {
    const client = sb();
    if (!client) return say("Supabase is not connected.");
    try {
      const college = colleges.find(row => row.college_code === "JNTUACEP");
      const collegeId = college?.id;
      if (!collegeId) throw new Error("JNTUACEP college record is unavailable.");
      if (!batch.length) throw new Error("Choose a branch and save subjects for at least one semester.");
      const code = $("v4RegCode").value.trim().toUpperCase();
      const year = Number($("v4StartYear").value) || null;
      if (!/^R\d{2,4}$/i.test(code)) throw new Error("Enter a regulation code such as R20 or R23.");
      if (!year) throw new Error("Enter the starting year.");

      const { data: authData, error: authError } = await client.auth.getUser();
      if (authError) throw authError;
      const user = authData?.user;
      if (!user || user.is_anonymous || !(user.app_metadata?.provider === "google" || user.app_metadata?.providers?.includes("google"))) throw new Error("A Google-authenticated account is required to publish. Your contributor identity is attached automatically.");

      const payload=[];
      for(const group of batch){
        const branch=branches.find(row=>row.branch_code===group.branch);
        const semester=semesters.find(row=>row.semester_code===group.semester);
        if(!branch||!semester)throw new Error(`Branch/semester mapping missing for ${group.branch} / ${group.semester}.`);
        group.subjects.forEach(subject=>payload.push({
          branch_id:branch.id,
          semester_id:semester.id,
          subject_code:subject.subject_code || null,
          subject_name:subject.subject_name,
          credits:subject.credits,
          subject_type:inferSubjectType(subject.subject_name)
        }));
      }

      say("Publishing regulation and subjects atomically…");
      const {data:regulationId,error:publishError}=await client.rpc("publish_jntuacep_regulation",{
        p_regulation:{
          college_id:collegeId,
          regulation_code:code,
          regulation_name:code,
          start_year:year,
          submitted_by_label:user.user_metadata?.full_name||user.user_metadata?.name||user.email||"Signed-in student"
        },
        p_subjects:payload
      });
      if(publishError)throw publishError;
      if(!regulationId)throw new Error("Publish did not return a regulation ID.");

      say(`Published ${code} for ${college.college_name}: ${batch.length} branch/semester groups and ${payload.length} subjects. Everyone can now see the shared catalogue.`);
      await window.JSHV4?.reload?.();
      batch = [];
      modal(false);
    } catch (error) {
      say("Publish failed: " + error.message);
    }
  }

  function wire() {
    if (initialized) return;
    initialized = true;
    $("openRegWizard")?.addEventListener("click", () => {
      modal(true);
      $("v4SemesterPicker").hidden=false;
      $("v4Editor").hidden=true;
      batch=[];
      $("v4SubjectRows").replaceChildren();
      loadMasterData();
    });
    $("closeRegWizard")?.addEventListener("click", () => modal(false));
    $("regWizard")?.addEventListener("click", event => { if (event.target === $("regWizard")) modal(false); });
    $("v4AddRow")?.addEventListener("click", () => addRow());
    $("v4Back")?.addEventListener("click", showSemesterPicker);
    $("v4Save")?.addEventListener("click", () => {
      try {
        saveBatch();
        showSemesterPicker();
      } catch (error) {
        say(error.message);
      }
    });
    $("v4Publish")?.addEventListener("click", publish);
    if (sb()) loadMasterData();
  }
  document.addEventListener("DOMContentLoaded", wire, { once: true });
  window.addEventListener("supabase-ready", () => { if (initialized) loadMasterData(); });
})();

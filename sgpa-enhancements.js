/* JNTUA Student Hub enhancements — free, client-side OCR.
Add before </body> in index.html:
<script src="./sgpa-enhancements.js"></script>
*/
(() => {
  const $ = id => document.getElementById(id);
  const gradePoints = {"S":10,"A+":10,"A":9,"B":8,"C":7,"D":6,"E":5,"F":0,"AB":0,"MP":null};
  const table = $("subjects")?.closest("table");
  if (!table) return;

  // Every subject-name field must match the first row's fixed dimensions.
  // Disable the native resize grip; long names scroll vertically inside the box.
  const subjectNameStyle = document.createElement("style");
  subjectNameStyle.id = "jsh-subject-name-fixed-size";
  subjectNameStyle.textContent = `
    #subjects textarea[aria-label="Subject name"] {
      display: block !important;
      box-sizing: border-box !important;
      width: 100% !important;
      height: 48px !important;
      min-height: 48px !important;
      max-height: 48px !important;
      resize: none !important;
      overflow-y: auto !important;
      overflow-x: hidden !important;
      white-space: pre-wrap !important;
      overflow-wrap: anywhere !important;
      line-height: 1.35 !important;
    }
  `;
  document.head.appendChild(subjectNameStyle);
  function lockSubjectNameBoxes(root = document) {
    root.querySelectorAll?.('#subjects textarea[aria-label="Subject name"]').forEach(el => {
      el.rows = 1;
      el.style.setProperty("width", "100%", "important");
      el.style.setProperty("height", "48px", "important");
      el.style.setProperty("min-height", "48px", "important");
      el.style.setProperty("max-height", "48px", "important");
      el.style.setProperty("resize", "none", "important");
      el.style.setProperty("overflow-y", "auto", "important");
      el.style.setProperty("overflow-x", "hidden", "important");
    });
  }
  lockSubjectNameBoxes();
  new MutationObserver(() => lockSubjectNameBoxes()).observe($("subjects"), {childList:true, subtree:true});
  const head = table.querySelector("thead tr");
  if (head) head.innerHTML = "<th>Subject name</th><th>Max credits</th><th>Obtained credits</th><th>Grade</th><th></th>";

  const oldAddSubject = window.addSubject;
  window.addSubject = function(name="", credits="", grade="", obtained="") {
    oldAddSubject(name, credits, grade);
    const row = $("subjects").lastElementChild;
    if (!row) return;
    const cells = row.querySelectorAll("td");
    if (cells.length < 4 || row.dataset.enhanced === "yes") return;
    row.dataset.enhanced = "yes";
    const creditInput = cells[1].querySelector("input");
    const gradeSelect = cells[2].querySelector("select");
    const td = document.createElement("td");
    const obtainedInput = document.createElement("input");
    const rowId = (creditInput.id || "sgpa-subject-" + Date.now()).replace(/-credits$/, "");
    obtainedInput.id = rowId + "-obtained-credits";
    obtainedInput.name = "obtainedCredits[]";
    obtainedInput.type = "number"; obtainedInput.min = "0"; obtainedInput.max = "30";
    obtainedInput.step = ".5"; obtainedInput.placeholder = "Enter credits";
    obtainedInput.setAttribute("aria-label", "Obtained credits");
    const obtainedLabel = document.createElement("label");
    obtainedLabel.htmlFor = obtainedInput.id; obtainedLabel.className = "sr-only";
    obtainedLabel.textContent = "Obtained credits";
    obtainedInput.value = obtained === "" ? "" : obtained;
    obtainedInput.title = "Enter obtained credits manually. Max credits are loaded from the subject catalogue and remain editable.";
    td.append(obtainedLabel, obtainedInput);
    row.insertBefore(td, cells[2]);
    obtainedInput.addEventListener("input", () => {
      obtainedInput.dataset.edited = "yes";
      window.saveSgpaDraft?.();
    });
    // Subject rows are added from the catalogue and by manual entry.
    // Do not call an undefined sync() here; that stopped the loader after row one.
    creditInput.addEventListener("input", () => window.saveSgpaDraft?.());
    gradeSelect.addEventListener("change", () => window.saveSgpaDraft?.());
  };

  // Upgrade rows that the original page created before this add-on loaded.
  const initialRows = [...$("subjects").querySelectorAll("tr")].map(row => {
    return {name:row.querySelector('[aria-label="Subject name"]')?.value||"", credits:row.querySelector('[aria-label="Credits"]')?.value||"", grade:row.querySelector("select")?.value??""};
  });
  $("subjects").innerHTML = "";
  initialRows.forEach(row => window.addSubject(row.name, row.credits, row.grade));

  const oldCollect = window.collectSgpaDraft;
  if (typeof oldCollect === "function") window.collectSgpaDraft = function() {
    const d = oldCollect();
    d.subjects = [...$("subjects").querySelectorAll("tr")].map(row => {
      return {name:row.querySelector('[aria-label="Subject name"]')?.value||"", credits:row.querySelector('[aria-label="Credits"]')?.value||"", obtainedCredits:row.querySelector('[aria-label="Obtained credits"]')?.value||"", grade:row.querySelector("select")?.value??""};
    });
    return d;
  };
  const oldApply = window.applySgpaDraft;
  if (typeof oldApply === "function") window.applySgpaDraft = function(d) {
    if (!d || !Array.isArray(d.subjects)) return oldApply(d);
    const saved = d.subjects;
    oldApply({...d, subjects:saved.map(s=>({name:s.name||"",credits:s.credits??"",grade:s.grade??""}))});
    [...$("subjects").querySelectorAll("tr")].forEach((row,i)=>{
      const input=row.querySelector('[aria-label="Obtained credits"]'), value=saved[i]?.obtainedCredits;
      if(input && value!==undefined && value!==""){input.value=value;input.dataset.edited="yes";}
    });
  };

  const totals=document.createElement("div");
  totals.className="notice"; totals.id="creditTotals"; totals.style.marginTop="10px";
  table.parentElement.insertAdjacentElement("afterend",totals);
  function updateTotals(){
    let max=0,got=0;
    $("subjects").querySelectorAll("tr").forEach(row=>{
      max+=Number(row.querySelector('[aria-label="Credits"]')?.value)||0; got+=Number(row.querySelector('[aria-label="Obtained credits"]')?.value)||0;
    });
    totals.textContent=`Total max credits: ${max.toFixed(2).replace(/\.00$/,"")} · Total obtained credits: ${got.toFixed(2).replace(/\.00$/,"")}`;
  }
  $("subjects").addEventListener("input",updateTotals);
  $("subjects").addEventListener("change",updateTotals);
  new MutationObserver(updateTotals).observe($("subjects"),{childList:true});
  updateTotals();

  const actions=$("addSubject")?.parentElement;
  if(!actions) return;
  const label=document.createElement("label");
  label.className="btn secondary"; label.style.display="inline-flex"; label.style.alignItems="center";
  label.style.cursor="pointer"; label.textContent="📷 Scan marks memo";
  const file=document.createElement("input"); file.id="marksMemoImage"; file.name="marksMemoImage"; file.type="file"; file.accept="image/*"; file.capture="environment"; file.style.display="none";
  label.appendChild(file); actions.insertBefore(label,$("calcSgpa"));
  const status=document.createElement("p"); status.className="sub"; status.setAttribute("aria-live","polite");
  actions.insertAdjacentElement("afterend",status);

  file.addEventListener("change",async()=>{
    const image=file.files?.[0]; if(!image)return;
    if(!window.Tesseract){
      status.textContent="Loading free OCR engine… Internet is needed for the first load.";
      const script=document.createElement("script"); script.src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      script.onload=()=>runOCR(image); script.onerror=()=>status.textContent="OCR engine failed to load. Check internet and try again.";
      document.head.appendChild(script);
    } else runOCR(image);
  });
  async function prepareOCRImage(file){
    const url=URL.createObjectURL(file);
    try{
      const image=new Image();
      await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error("Could not decode the marks memo image."));image.src=url;});
      const scale=Math.min(2.2,2400/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const ctx=canvas.getContext("2d",{willReadFrequently:true});
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      for(let i=0;i<pixels.data.length;i+=4){
        const gray=(pixels.data[i]*.299+pixels.data[i+1]*.587+pixels.data[i+2]*.114);
        const contrast=Math.max(0,Math.min(255,(gray-128)*1.35+128));
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=contrast;
      }
      ctx.putImageData(pixels,0,0);
      return canvas;
    }finally{URL.revokeObjectURL(url);}
  }
  async function runOCR(image){
    status.textContent="Enhancing and reading memo… Keep this page open. OCR can make mistakes.";
    try{
      const prepared=await prepareOCRImage(image);
      const result=await Tesseract.recognize(prepared,"eng",{logger:message=>{if(message.status==="recognizing text")status.textContent="Reading marks memo… "+Math.round((message.progress||0)*100)+"%";}});
      const parsed=[];
      for(const line of result.data.text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){
        // A grade is accepted only as a final column token (optionally followed by marks).
        // This avoids mistaking A/B letters inside subject names for grades.
        const m=line.match(/(?:^|[\s|])((?:A\s*\+)|AB|MP|S|A|B|C|D|E|F)\s*(?:\d{1,3}(?:\.\d+)?)?\s*$/i); if(!m)continue;
        const grade=m[1].replace(/\s+/g,"").toUpperCase();
        const name=line.slice(0,m.index).replace(/^[\W_]*\d{1,3}[\s.)-]+/,"").replace(/[|\s]+$/,"").trim();
        if(name.length>=3 && name.length<=100 && Object.prototype.hasOwnProperty.call(gradePoints,grade))parsed.push({name,grade,points:gradePoints[grade]});
      }
      if(!parsed.length){status.textContent="No likely subject/grade rows found. Try a clear, straight, well-lit memo photo.";return;}
      if(!confirm(`OCR found ${parsed.length} possible rows. Import for review? OCR may be wrong; verify all names, grades and credits.`)){status.textContent="Import cancelled.";return;}
      parsed.forEach(x=>window.addSubject(x.name,"",x.grade,"0"));
      window.saveSgpaDraft?.(); updateTotals();
      status.textContent=`Imported ${parsed.length} possible rows. Verify every row and enter max credits before calculating SGPA.`;
    }catch(e){console.error(e);status.textContent="OCR failed. Try another image or enter the marks manually."}
    finally{file.value=""}
  }
})();

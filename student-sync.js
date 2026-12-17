/* JNTUA Student Hub — Supabase Auth + private student record sync.
   Google OAuth is handled by Supabase Auth. Each account can access only its own row.
*/
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let sb = null, activeUser = null, syncing = false, pendingSync = false, pendingUser = null, saveTimer = null;
  const LOCAL_MODIFIED_KEY = "jsh_local_modified_at";
  const isGoogleUser = user => !!user && !user.is_anonymous && (user.app_metadata?.provider === "google" || user.app_metadata?.providers?.includes("google"));
  const readLocal = key => {
    try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
    catch { return []; }
  };
  const readProfile = () => { try { const value = JSON.parse(localStorage.getItem("jsh_student_profile") || "{}"); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; } catch { return {}; } };
  const setStatus = message => { const el = $("googleStatus"); if (el) el.textContent = message; };
  const setHeaderAuth = signedIn => { const button=$("headerAuthButton"); if(button){button.textContent=signedIn?"Log out":"Log in";button.setAttribute("aria-label",signedIn?"Log out of your Google account":"Log in with Google");} };
  const setSignedOutUI = () => {
    setHeaderAuth(false);
    if ($("googleCardTitle")) $("googleCardTitle").textContent = "Sign in with Google";
    if ($("googleIntro")) $("googleIntro").textContent = "Sign in securely with your Google account to access your JNTUA Student Hub. Your academic records will sync automatically.";
    if ($("googleProfile")) $("googleProfile").style.display = "none";
    if ($("googlePhoto")) $("googlePhoto").style.display = "none";
    if ($("googlePrivacy")) $("googlePrivacy").style.display = "block";
    if ($("googleConnect")) { $("googleConnect").style.display = "inline-flex"; $("googleConnect").disabled = false; }
    if ($("googleSignOut")) $("googleSignOut").style.display = "none";
    if ($("brandAvatar")) { $("brandAvatar").textContent = "J"; $("brandAvatar").style.padding = ""; $("brandAvatar").style.overflow = ""; }
    if ($("profileButton")) $("profileButton").innerHTML = '<span aria-hidden="true">👤</span>';
  };
  const setSignedInUI = user => {
    setHeaderAuth(true);
    const meta = user.user_metadata || {};
    const name = meta.full_name || meta.name || user.email?.split("@")[0] || "Student";
    const first = name.trim().split(/\s+/)[0] || "Student";
    if ($("googleCardTitle")) $("googleCardTitle").textContent = "Signed in with Google";
    if ($("googleName")) $("googleName").textContent = name;
    if ($("googleEmail")) $("googleEmail").textContent = user.email || "";
    if ($("googleProfile")) $("googleProfile").style.display = "flex";
    const photo = meta.avatar_url || meta.picture;
    if (photo && $("googlePhoto")) { $("googlePhoto").src = photo; $("googlePhoto").style.display = "block"; }
    if ($("googleIntro")) $("googleIntro").textContent = "Your SGPA, CGPA history and backlog records sync automatically to your private account.";
    if ($("googlePrivacy")) $("googlePrivacy").style.display = "none";
    if ($("googleConnect")) $("googleConnect").style.display = "none";
    if ($("googleSignOut")) $("googleSignOut").style.display = "inline-flex";
    if ($("homeGreetingName")) $("homeGreetingName").textContent = first;
    if ($("studentFullName") && !$("studentFullName").value.trim()) $("studentFullName").value = name;
    if ($("heroFirstName")) $("heroFirstName").textContent = first + "'s semester.";
    if ($("brandAvatar")) $("brandAvatar").textContent = "J";
    if ($("profileButton")) $("profileButton").innerHTML = photo ? '<img src="' + photo.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">': '<span aria-hidden="true">👤</span>';
  };
  const mergeById = (remote, local, kind) => {
    const map = new Map();
    for (const item of [...(remote || []), ...(local || [])]) {
      const key = item?.id != null ? String(item.id) :
        kind === "semester" ? [item?.regulation,item?.semester,item?.branch,item?.label].join("|") :
        [item?.name,item?.semester].join("|");
      map.set(key, item);
    }
    return [...map.values()];
  };
  async function saveRemote(showMessage = false) {
    if (!sb || !isGoogleUser(activeUser)) return;
    if (syncing) { pendingSync = true; return; }
    syncing = true;
    const userId = activeUser.id;
    try {
      const payload = {
        user_id: userId,
        semesters: readLocal("jsh_semesters"),
        backlogs: readLocal("jsh_backlogs"),
        history: readLocal("jsh_history"),
        sgpa_draft: (() => { try { return JSON.parse(localStorage.getItem("jsh_sgpa_draft") || "{}"); } catch { return {}; } })(),
        student_profile: readProfile(),
        updated_at: new Date().toISOString()
      };
      const { error } = await sb.from("student_academic_records").upsert(payload, { onConflict: "user_id" });
      if (error) throw error;
      if (showMessage) setStatus("Signed in · academic records synced successfully.");
    } catch (error) {
      console.error("Student data sync failed:", error);
      setStatus("Signed in, but cloud save failed. " + error.message);
    } finally {
      syncing = false;
      if (pendingUser) {
        const nextUser = pendingUser; pendingUser = null;
        loadAndSync(nextUser);
      } else if (pendingSync && activeUser?.id === userId) {
        pendingSync = false;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => saveRemote(true), 0);
      }
    }
  }
  async function loadAndSync(user) {
    if (!sb || !isGoogleUser(user)) return;
    if (syncing) {
      if (activeUser?.id !== user.id) { pendingUser = user; activeUser = user; }
      else pendingSync = true;
      return;
    }
    syncing = true;
    activeUser = user;
    try {
      const previousOwner = localStorage.getItem("jsh_owner_uid");
      const sameAccount = !previousOwner || previousOwner === user.id;
      const modifiedBeforeFetch = sameAccount ? localStorage.getItem(LOCAL_MODIFIED_KEY) : null;
      let localSemesters = sameAccount ? readLocal("jsh_semesters") : [];
      let localBacklogs = sameAccount ? readLocal("jsh_backlogs") : [];
      const { data, error } = await sb.from("student_academic_records")
        .select("semesters,backlogs,history,sgpa_draft,student_profile,updated_at").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      // A sign-out or account switch may happen while the fetch is in flight.
      // Never restore the previous account's data into the newly signed-out session.
      if (activeUser?.id !== user.id) return;
      // Re-read local values after the request. A local edit during restore wins,
      // including deletions; blindly merging arrays would resurrect deleted rows.
      localSemesters = sameAccount ? readLocal("jsh_semesters") : [];
      localBacklogs = sameAccount ? readLocal("jsh_backlogs") : [];
      const localHistory = sameAccount ? readLocal("jsh_history") : [];
      const localDraft = sameAccount ? (() => { try { return JSON.parse(localStorage.getItem("jsh_sgpa_draft") || "{}"); } catch { return {}; } })() : {};
      const localProfile = sameAccount ? readProfile() : {};
      const modifiedAfterFetch = sameAccount ? localStorage.getItem(LOCAL_MODIFIED_KEY) : null;
      const changedDuringFetch = sameAccount && modifiedAfterFetch !== modifiedBeforeFetch;
      const localIsNewer = sameAccount && modifiedAfterFetch &&
        (!data?.updated_at || Date.parse(modifiedAfterFetch) > Date.parse(data.updated_at));
      const localWins = sameAccount && (!data || changedDuringFetch || localIsNewer);
      const mergedSemesters = localWins ? localSemesters :
        modifiedAfterFetch ? (data?.semesters || []) : mergeById(data?.semesters || [], localSemesters, "semester");
      const mergedBacklogs = localWins ? localBacklogs :
        modifiedAfterFetch ? (data?.backlogs || []) : mergeById(data?.backlogs || [], localBacklogs, "backlog");
      const mergedHistory = localWins ? localHistory :
        modifiedAfterFetch ? (data?.history || []) : mergeById(data?.history || [], localHistory, "history");
      const restoredDraft = localWins ? localDraft :
        (data?.sgpa_draft && Object.keys(data.sgpa_draft).length ? data.sgpa_draft : localDraft);
      const restoredProfile = {...(localWins ? localProfile : (data?.student_profile && Object.keys(data.student_profile).length ? data.student_profile : localProfile))};
      if (!restoredProfile.fullName) restoredProfile.fullName = user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0] || "";
      if (changedDuringFetch) pendingSync = true;
      localStorage.setItem("jsh_semesters", JSON.stringify(mergedSemesters));
      localStorage.setItem("jsh_backlogs", JSON.stringify(mergedBacklogs));
      localStorage.setItem("jsh_history", JSON.stringify(mergedHistory));
      localStorage.setItem("jsh_sgpa_draft", JSON.stringify(restoredDraft));
      localStorage.setItem("jsh_student_profile", JSON.stringify(restoredProfile));
      window.dispatchEvent(new CustomEvent("jsh-profile-restored", { detail: restoredProfile }));
      localStorage.setItem("jsh_owner_uid", user.id);
      // Keep the existing calculator/history UI in sync with the restored cloud records.
      if (typeof semesters !== "undefined") semesters = mergedSemesters;
      if (typeof backlogs !== "undefined") backlogs = mergedBacklogs;
      if (typeof attempts !== "undefined") attempts = mergedHistory;
      if (typeof restoreSgpaDraft === "function") restoreSgpaDraft();
      if (typeof update === "function") update();
      const { error: saveError } = await sb.from("student_academic_records").upsert({
        user_id: user.id, semesters: mergedSemesters, backlogs: mergedBacklogs,
        history: mergedHistory, sgpa_draft: restoredDraft, student_profile: restoredProfile,
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });
      if (saveError) throw saveError;
      setStatus("Signed in · academic records synced successfully.");
    } catch (error) {
      console.error("Could not load student records:", error);
      setStatus("Signed in, but database sync needs attention: " + error.message);
    } finally {
      syncing = false;
      if (pendingUser) {
        const nextUser = pendingUser; pendingUser = null;
        loadAndSync(nextUser);
      } else if (pendingSync && activeUser?.id === user.id) {
        pendingSync = false;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => saveRemote(true), 0);
      }
    }
  }
  async function signIn() {
    const button = $("googleConnect");
    if (!sb) { setStatus("Sign-in is still initializing. Please wait a moment and try again."); return; }
    if (button) button.disabled = true;
    setStatus("Connecting to Google sign-in…");
    try {
      const redirectTo = window.location.origin + window.location.pathname;
      const { error } = await sb.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo, queryParams: { prompt: "select_account" } }
      });
      if (error) throw error;
      // OAuth normally navigates away. If it does not, restore the button for retry.
      window.setTimeout(() => { if (button && document.visibilityState === "visible") button.disabled = false; }, 12000);
    } catch (error) {
      console.error("Google sign-in failed:", error);
      if (button) button.disabled = false;
      setStatus("Google sign-in failed: " + (error?.message || "Please check your connection and try again."));
    }
  }
  async function signOut() {
    if (!sb) return;
    const { error } = await sb.auth.signOut();
    if (error) { setStatus("Sign-out failed: " + error.message); return; }
    activeUser = null;
    clearTimeout(saveTimer);
    clearPrivateLocalData();
    setSignedOutUI();
    setStatus("Signed out. Your account data is stored privately in the cloud and hidden on this device.");
  }
  function clearPrivateLocalData() {
    ["jsh_semesters","jsh_backlogs","jsh_history","jsh_sgpa_draft","jsh_student_profile","jsh_local_modified_at","jsh_owner_uid"].forEach(key => localStorage.removeItem(key));
    if (typeof semesters !== "undefined") semesters = [];
    if (typeof backlogs !== "undefined") backlogs = [];
    if (typeof attempts !== "undefined") attempts = [];
    if (typeof restoreSgpaDraft === "function") restoreSgpaDraft();
    if (typeof update === "function") update();
    if ($("subjects")) $("subjects").replaceChildren();
    ["sgpaResult","cgpaResult"].forEach(id => { if ($(id)) $(id).style.display = "none"; });
    ["sgpaValue","cgpaValue"].forEach(id => { if ($(id)) $(id).textContent = "0.00"; });
    ["sgpaDetails","cgpaDetails"].forEach(id => { if ($(id)) $(id).textContent = ""; });
    if ($("cgpaRows")) $("cgpaRows").replaceChildren();
    window.dispatchEvent(new CustomEvent("jsh-profile-restored", { detail: {} }));
  }
  function scheduleSave() {
    if (!activeUser) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveRemote(true), 250);
  }
  window.addEventListener("jsh-sgpa-calculated", () => {
    if (!activeUser) return;
    clearTimeout(saveTimer);
    saveRemote(true);
  });
  // Bind login controls immediately, before the asynchronously loaded Supabase SDK is ready.
  // This ensures a tap always gives feedback instead of appearing unresponsive.
  $("googleConnect")?.addEventListener("click", signIn);
  $("headerAuthButton")?.addEventListener("click", () => activeUser ? signOut() : signIn());

  function initialize(client) {
    if (sb) return;
    sb = client;
    if ($("googleSignOut")) $("googleSignOut").addEventListener("click", signOut);
    window.addEventListener("jsh-data-changed", scheduleSave);
    window.addEventListener("online", () => { if (activeUser) saveRemote(true); });
    sb.auth.onAuthStateChange((event, session) => {
      // Defer database work out of the auth callback to avoid holding the auth lock.
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("jsh-auth-changed", { detail: { user: session?.user || null } }));
        if (session?.user && isGoogleUser(session.user)) {
          setSignedInUI(session.user);
          if (activeUser?.id !== session.user.id) loadAndSync(session.user);
        } else if (session?.user) {
          activeUser = null;
          setSignedOutUI();
          setStatus("Google sign-in is required. Anonymous or non-Google sessions cannot access student records.");
        } else if (event === "SIGNED_OUT") {
          activeUser = null;
          clearTimeout(saveTimer);
          clearPrivateLocalData();
          setSignedOutUI();
          setStatus("Signed out. Your account data is stored privately in the cloud and hidden on this device.");
        }
      }, 0);
    });
    sb.auth.getSession().then(({ data, error }) => {
      if (error) { setStatus("Could not check sign-in status: " + error.message); return; }
      if (data.session?.user && isGoogleUser(data.session.user)) {
        setSignedInUI(data.session.user);
        loadAndSync(data.session.user);
      } else if (data.session?.user) {
        setSignedOutUI();
        setStatus("Google sign-in is required. Anonymous or non-Google sessions cannot access student records.");
      } else {
        setSignedOutUI();
        setStatus("Not signed in. Calculations remain available on this device.");
      }
    });
  }
  if (window.supabaseClient) initialize(window.supabaseClient);
  else {
    setStatus("Connecting securely…");
    window.addEventListener("supabase-ready", () => {
      if (window.supabaseClient) initialize(window.supabaseClient);
    }, { once: true });
    window.addEventListener("supabase-error", () => {
      setStatus("Sign-in service could not load. Check your internet connection, then refresh.");
      setHeaderAuth(false);
    }, { once: true });
  }
})();

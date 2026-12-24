import { create } from "zustand";
import { emailClient, supabase } from "./db";
import { cleanProfile, profileData, useProfile } from "./stores/useProfile";
import { useRally } from "./stores/useRally";
import { makePlayerCode, mergeSaves, readPlayerCode, type Save } from "./game/save";

/**
 * The profile, saved online under a secret player code. The device keeps its own copy, so the game
 * works offline and catches up later.
 */
const KEY = "dreamNexusRallyCloud";
interface Link {
  code: string; // "" = none yet
  rev: number; // online version this device last saw (0 = never saved)
  dirty: boolean; // changes here that aren't online yet
  off: boolean; // the player deleted the online profile
  email: string; // connected on this device, only to show it
}
export const useCloud = create<Link & { state: "idle" | "busy" | "saved" | "error" }>(() => {
  let link: Partial<Link> = {};
  try {
    link = JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    /* ignore */
  }
  return { code: readPlayerCode(String(link.code ?? "")) ?? "", rev: Number(link.rev) || 0, dirty: !!link.dirty, off: !!link.off, email: typeof link.email === "string" ? link.email : "", state: "idle" };
});
const setLink = (p: Partial<Link>) => {
  useCloud.setState(p);
  const { code, rev, dirty, off, email } = useCloud.getState();
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, rev, dirty, off, email }));
  } catch {
    /* ignore */
  }
};

const snapshot = (): Save => {
  const { playerName, highScore } = useRally.getState();
  return { name: playerName, highScore, profile: profileData(useProfile.getState()) };
};
const clean = (d: any): Save => ({
  name: typeof d?.name === "string" ? d.name.trim().slice(0, 20) : "",
  highScore: Number(d?.highScore) || 0,
  profile: cleanProfile(d?.profile),
});

let last = ""; // the save as it was last seen, to notice real changes
const apply = (s: Save) => {
  useProfile.getState().restore(s.profile);
  useRally.getState().restoreSave(s.name, s.highScore);
  last = JSON.stringify(snapshot());
};

async function rpc(fn: string, args: object): Promise<{ rev: number; data?: unknown } | null> {
  const { data, error } = await supabase!.rpc(fn, args);
  if (error) throw error;
  return data;
}

let timer: ReturnType<typeof setTimeout> | undefined;
const later = (ms: number) => {
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), ms);
};

let running = false;
/** One conversation with the database at a time, so a save never lands on the wrong code. */
async function alone<T>(job: () => Promise<T>): Promise<T> {
  while (running) await new Promise((r) => setTimeout(r, 100));
  running = true;
  try {
    return await job();
  } finally {
    running = false;
  }
}

export async function sync() {
  if (!supabase || running || useCloud.getState().off || !useRally.getState().playerName) return;
  running = true;
  useCloud.setState({ state: "busy" });
  try {
    if (!useCloud.getState().code) setLink({ code: makePlayerCode(), rev: 0, dirty: true });
    const { code } = useCloud.getState();
    if (!useCloud.getState().dirty) {
      const row = await rpc("load_profile", { p_code: code });
      if (!row) setLink({ code: "", rev: 0, off: true, email: "" }); // deleted on another device
      // a change made while loading wins its turn below, through the version check
      else if (row.rev !== useCloud.getState().rev && !useCloud.getState().dirty) {
        apply(clean(row.data));
        setLink({ rev: row.rev });
      }
    }
    for (let i = 0; i < 3 && useCloud.getState().dirty; i++) {
      const sent = snapshot();
      const row = await rpc("save_profile", { p_code: code, p_rev: useCloud.getState().rev, p_data: sent });
      if (!row) setLink({ code: "", rev: 0, dirty: false, off: true, email: "" });
      else if (row.data === undefined) setLink({ rev: row.rev, dirty: JSON.stringify(snapshot()) !== JSON.stringify(sent) });
      else {
        apply(mergeSaves(snapshot(), clean(row.data)));
        setLink({ rev: row.rev });
      }
    }
    useCloud.setState({ state: useCloud.getState().dirty ? "error" : "saved" });
  } catch (err) {
    console.warn("Profile not saved online yet:", err);
    useCloud.setState({ state: "error" });
  }
  running = false;
  if (useCloud.getState().dirty) later(30000);
}

/** Continue with the profile behind a code; what this device already had is added to it. */
export async function loadWithCode(text: string): Promise<"ok" | "bad" | "missing" | "error"> {
  const code = readPlayerCode(text);
  if (!code) return "bad";
  if (!supabase) return "error";
  try {
    const row = await alone(() => rpc("load_profile", { p_code: code }));
    if (!row) return "missing";
    apply(mergeSaves(clean(row.data), snapshot()));
    setLink({ code, rev: row.rev, dirty: true, off: false, ...(code !== useCloud.getState().code && { email: "" }) });
    later(0);
    return "ok";
  } catch {
    return "error";
  }
}

let mail: ReturnType<typeof emailClient> | undefined;

/** Sends a sign-in code to this address. */
export async function sendEmailCode(email: string): Promise<"ok" | "email" | "wait" | "error"> {
  if (!supabase) return "error";
  mail ??= emailClient();
  const { error } = await mail.auth.signInWithOtp({ email });
  if (!error) return "ok";
  console.warn("Email code not sent:", error);
  return error.status === 429 ? "wait" : error.code === "email_address_invalid" || error.code === "validation_failed" ? "email" : "error";
}

/** The code from the email. "found": that email's profile is now here. "new": this profile now belongs to that email. */
export async function checkEmailCode(email: string, token: string): Promise<"found" | "new" | "code" | "wait" | "error"> {
  if (!mail) return "error";
  try {
    // still signed in when only the second half failed: an emailed code works once
    if ((await mail.auth.getSession()).data.session?.user.email !== email.toLowerCase()) {
      const { error } = await mail.auth.verifyOtp({ email, token, type: "email" });
      if (error) return error.status === 429 ? "wait" : error.code === "otp_expired" || error.status === 403 ? "code" : "error";
    }
    const theirs = await alone(async () => {
      const { code, rev } = useCloud.getState();
      const mine = code || makePlayerCode();
      const { data, error } = await mail!.rpc("email_profile", { p_code: mine });
      if (error) throw error;
      if (data === mine) setLink({ code: mine, rev, dirty: true, off: false, email });
      return data === mine ? "" : String(data);
    });
    if (theirs) {
      if ((await loadWithCode(theirs)) !== "ok") return "error";
      setLink({ email });
    } else later(0);
    void mail.auth.signOut({ scope: "local" }).catch(() => {});
    mail = undefined;
    return theirs ? "found" : "new";
  } catch (err) {
    console.warn("Email not connected:", err);
    return "error";
  }
}

/** Removes the online copy. The device keeps playing with its own. */
export async function deleteOnline() {
  try {
    await alone(async () => {
      await rpc("delete_profile", { p_code: useCloud.getState().code });
      setLink({ code: "", rev: 0, dirty: false, off: true, email: "" });
    });
    useCloud.setState({ state: "idle" });
    return true;
  } catch {
    return false;
  }
}
export function saveOnlineAgain() {
  setLink({ off: false, dirty: true });
  void sync();
}

export function startCloud() {
  if (!supabase) return;
  useRally.getState().loadPlayerName();
  useRally.getState().loadHighScore();
  last = JSON.stringify(snapshot());
  const changed = () => {
    const now = JSON.stringify(snapshot());
    if (now === last) return;
    last = now;
    if (useCloud.getState().off) return;
    setLink({ dirty: true });
    later(1500);
  };
  useProfile.subscribe(changed);
  useRally.subscribe((s) => s.playerName, changed);
  useRally.subscribe((s) => s.highScore, changed);
  window.addEventListener("online", () => later(500));
  void sync();
}

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight,
  CircleHelp, Home, LogOut, Mic, Plus, Search, Settings, Users, Wallet, X,
} from "lucide-react";
import { clearDemoStore, loadLedger, recordTransaction, saveCustomer, updateShopName } from "./lib/data";
import { supabase, supabaseConfigured } from "./lib/supabase";
import { findCustomer, parseVoiceCommand } from "./lib/voice-parser";
import type { Customer, LedgerTransaction, TransactionType } from "./types";

type Screen = "home" | "customers" | "speak" | "ledger" | "settings";
type Mode = "loading" | "auth" | "user" | "demo";
type Draft = { customerId: string; customerName: string; type: TransactionType; amount: string; note: string };
type SpeechResult = { transcript: string };
type SpeechEvent = { results: ArrayLike<ArrayLike<SpeechResult>> };
type SpeechRecognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognizer;
  webkitSpeechRecognition?: new () => SpeechRecognizer;
};

const money = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const messageOf = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Please try again.";
const navItems: { id: Screen; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "customers", label: "Customers", icon: Users },
  { id: "speak", label: "Speak", icon: Mic },
  { id: "ledger", label: "Ledger", icon: BookOpen },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function App() {
  const [mode, setMode] = useState<Mode>("loading");
  const [session, setSession] = useState<Session | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [authSignup, setAuthSignup] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [shopName, setShopName] = useState("Meri Dukaan");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shopInput, setShopInput] = useState("");
  const [search, setSearch] = useState("");
  const [ledgerFilter, setLedgerFilter] = useState<"all" | TransactionType>("all");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerDialog, setCustomerDialog] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [commandText, setCommandText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [listening, setListening] = useState(false);
  const [micMessage, setMicMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const recognizer = useRef<SpeechRecognizer | null>(null);
  const spokenText = useRef("");
  const speechError = useRef(false);

  useEffect(() => {
    if (!supabase) {
      setMode("auth");
      return;
    }
    let active = true;
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setMode(data.session ? "user" : "auth");
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setMode(nextSession ? "user" : "auth");
      setError("");
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (mode !== "user" && mode !== "demo") return;
    let active = true;
    setLoadingData(true);
    setError("");
    void loadLedger(mode === "demo")
      .then(({ customers: nextCustomers, transactions: nextTransactions }) => {
        if (!active) return;
        setCustomers(nextCustomers);
        setTransactions(nextTransactions);
      })
      .catch((cause: unknown) => active && setError(messageOf(cause)))
      .finally(() => active && setLoadingData(false));
    if (mode === "user" && supabase) {
      void supabase.from("profiles").select("shop_name").single().then(({ data }) => {
        if (active && data?.shop_name) {
          setShopName(data.shop_name);
          setShopInput(data.shop_name);
        }
      });
    } else {
      setShopName("Demo Dukaan");
      setShopInput("Demo Dukaan");
    }
    return () => { active = false; };
  }, [mode]);

  const reload = async () => {
    const result = await loadLedger(mode === "demo");
    setCustomers(result.customers);
    setTransactions(result.transactions);
  };

  const openCustomerDialog = (customer?: Customer) => {
    setEditingCustomer(customer ?? null);
    setCustomerName(customer?.name ?? "");
    setCustomerPhone(customer?.phone ?? "");
    setCustomerDialog(true);
    setError("");
  };

  const submitCustomer = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await saveCustomer(mode === "demo", { id: editingCustomer?.id, name: customerName, phone: customerPhone });
      await reload();
      setCustomerDialog(false);
      setSelectedCustomer(null);
      setNotice(editingCustomer ? "Customer updated." : "Customer added.");
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setSaving(false);
    }
  };

  const beginTransaction = (type: TransactionType, customer?: Customer) => {
    setDraft({
      customerId: customer?.id ?? "",
      customerName: customer?.name ?? "",
      type,
      amount: "",
      note: "",
    });
    setError("");
  };

  const saveDraft = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    const amount = Number(draft.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      let customerId = draft.customerId;
      if (!customerId) {
        if (!draft.customerName.trim()) throw new Error("Choose a customer or enter a name.");
        await saveCustomer(mode === "demo", { name: draft.customerName, phone: "" });
        const afterCreate = await loadLedger(mode === "demo");
        const found = afterCreate.customers.find((item) => item.name.toLocaleLowerCase() === draft.customerName.trim().toLocaleLowerCase());
        if (!found) throw new Error("Could not find the new customer. Please try again.");
        customerId = found.id;
      }
      await recordTransaction(mode === "demo", {
        customerId,
        type: draft.type,
        amount,
        note: draft.note || commandText,
      });
      await reload();
      setDraft(null);
      setCommandText("");
      setInterimText("");
      setSelectedCustomer(null);
      setNotice(draft.type === "credit" ? "Udhaar saved." : "Payment saved.");
      setScreen("home");
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setSaving(false);
    }
  };

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) {
      setError("Sign in and cloud storage need your Supabase project settings. Demo Sign-in works without them.");
      return;
    }
    setAuthBusy(true);
    setError("");
    setNotice("");
    try {
      if (authSignup) {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { shop_name: shopInput.trim() || "Meri Dukaan" } },
        });
        if (authError) throw authError;
        if (!data.session) setNotice("Check your email to confirm your account, then sign in.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
      }
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setAuthBusy(false);
    }
  };

  const logout = async () => {
    if (mode === "demo") {
      setMode("auth");
      setScreen("home");
      setSelectedCustomer(null);
      setNotice("");
      return;
    }
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setMode("auth");
    setScreen("home");
  };

  const startListening = () => {
    const Speech = (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
    if (!Speech) {
      setMicMessage("Is browser mein voice pehchaan available nahi hai. Neeche type karke command dein.");
      return;
    }
    setError("");
    setMicMessage("Suniye… command bolkar mic band karein.");
    setInterimText("");
    spokenText.current = "";
    speechError.current = false;
    const instance = new Speech();
    instance.lang = "hi-IN";
    instance.interimResults = true;
    instance.continuous = false;
    instance.onresult = (event) => {
      let finalText = "";
      let liveText = "";
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result?.[0]) continue;
        if (i === event.results.length - 1) liveText += result[0].transcript;
        else finalText += result[0].transcript;
      }
      spokenText.current = `${finalText} ${liveText}`.trim();
      setInterimText(spokenText.current);
    };
    instance.onerror = (event) => {
      speechError.current = true;
      const hints: Record<string, string> = {
        "not-allowed": "Microphone permission blocked hai. Browser settings mein mic allow karein.",
        "no-speech": "Awaaz nahi mili. Mic ke paas bolkar dobara try karein.",
        network: "Browser ki speech service connect nahi hui. Internet check karein ya neeche type karein.",
        "audio-capture": "Microphone nahi mila. Device ka mic check karein.",
      };
      setMicMessage(hints[event.error] ?? `Mic error: ${event.error}. Aap command type kar sakte hain.`);
    };
    instance.onend = () => {
      setListening(false);
      const heard = spokenText.current.trim();
      if (heard) {
        setCommandText(heard);
        parseCommand(heard);
      } else if (!speechError.current) {
        setMicMessage("Kuch suna nahi. Dobara boliye ya command type karein.");
      }
    };
    recognizer.current = instance;
    setListening(true);
    try {
      instance.start();
    } catch {
      setListening(false);
      setMicMessage("Mic start nahi hua. Dobara try karein ya command type karein.");
    }
  };

  const stopListening = () => recognizer.current?.stop();

  const parseCommand = (text: string) => {
    const parsed = parseVoiceCommand(text);
    if (!parsed) {
      setError("Command samajh nahi aayi. Jaise: “Ramesh ko 200 rupaye udhaar diya”.");
      return;
    }
    const match = findCustomer(parsed.name, customers);
    setDraft({
      customerId: match?.id ?? "",
      customerName: match?.name ?? parsed.name,
      type: parsed.type,
      amount: String(parsed.amount),
      note: text,
    });
    setError("");
    setMicMessage("");
  };

  const todayKey = new Date().toDateString();
  const outstanding = customers.reduce((sum, customer) => sum + Math.max(customer.balance, 0), 0);
  const collections = transactions
    .filter((transaction) => transaction.type === "payment" && new Date(transaction.created_at).toDateString() === todayKey)
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const filteredCustomers = useMemo(() => customers.filter((customer) =>
    `${customer.name} ${customer.phone}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  ), [customers, search]);
  const filteredTransactions = useMemo(() => transactions.filter((transaction) =>
    ledgerFilter === "all" || transaction.type === ledgerFilter,
  ), [transactions, ledgerFilter]);

  if (mode === "loading") {
    return <main className="grid min-h-screen place-items-center text-primary"><span className="loader" /> Loading Dukaan Saathi…</main>;
  }

  if (mode === "auth") {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <div className="brand-mark"><Mic size={30} /></div>
          <p className="eyebrow">KIRANA KA DIGITAL KHATA</p>
          <h1>Dukaan Saathi</h1>
          <p className="muted">Bolkar likhiye udhaar ka hisaab</p>
          <button className="button button-primary demo-button" onClick={() => { setMode("demo"); setNotice("Demo mode — entries are saved only in this browser."); }}>
            <ArrowRight size={18} /> Demo Sign-in <span>Bina login ke dekhein</span>
          </button>
          <div className="divider"><span>ya apne account se</span></div>
          <form onSubmit={submitAuth} className="stack">
            {authSignup && <label>Dukaan ka naam<input value={shopInput} onChange={(event) => setShopInput(event.target.value)} placeholder="Meri Dukaan" /></label>}
            <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="aap@example.com" /></label>
            <label>Password<input type="password" autoComplete={authSignup ? "new-password" : "current-password"} minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Kam se kam 6 characters" /></label>
            <button className="button button-primary" disabled={authBusy || !supabaseConfigured}>
              {authBusy ? "Please wait…" : authSignup ? "Naya account banayein" : "Login"}
            </button>
          </form>
          {!supabaseConfigured && <p className="hint">Cloud account sign-in is unavailable until Supabase is configured. Demo Sign-in is ready.</p>}
          <button className="text-button" onClick={() => { setAuthSignup(!authSignup); setError(""); setNotice(""); }}>
            {authSignup ? "Pehle se account hai? Login" : "Naya account banayein"}
          </button>
          <Feedback error={error} notice={notice} />
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="top-brand">
          <div className="small-mark"><Mic size={18} /></div>
          <div><strong>Dukaan Saathi</strong><small>{mode === "demo" ? "Demo Dukaan" : shopName}</small></div>
        </div>
        <button className="icon-button" aria-label="Settings" onClick={() => setScreen("settings")}><Settings size={20} /></button>
      </header>
      {mode === "demo" && <div className="demo-banner"><CircleHelp size={15} /> Demo data stays in this browser only.</div>}
      <main className="main-content">
        <Feedback error={error} notice={notice} onDismiss={() => { setError(""); setNotice(""); }} />
        {loadingData ? <div className="loading-inline"><span className="loader" /> Hisab load ho raha hai…</div> : null}
        {screen === "home" && (
          <>
            <div className="welcome-row">
              <div><p className="eyebrow">AAJ KA HISAB</p><h1>Namaste{session?.user?.user_metadata?.shop_name ? `, ${String(session.user.user_metadata.shop_name)}` : ""} 🙏</h1><p className="muted">Aapki dukaan ka ek nazar mein hisaab</p></div>
              <span className="date-pill">{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date())}</span>
            </div>
            <div className="metric-grid">
              <MetricCard label="Total udhaar baaki" value={money(outstanding)} icon={<Wallet />} tone="green" />
              <MetricCard label="Aaj ki vasooli" value={money(collections)} icon={<ArrowDownLeft />} tone="cream" />
            </div>
            <button className="speak-cta" onClick={() => setScreen("speak")}><span className="cta-mic"><Mic /></span><span><strong>Bolkar entry karein</strong><small>“Ramesh ko 200 rupaye udhaar diya”</small></span><ChevronRight className="cta-arrow" /></button>
            <SectionHeading title="Recent transactions" action="Sab dekhein" onAction={() => setScreen("ledger")} />
            {transactions.length ? <TransactionList transactions={transactions.slice(0, 5)} /> : <EmptyState title="Abhi koi entry nahi" detail="Udhaar ya payment bolkar ya customer se add karein." />}
          </>
        )}

        {screen === "customers" && (
          <>
            {selectedCustomer ? (
              <>
                <button className="back-button" onClick={() => setSelectedCustomer(null)}><ArrowLeft size={17} /> Customers</button>
                <div className="customer-detail-head">
                  <Avatar name={selectedCustomer.name} large />
                  <div className="grow"><h1>{selectedCustomer.name}</h1><p className="muted">{selectedCustomer.phone || "Phone number nahi diya"}</p></div>
                  <button className="icon-button" onClick={() => openCustomerDialog(selectedCustomer)} aria-label="Edit customer">✎</button>
                </div>
                <div className="balance-card"><span>Baaki balance</span><strong className={selectedCustomer.balance < 0 ? "negative" : ""}>{money(selectedCustomer.balance)}</strong></div>
                <div className="action-row">
                  <button className="button button-primary" onClick={() => beginTransaction("credit", selectedCustomer)}><Plus size={17} /> Udhaar diya</button>
                  <button className="button button-light" onClick={() => beginTransaction("payment", selectedCustomer)}><ArrowDownLeft size={17} /> Paise mile</button>
                </div>
                <SectionHeading title="Transaction history" />
                <TransactionList transactions={transactions.filter((transaction) => transaction.customer_id === selectedCustomer.id)} />
              </>
            ) : (
              <>
                <div className="page-title-row"><div><p className="eyebrow">GRAHAK</p><h1>Customers</h1></div><button className="button button-primary compact" onClick={() => openCustomerDialog()}><Plus size={17} /> Add</button></div>
                <div className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Naam ya phone se search karein" /></div>
                <p className="list-count">{filteredCustomers.length} customers</p>
                <div className="customer-list">
                  {filteredCustomers.map((customer) => (
                    <button className="customer-row" key={customer.id} onClick={() => setSelectedCustomer(customer)}>
                      <Avatar name={customer.name} />
                      <span className="grow customer-title"><strong>{customer.name}</strong><small>{customer.phone || "Khata dekhne ke liye tap karein"}</small></span>
                      <span className="balance-text">{money(customer.balance)}<small>baaki</small></span><ChevronRight size={17} className="muted-icon" />
                    </button>
                  ))}
                  {!filteredCustomers.length && <EmptyState title="Customer nahi mila" detail="Naya customer add karke shuru karein." action={<button className="text-button" onClick={() => openCustomerDialog()}>+ Customer add karein</button>} />}
                </div>
              </>
            )}
          </>
        )}

        {screen === "speak" && (
          <section className="speak-page">
            <p className="eyebrow">BOLIYE, HISAB HO JAYEGA</p>
            <h1>Speak your entry</h1>
            <p className="muted">Hindi ya Hinglish mein boliye. Save karne se pehle details confirm kar sakte hain.</p>
            <button className={`mic-button ${listening ? "is-listening" : ""}`} onClick={listening ? stopListening : startListening} aria-label={listening ? "Stop recording" : "Start recording"}>
              {listening ? <span className="recording-dot" /> : <Mic size={34} />}
            </button>
            <p className="mic-label">{listening ? "Sun raha hoon… rokne ke liye tap karein" : "Bolne ke liye mic tap karein"}</p>
            {interimText && <div className="transcript-preview"><span>Sunai diya</span><p>{interimText}</p></div>}
            {micMessage && <p className="hint">{micMessage}</p>}
            <div className="or-divider">ya type karein</div>
            <div className="command-box">
              <textarea value={commandText} onChange={(event) => setCommandText(event.target.value)} placeholder="Jaise: Ramesh ko 200 rupaye udhaar diya" rows={3} />
              <button className="button button-primary" onClick={() => parseCommand(commandText)} disabled={!commandText.trim()}>Command samjhein <ArrowRight size={17} /></button>
            </div>
            <div className="example-card"><strong>Try saying</strong><p>“Ramesh ko 200 rupaye udhaar diya”</p><p>“Suresh ne 500 rupaye wapas kiye”</p></div>
          </section>
        )}

        {screen === "ledger" && (
          <>
            <div className="page-title-row"><div><p className="eyebrow">POORA HISAB</p><h1>Ledger</h1></div></div>
            <div className="filter-pills">
              {(["all", "credit", "payment"] as const).map((filter) => <button key={filter} className={ledgerFilter === filter ? "active" : ""} onClick={() => setLedgerFilter(filter)}>{filter === "all" ? "Sabhi" : filter === "credit" ? "Udhaar diya" : "Payment mile"}</button>)}
            </div>
            <p className="list-count">{filteredTransactions.length} transactions</p>
            <TransactionList transactions={filteredTransactions} />
          </>
        )}

        {screen === "settings" && (
          <>
            <div className="page-title-row"><div><p className="eyebrow">PREFERENCES</p><h1>Settings</h1></div></div>
            <section className="panel stack">
              <h2>Dukaan profile</h2>
              <label>Dukaan ka naam<input value={shopInput} onChange={(event) => setShopInput(event.target.value)} disabled={mode === "demo"} /></label>
              {mode === "user" && <button className="button button-primary" onClick={async () => {
                try { await updateShopName(shopInput); setShopName(shopInput); setNotice("Dukaan ka naam update ho gaya."); }
                catch (cause) { setError(messageOf(cause)); }
              }}>Save changes</button>}
              <p className="muted">{mode === "demo" ? "Demo mode mein settings sirf preview ke liye hain." : session?.user.email}</p>
            </section>
            <section className="panel stack">
              <h2>Data and privacy</h2>
              <p className="muted">Aapke cloud account ka data Supabase Row Level Security se alag rakha gaya hai. Demo data sirf is browser mein store hota hai.</p>
              {mode === "demo" && <button className="button button-light" onClick={() => { clearDemoStore(); void reload(); setNotice("Demo data reset ho gaya."); }}>Reset demo data</button>}
              <button className="button button-danger" onClick={logout}><LogOut size={17} /> {mode === "demo" ? "Demo se bahar niklein" : "Logout"}</button>
            </section>
          </>
        )}
      </main>
      <nav className="bottom-nav" aria-label="Main navigation">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`${screen === id ? "selected" : ""} ${id === "speak" ? "speak-nav" : ""}`} onClick={() => { setScreen(id); setSelectedCustomer(null); setError(""); }}>
            <span><Icon size={20} /></span><small>{label}</small>
          </button>
        ))}
      </nav>

      {customerDialog && (
        <Modal title={editingCustomer ? "Edit customer" : "Naya customer"} onClose={() => setCustomerDialog(false)}>
          <Feedback error={error} notice="" />
          <form className="stack" onSubmit={submitCustomer}>
            <label>Customer ka naam<input autoFocus required value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Jaise: Ramesh Kumar" /></label>
            <label>Phone number <span className="optional">(optional)</span><input inputMode="tel" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="98765 43210" /></label>
            <button className="button button-primary" disabled={saving}>{saving ? "Saving…" : editingCustomer ? "Changes save karein" : "Customer add karein"}</button>
          </form>
        </Modal>
      )}
      {draft && (
        <Modal title="Entry confirm karein" onClose={() => { setDraft(null); setError(""); }}>
          <Feedback error={error} notice="" />
          <div className="confirm-intro"><span className={`type-badge ${draft.type}`}>{draft.type === "credit" ? "UDHAAR" : "PAYMENT"}</span><p>Save karne se pehle details check karein.</p></div>
          {draft.note && <blockquote className="heard-quote">“{draft.note}”</blockquote>}
          <form className="stack" onSubmit={saveDraft}>
            <label>Customer
              <select value={draft.customerId} onChange={(event) => {
                const customer = customers.find((item) => item.id === event.target.value);
                setDraft({ ...draft, customerId: event.target.value, customerName: customer?.name ?? "" });
              }}>
                <option value="">+ Naya grahak banayein</option>
                {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
              </select>
            </label>
            {!draft.customerId && <label>Naye customer ka naam<input required value={draft.customerName} onChange={(event) => setDraft({ ...draft, customerName: event.target.value })} /></label>}
            <label>Rakam (₹)<input type="number" min="1" step="0.01" required value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.value })} /></label>
            <label>Type
              <select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as TransactionType })}>
                <option value="credit">Udhaar diya</option><option value="payment">Payment mila</option>
              </select>
            </label>
            <label>Note <span className="optional">(optional)</span><input value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} /></label>
            <button className="button button-primary" disabled={saving}><Check size={18} /> {saving ? "Saving…" : "Confirm and save"}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Feedback({ error, notice, onDismiss }: { error: string; notice: string; onDismiss?: () => void }) {
  if (!error && !notice) return null;
  return <div className={`feedback ${error ? "error" : "success"}`} role={error ? "alert" : "status"}>{error || notice}{onDismiss && <button onClick={onDismiss} aria-label="Dismiss"><X size={15} /></button>}</div>;
}

function MetricCard({ label, value, icon, tone }: { label: string; value: string; icon: ReactNode; tone: string }) {
  return <div className={`metric-card ${tone}`}><span className="metric-icon">{icon}</span><small>{label}</small><strong>{value}</strong></div>;
}

function SectionHeading({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return <div className="section-heading"><h2>{title}</h2>{action && <button className="text-button" onClick={onAction}>{action} <ArrowRight size={14} /></button>}</div>;
}

function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase();
  return <span className={`avatar ${large ? "large" : ""}`}>{initials || "?"}</span>;
}

function TransactionList({ transactions }: { transactions: LedgerTransaction[] }) {
  if (!transactions.length) return <EmptyState title="Koi transaction nahi" detail="Yahan aapke udhaar aur payments dikhenge." />;
  return <div className="transaction-list">{transactions.map((transaction) => (
    <div className="transaction-row" key={transaction.id}>
      <span className={`transaction-icon ${transaction.type}`}><ArrowDownLeft size={18} /></span>
      <span className="grow customer-title"><strong>{transaction.customer?.name ?? "Customer"}</strong><small>{transaction.type === "credit" ? "Udhaar diya" : "Payment mila"} · {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(transaction.created_at))}</small></span>
      <strong className={`transaction-amount ${transaction.type}`}>{transaction.type === "credit" ? "+" : "−"}{money(transaction.amount)}</strong>
    </div>
  ))}</div>;
}

function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon"><BookOpen size={22} /></div><strong>{title}</strong><p>{detail}</p>{action}</div>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-card" role="dialog" aria-modal="true" aria-label={title}><div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>{children}</section></div>;
}

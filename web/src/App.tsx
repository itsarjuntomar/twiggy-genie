
import React, { useEffect, useRef, useState } from "react"; import { Bot, Utensils, Send, ShoppingBag, Plus, Minus, Trash2, LogOut, UserRound, Clock, ShieldCheck, Sparkles, ChevronDown, LoaderCircle } from "lucide-react";
const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
const GREETING = "Hi! I'm Genie. Tell me what you're craving, your budget, spice preference, or delivery deadline. I'll check your profile before recommending anything.";
type User = { id: string; name: string; email: string; city: string; address: string; diet: string; allergens: string[]; default_budget: number };
type Item = { dish_id: string; name: string; quantity: number; price: number; restaurant_name: string };
async function request(path: string, token: string, options: any = {}) { const r = await fetch(API + path, { ...options, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) } }); const d = await r.json(); if (!r.ok) throw Error(d.error || "Request failed"); return d }
export default function App() {
    const [token, setToken] = useState(localStorage.getItem("twiggy_token") || ""); const [user, setUser] = useState<User | null>(null); const [authMode, setAuthMode] = useState<"login" | "signup">("signup");
    const [auth, setAuth] = useState({ name: "", email: "", password: "", city: "Bengaluru", address: "", diet: "veg", allergens: "", default_budget: "500" });
    const [cart, setCart] = useState<any>({ items: [], total: 0, delivery_eta_minutes: 0 }); const [messages, setMessages] = useState<any[]>([{ role: "assistant", content: GREETING }]);
    const [input, setInput] = useState(""); const [busy, setBusy] = useState(false); const [preview, setPreview] = useState<any>(null); const [trace, setTrace] = useState<any[]>([]); const [showProfile, setShowProfile] = useState(false); const [error, setError] = useState(""); const bottom = useRef<HTMLDivElement>(null); const sessionVersion = useRef(0);
    
useEffect(() => {
    let active = true;

    async function loadUser() {
        if (!token) {
            setUser(null);
            return;
        }

        try {
            const result = await request("/api/auth/me", token);
            if (active) setUser(result.user);
        } catch {
            if (active) {
                localStorage.removeItem("twiggy_token");
                setToken("");
                setUser(null);
            }
        }
    }

    loadUser();

    return () => {
        active = false;
    };
}, [token]);

useEffect(() => {
    if (token && user) {
        void refreshCart();
    }
}, [token, user]);

useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
}, [messages, busy]);

    useEffect(() => { if (token && user) refreshCart() }, [token, user]); useEffect(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), [messages, busy]);
    function resetSessionView() { sessionVersion.current += 1; setCart({ items: [], total: 0, delivery_eta_minutes: 0 }); setMessages([{ role: "assistant", content: GREETING }]); setInput(""); setBusy(false); setPreview(null); setTrace([]); setShowProfile(false); setError(""); }
    async function refreshCart() { const version = sessionVersion.current; try { const next = await request("/api/cart", token); if (version === sessionVersion.current) setCart(next) } catch { } }
    async function authenticate(e: React.FormEvent) {
        e.preventDefault(); setError(""); try {
            const body = { ...auth, allergens: auth.allergens.split(",").map(x => x.trim().toLowerCase()).filter(Boolean), default_budget: Number(auth.default_budget) };
            const d = await request(`/api/auth/${authMode}`, "", { method: "POST", body: JSON.stringify(body) }); resetSessionView(); localStorage.setItem("twiggy_token", d.token); setToken(d.token); setUser(d.user)
        } catch (e: any) { setError(e.message) }
    }
    async function send() {
        const text = input.trim(); if (!text || busy) return; const version = sessionVersion.current; setInput(""); setMessages(m => [...m, { role: "user", content: text }]); setBusy(true); setTrace([]); try {
            const history = messages.slice(-10).map(m => ({ role: m.role, content: m.content })); const d = await request("/api/chat", token, { method: "POST", body: JSON.stringify({ message: text, history }) });
            if (version !== sessionVersion.current) return; setMessages(m => [...m, { role: "assistant", content: d.reply }]); setTrace(d.tool_calls || []); await refreshCart();
        } catch (e: any) { if (version === sessionVersion.current) setMessages(m => [...m, { role: "assistant", content: `I hit a problem: ${e.message}` }]) } finally { if (version === sessionVersion.current) setBusy(false) }
    }
    async function addDish(id: string) { try { await request("/api/cart/items", token, { method: "POST", body: JSON.stringify({ dish_id: id, quantity: 1 }) }); await refreshCart() } catch (e: any) { setError(e.message) } }
    async function previewOrder() { try { setPreview(await request("/api/orders/preview", token, { method: "POST", body: "{}" })) } catch (e: any) { setError(e.message) } }
    async function place() { if (!preview) return; try { const d = await request("/api/orders", token, { method: "POST", body: JSON.stringify({ confirmation_id: preview.confirmation_id, user_confirmed: true, user_confirmed_high_value: preview.total > 2000 }) }); setMessages(m => [...m, { role: "assistant", content: `Your order is placed! Order ID: ${d.order_id}. Status: ${d.status}. Estimated delivery: ${d.delivery_eta_minutes} minutes.` }]); setPreview(null); await refreshCart() } catch (e: any) { setError(e.message) } }
    function logout() { localStorage.removeItem("twiggy_token"); resetSessionView(); setToken(""); setUser(null) }
    if (!token || !user) return <main className="auth-shell"><div className="auth-brand"><div className="brand-mark"><Sparkles /></div><span>twiggy <b>genie</b></span></div><section className="auth-card"><div className="eyebrow">YOUR PERSONAL FOOD ASSISTANT</div><h1>{authMode === "signup" ? "Good food, less effort." : "Welcome back."}</h1><p>Tell Genie what you want. It handles the menu, your preferences and the details.</p><div className="tabs"><button className={authMode === "signup" ? "active" : ""} onClick={() => setAuthMode("signup")}>Create account</button><button className={authMode === "login" ? "active" : ""} onClick={() => setAuthMode("login")}>Log in</button></div><form onSubmit={authenticate} className="auth-form">
        {authMode === "signup" && <label>Full name<input required value={auth.name} onChange={e => setAuth({ ...auth, name: e.target.value })} placeholder="Your name" /></label>}
        <label>Email<input required type="email" value={auth.email} onChange={e => setAuth({ ...auth, email: e.target.value })} placeholder="you@example.com" /></label>
        <label>Password<input required minLength={8} type="password" value={auth.password} onChange={e => setAuth({ ...auth, password: e.target.value })} placeholder="At least 8 characters" /></label>
        {authMode === "signup" && <><div className="two"><label>City<select value={auth.city} onChange={e => setAuth({ ...auth, city: e.target.value })}>{["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map(x => <option>{x}</option>)}</select></label><label>Diet<select value={auth.diet} onChange={e => setAuth({ ...auth, diet: e.target.value })}><option value="veg">Vegetarian</option><option value="nonveg">Non-vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option></select></label></div>
            <label>Delivery address<input value={auth.address} onChange={e => setAuth({ ...auth, address: e.target.value })} placeholder="Area, street or coordinates (lat, lng)" /></label>
            <div className="two"><label>Allergens<input value={auth.allergens} onChange={e => setAuth({ ...auth, allergens: e.target.value })} placeholder="peanut, dairy" /></label><label>Default budget (₹)<input type="number" min="0" value={auth.default_budget} onChange={e => setAuth({ ...auth, default_budget: e.target.value })} /></label></div></>}
        {error && <div className="error">{error}</div>}<button className="primary full">{authMode === "signup" ? "Create my account" : "Log in"} <span>→</span></button></form><div className="auth-note"><ShieldCheck size={15} /> Your food restrictions are enforced by the ordering system.</div></section><div className="auth-foot">A little magic. A lot of good food.</div></main>;
    return <div className="app"><aside className="sidebar"><div className="logo"><div className="brand-mark"><Sparkles size={19} /></div><span>twiggy <b>genie</b></span></div><div className="side-label">YOUR SPACE</div><button className="nav-item selected"><Bot size={18} /> Genie chat</button><button className="nav-item" onClick={() => setShowProfile(!showProfile)}><UserRound size={18} /> My preferences <ChevronDown size={15} /></button>
        {showProfile && <div className="profile-card"><b>{user.name}</b><span>{user.city} · {user.diet}</span><span>Allergens: {user.allergens.join(", ") || "None listed"}</span><span>Budget: ₹{user.default_budget}</span><span>{user.address || "No address saved"}</span></div>}
        <div className="side-bottom"><div className="user-mini"><div className="avatar">{user.name[0].toUpperCase()}</div><div><b>{user.name}</b><small>{user.email}</small></div><button title="Log out" onClick={logout}><LogOut size={16} /></button></div></div></aside>
        <main className="chat-area"><header className="topbar"><div><div className="eyebrow">TWIGGY AI ASSISTANT</div><h2>Genie <span className="online-dot" /> <small>Online</small></h2></div><div className="secure"><ShieldCheck size={16} /> Your preferences protected</div></header>
            <section className="conversation"><div className="welcome"><div className="welcome-icon"><Sparkles size={23} /></div><h1>What sounds good today?</h1><p>I'll find something you'll love, without compromising your preferences.</p><div className="suggestions">{["Something spicy under ₹300", "Find a Jain-friendly lunch", "Vegetarian dinner, no dairy", "Show top-rated restaurants"].map(s => <button onClick={() => setInput(s)}>{s} <span>↗</span></button>)}</div></div>
                {messages.map((m, i) => <div className={`message-row ${m.role}`} key={i}>{m.role === "assistant" && <div className="bot-avatar"><Sparkles size={16} /></div>}<div className="bubble">{m.content}</div></div>)}
                {busy && <div className="message-row assistant"><div className="bot-avatar"><Sparkles size={16} /></div><div className="bubble typing"><i /><i /><i /></div></div>}<div ref={bottom} /></section>
            {trace.length > 0 && <div className="trace"><div className="trace-title"><span className="pulse" /> TOOL ACTIVITY <span>{trace.length} calls</span></div>{trace.map((t, i) => <div className="trace-line" key={i}><code>{t.tool}</code><span>{t.error || "Completed"}</span></div>)}</div>}
            <form className="composer" onSubmit={e => { e.preventDefault(); send() }}><input value={input} onChange={e => setInput(e.target.value)} placeholder="Tell Genie what you're craving..." disabled={busy} /><button disabled={busy || !input.trim()}><Send size={18} /></button></form><div className="composer-note">Genie checks your diet and allergens before adding anything to your cart.</div></main>
        <aside className="cart-panel"><div className="cart-heading"><div><span className="eyebrow">YOUR ORDER</span><h2><ShoppingBag size={20} /> Live cart</h2></div><span className="count">{cart.items?.length || 0}</span></div>
            {cart.items?.length ? <><div className="cart-items">{cart.items.map((x: Item) => <div className="cart-item" key={x.dish_id}><div className="dish-icon"><Utensils size={16} /></div><div className="dish-info"><b>{x.name}</b><small>{x.restaurant_name} · Qty {x.quantity}</small></div><strong>₹{x.price * x.quantity}</strong></div>)}</div><div className="cart-summary"><div><span>Subtotal</span><b>₹{cart.total}</b></div><div><span>Delivery estimate</span><b><Clock size={14} /> {cart.delivery_eta_minutes} min</b></div><div><span>Budget</span><b className={cart.within_budget ? "green" : "red"}>{cart.within_budget ? "Within" : "Over"} ₹{cart.budget}</b></div><button className="primary full" onClick={previewOrder}>Review order <span>→</span></button><button className="clear" onClick={async () => { await request("/api/cart", token, { method: "DELETE" }); setPreview(null); refreshCart() }}><Trash2 size={14} /> Clear cart</button></div></> : <div className="empty-cart"><div><ShoppingBag size={25} /></div><b>Your cart is empty</b><p>Ask Genie to find something delicious. Your selected dishes will appear here.</p></div>}
            <div className="cart-safety"><ShieldCheck size={17} /><span><b>Safety checks on</b><small>Diet, allergens and restaurant availability are checked before checkout.</small></span></div></aside>
        {preview && <div className="modal-backdrop"><div className="modal"><button className="modal-close" onClick={() => setPreview(null)}>×</button><div className="eyebrow">FINAL CHECK</div><h2>Review your order</h2><p>Check everything before placing your order.</p>{preview.items.map((x: any) => <div className="preview-line"><span>{x.quantity} × {x.name}</span><b>₹{x.price * x.quantity}</b></div>)}<div className="preview-total"><span>Total</span><b>₹{preview.total}</b></div><div className="preview-meta"><span><Clock size={15} /> {preview.delivery_eta_minutes} min estimate</span><span>{preview.delivery_address}</span></div>{preview.high_value_confirmation_required && <div className="warning">This order is above ₹2,000. You must explicitly confirm this higher-value purchase.</div>}<button className="primary full" onClick={place}>Yes, place my order <span>→</span></button><button className="clear" onClick={() => setPreview(null)}>Not yet</button></div></div>}
        {error && <div className="toast" onClick={() => setError("")}>{error} <b>×</b></div>}</div>
}
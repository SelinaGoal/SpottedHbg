"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { supabase } from "../../lib/supabase";

type Comment = { id: number; content: string; time: string };
type Post = {
  id: number;
  content: string;
  time: string;
  likes: number;
  image?: string;
  comments: Comment[];
};
type Profile = {
  id: string;
  username: string;
  avatar_url: string | null;
  bio: string | null;
};

const fieldClass =
  "w-full rounded-xl border border-[#777079] bg-[#414047] px-4 py-3 text-sm text-white outline-none placeholder:text-[#B9ADB5] focus:border-[#E8C4D0]";
const buttonClass =
  "rounded-full bg-[#E8C4D0] px-5 py-3 text-sm font-bold text-[#45444A] transition hover:bg-[#F2DCE4] disabled:cursor-not-allowed disabled:opacity-60";

export default function Home() {
  const [posts, setPosts] = useState<Post[]>([
    {
      id: 1,
      content:
        "Till killen jag såg på stan idag med den svarta jackan. Du hade världens finaste leende. Hoppas du ser detta ❤️",
      time: "12 min sedan",
      likes: 24,
      comments: [
        { id: 11, content: "Hoppas han ser detta!", time: "8 min sedan" },
        { id: 12, content: "Så gulligt ❤️", time: "5 min sedan" },
      ],
    },
    {
      id: 2,
      content:
        "Någon från Helsingborg som också älskar sena kvällspromenader vid havet? 🌊",
      time: "35 min sedan",
      likes: 18,
      comments: [],
    },
    {
      id: 3,
      content:
        "Söker nya vänner i Helsingborg! Någon som vill ta en fika och lära känna nya människor?",
      time: "1 timme sedan",
      likes: 12,
      comments: [],
    },
  ]);

  const [message, setMessage] = useState("");
  const [postImage, setPostImage] = useState<string | undefined>();
  const [notice, setNotice] = useState("");
  const [openComments, setOpenComments] = useState<number[]>([]);
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [likedPosts, setLikedPosts] = useState<number[]>([]);

  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register" | "profile">("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [authNotice, setAuthNotice] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    let alive = true;

    async function loadProfile(userId: string) {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, avatar_url, bio")
        .eq("id", userId)
        .maybeSingle();

      if (!alive) return;
      if (error) {
        setAuthError("Kunde inte hämta profilen. Kontrollera att SQL-inställningen är gjord.");
        return;
      }
      setProfile(data as Profile | null);
      if (data) {
        setUsername(data.username ?? "");
        setBio(data.bio ?? "");
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      if (currentUser) void loadProfile(currentUser.id);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        window.setTimeout(() => {
          if (alive) void loadProfile(currentUser.id);
        }, 0);
      } else {
        setProfile(null);
      }
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (postImage?.startsWith("blob:")) URL.revokeObjectURL(postImage);
    };
  }, [postImage]);

  function handlePostImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setNotice("Välj en bildfil.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice("Bilden får vara max 5 MB.");
      return;
    }
    setPostImage(URL.createObjectURL(file));
    setNotice("");
    e.target.value = "";
  }

  function submitPost(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) {
      setAuthMode("login");
      setAuthOpen(true);
      setAuthNotice("Logga in eller skapa ett konto för att fortsätta.");
      return;
    }
    if (message.trim().length < 3 && !postImage) {
      setNotice("Skriv något eller lägg till en bild.");
      return;
    }
    setPosts((previous) => [
      {
        id: Date.now(),
        content: message.trim(),
        time: "Just nu",
        likes: 0,
        image: postImage,
        comments: [],
      },
      ...previous,
    ]);
    setMessage("");
    setPostImage(undefined);
    setNotice("Din spotted har lagts till i förhandsvisningen. Inlägg sparas ännu inte permanent.");
  }

  function likePost(id: number) {
    if (!user) {
      setAuthMode("login");
      setAuthOpen(true);
      setAuthNotice("Logga in för att gilla inlägg.");
      return;
    }
    const alreadyLiked = likedPosts.includes(id);
    setLikedPosts((previous) =>
      alreadyLiked ? previous.filter((item) => item !== id) : [...previous, id]
    );
    setPosts((previous) =>
      previous.map((post) =>
        post.id === id ? { ...post, likes: post.likes + (alreadyLiked ? -1 : 1) } : post
      )
    );
  }

  function toggleComments(id: number) {
    setOpenComments((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]
    );
  }

  function addComment(id: number) {
    if (!user) {
      setAuthMode("login");
      setAuthOpen(true);
      setAuthNotice("Logga in för att kommentera.");
      return;
    }
    const content = commentDrafts[id]?.trim();
    if (!content) return;
    setPosts((previous) =>
      previous.map((post) =>
        post.id === id
          ? {
              ...post,
              comments: [...post.comments, { id: Date.now(), content, time: "Just nu" }],
            }
          : post
      )
    );
    setCommentDrafts((previous) => ({ ...previous, [id]: "" }));
  }

  function openAuth(mode: "login" | "register" | "profile") {
    setAuthMode(mode);
    setAuthNotice("");
    setAuthError("");
    setAuthOpen(true);
  }

  async function handleRegister(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError("");
    setAuthNotice("");
    const cleanUsername = username.trim();

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
      setAuthError("Användarnamnet ska vara 3–20 tecken och bara innehålla bokstäver, siffror eller _.");
      return;
    }
    if (password.length < 8) {
      setAuthError("Lösenordet måste innehålla minst 8 tecken.");
      return;
    }

    setAuthBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username: cleanUsername } },
    });
    setAuthBusy(false);

    if (error) {
      setAuthError(
        error.message.toLowerCase().includes("already")
          ? "Den e-postadressen verkar redan vara registrerad. Prova att logga in."
          : error.message
      );
      return;
    }

    setPassword("");
    if (data.session) {
      setUser(data.user);
      setAuthNotice("Kontot är skapat! Du är inloggad. Öppna Min profil för att lägga till en profilbild.");
      setAuthMode("profile");
    } else {
      setAuthNotice("Kontot är nästan klart! Kolla din e-post och bekräfta adressen. Logga sedan in här.");
      setAuthMode("login");
    }
  }

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError("");
    setAuthNotice("");
    setAuthBusy(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setAuthBusy(false);

    if (error) {
      setAuthError("Inloggningen misslyckades. Kontrollera e-post och lösenord.");
      return;
    }
    setUser(data.user);
    setPassword("");
    setAuthNotice("Du är inloggad!");
    setAuthMode("profile");
  }

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;
    setAuthError("");
    setAuthNotice("");
    const cleanUsername = username.trim();

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
      setAuthError("Användarnamnet ska vara 3–20 tecken och bara innehålla bokstäver, siffror eller _.");
      return;
    }
    if (avatarFile && (!avatarFile.type.startsWith("image/") || avatarFile.size > 5 * 1024 * 1024)) {
      setAuthError("Profilbilden måste vara en bild och får vara högst 5 MB.");
      return;
    }

    setAuthBusy(true);
    let avatarUrl = profile?.avatar_url ?? null;

    if (avatarFile) {
      const safeName = avatarFile.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const filePath = `${user.id}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, avatarFile, { upsert: true, contentType: avatarFile.type });

      if (uploadError) {
        setAuthBusy(false);
        setAuthError("Kunde inte ladda upp bilden. Kontrollera att Storage-bucketen 'avatars' är skapad.");
        return;
      }
      const { data: publicData } = supabase.storage.from("avatars").getPublicUrl(filePath);
      avatarUrl = publicData.publicUrl;
    }

    const { data, error } = await supabase
      .from("profiles")
      .update({ username: cleanUsername, bio: bio.trim(), avatar_url: avatarUrl })
      .eq("id", user.id)
      .select("id, username, avatar_url, bio")
      .single();

    setAuthBusy(false);
    if (error) {
      setAuthError(
        error.code === "23505"
          ? "Det användarnamnet används redan. Välj ett annat."
          : "Kunde inte spara profilen. Kontrollera att SQL-inställningen är gjord."
      );
      return;
    }

    setProfile(data as Profile);
    setAvatarFile(null);
    setAuthNotice("Din profil har sparats!");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setAuthOpen(false);
    setAuthNotice("");
  }

  return (
    <main className="min-h-screen bg-[#45444A] text-[#F8F3F5]">
      <header className="sticky top-0 z-30 border-b border-[#65616A] bg-[#45444A]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-4">
          <a href="#" className="text-2xl font-black tracking-tight">
            spotted<span className="text-[#E8C4D0]">hbg.</span>
          </a>
          <span className="hidden text-[10px] font-bold tracking-[0.25em] text-[#D0C8CD] sm:block">
            HELSINGBORG · SWEDEN
          </span>
          <div className="flex items-center gap-2">
            {user ? (
              <button onClick={() => openAuth("profile")} className="flex items-center gap-2 rounded-full bg-[#514F56] px-3 py-2 text-xs font-bold">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E8C4D0] text-[#45444A]">◉</span>
                )}
                <span className="max-w-24 truncate">{profile?.username ?? "Min profil"}</span>
              </button>
            ) : (
              <button onClick={() => openAuth("login")} className="rounded-full border border-[#E8C4D0] px-4 py-2.5 text-xs font-bold text-[#F8F3F5]">
                Logga in
              </button>
            )}
            <button
              onClick={() => (user ? document.getElementById("skicka")?.scrollIntoView({ behavior: "smooth" }) : openAuth("register"))}
              className={buttonClass}
            >
              + Spotted
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-5 pb-14 pt-16 sm:pb-20 sm:pt-24">
        <div className="grid items-center gap-10 md:grid-cols-[1.4fr_0.6fr]">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#B99BA7] bg-[#5A515A] px-4 py-2 text-[10px] font-bold tracking-[0.18em] text-[#F2DCE4]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E8C4D0]" />
              HELSINGBORGS ANONYMA COMMUNITY
            </div>
            <h1 className="font-serif text-6xl font-bold leading-[1.05] tracking-tight sm:text-8xl">
              Någon såg<br />
              <span className="italic text-[#E8C4D0]">något...</span>
            </h1>
            <p className="mt-7 max-w-md text-sm leading-7 text-[#D0C8CD] sm:text-base">
              Och hela Helsingborg vill veta. Lite skvaller från stan, små hemligheter och sånt som alla egentligen vill veta. Spill the tea. 👀
            </p>
            <button onClick={() => (user ? document.getElementById("skicka")?.scrollIntoView({ behavior: "smooth" }) : openAuth("register"))} className="mt-8 inline-flex rounded-full bg-[#E8C4D0] px-8 py-4 text-sm font-bold text-[#45444A] shadow-lg shadow-black/10 transition hover:-translate-y-1 hover:bg-[#F2DCE4]">
              Dela din spotted <span className="ml-3 text-[#A77C8B]">↗</span>
            </button>
          </div>
          <div className="relative hidden md:block">
            <div className="rounded-[35px] border border-[#BDA6AF] bg-[#625660] p-8">
              <p className="text-xs font-bold tracking-[0.2em] text-[#F2DCE4]">SPOTTED HBG.</p>
              <p className="mt-10 font-serif text-4xl italic leading-tight text-[#FAEEF2]">"Alla har en historia att berätta."</p>
              <div className="mt-10 flex items-center justify-between border-t border-[#8D7885] pt-5">
                <span className="text-[10px] font-bold tracking-widest text-[#E8C4D0]">YOUR CITY. YOUR STORIES.</span>
                <span className="text-xl text-[#E8C4D0]">✳</span>
              </div>
            </div>
            <div className="absolute -bottom-4 -left-4 rounded-full border border-[#E8C4D0] bg-[#F2DCE4] px-5 py-3 text-xs font-bold text-[#45444A] shadow-lg">📍 Helsingborg</div>
          </div>
        </div>
        <div className="mt-16 grid grid-cols-3 gap-3 border-y border-[#68636B] py-6">
          {[["01", "ANONYMT"], ["02", "HELSINGBORG"], ["03", "COMMUNITY"]].map(([number, label]) => (
            <div key={label} className="text-center">
              <p className="font-serif text-2xl text-[#E8C4D0]">{number}</p>
              <p className="mt-1 text-[9px] font-bold tracking-[0.18em] text-[#D0C8CD] sm:text-xs">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="skicka" className="mx-auto max-w-2xl scroll-mt-24 px-5 py-10">
        <div className="rounded-[28px] border border-[#777079] bg-[#514F56] p-6 shadow-[0_12px_40px_rgba(0,0,0,0.12)] sm:p-8">
          <p className="text-[10px] font-black tracking-[0.25em] text-[#E8C4D0]">YOUR SPACE</p>
          <h2 className="mt-3 font-serif text-3xl font-bold">Vad har du på hjärtat?</h2>
          <p className="mt-2 text-sm text-[#D0C8CD]">Skriv vad du vill dela med Helsingborg.</p>
          {!user && <p className="mt-4 rounded-xl border border-[#B99BA7] p-3 text-xs text-[#F2DCE4]">Skapa ett konto eller logga in för att skicka en spotted.</p>}
          <form onSubmit={submitPost}>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Skriv din spotted här..." maxLength={5000} rows={5} className="mt-6 w-full resize-none rounded-2xl border border-[#777079] bg-[#414047] p-5 text-sm leading-7 text-white outline-none transition placeholder:text-[#B9ADB5] focus:border-[#E8C4D0]" />
            {postImage && <div className="relative mt-4"><img src={postImage} alt="Förhandsvisning" className="max-h-72 w-full rounded-2xl object-cover" /><button type="button" onClick={() => setPostImage(undefined)} className="absolute right-3 top-3 rounded-full bg-white px-3 py-2 text-xs font-bold text-[#45444A] shadow">Ta bort ✕</button></div>}
            <div className="mt-3 flex items-center justify-between">
              <label className="cursor-pointer rounded-full bg-[#E8C4D0] px-4 py-3 text-xs font-bold text-[#45444A] transition hover:bg-[#F2DCE4]">＋ Lägg till bild<input type="file" accept="image/*" onChange={handlePostImage} className="hidden" /></label>
              <span className="text-xs text-[#D0C8CD]">{message.length}/5000</span>
            </div>
            {notice && <p className="mt-4 text-sm font-semibold text-[#F2DCE4]">{notice}</p>}
            <button type="submit" className="mt-6 w-full rounded-xl bg-[#E8C4D0] py-4 text-sm font-bold text-[#45444A] transition hover:bg-[#F2DCE4]">Publicera spotted <span className="ml-2 text-[#A77C8B]">↗</span></button>
            <p className="mt-4 text-center text-[10px] leading-5 text-[#C9C0C6]">Dela inte privata uppgifter om andra. Inlägg i den här versionen sparas inte permanent ännu.</p>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-2xl px-5 pb-24 pt-12">
        <div className="mb-8 flex items-end justify-between border-b border-[#68636B] pb-5">
          <div><p className="text-[10px] font-black tracking-[0.25em] text-[#E8C4D0]">THE COMMUNITY</p><h2 className="mt-2 font-serif text-4xl font-bold">Senaste spotted</h2></div>
          <span className="rounded-full bg-[#E8C4D0] px-4 py-2 text-xs font-bold text-[#45444A]">{posts.length} inlägg</span>
        </div>
        <div className="space-y-5">
          {posts.map((post) => (
            <article key={post.id} className="overflow-hidden rounded-[26px] border border-[#777079] bg-[#514F56] shadow-[0_8px_30px_rgba(0,0,0,0.10)] transition hover:shadow-lg">
              <div className="p-6 sm:p-7">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[#E8C4D0] text-lg text-[#514F56]">{profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" /> : "◉"}</div><div><p className="text-xs font-bold text-[#F8F3F5]">Anonym användare</p><p className="mt-1 text-[10px] text-[#D0C8CD]">Helsingborg</p></div></div>
                  <span className="text-[11px] text-[#D0C8CD]">{post.time}</span>
                </div>
                <p className="my-6 whitespace-pre-wrap text-[14px] leading-8 text-[#F1EBEF] sm:text-[15px]">{post.content}</p>
                {post.image && <img src={post.image} alt="Bild i spotted-inlägg" className="mb-5 max-h-[450px] w-full rounded-2xl object-cover" />}
                <div className="flex flex-wrap items-center gap-5 border-t border-[#706A73] pt-5">
                  <button onClick={() => likePost(post.id)} className={`text-sm font-bold transition hover:scale-105 ${likedPosts.includes(post.id) ? "text-[#F2B8CA]" : "text-[#D0C8CD]"}`}>{likedPosts.includes(post.id) ? "♥" : "♡"} {post.likes}</button>
                  <button onClick={() => toggleComments(post.id)} className="text-sm text-[#D0C8CD] transition hover:text-[#E8C4D0]">◷ {post.comments.length} kommentarer</button>
                  <span className="ml-auto text-[9px] font-black tracking-[0.18em] text-[#E8C4D0]">SPOTTED HBG.</span>
                </div>
                {openComments.includes(post.id) && <div className="mt-5 border-t border-[#706A73] pt-5"><p className="mb-4 text-[10px] font-black tracking-[0.2em] text-[#E8C4D0]">KOMMENTARER</p><div className="space-y-3">{post.comments.map((comment) => <div key={comment.id} className="rounded-2xl bg-[#45444A] p-4"><div className="flex justify-between"><span className="text-xs font-bold text-[#F8F3F5]">Anonym</span><span className="text-[10px] text-[#D0C8CD]">{comment.time}</span></div><p className="mt-2 text-sm leading-6 text-[#E5DDE2]">{comment.content}</p></div>)}{post.comments.length === 0 && <p className="text-xs text-[#D0C8CD]">Inga kommentarer ännu.</p>}</div><div className="mt-5 flex gap-2"><input value={commentDrafts[post.id] || ""} onChange={(e) => setCommentDrafts((previous) => ({ ...previous, [post.id]: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addComment(post.id); } }} placeholder="Skriv en kommentar..." maxLength={500} className="min-w-0 flex-1 rounded-full border border-[#777079] bg-[#414047] px-4 py-3 text-xs text-white outline-none placeholder:text-[#B9ADB5] focus:border-[#E8C4D0]" /><button type="button" onClick={() => addComment(post.id)} className="rounded-full bg-[#E8C4D0] px-5 text-xs font-bold text-[#45444A] transition hover:bg-[#F2DCE4]">Skicka</button></div></div>}
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer className="border-t border-[#68636B] bg-[#3D3C42] px-5 py-12 text-center">
        <p className="font-serif text-3xl font-bold">spotted<span className="text-[#E8C4D0]">hbg.</span></p>
        <p className="mt-3 text-xs tracking-widest text-[#D0C8CD]">HELSINGBORG · ANONYMT · COMMUNITY</p>
        <p className="mt-6 text-[10px] text-[#BDB4BB]">En tryggare community börjar med respekt.</p>
      </footer>

      {authOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setAuthOpen(false); }}>
          <section className="my-8 w-full max-w-md rounded-[28px] border border-[#8D7885] bg-[#514F56] p-6 shadow-2xl sm:p-8">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div><p className="text-[10px] font-black tracking-[0.25em] text-[#E8C4D0]">SPOTTED HBG · MEMBER SPACE</p><h2 className="mt-2 font-serif text-3xl font-bold">{authMode === "register" ? "Skapa konto" : authMode === "profile" ? "Min profil" : "Välkommen tillbaka"}</h2></div>
              <button onClick={() => setAuthOpen(false)} aria-label="Stäng" className="rounded-full bg-[#414047] px-3 py-2 text-white">✕</button>
            </div>

            {authNotice && <p className="mb-4 rounded-xl border border-[#B99BA7] bg-[#5A515A] p-3 text-sm text-[#F8EAF0]">{authNotice}</p>}
            {authError && <p className="mb-4 rounded-xl border border-red-300/40 bg-red-950/30 p-3 text-sm text-red-100">{authError}</p>}

            {authMode === "register" && (
              <form onSubmit={handleRegister} className="space-y-4">
                <label className="block text-xs font-bold text-[#E8C4D0]">ANVÄNDARNAMN<input required minLength={3} maxLength={20} autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="t.ex. hbg_girl" className={`${fieldClass} mt-2`} /></label>
                <label className="block text-xs font-bold text-[#E8C4D0]">E-POST<input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="din@email.com" className={`${fieldClass} mt-2`} /></label>
                <label className="block text-xs font-bold text-[#E8C4D0]">LÖSENORD<input required type="password" minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minst 8 tecken" className={`${fieldClass} mt-2`} /></label>
                <button disabled={authBusy} className={`${buttonClass} w-full`}>{authBusy ? "Skapar konto..." : "SKAPA KONTO"}</button>
                <p className="text-center text-xs text-[#D0C8CD]">Har du redan ett konto? <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); setAuthNotice(""); }} className="font-bold text-[#F2DCE4] underline">Logga in</button></p>
              </form>
            )}

            {authMode === "login" && (
              <form onSubmit={handleLogin} className="space-y-4">
                <label className="block text-xs font-bold text-[#E8C4D0]">E-POST<input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="din@email.com" className={`${fieldClass} mt-2`} /></label>
                <label className="block text-xs font-bold text-[#E8C4D0]">LÖSENORD<input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Ditt lösenord" className={`${fieldClass} mt-2`} /></label>
                <button disabled={authBusy} className={`${buttonClass} w-full`}>{authBusy ? "Loggar in..." : "LOGGA IN"}</button>
                <p className="text-center text-xs text-[#D0C8CD]">Inget konto än? <button type="button" onClick={() => { setAuthMode("register"); setAuthError(""); setAuthNotice(""); }} className="font-bold text-[#F2DCE4] underline">Registrera dig</button></p>
              </form>
            )}

            {authMode === "profile" && (
              user ? (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="flex items-center gap-4">
                    {profile?.avatar_url ? <img src={profile.avatar_url} alt="Profilbild" className="h-16 w-16 rounded-full object-cover" /> : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E8C4D0] text-2xl text-[#45444A]">◉</div>}
                    <label className="cursor-pointer rounded-full border border-[#E8C4D0] px-4 py-2 text-xs font-bold text-[#F2DCE4]">Välj profilbild<input type="file" accept="image/*" className="hidden" onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)} /></label>
                  </div>
                  {avatarFile && <p className="text-xs text-[#D0C8CD]">Vald bild: {avatarFile.name}</p>}
                  <label className="block text-xs font-bold text-[#E8C4D0]">ANVÄNDARNAMN<input required minLength={3} maxLength={20} value={username} onChange={(e) => setUsername(e.target.value)} className={`${fieldClass} mt-2`} /></label>
                  <label className="block text-xs font-bold text-[#E8C4D0]">BIO (VALFRITT)<textarea rows={3} maxLength={160} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Berätta lite om dig själv..." className={`${fieldClass} mt-2`} /></label>
                  <button disabled={authBusy} className={`${buttonClass} w-full`}>{authBusy ? "Sparar..." : "SPARA PROFIL"}</button>
                  <button type="button" onClick={handleLogout} className="w-full rounded-full border border-[#B99BA7] px-5 py-3 text-sm font-bold text-[#F2DCE4]">LOGGA UT</button>
                </form>
              ) : <button onClick={() => setAuthMode("login")} className={buttonClass}>Logga in</button>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

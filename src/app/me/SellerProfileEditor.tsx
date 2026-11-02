"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { uploadListingPhotos } from "@/lib/photos";

type Profile = { id: string; nickname: string; avatar_url: string | null; bio: string; profile_genres: string[] };
const fields = "id,nickname,avatar_url,bio,profile_genres";
const input = "mt-2 w-full rounded border border-line bg-transparent px-3 py-3 text-sm focus:border-ink focus:outline-none";

export function SellerProfileEditor({ userId, onSaved }: { userId: string; onSaved: (profile: Profile) => void }) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"photo" | "save" | null>(null);
  const [saved, setSaved] = useState(false);
  const [genre, setGenre] = useState("");
  const [options, setOptions] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { data, error } = await supabase.from("sellers").select(fields).eq("user_id", userId).single();
        if (!live) return;
        if (error || !data) { setLoadError(true); return; }
        setProfile({ ...data, bio: data.bio ?? "", profile_genres: data.profile_genres ?? [] });
      } catch { if (live) setLoadError(true); }
    })();
    supabase.from("franchises").select("name").order("name").then(({ data }) => {
      if (live) setOptions((data ?? []).map((row) => row.name));
    });
    return () => { live = false; };
  }, [userId, attempt]);

  function edit(patch: Partial<Profile>) {
    setProfile((prev) => prev && { ...prev, ...patch });
    setSaved(false);
    setError("");
  }

  function addGenre() {
    const value = genre.trim();
    if (!profile || !value) return;
    if (value.length > 40 || /[\u0000-\u001f\u007f]/.test(value)) { setError("장르 이름은 줄바꿈 없이 40자 이내 입력"); return; }
    if (profile.profile_genres.some((tag) => tag.toLowerCase() === value.toLowerCase())) { setError("이미 추가한 장르"); return; }
    if (profile.profile_genres.length >= 10) { setError("프로필 장르는 최대 10개"); return; }
    edit({ profile_genres: [...profile.profile_genres, value] });
    setGenre("");
  }

  async function photo(file: File) {
    if (busy) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) { setError("사진은 10MB 이하 이미지 파일 선택"); return; }
    setBusy("photo"); setError(""); setSaved(false);
    try {
      const [url] = await uploadListingPhotos(userId, [file]);
      edit({ avatar_url: url });
    } catch { setError("사진 업로드 실패 · 사진 다시 선택"); }
    finally { setBusy(null); }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!profile || busy) return;
    if (genre.trim()) { setError("입력한 장르 추가 또는 입력란 비우기"); return; }
    if (!profile.nickname.trim()) { setError("닉네임 입력 필요"); return; }
    setBusy("save"); setSaved(false); setError("");
    try {
      const { data, error } = await supabase.from("sellers").update({
        nickname: profile.nickname.trim(), avatar_url: profile.avatar_url,
        bio: profile.bio.trim(), profile_genres: profile.profile_genres,
      }).eq("id", profile.id).eq("user_id", userId).select(fields).single();
      if (error || !data) throw error ?? new Error("no saved profile");
      setProfile(data); setSaved(true); onSaved(data);
      router.push(`/sellers/${encodeURIComponent(data.id)}`);
      router.refresh();
    } catch { setError("프로필 저장 실패 · 입력 유지 중, 다시 저장"); }
    finally { setBusy(null); }
  }

  return (
    <section aria-label="프로필 설정" className="mx-auto flex w-full max-w-xl grow flex-col bg-card">
      <header className="flex min-h-14 items-center justify-between border-b border-line px-4 md:px-0">
        <h1 className="text-base font-bold">프로필 설정</h1>
        <Link href={profile ? `/sellers/${profile.id}` : "/me"} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">{profile ? "판매자 페이지" : "MY"}</Link>
      </header>
      {loadError ? <div className="px-4 py-6 md:px-0"><p role="alert" className="text-sm text-point">프로필 조회 실패</p><button onClick={() => { setLoadError(false); setAttempt((n) => n + 1); }} className="mt-3 min-h-11 rounded border border-line px-4 text-sm">다시 조회</button></div> : !profile ? <p role="status" className="p-4 text-sm">프로필 불러오는 중…</p> : (
        <form onSubmit={save} className="w-full px-4 py-6 md:px-0">
          <fieldset disabled={!!busy} className="flex min-w-0 flex-col gap-6 disabled:opacity-70">
            <div className="flex items-center justify-center gap-4 py-2">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatar_url} alt="프로필 사진" className="size-20 shrink-0 rounded-full object-cover" />
              ) : <span className="size-20 shrink-0 rounded-full bg-chip" aria-label="프로필 사진 없음" />}
              <div className="flex flex-col items-start gap-1">
                <label className="relative inline-flex min-h-11 cursor-pointer items-center rounded border border-line px-4 text-sm font-bold focus-within:outline-2 focus-within:outline-offset-2">
                  {busy === "photo" ? "사진 업로드 중…" : "사진 변경"}
                  <input type="file" aria-label="프로필 사진 변경" accept="image/*" className="absolute inset-0 w-full cursor-pointer opacity-0" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void photo(file); }} />
                </label>
                {profile.avatar_url && <button type="button" onClick={() => edit({ avatar_url: null })} className="min-h-11 px-2 text-xs underline underline-offset-2">사진 삭제</button>}
              </div>
            </div>
            <label className="text-sm font-bold">닉네임<input required maxLength={30} value={profile.nickname} onChange={(e) => edit({ nickname: e.target.value })} className={`${input} font-normal`} /></label>
            <label className="text-sm font-bold">소개 문구<textarea maxLength={500} rows={4} value={profile.bio} onChange={(e) => edit({ bio: e.target.value })} aria-describedby="bio-limit" className={`${input} resize-y font-normal leading-relaxed`} /><span id="bio-limit" className="mt-1 block text-right text-xs font-normal text-ink">{profile.bio.length}/500자</span></label>
            <div>
              <label htmlFor="profile-genre" className="text-sm font-bold">프로필 장르 <span className="font-normal">{profile.profile_genres.length}/10</span></label>
              <p className="mt-1 text-xs leading-relaxed">판매자 페이지에 공개 · 홈 관심 장르와 별도 설정</p>
              <div className="mt-2 flex gap-2">
                <input id="profile-genre" value={genre} maxLength={40} list="profile-genre-options" onChange={(e) => { setGenre(e.target.value); setSaved(false); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); addGenre(); } }} className={`${input} mt-0 min-w-0 flex-1`} />
                <datalist id="profile-genre-options">{options.map((name) => <option key={name} value={name} />)}</datalist>
                <button type="button" onClick={addGenre} disabled={!genre.trim()} className="min-h-11 shrink-0 rounded border border-line px-4 text-sm disabled:opacity-40">추가</button>
              </div>
              <ul aria-label="선택한 프로필 장르" className="mt-2 divide-y divide-line">
                {profile.profile_genres.map((tag) => <li key={tag} className="flex min-w-0 items-center justify-between gap-3 text-sm"><span className="break-words">{tag}</span><button type="button" onClick={() => edit({ profile_genres: profile.profile_genres.filter((name) => name !== tag) })} aria-label={`${tag} 삭제`} className="min-h-11 shrink-0 px-2 text-xs underline underline-offset-2">삭제</button></li>)}
              </ul>
            </div>
            <button disabled={!profile.nickname.trim()} className="min-h-12 rounded bg-accent px-4 text-sm font-bold text-white disabled:opacity-40">{busy === "save" ? "저장 중…" : "저장"}</button>
          </fieldset>
          {error && <p role="alert" className="mt-3 text-sm text-point">{error}</p>}
          {saved && <p role="status" className="mt-3 text-sm">저장 완료</p>}
        </form>
      )}
      <Link href="/me/withdraw" className="mx-4 mt-auto self-start py-5 text-xs text-sub underline underline-offset-2 md:mx-0">회원 탈퇴</Link>
    </section>
  );
}

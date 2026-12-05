
"use client";

import { useEffect, useRef, useState } from "react";
import { isTestSupabase, supabase as configuredSupabase } from "@/lib/supabase";
import styles from "./shelf.module.css";
import BookRegistration from "./BookRegistration";
import FamilyManagement, { type FamilyRole } from "./FamilyManagement";

type FamilyMembership = {
  userId: string;
  familyId: string;
  name: string;
  role: FamilyRole;
};

type Master = { id: string; name: string };
type Book = {
  id: string;
  title: string;
  author: string;
  publisher: string | null;
  publication_date: string | null;
  isbn: string | null;
  cover_url: string | null;
  label_id: string | null;
  is_favorite: boolean;
  favorite_reason: string | null;
  created_at: string;
};
type Log = {
  id: string;
  book_id: string;
  read_on: string;
  reading_method: "read" | "read_to";
  favorite_quote: string | null;
  comment: string | null;
};
type Link = { book_id: string; author_id: string };
type GenreLink = { book_id: string; genre_id: string };
type Alias = { author_id: string; name: string };
type Volume = {
  title?: string;
  authors?: string[];
  publisher?: string;
  publishedDate?: string;
  suggestedGenres?: string[];
  imageLinks?: {
    thumbnail?: string;
    smallThumbnail?: string;
  };
  industryIdentifiers?: {
    type: string;
    identifier: string;
  }[];
};

const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);

const age = (d: string) =>
  Number(d.slice(0, 4)) - 2026 -
  (d.slice(5) < "11-04" ? 1 : 0);

const norm = (s: string) =>
  s.normalize("NFKC").toLowerCase().replace(/[\s・]/g, "");

const empty = {
  title: "",
  author: "",
  publisher: "",
  publication_date: "",
  isbn: "",
  cover_url: "",
  favorite_reason: "",
  label_id: "",
};

const blankLog = () => ({
  read_on: today(),
  reading_method: "read_to" as "read" | "read_to",
  favorite_quote: "",
  comment: "",
});

export default function Home() {
  return (
    <main className={styles.app}>
      {isTestSupabase && (
        <div className={styles.environmentBanner}>
          <strong>検証環境・テストデータ専用</strong>
          <p>接続先：rikka-bookshelf-dev</p>
        </div>
      )}
      {configuredSupabase ? (
        <Bookshelf supabase={configuredSupabase} />
      ) : (
        <>
          <h1>六花の本棚</h1>
          <p className={styles.environmentWarning} role="alert">
            Preview の接続先が検証用 Supabase と一致しないため、ログインと本棚の操作を停止しました。
          </p>
        </>
      )}
    </main>
  );
}

function Bookshelf({
  supabase,
}: {
  supabase: NonNullable<typeof configuredSupabase>;
}) {
  const [email, E] = useState("");
  const [password, P] = useState("");
  const [userId, setUserId] = useState("");
  const activeUserId = useRef<string | undefined>(undefined);
  const [membership, setMembership] = useState<FamilyMembership | null>(null);
  const currentMembership = membership?.userId === userId ? membership : null;
  const family = currentMembership?.familyId ?? "";
  const familyName = currentMembership?.name ?? "";
  const [invite, I] = useState("");
  const [message, M] = useState("");
  const [loading, L] = useState(true);
  const [busy, B] = useState(false);

  const [books, SB] = useState<Book[]>([]);
  const [logs, SL] = useState<Log[]>([]);
  const [authors, SA] = useState<Master[]>([]);
  const [genres, SG] = useState<Master[]>([]);
  const [labels, ST] = useState<Master[]>([]);
  const [links, SK] = useState<Link[]>([]);
  const [gl, SGL] = useState<GenreLink[]>([]);
  const [best, SBest] = useState<Link[]>([]);
  const [aliases, SAl] = useState<Alias[]>([]);

  const [view, V] = useState("shelf");
  const [selected, S] = useState("");
  const [edit, ED] = useState("");
  const [form, SF] = useState(empty);
  const [authorIds, AI] = useState<string[]>([]);
  const [genreIds, GI] = useState<string[]>([]);
  const [newAuthor, NA] = useState("");
  const [newGenre, NG] = useState("");
  const [newLabel, NL] = useState("");
  const [alias, AL] = useState("");
  const [aliasAuthor, AA] = useState("");

  const [cols, C] = useState(2);
  const [query, Q] = useState("");
  const [af, AF] = useState("");
  const [pf, PF] = useState("");
  const [gf, GF] = useState("");
  const [lf, LF] = useState("");
  const [yf, YF] = useState("");
  const [ag, AG] = useState("");
  const [sort, SO] = useState("new");

  const [search, SS] = useState("");
  const [results, SR] = useState<Volume[]>([]);
  const [scanner, SC] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const [logEdit, LE] = useState<string | null>(null);
  const [logForm, LFo] = useState(blankLog());
  const [withLog, WL] = useState(false);
　const [searchedIsbn, SI] = useState("");
　const [registrationKey, RK] = useState(0);

  const book = books.find((b) => b.id === selected);
  const cleanIsbn = (s: string) =>
  s.replace(/[\s-]/g, "");

　const duplicate =
  !edit && cleanIsbn(form.isbn)
    ? books.find(
        (b) =>
          cleanIsbn(b.isbn || "") ===
          cleanIsbn(form.isbn)
      )
    : undefined;

  const change = (key: keyof typeof empty, value: string) =>
    SF((f) => ({ ...f, [key]: value }));

  // 家族本棚のデータ取得
  async function load(id: string) {
    const tables = [
      "books",
      "reading_logs",
      "authors",
      "genres",
      "labels",
      "book_authors",
      "book_genres",
      "author_best_books",
      "author_aliases",
    ];

    const r = await Promise.all(
      tables.map((t) =>
        supabase.from(t).select("*").eq("family_id", id)
      )
    );

    const err = r.find((x) => x.error)?.error;
    if (err) throw err;

    SB(r[0].data as Book[]);
    SL(r[1].data as Log[]);
    SA(r[2].data as Master[]);
    SG(r[3].data as Master[]);
    ST(r[4].data as Master[]);
    SK(r[5].data as Link[]);
    SGL(r[6].data as GenreLink[]);
    SBest(r[7].data as Link[]);
    SAl(r[8].data as Alias[]);
  }

  async function familyLoad(uid: string) {
    const { data, error } = await supabase
      .from("family_members")
      .select("family_id,role,families(name)")
      .eq("user_id", uid)
      .limit(1)
      .maybeSingle();

    if (activeUserId.current !== uid) return;
    if (error) {
      setMembership((current) =>
        current?.userId === uid ? { ...current, role: null } : current
      );
      throw error;
    }

    setMembership(
      data
        ? {
            userId: uid,
            familyId: data.family_id,
            name: (data.families as unknown as { name: string } | null)?.name ?? "",
            role: data.role === "owner" || data.role === "member" ? data.role : null,
          }
        : null
    );

    if (data) await load(data.family_id);
  }

  async function refreshFamilyName() {
    const { data, error } = await supabase
      .from("families")
      .select("name")
      .eq("id", family)
      .single();
    if (error || typeof data?.name !== "string") throw error ?? new Error();
    setMembership((current) =>
      activeUserId.current === userId &&
      current?.userId === userId && current.familyId === family
        ? { ...current, name: data.name }
        : current
    );
  }

  async function run(fn: () => Promise<void>) {
    B(true);
    M("");

    try {
      await fn();
    } catch (e) {
      M((e as { message?: string })?.message || String(e));
    } finally {
      B(false);
    }
  }

  // 初期化
  useEffect(() => {
    const c = Number(localStorage.getItem("rikka-columns"));
    if ([2, 3, 4].includes(c)) C(c);

    supabase.auth.getSession().then(async ({ data }) => {
      try {
        const uid = data.session?.user.id;
        if (uid && (activeUserId.current === undefined || activeUserId.current === uid)) {
          activeUserId.current = uid;
          setUserId(uid);
          await familyLoad(uid);
        }
      } catch (e) {
        M((e as { message?: string })?.message || String(e));
      } finally {
        L(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_e, s) => {
      const uid = s?.user.id ?? "";
      activeUserId.current = uid;
      setUserId(uid);

      if (!s) {
        setMembership(null);
        I("");
        SB([]);
        SL([]);
        SA([]);
        SG([]);
        ST([]);
        SK([]);
        SGL([]);
        SBest([]);
        SAl([]);
        SF(empty);
        AI([]);
        GI([]);
        SR([]);
        ED("");
        LE(null);
        V("shelf");
        S("");
        SC(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  
  // 書誌検索
  async function lookup(value: string, isbn = false) {
    await run(async () => {
      SR([]);

      const input = isbn
        ? cleanIsbn(value)
        : value.trim();

      if (!input) {
        throw Error("検索条件を入力してください");
      }

      SI(isbn ? input : "");

      if (isbn) {
        change("isbn", input);

        const { data, error } = await supabase
          .from("books")
          .select("*")
          .eq("family_id", family);

        if (error) throw error;

        const existing = (data as Book[]).find(
          (b) =>
            b.id !== edit &&
            cleanIsbn(b.isbn || "") === input
        );

        if (existing && !edit) {
          SB((old) => [
            ...old.filter((b) => b.id !== existing.id),
            existing,
          ]);

          SC(false);
          M("この本はすでに登録されています");
          return;
        }
      }

      const r = await fetch(
        "/api/books?" +
          new URLSearchParams({
            [isbn ? "isbn" : "q"]: input,
          })
      );

      const d = await r.json();

      if (!r.ok) throw Error(d.error);

      const found: Volume[] = (d.items || [])
        .map((x: { volumeInfo: Volume }) => x.volumeInfo)
        .filter(Boolean);

      SR(found);

      if (!found.length) {
        M("見つかりません。手入力できます。");
      }
    });
  }



  // ISBNバーコード読み取り
  useEffect(() => {
    if (!scanner || !video.current) return;

    let stopped = false;
    let done = false;
    let controls: { stop: () => void } | undefined;

    import("@zxing/browser")
      .then(async ({ BrowserMultiFormatReader }) => {
        if (stopped) return;

        controls =
          await new BrowserMultiFormatReader()
            .decodeFromVideoDevice(
              undefined,
              video.current!,
              (r) => {
                const s = r?.getText() || "";

                if (
                  !stopped &&
                  !done &&
                  /^(978|979)\d{10}$/.test(s) &&
                  s.split("").reduce(
                    (sum, n, i) =>
                      sum + Number(n) * (i % 2 ? 3 : 1),
                    0
                  ) % 10 === 0
                ) {
                  done = true;
                  change("isbn", s);
                  SC(false);
                  void lookup(s, true);
                }
              }
            );

        if (stopped) controls.stop();
      })
      .catch(() => {
        if (!stopped) {
          M("カメラを起動できませんでした");
          SC(false);
        }
      });

    return () => {
      stopped = true;
      controls?.stop();
    };
  }, [scanner]);

  
  function choose(v: Volume) {
    const d = v.publishedDate || "";

    SF((f) => ({
      ...f,
      title: v.title || "",
      author: (v.authors || []).join("、"),
      publisher: v.publisher || "",
      publication_date:
        /^\d{4}$/.test(d)
          ? d + "-01-01"
          : /^\d{4}-\d{2}$/.test(d)
            ? d + "-01"
            : /^\d{4}-\d{2}-\d{2}$/.test(d)
              ? d
              : "",
      isbn:
        v.industryIdentifiers?.find(
          (x) => x.type === "ISBN_13"
        )?.identifier || searchedIsbn,
      cover_url: (
        v.imageLinks?.thumbnail ||
        v.imageLinks?.smallThumbnail ||
        ""
      ).replace(/^http:/, "https:"),
    }));

    const names = v.suggestedGenres || [];

    GI(
      genres
        .filter((g) => names.includes(g.name))
        .map((g) => g.id)
    );

    AI([]);
    SR([]);
    SC(false);
  }



  // 登録・編集画面
  
  function open(b?: Book) {
    SC(false);
    ED(b?.id || "");
    M("");

    SF(
      b
        ? {
            title: b.title,
            author: b.author,
            publisher: b.publisher || "",
            publication_date: b.publication_date || "",
            isbn: b.isbn || "",
            cover_url: b.cover_url || "",
            favorite_reason: b.favorite_reason || "",
            label_id: b.label_id || "",
          }
        : empty
    );

    AI(
      b
        ? links
            .filter((x) => x.book_id === b.id)
            .map((x) => x.author_id)
        : []
    );

    GI(
      b
        ? gl
            .filter((x) => x.book_id === b.id)
            .map((x) => x.genre_id)
        : []
    );

    SR([]);
    SS("");
    SI("");
    WL(false);
    LFo(blankLog());
    LE(null);
    RK((n) => n + 1);

    V("register");
    window.scrollTo(0, 0);
  }



  // マスター登録
  async function master(table: string, name: string) {
    const n = name.trim();
    if (!n) throw Error("名称を入力してください");

    const { data, error } = await supabase
      .from(table)
      .upsert(
        { family_id: family, name: n },
        { onConflict: "family_id,name" }
      )
      .select("id,name")
      .single();

    if (error) throw error;
    return data as Master;
  }

  // 本の保存
  
  async function save() {
    if (busy) return;

    await run(async () => {
      if (duplicate) {
        throw Error("この本はすでに登録されています");
      }

      if (!form.title.trim()) {
        throw Error("書名は必須です");
      }

      const isbn = cleanIsbn(form.isbn);

      if (
        isbn &&
        (
          !/^(978|979)\d{10}$/.test(isbn) ||
          isbn.split("").reduce(
            (sum, n, i) =>
              sum + Number(n) * (i % 2 ? 3 : 1),
            0
          ) % 10 !== 0
        )
      ) {
        throw Error("正しいISBN-13を入力してください");
      }

      if (!edit && withLog && !logForm.read_on) {
        throw Error("読了日を入力してください");
      }

      let ids = [...authorIds];

      if (!ids.length) {
        for (const name of form.author
          .split("、")
          .map((s) => s.trim())
          .filter(Boolean)) {
          const existing =
            authors.find(
              (a) => norm(a.name) === norm(name)
            )?.id ||
            aliases.find(
              (a) => norm(a.name) === norm(name)
            )?.author_id;

          ids.push(
            existing || (await master("authors", name)).id
          );
        }
      }

      ids = [...new Set(ids)];

      if (!ids.length) {
        throw Error("著者は必須です");
      }

      const { data: all, error: ae } = await supabase
        .from("authors")
        .select("id,name")
        .eq("family_id", family);

      if (ae) throw ae;

      const values = {
        ...form,
        title: form.title.trim(),
        author: ids
          .map((id) => all.find((a) => a.id === id)?.name)
          .filter(Boolean)
          .join("、"),
        publisher: form.publisher.trim() || null,
        publication_date: form.publication_date || null,
        isbn: isbn || null,
        cover_url: form.cover_url || null,
        label_id: form.label_id || null,
        favorite_reason: form.favorite_reason || null,
      };

      const { data, error } = await supabase.rpc(
        "save_shelf_book_v2",
        {
          p_family: family,
          p_book: edit || null,
          p_values: values,
          p_authors: ids,
          p_genres: genreIds,
          p_reading_log:
            !edit && withLog
              ? {
                  read_on: logForm.read_on,
                  reading_method: logForm.reading_method,
                  favorite_quote:
                    logForm.favorite_quote.trim() || null,
                  comment:
                    logForm.comment.trim() || null,
                }
              : null,
        }
      );

      if (error) {
        if (error.message.includes("登録済み")) {
          await load(family);
        }

        throw error;
      }

      S(data);
      SC(false);
      LE(null);
      V(edit ? "detail" : "complete");
      M("保存しました");

      window.scrollTo(0, 0);

      await load(family);
    });
  }



  async function updateBook(values: object) {
    if (!book) return;

    await run(async () => {
      const { error } = await supabase
        .from("books")
        .update({
          ...values,
          updated_at: new Date().toISOString(),
        })
        .eq("id", book.id)
        .eq("family_id", family);

      if (error) throw error;
      await load(family);
    });
  }

  const bookLogs = (id: string) =>
    logs.filter((l) => l.book_id === id);

  const latest = (id: string) =>
    bookLogs(id)
      .map((l) => l.read_on)
      .sort()
      .reverse()[0] || "";

  // 検索・絞り込み・並び替え
  const visible = books
    .filter((b) => {
      const aa = links
        .filter((x) => x.book_id === b.id)
        .map((x) => x.author_id);

      const names = [
        b.title,
        b.author,
        ...aliases
          .filter((a) => aa.includes(a.author_id))
          .map((a) => a.name),
      ];

      return (
        (!query ||
          names.some((n) => norm(n).includes(norm(query)))) &&
        (!af || aa.includes(af)) &&
        (!pf || b.publisher === pf) &&
        (!gf ||
          gl.some(
            (x) => x.book_id === b.id && x.genre_id === gf
          )) &&
        (!lf || b.label_id === lf) &&
        ((!yf && !ag) ||
          bookLogs(b.id).some(
            (l) =>
              (!yf || l.read_on.slice(0, 4) === yf) &&
              (!ag || String(age(l.read_on)) === ag)
          )) &&
        (view !== "favorite" || b.is_favorite) &&
        (view !== "best" ||
          best.some((x) => x.book_id === b.id)) &&
        (view !== "review" || bookLogs(b.id).length > 0)
      );
    })
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title, "ja")
        : sort === "author"
          ? a.author.localeCompare(b.author, "ja")
          : sort === "read"
            ? latest(b.id).localeCompare(latest(a.id))
            : b.created_at.localeCompare(a.created_at)
    );

  const cover = (b: {
    cover_url: string | null;
    title: string;
  }) =>
    b.cover_url ? (
      <img
        src={b.cover_url}
        alt={b.title}
        loading="lazy"
      />
    ) : (
      <div className={styles.placeholder}>
        {b.title || "表紙なし"}
      </div>
    );

  const select = (
    value: string,
    set: (s: string) => void,
    items: Master[],
    label: string
  ) => (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">{label}</option>
      {items.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
      ))}
    </select>
  );

  const options = (items: string[]) =>
    [...new Set(items)]
      .sort()
      .map((name) => ({ id: name, name }));

  const nav = (v: string) => {
    SC(false);
    LE(null);
    M("");
    V(v);
    window.scrollTo(0, 0);
  };

  if (loading) {
    return <p>読み込み中...</p>;
  }

  return (
    <>
      <header>
        <h1>六花の本棚</h1>

        {userId && (
          <button
            onClick={() => {
              nav("shelf");
              void run(async () => {
                const { error } = await supabase.auth.signOut();
                if (error) throw error;
              });
            }}
          >
            ログアウト
          </button>
        )}
      </header>

      {message && (
        <p role="status" className={styles.notice}>
          {message}
        </p>
      )}

      {!userId ? (
        <section>
          <input
            type="email"
            placeholder="メールアドレス"
            value={email}
            onChange={(e) => E(e.target.value)}
          />

          <input
            type="password"
            placeholder="パスワード"
            value={password}
            onChange={(e) => P(e.target.value)}
          />

          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { data, error } =
                  await supabase.auth.signInWithPassword({
                    email,
                    password,
                  });

                if (error) throw error;
                await familyLoad(data.user.id);
              })
            }
          >
            ログイン
          </button>

          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { data, error } =
                  await supabase.auth.signUp({
                    email,
                    password,
                  });

                if (error) throw error;

                if (data.session && data.user) {
                  await familyLoad(data.user.id);
                } else {
                  M("確認メールをご確認ください");
                }
              })
            }
          >
            新規登録
          </button>
        </section>
      ) : !family ? (
        <section>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { error } = await supabase.rpc(
                  "create_family",
                  { p_name: "六花の本棚" }
                );

                if (error) throw error;

                const { data } = await supabase.auth.getUser();
                if (data.user) await familyLoad(data.user.id);
              })
            }
          >
            家族本棚を作成
          </button>

          <input
            placeholder="招待コード"
            value={invite}
            onChange={(e) => I(e.target.value)}
          />

          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { error } = await supabase.rpc(
                  "join_family",
                  { p_invite_code: invite.trim() }
                );

                if (error) throw error;

                const { data } = await supabase.auth.getUser();
                if (data.user) await familyLoad(data.user.id);
              })
            }
          >
            参加
          </button>
        </section>
      ) : (
        <>
          <small className={styles.familyName}>{familyName}</small>

          {/* 本棚・お気に入り・振り返り */}
          {["shelf", "favorite", "best", "review"].includes(
            view
          ) && (
            <>
              <h2>
                {
                  ({
                    shelf: "本棚",
                    favorite: "六花の100冊",
                    best: "作者別ベスト",
                    review: "振り返り",
                  } as Record<string, string>)[view]
                }
              </h2>

              {view === "review" && (
                <p>
                  読書記録 {logs.length}回・読んだ本{" "}
                  {new Set(logs.map((l) => l.book_id)).size}冊
                </p>
              )}

              <input
                placeholder="書名・著者名で検索"
                value={query}
                onChange={(e) => Q(e.target.value)}
              />

              <details open={view === "review" || undefined}>
                <summary>絞り込み・並び替え</summary>

                <div className={styles.filters}>
                  {select(af, AF, authors, "すべての著者")}

                  {select(
                    pf,
                    PF,
                    options(
                      books
                        .map((b) => b.publisher || "")
                        .filter(Boolean)
                    ),
                    "出版社"
                  )}

                  {select(gf, GF, genres, "ジャンル")}
                  {select(lf, LF, labels, "レーベル")}

                  {select(
                    yf,
                    YF,
                    options(logs.map((l) => l.read_on.slice(0, 4))),
                    "読了年"
                  )}

                  {select(
                    ag,
                    AG,
                    options(
                      logs
                        .filter((l) => age(l.read_on) >= 0)
                        .map((l) => String(age(l.read_on)))
                    ).map((a) => ({
                      ...a,
                      name: a.name + "歳",
                    })),
                    "年齢"
                  )}

                  <select
                    value={sort}
                    onChange={(e) => SO(e.target.value)}
                  >
                    <option value="new">登録順</option>
                    <option value="read">読了日順</option>
                    <option value="title">書名順</option>
                    <option value="author">著者順</option>
                  </select>

                  <button
                    onClick={() => {
                      Q("");
                      AF("");
                      PF("");
                      GF("");
                      LF("");
                      YF("");
                      AG("");
                    }}
                  >
                    解除
                  </button>
                </div>
              </details>

              <div className={styles.line}>
                <span>{visible.length}冊</span>

                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    aria-pressed={cols === n}
                    onClick={() => {
                      C(n);
                      localStorage.setItem(
                        "rikka-columns",
                        String(n)
                      );
                    }}
                  >
                    {n}列
                  </button>
                ))}
              </div>

              {!visible.length && <p>該当する本がありません。</p>}

              <div
                className={styles.grid}
                style={{
                  gridTemplateColumns:
                    `repeat(${cols}, minmax(0, 1fr))`,
                }}
              >
                {visible.map((b) => (
                  <button
                    className={styles.tile}
                    key={b.id}
                    onClick={() => {
                      S(b.id);
                      nav("detail");
                    }}
                  >
                    {cover(b)}
                    <strong>{b.title}</strong>
                    <small>{b.author}</small>

                    <span>
                      {b.is_favorite ? "♥ " : ""}
                      {best.some((x) => x.book_id === b.id)
                        ? "★"
                        : ""}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          
          {/* 本の登録・編集 */}
          {view === "register" && (
            <BookRegistration
              key={registrationKey}
              edit={Boolean(edit)}
              busy={busy}
              form={form}
              change={change}
              authors={authors}
              genres={genres}
              labels={labels}
              authorIds={authorIds}
              genreIds={genreIds}
              setAuthorIds={AI}
              setGenreIds={GI}
              scanner={scanner}
              setScanner={SC}
              video={video}
              search={search}
              setSearch={SS}
              results={results}
              lookup={lookup}
              choose={choose}
              reading={withLog}
              setReading={WL}
              logForm={logForm}
              setLogForm={LFo}
              duplicate={duplicate}
              openDuplicate={(id) => {
                SC(false);
                S(id);
                M("");
                LFo(blankLog());
                LE("");
                V("detail");
                window.scrollTo(0, 0);
              }}
              save={save}
              cancel={() =>
                nav(edit ? "detail" : "shelf")
              }
            />
          )}

          {/* 登録完了 */}
          {view === "complete" && (
            <section>
              <h2>登録完了！</h2>

              {book && (
                <>
                  <div className={styles.cover}>
                    {cover(book)}
                  </div>

                  <h3>{book.title}</h3>
                  <p>{book.author}</p>
                </>
              )}

              <p>
                {withLog
                  ? "本と読書記録を登録しました。"
                  : "本棚に追加しました。"}
              </p>

              <button
                className={styles.primary}
                disabled={busy}
                onClick={() => open()}
              >
                続けて本を登録する
              </button>

              {book && !withLog && (
                <button
                  disabled={busy}
                  onClick={() => {
                    M("");
                    LFo(blankLog());
                    LE("");
                    V("detail");
                    window.scrollTo(0, 0);
                  }}
                >
                  読書記録を追加する
                </button>
              )}

              <button
                disabled={busy || !book}
                onClick={() => nav("detail")}
              >
                本の詳細を見る
              </button>

              <button
                disabled={busy}
                onClick={() => nav("shelf")}
              >
                本棚に戻る
              </button>
            </section>
          )}


          

          {/* 本の詳細 */}
          {view === "detail" && book && (
            <section>
              <button onClick={() => nav("shelf")}>
                ← 本棚
              </button>

              <div className={styles.cover}>
                {cover(book)}
              </div>

              <h2>{book.title}</h2>
              <p>{book.author}</p>

              <button
                disabled={busy}
                onClick={() => {
                  LE("");
                  LFo(blankLog());
                }}
              >
                ＋ 読書記録
              </button>

              <button
                disabled={busy}
                aria-pressed={book.is_favorite}
                onClick={() =>
                  updateBook({
                    is_favorite: !book.is_favorite,
                  })
                }
              >
                {book.is_favorite
                  ? "♥ 100冊から外す"
                  : "♡ 100冊に追加"}
              </button>

              {links
                .filter((x) => x.book_id === book.id)
                .map((x) => {
                  const active = best.some(
                    (b) =>
                      b.author_id === x.author_id &&
                      b.book_id === book.id
                  );

                  return (
                    <button
                      key={x.author_id}
                      disabled={busy}
                      aria-pressed={active}
                      onClick={() =>
                        run(async () => {
                          const r = active
                            ? await supabase
                                .from("author_best_books")
                                .delete()
                                .eq("family_id", family)
                                .eq("author_id", x.author_id)
                                .eq("book_id", book.id)
                            : await supabase
                                .from("author_best_books")
                                .upsert(
                                  {
                                    family_id: family,
                                    author_id: x.author_id,
                                    book_id: book.id,
                                  },
                                  {
                                    onConflict:
                                      "family_id,author_id",
                                  }
                                );

                          if (r.error) throw r.error;
                          await load(family);
                        })
                      }
                    >
                      {active ? "★" : "☆"}{" "}
                      {
                        authors.find(
                          (a) => a.id === x.author_id
                        )?.name
                      }
                      のベスト
                    </button>
                  );
                })}

              {/* 読書履歴フォーム */}
              {logEdit !== null && (
                <section>
                  <label>
                    読了日
                    <input
                      type="date"
                      value={logForm.read_on}
                      onChange={(e) =>
                        LFo((f) => ({
                          ...f,
                          read_on: e.target.value,
                        }))
                      }
                    />
                  </label>

                  <select
                    value={logForm.reading_method}
                    onChange={(e) =>
                      LFo((f) => ({
                        ...f,
                        reading_method:
                          e.target.value as Log["reading_method"],
                      }))
                    }
                  >
                    <option value="read_to">
                      読んでもらった
                    </option>
                    <option value="read">
                      自分で読んだ
                    </option>
                  </select>

                  <textarea
                    placeholder="好きな一文"
                    value={logForm.favorite_quote}
                    onChange={(e) =>
                      LFo((f) => ({
                        ...f,
                        favorite_quote: e.target.value,
                      }))
                    }
                  />

                  <textarea
                    placeholder="コメント"
                    value={logForm.comment}
                    onChange={(e) =>
                      LFo((f) => ({
                        ...f,
                        comment: e.target.value,
                      }))
                    }
                  />

                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        if (!logForm.read_on) {
                          throw Error(
                            "読了日を入力してください"
                          );
                        }

                        const values = {
                          ...logForm,
                          family_id: family,
                          book_id: book.id,
                          favorite_quote:
                            logForm.favorite_quote.trim() || null,
                          comment:
                            logForm.comment.trim() || null,
                        };

                        const r = logEdit
                          ? await supabase
                              .from("reading_logs")
                              .update({
                                ...values,
                                updated_at:
                                  new Date().toISOString(),
                              })
                              .eq("id", logEdit)
                              .eq("family_id", family)
                          : await supabase
                              .from("reading_logs")
                              .insert(values);

                        if (r.error) throw r.error;

                        LE(null);
                        await load(family);
                        M("読書記録を保存しました");
                      })
                    }
                  >
                    保存
                  </button>

                  <button onClick={() => LE(null)}>
                    キャンセル
                  </button>
                </section>
              )}

              {/* 読書履歴 */}
              <h3>読書履歴（{bookLogs(book.id).length}回）</h3>

              {bookLogs(book.id)
                .sort((a, b) =>
                  b.read_on.localeCompare(a.read_on)
                )
                .map((l) => (
                  <article key={l.id}>
                    <strong>
                      {l.read_on}{" "}
                      {age(l.read_on) >= 0
                        ? `（${age(l.read_on)}歳）`
                        : ""}
                    </strong>

                    <p>
                      {l.reading_method === "read"
                        ? "自分で読んだ"
                        : "読み聞かせ"}
                    </p>

                    {l.favorite_quote && (
                      <p>好きな一文：{l.favorite_quote}</p>
                    )}

                    {l.comment && (
                      <p>コメント：{l.comment}</p>
                    )}

                    <button
                      onClick={() => {
                        LE(l.id);
                        LFo({
                          read_on: l.read_on,
                          reading_method: l.reading_method,
                          favorite_quote:
                            l.favorite_quote || "",
                          comment: l.comment || "",
                        });
                      }}
                    >
                      履歴を編集
                    </button>
                  </article>
                ))}

              <h3>書誌情報</h3>
              <p>出版社：{book.publisher || "—"}</p>
              <p>出版日：{book.publication_date || "—"}</p>
              <p>ISBN：{book.isbn || "—"}</p>

              <p>
                レーベル：
                {labels.find((l) => l.id === book.label_id)
                  ?.name || "—"}
              </p>

              <p>
                ジャンル：
                {genres
                  .filter((g) =>
                    gl.some(
                      (x) =>
                        x.book_id === book.id &&
                        x.genre_id === g.id
                    )
                  )
                  .map((g) => g.name)
                  .join("、") || "—"}
              </p>

              {book.favorite_reason && (
                <p>
                  お気に入りの理由：{book.favorite_reason}
                </p>
              )}

              <button onClick={() => open(book)}>
                編集
              </button>

              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "この本と読書履歴を削除しますか？"
                    )
                  ) {
                    void run(async () => {
                      const { error } = await supabase
                        .from("books")
                        .delete()
                        .eq("family_id", family)
                        .eq("id", book.id);

                      if (error) throw error;

                      await load(family);
                      S("");
                      nav("shelf");
                    });
                  }
                }}
              >
                削除
              </button>
            </section>
          )}

          {view === "settings" && currentMembership && (
            <FamilyManagement
              key={`${userId}:${family}`}
              supabase={supabase}
              familyId={family}
              familyName={familyName}
              role={currentMembership.role}
              refreshFamilyName={refreshFamilyName}
            />
          )}

          {/* マスター管理 */}
          {view === "settings" && (
            <section>
              <h2>マスター管理</h2>

              {[
                {
                  table: "authors",
                  title: "著者",
                  value: newAuthor,
                  set: NA,
                  items: authors,
                },
                {
                  table: "genres",
                  title: "ジャンル",
                  value: newGenre,
                  set: NG,
                  items: genres,
                },
                {
                  table: "labels",
                  title: "レーベル",
                  value: newLabel,
                  set: NL,
                  items: labels,
                },
              ].map((x) => (
                <article key={x.table}>
                  <h3>{x.title}</h3>

                  <p>
                    {x.items.map((a) => a.name).join("、")}
                  </p>

                  <input
                    placeholder={x.title + "を入力"}
                    value={x.value}
                    onChange={(e) => x.set(e.target.value)}
                  />

                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await master(x.table, x.value);
                        x.set("");
                        await load(family);
                      })
                    }
                  >
                    追加
                  </button>
                </article>
              ))}

              <h3>著者の別名</h3>

              {select(
                aliasAuthor,
                AA,
                authors,
                "著者を選択"
              )}

              <input
                placeholder="別名"
                value={alias}
                onChange={(e) => AL(e.target.value)}
              />

              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    if (!aliasAuthor || !alias.trim()) {
                      throw Error(
                        "著者と別名を入力してください"
                      );
                    }

                    const { error } = await supabase
                      .from("author_aliases")
                      .insert({
                        family_id: family,
                        author_id: aliasAuthor,
                        name: alias.trim(),
                      });

                    if (error) throw error;

                    AL("");
                    await load(family);
                  })
                }
              >
                別名を登録
              </button>

              {aliases.map((a) => (
                <p key={a.name}>
                  {a.name} →{" "}
                  {
                    authors.find(
                      (x) => x.id === a.author_id
                    )?.name
                  }
                </p>
              ))}
            </section>
          )}

          {/* 下部ナビゲーション */}
          <nav className={styles.nav}>
            <button
              aria-pressed={view === "shelf"}
              onClick={() => nav("shelf")}
            >
              本棚
            </button>

            <button
              aria-pressed={view === "register"}
              onClick={() => open()}
            >
              ＋登録
            </button>

            <button
              aria-pressed={view === "review"}
              onClick={() => nav("review")}
            >
              振り返り
            </button>

            <button
              aria-pressed={view === "favorite"}
              onClick={() => nav("favorite")}
            >
              100冊
            </button>

            <button
              aria-pressed={view === "best"}
              onClick={() => nav("best")}
            >
              ベスト
            </button>

            <button
              aria-pressed={view === "settings"}
              onClick={() => nav("settings")}
            >
              設定
            </button>
          </nav>
        </>
      )}
    </>
  );
}

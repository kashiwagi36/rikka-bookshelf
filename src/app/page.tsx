
"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Book = {
  id: string;
  title: string;
  author: string;
  publisher: string | null;
  publication_date: string | null;
  isbn: string | null;
  cover_url: string | null;
  is_favorite: boolean;
  is_author_best: boolean;
  favorite_reason: string | null;
};

type ReadingLog = {
  id: string;
  book_id: string;
  read_on: string;
  reading_method: "read" | "read_to";
  favorite_quote: string | null;
  comment: string | null;
};

const getToday = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset();

  return new Date(now.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 10);
};

export default function Home() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [familyName, setFamilyName] = useState("");
  const [inviteCode, setInviteCode] = useState("");

  const [loading, setLoading] = useState(true);
  const [familyLoading, setFamilyLoading] = useState(false);

  const [books, setBooks] = useState<Book[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
const [gridColumns, setGridColumns] = useState(2);
  const [booksLoading, setBooksLoading] = useState(false);
  const [bookSaving, setBookSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [publisher, setPublisher] = useState("");
  const [publicationDate, setPublicationDate] = useState("");
  const [isbn, setIsbn] = useState("");
  const [coverUrl, setCoverUrl] = useState("");

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [editingBookId, setEditingBookId] = useState<string | null>(null);

  const [readingLogs, setReadingLogs] = useState<ReadingLog[]>([]);
  const [readingFormBookId, setReadingFormBookId] = useState<string | null>(
    null
  );
  const [readingLogSaving, setReadingLogSaving] = useState(false);
  const [editingReadingLogId, setEditingReadingLogId] = useState<string | null>(
    null
  );

  const [readOn, setReadOn] = useState(getToday());
  const [readingMethod, setReadingMethod] = useState<"read" | "read_to">(
    "read_to"
  );
  const [favoriteQuote, setFavoriteQuote] = useState("");
  const [readingComment, setReadingComment] = useState("");

  // ISBNスキャナー
  const startScanner = () => {
    setScannerError("");
    setIsScannerOpen(true);
  };

  useEffect(() => {
    if (!isScannerOpen || !videoRef.current) return;

    let cancelled = false;
    let controls: { stop: () => void } | undefined;

    const startCamera = async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();

        const scannerControls = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current!,
          (result) => {
            if (result && !cancelled) {
              setIsbn(result.getText());
              setIsScannerOpen(false);
              setMessage("ISBNを読み取りました！");
            }
          }
        );

        if (cancelled) {
          scannerControls.stop();
        } else {
          controls = scannerControls;
        }
      } catch {
        if (!cancelled) {
          setScannerError(
            "カメラを起動できませんでした。カメラの使用を許可してください。"
          );
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, [isScannerOpen]);

  // ISBNから書誌情報を取得
  const lookupBookByIsbn = async () => {
    const cleanIsbn = isbn.replace(/[^0-9Xx]/g, "");

    if (!cleanIsbn) {
      setMessage("ISBNを入力してください。");
      return;
    }

    setMessage("書誌情報を検索中...");

    try {
      const response = await fetch(
        `/api/books?isbn=${encodeURIComponent(cleanIsbn)}`
      );

      if (!response.ok) {
        const errorText = await response.text();

        throw new Error(
          `HTTP ${response.status}: ${response.statusText} / ${errorText}`
        );
      }

      const data = await response.json();
      const book = data.items?.[0]?.volumeInfo;

      console.log("Google Books書誌情報:", book);
      console.log("Google Books画像情報:", book?.imageLinks);

      if (!book) {
        setMessage(
          "書誌情報が見つかりませんでした。手動で入力してください。"
        );
        return;
      }

      setTitle(book.title ?? "");
      setAuthor(book.authors?.join("、") ?? "");
      setPublisher(book.publisher ?? "");

      const imageUrl =
        book.imageLinks?.thumbnail ??
        book.imageLinks?.smallThumbnail ??
        "";

      setCoverUrl(imageUrl.replace("http://", "https://"));

      setPublicationDate(
        book.publishedDate?.length === 10
          ? book.publishedDate
          : book.publishedDate?.length === 7
            ? `${book.publishedDate}-01`
            : book.publishedDate?.length === 4
              ? `${book.publishedDate}-01-01`
              : ""
      );

      setMessage("書誌情報を取得しました。内容を確認してください！");
    } catch (error) {
      console.error("書誌情報取得エラー:", error);

      setMessage(
        "書誌情報の取得に失敗しました：" +
          (error instanceof Error ? error.message : String(error))
      );
    }
  };

  // 本の入力フォームをリセット
  const resetBookForm = () => {
    setEditingBookId(null);
    setTitle("");
    setAuthor("");
    setPublisher("");
    setPublicationDate("");
    setIsbn("");
    setCoverUrl("");
  };

  // 読書履歴フォームをリセット
  const resetReadingForm = () => {
    setReadingFormBookId(null);
    setEditingReadingLogId(null);
    setReadOn(getToday());
    setReadingMethod("read_to");
    setFavoriteQuote("");
    setReadingComment("");
  };

  // 読書履歴を取得
  const loadReadingLogs = async (id: string, bookIds: string[]) => {
    if (bookIds.length === 0) {
      setReadingLogs([]);
      return;
    }

    const { data, error } = await supabase
      .from("reading_logs")
      .select("id, book_id, read_on, reading_method, favorite_quote, comment")
      .eq("family_id", id)
      .in("book_id", bookIds)
      .order("read_on", { ascending: false });

    if (error) {
      setMessage("読書履歴の取得に失敗しました：" + error.message);
    } else {
      setReadingLogs((data ?? []) as ReadingLog[]);
    }
  };

  // 本棚を取得
  const loadBooks = async (id: string) => {
    setBooksLoading(true);

    const { data, error } = await supabase
      .from("books")
      .select(
        "id, title, author, publisher, publication_date, isbn, cover_url, is_favorite, is_author_best, favorite_reason"
      )
      .eq("family_id", id)
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("本の取得に失敗しました：" + error.message);
    } else {
      const loadedBooks = (data ?? []) as Book[];

      setBooks(loadedBooks);

      await loadReadingLogs(
        id,
        loadedBooks.map((book) => book.id)
      );
    }

    setBooksLoading(false);
  };

  // 家族本棚を取得
  const loadFamily = async () => {
    const { data, error } = await supabase
      .from("family_members")
      .select("family_id, families(name)")
      .limit(1)
      .maybeSingle();

    if (error) {
      setMessage("家族本棚の取得に失敗しました：" + error.message);
      return;
    }

    if (data) {
      const id = data.family_id;

      setFamilyId(id);

      const family = data.families as unknown as {
        name: string;
      } | null;

      setFamilyName(family?.name ?? "");

      await loadBooks(id);
    } else {
      setFamilyId(null);
      setFamilyName("");
      setBooks([]);
      setReadingLogs([]);
    }
  };

  // 初期化・ログイン状態の監視
  useEffect(() => {
    const initialize = async () => {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;

      setUserEmail(user?.email ?? null);

      if (user) {
        await loadFamily();
      }

      setLoading(false);
    };

    initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;

      setUserEmail(user?.email ?? null);

      if (!user) {
        setFamilyId(null);
        setFamilyName("");
        setBooks([]);
        setReadingLogs([]);
        resetBookForm();
        resetReadingForm();
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // 家族本棚を作成
  const createFamily = async () => {
    setFamilyLoading(true);
    setMessage("");

    const { data, error } = await supabase.rpc("create_family", {
      p_name: "六花の本棚",
    });

    if (error) {
      setMessage("作成に失敗しました：" + error.message);
    } else {
      setFamilyId(data);
      setFamilyName("六花の本棚");
      setBooks([]);
      setReadingLogs([]);
      setMessage("家族本棚を作成しました！");
    }

    setFamilyLoading(false);
  };

  // 家族本棚に参加
  const joinFamily = async () => {
    if (!inviteCode.trim()) {
      setMessage("招待コードを入力してください。");
      return;
    }

    setFamilyLoading(true);
    setMessage("");

    const { data, error } = await supabase.rpc("join_family", {
      p_invite_code: inviteCode.trim(),
    });

    if (error) {
      setMessage("参加に失敗しました：" + error.message);
    } else {
      setFamilyId(data);
      await loadFamily();
      setInviteCode("");
      setMessage("家族本棚に参加しました！");
    }

    setFamilyLoading(false);
  };

  // 本を登録
  const addBook = async () => {
    if (!familyId) return;

    if (!title.trim() || !author.trim()) {
      setMessage("書名と著者は必須です。");
      return;
    }

    setBookSaving(true);
    setMessage("");

    const { error } = await supabase.from("books").insert({
      family_id: familyId,
      title: title.trim(),
      author: author.trim(),
      publisher: publisher.trim() || null,
      publication_date: publicationDate || null,
      isbn: isbn.trim() || null,
      cover_url: coverUrl || null,
    });

    if (error) {
      setMessage("本の登録に失敗しました：" + error.message);
    } else {
      resetBookForm();
      setMessage("本を登録しました！");
      await loadBooks(familyId);
    }

    setBookSaving(false);
  };

  // 本の編集画面を開く
  const startEditing = (book: Book) => {
    setEditingBookId(book.id);
    setTitle(book.title);
    setAuthor(book.author);
    setPublisher(book.publisher ?? "");
    setPublicationDate(book.publication_date ?? "");
    setIsbn(book.isbn ?? "");
    setCoverUrl(book.cover_url ?? "");
    setMessage("");
  };

  // 本の情報を更新
  const updateBook = async () => {
    if (!familyId || !editingBookId) return;

    if (!title.trim() || !author.trim()) {
      setMessage("書名と著者は必須です。");
      return;
    }

    setBookSaving(true);
    setMessage("");

    const { data, error } = await supabase
      .from("books")
      .update({
        title: title.trim(),
        author: author.trim(),
        publisher: publisher.trim() || null,
        publication_date: publicationDate || null,
        isbn: isbn.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", editingBookId)
      .eq("family_id", familyId)
      .select("id");

    if (error) {
      setMessage("更新に失敗しました：" + error.message);
    } else if (!data || data.length === 0) {
      setMessage(
        "更新できませんでした。権限または対象の本を確認してください。"
      );
    } else {
      resetBookForm();
      setMessage("本の情報を更新しました！");
      await loadBooks(familyId);
    }

    setBookSaving(false);
  };

  // お気に入り・作者別ベストを切り替え
const toggleBookFavorite = async (
  book: Book,
  field: "is_favorite" | "is_author_best"
) => {
  if (!familyId) return;

  const nextValue = !book[field];

  // 同じ著者の既存の作者別ベストを解除
  if (field === "is_author_best" && nextValue) {
    const { error: clearError } = await supabase
      .from("books")
      .update({
        is_author_best: false,
        updated_at: new Date().toISOString(),
      })
      .eq("family_id", familyId)
      .eq("author", book.author)
      .eq("is_author_best", true)
      .neq("id", book.id);

    if (clearError) {
      setMessage(
        "既存の作者別ベストの解除に失敗しました：" +
          clearError.message
      );
      return;
    }
  }

  const { data, error } = await supabase
    .from("books")
    .update({
      [field]: nextValue,
      updated_at: new Date().toISOString(),
    })
    .eq("id", book.id)
    .eq("family_id", familyId)
    .select("id");

  if (error) {
    setMessage("お気に入りの更新に失敗しました：" + error.message);
  } else if (!data || data.length === 0) {
    setMessage("更新できませんでした。");
  } else {
    setMessage(
      field === "is_author_best"
        ? "作者別ベストを更新しました！"
        : "六花の100冊を更新しました！"
    );

    await loadBooks(familyId);
  }
};


  // 本を削除
  const deleteBook = async (book: Book) => {
    if (!familyId) return;

    const confirmed = window.confirm(
      `「${book.title}」を削除しますか？`
    );

    if (!confirmed) return;

    const { data, error } = await supabase
      .from("books")
      .delete()
      .eq("id", book.id)
      .eq("family_id", familyId)
      .select("id");

    if (error) {
      setMessage("削除に失敗しました：" + error.message);
    } else if (!data || data.length === 0) {
      setMessage(
        "削除できませんでした。権限または対象の本を確認してください。"
      );
    } else {
      if (editingBookId === book.id) {
        resetBookForm();
      }

      if (readingFormBookId === book.id) {
        resetReadingForm();
      }

      setMessage("本を削除しました。");

      await loadBooks(familyId);
    }
  };

  // 読書履歴の追加画面を開く
  const openReadingForm = (bookId: string) => {
    resetReadingForm();
    setReadingFormBookId(bookId);
    setMessage("");
  };

  // 読書履歴の編集画面を開く
  const startEditingReadingLog = (log: ReadingLog) => {
    setReadingFormBookId(log.book_id);
    setEditingReadingLogId(log.id);
    setReadOn(log.read_on);
    setReadingMethod(log.reading_method);
    setFavoriteQuote(log.favorite_quote ?? "");
    setReadingComment(log.comment ?? "");
    setMessage("");
  };

  // 読書履歴を保存
  const saveReadingLog = async () => {
    if (!familyId || !readingFormBookId) return;

    if (!readOn) {
      setMessage("読了日を入力してください。");
      return;
    }

    setReadingLogSaving(true);
    setMessage("");

    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      setMessage("ログイン情報を取得できませんでした。");
      setReadingLogSaving(false);
      return;
    }

    const values = {
      family_id: familyId,
      book_id: readingFormBookId,
      read_on: readOn,
      reading_method: readingMethod,
      favorite_quote: favoriteQuote.trim() || null,
      comment: readingComment.trim() || null,
    };

    if (editingReadingLogId) {
      const { data, error } = await supabase
        .from("reading_logs")
        .update({
          ...values,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingReadingLogId)
        .eq("family_id", familyId)
        .select("id");

      if (error) {
        setMessage("読書履歴の更新に失敗しました：" + error.message);
      } else if (!data || data.length === 0) {
        setMessage(
          "更新できませんでした。権限または対象の履歴を確認してください。"
        );
      } else {
        resetReadingForm();
        setMessage("読書履歴を更新しました！");
        await loadBooks(familyId);
      }
    } else {
      const { error } = await supabase.from("reading_logs").insert({
        ...values,
        recorded_by: userData.user.id,
      });

      if (error) {
        setMessage("読書履歴の登録に失敗しました：" + error.message);
      } else {
        resetReadingForm();
        setMessage("読書履歴を登録しました！");
        await loadBooks(familyId);
      }
    }

    setReadingLogSaving(false);
  };

  // アカウント登録
  const signUp = async () => {
    setMessage("登録中...");

    const { error } = await supabase.auth.signUp({
      email,
      password,
    });

    setMessage(
      error
        ? error.message
        : "登録しました。メールを確認してください。"
    );
  };

  // ログイン
  const signIn = async () => {
    setMessage("ログイン中...");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("ログインしました！");
      await loadFamily();
    }
  };

  // ログアウト
  const signOut = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
    } else {
      setUserEmail(null);
      setFamilyId(null);
      setFamilyName("");
      setBooks([]);
      setReadingLogs([]);
      resetBookForm();
      resetReadingForm();
      setMessage("ログアウトしました。");
    }
  };

  if (loading) {
    return <main className="p-8">読み込み中...</main>;
  }

  // ログイン後の画面
  if (userEmail) {
    return (
      <main className="mx-auto max-w-md space-y-6 p-6">
        <h1 className="text-2xl font-bold">六花の本棚</h1>

        <p className="text-sm text-gray-600">
          ログイン中：{userEmail}
        </p>

        {familyId ? (
          <>
            <section className="rounded-lg border p-4">
              <h2 className="text-lg font-bold">家族本棚</h2>
              <p className="mt-2">{familyName}</p>
            </section>

            {/* 本の登録・編集フォーム */}
            <section className="space-y-3 rounded-lg border p-4">
              <h2 className="text-lg font-bold">
                {editingBookId ? "本の情報を編集" : "本を登録する"}
              </h2>

              <div>
                <label className="mb-1 block text-sm">書名 *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="本のタイトル"
                  className="w-full rounded border p-3"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm">著者 *</label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="著者名"
                  className="w-full rounded border p-3"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm">出版社</label>
                <input
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  placeholder="出版社名"
                  className="w-full rounded border p-3"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm">出版日</label>
                <input
                  type="date"
                  value={publicationDate}
                  onChange={(e) => setPublicationDate(e.target.value)}
                  className="w-full rounded border p-3"
                />
              </div>

              {!editingBookId && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={startScanner}
                    className="w-full rounded bg-green-600 p-3 text-white"
                  >
                    ISBNバーコードを読み取る
                  </button>

                  {isScannerOpen && (
                    <div className="space-y-2">
                      <video
                        ref={videoRef}
                        className="w-full rounded border"
                        autoPlay
                        muted
                        playsInline
                      />

                      <button
                        type="button"
                        onClick={() => setIsScannerOpen(false)}
                        className="w-full rounded border p-3"
                      >
                        カメラを閉じる
                      </button>
                    </div>
                  )}

                  {scannerError && (
                    <p className="text-sm text-red-600">
                      {scannerError}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm">ISBN</label>
                <input
                  type="text"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="ISBN"
                  className="w-full rounded border p-3"
                />

                <button
                  type="button"
                  onClick={lookupBookByIsbn}
                  className="mt-2 w-full rounded bg-green-600 p-3 text-white"
                >
                  ISBNから書誌情報を取得
                </button>

                {coverUrl && (
                  <div className="mt-3 rounded border bg-gray-50 p-3">
                    <p className="mb-2 text-sm font-bold">
                      表紙プレビュー（この本で合っていますか？）
                    </p>

                    <div className="flex gap-3">
                      <img
                        src={coverUrl}
                        alt="登録する本の表紙"
                        className="h-40 w-28 rounded object-contain"
                      />

                      <div className="min-w-0 text-sm">
                        <p className="font-bold">{title}</p>
                        <p className="mt-1 text-gray-600">{author}</p>
                        <p className="mt-1 text-gray-500">{publisher}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <button
                  onClick={editingBookId ? updateBook : addBook}
                  disabled={bookSaving}
                  className="w-full rounded bg-blue-600 p-3 text-white disabled:opacity-50"
                >
                  {bookSaving
                    ? "保存中..."
                    : editingBookId
                      ? "変更を保存"
                      : "本を登録する"}
                </button>

                {editingBookId && (
                  <button
                    onClick={resetBookForm}
                    className="w-full rounded border p-3"
                  >
                    編集をキャンセル
                  </button>
                )}
              </div>
            </section>

            {/* 本棚 */}
            <section className="space-y-3">
              <h2 className="text-lg font-bold">
                本棚（{books.length}冊）
              </h2>

              {booksLoading ? (
                <p>本を読み込み中...</p>
              ) : books.length === 0 ? (
                <p className="rounded border p-4 text-gray-500">
                  まだ本が登録されていません。
                </p>
              ) : (
                books.map((book) => {
                  const logs = readingLogs.filter(
                    (log) => log.book_id === book.id
                  );

                  return (
                    <article
                      key={book.id}
                      className="space-y-3 rounded-lg border p-4"
                    >
                      <div className="flex gap-3">
                        {book.cover_url ? (
                          <img
                            src={book.cover_url}
                            alt={`${book.title}の表紙`}
                            className="h-32 w-24 rounded object-cover"
                          />
                        ) : (
                          <div className="flex h-32 w-24 items-center justify-center rounded bg-gray-100 text-xs text-gray-400">
                            表紙なし
                          </div>
                        )}

                        <div className="min-w-0">
                          <h3 className="font-bold">{book.title}</h3>

                          <p className="mt-1 text-sm text-gray-600">
                            {book.author}
                          </p>

                          {book.publisher && (
                            <p className="mt-1 text-xs text-gray-500">
                              出版社：{book.publisher}
                            </p>
                          )}

                          {book.publication_date && (
                            <p className="mt-1 text-xs text-gray-500">
                              出版日：{book.publication_date}
                            </p>
                          )}

                          {book.isbn && (
                            <p className="mt-1 text-xs text-gray-500">
                              ISBN：{book.isbn}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* お気に入り・編集などのボタン */}
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() =>
                            toggleBookFavorite(book, "is_favorite")
                          }
                          className={`rounded px-4 py-2 text-sm ${
                            book.is_favorite
                              ? "bg-pink-600 text-white"
                              : "bg-pink-100 text-pink-800"
                          }`}
                        >
                          {book.is_favorite
                            ? "★ 六花の100冊"
                            : "☆ 100冊に追加"}
                        </button>

                        <button
                          onClick={() =>
                            toggleBookFavorite(book, "is_author_best")
                          }
                          className={`rounded px-4 py-2 text-sm ${
                            book.is_author_best
                              ? "bg-yellow-500 text-white"
                              : "bg-yellow-100 text-yellow-800"
                          }`}
                        >
                          {book.is_author_best
                            ? "★ 作者別ベスト"
                            : "☆ 作者別ベストに追加"}
                        </button>

                        <button
                          onClick={() => startEditing(book)}
                          className="rounded bg-blue-100 px-4 py-2 text-sm text-blue-800"
                        >
                          編集
                        </button>

                        <button
                          onClick={() => deleteBook(book)}
                          className="rounded bg-red-100 px-4 py-2 text-sm text-red-800"
                        >
                          削除
                        </button>

                        <button
                          onClick={() => openReadingForm(book.id)}
                          className="rounded bg-green-100 px-4 py-2 text-sm text-green-800"
                        >
                          読書記録を追加
                        </button>
                      </div>

                      {/* 読書履歴フォーム */}
                      {readingFormBookId === book.id && (
                        <section className="space-y-3 rounded-lg bg-gray-50 p-3">
                          <h4 className="font-bold">
                            {editingReadingLogId
                              ? "読書記録を編集"
                              : "読書記録を追加"}
                          </h4>

                          <div>
                            <label className="mb-1 block text-sm">
                              読了日 *
                            </label>
                            <input
                              type="date"
                              value={readOn}
                              onChange={(e) => setReadOn(e.target.value)}
                              className="w-full rounded border bg-white p-3"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-sm">
                              読み方
                            </label>
                            <select
                              value={readingMethod}
                              onChange={(e) =>
                                setReadingMethod(
                                  e.target.value as "read" | "read_to"
                                )
                              }
                              className="w-full rounded border bg-white p-3"
                            >
                              <option value="read">自分で読んだ</option>
                              <option value="read_to">読んでもらった</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-sm">
                              好きな一文（任意）
                            </label>
                            <textarea
                              value={favoriteQuote}
                              onChange={(e) =>
                                setFavoriteQuote(e.target.value)
                              }
                              placeholder="心に残った一文"
                              className="w-full rounded border bg-white p-3"
                              rows={3}
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-sm">
                              コメント（任意）
                            </label>
                            <textarea
                              value={readingComment}
                              onChange={(e) =>
                                setReadingComment(e.target.value)
                              }
                              placeholder="読んだときの感想など"
                              className="w-full rounded border bg-white p-3"
                              rows={3}
                            />
                          </div>

                          <button
                            onClick={saveReadingLog}
                            disabled={readingLogSaving}
                            className="w-full rounded bg-green-600 p-3 text-white disabled:opacity-50"
                          >
                            {readingLogSaving
                              ? "保存中..."
                              : editingReadingLogId
                                ? "変更を保存"
                                : "読書記録を登録"}
                          </button>

                          <button
                            onClick={resetReadingForm}
                            className="w-full rounded border bg-white p-3"
                          >
                            キャンセル
                          </button>
                        </section>
                      )}

                      {/* 読書履歴一覧 */}
                      <div className="border-t pt-3">
                        <h4 className="mb-2 text-sm font-bold">
                          読書履歴（{logs.length}回）
                        </h4>

                        {logs.length === 0 ? (
                          <p className="text-sm text-gray-500">
                            まだ読書履歴がありません。
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {logs.map((log) => (
                              <div
                                key={log.id}
                                className="rounded bg-gray-50 p-3"
                              >
                                <p className="text-sm font-bold">
                                  {log.read_on}
                                </p>

                                <p className="mt-1 text-sm text-gray-600">
                                  {log.reading_method === "read"
                                    ? "自分で読んだ"
                                    : "読んでもらった"}
                                </p>

                                {log.favorite_quote && (
                                  <div className="mt-2">
                                    <p className="text-xs font-bold text-gray-500">
                                      好きな一文
                                    </p>
                                    <p className="mt-1 whitespace-pre-wrap text-sm">
                                      {log.favorite_quote}
                                    </p>
                                  </div>
                                )}

                                {log.comment && (
                                  <div className="mt-2">
                                    <p className="text-xs font-bold text-gray-500">
                                      コメント
                                    </p>
                                    <p className="mt-1 whitespace-pre-wrap text-sm">
                                      {log.comment}
                                    </p>
                                  </div>
                                )}

                                <button
                                  onClick={() =>
                                    startEditingReadingLog(log)
                                  }
                                  className="mt-2 rounded bg-blue-100 px-3 py-2 text-xs text-blue-800"
                                >
                                  この履歴を編集
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </>
        ) : (
          <section className="space-y-4">
            <div className="rounded border p-4">
              <h2 className="mb-3 font-bold">
                新しい家族本棚を作成
              </h2>

              <button
                onClick={createFamily}
                disabled={familyLoading}
                className="w-full rounded bg-blue-600 p-3 text-white disabled:opacity-50"
              >
                家族本棚を作成
              </button>
            </div>

            <div className="rounded border p-4">
              <h2 className="mb-3 font-bold">
                既存の家族本棚に参加
              </h2>

              <input
                type="text"
                placeholder="招待コード"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                className="mb-3 w-full rounded border p-3"
              />

              <button
                onClick={joinFamily}
                disabled={familyLoading}
                className="w-full rounded bg-green-600 p-3 text-white disabled:opacity-50"
              >
                {familyLoading ? "処理中..." : "参加する"}
              </button>
            </div>
          </section>
        )}

        <button
          onClick={signOut}
          className="rounded bg-gray-800 px-4 py-2 text-white"
        >
          ログアウト
        </button>

        {message && (
          <p className="break-words text-sm">{message}</p>
        )}
      </main>
    );
  }

  // ログイン前の画面
  return (
    <main className="mx-auto max-w-md space-y-4 p-8">
      <h1 className="text-2xl font-bold">六花の本棚</h1>

      <input
        type="email"
        placeholder="メールアドレス"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="w-full rounded border p-3"
      />

      <input
        type="password"
        placeholder="パスワード"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded border p-3"
      />

      <button
        onClick={signIn}
        className="w-full rounded bg-blue-600 p-3 text-white"
      >
        ログイン
      </button>

      <button
        onClick={signUp}
        className="w-full rounded bg-gray-600 p-3 text-white"
      >
        新しいアカウントを作成
      </button>

      {message && (
        <p className="break-words text-sm">{message}</p>
      )}
    </main>
  );
}

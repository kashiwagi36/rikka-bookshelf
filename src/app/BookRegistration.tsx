
"use client";

import { useState } from "react";
import type { RefObject } from "react";
import styles from "./shelf.module.css";

export type Master = {
  id: string;
  name: string;
};

export type Volume = {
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

export type BookForm = {
  title: string;
  author: string;
  publisher: string;
  publication_date: string;
  isbn: string;
  cover_url: string;
  favorite_reason: string;
  label_id: string;
};

export type ReadingForm = {
  read_on: string;
  reading_method: "read" | "read_to";
  favorite_quote: string;
  comment: string;
};

type Props = {
  edit: boolean;
  busy: boolean;
  form: BookForm;
  change: (
    key: keyof BookForm,
    value: string
  ) => void;
  authors: Master[];
  genres: Master[];
  labels: Master[];
  authorIds: string[];
  genreIds: string[];
  setAuthorIds: (ids: string[]) => void;
  setGenreIds: (ids: string[]) => void;
  scanner: boolean;
  setScanner: (value: boolean) => void;
  video: RefObject<HTMLVideoElement | null>;
  search: string;
  setSearch: (value: string) => void;
  results: Volume[];
  lookup: (
    value: string,
    isbn?: boolean
  ) => Promise<void>;
  choose: (volume: Volume) => void;
  reading: boolean;
  setReading: (value: boolean) => void;
  logForm: ReadingForm;
  setLogForm: (value: ReadingForm) => void;
  duplicate: {
    id: string;
    title: string;
  } | undefined;
  openDuplicate: (id: string) => void;
  save: () => Promise<void>;
  cancel: () => void;
};

export default function BookRegistration(
  p: Props
) {
  const [method, setMethod] = useState<
    "menu" | "barcode" | "search" | "isbn" | "manual"
  >(p.edit ? "manual" : "menu");

  const [confirmed, setConfirmed] =
    useState(p.edit);

  const field = (
    key: keyof BookForm,
    label: string,
    type = "text"
  ) => (
    <label>
      {label}
      <input
        type={type}
        value={p.form[key]}
        onChange={(e) => {
          p.change(key, e.target.value);

          if (key === "author") {
            p.setAuthorIds([]);
          }
        }}
      />
    </label>
  );

  const cover = (
    title: string,
    url?: string
  ) =>
    url ? (
      <img
        src={url.replace(/^http:/, "https:")}
        alt={title}
        loading="lazy"
      />
    ) : (
      <div className={styles.placeholder}>
        {title || "表紙なし"}
      </div>
    );

  const selectMethod = (
    next: typeof method
  ) => {
    setMethod(next);
    setConfirmed(next === "manual");
    p.setScanner(next === "barcode");
  };

  return (
    <section>
      <h2>
        {p.edit ? "本を編集" : "本を登録"}
      </h2>

      {!p.edit && !confirmed && (
        <>
          {method === "menu" ? (
            <>
              <p>登録方法を選択してください</p>

              <button
                className={styles.primary}
                disabled={p.busy}
                onClick={() =>
                  selectMethod("barcode")
                }
              >
                ISBNバーコードを読む
              </button>

              <button
                disabled={p.busy}
                onClick={() =>
                  selectMethod("search")
                }
              >
                書名・著者名で検索
              </button>

              <button
                disabled={p.busy}
                onClick={() =>
                  selectMethod("isbn")
                }
              >
                ISBNを入力
              </button>

              <button
                disabled={p.busy}
                onClick={() =>
                  selectMethod("manual")
                }
              >
                手動で登録
              </button>
            </>
          ) : (
            <>
              <button
                disabled={p.busy}
                onClick={() => {
                  p.setScanner(false);
                  setMethod("menu");
                }}
              >
                ← 登録方法を選び直す
              </button>

              {method === "barcode" && (
                <>
                  <p>
                    本のISBNバーコードを
                    カメラに映してください。
                  </p>

                  {p.scanner ? (
                    <>
                      <video
                        ref={p.video}
                        autoPlay
                        muted
                        playsInline
                      />

                      <button
                        onClick={() =>
                          p.setScanner(false)
                        }
                      >
                        カメラを閉じる
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={p.busy}
                      onClick={() =>
                        p.setScanner(true)
                      }
                    >
                      カメラを起動
                    </button>
                  )}
                </>
              )}

              {(method === "isbn" ||
                method === "barcode") && (
                <>
                  {field("isbn", "ISBN")}

                  <button
                    disabled={p.busy}
                    onClick={() =>
                      p.lookup(p.form.isbn, true)
                    }
                  >
                    ISBN検索
                  </button>
                </>
              )}

              {method === "search" && (
                <>
                  <input
                    placeholder="書名・著者名"
                    value={p.search}
                    onChange={(e) =>
                      p.setSearch(e.target.value)
                    }
                  />

                  <button
                    disabled={p.busy}
                    onClick={() =>
                      p.lookup(p.search)
                    }
                  >
                    書誌検索
                  </button>
                </>
              )}

              {p.busy && (
                <p>検索中...</p>
              )}

              {p.results.map((v, i) => (
                <button
                  key={i}
                  disabled={p.busy}
                  className={styles.result}
                  onClick={() => {
                    p.choose(v);
                    p.setScanner(false);
                    setConfirmed(true);
                  }}
                >
                  {cover(
                    v.title || "",
                    v.imageLinks?.thumbnail ||
                      v.imageLinks?.smallThumbnail
                  )}

                  <span>
                    <strong>{v.title}</strong>
                    <br />
                    {v.authors?.join("、")}
                    <br />
                    {v.publisher}
                  </span>
                </button>
              ))}

              <button
                disabled={p.busy}
                onClick={() => {
                  p.setScanner(false);
                  setConfirmed(true);
                }}
              >
                手動入力に切り替える
              </button>
            </>
          )}
        </>
      )}

      {p.duplicate && !p.edit ? (
        <article>
          <h3>登録済みの本です</h3>

          <strong>
            {p.duplicate.title}
          </strong>

          <p>
            同じISBNの本が
            すでに本棚にあります。
          </p>

          <button
            className={styles.primary}
            disabled={p.busy}
            onClick={() =>
              p.openDuplicate(p.duplicate!.id)
            }
          >
            この本に読書記録を追加
          </button>
        </article>
      ) : (
        (confirmed || p.edit) && (
          <>
            {p.form.cover_url && (
              <div className={styles.cover}>
                {cover(
                  p.form.title,
                  p.form.cover_url
                )}
              </div>
            )}

            {field("title", "書名 *")}

            {field(
              "author",
              "著者名（、で複数入力）"
            )}

            <details>
              <summary>
                登録済みの著者から選択
              </summary>

              <small>
                選択した著者を優先します。
              </small>

              {p.authors.map((a) => (
                <label
                  key={a.id}
                  className={styles.check}
                >
                  <input
                    type="checkbox"
                    checked={p.authorIds.includes(a.id)}
                    onChange={(e) =>
                      p.setAuthorIds(
                        e.target.checked
                          ? [...p.authorIds, a.id]
                          : p.authorIds.filter(
                              (id) => id !== a.id
                            )
                      )
                    }
                  />
                  {a.name}
                </label>
              ))}
            </details>

            {p.form.publisher && (
              <p>
                出版社：{p.form.publisher}
              </p>
            )}

            <h3>ジャンル</h3>

            <div className={styles.chips}>
              {p.genres
                .filter((g) =>
                  p.genreIds.includes(g.id)
                )
                .map((g) => (
                  <button
                    key={g.id}
                    aria-pressed={true}
                    onClick={() =>
                      p.setGenreIds(
                        p.genreIds.filter(
                          (id) => id !== g.id
                        )
                      )
                    }
                  >
                    {g.name} ×
                  </button>
                ))}
            </div>

            {!p.genreIds.length && (
              <small>未分類</small>
            )}

            <details>
              <summary>
                ジャンルを追加・修正
              </summary>

              <div className={styles.chips}>
                {p.genres.map((g) => (
                  <button
                    key={g.id}
                    aria-pressed={
                      p.genreIds.includes(g.id)
                    }
                    onClick={() =>
                      p.setGenreIds(
                        p.genreIds.includes(g.id)
                          ? p.genreIds.filter(
                              (id) => id !== g.id
                            )
                          : [...p.genreIds, g.id]
                      )
                    }
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </details>

            <details>
              <summary>
                書誌情報・その他の項目
              </summary>

              {field("publisher", "出版社")}

              {field(
                "publication_date",
                "出版日",
                "date"
              )}

              {field("isbn", "ISBN")}

              {field("cover_url", "表紙URL")}

              <label>
                レーベル
                <select
                  value={p.form.label_id}
                  onChange={(e) =>
                    p.change(
                      "label_id",
                      e.target.value
                    )
                  }
                >
                  <option value="">
                    レーベルなし
                  </option>

                  {p.labels.map((l) => (
                    <option
                      key={l.id}
                      value={l.id}
                    >
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>

              {field(
                "favorite_reason",
                "お気に入りの理由（任意）"
              )}
            </details>

            {!p.edit && (
              <article>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={p.reading}
                    onChange={(e) =>
                      p.setReading(
                        e.target.checked
                      )
                    }
                  />

                  <strong>
                    読書記録も登録する
                  </strong>
                </label>

                {p.reading && (
                  <>
                    <label>
                      読了日
                      <input
                        type="date"
                        value={p.logForm.read_on}
                        onChange={(e) =>
                          p.setLogForm({
                            ...p.logForm,
                            read_on: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label>
                      読み方
                      <select
                        value={
                          p.logForm.reading_method
                        }
                        onChange={(e) =>
                          p.setLogForm({
                            ...p.logForm,
                            reading_method:
                              e.target.value as
                                ReadingForm["reading_method"],
                          })
                        }
                      >
                        <option value="read_to">
                          読んでもらった
                        </option>

                        <option value="read">
                          自分で読んだ
                        </option>
                      </select>
                    </label>

                    <textarea
                      placeholder="好きな一文（任意）"
                      value={
                        p.logForm.favorite_quote
                      }
                      onChange={(e) =>
                        p.setLogForm({
                          ...p.logForm,
                          favorite_quote:
                            e.target.value,
                        })
                      }
                    />

                    <textarea
                      placeholder="コメント（任意）"
                      value={p.logForm.comment}
                      onChange={(e) =>
                        p.setLogForm({
                          ...p.logForm,
                          comment: e.target.value,
                        })
                      }
                    />
                  </>
                )}
              </article>
            )}

            <button
              className={styles.primary}
              disabled={p.busy}
              onClick={p.save}
            >
              {p.busy
                ? "保存中..."
                : p.edit
                  ? "変更を保存する"
                  : p.reading
                    ? "本と読書記録を登録する"
                    : "本棚に追加する"}
            </button>
          </>
        )
      )}

      <button
        disabled={p.busy}
        onClick={p.cancel}
      >
        キャンセル
      </button>
    </section>
  );
}

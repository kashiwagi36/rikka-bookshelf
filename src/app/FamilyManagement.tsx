"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./shelf.module.css";

export type FamilyRole = "owner" | "member" | null;

type Props = {
  supabase: SupabaseClient;
  familyId: string;
  familyName: string;
  role: FamilyRole;
  refreshFamilyName: () => Promise<void>;
};

export default function FamilyManagement({ role, ...props }: Props) {
  return (
    <section aria-labelledby="family-management-heading">
      <h2 id="family-management-heading">家族本棚の管理</h2>
      <article className={styles.familyManagement}>
        <p>家族本棚名：{props.familyName}</p>
        <p>
          所属ロール：
          {role === "owner" ? "管理者" : role === "member" ? "一般メンバー" : "確認できません"}
        </p>
        {role === "owner" && <FamilyOwnerControls {...props} />}
      </article>
    </section>
  );
}

function FamilyOwnerControls({
  supabase,
  familyId,
  familyName,
  refreshFamilyName,
}: Omit<Props, "role">) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveInProgress = useRef(false);
  const [nameError, setNameError] = useState("");
  const [nameStatus, setNameStatus] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const inviteRequest = useRef<AbortController | null>(null);
  const inviteInput = useRef<HTMLInputElement>(null);

  // 離脱・所属切替・権限喪失で、この表示に属する取得結果を無効にする。
  useEffect(() => () => inviteRequest.current?.abort(), []);

  const name = draft?.trim() ?? "";
  const length = Array.from(name).length;
  const validName = length >= 1 && length <= 100;

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveInProgress.current) return;
    if (!validName) {
      setNameError("家族本棚名は前後の空白を除いて1〜100文字で入力してください。");
      return;
    }

    saveInProgress.current = true;
    setSaving(true);
    setNameError("");
    setNameStatus("");
    try {
      const { error } = await supabase.rpc("rename_family", {
        p_family_id: familyId,
        p_name: name,
      });
      if (error) throw error;
      setDraft(null);
      try {
        await refreshFamilyName();
        setNameStatus("家族本棚名を保存しました。");
      } catch {
        setNameError("家族本棚名は保存されましたが、再取得できませんでした。画面を再読み込みしてください。");
      }
    } catch {
      setNameError("家族本棚名を保存できませんでした。時間をおいて再度お試しください。");
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  }

  async function showInviteCode() {
    if (inviteRequest.current) return;
    const request = new AbortController();
    inviteRequest.current = request;
    setInviteLoading(true);
    setInviteError("");
    setCopyStatus("");
    try {
      const { data, error } = await supabase
        .rpc("get_family_invite_code", { p_family_id: familyId })
        .abortSignal(request.signal);
      if (request.signal.aborted) return;
      if (error || typeof data !== "string" || !data) throw error ?? new Error();
      setInviteCode(data);
    } catch {
      if (request.signal.aborted) return;
      inviteRequest.current = null;
      setInviteError("招待コードを取得できませんでした。時間をおいて再度お試しください。");
    } finally {
      if (!request.signal.aborted) setInviteLoading(false);
    }
  }

  function hideInviteCode() {
    inviteRequest.current?.abort();
    inviteRequest.current = null;
    setInviteCode("");
    setCopyStatus("");
  }

  async function copyInviteCode() {
    const request = inviteRequest.current;
    if (!request || !inviteCode) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error();
      await navigator.clipboard.writeText(inviteCode);
      if (!request.signal.aborted) setCopyStatus("招待コードをコピーしました。");
    } catch {
      if (request.signal.aborted) return;
      inviteInput.current?.focus();
      inviteInput.current?.select();
      setCopyStatus("招待コード欄から手動でコピーしてください。");
    }
  }

  return (
    <>
      {draft === null ? (
        <button
          disabled={saving}
          onClick={() => {
            setDraft(familyName);
            setNameError("");
            setNameStatus("");
          }}
        >
          家族本棚名を変更
        </button>
      ) : (
        <form className={styles.familyNameForm} onSubmit={saveName}>
          <label>
            家族本棚名
            <input
              value={draft}
              disabled={saving}
              onChange={(event) => {
                setDraft(event.target.value);
                setNameError("");
              }}
              aria-describedby="family-name-length"
            />
          </label>
          <p id="family-name-length">
            {length} / 100文字（前後の空白を除く）
            {!validName && "。1〜100文字で入力してください。"}
          </p>
          <div className={styles.familyActions}>
            <button type="submit" className={styles.primary} disabled={saving || !validName}>
              {saving ? "保存中…" : "保存"}
            </button>
            <button type="button" disabled={saving} onClick={() => {
              setDraft(null);
              setNameError("");
            }}>
              キャンセル
            </button>
          </div>
        </form>
      )}
      {nameError && <p role="alert" className={styles.notice}>{nameError}</p>}
      {nameStatus && <p role="status">{nameStatus}</p>}

      {inviteCode ? (
        <>
          <label>
            招待コード
            <input ref={inviteInput} value={inviteCode} readOnly autoComplete="off" spellCheck={false} />
          </label>
          <div className={styles.familyActions}>
            <button onClick={copyInviteCode}>招待コードをコピー</button>
            <button onClick={hideInviteCode}>招待コードを非表示</button>
          </div>
        </>
      ) : (
        <button disabled={inviteLoading} onClick={showInviteCode}>
          {inviteLoading ? "取得中…" : "招待コードを表示"}
        </button>
      )}
      {inviteError && <p role="alert" className={styles.notice}>{inviteError}</p>}
      {copyStatus && <p role="status">{copyStatus}</p>}
    </>
  );
}

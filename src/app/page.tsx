
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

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
      setFamilyId(data.family_id);
      const family = data.families as unknown as {
        name: string;
      } | null;
      setFamilyName(family?.name ?? "");
    } else {
      setFamilyId(null);
      setFamilyName("");
    }
  };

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
      }
    });

    return () => subscription.unsubscribe();
  }, []);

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
      setMessage("家族本棚を作成しました！");
    }

    setFamilyLoading(false);
  };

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

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
    } else {
      setUserEmail(null);
      setFamilyId(null);
      setFamilyName("");
      setMessage("ログアウトしました。");
    }
  };

  if (loading) {
    return <main className="p-8">読み込み中...</main>;
  }

  if (userEmail) {
    return (
      <main className="mx-auto max-w-md p-8">
        <h1 className="mb-4 text-2xl font-bold">
          六花の本棚
        </h1>

        <p className="mb-4">
          ログイン中：{userEmail}
        </p>

        {familyId ? (
          <section className="rounded border p-4">
            <h2 className="text-lg font-bold">
              家族本棚
            </h2>
            <p className="mt-2">{familyName}</p>
          </section>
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
          className="mt-6 rounded bg-gray-800 px-4 py-2 text-white"
        >
          ログアウト
        </button>

        {message && (
          <p className="mt-4 break-words">{message}</p>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="mb-6 text-2xl font-bold">
        六花の本棚
      </h1>

      <input
        type="email"
        placeholder="メールアドレス"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="mb-3 w-full rounded border p-3"
      />

      <input
        type="password"
        placeholder="パスワード"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="mb-4 w-full rounded border p-3"
      />

      <button
        onClick={signIn}
        className="mb-3 w-full rounded bg-blue-600 p-3 text-white"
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
        <p className="mt-4 break-words">{message}</p>
      )}
    </main>
  );
}
